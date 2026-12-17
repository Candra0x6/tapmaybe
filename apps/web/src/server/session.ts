import crypto from "node:crypto";
import fs from "node:fs";
import {
  SESSION_COOKIE_MAX_AGE_SECONDS,
  SESSION_COOKIE_NAME,
  type SessionMode,
} from "@tapmaybe/shared";
import {
  getDemoCardPool,
  getSessionSecret,
  type DemoCardKeyEntry,
} from "./config";

export interface ServerSessionRecord {
  sessionId: string;
  mode: SessionMode;
  demoCardIndex: number;
  demoWalletAddress: string;
  connectedWalletAddress: string | null;
  createdAtMs: number;
  lastSeenAtMs: number;
}

export interface ResolvedSessionResult {
  session: ServerSessionRecord;
  setCookieHeader?: string;
  isNew: boolean;
}

interface PersistedSessionFile {
  version: 1;
  roundRobinCursor: number;
  sessions: ServerSessionRecord[];
}

interface SessionStoreState {
  loaded: boolean;
  roundRobinCursor: number;
  sessions: Map<string, ServerSessionRecord>;
}

const SESSION_FILE_PATH = "/tmp/tapmaybe-sessions.json";
const ACTIVE_SESSION_WINDOW_MS = 30 * 60 * 1_000;
const MAX_STORED_SESSIONS = 256;

const globalRef = globalThis as unknown as {
  __tapmaybeSessionStore?: SessionStoreState;
};

function getStore(): SessionStoreState {
  if (!globalRef.__tapmaybeSessionStore) {
    globalRef.__tapmaybeSessionStore = {
      loaded: false,
      roundRobinCursor: 0,
      sessions: new Map<string, ServerSessionRecord>(),
    };
  }
  const store = globalRef.__tapmaybeSessionStore;
  if (!store.loaded) {
    store.loaded = true;
    loadFromDisk(store);
  }
  return store;
}

