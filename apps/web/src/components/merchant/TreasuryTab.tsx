"use client";

import { useState } from "react";
import {
  buildExplorerAddressUrl,
  computeEstimatedFreeCoffeesCovered,
  formatMicroUsd,
  truncateAddress,
  type MerchantDashboardResponse,
  type WithdrawResponse,
} from "@tapmaybe/shared";
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import {
  fundMerchantPool,
  isApiClientError,
  isValidSolanaAddress,
  withdrawMerchantRevenue,
} from "@/lib/api";

export interface TreasuryTabProps {
  dashboard: MerchantDashboardResponse;
  onDashboardUpdated: (
    updater: (prev: MerchantDashboardResponse) => MerchantDashboardResponse,
  ) => void;
  onRefreshDashboard: () => Promise<void>;
  onMerchantDataChanged?: () => void;
}

const POOL_DEPOSIT_PRESETS = [
  { label: "+$25", amountMicroUsdc: 25_000_000 },
  { label: "+$50", amountMicroUsdc: 50_000_000 },
  { label: "+$100", amountMicroUsdc: 100_000_000 },
] as const;

export function TreasuryTab({
  dashboard,
  onDashboardUpdated,
  onRefreshDashboard,
  onMerchantDataChanged,
}: TreasuryTabProps) {
  const { revenue, rewardPool, proofOfWork } = dashboard;

  // Revenue L1 Withdraw state
  const [destinationWallet, setDestinationWallet] = useState(
    revenue.merchantWallet,
  );
  const [amountInput, setAmountInput] = useState("");
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const [withdrawResult, setWithdrawResult] = useState<WithdrawResponse | null>(
    null,
  );

  // Reward Pool top-up state
  const [fundingAmountMicro, setFundingAmountMicro] = useState<number | null>(
    null,
  );
  const [poolError, setPoolError] = useState<string | null>(null);
  const [poolSuccess, setPoolSuccess] = useState<{
    fundedMicroUsdc: number;
    txSignature: string;
    explorerUrl: string;
  } | null>(null);

  // Copy state for audit vault strip
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const estimatedFreeOrders =
    rewardPool.estimatedFreeCoffeesCovered ??
    computeEstimatedFreeCoffeesCovered(rewardPool.balanceUsdcMicro);

  const runwayPct = Math.min(100, Math.max(4, Math.round(estimatedFreeOrders)));
  const promoPctLabel = Number((rewardPool.promoBps / 100).toFixed(2));

  const handleWithdraw = async () => {
    if (isWithdrawing) return;
    setWithdrawError(null);
    setWithdrawResult(null);

    const dest = destinationWallet.trim();
    if (!isValidSolanaAddress(dest)) {
      setWithdrawError(
        "Enter a valid Solana Devnet address or click \"Use Merchant L1 Address\".",
      );
      return;
    }

    let amountMicroUsdc: number | undefined;
    const trimmedAmount = amountInput.trim();
    if (trimmedAmount.length > 0) {
      const parsed = Number(trimmedAmount);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setWithdrawError("Enter a valid payout amount greater than $0.00.");
        return;
      }
      const computedMicro = Math.round(parsed * 1_000_000);
      if (computedMicro > revenue.erMicroUsdc) {
        setWithdrawError(
          `Amount exceeds available balance (${revenue.erFormatted}).`,
        );
        return;
      }
      // If user requested the full available balance, omit amountMicroUsdc so backend withdraws exact full amount
      if (computedMicro < revenue.erMicroUsdc) {
        amountMicroUsdc = computedMicro;
      }
    }

    setIsWithdrawing(true);
    try {
      const res = await withdrawMerchantRevenue({
        ...(amountMicroUsdc !== undefined ? { amountMicroUsdc } : {}),
        destinationWallet: dest,
      });
      setWithdrawResult(res);
      setAmountInput("");
      if (res.revenue) {
        onDashboardUpdated((prev) => ({ ...prev, revenue: res.revenue! }));
      } else {
        await onRefreshDashboard();
      }
      onMerchantDataChanged?.();
    } catch (err) {
      setWithdrawError(
        isApiClientError(err)
          ? err.message
          : "Payout to Solana L1 failed. Please retry.",
      );
    } finally {
      setIsWithdrawing(false);
    }
  };

  const handleFundPool = async (amountMicroUsdc: number) => {
    if (fundingAmountMicro !== null) return;
    setFundingAmountMicro(amountMicroUsdc);
    setPoolError(null);
    setPoolSuccess(null);

    try {
      const res = await fundMerchantPool({ amountMicroUsdc });
      setPoolSuccess({
        fundedMicroUsdc: res.fundedMicroUsdc,
        txSignature: res.txSignature,
        explorerUrl: res.explorerUrl,
      });
      onDashboardUpdated((prev) => ({
        ...prev,
        rewardPool: res.rewardPool,
      }));
      onMerchantDataChanged?.();
    } catch (err) {
      setPoolError(
        isApiClientError(err)
          ? err.message
          : "Reward pool deposit failed. Please retry.",
      );
    } finally {
      setFundingAmountMicro(null);
    }
  };

  const handleCopyAddress = async (key: string, address: string) => {
    try {
      await navigator.clipboard.writeText(address);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const auditVaults = [
    {
      key: "program",
      label: "Program ID",
      address: proofOfWork.programId,
      explorerUrl: proofOfWork.programExplorerUrl,
    },
    {
      key: "merchantVault",
      label: "Merchant Revenue Vault",
      address: revenue.merchantUsdcAta,
      explorerUrl: buildExplorerAddressUrl(revenue.merchantUsdcAta),
    },
    {
      key: "rewardPool",
      label: "Reward Pool PDA",
      address: proofOfWork.rewardPoolPda,
      explorerUrl: proofOfWork.rewardPoolExplorerUrl,
    },
    {
      key: "feeVault",
      label: "Platform Fee Vault",
      address: proofOfWork.feeVaultAta,
      explorerUrl: proofOfWork.feeVaultExplorerUrl,
    },
  ] as const;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1
          className="text-[28px] leading-tight font-medium tracking-[-0.02em] text-[#0A0D12]"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Treasury
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[#535862]">
          Monitor available merchant revenue, withdraw directly to Solana L1,
          and keep your customer reward pool funded.
        </p>
      </div>

      {/* ===================================================================
          TWO BALANCED HERO CARDS (MERCHANT REVENUE + CUSTOMER REWARD POOL)
         =================================================================== */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* CARD 1: MERCHANT REVENUE BALANCE (MINT ACCENT HEADER) */}
        <section
          aria-label="Merchant Revenue Balance"
          className="flex flex-col overflow-hidden rounded-[32px] border border-[#E8EAEC] bg-white"
        >
          <div className="bg-[#D3F6E3] px-6 pt-5 pb-6">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-[#065F46]">
                Available Balance
              </span>
              <span className="rounded-full bg-white px-3 py-1 text-[11.5px] font-semibold text-[#065F46]">
                Merchant Revenue
              </span>
            </div>

            <div className="mt-3 flex items-baseline gap-2">
              <span
                className="text-[40px] leading-none font-medium tracking-[-0.02em] text-[#0A0D12] tabular-nums"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {revenue.erFormatted}
              </span>
              <span className="text-[14px] font-semibold text-[#065F46]">
                USDC
              </span>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12.5px] font-medium text-[#065F46]">
              <span>
                L1 Settled Balance:{" "}
                <strong
                  className="font-semibold text-[#0A0D12] tabular-nums"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  {revenue.l1Formatted}
                </strong>
              </span>
              <span>
                Gross Volume:{" "}
                <strong
                  className="font-semibold text-[#0A0D12] tabular-nums"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  {revenue.totalGrossVolumeFormatted}
                </strong>
              </span>
            </div>

            <div className="mt-3.5 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-[12px] font-semibold text-[#065F46]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>100% revenue protected on every free win</span>
            </div>
          </div>

          {/* Payout to Solana Wallet (L1) Form */}
          <div className="flex flex-1 flex-col p-6">
            <div>
              <h2
                className="text-[18px] font-medium tracking-[-0.02em] text-[#0A0D12]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Payout to Solana Wallet
              </h2>
              <p className="mt-0.5 text-[13px] font-medium text-[#6B7280]">
                Settle available USDC revenue directly to any Devnet L1 address.
              </p>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="treasury-dest-wallet"
                  className="block text-[12.5px] font-semibold text-[#535862]"
                >
                  Destination Wallet
                </label>
                <input
                  id="treasury-dest-wallet"
                  type="text"
                  value={destinationWallet}
                  onChange={(event) => {
                    setDestinationWallet(event.target.value);
                    setWithdrawError(null);
                  }}
                  placeholder="Enter Solana Devnet wallet address..."
                  className="mt-1.5 h-11 w-full rounded-[14px] border border-[#E8EAEC] bg-[#F9FAFB] px-3.5 text-[13px] font-medium text-[#0A0D12] placeholder:text-[#93979F] focus:border-[#0099FF] focus:bg-white focus:outline-none"
                  style={{ fontFamily: "var(--font-mono)" }}
                />

                <button
                  type="button"
                  onClick={() => {
                    setDestinationWallet(revenue.merchantWallet);
                    setWithdrawError(null);
                  }}
                  className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#F0F8FF] px-3 py-1 text-[12px] font-semibold text-[#0069E0] transition-colors hover:bg-[#CCE7FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
                >
                  <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    Use Merchant L1 Address (
                    {truncateAddress(revenue.merchantWallet, 4, 4)})
                  </span>
                </button>
              </div>

              <div>
                <label
                  htmlFor="treasury-payout-amount"
                  className="block text-[12.5px] font-semibold text-[#535862]"
                >
                  Amount (USD)
                </label>
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="relative flex-1">
                    <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[14px] font-semibold text-[#6B7280]">
                      $
                    </span>
                    <input
                      id="treasury-payout-amount"
                      type="number"
                      step="0.50"
                      min="0.01"
                      value={amountInput}
                      onChange={(event) => {
                        setAmountInput(event.target.value);
                        setWithdrawError(null);
                      }}
                      placeholder={`Max (${revenue.erFormatted})`}
                      className="h-11 w-full rounded-[14px] border border-[#E8EAEC] bg-[#F9FAFB] pr-3 pl-7 text-[14px] font-medium text-[#0A0D12] tabular-nums placeholder:text-[#93979F] focus:border-[#0099FF] focus:bg-white focus:outline-none"
                      style={{ fontFamily: "var(--font-mono)" }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (revenue.erMicroUsdc > 0) {
                        setAmountInput(
                          (revenue.erMicroUsdc / 1_000_000).toFixed(2),
                        );
                      } else {
                        setAmountInput("");
                      }
                      setWithdrawError(null);
                    }}
                    className="h-11 shrink-0 cursor-pointer rounded-[14px] bg-[#F6F7F8] px-4 text-[13px] font-semibold text-[#0A0D12] transition-colors hover:bg-[#EEF0F1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
                  >
                    Max
                  </button>
                </div>
              </div>

              {withdrawError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[14px] bg-[#FFF2EB] px-3.5 py-2.5 text-[12.5px] font-medium text-[#9A3412]"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{withdrawError}</span>
                </div>
              ) : null}

              {withdrawResult ? (
                <div className="rounded-[18px] bg-[#D3F6E3] p-4 text-[13px] text-[#065F46]">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      Paid out {withdrawResult.amountFormatted} to{" "}
                      {truncateAddress(withdrawResult.destinationWallet, 4, 4)}
                    </span>
                  </p>
                  <a
                    href={withdrawResult.explorerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="genie-link-underline mt-2 inline-flex font-semibold text-[#065F46]"
                  >
                    <span>View Payout TX on Solana Explorer</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              ) : null}
            </div>

            <div className="mt-auto pt-5">
              <button
                type="button"
                onClick={() => void handleWithdraw()}
                disabled={
                  isWithdrawing ||
                  revenue.erMicroUsdc <= 0 ||
                  !isValidSolanaAddress(destinationWallet.trim())
                }
                className="genie-btn-obsidian h-12 w-full"
              >
                {isWithdrawing ? (
                  <>
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Settling on Solana L1...</span>
                  </>
                ) : (
                  <>
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                    <span>Withdraw to Solana L1</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* CARD 2: CUSTOMER REWARD POOL (LILAC ACCENT HEADER) */}
        <section
          aria-label="Customer Reward Pool"
          className="flex flex-col overflow-hidden rounded-[32px] border border-[#E8EAEC] bg-white"
        >
          <div className="bg-[#F1E6FF] px-6 pt-5 pb-6">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-[#5B21B6]">
                Customer Reward Pool
              </span>
              <span className="rounded-full bg-white px-3 py-1 text-[11.5px] font-semibold text-[#5B21B6]">
                Solvency Reserve
              </span>
            </div>

            <div className="mt-3 flex items-baseline gap-2">
              <span
                className="text-[40px] leading-none font-medium tracking-[-0.02em] text-[#0A0D12] tabular-nums"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {formatMicroUsd(rewardPool.balanceUsdcMicro)}
              </span>
              <span className="text-[14px] font-semibold text-[#5B21B6]">
                USDC
              </span>
            </div>

            <div className="mt-3.5 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[12px] font-semibold text-[#5B21B6] tabular-nums">
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Covers ~{estimatedFreeOrders} free orders</span>
            </div>

            {/* Runway Progress Bar */}
            <div className="mt-4">
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/80">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${runwayPct}%`,
                    background:
                      "linear-gradient(90deg, #9552E0 0%, #8052FF 100%)",
                  }}
                />
              </div>
              <p className="mt-2 text-[12px] font-medium text-[#5B21B6]">
                Auto-funded by {promoPctLabel}% of every regular sale
              </p>
            </div>
          </div>

          {/* Quick Top-Up Deposits */}
          <div className="flex flex-1 flex-col p-6">
            <div>
              <h2
                className="text-[18px] font-medium tracking-[-0.02em] text-[#0A0D12]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Top Up Reward Pool
              </h2>
              <p className="mt-0.5 text-[13px] font-medium text-[#6B7280]">
                Deposit USDC on-chain to expand free-order runway for promotions.
              </p>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3">
              {POOL_DEPOSIT_PRESETS.map((preset) => {
                const isThisLoading =
                  fundingAmountMicro === preset.amountMicroUsdc;
                return (
                  <button
                    key={preset.amountMicroUsdc}
                    type="button"
                    disabled={fundingAmountMicro !== null}
                    onClick={() => void handleFundPool(preset.amountMicroUsdc)}
                    className="flex h-14 cursor-pointer items-center justify-center gap-1.5 rounded-[18px] border border-[#E8EAEC] bg-[#F9FAFB] text-[16px] font-semibold text-[#0A0D12] tabular-nums transition-all hover:border-[#BB80FF] hover:bg-[#F9F5FF] hover:text-[#5B21B6] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] disabled:cursor-not-allowed disabled:opacity-55"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {isThisLoading ? (
                      <Loader2
                        className="h-4 w-4 animate-spin text-[#5B21B6]"
                        aria-hidden="true"
                      />
                    ) : (
                      <>
                        <Plus
                          className="h-3.5 w-3.5 text-[#8052FF]"
                          aria-hidden="true"
                        />
                        <span>{preset.label.replace("+", "")}</span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Pool Accounting Mini Stats */}
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-[18px] bg-[#F9FAFB] p-3.5">
                <p className="text-[11.5px] font-semibold text-[#6B7280]">
                  Auto-Funded from Sales
                </p>
                <p
                  className="mt-1 text-[16px] font-semibold text-[#0A0D12] tabular-nums"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  {formatMicroUsd(rewardPool.stats.totalPromoInflowUsdcMicro)}
                </p>
              </div>
              <div className="rounded-[18px] bg-[#F9FAFB] p-3.5">
                <p className="text-[11.5px] font-semibold text-[#6B7280]">
                  Free Rebates Paid Out
                </p>
                <p
                  className="mt-1 text-[16px] font-semibold text-[#065F46] tabular-nums"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  {formatMicroUsd(rewardPool.stats.totalRebatesPaidUsdcMicro)}
                </p>
              </div>
            </div>

            {poolError ? (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-[14px] bg-[#FFF2EB] px-3.5 py-2.5 text-[12.5px] font-medium text-[#9A3412]"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{poolError}</span>
              </div>
            ) : null}

            {poolSuccess ? (
              <div className="mt-4 rounded-[18px] bg-[#D3F6E3] p-4 text-[13px] text-[#065F46]">
                <p className="flex items-center gap-1.5 font-semibold">
                  <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Deposited {formatMicroUsd(poolSuccess.fundedMicroUsdc)} to
                    Reward Pool
                  </span>
                </p>
                <a
                  href={poolSuccess.explorerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="genie-link-underline mt-2 inline-flex font-semibold text-[#065F46]"
                >
                  <span>Verify Deposit TX on Solana Explorer</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            ) : null}
          </div>
        </section>
      </div>

      {/* ===================================================================
          BOTTOM CARD: ON-CHAIN VAULTS & VERIFICATION (AUDITOR STRIP)
         =================================================================== */}
      <section
        aria-label="On-Chain Vaults and Verification"
        className="rounded-[28px] border border-[#E8EAEC] bg-white p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              className="text-[19px] font-medium tracking-[-0.02em] text-[#0A0D12]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              On-Chain Vaults &amp; Verification
            </h2>
            <p className="mt-0.5 text-[13px] font-medium text-[#6B7280]">
              Every merchant vault and fee split is independently auditable on
              Solana Devnet.
            </p>
          </div>
          <span className="rounded-full bg-[#F0F8FF] px-3 py-1 text-[12px] font-semibold text-[#0069E0]">
            Solana Devnet
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {auditVaults.map((vault) => (
            <div
              key={vault.key}
              className="flex items-center justify-between gap-3 rounded-[18px] bg-[#F9FAFB] px-4 py-3.5"
            >
              <div className="min-w-0">
                <p className="text-[12px] font-semibold text-[#6B7280]">
                  {vault.label}
                </p>
                <p
                  className="mt-0.5 truncate text-[13.5px] font-semibold text-[#0A0D12] tabular-nums"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  {truncateAddress(vault.address, 6, 6)}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleCopyAddress(vault.key, vault.address)}
                  aria-label={`Copy ${vault.label} address`}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#E8EAEC] bg-white text-[#535862] transition-colors hover:border-[#CCE7FF] hover:text-[#0069E0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
                >
                  {copiedKey === vault.key ? (
                    <Check
                      className="h-3.5 w-3.5 text-[#0E9F6E]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>

                <a
                  href={vault.explorerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`View ${vault.label} on Solana Explorer`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#E8EAEC] bg-white text-[#535862] transition-colors hover:border-[#CCE7FF] hover:text-[#0069E0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
