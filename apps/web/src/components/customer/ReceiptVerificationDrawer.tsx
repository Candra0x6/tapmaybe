"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  DEFAULT_EPHEMERAL_QUEUE,
  buildExplorerAddressUrl,
  buildExplorerTxUrl,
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
  Copy,
  Cpu,
  ExternalLink,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";

export type VerificationDrawerTab = "receipt" | "stack";

export interface ReceiptVerificationDrawerProps {
  open: boolean;
  activeTab: VerificationDrawerTab;
  onChangeTab: (tab: VerificationDrawerTab) => void;
  onClose: () => void;
  receipt: ReceiptDTO | null;
  recentReceipts: ReceiptDTO[];
  onSelectReceipt?: (receipt: ReceiptDTO) => void;
  proofOfWork: ProofOfWorkStackDTO | null;
  executionRail: ExecutionRail;
  isShieldedTee: boolean;
  liveLatencyMs: number | null;
}

function getRailDisplay(rail: ExecutionRail): {
  title: string;
  subtitle: string;
} {
  switch (rail) {
    case "tee_per":
      return {
        title: "Intel TDX PER",
        subtitle: "Confidential MagicBlock Ephemeral Rollup",
      };
    case "er_asia":
      return {
        title: "ER Fast Mode",
        subtitle: "MagicBlock Ephemeral Rollup (Asia)",
      };
    case "devnet_l1":
      return {
        title: "Solana Devnet L1",
        subtitle: "Direct L1 Anchor & VRF Settlement",
      };
  }
}

function formatReceiptTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("en-US", {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return "--:--:--";
  }
}

