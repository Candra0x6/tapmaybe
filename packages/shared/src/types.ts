// Frozen domain, telemetry, receipt, deployment & REST API DTO types for TapMaybe (v1 + v2).
// Authoritative contracts:
// - docs/contracts/API_CONTRACT.md (v1)
// - docs/contracts/API_CONTRACT_V2.md (v2 addendum)
// - docs/contracts/PROGRAM_SPEC.md

export type DefaultMenuItemSlug = "iced-latte" | "matcha" | "croissant";
export type MenuItemSlug = DefaultMenuItemSlug | (string & {});

export type DefaultMenuItemId = 1 | 2 | 3;
export type MenuItemId = number;

export type MenuItemIcon =
  | "latte"
  | "matcha"
  | "croissant"
  | "espresso"
  | "boba"
  | "custom";

export type SessionMode = "demo" | "wallet";

export type ExecutionRail = "tee_per" | "er_asia" | "devnet_l1";
export type RailSeedTag = 0 | 1 | 2;

export type OutcomeKind =
  | "free_rebate"
  | "stock_nvdax"
  | "stock_netx"
  | "normal_paid";

export type StockSymbol = "NVDAx" | "NETx";
export type StockCompanyName = "NVIDIA Corp." | "Cloudflare, Inc.";

export type ExplorerProofStatus = "committing" | "committed" | "er_only";

export const enum OnChainCheckoutStatus {
  Idle = 0,
  PendingVrf = 1,
  Fulfilled = 2,
}

export const enum OnChainOutcomeType {
  None = 0,
  FreeRebate = 1,
  StockNvdax = 2,
  StockNetx = 3,
  NormalPaid = 4,
}

export const enum OnChainStockTicker {
  Nvdax = 0,
  Netx = 1,
}

export interface MenuItemDTO {
  id: MenuItemId;
  slug: MenuItemSlug;
  name: string;
  subtitle: string;
  /** Canonical micro-USDC price (`5_000_000` = `$5.00`, v1 key). Always equals `priceMicroUsdc`. */
  priceUsdcMicro: number;
  /** Canonical v2 micro-USDC price (`5_000_000` = `$5.00`). Always equals `priceUsdcMicro`. */
  priceMicroUsdc: number;
  /** Formatted display price string (e.g. `"$5.00"`). */
  priceFormatted: string;
  /** Display icon category for catalog cards & Merchant POS editor. */
  icon: MenuItemIcon;
  isDefault?: boolean;
}

export interface MenuItemInputDTO {
  id?: number;
  slug: string;
  name: string;
  subtitle: string;
  priceMicroUsdc: number;
  priceUsdcMicro?: number;
  priceFormatted?: string;
  icon: MenuItemIcon;
  isDefault?: boolean;
}

export interface StockHoldingDTO {
  symbol: StockSymbol;
  companyName: StockCompanyName;
  mint: string;
  amountRaw: number; // 6-decimal base units
  usdValueMicro: number; // computed against referencePriceUsdMicro
  referencePriceUsdMicro: number; // 140_000_000 (NVDAx) | 115_000_000 (NETx)
  ataAddress: string;
  isMagicAta: boolean;
}

export interface BalancesDTO {
  usdcMicro: number;
  usdcMint: string;
  holdings: {
    nvdax: StockHoldingDTO;
    netx: StockHoldingDTO;
  };
  /** Real Solana Devnet L1 USDC balance in micro-USDC (v2). */
  l1UsdcMicro?: number;
  /** Formatted Solana Devnet L1 USDC balance string, e.g. `"$12.50"` (v2). */
  l1UsdcFormatted?: string;
  /** Real Solana Devnet L1 NVDAx balance in 6-decimal raw units (v2). */
  l1NvdaxRaw?: number;
  /** Real Solana Devnet L1 NETx balance in 6-decimal raw units (v2). */
  l1NetxRaw?: number;
}

