"use client";

import {
  DEFAULT_SHOP_NAME,
  VRF_ODDS,
  computeEstimatedFreeCoffeesCovered,
  formatMicroUsd,
  type EconomicsConfigDTO,
  type MenuItemDTO,
  type MenuItemSlug,
  type RewardPoolDTO,
} from "@tapmaybe/shared";
import type { PoolDeltaBanner } from "@/hooks/usePosMachine";
import { MenuIconBadge } from "./MenuIconBadge";

export interface MenuColumnProps {
  shopName?: string;
  menu: readonly MenuItemDTO[];
  selectedSlug: MenuItemSlug;
  hasSelectedMerchantOrder?: boolean;
  disabled: boolean;
  pool: RewardPoolDTO | null;
  economics?: EconomicsConfigDTO | null;
  poolDeltaBanner: PoolDeltaBanner | null;
  isHydrating: boolean;
  onSelectItem: (slug: MenuItemSlug) => void;
}

export interface RewardPoolCardProps {
  pool: RewardPoolDTO | null;
  economics?: EconomicsConfigDTO | null;
  poolDeltaBanner: PoolDeltaBanner | null;
  isHydrating: boolean;
  className?: string;
}

export function RewardPoolCard({
  pool,
  economics,
  poolDeltaBanner,
  isHydrating,
  className = "",
}: RewardPoolCardProps) {
  const freePct = economics?.freeOddsPct ?? pool?.odds.freePct ?? VRF_ODDS.freePct;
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

  const estimatedRunway = pool
    ? (pool.estimatedFreeCoffeesCovered ??
      computeEstimatedFreeCoffeesCovered(pool.balanceUsdcMicro))
    : 100;

  const isPositiveDelta =
    poolDeltaBanner !== null && poolDeltaBanner.amountMicro > 0;

  const isCafePreset = economics?.preset === "cafe";

  return (
    <section
      aria-label="Merchant Reward Pool"
      className={`flex flex-col justify-start gap-4 rounded-[32px] p-5 transition-all duration-300 ${className}`}
      style={{
        backgroundColor: "var(--color-pastel-lilac, #F1E6FF)",
        boxShadow: poolDeltaBanner
          ? "0 0 0 3px rgba(149, 82, 224, 0.24)"
          : "none",
      }}
    >
      {/* Top label row */}
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M8 1L9.65 6.35L15 8L9.65 9.65L8 15L6.35 9.65L1 8L6.35 6.35L8 1Z"
                fill="#9552E0"
              />
            </svg>
            <h2 className="text-[13px] font-semibold tracking-[-0.01em] text-[#5B21B6]">
              Merchant Reward Pool
            </h2>
          </div>
          <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#6D28D9]">
            {promoPctLabel} Promo
          </span>
        </div>

        {/* Live Pool Balance */}
        <div className="mt-3 flex flex-wrap items-baseline gap-2">
          <span
            className="text-[32px] leading-[1.08] font-medium tracking-[-0.02em] text-[#0A0D12] tabular-nums"
            style={{
              fontFamily:
                "var(--font-display, var(--font-dm-sans), sans-serif)",
            }}
          >
            {poolBalanceFormatted}
          </span>
          <span className="text-[13px] font-medium text-[#6B7280]">tUSDC</span>

          {poolDeltaBanner ? (
            <span
              key={poolDeltaBanner.key}
              className="ml-auto inline-flex animate-pulse items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums"
              style={{
                backgroundColor: isPositiveDelta ? "#FFFFFF" : "#D3F6E3",
                color: isPositiveDelta ? "#6D28D9" : "#065F46",
                fontFamily:
                  "var(--font-mono, var(--font-geist-mono), monospace)",
              }}
            >
              {isPositiveDelta
                ? `${formatMicroUsd(poolDeltaBanner.amountMicro, { showPlus: true })} added`
                : `${formatMicroUsd(poolDeltaBanner.amountMicro)} rebate`}
            </span>
          ) : null}
        </div>
        <p className="mt-1 text-[11.5px] font-medium text-[#6D28D9]">
          Covers ~{estimatedRunway} free coffees
          {isCafePreset ? " · Real Cafe Economics" : ""}
        </p>
      </div>

      {/* Inset Transparency Panel */}
      <div
        className="rounded-[20px] p-3.5"
        style={{
          backgroundColor: "var(--color-pastel-lilac-soft, #F9F5FF)",
          border: "2px solid rgba(255, 255, 255, 0.9)",
        }}
      >
        <div className="flex items-center justify-between gap-2 text-[12px] font-medium text-[#535862]">
          <span>{promoPctLabel} of every sale feeds the pool</span>
          {pool && pool.stats.totalCheckouts > 0 ? (
            <span
              className="shrink-0 text-[11px] font-semibold text-[#6D28D9] tabular-nums"
              style={{
                fontFamily:
                  "var(--font-mono, var(--font-geist-mono), monospace)",
              }}
            >
              {pool.stats.totalCheckouts} draws
            </span>
          ) : null}
        </div>

        {/* Segmented VRF Odds Bar */}
        <div
          className="mt-2.5 flex h-2.5 w-full gap-[3px] overflow-hidden rounded-full bg-white p-[1px]"
          role="img"
          aria-label={`On-chain VRF odds: ${freePct}% free rebate, ${stockPct}% NVDAx or NETx stock bonus, ${normalPct}% shielded payment`}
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

        {/* 3 Transparent Odds Badges */}
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          <span
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
            style={{
              backgroundColor: "var(--color-pastel-mint, #D3F6E3)",
              color: "var(--color-outcome-free-ink, #065F46)",
            }}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
            {freePct}% Free 100%
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-[#6D28D9]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#8052FF]" />
            {stockPct}% NVDAx / NETx
          </span>
          <span
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
            style={{
              backgroundColor: "var(--color-pastel-sky-soft, #EBF6FF)",
              color: "var(--color-accent-blue, #0069E0)",
            }}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#0099FF]" />
            {normalPct}% Shielded
          </span>
        </div>

        <p className="mt-2 text-[11px] font-medium text-[#6B7280]">
          100% on-chain via MagicBlock Free Ephemeral VRF
        </p>
      </div>
    </section>
  );
}

export function MenuColumn({
  shopName = DEFAULT_SHOP_NAME,
  menu,
  selectedSlug,
  hasSelectedMerchantOrder = false,
  disabled,
  pool,
  economics,
  poolDeltaBanner,
  isHydrating,
  onSelectItem,
}: MenuColumnProps) {
  const mobileGridClass =
    menu.length > 3
      ? "mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-1 lg:gap-2.5 lg:max-h-[320px] lg:overflow-y-auto lg:pr-0.5"
      : "mt-3.5 grid grid-cols-3 gap-2 lg:grid-cols-1 lg:gap-2.5";

  return (
    <div className="flex h-full flex-col gap-4">
      {/* Cafe Counter Menu Card */}
      <section
        aria-label="Coffee Menu"
        className="rounded-[28px] bg-white p-4 sm:rounded-[32px] sm:p-5"
        style={{
          boxShadow:
            "var(--shadow-nav, 0 1px 1px #F4F5F6, 0 8px 24px -8px rgba(4, 69, 144, 0.06))",
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[10.5px] font-semibold tracking-[0.05em] text-[#6B7280] uppercase">
              {shopName} · 1-CLICK POS
            </p>
            <h1
              className="mt-0.5 text-[20px] leading-[1.2] font-medium tracking-[-0.02em] text-[#0A0D12]"
              style={{
                fontFamily:
                  "var(--font-display, var(--font-dm-sans), sans-serif)",
              }}
            >
              Order Menu
            </h1>
          </div>
          <span
            className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold"
            style={{
              backgroundColor: "var(--color-pastel-sky-ice, #F0F8FF)",
              color: "var(--color-accent-blue, #0069E0)",
            }}
          >
            1-Tap Pay
          </span>
        </div>

        {/* Dynamic Menu Cards synced with Merchant POS */}
        <div
          className={mobileGridClass}
          role="radiogroup"
          aria-label="Select cafe item"
        >
          {menu.map((item) => {
            const isSelected =
              !hasSelectedMerchantOrder && item.slug === selectedSlug;
            const priceText = formatMicroUsd(item.priceUsdcMicro);

            return (
              <button
                key={item.slug}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={disabled}
                onClick={() => onSelectItem(item.slug)}
                className="group relative flex min-h-[76px] cursor-pointer flex-col items-start justify-between gap-2 rounded-[20px] p-2.5 text-left transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] disabled:cursor-not-allowed disabled:opacity-70 lg:min-h-[66px] lg:flex-row lg:items-center lg:gap-2.5 lg:px-3 lg:py-2.5"
                style={{
                  backgroundColor: isSelected
                    ? "var(--color-pastel-sky-ice, #F0F8FF)"
                    : "var(--color-surface-card, #F9FAFB)",
                  border: isSelected
                    ? "2px solid var(--color-accent-sky, #0099FF)"
                    : "2px solid transparent",
                  boxShadow: isSelected
                    ? "0 6px 16px -6px rgba(0, 105, 224, 0.16)"
                    : "none",
                }}
              >
                <div className="flex w-full items-center justify-between gap-2 lg:w-auto lg:justify-start">
                  <MenuIconBadge icon={item.icon} />
                  {/* Mobile price shown cleanly beside icon */}
                  <span
                    className="text-[14px] font-semibold text-[#0A0D12] tabular-nums lg:hidden"
                    style={{
                      fontFamily:
                        "var(--font-mono, var(--font-geist-mono), monospace)",
                    }}
                  >
                    {priceText}
                  </span>
                </div>

                <div className="w-full min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="block w-full text-[12px] leading-[1.2] font-semibold tracking-[-0.01em] text-[#0A0D12] lg:w-auto lg:truncate lg:text-[14.5px] lg:leading-[1.3]">
                      {item.name}
                    </span>
                    {item.isDefault ? (
                      <span
                        className="hidden rounded-[4px] px-1.5 py-0.5 text-[10px] font-semibold lg:inline-flex"
                        style={{
                          backgroundColor: isSelected ? "#CCE7FF" : "#EEF0F1",
                          color: isSelected ? "#0069E0" : "#535862",
                        }}
                      >
                        Popular · Default
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 hidden truncate text-[11.5px] font-medium text-[#6B7280] lg:block">
                    {item.subtitle}
                  </p>
                </div>

                {/* Desktop right price + active sparkle */}
                <div className="hidden shrink-0 flex-col items-end gap-0.5 lg:flex">
                  <span
                    className="text-[16px] font-semibold text-[#0A0D12] tabular-nums"
                    style={{
                      fontFamily:
                        "var(--font-mono, var(--font-geist-mono), monospace)",
                    }}
                  >
                    {priceText}
                  </span>
                  {isSelected ? (
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#0099FF]">
                      <svg
                        width="10"
                        height="10"
                        viewBox="0 0 16 16"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M8 1L9.65 6.35L15 8L9.65 9.65L8 15L6.35 9.65L1 8L6.35 6.35L8 1Z"
                          fill="#0099FF"
                        />
                      </svg>
                      Selected
                    </span>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Merchant Reward Pool Card — visible in Left Column on desktop (lg+), rendered below Receipt on mobile */}
      <RewardPoolCard
        pool={pool}
        economics={economics}
        poolDeltaBanner={poolDeltaBanner}
        isHydrating={isHydrating}
        className="hidden flex-1 lg:flex"
      />
    </div>
  );
}
