"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  DEFAULT_SHOP_NAME,
  DEFAULT_SHOP_TAGLINE,
  DEFAULT_STOREFRONT_BRANDING,
  VRF_ODDS,
  computeEstimatedFreeCoffeesCovered,
  formatLatencyMs,
  formatMicroUsd,
  formatStockAmount,
  getStorefrontTheme,
  truncateAddress,
  type BalancesDTO,
  type EconomicsConfigDTO,
  type MenuItemDTO,
  type MenuItemSlug,
  type MerchantOrderDTO,
  type OutcomeKind,
  type ReceiptDTO,
  type RewardPoolDTO,
  type SessionInfoDTO,
  type StockSymbol,
  type StorefrontBrandingDTO,
  type StorefrontThemePalette,
} from "@tapmaybe/shared";
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  ExternalLink,
  Loader2,
  Plus,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import type {
  PoolDeltaBanner,
  PosErrorState,
  PosStage,
  RevealBranch,
} from "@/hooks/usePosMachine";
import { MenuIconBadge } from "@/components/pos/MenuIconBadge";
import {
  StockLogoBadge,
  StockLogoIcon,
} from "@/components/pos/StockLogoBadge";
import { RewardGachaReel } from "@/components/customer/RewardGachaReel";

export interface CustomerPayViewProps {
  shopName: string;
  tagline?: string;
  branding?: StorefrontBrandingDTO;
  menu: readonly MenuItemDTO[];
  selectedSlug: MenuItemSlug;
  selectedItem: MenuItemDTO;
  activeMerchantOrder: MerchantOrderDTO | null;
  selectedMerchantOrder: MerchantOrderDTO | null;
  session: SessionInfoDTO | null;
  balances: BalancesDTO | null;
  pool: RewardPoolDTO | null;
  economics: EconomicsConfigDTO | null;
  stage: PosStage;
  pendingOutcome: OutcomeKind | null;
  revealBranch: RevealBranch | null;
  activeReceipt: ReceiptDTO | null;
  errorState: PosErrorState | null;
  isHydrating: boolean;
  isTopUpLoading: boolean;
  topUpToast: string | null;
  poolDeltaBanner: PoolDeltaBanner | null;
  stockPulseSymbol: StockSymbol | null;
  insufficientBalance: boolean;
  isAtBalanceCap: boolean;
  isActivatingWallet: boolean;
  isWalletConnected: boolean;
  isWalletSyncing: boolean;
  liveLatencyMs: number | null;
  onConnectWallet: () => void;
  onSelectItem: (slug: MenuItemSlug) => void;
  onSelectMerchantOrder: (order: MerchantOrderDTO | null) => void;
  onTapToPay: () => void;
  onGachaComplete: () => void;
  onTopUp: () => void;
  onTapAgain: () => void;
  onActivateWallet: () => void;
  onOpenWallet: () => void;
  onOpenReceiptDrawer: () => void;
  onOpenStackDrawer: () => void;
}

function cleanConsumerText(raw: string): string {
  return raw
    .replace(/\s*tUSDC/gi, "")
    .replace(/\+ Top Up Test USDC/gi, "+ Add $25")
    .replace(/Judge Demo Card/gi, "Demo Balance");
}

function getStockDisplay(symbol: StockSymbol): {
  ticker: string;
  name: string;
  accent: string;
} {
  if (symbol === "NVDAx") {
    return { ticker: "NVDA", name: "NVIDIA", accent: "#76B900" };
  }
  return { ticker: "NET", name: "Cloudflare", accent: "#F6821F" };
}

function getBentoSurfaceStyle(
  stage: PosStage,
  revealBranch: RevealBranch | null,
  theme: StorefrontThemePalette,
): CSSProperties {
  if (stage === "error") {
    return {
      background: "linear-gradient(180deg, #FFF6F0 0%, #FFEAE0 100%)",
    };
  }
  if (stage === "revealing") {
    if (revealBranch === "free_rebate") {
      return {
        background:
          "linear-gradient(180deg, #E2FBEF 0%, var(--color-pastel-mint, #D3F6E3) 100%)",
      };
    }
    if (revealBranch === "stock_bonus") {
      return {
        background:
          "linear-gradient(180deg, #F6EEFF 0%, var(--color-pastel-lilac, #F1E6FF) 100%)",
      };
    }
    return {
      background: theme.stageGradient,
    };
  }
  return {
    background: theme.stageGradient,
  };
}

