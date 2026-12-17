import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { utils as anchorUtils, type Idl } from "@coral-xyz/anchor";
import { Keypair } from "@solana/web3.js";
import {
  DEFAULT_MAGICBLOCK_ER_FALLBACK_URL,
  DEFAULT_MAGICBLOCK_PAYMENTS_API_URL,
  DEFAULT_MAGICBLOCK_TEE_RPC_URL,
  DEFAULT_SOLANA_DEVNET_RPC_URL,
  deploymentConfigSchema,
  type DeploymentConfig,
  type ExecutionRail,
} from "@tapmaybe/shared";
import { TapMaybeApiError } from "./http";

export interface RuntimeEndpoints {
  readonly devnetRpcUrl: string;
  readonly teeRpcUrl: string;
  readonly erFallbackRpcUrl: string;
  readonly paymentsApiUrl: string;
  readonly appUrl: string;
}

export interface DemoCardKeyEntry {
  readonly index: number;
  readonly walletAddress: string;
  readonly keypair: Keypair;
  readonly usdcAta: string;
  readonly sessions: Record<ExecutionRail, string>;
}

export type SystemWalletRole =
  | "authority"
  | "relayer"
  | "merchantWallet"
  | "platformFeeAccount"
  | "poolOwner"
  | "escrowOwner"
  | "faucetOwner";

interface CachedFile<T> {
  filePath: string;
  mtimeMs: number;
  value: T;
}

interface ConfigCacheStore {
  deployment?: CachedFile<DeploymentConfig>;
  inlineDeploymentRaw?: string;
  inlineDeployment?: DeploymentConfig;
  idl?: CachedFile<Idl>;
  demoCards?: CachedFile<DemoCardKeyEntry[]>;
  relayerKeypair?: Keypair;
  systemWallets?: CachedFile<Map<string, Keypair>>;
  sessionSecret?: string;
}

const globalRef = globalThis as unknown as {
  __tapmaybeConfigCache?: ConfigCacheStore;
};

function getCache(): ConfigCacheStore {
  if (!globalRef.__tapmaybeConfigCache) {
    globalRef.__tapmaybeConfigCache = {};
  }
  return globalRef.__tapmaybeConfigCache;
}

/**
 * Resolves candidate repo root directories whether Next.js starts in repo root or `apps/web`.
 */
function getCandidateRoots(): string[] {
  const cwd = process.cwd();
  const candidates = [
    cwd,
    path.resolve(cwd, ".."),
    path.resolve(cwd, "../.."),
    path.resolve(cwd, "../../.."),
  ];
  return Array.from(new Set(candidates));
}

function findExistingFile(relativeOrAbsoluteCandidates: string[]): string | null {
  for (const candidate of relativeOrAbsoluteCandidates) {
    if (!candidate) continue;
    const expanded = candidate.startsWith("~/")
      ? path.join(os.homedir(), candidate.slice(2))
      : candidate;
    if (path.isAbsolute(expanded)) {
      if (fs.existsSync(expanded) && fs.statSync(expanded).isFile()) {
        return expanded;
      }
      continue;
    }
    for (const root of getCandidateRoots()) {
      const resolved = path.resolve(root, expanded);
      if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
        return resolved;
      }
    }
  }
  return null;
}

function parseSecretKeyBytes(input: unknown): Uint8Array {
  if (input instanceof Uint8Array) {
    if (input.length === 64) return input;
    throw new Error(`Invalid keypair byte length: ${input.length}`);
  }

  if (Array.isArray(input)) {
    const bytes = Uint8Array.from(
      input.map((v) => {
        if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > 255) {
          throw new Error("Keypair array must contain integers 0..255");
        }
        return v;
      }),
    );
    if (bytes.length !== 64) {
      throw new Error(`Expected 64-byte secret key array, got ${bytes.length}`);
    }
    return bytes;
  }

  if (typeof input === "string") {
    const trimmed = input.trim();
    if (!trimmed) {
      throw new Error("Empty keypair string");
    }
    if (trimmed.startsWith("[")) {
      return parseSecretKeyBytes(JSON.parse(trimmed) as unknown);
    }
    if (trimmed.startsWith("{")) {
      return parseSecretKeyBytes(JSON.parse(trimmed) as unknown);
    }
    const decoded = anchorUtils.bytes.bs58.decode(trimmed);
    if (decoded.length !== 64) {
      throw new Error(`Expected 64-byte base58 secret key, got ${decoded.length}`);
    }
    return decoded;
  }

  if (input && typeof input === "object") {
    const obj = input as Record<string, unknown>;
    const nested =
      obj.secretKey ?? obj.secret_key ?? obj.privateKey ?? obj.keypair ?? obj.secret;
    if (nested !== undefined) {
      return parseSecretKeyBytes(nested);
    }
  }

  throw new Error("Unsupported keypair encoding");
}

