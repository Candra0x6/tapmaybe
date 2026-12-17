"use client";

import {
  DEFAULT_STOREFRONT_BRANDING,
  formatLatencyMs,
  formatMicroUsd,
  formatStockAmount,
  getStorefrontTheme,
  truncateAddress,
  type BalancesDTO,
  type MenuItemDTO,
  type MenuItemIcon,
  type ReceiptDTO,
  type SessionInfoDTO,
  type StorefrontBrandingDTO,
} from "@tapmaybe/shared";
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  Loader2,
  Plus,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import { MenuIconBadge } from "@/components/pos/MenuIconBadge";
import { StockLogoBadge } from "@/components/pos/StockLogoBadge";

export interface CustomerWalletViewProps {
  branding?: StorefrontBrandingDTO;
  balances: BalancesDTO | null;
  session: SessionInfoDTO | null;
  menu: readonly MenuItemDTO[];
  recentReceipts: ReceiptDTO[];
  isHydrating: boolean;
  isTopUpLoading: boolean;
  topUpToast: string | null;
  isAtBalanceCap: boolean;
  connectedWalletAddress: string | null;
  isWalletConnected: boolean;
  isWalletSyncing: boolean;
  onConnectWallet: () => void;
  onTopUp: () => void;
  onOpenWithdrawModal: () => void;
  onInspectReceipt: (receipt: ReceiptDTO) => void;
  onOpenStackDrawer: () => void;
  onGoToPay: () => void;
}

function cleanToastText(raw: string): string {
  return raw.replace(/\s*tUSDC/gi, "");
}

function formatActivityTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function resolveReceiptIcon(
  receipt: ReceiptDTO,
  menu: readonly MenuItemDTO[],
): MenuItemIcon {
  const matched = menu.find((item) => item.slug === receipt.itemSlug);
  if (matched) return matched.icon;
  const lower = receipt.itemName.toLowerCase();
  if (lower.includes("latte")) return "latte";
  if (lower.includes("matcha")) return "matcha";
  if (lower.includes("croissant")) return "croissant";
  if (lower.includes("espresso")) return "espresso";
  if (lower.includes("boba")) return "boba";
  return "custom";
}

function getOutcomeTag(receipt: ReceiptDTO): {
  label: string;
  bg: string;
  color: string;
} {
  if (receipt.outcome === "free_rebate") {
    return { label: "100% Free", bg: "#D3F6E3", color: "#065F46" };
  }
  if (receipt.outcome === "stock_nvdax") {
    return { label: "+$0.50 NVDA", bg: "#F1E6FF", color: "#6D28D9" };
  }
  if (receipt.outcome === "stock_netx") {
    return { label: "+$0.50 NET", bg: "#F1E6FF", color: "#6D28D9" };
  }
  return { label: "Paid", bg: "#EBF6FF", color: "#0069E0" };
}

