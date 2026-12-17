import crypto from "node:crypto";
import {
  GetCommitmentSignature,
  delegateSpl,
  ensureMagicAtaDestinationIx,
  magicFeeVaultPdaFromValidator,
  withdrawSpl,
} from "@magicblock-labs/ephemeral-rollups-sdk";
import {
  TOKEN_PROGRAM_ID,
  createApproveInstruction,
  createAssociatedTokenAccountIdempotentInstruction,
  createMintToInstruction,
  createTransferInstruction,
} from "@solana/spl-token";
import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  VersionedTransaction,
  type AccountInfo,
  type AccountMeta,
  type BlockhashWithExpiryBlockHeight,
  type TransactionInstruction,
} from "@solana/web3.js";
import {
  ASIA_ER_VALIDATOR,
  DEFAULT_EPHEMERAL_QUEUE,
  DEFAULT_QUEUE,
  DELEGATION_PROGRAM_ID,
  ECONOMICS_PRESETS,
  INITIAL_DEMO_BALANCE_USDC_MICRO,
  MAGIC_CONTEXT_ID,
  MAGIC_PROGRAM_ID,
  MAX_BALANCE_USDC_MICRO,
  MAX_CUSTOM_ORDER_MICRO_USDC,
  MAX_PROMO_BPS,
  MENU_CATALOG,
  MENU_PRICES_BY_ID,
  MIN_CUSTOM_ORDER_MICRO_USDC,
  OnChainCheckoutStatus,
  PLATFORM_FEE_BPS,
  PROMO_BPS,
  STOCK_BONUS_VALUE_MICRO_USD,
  STOCK_METADATA,
  TEE_VALIDATOR,
  TOP_UP_AMOUNT_USDC_MICRO,
  VRF_ODDS,
  VRF_PROGRAM_ID,
  buildEconomicsConfigDto,
  buildExplorerAddressUrl,
  buildExplorerTxUrl,
  computeCheckoutAccounting,
  computeEstimatedFreeCoffeesCovered,
  computeStockUsdValueMicro,
  deriveCanonicalAta,
  deriveCheckoutSessionPda,
  detectEconomicsPreset,
  findMenuItemBySlug,
  formatMicroUsd,
  formatReceiptNumber,
  formatWithdrawAssetAmount,
  mapOnChainOutcome,
  type BalancesDTO,
  type CheckoutDataDTO,
  type DeploymentConfig,
  type EconomicsConfigDTO,
  type ExecutionRail,
  type FundPoolResponse,
  type GetOrderResponse,
  type GetPaymentLinkResponse,
  type HealthDataDTO,
  type HealthRailStatusDTO,
  type MenuItemDTO,
  type MenuItemSlug,
  type MerchantDashboardResponse,
  type MerchantOrderDTO,
  type MerchantOrderItemDTO,
  type MerchantRevenueDTO,
  type OutcomeKind,
  type PaymentLinkDTO,
  type PosStateDataDTO,
  type PrepareWalletActivateDataDTO,
  type ProofOfWorkStackDTO,
  type RailDeploymentConfig,
  type ReceiptDTO,
  type ReceiptStockRewardDTO,
  type RewardPoolDTO,
  type SessionInfoDTO,
  type StockHoldingDTO,
  type StockSymbol,
  type TopUpDataDTO,
  type UpdateMerchantConfigRequest,
  type UpdateMerchantConfigResponse,
  type WithdrawAssetType,
  type WithdrawMethod,
  type WithdrawResponse,
} from "@tapmaybe/shared";
import {
  buildCreateCustomCheckoutIx,
  buildFundRewardPoolIx,
  buildTapMaybeInstruction,
  buildUpdateMerchantConfigIx,
  decodeCheckoutSession,
  decodeMerchantConfig,
  decodeRewardPool,
  decodeSplTokenAccount,
  deriveProgramIdentityPda,
  type DecodedCheckoutSession,
  type DecodedMerchantConfig,
  type DecodedRewardPool,
  type DecodedSplTokenAccount,
  type InstructionAccountPool,
} from "./borsh";
import {
  acquireOrderPaymentLock,
  findPaymentLinkByIdOrCode,
  getLastEconomicsUpdate,
  getLatestPendingOrder,
  getMerchantCumulativeStats,
  getMerchantMenu,
  getMerchantShopProfile,
  getOrder,
  getPaymentLinkByCode,
  listPaymentLinks,
  listRecentOrders,
  markOrderPaid,
  recordEconomicsUpdate,
  recordPaymentLinkSettlement,
  recordSettledCheckoutMetrics,
  updateMerchantShopProfile,
  updateOrderReceiptProof,
} from "./merchant-store";
import {
  getDemoCardPool,
  getDeploymentConfig,
  getNamedSystemKeypair,
  getRelayerKeypair,
  getRuntimeEndpoints,
  getSystemKeypair,
  tryGetDemoCardPool,
  type DemoCardKeyEntry,
} from "./config";
import { TapMaybeApiError, redactSecrets } from "./http";
import {
  acquireCheckoutLock,
  checkCheckoutRateLimit,
  checkTopUpRateLimit,
  clearPendingWalletActivation,
  generateReceiptId,
  getRecentReceipts,
  getTopUpsRemaining,
  lookupIdempotentReceipt,
  recordCheckoutEvent,
  recordTopUpEvent,
  registerPendingWalletActivation,
  saveReceipt,
  updateReceiptProof,
  verifyPendingWalletActivationMessage,
} from "./receipt-store";
import {
  getActiveSessionCount,
  getDemoCardForSession,
  type ServerSessionRecord,
} from "./session";
import {
  buildAuthenticatedTeeUrls,
  checkPrivatePaymentsHealth,
  fetchMagicBlockServiceStatus,
  fetchPrivatePaymentsBalance,
  getCachedTeeAttestation,
  getTeeAuthToken,
  invalidateTeeToken,
  verifyTeeEnclave,
} from "./tee-auth";

const U64_MAX = BigInt("18446744073709551615");
const BLOCKHASH_CACHE_TTL_MS = 12_000;
const MERCHANT_CONFIG_CACHE_TTL_MS = 5 * 60 * 1_000;
const RAIL_RECOVERY_COOLDOWN_MS = 60_000;
const VRF_POLL_INTERVAL_MS = 40;
const VRF_TIMEOUT_MS = 8_000;
const SLOT_HASHES_PK = new PublicKey("SysvarS1otHashes111111111111111111111111111");
const DELEGATION_PROGRAM_PK = new PublicKey(DELEGATION_PROGRAM_ID);
const MAGIC_PROGRAM_PK = new PublicKey(MAGIC_PROGRAM_ID);
const MAGIC_CONTEXT_PK = new PublicKey(MAGIC_CONTEXT_ID);
const VRF_PROGRAM_PK = new PublicKey(VRF_PROGRAM_ID);

interface CachedTeeConnection {
  connection: Connection;
  token: string;
  expiresAt: number;
}

interface CachedBlockhash {
  value: BlockhashWithExpiryBlockHeight;
  fetchedAtMs: number;
}

interface CachedMerchantConfigEntry {
  config: DecodedMerchantConfig;
  fetchedAtMs: number;
}

interface RailHealthMemory {
  activeRail: ExecutionRail;
  failedAtMs: Partial<Record<ExecutionRail, number>>;
  consecutiveErrors: Record<ExecutionRail, number>;
}

interface SolanaRailRuntimeStore {
  baseConnection: Connection | null;
  asiaConnection: Connection | null;
  teeConnections: Map<string, CachedTeeConnection>;
  blockhashes: Map<string, CachedBlockhash>;
  merchantConfigs: Map<string, CachedMerchantConfigEntry>;
  railHealth: RailHealthMemory;
  externalWalletBalances: Map<string, { usdcMicro: number; updatedAtMs: number }>;
  withdrawLocks: Map<string, number>;
}

const globalRef = globalThis as unknown as {
  __tapmaybeSolanaRailStore?: SolanaRailRuntimeStore;
};

function getRuntimeStore(): SolanaRailRuntimeStore {
  if (!globalRef.__tapmaybeSolanaRailStore) {
    globalRef.__tapmaybeSolanaRailStore = {
      baseConnection: null,
      asiaConnection: null,
      teeConnections: new Map<string, CachedTeeConnection>(),
      blockhashes: new Map<string, CachedBlockhash>(),
      merchantConfigs: new Map<string, CachedMerchantConfigEntry>(),
      railHealth: {
        activeRail: "tee_per",
        failedAtMs: {},
        consecutiveErrors: {
          tee_per: 0,
          er_asia: 0,
          devnet_l1: 0,
        },
      },
      externalWalletBalances: new Map<string, { usdcMicro: number; updatedAtMs: number }>(),
      withdrawLocks: new Map<string, number>(),
    };
  }
  if (!globalRef.__tapmaybeSolanaRailStore.withdrawLocks) {
    globalRef.__tapmaybeSolanaRailStore.withdrawLocks = new Map<string, number>();
  }
  return globalRef.__tapmaybeSolanaRailStore;
}

function toWsUrl(httpUrl: string): string {
  return httpUrl
    .replace(/^https:\/\//i, "wss://")
    .replace(/^http:\/\//i, "ws://");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs),
    ),
  ]);
}

// ---------------------------------------------------------------------------
// Connections & Blockhash Caching
// ---------------------------------------------------------------------------

export function getBaseConnection(): Connection {
  const store = getRuntimeStore();
  if (!store.baseConnection) {
    const { devnetRpcUrl } = getRuntimeEndpoints();
    store.baseConnection = new Connection(devnetRpcUrl, {
      commitment: "confirmed",
      wsEndpoint: toWsUrl(devnetRpcUrl),
    });
  }
  return store.baseConnection;
}

function getAsiaErConnection(): Connection {
  const store = getRuntimeStore();
  if (!store.asiaConnection) {
    const { erFallbackRpcUrl } = getRuntimeEndpoints();
    store.asiaConnection = new Connection(erFallbackRpcUrl, {
      commitment: "confirmed",
      wsEndpoint: toWsUrl(erFallbackRpcUrl),
    });
  }
  return store.asiaConnection;
}

async function getTeeConnectionForKeypair(
  keypair: Keypair,
  forceRefresh = false,
): Promise<{ connection: Connection; token: string }> {
  const store = getRuntimeStore();
  const pk = keypair.publicKey.toBase58();
  const cached = store.teeConnections.get(pk);
  if (
    !forceRefresh &&
    cached &&
    cached.expiresAt - 5 * 60 * 1_000 > Date.now()
  ) {
    return { connection: cached.connection, token: cached.token };
  }

  const { token, expiresAt } = await getTeeAuthToken(keypair, forceRefresh);
  const { httpUrl, wsUrl } = buildAuthenticatedTeeUrls(token);
  const connection = new Connection(httpUrl, {
    commitment: "confirmed",
    wsEndpoint: wsUrl,
  });
  store.teeConnections.set(pk, { connection, token, expiresAt });
  return { connection, token };
}

async function getConnectionForRail(
  rail: ExecutionRail,
  teeSigner?: Keypair,
): Promise<Connection> {
  if (rail === "devnet_l1") {
    return getBaseConnection();
  }
  if (rail === "er_asia") {
    return getAsiaErConnection();
  }
  const signer = teeSigner ?? getRelayerKeypair();
  const { connection } = await getTeeConnectionForKeypair(signer);
  return connection;
}

async function getCachedBlockhash(
  rail: ExecutionRail,
  connection: Connection,
  forceRefresh = false,
): Promise<BlockhashWithExpiryBlockHeight> {
  const store = getRuntimeStore();
  const key = rail;
  const cached = store.blockhashes.get(key);
  if (
    !forceRefresh &&
    cached &&
    Date.now() - cached.fetchedAtMs < BLOCKHASH_CACHE_TTL_MS
  ) {
    return cached.value;
  }
  const latest = await withTimeout(
    connection.getLatestBlockhash("confirmed"),
    4_000,
    `${rail} getLatestBlockhash`,
  );
  store.blockhashes.set(key, { value: latest, fetchedAtMs: Date.now() });
  return latest;
}

function invalidateBlockhash(rail: ExecutionRail): void {
  getRuntimeStore().blockhashes.delete(rail);
}

// ---------------------------------------------------------------------------
// Transparent 3-Tier Rail Failover Management
// ---------------------------------------------------------------------------

function markRailSuccess(rail: ExecutionRail): void {
  const health = getRuntimeStore().railHealth;
  health.consecutiveErrors[rail] = 0;
  delete health.failedAtMs[rail];
}

function markRailFailure(rail: ExecutionRail): void {
  const health = getRuntimeStore().railHealth;
  health.consecutiveErrors[rail] = (health.consecutiveErrors[rail] ?? 0) + 1;
  health.failedAtMs[rail] = Date.now();
  if (rail === "tee_per" && health.consecutiveErrors.tee_per >= 2) {
    health.activeRail = "er_asia";
  } else if (rail === "er_asia" && health.consecutiveErrors.er_asia >= 2) {
    health.activeRail = "devnet_l1";
  }
}

function getOrderedRailsToTry(): ExecutionRail[] {
  const health = getRuntimeStore().railHealth;
  const now = Date.now();

  // Auto-recover back to tee_per after 60s cooldown
  const teeFailedAt = health.failedAtMs.tee_per;
  if (
    health.activeRail !== "tee_per" &&
    (teeFailedAt === undefined || now - teeFailedAt >= RAIL_RECOVERY_COOLDOWN_MS)
  ) {
    health.activeRail = "tee_per";
    health.consecutiveErrors.tee_per = 0;
  }

  if (health.activeRail === "tee_per") {
    return ["tee_per", "er_asia", "devnet_l1"];
  }
  if (health.activeRail === "er_asia") {
    return ["er_asia", "devnet_l1", "tee_per"];
  }
  return ["devnet_l1", "er_asia", "tee_per"];
}

export function getActiveRail(): ExecutionRail {
  return getOrderedRailsToTry()[0]!;
}

function setActiveRail(rail: ExecutionRail): void {
  getRuntimeStore().railHealth.activeRail = rail;
}

// ---------------------------------------------------------------------------
// Transaction Send & Confirm Helpers
// ---------------------------------------------------------------------------

async function sendAndConfirmOnRail(params: {
  rail: ExecutionRail;
  connection: Connection;
  instructions: TransactionInstruction[];
  feePayer: PublicKey;
  signers: Keypair[];
  forceBlockhash?: boolean;
  uniqueTxSalt?: boolean;
}): Promise<string> {
  const attempt = async (forceBlockhash: boolean): Promise<string> => {
    const blockhashInfo = await getCachedBlockhash(
      params.rail,
      params.connection,
      forceBlockhash,
    );
    const tx = new Transaction({
      feePayer: params.feePayer,
      blockhash: blockhashInfo.blockhash,
      lastValidBlockHeight: blockhashInfo.lastValidBlockHeight,
    });
    if (params.uniqueTxSalt !== false) {
      // Zero-cost CU-limit jitter prevents duplicate TX-signature collisions when
      // rapid back-to-back taps/commits/topups share the same cached ER blockhash.
      tx.add(
        ComputeBudgetProgram.setComputeUnitLimit({
          units: 300_000 + crypto.randomInt(1, 100_000),
        }),
      );
    }
    for (const ix of params.instructions) {
      tx.add(ix);
    }

    // Deduplicate signers by pubkey
    const uniqueSigners = Array.from(
      new Map(params.signers.map((s) => [s.publicKey.toBase58(), s])).values(),
    );
    tx.sign(...uniqueSigners);

    const rawTx = tx.serialize();
    const signature = await withTimeout(
      params.connection.sendRawTransaction(rawTx, {
        skipPreflight: params.rail !== "devnet_l1",
        maxRetries: 2,
      }),
      params.rail === "devnet_l1" ? 12_000 : 6_000,
      `${params.rail} sendRawTransaction`,
    );

    const confirmation = await withTimeout(
      params.connection.confirmTransaction(
        {
          signature,
          blockhash: blockhashInfo.blockhash,
          lastValidBlockHeight: blockhashInfo.lastValidBlockHeight,
        },
        "confirmed",
      ),
      params.rail === "devnet_l1" ? 30_000 : 6_000,
      `${params.rail} confirmTransaction`,
    );

    if (confirmation.value.err) {
      throw new Error(
        `Transaction failed on ${params.rail}: ${JSON.stringify(confirmation.value.err)}`,
      );
    }

    return signature;
  };

  try {
    return await attempt(Boolean(params.forceBlockhash));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/Blockhash not found|expired/i.test(msg)) {
      invalidateBlockhash(params.rail);
      return await attempt(true);
    }
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Account Readers & DTO Mappers
// ---------------------------------------------------------------------------

async function fetchMerchantConfigCached(
  deployment: DeploymentConfig,
  rail: ExecutionRail,
  forceRefresh = false,
): Promise<DecodedMerchantConfig | null> {
  const store = getRuntimeStore();
  const railCfg = deployment.rails[rail];
  const key = railCfg.merchantConfigPda;
  const cached = store.merchantConfigs.get(key);
  if (
    !forceRefresh &&
    cached &&
    Date.now() - cached.fetchedAtMs < MERCHANT_CONFIG_CACHE_TTL_MS
  ) {
    return cached.config;
  }

  try {
    const baseConn = getBaseConnection();
    const info = await withTimeout(
      baseConn.getAccountInfo(new PublicKey(railCfg.merchantConfigPda), "confirmed"),
      4_000,
      "fetch MerchantConfig",
    );
    if (!info?.data) return cached?.config ?? null;
    const decoded = decodeMerchantConfig(info.data);
    store.merchantConfigs.set(key, { config: decoded, fetchedAtMs: Date.now() });
    return decoded;
  } catch {
    return cached?.config ?? null;
  }
}

function invalidateMerchantConfigCache(merchantConfigPda?: string): void {
  const store = getRuntimeStore();
  if (merchantConfigPda) {
    store.merchantConfigs.delete(merchantConfigPda);
  } else {
    store.merchantConfigs.clear();
  }
}

function computeAverageMenuPriceMicroUsdc(
  menu: readonly MenuItemDTO[] = getMerchantMenu(),
): number {
  if (!menu.length) return 5_000_000;
  const total = menu.reduce(
    (sum, item) => sum + (item.priceMicroUsdc || item.priceUsdcMicro || 0),
    0,
  );
  return Math.max(500_000, Math.round(total / menu.length));
}

function buildEconomicsFromMerchantCfg(
  merchantCfg: DecodedMerchantConfig | null,
): EconomicsConfigDTO {
  const lastUpdate = getLastEconomicsUpdate();
  return buildEconomicsConfigDto({
    promoBps: merchantCfg?.promoBps ?? PROMO_BPS,
    platformFeeBps: merchantCfg?.platformFeeBps ?? PLATFORM_FEE_BPS,
    freeThreshold: merchantCfg?.freeThreshold ?? VRF_ODDS.freePct,
    stockThreshold:
      merchantCfg?.stockThreshold ?? VRF_ODDS.freePct + VRF_ODDS.stockPct,
    ...lastUpdate,
  });
}

function buildRewardPoolDto(
  pool: DecodedRewardPool | null,
  merchantCfg: DecodedMerchantConfig | null,
  averageItemPriceMicroUsdc?: number,
): RewardPoolDTO {
  const promoBps = merchantCfg?.promoBps ?? PROMO_BPS;
  const freePct = merchantCfg?.freeThreshold ?? VRF_ODDS.freePct;
  const stockThreshold =
    merchantCfg?.stockThreshold ?? VRF_ODDS.freePct + VRF_ODDS.stockPct;
  const stockPct = Math.max(0, stockThreshold - freePct);
  const normalPct = Math.max(0, 100 - stockThreshold);
  const balanceUsdcMicro = pool?.trackedPoolUsdc ?? 0;
  const avgPrice =
    averageItemPriceMicroUsdc ?? computeAverageMenuPriceMicroUsdc();

  return {
    balanceUsdcMicro,
    promoBps,
    platformFeeBps: merchantCfg?.platformFeeBps ?? PLATFORM_FEE_BPS,
    stockBonusValueMicroUsd:
      merchantCfg?.stockBonusValueMicroUsd ?? STOCK_BONUS_VALUE_MICRO_USD,
    estimatedFreeCoffeesCovered: computeEstimatedFreeCoffeesCovered(
      balanceUsdcMicro,
      avgPrice,
    ),
    odds: {
      freePct,
      stockPct,
      normalPct,
      isDemoOdds: detectEconomicsPreset(promoBps, freePct, stockThreshold) === "demo",
    },
    stats: {
      totalCheckouts: pool?.totalCheckouts ?? 0,
      totalFreeWins: pool?.totalFreeWins ?? 0,
      totalStockNvdaxWins: pool?.totalStockNvdaxWins ?? 0,
      totalStockNetxWins: pool?.totalStockNetxWins ?? 0,
      totalNormalPaids: pool?.totalNormalPaids ?? 0,
      totalRebatesPaidUsdcMicro: pool?.totalRebatesPaidUsdc ?? 0,
      totalPromoInflowUsdcMicro: pool?.totalPromoInflowUsdc ?? 0,
      totalFeesCollectedUsdcMicro: pool?.trackedFeeVaultUsdc ?? 0,
      totalMerchantNetUsdcMicro: pool?.trackedMerchantUsdc ?? 0,
    },
  };
}

async function readSplAccountOnRail(params: {
  rail: ExecutionRail;
  ata: PublicKey;
  teeSigner: Keypair;
}): Promise<DecodedSplTokenAccount | null> {
  const { rail, ata, teeSigner } = params;
  const conn = await getConnectionForRail(rail, teeSigner);

  let info: AccountInfo<Buffer> | null;
  try {
    info = await withTimeout(
      conn.getAccountInfo(ata, "confirmed"),
      4_000,
      `${rail} getAccountInfo`,
    );
  } catch (err) {
    if (rail === "tee_per" && /401|403|unauthorized|token/i.test(String(err))) {
      invalidateTeeToken(teeSigner.publicKey.toBase58());
      getRuntimeStore().teeConnections.delete(teeSigner.publicKey.toBase58());
      const freshConn = await getConnectionForRail(rail, teeSigner);
      info = await withTimeout(
        freshConn.getAccountInfo(ata, "confirmed"),
        4_000,
        `${rail} getAccountInfo retry`,
      );
    } else {
      throw err;
    }
  }

  return info?.data ? decodeSplTokenAccount(info.data) : null;
}

function acquireWithdrawLock(lockKey: string): () => void {
  const store = getRuntimeStore();
  const now = Date.now();
  const lockedAt = store.withdrawLocks.get(lockKey);
  if (lockedAt !== undefined && now - lockedAt < 30_000) {
    throw new TapMaybeApiError(
      "CHECKOUT_IN_FLIGHT",
      "A withdrawal is already in progress for this wallet. Please wait a moment.",
      409,
      true,
    );
  }
  store.withdrawLocks.set(lockKey, now);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    store.withdrawLocks.delete(lockKey);
  };
}

