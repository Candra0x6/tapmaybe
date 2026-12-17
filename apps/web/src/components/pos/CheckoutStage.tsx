"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  formatMicroUsd,
  formatStockAmount,
  type BalancesDTO,
  type MenuItemDTO,
  type MerchantOrderDTO,
  type ReceiptDTO,
  type SessionInfoDTO,
  type StockSymbol,
} from "@tapmaybe/shared";
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import type {
  PosErrorState,
  PosStage,
  RevealBranch,
} from "@/hooks/usePosMachine";

export interface CheckoutStageProps {
  selectedItem: MenuItemDTO;
  activeMerchantOrder?: MerchantOrderDTO | null;
  selectedMerchantOrder?: MerchantOrderDTO | null;
  session: SessionInfoDTO | null;
  balances: BalancesDTO | null;
  stage: PosStage;
  revealBranch: RevealBranch | null;
  activeReceipt: ReceiptDTO | null;
  errorState: PosErrorState | null;
  isHydrating: boolean;
  isTopUpLoading: boolean;
  topUpToast: string | null;
  stockPulseSymbol: StockSymbol | null;
  insufficientBalance: boolean;
  isAtBalanceCap: boolean;
  isActivatingWallet: boolean;
  onTapToPay: () => void;
  onTopUp: () => void;
  onTapAgain: () => void;
  onActivateWallet: () => void;
  onSwitchToDemoCard: () => void;
  onSelectMerchantOrder?: (order: MerchantOrderDTO | null) => void;
  onOpenPortfolio?: () => void;
}

const ODOMETER_FRAMES = [
  "$5.00",
  "$0.00",
  "$4.80",
  "$0.00",
  "$3.20",
  "$0.00",
  "$5.00",
  "$1.40",
];

function getStageSurfaceStyle(
  stage: PosStage,
  revealBranch: RevealBranch | null,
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
      background:
        "linear-gradient(180deg, #F4FAFF 0%, var(--color-pastel-sky-soft, #EBF6FF) 100%)",
    };
  }
  return {
    background:
      "linear-gradient(180deg, #D9EEFF 0%, var(--color-pastel-sky, #CCE7FF) 100%)",
  };
}

