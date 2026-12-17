import crypto from "node:crypto";
import fs from "node:fs";
import {
  CHECKOUT_MAX_PER_WINDOW,
  CHECKOUT_WINDOW_MS,
  TOP_UP_MAX_PER_WINDOW,
  TOP_UP_WINDOW_MS,
  type ReceiptDTO,
  type ReceiptProofLinksDTO,
} from "@tapmaybe/shared";
import { TapMaybeApiError } from "./http";

const RECEIPT_FILE_PATH = "/tmp/tapmaybe-receipts.json";
const MAX_STORED_RECEIPTS = 500;
const MAX_RECENT_PER_OWNER = 25;
const IDEMPOTENCY_TTL_MS = 60 * 1_000;
const IN_FLIGHT_LOCK_TTL_MS = 15 * 1_000;
const PENDING_ACTIVATE_TTL_MS = 5 * 60 * 1_000;

interface IdempotencyRecord {
  receiptId: string;
  sessionId: string;
  createdAtMs: number;
}

interface PendingActivationRecord {
  walletAddress: string;
  l1MessageHashHex: string;
  erMessageHashHex: string | null;
  createdAtMs: number;
}

interface PersistedReceiptFile {
  version: 1;
  receipts: ReceiptDTO[];
  bySessionId: Record<string, string[]>;
  byBuyerWallet: Record<string, string[]>;
  idempotency: Record<string, IdempotencyRecord>;
}

interface ReceiptStoreState {
  loaded: boolean;
  receipts: Map<string, ReceiptDTO>;
  bySessionId: Map<string, string[]>;
  byBuyerWallet: Map<string, string[]>;
  idempotency: Map<string, IdempotencyRecord>;
  inFlightLocks: Map<string, number>;
  topUpTimestamps: Map<string, number[]>;
  checkoutTimestamps: Map<string, number[]>;
  pendingActivations: Map<string, PendingActivationRecord>;
}

const globalRef = globalThis as unknown as {
  __tapmaybeReceiptStore?: ReceiptStoreState;
};

function getStore(): ReceiptStoreState {
  if (!globalRef.__tapmaybeReceiptStore) {
    globalRef.__tapmaybeReceiptStore = {
      loaded: false,
      receipts: new Map<string, ReceiptDTO>(),
      bySessionId: new Map<string, string[]>(),
      byBuyerWallet: new Map<string, string[]>(),
      idempotency: new Map<string, IdempotencyRecord>(),
      inFlightLocks: new Map<string, number>(),
      topUpTimestamps: new Map<string, number[]>(),
      checkoutTimestamps: new Map<string, number[]>(),
      pendingActivations: new Map<string, PendingActivationRecord>(),
    };
  }
  const store = globalRef.__tapmaybeReceiptStore;
  if (!store.loaded) {
    store.loaded = true;
    loadFromDisk(store);
  }
  return store;
}