function loadFromDisk(store: SessionStoreState): void {
  try {
    if (!fs.existsSync(SESSION_FILE_PATH)) return;
    const raw = fs.readFileSync(SESSION_FILE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<PersistedSessionFile>;
    if (typeof parsed.roundRobinCursor === "number" && parsed.roundRobinCursor >= 0) {
      store.roundRobinCursor = parsed.roundRobinCursor;
    }
    if (Array.isArray(parsed.sessions)) {
      for (const item of parsed.sessions) {
        if (
          item &&
          typeof item.sessionId === "string" &&
          (item.mode === "demo" || item.mode === "wallet") &&
          typeof item.demoCardIndex === "number" &&
          typeof item.demoWalletAddress === "string"
        ) {
          store.sessions.set(item.sessionId, item);
        }
      }
    }
  } catch {
    // Non-fatal: start fresh in memory if temp file is corrupt
  }
}

function persistToDisk(store: SessionStoreState): void {
  try {
    const sorted = Array.from(store.sessions.values()).sort(
      (a, b) => b.lastSeenAtMs - a.lastSeenAtMs,
    );
    if (sorted.length > MAX_STORED_SESSIONS) {
      const kept = sorted.slice(0, MAX_STORED_SESSIONS);
      store.sessions.clear();
      for (const rec of kept) {
        store.sessions.set(rec.sessionId, rec);
      }
    }
    const payload: PersistedSessionFile = {
      version: 1,
      roundRobinCursor: store.roundRobinCursor,
      sessions: Array.from(store.sessions.values()),
    };
    const tmpPath = `${SESSION_FILE_PATH}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(payload), { encoding: "utf8", mode: 0o600 });
    fs.renameSync(tmpPath, SESSION_FILE_PATH);
  } catch {
    // Non-fatal on read-only serverless filesystems
  }
}

function signSessionId(sessionId: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(sessionId)
    .digest("hex");
}

function verifySignedCookieValue(cookieValue: string): string | null {
  const dotIdx = cookieValue.indexOf(".");
  if (dotIdx <= 0 || dotIdx === cookieValue.length - 1) {
    return null;
  }
  const sessionId = cookieValue.slice(0, dotIdx);
  const providedSig = cookieValue.slice(dotIdx + 1);
  if (!/^sess_[a-f0-9]{8,24}$/.test(sessionId) || !/^[a-f0-9]{64}$/.test(providedSig)) {
    return null;
  }
  const expectedSig = signSessionId(sessionId);
  const a = Buffer.from(providedSig, "hex");
  const b = Buffer.from(expectedSig, "hex");
  if (a.length !== b.length) return null;
  return crypto.timingSafeEqual(a, b) ? sessionId : null;
}

function parseCookieHeader(cookieHeader: string | null): Map<string, string> {
  const map = new Map<string, string>();
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      map.set(key, decodeURIComponent(val));
    }
  }
  return map;
}

export function buildSessionCookieHeader(sessionId: string): string {
  const signed = `${sessionId}.${signSessionId(sessionId)}`;
  const parts = [
    `${SESSION_COOKIE_NAME}=${signed}`,
    "HttpOnly",
    "Path=/",
    "SameSite=Lax",
    `Max-Age=${SESSION_COOKIE_MAX_AGE_SECONDS}`,
  ];
  if (process.env.NODE_ENV === "production") {
    parts.push("Secure");
  }
  return parts.join("; ");
}

function pickNextDemoCard(
  store: SessionStoreState,
  pool: DemoCardKeyEntry[],
): DemoCardKeyEntry {
  const now = Date.now();
  const lastUsedByCard = new Map<number, number>();
  for (const rec of store.sessions.values()) {
    if (now - rec.lastSeenAtMs > ACTIVE_SESSION_WINDOW_MS) continue;
    const prev = lastUsedByCard.get(rec.demoCardIndex) ?? 0;
    if (rec.lastSeenAtMs > prev) {
      lastUsedByCard.set(rec.demoCardIndex, rec.lastSeenAtMs);
    }
  }

  // First try round-robin for a completely idle card in the active window
  for (let offset = 0; offset < pool.length; offset += 1) {
    const idx = (store.roundRobinCursor + offset) % pool.length;
    const card = pool[idx]!;
    if (!lastUsedByCard.has(card.index)) {
      store.roundRobinCursor = (idx + 1) % pool.length;
      return card;
    }
  }

  // All 16 cards are active: pick the least-recently-used slot cleanly
  let lruCard = pool[0]!;
  let oldestSeen = Number.POSITIVE_INFINITY;
  for (const card of pool) {
    const seen = lastUsedByCard.get(card.index) ?? 0;
    if (seen < oldestSeen) {
      oldestSeen = seen;
      lruCard = card;
    }
  }
  store.roundRobinCursor = (store.roundRobinCursor + 1) % pool.length;
  return lruCard;
}

function deterministicCardForSessionId(
  sessionId: string,
  pool: DemoCardKeyEntry[],
): DemoCardKeyEntry {
  const hash = crypto.createHash("sha256").update(sessionId).digest();
  const bucket = hash.readUInt32BE(0) % pool.length;
  return pool[bucket]!;
}

function createFreshSession(
  store: SessionStoreState,
  pool: DemoCardKeyEntry[],
  customSessionId?: string,
): ServerSessionRecord {
  const now = Date.now();
  const sessionId = customSessionId ?? `sess_${crypto.randomBytes(6).toString("hex")}`;
  const card = customSessionId
    ? deterministicCardForSessionId(customSessionId, pool)
    : pickNextDemoCard(store, pool);
  const record: ServerSessionRecord = {
    sessionId,
    mode: "demo",
    demoCardIndex: card.index,
    demoWalletAddress: card.walletAddress,
    connectedWalletAddress: null,
    createdAtMs: now,
    lastSeenAtMs: now,
  };
  store.sessions.set(sessionId, record);
  persistToDisk(store);
  return record;
}

/**
 * Resolves the visitor's signed `tapmaybe_sid` cookie or transparently provisions
 * an isolated Judge Demo Card session.
 */
export function resolveSession(request: Request): ResolvedSessionResult {
  const store = getStore();
  const pool = getDemoCardPool();
  const cookies = parseCookieHeader(request.headers.get("cookie"));
  const rawToken = cookies.get(SESSION_COOKIE_NAME);

  if (rawToken) {
    const verifiedSessionId = verifySignedCookieValue(rawToken);
    if (verifiedSessionId) {
      const existing = store.sessions.get(verifiedSessionId);
      if (existing) {
        // Ensure assigned card still exists in current deployment pool
        const matchedCard =
          pool.find((c) => c.walletAddress === existing.demoWalletAddress) ??
          pool.find((c) => c.index === existing.demoCardIndex) ??
          deterministicCardForSessionId(verifiedSessionId, pool);
        existing.demoCardIndex = matchedCard.index;
        existing.demoWalletAddress = matchedCard.walletAddress;
        existing.lastSeenAtMs = Date.now();
        persistToDisk(store);
        return { session: existing, isNew: false };
      }
      // Valid signed cookie after cold restart: restore sticky card deterministically
      const restored = createFreshSession(store, pool, verifiedSessionId);
      return { session: restored, isNew: false };
    }
  }

  const created = createFreshSession(store, pool);
  return {
    session: created,
    setCookieHeader: buildSessionCookieHeader(created.sessionId),
    isNew: true,
  };
}

export function getDemoCardForSession(
  session: ServerSessionRecord,
): DemoCardKeyEntry {
  const pool = getDemoCardPool();
  const card =
    pool.find((entry) => entry.walletAddress === session.demoWalletAddress) ??
    pool.find((entry) => entry.index === session.demoCardIndex) ??
    pool[0];
  if (!card) {
    throw new Error("Demo card pool is empty");
  }
  return card;
}

export function initDemoSession(request: Request): ResolvedSessionResult {
  const resolved = resolveSession(request);
  const store = getStore();
  resolved.session.mode = "demo";
  resolved.session.lastSeenAtMs = Date.now();
  store.sessions.set(resolved.session.sessionId, resolved.session);
  persistToDisk(store);
  return {
    session: resolved.session,
    setCookieHeader: buildSessionCookieHeader(resolved.session.sessionId),
    isNew: resolved.isNew,
  };
}

export function switchToDemoSession(request: Request): ResolvedSessionResult {
  return initDemoSession(request);
}

export function resetDemoSession(request: Request): ResolvedSessionResult {
  const resolved = resolveSession(request);
  const store = getStore();
  resolved.session.mode = "demo";
  resolved.session.lastSeenAtMs = Date.now();
  store.sessions.set(resolved.session.sessionId, resolved.session);
  persistToDisk(store);
  return {
    session: resolved.session,
    setCookieHeader: buildSessionCookieHeader(resolved.session.sessionId),
    isNew: resolved.isNew,
  };
}

export function bindWalletSession(
  request: Request,
  walletAddress: string,
): ResolvedSessionResult {
  const resolved = resolveSession(request);
  const store = getStore();
  resolved.session.mode = "wallet";
  resolved.session.connectedWalletAddress = walletAddress;
  resolved.session.lastSeenAtMs = Date.now();
  store.sessions.set(resolved.session.sessionId, resolved.session);
  persistToDisk(store);
  return {
    session: resolved.session,
    setCookieHeader: buildSessionCookieHeader(resolved.session.sessionId),
    isNew: resolved.isNew,
  };
}

export function getActiveSessionCount(): number {
  const store = getStore();
  const cutoff = Date.now() - ACTIVE_SESSION_WINDOW_MS;
  let count = 0;
  for (const rec of store.sessions.values()) {
    if (rec.lastSeenAtMs >= cutoff) {
      count += 1;
    }
  }
  return count;
}
