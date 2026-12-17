import crypto from "node:crypto";
import {
  BN,
  BorshAccountsCoder,
  BorshInstructionCoder,
  type Idl,
} from "@coral-xyz/anchor";

type IdlInstruction = Idl["instructions"][number];
type IdlInstructionAccountItem = IdlInstruction["accounts"][number];
type IdlInstructionAccount = Exclude<
  IdlInstructionAccountItem,
  { accounts: readonly unknown[] }
>;
import {
  delegateBufferPdaFromDelegatedAccountAndOwnerProgram,
  delegationMetadataPdaFromDelegatedAccount,
  delegationRecordPdaFromDelegatedAccount,
  isMagicAtaTokenAccount,
  magicFeeVaultPdaFromValidator,
} from "@magicblock-labs/ephemeral-rollups-sdk";
import {
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  type AccountMeta,
} from "@solana/web3.js";
import {
  DELEGATION_PROGRAM_ID,
  MAGIC_CONTEXT_ID,
  MAGIC_PROGRAM_ID,
  OnChainCheckoutStatus,
  OnChainOutcomeType,
  TOKEN_PROGRAM_ID_STR,
  VRF_PROGRAM_ID,
} from "@tapmaybe/shared";
import { getTapMaybeIdl } from "./config";

const SLOT_HASHES_SYSVAR = new PublicKey(
  "SysvarS1otHashes111111111111111111111111111",
);
const DELEGATION_PROGRAM_PK = new PublicKey(DELEGATION_PROGRAM_ID);
const MAGIC_PROGRAM_PK = new PublicKey(MAGIC_PROGRAM_ID);
const MAGIC_CONTEXT_PK = new PublicKey(MAGIC_CONTEXT_ID);
const VRF_PROGRAM_PK = new PublicKey(VRF_PROGRAM_ID);
const TOKEN_PROGRAM_PK = new PublicKey(TOKEN_PROGRAM_ID_STR);

const accountsCoderCache = new WeakMap<Idl, BorshAccountsCoder>();
const instructionCoderCache = new WeakMap<Idl, BorshInstructionCoder>();

function getCachedAccountsCoder(idl: Idl): BorshAccountsCoder {
  let coder = accountsCoderCache.get(idl);
  if (!coder) {
    coder = new BorshAccountsCoder(idl);
    accountsCoderCache.set(idl, coder);
  }
  return coder;
}

function getCachedInstructionCoder(idl: Idl): BorshInstructionCoder {
  let coder = instructionCoderCache.get(idl);
  if (!coder) {
    coder = new BorshInstructionCoder(idl);
    instructionCoderCache.set(idl, coder);
  }
  return coder;
}

export interface DecodedMerchantConfig {
  authority: PublicKey;
  seedTag: number;
  usdcMint: PublicKey;
  nvdaxMint: PublicKey;
  netxMint: PublicKey;
  merchantWallet: PublicKey;
  platformFeeAccount: PublicKey;
  escrowUsdcAta: PublicKey;
  rewardPoolUsdcAta: PublicKey;
  merchantUsdcAta: PublicKey;
  feeVaultUsdcAta: PublicKey;
  nvdaxVaultAta: PublicKey;
  netxVaultAta: PublicKey;
  promoBps: number;
  platformFeeBps: number;
  freeThreshold: number;
  stockThreshold: number;
  stockBonusValueMicroUsd: number;
  nvdaxPayoutRaw: number;
  netxPayoutRaw: number;
  menuPrices: [number, number, number];
  vaultAuthorityBump: number;
  bump: number;
}

export interface DecodedRewardPool {
  merchantConfig: PublicKey;
  trackedPoolUsdc: number;
  trackedFeeVaultUsdc: number;
  trackedMerchantUsdc: number;
  trackedNvdaxVaultRaw: number;
  trackedNetxVaultRaw: number;
  totalCheckouts: number;
  totalFreeWins: number;
  totalStockNvdaxWins: number;
  totalStockNetxWins: number;
  totalNormalPaids: number;
  totalRebatesPaidUsdc: number;
  totalPromoInflowUsdc: number;
  totalVolumeUsdc: number;
  lastUpdatedSlot: number;
  bump: number;
}

export interface DecodedCheckoutSession {
  merchantConfig: PublicKey;
  buyer: PublicKey;
  sessionDelegate: PublicKey;
  orderNonce: number;
  status: OnChainCheckoutStatus;
  vrfRequested: boolean;
  pendingItemId: number;
  pendingPriceUsdc: number;
  pendingCreatedSlot: number;
  lastOrderNonce: number;
  lastItemId: number;
  lastItemPriceUsdc: number;
  lastBuyerPaidUsdc: number;
  lastRebateUsdc: number;
  lastPromoToPoolUsdc: number;
  lastPlatformFeeUsdc: number;
  lastMerchantNetUsdc: number;
  lastOutcome: OnChainOutcomeType;
  lastVrfRoll: number;
  lastVrfRandomness: Uint8Array;
  lastStockMint: PublicKey;
  lastStockAmountRaw: number;
  lastStockValueMicroUsd: number;
  lastStockSettled: boolean;
  lastSettledSlot: number;
  lastSettledAt: number;
  totalTaps: number;
  totalFreeWins: number;
  totalStockWins: number;
  totalNvdaxWonRaw: number;
  totalNetxWonRaw: number;
  bump: number;
}

