import crypto from "node:crypto";
import {
  getAuthToken,
  verifyTeeIntegrity,
} from "@magicblock-labs/ephemeral-rollups-sdk";
import type { Keypair } from "@solana/web3.js";
import { MAGICBLOCK_STATUS_API_URL } from "@tapmaybe/shared";
import { getRuntimeEndpoints } from "./config";
import { redactSecrets } from "./http";

const PRIVATE_PAYMENTS_CLUSTER = "devnet-private" as const;
const TEE_ATTESTATION_TTL_MS = 10 * 60 * 1_000;
const TEE_ATTESTATION_RETRY_MS = 60 * 1_000;
const TEE_TOKEN_SAFETY_MARGIN_MS = 5 * 60 * 1_000;
const STATUS_CACHE_TTL_MS = 15 * 1_000;

// PKCS#8 DER prefix for a raw 32-byte Ed25519 private seed (RFC 8410)
const ED25519_PKCS8_PREFIX = Buffer.from(
  "302e020100300506032b657004220420",
  "hex",
);

export interface TeeAttestationState {
  verified: boolean;
  checkedAtIso: string | null;
  checkedAtMs: number;
  error?: string;
}

export interface TeeTokenEntry {
  token: string;
  expiresAt: number;
}

export interface MagicBlockRegionLiveStatus {
  er: boolean;
  vrfOracle: boolean;
  pricingOracle?: boolean;
  rpcRouter?: boolean;
}

export interface MagicBlockServiceStatus {
  fetchedAtMs: number;
  tee: MagicBlockRegionLiveStatus;
  asia: MagicBlockRegionLiveStatus;
}

export interface PrivatePaymentsBalanceResult {
  address: string;
  mint: string;
  ata: string;
  location: "base" | "ephemeral";
  balanceRaw: number;
  delegationStatus?: string;
  delegationValidator?: string | null;
}

export interface PrivateDepositTxResult {
  transactionBase64: string;
  sendTo: string;
  recentBlockhash: string;
  lastValidBlockHeight: number;
  validator?: string;
}

interface TeeAuthCacheStore {
  attestation: TeeAttestationState;
  attestationInFlight: Promise<TeeAttestationState> | null;
  tokens: Map<string, TeeTokenEntry>;
  tokenInFlight: Map<string, Promise<TeeTokenEntry>>;
  serviceStatus: MagicBlockServiceStatus | null;
  serviceStatusInFlight: Promise<MagicBlockServiceStatus | null> | null;
}

const globalRef = globalThis as unknown as {
  __tapmaybeTeeAuthCache?: TeeAuthCacheStore;
};

function getCache(): TeeAuthCacheStore {
  if (!globalRef.__tapmaybeTeeAuthCache) {
    globalRef.__tapmaybeTeeAuthCache = {
      attestation: {
        verified: false,
        checkedAtIso: null,
        checkedAtMs: 0,
      },
      attestationInFlight: null,
      tokens: new Map<string, TeeTokenEntry>(),
      tokenInFlight: new Map<string, Promise<TeeTokenEntry>>(),
      serviceStatus: null,
      serviceStatusInFlight: null,
    };
  }
  return globalRef.__tapmaybeTeeAuthCache;
}

/**
 * Signs an arbitrary UTF-8/binary message with a Solana Keypair using Node's native Ed25519.
 */
export function signEd25519Message(
  keypair: Keypair,
  message: Uint8Array,
): Uint8Array {
  const seed = Buffer.from(keypair.secretKey.subarray(0, 32));
  const privateKey = crypto.createPrivateKey({
    key: Buffer.concat([ED25519_PKCS8_PREFIX, seed]),
    format: "der",
    type: "pkcs8",
  });
  const signature = crypto.sign(null, Buffer.from(message), privateKey);
  return new Uint8Array(signature);
}

/**
 * Verifies the Intel TDX hardware attestation quote on `devnet-tee.magicblock.app`
 * using `verifyTeeIntegrity` with a 10-minute positive cache and 60s error retry.
 */
export async function verifyTeeEnclave(
  force = false,
): Promise<TeeAttestationState> {
  const cache = getCache();
  const now = Date.now();
  const ttl = cache.attestation.verified
    ? TEE_ATTESTATION_TTL_MS
    : TEE_ATTESTATION_RETRY_MS;

  if (!force && cache.attestation.checkedAtMs > 0 && now - cache.attestation.checkedAtMs < ttl) {
    return cache.attestation;
  }

  if (cache.attestationInFlight) {
    return cache.attestationInFlight;
  }

  const { teeRpcUrl } = getRuntimeEndpoints();
  const run = (async (): Promise<TeeAttestationState> => {
    try {
      await Promise.race([
        verifyTeeIntegrity(teeRpcUrl),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("TEE integrity probe timed out")), 4_500),
        ),
      ]);
      const next: TeeAttestationState = {
        verified: true,
        checkedAtIso: new Date().toISOString(),
        checkedAtMs: Date.now(),
      };
      cache.attestation = next;
      return next;
    } catch (err) {
      const message = redactSecrets(
        err instanceof Error ? err.message : "TEE integrity verification failed",
      );
      const next: TeeAttestationState = {
        verified: false,
        checkedAtIso: new Date().toISOString(),
        checkedAtMs: Date.now(),
        error: message,
      };
      cache.attestation = next;
      return next;
    } finally {
      cache.attestationInFlight = null;
    }
  })();

  cache.attestationInFlight = run;
  return run;
}