function parseKeypairFromUnknown(input: unknown): Keypair {
  return Keypair.fromSecretKey(parseSecretKeyBytes(input));
}

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

export function getRuntimeEndpoints(): RuntimeEndpoints {
  return {
    devnetRpcUrl: stripTrailingSlash(
      process.env.SOLANA_DEVNET_RPC_URL?.trim() || DEFAULT_SOLANA_DEVNET_RPC_URL,
    ),
    teeRpcUrl: stripTrailingSlash(
      process.env.MAGICBLOCK_TEE_RPC_URL?.trim() || DEFAULT_MAGICBLOCK_TEE_RPC_URL,
    ),
    erFallbackRpcUrl: stripTrailingSlash(
      process.env.MAGICBLOCK_ER_FALLBACK_URL?.trim() ||
        DEFAULT_MAGICBLOCK_ER_FALLBACK_URL,
    ),
    paymentsApiUrl: stripTrailingSlash(
      process.env.MAGICBLOCK_PAYMENTS_API_URL?.trim() ||
        DEFAULT_MAGICBLOCK_PAYMENTS_API_URL,
    ),
    appUrl: stripTrailingSlash(
      process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000",
    ),
  };
}

/**
 * Loads and validates `scripts/devnet/deployment.json` (or `TAPMAYBE_DEPLOYMENT_JSON`).
 * Automatically hot-reloads when the file on disk changes.
 */
export function getDeploymentConfig(): DeploymentConfig {
  const cache = getCache();
  const inlineRaw = process.env.TAPMAYBE_DEPLOYMENT_JSON?.trim();
  if (inlineRaw) {
    if (cache.inlineDeployment && cache.inlineDeploymentRaw === inlineRaw) {
      return cache.inlineDeployment;
    }
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(inlineRaw) as unknown;
    } catch {
      throw new TapMaybeApiError(
        "INTERNAL_ERROR",
        "TAPMAYBE_DEPLOYMENT_JSON contains invalid JSON",
        500,
        false,
      );
    }
    const validated = deploymentConfigSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new TapMaybeApiError(
        "INTERNAL_ERROR",
        `Invalid TAPMAYBE_DEPLOYMENT_JSON: ${validated.error.issues[0]?.message ?? "schema mismatch"}`,
        500,
        false,
      );
    }
    cache.inlineDeploymentRaw = inlineRaw;
    cache.inlineDeployment = validated.data;
    return validated.data;
  }

  const filePath = findExistingFile([
    process.env.TAPMAYBE_DEPLOYMENT_PATH?.trim() ?? "",
    "scripts/devnet/deployment.json",
    "../../scripts/devnet/deployment.json",
  ]);

  if (!filePath) {
    throw new TapMaybeApiError(
      "RPC_UNAVAILABLE",
      "Devnet deployment manifest (scripts/devnet/deployment.json) is not provisioned yet.",
      503,
      true,
    );
  }

  const stat = fs.statSync(filePath);
  if (
    cache.deployment &&
    cache.deployment.filePath === filePath &&
    cache.deployment.mtimeMs === stat.mtimeMs
  ) {
    return cache.deployment.value;
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
  } catch {
    throw new TapMaybeApiError(
      "INTERNAL_ERROR",
      "Failed to parse scripts/devnet/deployment.json",
      500,
      false,
    );
  }

  const validated = deploymentConfigSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new TapMaybeApiError(
      "INTERNAL_ERROR",
      `Deployment manifest schema mismatch: ${validated.error.issues[0]?.message ?? "invalid format"}`,
      500,
      false,
    );
  }

  cache.deployment = {
    filePath,
    mtimeMs: stat.mtimeMs,
    value: validated.data,
  };
  return validated.data;
}

export function tryGetDeploymentConfig(): DeploymentConfig | null {
  try {
    return getDeploymentConfig();
  } catch {
    return null;
  }
}

/**
 * Loads the synced Anchor IDL (`packages/shared/src/idl/tapmaybe.json`) with mtime caching.
 */
export function getTapMaybeIdl(): Idl | null {
  const cache = getCache();
  const filePath = findExistingFile([
    "packages/shared/src/idl/tapmaybe.json",
    "../../packages/shared/src/idl/tapmaybe.json",
    "target/idl/tapmaybe.json",
    "../../target/idl/tapmaybe.json",
  ]);
  if (!filePath) {
    return null;
  }

  const stat = fs.statSync(filePath);
  if (
    cache.idl &&
    cache.idl.filePath === filePath &&
    cache.idl.mtimeMs === stat.mtimeMs
  ) {
    return cache.idl.value;
  }

  try {
    const raw = JSON.parse(fs.readFileSync(filePath, "utf8")) as Idl;
    cache.idl = { filePath, mtimeMs: stat.mtimeMs, value: raw };
    return raw;
  } catch {
    return null;
  }
}