export interface DecodedSplTokenAccount {
  mint: PublicKey;
  owner: PublicKey;
  amount: bigint;
  delegate: PublicKey | null;
  delegatedAmount: bigint;
  isMagicAta: boolean;
}

function readPubkey(buf: Buffer, offset: number): PublicKey {
  return new PublicKey(buf.subarray(offset, offset + 32));
}

function readU64Number(buf: Buffer, offset: number): number {
  return Number(buf.readBigUInt64LE(offset));
}

function readI64Number(buf: Buffer, offset: number): number {
  return Number(buf.readBigInt64LE(offset));
}

function toSafeNumber(val: unknown): number {
  if (typeof val === "number") return val;
  if (typeof val === "bigint") return Number(val);
  if (BN.isBN(val)) return Number((val as BN).toString());
  if (typeof val === "string") return Number(val);
  return 0;
}

function toPublicKey(val: unknown): PublicKey {
  if (val instanceof PublicKey) return val;
  if (typeof val === "string") return new PublicKey(val);
  if (val instanceof Uint8Array) return new PublicKey(val);
  return PublicKey.default;
}

function normalizeName(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "");
}

function parseEnumCheckoutStatus(val: unknown): OnChainCheckoutStatus {
  if (typeof val === "number") {
    if (val === 1) return OnChainCheckoutStatus.PendingVrf;
    if (val === 2) return OnChainCheckoutStatus.Fulfilled;
    return OnChainCheckoutStatus.Idle;
  }
  if (val && typeof val === "object") {
    const key = normalizeName(Object.keys(val as Record<string, unknown>)[0] ?? "");
    if (key.includes("pending")) return OnChainCheckoutStatus.PendingVrf;
    if (key.includes("fulfilled") || key.includes("settled")) {
      return OnChainCheckoutStatus.Fulfilled;
    }
  }
  return OnChainCheckoutStatus.Idle;
}

function parseEnumOutcomeType(val: unknown): OnChainOutcomeType {
  if (typeof val === "number") {
    if (val === 1) return OnChainOutcomeType.FreeRebate;
    if (val === 2) return OnChainOutcomeType.StockNvdax;
    if (val === 3) return OnChainOutcomeType.StockNetx;
    if (val === 4) return OnChainOutcomeType.NormalPaid;
    return OnChainOutcomeType.None;
  }
  if (val && typeof val === "object") {
    const key = normalizeName(Object.keys(val as Record<string, unknown>)[0] ?? "");
    if (key.includes("free")) return OnChainOutcomeType.FreeRebate;
    if (key.includes("nvdax")) return OnChainOutcomeType.StockNvdax;
    if (key.includes("netx")) return OnChainOutcomeType.StockNetx;
    if (key.includes("normal")) return OnChainOutcomeType.NormalPaid;
  }
  return OnChainOutcomeType.None;
}

function getField(obj: Record<string, unknown>, camel: string, snake: string): unknown {
  return obj[camel] !== undefined ? obj[camel] : obj[snake];
}

function tryDecodeWithIdl<T extends Record<string, unknown>>(
  accountName: string,
  data: Buffer,
): T | null {
  const idl = getTapMaybeIdl();
  if (!idl || !idl.accounts || idl.accounts.length === 0) return null;
  try {
    const coder = getCachedAccountsCoder(idl);
    const match = idl.accounts.find(
      (a) => normalizeName(a.name) === normalizeName(accountName),
    );
    if (!match) return null;
    return coder.decode<T>(match.name, data);
  } catch {
    return null;
  }
}

/**
 * Decodes a standard 165-byte SPL Token account (including Magic ATA detection).
 */
export function decodeSplTokenAccount(
  data: Buffer | Uint8Array,
): DecodedSplTokenAccount | null {
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
  if (buf.length < 165) return null;
  const mint = readPubkey(buf, 0);
  const owner = readPubkey(buf, 32);
  const amount = buf.readBigUInt64LE(64);
  const delegateOption = buf.readUInt32LE(72);
  const delegate = delegateOption === 1 ? readPubkey(buf, 76) : null;
  const delegatedAmount = buf.readBigUInt64LE(121);
  const isMagicAta = isMagicAtaTokenAccount(buf);
  return {
    mint,
    owner,
    amount,
    delegate,
    delegatedAmount,
    isMagicAta,
  };
}

/**
 * Decodes `MerchantConfig` PDA (`480` bytes per PROGRAM_SPEC.md §2.2A).
 */