function buildStockHoldingDto(
  symbol: StockSymbol,
  mintAddress: string,
  ataAddress: string,
  decoded: DecodedSplTokenAccount | null,
  fallbackRaw = 0,
): StockHoldingDTO {
  const meta = STOCK_METADATA[symbol];
  const amountRaw = decoded ? Number(decoded.amount) : fallbackRaw;
  return {
    symbol,
    companyName: meta.companyName,
    mint: mintAddress,
    amountRaw,
    usdValueMicro: computeStockUsdValueMicro(amountRaw, symbol),
    referencePriceUsdMicro: meta.referencePriceUsdMicro,
    ataAddress,
    isMagicAta: decoded ? decoded.isMagicAta : fallbackRaw > 0,
  };
}

async function readBuyerBalancesAndSession(params: {
  deployment: DeploymentConfig;
  rail: ExecutionRail;
  buyerPubkey: PublicKey;
  demoCardKeypair?: Keypair;
  relayerKeypair: Keypair;
}): Promise<{
  balances: BalancesDTO;
  checkoutSession: DecodedCheckoutSession | null;
  rewardPool: DecodedRewardPool | null;
  usdcTokenAccount: DecodedSplTokenAccount | null;
  checkoutSessionPda: PublicKey;
  isWalletActivatedOnRail: boolean;
}> {
  const { deployment, rail, buyerPubkey, demoCardKeypair, relayerKeypair } = params;
  const railCfg = deployment.rails[rail];
  const programId = new PublicKey(deployment.programId);
  const merchantConfigPda = new PublicKey(railCfg.merchantConfigPda);
  const rewardPoolPda = new PublicKey(railCfg.rewardPoolPda);
  const [checkoutSessionPda] = deriveCheckoutSessionPda(
    merchantConfigPda,
    buyerPubkey,
    programId,
  );

  const usdcMint = new PublicKey(deployment.mints.usdc);
  const nvdaxMint = new PublicKey(deployment.mints.nvdax);
  const netxMint = new PublicKey(deployment.mints.netx);

  const usdcAta = deriveCanonicalAta(buyerPubkey, usdcMint);
  const nvdaxAta = deriveCanonicalAta(buyerPubkey, nvdaxMint);
  const netxAta = deriveCanonicalAta(buyerPubkey, netxMint);

  // On TEE PER, SPL token accounts are owner-private: authenticate as Demo Card owner when available.
  const conn = await getConnectionForRail(
    rail,
    demoCardKeypair ?? relayerKeypair,
  );
  const baseConn = getBaseConnection();

  const fetchErAccounts = async (): Promise<Array<AccountInfo<Buffer> | null>> => {
    try {
      return await withTimeout(
        conn.getMultipleAccountsInfo(
          [rewardPoolPda, checkoutSessionPda, usdcAta, nvdaxAta, netxAta],
          "confirmed",
        ),
        4_000,
        `${rail} getMultipleAccountsInfo`,
      );
    } catch (err) {
      // Retry once on fresh TEE token if unauthorized
      if (rail === "tee_per" && /401|403|unauthorized|token/i.test(String(err))) {
        const authSigner = demoCardKeypair ?? relayerKeypair;
        invalidateTeeToken(authSigner.publicKey.toBase58());
        getRuntimeStore().teeConnections.delete(authSigner.publicKey.toBase58());
        const freshConn = await getConnectionForRail(rail, authSigner);
        return await withTimeout(
          freshConn.getMultipleAccountsInfo(
            [rewardPoolPda, checkoutSessionPda, usdcAta, nvdaxAta, netxAta],
            "confirmed",
          ),
          4_000,
          `${rail} getMultipleAccountsInfo retry`,
        );
      }
      throw err;
    }
  };

  // Read canonical L1 ATAs in parallel with ER accounts so Portfolio displays both ER and L1 balances
  const fetchL1TokenAccounts = async (): Promise<
    Array<AccountInfo<Buffer> | null>
  > => {
    if (rail === "devnet_l1") {
      return [null, null, null, null];
    }
    const keysToFetch = demoCardKeypair
      ? [usdcAta, nvdaxAta, netxAta]
      : [checkoutSessionPda, usdcAta, nvdaxAta, netxAta];
    try {
      const res = await withTimeout(
        baseConn.getMultipleAccountsInfo(keysToFetch, "confirmed"),
        4_000,
        "devnet_l1 getMultipleAccountsInfo",
      );
      return demoCardKeypair ? [null, res[0] ?? null, res[1] ?? null, res[2] ?? null] : res;
    } catch {
      return [null, null, null, null];
    }
  };

  const [infos, l1Infos] = await Promise.all([
    fetchErAccounts(),
    fetchL1TokenAccounts(),
  ]);

  const [poolInfo, sessionInfo, usdcInfo, nvdaxInfo, netxInfo] = infos;
  const [l1SessionInfo, l1UsdcInfo, l1NvdaxInfo, l1NetxInfo] = l1Infos;

  const rewardPool = poolInfo?.data ? decodeRewardPool(poolInfo.data) : null;
  const checkoutSession = sessionInfo?.data
    ? decodeCheckoutSession(sessionInfo.data)
    : null;
  let usdcTokenAccount = usdcInfo?.data ? decodeSplTokenAccount(usdcInfo.data) : null;
  let nvdaxTokenAccount = nvdaxInfo?.data ? decodeSplTokenAccount(nvdaxInfo.data) : null;
  let netxTokenAccount = netxInfo?.data ? decodeSplTokenAccount(netxInfo.data) : null;

  const l1UsdcDecoded =
    rail === "devnet_l1"
      ? usdcTokenAccount
      : l1UsdcInfo?.data
        ? decodeSplTokenAccount(l1UsdcInfo.data)
        : null;
  const l1NvdaxDecoded =
    rail === "devnet_l1"
      ? nvdaxTokenAccount
      : l1NvdaxInfo?.data
        ? decodeSplTokenAccount(l1NvdaxInfo.data)
        : null;
  const l1NetxDecoded =
    rail === "devnet_l1"
      ? netxTokenAccount
      : l1NetxInfo?.data
        ? decodeSplTokenAccount(l1NetxInfo.data)
        : null;

  const l1UsdcMicro = l1UsdcDecoded ? Number(l1UsdcDecoded.amount) : 0;
  const l1NvdaxRaw = l1NvdaxDecoded ? Number(l1NvdaxDecoded.amount) : 0;
  const l1NetxRaw = l1NetxDecoded ? Number(l1NetxDecoded.amount) : 0;

  let isWalletActivatedOnRail = Boolean(demoCardKeypair);

  if (!demoCardKeypair) {
    // External connected wallet inspection
    const hasDelegatedSession =
      checkoutSession !== null &&
      checkoutSession.sessionDelegate.equals(relayerKeypair.publicKey);

    if (rail === "devnet_l1") {
      const hasApproval =
        usdcTokenAccount !== null &&
        usdcTokenAccount.delegate !== null &&
        usdcTokenAccount.delegate.equals(relayerKeypair.publicKey) &&
        usdcTokenAccount.delegatedAmount > BigInt(0);
      isWalletActivatedOnRail = hasDelegatedSession && hasApproval;
    } else {
      // On ER/TEE: check L1 delegation state for CheckoutSession + eATA via Private Payments API / L1
      const ppBalance =
        rail === "tee_per"
          ? await fetchPrivatePaymentsBalance({
              address: buyerPubkey.toBase58(),
              mint: deployment.mints.usdc,
            })
          : null;

      const sessionDelegatedOnL1 =
        l1SessionInfo !== null && l1SessionInfo.owner.equals(DELEGATION_PROGRAM_PK);
      const eataDelegated =
        ppBalance?.delegationStatus === "delegated" ||
        usdcTokenAccount !== null;

      isWalletActivatedOnRail =
        hasDelegatedSession && sessionDelegatedOnL1 && eataDelegated;

      // If not activated yet on ER, show the user's real Devnet L1 balances cleanly
      if (!isWalletActivatedOnRail) {
        if (!usdcTokenAccount && l1UsdcDecoded) {
          usdcTokenAccount = l1UsdcDecoded;
        }
        if (!nvdaxTokenAccount && l1NvdaxDecoded) {
          nvdaxTokenAccount = l1NvdaxDecoded;
        }
        if (!netxTokenAccount && l1NetxDecoded) {
          netxTokenAccount = l1NetxDecoded;
        }
      }
    }
  }

  // Fallback for external wallet on TEE PER where private eATA isn't readable without user's JWT
  const trackedExternal = getRuntimeStore().externalWalletBalances.get(
    buyerPubkey.toBase58(),
  );
  const usdcMicro = usdcTokenAccount
    ? Number(usdcTokenAccount.amount)
    : !demoCardKeypair && isWalletActivatedOnRail && trackedExternal
      ? trackedExternal.usdcMicro
      : 0;

  // For authenticated Demo Cards, a missing ER stock ATA means 0 ER balance (e.g. after full L1 withdraw).
  // Only fall back to lifetime CheckoutSession counters for unauthenticated external wallets on TEE PER.
  const nvdaxFallbackRaw = demoCardKeypair
    ? 0
    : (checkoutSession?.totalNvdaxWonRaw ?? 0);
  const netxFallbackRaw = demoCardKeypair
    ? 0
    : (checkoutSession?.totalNetxWonRaw ?? 0);

  const balances: BalancesDTO = {
    usdcMicro,
    usdcMint: deployment.mints.usdc,
    holdings: {
      nvdax: buildStockHoldingDto(
        "NVDAx",
        deployment.mints.nvdax,
        nvdaxAta.toBase58(),
        nvdaxTokenAccount,
        nvdaxFallbackRaw,
      ),
      netx: buildStockHoldingDto(
        "NETx",
        deployment.mints.netx,
        netxAta.toBase58(),
        netxTokenAccount,
        netxFallbackRaw,
      ),
    },
    l1UsdcMicro,
    l1UsdcFormatted: formatMicroUsd(l1UsdcMicro),
    l1NvdaxRaw,
    l1NetxRaw,
  };

  return {
    balances,
    checkoutSession,
    rewardPool,
    usdcTokenAccount,
    checkoutSessionPda,
    isWalletActivatedOnRail,
  };
}

function buildProofOfWorkDto(
  deployment: DeploymentConfig,
  rail: ExecutionRail,
): ProofOfWorkStackDTO {
  const railCfg = deployment.rails[rail];
  const attestation = getCachedTeeAttestation();
  const validatorIdentity =
    railCfg.validator ??
    (rail === "tee_per"
      ? TEE_VALIDATOR
      : rail === "er_asia"
        ? ASIA_ER_VALIDATOR
        : "DevnetBaseL1");

  return {
    cluster: "devnet",
    executionRail: rail,
    isShieldedTee: rail === "tee_per",
    validatorIdentity,
    teeAttestationVerified: attestation.verified,
    teeAttestationCheckedAtIso: attestation.checkedAtIso,
    programId: deployment.programId,
    programExplorerUrl: buildExplorerAddressUrl(deployment.programId, "devnet"),
    relayerWallet: deployment.authority,
    relayerExplorerUrl: buildExplorerAddressUrl(deployment.authority, "devnet"),
    platformFeeAccount: deployment.platformFeeAccount,
    feeVaultAta: railCfg.feeVaultUsdcAta,
    feeVaultExplorerUrl: buildExplorerAddressUrl(
      deployment.platformFeeAccount,
      "devnet",
    ),
    rewardPoolPda: railCfg.rewardPoolPda,
    rewardPoolExplorerUrl: buildExplorerAddressUrl(railCfg.rewardPoolPda, "devnet"),
    merchantConfigPda: railCfg.merchantConfigPda,
    merchantConfigExplorerUrl: buildExplorerAddressUrl(
      railCfg.merchantConfigPda,
      "devnet",
    ),
    mints: {
      usdc: deployment.mints.usdc,
      nvdax: deployment.mints.nvdax,
      netx: deployment.mints.netx,
    },
  };
}

// ---------------------------------------------------------------------------
// Instruction Builders (Matching PROGRAM_SPEC.md & Dynamic Synced IDL)
// ---------------------------------------------------------------------------

function getFaucetKeypairForRail(
  deployment: DeploymentConfig,
  rail: ExecutionRail,
  relayer: Keypair,
): Keypair {
  const usdcMint = new PublicKey(deployment.mints.usdc);
  const expectedAta = deployment.rails[rail].faucetUsdcAta;
  const primary =
    getSystemKeypair("faucetOwner", deployment.faucetOwner) ?? relayer;
  if (
    deriveCanonicalAta(primary.publicKey, usdcMint).toBase58() === expectedAta
  ) {
    return primary;
  }
  const railNamed =
    rail === "er_asia"
      ? getNamedSystemKeypair("erAsiaFaucetOwner")
      : rail === "devnet_l1"
        ? getNamedSystemKeypair("l1FaucetOwner")
        : null;
  return railNamed ?? primary;
}

function makeAccountPool(params: {
  deployment: DeploymentConfig;
  rail: ExecutionRail;
  payer: PublicKey;
  authority?: PublicKey;
  funder?: PublicKey;
  buyer?: PublicKey;
  checkoutSessionPda?: PublicKey;
  magicFeeVault?: PublicKey;
  stockMint?: PublicKey;
  stockVaultAta?: PublicKey;
  buyerStockAta?: PublicKey;
  funderUsdcAta?: PublicKey;
}): InstructionAccountPool {
  const railCfg: RailDeploymentConfig = params.deployment.rails[params.rail];
  const programId = new PublicKey(params.deployment.programId);
  const merchantConfig = new PublicKey(railCfg.merchantConfigPda);
  const rewardPool = new PublicKey(railCfg.rewardPoolPda);
  const vaultAuthority = new PublicKey(railCfg.vaultAuthorityPda);
  const erFeePayer = new PublicKey(railCfg.erFeePayerPda);
  const usdcMint = new PublicKey(params.deployment.mints.usdc);
  const nvdaxMint = new PublicKey(params.deployment.mints.nvdax);
  const netxMint = new PublicKey(params.deployment.mints.netx);
  const buyer = params.buyer;

  const checkoutSession =
    params.checkoutSessionPda ??
    (buyer
      ? deriveCheckoutSessionPda(merchantConfig, buyer, programId)[0]
      : undefined);

  const oracleQueue = new PublicKey(
    params.rail === "devnet_l1" ? DEFAULT_QUEUE : DEFAULT_EPHEMERAL_QUEUE,
  );
  const validator = railCfg.validator ? new PublicKey(railCfg.validator) : null;

  return {
    programId,
    payer: params.payer,
    authority: params.authority ?? params.payer,
    funder: params.funder ?? params.payer,
    buyer,
    merchantConfig,
    rewardPool,
    checkoutSession,
    delegatedPda: checkoutSession,
    vaultAuthority,
    erFeePayer,
    magicFeeVault: params.magicFeeVault,
    oracleQueue,
    validator,
    escrowUsdcAta: new PublicKey(railCfg.escrowUsdcAta),
    buyerUsdcAta: buyer ? deriveCanonicalAta(buyer, usdcMint) : undefined,
    funderUsdcAta: params.funderUsdcAta ?? new PublicKey(railCfg.faucetUsdcAta),
    merchantUsdcAta: new PublicKey(railCfg.merchantUsdcAta),
    rewardPoolUsdcAta: new PublicKey(railCfg.rewardPoolUsdcAta),
    feeVaultUsdcAta: new PublicKey(railCfg.feeVaultUsdcAta),
    nvdaxVaultAta: new PublicKey(railCfg.nvdaxVaultAta),
    netxVaultAta: new PublicKey(railCfg.netxVaultAta),
    buyerNvdaxAta: buyer ? deriveCanonicalAta(buyer, nvdaxMint) : undefined,
    buyerNetxAta: buyer ? deriveCanonicalAta(buyer, netxMint) : undefined,
    stockVaultAta: params.stockVaultAta,
    buyerStockAta:
      params.buyerStockAta ??
      (buyer && params.stockMint
        ? deriveCanonicalAta(buyer, params.stockMint)
        : undefined),
  };
}