export function CustomerPayView({
  shopName = DEFAULT_SHOP_NAME,
  tagline = DEFAULT_SHOP_TAGLINE,
  branding = DEFAULT_STOREFRONT_BRANDING,
  menu,
  selectedSlug,
  selectedItem,
  activeMerchantOrder,
  selectedMerchantOrder,
  session,
  balances,
  pool,
  economics,
  stage,
  pendingOutcome,
  revealBranch,
  activeReceipt,
  errorState,
  isHydrating,
  isTopUpLoading,
  topUpToast,
  poolDeltaBanner,
  stockPulseSymbol,
  insufficientBalance,
  isAtBalanceCap,
  isActivatingWallet,
  isWalletConnected,
  isWalletSyncing,
  liveLatencyMs,
  onConnectWallet,
  onSelectItem,
  onSelectMerchantOrder,
  onTapToPay,
  onGachaComplete,
  onTopUp,
  onTapAgain,
  onActivateWallet,
  onOpenWallet,
  onOpenReceiptDrawer,
  onOpenStackDrawer,
}: CustomerPayViewProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 28, gy: 18 });
  const [rewardsExpanded, setRewardsExpanded] = useState(false);

  const theme = getStorefrontTheme(branding.accentTheme);
  const showRewardTeaser = branding.showRewardTeaser !== false;
  const welcomeNote = branding.welcomeNote?.trim() ?? "";

  const brandedCardStyle: CSSProperties = {
    background: theme.cardGradient,
    border: `1px solid ${theme.cardBorder}`,
    boxShadow: `inset 0 2px 1px 0 ${theme.cardSheen}, ${theme.cardShadow}`,
  };
  const brandedCompactBarStyle: CSSProperties = {
    background: theme.cardGradient,
    border: `1px solid ${theme.cardBorder}`,
    boxShadow: `inset 0 2px 1px 0 ${theme.cardSheen}, 0 8px 18px -6px rgba(10, 13, 18, 0.22)`,
  };

  const isPayingMerchantOrder = Boolean(
    selectedMerchantOrder && selectedMerchantOrder.status === "pending",
  );
  const activePriceMicro = isPayingMerchantOrder
    ? selectedMerchantOrder!.amountMicroUsdc
    : selectedItem.priceUsdcMicro;
  const activeTitle = isPayingMerchantOrder
    ? selectedMerchantOrder!.label
    : selectedItem.name;
  const activePriceText = formatMicroUsd(activePriceMicro);

  const usdcDisplay = balances ? formatMicroUsd(balances.usdcMicro) : "$0.00";

  const nvdaxHolding = balances?.holdings.nvdax ?? null;
  const netxHolding = balances?.holdings.netx ?? null;

  const isTapping = stage === "tapping";
  const isRevealing = stage === "revealing" && Boolean(activeReceipt);
  const needsActivation = Boolean(
    isWalletConnected && !isWalletSyncing && session?.needsWalletActivation,
  );

  const freePct =
    economics?.freeOddsPct ?? pool?.odds.freePct ?? VRF_ODDS.freePct;
  const stockPct =
    economics?.stockOddsPct ?? pool?.odds.stockPct ?? VRF_ODDS.stockPct;
  const normalPct =
    economics?.normalOddsPct ?? pool?.odds.normalPct ?? VRF_ODDS.normalPct;
  const promoBps = economics?.promoBps ?? pool?.promoBps ?? 400;
  const promoPctLabel = `${Number((promoBps / 100).toFixed(2))}%`;

  const poolBalanceFormatted = pool
    ? formatMicroUsd(pool.balanceUsdcMicro)
    : isHydrating
      ? "$500.00"
      : "$0.00";

  const estimatedFreeOrders = pool
    ? (pool.estimatedFreeCoffeesCovered ??
      computeEstimatedFreeCoffeesCovered(pool.balanceUsdcMicro))
    : 100;

  const cleanToast = topUpToast ? cleanConsumerText(topUpToast) : null;

  const handleCardMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (isTapping) return;
    const node = cardRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - py) * 8,
      ry: (px - 0.5) * 8,
      gx: Math.round(px * 100),
      gy: Math.round(py * 100),
    });
  };

  const handleCardMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 28, gy: 18 });
  };

  const handleCardClick = () => {
    if (isTapping || isActivatingWallet || isWalletSyncing) return;
    if (!isWalletConnected) {
      onConnectWallet();
      return;
    }
    if (needsActivation) {
      onActivateWallet();
      return;
    }
    if (insufficientBalance) {
      onTopUp();
      return;
    }
    onTapToPay();
  };

  const cardTransform = isTapping
    ? "translateY(6px) rotateX(-12deg) scale(0.97)"
    : `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`;

  const showFreeTotalOverride =
    isRevealing && revealBranch === "free_rebate" && activeReceipt !== null;

  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-4 sm:gap-5">
      {/* Optional Calm Branded Live Merchant Bill Bar */}
      {activeMerchantOrder && activeMerchantOrder.status === "pending" ? (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] border px-4 py-3 sm:px-5"
          style={{
            backgroundColor: theme.softBg,
            borderColor: theme.softBorder,
          }}
          role="region"
          aria-label="Open merchant bill"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span
                className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-70"
                style={{ backgroundColor: theme.accentColor }}
              />
              <span
                className="relative inline-flex h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: theme.accentColor }}
              />
            </span>
            <p className="truncate text-[13.5px] font-medium text-[#0A0D12]">
              <span className="font-semibold">
                Open bill from {activeMerchantOrder.shopName}
              </span>{" "}
              ·{" "}
              <span
                className="font-semibold tabular-nums"
                style={{
                  color: theme.badgeText,
                  fontFamily:
                    "var(--font-mono, var(--font-geist-mono), monospace)",
                }}
              >
                {activeMerchantOrder.amountFormatted}
              </span>
              <span className="hidden text-[#535862] sm:inline">
                {" "}
                — {activeMerchantOrder.label}
              </span>
            </p>
          </div>

          <button
            type="button"
            disabled={isTapping}
            onClick={() =>
              onSelectMerchantOrder(
                isPayingMerchantOrder ? null : activeMerchantOrder,
              )
            }
            className={`inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] disabled:opacity-60 ${
              isPayingMerchantOrder
                ? "bg-white text-[#0A0D12] hover:bg-[#F9FAFB]"
                : "bg-[#181D27] text-white hover:bg-[#0A0D12]"
            }`}
            style={
              isPayingMerchantOrder
                ? { boxShadow: "0 1px 2px rgba(4, 69, 144, 0.08)" }
                : undefined
            }
          >
            <span>
              {isPayingMerchantOrder
                ? "Back to Counter Menu"
                : "Pay This Bill"}
            </span>
            {!isPayingMerchantOrder ? (
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            ) : null}
          </button>
        </div>
      ) : null}

      {/* Calm 2-Column Stripe Checkout × Apple Pay Split */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:gap-6">
        {/* LEFT COLUMN (~420px): Order Summary Pane */}
        <section
          aria-label="Order Summary"
          className="flex flex-col gap-5 rounded-[32px] border border-[#F4F5F6] bg-white p-5 sm:p-6"
          style={{
            boxShadow:
              "var(--shadow-nav, 0 1px 1px #F4F5F6, 0 8px 24px -8px rgba(4, 69, 144, 0.06))",
          }}
        >
          {/* Shop Header */}
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h1
                  className="truncate text-[22px] leading-[1.2] font-medium tracking-[-0.02em] text-[#0A0D12] sm:text-[24px]"
                  style={{
                    fontFamily:
                      "var(--font-display, var(--font-dm-sans), sans-serif)",
                  }}
                >
                  {isPayingMerchantOrder
                    ? selectedMerchantOrder!.shopName
                    : shopName}
                </h1>
                <div className="mt-1.5 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#535862]">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-[#10B981]" />
                  <span className="truncate">
                    {tagline || "Instant Rewards Enabled"}
                  </span>
                </div>
              </div>

              {isPayingMerchantOrder ? (
                <span
                  className="shrink-0 rounded-full px-3 py-1 text-[11.5px] font-semibold"
                  style={{
                    backgroundColor: theme.softBg,
                    color: theme.badgeText,
                  }}
                >
                  Live Bill
                </span>
              ) : (
                <span
                  className="shrink-0 rounded-full px-3 py-1 text-[11.5px] font-semibold"
                  style={{
                    backgroundColor: theme.softBg,
                    color: theme.badgeText,
                  }}
                >
                  Pay Page
                </span>
              )}
            </div>

            {welcomeNote ? (
              <p
                className="rounded-[16px] border px-3.5 py-2.5 text-[12.5px] leading-[1.45] font-medium text-[#535862]"
                style={{
                  backgroundColor: theme.softBg,
                  borderColor: theme.softBorder,
                }}
              >
                {welcomeNote}
              </p>
            ) : null}
          </div>

          {/* Item Selection List OR Live Merchant Bill Details */}
          {isPayingMerchantOrder && selectedMerchantOrder ? (
            <div
              className="rounded-[22px] border-[1.5px] p-4"
              style={{
                borderColor: theme.accentColor,
                backgroundColor: theme.softBg,
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-[12px] font-semibold"
                  style={{ color: theme.badgeText }}
                >
                  Cashier Bill · #{selectedMerchantOrder.orderId}
                </span>
                <button
                  type="button"
                  disabled={isTapping}
                  onClick={() => onSelectMerchantOrder(null)}
                  className="cursor-pointer text-[12px] font-semibold text-[#535862] underline-offset-4 hover:text-[#0A0D12] hover:underline disabled:opacity-50"
                >
                  Change to menu
                </button>
              </div>

              <div className="mt-3 space-y-2">
                {selectedMerchantOrder.items.length > 0 ? (
                  selectedMerchantOrder.items.map((item, idx) => (
                    <div
                      key={`${item.name}-${idx}`}
                      className="flex items-center justify-between gap-2 text-[14px]"
                    >
                      <span className="truncate font-medium text-[#0A0D12]">
                        {item.quantity}x {item.name}
                      </span>
                      <span
                        className="shrink-0 font-semibold text-[#0A0D12] tabular-nums"
                        style={{
                          fontFamily:
                            "var(--font-mono, var(--font-geist-mono), monospace)",
                        }}
                      >
                        {formatMicroUsd(
                          item.quantity * item.unitPriceMicroUsdc,
                        )}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="flex items-center justify-between gap-2 text-[14px]">
                    <span className="font-medium text-[#0A0D12]">
                      {selectedMerchantOrder.label}
                    </span>
                    <span
                      className="font-semibold text-[#0A0D12] tabular-nums"
                      style={{
                        fontFamily:
                          "var(--font-mono, var(--font-geist-mono), monospace)",
                      }}
                    >
                      {selectedMerchantOrder.amountFormatted}
                    </span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div
              role="radiogroup"
              aria-label="Choose an item to pay for"
              className={`flex flex-col gap-2.5 ${
                menu.length > 5 ? "max-h-[340px] overflow-y-auto pr-1" : ""
              }`}
            >
              {menu.map((item) => {
                const isSelected =
                  !isPayingMerchantOrder && item.slug === selectedSlug;
                const priceText = formatMicroUsd(item.priceUsdcMicro);

                return (
                  <button
                    key={item.slug}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={isTapping}
                    onClick={() => onSelectItem(item.slug)}
                    className={`group flex w-full cursor-pointer items-center gap-3 rounded-[20px] px-3.5 py-3 text-left transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] disabled:cursor-not-allowed disabled:opacity-65 ${
                      isSelected
                        ? "border-[1.5px]"
                        : "border-[1.5px] border-transparent bg-[#F9FAFB] hover:bg-[#F3F6F9]"
                    }`}
                    style={
                      isSelected
                        ? {
                            borderColor: theme.accentColor,
                            backgroundColor: theme.softBg,
                            boxShadow:
                              "0 6px 16px -6px rgba(10, 13, 18, 0.10)",
                          }
                        : undefined
                    }
                  >
                    <MenuIconBadge icon={item.icon} />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[14.5px] font-semibold tracking-[-0.01em] text-[#0A0D12]">
                          {item.name}
                        </span>
                        {item.isDefault ? (
                          <span
                            className="hidden shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold sm:inline-flex"
                            style={
                              isSelected
                                ? {
                                    backgroundColor: theme.softBorder,
                                    color: theme.badgeText,
                                  }
                                : {
                                    backgroundColor: "#EEF0F1",
                                    color: "#535862",
                                  }
                            }
                          >
                            Popular
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 truncate text-[12.5px] font-medium text-[#6B7280]">
                        {item.subtitle}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <span
                        className="text-[15.5px] font-semibold text-[#0A0D12] tabular-nums"
                        style={{
                          fontFamily:
                            "var(--font-mono, var(--font-geist-mono), monospace)",
                        }}
                      >
                        {priceText}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`flex h-5 w-5 items-center justify-center rounded-full border transition-colors ${
                          isSelected
                            ? "text-white"
                            : "border-[#CED1D4] bg-white"
                        }`}
                        style={
                          isSelected
                            ? {
                                borderColor: theme.accentColor,
                                backgroundColor: theme.accentColor,
                              }
                            : undefined
                        }
                      >
                        {isSelected ? <Check className="h-3 w-3" /> : null}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Calm Reward Teaser Card (Progressive Disclosure, Respects Merchant Toggle) */}
          {showRewardTeaser ? (
          <div
            className="rounded-[22px] border border-[#F1E6FF] bg-[#F9F5FF] p-4 transition-shadow duration-300"
            style={
              poolDeltaBanner
                ? { boxShadow: "0 0 0 3px rgba(149, 82, 224, 0.22)" }
                : undefined
            }
          >
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#F1E6FF] text-[#8052FF]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] leading-[1.4] font-medium text-[#0A0D12]">
                  Every tap has a chance to win{" "}
                  <span className="font-semibold text-[#065F46]">
                    100% Free
                  </span>{" "}
                  or{" "}
                  <span className="font-semibold text-[#5B21B6]">
                    NVDA / NET shares
                  </span>
                </p>

                <button
                  type="button"
                  onClick={() => setRewardsExpanded((open) => !open)}
                  aria-expanded={rewardsExpanded}
                  className="mt-2 inline-flex cursor-pointer items-center gap-1.5 text-[12px] font-semibold text-[#6D28D9] transition-colors hover:text-[#5B21B6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
                >
                  <span>How rewards work · Pool {poolBalanceFormatted}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-200 ${
                      rewardsExpanded ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            {rewardsExpanded ? (
              <div className="mt-3.5 space-y-3 border-t border-[#F1E6FF] pt-3.5">
                <div className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="font-medium text-[#535862]">
                    Live Reward Pool
                  </span>
                  <div className="flex items-center gap-2">
                    {poolDeltaBanner ? (
                      <span
                        className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold tabular-nums"
                        style={{
                          color:
                            poolDeltaBanner.amountMicro > 0
                              ? "#6D28D9"
                              : "#065F46",
                          fontFamily:
                            "var(--font-mono, var(--font-geist-mono), monospace)",
                        }}
                      >
                        {formatMicroUsd(poolDeltaBanner.amountMicro, {
                          showPlus: true,
                        })}
                      </span>
                    ) : null}
                    <span
                      className="font-semibold text-[#0A0D12] tabular-nums"
                      style={{
                        fontFamily:
                          "var(--font-mono, var(--font-geist-mono), monospace)",
                      }}
                    >
                      {poolBalanceFormatted} (~{estimatedFreeOrders} free)
                    </span>
                  </div>
                </div>

                {/* Live Odds Segmented Bar */}
                <div
                  className="flex h-2 w-full gap-[3px] overflow-hidden rounded-full bg-white p-[1px]"
                  role="img"
                  aria-label={`Current reward odds: ${freePct}% Free, ${stockPct}% Stock, ${normalPct}% Standard`}
                >
                  {freePct > 0 ? (
                    <div
                      className="h-full rounded-l-full bg-[#10B981] transition-all duration-300"
                      style={{ width: `${freePct}%` }}
                    />
                  ) : null}
                  {stockPct > 0 ? (
                    <div
                      className="h-full bg-[#8052FF] transition-all duration-300"
                      style={{ width: `${stockPct}%` }}
                    />
                  ) : null}
                  {normalPct > 0 ? (
                    <div
                      className="h-full rounded-r-full bg-[#479DFF] transition-all duration-300"
                      style={{ width: `${normalPct}%` }}
                    />
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] font-semibold">
                  <span className="rounded-full bg-[#D3F6E3] px-2.5 py-0.5 text-[#065F46]">
                    {freePct}% Free
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[#6D28D9]">
                    {stockPct}% Stock
                  </span>
                  <span className="rounded-full bg-[#EBF6FF] px-2.5 py-0.5 text-[#0069E0]">
                    {normalPct}% Standard
                  </span>
                </div>

                <p className="text-[11.5px] leading-[1.45] font-medium text-[#6B7280]">
                  {promoPctLabel} of regular orders refills this pool. Every
                  reward draw is verifiably fair on Solana.
                </p>
              </div>
            ) : null}
          </div>
          ) : null}

          {/* Crisp Order Total Divider */}
          <div className="space-y-2 border-t border-[#E8EAEC] pt-4 text-[13.5px]">
            <div className="flex items-center justify-between text-[#535862]">
              <span>Subtotal ({activeTitle})</span>
              <span
                className="font-medium text-[#0A0D12] tabular-nums"
                style={{
                  fontFamily:
                    "var(--font-mono, var(--font-geist-mono), monospace)",
                }}
              >
                {activePriceText}
              </span>
            </div>
            <div className="flex items-center justify-between text-[#535862]">
              <span>Fee</span>
              <span
                className="font-medium text-[#065F46] tabular-nums"
                style={{
                  fontFamily:
                    "var(--font-mono, var(--font-geist-mono), monospace)",
                }}
              >
                $0.00
              </span>
            </div>
            <div className="flex items-baseline justify-between border-t border-[#F4F5F6] pt-3">
              <span
                className="text-[16px] font-medium text-[#0A0D12]"
                style={{
                  fontFamily:
                    "var(--font-display, var(--font-dm-sans), sans-serif)",
                }}
              >
                Total
              </span>
              {showFreeTotalOverride && activeReceipt ? (
                <div className="flex items-baseline gap-2">
                  <span
                    className="text-[15px] font-medium text-[#6B7280] line-through tabular-nums"
                    style={{
                      fontFamily:
                        "var(--font-mono, var(--font-geist-mono), monospace)",
                    }}
                  >
                    {formatMicroUsd(
                      activeReceipt.accounting.itemPriceUsdcMicro,
                    )}
                  </span>
                  <span
                    className="text-[22px] font-medium text-[#065F46] tabular-nums"
                    style={{
                      fontFamily:
                        "var(--font-display, var(--font-dm-sans), sans-serif)",
                    }}
                  >
                    $0.00
                  </span>
                </div>
              ) : (
                <span
                  className="text-[22px] font-medium tracking-[-0.02em] text-[#0A0D12] tabular-nums"
                  style={{
                    fontFamily:
                      "var(--font-display, var(--font-dm-sans), sans-serif)",
                  }}
                >
                  {activePriceText}
                </span>
              )}
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: Focused Payment & Celebration Sheet (Apple Pay × Genie Pastel Bento) */}
        <section
          aria-label="TapMaybe Card Payment"
          className="relative flex flex-col gap-5 overflow-hidden rounded-[32px] p-5 transition-colors duration-[450ms] sm:p-7"
          style={getBentoSurfaceStyle(stage, revealBranch, theme)}
        >
          {/* STATE 2: OUTCOME REVEAL & RECEIPT (Apple Pay Morph — Card collapses to sleek top bar!) */}
          {isRevealing && activeReceipt ? (
            <>
              {/* Compact Morphed Balance Bar */}
              <div
                className="flex flex-wrap items-center justify-between gap-2.5 rounded-[20px] px-4 py-3 text-white"
                style={brandedCompactBarStyle}
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-[13px] font-semibold text-white/95">
                    TapMaybe Card
                  </span>
                  <span className="text-white/40" aria-hidden="true">
                    ·
                  </span>
                  <span
                    className="text-[16px] font-medium text-white tabular-nums"
                    style={{
                      fontFamily:
                        "var(--font-mono, var(--font-geist-mono), monospace)",
                    }}
                  >
                    {usdcDisplay}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onTopUp}
                    disabled={isTopUpLoading || isAtBalanceCap}
                    className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-white px-2.5 text-[11.5px] font-semibold text-[#0A0D12] transition-transform hover:scale-[1.02] disabled:opacity-60"
                  >
                    {isTopUpLoading ? (
                      <Loader2 className="h-3 w-3 animate-spin text-[#0069E0]" />
                    ) : cleanToast ? (
                      <Check className="h-3 w-3 text-[#065F46]" />
                    ) : null}
                    <span>
                      {isAtBalanceCap
                        ? "Max $250"
                        : cleanToast ?? "+ Add $25"}
                    </span>
                  </button>
                </div>
              </div>

              {/* OUTCOME A: 100% FREE REBATE */}
              {revealBranch === "free_rebate" ? (
                <div className="stage-free-glow relative overflow-visible rounded-[26px] bg-white px-6 py-7 text-center">
                  {/* Radial Genie Sparkle Dots */}
                  <div className="sparkle-burst" aria-hidden="true">
                    <span className="sparkle-dot" />
                    <span className="sparkle-dot" />
                    <span className="sparkle-dot" />
                    <span className="sparkle-dot" />
                    <span className="sparkle-dot" />
                    <span className="sparkle-dot" />
                    <span className="sparkle-dot" />
                    <span className="sparkle-dot" />
                  </div>

                  <div className="flex justify-center">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D3F6E3] px-3.5 py-1 text-[12px] font-semibold text-[#065F46]">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      On the house
                    </span>
                  </div>

                  <div className="odometer-drop-free mt-4 justify-center">
                    <span
                      className="odometer-old-price text-[24px] leading-none font-medium"
                      style={{
                        fontFamily:
                          "var(--font-display, var(--font-dm-sans), sans-serif)",
                      }}
                    >
                      {formatMicroUsd(
                        activeReceipt.accounting.itemPriceUsdcMicro,
                      )}
                    </span>
                    <span
                      className="odometer-new-price text-[48px] leading-none font-medium tracking-[-0.03em] sm:text-[54px]"
                      style={{
                        fontFamily:
                          "var(--font-display, var(--font-dm-sans), sans-serif)",
                      }}
                    >
                      $0.00
                    </span>
                  </div>

                  <h2
                    className="mt-3 text-[22px] leading-[1.2] font-medium tracking-[-0.02em] text-[#0A0D12]"
                    style={{
                      fontFamily:
                        "var(--font-display, var(--font-dm-sans), sans-serif)",
                    }}
                  >
                    $0.00 — On the house!
                  </h2>

                  <p className="mx-auto mt-2 max-w-[360px] text-[13.5px] leading-[1.5] font-medium text-[#535862]">
                    Your order is 100% free, covered by{" "}
                    {activeReceipt.shopName ?? shopName}&apos;s reward pool. The
                    cafe was still paid in full.
                  </p>
                </div>
              ) : null}

              {/* OUTCOME B: FRACTIONAL STOCK BONUS */}
              {revealBranch === "stock_bonus" && activeReceipt.stockReward ? (
                <div className="space-y-3">
                  {(() => {
                    const stockInfo = getStockDisplay(
                      activeReceipt.stockReward.symbol,
                    );
                    const sharesText = formatStockAmount(
                      activeReceipt.stockReward.amountRaw,
                    );
                    return (
                      <>
                        <div className="equity-flip-scene">
                          <div
                            key={activeReceipt.id}
                            className="genie-card-stock equity-flip-card rounded-[24px] p-5 text-white sm:p-6"
                          >
                            <div className="relative z-10 flex items-start justify-between gap-3">
                              <div className="flex items-center gap-3">
                                <StockLogoBadge
                                  symbol={activeReceipt.stockReward.symbol}
                                  size="lg"
                                  surface="glass"
                                />

                                <div>
                                  <p className="text-[12px] font-semibold tracking-[0.02em] text-[#E4CCFF]">
                                    {stockInfo.name} · {stockInfo.ticker}
                                  </p>
                                  <h2
                                    className="mt-0.5 text-[24px] leading-[1.15] font-medium tracking-[-0.02em] text-white sm:text-[26px]"
                                    style={{
                                      fontFamily:
                                        "var(--font-display, var(--font-dm-sans), sans-serif)",
                                    }}
                                  >
                                    +
                                    {formatMicroUsd(
                                      activeReceipt.stockReward.usdValueMicro,
                                    )}{" "}
                                    {stockInfo.name} ({stockInfo.ticker})
                                  </h2>
                                </div>
                              </div>

                              <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white">
                                Stock Won
                              </span>
                            </div>

                            <div className="relative z-10 mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-3.5 text-[12.5px]">
                              <span
                                className="font-medium text-[#E1F1FF] tabular-nums"
                                style={{
                                  fontFamily:
                                    "var(--font-mono, var(--font-geist-mono), monospace)",
                                }}
                              >
                                +{sharesText} {stockInfo.ticker} shares
                              </span>
                              <span className="text-white/80">
                                Order paid{" "}
                                {formatMicroUsd(
                                  activeReceipt.accounting.buyerPaidUsdcMicro,
                                )}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="rounded-[20px] bg-white px-5 py-3.5 text-center">
                          <p className="text-[14px] font-semibold text-[#0A0D12]">
                            Fractional stock added directly to your TapMaybe
                            Wallet.
                          </p>
                          <p className="mt-0.5 text-[12.5px] font-medium text-[#535862]">
                            Zero brokerage fees · Claimable to Solana L1
                            anytime.
                          </p>
                        </div>
                      </>
                    );
                  })()}
                </div>
              ) : null}

              {/* OUTCOME C: NORMAL PRIVATE PAYMENT */}
              {revealBranch === "normal_paid" ? (
                <div className="stage-reveal-pop flex flex-col items-center rounded-[26px] bg-white px-6 py-7 text-center">
                  <div className="shield-check-circle">
                    <svg
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M5.5 12.5L9.8 16.8L18.5 7.8"
                        className="shield-check-path"
                      />
                    </svg>
                  </div>

                  <h2
                    className="mt-4 text-[26px] leading-[1.15] font-medium tracking-[-0.02em] text-[#0A0D12] tabular-nums"
                    style={{
                      fontFamily:
                        "var(--font-display, var(--font-dm-sans), sans-serif)",
                    }}
                  >
                    Paid{" "}
                    {formatMicroUsd(
                      activeReceipt.accounting.buyerPaidUsdcMicro,
                    )}
                  </h2>

                  <p className="mx-auto mt-2 max-w-[360px] text-[13.5px] leading-[1.5] font-medium text-[#535862]">
                    Instant private payment complete · Your tap boosted the
                    community reward pool.
                  </p>

                  {activeReceipt.accounting.promoToPoolUsdcMicro > 0 ? (
                    <span className="shield-pool-pulse mt-3.5 rounded-full bg-[#F1E6FF] px-3 py-1 text-[12px] font-semibold text-[#6D28D9] tabular-nums">
                      {formatMicroUsd(
                        activeReceipt.accounting.promoToPoolUsdcMicro,
                        { showPlus: true },
                      )}{" "}
                      added to reward pool
                    </span>
                  ) : null}
                </div>
              ) : null}

              {/* Compact Verified Receipt Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-[#EEF0F1] bg-white px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <a
                    href={activeReceipt.proof.explorerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Scan or open Solana Explorer proof"
                    className="shrink-0 rounded-[10px] border border-[#EEF0F1] bg-white p-1 transition-transform hover:scale-[1.04]"
                  >
                    <QRCodeSVG
                      value={activeReceipt.proof.explorerUrl}
                      size={42}
                      level="M"
                      bgColor="#FFFFFF"
                      fgColor="#0A0D12"
                      marginSize={0}
                    />
                  </a>

                  <div className="min-w-0">
                    <div
                      className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#0A0D12] tabular-nums"
                      style={{
                        fontFamily:
                          "var(--font-mono, var(--font-geist-mono), monospace)",
                      }}
                    >
                      <span>{activeReceipt.receiptNumber}</span>
                      <span className="text-[#CED1D4]">·</span>
                      <span className="text-[#535862]">
                        {formatLatencyMs(
                          activeReceipt.telemetry.totalLatencyMs,
                        )}
                      </span>
                    </div>

                    <div className="mt-1 flex items-center gap-1.5">
                      {activeReceipt.proof.explorerStatus === "committed" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#D3F6E3] px-2 py-0.5 text-[10.5px] font-semibold text-[#065F46]">
                          Anchored ✓
                        </span>
                      ) : activeReceipt.proof.explorerStatus ===
                        "committing" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F0F8FF] px-2 py-0.5 text-[10.5px] font-semibold text-[#0069E0]">
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#0099FF]" />
                          Anchoring...
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF6FF] px-2 py-0.5 text-[10.5px] font-semibold text-[#0069E0]">
                          Verified ✓
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenReceiptDrawer}
                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[#F6F7F8] px-3 text-[12px] font-semibold text-[#0A0D12] transition-colors hover:bg-[#EEF0F1] focus-visible:outline-2 focus-visible:outline-[#66B8FF]"
                  >
                    <ReceiptText className="h-3.5 w-3.5 text-[#535862]" />
                    <span>Receipt &amp; Proof</span>
                  </button>

                  <a
                    href={activeReceipt.proof.explorerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1 rounded-full bg-[#F0F8FF] px-3 text-[12px] font-semibold text-[#0069E0] transition-colors hover:bg-[#CCE7FF] focus-visible:outline-2 focus-visible:outline-[#66B8FF]"
                  >
                    <span>Explorer</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              </div>

              {/* Bottom Action Row: 1-Second Loop + View My Wallet */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={onTapAgain}
                  className="genie-btn-obsidian h-[52px] w-full"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  <span className="genie-btn-roll-wrap">
                    <span className="genie-btn-roll-text">Order Again</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onOpenWallet}
                  className="inline-flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[32px] bg-white px-5 text-[15px] font-semibold text-[#0A0D12] transition-all duration-200 hover:-translate-y-[1px] hover:bg-[#F9FAFB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
                  style={{
                    boxShadow:
                      revealBranch === "stock_bonus"
                        ? "0 0 0 1.5px #8052FF, 0 8px 18px -6px rgba(128, 82, 255, 0.24)"
                        : "var(--shadow-btn-light, 0 1px 2px 0 rgba(113, 118, 128, 0.12), 0 0 0 1px rgba(232, 234, 236, 0.9))",
                  }}
                >
                  <Wallet
                    className={`h-4 w-4 ${
                      revealBranch === "stock_bonus"
                        ? "text-[#8052FF]"
                        : "text-[#535862]"
                    }`}
                    aria-hidden="true"
                  />
                  <span>View My Wallet</span>
                </button>
              </div>
            </>
          ) : isTapping ? (
            /* STATE 1.5: LIVE GACHA DRAW — Compact Top Card + 60fps Horizontal Prize Reel */
            <>
              <div
                className="flex flex-wrap items-center justify-between gap-2.5 rounded-[20px] px-4 py-3 text-white"
                style={brandedCompactBarStyle}
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-[13px] font-semibold text-white/95">
                    TapMaybe Card
                  </span>
                  <span className="text-white/40" aria-hidden="true">
                    ·
                  </span>
                  <span
                    className="text-[16px] font-medium text-white tabular-nums"
                    style={{
                      fontFamily:
                        "var(--font-mono, var(--font-geist-mono), monospace)",
                    }}
                  >
                    {usdcDisplay}
                  </span>
                </div>

                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/18 px-3 py-1 text-[11.5px] font-semibold text-white">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#A8ECC7]" />
                  <span>{activeTitle} · {activePriceText}</span>
                </span>
              </div>

              <RewardGachaReel
                resolvedOutcome={pendingOutcome}
                orderPriceText={activePriceText}
                onComplete={onGachaComplete}
              />
            </>
          ) : (
            /* STATE 1: READY / ERROR — Focused 3D TapMaybe Card + Giant Pay CTA */
            <>
              {/* Glossy 3D Blue TapMaybe Card */}
              <div
                className="relative mx-auto w-full max-w-[460px]"
                style={{ perspective: "1000px" }}
              >
                {isTapping ? (
                  <>
                    <span
                      aria-hidden="true"
                      className="card-3d-ripple"
                    />
                    <span
                      aria-hidden="true"
                      className="card-3d-ripple"
                      style={{ animationDelay: "260ms" }}
                    />
                  </>
                ) : null}

                <div
                  ref={cardRef}
                  role="button"
                  tabIndex={0}
                  aria-disabled={isTapping || isActivatingWallet}
                  aria-label={
                    !isWalletConnected
                      ? "Connect your Solana wallet to load balance and pay."
                      : insufficientBalance
                        ? "Balance too low. Tap to add $25 test balance."
                        : `Tap TapMaybe Card to pay ${activePriceText} for ${activeTitle}`
                  }
                  onClick={handleCardClick}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      handleCardClick();
                    }
                  }}
                  onMouseMove={handleCardMouseMove}
                  onMouseLeave={handleCardMouseLeave}
                  className={`genie-card-3d relative flex min-h-[218px] w-full cursor-pointer flex-col justify-between p-5 text-white transition-transform duration-300 select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#66B8FF] sm:min-h-[234px] sm:p-6 ${
                    isTapping ? "card-3d-tapping" : ""
                  }`}
                  style={{
                    ...brandedCardStyle,
                    transform: cardTransform,
                    transformStyle: "preserve-3d",
                    transitionTimingFunction:
                      "cubic-bezier(0.19, 1, 0.22, 1)",
                  }}
                >
                  {/* Specular light sheen */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-[24px]"
                    style={{
                      background: `radial-gradient(60% 55% at ${tilt.gx}% ${tilt.gy}%, rgba(255, 255, 255, 0.24) 0%, rgba(255, 255, 255, 0) 70%)`,
                    }}
                  />

                  {/* Top Row: TapMaybe Card + Ready Pill + Compact + Add $25 */}
                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="text-[15px] font-medium tracking-[-0.01em] text-white"
                        style={{
                          fontFamily:
                            "var(--font-display, var(--font-dm-sans), sans-serif)",
                        }}
                      >
                        TapMaybe Card
                      </span>
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white"
                        style={{
                          backgroundColor: "rgba(255, 255, 255, 0.18)",
                          border: "1px solid rgba(255, 255, 255, 0.28)",
                        }}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{
                            backgroundColor: !isWalletConnected
                              ? "#FFF2BE"
                              : isWalletSyncing || needsActivation
                                ? "#FFF2BE"
                                : "#A8ECC7",
                          }}
                        />
                        {!isWalletConnected
                          ? "Wallet Required"
                          : isWalletSyncing
                            ? "Syncing"
                            : needsActivation
                              ? "Setup"
                              : "Ready"}
                      </span>
                    </div>

                    {isWalletConnected && !isWalletSyncing ? (
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onTopUp();
                        }}
                        disabled={isTopUpLoading || isAtBalanceCap}
                        className={`relative z-20 inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-white px-3 text-[12px] font-semibold whitespace-nowrap text-[#0A0D12] transition-transform duration-200 hover:scale-[1.03] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-65 ${
                          insufficientBalance ? "genie-topup-nudge" : ""
                        }`}
                        style={{
                          boxShadow: "0 2px 10px rgba(0, 42, 102, 0.18)",
                        }}
                      >
                        {isTopUpLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0069E0]" />
                        ) : cleanToast ? (
                          <Check className="h-3.5 w-3.5 text-[#065F46]" />
                        ) : null}
                        <span>
                          {isAtBalanceCap
                            ? "Max $250"
                            : cleanToast ?? "+ Add $25"}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onConnectWallet();
                        }}
                        className="relative z-20 inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-white px-3 text-[12px] font-semibold whitespace-nowrap text-[#0A0D12] transition-transform duration-200 hover:scale-[1.03] active:scale-[0.97]"
                        style={{
                          boxShadow: "0 2px 10px rgba(0, 42, 102, 0.18)",
                        }}
                      >
                        <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Connect</span>
                      </button>
                    )}
                  </div>

                  {/* Center Row: Wallet Identity & Balance + Subtle NFC Wave */}
                  <div className="relative z-10 my-4 flex items-end justify-between gap-3">
                    {!isWalletConnected ? (
                      <div>
                        <p className="text-[11.5px] font-medium text-white/80">
                          Wallet Identity
                        </p>
                        <p
                          className="mt-1 text-[26px] leading-tight font-medium tracking-[-0.02em] text-white sm:text-[30px]"
                          style={{
                            fontFamily:
                              "var(--font-display, var(--font-dm-sans), sans-serif)",
                          }}
                        >
                          Connect Wallet
                        </p>
                        <p className="mt-1 text-[12px] font-medium text-white/80">
                          Your Solana wallet holds your balance &amp; stock
                          rewards
                        </p>
                      </div>
                    ) : isWalletSyncing ? (
                      <div>
                        <p className="text-[11.5px] font-medium text-white/80">
                          Wallet Identity
                        </p>
                        <div className="mt-1.5 flex items-center gap-2 text-[22px] font-medium text-white">
                          <Loader2 className="h-5 w-5 animate-spin" />
                          <span>Syncing balance...</span>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <p className="text-[11.5px] font-medium text-white/80">
                          {session?.walletAddress
                            ? `Wallet · ${truncateAddress(session.walletAddress, 4, 4)}`
                            : "Connected Wallet"}
                        </p>
                        <div className="mt-1 flex items-baseline gap-2">
                          <span
                            className="text-[38px] leading-none font-medium tracking-[-0.02em] text-white tabular-nums sm:text-[42px]"
                            style={{
                              fontFamily:
                                "var(--font-display, var(--font-dm-sans), sans-serif)",
                            }}
                          >
                            {usdcDisplay}
                          </span>
                          <span className="text-[12px] font-medium text-white/65">
                            USDC
                          </span>
                        </div>
                      </div>
                    )}

                    <div
                      aria-hidden="true"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/14"
                    >
                      <svg
                        width="22"
                        height="22"
                        viewBox="0 0 24 24"
                        fill="none"
                      >
                        <path
                          d="M8.5 9.2C9.7 10.4 9.7 13.6 8.5 14.8"
                          stroke="#FFFFFF"
                          strokeWidth="1.75"
                          strokeLinecap="round"
                        />
                        <path
                          d="M11.6 7C13.9 9.3 13.9 14.7 11.6 17"
                          stroke="#FFFFFF"
                          strokeWidth="1.75"
                          strokeLinecap="round"
                        />
                        <path
                          d="M14.7 4.8C18.2 8.3 18.2 15.7 14.7 19.2"
                          stroke="#FFFFFF"
                          strokeWidth="1.75"
                          strokeLinecap="round"
                          strokeOpacity="0.88"
                        />
                      </svg>
                    </div>
                  </div>

                  {/* Bottom Row: Clickable NVDA & NET Portfolio Pills (Open Wallet View) */}
                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onOpenWallet();
                        }}
                        className="relative z-20 inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold text-white transition-transform hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        style={{
                          backgroundColor:
                            stockPulseSymbol === "NVDAx"
                              ? "rgba(241, 230, 255, 0.34)"
                              : "rgba(10, 13, 18, 0.22)",
                          border: "1px solid rgba(255, 255, 255, 0.24)",
                        }}
                      >
                        <StockLogoIcon
                          symbol="NVDAx"
                          size={13}
                          color="#9AE62E"
                        />
                        <span>NVDA</span>
                        <span
                          className="text-[#E1F1FF] tabular-nums"
                          style={{
                            fontFamily:
                              "var(--font-mono, var(--font-geist-mono), monospace)",
                          }}
                        >
                          {isWalletConnected
                            ? formatMicroUsd(nvdaxHolding?.usdValueMicro ?? 0)
                            : "—"}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onOpenWallet();
                        }}
                        className="relative z-20 inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold text-white transition-transform hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        style={{
                          backgroundColor:
                            stockPulseSymbol === "NETx"
                              ? "rgba(241, 230, 255, 0.34)"
                              : "rgba(10, 13, 18, 0.22)",
                          border: "1px solid rgba(255, 255, 255, 0.24)",
                        }}
                      >
                        <StockLogoIcon
                          symbol="NETx"
                          size={14}
                          color="#FF9A3C"
                        />
                        <span>NET</span>
                        <span
                          className="text-[#E1F1FF] tabular-nums"
                          style={{
                            fontFamily:
                              "var(--font-mono, var(--font-geist-mono), monospace)",
                          }}
                        >
                          {isWalletConnected
                            ? formatMicroUsd(netxHolding?.usdValueMicro ?? 0)
                            : "—"}
                        </span>
                      </button>
                    </div>

                    {/* Minimalist card chip */}
                    <svg
                      width="30"
                      height="22"
                      viewBox="0 0 32 24"
                      fill="none"
                      aria-hidden="true"
                      className="hidden shrink-0 opacity-85 sm:block"
                    >
                      <rect
                        x="1"
                        y="1"
                        width="30"
                        height="22"
                        rx="5"
                        fill="rgba(255,255,255,0.16)"
                        stroke="rgba(255,255,255,0.45)"
                        strokeWidth="1.2"
                      />
                      <path
                        d="M11 1V23M21 1V23M1 9H11M21 9H31M1 15H11M21 15H31"
                        stroke="rgba(255,255,255,0.38)"
                        strokeWidth="1.1"
                      />
                    </svg>
                  </div>
                </div>
              </div>

              {/* Payment Action / Status Area */}
              <div className="mx-auto flex w-full max-w-[460px] flex-col items-center gap-3">
                {!isWalletConnected ? (
                  <div className="w-full space-y-2.5 text-center">
                    <button
                      type="button"
                      onClick={onConnectWallet}
                      className="genie-btn-obsidian h-[56px] w-full text-[16px]"
                    >
                      <Wallet className="h-4.5 w-4.5" aria-hidden="true" />
                      <span>Connect Solana Wallet</span>
                    </button>
                    <p className="text-[12.5px] font-medium text-[#2D4A68]">
                      Connect Phantom, Solflare, or any Solana wallet · Free
                      $25 Devnet USDC included on 1-time setup
                    </p>
                  </div>
                ) : isWalletSyncing ? (
                  <button
                    type="button"
                    disabled
                    className="genie-btn-obsidian h-[56px] w-full text-[15.5px] opacity-80"
                  >
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Loading wallet identity...</span>
                  </button>
                ) : stage === "error" && errorState ? (
                  <div className="w-full space-y-3">
                    <div className="flex items-start gap-3 rounded-[22px] bg-white p-4">
                      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#F26110]" />
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold text-[#0A0D12]">
                          Payment paused
                        </p>
                        <p className="mt-0.5 text-[12.5px] leading-[1.45] font-medium text-[#535862]">
                          {cleanConsumerText(errorState.message)}
                        </p>
                      </div>
                    </div>

                    {errorState.code === "INSUFFICIENT_BALANCE" ? (
                      <button
                        type="button"
                        onClick={onTopUp}
                        disabled={isTopUpLoading}
                        className="genie-btn-obsidian h-[54px] w-full"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        <span>Add $25.00 Test Balance</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onTapToPay}
                        className="genie-btn-obsidian h-[54px] w-full"
                      >
                        <RefreshCw className="h-4 w-4" aria-hidden="true" />
                        <span>Retry — Pay {activePriceText}</span>
                      </button>
                    )}
                  </div>
                ) : needsActivation ? (
                  <div className="w-full space-y-3 text-center">
                    <div className="rounded-[22px] bg-white/95 px-4 py-3.5">
                      <p className="text-[13.5px] font-semibold text-[#0A0D12]">
                        Enable 1-tap shielded checkout
                      </p>
                      <p className="mt-0.5 text-[12.5px] font-medium text-[#535862]">
                        Approve once with your wallet (0 SOL gas) — auto-funds
                        $25.00 Devnet USDC for instant popup-free taps.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onActivateWallet}
                      disabled={isActivatingWallet}
                      className="genie-btn-obsidian h-[54px] w-full"
                    >
                      {isActivatingWallet ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ShieldCheck className="h-4 w-4" />
                      )}
                      <span>
                        {isActivatingWallet
                          ? "Enabling 1-Tap Checkout..."
                          : "Enable 1-Tap Shielded Checkout"}
                      </span>
                    </button>
                  </div>
                ) : insufficientBalance ? (
                  <div className="w-full space-y-3 text-center">
                    <p className="text-[13px] font-medium text-[#2D4A68]">
                      Balance is below {activePriceText}. Add free test funds in
                      one click.
                    </p>
                    <button
                      type="button"
                      onClick={onTopUp}
                      disabled={isTopUpLoading}
                      className="genie-btn-obsidian h-[56px] w-full"
                    >
                      {isTopUpLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                      <span>Add $25.00 Test Balance</span>
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={onTapToPay}
                      disabled={isHydrating && !balances}
                      className="genie-btn-obsidian h-[56px] w-full text-[16.5px]"
                    >
                      <span className="genie-btn-roll-wrap">
                        <span className="genie-btn-roll-text">
                          Pay {activePriceText}
                        </span>
                      </span>
                    </button>

                    <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1.5 text-center">
                      <span className="text-[12.5px] font-medium text-[#2D4A68]">
                        Instant private payment · Zero wallet pop-ups
                      </span>
                      <button
                        type="button"
                        onClick={onOpenStackDrawer}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white/85 px-2.5 py-0.5 text-[11.5px] font-semibold text-[#0069E0] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-[#66B8FF]"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                        <span>
                          Verified on Solana
                          {liveLatencyMs !== null
                            ? ` · ${formatLatencyMs(liveLatencyMs)}`
                            : " · <1s"}
                        </span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