export function decodeMerchantConfig(data: Buffer): DecodedMerchantConfig {
  const viaIdl = tryDecodeWithIdl<Record<string, unknown>>("MerchantConfig", data);
  if (viaIdl) {
    const pricesRaw = getField(viaIdl, "menuPrices", "menu_prices");
    const pricesArr = Array.isArray(pricesRaw) ? pricesRaw.map(toSafeNumber) : [5_000_000, 6_000_000, 4_000_000];
    return {
      authority: toPublicKey(getField(viaIdl, "authority", "authority")),
      seedTag: toSafeNumber(getField(viaIdl, "seedTag", "seed_tag")),
      usdcMint: toPublicKey(getField(viaIdl, "usdcMint", "usdc_mint")),
      nvdaxMint: toPublicKey(getField(viaIdl, "nvdaxMint", "nvdax_mint")),
      netxMint: toPublicKey(getField(viaIdl, "netxMint", "netx_mint")),
      merchantWallet: toPublicKey(getField(viaIdl, "merchantWallet", "merchant_wallet")),
      platformFeeAccount: toPublicKey(getField(viaIdl, "platformFeeAccount", "platform_fee_account")),
      escrowUsdcAta: toPublicKey(getField(viaIdl, "escrowUsdcAta", "escrow_usdc_ata")),
      rewardPoolUsdcAta: toPublicKey(getField(viaIdl, "rewardPoolUsdcAta", "reward_pool_usdc_ata")),
      merchantUsdcAta: toPublicKey(getField(viaIdl, "merchantUsdcAta", "merchant_usdc_ata")),
      feeVaultUsdcAta: toPublicKey(getField(viaIdl, "feeVaultUsdcAta", "fee_vault_usdc_ata")),
      nvdaxVaultAta: toPublicKey(getField(viaIdl, "nvdaxVaultAta", "nvdax_vault_ata")),
      netxVaultAta: toPublicKey(getField(viaIdl, "netxVaultAta", "netx_vault_ata")),
      promoBps: toSafeNumber(getField(viaIdl, "promoBps", "promo_bps")),
      platformFeeBps: toSafeNumber(getField(viaIdl, "platformFeeBps", "platform_fee_bps")),
      freeThreshold: toSafeNumber(getField(viaIdl, "freeThreshold", "free_threshold")),
      stockThreshold: toSafeNumber(getField(viaIdl, "stockThreshold", "stock_threshold")),
      stockBonusValueMicroUsd: toSafeNumber(
        getField(viaIdl, "stockBonusValueMicroUsd", "stock_bonus_value_micro_usd"),
      ),
      nvdaxPayoutRaw: toSafeNumber(getField(viaIdl, "nvdaxPayoutRaw", "nvdax_payout_raw")),
      netxPayoutRaw: toSafeNumber(getField(viaIdl, "netxPayoutRaw", "netx_payout_raw")),
      menuPrices: [
        pricesArr[0] ?? 5_000_000,
        pricesArr[1] ?? 6_000_000,
        pricesArr[2] ?? 4_000_000,
      ],
      vaultAuthorityBump: toSafeNumber(
        getField(viaIdl, "vaultAuthorityBump", "vault_authority_bump"),
      ),
      bump: toSafeNumber(getField(viaIdl, "bump", "bump")),
    };
  }

  if (data.length < 449) {
    throw new Error(`MerchantConfig account too small: ${data.length} bytes`);
  }
  return {
    authority: readPubkey(data, 8),
    seedTag: data.readUInt8(40),
    usdcMint: readPubkey(data, 41),
    nvdaxMint: readPubkey(data, 73),
    netxMint: readPubkey(data, 105),
    merchantWallet: readPubkey(data, 137),
    platformFeeAccount: readPubkey(data, 169),
    escrowUsdcAta: readPubkey(data, 201),
    rewardPoolUsdcAta: readPubkey(data, 233),
    merchantUsdcAta: readPubkey(data, 265),
    feeVaultUsdcAta: readPubkey(data, 297),
    nvdaxVaultAta: readPubkey(data, 329),
    netxVaultAta: readPubkey(data, 361),
    promoBps: data.readUInt16LE(393),
    platformFeeBps: data.readUInt16LE(395),
    freeThreshold: data.readUInt8(397),
    stockThreshold: data.readUInt8(398),
    stockBonusValueMicroUsd: readU64Number(data, 399),
    nvdaxPayoutRaw: readU64Number(data, 407),
    netxPayoutRaw: readU64Number(data, 415),
    menuPrices: [
      readU64Number(data, 423),
      readU64Number(data, 431),
      readU64Number(data, 439),
    ],
    vaultAuthorityBump: data.readUInt8(447),
    bump: data.readUInt8(448),
  };
}

/**
 * Decodes `RewardPool` PDA (`153` bytes per PROGRAM_SPEC.md §2.2B).
 */