export interface SessionInfoDTO {
  sessionId: string;
  mode: SessionMode;
  walletAddress: string; // Assigned Demo Card pubkey OR connected external wallet pubkey
  checkoutSessionPda: string;
  isShieldedReady: boolean; // true immediately for Demo Card; true for Wallet after 1-time activate
  needsWalletActivation: boolean; // true only for connected external wallet before 1-time activate
  topUpAmountUsdcMicro: number; // 25_000_000 ($25.00)
  maxBalanceUsdcMicro: number; // 250_000_000 ($250.00)
  topUpsRemainingInWindow: number; // max 5 per 5 min
  totalTaps: number;
}

export interface RewardPoolDTO {
  balanceUsdcMicro: number;
  promoBps: number; // 400 (4.00%)
  platformFeeBps: number; // 100 (1.00%)
  stockBonusValueMicroUsd: number; // 500_000 ($0.50)
  /** Estimated number of average-priced free orders currently covered by the pool (v2). */
  estimatedFreeCoffeesCovered?: number;
  odds: {
    freePct: number; // 35
    stockPct: number; // 35
    normalPct: number; // 30
    isDemoOdds: boolean; // true
  };
  stats: {
    totalCheckouts: number;
    totalFreeWins: number;
    totalStockNvdaxWins: number;
    totalStockNetxWins: number;
    totalNormalPaids: number;
    totalRebatesPaidUsdcMicro: number;
    totalPromoInflowUsdcMicro: number;
    totalFeesCollectedUsdcMicro: number;
    totalMerchantNetUsdcMicro: number;
  };
}

export interface ReceiptAccountingDTO {
  itemPriceUsdcMicro: number;
  buyerPaidUsdcMicro: number; // 0 on free_rebate; itemPriceUsdcMicro on stock/normal
  rebateUsdcMicro: number; // itemPriceUsdcMicro on free_rebate; 0 otherwise
  promoToPoolUsdcMicro: number; // 0 on free_rebate; 4% on stock/normal
  platformFeeUsdcMicro: number; // 1% on all branches
  merchantGrossUsdcMicro: number; // 100% of itemPriceUsdcMicro
  merchantNetUsdcMicro: number; // 99% on free_rebate; 95% on stock/normal
  poolDeltaUsdcMicro: number; // -itemPriceUsdcMicro on free_rebate; +promoToPoolUsdcMicro otherwise
}

export interface ReceiptStockRewardDTO {
  symbol: StockSymbol;
  companyName: StockCompanyName;
  mint: string;
  amountRaw: number;
  usdValueMicro: number; // 500_000 ($0.50)
  destinationAta: string;
  viaMagicAta: boolean;
  magicAtaCreatedNow: boolean; // true if ix 36 created zero-rent Magic ATA during this tap
  magicAtaTxSignature: string | null;
}

export interface ReceiptVrfProofDTO {
  roll: number; // 0..=99
  randomnessHex: string; // 64 lowercase hex chars (32 bytes)
  queueAddress: string;
  settledSlot: number;
}

export interface ReceiptTelemetryDTO {
  executionRail: ExecutionRail;
  isShieldedTee: boolean;
  totalLatencyMs: number; // Real measured end-to-end ms
  checkoutTxMs: number;
  vrfFulfillMs: number;
  stockSettleMs: number;
  stateSyncMs: number;
}

export interface ReceiptProofLinksDTO {
  erCheckoutTxSignature: string;
  checkoutSessionPda: string;
  l1CommitSignature: string | null;
  explorerStatus: ExplorerProofStatus;
  explorerUrl: string; // Upgrades from PDA URL -> L1 Commit TX URL once committed
}