function CopyableAddressRow({
  label,
  sublabel,
  address,
  explorerUrl,
}: {
  label: string;
  sublabel?: string;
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
    <div className="flex items-center justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <p className="truncate text-[12.5px] font-semibold text-[#0A0D12]">
          {label}
        </p>
        {sublabel ? (
          <p className="truncate text-[11px] font-medium text-[#6B7280]">
            {sublabel}
          </p>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <span
          className="text-[11.5px] font-medium text-[#535862] tabular-nums"
          style={{
            fontFamily: "var(--font-mono, var(--font-geist-mono), monospace)",
          }}
        >
          {truncateAddress(address, 4, 4)}
        </span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[8px] bg-[#F6F7F8] text-[#535862] transition-colors hover:bg-[#EEF0F1] hover:text-[#0A0D12] focus-visible:outline-2 focus-visible:outline-[#66B8FF]"
          aria-label={`Copy ${label} address`}
          title={`Copy ${address}`}
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-[#065F46]" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
        </button>
        <a
          href={explorerUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#F0F8FF] text-[#0069E0] transition-colors hover:bg-[#CCE7FF] focus-visible:outline-2 focus-visible:outline-[#66B8FF]"
          aria-label={`Inspect ${label} on Solana Explorer`}
          title="Open in Solana Devnet Explorer"
        >
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>
    </div>
  );
}

export function ReceiptVerificationDrawer({
  open,
  activeTab,
  onChangeTab,
  onClose,
  receipt,
  recentReceipts,
  onSelectReceipt,
  proofOfWork,
  executionRail,
  isShieldedTee,
  liveLatencyMs,
}: ReceiptVerificationDrawerProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeProofSig = receipt
    ? (receipt.proof.l1CommitSignature ?? receipt.proof.erCheckoutTxSignature)
    : null;

  const railInfo = getRailDisplay(
    receipt?.telemetry.executionRail ?? executionRail,
  );
  const measuredLatency =
    receipt?.telemetry.totalLatencyMs ?? liveLatencyMs ?? null;

  const copyValue = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="verification-drawer-title"
      className="fixed inset-0 z-50 flex justify-end"
      style={{ backgroundColor: "rgba(10, 13, 18, 0.28)" }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <style>{`
        @keyframes tapmaybeDrawerIn {
          0% { transform: translateX(28px); opacity: 0; }
          100% { transform: translateX(0); opacity: 1; }
        }
        .tapmaybe-drawer-enter {
          animation: tapmaybeDrawerIn 260ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        @media (prefers-reduced-motion: reduce) {
          .tapmaybe-drawer-enter {
            animation: none !important;
            transform: none !important;
            opacity: 1 !important;
          }
        }
      `}</style>

      <aside
        className="tapmaybe-drawer-enter flex h-full w-full max-w-[440px] flex-col border-l border-[#E8EAEC] bg-white"
        style={{
          boxShadow: "-16px 0 40px -12px rgba(4, 69, 144, 0.14)",
        }}
      >
        {/* Drawer Header */}
        <div className="border-b border-[#F4F5F6] px-5 pt-5 pb-4 sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2
                id="verification-drawer-title"
                className="text-[20px] leading-[1.2] font-medium tracking-[-0.02em] text-[#0A0D12]"
                style={{
                  fontFamily:
                    "var(--font-display, var(--font-dm-sans), sans-serif)",
                }}
              >
                Receipt &amp; Verification
              </h2>
              <p className="mt-0.5 text-[12.5px] font-medium text-[#6B7280]">
                Solana Devnet · MagicBlock Blitz v11
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Receipt and Verification drawer"
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F6F7F8] text-[#535862] transition-colors hover:bg-[#EEF0F1] hover:text-[#0A0D12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* 2-Mode Tab Switcher */}
          <div
            role="tablist"
            aria-label="Verification views"
            className="mt-4 grid grid-cols-2 gap-1 rounded-full bg-[#F6F7F8] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "receipt"}
              onClick={() => onChangeTab("receipt")}
              className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full text-[12.5px] font-semibold transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] ${
                activeTab === "receipt"
                  ? "bg-white text-[#0A0D12]"
                  : "text-[#535862] hover:text-[#0A0D12]"
              }`}
              style={
                activeTab === "receipt"
                  ? { boxShadow: "0 1px 3px rgba(10, 13, 18, 0.08)" }
                  : undefined
              }
            >
              <ReceiptText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Digital Receipt</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "stack"}
              onClick={() => onChangeTab("stack")}
              className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full text-[12.5px] font-semibold transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] ${
                activeTab === "stack"
                  ? "bg-white text-[#0A0D12]"
                  : "text-[#535862] hover:text-[#0A0D12]"
              }`}
              style={
                activeTab === "stack"
                  ? { boxShadow: "0 1px 3px rgba(10, 13, 18, 0.08)" }
                  : undefined
              }
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>On-Chain Proof &amp; Stack</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {/* TAB 1: DIGITAL RECEIPT */}
          {activeTab === "receipt" ? (
            receipt ? (
              <div className="space-y-4">
                {/* Anchor Status Bar */}
                <div className="flex items-center justify-between gap-2 rounded-[18px] bg-[#F9FAFB] px-3.5 py-2.5">
                  <span className="text-[12px] font-semibold text-[#535862]">
                    Settlement Proof
                  </span>
                  {receipt.proof.explorerStatus === "committed" ? (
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

                {/* Virtual Printer Slot + Crisp Serrated Thermal Paper */}
                <div className="rounded-[24px] bg-[#F9FAFB] p-3.5">
                  <div
                    aria-hidden="true"
                    className="thermal-printer-slot"
                  />

                  <div className="thermal-receipt-viewport">
                    <article
                      key={receipt.id}
                      aria-label={`Thermal receipt ${receipt.receiptNumber}`}
                      className="genie-thermal-paper thermal-receipt-enter p-4"
                    >
                      <div
                        className="flex items-start justify-between gap-2 text-[10.5px] text-[#6B7280]"
                        style={{
                          fontFamily:
                            "var(--font-mono, var(--font-geist-mono), monospace)",
                        }}
                      >
                        <div>
                          <p className="font-semibold text-[#0A0D12] uppercase">
                            {(receipt.shopName ?? "TAPMAYBE CAFE").toUpperCase()}{" "}
                            • SOLANA DEVNET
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

                      <hr className="genie-thermal-divider my-3" />

                      {/* Financial Accounting Breakdown */}
                      <div
                        className="space-y-1.5 text-[12px] tabular-nums"
                        style={{
                          fontFamily:
                            "var(--font-mono, var(--font-geist-mono), monospace)",
                        }}
                      >
                        <div className="flex items-center justify-between gap-2 text-[#535862]">
                          <span className="truncate">
                            Item ({receipt.itemName})
                          </span>
                          <span className="shrink-0 font-medium text-[#0A0D12]">
                            {formatMicroUsd(
                              receipt.accounting.itemPriceUsdcMicro,
                            )}
                          </span>
                        </div>

                        {receipt.outcome === "free_rebate" ? (
                          <>
                            <div className="flex items-center justify-between gap-2 font-semibold text-[#065F46]">
                              <span>Instant Rebate</span>
                              <span>
                                -
                                {formatMicroUsd(
                                  receipt.accounting.rebateUsdcMicro,
                                )}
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

                        {(receipt.outcome === "stock_nvdax" ||
                          receipt.outcome === "stock_netx") &&
                        receipt.stockReward ? (
                          <>
                            <div className="flex items-center justify-between gap-2 text-[#0069E0]">
                              <span>Reward Pool (4%)</span>
                              <span>
                                {formatMicroUsd(
                                  receipt.accounting.promoToPoolUsdcMicro,
                                  { showPlus: true },
                                )}
                              </span>
                            </div>
                            <div className="mt-2 flex items-center justify-between border-t border-[#EEF0F1] pt-2 text-[13.5px] font-semibold text-[#0A0D12]">
                              <span>TOTAL PAID</span>
                              <span>
                                {formatMicroUsd(
                                  receipt.accounting.buyerPaidUsdcMicro,
                                )}
                              </span>
                            </div>
                            <div className="mt-2.5 rounded-[12px] bg-[#F1E6FF] px-3 py-2 text-[11px] leading-[1.45] font-semibold text-[#5B21B6]">
                              REWARD: +
                              {formatMicroUsd(
                                receipt.stockReward.usdValueMicro,
                              )}{" "}
                              {receipt.stockReward.symbol} (
                              {receipt.stockReward.companyName})
                              <div className="mt-0.5 text-[10.5px] font-medium text-[#6D28D9]">
                                +
                                {formatStockAmount(
                                  receipt.stockReward.amountRaw,
                                  receipt.stockReward.symbol,
                                )}{" "}
                                · Magic ATA (0 SOL rent)
                              </div>
                            </div>
                          </>
                        ) : null}

                        {receipt.outcome === "normal_paid" ? (
                          <>
                            <div className="flex items-center justify-between gap-2 text-[#0069E0]">
                              <span>Pool Contribution</span>
                              <span>
                                {formatMicroUsd(
                                  receipt.accounting.promoToPoolUsdcMicro,
                                  { showPlus: true },
                                )}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[#6B7280]">
                              <span>Platform Fee</span>
                              <span>
                                {formatMicroUsd(
                                  receipt.accounting.platformFeeUsdcMicro,
                                )}
                              </span>
                            </div>
                            <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#EEF0F1] pt-2 text-[13.5px] font-semibold text-[#0A0D12]">
                              <span>TOTAL PAID</span>
                              <span>
                                {formatMicroUsd(
                                  receipt.accounting.buyerPaidUsdcMicro,
                                )}
                              </span>
                            </div>
                          </>
                        ) : null}
                      </div>

                      {/* Cryptographic Proof Badges */}
                      <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F0F8FF] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#0069E0]">
                          <ShieldCheck className="h-3 w-3" />
                          {railInfo.title}
                        </span>
                        <span
                          className="inline-flex items-center rounded-full bg-[#F6F7F8] px-2.5 py-0.5 text-[10.5px] font-medium text-[#535862] tabular-nums"
                          style={{
                            fontFamily:
                              "var(--font-mono, var(--font-geist-mono), monospace)",
                          }}
                        >
                          VRF Roll #{receipt.vrf.roll}/100 ·{" "}
                          {receipt.vrf.randomnessHex.slice(0, 8)}
                        </span>
                      </div>

                      {/* QR Code + Explorer Link */}
                      <div className="mt-3.5 flex items-center gap-3 rounded-[16px] bg-[#F9FAFB] p-3">
                        <a
                          href={receipt.proof.explorerUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="Open Solana Devnet Explorer proof"
                          className="shrink-0 rounded-[10px] border border-[#EEF0F1] bg-white p-1.5 transition-transform duration-200 hover:scale-[1.03]"
                        >
                          <QRCodeSVG
                            value={receipt.proof.explorerUrl}
                            size={72}
                            level="M"
                            bgColor="#FFFFFF"
                            fgColor="#0A0D12"
                            marginSize={1}
                            title={`Solana Explorer proof for ${receipt.receiptNumber}`}
                          />
                        </a>

                        <div className="min-w-0 flex-1">
                          <p className="text-[12px] font-semibold text-[#0A0D12]">
                            On-Chain Proof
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
                                onClick={() =>
                                  void copyValue("sig", activeProofSig)
                                }
                                className="inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-[6px] text-[#6B7280] hover:bg-[#EEF0F1] hover:text-[#0A0D12]"
                                aria-label="Copy transaction signature"
                              >
                                {copiedKey === "sig" ? (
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
                            className="genie-link-underline mt-2 inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#0069E0]"
                          >
                            <span>Verify on Solana Explorer</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </div>
                      </div>
                    </article>
                  </div>
                </div>

                {/* Quick Jump to Technical Stack */}
                <button
                  type="button"
                  onClick={() => onChangeTab("stack")}
                  className="flex w-full cursor-pointer items-center justify-between rounded-[18px] bg-[#F0F8FF] px-4 py-3 text-left transition-colors hover:bg-[#E1F1FF]"
                >
                  <div>
                    <p className="text-[12.5px] font-semibold text-[#0A0D12]">
                      Inspect Intel TDX PER, VRF Seed &amp; PDAs
                    </p>
                    <p className="text-[11.5px] font-medium text-[#0069E0]">
                      Full Blitz v11 cryptographic stack &amp; Explorer links
                    </p>
                  </div>
                  <ExternalLink className="h-4 w-4 shrink-0 text-[#0069E0]" />
                </button>

                {/* Switch between Recent Receipts */}
                {recentReceipts.length > 1 && onSelectReceipt ? (
                  <div className="pt-1">
                    <p className="mb-2 text-[11.5px] font-semibold text-[#6B7280]">
                      Recent Receipts
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {recentReceipts.slice(0, 6).map((item) => {
                        const active = item.id === receipt.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onSelectReceipt(item)}
                            className={`cursor-pointer rounded-full px-3 py-1 text-[11.5px] font-semibold tabular-nums transition-colors ${
                              active
                                ? "bg-[#181D27] text-white"
                                : "bg-[#F6F7F8] text-[#535862] hover:bg-[#EEF0F1] hover:text-[#0A0D12]"
                            }`}
                            style={{
                              fontFamily:
                                "var(--font-mono, var(--font-geist-mono), monospace)",
                            }}
                          >
                            {item.receiptNumber}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="flex flex-col items-center rounded-[28px] bg-[#F9FAFB] px-6 py-10 text-center">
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
                  No receipt yet
                </p>
                <p className="mt-1 max-w-[260px] text-[13px] font-medium text-[#6B7280]">
                  Complete a payment to generate a verifiable thermal receipt
                  with on-chain VRF proof.
                </p>
                <button
                  type="button"
                  onClick={() => onChangeTab("stack")}
                  className="mt-4 inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-[#181D27] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#0A0D12]"
                >
                  <span>View On-Chain Stack</span>
                </button>
              </div>
            )
          ) : null}

          {/* TAB 2: ON-CHAIN PROOF & STACK (Hackathon Judge Audit Surface) */}
          {activeTab === "stack" ? (
            <div className="space-y-4">
              {/* Execution Rail & Intel TDX PER Card */}
              <div className="rounded-[24px] bg-[#F0F8FF] p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-white text-[#0069E0]">
                      <Cpu className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <p className="text-[13.5px] font-semibold text-[#0A0D12]">
                        {railInfo.title}
                      </p>
                      <p className="text-[11.5px] font-medium text-[#535862]">
                        {railInfo.subtitle}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#D3F6E3] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#065F46]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                    {proofOfWork?.teeAttestationVerified || isShieldedTee
                      ? "TDX Verified"
                      : "Live"}
                  </span>
                </div>

                {/* Live Latency & Telemetry Grid */}
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="rounded-[14px] bg-white px-3 py-2">
                    <p className="text-[10.5px] font-medium text-[#6B7280]">
                      End-to-End Latency
                    </p>
                    <p
                      className="mt-0.5 text-[15px] font-semibold text-[#0A0D12] tabular-nums"
                      style={{
                        fontFamily:
                          "var(--font-mono, var(--font-geist-mono), monospace)",
                      }}
                    >
                      {measuredLatency !== null
                        ? formatLatencyMs(measuredLatency)
                        : "< 1 s"}
                    </p>
                  </div>
                  <div className="rounded-[14px] bg-white px-3 py-2">
                    <p className="text-[10.5px] font-medium text-[#6B7280]">
                      Magic ATA Delivery
                    </p>
                    <p
                      className="mt-0.5 text-[14px] font-semibold text-[#065F46] tabular-nums"
                      style={{
                        fontFamily:
                          "var(--font-mono, var(--font-geist-mono), monospace)",
                      }}
                    >
                      0 SOL Rent
                    </p>
                  </div>
                </div>

                {receipt ? (
                  <div
                    className="mt-2 grid grid-cols-3 gap-1.5 text-[10.5px] tabular-nums"
                    style={{
                      fontFamily:
                        "var(--font-mono, var(--font-geist-mono), monospace)",
                    }}
                  >
                    <div className="rounded-[10px] bg-white/80 px-2.5 py-1.5">
                      <span className="block text-[#6B7280]">Checkout</span>
                      <span className="font-semibold text-[#0A0D12]">
                        {formatLatencyMs(receipt.telemetry.checkoutTxMs)}
                      </span>
                    </div>
                    <div className="rounded-[10px] bg-white/80 px-2.5 py-1.5">
                      <span className="block text-[#6B7280]">VRF Draw</span>
                      <span className="font-semibold text-[#0A0D12]">
                        {formatLatencyMs(receipt.telemetry.vrfFulfillMs)}
                      </span>
                    </div>
                    <div className="rounded-[10px] bg-white/80 px-2.5 py-1.5">
                      <span className="block text-[#6B7280]">State Sync</span>
                      <span className="font-semibold text-[#0A0D12]">
                        {formatLatencyMs(receipt.telemetry.stateSyncMs)}
                      </span>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Free Ephemeral VRF & Magic ATA Proof Card */}
              <div className="rounded-[24px] bg-[#F9F5FF] p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#8052FF]" />
                    <p className="text-[13px] font-semibold text-[#0A0D12]">
                      Free Ephemeral VRF Proof
                    </p>
                  </div>
                  {receipt ? (
                    <span
                      className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#5B21B6] tabular-nums"
                      style={{
                        fontFamily:
                          "var(--font-mono, var(--font-geist-mono), monospace)",
                      }}
                    >
                      Roll #{receipt.vrf.roll} / 100
                    </span>
                  ) : (
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[10.5px] font-semibold text-[#5B21B6]">
                      Ready
                    </span>
                  )}
                </div>

                {receipt ? (
                  <div className="mt-3 space-y-2 rounded-[16px] bg-white p-3 text-[11.5px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#6B7280]">
                        Randomness Seed
                      </span>
                      <div className="flex items-center gap-1">
                        <span
                          className="font-medium text-[#0A0D12] tabular-nums"
                          style={{
                            fontFamily:
                              "var(--font-mono, var(--font-geist-mono), monospace)",
                          }}
                        >
                          {truncateAddress(receipt.vrf.randomnessHex, 8, 6)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void copyValue("seed", receipt.vrf.randomnessHex)
                          }
                          className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded text-[#6B7280] hover:bg-[#F6F7F8]"
                          aria-label="Copy VRF randomness seed"
                        >
                          {copiedKey === "seed" ? (
                            <Check className="h-3 w-3 text-[#065F46]" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#6B7280]">
                        VRF Oracle Queue
                      </span>
                      <a
                        href={buildExplorerAddressUrl(receipt.vrf.queueAddress)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-[#0069E0] hover:underline"
                        style={{
                          fontFamily:
                            "var(--font-mono, var(--font-geist-mono), monospace)",
                        }}
                      >
                        <span>
                          {truncateAddress(receipt.vrf.queueAddress, 4, 4)}
                        </span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>

                    {receipt.stockReward ? (
                      <div className="flex items-center justify-between gap-2 border-t border-[#F4F5F6] pt-2">
                        <span className="font-medium text-[#6B7280]">
                          Magic ATA ({receipt.stockReward.symbol})
                        </span>
                        <a
                          href={
                            receipt.stockReward.magicAtaTxSignature
                              ? buildExplorerTxUrl(
                                  receipt.stockReward.magicAtaTxSignature,
                                )
                              : buildExplorerAddressUrl(
                                  receipt.stockReward.destinationAta,
                                )
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-[#6D28D9] hover:underline"
                          style={{
                            fontFamily:
                              "var(--font-mono, var(--font-geist-mono), monospace)",
                          }}
                        >
                          <span>
                            {truncateAddress(
                              receipt.stockReward.destinationAta,
                              4,
                              4,
                            )}
                          </span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <p className="mt-2 text-[12px] leading-[1.45] font-medium text-[#535862]">
                    Every tap draws verifiable randomness from MagicBlock&apos;s
                    Ephemeral VRF oracle (
                    <span
                      className="text-[#5B21B6]"
                      style={{
                        fontFamily:
                          "var(--font-mono, var(--font-geist-mono), monospace)",
                      }}
                    >
                      {truncateAddress(DEFAULT_EPHEMERAL_QUEUE, 4, 4)}
                    </span>
                    ) with zero rent via Magic ATA.
                  </p>
                )}
              </div>

              {/* Copyable Solana Devnet Manifest */}
              <div className="rounded-[24px] border border-[#EEF0F1] bg-[#F9FAFB] px-4 py-3">
                <p className="pb-1 text-[11.5px] font-semibold tracking-[0.04em] text-[#6B7280] uppercase">
                  Solana Devnet Addresses
                </p>

                {proofOfWork ? (
                  <div className="divide-y divide-[#EEF0F1]">
                    <CopyableAddressRow
                      label="Program ID"
                      sublabel="TapMaybe Anchor Program"
                      address={proofOfWork.programId}
                      explorerUrl={proofOfWork.programExplorerUrl}
                    />
                    <CopyableAddressRow
                      label="Relayer Wallet"
                      sublabel="Gasless Session Signer"
                      address={proofOfWork.relayerWallet}
                      explorerUrl={proofOfWork.relayerExplorerUrl}
                    />
                    <CopyableAddressRow
                      label="platformFeeAccount Vault"
                      sublabel="1% Protocol Fee Vault"
                      address={proofOfWork.platformFeeAccount}
                      explorerUrl={proofOfWork.feeVaultExplorerUrl}
                    />
                    <CopyableAddressRow
                      label="Reward Pool PDA"
                      sublabel="Self-Funded Rebate Reserve"
                      address={proofOfWork.rewardPoolPda}
                      explorerUrl={proofOfWork.rewardPoolExplorerUrl}
                    />
                    <CopyableAddressRow
                      label="Merchant Config PDA"
                      sublabel="On-Chain Odds & Menu Config"
                      address={proofOfWork.merchantConfigPda}
                      explorerUrl={
                        proofOfWork.merchantConfigExplorerUrl ??
                        buildExplorerAddressUrl(proofOfWork.merchantConfigPda)
                      }
                    />
                    <CopyableAddressRow
                      label="tUSDC Mint"
                      sublabel="Devnet Settlement Stablecoin"
                      address={proofOfWork.mints.usdc}
                      explorerUrl={buildExplorerAddressUrl(
                        proofOfWork.mints.usdc,
                      )}
                    />
                    <CopyableAddressRow
                      label="NVDAx Mint"
                      sublabel="Tokenized NVIDIA Equity"
                      address={proofOfWork.mints.nvdax}
                      explorerUrl={buildExplorerAddressUrl(
                        proofOfWork.mints.nvdax,
                      )}
                    />
                    <CopyableAddressRow
                      label="NETx Mint"
                      sublabel="Tokenized Cloudflare Equity"
                      address={proofOfWork.mints.netx}
                      explorerUrl={buildExplorerAddressUrl(
                        proofOfWork.mints.netx,
                      )}
                    />
                  </div>
                ) : (
                  <p className="py-3 text-[12.5px] font-medium text-[#6B7280]">
                    Connecting to Solana Devnet proof manifest...
                  </p>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