export function decodeRewardPool(data: Buffer): DecodedRewardPool {
  const viaIdl = tryDecodeWithIdl<Record<string, unknown>>("RewardPool", data);
  if (viaIdl) {
    return {
      merchantConfig: toPublicKey(getField(viaIdl, "merchantConfig", "merchant_config")),
      trackedPoolUsdc: toSafeNumber(getField(viaIdl, "trackedPoolUsdc", "tracked_pool_usdc")),
      trackedFeeVaultUsdc: toSafeNumber(
        getField(viaIdl, "trackedFeeVaultUsdc", "tracked_fee_vault_usdc"),
      ),
      trackedMerchantUsdc: toSafeNumber(
        getField(viaIdl, "trackedMerchantUsdc", "tracked_merchant_usdc"),
      ),
      trackedNvdaxVaultRaw: toSafeNumber(
        getField(viaIdl, "trackedNvdaxVaultRaw", "tracked_nvdax_vault_raw"),
      ),
      trackedNetxVaultRaw: toSafeNumber(
        getField(viaIdl, "trackedNetxVaultRaw", "tracked_netx_vault_raw"),
      ),
      totalCheckouts: toSafeNumber(getField(viaIdl, "totalCheckouts", "total_checkouts")),
      totalFreeWins: toSafeNumber(getField(viaIdl, "totalFreeWins", "total_free_wins")),
      totalStockNvdaxWins: toSafeNumber(
        getField(viaIdl, "totalStockNvdaxWins", "total_stock_nvdax_wins"),
      ),
      totalStockNetxWins: toSafeNumber(
        getField(viaIdl, "totalStockNetxWins", "total_stock_netx_wins"),
      ),
      totalNormalPaids: toSafeNumber(getField(viaIdl, "totalNormalPaids", "total_normal_paids")),
      totalRebatesPaidUsdc: toSafeNumber(
        getField(viaIdl, "totalRebatesPaidUsdc", "total_rebates_paid_usdc"),
      ),
      totalPromoInflowUsdc: toSafeNumber(
        getField(viaIdl, "totalPromoInflowUsdc", "total_promo_inflow_usdc"),
      ),
      totalVolumeUsdc: toSafeNumber(getField(viaIdl, "totalVolumeUsdc", "total_volume_usdc")),
      lastUpdatedSlot: toSafeNumber(getField(viaIdl, "lastUpdatedSlot", "last_updated_slot")),
      bump: toSafeNumber(getField(viaIdl, "bump", "bump")),
    };
  }

  if (data.length < 153) {
    throw new Error(`RewardPool account too small: ${data.length} bytes`);
  }
  return {
    merchantConfig: readPubkey(data, 8),
    trackedPoolUsdc: readU64Number(data, 40),
    trackedFeeVaultUsdc: readU64Number(data, 48),
    trackedMerchantUsdc: readU64Number(data, 56),
    trackedNvdaxVaultRaw: readU64Number(data, 64),
    trackedNetxVaultRaw: readU64Number(data, 72),
    totalCheckouts: readU64Number(data, 80),
    totalFreeWins: readU64Number(data, 88),
    totalStockNvdaxWins: readU64Number(data, 96),
    totalStockNetxWins: readU64Number(data, 104),
    totalNormalPaids: readU64Number(data, 112),
    totalRebatesPaidUsdc: readU64Number(data, 120),
    totalPromoInflowUsdc: readU64Number(data, 128),
    totalVolumeUsdc: readU64Number(data, 136),
    lastUpdatedSlot: readU64Number(data, 144),
    bump: data.readUInt8(152),
  };
}

/**
 * Decodes `CheckoutSession` PDA (`316` bytes per PROGRAM_SPEC.md §2.2C).
 */