function loadSystemWalletsMap(): Map<string, Keypair> {
  const cache = getCache();
  const inlineEnv = process.env.TAPMAYBE_WALLETS_JSON?.trim();
  const result = new Map<string, Keypair>();

  const registerFromObject = (raw: unknown): void => {
    if (!raw || typeof raw !== "object") return;
    const obj = raw as Record<string, unknown>;
    const entries: Array<[string, unknown]> = Array.isArray(raw)
      ? raw.map((item, idx) => [String(idx), item])
      : Object.entries(obj);

    for (const [key, value] of entries) {
      try {
        const kp = parseKeypairFromUnknown(value);
        result.set(key, kp);
        result.set(kp.publicKey.toBase58(), kp);
      } catch {
        // Ignore non-keypair metadata fields like deployedAtIso or cluster
      }
    }
  };

  if (inlineEnv) {
    try {
      registerFromObject(JSON.parse(inlineEnv) as unknown);
      return result;
    } catch {
      // Fall through to file lookup
    }
  }

  const filePath = findExistingFile([
    ".tapmaybe-keys/wallets.json",
    "../../.tapmaybe-keys/wallets.json",
  ]);
  if (!filePath) {
    return result;
  }

  const stat = fs.statSync(filePath);
  if (
    cache.systemWallets &&
    cache.systemWallets.filePath === filePath &&
    cache.systemWallets.mtimeMs === stat.mtimeMs
  ) {
    return cache.systemWallets.value;
  }

  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
    registerFromObject(parsed);
  } catch {
    // Non-fatal: fallback to relayer keypair
  }

  cache.systemWallets = { filePath, mtimeMs: stat.mtimeMs, value: result };
  return result;
}

/**
 * Resolves the server-only relayer/authority keypair without ever exposing secret bytes.
 */
export function getRelayerKeypair(): Keypair {
  const cache = getCache();
  if (cache.relayerKeypair) {
    return cache.relayerKeypair;
  }

  const envSecret =
    process.env.TAPMAYBE_RELAYER_KEYPAIR_JSON?.trim() ||
    process.env.RELAYER_KEYPAIR_JSON?.trim();

  if (envSecret) {
    const kp = parseKeypairFromUnknown(envSecret);
    cache.relayerKeypair = kp;
    return kp;
  }

  const keypairFile = findExistingFile([
    process.env.SOLANA_KEYPAIR_PATH?.trim() ?? "",
    process.env.SOLANA_WALLET_PATH?.trim() ?? "",
    path.join(os.homedir(), ".config/solana/id.json"),
  ]);
  if (keypairFile) {
    const raw = fs.readFileSync(keypairFile, "utf8");
    const kp = parseKeypairFromUnknown(raw);
    cache.relayerKeypair = kp;
    return kp;
  }

  const wallets = loadSystemWalletsMap();
  const fromWallets =
    wallets.get("relayer") ?? wallets.get("authority") ?? wallets.get("relayerWallet");
  if (fromWallets) {
    cache.relayerKeypair = fromWallets;
    return fromWallets;
  }

  throw new TapMaybeApiError(
    "INTERNAL_ERROR",
    "Server relayer keypair is not configured.",
    500,
    false,
  );
}

/**
 * Looks up a system wallet keypair (e.g. `faucetOwner`) by role or pubkey from `.tapmaybe-keys/wallets.json`.
 */
export function getSystemKeypair(
  role: SystemWalletRole,
  expectedPubkey?: string,
): Keypair | null {
  const wallets = loadSystemWalletsMap();
  if (expectedPubkey) {
    const byPubkey = wallets.get(expectedPubkey);
    if (byPubkey) return byPubkey;
  }

  const aliases: Record<SystemWalletRole, string[]> = {
    authority: ["authority", "relayer", "relayerWallet"],
    relayer: ["relayer", "authority", "relayerWallet"],
    merchantWallet: ["merchantWallet", "merchant_wallet", "merchant"],
    platformFeeAccount: ["platformFeeAccount", "platform_fee_account", "feeVault", "fee_vault"],
    poolOwner: ["poolOwner", "pool_owner", "rewardPoolOwner"],
    escrowOwner: ["escrowOwner", "escrow_owner", "escrow"],
    faucetOwner: ["faucetOwner", "faucet_owner", "faucet"],
  };

  for (const alias of aliases[role]) {
    const found = wallets.get(alias);
    if (found) return found;
  }

  // Check if relayer itself matches expectedPubkey
  try {
    const relayer = getRelayerKeypair();
    if (!expectedPubkey || relayer.publicKey.toBase58() === expectedPubkey) {
      return relayer;
    }
  } catch {
    // Ignore
  }

  return null;
}