function loadFromDisk(store: ReceiptStoreState): void {
  try {
    if (!fs.existsSync(RECEIPT_FILE_PATH)) return;
    const raw = fs.readFileSync(RECEIPT_FILE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<PersistedReceiptFile>;
    if (Array.isArray(parsed.receipts)) {
      for (const receipt of parsed.receipts) {
        if (receipt && typeof receipt.id === "string") {
          store.receipts.set(receipt.id, receipt);
        }
      }
    }
    if (parsed.bySessionId && typeof parsed.bySessionId === "object") {
      for (const [sid, ids] of Object.entries(parsed.bySessionId)) {
        if (Array.isArray(ids)) {
          store.bySessionId.set(
            sid,
            ids.filter((id): id is string => typeof id === "string"),
          );
        }
      }
    }
    if (parsed.byBuyerWallet && typeof parsed.byBuyerWallet === "object") {
      for (const [wallet, ids] of Object.entries(parsed.byBuyerWallet)) {
        if (Array.isArray(ids)) {
          store.byBuyerWallet.set(
            wallet,
            ids.filter((id): id is string => typeof id === "string"),
          );
        }
      }
    }
    if (parsed.idempotency && typeof parsed.idempotency === "object") {
      const cutoff = Date.now() - IDEMPOTENCY_TTL_MS;
      for (const [key, entry] of Object.entries(parsed.idempotency)) {
        if (entry && entry.createdAtMs >= cutoff && typeof entry.receiptId === "string") {
          store.idempotency.set(key, entry);
        }
      }
    }
  } catch {
    // Non-fatal: start fresh in memory if temp file is unreadable
  }
}

function persistToDisk(store: ReceiptStoreState): void {
  try {
    // Trim oldest receipts if over capacity
    if (store.receipts.size > MAX_STORED_RECEIPTS) {
      const sorted = Array.from(store.receipts.values()).sort((a, b) =>
        b.createdAtIso.localeCompare(a.createdAtIso),
      );
      const kept = sorted.slice(0, MAX_STORED_RECEIPTS);
      store.receipts.clear();
      for (const r of kept) {
        store.receipts.set(r.id, r);
      }
    }

    const cutoff = Date.now() - IDEMPOTENCY_TTL_MS;
    const idempotencyObj: Record<string, IdempotencyRecord> = {};
    for (const [key, entry] of store.idempotency.entries()) {
      if (entry.createdAtMs >= cutoff) {
        idempotencyObj[key] = entry;
      } else {
        store.idempotency.delete(key);
      }
    }

    const bySessionObj: Record<string, string[]> = {};
    for (const [sid, ids] of store.bySessionId.entries()) {
      const validIds = ids.filter((id) => store.receipts.has(id)).slice(0, MAX_RECENT_PER_OWNER);
      if (validIds.length > 0) {
        bySessionObj[sid] = validIds;
      }
    }

    const byWalletObj: Record<string, string[]> = {};
    for (const [wallet, ids] of store.byBuyerWallet.entries()) {
      const validIds = ids.filter((id) => store.receipts.has(id)).slice(0, MAX_RECENT_PER_OWNER);
      if (validIds.length > 0) {
        byWalletObj[wallet] = validIds;
      }
    }

    const payload: PersistedReceiptFile = {
      version: 1,
      receipts: Array.from(store.receipts.values()),
      bySessionId: bySessionObj,
      byBuyerWallet: byWalletObj,
      idempotency: idempotencyObj,
    };

    const tmpPath = `${RECEIPT_FILE_PATH}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(payload), { encoding: "utf8", mode: 0o600 });
    fs.renameSync(tmpPath, RECEIPT_FILE_PATH);
  } catch {
    // Non-fatal on read-only serverless filesystems
  }
}

export function generateReceiptId(orderNonce: number): string {
  const padded = String(Math.max(0, Math.trunc(orderNonce))).padStart(4, "0");
  const suffix = crypto.randomBytes(3).toString("hex");
  return `rcpt_${padded}_${suffix}`;
}

export function saveReceipt(
  sessionId: string,
  receipt: ReceiptDTO,
  idempotencyKey?: string,
): void {
  const store = getStore();
  store.receipts.set(receipt.id, receipt);

  const sessionList = store.bySessionId.get(sessionId) ?? [];
  const nextSessionList = [
    receipt.id,
    ...sessionList.filter((id) => id !== receipt.id),
  ].slice(0, MAX_RECENT_PER_OWNER);
  store.bySessionId.set(sessionId, nextSessionList);

  const walletList = store.byBuyerWallet.get(receipt.buyerWallet) ?? [];
  const nextWalletList = [
    receipt.id,
    ...walletList.filter((id) => id !== receipt.id),
  ].slice(0, MAX_RECENT_PER_OWNER);
  store.byBuyerWallet.set(receipt.buyerWallet, nextWalletList);

  if (idempotencyKey) {
    store.idempotency.set(`${sessionId}:${idempotencyKey}`, {
      receiptId: receipt.id,
      sessionId,
      createdAtMs: Date.now(),
    });
  }

  persistToDisk(store);
}

export function getReceiptById(receiptId: string): ReceiptDTO | null {
  const store = getStore();
  return store.receipts.get(receiptId) ?? null;
}

export function updateReceiptProof(
  receiptId: string,
  patch: Partial<ReceiptProofLinksDTO>,
): ReceiptDTO | null {
  const store = getStore();
  const existing = store.receipts.get(receiptId);
  if (!existing) return null;
  const updated: ReceiptDTO = {
    ...existing,
    proof: {
      ...existing.proof,
      ...patch,
    },
  };
  store.receipts.set(receiptId, updated);
  persistToDisk(store);
  return updated;
}

export function getRecentReceipts(
  sessionId: string,
  buyerWallet: string,
  limit = 15,
): ReceiptDTO[] {
  const store = getStore();
  const seen = new Set<string>();
  const combined: ReceiptDTO[] = [];

  const candidateIds = [
    ...(store.bySessionId.get(sessionId) ?? []),
    ...(store.byBuyerWallet.get(buyerWallet) ?? []),
  ];

  for (const id of candidateIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const rcpt = store.receipts.get(id);
    if (rcpt && rcpt.buyerWallet === buyerWallet) {
      combined.push(rcpt);
    }
  }

  return combined
    .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso))
    .slice(0, limit);
}

/**
 * Checks whether an identical `idempotencyKey` was already processed for this session
 * within the 60-second deduplication window.
 */
export function lookupIdempotentReceipt(
  sessionId: string,
  idempotencyKey: string,
): ReceiptDTO | null {
  const store = getStore();
  const compositeKey = `${sessionId}:${idempotencyKey}`;
  const entry = store.idempotency.get(compositeKey);
  if (!entry) return null;
  if (Date.now() - entry.createdAtMs > IDEMPOTENCY_TTL_MS) {
    store.idempotency.delete(compositeKey);
    return null;
  }
  return store.receipts.get(entry.receiptId) ?? null;
}

/**
 * Acquires an exclusive in-flight checkout lock for both the session and buyer wallet.
 * Throws HTTP 409 `CHECKOUT_IN_FLIGHT` if another tap is currently settling.
 */
export function acquireCheckoutLock(
  sessionId: string,
  walletAddress: string,
): () => void {
  const store = getStore();
  const now = Date.now();
  const keys = [`sess:${sessionId}`, `wallet:${walletAddress}`];

  for (const key of keys) {
    const lockedAt = store.inFlightLocks.get(key);
    if (lockedAt !== undefined && now - lockedAt < IN_FLIGHT_LOCK_TTL_MS) {
      throw new TapMaybeApiError(
        "CHECKOUT_IN_FLIGHT",
        "Another coffee tap is currently settling on-chain. Please wait a moment.",
        409,
        true,
      );
    }
  }

  for (const key of keys) {
    store.inFlightLocks.set(key, now);
  }

  let released = false;
  return () => {
    if (released) return;
    released = true;
    for (const key of keys) {
      store.inFlightLocks.delete(key);
    }
  };
}

// ---------------------------------------------------------------------------
// Sliding-Window Rate Limiters (Top-Up & Checkout)
// ---------------------------------------------------------------------------

function pruneWindow(
  map: Map<string, number[]>,
  key: string,
  windowMs: number,
  now: number,
): number[] {
  const existing = map.get(key);
  if (!existing) return [];
  const cutoff = now - windowMs;
  const pruned = existing.filter((ts) => ts > cutoff);
  if (pruned.length === 0) {
    map.delete(key);
  } else {
    map.set(key, pruned);
  }
  return pruned;
}

export interface RateLimitCheck {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function getTopUpsRemaining(walletKey: string): number {
  const store = getStore();
  const events = pruneWindow(
    store.topUpTimestamps,
    walletKey,
    TOP_UP_WINDOW_MS,
    Date.now(),
  );
  return Math.max(0, TOP_UP_MAX_PER_WINDOW - events.length);
}

export function checkTopUpRateLimit(walletKey: string): RateLimitCheck {
  const store = getStore();
  const now = Date.now();
  const events = pruneWindow(
    store.topUpTimestamps,
    walletKey,
    TOP_UP_WINDOW_MS,
    now,
  );
  if (events.length >= TOP_UP_MAX_PER_WINDOW) {
    const oldest = events[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + TOP_UP_WINDOW_MS - now) / 1_000),
    );
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }
  return {
    allowed: true,
    remaining: TOP_UP_MAX_PER_WINDOW - events.length,
    retryAfterSeconds: 0,
  };
}

export function recordTopUpEvent(walletKey: string): number {
  const store = getStore();
  const now = Date.now();
  const events = pruneWindow(
    store.topUpTimestamps,
    walletKey,
    TOP_UP_WINDOW_MS,
    now,
  );
  events.push(now);
  store.topUpTimestamps.set(walletKey, events);
  return Math.max(0, TOP_UP_MAX_PER_WINDOW - events.length);
}

export function checkCheckoutRateLimit(sessionId: string): RateLimitCheck {
  const store = getStore();
  const now = Date.now();
  const events = pruneWindow(
    store.checkoutTimestamps,
    sessionId,
    CHECKOUT_WINDOW_MS,
    now,
  );
  if (events.length >= CHECKOUT_MAX_PER_WINDOW) {
    const oldest = events[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + CHECKOUT_WINDOW_MS - now) / 1_000),
    );
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }
  return {
    allowed: true,
    remaining: CHECKOUT_MAX_PER_WINDOW - events.length,
    retryAfterSeconds: 0,
  };
}

export function recordCheckoutEvent(sessionId: string): void {
  const store = getStore();
  const now = Date.now();
  const events = pruneWindow(
    store.checkoutTimestamps,
    sessionId,
    CHECKOUT_WINDOW_MS,
    now,
  );
  events.push(now);
  store.checkoutTimestamps.set(sessionId, events);
}

// ---------------------------------------------------------------------------
// Pending External Wallet Activation Message Digest Registry (Relayer Co-Sign Safety)
// ---------------------------------------------------------------------------

export function hashSerializedMessage(messageBytes: Uint8Array): string {
  return crypto.createHash("sha256").update(messageBytes).digest("hex");
}

export function registerPendingWalletActivation(
  walletAddress: string,
  l1MessageBytes: Uint8Array,
  erMessageBytes: Uint8Array | null,
): void {
  const store = getStore();
  store.pendingActivations.set(walletAddress, {
    walletAddress,
    l1MessageHashHex: hashSerializedMessage(l1MessageBytes),
    erMessageHashHex: erMessageBytes ? hashSerializedMessage(erMessageBytes) : null,
    createdAtMs: Date.now(),
  });
}

export function verifyPendingWalletActivationMessage(
  walletAddress: string,
  kind: "l1" | "er",
  messageBytes: Uint8Array,
): boolean {
  const store = getStore();
  const entry = store.pendingActivations.get(walletAddress);
  if (!entry) return false;
  if (Date.now() - entry.createdAtMs > PENDING_ACTIVATE_TTL_MS) {
    store.pendingActivations.delete(walletAddress);
    return false;
  }
  const actual = hashSerializedMessage(messageBytes);
  if (kind === "l1") {
    return actual === entry.l1MessageHashHex;
  }
  return entry.erMessageHashHex !== null && actual === entry.erMessageHashHex;
}

export function clearPendingWalletActivation(walletAddress: string): void {
  getStore().pendingActivations.delete(walletAddress);
}