export function decodeCheckoutSession(data: Buffer): DecodedCheckoutSession {
  const viaIdl = tryDecodeWithIdl<Record<string, unknown>>("CheckoutSession", data);
  if (viaIdl) {
    const randRaw = getField(viaIdl, "lastVrfRandomness", "last_vrf_randomness");
    const randomness =
      randRaw instanceof Uint8Array
        ? randRaw
        : Array.isArray(randRaw)
          ? Uint8Array.from(randRaw.map((b) => Number(b) & 0xff))
          : new Uint8Array(32);
    return {
      merchantConfig: toPublicKey(getField(viaIdl, "merchantConfig", "merchant_config")),
      buyer: toPublicKey(getField(viaIdl, "buyer", "buyer")),
      sessionDelegate: toPublicKey(getField(viaIdl, "sessionDelegate", "session_delegate")),
      orderNonce: toSafeNumber(getField(viaIdl, "orderNonce", "order_nonce")),
      status: parseEnumCheckoutStatus(getField(viaIdl, "status", "status")),
      vrfRequested: Boolean(getField(viaIdl, "vrfRequested", "vrf_requested")),
      pendingItemId: toSafeNumber(getField(viaIdl, "pendingItemId", "pending_item_id")),
      pendingPriceUsdc: toSafeNumber(getField(viaIdl, "pendingPriceUsdc", "pending_price_usdc")),
      pendingCreatedSlot: toSafeNumber(
        getField(viaIdl, "pendingCreatedSlot", "pending_created_slot"),
      ),
      lastOrderNonce: toSafeNumber(getField(viaIdl, "lastOrderNonce", "last_order_nonce")),
      lastItemId: toSafeNumber(getField(viaIdl, "lastItemId", "last_item_id")),
      lastItemPriceUsdc: toSafeNumber(
        getField(viaIdl, "lastItemPriceUsdc", "last_item_price_usdc"),
      ),
      lastBuyerPaidUsdc: toSafeNumber(
        getField(viaIdl, "lastBuyerPaidUsdc", "last_buyer_paid_usdc"),
      ),
      lastRebateUsdc: toSafeNumber(getField(viaIdl, "lastRebateUsdc", "last_rebate_usdc")),
      lastPromoToPoolUsdc: toSafeNumber(
        getField(viaIdl, "lastPromoToPoolUsdc", "last_promo_to_pool_usdc"),
      ),
      lastPlatformFeeUsdc: toSafeNumber(
        getField(viaIdl, "lastPlatformFeeUsdc", "last_platform_fee_usdc"),
      ),
      lastMerchantNetUsdc: toSafeNumber(
        getField(viaIdl, "lastMerchantNetUsdc", "last_merchant_net_usdc"),
      ),
      lastOutcome: parseEnumOutcomeType(getField(viaIdl, "lastOutcome", "last_outcome")),
      lastVrfRoll: toSafeNumber(getField(viaIdl, "lastVrfRoll", "last_vrf_roll")),
      lastVrfRandomness: randomness,
      lastStockMint: toPublicKey(getField(viaIdl, "lastStockMint", "last_stock_mint")),
      lastStockAmountRaw: toSafeNumber(
        getField(viaIdl, "lastStockAmountRaw", "last_stock_amount_raw"),
      ),
      lastStockValueMicroUsd: toSafeNumber(
        getField(viaIdl, "lastStockValueMicroUsd", "last_stock_value_micro_usd"),
      ),
      lastStockSettled: Boolean(getField(viaIdl, "lastStockSettled", "last_stock_settled")),
      lastSettledSlot: toSafeNumber(getField(viaIdl, "lastSettledSlot", "last_settled_slot")),
      lastSettledAt: toSafeNumber(getField(viaIdl, "lastSettledAt", "last_settled_at")),
      totalTaps: toSafeNumber(getField(viaIdl, "totalTaps", "total_taps")),
      totalFreeWins: toSafeNumber(getField(viaIdl, "totalFreeWins", "total_free_wins")),
      totalStockWins: toSafeNumber(getField(viaIdl, "totalStockWins", "total_stock_wins")),
      totalNvdaxWonRaw: toSafeNumber(
        getField(viaIdl, "totalNvdaxWonRaw", "total_nvdax_won_raw"),
      ),
      totalNetxWonRaw: toSafeNumber(getField(viaIdl, "totalNetxWonRaw", "total_netx_won_raw")),
      bump: toSafeNumber(getField(viaIdl, "bump", "bump")),
    };
  }

  if (data.length < 316) {
    throw new Error(`CheckoutSession account too small: ${data.length} bytes`);
  }
  return {
    merchantConfig: readPubkey(data, 8),
    buyer: readPubkey(data, 40),
    sessionDelegate: readPubkey(data, 72),
    orderNonce: readU64Number(data, 104),
    status: parseEnumCheckoutStatus(data.readUInt8(112)),
    vrfRequested: data.readUInt8(113) !== 0,
    pendingItemId: data.readUInt8(114),
    pendingPriceUsdc: readU64Number(data, 115),
    pendingCreatedSlot: readU64Number(data, 123),
    lastOrderNonce: readU64Number(data, 131),
    lastItemId: data.readUInt8(139),
    lastItemPriceUsdc: readU64Number(data, 140),
    lastBuyerPaidUsdc: readU64Number(data, 148),
    lastRebateUsdc: readU64Number(data, 156),
    lastPromoToPoolUsdc: readU64Number(data, 164),
    lastPlatformFeeUsdc: readU64Number(data, 172),
    lastMerchantNetUsdc: readU64Number(data, 180),
    lastOutcome: parseEnumOutcomeType(data.readUInt8(188)),
    lastVrfRoll: data.readUInt8(189),
    lastVrfRandomness: new Uint8Array(data.subarray(190, 222)),
    lastStockMint: readPubkey(data, 222),
    lastStockAmountRaw: readU64Number(data, 254),
    lastStockValueMicroUsd: readU64Number(data, 262),
    lastStockSettled: data.readUInt8(270) !== 0,
    lastSettledSlot: readU64Number(data, 271),
    lastSettledAt: readI64Number(data, 279),
    totalTaps: data.readUInt32LE(287),
    totalFreeWins: data.readUInt32LE(291),
    totalStockWins: data.readUInt32LE(295),
    totalNvdaxWonRaw: readU64Number(data, 299),
    totalNetxWonRaw: readU64Number(data, 307),
    bump: data.readUInt8(315),
  };
}

// ---------------------------------------------------------------------------
// Dynamic Anchor IDL Instruction Builder (Syncs Seamlessly with tapmaybe.json)
// ---------------------------------------------------------------------------

export function anchorInstructionDiscriminator(snakeName: string): Buffer {
  return crypto
    .createHash("sha256")
    .update(`global:${snakeName}`)
    .digest()
    .subarray(0, 8);
}

export function deriveProgramIdentityPda(programId: PublicKey): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from("identity")],
    programId,
  );
  return pda;
}

