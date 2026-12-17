import {
  BPS_DENOMINATOR,
  ECONOMICS_PRESETS,
  MICRO_USDC_PER_USD,
  PLATFORM_FEE_BPS,
  PROMO_BPS,
  STOCK_METADATA,
} from "./constants";
import {
  OnChainOutcomeType,
  type EconomicsConfigDTO,
  type EconomicsPresetMode,
  type MenuItemDTO,
  type MenuItemInputDTO,
  type OutcomeKind,
  type ReceiptAccountingDTO,
  type StockSymbol,
  type WithdrawAssetType,
} from "./types";

export interface FormatMicroUsdOptions {
  /** Prefix positive amounts with `+` (e.g. `+$0.20`). */
  showPlus?: boolean;
  /** Number of decimal places (defaults to 2). */
  decimals?: number;
}

/**
 * Formats integer micro-USDC (`1_000_000` = `$1.00`) into a USD string.
 */
export function formatMicroUsd(
  microUsd: number,
  options: FormatMicroUsdOptions = {},
): string {
  const { showPlus = false, decimals = 2 } = options;
  const isNegative = microUsd < 0;
  const absValue = Math.abs(microUsd) / MICRO_USDC_PER_USD;
  const formatted = absValue.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  if (isNegative) {
    return `-$${formatted}`;
  }
  if (showPlus && microUsd > 0) {
    return `+$${formatted}`;
  }
  return `$${formatted}`;
}

/**
 * Formats 6-decimal raw stock base units (e.g. `3_571` -> `"0.003571 NVDAx"`).
 */
export function formatStockAmount(
  amountRaw: number,
  symbol?: StockSymbol,
  maxDecimals = 6,
): string {
  const units = amountRaw / MICRO_USDC_PER_USD;
  const formatted =
    amountRaw === 0
      ? "0"
      : units.toFixed(maxDecimals).replace(/\.?0+$/, "");
  return symbol ? `${formatted} ${symbol}` : formatted;
}

/**
 * Computes USD value in micro-USD for a given raw 6-decimal stock token quantity.
 */
export function computeStockUsdValueMicro(
  amountRaw: number,
  symbol: StockSymbol,
): number {
  if (amountRaw <= 0) return 0;
  const meta = STOCK_METADATA[symbol];
  const rawBig = BigInt(Math.trunc(amountRaw));
  const refPriceBig = BigInt(meta.referencePriceUsdMicro);
  const scaleBig = BigInt(MICRO_USDC_PER_USD);
  return Number((rawBig * refPriceBig) / scaleBig);
}

/**
 * Truncates a Solana base58 address or tx signature for display (`HgVK...PYKd`).
 */
export function truncateAddress(
  value: string,
  head = 4,
  tail = 4,
): string {
  if (value.length <= head + tail + 3) {
    return value;
  }
  return `${value.slice(0, head)}...${value.slice(-tail)}`;
}

/**
 * Formats an integer order nonce into the thermal receipt label (`#TM-0042`).
 */
export function formatReceiptNumber(orderNonce: number): string {
  return `#TM-${String(Math.max(0, Math.trunc(orderNonce))).padStart(4, "0")}`;
}

/**
 * Formats measured latency milliseconds cleanly (`582 ms` or `1.24 s`).
 */
export function formatLatencyMs(ms: number): string {
  const rounded = Math.max(0, Math.round(ms));
  if (rounded < 1000) {
    return `${rounded} ms`;
  }
  return `${(rounded / 1000).toFixed(2)} s`;
}

/**
 * Builds a Solana Explorer transaction URL (defaults to `devnet`).
 */
export function buildExplorerTxUrl(
  signature: string,
  cluster: "devnet" | "mainnet-beta" = "devnet",
): string {
  const suffix = cluster === "mainnet-beta" ? "" : `?cluster=${cluster}`;
  return `https://explorer.solana.com/tx/${encodeURIComponent(signature)}${suffix}`;
}

/**
 * Builds a Solana Explorer account/address URL (defaults to `devnet`).
 */