export function getCachedTeeAttestation(): TeeAttestationState {
  return getCache().attestation;
}

/**
 * Acquires and caches a MagicBlock Intel TDX PER JWT token via `/auth/challenge` & `/auth/login`.
 */
export async function getTeeAuthToken(
  keypair: Keypair,
  forceRefresh = false,
): Promise<TeeTokenEntry> {
  const cache = getCache();
  const pubkeyStr = keypair.publicKey.toBase58();
  const now = Date.now();

  if (!forceRefresh) {
    const cached = cache.tokens.get(pubkeyStr);
    if (cached && cached.expiresAt - TEE_TOKEN_SAFETY_MARGIN_MS > now) {
      return cached;
    }
  }

  const existingPromise = cache.tokenInFlight.get(pubkeyStr);
  if (existingPromise) {
    return existingPromise;
  }

  const { teeRpcUrl } = getRuntimeEndpoints();
  const authPromise = (async (): Promise<TeeTokenEntry> => {
    try {
      const result = await Promise.race([
        getAuthToken(teeRpcUrl, keypair.publicKey, async (msg: Uint8Array) =>
          signEd25519Message(keypair, msg),
        ),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("TEE auth challenge/login timed out")), 3_000),
        ),
      ]);
      const entry: TeeTokenEntry = {
        token: result.token,
        expiresAt: result.expiresAt,
      };
      cache.tokens.set(pubkeyStr, entry);
      return entry;
    } catch (err) {
      const msg = redactSecrets(
        err instanceof Error ? err.message : "TEE auth failed",
      );
      throw new Error(`TEE authentication failed for ${pubkeyStr.slice(0, 6)}: ${msg}`);
    } finally {
      cache.tokenInFlight.delete(pubkeyStr);
    }
  })();

  cache.tokenInFlight.set(pubkeyStr, authPromise);
  return authPromise;
}

export function invalidateTeeToken(pubkeyBase58: string): void {
  getCache().tokens.delete(pubkeyBase58);
}

/**
 * Builds authenticated TEE HTTP and WebSocket URLs.
 * SECURITY: Never log or return these URLs in API responses.
 */
export function buildAuthenticatedTeeUrls(token: string): {
  httpUrl: string;
  wsUrl: string;
} {
  const { teeRpcUrl } = getRuntimeEndpoints();
  const encoded = encodeURIComponent(token);
  const httpUrl = `${teeRpcUrl}?token=${encoded}`;
  const wsBase = teeRpcUrl.replace(/^https:\/\//i, "wss://").replace(/^http:\/\//i, "ws://");
  const wsUrl = `${wsBase}?token=${encoded}`;
  return { httpUrl, wsUrl };
}

interface RawStatusServer {
  live_status?: {
    er?: boolean;
    vrf_oracle?: boolean;
    pricing_oracle?: boolean;
    rpc_router?: boolean;
  };
}

interface RawStatusResponse {
  environments?: {
    devnet?: {
      regions?: Record<string, { servers?: Record<string, RawStatusServer> }>;
    };
  };
}

function extractRegionStatus(
  region: { servers?: Record<string, RawStatusServer> } | undefined,
): MagicBlockRegionLiveStatus {
  const servers = region?.servers ? Object.values(region.servers) : [];
  if (servers.length === 0) {
    return { er: false, vrfOracle: false };
  }
  const er = servers.some((s) => s.live_status?.er === true);
  const vrfOracle = servers.some((s) => s.live_status?.vrf_oracle === true);
  const pricingOracle = servers.some((s) => s.live_status?.pricing_oracle === true);
  const rpcRouter = servers.some((s) => s.live_status?.rpc_router === true);
  return { er, vrfOracle, pricingOracle, rpcRouter };
}

/**
 * Fetches live MagicBlock service telemetry (`status.magicblock.app/api/services`)
 * with a 15-second cache and 2.5s timeout.
 */
export async function fetchMagicBlockServiceStatus(
  force = false,
): Promise<MagicBlockServiceStatus | null> {
  const cache = getCache();
  if (
    !force &&
    cache.serviceStatus &&
    Date.now() - cache.serviceStatus.fetchedAtMs < STATUS_CACHE_TTL_MS
  ) {
    return cache.serviceStatus;
  }

  if (cache.serviceStatusInFlight) {
    return cache.serviceStatusInFlight;
  }

  const run = (async (): Promise<MagicBlockServiceStatus | null> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2_500);
    try {
      const res = await fetch(MAGICBLOCK_STATUS_API_URL, {
        method: "GET",
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });
      if (!res.ok) return cache.serviceStatus;
      const body = (await res.json()) as RawStatusResponse;
      const regions = body.environments?.devnet?.regions;
      const status: MagicBlockServiceStatus = {
        fetchedAtMs: Date.now(),
        tee: extractRegionStatus(regions?.tee),
        asia: extractRegionStatus(regions?.asia),
      };
      cache.serviceStatus = status;
      return status;
    } catch {
      return cache.serviceStatus;
    } finally {
      clearTimeout(timer);
      cache.serviceStatusInFlight = null;
    }
  })();

  cache.serviceStatusInFlight = run;
  return run;
}