function flattenIdlAccounts(
  items: IdlInstructionAccountItem[],
): IdlInstructionAccount[] {
  const out: IdlInstructionAccount[] = [];
  for (const item of items) {
    if ("accounts" in item) {
      out.push(...flattenIdlAccounts(item.accounts));
    } else {
      out.push(item);
    }
  }
  return out;
}

export interface InstructionAccountPool {
  programId: PublicKey;
  payer?: PublicKey;
  authority?: PublicKey;
  funder?: PublicKey;
  buyer?: PublicKey;
  merchantConfig?: PublicKey;
  rewardPool?: PublicKey;
  checkoutSession?: PublicKey;
  vaultAuthority?: PublicKey;
  erFeePayer?: PublicKey;
  magicFeeVault?: PublicKey;
  oracleQueue?: PublicKey;
  validator?: PublicKey | null;
  escrowUsdcAta?: PublicKey;
  buyerUsdcAta?: PublicKey;
  funderUsdcAta?: PublicKey;
  merchantUsdcAta?: PublicKey;
  rewardPoolUsdcAta?: PublicKey;
  feeVaultUsdcAta?: PublicKey;
  nvdaxVaultAta?: PublicKey;
  netxVaultAta?: PublicKey;
  buyerNvdaxAta?: PublicKey;
  buyerNetxAta?: PublicKey;
  stockVaultAta?: PublicKey;
  buyerStockAta?: PublicKey;
  delegatedPda?: PublicKey;
}

function resolveSemanticAccount(
  acc: IdlInstructionAccount,
  pool: InstructionAccountPool,
): PublicKey {
  if (acc.address) {
    return new PublicKey(acc.address);
  }

  const key = normalizeName(acc.name);
  const delegatedTarget =
    pool.delegatedPda ?? pool.checkoutSession ?? pool.rewardPool;

  // MagicBlock #[delegate] macro generated accounts
  if (key.startsWith("buffer") && delegatedTarget) {
    return delegateBufferPdaFromDelegatedAccountAndOwnerProgram(
      delegatedTarget,
      pool.programId,
    );
  }
  if (key.startsWith("delegation_record") && delegatedTarget) {
    return delegationRecordPdaFromDelegatedAccount(delegatedTarget);
  }
  if (key.startsWith("delegation_metadata") && delegatedTarget) {
    return delegationMetadataPdaFromDelegatedAccount(delegatedTarget);
  }
  if (key === "delegation_program") return DELEGATION_PROGRAM_PK;
  if (key === "owner_program") return pool.programId;

  // MagicBlock #[vrf] & #[commit] macro generated accounts
  if (key === "program_identity") return deriveProgramIdentityPda(pool.programId);
  if (key === "vrf_program") return VRF_PROGRAM_PK;
  if (key === "slot_hashes" || key === "recent_slothashes") return SLOT_HASHES_SYSVAR;
  if (key === "magic_program") return MAGIC_PROGRAM_PK;
  if (key === "magic_context") return MAGIC_CONTEXT_PK;
  if (key === "magic_fee_vault") {
    if (pool.magicFeeVault) {
      return pool.magicFeeVault;
    }
    if (!pool.validator) {
      throw new Error("validator required to derive magic_fee_vault");
    }
    return magicFeeVaultPdaFromValidator(pool.validator);
  }

  // Core Solana system/SPL programs
  if (key === "system_program") return SystemProgram.programId;
  if (key === "token_program") return TOKEN_PROGRAM_PK;

  // Domain accounts with canonical names + natural aliases
  const lookup: Record<string, PublicKey | undefined> = {
    payer: pool.payer ?? pool.authority,
    signer: pool.authority ?? pool.payer,
    authority: pool.authority ?? pool.payer,
    funder: pool.funder ?? pool.payer ?? pool.authority,
    buyer: pool.buyer,
    merchant_config: pool.merchantConfig,
    merchant: pool.merchantConfig,
    config: pool.merchantConfig,
    reward_pool: pool.rewardPool,
    pool: pool.rewardPool,
    checkout_session: pool.checkoutSession,
    session: pool.checkoutSession,
    pda: delegatedTarget,
    vault_authority: pool.vaultAuthority,
    vault_auth: pool.vaultAuthority,
    er_fee_payer: pool.erFeePayer ?? pool.payer,
    fee_payer: pool.erFeePayer ?? pool.payer,
    oracle_queue: pool.oracleQueue,
    vrf_oracle_queue: pool.oracleQueue,
    queue: pool.oracleQueue,
    validator: pool.validator ?? undefined,
    escrow_usdc_ata: pool.escrowUsdcAta,
    escrow_ata: pool.escrowUsdcAta,
    buyer_usdc_ata: pool.buyerUsdcAta,
    funder_usdc_ata: pool.funderUsdcAta,
    merchant_usdc_ata: pool.merchantUsdcAta,
    reward_pool_usdc_ata: pool.rewardPoolUsdcAta,
    pool_usdc_ata: pool.rewardPoolUsdcAta,
    fee_vault_usdc_ata: pool.feeVaultUsdcAta,
    fee_usdc_ata: pool.feeVaultUsdcAta,
    nvdax_vault_ata: pool.nvdaxVaultAta,
    netx_vault_ata: pool.netxVaultAta,
    buyer_nvdax_ata: pool.buyerNvdaxAta,
    buyer_netx_ata: pool.buyerNetxAta,
    stock_vault_ata: pool.stockVaultAta,
    vault_stock_ata: pool.stockVaultAta,
    buyer_stock_ata: pool.buyerStockAta,
    destination_ata: pool.buyerStockAta,
  };

  const resolved = lookup[key];
  if (resolved) {
    return resolved;
  }

  if (acc.optional) {
    return pool.programId;
  }

  throw new Error(
    `Unable to resolve IDL account "${acc.name}" for TapMaybe instruction`,
  );
}