export interface ReceiptDTO {
  id: string; // e.g. "rcpt_0042_8f3a1c"
  receiptNumber: string; // e.g. "#TM-0042"
  orderNonce: number;
  createdAtIso: string;
  buyerWallet: string;
  mode: SessionMode;
  itemId: MenuItemId;
  itemSlug: MenuItemSlug;
  itemName: string;
  /** Linked Merchant POS order ID when paid via a v2 QR bill (optional). */
  orderId?: string;
  /** Merchant display name captured on the receipt (v2, optional). */
  shopName?: string;
  outcome: OutcomeKind;
  accounting: ReceiptAccountingDTO;
  stockReward: ReceiptStockRewardDTO | null;
  vrf: ReceiptVrfProofDTO;
  telemetry: ReceiptTelemetryDTO;
  proof: ReceiptProofLinksDTO;
}

export interface ProofOfWorkStackDTO {
  cluster: "devnet";
  executionRail: ExecutionRail;
  isShieldedTee: boolean;
  validatorIdentity: string;
  teeAttestationVerified: boolean;
  teeAttestationCheckedAtIso: string | null;
  programId: string;
  programExplorerUrl: string;
  relayerWallet: string;
  relayerExplorerUrl: string;
  platformFeeAccount: string; // Fee Vault owner registered on build.magicblock.app
  feeVaultAta: string;
  feeVaultExplorerUrl: string;
  rewardPoolPda: string;
  rewardPoolExplorerUrl: string;
  merchantConfigPda: string;
  merchantConfigExplorerUrl?: string;
  mints: {
    usdc: string;
    nvdax: string;
    netx: string;
  };
}

/** v2 alias for `ProofOfWorkStackDTO` used in Merchant Dashboard payloads. */
export type ProofOfWorkSummaryDTO = ProofOfWorkStackDTO;

export type ApiErrorCode =
  | "INVALID_REQUEST"
  | "INSUFFICIENT_BALANCE"
  | "RATE_LIMITED"
  | "BALANCE_CAP_REACHED"
  | "CHECKOUT_IN_FLIGHT"
  | "WALLET_NOT_ACTIVATED"
  | "WALLET_SIGNATURE_INVALID"
  | "VRF_TIMEOUT"
  | "RECEIPT_NOT_FOUND"
  | "ORDER_NOT_FOUND"
  | "ORDER_ALREADY_PAID"
  | "ORDER_EXPIRED"
  | "PAYMENT_LINK_NOT_FOUND"
  | "PAYMENT_LINK_INACTIVE"
  | "PAYMENT_LINK_LIMIT_REACHED"
  | "PAYMENT_LINK_CODE_TAKEN"
  | "INSUFFICIENT_WITHDRAW_BALANCE"
  | "WITHDRAW_FAILED"
  | "RPC_UNAVAILABLE"
  | "INTERNAL_ERROR";

export interface ApiErrorBody {
  ok: false;
  error: {
    code: ApiErrorCode;
    message: string;
    retryable: boolean;
    details?: Record<string, unknown>;
  };
}

export interface ApiSuccessBody<T> {
  ok: true;
  data: T;
}

export type ApiResponse<T> = ApiSuccessBody<T> | ApiErrorBody;

// ---------------------------------------------------------------------------
// Endpoint Request & Response Contracts (API_CONTRACT.md §3)
// ---------------------------------------------------------------------------

// 3.1 GET /api/health
export interface HealthRailStatusDTO {
  healthy: boolean;
  rpcLatencyMs: number | null;
  vrfOracleReady: boolean;
  teeAttestationVerified?: boolean;
  validatorIdentity?: string;
}

export interface HealthDataDTO {
  status: "healthy" | "degraded";
  timestampIso: string;
  activeRail: ExecutionRail;
  rails: {
    tee_per: HealthRailStatusDTO;
    er_asia: HealthRailStatusDTO;
    devnet_l1: HealthRailStatusDTO;
  };
  vaultSolvent: {
    relayerSol: number;
    rewardPoolUsdcMicro: number;
    faucetUsdcMicro: number;
    nvdaxVaultRaw: number;
    netxVaultRaw: number;
  };
  demoPool: {
    totalCards: number;
    activeSessions: number;
  };
  proofOfWork: {
    programId: string;
    relayerWallet: string;
    platformFeeAccount: string;
  };
}