function buildCreateCheckoutIx(
  pool: InstructionAccountPool,
  itemId: number,
): TransactionInstruction {
  const fallbackAccounts: AccountMeta[] = [
    { pubkey: pool.authority!, isSigner: true, isWritable: false },
    { pubkey: pool.merchantConfig!, isSigner: false, isWritable: false },
    { pubkey: pool.checkoutSession!, isSigner: false, isWritable: true },
    { pubkey: pool.buyerUsdcAta!, isSigner: false, isWritable: true },
    { pubkey: pool.escrowUsdcAta!, isSigner: false, isWritable: true },
    { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
  ];
  return buildTapMaybeInstruction({
    instructionName: "create_checkout",
    pool,
    args: { item_id: itemId, itemId },
    fallbackAccounts,
    fallbackArgsBuffer: Buffer.from([itemId & 0xff]),
  });
}

function buildRequestVrfRollIx(
  pool: InstructionAccountPool,
): TransactionInstruction {
  const clientSeed = crypto.randomBytes(32);
  const clientSeedArray = Array.from(clientSeed);
  const fallbackAccounts: AccountMeta[] = [
    { pubkey: pool.payer!, isSigner: true, isWritable: true },
    { pubkey: pool.merchantConfig!, isSigner: false, isWritable: false },
    { pubkey: pool.rewardPool!, isSigner: false, isWritable: false },
    { pubkey: pool.checkoutSession!, isSigner: false, isWritable: true },
    { pubkey: pool.oracleQueue!, isSigner: false, isWritable: true },
    {
      pubkey: deriveProgramIdentityPda(pool.programId),
      isSigner: false,
      isWritable: false,
    },
    { pubkey: VRF_PROGRAM_PK, isSigner: false, isWritable: false },
    { pubkey: SLOT_HASHES_PK, isSigner: false, isWritable: false },
    { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
  ];
  return buildTapMaybeInstruction({
    instructionName: "request_vrf_roll",
    pool,
    args: {
      client_seed: clientSeedArray,
      clientSeed: clientSeedArray,
    },
    fallbackAccounts,
    fallbackArgsBuffer: clientSeed,
  });
}

function buildSettleStockBonusIx(
  pool: InstructionAccountPool,
): TransactionInstruction {
  const fallbackAccounts: AccountMeta[] = [
    { pubkey: pool.payer!, isSigner: true, isWritable: true },
    { pubkey: pool.merchantConfig!, isSigner: false, isWritable: false },
    { pubkey: pool.rewardPool!, isSigner: false, isWritable: true },
    { pubkey: pool.checkoutSession!, isSigner: false, isWritable: true },
    { pubkey: pool.vaultAuthority!, isSigner: false, isWritable: false },
    { pubkey: pool.stockVaultAta!, isSigner: false, isWritable: true },
    { pubkey: pool.buyerStockAta!, isSigner: false, isWritable: true },
    { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
  ];
  return buildTapMaybeInstruction({
    instructionName: "settle_stock_bonus",
    pool,
    args: {},
    fallbackAccounts,
  });
}

function buildCommitReceiptIx(
  pool: InstructionAccountPool,
): TransactionInstruction {
  const magicFeeVault =
    pool.magicFeeVault ??
    (pool.validator
      ? magicFeeVaultPdaFromValidator(pool.validator)
      : SystemProgram.programId);
  const fallbackAccounts: AccountMeta[] = [
    { pubkey: pool.payer!, isSigner: true, isWritable: true },
    { pubkey: pool.merchantConfig!, isSigner: false, isWritable: false },
    { pubkey: pool.rewardPool!, isSigner: false, isWritable: true },
    { pubkey: pool.checkoutSession!, isSigner: false, isWritable: true },
    { pubkey: pool.erFeePayer!, isSigner: false, isWritable: true },
    { pubkey: magicFeeVault, isSigner: false, isWritable: true },
    { pubkey: MAGIC_PROGRAM_PK, isSigner: false, isWritable: false },
    { pubkey: MAGIC_CONTEXT_PK, isSigner: false, isWritable: true },
  ];
  return buildTapMaybeInstruction({
    instructionName: "commit_receipt",
    pool: { ...pool, magicFeeVault },
    args: {},
    fallbackAccounts,
  });
}

function buildCancelStaleCheckoutIx(
  pool: InstructionAccountPool,
): TransactionInstruction {
  const fallbackAccounts: AccountMeta[] = [
    { pubkey: pool.authority!, isSigner: true, isWritable: false },
    { pubkey: pool.merchantConfig!, isSigner: false, isWritable: false },
    { pubkey: pool.checkoutSession!, isSigner: false, isWritable: true },
    { pubkey: pool.vaultAuthority!, isSigner: false, isWritable: false },
    { pubkey: pool.escrowUsdcAta!, isSigner: false, isWritable: true },
    { pubkey: pool.buyerUsdcAta!, isSigner: false, isWritable: true },
    { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
  ];
  return buildTapMaybeInstruction({
    instructionName: "cancel_stale_checkout",
    pool,
    args: {},
    fallbackAccounts,
  });
}

function buildInitSessionIx(
  pool: InstructionAccountPool,
  sessionDelegate: PublicKey,
): TransactionInstruction {
  const fallbackAccounts: AccountMeta[] = [
    { pubkey: pool.payer!, isSigner: true, isWritable: true },
    { pubkey: pool.buyer!, isSigner: true, isWritable: false },
    { pubkey: pool.merchantConfig!, isSigner: false, isWritable: false },
    { pubkey: pool.checkoutSession!, isSigner: false, isWritable: true },
    { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
  ];
  return buildTapMaybeInstruction({
    instructionName: "init_session",
    pool,
    args: {
      session_delegate: sessionDelegate,
      sessionDelegate,
    },
    fallbackAccounts,
    fallbackArgsBuffer: Buffer.from(sessionDelegate.toBytes()),
  });
}

function buildDelegateSessionIx(
  pool: InstructionAccountPool,
  validator: PublicKey,
): TransactionInstruction {
  const fallbackAccounts: AccountMeta[] = [
    { pubkey: pool.payer!, isSigner: true, isWritable: true },
    { pubkey: pool.buyer!, isSigner: false, isWritable: false },
    { pubkey: pool.merchantConfig!, isSigner: false, isWritable: false },
    { pubkey: pool.checkoutSession!, isSigner: false, isWritable: true },
    { pubkey: DELEGATION_PROGRAM_PK, isSigner: false, isWritable: false },
    { pubkey: pool.programId, isSigner: false, isWritable: false },
    { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
  ];
  return buildTapMaybeInstruction({
    instructionName: "delegate_session",
    pool,
    args: { validator },
    fallbackAccounts,
    fallbackArgsBuffer: Buffer.from(validator.toBytes()),
  });
}

// ---------------------------------------------------------------------------
// High-Frequency VRF Watcher (40ms Poll + WebSocket AccountChange Race)
// ---------------------------------------------------------------------------

async function waitForVrfFulfillment(params: {
  connection: Connection;
  checkoutSessionPda: PublicKey;
  expectedNonce: number;
  timeoutMs: number;
}): Promise<DecodedCheckoutSession> {
  const { connection, checkoutSessionPda, expectedNonce, timeoutMs } = params;
  const deadline = Date.now() + timeoutMs;

  return new Promise<DecodedCheckoutSession>((resolve, reject) => {
    let settled = false;
    let subscriptionId: number | null = null;
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    let timeoutTimer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = (): void => {
      if (pollTimer) {
        clearTimeout(pollTimer);
        pollTimer = null;
      }
      if (timeoutTimer) {
        clearTimeout(timeoutTimer);
        timeoutTimer = null;
      }
      if (subscriptionId !== null) {
        const id = subscriptionId;
        subscriptionId = null;
        void connection.removeAccountChangeListener(id).catch(() => undefined);
      }
    };

    const tryResolveFromBuffer = (data: Buffer | Uint8Array | undefined): boolean => {
      if (settled || !data || data.length < 120) return false;
      try {
        const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
        const decoded = decodeCheckoutSession(buf);
        if (
          decoded.status === OnChainCheckoutStatus.Fulfilled &&
          decoded.lastOrderNonce >= expectedNonce
        ) {
          settled = true;
          cleanup();
          resolve(decoded);
          return true;
        }
      } catch {
        // Ignore transient parse errors
      }
      return false;
    };

    timeoutTimer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("VRF_TIMEOUT"));
    }, timeoutMs);

    // Subscribe to WebSocket account push (non-fatal if WS unsupported on a given endpoint)
    try {
      subscriptionId = connection.onAccountChange(
        checkoutSessionPda,
        (accountInfo) => {
          tryResolveFromBuffer(accountInfo.data);
        },
        "confirmed",
      );
    } catch {
      subscriptionId = null;
    }

    // High-frequency 40ms poll racing alongside WebSocket push
    const pollOnce = async (): Promise<void> => {
      if (settled) return;
      try {
        const info = await connection.getAccountInfo(
          checkoutSessionPda,
          "confirmed",
        );
        if (tryResolveFromBuffer(info?.data)) return;
      } catch {
        // Ignore single poll error and keep polling until deadline
      }
      if (!settled && Date.now() < deadline) {
        pollTimer = setTimeout(() => {
          void pollOnce();
        }, VRF_POLL_INTERVAL_MS);
      }
    };

    void pollOnce();
  });
}

// ---------------------------------------------------------------------------
// Non-Blocking Async L1 Commit & Stale Escrow Recovery
// ---------------------------------------------------------------------------

async function dispatchAsyncL1Commit(params: {
  receiptId: string;
  deployment: DeploymentConfig;
  rail: ExecutionRail;
  buyerPubkey: PublicKey;
  checkoutSessionPda: PublicKey;
}): Promise<void> {
  if (params.rail === "devnet_l1") return;
  const relayer = getRelayerKeypair();

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const erConn = await getConnectionForRail(params.rail, relayer);
      const pool = makeAccountPool({
        deployment: params.deployment,
        rail: params.rail,
        payer: relayer.publicKey,
        authority: relayer.publicKey,
        buyer: params.buyerPubkey,
        checkoutSessionPda: params.checkoutSessionPda,
        // Attempt 1 uses delegated er_fee_payer + validator magic_fee_vault;
        // Attempt 2 falls back cleanly to direct payer commit (SystemProgram).
        magicFeeVault: attempt === 1 ? undefined : SystemProgram.programId,
      });

      const commitIx = buildCommitReceiptIx(pool);
      const commitErSig = await sendAndConfirmOnRail({
        rail: params.rail,
        connection: erConn,
        instructions: [commitIx],
        feePayer: relayer.publicKey,
        signers: [relayer],
        forceBlockhash: true,
        uniqueTxSalt: true,
      });

      const baseCommitSig = await withTimeout(
        GetCommitmentSignature(commitErSig, erConn),
        20_000,
        "GetCommitmentSignature",
      );

      // Confirm versioned L1 settlement visibility cleanly (maxSupportedTransactionVersion: 1)
      await getBaseConnection()
        .getTransaction(baseCommitSig, {
          commitment: "confirmed",
          maxSupportedTransactionVersion: 1,
        })
        .catch(() => null);

      const proofPatch = {
        l1CommitSignature: baseCommitSig,
        explorerStatus: "committed" as const,
        explorerUrl: buildExplorerTxUrl(baseCommitSig, "devnet"),
      };
      updateReceiptProof(params.receiptId, proofPatch);
      updateOrderReceiptProof(params.receiptId, proofPatch);
      return;
    } catch (err) {
      if (attempt < 2) {
        await sleep(800);
        continue;
      }
      console.error(
        `[TapMaybe] Async L1 commit fallback to er_only for ${params.receiptId}: ${redactSecrets(
          err instanceof Error ? err.message : String(err),
        )}`,
      );
      const fallbackPatch = {
        explorerStatus: "er_only" as const,
      };
      updateReceiptProof(params.receiptId, fallbackPatch);
      updateOrderReceiptProof(params.receiptId, fallbackPatch);
    }
  }
}

function scheduleCancelStaleCheckout(params: {
  deployment: DeploymentConfig;
  rail: ExecutionRail;
  buyerPubkey: PublicKey;
  checkoutSessionPda: PublicKey;
}): void {
  const delayMs = params.rail === "devnet_l1" ? 12_000 : 4_500;
  setTimeout(() => {
    void (async () => {
      try {
        const relayer = getRelayerKeypair();
        const conn = await getConnectionForRail(params.rail, relayer);
        const info = await conn.getAccountInfo(params.checkoutSessionPda, "confirmed");
        if (!info?.data) return;
        const decoded = decodeCheckoutSession(info.data);
        if (decoded.status !== OnChainCheckoutStatus.PendingVrf) return;

        const pool = makeAccountPool({
          deployment: params.deployment,
          rail: params.rail,
          payer: relayer.publicKey,
          authority: relayer.publicKey,
          buyer: params.buyerPubkey,
          checkoutSessionPda: params.checkoutSessionPda,
        });
        const cancelIx = buildCancelStaleCheckoutIx(pool);
        await sendAndConfirmOnRail({
          rail: params.rail,
          connection: conn,
          instructions: [cancelIx],
          feePayer: relayer.publicKey,
          signers: [relayer],
        });
      } catch (err) {
        console.error(
          `[TapMaybe] Background cancel_stale_checkout failed: ${redactSecrets(
            err instanceof Error ? err.message : String(err),
          )}`,
        );
      }
    })();
  }, delayMs);
}

// ---------------------------------------------------------------------------
// Public Service Operations (Consumed by the 6 App Router Route Handlers)
// ---------------------------------------------------------------------------

/**
 * 3.1 GET /api/health
 */
export async function probeSystemHealth(): Promise<HealthDataDTO> {
  const deployment = getDeploymentConfig();
  const relayer = getRelayerKeypair();

  const [serviceStatus, teeAttestation, paymentsHealth] = await Promise.all([
    fetchMagicBlockServiceStatus(),
    verifyTeeEnclave(),
    checkPrivatePaymentsHealth(),
  ]);

  const probeRailRpc = async (
    rail: ExecutionRail,
  ): Promise<{ healthy: boolean; rpcLatencyMs: number | null }> => {
    const start = performance.now();
    try {
      const conn = await getConnectionForRail(rail, relayer);
      await withTimeout(conn.getSlot("confirmed"), 2_500, `${rail} getSlot`);
      markRailSuccess(rail);
      return { healthy: true, rpcLatencyMs: Math.round(performance.now() - start) };
    } catch {
      return { healthy: false, rpcLatencyMs: null };
    }
  };

  const [teeRpc, asiaRpc, l1Rpc] = await Promise.all([
    probeRailRpc("tee_per"),
    probeRailRpc("er_asia"),
    probeRailRpc("devnet_l1"),
  ]);

  const teeVrfReady = serviceStatus ? serviceStatus.tee.vrfOracle : teeRpc.healthy;
  const asiaVrfReady = serviceStatus ? serviceStatus.asia.vrfOracle : asiaRpc.healthy;

  const teeHealthy =
    teeRpc.healthy &&
    (serviceStatus ? serviceStatus.tee.er && serviceStatus.tee.vrfOracle : true);
  const asiaHealthy =
    asiaRpc.healthy &&
    (serviceStatus ? serviceStatus.asia.er && serviceStatus.asia.vrfOracle : true);
  const l1Healthy = l1Rpc.healthy;

  if (!teeHealthy && !asiaHealthy && !l1Healthy) {
    throw new TapMaybeApiError(
      "RPC_UNAVAILABLE",
      "All Solana Devnet and MagicBlock execution rails are temporarily unreachable.",
      503,
      true,
    );
  }

  const chosenRail: ExecutionRail = teeHealthy
    ? "tee_per"
    : asiaHealthy
      ? "er_asia"
      : "devnet_l1";
  setActiveRail(chosenRail);

  // Read live vault solvency metrics
  const railCfg = deployment.rails[chosenRail];
  const baseConn = getBaseConnection();
  const faucetKeypair = getFaucetKeypairForRail(deployment, chosenRail, relayer);

  const [relayerLamports, poolAndFaucet] = await Promise.all([
    baseConn.getBalance(relayer.publicKey, "confirmed").catch(() => 0),
    (async () => {
      try {
        const railConn = await getConnectionForRail(chosenRail, relayer);
        const faucetConn =
          chosenRail === "tee_per"
            ? await getConnectionForRail("tee_per", faucetKeypair)
            : railConn;
        const [poolInfo, faucetInfo] = await Promise.all([
          withTimeout(
            railConn.getAccountInfo(new PublicKey(railCfg.rewardPoolPda), "confirmed"),
            3_000,
            "health RewardPool",
          ).catch(() => null),
          withTimeout(
            faucetConn.getAccountInfo(new PublicKey(railCfg.faucetUsdcAta), "confirmed"),
            3_000,
            "health FaucetATA",
          ).catch(() => null),
        ]);
        const decodedPool = poolInfo?.data ? decodeRewardPool(poolInfo.data) : null;
        const decodedFaucet = faucetInfo?.data
          ? decodeSplTokenAccount(faucetInfo.data)
          : null;
        return {
          rewardPoolUsdcMicro: decodedPool?.trackedPoolUsdc ?? 0,
          faucetUsdcMicro: decodedFaucet ? Number(decodedFaucet.amount) : 0,
          nvdaxVaultRaw: decodedPool?.trackedNvdaxVaultRaw ?? 0,
          netxVaultRaw: decodedPool?.trackedNetxVaultRaw ?? 0,
        };
      } catch {
        return {
          rewardPoolUsdcMicro: 0,
          faucetUsdcMicro: 0,
          nvdaxVaultRaw: 0,
          netxVaultRaw: 0,
        };
      }
    })(),
  ]);

  const rails: Record<ExecutionRail, HealthRailStatusDTO> = {
    tee_per: {
      healthy: teeHealthy,
      rpcLatencyMs: teeRpc.rpcLatencyMs,
      vrfOracleReady: teeVrfReady,
      teeAttestationVerified: teeAttestation.verified,
      validatorIdentity: deployment.rails.tee_per.validator ?? TEE_VALIDATOR,
    },
    er_asia: {
      healthy: asiaHealthy,
      rpcLatencyMs: asiaRpc.rpcLatencyMs,
      vrfOracleReady: asiaVrfReady,
      validatorIdentity: deployment.rails.er_asia.validator ?? ASIA_ER_VALIDATOR,
    },
    devnet_l1: {
      healthy: l1Healthy,
      rpcLatencyMs: l1Rpc.rpcLatencyMs,
      vrfOracleReady: l1Healthy,
    },
  };

  const relayerSol = Number((relayerLamports / LAMPORTS_PER_SOL).toFixed(4));
  const isFullyHealthy =
    teeHealthy &&
    paymentsHealth.ok &&
    relayerSol >= 0.05 &&
    poolAndFaucet.rewardPoolUsdcMicro >= 5_000_000;

  return {
    status: isFullyHealthy ? "healthy" : "degraded",
    timestampIso: new Date().toISOString(),
    activeRail: chosenRail,
    rails,
    vaultSolvent: {
      relayerSol,
      ...poolAndFaucet,
    },
    demoPool: {
      totalCards: tryGetDemoCardPool().length || deployment.demoCards.length,
      activeSessions: getActiveSessionCount(),
    },
    proofOfWork: {
      programId: deployment.programId,
      relayerWallet: deployment.authority,
      platformFeeAccount: deployment.platformFeeAccount,
    },
  };
}

/**
 * 3.2 GET /api/state (and state snapshot for POST /api/session)
 */
export async function getPosState(
  session: ServerSessionRecord,
  walletQueryOverride?: string,
): Promise<PosStateDataDTO> {
  const deployment = getDeploymentConfig();
  const relayer = getRelayerKeypair();

  // Trigger non-blocking TEE enclave verification if not yet cached
  if (getCachedTeeAttestation().checkedAtMs === 0) {
    void verifyTeeEnclave();
  }

  const effectiveMode =
    walletQueryOverride && session.mode === "wallet"
      ? "wallet"
      : session.mode;

  let demoCard: DemoCardKeyEntry | undefined;
  let walletAddress: string;

  if (effectiveMode === "wallet") {
    walletAddress =
      walletQueryOverride ??
      session.connectedWalletAddress ??
      session.demoWalletAddress;
  } else {
    demoCard = getDemoCardForSession(session);
    walletAddress = demoCard.walletAddress;
  }

  const buyerPubkey = new PublicKey(walletAddress);
  const railsToTry = getOrderedRailsToTry();
  let lastError: unknown;

  for (const rail of railsToTry) {
    try {
      const [merchantCfg, live] = await Promise.all([
        fetchMerchantConfigCached(deployment, rail, true),
        readBuyerBalancesAndSession({
          deployment,
          rail,
          buyerPubkey,
          demoCardKeypair: demoCard?.keypair,
          relayerKeypair: relayer,
        }),
      ]);

      markRailSuccess(rail);
      setActiveRail(rail);

      // Non-blocking warmups so the very first tap has 0ms relayer auth & blockhash overhead
      if (rail !== "devnet_l1") {
        void getConnectionForRail(rail, relayer)
          .then((relayerConn) => getCachedBlockhash(rail, relayerConn, false))
          .catch(() => undefined);
      }

      const isDemo = effectiveMode === "demo";
      const sessionDto: SessionInfoDTO = {
        sessionId: session.sessionId,
        mode: effectiveMode,
        walletAddress,
        checkoutSessionPda: live.checkoutSessionPda.toBase58(),
        isShieldedReady: isDemo ? true : live.isWalletActivatedOnRail,
        needsWalletActivation: isDemo ? false : !live.isWalletActivatedOnRail,
        topUpAmountUsdcMicro: TOP_UP_AMOUNT_USDC_MICRO,
        maxBalanceUsdcMicro: MAX_BALANCE_USDC_MICRO,
        topUpsRemainingInWindow: getTopUpsRemaining(walletAddress),
        totalTaps: live.checkoutSession?.totalTaps ?? 0,
      };

      const shop = getMerchantShopProfile();
      const avgMenuPrice = computeAverageMenuPriceMicroUsdc(shop.menu);
      const economics = buildEconomicsFromMerchantCfg(merchantCfg);
      const activeMerchantOrder = getLatestPendingOrder();

      return {
        session: sessionDto,
        balances: live.balances,
        pool: buildRewardPoolDto(live.rewardPool, merchantCfg, avgMenuPrice),
        menu: shop.menu,
        recentReceipts: getRecentReceipts(session.sessionId, walletAddress, 15),
        proofOfWork: buildProofOfWorkDto(deployment, rail),
        shopName: shop.shopName,
        tagline: shop.tagline,
        branding: shop.branding,
        economics,
        activeMerchantOrder,
      };
    } catch (err) {
      lastError = err;
      markRailFailure(rail);
    }
  }

  throw new TapMaybeApiError(
    "RPC_UNAVAILABLE",
    `Failed to hydrate TapMaybe state across all rails: ${redactSecrets(
      lastError instanceof Error ? lastError.message : "RPC unreachable",
    )}`,
    503,
    true,
  );
}

/**
 * Resets a Demo Card's on-chain `tUSDC` balance back to `$25.00` on the active rail.
 */
export async function resetDemoCardBalance(
  session: ServerSessionRecord,
): Promise<void> {
  const deployment = getDeploymentConfig();
  const relayer = getRelayerKeypair();
  const demoCard = getDemoCardForSession(session);
  const rail = getActiveRail();
  const railCfg = deployment.rails[rail];
  const faucetKeypair = getFaucetKeypairForRail(deployment, rail, relayer);
  const buyerPubkey = demoCard.keypair.publicKey;
  const buyerUsdcAta = deriveCanonicalAta(
    buyerPubkey,
    new PublicKey(deployment.mints.usdc),
  );
  const faucetUsdcAta = new PublicKey(railCfg.faucetUsdcAta);

  const live = await readBuyerBalancesAndSession({
    deployment,
    rail,
    buyerPubkey,
    demoCardKeypair: demoCard.keypair,
    relayerKeypair: relayer,
  });

  const current = live.balances.usdcMicro;
  const target = INITIAL_DEMO_BALANCE_USDC_MICRO;
  if (current === target) return;

  const conn = await getConnectionForRail(
    rail,
    current < target ? faucetKeypair : demoCard.keypair,
  );

  if (current < target) {
    const delta = BigInt(target - current);
    const ix = createTransferInstruction(
      faucetUsdcAta,
      buyerUsdcAta,
      faucetKeypair.publicKey,
      delta,
      [],
      TOKEN_PROGRAM_ID,
    );
    await sendAndConfirmOnRail({
      rail,
      connection: conn,
      instructions: [ix],
      feePayer: relayer.publicKey,
      signers: [relayer, faucetKeypair],
    });
  } else {
    const delta = BigInt(current - target);
    const ix = createTransferInstruction(
      buyerUsdcAta,
      faucetUsdcAta,
      demoCard.keypair.publicKey,
      delta,
      [],
      TOKEN_PROGRAM_ID,
    );
    await sendAndConfirmOnRail({
      rail,
      connection: conn,
      instructions: [ix],
      feePayer: relayer.publicKey,
      signers: [relayer, demoCard.keypair],
    });
  }
}

/**
 * 3.3 POST /api/session — `prepare_wallet_activate`
 * Seeds `$25.00 tUSDC` on L1 if needed and builds 1-signature onboarding transactions.
 */
export async function prepareWalletActivate(
  walletAddress: string,
): Promise<PrepareWalletActivateDataDTO> {
  const deployment = getDeploymentConfig();
  const relayer = getRelayerKeypair();
  const buyerPubkey = new PublicKey(walletAddress);
  const usdcMint = new PublicKey(deployment.mints.usdc);
  const buyerUsdcAta = deriveCanonicalAta(buyerPubkey, usdcMint);
  const baseConn = getBaseConnection();

  const rail = getActiveRail();
  const railCfg = deployment.rails[rail];
  const targetValidator = new PublicKey(
    railCfg.validator ??
      (rail === "er_asia" ? ASIA_ER_VALIDATOR : TEE_VALIDATOR),
  );

  // 1. Seed $25.00 tUSDC on L1 if the connected wallet currently has $0
  let seededUsdcMicro = 0;
  let currentL1Balance = 0;
  const l1AtaInfo = await baseConn
    .getAccountInfo(buyerUsdcAta, "confirmed")
    .catch(() => null);
  if (l1AtaInfo?.data) {
    const decoded = decodeSplTokenAccount(l1AtaInfo.data);
    currentL1Balance = decoded ? Number(decoded.amount) : 0;
  }

  if (currentL1Balance < INITIAL_DEMO_BALANCE_USDC_MICRO) {
    const topUpDelta = INITIAL_DEMO_BALANCE_USDC_MICRO - currentL1Balance;
    const createAtaIx = createAssociatedTokenAccountIdempotentInstruction(
      relayer.publicKey,
      buyerUsdcAta,
      buyerPubkey,
      usdcMint,
      TOKEN_PROGRAM_ID,
    );
    const mintIx = createMintToInstruction(
      usdcMint,
      buyerUsdcAta,
      relayer.publicKey,
      BigInt(topUpDelta),
      [],
      TOKEN_PROGRAM_ID,
    );
    await sendAndConfirmOnRail({
      rail: "devnet_l1",
      connection: baseConn,
      instructions: [createAtaIx, mintIx],
      feePayer: relayer.publicKey,
      signers: [relayer],
    });
    seededUsdcMicro = topUpDelta;
    currentL1Balance += topUpDelta;
  }

  // 2. Build unsigned L1 activation transaction (relayer pays SOL fees/rent)
  const pool = makeAccountPool({
    deployment,
    rail,
    payer: relayer.publicKey,
    authority: buyerPubkey,
    buyer: buyerPubkey,
  });

  const l1SessionInfo = await baseConn
    .getAccountInfo(pool.checkoutSession!, "confirmed")
    .catch(() => null);
  const alreadyDelegated =
    l1SessionInfo !== null && l1SessionInfo.owner.equals(DELEGATION_PROGRAM_PK);

  const l1Instructions: TransactionInstruction[] = [];
  if (!alreadyDelegated) {
    l1Instructions.push(buildInitSessionIx(pool, relayer.publicKey));
    if (rail !== "devnet_l1") {
      l1Instructions.push(buildDelegateSessionIx(pool, targetValidator));
    }
  }

  if (rail !== "devnet_l1") {
    const depositAmount = Math.max(1, currentL1Balance);
    const delegateSplIxs = await delegateSpl(
      buyerPubkey,
      usdcMint,
      BigInt(depositAmount),
      {
        payer: relayer.publicKey,
        validator: targetValidator,
        tokenProgram: TOKEN_PROGRAM_ID,
        initIfMissing: true,
        initAtasIfMissing: true,
        idempotent: true,
        // Intel TDX PER v0.2.0 natively shields eATAs to their owner without v1 Permission PDAs
        // (legacy `private: true` Permission PDAs reject custom `tapmaybe` Anchor CPIs with HTTP 403).
        private: false,
      },
    );
    l1Instructions.push(...delegateSplIxs);
  } else {
    // On base L1 fallback, approve relayer as SPL delegate directly in the L1 tx
    l1Instructions.push(
      createApproveInstruction(
        buyerUsdcAta,
        relayer.publicKey,
        buyerPubkey,
        U64_MAX,
        [],
        TOKEN_PROGRAM_ID,
      ),
    );
  }

  const l1Blockhash = await getCachedBlockhash("devnet_l1", baseConn, true);
  const l1Tx = new Transaction({
    feePayer: relayer.publicKey,
    blockhash: l1Blockhash.blockhash,
    lastValidBlockHeight: l1Blockhash.lastValidBlockHeight,
  });
  for (const ix of l1Instructions) {
    l1Tx.add(ix);
  }
  const l1MessageBytes = l1Tx.serializeMessage();
  l1Tx.partialSign(relayer);
  const l1TransactionBase64 = l1Tx
    .serialize({ requireAllSignatures: false, verifySignatures: false })
    .toString("base64");

  // 3. Build ER SPL approve transaction so relayer can execute popup-free taps
  const erConn = await getConnectionForRail(rail, relayer);
  const erBlockhash = await getCachedBlockhash(rail, erConn, true);
  const erApproveTx = new Transaction({
    feePayer: relayer.publicKey,
    blockhash: erBlockhash.blockhash,
    lastValidBlockHeight: erBlockhash.lastValidBlockHeight,
  });
  erApproveTx.add(
    createApproveInstruction(
      buyerUsdcAta,
      relayer.publicKey,
      buyerPubkey,
      U64_MAX,
      [],
      TOKEN_PROGRAM_ID,
    ),
  );
  const erMessageBytes = erApproveTx.serializeMessage();
  erApproveTx.partialSign(relayer);
  const erApproveTransactionBase64 = erApproveTx
    .serialize({ requireAllSignatures: false, verifySignatures: false })
    .toString("base64");

  registerPendingWalletActivation(walletAddress, l1MessageBytes, erMessageBytes);

  return {
    walletAddress,
    l1TransactionBase64,
    erApproveTransactionBase64,
    validatorIdentity: targetValidator.toBase58(),
    seededUsdcMicro,
  };
}

function verifyAndCosignActivationTx(params: {
  walletAddress: string;
  kind: "l1" | "er";
  signedBase64: string;
  relayer: Keypair;
}): Uint8Array {
  const raw = Buffer.from(params.signedBase64, "base64");
  const expectedWallet = new PublicKey(params.walletAddress);

  try {
    const legacyTx = Transaction.from(raw);
    const msgBytes = legacyTx.serializeMessage();
    if (
      !verifyPendingWalletActivationMessage(
        params.walletAddress,
        params.kind,
        msgBytes,
      )
    ) {
      throw new TapMaybeApiError(
        "WALLET_SIGNATURE_INVALID",
        "Submitted activation transaction does not match the prepared server bundle or has expired.",
        400,
        false,
      );
    }

    const userSigEntry = legacyTx.signatures.find((s) =>
      s.publicKey.equals(expectedWallet),
    );
    if (!userSigEntry?.signature || userSigEntry.signature.every((b) => b === 0)) {
      throw new TapMaybeApiError(
        "WALLET_SIGNATURE_INVALID",
        "Connected wallet signature is missing on activation transaction.",
        400,
        false,
      );
    }

    // Re-apply relayer partial signature if the wallet adapter cleared it
    const relayerSigEntry = legacyTx.signatures.find((s) =>
      s.publicKey.equals(params.relayer.publicKey),
    );
    if (
      relayerSigEntry &&
      (!relayerSigEntry.signature || relayerSigEntry.signature.every((b) => b === 0))
    ) {
      legacyTx.partialSign(params.relayer);
    }

    if (!legacyTx.verifySignatures(true)) {
      throw new TapMaybeApiError(
        "WALLET_SIGNATURE_INVALID",
        "Cryptographic signature verification failed on activation transaction.",
        400,
        false,
      );
    }

    return legacyTx.serialize();
  } catch (err) {
    if (err instanceof TapMaybeApiError) throw err;
    // Try VersionedTransaction if wallet converted format
    try {
      const vtx = VersionedTransaction.deserialize(raw);
      const staticKeys = vtx.message.staticAccountKeys;
      const walletIdx = staticKeys.findIndex((k) => k.equals(expectedWallet));
      if (walletIdx < 0 || !vtx.signatures[walletIdx]) {
        throw new Error("Missing wallet signature");
      }
      return vtx.serialize();
    } catch {
      throw new TapMaybeApiError(
        "WALLET_SIGNATURE_INVALID",
        "Malformed signed activation transaction payload.",
        400,
        false,
      );
    }
  }
}

/**
 * 3.3 POST /api/session — `confirm_wallet_activate`
 */
export async function confirmWalletActivate(params: {
  session: ServerSessionRecord;
  walletAddress: string;
  signedL1TxBase64: string;
  signedErApproveTxBase64?: string;
}): Promise<PosStateDataDTO> {
  const deployment = getDeploymentConfig();
  const relayer = getRelayerKeypair();
  const baseConn = getBaseConnection();
  const rail = getActiveRail();

  const verifiedL1Raw = verifyAndCosignActivationTx({
    walletAddress: params.walletAddress,
    kind: "l1",
    signedBase64: params.signedL1TxBase64,
    relayer,
  });

  const l1Sig = await withTimeout(
    baseConn.sendRawTransaction(verifiedL1Raw, { maxRetries: 3 }),
    8_000,
    "confirm_wallet_activate L1 send",
  );
  const l1Blockhash = await getCachedBlockhash("devnet_l1", baseConn, false);
  const l1Conf = await withTimeout(
    baseConn.confirmTransaction(
      {
        signature: l1Sig,
        blockhash: l1Blockhash.blockhash,
        lastValidBlockHeight: l1Blockhash.lastValidBlockHeight,
      },
      "confirmed",
    ),
    20_000,
    "confirm_wallet_activate L1 confirm",
  );
  if (l1Conf.value.err) {
    throw new TapMaybeApiError(
      "WALLET_SIGNATURE_INVALID",
      `L1 wallet activation transaction failed on-chain: ${JSON.stringify(l1Conf.value.err)}`,
      400,
      true,
    );
  }

  // Wait briefly for ER delegation reflection, then submit ER SPL approve tx if supplied
  if (rail !== "devnet_l1" && params.signedErApproveTxBase64) {
    const verifiedErRaw = verifyAndCosignActivationTx({
      walletAddress: params.walletAddress,
      kind: "er",
      signedBase64: params.signedErApproveTxBase64,
      relayer,
    });
    const erConn = await getConnectionForRail(rail, relayer);
    const buyerPubkey = new PublicKey(params.walletAddress);
    const [sessionPda] = deriveCheckoutSessionPda(
      new PublicKey(deployment.rails[rail].merchantConfigPda),
      buyerPubkey,
      new PublicKey(deployment.programId),
    );

    // Poll up to 4s for delegation state to arrive on ER
    const waitDeadline = Date.now() + 4_000;
    while (Date.now() < waitDeadline) {
      const info = await erConn.getAccountInfo(sessionPda, "confirmed").catch(() => null);
      if (info?.data) break;
      await sleep(250);
    }

    const erSig = await withTimeout(
      erConn.sendRawTransaction(verifiedErRaw, { skipPreflight: true, maxRetries: 2 }),
      6_000,
      "confirm_wallet_activate ER send",
    );
    const erBlockhash = await getCachedBlockhash(rail, erConn, false);
    await withTimeout(
      erConn.confirmTransaction(
        {
          signature: erSig,
          blockhash: erBlockhash.blockhash,
          lastValidBlockHeight: erBlockhash.lastValidBlockHeight,
        },
        "confirmed",
      ),
      8_000,
      "confirm_wallet_activate ER confirm",
    );
  }

  // Track initial external balance on TEE PER so UI stays exact even without user JWT
  getRuntimeStore().externalWalletBalances.set(params.walletAddress, {
    usdcMicro: INITIAL_DEMO_BALANCE_USDC_MICRO,
    updatedAtMs: Date.now(),
  });

  clearPendingWalletActivation(params.walletAddress);
  return getPosState(params.session, params.walletAddress);
}

/**
 * 3.4 POST /api/topup
 * Real 1-click `+$25.00 tUSDC` refill on the active ER rail (or L1 for unactivated wallet).
 */
export async function executeTopUp(
  session: ServerSessionRecord,
  requestedWalletAddress?: string | null,
): Promise<TopUpDataDTO> {
  const startMs = performance.now();
  const deployment = getDeploymentConfig();
  const relayer = getRelayerKeypair();
  const activeRail = getActiveRail();
  const faucetKeypair = getFaucetKeypairForRail(deployment, activeRail, relayer);

  let targetWallet: string;
  let demoCard: DemoCardKeyEntry | undefined;

  if (requestedWalletAddress) {
    targetWallet = requestedWalletAddress;
    // Check if the passed address happens to be our assigned Demo Card
    const assigned = getDemoCardForSession(session);
    if (assigned.walletAddress === targetWallet) {
      demoCard = assigned;
    }
  } else if (session.mode === "wallet" && session.connectedWalletAddress) {
    targetWallet = session.connectedWalletAddress;
  } else {
    demoCard = getDemoCardForSession(session);
    targetWallet = demoCard.walletAddress;
  }

  const rateCheck = checkTopUpRateLimit(targetWallet);
  if (!rateCheck.allowed) {
    throw new TapMaybeApiError(
      "RATE_LIMITED",
      `Top-up rate limit reached (max 5 per 5 minutes). Try again in ${rateCheck.retryAfterSeconds}s.`,
      429,
      true,
      { retryAfterSeconds: rateCheck.retryAfterSeconds },
    );
  }

  const buyerPubkey = new PublicKey(targetWallet);
  const usdcMint = new PublicKey(deployment.mints.usdc);
  const buyerUsdcAta = deriveCanonicalAta(buyerPubkey, usdcMint);

  const live = await readBuyerBalancesAndSession({
    deployment,
    rail: activeRail,
    buyerPubkey,
    demoCardKeypair: demoCard?.keypair,
    relayerKeypair: relayer,
  });

  const currentBalance = live.balances.usdcMicro;
  if (currentBalance >= MAX_BALANCE_USDC_MICRO) {
    throw new TapMaybeApiError(
      "BALANCE_CAP_REACHED",
      "Card balance has already reached the $250.00 tUSDC ceiling.",
      409,
      false,
      {
        currentBalanceUsdcMicro: currentBalance,
        maxBalanceUsdcMicro: MAX_BALANCE_USDC_MICRO,
      },
    );
  }

  const creditAmount = Math.min(
    TOP_UP_AMOUNT_USDC_MICRO,
    MAX_BALANCE_USDC_MICRO - currentBalance,
  );

  let executionRail: ExecutionRail = activeRail;
  let txSignature: string;

  const useErTransfer =
    activeRail !== "devnet_l1" &&
    (Boolean(demoCard) || live.isWalletActivatedOnRail);

  if (useErTransfer) {
    const railCfg = deployment.rails[activeRail];
    const erConn = await getConnectionForRail(activeRail, faucetKeypair);
    const transferIx = createTransferInstruction(
      new PublicKey(railCfg.faucetUsdcAta),
      buyerUsdcAta,
      faucetKeypair.publicKey,
      BigInt(creditAmount),
      [],
      TOKEN_PROGRAM_ID,
    );
    txSignature = await sendAndConfirmOnRail({
      rail: activeRail,
      connection: erConn,
      instructions: [transferIx],
      feePayer: relayer.publicKey,
      signers: [relayer, faucetKeypair],
    });
  } else {
    executionRail = "devnet_l1";
    const baseConn = getBaseConnection();
    const createAtaIx = createAssociatedTokenAccountIdempotentInstruction(
      relayer.publicKey,
      buyerUsdcAta,
      buyerPubkey,
      usdcMint,
      TOKEN_PROGRAM_ID,
    );
    const mintIx = createMintToInstruction(
      usdcMint,
      buyerUsdcAta,
      relayer.publicKey,
      BigInt(creditAmount),
      [],
      TOKEN_PROGRAM_ID,
    );
    txSignature = await sendAndConfirmOnRail({
      rail: "devnet_l1",
      connection: baseConn,
      instructions: [createAtaIx, mintIx],
      feePayer: relayer.publicKey,
      signers: [relayer],
    });
  }

  const remaining = recordTopUpEvent(targetWallet);
  const newBalanceUsdcMicro = currentBalance + creditAmount;

  if (!demoCard && useErTransfer) {
    getRuntimeStore().externalWalletBalances.set(targetWallet, {
      usdcMicro: newBalanceUsdcMicro,
      updatedAtMs: Date.now(),
    });
  }

  return {
    creditedUsdcMicro: creditAmount,
    newBalanceUsdcMicro,
    txSignature,
    executionRail,
    latencyMs: Math.round(performance.now() - startMs),
    topUpsRemainingInWindow: remaining,
  };
}

/**
 * 3.5 / 3.8 POST /api/checkout (v1 itemSlug + v2 orderId / customAmountMicroUsdc)
 * Executes a real, atomic on-chain checkout (`create_checkout` or `create_custom_checkout`)
 * + Free Ephemeral VRF reveal + Branch B zero-rent Magic ATA delivery + non-blocking async L1 commit.
 */
export async function executeCheckout(params: {
  session: ServerSessionRecord;
  itemSlug?: MenuItemSlug;
  orderId?: string;
  paymentLinkCode?: string;
  quantity?: number;
  customerNote?: string;
  customAmountMicroUsdc?: number;
  customLabel?: string;
  idempotencyKey: string;
}): Promise<CheckoutDataDTO> {
  const totalStartMs = performance.now();
  const {
    session,
    itemSlug,
    orderId,
    paymentLinkCode,
    quantity,
    customerNote,
    customAmountMicroUsdc,
    customLabel,
    idempotencyKey,
  } = params;
  const deployment = getDeploymentConfig();
  const relayer = getRelayerKeypair();
  const shop = getMerchantShopProfile();

  // 1. Idempotency check (60s window — prevents double charges)
  const cachedReceipt = lookupIdempotentReceipt(session.sessionId, idempotencyKey);
  if (cachedReceipt) {
    const state = await getPosState(session);
    const linkedOrder = cachedReceipt.orderId
      ? (getOrder(cachedReceipt.orderId) ?? undefined)
      : undefined;
    return {
      receipt: cachedReceipt,
      balances: state.balances,
      pool: state.pool,
      ...(linkedOrder ? { order: linkedOrder } : {}),
    };
  }

  // 2. Checkout rate limit (max 30 taps per 5 minutes)
  const rateCheck = checkCheckoutRateLimit(session.sessionId);
  if (!rateCheck.allowed) {
    throw new TapMaybeApiError(
      "RATE_LIMITED",
      `Checkout rate limit reached. Please retry in ${rateCheck.retryAfterSeconds}s.`,
      429,
      true,
      { retryAfterSeconds: rateCheck.retryAfterSeconds },
    );
  }

  // 3. Resolve checkout mode by precedence: orderId -> paymentLinkCode -> customAmountMicroUsdc -> itemSlug
  let targetOrder: MerchantOrderDTO | null = null;
  let targetPaymentLink: PaymentLinkDTO | null = null;
  let paymentLinkOrderItems: MerchantOrderItemDTO[] = [];
  let resolvedMenuItem: MenuItemDTO | null = null;
  let resolvedItemId = 0;
  let resolvedItemSlug: MenuItemSlug = "custom-order";
  let resolvedItemName = "Custom Charge";
  let resolvedShopName = shop.shopName;
  let resolvedChargeAmountMicroUsdc = 0;
  let forceCustomInstruction = false;

  if (orderId) {
    targetOrder = getOrder(orderId);
    if (!targetOrder) {
      throw new TapMaybeApiError(
        "ORDER_NOT_FOUND",
        `Merchant order "${orderId}" was not found.`,
        404,
        false,
        { orderId },
      );
    }
    if (targetOrder.status === "paid") {
      throw new TapMaybeApiError(
        "ORDER_ALREADY_PAID",
        `Order "${orderId}" has already been paid.`,
        409,
        false,
        {
          orderId,
          paidAt: targetOrder.paidAt,
          receiptId: targetOrder.receipt?.id,
        },
      );
    }
    if (targetOrder.status === "expired") {
      throw new TapMaybeApiError(
        "ORDER_EXPIRED",
        `Order "${orderId}" has expired. Ask the cashier to generate a fresh QR bill.`,
        410,
        false,
        { orderId, expiresAt: targetOrder.expiresAt },
      );
    }
    resolvedItemId = 0;
    resolvedItemSlug = "custom-order";
    resolvedItemName = targetOrder.label;
    resolvedShopName = targetOrder.shopName || shop.shopName;
    resolvedChargeAmountMicroUsdc = targetOrder.amountMicroUsdc;
    forceCustomInstruction = true;
  } else if (paymentLinkCode) {
    targetPaymentLink = getPaymentLinkByCode(paymentLinkCode);
    if (!targetPaymentLink) {
      throw new TapMaybeApiError(
        "PAYMENT_LINK_NOT_FOUND",
        `Payment link "/p/${paymentLinkCode}" was not found.`,
        404,
        false,
        { paymentLinkCode },
      );
    }
    if (!targetPaymentLink.active) {
      throw new TapMaybeApiError(
        "PAYMENT_LINK_INACTIVE",
        targetPaymentLink.inactiveMessage ||
          "This payment link is no longer active.",
        410,
        false,
        { paymentLinkCode },
      );
    }
    if (
      targetPaymentLink.maxPayments !== null &&
      targetPaymentLink.stats.paymentsCount >= targetPaymentLink.maxPayments
    ) {
      throw new TapMaybeApiError(
        "PAYMENT_LINK_LIMIT_REACHED",
        targetPaymentLink.inactiveMessage ||
          "This payment link has reached its payment limit.",
        410,
        false,
        { paymentLinkCode, maxPayments: targetPaymentLink.maxPayments },
      );
    }
    if (
      targetPaymentLink.collectNote &&
      targetPaymentLink.noteRequired &&
      !customerNote?.trim()
    ) {
      throw new TapMaybeApiError(
        "INVALID_REQUEST",
        `Please enter "${targetPaymentLink.noteLabel}" before paying.`,
        400,
        false,
      );
    }

    if (targetPaymentLink.type === "fixed_item") {
      const requestedQty = targetPaymentLink.adjustableQuantity
        ? (quantity ?? targetPaymentLink.minQuantity)
        : targetPaymentLink.minQuantity;
      const clampedQty = Math.max(
        targetPaymentLink.minQuantity,
        Math.min(targetPaymentLink.maxQuantity, requestedQty),
      );
      const unitPrice = targetPaymentLink.unitPriceMicroUsdc ?? 5_000_000;
      const total = unitPrice * clampedQty;
      if (
        total < MIN_CUSTOM_ORDER_MICRO_USDC ||
        total > MAX_CUSTOM_ORDER_MICRO_USDC
      ) {
        throw new TapMaybeApiError(
          "INVALID_REQUEST",
          `Order total must be between ${formatMicroUsd(MIN_CUSTOM_ORDER_MICRO_USDC)} and ${formatMicroUsd(MAX_CUSTOM_ORDER_MICRO_USDC)}.`,
          400,
          false,
        );
      }
      resolvedItemId = 0;
      resolvedItemSlug = targetPaymentLink.itemSlug ?? targetPaymentLink.code;
      resolvedItemName =
        clampedQty > 1
          ? `${clampedQty}x ${targetPaymentLink.title}`
          : targetPaymentLink.title;
      resolvedChargeAmountMicroUsdc = total;
      paymentLinkOrderItems = [
        {
          name: targetPaymentLink.title,
          quantity: clampedQty,
          unitPriceMicroUsdc: unitPrice,
        },
      ];
      forceCustomInstruction = true;
    } else if (targetPaymentLink.type === "customer_amount") {
      const minAmt =
        targetPaymentLink.minAmountMicroUsdc ?? MIN_CUSTOM_ORDER_MICRO_USDC;
      const maxAmt =
        targetPaymentLink.maxAmountMicroUsdc ?? MAX_CUSTOM_ORDER_MICRO_USDC;
      const chosen = customAmountMicroUsdc;
      if (chosen === undefined || chosen < minAmt || chosen > maxAmt) {
        throw new TapMaybeApiError(
          "INVALID_REQUEST",
          `Choose an amount between ${formatMicroUsd(minAmt)} and ${formatMicroUsd(maxAmt)}.`,
          400,
          false,
        );
      }
      resolvedItemId = 0;
      resolvedItemSlug = targetPaymentLink.code;
      resolvedItemName = targetPaymentLink.title;
      resolvedChargeAmountMicroUsdc = Math.trunc(chosen);
      paymentLinkOrderItems = [
        {
          name: targetPaymentLink.title,
          quantity: 1,
          unitPriceMicroUsdc: Math.trunc(chosen),
        },
      ];
      forceCustomInstruction = true;
    } else {
      // storefront_menu
      const chosenSlug = itemSlug ?? shop.menu[0]?.slug ?? "iced-latte";
      const found =
        findMenuItemBySlug(chosenSlug, shop.menu) ??
        findMenuItemBySlug(chosenSlug, MENU_CATALOG);
      if (!found) {
        throw new TapMaybeApiError(
          "INVALID_REQUEST",
          `Unknown menu item "${chosenSlug}".`,
          400,
          false,
        );
      }
      resolvedMenuItem = found;
      resolvedItemId = found.id;
      resolvedItemSlug = found.slug;
      resolvedItemName = found.name;
      resolvedChargeAmountMicroUsdc =
        found.priceMicroUsdc ?? found.priceUsdcMicro;
      paymentLinkOrderItems = [
        {
          name: found.name,
          quantity: 1,
          unitPriceMicroUsdc: resolvedChargeAmountMicroUsdc,
        },
      ];
    }
  } else if (customAmountMicroUsdc !== undefined) {
    resolvedItemId = 0;
    resolvedItemSlug = "custom-charge";
    resolvedItemName = customLabel?.trim() || "Custom Charge";
    resolvedChargeAmountMicroUsdc = Math.trunc(customAmountMicroUsdc);
    forceCustomInstruction = true;
  } else if (itemSlug) {
    const found =
      findMenuItemBySlug(itemSlug, shop.menu) ??
      findMenuItemBySlug(itemSlug, MENU_CATALOG);
    if (!found) {
      throw new TapMaybeApiError(
        "INVALID_REQUEST",
        `Unknown menu item "${itemSlug}".`,
        400,
        false,
        { itemSlug },
      );
    }
    resolvedMenuItem = found;
    resolvedItemId = found.id;
    resolvedItemSlug = found.slug;
    resolvedItemName = found.name;
    resolvedChargeAmountMicroUsdc = found.priceMicroUsdc ?? found.priceUsdcMicro;
  } else {
    throw new TapMaybeApiError(
      "INVALID_REQUEST",
      "Checkout requires one of: orderId, customAmountMicroUsdc, or itemSlug.",
      400,
      false,
    );
  }

  const isDemo = session.mode === "demo";
  const demoCard = isDemo ? getDemoCardForSession(session) : undefined;
  const walletAddress = isDemo
    ? demoCard!.walletAddress
    : (session.connectedWalletAddress ?? "");

  if (!walletAddress) {
    throw new TapMaybeApiError(
      "WALLET_NOT_ACTIVATED",
      "No wallet bound to this session.",
      412,
      false,
    );
  }

  // 4. Exclusive in-flight locks (session + buyer wallet + live QR order)
  const releaseLock = acquireCheckoutLock(session.sessionId, walletAddress);
  let releaseOrderLock: (() => void) | null = null;

  try {
    if (orderId) {
      releaseOrderLock = acquireOrderPaymentLock(orderId);
      // Re-verify order status inside lock to eliminate concurrent double-pay races
      const recheckedOrder = getOrder(orderId);
      if (!recheckedOrder) {
        throw new TapMaybeApiError(
          "ORDER_NOT_FOUND",
          `Merchant order "${orderId}" was not found.`,
          404,
          false,
          { orderId },
        );
      }
      if (recheckedOrder.status === "paid") {
        throw new TapMaybeApiError(
          "ORDER_ALREADY_PAID",
          `Order "${orderId}" has already been paid.`,
          409,
          false,
          { orderId, paidAt: recheckedOrder.paidAt },
        );
      }
      if (recheckedOrder.status === "expired") {
        throw new TapMaybeApiError(
          "ORDER_EXPIRED",
          `Order "${orderId}" has expired. Ask the cashier to generate a fresh QR bill.`,
          410,
          false,
          { orderId, expiresAt: recheckedOrder.expiresAt },
        );
      }
      targetOrder = recheckedOrder;
    }

    const buyerPubkey = new PublicKey(walletAddress);
    const railsToTry = getOrderedRailsToTry();
    let lastRailError: unknown;

    for (const rail of railsToTry) {
      let checkoutSubmitted = false;

      try {
        const [merchantCfg, preState] = await Promise.all([
          fetchMerchantConfigCached(deployment, rail, true),
          readBuyerBalancesAndSession({
            deployment,
            rail,
            buyerPubkey,
            demoCardKeypair: demoCard?.keypair,
            relayerKeypair: relayer,
          }),
        ]);

        const itemPriceUsdcMicro = resolvedChargeAmountMicroUsdc;

        // Use standard `create_checkout(itemId)` only for default items 1..3 whose price
        // matches on-chain `merchantCfg.menuPrices[itemId - 1]`; otherwise use `create_custom_checkout`.
        const useStandardMenuCheckout =
          !forceCustomInstruction &&
          resolvedMenuItem !== null &&
          resolvedMenuItem.id >= 1 &&
          resolvedMenuItem.id <= 3 &&
          merchantCfg !== null &&
          merchantCfg.menuPrices[resolvedMenuItem.id - 1] === itemPriceUsdcMicro;

        if (!isDemo && !preState.isWalletActivatedOnRail) {
          throw new TapMaybeApiError(
            "WALLET_NOT_ACTIVATED",
            "Activate your Shielded Card once before tapping with a connected wallet.",
            412,
            false,
          );
        }

        if (preState.balances.usdcMicro < itemPriceUsdcMicro) {
          throw new TapMaybeApiError(
            "INSUFFICIENT_BALANCE",
            "Insufficient tUSDC balance for this order. Tap + Top Up Test USDC to refill.",
            402,
            false,
            {
              requiredUsdcMicro: itemPriceUsdcMicro,
              currentUsdcMicro: preState.balances.usdcMicro,
            },
          );
        }

        // Guard against an active PendingVrf checkout on-chain (self-heal stale sessions cleanly)
        let currentSession = preState.checkoutSession;
        if (currentSession?.status === OnChainCheckoutStatus.PendingVrf) {
          await sleep(450);
          const recheck = await readBuyerBalancesAndSession({
            deployment,
            rail,
            buyerPubkey,
            demoCardKeypair: demoCard?.keypair,
            relayerKeypair: relayer,
          });
          currentSession = recheck.checkoutSession;
          if (currentSession?.status === OnChainCheckoutStatus.PendingVrf) {
            let recovered = false;
            try {
              const adminConn = await getConnectionForRail(rail, relayer);
              const currentSlot = await adminConn.getSlot("confirmed");
              if (currentSlot >= currentSession.pendingCreatedSlot + 20) {
                const cancelPool = makeAccountPool({
                  deployment,
                  rail,
                  payer: relayer.publicKey,
                  authority: relayer.publicKey,
                  buyer: buyerPubkey,
                  checkoutSessionPda: preState.checkoutSessionPda,
                });
                await sendAndConfirmOnRail({
                  rail,
                  connection: adminConn,
                  instructions: [buildCancelStaleCheckoutIx(cancelPool)],
                  feePayer: relayer.publicKey,
                  signers: [relayer],
                });
                const refreshed = await readBuyerBalancesAndSession({
                  deployment,
                  rail,
                  buyerPubkey,
                  demoCardKeypair: demoCard?.keypair,
                  relayerKeypair: relayer,
                });
                currentSession = refreshed.checkoutSession;
                recovered =
                  currentSession?.status !== OnChainCheckoutStatus.PendingVrf;
              }
            } catch {
              recovered = false;
            }
            if (!recovered) {
              throw new TapMaybeApiError(
                "CHECKOUT_IN_FLIGHT",
                "Previous VRF roll is still pending on-chain. Please wait a moment and retry.",
                409,
                true,
              );
            }
          }
        }

        const beforeNonce = currentSession?.orderNonce ?? 0;
        const expectedNonce = beforeNonce + 1;

        const authorityKeypair = demoCard?.keypair ?? relayer;
        const execConn = await getConnectionForRail(rail, authorityKeypair);
        const pool = makeAccountPool({
          deployment,
          rail,
          payer: relayer.publicKey,
          authority: authorityKeypair.publicKey,
          buyer: buyerPubkey,
          checkoutSessionPda: preState.checkoutSessionPda,
        });

        // 4. Atomic [create_checkout | create_custom_checkout, request_vrf_roll] transaction
        const checkoutTxStart = performance.now();
        const createIx = useStandardMenuCheckout
          ? buildCreateCheckoutIx(pool, resolvedItemId)
          : buildCreateCustomCheckoutIx(pool, itemPriceUsdcMicro);
        const vrfIx = buildRequestVrfRollIx(pool);
        const signers = demoCard
          ? [relayer, demoCard.keypair]
          : [relayer];

        const erCheckoutTxSignature = await sendAndConfirmOnRail({
          rail,
          connection: execConn,
          instructions: [createIx, vrfIx],
          feePayer: relayer.publicKey,
          signers,
        });
        checkoutSubmitted = true;
        const checkoutTxMs = Math.round(performance.now() - checkoutTxStart);

        // 5. High-frequency VRF callback watcher (40ms poll + WS race, 8s timeout)
        const vrfStart = performance.now();
        let fulfilled: DecodedCheckoutSession;
        try {
          fulfilled = await waitForVrfFulfillment({
            connection: execConn,
            checkoutSessionPda: preState.checkoutSessionPda,
            expectedNonce,
            timeoutMs: VRF_TIMEOUT_MS,
          });
        } catch (vrfErr) {
          if (vrfErr instanceof Error && vrfErr.message === "VRF_TIMEOUT") {
            scheduleCancelStaleCheckout({
              deployment,
              rail,
              buyerPubkey,
              checkoutSessionPda: preState.checkoutSessionPda,
            });
            throw new TapMaybeApiError(
              "VRF_TIMEOUT",
              "MagicBlock VRF oracle did not fulfill within 8 seconds. Escrow refund is scheduled automatically — please retry.",
              504,
              true,
            );
          }
          throw vrfErr;
        }
        const vrfFulfillMs = Math.round(performance.now() - vrfStart);

        const mappedOutcome: OutcomeKind =
          mapOnChainOutcome(fulfilled.lastOutcome) ?? "normal_paid";

        // 6. Branch B Stock Settlement (Every Stock Win):
        // vrf_callback keeps stock ATAs readonly and always sets last_stock_settled = false,
        // so we ALWAYS dispatch atomic [ensureMagicAtaDestinationIx (ix 36), settle_stock_bonus]
        // on ER (idempotent for both 1st and repeat stock wins!).
        let stockSettleMs = 0;
        let magicAtaCreatedNow = false;
        let magicAtaTxSignature: string | null = null;
        let stockReward: ReceiptStockRewardDTO | null = null;

        if (mappedOutcome === "stock_nvdax" || mappedOutcome === "stock_netx") {
          const symbol: StockSymbol =
            mappedOutcome === "stock_nvdax" ? "NVDAx" : "NETx";
          const stockMeta = STOCK_METADATA[symbol];
          const stockMintStr =
            symbol === "NVDAx" ? deployment.mints.nvdax : deployment.mints.netx;
          const stockMint = new PublicKey(stockMintStr);
          const stockVaultAta = new PublicKey(
            symbol === "NVDAx"
              ? deployment.rails[rail].nvdaxVaultAta
              : deployment.rails[rail].netxVaultAta,
          );
          const destinationAta = deriveCanonicalAta(buyerPubkey, stockMint);
          const preStockRaw =
            symbol === "NVDAx"
              ? preState.balances.holdings.nvdax.amountRaw
              : preState.balances.holdings.netx.amountRaw;

          if (!fulfilled.lastStockSettled) {
            const stockStart = performance.now();
            const relayerConn = await getConnectionForRail(rail, relayer);
            const stockPool = makeAccountPool({
              deployment,
              rail,
              payer: relayer.publicKey,
              authority: relayer.publicKey,
              buyer: buyerPubkey,
              checkoutSessionPda: preState.checkoutSessionPda,
              stockMint,
              stockVaultAta,
              buyerStockAta: destinationAta,
            });

            const settleIxs: TransactionInstruction[] = [];
            if (rail !== "devnet_l1") {
              // eSPL ix 36 — zero-rent Magic ATA creation paired atomically with funding transfer
              settleIxs.push(
                ensureMagicAtaDestinationIx(
                  relayer.publicKey,
                  buyerPubkey,
                  stockMint,
                  TOKEN_PROGRAM_ID,
                ),
              );
            } else {
              settleIxs.push(
                createAssociatedTokenAccountIdempotentInstruction(
                  relayer.publicKey,
                  destinationAta,
                  buyerPubkey,
                  stockMint,
                  TOKEN_PROGRAM_ID,
                ),
              );
            }
            settleIxs.push(buildSettleStockBonusIx(stockPool));

            magicAtaTxSignature = await sendAndConfirmOnRail({
              rail,
              connection: relayerConn,
              instructions: settleIxs,
              feePayer: relayer.publicKey,
              signers: [relayer],
            });
            stockSettleMs = Math.round(performance.now() - stockStart);
            magicAtaCreatedNow = rail !== "devnet_l1" && preStockRaw === 0;
          }

          stockReward = {
            symbol,
            companyName: stockMeta.companyName,
            mint: stockMintStr,
            amountRaw: fulfilled.lastStockAmountRaw || stockMeta.payoutRaw,
            usdValueMicro:
              fulfilled.lastStockValueMicroUsd || STOCK_BONUS_VALUE_MICRO_USD,
            destinationAta: destinationAta.toBase58(),
            viaMagicAta: rail !== "devnet_l1",
            magicAtaCreatedNow,
            magicAtaTxSignature,
          };
        }

        // 7. Parallel post-settlement state sync
        const syncStart = performance.now();
        const postState = await readBuyerBalancesAndSession({
          deployment,
          rail,
          buyerPubkey,
          demoCardKeypair: demoCard?.keypair,
          relayerKeypair: relayer,
        });
        const stateSyncMs = Math.round(performance.now() - syncStart);

        // Build exact accounting from on-chain CheckoutSession (with zero-drift helper fallback)
        const computedAccounting = computeCheckoutAccounting(
          fulfilled.lastItemPriceUsdc || itemPriceUsdcMicro,
          mappedOutcome,
          merchantCfg?.promoBps ?? PROMO_BPS,
          merchantCfg?.platformFeeBps ?? PLATFORM_FEE_BPS,
        );
        const accounting = {
          itemPriceUsdcMicro:
            fulfilled.lastItemPriceUsdc || computedAccounting.itemPriceUsdcMicro,
          buyerPaidUsdcMicro:
            mappedOutcome === "free_rebate"
              ? 0
              : fulfilled.lastBuyerPaidUsdc || computedAccounting.buyerPaidUsdcMicro,
          rebateUsdcMicro:
            mappedOutcome === "free_rebate"
              ? fulfilled.lastRebateUsdc || computedAccounting.rebateUsdcMicro
              : 0,
          promoToPoolUsdcMicro:
            mappedOutcome === "free_rebate"
              ? 0
              : fulfilled.lastPromoToPoolUsdc || computedAccounting.promoToPoolUsdcMicro,
          platformFeeUsdcMicro:
            fulfilled.lastPlatformFeeUsdc || computedAccounting.platformFeeUsdcMicro,
          merchantGrossUsdcMicro:
            fulfilled.lastItemPriceUsdc || computedAccounting.merchantGrossUsdcMicro,
          merchantNetUsdcMicro:
            fulfilled.lastMerchantNetUsdc || computedAccounting.merchantNetUsdcMicro,
          poolDeltaUsdcMicro:
            mappedOutcome === "free_rebate"
              ? -(fulfilled.lastRebateUsdc || computedAccounting.itemPriceUsdcMicro)
              : fulfilled.lastPromoToPoolUsdc || computedAccounting.promoToPoolUsdcMicro,
        };

        // Keep external wallet TEE balance estimate in sync after paid checkout
        if (!demoCard && rail === "tee_per") {
          const prev =
            getRuntimeStore().externalWalletBalances.get(walletAddress)?.usdcMicro ??
            preState.balances.usdcMicro;
          const next = Math.max(0, prev - accounting.buyerPaidUsdcMicro);
          getRuntimeStore().externalWalletBalances.set(walletAddress, {
            usdcMicro: next,
            updatedAtMs: Date.now(),
          });
          if (postState.usdcTokenAccount === null) {
            postState.balances.usdcMicro = next;
          }
        }

        const orderNonce = fulfilled.lastOrderNonce || expectedNonce;
        const receiptId = generateReceiptId(orderNonce);
        const randomnessHex = Buffer.from(fulfilled.lastVrfRandomness)
          .toString("hex")
          .padStart(64, "0");
        const totalLatencyMs = Math.round(performance.now() - totalStartMs);
        const sessionPdaStr = preState.checkoutSessionPda.toBase58();
        const isL1 = rail === "devnet_l1";

        const receipt: ReceiptDTO = {
          id: receiptId,
          receiptNumber: formatReceiptNumber(orderNonce),
          orderNonce,
          createdAtIso: new Date().toISOString(),
          buyerWallet: walletAddress,
          mode: session.mode,
          itemId: resolvedItemId,
          itemSlug: resolvedItemSlug,
          itemName: resolvedItemName,
          ...(targetOrder ? { orderId: targetOrder.orderId } : {}),
          shopName: resolvedShopName,
          outcome: mappedOutcome,
          accounting,
          stockReward,
          vrf: {
            roll: fulfilled.lastVrfRoll,
            randomnessHex,
            queueAddress: isL1 ? DEFAULT_QUEUE : DEFAULT_EPHEMERAL_QUEUE,
            settledSlot: fulfilled.lastSettledSlot,
          },
          telemetry: {
            executionRail: rail,
            isShieldedTee: rail === "tee_per",
            totalLatencyMs,
            checkoutTxMs,
            vrfFulfillMs,
            stockSettleMs,
            stateSyncMs,
          },
          proof: {
            erCheckoutTxSignature,
            checkoutSessionPda: sessionPdaStr,
            l1CommitSignature: isL1 ? erCheckoutTxSignature : null,
            explorerStatus: isL1 ? "committed" : "committing",
            explorerUrl: isL1
              ? buildExplorerTxUrl(erCheckoutTxSignature, "devnet")
              : buildExplorerAddressUrl(sessionPdaStr, "devnet"),
          },
        };

        markRailSuccess(rail);
        setActiveRail(rail);
        saveReceipt(session.sessionId, receipt, idempotencyKey);
        recordCheckoutEvent(session.sessionId);
        recordSettledCheckoutMetrics(receipt);

        const paidOrderFromBill = targetOrder
          ? (markOrderPaid(targetOrder.orderId, receipt) ?? undefined)
          : undefined;

        const linkSettlement = targetPaymentLink
          ? recordPaymentLinkSettlement({
              linkCode: targetPaymentLink.code,
              receipt,
              label: resolvedItemName,
              items: paymentLinkOrderItems,
              customerNote,
            })
          : null;

        const finalOrder = paidOrderFromBill ?? linkSettlement?.order;
        const updatedPaymentLink = linkSettlement?.paymentLink;

        // 8. Fire non-blocking background L1 proof commit right before returning HTTP 200
        if (!isL1) {
          void dispatchAsyncL1Commit({
            receiptId,
            deployment,
            rail,
            buyerPubkey,
            checkoutSessionPda: preState.checkoutSessionPda,
          });
        }

        const avgMenuPrice = computeAverageMenuPriceMicroUsdc(shop.menu);
        return {
          receipt,
          balances: postState.balances,
          pool: buildRewardPoolDto(postState.rewardPool, merchantCfg, avgMenuPrice),
          ...(finalOrder ? { order: finalOrder } : {}),
          ...(updatedPaymentLink ? { paymentLink: updatedPaymentLink } : {}),
        };
      } catch (err) {
        // Never fail over to another rail after funds were already submitted on-chain
        // or when the error is a deterministic domain error (402 / 409 / 412 / 504)
        if (err instanceof TapMaybeApiError || checkoutSubmitted) {
          throw err;
        }
        lastRailError = err;
        markRailFailure(rail);
      }
    }

    throw new TapMaybeApiError(
      "RPC_UNAVAILABLE",
      `Checkout failed across all Solana/MagicBlock execution rails: ${redactSecrets(
        lastRailError instanceof Error ? lastRailError.message : "RPC unreachable",
      )}`,
      503,
      true,
    );
  } finally {
    if (releaseOrderLock) {
      releaseOrderLock();
    }
    releaseLock();
  }
}

export function getDemoPoolTotalCount(): number {
  return getDemoCardPool().length;
}

// ---------------------------------------------------------------------------
// TapMaybe v2 Merchant Dashboard, Live On-Chain Config, Pool Top-Up & L1 Withdrawals
// ---------------------------------------------------------------------------

function resolveMerchantKeypair(deployment: DeploymentConfig): Keypair | null {
  return (
    getSystemKeypair("merchantWallet", deployment.merchantWallet) ??
    getNamedSystemKeypair("merchantWallet")
  );
}

/**
 * Reads real live Merchant USDC balances on both active ER (authenticated as `merchantWallet`
 * on TEE PER) and Solana Devnet L1, combined with cumulative settlement stats.
 */
export async function getMerchantRevenue(params: {
  deployment: DeploymentConfig;
  rail: ExecutionRail;
  rewardPool: DecodedRewardPool | null;
}): Promise<MerchantRevenueDTO> {
  const { deployment, rail, rewardPool } = params;
  const railCfg = deployment.rails[rail];
  const relayer = getRelayerKeypair();
  const merchantKeypair = resolveMerchantKeypair(deployment);
  const merchantUsdcAta = new PublicKey(railCfg.merchantUsdcAta);
  const l1Conn = getBaseConnection();

  const [erDecoded, l1Info] = await Promise.all([
    rail === "devnet_l1"
      ? Promise.resolve(null)
      : readSplAccountOnRail({
          rail,
          ata: merchantUsdcAta,
          teeSigner: merchantKeypair ?? relayer,
        }).catch(() => null),
    withTimeout(
      l1Conn.getAccountInfo(merchantUsdcAta, "confirmed"),
      4_000,
      "L1 merchantUsdcAta",
    ).catch(() => null),
  ]);

  const l1Decoded = l1Info?.data ? decodeSplTokenAccount(l1Info.data) : null;
  const erMicroUsdc =
    rail === "devnet_l1"
      ? 0
      : erDecoded
        ? Number(erDecoded.amount)
        : (rewardPool?.trackedMerchantUsdc ?? 0);
  const l1MicroUsdc = l1Decoded ? Number(l1Decoded.amount) : 0;

  const storeStats = getMerchantCumulativeStats();
  const totalSettledOrders = Math.max(
    storeStats.totalSettledOrders,
    rewardPool?.totalCheckouts ?? 0,
  );
  const totalGrossVolumeMicroUsdc = Math.max(
    storeStats.totalGrossVolumeMicroUsdc,
    rewardPool?.totalVolumeUsdc ?? 0,
  );
  const totalFreeRebatesCoveredCount = Math.max(
    storeStats.totalFreeRebatesCoveredCount,
    rewardPool?.totalFreeWins ?? 0,
  );

  return {
    erMicroUsdc,
    erFormatted: formatMicroUsd(erMicroUsdc),
    l1MicroUsdc,
    l1Formatted: formatMicroUsd(l1MicroUsdc),
    merchantWallet: deployment.merchantWallet,
    merchantUsdcAta: railCfg.merchantUsdcAta,
    totalSettledOrders,
    totalGrossVolumeMicroUsdc,
    totalGrossVolumeFormatted: formatMicroUsd(totalGrossVolumeMicroUsdc),
    totalFreeRebatesCoveredCount,
  };
}

/**
 * 3.1 GET /api/merchant
 * Hydrates the full Merchant Dashboard with live on-chain economics, ER + L1 revenue,
 * Reward Pool solvency, active QR bill, recent orders, and Proof-of-Work metadata.
 */
export async function getMerchantDashboard(): Promise<MerchantDashboardResponse> {
  const deployment = getDeploymentConfig();
  const relayer = getRelayerKeypair();

  if (getCachedTeeAttestation().checkedAtMs === 0) {
    void verifyTeeEnclave();
  }

  const railsToTry = getOrderedRailsToTry();
  let lastError: unknown;

  for (const rail of railsToTry) {
    try {
      const railCfg = deployment.rails[rail];
      const railConn = await getConnectionForRail(rail, relayer);

      const [merchantCfg, poolInfo] = await Promise.all([
        fetchMerchantConfigCached(deployment, rail, true),
        withTimeout(
          railConn.getAccountInfo(new PublicKey(railCfg.rewardPoolPda), "confirmed"),
          4_000,
          `${rail} RewardPool`,
        ),
      ]);

      const decodedPool = poolInfo?.data ? decodeRewardPool(poolInfo.data) : null;
      const revenue = await getMerchantRevenue({
        deployment,
        rail,
        rewardPool: decodedPool,
      });

      markRailSuccess(rail);
      setActiveRail(rail);

      const shop = getMerchantShopProfile();
      const avgMenuPrice = computeAverageMenuPriceMicroUsdc(shop.menu);
      const economics = buildEconomicsFromMerchantCfg(merchantCfg);
      const rewardPool = buildRewardPoolDto(decodedPool, merchantCfg, avgMenuPrice);

      return {
        shop,
        economics,
        revenue,
        rewardPool,
        paymentLinks: listPaymentLinks(),
        activeOrder: getLatestPendingOrder(),
        recentOrders: listRecentOrders(25),
        proofOfWork: buildProofOfWorkDto(deployment, rail),
        activeRail: rail,
      };
    } catch (err) {
      lastError = err;
      markRailFailure(rail);
    }
  }

  throw new TapMaybeApiError(
    "RPC_UNAVAILABLE",
    `Failed to load Merchant Dashboard across all rails: ${redactSecrets(
      lastError instanceof Error ? lastError.message : "RPC unreachable",
    )}`,
    503,
    true,
  );
}

/**
 * GET /api/payment-links/[id]
 * Loads a reusable Payment Link (by id or slug code) with live shop branding,
 * catalog menu, on-chain Reward Pool, and VRF economics.
 */
export async function getPaymentLinkWithLiveState(
  idOrCode: string,
): Promise<GetPaymentLinkResponse> {
  const paymentLink = findPaymentLinkByIdOrCode(idOrCode);
  if (!paymentLink) {
    throw new TapMaybeApiError(
      "PAYMENT_LINK_NOT_FOUND",
      `Payment link "${idOrCode}" was not found.`,
      404,
      false,
      { idOrCode },
    );
  }

  const deployment = getDeploymentConfig();
  const relayer = getRelayerKeypair();
  const shop = getMerchantShopProfile();
  const avgMenuPrice = computeAverageMenuPriceMicroUsdc(shop.menu);
  const railsToTry = getOrderedRailsToTry();
  let lastError: unknown;

  for (const rail of railsToTry) {
    try {
      const railCfg = deployment.rails[rail];
      const railConn = await getConnectionForRail(rail, relayer);
      const [merchantCfg, poolInfo] = await Promise.all([
        fetchMerchantConfigCached(deployment, rail, true),
        withTimeout(
          railConn.getAccountInfo(new PublicKey(railCfg.rewardPoolPda), "confirmed"),
          4_000,
          `${rail} paymentLink RewardPool`,
        ),
      ]);
      const decodedPool = poolInfo?.data ? decodeRewardPool(poolInfo.data) : null;
      markRailSuccess(rail);
      setActiveRail(rail);

      return {
        paymentLink,
        shopName: shop.shopName,
        tagline: shop.tagline,
        branding: shop.branding,
        menu: shop.menu,
        rewardPool: buildRewardPoolDto(decodedPool, merchantCfg, avgMenuPrice),
        economics: buildEconomicsFromMerchantCfg(merchantCfg),
      };
    } catch (err) {
      lastError = err;
      markRailFailure(rail);
    }
  }

  throw new TapMaybeApiError(
    "RPC_UNAVAILABLE",
    `Failed to load payment link state across rails: ${redactSecrets(
      lastError instanceof Error ? lastError.message : "RPC unreachable",
    )}`,
    503,
    true,
  );
}

/**
 * 3.6 GET /api/orders/[id]
 * Loads a live Merchant QR order along with live on-chain Reward Pool & Economics.
 */
export async function getOrderWithLiveState(
  orderId: string,
): Promise<GetOrderResponse> {
  const order = getOrder(orderId);
  if (!order) {
    throw new TapMaybeApiError(
      "ORDER_NOT_FOUND",
      `Order "${orderId}" was not found.`,
      404,
      false,
      { orderId },
    );
  }

  const deployment = getDeploymentConfig();
  const relayer = getRelayerKeypair();
  const shop = getMerchantShopProfile();
  const avgMenuPrice = computeAverageMenuPriceMicroUsdc(shop.menu);
  const railsToTry = getOrderedRailsToTry();
  let lastError: unknown;

  for (const rail of railsToTry) {
    try {
      const railCfg = deployment.rails[rail];
      const railConn = await getConnectionForRail(rail, relayer);
      const [merchantCfg, poolInfo] = await Promise.all([
        fetchMerchantConfigCached(deployment, rail, true),
        withTimeout(
          railConn.getAccountInfo(new PublicKey(railCfg.rewardPoolPda), "confirmed"),
          4_000,
          `${rail} order RewardPool`,
        ),
      ]);
      const decodedPool = poolInfo?.data ? decodeRewardPool(poolInfo.data) : null;

      markRailSuccess(rail);
      setActiveRail(rail);

      return {
        order,
        shopName: order.shopName || shop.shopName,
        tagline: shop.tagline,
        branding: shop.branding,
        rewardPool: buildRewardPoolDto(decodedPool, merchantCfg, avgMenuPrice),
        economics: buildEconomicsFromMerchantCfg(merchantCfg),
      };
    } catch (err) {
      lastError = err;
      markRailFailure(rail);
    }
  }

  throw new TapMaybeApiError(
    "RPC_UNAVAILABLE",
    `Failed to hydrate live order state: ${redactSecrets(
      lastError instanceof Error ? lastError.message : "RPC unreachable",
    )}`,
    503,
    true,
  );
}

/**
 * Executes a REAL `update_merchant_config` transaction on Solana Devnet L1 (`l1Connection`)
 * signed by `relayerAuthority` (devnet-tee reads the updated undelegated L1 MerchantConfig at t=0s).
 */
export async function updateMerchantEconomicsOnChain(params: {
  promoBps: number;
  freeThreshold: number;
  stockThreshold: number;
  menuPrices: [number, number, number];
  rail?: ExecutionRail;
}): Promise<{
  txSignature: string;
  explorerUrl: string;
  economics: EconomicsConfigDTO;
}> {
  const deployment = getDeploymentConfig();
  const relayer = getRelayerKeypair();
  const rail = params.rail ?? getActiveRail();
  const railCfg = deployment.rails[rail];
  const l1Conn = getBaseConnection();

  const pool = makeAccountPool({
    deployment,
    rail,
    payer: relayer.publicKey,
    authority: relayer.publicKey,
  });

  const updateIx = buildUpdateMerchantConfigIx(pool, {
    promoBps: params.promoBps,
    freeThreshold: params.freeThreshold,
    stockThreshold: params.stockThreshold,
    menuPrices: params.menuPrices,
  });

  const txSignature = await sendAndConfirmOnRail({
    rail: "devnet_l1",
    connection: l1Conn,
    instructions: [updateIx],
    feePayer: relayer.publicKey,
    signers: [relayer],
    forceBlockhash: true,
    uniqueTxSalt: false,
  });

  const explorerUrl = buildExplorerTxUrl(txSignature, "devnet");
  invalidateMerchantConfigCache(railCfg.merchantConfigPda);
  recordEconomicsUpdate(txSignature, explorerUrl);

  const freshCfg = await fetchMerchantConfigCached(deployment, rail, true);
  const economics = buildEconomicsConfigDto({
    promoBps: freshCfg?.promoBps ?? params.promoBps,
    platformFeeBps: freshCfg?.platformFeeBps ?? PLATFORM_FEE_BPS,
    freeThreshold: freshCfg?.freeThreshold ?? params.freeThreshold,
    stockThreshold: freshCfg?.stockThreshold ?? params.stockThreshold,
    lastUpdateTx: txSignature,
    lastUpdateExplorerUrl: explorerUrl,
  });

  return { txSignature, explorerUrl, economics };
}

/**
 * 3.2 POST /api/merchant/config
 * Updates shop profile/menu in store and submits a real on-chain `update_merchant_config`
 * L1 transaction whenever economics, preset, or primary menu prices change.
 */
export async function updateMerchantConfigAndEconomics(
  input: UpdateMerchantConfigRequest,
): Promise<UpdateMerchantConfigResponse> {
  const deployment = getDeploymentConfig();
  const activeRail = getActiveRail();
  const currentCfg = await fetchMerchantConfigCached(deployment, activeRail, true);

  const currentPromoBps = currentCfg?.promoBps ?? PROMO_BPS;
  const currentFreeThreshold = currentCfg?.freeThreshold ?? VRF_ODDS.freePct;
  const currentStockThreshold =
    currentCfg?.stockThreshold ?? VRF_ODDS.freePct + VRF_ODDS.stockPct;
  const currentMenuPrices: [number, number, number] = currentCfg?.menuPrices ?? [
    MENU_PRICES_BY_ID[0],
    MENU_PRICES_BY_ID[1],
    MENU_PRICES_BY_ID[2],
  ];

  // Resolve target economics BEFORE mutating shop store so validation errors stay atomic
  const hasEconomicsInput =
    input.preset !== undefined ||
    input.promoBps !== undefined ||
    input.freeThreshold !== undefined ||
    input.stockThreshold !== undefined;

  let targetPromoBps = currentPromoBps;
  let targetFreeThreshold = currentFreeThreshold;
  let targetStockThreshold = currentStockThreshold;

  if (input.preset === "demo" || input.preset === "cafe") {
    const presetDef = ECONOMICS_PRESETS[input.preset];
    targetPromoBps = presetDef.promoBps;
    targetFreeThreshold = presetDef.freeThreshold;
    targetStockThreshold = presetDef.stockThreshold;
  }

  if (input.promoBps !== undefined) {
    targetPromoBps = Math.trunc(input.promoBps);
  }
  if (input.freeThreshold !== undefined) {
    targetFreeThreshold = Math.trunc(input.freeThreshold);
  }
  if (input.stockThreshold !== undefined) {
    targetStockThreshold = Math.trunc(input.stockThreshold);
  }

  if (targetPromoBps < 0 || targetPromoBps > MAX_PROMO_BPS) {
    throw new TapMaybeApiError(
      "INVALID_REQUEST",
      `promoBps must be between 0 and ${MAX_PROMO_BPS} (15.00%).`,
      400,
      false,
    );
  }
  if (
    targetFreeThreshold < 0 ||
    targetStockThreshold > 100 ||
    targetFreeThreshold > targetStockThreshold
  ) {
    throw new TapMaybeApiError(
      "INVALID_REQUEST",
      "freeThreshold must be less than or equal to stockThreshold (0..100).",
      400,
      false,
    );
  }

  // Persist shop profile / branding / menu updates
  const updatedShop =
    input.shopName !== undefined ||
    input.tagline !== undefined ||
    input.branding !== undefined ||
    input.menu !== undefined
      ? updateMerchantShopProfile({
          shopName: input.shopName,
          tagline: input.tagline,
          branding: input.branding,
          menu: input.menu,
        })
      : getMerchantShopProfile();

  const targetMenuPrices: [number, number, number] = [
    updatedShop.menu[0]?.priceMicroUsdc ?? currentMenuPrices[0],
    updatedShop.menu[1]?.priceMicroUsdc ?? currentMenuPrices[1],
    updatedShop.menu[2]?.priceMicroUsdc ?? currentMenuPrices[2],
  ];

  const menuPricesChanged =
    input.menu !== undefined &&
    (targetMenuPrices[0] !== currentMenuPrices[0] ||
      targetMenuPrices[1] !== currentMenuPrices[1] ||
      targetMenuPrices[2] !== currentMenuPrices[2]);

  let onChainTx: string | undefined;
  let explorerUrl: string | undefined;

  if (hasEconomicsInput || menuPricesChanged) {
    const updated = await updateMerchantEconomicsOnChain({
      promoBps: targetPromoBps,
      freeThreshold: targetFreeThreshold,
      stockThreshold: targetStockThreshold,
      menuPrices: targetMenuPrices,
      rail: activeRail,
    });
    onChainTx = updated.txSignature;
    explorerUrl = updated.explorerUrl;
  }

  const dashboard = await getMerchantDashboard();
  return {
    dashboard,
    ...(onChainTx ? { onChainTx } : {}),
    ...(explorerUrl ? { explorerUrl } : {}),
  };
}

/**
 * 3.3 POST /api/merchant/pool
 * Executes a REAL on-chain `fund_reward_pool` instruction on the active ER rail
 * (`faucetUsdcAta` -> `rewardPoolUsdcAta`) and returns the refreshed `RewardPoolDTO`.
 */
export async function fundMerchantRewardPoolOnChain(
  amountMicroUsdc: number,
): Promise<FundPoolResponse> {
  const deployment = getDeploymentConfig();
  const relayer = getRelayerKeypair();
  const amount = Math.trunc(amountMicroUsdc);
  const railsToTry = getOrderedRailsToTry();
  let lastError: unknown;

  for (const rail of railsToTry) {
    try {
      const railCfg = deployment.rails[rail];
      const faucetKeypair = getFaucetKeypairForRail(deployment, rail, relayer);
      const faucetUsdcAta = new PublicKey(railCfg.faucetUsdcAta);

      const faucetAccount = await readSplAccountOnRail({
        rail,
        ata: faucetUsdcAta,
        teeSigner: faucetKeypair,
      });
      const faucetBalance = faucetAccount ? Number(faucetAccount.amount) : 0;
      if (faucetBalance < amount) {
        throw new TapMaybeApiError(
          "INSUFFICIENT_BALANCE",
          `Merchant treasury faucet has ${formatMicroUsd(faucetBalance)} available, which is less than the requested ${formatMicroUsd(amount)} top-up.`,
          402,
          false,
          {
            availableUsdcMicro: faucetBalance,
            requestedUsdcMicro: amount,
          },
        );
      }

      const execConn = await getConnectionForRail(rail, faucetKeypair);
      const pool = makeAccountPool({
        deployment,
        rail,
        payer: relayer.publicKey,
        authority: relayer.publicKey,
        funder: faucetKeypair.publicKey,
        funderUsdcAta: faucetUsdcAta,
      });

      const fundIx = buildFundRewardPoolIx(pool, amount);
      const txSignature = await sendAndConfirmOnRail({
        rail,
        connection: execConn,
        instructions: [fundIx],
        feePayer: relayer.publicKey,
        signers: [relayer, faucetKeypair],
      });

      const [merchantCfg, poolInfo] = await Promise.all([
        fetchMerchantConfigCached(deployment, rail, true),
        withTimeout(
          execConn.getAccountInfo(new PublicKey(railCfg.rewardPoolPda), "confirmed"),
          4_000,
          `${rail} post-fund RewardPool`,
        ),
      ]);
      const decodedPool = poolInfo?.data ? decodeRewardPool(poolInfo.data) : null;

      markRailSuccess(rail);
      setActiveRail(rail);

      return {
        fundedMicroUsdc: amount,
        txSignature,
        explorerUrl: buildExplorerTxUrl(txSignature, "devnet"),
        rewardPool: buildRewardPoolDto(
          decodedPool,
          merchantCfg,
          computeAverageMenuPriceMicroUsdc(),
        ),
      };
    } catch (err) {
      if (err instanceof TapMaybeApiError) {
        throw err;
      }
      lastError = err;
      markRailFailure(rail);
    }
  }

  throw new TapMaybeApiError(
    "RPC_UNAVAILABLE",
    `Failed to fund Reward Pool across all rails: ${redactSecrets(
      lastError instanceof Error ? lastError.message : "RPC unreachable",
    )}`,
    503,
    true,
  );
}

async function waitForL1SplBalanceIncrease(params: {
  l1Connection: Connection;
  ata: PublicKey;
  before: bigint;
  expectedDelta: bigint;
  pollIntervalMs?: number;
  timeoutMs?: number;
}): Promise<{ arrived: boolean; after: bigint; elapsedMs: number }> {
  const {
    l1Connection,
    ata,
    before,
    expectedDelta,
    pollIntervalMs = 300,
    timeoutMs = 18_000,
  } = params;
  const start = Date.now();
  const target = before + expectedDelta;

  while (Date.now() - start < timeoutMs) {
    const info = await l1Connection
      .getAccountInfo(ata, "confirmed")
      .catch(() => null);
    const decoded = info?.data ? decodeSplTokenAccount(info.data) : null;
    const current = decoded ? decoded.amount : BigInt(0);
    if (current >= target) {
      return { arrived: true, after: current, elapsedMs: Date.now() - start };
    }
    await sleep(pollIntervalMs);
  }

  const finalInfo = await l1Connection
    .getAccountInfo(ata, "confirmed")
    .catch(() => null);
  const finalDecoded = finalInfo?.data
    ? decodeSplTokenAccount(finalInfo.data)
    : null;
  return {
    arrived: false,
    after: finalDecoded ? finalDecoded.amount : BigInt(0),
    elapsedMs: Date.now() - start,
  };
}

/**
 * Live-verified ER/Magic ATA -> Solana Devnet L1 withdrawal + optional L1 SPL payout transfer
 * (matches `scripts/devnet/verify-v2.ts` Tests C1, C2, and D2).
 */
export async function withdrawSplFromErToL1(params: {
  ownerKeypair: Keypair;
  mint: PublicKey;
  amountRaw?: number;
  destinationWallet: string;
  asset: WithdrawAssetType;
  rail?: ExecutionRail;
}): Promise<{
  txSignature: string;
  explorerUrl: string;
  amountRaw: number;
  method: WithdrawMethod;
}> {
  const deployment = getDeploymentConfig();
  const relayer = getRelayerKeypair();
  const rail = params.rail ?? getActiveRail();
  const l1Conn = getBaseConnection();
  const ownerPubkey = params.ownerKeypair.publicKey;
  const ownerAta = deriveCanonicalAta(ownerPubkey, params.mint);
  const sameWallet = params.destinationWallet === ownerPubkey.toBase58();

  // 1. Read current ER and canonical L1 ATA balances
  const [erDecoded, l1Info] = await Promise.all([
    rail === "devnet_l1"
      ? Promise.resolve(null)
      : readSplAccountOnRail({
          rail,
          ata: ownerAta,
          teeSigner: params.ownerKeypair,
        }),
    withTimeout(
      l1Conn.getAccountInfo(ownerAta, "confirmed"),
      4_000,
      "L1 owner ATA balance",
    ),
  ]);

  const l1Decoded = l1Info?.data ? decodeSplTokenAccount(l1Info.data) : null;
  const erBefore = erDecoded ? erDecoded.amount : BigInt(0);
  const l1Before = l1Decoded ? l1Decoded.amount : BigInt(0);
  const erIsMagicAta = erDecoded?.isMagicAta ?? false;

  const availableForTarget = sameWallet ? erBefore : erBefore + l1Before;
  if (availableForTarget <= BigInt(0)) {
    throw new TapMaybeApiError(
      "INSUFFICIENT_WITHDRAW_BALANCE",
      sameWallet
        ? `No shielded ${params.asset} balance available on ER to withdraw to L1.`
        : `Insufficient ${params.asset} balance available to withdraw.`,
      402,
      false,
      {
        asset: params.asset,
        erBalanceRaw: Number(erBefore),
        l1BalanceRaw: Number(l1Before),
      },
    );
  }

  const withdrawAmount =
    params.amountRaw !== undefined
      ? BigInt(Math.trunc(params.amountRaw))
      : availableForTarget;

  if (withdrawAmount <= BigInt(0)) {
    throw new TapMaybeApiError(
      "INVALID_REQUEST",
      "Withdrawal amount must be greater than zero.",
      400,
      false,
    );
  }

  if (withdrawAmount > availableForTarget) {
    throw new TapMaybeApiError(
      "INSUFFICIENT_WITHDRAW_BALANCE",
      `Requested ${formatWithdrawAssetAmount(params.asset, Number(withdrawAmount))} exceeds available balance (${formatWithdrawAssetAmount(params.asset, Number(availableForTarget))}).`,
      402,
      false,
      {
        asset: params.asset,
        requestedRaw: Number(withdrawAmount),
        availableRaw: Number(availableForTarget),
        erBalanceRaw: Number(erBefore),
        l1BalanceRaw: Number(l1Before),
      },
    );
  }

  const shuttleAmount =
    rail !== "devnet_l1" && erBefore > BigInt(0)
      ? withdrawAmount <= erBefore
        ? withdrawAmount
        : erBefore
      : BigInt(0);

  try {
    let shuttleSig: string | null = null;

    // 2. Shuttle tokens from ER/Magic ATA -> owner's canonical L1 ATA via MagicBlock `withdrawSpl`
    if (shuttleAmount > BigInt(0)) {
      const validatorStr = deployment.rails[rail].validator;
      if (!validatorStr) {
        throw new TapMaybeApiError(
          "WITHDRAW_FAILED",
          `Active rail "${rail}" has no ER validator identity for withdrawSpl.`,
          502,
          false,
        );
      }
      const validator = new PublicKey(validatorStr);

      const withdrawIxs = await withdrawSpl(
        ownerPubkey,
        params.mint,
        shuttleAmount,
        {
          payer: relayer.publicKey,
          validator,
          magicAtaSource: true,
          initAtasIfMissing: true,
        },
      );

      shuttleSig = await sendAndConfirmOnRail({
        rail: "devnet_l1",
        connection: l1Conn,
        instructions: withdrawIxs,
        feePayer: relayer.publicKey,
        signers: [relayer, params.ownerKeypair],
        forceBlockhash: true,
        uniqueTxSalt: false,
      });

      // 3. Poll owner's canonical L1 ATA every 300ms until shuttle arrives (empirically ~3.0s)
      const arrival = await waitForL1SplBalanceIncrease({
        l1Connection: l1Conn,
        ata: ownerAta,
        before: l1Before,
        expectedDelta: shuttleAmount,
        pollIntervalMs: 300,
        timeoutMs: 18_000,
      });

      if (!arrival.arrived) {
        throw new TapMaybeApiError(
          "WITHDRAW_FAILED",
          `ER-to-L1 withdrawal shuttle confirmed (${shuttleSig}), but tokens did not arrive on Devnet L1 within 18s. Please check Explorer and retry.`,
          502,
          true,
          {
            shuttleTxSignature: shuttleSig,
            explorerUrl: buildExplorerTxUrl(shuttleSig, "devnet"),
          },
        );
      }
    }

    // 4. Forward from owner's L1 ATA -> destinationWallet's L1 ATA when withdrawing to another wallet
    let finalTxSig: string;
    if (!sameWallet) {
      const destPubkey = new PublicKey(params.destinationWallet);
      const destAta = deriveCanonicalAta(destPubkey, params.mint);
      const forwardIxs: TransactionInstruction[] = [
        createAssociatedTokenAccountIdempotentInstruction(
          relayer.publicKey,
          destAta,
          destPubkey,
          params.mint,
          TOKEN_PROGRAM_ID,
        ),
        createTransferInstruction(
          ownerAta,
          destAta,
          ownerPubkey,
          withdrawAmount,
          [],
          TOKEN_PROGRAM_ID,
        ),
      ];

      finalTxSig = await sendAndConfirmOnRail({
        rail: "devnet_l1",
        connection: l1Conn,
        instructions: forwardIxs,
        feePayer: relayer.publicKey,
        signers: [relayer, params.ownerKeypair],
        forceBlockhash: true,
        uniqueTxSalt: false,
      });
    } else {
      finalTxSig = shuttleSig!;
    }

    const method: WithdrawMethod =
      shuttleAmount === BigInt(0)
        ? "l1_spl_transfer"
        : params.asset === "NVDAx" || params.asset === "NETx" || erIsMagicAta
          ? "magic_ata_withdraw"
          : "espl_withdraw";

    return {
      txSignature: finalTxSig,
      explorerUrl: buildExplorerTxUrl(finalTxSig, "devnet"),
      amountRaw: Number(withdrawAmount),
      method,
    };
  } catch (err) {
    if (err instanceof TapMaybeApiError) {
      throw err;
    }
    throw new TapMaybeApiError(
      "WITHDRAW_FAILED",
      `On-chain L1 withdrawal failed: ${redactSecrets(
        err instanceof Error ? err.message : String(err),
      )}`,
      502,
      true,
    );
  }
}

/**
 * 3.7 POST /api/withdraw
 * Withdraws Customer assets (`USDC`, `NVDAx`, or `NETx`) from ER/Magic ATA to any
 * real Solana Devnet L1 wallet (`destinationWallet`).
 */
export async function withdrawCustomerAssetToL1(params: {
  session: ServerSessionRecord;
  asset: WithdrawAssetType;
  amountRaw?: number;
  destinationWallet: string;
  signedTxBase64?: string;
}): Promise<WithdrawResponse> {
  const { session, asset, amountRaw, destinationWallet, signedTxBase64 } = params;
  const deployment = getDeploymentConfig();
  const relayer = getRelayerKeypair();
  const rail = getActiveRail();

  const mintStr =
    asset === "USDC"
      ? deployment.mints.usdc
      : asset === "NVDAx"
        ? deployment.mints.nvdax
        : deployment.mints.netx;
  const mintPubkey = new PublicKey(mintStr);

  // Connected Solana wallet path: relayer sponsors 100% of SOL gas & builds a 1-signature L1 tx
  if (session.mode === "wallet") {
    const ownerAddr = session.connectedWalletAddress;
    if (!ownerAddr) {
      throw new TapMaybeApiError(
        "WALLET_NOT_ACTIVATED",
        "Connect your Solana wallet before withdrawing.",
        412,
        false,
      );
    }

    const ownerPubkey = new PublicKey(ownerAddr);
    const l1Conn = getBaseConnection();
    const ownerAta = deriveCanonicalAta(ownerPubkey, mintPubkey);
    const releaseLock = acquireWithdrawLock(`wallet:${ownerAddr}:${asset}`);

    try {
      const live = await readBuyerBalancesAndSession({
        deployment,
        rail,
        buyerPubkey: ownerPubkey,
        relayerKeypair: relayer,
      });

      const availableRaw =
        asset === "USDC"
          ? live.balances.usdcMicro
          : asset === "NVDAx"
            ? live.balances.holdings.nvdax.amountRaw
            : live.balances.holdings.netx.amountRaw;

      const requestedRaw =
        amountRaw !== undefined ? Math.trunc(amountRaw) : availableRaw;

      // Step 2: Submit user-signed 0-SOL-gas withdrawal tx to Solana Devnet L1
      if (signedTxBase64) {
        const rawBytes = Buffer.from(signedTxBase64, "base64");
        const l1Tx = Transaction.from(rawBytes);

        const userSig = l1Tx.signatures.find((s) =>
          s.publicKey.equals(ownerPubkey),
        );
        if (!userSig?.signature || userSig.signature.every((b) => b === 0)) {
          throw new TapMaybeApiError(
            "WALLET_SIGNATURE_INVALID",
            "Connected wallet signature is missing on withdrawal transaction.",
            400,
            false,
          );
        }

        const relayerSig = l1Tx.signatures.find((s) =>
          s.publicKey.equals(relayer.publicKey),
        );
        if (
          relayerSig &&
          (!relayerSig.signature || relayerSig.signature.every((b) => b === 0))
        ) {
          l1Tx.partialSign(relayer);
        }

        const l1InfoBefore = await l1Conn
          .getAccountInfo(ownerAta, "confirmed")
          .catch(() => null);
        const l1Before = l1InfoBefore?.data
          ? (decodeSplTokenAccount(l1InfoBefore.data)?.amount ?? BigInt(0))
          : BigInt(0);

        const txSignature = await withTimeout(
          l1Conn.sendRawTransaction(l1Tx.serialize(), { maxRetries: 3 }),
          8_000,
          "wallet L1 withdraw send",
        );
        const bh = await getCachedBlockhash("devnet_l1", l1Conn, false);
        const conf = await withTimeout(
          l1Conn.confirmTransaction(
            {
              signature: txSignature,
              blockhash: bh.blockhash,
              lastValidBlockHeight: bh.lastValidBlockHeight,
            },
            "confirmed",
          ),
          20_000,
          "wallet L1 withdraw confirm",
        );
        if (conf.value.err) {
          throw new TapMaybeApiError(
            "WITHDRAW_FAILED",
            `On-chain withdrawal failed: ${JSON.stringify(conf.value.err)}`,
            502,
            true,
          );
        }

        if (rail !== "devnet_l1" && requestedRaw > 0) {
          await waitForL1SplBalanceIncrease({
            l1Connection: l1Conn,
            ata: ownerAta,
            before: l1Before,
            expectedDelta: BigInt(requestedRaw),
            timeoutMs: 10_000,
          });
        }

        if (asset === "USDC") {
          const tracked = getRuntimeStore().externalWalletBalances.get(ownerAddr);
          if (tracked) {
            getRuntimeStore().externalWalletBalances.set(ownerAddr, {
              usdcMicro: Math.max(0, tracked.usdcMicro - requestedRaw),
              updatedAtMs: Date.now(),
            });
          }
        }

        const refreshed = await readBuyerBalancesAndSession({
          deployment,
          rail,
          buyerPubkey: ownerPubkey,
          relayerKeypair: relayer,
        });

        const method: WithdrawMethod =
          rail === "devnet_l1"
            ? "l1_spl_transfer"
            : asset === "NVDAx" || asset === "NETx"
              ? "magic_ata_withdraw"
              : "espl_withdraw";

        return {
          asset,
          amountRaw: requestedRaw,
          amountFormatted: formatWithdrawAssetAmount(asset, requestedRaw),
          destinationWallet,
          txSignature,
          explorerUrl: buildExplorerTxUrl(txSignature, "devnet"),
          method,
          balances: refreshed.balances,
        };
      }

      // Step 1: Prepare unsigned L1 withdrawal tx (relayer pays 100% of SOL fees)
      if (availableRaw <= 0 || requestedRaw <= 0) {
        throw new TapMaybeApiError(
          "INSUFFICIENT_WITHDRAW_BALANCE",
          `No shielded ${asset} balance available to withdraw to Solana L1.`,
          402,
          false,
        );
      }
      if (requestedRaw > availableRaw) {
        throw new TapMaybeApiError(
          "INSUFFICIENT_WITHDRAW_BALANCE",
          `Requested ${formatWithdrawAssetAmount(asset, requestedRaw)} exceeds available balance (${formatWithdrawAssetAmount(asset, availableRaw)}).`,
          402,
          false,
        );
      }

      const ixs: TransactionInstruction[] = [];
      const destPubkey = new PublicKey(destinationWallet);
      const sameWallet = destPubkey.equals(ownerPubkey);

      if (rail !== "devnet_l1") {
        const validatorStr = deployment.rails[rail].validator;
        if (!validatorStr) {
          throw new TapMaybeApiError(
            "WITHDRAW_FAILED",
            `Active rail "${rail}" has no validator identity for withdrawSpl.`,
            502,
            false,
          );
        }
        const withdrawIxs = await withdrawSpl(
          ownerPubkey,
          mintPubkey,
          BigInt(requestedRaw),
          {
            payer: relayer.publicKey,
            validator: new PublicKey(validatorStr),
            magicAtaSource: true,
            initAtasIfMissing: true,
          },
        );
        ixs.push(...withdrawIxs);
      } else if (!sameWallet) {
        const destAta = deriveCanonicalAta(destPubkey, mintPubkey);
        ixs.push(
          createAssociatedTokenAccountIdempotentInstruction(
            relayer.publicKey,
            destAta,
            destPubkey,
            mintPubkey,
            TOKEN_PROGRAM_ID,
          ),
          createTransferInstruction(
            ownerAta,
            destAta,
            ownerPubkey,
            BigInt(requestedRaw),
            [],
            TOKEN_PROGRAM_ID,
          ),
        );
      } else {
        throw new TapMaybeApiError(
          "INVALID_REQUEST",
          `Your ${asset} tokens are already settled on Solana Devnet L1 in your wallet.`,
          400,
          false,
        );
      }

      const bh = await getCachedBlockhash("devnet_l1", l1Conn, true);
      const tx = new Transaction({
        feePayer: relayer.publicKey,
        blockhash: bh.blockhash,
        lastValidBlockHeight: bh.lastValidBlockHeight,
      });
      for (const ix of ixs) {
        tx.add(ix);
      }
      tx.partialSign(relayer);

      const method: WithdrawMethod =
        rail === "devnet_l1"
          ? "l1_spl_transfer"
          : asset === "NVDAx" || asset === "NETx"
            ? "magic_ata_withdraw"
            : "espl_withdraw";

      return {
        asset,
        amountRaw: requestedRaw,
        amountFormatted: formatWithdrawAssetAmount(asset, requestedRaw),
        destinationWallet: rail !== "devnet_l1" ? ownerAddr : destinationWallet,
        txSignature: "",
        explorerUrl: "",
        method,
        requiresWalletSignature: true,
        transactionBase64: tx
          .serialize({ requireAllSignatures: false, verifySignatures: false })
          .toString("base64"),
      };
    } finally {
      releaseLock();
    }
  }

  const demoCard = getDemoCardForSession(session);

  const releaseLock = acquireWithdrawLock(`cust:${demoCard.walletAddress}:${asset}`);
  try {
    const result = await withdrawSplFromErToL1({
      ownerKeypair: demoCard.keypair,
      mint: new PublicKey(mintStr),
      amountRaw,
      destinationWallet,
      asset,
      rail,
    });

    const refreshed = await readBuyerBalancesAndSession({
      deployment,
      rail,
      buyerPubkey: demoCard.keypair.publicKey,
      demoCardKeypair: demoCard.keypair,
      relayerKeypair: relayer,
    });

    return {
      asset,
      amountRaw: result.amountRaw,
      amountFormatted: formatWithdrawAssetAmount(asset, result.amountRaw),
      destinationWallet,
      txSignature: result.txSignature,
      explorerUrl: result.explorerUrl,
      method: result.method,
      balances: refreshed.balances,
    };
  } finally {
    releaseLock();
  }
}

/**
 * 3.4 POST /api/merchant/withdraw
 * Withdraws real settled Merchant USDC revenue from ER/L1 to any valid Solana Devnet
 * wallet (`destinationWallet`) using `merchantWallet` from `.tapmaybe-keys/wallets.json`.
 */
export async function withdrawMerchantRevenueToL1(params: {
  amountMicroUsdc?: number;
  destinationWallet: string;
}): Promise<WithdrawResponse> {
  const deployment = getDeploymentConfig();
  const relayer = getRelayerKeypair();
  const merchantKeypair = resolveMerchantKeypair(deployment);

  if (!merchantKeypair) {
    throw new TapMaybeApiError(
      "INTERNAL_ERROR",
      "Merchant wallet keypair is not configured on the server.",
      500,
      false,
    );
  }

  const rail = getActiveRail();
  const releaseLock = acquireWithdrawLock(`merchant:${deployment.merchantWallet}`);

  try {
    const result = await withdrawSplFromErToL1({
      ownerKeypair: merchantKeypair,
      mint: new PublicKey(deployment.mints.usdc),
      amountRaw: params.amountMicroUsdc,
      destinationWallet: params.destinationWallet,
      asset: "USDC",
      rail,
    });

    // Refresh live Merchant Revenue & RewardPool stats
    const railCfg = deployment.rails[rail];
    const railConn = await getConnectionForRail(rail, relayer);
    const poolInfo = await withTimeout(
      railConn.getAccountInfo(new PublicKey(railCfg.rewardPoolPda), "confirmed"),
      4_000,
      `${rail} post-withdraw RewardPool`,
    ).catch(() => null);
    const decodedPool = poolInfo?.data ? decodeRewardPool(poolInfo.data) : null;
    const revenue = await getMerchantRevenue({
      deployment,
      rail,
      rewardPool: decodedPool,
    });

    return {
      asset: "USDC",
      amountRaw: result.amountRaw,
      amountFormatted: formatWithdrawAssetAmount("USDC", result.amountRaw),
      destinationWallet: params.destinationWallet,
      txSignature: result.txSignature,
      explorerUrl: result.explorerUrl,
      method: result.method,
      revenue,
    };
  } finally {
    releaseLock();
  }
}