/**
 * Looks up any named wallet keypair directly from `.tapmaybe-keys/wallets.json`
 * (e.g. `erAsiaFaucetOwner`, `l1FaucetOwner`).
 */
export function getNamedSystemKeypair(name: string): Keypair | null {
  const wallets = loadSystemWalletsMap();
  return wallets.get(name) ?? null;
}

function extractRawDemoKeypairs(parsed: unknown): Keypair[] {
  let list: unknown[] = [];
  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    const candidate = obj.cards ?? obj.demoCards ?? obj.demo_cards ?? obj.keypairs;
    if (Array.isArray(candidate)) {
      list = candidate;
    }
  }
  const keypairs: Keypair[] = [];
  for (const item of list) {
    try {
      keypairs.push(parseKeypairFromUnknown(item));
    } catch {
      // Skip malformed entries
    }
  }
  return keypairs;
}

/**
 * Loads the 16 pre-delegated Devnet Demo Card keypairs paired with `deployment.json`.
 */
export function getDemoCardPool(): DemoCardKeyEntry[] {
  const deployment = getDeploymentConfig();
  const cache = getCache();

  const buildEntries = (keypairs: Keypair[]): DemoCardKeyEntry[] => {
    const byPubkey = new Map<string, Keypair>();
    for (const kp of keypairs) {
      byPubkey.set(kp.publicKey.toBase58(), kp);
    }

    const entries: DemoCardKeyEntry[] = [];
    for (const card of deployment.demoCards) {
      const kp = byPubkey.get(card.walletAddress) ?? keypairs[card.index];
      if (!kp) continue;
      if (kp.publicKey.toBase58() !== card.walletAddress) {
        continue;
      }
      entries.push({
        index: card.index,
        walletAddress: card.walletAddress,
        keypair: kp,
        usdcAta: card.usdcAta,
        sessions: card.sessions,
      });
    }
    return entries;
  };

  const envRaw = process.env.TAPMAYBE_DEMO_POOL_KEYPAIRS_JSON?.trim();
  if (envRaw) {
    try {
      const parsed = JSON.parse(envRaw) as unknown;
      const entries = buildEntries(extractRawDemoKeypairs(parsed));
      if (entries.length > 0) {
        return entries;
      }
    } catch {
      throw new TapMaybeApiError(
        "INTERNAL_ERROR",
        "TAPMAYBE_DEMO_POOL_KEYPAIRS_JSON is malformed",
        500,
        false,
      );
    }
  }

  const filePath = findExistingFile([
    ".tapmaybe-keys/demo-cards.json",
    "../../.tapmaybe-keys/demo-cards.json",
  ]);
  if (!filePath) {
    throw new TapMaybeApiError(
      "RPC_UNAVAILABLE",
      "Demo card keypool (.tapmaybe-keys/demo-cards.json) is not provisioned yet.",
      503,
      true,
    );
  }

  const stat = fs.statSync(filePath);
  if (
    cache.demoCards &&
    cache.demoCards.filePath === filePath &&
    cache.demoCards.mtimeMs === stat.mtimeMs
  ) {
    return cache.demoCards.value;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
  } catch {
    throw new TapMaybeApiError(
      "INTERNAL_ERROR",
      "Failed to parse .tapmaybe-keys/demo-cards.json",
      500,
      false,
    );
  }

  const entries = buildEntries(extractRawDemoKeypairs(parsed));
  if (entries.length === 0) {
    throw new TapMaybeApiError(
      "INTERNAL_ERROR",
      "No Demo Card keypairs match deployment.json entries",
      500,
      false,
    );
  }

  cache.demoCards = { filePath, mtimeMs: stat.mtimeMs, value: entries };
  return entries;
}

export function tryGetDemoCardPool(): DemoCardKeyEntry[] {
  try {
    return getDemoCardPool();
  } catch {
    return [];
  }
}

/**
 * Returns the HMAC-SHA256 secret used to sign `tapmaybe_sid` cookies.
 */
export function getSessionSecret(): string {
  const cache = getCache();
  if (cache.sessionSecret) {
    return cache.sessionSecret;
  }

  const envSecret = process.env.TAPMAYBE_SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    cache.sessionSecret = envSecret;
    return envSecret;
  }

  // Deterministic local dev derivation so cookies survive Next.js hot reloads
  let seedMaterial = "tapmaybe-local-dev-session-secret";
  try {
    seedMaterial = `tapmaybe-session:${getRelayerKeypair().publicKey.toBase58()}`;
  } catch {
    seedMaterial = `tapmaybe-ephemeral:${crypto.randomBytes(32).toString("hex")}`;
  }

  const derived = crypto.createHash("sha256").update(seedMaterial).digest("hex");
  cache.sessionSecret = derived;
  return derived;
}