export type HealthResponse = ApiResponse<HealthDataDTO>;

// 3.2 GET /api/state
export interface PosStateDataDTO {
  session: SessionInfoDTO;
  balances: BalancesDTO;
  pool: RewardPoolDTO;
  menu: MenuItemDTO[];
  recentReceipts: ReceiptDTO[];
  proofOfWork: ProofOfWorkStackDTO;
  /** Live Merchant shop display name (v2). */
  shopName?: string;
  /** Live Merchant shop tagline (v4). */
  tagline?: string;
  /** Live Merchant thin storefront customization & copyable slug (v4). */
  branding?: StorefrontBrandingDTO;
  /** Live on-chain economics & VRF preset configuration (v2). */
  economics?: EconomicsConfigDTO;
  /** Currently active open Merchant POS bill awaiting payment, if any (v2). */
  activeMerchantOrder?: MerchantOrderDTO | null;
}

/** v2 alias for `PosStateDataDTO`. */
export type PosStateResponse = PosStateDataDTO;

export type StateResponse = ApiResponse<PosStateDataDTO>;

// 3.3 POST /api/session
export type SessionRequest =
  | { action: "init_demo" }
  | { action: "reset_demo" }
  | { action: "switch_to_demo" }
  | { action: "connect_wallet"; walletAddress: string }
  | { action: "prepare_wallet_activate"; walletAddress: string }
  | {
      action: "confirm_wallet_activate";
      walletAddress: string;
      signedL1TxBase64: string;
      signedErApproveTxBase64?: string;
    };

export interface PrepareWalletActivateDataDTO {
  walletAddress: string;
  l1TransactionBase64: string;
  erApproveTransactionBase64: string;
  validatorIdentity: string;
  seededUsdcMicro: number;
}

export type SessionResponse = ApiResponse<
  PosStateDataDTO | PrepareWalletActivateDataDTO
>;

// 3.4 POST /api/topup
export interface TopUpRequest {
  walletAddress?: string | null;
}

export interface TopUpDataDTO {
  creditedUsdcMicro: number;
  newBalanceUsdcMicro: number;
  txSignature: string;
  executionRail: ExecutionRail;
  latencyMs: number;
  topUpsRemainingInWindow: number;
}

export type TopUpResponse = ApiResponse<TopUpDataDTO>;

// 3.5 POST /api/checkout (v1 itemSlug + v2 orderId / customAmountMicroUsdc + v5 paymentLinkCode)
export interface CheckoutRequest {
  itemSlug?: MenuItemSlug;
  orderId?: string;
  paymentLinkCode?: string;
  quantity?: number;
  customerNote?: string;
  customAmountMicroUsdc?: number;
  customLabel?: string;
  idempotencyKey: string;
}

export interface CheckoutDataDTO {
  receipt: ReceiptDTO;
  balances: BalancesDTO;
  pool: RewardPoolDTO;
  /** Updated Merchant POS order when checkout fulfilled a live QR bill or Payment Link (v2/v5). */
  order?: MerchantOrderDTO;
  /** Updated Payment Link stats/status when checkout came through /p/[code] (v5). */
  paymentLink?: PaymentLinkDTO;
}

export type CheckoutResponse = ApiResponse<CheckoutDataDTO>;

// 3.6 GET /api/receipt/:id
export interface ReceiptLookupDataDTO {
  receipt: ReceiptDTO;
}

export type ReceiptLookupResponse = ApiResponse<ReceiptLookupDataDTO>;

// ---------------------------------------------------------------------------
// TapMaybe v2 Domain & REST API Contracts (API_CONTRACT_V2.md)
// ---------------------------------------------------------------------------

export type EconomicsPresetId = "demo" | "cafe";
export type EconomicsPresetMode = EconomicsPresetId | "custom";