export function buildExplorerAddressUrl(
  address: string,
  cluster: "devnet" | "mainnet-beta" = "devnet",
): string {
  const suffix = cluster === "mainnet-beta" ? "" : `?cluster=${cluster}`;
  return `https://explorer.solana.com/address/${encodeURIComponent(address)}${suffix}`;
}

/**
 * Maps numeric on-chain Anchor `OutcomeType` enum byte to `OutcomeKind`.
 */
export function mapOnChainOutcome(code: number): OutcomeKind | null {
  switch (code) {
    case OnChainOutcomeType.FreeRebate:
      return "free_rebate";
    case OnChainOutcomeType.StockNvdax:
      return "stock_nvdax";
    case OnChainOutcomeType.StockNetx:
      return "stock_netx";
    case OnChainOutcomeType.NormalPaid:
      return "normal_paid";
    default:
      return null;
  }
}

/**
 * Exact zero-drift integer checkout accounting matching PROGRAM_SPEC.md §3.
 */
export function computeCheckoutAccounting(
  itemPriceUsdcMicro: number,
  outcome: OutcomeKind,
  promoBps: number = PROMO_BPS,
  platformFeeBps: number = PLATFORM_FEE_BPS,
): ReceiptAccountingDTO {
  const priceBig = BigInt(Math.trunc(itemPriceUsdcMicro));
  const denomBig = BigInt(BPS_DENOMINATOR);

  const platformFeeUsdcMicro = Number(
    (priceBig * BigInt(platformFeeBps)) / denomBig,
  );
  const promoCut = Number((priceBig * BigInt(promoBps)) / denomBig);

  if (outcome === "free_rebate") {
    return {
      itemPriceUsdcMicro,
      buyerPaidUsdcMicro: 0,
      rebateUsdcMicro: itemPriceUsdcMicro,
      promoToPoolUsdcMicro: 0,
      platformFeeUsdcMicro,
      merchantGrossUsdcMicro: itemPriceUsdcMicro,
      merchantNetUsdcMicro: itemPriceUsdcMicro - platformFeeUsdcMicro,
      poolDeltaUsdcMicro: -itemPriceUsdcMicro,
    };
  }

  return {
    itemPriceUsdcMicro,
    buyerPaidUsdcMicro: itemPriceUsdcMicro,
    rebateUsdcMicro: 0,
    promoToPoolUsdcMicro: promoCut,
    platformFeeUsdcMicro,
    merchantGrossUsdcMicro: itemPriceUsdcMicro,
    merchantNetUsdcMicro: itemPriceUsdcMicro - promoCut - platformFeeUsdcMicro,
    poolDeltaUsdcMicro: promoCut,
  };
}

// ---------------------------------------------------------------------------
// TapMaybe v2 Helpers (Economics, Reward Pool Runway, Orders & Withdrawals)
// ---------------------------------------------------------------------------

/**
 * Computes how many average-priced free orders (`$5.00` default) the Reward Pool
 * can currently cover in full.
 */
export function computeEstimatedFreeCoffeesCovered(
  balanceUsdcMicro: number,
  averageItemPriceMicroUsdc: number = 5_000_000,
): number {
  if (balanceUsdcMicro <= 0 || averageItemPriceMicroUsdc <= 0) {
    return 0;
  }
  return Math.floor(balanceUsdcMicro / averageItemPriceMicroUsdc);
}

/**
 * Derives whole-percent Free / Stock / Normal VRF odds from on-chain thresholds
 * (`0 <= freeThreshold <= stockThreshold <= 100`).
 */
export function deriveOddsFromThresholds(
  freeThreshold: number,
  stockThreshold: number,
): {
  freeOddsPct: number;
  stockOddsPct: number;
  normalOddsPct: number;
} {
  const clampedFree = Math.max(0, Math.min(100, Math.trunc(freeThreshold)));
  const clampedStock = Math.max(
    clampedFree,
    Math.min(100, Math.trunc(stockThreshold)),
  );
  return {
    freeOddsPct: clampedFree,
    stockOddsPct: clampedStock - clampedFree,
    normalOddsPct: 100 - clampedStock,
  };
}

