"use client";

import { useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  formatLatencyMs,
  formatMicroUsd,
  type MerchantOrderDTO,
  type ReceiptDTO,
} from "@tapmaybe/shared";
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Plus,
  ShieldCheck,
  Smartphone,
  X,
} from "lucide-react";
import { getOutcomeDisplayMeta } from "./merchantHelpers";
import { playMerchantPaid } from "@/lib/soundEffects";

export interface ChargeQrModalProps {
  order: MerchantOrderDTO | null;
  open: boolean;
  onClose: () => void;
  onStartNewSale: () => void;
  onPayOnThisDevice?: (orderId: string) => void;
}

function getPaidHeaderBg(receipt?: ReceiptDTO): string {
  if (!receipt || receipt.outcome === "free_rebate") {
    return "#D3F6E3";
  }
  if (
    receipt.outcome === "stock_nvdax" ||
    receipt.outcome === "stock_netx"
  ) {
    return "#F1E6FF";
  }
  return "#EBF6FF";
}

export function ChargeQrModal({
  order,
  open,
  onClose,
  onStartNewSale,
  onPayOnThisDevice,
}: ChargeQrModalProps) {
  const [origin, setOrigin] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);
  const lastPaidChimeOrderRef = useRef<string | null>(null);

  useEffect(() => {
    if (
      open &&
      order &&
      order.status === "paid" &&
      lastPaidChimeOrderRef.current !== order.orderId
    ) {
      lastPaidChimeOrderRef.current = order.orderId;
      playMerchantPaid();
    }
  }, [open, order]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  useEffect(() => {
    setCopiedLink(false);
  }, [order?.orderId]);

  useEffect(() => {
    if (!open || !order) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (order.status === "paid" || order.status === "expired") {
          onStartNewSale();
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, order, onClose, onStartNewSale]);

  if (!open || !order) {
    return null;
  }

  const payUrl = origin ? `${origin}${order.payPath}` : order.payPath;
  const receipt = order.receipt;
  const outcomeMeta = receipt ? getOutcomeDisplayMeta(receipt) : null;

  const handleCopyLink = async () => {
    if (!payUrl) return;
    try {
      await navigator.clipboard.writeText(payUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="charge-qr-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(10, 13, 18, 0.32)" }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          if (order.status === "paid" || order.status === "expired") {
            onStartNewSale();
          } else {
            onClose();
          }
        }
      }}
    >
      <div
        className="stage-reveal-pop relative w-full max-w-[460px] overflow-hidden rounded-[32px] bg-white"
        style={{
          boxShadow:
            "0 24px 56px -12px rgba(4, 69, 144, 0.22), 0 0 0 1px #EEF0F1",
        }}
      >
        {/* ===============================================================
            STATE 1: PENDING PAYMENT (SKY ICE HEADER + SCANNABLE QR)
           =============================================================== */}
        {order.status === "pending" ? (
          <>
            <div className="bg-[#EBF6FF] px-6 pt-5 pb-6">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-[13.5px] font-semibold text-[#0A0D12]">
                    {order.shopName}
                  </span>
                  <span
                    className="shrink-0 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#535862] tabular-nums"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    #{order.orderId}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Minimize QR terminal"
                  className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-[#535862] transition-colors hover:text-[#0A0D12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 flex flex-col items-center text-center">
                <div className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-[12.5px] font-semibold text-[#0069E0]">
                  <span className="genie-status-pulse" aria-hidden="true" />
                  <span>Waiting for customer tap...</span>
                </div>

                <h2
                  id="charge-qr-modal-title"
                  className="mt-3.5 text-[42px] leading-none font-medium tracking-[-0.02em] text-[#0A0D12] tabular-nums"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {order.amountFormatted}
                </h2>
                <p className="mt-1.5 max-w-full truncate text-[14px] font-medium text-[#535862]">
                  {order.label}
                </p>
              </div>
            </div>

            <div className="px-6 pt-6 pb-6">
              {/* Crisp White QR Container */}
              <div className="flex flex-col items-center">
                <div className="inline-flex flex-col items-center rounded-[24px] border border-[#E8EAEC] bg-white p-5">
                  <QRCodeSVG
                    value={payUrl}
                    size={220}
                    bgColor="#FFFFFF"
                    fgColor="#0A0D12"
                    level="M"
                  />
                </div>
                <p className="mt-3 text-[12.5px] font-medium text-[#6B7280]">
                  Scan with any smartphone camera to pay &amp; roll instant rewards
                </p>
              </div>

              {/* Primary + Secondary Actions */}
              <div className="mt-5 space-y-2.5">
                {onPayOnThisDevice ? (
                  <button
                    type="button"
                    onClick={() => onPayOnThisDevice(order.orderId)}
                    className="genie-btn-obsidian h-12 w-full"
                  >
                    <Smartphone className="h-4 w-4" aria-hidden="true" />
                    <span>Pay on This Device</span>
                  </button>
                ) : (
                  <a
                    href={order.payPath}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="genie-btn-obsidian h-12 w-full no-underline"
                  >
                    <Smartphone className="h-4 w-4" aria-hidden="true" />
                    <span>Open Customer Pay Page</span>
                    <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  </a>
                )}

                <div className="grid grid-cols-1 gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    className="genie-btn-secondary h-10 w-full text-[13px]"
                  >
                    {copiedLink ? (
                      <>
                        <Check
                          className="h-3.5 w-3.5 text-[#0E9F6E]"
                          aria-hidden="true"
                        />
                        <span className="text-[#065F46]">
                          Payment Link Copied
                        </span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy Bill Payment Link</span>
                      </>
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="mt-1 w-full cursor-pointer rounded-full py-2 text-center text-[13px] font-medium text-[#6B7280] transition-colors hover:text-[#0A0D12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
                >
                  Cancel / Minimize
                </button>
              </div>
            </div>
          </>
        ) : null}

        {/* ===============================================================
            STATE 2: PAID CELEBRATION (AUTO-MORPHS LIVE ON PAYMENT)
           =============================================================== */}
        {order.status === "paid" ? (
          <>
            <div
              className="relative overflow-hidden px-6 pt-6 pb-6 text-center"
              style={{ backgroundColor: getPaidHeaderBg(receipt) }}
            >
              <button
                type="button"
                onClick={onStartNewSale}
                aria-label="Close payment receipt"
                className="absolute top-4 right-4 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/90 text-[#535862] transition-colors hover:bg-white hover:text-[#0A0D12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
              >
                <X className="h-4 w-4" />
              </button>

              {/* Animated Emerald Checkmark */}
              <div className="relative mx-auto flex h-14 w-14 items-center justify-center">
                {receipt &&
                (receipt.outcome === "free_rebate" ||
                  receipt.outcome === "stock_nvdax" ||
                  receipt.outcome === "stock_netx") ? (
                  <div className="sparkle-burst" aria-hidden="true">
                    <span className="sparkle-dot sparkle-dot--mint" />
                    <span className="sparkle-dot sparkle-dot--sky" />
                    <span className="sparkle-dot sparkle-dot--violet" />
                    <span className="sparkle-dot sparkle-dot--mint" />
                  </div>
                ) : null}

                <div
                  className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-[#0E9F6E]"
                  style={{
                    boxShadow: "0 8px 20px -6px rgba(6, 95, 70, 0.22)",
                  }}
                >
                  <svg
                    width="28"
                    height="28"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M5.5 12.5L10 17L18.5 7.5"
                      className="shield-check-path"
                    />
                  </svg>
                </div>
              </div>

              <h2
                id="charge-qr-modal-title"
                className="mt-4 text-[20px] leading-snug font-medium tracking-[-0.02em] whitespace-nowrap text-[#0A0D12] sm:text-[25px]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Payment Received — {order.amountFormatted}
              </h2>

              <p className="mt-1.5 truncate text-[13.5px] font-medium text-[#535862]">
                {order.label}
                {receipt ? (
                  <span
                    className="ml-2 text-[12px] text-[#6B7280] tabular-nums"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    · {formatLatencyMs(receipt.telemetry.totalLatencyMs)}
                  </span>
                ) : null}
              </p>
            </div>

            <div className="px-6 pt-5 pb-6">
              {receipt && outcomeMeta ? (
                <div className="space-y-3.5 rounded-[24px] border border-[#EEF0F1] bg-[#F9FAFB] p-4">
                  {/* Merchant Payout */}
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[13px] font-semibold text-[#0A0D12]">
                        Merchant Payout
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-[12px] font-medium text-[#6B7280]">
                        <ShieldCheck
                          className="h-3.5 w-3.5 shrink-0 text-[#0E9F6E]"
                          aria-hidden="true"
                        />
                        <span>
                          100% protected even when customer wins Free
                        </span>
                      </p>
                    </div>
                    <span
                      className="shrink-0 text-[18px] font-semibold text-[#065F46] tabular-nums"
                      style={{ fontFamily: "var(--font-mono)" }}
                    >
                      {formatMicroUsd(receipt.accounting.merchantNetUsdcMicro, {
                        showPlus: true,
                      })}
                    </span>
                  </div>

                  <hr className="genie-thermal-divider" />

                  {/* Customer Reward */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-[#0A0D12]">
                        Customer Reward
                      </p>
                      <p className="mt-0.5 text-[12px] font-medium text-[#6B7280]">
                        {outcomeMeta.detail}
                      </p>
                    </div>
                    <span
                      className="shrink-0 rounded-full px-3 py-1 text-[11.5px] font-semibold whitespace-nowrap"
                      style={{
                        backgroundColor: outcomeMeta.bg,
                        color: outcomeMeta.ink,
                      }}
                    >
                      {outcomeMeta.label}
                    </span>
                  </div>

                  <hr className="genie-thermal-divider" />

                  {/* On-Chain Proof Link */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                    <span
                      className="font-medium text-[#6B7280] tabular-nums"
                      style={{ fontFamily: "var(--font-mono)" }}
                    >
                      {receipt.receiptNumber} · Roll #{receipt.vrf.roll}
                    </span>
                    <a
                      href={receipt.proof.explorerUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="genie-link-underline font-semibold text-[#0069E0]"
                    >
                      <span>Verified on Solana Explorer</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </div>
              ) : (
                <div className="rounded-[24px] bg-[#F9FAFB] p-4 text-center text-[13.5px] font-medium text-[#535862]">
                  Order #{order.orderId} has settled on Solana Devnet.
                </div>
              )}

              <button
                type="button"
                onClick={onStartNewSale}
                className="genie-btn-obsidian mt-5 h-12 w-full"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Start New Sale</span>
              </button>
            </div>
          </>
        ) : null}

        {/* ===============================================================
            STATE 3: EXPIRED ORDER
           =============================================================== */}
        {order.status === "expired" ? (
          <>
            <div className="bg-[#FFF2EB] px-6 pt-6 pb-6 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#F26110]">
                <AlertCircle className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2
                id="charge-qr-modal-title"
                className="mt-3.5 text-[24px] font-medium tracking-[-0.02em] text-[#0A0D12]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Payment Link Expired
              </h2>
              <p className="mt-1 text-[13.5px] font-medium text-[#9A3412]">
                Order #{order.orderId} ({order.amountFormatted}) passed its
                checkout window.
              </p>
            </div>

            <div className="px-6 py-6">
              <button
                type="button"
                onClick={onStartNewSale}
                className="genie-btn-obsidian h-12 w-full"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Start New Sale</span>
              </button>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