export interface EconomicsPresetDefinition {
  readonly id: EconomicsPresetId;
  readonly label: string;
  readonly description: string;
  readonly promoBps: number;
  readonly freeThreshold: number;
  readonly stockThreshold: number;
}

export type StorefrontThemeId = "ocean" | "matcha" | "violet" | "obsidian";

export type StorefrontIconId =
  | "coffee"
  | "matcha"
  | "croissant"
  | "store"
  | "sparkle"
  | "bolt";

export interface StorefrontThemePalette {
  readonly id: StorefrontThemeId;
  readonly label: string;
  readonly description: string;
  readonly swatchHex: string;
  readonly cardGradient: string;
  readonly cardBorder: string;
  readonly cardSheen: string;
  readonly cardShadow: string;
  readonly stageGradient: string;
  readonly pageBackground: string;
  readonly accentColor: string;
  readonly softBg: string;
  readonly softBorder: string;
  readonly badgeText: string;
}

export interface StorefrontBrandingDTO {
  slug: string;
  accentTheme: StorefrontThemeId;
  icon: StorefrontIconId;
  welcomeNote: string;
  showRewardTeaser: boolean;
}

export interface MerchantShopProfile {
  shopName: string;
  tagline: string;
  branding: StorefrontBrandingDTO;
  menu: MenuItemDTO[];
  updatedAt: string;
}

export interface EconomicsConfigDTO {
  preset: EconomicsPresetMode;
  promoBps: number;
  platformFeeBps: number;
  freeOddsPct: number;
  stockOddsPct: number;
  normalOddsPct: number;
  freeThreshold: number;
  stockThreshold: number;
  lastUpdateTx?: string;
  lastUpdateExplorerUrl?: string;
}

export type MerchantOrderStatus = "pending" | "paid" | "expired";

export interface MerchantOrderItemDTO {
  name: string;
  quantity: number;
  unitPriceMicroUsdc: number;
}

export interface MerchantOrderDTO {
  orderId: string; // e.g. "ord_a1b2c3d4"
  shopName: string;
  label: string; // e.g. "2x Matcha + Croissant" or "Custom Charge"
  items: MerchantOrderItemDTO[];
  amountMicroUsdc: number;
  amountFormatted: string;
  status: MerchantOrderStatus;
  payPath: string; // `/pay/${orderId}`
  paymentLinkCode?: string;
  paymentLinkTitle?: string;
  customerNote?: string;
  createdAt: string;
  expiresAt: string;
  paidAt?: string;
  receipt?: ReceiptDTO;
}

export type PaymentLinkType =
  | "fixed_item"
  | "customer_amount"
  | "storefront_menu";

export type PaymentLinkAfterPaymentMode = "confirmation" | "redirect";

export interface PaymentLinkStatsDTO {
  paymentsCount: number;
  grossVolumeMicroUsdc: number;
  grossVolumeFormatted: string;
  freeWinsCount: number;
  stockWinsCount: number;
  lastPaidAt?: string;
}

export interface PaymentLinkDTO {
  id: string; // e.g. "plink_a1b2c3d4"
  code: string; // URL slug e.g. "iced-latte-drop" -> /p/iced-latte-drop
  title: string;
  description: string;
  type: PaymentLinkType;
  active: boolean;
  inactiveMessage: string;
  itemSlug?: string;
  unitPriceMicroUsdc?: number;
  unitPriceFormatted?: string;
  itemIcon?: MenuItemIcon;
  adjustableQuantity: boolean;
  minQuantity: number;
  maxQuantity: number;
  suggestedAmountsMicroUsdc?: number[];
  minAmountMicroUsdc?: number;
  maxAmountMicroUsdc?: number;
  collectNote: boolean;
  noteLabel: string;
  notePlaceholder: string;
  noteRequired: boolean;
  maxPayments: number | null;
  afterPaymentMode: PaymentLinkAfterPaymentMode;
  afterPaymentMessage: string;
  redirectUrl?: string;
  payPath: string; // `/p/${code}`
  createdAt: string;
  updatedAt: string;
  stats: PaymentLinkStatsDTO;
}

