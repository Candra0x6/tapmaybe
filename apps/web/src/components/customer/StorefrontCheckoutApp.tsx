"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import {
  formatLatencyMs,
  getStorefrontTheme,
  type ReceiptDTO,
  type StorefrontBrandingDTO,
} from "@tapmaybe/shared";
import { ArrowRight, ShieldCheck } from "lucide-react";
import {
  CustomerNav,
  type CustomerTab,
} from "@/components/customer/CustomerNav";
import { CustomerPayView } from "@/components/customer/CustomerPayView";
import { CustomerWalletView } from "@/components/customer/CustomerWalletView";
import {
  ReceiptVerificationDrawer,
  type VerificationDrawerTab,
} from "@/components/customer/ReceiptVerificationDrawer";
import { PortfolioWithdrawModal } from "@/components/pos/PortfolioWithdrawModal";
import { StorefrontIconBadge } from "@/components/pos/StorefrontIconBadge";
import { usePosMachine } from "@/hooks/usePosMachine";

export interface StorefrontCheckoutAppProps {
  slug: string;
  initialShopName?: string;
  initialTagline?: string;
  initialBranding?: StorefrontBrandingDTO;
}

export function StorefrontCheckoutApp({
  slug,
  initialShopName,
  initialTagline,
  initialBranding,
}: StorefrontCheckoutAppProps) {
  const { setVisible: setWalletModalVisible } = useWalletModal();
  const pos = usePosMachine({
    shopName: initialShopName,
    tagline: initialTagline,
    branding: initialBranding,
  });

  const [customerTab, setCustomerTab] = useState<CustomerTab>("pay");
  const [portfolioOpen, setPortfolioOpen] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<VerificationDrawerTab>("receipt");
  const [drawerReceiptId, setDrawerReceiptId] = useState<string | null>(null);

  const theme = getStorefrontTheme(pos.branding.accentTheme);
  const normalizedRequestedSlug = decodeURIComponent(slug).trim().toLowerCase();
  const activeSlug = pos.branding.slug.trim().toLowerCase();
  const isSlugMismatch =
    !pos.isHydrating &&
    Boolean(pos.posState) &&
    normalizedRequestedSlug !== activeSlug;

  // Live-resolve drawer receipt so L1 anchoring upgrades ("committing" -> "committed") reflect immediately
  const drawerReceipt = useMemo<ReceiptDTO | null>(() => {
    if (drawerReceiptId) {
      if (pos.activeReceipt?.id === drawerReceiptId) {
        return pos.activeReceipt;
      }
      const match = pos.recentReceipts.find((r) => r.id === drawerReceiptId);
      if (match) return match;
    }
    return pos.activeReceipt ?? pos.recentReceipts[0] ?? null;
  }, [drawerReceiptId, pos.activeReceipt, pos.recentReceipts]);

  const handleOpenReceiptDrawer = useCallback(
    (targetReceipt?: ReceiptDTO) => {
      const chosen =
        targetReceipt ?? pos.activeReceipt ?? pos.recentReceipts[0];
      if (chosen) {
        setDrawerReceiptId(chosen.id);
        if (chosen.proof.explorerStatus === "committing") {
          pos.inspectReceipt(chosen);
        }
      }
      setDrawerTab("receipt");
      setDrawerOpen(true);
    },
    [pos],
  );

  const handleOpenStackDrawer = useCallback(() => {
    const latest = pos.activeReceipt ?? pos.recentReceipts[0] ?? null;
    if (latest) {
      setDrawerReceiptId(latest.id);
    }
    setDrawerTab("stack");
    setDrawerOpen(true);
  }, [pos.activeReceipt, pos.recentReceipts]);

  const hasStockRewards = Boolean(
    (pos.balances?.holdings.nvdax.amountRaw ?? 0) > 0 ||
      (pos.balances?.holdings.netx.amountRaw ?? 0) > 0,
  );

  if (isSlugMismatch) {
    return (
      <div
        className="flex min-h-dvh w-full flex-col items-center justify-center px-4 py-10"
        style={{ background: theme.pageBackground }}
      >
        <div
          className="flex w-full max-w-[440px] flex-col items-center rounded-[32px] border border-[#F4F5F6] bg-white p-7 text-center"
          style={{
            boxShadow:
              "var(--shadow-nav, 0 1px 1px #F4F5F6, 0 8px 24px -8px rgba(4, 69, 144, 0.08))",
          }}
        >
          <StorefrontIconBadge
            icon={pos.branding.icon}
            themeId={pos.branding.accentTheme}
            size="lg"
          />
          <h1
            className="mt-4 text-[24px] leading-tight font-medium tracking-[-0.02em] text-[#0A0D12]"
            style={{
              fontFamily:
                "var(--font-display, var(--font-dm-sans), sans-serif)",
            }}
          >
            Pay link moved
          </h1>
          <p className="mt-2 text-[14px] leading-[1.5] font-medium text-[#535862]">
            <span
              className="font-semibold text-[#0A0D12]"
              style={{ fontFamily: "var(--font-mono)" }}
            >
              /s/{normalizedRequestedSlug}
            </span>{" "}
            is not active. Continue directly to{" "}
            <strong className="font-semibold text-[#0A0D12]">
              {pos.shopName}
            </strong>
            &apos;s live checkout page.
          </p>

          <Link
            href={`/s/${pos.branding.slug}`}
            className="genie-btn-obsidian mt-6 h-12 w-full text-[15px] no-underline"
          >
            <span>Open {pos.shopName} Pay Page</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex min-h-dvh w-full flex-col overflow-x-clip transition-colors duration-300"
      style={{ background: theme.pageBackground }}
    >
      <CustomerNav
        shopName={pos.shopName}
        branding={pos.branding}
        activeTab={customerTab}
        onChangeTab={setCustomerTab}
        hasStockRewards={hasStockRewards}
        stockPulseSymbol={pos.stockPulseSymbol}
        connectedWalletAddress={pos.connectedWalletAddress}
      />

      <main className="mx-auto flex w-full max-w-[1160px] flex-1 flex-col px-3 pt-5 pb-8 sm:px-5 sm:pt-7 sm:pb-10 lg:px-6">
        {customerTab === "pay" ? (
          <CustomerPayView
            shopName={pos.shopName}
            tagline={pos.tagline}
            branding={pos.branding}
            menu={pos.menu}
            selectedSlug={pos.selectedSlug}
            selectedItem={pos.selectedItem}
            activeMerchantOrder={pos.activeMerchantOrder}
            selectedMerchantOrder={pos.selectedMerchantOrder}
            session={pos.session}
            balances={pos.balances}
            pool={pos.pool}
            economics={pos.economics}
            stage={pos.stage}
            pendingOutcome={pos.pendingOutcome}
            revealBranch={pos.revealBranch}
            activeReceipt={pos.activeReceipt}
            errorState={pos.errorState}
            isHydrating={pos.isHydrating}
            isTopUpLoading={pos.isTopUpLoading}
            topUpToast={pos.topUpToast}
            poolDeltaBanner={pos.poolDeltaBanner}
            stockPulseSymbol={pos.stockPulseSymbol}
            insufficientBalance={pos.insufficientBalance}
            isAtBalanceCap={pos.isAtBalanceCap}
            isActivatingWallet={pos.isActivatingWallet}
            isWalletConnected={pos.isWalletConnected}
            isWalletSyncing={pos.isWalletSyncing}
            liveLatencyMs={pos.liveLatencyMs}
            onConnectWallet={() => setWalletModalVisible(true)}
            onSelectItem={pos.selectItem}
            onSelectMerchantOrder={pos.selectMerchantOrder}
            onTapToPay={() => void pos.tapToPay()}
            onGachaComplete={pos.completeGachaReveal}
            onTopUp={() => void pos.topUp()}
            onTapAgain={pos.tapAgain}
            onActivateWallet={() => void pos.activateWallet()}
            onOpenWallet={() => setCustomerTab("wallet")}
            onOpenReceiptDrawer={() => handleOpenReceiptDrawer()}
            onOpenStackDrawer={handleOpenStackDrawer}
          />
        ) : (
          <CustomerWalletView
            branding={pos.branding}
            balances={pos.balances}
            session={pos.session}
            menu={pos.menu}
            recentReceipts={pos.recentReceipts}
            isHydrating={pos.isHydrating}
            isTopUpLoading={pos.isTopUpLoading}
            topUpToast={pos.topUpToast}
            isAtBalanceCap={pos.isAtBalanceCap}
            connectedWalletAddress={pos.connectedWalletAddress}
            isWalletConnected={pos.isWalletConnected}
            isWalletSyncing={pos.isWalletSyncing}
            onConnectWallet={() => setWalletModalVisible(true)}
            onTopUp={() => void pos.topUp()}
            onOpenWithdrawModal={() => setPortfolioOpen(true)}
            onInspectReceipt={(receipt) => handleOpenReceiptDrawer(receipt)}
            onOpenStackDrawer={handleOpenStackDrawer}
            onGoToPay={() => setCustomerTab("pay")}
          />
        )}
      </main>

      {/* Subtle Calm Verification Footer Bar */}
      <footer className="w-full px-4 pb-6 text-center">
        <button
          type="button"
          onClick={handleOpenStackDrawer}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-white/90 px-4 py-2 text-[12px] font-medium text-[#535862] transition-all duration-200 hover:bg-white hover:text-[#0A0D12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
          style={{
            boxShadow:
              "0 1px 2px rgba(4, 69, 144, 0.06), 0 0 0 1px rgba(232, 234, 236, 0.8)",
          }}
        >
          <span className="h-2 w-2 rounded-full bg-[#10B981]" />
          <ShieldCheck
            className="h-3.5 w-3.5"
            style={{ color: theme.badgeText }}
            aria-hidden="true"
          />
          <span>
            Powered by TapMaybe · Solana &amp; MagicBlock · Verified On-Chain
            {pos.liveLatencyMs !== null
              ? ` · ${formatLatencyMs(pos.liveLatencyMs)}`
              : " · <1s"}
          </span>
        </button>
      </footer>

      <ReceiptVerificationDrawer
        open={drawerOpen}
        activeTab={drawerTab}
        onChangeTab={setDrawerTab}
        onClose={() => setDrawerOpen(false)}
        receipt={drawerReceipt}
        recentReceipts={pos.recentReceipts}
        onSelectReceipt={(chosen) => {
          setDrawerReceiptId(chosen.id);
          if (chosen.proof.explorerStatus === "committing") {
            pos.inspectReceipt(chosen);
          }
        }}
        proofOfWork={pos.proofOfWork}
        executionRail={pos.executionRail}
        isShieldedTee={pos.isShieldedTee}
        liveLatencyMs={pos.liveLatencyMs}
      />

      <PortfolioWithdrawModal
        open={portfolioOpen}
        onClose={() => setPortfolioOpen(false)}
        balances={pos.balances}
        session={pos.session}
        connectedWalletAddress={pos.connectedWalletAddress}
        onBalancesUpdated={pos.updateBalances}
        onRefreshState={pos.refreshState}
      />
    </div>
  );
}