export function CustomerWalletView({
  branding = DEFAULT_STOREFRONT_BRANDING,
  balances,
  session,
  menu,
  recentReceipts,
  isHydrating,
  isTopUpLoading,
  topUpToast,
  isAtBalanceCap,
  connectedWalletAddress,
  isWalletConnected,
  isWalletSyncing,
  onConnectWallet,
  onTopUp,
  onOpenWithdrawModal,
  onInspectReceipt,
  onOpenStackDrawer,
  onGoToPay,
}: CustomerWalletViewProps) {
  const theme = getStorefrontTheme(branding.accentTheme);

  if (!isWalletConnected) {
    return (
      <div className="mx-auto flex w-full max-w-[640px] flex-col items-center py-4 sm:py-8">
        <section
          aria-label="Connect Solana Wallet Identity"
          className="flex w-full flex-col items-center rounded-[32px] border border-[#F4F5F6] bg-white p-7 text-center sm:p-10"
          style={{
            boxShadow:
              "var(--shadow-nav, 0 1px 1px #F4F5F6, 0 8px 24px -8px rgba(4, 69, 144, 0.08))",
          }}
        >
          <div
            className="flex h-14 w-14 items-center justify-center rounded-[18px] text-white"
            style={{
              background: theme.cardGradient,
              border: `1px solid ${theme.cardBorder}`,
              boxShadow: `inset 0 2px 1px 0 ${theme.cardSheen}, ${theme.cardShadow}`,
            }}
          >
            <Wallet className="h-6 w-6" aria-hidden="true" />
          </div>

          <h1
            className="mt-5 text-[26px] leading-tight font-medium tracking-[-0.025em] text-[#0A0D12] sm:text-[30px]"
            style={{
              fontFamily:
                "var(--font-display, var(--font-dm-sans), sans-serif)",
            }}
          >
            Connect your Solana wallet
          </h1>

          <p className="mt-2.5 max-w-[440px] text-[14px] leading-[1.55] font-medium text-[#535862]">
            Your Solana wallet is your identity on TapMaybe. Connect to access
            your private USDC balance, earned NVIDIA (NVDA) &amp; Cloudflare
            (NET) stock rewards, receipts, and L1 withdrawals.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-[12px] font-semibold">
            <span
              className="rounded-full px-3 py-1"
              style={{
                backgroundColor: theme.softBg,
                color: theme.badgeText,
              }}
            >
              Private USDC Balance
            </span>
            <span className="rounded-full bg-[#F1E6FF] px-3 py-1 text-[#5B21B6]">
              NVDA &amp; NET Stock Rewards
            </span>
            <span className="rounded-full bg-[#D3F6E3] px-3 py-1 text-[#065F46]">
              0 SOL Gas · Instant L1 Withdraw
            </span>
          </div>

          <button
            type="button"
            onClick={onConnectWallet}
            className="genie-btn-obsidian mt-7 h-[54px] w-full max-w-[320px] text-[15.5px]"
          >
            <Wallet className="h-4 w-4" aria-hidden="true" />
            <span>Connect Solana Wallet</span>
          </button>

          <p className="mt-3 text-[12px] font-medium text-[#6B7280]">
            Supports Phantom, Solflare, Backpack &amp; Wallet Standard · Free
            $25 Devnet USDC included on 1-time setup
          </p>
        </section>
      </div>
    );
  }

  const usdcMicro = balances?.usdcMicro ?? 0;
  const nvdax = balances?.holdings.nvdax ?? null;
  const netx = balances?.holdings.netx ?? null;

  const stocksTotalMicro =
    (nvdax?.usdValueMicro ?? 0) + (netx?.usdValueMicro ?? 0);
  const totalPortfolioMicro = usdcMicro + stocksTotalMicro;

  const l1UsdcMicro = balances?.l1UsdcMicro ?? 0;
  const l1NvdaxRaw = balances?.l1NvdaxRaw ?? 0;
  const l1NetxRaw = balances?.l1NetxRaw ?? 0;

  const cleanToast = topUpToast ? cleanToastText(topUpToast) : null;
  const walletDisplayAddr =
    connectedWalletAddress ?? session?.walletAddress ?? "";

  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-5 sm:gap-6">
      {/* Top Row: 2 Balanced Cards — Cash & Total Value + Equity Rewards Summary */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:gap-6">
        {/* Card 1: Total Portfolio Value & Cash Card */}
        <section
          aria-label="Total Portfolio Value and Cash Card"
          className="flex flex-col justify-between gap-5 rounded-[32px] border border-[#F4F5F6] bg-white p-5 sm:p-6"
          style={{
            boxShadow:
              "var(--shadow-nav, 0 1px 1px #F4F5F6, 0 8px 24px -8px rgba(4, 69, 144, 0.06))",
          }}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[13px] font-medium text-[#6B7280]">
                Total Portfolio Value
              </p>
              <span
                className="inline-flex items-center gap-1.5 rounded-full bg-[#F6F7F8] px-3 py-1 text-[11.5px] font-semibold text-[#535862] tabular-nums"
                style={{
                  fontFamily:
                    "var(--font-mono, var(--font-geist-mono), monospace)",
                }}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                {walletDisplayAddr
                  ? truncateAddress(walletDisplayAddr, 4, 4)
                  : "Connected Wallet"}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-baseline gap-2.5">
              <h1
                className="text-[40px] leading-none font-medium tracking-[-0.03em] text-[#0A0D12] tabular-nums sm:text-[44px]"
                style={{
                  fontFamily:
                    "var(--font-display, var(--font-dm-sans), sans-serif)",
                }}
              >
                {formatMicroUsd(totalPortfolioMicro)}
              </h1>
              <span className="text-[13px] font-medium text-[#6B7280] tabular-nums">
                Cash {formatMicroUsd(usdcMicro)} · Stocks{" "}
                {formatMicroUsd(stocksTotalMicro)}
              </span>
            </div>

            {/* Live Compact TapMaybe Card Preview */}
            <div
              className="genie-card-3d mt-5 flex flex-col justify-between gap-4 p-4 text-white sm:p-5"
              style={{
                background: theme.cardGradient,
                border: `1px solid ${theme.cardBorder}`,
                boxShadow: `inset 0 2px 1px 0 ${theme.cardSheen}, ${theme.cardShadow}`,
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[13.5px] font-medium text-white">
                    TapMaybe Card
                  </p>
                  <p className="text-[11.5px] text-[#CCE7FF]">
                    {isWalletSyncing || isHydrating
                      ? "Syncing wallet balances..."
                      : walletDisplayAddr
                        ? `Wallet · ${truncateAddress(walletDisplayAddr, 5, 5)}`
                        : "Connected Wallet"}
                  </p>
                </div>

                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/18 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{
                      backgroundColor: session?.needsWalletActivation
                        ? "#FFF2BE"
                        : "#A8ECC7",
                    }}
                  />
                  {session?.needsWalletActivation ? "Setup Needed" : "Active"}
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-1.5">
                  <span
                    className="text-[28px] leading-none font-medium tracking-[-0.02em] text-white tabular-nums"
                    style={{
                      fontFamily:
                        "var(--font-display, var(--font-dm-sans), sans-serif)",
                    }}
                  >
                    {formatMicroUsd(usdcMicro)}
                  </span>
                  <span className="text-[11.5px] font-medium text-white/70">
                    USDC
                  </span>
                </div>

                {l1UsdcMicro > 0 ? (
                  <span
                    className="rounded-full bg-black/20 px-2.5 py-0.5 text-[11px] font-medium text-[#E1F1FF] tabular-nums"
                    style={{
                      fontFamily:
                        "var(--font-mono, var(--font-geist-mono), monospace)",
                    }}
                  >
                    Solana L1: {formatMicroUsd(l1UsdcMicro)}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          {/* 2 Crisp Actions */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={onTopUp}
              disabled={isTopUpLoading || isAtBalanceCap}
              className="genie-btn-obsidian h-[48px] w-full px-4 text-[14px]"
            >
              {isTopUpLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : cleanToast ? (
                <Check className="h-4 w-4 text-[#A8ECC7]" />
              ) : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {isAtBalanceCap
                  ? "Balance Cap ($250)"
                  : cleanToast ?? "+ Add $25 Test Balance"}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenWithdrawModal}
              className="inline-flex h-[48px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[32px] bg-[#F9FAFB] px-4 text-[14px] font-semibold text-[#0A0D12] transition-colors hover:bg-[#F0F8FF] hover:text-[#0069E0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
              style={{
                boxShadow: "0 0 0 1px #E8EAEC",
              }}
            >
              <span>Withdraw to Solana L1</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>

        {/* Card 2: Equity Rewards Summary (#F1E6FF Lilac Accent) */}
        <section
          aria-label="Equity Rewards Portfolio"
          className="flex flex-col justify-between gap-5 rounded-[32px] p-5 sm:p-6"
          style={{
            backgroundColor: "var(--color-pastel-lilac, #F1E6FF)",
          }}
        >
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <Sparkles
                    className="h-4 w-4 text-[#8052FF]"
                    aria-hidden="true"
                  />
                  <h2
                    className="text-[22px] leading-[1.2] font-medium tracking-[-0.02em] text-[#0A0D12]"
                    style={{
                      fontFamily:
                        "var(--font-display, var(--font-dm-sans), sans-serif)",
                    }}
                  >
                    Stock Rewards
                  </h2>
                </div>
                <p className="mt-1 text-[13px] font-medium text-[#535862]">
                  Fractional shares earned automatically from everyday taps.
                </p>
              </div>

              <span
                className="shrink-0 rounded-full bg-white px-3 py-1 text-[13.5px] font-semibold text-[#5B21B6] tabular-nums"
                style={{
                  fontFamily:
                    "var(--font-mono, var(--font-geist-mono), monospace)",
                }}
              >
                {formatMicroUsd(stocksTotalMicro)}
              </span>
            </div>

            {/* NVDA & NET Holding Cards */}
            <div className="mt-4 space-y-3">
              {/* NVIDIA (NVDA) */}
              <div className="rounded-[22px] border-2 border-white bg-[#FCFCFD] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <StockLogoBadge symbol="NVDAx" size="md" surface="dark" />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[15px] font-semibold text-[#0A0D12]">
                          NVIDIA
                        </span>
                        <span className="rounded-full bg-[#F6F7F8] px-2 py-0.5 text-[10.5px] font-semibold text-[#6B7280]">
                          NVDA
                        </span>
                      </div>
                      <p className="text-[12px] font-medium text-[#6B7280]">
                        NVIDIA Corp.
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <p
                      className="text-[17px] font-semibold text-[#0A0D12] tabular-nums"
                      style={{
                        fontFamily:
                          "var(--font-mono, var(--font-geist-mono), monospace)",
                      }}
                    >
                      {formatMicroUsd(nvdax?.usdValueMicro ?? 0)}
                    </p>
                    <p
                      className="text-[11.5px] font-medium text-[#535862] tabular-nums"
                      style={{
                        fontFamily:
                          "var(--font-mono, var(--font-geist-mono), monospace)",
                      }}
                    >
                      {formatStockAmount(nvdax?.amountRaw ?? 0)} shares
                    </p>
                  </div>
                </div>

                <div
                  className="mt-2.5 flex items-center justify-between border-t border-[#F4F5F6] pt-2 text-[11px] font-medium text-[#6B7280] tabular-nums"
                  style={{
                    fontFamily:
                      "var(--font-mono, var(--font-geist-mono), monospace)",
                  }}
                >
                  <span>
                    Shielded: {formatStockAmount(nvdax?.amountRaw ?? 0)} NVDAx
                  </span>
                  <span>L1: {formatStockAmount(l1NvdaxRaw)} NVDAx</span>
                </div>
              </div>

              {/* Cloudflare (NET) */}
              <div className="rounded-[22px] border-2 border-white bg-[#FCFCFD] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <StockLogoBadge symbol="NETx" size="md" surface="dark" />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[15px] font-semibold text-[#0A0D12]">
                          Cloudflare
                        </span>
                        <span className="rounded-full bg-[#F6F7F8] px-2 py-0.5 text-[10.5px] font-semibold text-[#6B7280]">
                          NET
                        </span>
                      </div>
                      <p className="text-[12px] font-medium text-[#6B7280]">
                        Cloudflare, Inc.
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <p
                      className="text-[17px] font-semibold text-[#0A0D12] tabular-nums"
                      style={{
                        fontFamily:
                          "var(--font-mono, var(--font-geist-mono), monospace)",
                      }}
                    >
                      {formatMicroUsd(netx?.usdValueMicro ?? 0)}
                    </p>
                    <p
                      className="text-[11.5px] font-medium text-[#535862] tabular-nums"
                      style={{
                        fontFamily:
                          "var(--font-mono, var(--font-geist-mono), monospace)",
                      }}
                    >
                      {formatStockAmount(netx?.amountRaw ?? 0)} shares
                    </p>
                  </div>
                </div>

                <div
                  className="mt-2.5 flex items-center justify-between border-t border-[#F4F5F6] pt-2 text-[11px] font-medium text-[#6B7280] tabular-nums"
                  style={{
                    fontFamily:
                      "var(--font-mono, var(--font-geist-mono), monospace)",
                  }}
                >
                  <span>
                    Shielded: {formatStockAmount(netx?.amountRaw ?? 0)} NETx
                  </span>
                  <span>L1: {formatStockAmount(l1NetxRaw)} NETx</span>
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenWithdrawModal}
            className="inline-flex h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-[32px] bg-white px-5 text-[14.5px] font-semibold text-[#0A0D12] transition-all duration-200 hover:-translate-y-[1px] hover:bg-[#FCFCFD] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
            style={{
              boxShadow: "0 8px 20px -8px rgba(80, 42, 168, 0.16)",
            }}
          >
            <span>Claim to L1 Wallet</span>
            <ArrowUpRight className="h-4 w-4 text-[#6D28D9]" />
          </button>
        </section>
      </div>

      {/* Bottom Row: Clean Activity Feed (Apple Card Style) */}
      <section
        aria-label="Recent Activity"
        className="rounded-[32px] border border-[#F4F5F6] bg-white p-5 sm:p-6"
        style={{
          boxShadow:
            "var(--shadow-nav, 0 1px 1px #F4F5F6, 0 8px 24px -8px rgba(4, 69, 144, 0.06))",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
          <div className="flex items-center gap-2.5">
            <h2
              className="text-[20px] leading-[1.2] font-medium tracking-[-0.02em] text-[#0A0D12]"
              style={{
                fontFamily:
                  "var(--font-display, var(--font-dm-sans), sans-serif)",
              }}
            >
              Recent Activity
            </h2>
            {recentReceipts.length > 0 ? (
              <span
                className="rounded-full bg-[#F6F7F8] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#535862] tabular-nums"
                style={{
                  fontFamily:
                    "var(--font-mono, var(--font-geist-mono), monospace)",
                }}
              >
                {recentReceipts.length}
              </span>
            ) : null}
          </div>

          <button
            type="button"
            onClick={onOpenStackDrawer}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#F0F8FF] px-3 py-1 text-[12px] font-semibold text-[#0069E0] transition-colors hover:bg-[#CCE7FF] focus-visible:outline-2 focus-visible:outline-[#66B8FF]"
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>On-Chain Proof &amp; Stack</span>
          </button>
        </div>

        {recentReceipts.length === 0 ? (
          <div className="flex flex-col items-center rounded-[24px] bg-[#F9FAFB] px-6 py-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#F0F8FF]">
              <ReceiptText className="h-5 w-5 text-[#0099FF]" />
            </div>
            <p
              className="mt-3 text-[18px] font-medium text-[#0A0D12]"
              style={{
                fontFamily:
                  "var(--font-display, var(--font-dm-sans), sans-serif)",
              }}
            >
              No activity yet
            </p>
            <p className="mt-1 max-w-[320px] text-[13.5px] font-medium text-[#6B7280]">
              Pay at the counter to collect digital receipts, free rebates, and
              fractional NVIDIA or Cloudflare shares.
            </p>
            <button
              type="button"
              onClick={onGoToPay}
              className="genie-btn-obsidian mt-5 h-[46px] px-6 text-[14.5px]"
            >
              <span>Go to Pay</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#F4F5F6]">
            {recentReceipts.map((item) => {
              const tag = getOutcomeTag(item);
              const icon = resolveReceiptIcon(item, menu);
              const isFree = item.outcome === "free_rebate";

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onInspectReceipt(item)}
                  className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-[16px] px-2 py-3 text-left transition-colors duration-150 hover:bg-[#F9FAFB] focus-visible:outline-2 focus-visible:outline-[#66B8FF] sm:px-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <MenuIconBadge icon={icon} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-[14.5px] font-semibold text-[#0A0D12]">
                        {item.itemName}
                      </p>
                      <p
                        className="mt-0.5 truncate text-[12px] font-medium text-[#6B7280] tabular-nums"
                        style={{
                          fontFamily:
                            "var(--font-mono, var(--font-geist-mono), monospace)",
                        }}
                      >
                        {formatActivityTime(item.createdAtIso)} ·{" "}
                        {item.receiptNumber} ·{" "}
                        {formatLatencyMs(item.telemetry.totalLatencyMs)}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap tabular-nums"
                      style={{
                        backgroundColor: tag.bg,
                        color: tag.color,
                      }}
                    >
                      {tag.label}
                    </span>

                    <span
                      className={`min-w-[54px] text-right text-[14.5px] font-semibold tabular-nums ${
                        isFree ? "text-[#065F46]" : "text-[#0A0D12]"
                      }`}
                      style={{
                        fontFamily:
                          "var(--font-mono, var(--font-geist-mono), monospace)",
                      }}
                    >
                      {formatMicroUsd(item.accounting.buyerPaidUsdcMicro)}
                    </span>

                    <ChevronRight
                      className="h-4 w-4 text-[#A4A7AE] transition-transform group-hover:translate-x-0.5 group-hover:text-[#0A0D12]"
                      aria-hidden="true"
                    />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