export interface CreatePaymentLinkRequest {
  title: string;
  description?: string;
  code?: string;
  type: PaymentLinkType;
  itemSlug?: string;
  unitPriceMicroUsdc?: number;
  itemIcon?: MenuItemIcon;
  adjustableQuantity?: boolean;
  minQuantity?: number;
  maxQuantity?: number;
  suggestedAmountsMicroUsdc?: number[];
  minAmountMicroUsdc?: number;
  maxAmountMicroUsdc?: number;
  collectNote?: boolean;
  noteLabel?: string;
  notePlaceholder?: string;
  noteRequired?: boolean;
  maxPayments?: number | null;
  inactiveMessage?: string;
  afterPaymentMode?: PaymentLinkAfterPaymentMode;
  afterPaymentMessage?: string;
  redirectUrl?: string;
}

export interface UpdatePaymentLinkRequest {
  title?: string;
  description?: string;
  active?: boolean;
  inactiveMessage?: string;
  unitPriceMicroUsdc?: number;
  itemIcon?: MenuItemIcon;
  adjustableQuantity?: boolean;
  minQuantity?: number;
  maxQuantity?: number;
  suggestedAmountsMicroUsdc?: number[];
  collectNote?: boolean;
  noteLabel?: string;
  notePlaceholder?: string;
  noteRequired?: boolean;
  maxPayments?: number | null;
  afterPaymentMode?: PaymentLinkAfterPaymentMode;
  afterPaymentMessage?: string;
  redirectUrl?: string | null;
}

export interface ListPaymentLinksResponse {
  paymentLinks: PaymentLinkDTO[];
}

export interface CreatePaymentLinkResponse {
  paymentLink: PaymentLinkDTO;
}

export interface UpdatePaymentLinkResponse {
  paymentLink: PaymentLinkDTO;
}

export interface GetPaymentLinkResponse {
  paymentLink: PaymentLinkDTO;
  shopName: string;
  tagline: string;
  branding: StorefrontBrandingDTO;
  menu: MenuItemDTO[];
  rewardPool: RewardPoolDTO;
  economics: EconomicsConfigDTO;
}

export interface MerchantRevenueDTO {
  erMicroUsdc: number;
  erFormatted: string;
  l1MicroUsdc: number;
  l1Formatted: string;
  merchantWallet: string;
  merchantUsdcAta: string;
  totalSettledOrders: number;
  totalGrossVolumeMicroUsdc: number;
  totalGrossVolumeFormatted: string;
  totalFreeRebatesCoveredCount: number;
}

// GET /api/merchant
export interface MerchantDashboardResponse {
  shop: MerchantShopProfile;
  economics: EconomicsConfigDTO;
  revenue: MerchantRevenueDTO;
  rewardPool: RewardPoolDTO;
  paymentLinks: PaymentLinkDTO[];
  activeOrder: MerchantOrderDTO | null;
  recentOrders: MerchantOrderDTO[];
  proofOfWork: ProofOfWorkSummaryDTO;
  activeRail: ExecutionRail;
}

export type MerchantDashboardApiResponse =
  ApiResponse<MerchantDashboardResponse>;

// POST /api/orders
export interface CreateOrderItemInputDTO {
  slug?: string;
  name: string;
  quantity: number;
  unitPriceMicroUsdc: number;
}

export interface CreateOrderRequest {
  items?: CreateOrderItemInputDTO[];
  amountMicroUsdc?: number;
  label?: string;
  expiresInSeconds?: number;
}

export interface CreateOrderResponse {
  order: MerchantOrderDTO;
}

export type CreateOrderApiResponse = ApiResponse<CreateOrderResponse>;

// GET /api/orders/[id]
export interface GetOrderResponse {
  order: MerchantOrderDTO;
  shopName: string;
  tagline?: string;
  branding?: StorefrontBrandingDTO;
  rewardPool: RewardPoolDTO;
  economics: EconomicsConfigDTO;
}