function PriceOdometer({
  stage,
  revealBranch,
  itemPriceMicro,
  activeReceipt,
}: {
  stage: PosStage;
  revealBranch: RevealBranch | null;
  itemPriceMicro: number;
  activeReceipt: ReceiptDTO | null;
}) {
  const [frameIdx, setFrameIdx] = useState(0);

  useEffect(() => {
    if (stage !== "tapping") return;
    const id = setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % ODOMETER_FRAMES.length);
    }, 70);
    return () => clearInterval(id);
  }, [stage]);

  const itemFormatted = formatMicroUsd(itemPriceMicro);

  if (stage === "tapping") {
    return (
      <div className="flex items-center justify-center gap-2.5">
        <span
          className="inline-block text-[40px] leading-none font-medium tracking-[-0.03em] text-[#0A0D12] tabular-nums sm:text-[44px]"
          style={{
            fontFamily: "var(--font-display, var(--font-dm-sans), sans-serif)",
          }}
        >
          {ODOMETER_FRAMES[frameIdx] ?? itemFormatted}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-[#0069E0]">
          <Sparkles className="h-3 w-3 animate-spin text-[#0099FF]" />
          VRF Rolling
        </span>
      </div>
    );
  }

  if (stage === "revealing" && activeReceipt && revealBranch === "free_rebate") {
    return (
      <div className="flex items-center justify-center gap-3">
        <span
          className="text-[22px] leading-none font-medium text-[#535862] line-through decoration-[#065F46]/55 decoration-2 tabular-nums"
          style={{
            fontFamily: "var(--font-display, var(--font-dm-sans), sans-serif)",
          }}
        >
          {formatMicroUsd(activeReceipt.accounting.itemPriceUsdcMicro)}
        </span>
        <span
          className="text-[44px] leading-none font-medium tracking-[-0.03em] text-[#065F46] tabular-nums sm:text-[48px]"
          style={{
            fontFamily: "var(--font-display, var(--font-dm-sans), sans-serif)",
          }}
        >
          $0.00
        </span>
        <span className="rounded-full bg-[#065F46] px-2.5 py-1 text-[11px] font-semibold text-white">
          100% FREE
        </span>
      </div>
    );
  }

  if (
    stage === "revealing" &&
    activeReceipt &&
    revealBranch === "stock_bonus" &&
    activeReceipt.stockReward
  ) {
    return (
      <div className="flex items-center justify-center gap-2.5">
        <span
          className="text-[40px] leading-none font-medium tracking-[-0.03em] text-[#0A0D12] tabular-nums sm:text-[44px]"
          style={{
            fontFamily: "var(--font-display, var(--font-dm-sans), sans-serif)",
          }}
        >
          {formatMicroUsd(activeReceipt.accounting.buyerPaidUsdcMicro)}
        </span>
        <span className="rounded-full bg-[#5B21B6] px-2.5 py-1 text-[11.5px] font-semibold text-white tabular-nums">
          +{formatMicroUsd(activeReceipt.stockReward.usdValueMicro)}{" "}
          {activeReceipt.stockReward.symbol}
        </span>
      </div>
    );
  }

  if (stage === "revealing" && activeReceipt && revealBranch === "normal_paid") {
    return (
      <div className="flex items-center justify-center gap-2.5">
        <span
          className="text-[40px] leading-none font-medium tracking-[-0.03em] text-[#0A0D12] tabular-nums sm:text-[44px]"
          style={{
            fontFamily: "var(--font-display, var(--font-dm-sans), sans-serif)",
          }}
        >
          {formatMicroUsd(activeReceipt.accounting.buyerPaidUsdcMicro)}
        </span>
        <span className="rounded-full bg-[#0069E0] px-2.5 py-1 text-[11px] font-semibold text-white">
          PAID PRIVATELY
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-baseline justify-center gap-1.5">
      <span
        className="text-[40px] leading-none font-medium tracking-[-0.03em] text-[#0A0D12] tabular-nums sm:text-[44px]"
        style={{
          fontFamily: "var(--font-display, var(--font-dm-sans), sans-serif)",
        }}
      >
        {itemFormatted}
      </span>
      <span className="text-[13px] font-medium text-[#2D4A68]">tUSDC</span>
    </div>
  );
}

export function CheckoutStage({
  selectedItem,
  activeMerchantOrder = null,
  selectedMerchantOrder = null,
  session,
  balances,
  stage,
  revealBranch,
  activeReceipt,
  errorState,
  isHydrating,
  isTopUpLoading,
  topUpToast,
  stockPulseSymbol,
  insufficientBalance,
  isAtBalanceCap,
  isActivatingWallet,
  onTapToPay,
  onTopUp,
  onTapAgain,
  onActivateWallet,
  onSwitchToDemoCard,
  onSelectMerchantOrder,
  onOpenPortfolio,
}: CheckoutStageProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 30, gy: 20 });

  const isPayingMerchantOrder = Boolean(
    selectedMerchantOrder && selectedMerchantOrder.status === "pending",
  );
  const activePriceMicro = isPayingMerchantOrder
    ? selectedMerchantOrder!.amountMicroUsdc
    : selectedItem.priceUsdcMicro;
  const itemTitle = isPayingMerchantOrder
    ? selectedMerchantOrder!.label
    : selectedItem.name;
  const itemPriceText = formatMicroUsd(activePriceMicro);

  const showPendingOrderBanner = Boolean(
    activeMerchantOrder &&
      activeMerchantOrder.status === "pending" &&
      selectedMerchantOrder?.orderId !== activeMerchantOrder.orderId,
  );

  const usdcDisplay = balances
    ? formatMicroUsd(balances.usdcMicro)
    : isHydrating
      ? "$25.00"
      : "$0.00";

  const nvdaxHolding = balances?.holdings.nvdax ?? null;
  const netxHolding = balances?.holdings.netx ?? null;

  const isTapping = stage === "tapping";
  const needsActivation = Boolean(session?.needsWalletActivation);
  const isDemoMode = !session || session.mode === "demo";

  const handleCardMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (isTapping) return;
    const node = cardRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - py) * 9,
      ry: (px - 0.5) * 9,
      gx: Math.round(px * 100),
      gy: Math.round(py * 100),
    });
  };

  const handleCardMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 30, gy: 20 });
  };

  const handleCardClick = () => {
    if (isTapping || isActivatingWallet) return;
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
    ? "translateY(8px) rotateX(-14deg) scale(0.965)"
    : `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`;

  return (
    <section
      aria-label="Shielded Checkout Stage"
      className="relative flex h-full flex-col items-center justify-between gap-4 overflow-hidden rounded-[32px] p-4 transition-colors duration-[450ms] sm:p-6 lg:p-7"
      style={getStageSurfaceStyle(stage, revealBranch)}
    >
      {/* Inline scoped keyframes for 3D stock card flip, checkmark stroke draw & contactless ripples */}
      <style>{`
        @keyframes tapmaybeStockFlip {
          0% { transform: perspective(900px) rotateY(-165deg) scale(0.88); opacity: 0; }
          60% { transform: perspective(900px) rotateY(8deg) scale(1.015); opacity: 1; }
          100% { transform: perspective(900px) rotateY(0deg) scale(1); opacity: 1; }
        }
        @keyframes tapmaybeCheckDraw {
          0% { stroke-dashoffset: 38; }
          100% { stroke-dashoffset: 0; }
        }
        @keyframes tapmaybePopIn {
          0% { transform: translateY(8px) scale(0.95); opacity: 0; }
          100% { transform: translateY(0) scale(1); opacity: 1; }
        }
        @keyframes tapmaybeRipple {
          0% { transform: scale(0.92); opacity: 0.55; }
          100% { transform: scale(1.22); opacity: 0; }
        }
        .tapmaybe-stock-flip {
          animation: tapmaybeStockFlip 560ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .tapmaybe-check-path {
          stroke-dasharray: 38;
          stroke-dashoffset: 38;
          animation: tapmaybeCheckDraw 420ms cubic-bezier(0.16, 1, 0.3, 1) 80ms forwards;
        }
        .tapmaybe-pop-in {
          animation: tapmaybePopIn 360ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .tapmaybe-ripple {
          animation: tapmaybeRipple 720ms cubic-bezier(0.16, 1, 0.3, 1) infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .tapmaybe-stock-flip,
          .tapmaybe-pop-in,
          .tapmaybe-ripple {
            animation: none !important;
            transform: none !important;
            opacity: 1 !important;
          }
          .tapmaybe-check-path {
            animation: none !important;
            stroke-dashoffset: 0 !important;
          }
        }
      `}</style>

      {/* Top Layer: Live Merchant Bill Banner (if pending) + Selected Order Capsule + Price Odometer */}
      <div className="flex w-full flex-col items-center gap-2">
        {showPendingOrderBanner && activeMerchantOrder && onSelectMerchantOrder ? (
          <button
            type="button"
            disabled={isTapping}
            onClick={() => onSelectMerchantOrder(activeMerchantOrder)}
            className="inline-flex max-w-full cursor-pointer items-center gap-2 rounded-full bg-[#181D27] px-3.5 py-1.5 text-[12px] font-semibold text-white transition-transform duration-200 hover:-translate-y-[1px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] disabled:opacity-60"
            style={{
              boxShadow: "0 6px 16px -4px rgba(10, 13, 18, 0.24)",
            }}
          >
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#479DFF] opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#479DFF]" />
            </span>
            <span className="truncate">
              Live Merchant Bill: {activeMerchantOrder.amountFormatted} · Click
              to Pay
            </span>
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#80BBFF]" />
          </button>
        ) : null}

        <div
          className="inline-flex max-w-full flex-wrap items-center justify-center gap-2 rounded-full bg-white/95 px-4 py-1.5 text-[13px]"
          style={{
            boxShadow: "0 2px 10px -4px rgba(4, 69, 144, 0.12)",
          }}
        >
          {isPayingMerchantOrder ? (
            <span className="rounded-full bg-[#F0F8FF] px-2 py-0.5 text-[10.5px] font-semibold text-[#0069E0]">
              Merchant Bill
            </span>
          ) : null}
          <span className="font-semibold text-[#0A0D12]">{itemTitle}</span>
          <span className="text-[#CED1D4]" aria-hidden="true">
            ·
          </span>
          <span
            className="font-semibold text-[#0069E0] tabular-nums"
            style={{
              fontFamily: "var(--font-mono, var(--font-geist-mono), monospace)",
            }}
          >
            {itemPriceText}
          </span>
          <span className="text-[#CED1D4]" aria-hidden="true">
            ·
          </span>
          <span className="font-medium text-[#535862]">
            {needsActivation ? "1-Time Wallet Activation" : "No Wallet Pop-up"}
          </span>
          {isPayingMerchantOrder && onSelectMerchantOrder ? (
            <button
              type="button"
              disabled={isTapping}
              onClick={() => onSelectMerchantOrder(null)}
              aria-label="Cancel merchant bill and return to cafe menu"
              title="Back to cafe menu"
              className="ml-0.5 inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-[#F6F7F8] text-[#535862] hover:bg-[#EEF0F1] hover:text-[#0A0D12]"
            >
              <X className="h-3 w-3" />
            </button>
          ) : null}
        </div>

        <PriceOdometer
          stage={stage}
          revealBranch={revealBranch}
          itemPriceMicro={activePriceMicro}
          activeReceipt={activeReceipt}
        />
      </div>

      {/* Center Focal Object: Glossy 3D Blue Virtual Card */}
      <div
        className="relative flex w-full max-w-[420px] items-center justify-center"
        style={{ perspective: "1000px" }}
      >
        {/* Contactless ripples while tapping */}
        {isTapping ? (
          <>
            <span
              aria-hidden="true"
              className="tapmaybe-ripple pointer-events-none absolute inset-0 rounded-[26px] border-2 border-white/70"
            />
            <span
              aria-hidden="true"
              className="tapmaybe-ripple pointer-events-none absolute inset-0 rounded-[26px] border-2 border-white/50"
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
            insufficientBalance
              ? `Balance too low. Activate to top up test USDC.`
              : `Tap Virtual Card to pay ${itemPriceText} for ${itemTitle}`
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
          className="relative flex min-h-[208px] w-full cursor-pointer flex-col justify-between overflow-hidden rounded-[24px] p-4 text-white transition-transform duration-300 select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#66B8FF] sm:min-h-[222px] sm:p-5"
          style={{
            background:
              "var(--grad-card-3d-blue, linear-gradient(180deg, #479DFF 11.43%, #0069E0 78.2%))",
            border: "1px solid var(--color-accent-blue, #0069E0)",
            boxShadow:
              "var(--shadow-card-3d-inset, inset 0 4px 2px 0 #80BBFF, 0 18px 32px -8px rgba(0, 105, 224, 0.28))",
            transform: cardTransform,
            transformStyle: "preserve-3d",
            transitionTimingFunction: "cubic-bezier(0.19, 1, 0.22, 1)",
          }}
        >
          {/* Subtle top-left specular highlight sheen */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[24px]"
            style={{
              background: `radial-gradient(60% 55% at ${tilt.gx}% ${tilt.gy}%, rgba(255, 255, 255, 0.22) 0%, rgba(255, 255, 255, 0) 70%)`,
            }}
          />

          {/* Top Row: Shielded Status Badge + 1-Click Top Up Button */}
          <div className="relative z-10 flex items-center justify-between gap-2">
            <span
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold whitespace-nowrap text-white sm:text-[11px]"
              style={{
                backgroundColor: "rgba(255, 255, 255, 0.18)",
                border: "1px solid rgba(255, 255, 255, 0.28)",
              }}
            >
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{
                  backgroundColor: needsActivation ? "#FFF2BE" : "#A8ECC7",
                }}
              />
              {needsActivation
                ? "Activation Required"
                : "Shielded Checkout Ready"}
            </span>

            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onTopUp();
              }}
              disabled={isTopUpLoading || isAtBalanceCap}
              title={
                isAtBalanceCap
                  ? "Maximum test balance ($250.00 tUSDC) reached"
                  : "Add +$25.00 free Solana Devnet tUSDC instantly"
              }
              className={`relative z-20 inline-flex min-h-[30px] shrink-0 cursor-pointer items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[10.5px] font-semibold whitespace-nowrap text-[#0A0D12] transition-transform duration-200 hover:scale-[1.03] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-65 sm:min-h-[32px] sm:px-3 sm:text-[11.5px] ${
                insufficientBalance ? "animate-pulse ring-4 ring-[#FFF2BE]/80" : ""
              }`}
              style={{
                boxShadow: "0 2px 10px rgba(0, 42, 102, 0.2)",
              }}
            >
              {isTopUpLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0069E0]" />
              ) : topUpToast ? (
                <Check className="h-3.5 w-3.5 text-[#065F46]" />
              ) : null}
              <span>
                {isAtBalanceCap
                  ? "Cap Reached"
                  : topUpToast
                    ? topUpToast
                    : "+ Top Up Test USDC"}
              </span>
            </button>
          </div>

          {/* Middle Row: Live Cardholder Balance + Contactless NFC Waves */}
          <div className="relative z-10 my-3 flex items-end justify-between gap-3">
            <div>
              <p className="text-[10.5px] font-medium tracking-[0.07em] text-[#CCE7FF] uppercase">
                {isDemoMode
                  ? "JUDGE DEMO CARD · DEVNET"
                  : "CONNECTED WALLET · DEVNET"}
              </p>
              <div className="mt-1 flex items-baseline gap-2">
                <span
                  className="text-[34px] leading-none font-medium tracking-[-0.02em] text-white tabular-nums sm:text-[38px]"
                  style={{
                    fontFamily:
                      "var(--font-display, var(--font-dm-sans), sans-serif)",
                  }}
                >
                  {usdcDisplay}
                </span>
                <span className="text-[13.5px] font-medium text-[#CCE7FF]">
                  tUSDC
                </span>
              </div>
            </div>

            {/* Contactless NFC wave icon */}
            <div
              aria-hidden="true"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/12"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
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

          {/* Bottom Row: Live Tokenized Stock Holdings Strip + Portfolio & L1 Withdraw + EMV Chip */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {/* NVDAx Holding Pill — opens Portfolio & L1 Withdraw modal */}
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onOpenPortfolio?.();
                }}
                title={
                  nvdaxHolding
                    ? `NVIDIA Corp. (${formatStockAmount(nvdaxHolding.amountRaw, "NVDAx")}) — Open Portfolio & L1 Withdraw`
                    : "NVIDIA Corp. tokenized stock bonus — Open Portfolio & L1 Withdraw"
                }
                className="relative z-20 inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all duration-200 hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:text-[11.5px]"
                style={{
                  backgroundColor:
                    stockPulseSymbol === "NVDAx"
                      ? "rgba(241, 230, 255, 0.34)"
                      : "rgba(10, 13, 18, 0.24)",
                  border:
                    stockPulseSymbol === "NVDAx"
                      ? "1px solid #F1E6FF"
                      : "1px solid rgba(255, 255, 255, 0.24)",
                }}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#76B900]" />
                <span className="text-white">NVDAx</span>
                <span
                  className="text-[#E1F1FF] tabular-nums"
                  style={{
                    fontFamily:
                      "var(--font-mono, var(--font-geist-mono), monospace)",
                  }}
                >
                  {formatMicroUsd(nvdaxHolding?.usdValueMicro ?? 0)}
                </span>
              </button>

              {/* NETx Holding Pill — opens Portfolio & L1 Withdraw modal */}
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onOpenPortfolio?.();
                }}
                title={
                  netxHolding
                    ? `Cloudflare, Inc. (${formatStockAmount(netxHolding.amountRaw, "NETx")}) — Open Portfolio & L1 Withdraw`
                    : "Cloudflare, Inc. tokenized stock bonus — Open Portfolio & L1 Withdraw"
                }
                className="relative z-20 inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all duration-200 hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:text-[11.5px]"
                style={{
                  backgroundColor:
                    stockPulseSymbol === "NETx"
                      ? "rgba(241, 230, 255, 0.34)"
                      : "rgba(10, 13, 18, 0.24)",
                  border:
                    stockPulseSymbol === "NETx"
                      ? "1px solid #F1E6FF"
                      : "1px solid rgba(255, 255, 255, 0.24)",
                }}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#F6821F]" />
                <span className="text-white">NETx</span>
                <span
                  className="text-[#E1F1FF] tabular-nums"
                  style={{
                    fontFamily:
                      "var(--font-mono, var(--font-geist-mono), monospace)",
                  }}
                >
                  {formatMicroUsd(netxHolding?.usdValueMicro ?? 0)}
                </span>
              </button>

              {/* Sleek Assets & L1 Withdraw Pill */}
              {onOpenPortfolio ? (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onOpenPortfolio();
                  }}
                  className="relative z-20 inline-flex cursor-pointer items-center gap-1 rounded-full bg-white/18 px-2.5 py-1 text-[10.5px] font-semibold text-white transition-all duration-200 hover:bg-white/28 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:text-[11px]"
                  style={{
                    border: "1px solid rgba(255, 255, 255, 0.32)",
                  }}
                >
                  <span>Assets &amp; L1 Withdraw</span>
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            {/* Minimalist metallic card chip */}
            <svg
              width="30"
              height="22"
              viewBox="0 0 32 24"
              fill="none"
              aria-hidden="true"
              className="hidden shrink-0 opacity-90 sm:block"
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

      {/* Bottom Dynamic Stage: Ready CTA / Processing / 3 VRF Outcome Reveals */}
      <div className="flex min-h-[146px] w-full max-w-[420px] flex-col items-center justify-center gap-2.5">
        {/* STATE: TAPPING */}
        {stage === "tapping" ? (
          <div
            className="tapmaybe-pop-in flex w-full items-center gap-3 rounded-[24px] bg-white px-5 py-4"
            style={{
              boxShadow:
                "var(--shadow-float-blue, 0 14px 20px 4px rgba(4, 69, 144, 0.08))",
            }}
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F0F8FF]">
              <Loader2 className="h-5 w-5 animate-spin text-[#0099FF]" />
            </div>
            <div className="min-w-0">
              <p className="text-[14px] font-semibold text-[#0A0D12]">
                Shielded Tap Executing...
              </p>
              <p className="text-[12px] font-medium text-[#535862]">
                Intel TDX PER payment + Free Ephemeral VRF draw
              </p>
            </div>
          </div>
        ) : null}

        {/* STATE: REVEAL BRANCH A — 100% FREE REBATE */}
        {stage === "revealing" &&
        activeReceipt &&
        revealBranch === "free_rebate" ? (
          <div className="flex w-full flex-col items-center gap-2.5">
            <div
              className="tapmaybe-pop-in stage-free-glow w-full rounded-[24px] bg-white p-4 text-center"
              style={{
                boxShadow:
                  "0 0 0 4px rgba(16, 185, 129, 0.22), var(--shadow-float-blue, 0 14px 20px 4px rgba(4, 69, 144, 0.08))",
              }}
            >
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#D3F6E3] px-3 py-0.5 text-[11px] font-semibold text-[#065F46]">
                <Sparkles className="h-3 w-3" />
                INSTANT REBATE WON · VRF ROLL #{activeReceipt.vrf.roll}
              </div>
              <p className="mt-2 text-[15px] font-semibold tracking-[-0.01em] text-[#0A0D12]">
                100% FREE — COVERED BY MERCHANT POOL!
              </p>
              <p className="mt-0.5 text-[12px] font-medium text-[#535862]">
                Merchant received{" "}
                {formatMicroUsd(activeReceipt.accounting.itemPriceUsdcMicro)} in
                full · Your balance stayed untouched
              </p>
            </div>
            <button
              type="button"
              onClick={onTapAgain}
              className="inline-flex h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-[32px] px-6 text-[14.5px] font-semibold text-white transition-all duration-200 hover:-translate-y-[1px] hover:bg-[#232A38] active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
              style={{
                backgroundColor: "var(--color-ink-cta, #181D27)",
                boxShadow:
                  "var(--shadow-btn-primary, 0 1px 2px 0 rgba(10, 13, 18, 0.8), 0 0 0 1px #0A0D12)",
              }}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Order Again / Tap Again
            </button>
            <p className="text-[11.5px] font-medium text-[#065F46]/80">
              or tap any menu item to start a new order
            </p>
          </div>
        ) : null}

        {/* STATE: REVEAL BRANCH B — 3D METALLIC STOCK BONUS CARD */}
        {stage === "revealing" &&
        activeReceipt &&
        revealBranch === "stock_bonus" &&
        activeReceipt.stockReward ? (
          <div className="flex w-full flex-col items-center gap-2.5">
            <div
              key={activeReceipt.id}
              className="genie-card-stock tapmaybe-stock-flip relative w-full overflow-hidden rounded-[22px] p-4 text-white"
              style={{
                background:
                  "var(--grad-card-stock-foil, linear-gradient(135deg, #181D27 0%, #2D2654 48%, #0069E0 100%))",
                border: "1px solid rgba(187, 128, 255, 0.45)",
                boxShadow: "0 16px 28px -8px rgba(45, 38, 84, 0.32)",
              }}
            >
              {/* Diagonal holographic shimmer */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    "linear-gradient(115deg, rgba(255,255,255,0) 20%, rgba(187,128,255,0.22) 50%, rgba(255,255,255,0) 80%)",
                }}
              />
              <div className="relative z-10 flex items-center gap-3.5">
                {/* Metallic Ticker Emblem */}
                <div
                  className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-[14px] border border-white/25 bg-white/12"
                  style={{
                    boxShadow: "inset 0 1px 1px rgba(255,255,255,0.35)",
                  }}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{
                      backgroundColor:
                        activeReceipt.stockReward.symbol === "NVDAx"
                          ? "#76B900"
                          : "#F6821F",
                    }}
                  />
                  <span
                    className="mt-0.5 text-[11px] font-semibold tracking-tight text-white"
                    style={{
                      fontFamily:
                        "var(--font-mono, var(--font-geist-mono), monospace)",
                    }}
                  >
                    {activeReceipt.stockReward.symbol}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-[#E4CCFF]">
                      {activeReceipt.stockReward.companyName}
                    </span>
                    <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold text-white">
                      VRF #{activeReceipt.vrf.roll}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[15px] font-semibold tracking-[-0.01em] text-white">
                    +{formatMicroUsd(activeReceipt.stockReward.usdValueMicro)}{" "}
                    {activeReceipt.stockReward.symbol} BONUS ADDED!
                  </p>
                  <p className="mt-0.5 text-[11.5px] font-medium text-[#CCE7FF]">
                    Delivered via Magic ATA · 0 SOL rent
                    {activeReceipt.stockReward.amountRaw > 0
                      ? ` (${formatStockAmount(activeReceipt.stockReward.amountRaw, activeReceipt.stockReward.symbol)})`
                      : ""}
                  </p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onTapAgain}
              className="inline-flex h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-[32px] px-6 text-[14.5px] font-semibold text-white transition-all duration-200 hover:-translate-y-[1px] hover:bg-[#232A38] active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
              style={{
                backgroundColor: "var(--color-ink-cta, #181D27)",
                boxShadow:
                  "var(--shadow-btn-primary, 0 1px 2px 0 rgba(10, 13, 18, 0.8), 0 0 0 1px #0A0D12)",
              }}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Order Again / Tap Again
            </button>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {onOpenPortfolio ? (
                <button
                  type="button"
                  onClick={onOpenPortfolio}
                  className="inline-flex cursor-pointer items-center gap-1 text-[11.5px] font-semibold text-[#5B21B6] underline-offset-4 hover:underline"
                >
                  <span>Withdraw {activeReceipt.stockReward.symbol} to L1 Wallet</span>
                  <ArrowUpRight className="h-3 w-3" />
                </button>
              ) : (
                <p className="text-[11.5px] font-medium text-[#5B21B6]/80">
                  or tap any menu item to start a new order
                </p>
              )}
            </div>
          </div>
        ) : null}

        {/* STATE: REVEAL BRANCH C — NORMAL SHIELDED PAID */}
        {stage === "revealing" &&
        activeReceipt &&
        revealBranch === "normal_paid" ? (
          <div className="flex w-full flex-col items-center gap-2.5">
            <div
              className="tapmaybe-pop-in flex w-full items-center gap-3.5 rounded-[24px] bg-white p-4"
              style={{
                boxShadow:
                  "var(--shadow-float-blue, 0 14px 20px 4px rgba(4, 69, 144, 0.08))",
              }}
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#EBF6FF]">
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M5.5 12.5L9.8 16.8L18.5 7.8"
                    stroke="#0069E0"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="tapmaybe-check-path"
                  />
                </svg>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[15.5px] font-semibold tracking-[-0.01em] text-[#0A0D12]">
                  Paid Privately ·{" "}
                  {formatMicroUsd(activeReceipt.accounting.buyerPaidUsdcMicro)}
                </p>
                <div className="mt-1 inline-flex items-center rounded-full bg-[#F1E6FF] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#6D28D9] tabular-nums">
                  {formatMicroUsd(
                    activeReceipt.accounting.promoToPoolUsdcMicro,
                    { showPlus: true },
                  )}{" "}
                  added to Merchant Reward Pool
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onTapAgain}
              className="inline-flex h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-[32px] px-6 text-[14.5px] font-semibold text-white transition-all duration-200 hover:-translate-y-[1px] hover:bg-[#232A38] active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
              style={{
                backgroundColor: "var(--color-ink-cta, #181D27)",
                boxShadow:
                  "var(--shadow-btn-primary, 0 1px 2px 0 rgba(10, 13, 18, 0.8), 0 0 0 1px #0A0D12)",
              }}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Order Again / Tap Again
            </button>
            <p className="text-[11.5px] font-medium text-[#2D4A68]">
              or tap any menu item to start a new order
            </p>
          </div>
        ) : null}

        {/* STATE: ERROR */}
        {stage === "error" && errorState ? (
          <div className="flex w-full flex-col items-center gap-2.5">
            <div className="flex w-full items-start gap-3 rounded-[22px] bg-white p-4">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#F26110]" />
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold text-[#0A0D12]">
                  Checkout paused
                </p>
                <p className="mt-0.5 text-[12px] font-medium text-[#535862]">
                  {errorState.message}
                </p>
              </div>
            </div>
            {errorState.code === "INSUFFICIENT_BALANCE" ? (
              <button
                type="button"
                onClick={onTopUp}
                disabled={isTopUpLoading}
                className="inline-flex h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-[32px] px-6 text-[15px] font-semibold text-white transition-all duration-200 hover:bg-[#232A38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] disabled:opacity-65"
                style={{
                  backgroundColor: "var(--color-ink-cta, #181D27)",
                  boxShadow:
                    "var(--shadow-btn-primary, 0 1px 2px 0 rgba(10, 13, 18, 0.8), 0 0 0 1px #0A0D12)",
                }}
              >
                <Plus className="h-4 w-4" />
                Top Up Test USDC (+$25.00)
              </button>
            ) : (
              <button
                type="button"
                onClick={onTapToPay}
                className="inline-flex h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-[32px] px-6 text-[15px] font-semibold text-white transition-all duration-200 hover:bg-[#232A38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
                style={{
                  backgroundColor: "var(--color-ink-cta, #181D27)",
                  boxShadow:
                    "var(--shadow-btn-primary, 0 1px 2px 0 rgba(10, 13, 18, 0.8), 0 0 0 1px #0A0D12)",
                }}
              >
                <RefreshCw className="h-4 w-4" />
                Retry Tap — Pay {itemPriceText}
              </button>
            )}
          </div>
        ) : null}

        {/* STATE: READY (Default) */}
        {stage === "ready" ? (
          needsActivation ? (
            <div className="flex w-full flex-col items-center gap-2.5">
              <div className="w-full rounded-[20px] bg-white/95 px-4 py-3 text-center">
                <p className="text-[13px] font-semibold text-[#0A0D12]">
                  Activate Shielded Checkout (One-Time)
                </p>
                <p className="mt-0.5 text-[12px] font-medium text-[#535862]">
                  Sign once to enable instant popup-free taps on your wallet, or
                  use the pre-funded Judge Demo Card.
                </p>
              </div>
              <button
                type="button"
                onClick={onActivateWallet}
                disabled={isActivatingWallet}
                className="inline-flex h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-[32px] px-6 text-[15px] font-semibold text-white transition-all duration-200 hover:-translate-y-[1px] hover:bg-[#232A38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] disabled:opacity-70"
                style={{
                  backgroundColor: "var(--color-ink-cta, #181D27)",
                  boxShadow:
                    "var(--shadow-btn-primary, 0 1px 2px 0 rgba(10, 13, 18, 0.8), 0 0 0 1px #0A0D12)",
                }}
              >
                {isActivatingWallet ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                {isActivatingWallet
                  ? "Activating Shielded Session..."
                  : "Activate Shielded Checkout"}
              </button>
              <button
                type="button"
                onClick={onSwitchToDemoCard}
                className="cursor-pointer text-[12.5px] font-semibold text-[#0069E0] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
              >
                Switch back to Judge Demo Card
              </button>
            </div>
          ) : insufficientBalance ? (
            <div className="flex w-full flex-col items-center gap-2.5">
              <p className="text-center text-[12.5px] font-medium text-[#2D4A68]">
                Card balance is below {itemPriceText}. Refill free Devnet tUSDC
                in 1 click.
              </p>
              <button
                type="button"
                onClick={onTopUp}
                disabled={isTopUpLoading}
                className="inline-flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[32px] px-6 text-[15.5px] font-semibold text-white transition-all duration-200 hover:-translate-y-[1px] hover:bg-[#232A38] active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] disabled:opacity-65"
                style={{
                  backgroundColor: "var(--color-ink-cta, #181D27)",
                  boxShadow:
                    "var(--shadow-btn-primary, 0 1px 2px 0 rgba(10, 13, 18, 0.8), 0 0 0 1px #0A0D12)",
                }}
              >
                {isTopUpLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Top Up Test USDC (+$25.00)
              </button>
            </div>
          ) : (
            <div className="flex w-full flex-col items-center gap-2.5">
              <p className="text-center text-[12.5px] font-medium text-[#2D4A68]">
                Private Payment + Instant On-Chain VRF Draw (&lt;1s)
              </p>
              <button
                type="button"
                onClick={onTapToPay}
                disabled={isHydrating && !balances}
                className="inline-flex h-[52px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-[32px] px-6 text-[15.5px] font-semibold text-white transition-all duration-200 hover:-translate-y-[1px] hover:bg-[#232A38] active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] disabled:cursor-wait disabled:opacity-75"
                style={{
                  backgroundColor: "var(--color-ink-cta, #181D27)",
                  boxShadow:
                    "var(--shadow-btn-primary, 0 1px 2px 0 rgba(10, 13, 18, 0.8), 0 0 0 1px #0A0D12)",
                }}
              >
                <Sparkles className="h-4 w-4 text-[#80BBFF]" aria-hidden="true" />
                <span>Tap Virtual Card — Pay {itemPriceText}</span>
              </button>
              <p className="text-[11.5px] font-medium text-[#2D4A68]/80">
                Click the card or button · zero wallet pop-ups
              </p>
            </div>
          )
        ) : null}
      </div>
    </section>
  );
}
