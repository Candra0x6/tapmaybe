"use client";

import { useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { Transaction } from "@solana/web3.js";
import {
  formatMicroUsd,
  formatStockAmount,
  truncateAddress,
  type BalancesDTO,
  type SessionInfoDTO,
  type WithdrawAssetType,
  type WithdrawMethod,
  type WithdrawResponse,
} from "@tapmaybe/shared";
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react";
import {
  decodeBase64ToBytes,
  encodeBytesToBase64,
  isApiClientError,
  isValidSolanaAddress,
  withdrawCustomerAsset,
} from "@/lib/api";
import { StockLogoBadge } from "./StockLogoBadge";

export interface PortfolioWithdrawModalProps {
  open: boolean;
  onClose: () => void;
  balances: BalancesDTO | null;
  session: SessionInfoDTO | null;
  connectedWalletAddress: string | null;
  onBalancesUpdated: (balances: BalancesDTO) => void;
  onRefreshState?: () => Promise<void>;
}

function getMethodLabel(method: WithdrawMethod): string {
  switch (method) {
    case "magic_ata_withdraw":
      return "Magic ATA → Solana Devnet L1";
    case "espl_withdraw":
      return "Private Balance → Solana Devnet L1";
    case "l1_spl_transfer":
      return "Solana Devnet L1 Transfer";
  }
}

export function PortfolioWithdrawModal({
  open,
  onClose,
  balances,
  session,
  connectedWalletAddress,
  onBalancesUpdated,
  onRefreshState,
}: PortfolioWithdrawModalProps) {
  const wallet = useWallet();
  const [destinationWallet, setDestinationWallet] = useState("");
  const [usdcAmountInput, setUsdcAmountInput] = useState("");
  const [withdrawingAsset, setWithdrawingAsset] =
    useState<WithdrawAssetType | null>(null);
  const [lastResult, setLastResult] = useState<WithdrawResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedTx, setCopiedTx] = useState(false);

  // Auto-fill connected wallet when opening if input is blank
  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    if (!destinationWallet.trim() && connectedWalletAddress) {
      setDestinationWallet(connectedWalletAddress);
    }
  }, [open, connectedWalletAddress, destinationWallet]);

  // Escape key dismissal
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !withdrawingAsset) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose, withdrawingAsset]);

  if (!open) return null;

  const trimmedDestination = destinationWallet.trim();
  const hasDestination = trimmedDestination.length > 0;
  const destinationValid =
    hasDestination && isValidSolanaAddress(trimmedDestination);

  const usdcMicro = balances?.usdcMicro ?? 0;
  const l1UsdcFormatted =
    balances?.l1UsdcFormatted ?? formatMicroUsd(balances?.l1UsdcMicro ?? 0);

  const nvdax = balances?.holdings.nvdax ?? null;
  const netx = balances?.holdings.netx ?? null;
  const l1NvdaxRaw = balances?.l1NvdaxRaw ?? 0;
  const l1NetxRaw = balances?.l1NetxRaw ?? 0;

  const totalPortfolioUsdMicro =
    usdcMicro + (nvdax?.usdValueMicro ?? 0) + (netx?.usdValueMicro ?? 0);

  const handleCopyTx = async (signature: string) => {
    try {
      await navigator.clipboard.writeText(signature);
      setCopiedTx(true);
      setTimeout(() => setCopiedTx(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleWithdraw = async (asset: WithdrawAssetType) => {
    if (withdrawingAsset) return;

    if (!destinationValid) {
      setErrorMessage(
        'Enter a valid Solana Devnet wallet address (or tap "Use My Card Address") before withdrawing.',
      );
      return;
    }

    let amountRaw: number | undefined;
    if (asset === "USDC" && usdcAmountInput.trim().length > 0) {
      const parsed = Number(usdcAmountInput.trim());
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setErrorMessage("Enter a valid dollar amount greater than $0.00.");
        return;
      }
      const micro = Math.round(parsed * 1_000_000);
      if (micro > usdcMicro) {
        setErrorMessage(
          `Requested ${formatMicroUsd(micro)} exceeds available TapMaybe balance (${formatMicroUsd(usdcMicro)}).`,
        );
        return;
      }
      amountRaw = micro;
    }

    setWithdrawingAsset(asset);
    setErrorMessage(null);
    setLastResult(null);

    try {
      let result = await withdrawCustomerAsset({
        asset,
        ...(amountRaw !== undefined ? { amountRaw } : {}),
        destinationWallet: trimmedDestination,
      });

      if (result.requiresWalletSignature && result.transactionBase64) {
        if (!wallet.signTransaction) {
          throw new Error(
            "Connected Solana wallet does not support transaction signing.",
          );
        }
        const unsignedTx = Transaction.from(
          decodeBase64ToBytes(result.transactionBase64),
        );
        const signedTx = await wallet.signTransaction(unsignedTx);
        const signedTxBase64 = encodeBytesToBase64(
          signedTx.serialize({
            requireAllSignatures: false,
            verifySignatures: false,
          }),
        );
        result = await withdrawCustomerAsset({
          asset,
          ...(amountRaw !== undefined ? { amountRaw } : {}),
          destinationWallet: trimmedDestination,
          signedTxBase64,
        });
      }

      setLastResult(result);
      if (asset === "USDC") {
        setUsdcAmountInput("");
      }
      if (result.balances) {
        onBalancesUpdated(result.balances);
      }
      if (onRefreshState) {
        void onRefreshState();
      }
    } catch (err) {
      if (isApiClientError(err)) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(
          "Withdrawal could not be completed. Please check the destination wallet and retry.",
        );
      }
    } finally {
      setWithdrawingAsset(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="portfolio-withdraw-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
      style={{ backgroundColor: "rgba(10, 13, 18, 0.28)" }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !withdrawingAsset) {
          onClose();
        }
      }}
    >
      <div
        className="relative flex max-h-[92dvh] w-full max-w-[540px] flex-col overflow-hidden rounded-[32px] bg-white"
        style={{
          border: "1px solid var(--color-border-subtle, #E8EAEC)",
          boxShadow:
            "0 24px 48px -12px rgba(4, 69, 144, 0.16), 0 2px 6px rgba(4, 69, 144, 0.05)",
        }}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3 sm:px-6 sm:pt-6">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F0F8FF] px-3 py-1 text-[11px] font-semibold text-[#0069E0]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Claim to Solana Devnet L1</span>
            </div>
            <h2
              id="portfolio-withdraw-title"
              className="mt-2.5 text-[22px] leading-[1.2] font-medium tracking-[-0.02em] text-[#0A0D12] sm:text-[24px]"
              style={{
                fontFamily:
                  "var(--font-display, var(--font-dm-sans), sans-serif)",
              }}
            >
              Withdraw to Solana L1
            </h2>
            <p className="mt-1 text-[13px] font-medium text-[#535862]">
              Available balance{" "}
              <span
                className="font-semibold text-[#0A0D12] tabular-nums"
                style={{
                  fontFamily:
                    "var(--font-mono, var(--font-geist-mono), monospace)",
                }}
              >
                {formatMicroUsd(totalPortfolioUsdMicro)}
              </span>{" "}
              · Send real tokens directly to any Solana Devnet wallet.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={withdrawingAsset !== null}
            aria-label="Close Withdraw modal"
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F6F7F8] text-[#535862] transition-colors hover:bg-[#EEF0F1] hover:text-[#0A0D12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Modal Body */}
        <div className="flex-1 space-y-3.5 overflow-y-auto px-5 pb-6 sm:px-6">
          {/* Destination Solana Devnet Wallet Field */}
          <div className="rounded-[22px] border border-[#E8EAEC] bg-[#F9FAFB] p-4">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="customer-withdraw-destination"
                className="text-[12.5px] font-semibold text-[#0A0D12]"
              >
                Destination Solana Wallet
              </label>
              {hasDestination ? (
                destinationValid ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#D3F6E3] px-2 py-0.5 text-[10.5px] font-semibold text-[#065F46]">
                    <Check className="h-3 w-3" />
                    Valid address
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF2EB] px-2 py-0.5 text-[10.5px] font-semibold text-[#9A3412]">
                    Invalid address
                  </span>
                )
              ) : null}
            </div>

            <input
              id="customer-withdraw-destination"
              type="text"
              value={destinationWallet}
              onChange={(event) => {
                setDestinationWallet(event.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="Paste any Solana Devnet wallet address..."
              disabled={withdrawingAsset !== null}
              spellCheck={false}
              autoComplete="off"
              className="mt-2 h-11 w-full rounded-[14px] border border-[#E8EAEC] bg-white px-3.5 text-[12.5px] font-medium text-[#0A0D12] placeholder:text-[#93979F] focus:border-[#0099FF] focus:outline-none disabled:opacity-60"
              style={{
                fontFamily:
                  "var(--font-mono, var(--font-geist-mono), monospace)",
              }}
            />

            {/* 1-Click Helper Chips */}
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {connectedWalletAddress ? (
                <button
                  type="button"
                  disabled={withdrawingAsset !== null}
                  onClick={() => {
                    setDestinationWallet(connectedWalletAddress);
                    setErrorMessage(null);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-[#0069E0] transition-colors hover:bg-[#F0F8FF] focus-visible:outline-2 focus-visible:outline-[#66B8FF]"
                  style={{ boxShadow: "0 0 0 1px #E8EAEC" }}
                >
                  <Wallet className="h-3 w-3" />
                  <span>
                    Connected ({truncateAddress(connectedWalletAddress, 4, 4)})
                  </span>
                </button>
              ) : null}

              {session?.walletAddress ? (
                <button
                  type="button"
                  disabled={withdrawingAsset !== null}
                  onClick={() => {
                    setDestinationWallet(session.walletAddress);
                    setErrorMessage(null);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#F0F8FF] px-3 py-1 text-[11px] font-semibold text-[#0069E0] transition-colors hover:bg-[#CCE7FF] focus-visible:outline-2 focus-visible:outline-[#66B8FF]"
                >
                  <span>Use My Card Address</span>
                  <span
                    className="text-[10.5px] opacity-80"
                    style={{
                      fontFamily:
                        "var(--font-mono, var(--font-geist-mono), monospace)",
                    }}
                  >
                    ({truncateAddress(session.walletAddress, 4, 4)})
                  </span>
                </button>
              ) : null}
            </div>
          </div>

          {/* Live Transfer Status Banner */}
          {withdrawingAsset ? (
            <div className="flex items-center gap-3 rounded-[20px] border border-[#CCE7FF] bg-[#F0F8FF] px-4 py-3.5">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#0069E0]" />
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#0A0D12]">
                  Sending {withdrawingAsset} to Solana Devnet L1 (~3s)...
                </p>
                <p className="text-[11.5px] font-medium text-[#535862]">
                  Settling directly to{" "}
                  {truncateAddress(trimmedDestination, 4, 4)}
                </p>
              </div>
            </div>
          ) : null}

          {/* Success Explorer Proof Banner */}
          {lastResult ? (
            <div className="rounded-[20px] bg-[#D3F6E3] p-4 text-[#065F46]">
              <div className="flex items-start gap-2.5">
                <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#065F46] text-white">
                  <Check className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[13.5px] font-semibold text-[#0A0D12]">
                    Withdrew {lastResult.amountFormatted} to Solana L1 ✓
                  </p>
                  <p className="mt-0.5 text-[11.5px] font-medium text-[#065F46]">
                    {getMethodLabel(lastResult.method)} · Sent to{" "}
                    <span
                      className="font-semibold"
                      style={{
                        fontFamily:
                          "var(--font-mono, var(--font-geist-mono), monospace)",
                      }}
                    >
                      {truncateAddress(lastResult.destinationWallet, 4, 4)}
                    </span>
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <a
                  href={lastResult.explorerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#065F46] px-3.5 py-1.5 text-[12px] font-semibold text-white transition-opacity hover:opacity-90"
                >
                  <span>View on Solana Explorer</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>

                <button
                  type="button"
                  onClick={() => void handleCopyTx(lastResult.txSignature)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[11.5px] font-semibold text-[#065F46] transition-colors hover:bg-[#FBFEFC]"
                  style={{
                    fontFamily:
                      "var(--font-mono, var(--font-geist-mono), monospace)",
                  }}
                >
                  {copiedTx ? (
                    <>
                      <Check className="h-3 w-3" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>{truncateAddress(lastResult.txSignature, 5, 5)}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : null}

          {/* Error Banner */}
          {errorMessage ? (
            <div className="flex items-start gap-2.5 rounded-[20px] bg-[#FFF2EB] p-3.5 text-[#9A3412]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F26110]" />
              <p className="text-[12.5px] leading-[1.4] font-medium">
                {errorMessage}
              </p>
            </div>
          ) : null}

          {/* Asset 1: Cash Balance (USDC) */}
          <div className="rounded-[24px] border border-[#E8EAEC] bg-[#F9FAFB] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] text-[14px] font-semibold text-white"
                  style={{
                    background:
                      "linear-gradient(180deg, #479DFF 11.43%, #0069E0 78.2%)",
                    boxShadow: "inset 0 2px 1px #80BBFF",
                  }}
                >
                  $
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[15px] font-semibold text-[#0A0D12]">
                      Cash Balance
                    </span>
                    <span className="rounded-full bg-[#F0F8FF] px-2 py-0.5 text-[10px] font-semibold text-[#0069E0]">
                      USDC
                    </span>
                  </div>
                  <p className="text-[12px] font-medium text-[#535862]">
                    TapMaybe Devnet Dollar
                  </p>
                </div>
              </div>

              <div className="text-right">
                <p
                  className="text-[18px] font-semibold text-[#0A0D12] tabular-nums"
                  style={{
                    fontFamily:
                      "var(--font-mono, var(--font-geist-mono), monospace)",
                  }}
                >
                  {formatMicroUsd(usdcMicro)}
                </p>
                <p className="text-[11px] font-medium text-[#6B7280] tabular-nums">
                  L1 Wallet: {l1UsdcFormatted}
                </p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <div className="relative min-w-[130px] flex-1">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[12px] font-semibold text-[#6B7280]">
                  $
                </span>
                <input
                  type="number"
                  min="0.01"
                  step="0.50"
                  value={usdcAmountInput}
                  onChange={(event) => setUsdcAmountInput(event.target.value)}
                  placeholder={`Max (${formatMicroUsd(usdcMicro).replace("$", "")})`}
                  disabled={withdrawingAsset !== null || usdcMicro <= 0}
                  aria-label="Custom USD withdrawal amount"
                  className="h-9 w-full rounded-[14px] border border-[#E8EAEC] bg-white pr-3 pl-7 text-[12.5px] font-medium text-[#0A0D12] placeholder:text-[#93979F] tabular-nums focus:border-[#0099FF] focus:outline-none disabled:opacity-55"
                  style={{
                    fontFamily:
                      "var(--font-mono, var(--font-geist-mono), monospace)",
                  }}
                />
              </div>

              <button
                type="button"
                onClick={() => void handleWithdraw("USDC")}
                disabled={
                  withdrawingAsset !== null ||
                  usdcMicro <= 0 ||
                  !destinationValid
                }
                className="inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[32px] px-4 text-[12.5px] font-semibold text-white transition-all duration-200 hover:-translate-y-[1px] hover:bg-[#232A38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] disabled:cursor-not-allowed disabled:opacity-50"
                style={{
                  backgroundColor: "var(--color-ink-cta, #181D27)",
                  boxShadow:
                    "var(--shadow-btn-primary, 0 1px 2px 0 rgba(10, 13, 18, 0.8), 0 0 0 1px #0A0D12)",
                }}
              >
                {withdrawingAsset === "USDC" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowUpRight className="h-3.5 w-3.5" />
                )}
                <span>Withdraw to L1</span>
              </button>
            </div>
          </div>

          {/* Asset 2: NVIDIA (NVDA / NVDAx) */}
          <div className="rounded-[24px] border border-[#E8EAEC] bg-[#F9FAFB] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <StockLogoBadge symbol="NVDAx" size="md" surface="dark" />
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[15px] font-semibold text-[#0A0D12]">
                      NVIDIA (NVDA)
                    </span>
                    <span className="rounded-full bg-[#F1E6FF] px-2 py-0.5 text-[10px] font-semibold text-[#6D28D9]">
                      NVDAx
                    </span>
                  </div>
                  <p className="text-[12px] font-medium text-[#535862]">
                    NVIDIA Corp. Fractional Shares
                  </p>
                </div>
              </div>

              <div className="text-right">
                <p
                  className="text-[16px] font-semibold text-[#0A0D12] tabular-nums"
                  style={{
                    fontFamily:
                      "var(--font-mono, var(--font-geist-mono), monospace)",
                  }}
                >
                  {formatMicroUsd(nvdax?.usdValueMicro ?? 0)}
                </p>
                <p
                  className="text-[11px] font-medium text-[#535862] tabular-nums"
                  style={{
                    fontFamily:
                      "var(--font-mono, var(--font-geist-mono), monospace)",
                  }}
                >
                  Shielded: {formatStockAmount(nvdax?.amountRaw ?? 0, "NVDAx")}
                </p>
                <p
                  className="text-[10.5px] font-medium text-[#6B7280] tabular-nums"
                  style={{
                    fontFamily:
                      "var(--font-mono, var(--font-geist-mono), monospace)",
                  }}
                >
                  L1: {formatStockAmount(l1NvdaxRaw, "NVDAx")}
                </p>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[#6B7280]">
                {(nvdax?.amountRaw ?? 0) > 0
                  ? "Ready to claim on Solana Devnet L1"
                  : "Tap checkout to earn free $0.50 NVDA rewards"}
              </span>
              <button
                type="button"
                onClick={() => void handleWithdraw("NVDAx")}
                disabled={
                  withdrawingAsset !== null ||
                  (nvdax?.amountRaw ?? 0) <= 0 ||
                  !destinationValid
                }
                className="inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[32px] px-4 text-[12.5px] font-semibold text-white transition-all duration-200 hover:-translate-y-[1px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] disabled:cursor-not-allowed disabled:opacity-50"
                style={{
                  background:
                    "linear-gradient(180deg, #479DFF 11.43%, #0069E0 78.2%)",
                  border: "1px solid #0069E0",
                  boxShadow: "inset 0 2px 1px 0 #80BBFF",
                }}
              >
                {withdrawingAsset === "NVDAx" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowUpRight className="h-3.5 w-3.5" />
                )}
                <span>Withdraw to L1</span>
              </button>
            </div>
          </div>

          {/* Asset 3: Cloudflare (NET / NETx) */}
          <div className="rounded-[24px] border border-[#E8EAEC] bg-[#F9FAFB] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <StockLogoBadge symbol="NETx" size="md" surface="dark" />
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[15px] font-semibold text-[#0A0D12]">
                      Cloudflare (NET)
                    </span>
                    <span className="rounded-full bg-[#F1E6FF] px-2 py-0.5 text-[10px] font-semibold text-[#6D28D9]">
                      NETx
                    </span>
                  </div>
                  <p className="text-[12px] font-medium text-[#535862]">
                    Cloudflare, Inc. Fractional Shares
                  </p>
                </div>
              </div>

              <div className="text-right">
                <p
                  className="text-[16px] font-semibold text-[#0A0D12] tabular-nums"
                  style={{
                    fontFamily:
                      "var(--font-mono, var(--font-geist-mono), monospace)",
                  }}
                >
                  {formatMicroUsd(netx?.usdValueMicro ?? 0)}
                </p>
                <p
                  className="text-[11px] font-medium text-[#535862] tabular-nums"
                  style={{
                    fontFamily:
                      "var(--font-mono, var(--font-geist-mono), monospace)",
                  }}
                >
                  Shielded: {formatStockAmount(netx?.amountRaw ?? 0, "NETx")}
                </p>
                <p
                  className="text-[10.5px] font-medium text-[#6B7280] tabular-nums"
                  style={{
                    fontFamily:
                      "var(--font-mono, var(--font-geist-mono), monospace)",
                  }}
                >
                  L1: {formatStockAmount(l1NetxRaw, "NETx")}
                </p>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[#6B7280]">
                {(netx?.amountRaw ?? 0) > 0
                  ? "Ready to claim on Solana Devnet L1"
                  : "Tap checkout to earn free $0.50 NET rewards"}
              </span>
              <button
                type="button"
                onClick={() => void handleWithdraw("NETx")}
                disabled={
                  withdrawingAsset !== null ||
                  (netx?.amountRaw ?? 0) <= 0 ||
                  !destinationValid
                }
                className="inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[32px] px-4 text-[12.5px] font-semibold text-white transition-all duration-200 hover:-translate-y-[1px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] disabled:cursor-not-allowed disabled:opacity-50"
                style={{
                  background:
                    "linear-gradient(180deg, #479DFF 11.43%, #0069E0 78.2%)",
                  border: "1px solid #0069E0",
                  boxShadow: "inset 0 2px 1px 0 #80BBFF",
                }}
              >
                {withdrawingAsset === "NETx" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowUpRight className="h-3.5 w-3.5" />
                )}
                <span>Withdraw to L1</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