export type GetOrderApiResponse = ApiResponse<GetOrderResponse>;

// POST /api/merchant/config
export interface UpdateMerchantConfigRequest {
  shopName?: string;
  tagline?: string;
  branding?: Partial<StorefrontBrandingDTO>;
  menu?: MenuItemInputDTO[];
  preset?: EconomicsPresetMode;
  promoBps?: number;
  freeThreshold?: number;
  stockThreshold?: number;
}

export interface UpdateMerchantConfigResponse {
  dashboard: MerchantDashboardResponse;
  onChainTx?: string;
  explorerUrl?: string;
}

export type UpdateMerchantConfigApiResponse =
  ApiResponse<UpdateMerchantConfigResponse>;

// POST /api/merchant/pool
export interface FundPoolRequest {
  amountMicroUsdc: number;
}

export interface FundPoolResponse {
  fundedMicroUsdc: number;
  txSignature: string;
  explorerUrl: string;
  rewardPool: RewardPoolDTO;
}

export type FundPoolApiResponse = ApiResponse<FundPoolResponse>;

// POST /api/withdraw & POST /api/merchant/withdraw
export type WithdrawAssetType = "USDC" | "NVDAx" | "NETx";

export type WithdrawMethod =
  | "magic_ata_withdraw"
  | "espl_withdraw"
  | "l1_spl_transfer";

export interface CustomerWithdrawRequest {
  asset: WithdrawAssetType;
  /** Raw 6-decimal units to withdraw. Omit to withdraw full available balance. */
  amountRaw?: number;
  destinationWallet: string;
  /** Signed base64 L1 withdrawal transaction when withdrawing from a connected Solana wallet. */
  signedTxBase64?: string;
}

export interface MerchantWithdrawRequest {
  /** Micro-USDC amount to withdraw. Omit to withdraw full available merchant revenue. */
  amountMicroUsdc?: number;
  destinationWallet: string;
}

export interface WithdrawResponse {
  asset: WithdrawAssetType;
  amountRaw: number;
  amountFormatted: string;
  destinationWallet: string;
  txSignature: string;
  explorerUrl: string;
  method: WithdrawMethod;
  /** True on step 1 of connected-wallet L1 withdrawals (user signs 0-SOL-gas tx once). */
  requiresWalletSignature?: boolean;
  transactionBase64?: string;
  balances?: BalancesDTO;
  revenue?: MerchantDashboardResponse["revenue"];
}

export type WithdrawApiResponse = ApiResponse<WithdrawResponse>;

// ---------------------------------------------------------------------------
// Devnet Deployment Manifest Contract (scripts/devnet/deployment.json)
// ---------------------------------------------------------------------------

export interface RailDeploymentConfig {
  seedTag: RailSeedTag;
  validator: string | null;
  rpcUrl: string;
  merchantConfigPda: string;
  rewardPoolPda: string;
  vaultAuthorityPda: string;
  erFeePayerPda: string;
  escrowUsdcAta: string;
  rewardPoolUsdcAta: string;
  merchantUsdcAta: string;
  feeVaultUsdcAta: string;
  nvdaxVaultAta: string;
  netxVaultAta: string;
  faucetUsdcAta: string;
}

export interface DemoCardDeploymentEntry {
  index: number;
  walletAddress: string;
  usdcAta: string;
  sessions: Record<ExecutionRail, string>;
}

export interface DeploymentConfig {
  cluster: "devnet";
  programId: string;
  authority: string;
  merchantWallet: string;
  platformFeeAccount: string;
  poolOwner: string;
  escrowOwner: string;
  faucetOwner: string;
  mints: {
    usdc: string;
    nvdax: string;
    netx: string;
  };
  rails: Record<ExecutionRail, RailDeploymentConfig>;
  demoCards: DemoCardDeploymentEntry[];
  deployedAtIso: string;
}