/**
 * Probes Private Payments API health (`https://payments.magicblock.app/health`).
 */
export async function checkPrivatePaymentsHealth(): Promise<{
  ok: boolean;
  latencyMs: number | null;
}> {
  const { paymentsApiUrl } = getRuntimeEndpoints();
  const start = performance.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2_500);
  try {
    const res = await fetch(`${paymentsApiUrl}/health`, {
      method: "GET",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    const latencyMs = Math.round(performance.now() - start);
    if (!res.ok) {
      return { ok: false, latencyMs };
    }
    const json = (await res.json()) as { status?: string };
    return { ok: json.status === "ok", latencyMs };
  } catch {
    return { ok: false, latencyMs: null };
  } finally {
    clearTimeout(timer);
  }
}

interface RawPaymentsBalanceResponse {
  address?: string;
  mint?: string;
  ata?: string;
  location?: "base" | "ephemeral";
  balance?: string | number;
  delegation?: {
    status?: string;
    validator?: string | null;
  };
}

/**
 * Inspects a wallet's SPL balance via MagicBlock Private Payments API
 * ALWAYS passing `cluster: "devnet-private"`.
 */
export async function fetchPrivatePaymentsBalance(params: {
  address: string;
  mint: string;
  teeToken?: string;
  privateRead?: boolean;
}): Promise<PrivatePaymentsBalanceResult | null> {
  const { paymentsApiUrl } = getRuntimeEndpoints();
  const endpoint =
    params.privateRead && params.teeToken
      ? "/v1/spl/private-balance"
      : "/v1/spl/balance";

  const qs = new URLSearchParams({
    address: params.address,
    mint: params.mint,
    cluster: PRIVATE_PAYMENTS_CLUSTER,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2_500);
  try {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (params.teeToken) {
      headers.Authorization = `Bearer ${params.teeToken}`;
    }
    const res = await fetch(`${paymentsApiUrl}${endpoint}?${qs.toString()}`, {
      method: "GET",
      headers,
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const body = (await res.json()) as RawPaymentsBalanceResponse;
    const rawNum = Number(body.balance ?? 0);
    return {
      address: body.address ?? params.address,
      mint: body.mint ?? params.mint,
      ata: body.ata ?? "",
      location: body.location ?? (params.privateRead ? "ephemeral" : "base"),
      balanceRaw: Number.isFinite(rawNum) ? Math.max(0, Math.trunc(rawNum)) : 0,
      delegationStatus: body.delegation?.status,
      delegationValidator: body.delegation?.validator ?? null,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Requests an unsigned shielding deposit transaction from MagicBlock Private Payments API
 * using `cluster: "devnet-private"` and `private: false` so native owner-only TEE eSPL
 * privacy applies without creating a legacy v1 Permission PDA that blocks custom CPIs.
 */
export async function requestPrivatePaymentsDeposit(params: {
  owner: string;
  mint: string;
  amount: number;
  validator?: string;
}): Promise<PrivateDepositTxResult | null> {
  const { paymentsApiUrl } = getRuntimeEndpoints();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3_500);
  try {
    const res = await fetch(`${paymentsApiUrl}/v1/spl/deposit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        owner: params.owner,
        mint: params.mint,
        amount: Math.max(1, Math.trunc(params.amount)),
        cluster: PRIVATE_PAYMENTS_CLUSTER,
        ...(params.validator ? { validator: params.validator } : {}),
        initIfMissing: true,
        initAtasIfMissing: true,
        idempotent: true,
        private: false,
      }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const body = (await res.json()) as Partial<PrivateDepositTxResult>;
    if (!body.transactionBase64) return null;
    return {
      transactionBase64: body.transactionBase64,
      sendTo: body.sendTo ?? "base",
      recentBlockhash: body.recentBlockhash ?? "",
      lastValidBlockHeight: body.lastValidBlockHeight ?? 0,
      validator: body.validator,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
