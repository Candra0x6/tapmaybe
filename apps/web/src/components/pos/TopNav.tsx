"use client";

import { useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import {
  formatLatencyMs,
  truncateAddress,
  type ExecutionRail,
  type SessionMode,
} from "@tapmaybe/shared";
import { LogOut, Wallet } from "lucide-react";

export type ActivePosView = "customer" | "merchant";

export interface TopNavProps {
  activeView: ActivePosView;
  onChangeView: (view: ActivePosView) => void;
  hasPendingMerchantOrder?: boolean;
  executionRail: ExecutionRail;
  isShieldedTee: boolean;
  liveLatencyMs: number | null;
  sessionMode: SessionMode;
  connectedWalletAddress: string | null;
  isSwitchingMode: boolean;
  onSwitchToDemoCard: () => void;
  onSwitchToConnectedWallet: () => void;
}

function getRailShortLabel(rail: ExecutionRail): string {
  switch (rail) {
    case "tee_per":
      return "Intel TDX PER";
    case "er_asia":
      return "ER Fast Mode";
    case "devnet_l1":
      return "Solana L1 VRF";
  }
}

export function TopNav({
  activeView,
  onChangeView,
  hasPendingMerchantOrder = false,
  executionRail,
  isShieldedTee,
  liveLatencyMs,
  sessionMode,
  connectedWalletAddress,
  isSwitchingMode,
  onSwitchToDemoCard,
  onSwitchToConnectedWallet,
}: TopNavProps) {
  const { disconnect } = useWallet();
  const { setVisible } = useWalletModal();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const safeConnectedAddress = mounted ? connectedWalletAddress : null;
  const railLabel = getRailShortLabel(executionRail);

  return (
    <header className="w-full px-2.5 pt-2.5 sm:px-5 sm:pt-4 lg:px-6">
      <nav
        aria-label="TapMaybe POS Navigation"
        className="mx-auto flex h-[56px] w-full max-w-[1320px] items-center justify-between gap-1.5 rounded-[32px] bg-white px-2.5 sm:h-[64px] sm:gap-3 sm:px-6"
        style={{
          boxShadow:
            "var(--shadow-nav, 0 1px 1px #F4F5F6, 0 8px 24px -8px rgba(4, 69, 144, 0.06))",
        }}
      >
        {/* Left: TapMaybe Brand Mark */}
        <div className="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2.5">
          <div
            aria-hidden="true"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[9px] sm:h-8 sm:w-8 sm:rounded-[10px]"
            style={{
              background:
                "var(--grad-card-3d-blue, linear-gradient(180deg, #479DFF 11.43%, #0069E0 78.2%))",
              border: "1px solid var(--color-accent-blue, #0069E0)",
              boxShadow:
                "inset 0 2px 1px 0 var(--color-accent-blue-sheen, #80BBFF), 0 4px 10px -2px rgba(0, 105, 224, 0.28)",
            }}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 20 20"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="sm:h-[18px] sm:w-[18px]"
            >
              <rect
                x="2.25"
                y="4.25"
                width="15.5"
                height="11.5"
                rx="3"
                stroke="#FFFFFF"
                strokeWidth="1.4"
                strokeOpacity="0.92"
              />
              <path
                d="M10 6.75L10.72 8.78L12.75 9.5L10.72 10.22L10 12.25L9.28 10.22L7.25 9.5L9.28 8.78L10 6.75Z"
                fill="#FFFFFF"
              />
            </svg>
          </div>
          <span
            className="shrink-0 text-[15px] font-medium tracking-[-0.02em] text-[#0A0D12] sm:text-[20px]"
            style={{
              fontFamily:
                "var(--font-display, var(--font-dm-sans), sans-serif)",
            }}
          >
            TapMaybe
          </span>
          <span
            className="hidden rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-[0.02em] lg:inline-flex"
            style={{
              backgroundColor: "var(--color-pastel-sky-ice, #F0F8FF)",
              color: "var(--color-accent-blue, #0069E0)",
            }}
          >
            Blitz v11
          </span>
        </div>

        {/* Center-Left: Genie View Mode Switcher Pill (Customer Pay | Merchant POS) */}
        <div
          role="tablist"
          aria-label="POS View Mode"
          className="inline-flex shrink-0 items-center rounded-full bg-[#F6F7F8] p-0.5 sm:p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeView === "customer"}
            onClick={() => onChangeView("customer")}
            className={`relative inline-flex cursor-pointer items-center justify-center rounded-full px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] sm:px-3.5 sm:py-1.5 sm:text-[12.5px] ${
              activeView === "customer"
                ? "bg-white text-[#0A0D12]"
                : "text-[#535862] hover:text-[#0A0D12]"
            }`}
            style={
              activeView === "customer"
                ? { boxShadow: "0 1px 2px rgba(10, 13, 18, 0.08)" }
                : undefined
            }
          >
            <span className="sm:hidden">Customer</span>
            <span className="hidden sm:inline">Customer Pay</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeView === "merchant"}
            onClick={() => onChangeView("merchant")}
            className={`relative inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full px-2 py-1 text-[11px] font-semibold whitespace-nowrap transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] sm:px-3.5 sm:py-1.5 sm:text-[12.5px] ${
              activeView === "merchant"
                ? "bg-white text-[#0A0D12]"
                : "text-[#535862] hover:text-[#0A0D12]"
            }`}
            style={
              activeView === "merchant"
                ? { boxShadow: "0 1px 2px rgba(10, 13, 18, 0.08)" }
                : undefined
            }
          >
            <span className="sm:hidden">Merchant</span>
            <span className="hidden sm:inline">Merchant POS</span>
            {hasPendingMerchantOrder ? (
              <span
                aria-label="Active pending merchant bill"
                title="Active pending merchant bill"
                className="relative flex h-2 w-2 shrink-0"
              >
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#0099FF] opacity-65" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#0099FF]" />
              </span>
            ) : null}
          </button>
        </div>

        {/* Center-Right: Live MagicBlock Rail Telemetry Pill (Desktop xl+) */}
        <div
          className="hidden items-center gap-2 rounded-full px-3.5 py-1.5 xl:inline-flex"
          style={{
            backgroundColor: "var(--color-pastel-sky-ice, #F0F8FF)",
          }}
        >
          <span className="relative flex h-2 w-2 shrink-0">
            <span
              className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60"
              style={{
                backgroundColor: isShieldedTee ? "#10B981" : "#0099FF",
              }}
            />
            <span
              className="relative inline-flex h-2 w-2 rounded-full"
              style={{
                backgroundColor: isShieldedTee ? "#10B981" : "#0099FF",
              }}
            />
          </span>
          <span
            className="text-[12px] font-medium tracking-[-0.01em] whitespace-nowrap"
            style={{ color: "var(--color-ink-primary, #0A0D12)" }}
          >
            {railLabel}
          </span>
          {liveLatencyMs !== null ? (
            <>
              <span className="text-[#CED1D4]" aria-hidden="true">
                ·
              </span>
              <span
                className="text-[11.5px] font-medium whitespace-nowrap tabular-nums"
                style={{
                  fontFamily:
                    "var(--font-mono, var(--font-geist-mono), monospace)",
                  color: "var(--color-accent-blue, #0069E0)",
                }}
              >
                {formatLatencyMs(liveLatencyMs)}
              </span>
            </>
          ) : null}
          <span className="text-[#CED1D4]" aria-hidden="true">
            ·
          </span>
          <span
            className="text-[11.5px] font-semibold whitespace-nowrap"
            style={{ color: "var(--color-accent-blue, #0069E0)" }}
          >
            Free VRF
          </span>
        </div>

        {/* Right: Mode Indicator + Connect Wallet */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Mode indicator / switcher (Desktop lg+) */}
          {sessionMode === "demo" ? (
            <button
              type="button"
              onClick={
                safeConnectedAddress ? onSwitchToConnectedWallet : undefined
              }
              disabled={!safeConnectedAddress || isSwitchingMode}
              title={
                safeConnectedAddress
                  ? "Click to switch to connected Solana wallet"
                  : "Pre-funded Solana Devnet Judge Demo Card active"
              }
              className="hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold whitespace-nowrap transition-transform duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] lg:inline-flex"
              style={{
                backgroundColor: "var(--color-pastel-mint, #D3F6E3)",
                color: "var(--color-outcome-free-ink, #065F46)",
                cursor: safeConnectedAddress ? "pointer" : "default",
              }}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
              Judge Demo Card
            </button>
          ) : (
            <button
              type="button"
              onClick={onSwitchToDemoCard}
              disabled={isSwitchingMode}
              className="hidden cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold whitespace-nowrap transition-colors duration-200 hover:bg-[#EEF0F1] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] disabled:opacity-60 lg:inline-flex"
              style={{
                backgroundColor: "var(--color-surface-muted, #F6F7F8)",
                color: "var(--color-ink-primary, #0A0D12)",
              }}
            >
              Use Demo Card
            </button>
          )}

          {/* Wallet Connect / Connected Pill */}
          {safeConnectedAddress ? (
            <div className="flex items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                onClick={() => setVisible(true)}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[14px] bg-white px-2 text-[11.5px] font-semibold whitespace-nowrap text-[#0A0D12] transition-transform duration-200 hover:-translate-y-[1px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] sm:h-9 sm:gap-2 sm:rounded-[16px] sm:px-3 sm:text-[13px]"
                style={{
                  boxShadow:
                    "var(--shadow-btn-light, 0 1px 2px 0 rgba(113, 118, 128, 0.12), 0 0 0 1px rgba(239, 240, 241, 0.8))",
                }}
                aria-label="Change connected Solana wallet"
              >
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#10B981]" />
                <span
                  className="tabular-nums"
                  style={{
                    fontFamily:
                      "var(--font-mono, var(--font-geist-mono), monospace)",
                  }}
                >
                  <span className="sm:hidden">
                    {truncateAddress(safeConnectedAddress, 3, 3)}
                  </span>
                  <span className="hidden sm:inline">
                    {truncateAddress(safeConnectedAddress, 4, 4)}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void disconnect();
                  onSwitchToDemoCard();
                }}
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[12px] bg-[#F6F7F8] text-[#535862] transition-colors duration-200 hover:bg-[#EEF0F1] hover:text-[#0A0D12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] sm:h-9 sm:w-9 sm:rounded-[14px]"
                aria-label="Disconnect wallet and return to Judge Demo Card"
                title="Disconnect wallet"
              >
                <LogOut className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setVisible(true)}
              className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-[14px] px-2.5 text-[11px] font-semibold whitespace-nowrap text-white transition-all duration-200 hover:-translate-y-[1px] hover:bg-[#232A38] active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] sm:h-9 sm:gap-2 sm:rounded-[16px] sm:px-4 sm:text-[13px]"
              style={{
                backgroundColor: "var(--color-ink-cta, #181D27)",
                boxShadow:
                  "var(--shadow-btn-primary, 0 1px 2px 0 rgba(10, 13, 18, 0.8), 0 0 0 1px #0A0D12)",
              }}
            >
              <Wallet className="hidden h-3.5 w-3.5 sm:block" aria-hidden="true" />
              <span>Connect Wallet</span>
            </button>
          )}
        </div>
      </nav>
    </header>
  );
}