function coerceIdlArgValue(idlType: unknown, val: unknown): unknown {
  if (val === null || val === undefined) return val;
  if (
    idlType === "u64" ||
    idlType === "i64" ||
    idlType === "u128" ||
    idlType === "i128"
  ) {
    if (BN.isBN(val)) return val;
    return new BN(String(val));
  }
  if (idlType === "pubkey" || idlType === "publicKey") {
    return val instanceof PublicKey ? val : new PublicKey(String(val));
  }
  if (
    typeof idlType === "object" &&
    idlType !== null &&
    "option" in idlType
  ) {
    return coerceIdlArgValue(
      (idlType as { option: unknown }).option,
      val,
    );
  }
  if (
    typeof idlType === "object" &&
    idlType !== null &&
    "array" in idlType
  ) {
    const arrSpec = (idlType as { array: [unknown, number] }).array;
    if (Array.isArray(arrSpec) && arrSpec[0] === "u8") {
      if (val instanceof Uint8Array || Buffer.isBuffer(val)) {
        return Array.from(val);
      }
      if (Array.isArray(val)) {
        return val.map((b) => Number(b) & 0xff);
      }
    }
    if (Array.isArray(arrSpec) && Array.isArray(val)) {
      return val.map((item) => coerceIdlArgValue(arrSpec[0], item));
    }
  }
  return val;
}

function encodeArgsWithIdl(
  idl: Idl,
  idlIx: IdlInstruction,
  argValues: Record<string, unknown>,
): Buffer {
  const coder = getCachedInstructionCoder(idl);
  const mappedArgs: Record<string, unknown> = {};

  for (const field of idlIx.args) {
    const norm = normalizeName(field.name);
    let rawValue: unknown;
    if (argValues[field.name] !== undefined) {
      rawValue = argValues[field.name];
    } else if (argValues[norm] !== undefined) {
      rawValue = argValues[norm];
    } else if (norm === "client_seed" || norm === "seed") {
      if (
        typeof field.type === "object" &&
        field.type !== null &&
        "array" in field.type
      ) {
        const arrSpec = (field.type as { array: [unknown, number] }).array;
        const len =
          Array.isArray(arrSpec) && typeof arrSpec[1] === "number"
            ? arrSpec[1]
            : 32;
        rawValue = Array.from(crypto.randomBytes(len));
      } else {
        rawValue = crypto.randomBytes(1)[0] ?? 7;
      }
    } else if (norm === "validator") {
      rawValue = argValues.validator ?? null;
    }
    mappedArgs[field.name] = coerceIdlArgValue(field.type, rawValue);
  }

  return coder.encode(idlIx.name, mappedArgs);
}

/**
 * Builds a TapMaybe `TransactionInstruction` dynamically from the synced Anchor IDL
 * (`packages/shared/src/idl/tapmaybe.json`), falling back to exact `PROGRAM_SPEC.md`
 * Borsh encoding if the placeholder stub IDL is still present.
 */
export function buildTapMaybeInstruction(params: {
  instructionName: string;
  pool: InstructionAccountPool;
  args?: Record<string, unknown>;
  fallbackAccounts: AccountMeta[];
  fallbackArgsBuffer?: Buffer;
}): TransactionInstruction {
  const idl = getTapMaybeIdl();
  const targetNorm = normalizeName(params.instructionName);

  if (idl && Array.isArray(idl.instructions) && idl.instructions.length > 0) {
    const idlIx = idl.instructions.find(
      (ix) => normalizeName(ix.name) === targetNorm,
    );
    if (idlIx) {
      const flatAccounts = flattenIdlAccounts(idlIx.accounts);
      const keys: AccountMeta[] = flatAccounts.map((acc) => ({
        pubkey: resolveSemanticAccount(acc, params.pool),
        isSigner: Boolean(acc.signer),
        isWritable: Boolean(acc.writable),
      }));
      const data = encodeArgsWithIdl(idl, idlIx, params.args ?? {});
      return new TransactionInstruction({
        programId: params.pool.programId,
        keys,
        data,
      });
    }
  }

  // Exact PROGRAM_SPEC.md fallback before IDL sync
  const disc = anchorInstructionDiscriminator(targetNorm);
  const data = params.fallbackArgsBuffer
    ? Buffer.concat([disc, params.fallbackArgsBuffer])
    : disc;

  return new TransactionInstruction({
    programId: params.pool.programId,
    keys: params.fallbackAccounts,
    data,
  });
}

