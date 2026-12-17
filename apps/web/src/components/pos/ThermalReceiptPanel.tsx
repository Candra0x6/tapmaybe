"use client";

import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  buildExplorerAddressUrl,
  formatLatencyMs,
  formatMicroUsd,
  formatStockAmount,
  truncateAddress,
  type ExecutionRail,
  type ProofOfWorkStackDTO,
  type ReceiptDTO,
} from "@tapmaybe/shared";
import {
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Shield,
  Sparkles,
} from "lucide-react";

export interface ThermalReceiptPanelProps {
  receipt: ReceiptDTO | null;
  recentReceipts: ReceiptDTO[];
  proofOfWork: ProofOfWorkStackDTO | null;
  isTapping: boolean;
  onInspectReceipt: (receipt: ReceiptDTO) => void;
}

function getRailBadgeLabel(rail: ExecutionRail): string {
  switch (rail) {
    case "tee_per":
      return "Intel TDX Shielded";
    case "er_asia":
      return "ER Fast Mode";
    case "devnet_l1":
      return "Solana L1 VRF";
  }
}

function formatReceiptTime(iso: string): string {
  try {
    const date = new Date(iso);
    return date.toLocaleTimeString("en-US", {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "--:--:--";
  }
}

function getOutcomeMiniBadge(receipt: ReceiptDTO): {
  label: string;
  bg: string;
  color: string;
} {
  if (receipt.outcome === "free_rebate") {
    return { label: "FREE $0", bg: "#D3F6E3", color: "#065F46" };
  }
  if (receipt.outcome === "stock_nvdax") {
    return { label: "+$0.50 NVDAx", bg: "#F1E6FF", color: "#6D28D9" };
  }
  if (receipt.outcome === "stock_netx") {
    return { label: "+$0.50 NETx", bg: "#F1E6FF", color: "#6D28D9" };
  }
  return {
    label: `PAID ${formatMicroUsd(receipt.accounting.buyerPaidUsdcMicro)}`,
    bg: "#EBF6FF",
    color: "#0069E0",
  };
}

function CopyableAddressRow({
  label,
  address,
  explorerUrl,
}: {
  label: string;
  address: string;
  explorerUrl: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  return (
    <div className="flex items-center justify-between gap-2 py-1.5 text-[11px]">
      <span className="truncate font-medium text-[#535862]">{label}</span>
      <div className="flex shrink-0 items-center gap-1.5">
        <span
          className="text-[#0A0D12] tabular-nums"
          style={{
            fontFamily: "var(--font-mono, var(--font-geist-mono), monospace)",
          }}
        >
          {truncateAddress(address, 4, 4)}
        </span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-[6px] text-[#6B7280] transition-colors hover:bg-[#EEF0F1] hover:text-[#0A0D12] focus-visible:outline-2 focus-visible:outline-[#66B8FF]"
          aria-label={`Copy ${label} address`}
          title={`Copy ${address}`}
        >
          {copied ? (
            <Check className="h-3 w-3 text-[#065F46]" />
          ) : (
            <Copy className="h-3 w-3" />
          )}
        </button>
        <a
          href={explorerUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-5 w-5 items-center justify-center rounded-[6px] text-[#0069E0] transition-colors hover:bg-[#F0F8FF] focus-visible:outline-2 focus-visible:outline-[#66B8FF]"
          aria-label={`View ${label} on Solana Explorer`}
          title="Open in Solana Explorer"
        >
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}

export function ThermalReceiptPanel({
  receipt,
  recentReceipts,
  proofOfWork,
  isTapping,
  onInspectReceipt,
}: ThermalReceiptPanelProps) {
  const [copiedSig, setCopiedSig] = useState(false);
  const [stackOpen, setStackOpen] = useState(false);

  const activeProofSig = receipt
    ? (receipt.proof.l1CommitSignature ?? receipt.proof.erCheckoutTxSignature)
    : null;

  const handleCopySignature = async () => {
    if (!activeProofSig) return;
    try {
      await navigator.clipboard.writeText(activeProofSig);
      setCopiedSig(true);
      setTimeout(() => setCopiedSig(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <aside
      aria-label="Digital Thermal Receipt and On-Chain Proof"
      className="flex h-full flex-col justify-between gap-3.5 rounded-[32px] p-4 sm:p-5"
      style={{
        backgroundColor: "var(--color-surface-card, #F9FAFB)",
      }}
    >
      <style>{`
        @keyframes tapmaybeReceiptSlide {
          0% { transform: translateY(-28px); opacity: 0; }
          100% { transform: translateY(0); opacity: 1; }
        }
        .tapmaybe-receipt-enter {
          animation: tapmaybeReceiptSlide 480ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        @media (prefers-reduced-motion: reduce) {
          .tapmaybe-receipt-enter {
            animation: none !important;
            transform: none !important;
            opacity: 1 !important;
          }
        }
      `}</style>

      {/* Top Section: Printer Header + Sliding Receipt Paper */}
      <div className="flex flex-col gap-3">
        {/* Header Row */}
        <div className="flex items-center justify-between gap-2">
          <h2
            className="text-[18px] font-medium tracking-[-0.02em] text-[#0A0D12]"
            style={{
              fontFamily:
                "var(--font-display, var(--font-dm-sans), sans-serif)",
            }}
          >
            Digital Receipt
          </h2>

          {!receipt ? (
            <span className="rounded-full bg-[#EEF0F1] px-2.5 py-0.5 text-[11px] font-semibold text-[#535862]">
              {isTapping ? "Printing..." : "Ready"}
            </span>
          ) : receipt.proof.explorerStatus === "committed" ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#D3F6E3] px-2.5 py-0.5 text-[11px] font-semibold text-[#065F46]">
              L1 Proof Anchored ✓
            </span>
          ) : receipt.proof.explorerStatus === "committing" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F0F8FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#0069E0]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#0099FF]" />
              Anchoring L1 proof...
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#0069E0]">
              ER Verified ✓
            </span>
          )}
        </div>

        {/* Physical Virtual Printer Slot */}
        <div
          aria-hidden="true"
          className="h-2.5 w-full rounded-full bg-[#E8EAEC]"
          style={{
            boxShadow: "inset 0 2px 4px rgba(10, 13, 18, 0.16)",
          }}
        />

        {/* Sliding Thermal Paper Area */}
        <div className="overflow-hidden px-1 pb-3">
          {!receipt ? (
            <div className="flex flex-col items-center justify-center rounded-[22px] border-[1.5px] border-dashed border-[#CED1D4] bg-white px-5 py-8 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F0F8FF]">
                <Sparkles
                  className={`h-5 w-5 text-[#0099FF] ${isTapping ? "animate-spin" : ""}`}
                />
              </div>
              <p className="mt-3 text-[14.5px] font-semibold text-[#0A0D12]">
                {isTapping ? "Drawing On-Chain VRF..." : "Ready to Print"}
              </p>
              <p className="mt-1 max-w-[230px] text-[12.5px] leading-[1.45] font-medium text-[#6B7280]">
                Tap the virtual card to receive a verifiable on-chain VRF
                receipt in &lt;1 second.
              </p>
            </div>
          ) : (
            <article
              key={receipt.id}
              aria-label={`Receipt ${receipt.receiptNumber}`}
              className="genie-thermal-paper tapmaybe-receipt-enter p-4"
            >
              {/* Receipt Meta Header */}
              <div
                className="flex items-start justify-between gap-2 text-[10.5px] text-[#6B7280]"
                style={{
                  fontFamily:
                    "var(--font-mono, var(--font-geist-mono), monospace)",
                }}
              >
                <div>
                  <p className="font-semibold text-[#0A0D12] uppercase">
                    {(receipt.shopName ?? "TAPMAYBE CAFE").toUpperCase()} • SOLANA
                    DEVNET
                  </p>
                  <p className="mt-0.5 tabular-nums">
                    {receipt.receiptNumber}
                    {receipt.orderId ? ` · #${receipt.orderId}` : ""} ·{" "}
                    {formatReceiptTime(receipt.createdAtIso)}
                  </p>
                </div>
                <span className="shrink-0 rounded-[6px] bg-[#F6F7F8] px-2 py-0.5 font-semibold text-[#535862] tabular-nums">
                  {formatLatencyMs(receipt.telemetry.totalLatencyMs)}
                </span>
              </div>

              <div className="my-2.5 border-t border-dashed border-[#E8EAEC]" />

              {/* Financial Line Items (Strict client.md Table 2 match) */}
              <div
                className="space-y-1.5 text-[12px] tabular-nums"
                style={{
                  fontFamily:
                    "var(--font-mono, var(--font-geist-mono), monospace)",
                }}
              >
                <div className="flex items-center justify-between gap-2 text-[#535862]">
                  <span>Item ({receipt.itemName})</span>
                  <span className="font-medium text-[#0A0D12]">
                    {formatMicroUsd(receipt.accounting.itemPriceUsdcMicro)}
                  </span>
                </div>

                {/* Branch A: Free Rebate */}
                {receipt.outcome === "free_rebate" ? (
                  <>
                    <div className="flex items-center justify-between gap-2 font-semibold text-[#065F46]">
                      <span>Instant Rebate</span>
                      <span>
                        -{formatMicroUsd(receipt.accounting.rebateUsdcMicro)}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between border-t border-[#EEF0F1] pt-2 text-[13.5px] font-semibold text-[#0A0D12]">
                      <span>TOTAL PAID</span>
                      <span className="rounded-full bg-[#D3F6E3] px-2.5 py-0.5 text-[#065F46]">
                        $0.00
                      </span>
                    </div>
                  </>
                ) : null}

                {/* Branch B: Stock Bonus (NVDAx / NETx) */}
                {(receipt.outcome === "stock_nvdax" ||
                  receipt.outcome === "stock_netx") &&
                receipt.stockReward ? (
                  <>
                    <div className="mt-2 flex items-center justify-between border-t border-[#EEF0F1] pt-2 text-[13.5px] font-semibold text-[#0A0D12]">
                      <span>TOTAL PAID</span>
                      <span>
                        {formatMicroUsd(receipt.accounting.buyerPaidUsdcMicro)}
                      </span>
                    </div>
                    <div className="mt-2 rounded-[12px] bg-[#F1E6FF] px-2.5 py-2 text-[11px] leading-[1.4] font-semibold text-[#5B21B6]">
                      REWARD: +
                      {formatMicroUsd(receipt.stockReward.usdValueMicro)}{" "}
                      {receipt.stockReward.symbol} (
                      {receipt.stockReward.companyName}) via Magic ATA
                      <div className="mt-0.5 text-[10.5px] font-medium text-[#6D28D9]">
                        +
                        {formatStockAmount(
                          receipt.stockReward.amountRaw,
                          receipt.stockReward.symbol,
                        )}{" "}
                        · 0 SOL rent
                      </div>
                    </div>
                  </>
                ) : null}

                {/* Branch C: Normal Shielded Paid */}
                {receipt.outcome === "normal_paid" ? (
                  <>
                    <div className="flex items-center justify-between gap-2 text-[#0069E0]">
                      <span>Pool Contribution (4%)</span>
                      <span>
                        {formatMicroUsd(
                          receipt.accounting.promoToPoolUsdcMicro,
                          { showPlus: true },
                        )}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[#6B7280]">
                      <span>Platform Fee (1%)</span>
                      <span>
                        {formatMicroUsd(receipt.accounting.platformFeeUsdcMicro)}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#EEF0F1] pt-2 text-[13px] font-semibold text-[#0A0D12]">
                      <span>TOTAL PAID</span>
                      <span className="text-right">
                        {formatMicroUsd(receipt.accounting.buyerPaidUsdcMicro)}{" "}
                        <span className="text-[11px] font-medium text-[#0069E0]">
                          (Shielded)
                        </span>
                      </span>
                    </div>
                  </>
                ) : null}
              </div>

              {/* Privacy & VRF Proof Metadata */}
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F0F8FF] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#0069E0]">
                  <Shield className="h-3 w-3" />
                  {getRailBadgeLabel(receipt.telemetry.executionRail)}
                </span>
                <span
                  className="inline-flex items-center rounded-full bg-[#F6F7F8] px-2.5 py-0.5 text-[10.5px] font-medium text-[#535862] tabular-nums"
                  style={{
                    fontFamily:
                      "var(--font-mono, var(--font-geist-mono), monospace)",
                  }}
                >
                  Roll #{receipt.vrf.roll}/100 ·{" "}
                  {receipt.vrf.randomnessHex.slice(0, 8)}
                </span>
              </div>

              {/* Scannable SVG QR Code + Verify Explorer Link */}
              <div className="mt-3 flex items-center gap-3 rounded-[16px] bg-[#F9FAFB] p-2.5">
                <a
                  href={receipt.proof.explorerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open Solana Devnet Explorer proof from QR code"
                  className="shrink-0 rounded-[10px] border border-[#EEF0F1] bg-white p-1.5 transition-transform duration-200 hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
                >
                  <QRCodeSVG
                    value={receipt.proof.explorerUrl}
                    size={68}
                    level="M"
                    bgColor="#FFFFFF"
                    fgColor="#0A0D12"
                    marginSize={1}
                    title={`Solana Explorer proof for ${receipt.receiptNumber}`}
                  />
                </a>

                <div className="min-w-0 flex-1">
                  <p className="text-[11.5px] font-semibold text-[#0A0D12]">
                    On-Chain VRF Proof
                  </p>
                  {activeProofSig ? (
                    <div className="mt-0.5 flex items-center gap-1">
                      <span
                        className="truncate text-[11px] text-[#6B7280] tabular-nums"
                        style={{
                          fontFamily:
                            "var(--font-mono, var(--font-geist-mono), monospace)",
                        }}
                      >
                        {truncateAddress(activeProofSig, 5, 5)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopySignature()}
                        className="inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-[#6B7280] hover:bg-[#EEF0F1] hover:text-[#0A0D12] focus-visible:outline-2 focus-visible:outline-[#66B8FF]"
                        aria-label="Copy transaction signature"
                        title="Copy signature"
                      >
                        {copiedSig ? (
                          <Check className="h-3 w-3 text-[#065F46]" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                    </div>
                  ) : null}

                  <a
                    href={receipt.proof.explorerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="genie-link-underline mt-1.5 inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#0069E0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
                  >
                    <span>Verify VRF on Explorer</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </article>
          )}
        </div>
      </div>

      {/* Bottom Section: Recent Verified Taps + Collapsible On-Chain Proof & Stack */}
      <div className="flex flex-col gap-3">
        {/* Recent Verified Taps Mini-Feed */}
        {recentReceipts.length > 0 ? (
          <div>
            <div className="flex items-center justify-between px-1 text-[11.5px] font-semibold text-[#6B7280]">
              <span>Recent Verified Taps</span>
              <span
                className="tabular-nums"
                style={{
                  fontFamily:
                    "var(--font-mono, var(--font-geist-mono), monospace)",
                }}
              >
                {recentReceipts.length}{" "}
                {recentReceipts.length === 1 ? "tap" : "taps"}
              </span>
            </div>

            <div className="mt-1.5 flex max-h-[132px] flex-col gap-1.5 overflow-y-auto p-1">
              {recentReceipts.slice(0, 6).map((item) => {
                const badge = getOutcomeMiniBadge(item);
                const isSelected = receipt?.id === item.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onInspectReceipt(item)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-[14px] bg-white px-3 py-2 text-left transition-all duration-150 hover:bg-[#F0F8FF] focus-visible:outline-2 focus-visible:outline-[#66B8FF]"
                    style={{
                      boxShadow: isSelected
                        ? "0 0 0 1.5px #0099FF"
                        : "0 1px 2px rgba(10, 13, 18, 0.04)",
                    }}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-semibold text-[#0A0D12]">
                        {item.itemName}
                      </p>
                      <p
                        className="text-[10.5px] text-[#6B7280] tabular-nums"
                        style={{
                          fontFamily:
                            "var(--font-mono, var(--font-geist-mono), monospace)",
                        }}
                      >
                        {item.receiptNumber} ·{" "}
                        {formatLatencyMs(item.telemetry.totalLatencyMs)}
                      </p>
                    </div>
                    <span
                      className="shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold tabular-nums"
                      style={{
                        backgroundColor: badge.bg,
                        color: badge.color,
                      }}
                    >
                      {badge.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Collapsible On-Chain Proof & Stack Drawer */}
        <div className="rounded-[20px] bg-white px-3.5 py-2.5">
          <button
            type="button"
            onClick={() => setStackOpen((open) => !open)}
            aria-expanded={stackOpen}
            className="flex w-full cursor-pointer items-center justify-between gap-2 text-left text-[12px] font-semibold text-[#0A0D12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
          >
            <span>On-Chain Proof &amp; Stack</span>
            <ChevronDown
              className={`h-4 w-4 text-[#6B7280] transition-transform duration-200 ${
                stackOpen ? "rotate-180" : ""
              }`}
              aria-hidden="true"
            />
          </button>

          {stackOpen ? (
            <div className="mt-2 divide-y divide-[#F4F5F6] border-t border-[#F4F5F6] pt-1">
              {proofOfWork ? (
                <>
                  <CopyableAddressRow
                    label="Program ID"
                    address={proofOfWork.programId}
                    explorerUrl={proofOfWork.programExplorerUrl}
                  />
                  <CopyableAddressRow
                    label="Relayer Wallet"
                    address={proofOfWork.relayerWallet}
                    explorerUrl={proofOfWork.relayerExplorerUrl}
                  />
                  <CopyableAddressRow
                    label="platformFeeAccount Vault"
                    address={proofOfWork.platformFeeAccount}
                    explorerUrl={proofOfWork.feeVaultExplorerUrl}
                  />
                  <CopyableAddressRow
                    label="Reward Pool PDA"
                    address={proofOfWork.rewardPoolPda}
                    explorerUrl={proofOfWork.rewardPoolExplorerUrl}
                  />
                  <CopyableAddressRow
                    label="tUSDC Mint"
                    address={proofOfWork.mints.usdc}
                    explorerUrl={buildExplorerAddressUrl(
                      proofOfWork.mints.usdc,
                    )}
                  />
                  <CopyableAddressRow
                    label="NVDAx Mint (NVIDIA)"
                    address={proofOfWork.mints.nvdax}
                    explorerUrl={buildExplorerAddressUrl(
                      proofOfWork.mints.nvdax,
                    )}
                  />
                  <CopyableAddressRow
                    label="NETx Mint (Cloudflare)"
                    address={proofOfWork.mints.netx}
                    explorerUrl={buildExplorerAddressUrl(
                      proofOfWork.mints.netx,
                    )}
                  />
                </>
              ) : (
                <p className="py-2 text-[11.5px] text-[#6B7280]">
                  Connecting to Solana Devnet proof manifest...
                </p>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </aside>
  );
}