/**
 * Detects whether a given `(promoBps, freeThreshold, stockThreshold)` tuple matches
 * a named preset (`"demo"` | `"cafe"`) or is `"custom"`.
 */
export function detectEconomicsPreset(
  promoBps: number,
  freeThreshold: number,
  stockThreshold: number,
): EconomicsPresetMode {
  const demo = ECONOMICS_PRESETS.demo;
  if (
    promoBps === demo.promoBps &&
    freeThreshold === demo.freeThreshold &&
    stockThreshold === demo.stockThreshold
  ) {
    return "demo";
  }

  const cafe = ECONOMICS_PRESETS.cafe;
  if (
    promoBps === cafe.promoBps &&
    freeThreshold === cafe.freeThreshold &&
    stockThreshold === cafe.stockThreshold
  ) {
    return "cafe";
  }

  return "custom";
}

/**
 * Constructs a fully consistent `EconomicsConfigDTO` from on-chain config fields.
 */
export function buildEconomicsConfigDto(params: {
  promoBps: number;
  platformFeeBps?: number;
  freeThreshold: number;
  stockThreshold: number;
  lastUpdateTx?: string;
  lastUpdateExplorerUrl?: string;
}): EconomicsConfigDTO {
  const { freeOddsPct, stockOddsPct, normalOddsPct } = deriveOddsFromThresholds(
    params.freeThreshold,
    params.stockThreshold,
  );
  const preset = detectEconomicsPreset(
    params.promoBps,
    params.freeThreshold,
    params.stockThreshold,
  );

  return {
    preset,
    promoBps: params.promoBps,
    platformFeeBps: params.platformFeeBps ?? PLATFORM_FEE_BPS,
    freeOddsPct,
    stockOddsPct,
    normalOddsPct,
    freeThreshold: params.freeThreshold,
    stockThreshold: params.stockThreshold,
    ...(params.lastUpdateTx ? { lastUpdateTx: params.lastUpdateTx } : {}),
    ...(params.lastUpdateExplorerUrl
      ? { lastUpdateExplorerUrl: params.lastUpdateExplorerUrl }
      : {}),
  };
}

/**
 * Formats a withdrawal asset amount cleanly (`"$12.50 USDC"` or `"0.003571 NVDAx"`).
 */
export function formatWithdrawAssetAmount(
  asset: WithdrawAssetType,
  amountRaw: number,
): string {
  if (asset === "USDC") {
    return `${formatMicroUsd(amountRaw)} USDC`;
  }
  return formatStockAmount(amountRaw, asset);
}

/**
 * Formats an order's cart items into a concise receipt/bill label
 * (e.g. `"2x Matcha + Croissant"`).
 */
export function formatOrderItemsLabel(
  items: readonly { name: string; quantity: number }[],
  fallback = "Custom Charge",
): string {
  if (!items.length) {
    return fallback;
  }
  return items
    .map((item) =>
      item.quantity > 1 ? `${item.quantity}x ${item.name}` : item.name,
    )
    .join(" + ");
}

/**
 * Normalizes a v2 `MenuItemInputDTO` into a complete v1+v2 compatible `MenuItemDTO`
 * with mirrored `priceUsdcMicro`/`priceMicroUsdc` and computed `priceFormatted`.
 */
export function normalizeMenuItem(
  input: MenuItemInputDTO,
  fallbackId: number,
): MenuItemDTO {
  const price = Math.trunc(input.priceMicroUsdc);
  return {
    id: input.id ?? fallbackId,
    slug: input.slug,
    name: input.name.trim(),
    subtitle: input.subtitle.trim(),
    priceUsdcMicro: price,
    priceMicroUsdc: price,
    priceFormatted: formatMicroUsd(price),
    icon: input.icon,
    isDefault: Boolean(input.isDefault),
  };
}