// ---------------------------------------------------------------------------
// TapMaybe v2 Typed Instruction Builders (Synced with packages/shared/src/idl/tapmaybe.json)
// ---------------------------------------------------------------------------

/**
 * Builds `create_custom_checkout(amount_usdc: u64)` for live Merchant QR bills
 * and custom-priced menu items ($0.50–$250.00).
 */
export function buildCreateCustomCheckoutIx(
  pool: InstructionAccountPool,
  amountUsdc: number,
): TransactionInstruction {
  const amountBig = BigInt(Math.trunc(amountUsdc));
  const fallbackArgsBuffer = Buffer.alloc(8);
  fallbackArgsBuffer.writeBigUInt64LE(amountBig, 0);

  const fallbackAccounts: AccountMeta[] = [
    { pubkey: pool.authority!, isSigner: true, isWritable: false },
    { pubkey: pool.merchantConfig!, isSigner: false, isWritable: false },
    { pubkey: pool.checkoutSession!, isSigner: false, isWritable: true },
    { pubkey: pool.buyerUsdcAta!, isSigner: false, isWritable: true },
    { pubkey: pool.escrowUsdcAta!, isSigner: false, isWritable: true },
    { pubkey: TOKEN_PROGRAM_PK, isSigner: false, isWritable: false },
  ];

  return buildTapMaybeInstruction({
    instructionName: "create_custom_checkout",
    pool,
    args: {
      amount_usdc: amountBig.toString(),
      amountUsdc: amountBig.toString(),
    },
    fallbackAccounts,
    fallbackArgsBuffer,
  });
}

/**
 * Builds `update_merchant_config(promo_bps: u16, free_threshold: u8, stock_threshold: u8, menu_prices: [u64; 3])`
 * for live on-chain economics & VRF odds updates on Solana Devnet L1.
 */
export function buildUpdateMerchantConfigIx(
  pool: InstructionAccountPool,
  params: {
    promoBps: number;
    freeThreshold: number;
    stockThreshold: number;
    menuPrices: [number, number, number];
  },
): TransactionInstruction {
  const promoBps = Math.trunc(params.promoBps);
  const freeThreshold = Math.trunc(params.freeThreshold);
  const stockThreshold = Math.trunc(params.stockThreshold);
  const menuPrices = params.menuPrices.map((p) => BigInt(Math.trunc(p)));

  const fallbackArgsBuffer = Buffer.alloc(2 + 1 + 1 + 24);
  fallbackArgsBuffer.writeUInt16LE(promoBps, 0);
  fallbackArgsBuffer.writeUInt8(freeThreshold, 2);
  fallbackArgsBuffer.writeUInt8(stockThreshold, 3);
  fallbackArgsBuffer.writeBigUInt64LE(menuPrices[0]!, 4);
  fallbackArgsBuffer.writeBigUInt64LE(menuPrices[1]!, 12);
  fallbackArgsBuffer.writeBigUInt64LE(menuPrices[2]!, 20);

  const fallbackAccounts: AccountMeta[] = [
    { pubkey: pool.authority!, isSigner: true, isWritable: false },
    { pubkey: pool.merchantConfig!, isSigner: false, isWritable: true },
  ];

  const menuPricesArg = menuPrices.map((p) => p.toString());
  return buildTapMaybeInstruction({
    instructionName: "update_merchant_config",
    pool,
    args: {
      promo_bps: promoBps,
      promoBps,
      free_threshold: freeThreshold,
      freeThreshold,
      stock_threshold: stockThreshold,
      stockThreshold,
      menu_prices: menuPricesArg,
      menuPrices: menuPricesArg,
    },
    fallbackAccounts,
    fallbackArgsBuffer,
  });
}

/**
 * Builds `fund_reward_pool(amount_usdc: u64)` for live Merchant Reward Pool top-ups.
 */
export function buildFundRewardPoolIx(
  pool: InstructionAccountPool,
  amountUsdc: number,
): TransactionInstruction {
  const amountBig = BigInt(Math.trunc(amountUsdc));
  const fallbackArgsBuffer = Buffer.alloc(8);
  fallbackArgsBuffer.writeBigUInt64LE(amountBig, 0);

  const funderPk = pool.funder ?? pool.payer ?? pool.authority!;
  const fallbackAccounts: AccountMeta[] = [
    { pubkey: funderPk, isSigner: true, isWritable: true },
    { pubkey: pool.merchantConfig!, isSigner: false, isWritable: false },
    { pubkey: pool.rewardPool!, isSigner: false, isWritable: true },
    { pubkey: pool.funderUsdcAta!, isSigner: false, isWritable: true },
    { pubkey: pool.rewardPoolUsdcAta!, isSigner: false, isWritable: true },
    { pubkey: TOKEN_PROGRAM_PK, isSigner: false, isWritable: false },
  ];

  return buildTapMaybeInstruction({
    instructionName: "fund_reward_pool",
    pool: { ...pool, funder: funderPk },
    args: {
      amount_usdc: amountBig.toString(),
      amountUsdc: amountBig.toString(),
    },
    fallbackAccounts,
    fallbackArgsBuffer,
  });
}
