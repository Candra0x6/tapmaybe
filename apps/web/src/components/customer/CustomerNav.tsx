"use client";

import { useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import {
  DEFAULT_SHOP_NAME,
  DEFAULT_STOREFRONT_BRANDING,
  truncateAddress,
  type StockSymbol,
  type StorefrontBrandingDTO,
} from "@tapmaybe/shared";
import { LogOut, Volume2, VolumeX, Wallet } from "lucide-react";
import {
  isSoundMuted,
  subscribeSoundMute,
  toggleSoundMuted,
} from "@/lib/soundEffects";
import { StorefrontIconBadge } from "@/components/pos/StorefrontIconBadge";

export type CustomerTab = "pay" | "wallet";

export interface CustomerNavProps {
  shopName?: string;
  branding?: StorefrontBrandingDTO;
  activeTab: CustomerTab;
  onChangeTab: (tab: CustomerTab) => void;
  hasStockRewards?: boolean;
  stockPulseSymbol?: StockSymbol | null;
  connectedWalletAddress: string | null;
}

export function CustomerNav({
  shopName = DEFAULT_SHOP_NAME,
  branding = DEFAULT_STOREFRONT_BRANDING,
  activeTab,
  onChangeTab,
  hasStockRewards = false,
  stockPulseSymbol = null,
  connectedWalletAddress,
}: CustomerNavProps) {
  const { disconnect } = useWallet();
  const { setVisible } = useWalletModal();
  const [mounted, setMounted] = useState(false);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setMuted(isSoundMuted());
    return subscribeSoundMute(setMuted);
  }, []);

  const safeConnectedAddress = mounted ? connectedWalletAddress : null;

  return (
    <header className="w-full px-2.5 pt-3 sm:px-5 sm:pt-4 lg:px-6">
      <nav
        aria-label="TapMaybe Customer Navigation"
        className="mx-auto flex h-[56px] w-full max-w-[1160px] items-center justify-between gap-1.5 rounded-[32px] border border-[#F4F5F6] bg-white px-2.5 sm:h-[64px] sm:gap-4 sm:px-6"
        style={{
          boxShadow:
            "var(--shadow-nav, 0 1px 1px #F4F5F6, 0 8px 24px -8px rgba(4, 69, 144, 0.06))",
        }}
      >
        {/* Left: Merchant Store Badge + Shop Name (Pure Branded Consumer Nav) */}
        <button
          type="button"
          onClick={() => onChangeTab("pay")}
          className="flex min-w-0 shrink cursor-pointer items-center gap-2 rounded-full py-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] sm:gap-2.5"
          aria-label={`${shopName} — go to Pay`}
        >
          <StorefrontIconBadge
            icon={branding.icon}
            themeId={branding.accentTheme}
            size="sm"
          />
          <div className="min-w-0">
            <span
              className="block truncate text-[15px] leading-tight font-medium tracking-[-0.02em] text-[#0A0D12] sm:text-[18px]"
              style={{
                fontFamily:
                  "var(--font-display, var(--font-dm-sans), sans-serif)",
              }}
            >
              {shopName}
            </span>
            <span className="hidden text-[10.5px] font-medium text-[#6B7280] sm:block">
              Checkout by TapMaybe
            </span>
          </div>
        </button>

        {/* Center: Calm Segmented Pill (Pay | Wallet) */}
        <div
          role="tablist"
          aria-label="Customer App Sections"
          className="inline-flex shrink-0 items-center rounded-full bg-[#F6F7F8] p-0.5 sm:p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "pay"}
            onClick={() => onChangeTab("pay")}
            className={`relative inline-flex min-h-[30px] cursor-pointer items-center justify-center rounded-full px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] sm:min-h-[34px] sm:px-5 sm:text-[13.5px] ${
              activeTab === "pay"
                ? "bg-white text-[#0A0D12]"
                : "text-[#535862] hover:text-[#0A0D12]"
            }`}
            style={
              activeTab === "pay"
                ? { boxShadow: "0 1px 3px rgba(10, 13, 18, 0.08)" }
                : undefined
            }
          >
            Pay
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "wallet"}
            onClick={() => onChangeTab("wallet")}
            className={`relative inline-flex min-h-[30px] cursor-pointer items-center justify-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] sm:min-h-[34px] sm:px-5 sm:text-[13.5px] ${
              activeTab === "wallet"
                ? "bg-white text-[#0A0D12]"
                : "text-[#535862] hover:text-[#0A0D12]"
            }`}
            style={
              activeTab === "wallet"
                ? { boxShadow: "0 1px 3px rgba(10, 13, 18, 0.08)" }
                : undefined
            }
          >
            <span>Wallet</span>
            {hasStockRewards || stockPulseSymbol ? (
              <span
                aria-label="Stock rewards in wallet"
                className="relative flex h-2 w-2 shrink-0"
              >
                {stockPulseSymbol ? (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#8052FF] opacity-75" />
                ) : null}
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#8052FF]" />
              </span>
            ) : null}
          </button>
        </div>

        {/* Right: Sound Toggle + Wallet Connection (100% Pure Consumer Chrome) */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setMuted(toggleSoundMuted())}
            aria-label={muted ? "Unmute sound effects" : "Mute sound effects"}
            title={muted ? "Sound off — click to unmute" : "Sound on — click to mute"}
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F6F7F8] text-[#535862] transition-colors duration-200 hover:bg-[#EEF0F1] hover:text-[#0A0D12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] sm:h-9 sm:w-9"
          >
            {mounted && muted ? (
              <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          {safeConnectedAddress ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setVisible(true)}
                className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-white px-2.5 text-[12px] font-semibold whitespace-nowrap text-[#0A0D12] transition-colors duration-200 hover:bg-[#F9FAFB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] sm:h-9 sm:px-3 sm:text-[12.5px]"
                style={{
                  boxShadow:
                    "var(--shadow-btn-light, 0 1px 2px 0 rgba(113, 118, 128, 0.12), 0 0 0 1px rgba(232, 234, 236, 0.9))",
                }}
                aria-label="Manage connected Solana wallet"
                title={`Connected wallet: ${safeConnectedAddress}`}
              >
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#10B981]" />
                <Wallet className="h-3.5 w-3.5 text-[#535862] sm:hidden" />
                <span
                  className="hidden tabular-nums sm:inline"
                  style={{
                    fontFamily:
                      "var(--font-mono, var(--font-geist-mono), monospace)",
                  }}
                >
                  {truncateAddress(safeConnectedAddress, 4, 4)}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  void disconnect();
                }}
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F6F7F8] text-[#535862] transition-colors hover:bg-[#EEF0F1] hover:text-[#0A0D12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] sm:h-9 sm:w-9"
                aria-label="Disconnect Solana wallet"
                title="Disconnect wallet"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setVisible(true)}
              aria-label="Connect Solana Wallet"
              title="Connect Solana Wallet"
              className="inline-flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#181D27] px-3 text-[12px] font-semibold whitespace-nowrap text-white transition-all duration-200 hover:bg-[#0A0D12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] sm:h-9 sm:px-4 sm:text-[12.5px]"
              style={{
                boxShadow: "0 4px 12px -4px rgba(10, 13, 18, 0.28)",
              }}
            >
              <Wallet className="h-3.5 w-3.5 text-white/90" aria-hidden="true" />
              <span>Connect Wallet</span>
            </button>
          )}
        </div>
      </nav>
    </header>
  );
}
