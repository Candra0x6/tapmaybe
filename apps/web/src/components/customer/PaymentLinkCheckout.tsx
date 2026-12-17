"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import {
  DEFAULT_MENU_ITEM,
  DEFAULT_SHOP_NAME,
  DEFAULT_SHOP_TAGLINE,
  DEFAULT_STOREFRONT_BRANDING,
  MAX_CUSTOM_ORDER_MICRO_USDC,
  MIN_CUSTOM_ORDER_MICRO_USDC,
  VRF_ODDS,
  computeEstimatedFreeCoffeesCovered,
  formatLatencyMs,
  formatMicroUsd,
  formatStockAmount,
  getStorefrontTheme,
  truncateAddress,
  type CheckoutDataDTO,
  type EconomicsConfigDTO,
  type MenuItemDTO,
  type OutcomeKind,
  type PaymentLinkDTO,
  type ReceiptDTO,
  type RewardPoolDTO,
  type StorefrontBrandingDTO,
  type StorefrontThemePalette,
} from "@tapmaybe/shared";
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  ExternalLink,
  Loader2,
  Lock,
  Minus,
  Plus,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import {
  CustomerNav,
  type CustomerTab,
} from "@/components/customer/CustomerNav";
import { CustomerWalletView } from "@/components/customer/CustomerWalletView";
import {
  ReceiptVerificationDrawer,
  type VerificationDrawerTab,
} from "@/components/customer/ReceiptVerificationDrawer";
import { RewardGachaReel } from "@/components/customer/RewardGachaReel";
import { MenuIconBadge } from "@/components/pos/MenuIconBadge";
import { PortfolioWithdrawModal } from "@/components/pos/PortfolioWithdrawModal";
import {
  StockLogoBadge,
  StockLogoIcon,
} from "@/components/pos/StockLogoBadge";
import { StorefrontIconBadge } from "@/components/pos/StorefrontIconBadge";
import { usePosMachine } from "@/hooks/usePosMachine";
import {
  createIdempotencyKey,
  fetchReceipt,
  getPaymentLinkApi,
  isApiClientError,
  postCheckout,
} from "@/lib/api";
import { playTapStart, unlockAudio } from "@/lib/soundEffects";

export interface PaymentLinkCheckoutProps {
  code: string;
  initialLink: PaymentLinkDTO | null;
  initialShopName?: string;
  initialTagline?: string;
  initialBranding?: StorefrontBrandingDTO;
  initialMenu?: MenuItemDTO[];
}

type CheckoutStage = "ready" | "tapping" | "revealing" | "error";

function getStockDisplay(symbol: "NVDAx" | "NETx"): {
  ticker: string;
  name: string;
} {
  return symbol === "NVDAx"
    ? { ticker: "NVDA", name: "NVIDIA" }
    : { ticker: "NET", name: "Cloudflare" };
}

function getStageSurface(
  stage: CheckoutStage,
  outcome: OutcomeKind | null,
  theme: StorefrontThemePalette,
): CSSProperties {
  if (stage === "error") {
    return {
      background: "linear-gradient(180deg, #FFF6F0 0%, #FFEAE0 100%)",
    };
  }
  if (stage === "revealing") {
    if (outcome === "free_rebate") {
      return {
        background:
          "linear-gradient(180deg, #E2FBEF 0%, var(--color-pastel-mint, #D3F6E3) 100%)",
      };
    }
    if (outcome === "stock_nvdax" || outcome === "stock_netx") {
      return {
        background:
          "linear-gradient(180deg, #F6EEFF 0%, var(--color-pastel-lilac, #F1E6FF) 100%)",
      };
    }
  }
  return { background: theme.stageGradient };
}

export function PaymentLinkCheckout({
  code,
  initialLink,
  initialShopName = DEFAULT_SHOP_NAME,
  initialTagline = DEFAULT_SHOP_TAGLINE,
  initialBranding = DEFAULT_STOREFRONT_BRANDING,
  initialMenu,
}: PaymentLinkCheckoutProps) {
  const { setVisible: openWalletModal } = useWalletModal();
  const pos = usePosMachine({
    shopName: initialShopName,
    tagline: initialTagline,
    branding: initialBranding,
  });

  const [customerTab, setCustomerTab] = useState<CustomerTab>("pay");
  const [link, setLink] = useState<PaymentLinkDTO | null>(initialLink);
  const [linkNotFound, setLinkNotFound] = useState(!initialLink);
  const [livePool, setLivePool] = useState<RewardPoolDTO | null>(null);
  const [liveEconomics, setLiveEconomics] =
    useState<EconomicsConfigDTO | null>(null);

  // Customer checkout inputs
  const [quantity, setQuantity] = useState<number>(
    initialLink?.minQuantity ?? 1,
  );
  const [customAmountStr, setCustomAmountStr] = useState<string>(() => {
    const preset =
      initialLink?.suggestedAmountsMicroUsdc?.[1] ??
      initialLink?.suggestedAmountsMicroUsdc?.[0] ??
      5_000_000;
    return (preset / 1_000_000).toFixed(2);
  });
  const [selectedMenuSlug, setSelectedMenuSlug] = useState<string>(
    initialMenu?.[0]?.slug ?? DEFAULT_MENU_ITEM.slug,
  );
  const [customerNote, setCustomerNote] = useState("");
  const [noteValidationError, setNoteValidationError] = useState<string | null>(
    null,
  );
  const [rewardsExpanded, setRewardsExpanded] = useState(false);

  // Live checkout & gacha state
  const [stage, setStage] = useState<CheckoutStage>("ready");
  const [pendingOutcome, setPendingOutcome] = useState<OutcomeKind | null>(
    null,
  );
  const [activeReceipt, setActiveReceipt] = useState<ReceiptDTO | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [portfolioOpen, setPortfolioOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<VerificationDrawerTab>("receipt");
  const [drawerReceiptId, setDrawerReceiptId] = useState<string | null>(null);

  const inFlightRef = useRef(false);
  const pendingResultRef = useRef<CheckoutDataDTO | null>(null);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollTokenRef = useRef(0);

  // Hydrate fresh Payment Link status on mount
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function hydrateLink() {
      try {
        const res = await getPaymentLinkApi(code, controller.signal);
        if (!active) return;
        setLink(res.paymentLink);
        setLinkNotFound(false);
        setLivePool(res.rewardPool);
        setLiveEconomics(res.economics);
        setQuantity(res.paymentLink.minQuantity || 1);
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        if (isApiClientError(err) && err.code === "PAYMENT_LINK_NOT_FOUND") {
          setLink(null);
          setLinkNotFound(true);
        }
      }
    }

    void hydrateLink();
    return () => {
      active = false;
      controller.abort();
      if (safetyTimerRef.current !== null) clearTimeout(safetyTimerRef.current);
      if (pollTimerRef.current !== null) clearTimeout(pollTimerRef.current);
    };
  }, [code]);

  const stopReceiptPolling = useCallback(() => {
    pollTokenRef.current += 1;
    if (pollTimerRef.current !== null) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const startReceiptPolling = useCallback(
    (receiptId: string) => {
      stopReceiptPolling();
      const token = pollTokenRef.current;
      let attempts = 0;

      const tick = async () => {
        if (pollTokenRef.current !== token) return;
        attempts += 1;
        try {
          const { receipt: updated } = await fetchReceipt(receiptId);
          if (pollTokenRef.current !== token) return;
          setActiveReceipt((prev) =>
            prev && prev.id === updated.id ? updated : prev,
          );
          if (updated.proof.explorerStatus !== "committing") return;
        } catch {
          // Keep polling cleanly
        }
        if (attempts < 17 && pollTokenRef.current === token) {
          pollTimerRef.current = setTimeout(tick, 900);
        }
      };

      pollTimerRef.current = setTimeout(tick, 900);
    },
    [stopReceiptPolling],
  );

  const branding = pos.branding ?? initialBranding;
  const shopName = pos.shopName || initialShopName;
  const theme = getStorefrontTheme(branding.accentTheme);
  const menu = pos.menu.length > 0 ? pos.menu : (initialMenu ?? []);
  const pool = livePool ?? pos.pool;
  const economics = liveEconomics ?? pos.economics;

  const selectedMenuItem = useMemo<MenuItemDTO>(() => {
    return (
      menu.find((m) => m.slug === selectedMenuSlug) ??
      menu[0] ??
      DEFAULT_MENU_ITEM
    );
  }, [menu, selectedMenuSlug]);

  const customAmountMicro = useMemo(() => {
    const parsed = Number(customAmountStr);
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    return Math.round(parsed * 1_000_000);
  }, [customAmountStr]);

  const activeAmountMicro = useMemo(() => {
    if (!link) return 0;
    if (link.type === "fixed_item") {
      const unit = link.unitPriceMicroUsdc ?? 5_000_000;
      const qty = link.adjustableQuantity ? quantity : link.minQuantity;
      return unit * qty;
    }
    if (link.type === "customer_amount") {
      return customAmountMicro;
    }
    return selectedMenuItem.priceMicroUsdc ?? selectedMenuItem.priceUsdcMicro;
  }, [customAmountMicro, link, quantity, selectedMenuItem]);

  const minAllowedMicro =
    link?.minAmountMicroUsdc ?? MIN_CUSTOM_ORDER_MICRO_USDC;
  const maxAllowedMicro =
    link?.maxAmountMicroUsdc ?? MAX_CUSTOM_ORDER_MICRO_USDC;
  const isAmountValid =
    activeAmountMicro >= minAllowedMicro &&
    activeAmountMicro <= maxAllowedMicro;

  const balances = pos.balances;
  const session = pos.session;
  const isWalletConnected = pos.isWalletConnected;
  const isWalletSyncing = pos.isWalletSyncing;
  const needsActivation = Boolean(
    isWalletConnected && !isWalletSyncing && session?.needsWalletActivation,
  );
  const insufficientBalance = Boolean(
    isWalletConnected &&
      balances &&
      activeAmountMicro > 0 &&
      balances.usdcMicro < activeAmountMicro,
  );
  const usdcDisplay = balances ? formatMicroUsd(balances.usdcMicro) : "$0.00";

  const hasStockRewards = Boolean(
    (balances?.holdings.nvdax.amountRaw ?? 0) > 0 ||
      (balances?.holdings.netx.amountRaw ?? 0) > 0,
  );

  const isLimitReached = Boolean(
    link &&
      link.maxPayments !== null &&
      link.stats.paymentsCount >= link.maxPayments,
  );
  const isLinkUnavailable = Boolean(link && (!link.active || isLimitReached));

  const remainingSpots =
    link && link.maxPayments !== null
      ? Math.max(0, link.maxPayments - link.stats.paymentsCount)
      : null;

  const freePct =
    economics?.freeOddsPct ?? pool?.odds.freePct ?? VRF_ODDS.freePct;
  const stockPct =
    economics?.stockOddsPct ?? pool?.odds.stockPct ?? VRF_ODDS.stockPct;
  const normalPct =
    economics?.normalOddsPct ?? pool?.odds.normalPct ?? VRF_ODDS.normalPct;
  const poolBalanceFormatted = pool
    ? formatMicroUsd(pool.balanceUsdcMicro)
    : "$500.00";
  const estimatedFreeOrders = pool
    ? (pool.estimatedFreeCoffeesCovered ??
      computeEstimatedFreeCoffeesCovered(pool.balanceUsdcMicro))
    : 100;

  const brandedCardStyle: CSSProperties = {
    background: theme.cardGradient,
    border: `1px solid ${theme.cardBorder}`,
    boxShadow: `inset 0 2px 1px 0 ${theme.cardSheen}, ${theme.cardShadow}`,
  };
  const brandedBarStyle: CSSProperties = {
    background: theme.cardGradient,
    border: `1px solid ${theme.cardBorder}`,
    boxShadow: `inset 0 2px 1px 0 ${theme.cardSheen}`,
  };

  const completeGachaReveal = useCallback(() => {
    if (safetyTimerRef.current !== null) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    const result = pendingResultRef.current;
    if (!result) return;
    pendingResultRef.current = null;

    setActiveReceipt((prev) =>
      prev &&
      prev.id === result.receipt.id &&
      prev.proof.explorerStatus === "committed"
        ? prev
        : result.receipt,
    );
    pos.updateBalances(result.balances);
    setLivePool(result.pool);
    if (result.paymentLink) {
      setLink(result.paymentLink);
    }
    setPendingOutcome(null);
    setStage("revealing");
    inFlightRef.current = false;
    void pos.refreshState();
  }, [pos]);

  const handlePayNow = async () => {
    if (!link || inFlightRef.current || pos.isActivatingWallet) return;

    if (needsActivation) {
      await pos.activateWallet();
      return;
    }

    if (!isAmountValid) {
      setCheckoutError(
        `Enter an amount between ${formatMicroUsd(minAllowedMicro)} and ${formatMicroUsd(maxAllowedMicro)}.`,
      );
      return;
    }

    if (link.collectNote && link.noteRequired && !customerNote.trim()) {
      setNoteValidationError(`Please fill in "${link.noteLabel}" to continue.`);
      return;
    }
    setNoteValidationError(null);

    if (insufficientBalance) {
      await pos.topUp();
      return;
    }

    unlockAudio();
    playTapStart();
    inFlightRef.current = true;
    pendingResultRef.current = null;
    setPendingOutcome(null);
    setCheckoutError(null);
    setStage("tapping");

    try {
      const result = await postCheckout({
        paymentLinkCode: link.code,
        ...(link.type === "fixed_item"
          ? { quantity: link.adjustableQuantity ? quantity : link.minQuantity }
          : {}),
        ...(link.type === "customer_amount"
          ? { customAmountMicroUsdc: customAmountMicro }
          : {}),
        ...(link.type === "storefront_menu"
          ? { itemSlug: selectedMenuItem.slug }
          : {}),
        ...(link.collectNote && customerNote.trim()
          ? { customerNote: customerNote.trim() }
          : {}),
        idempotencyKey: createIdempotencyKey(),
      });

      pendingResultRef.current = result;
      setPendingOutcome(result.receipt.outcome);

      if (result.receipt.proof.explorerStatus === "committing") {
        startReceiptPolling(result.receipt.id);
      }

      if (safetyTimerRef.current !== null) {
        clearTimeout(safetyTimerRef.current);
      }
      safetyTimerRef.current = setTimeout(() => {
        completeGachaReveal();
      }, 4200);
    } catch (err) {
      pendingResultRef.current = null;
      setPendingOutcome(null);
      inFlightRef.current = false;
      if (isApiClientError(err)) {
        if (
          err.code === "PAYMENT_LINK_INACTIVE" ||
          err.code === "PAYMENT_LINK_LIMIT_REACHED"
        ) {
          setLink((prev) => (prev ? { ...prev, active: false } : prev));
        }
        setCheckoutError(err.message);
      } else {
        setCheckoutError("Payment did not complete. Please tap again to retry.");
      }
      setStage("error");
    }
  };

  const drawerReceipt = useMemo<ReceiptDTO | null>(() => {
    if (drawerReceiptId) {
      if (activeReceipt?.id === drawerReceiptId) return activeReceipt;
      const match = pos.recentReceipts.find((r) => r.id === drawerReceiptId);
      if (match) return match;
    }
    return activeReceipt ?? pos.recentReceipts[0] ?? null;
  }, [activeReceipt, drawerReceiptId, pos.recentReceipts]);

  const openReceiptDrawer = (target?: ReceiptDTO) => {
    const chosen = target ?? activeReceipt ?? pos.recentReceipts[0];
    if (chosen) {
      setDrawerReceiptId(chosen.id);
    }
    setDrawerTab("receipt");
    setDrawerOpen(true);
  };

  const openStackDrawer = () => {
    setDrawerTab("stack");
    setDrawerOpen(true);
  };

  // =========================================================================
  // NOT FOUND OR PAUSED / LIMIT REACHED STATES (STRIPE HOSTED INACTIVE PAGE)
  // =========================================================================
  if (linkNotFound || !link) {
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
            icon={branding.icon}
            themeId={branding.accentTheme}
            size="lg"
          />
          <h1
            className="mt-4 text-[24px] leading-tight font-medium tracking-[-0.02em] text-[#0A0D12]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Payment link not found
          </h1>
          <p className="mt-2 text-[14px] leading-[1.5] font-medium text-[#535862]">
            <span
              className="font-semibold text-[#0A0D12]"
              style={{ fontFamily: "var(--font-mono)" }}
            >
              /p/{code}
            </span>{" "}
            does not exist or has been removed by {shopName}.
          </p>
          <Link
            href={`/p/${branding.slug}`}
            className="genie-btn-obsidian mt-6 h-12 w-full text-[15px] no-underline"
          >
            <span>Open {shopName} Storefront</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    );
  }

  // Show inactive page ONLY when not mid-celebration for the final winning payment!
  if (isLinkUnavailable && stage !== "revealing") {
    return (
      <div
        className="flex min-h-dvh w-full flex-col"
        style={{ background: theme.pageBackground }}
      >
        <CustomerNav
          shopName={shopName}
          branding={branding}
          activeTab={customerTab}
          onChangeTab={setCustomerTab}
          hasStockRewards={hasStockRewards}
          stockPulseSymbol={pos.stockPulseSymbol}
          connectedWalletAddress={pos.connectedWalletAddress}
        />

        <main className="mx-auto flex w-full max-w-[1160px] flex-1 flex-col items-center justify-center px-4 py-10">
          {customerTab === "wallet" ? (
            <CustomerWalletView
              branding={branding}
              balances={balances}
              session={session}
              menu={menu}
              recentReceipts={pos.recentReceipts}
              isHydrating={pos.isHydrating}
              isTopUpLoading={pos.isTopUpLoading}
              topUpToast={pos.topUpToast}
              isAtBalanceCap={pos.isAtBalanceCap}
              connectedWalletAddress={pos.connectedWalletAddress}
              isWalletConnected={isWalletConnected}
              isWalletSyncing={isWalletSyncing}
              onConnectWallet={() => openWalletModal(true)}
              onTopUp={() => void pos.topUp()}
              onOpenWithdrawModal={() => setPortfolioOpen(true)}
              onInspectReceipt={(receipt) => openReceiptDrawer(receipt)}
              onOpenStackDrawer={openStackDrawer}
              onGoToPay={() => setCustomerTab("pay")}
            />
          ) : (
            <div
              className="flex w-full max-w-[460px] flex-col items-center rounded-[32px] border border-[#F4F5F6] bg-white p-7 text-center"
              style={{
                boxShadow:
                  "var(--shadow-nav, 0 1px 1px #F4F5F6, 0 8px 24px -8px rgba(4, 69, 144, 0.08))",
              }}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#F6F7F8] text-[#535862]">
                <Lock className="h-5 w-5" aria-hidden="true" />
              </div>
              <span className="mt-4 rounded-full bg-[#FFF2EB] px-3 py-1 text-[11.5px] font-semibold text-[#9A3412]">
                {isLimitReached ? "Payment Limit Reached" : "Link Paused"}
              </span>
              <h1
                className="mt-3 text-[24px] leading-tight font-medium tracking-[-0.02em] text-[#0A0D12]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {link.title} is unavailable
              </h1>
              <p className="mt-2 text-[14px] leading-[1.55] font-medium text-[#535862]">
                {link.inactiveMessage}
              </p>

              {link.code !== branding.slug ? (
                <Link
                  href={`/p/${branding.slug}`}
                  className="genie-btn-obsidian mt-6 h-12 w-full text-[14.5px] no-underline"
                >
                  <span>Visit {shopName} Menu</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              ) : null}
            </div>
          )}
        </main>

        <PortfolioWithdrawModal
          open={portfolioOpen}
          onClose={() => setPortfolioOpen(false)}
          balances={balances}
          session={session}
          connectedWalletAddress={pos.connectedWalletAddress}
          onBalancesUpdated={pos.updateBalances}
          onRefreshState={pos.refreshState}
        />
      </div>
    );
  }

  const isTapping = stage === "tapping";
  const isRevealing = stage === "revealing" && Boolean(activeReceipt);
  const showFreeOverride =
    isRevealing && activeReceipt?.outcome === "free_rebate";

  const activeLineLabel =
    link.type === "fixed_item"
      ? `${link.adjustableQuantity ? quantity : link.minQuantity}x ${link.title}`
      : link.type === "customer_amount"
        ? link.title
        : selectedMenuItem.name;

  return (
    <div
      className="flex min-h-dvh w-full flex-col overflow-x-clip transition-colors duration-300"
      style={{ background: theme.pageBackground }}
    >
      <CustomerNav
        shopName={shopName}
        branding={branding}
        activeTab={customerTab}
        onChangeTab={setCustomerTab}
        hasStockRewards={hasStockRewards}
        stockPulseSymbol={pos.stockPulseSymbol}
        connectedWalletAddress={pos.connectedWalletAddress}
      />

      <main className="mx-auto flex w-full max-w-[1160px] flex-1 flex-col px-3 pt-5 pb-8 sm:px-5 sm:pt-7 sm:pb-10 lg:px-6">
        {customerTab === "wallet" ? (
          <CustomerWalletView
            branding={branding}
            balances={balances}
            session={session}
            menu={menu}
            recentReceipts={pos.recentReceipts}
            isHydrating={pos.isHydrating}
            isTopUpLoading={pos.isTopUpLoading}
            topUpToast={pos.topUpToast}
            isAtBalanceCap={pos.isAtBalanceCap}
            connectedWalletAddress={pos.connectedWalletAddress}
            isWalletConnected={isWalletConnected}
            isWalletSyncing={isWalletSyncing}
            onConnectWallet={() => openWalletModal(true)}
            onTopUp={() => void pos.topUp()}
            onOpenWithdrawModal={() => setPortfolioOpen(true)}
            onInspectReceipt={(receipt) => openReceiptDrawer(receipt)}
            onOpenStackDrawer={openStackDrawer}
            onGoToPay={() => setCustomerTab("pay")}
          />
        ) : (
          <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-5">
            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,430px)_minmax(0,1fr)] lg:gap-6">
              {/* =============================================================
                  LEFT COLUMN: HOSTED ORDER SUMMARY & CUSTOMER INPUTS
                 ============================================================= */}
              <section
                aria-label="Payment Link Summary"
                className="flex flex-col gap-5 rounded-[32px] border border-[#F4F5F6] bg-white p-5 sm:p-6"
                style={{
                  boxShadow:
                    "var(--shadow-nav, 0 1px 1px #F4F5F6, 0 8px 24px -8px rgba(4, 69, 144, 0.06))",
                }}
              >
                {/* Header */}
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0">
                      <h1
                        className="text-[23px] leading-[1.2] font-medium tracking-[-0.02em] text-[#0A0D12] sm:text-[25px]"
                        style={{ fontFamily: "var(--font-display)" }}
                      >
                        {link.title}
                      </h1>
                      <p className="mt-1 text-[13px] leading-[1.45] font-medium text-[#535862]">
                        {link.description}
                      </p>
                    </div>

                    {remainingSpots !== null ? (
                      <span className="shrink-0 rounded-full bg-[#FFF2EB] px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap text-[#9A3412]">
                        {remainingSpots} left
                      </span>
                    ) : (
                      <span
                        className="shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap"
                        style={{
                          backgroundColor: theme.softBg,
                          color: theme.badgeText,
                        }}
                      >
                        Instant Rewards
                      </span>
                    )}
                  </div>
                </div>

                {/* MODE A: FIXED PRODUCT (+ OPTIONAL ADJUSTABLE QUANTITY) */}
                {link.type === "fixed_item" ? (
                  <div
                    className="rounded-[22px] border p-4"
                    style={{
                      backgroundColor: theme.softBg,
                      borderColor: theme.softBorder,
                    }}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <MenuIconBadge
                          icon={link.itemIcon ?? "latte"}
                          size="md"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-[15px] font-semibold text-[#0A0D12]">
                            {link.title}
                          </p>
                          <p
                            className="text-[13px] font-semibold tabular-nums"
                            style={{
                              color: theme.badgeText,
                              fontFamily: "var(--font-mono)",
                            }}
                          >
                            {link.unitPriceFormatted ?? "$5.00"} each
                          </p>
                        </div>
                      </div>

                      {link.adjustableQuantity ? (
                        <div className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[#E8EAEC] bg-white p-1">
                          <button
                            type="button"
                            disabled={
                              isTapping || quantity <= link.minQuantity
                            }
                            onClick={() =>
                              setQuantity((q) =>
                                Math.max(link.minQuantity, q - 1),
                              )
                            }
                            aria-label="Decrease quantity"
                            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[#F6F7F8] text-[#0A0D12] transition-colors hover:bg-[#EEF0F1] disabled:opacity-45"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span
                            className="min-w-6 text-center text-[14px] font-semibold text-[#0A0D12] tabular-nums"
                            style={{ fontFamily: "var(--font-mono)" }}
                          >
                            {quantity}
                          </span>
                          <button
                            type="button"
                            disabled={
                              isTapping || quantity >= link.maxQuantity
                            }
                            onClick={() =>
                              setQuantity((q) =>
                                Math.min(link.maxQuantity, q + 1),
                              )
                            }
                            aria-label="Increase quantity"
                            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[#F6F7F8] text-[#0A0D12] transition-colors hover:bg-[#EEF0F1] disabled:opacity-45"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {/* MODE B: CUSTOMER CHOOSES AMOUNT */}
                {link.type === "customer_amount" ? (
                  <div className="space-y-3 rounded-[22px] border border-[#EEF0F1] bg-[#F9FAFB] p-4">
                    <label
                      htmlFor="plink-custom-amount"
                      className="block text-[12.5px] font-semibold text-[#0A0D12]"
                    >
                      Choose amount (USDC)
                    </label>

                    <div className="flex flex-wrap gap-2">
                      {(
                        link.suggestedAmountsMicroUsdc ?? [
                          2_000_000, 5_000_000, 10_000_000,
                        ]
                      ).map((amtMicro) => {
                        const isChosen = customAmountMicro === amtMicro;
                        return (
                          <button
                            key={amtMicro}
                            type="button"
                            disabled={isTapping}
                            onClick={() => {
                              setCustomAmountStr(
                                (amtMicro / 1_000_000).toFixed(2),
                              );
                              setCheckoutError(null);
                            }}
                            className="cursor-pointer rounded-full px-3.5 py-1.5 text-[13px] font-semibold tabular-nums transition-all"
                            style={
                              isChosen
                                ? {
                                    backgroundColor: theme.softBg,
                                    color: theme.badgeText,
                                    border: `1.5px solid ${theme.accentColor}`,
                                    fontFamily: "var(--font-mono)",
                                  }
                                : {
                                    backgroundColor: "#FFFFFF",
                                    color: "#535862",
                                    border: "1.5px solid #E8EAEC",
                                    fontFamily: "var(--font-mono)",
                                  }
                            }
                          >
                            {formatMicroUsd(amtMicro)}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex h-12 items-center overflow-hidden rounded-[16px] border border-[#E8EAEC] bg-white focus-within:border-[#0099FF]">
                      <span
                        className="pl-4 text-[18px] font-semibold text-[#6B7280]"
                        style={{ fontFamily: "var(--font-mono)" }}
                      >
                        $
                      </span>
                      <input
                        id="plink-custom-amount"
                        type="number"
                        step="0.50"
                        min="0.50"
                        max="250"
                        disabled={isTapping}
                        value={customAmountStr}
                        onChange={(e) => {
                          setCustomAmountStr(e.target.value);
                          setCheckoutError(null);
                        }}
                        className="h-full w-full bg-transparent px-2 text-[22px] font-semibold text-[#0A0D12] tabular-nums focus:outline-none"
                        style={{ fontFamily: "var(--font-mono)" }}
                      />
                      <span className="pr-4 text-[12px] font-semibold text-[#93979F]">
                        USDC
                      </span>
                    </div>
                  </div>
                ) : null}

                {/* MODE C: FULL STOREFRONT MENU */}
                {link.type === "storefront_menu" ? (
                  <div
                    role="radiogroup"
                    aria-label="Choose an item"
                    className="flex flex-col gap-2.5"
                  >
                    {menu.map((item) => {
                      const isSelected = item.slug === selectedMenuItem.slug;
                      return (
                        <button
                          key={item.slug}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          disabled={isTapping}
                          onClick={() => {
                            setSelectedMenuSlug(item.slug);
                            setCheckoutError(null);
                          }}
                          className={`flex w-full cursor-pointer items-center gap-3 rounded-[20px] px-3.5 py-3 text-left transition-all ${
                            isSelected
                              ? "border-[1.5px]"
                              : "border-[1.5px] border-transparent bg-[#F9FAFB] hover:bg-[#F3F6F9]"
                          }`}
                          style={
                            isSelected
                              ? {
                                  borderColor: theme.accentColor,
                                  backgroundColor: theme.softBg,
                                }
                              : undefined
                          }
                        >
                          <MenuIconBadge icon={item.icon} />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[14.5px] font-semibold text-[#0A0D12]">
                              {item.name}
                            </p>
                            <p className="mt-0.5 truncate text-[12px] font-medium text-[#6B7280]">
                              {item.subtitle}
                            </p>
                          </div>
                          <span
                            className="shrink-0 text-[15px] font-semibold text-[#0A0D12] tabular-nums"
                            style={{ fontFamily: "var(--font-mono)" }}
                          >
                            {item.priceFormatted}
                          </span>
                          <span
                            aria-hidden="true"
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                              isSelected
                                ? "text-white"
                                : "border-[#CED1D4] bg-white"
                            }`}
                            style={
                              isSelected
                                ? {
                                    borderColor: theme.accentColor,
                                    backgroundColor: theme.accentColor,
                                  }
                                : undefined
                            }
                          >
                            {isSelected ? <Check className="h-3 w-3" /> : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : null}

                {/* OPTIONAL CUSTOM CUSTOMER FIELD (STRIPE CUSTOM FIELD) */}
                {link.collectNote ? (
                  <div>
                    <label
                      htmlFor="plink-customer-note"
                      className="mb-1.5 flex items-center justify-between text-[12.5px] font-semibold text-[#0A0D12]"
                    >
                      <span>
                        {link.noteLabel}
                        {link.noteRequired ? (
                          <span className="ml-0.5 text-[#F26110]">*</span>
                        ) : (
                          <span className="ml-1 font-medium text-[#93979F]">
                            (optional)
                          </span>
                        )}
                      </span>
                    </label>
                    <input
                      id="plink-customer-note"
                      type="text"
                      maxLength={160}
                      disabled={isTapping}
                      value={customerNote}
                      onChange={(e) => {
                        setCustomerNote(e.target.value);
                        if (noteValidationError) setNoteValidationError(null);
                      }}
                      placeholder={link.notePlaceholder}
                      className={`h-11 w-full rounded-[14px] border bg-[#F9FAFB] px-3.5 text-[13.5px] font-medium text-[#0A0D12] placeholder:text-[#93979F] focus:bg-white focus:outline-none ${
                        noteValidationError
                          ? "border-[#F26110]"
                          : "border-[#E8EAEC] focus:border-[#0099FF]"
                      }`}
                    />
                    {noteValidationError ? (
                      <p className="mt-1 text-[12px] font-semibold text-[#F26110]">
                        {noteValidationError}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                {/* Reward Teaser Accordion */}
                {branding.showRewardTeaser !== false ? (
                  <div className="rounded-[20px] border border-[#F1E6FF] bg-[#F9F5FF] p-3.5">
                    <div className="flex items-start gap-2.5">
                      <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#F1E6FF] text-[#8052FF]">
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] leading-[1.4] font-medium text-[#0A0D12]">
                          Every tap can win{" "}
                          <span className="font-semibold text-[#065F46]">
                            100% Free
                          </span>{" "}
                          or{" "}
                          <span className="font-semibold text-[#5B21B6]">
                            NVDA / NET shares
                          </span>
                        </p>
                        <button
                          type="button"
                          onClick={() => setRewardsExpanded((v) => !v)}
                          aria-expanded={rewardsExpanded}
                          className="mt-1.5 inline-flex cursor-pointer items-center gap-1 text-[11.5px] font-semibold text-[#6D28D9]"
                        >
                          <span>
                            How rewards work · Pool {poolBalanceFormatted}
                          </span>
                          <ChevronDown
                            className={`h-3 w-3 transition-transform ${
                              rewardsExpanded ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {rewardsExpanded ? (
                      <div className="mt-3 space-y-2 border-t border-[#F1E6FF] pt-3">
                        <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                          <span className="rounded-full bg-[#D3F6E3] px-2.5 py-0.5 text-[#065F46]">
                            {freePct}% Free
                          </span>
                          <span className="rounded-full bg-white px-2.5 py-0.5 text-[#6D28D9]">
                            {stockPct}% Stock
                          </span>
                          <span className="rounded-full bg-[#EBF6FF] px-2.5 py-0.5 text-[#0069E0]">
                            {normalPct}% Standard
                          </span>
                        </div>
                        <p className="text-[11.5px] font-medium text-[#6B7280]">
                          Pool covers ~{estimatedFreeOrders} free orders ·
                          Verifiably fair MagicBlock VRF on Solana.
                        </p>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {/* Total Breakdown */}
                <div className="space-y-2 border-t border-[#E8EAEC] pt-4 text-[13.5px]">
                  <div className="flex items-center justify-between text-[#535862]">
                    <span className="truncate">{activeLineLabel}</span>
                    <span
                      className="font-medium text-[#0A0D12] tabular-nums"
                      style={{ fontFamily: "var(--font-mono)" }}
                    >
                      {formatMicroUsd(activeAmountMicro)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[#535862]">
                    <span>Network Fee</span>
                    <span
                      className="font-medium text-[#065F46] tabular-nums"
                      style={{ fontFamily: "var(--font-mono)" }}
                    >
                      $0.00
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between border-t border-[#F4F5F6] pt-3">
                    <span
                      className="text-[16px] font-medium text-[#0A0D12]"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      Total
                    </span>
                    {showFreeOverride && activeReceipt ? (
                      <div className="flex items-baseline gap-2">
                        <span
                          className="text-[15px] font-medium text-[#6B7280] line-through tabular-nums"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          {formatMicroUsd(
                            activeReceipt.accounting.itemPriceUsdcMicro,
                          )}
                        </span>
                        <span
                          className="text-[22px] font-medium text-[#065F46] tabular-nums"
                          style={{ fontFamily: "var(--font-display)" }}
                        >
                          $0.00
                        </span>
                      </div>
                    ) : (
                      <span
                        className="text-[22px] font-medium tracking-[-0.02em] text-[#0A0D12] tabular-nums"
                        style={{ fontFamily: "var(--font-display)" }}
                      >
                        {formatMicroUsd(activeAmountMicro)}
                      </span>
                    )}
                  </div>
                </div>
              </section>

              {/* =============================================================
                  RIGHT COLUMN: PAYMENT METHOD + 3D CARD + 60FPS GACHA STAGE
                 ============================================================= */}
              <section
                aria-label="Hosted Checkout Payment"
                className="relative flex flex-col gap-5 overflow-hidden rounded-[32px] p-5 transition-colors duration-[450ms] sm:p-7"
                style={getStageSurface(
                  stage,
                  activeReceipt?.outcome ?? null,
                  theme,
                )}
              >
                {/* STATE 2: OUTCOME REVEAL + AFTER-PAYMENT CONFIRMATION */}
                {isRevealing && activeReceipt ? (
                  <>
                    <div
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[20px] px-4 py-3 text-white"
                      style={brandedBarStyle}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-semibold">
                          TapMaybe Card
                        </span>
                        <span className="text-white/40">·</span>
                        <span
                          className="text-[15px] font-medium tabular-nums"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          {usdcDisplay}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void pos.topUp()}
                        disabled={pos.isTopUpLoading || pos.isAtBalanceCap}
                        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-white px-2.5 text-[11.5px] font-semibold text-[#0A0D12] disabled:opacity-60"
                      >
                        <span>
                          {pos.isAtBalanceCap ? "Max $250" : "+ Deposit $25"}
                        </span>
                      </button>
                    </div>

                    {/* FREE REBATE */}
                    {activeReceipt.outcome === "free_rebate" ? (
                      <div className="stage-free-glow relative rounded-[26px] bg-white px-6 py-7 text-center">
                        <div className="flex justify-center">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D3F6E3] px-3.5 py-1 text-[12px] font-semibold text-[#065F46]">
                            <Sparkles className="h-3.5 w-3.5" />
                            On the house
                          </span>
                        </div>
                        <div className="odometer-drop-free mt-4 justify-center">
                          <span
                            className="odometer-old-price text-[24px] leading-none font-medium"
                            style={{ fontFamily: "var(--font-display)" }}
                          >
                            {formatMicroUsd(
                              activeReceipt.accounting.itemPriceUsdcMicro,
                            )}
                          </span>
                          <span
                            className="odometer-new-price text-[50px] leading-none font-medium tracking-[-0.03em]"
                            style={{ fontFamily: "var(--font-display)" }}
                          >
                            $0.00
                          </span>
                        </div>
                        <h2
                          className="mt-3 text-[22px] font-medium text-[#0A0D12]"
                          style={{ fontFamily: "var(--font-display)" }}
                        >
                          $0.00 — On the house!
                        </h2>
                        <p className="mx-auto mt-1.5 max-w-[360px] text-[13.5px] font-medium text-[#535862]">
                          Covered by {shopName}&apos;s reward pool. Merchant was
                          paid in full.
                        </p>
                      </div>
                    ) : null}

                    {/* STOCK BONUS */}
                    {(activeReceipt.outcome === "stock_nvdax" ||
                      activeReceipt.outcome === "stock_netx") &&
                    activeReceipt.stockReward ? (
                      <div className="space-y-3">
                        {(() => {
                          const info = getStockDisplay(
                            activeReceipt.stockReward.symbol,
                          );
                          return (
                            <>
                              <div className="equity-flip-scene">
                                <div className="genie-card-stock equity-flip-card rounded-[24px] p-5 text-white sm:p-6">
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="flex items-center gap-3">
                                      <StockLogoBadge
                                        symbol={
                                          activeReceipt.stockReward.symbol
                                        }
                                        size="lg"
                                        surface="glass"
                                      />
                                      <div>
                                        <p className="text-[12px] font-semibold text-[#E4CCFF]">
                                          {info.name} · {info.ticker}
                                        </p>
                                        <h2
                                          className="mt-0.5 text-[24px] leading-tight font-medium text-white"
                                          style={{
                                            fontFamily: "var(--font-display)",
                                          }}
                                        >
                                          +
                                          {formatMicroUsd(
                                            activeReceipt.stockReward
                                              .usdValueMicro,
                                          )}{" "}
                                          {info.name} ({info.ticker})
                                        </h2>
                                      </div>
                                    </div>
                                    <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold">
                                      Stock Won
                                    </span>
                                  </div>
                                  <div className="mt-4 flex items-center justify-between border-t border-white/15 pt-3 text-[12.5px]">
                                    <span
                                      className="font-medium text-[#E1F1FF] tabular-nums"
                                      style={{ fontFamily: "var(--font-mono)" }}
                                    >
                                      +
                                      {formatStockAmount(
                                        activeReceipt.stockReward.amountRaw,
                                      )}{" "}
                                      {info.ticker} shares
                                    </span>
                                    <span className="text-white/80">
                                      Paid{" "}
                                      {formatMicroUsd(
                                        activeReceipt.accounting
                                          .buyerPaidUsdcMicro,
                                      )}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </>
                          );
                        })()}
                      </div>
                    ) : null}

                    {/* NORMAL PAID */}
                    {activeReceipt.outcome === "normal_paid" ? (
                      <div className="stage-reveal-pop flex flex-col items-center rounded-[26px] bg-white px-6 py-7 text-center">
                        <div className="shield-check-circle">
                          <svg
                            width="24"
                            height="24"
                            viewBox="0 0 24 24"
                            fill="none"
                          >
                            <path
                              d="M5.5 12.5L9.8 16.8L18.5 7.8"
                              className="shield-check-path"
                            />
                          </svg>
                        </div>
                        <h2
                          className="mt-4 text-[26px] font-medium text-[#0A0D12] tabular-nums"
                          style={{ fontFamily: "var(--font-display)" }}
                        >
                          Paid{" "}
                          {formatMicroUsd(
                            activeReceipt.accounting.buyerPaidUsdcMicro,
                          )}
                        </h2>
                        <p className="mt-1.5 text-[13.5px] font-medium text-[#535862]">
                          Private payment settled on Solana Devnet.
                        </p>
                      </div>
                    ) : null}

                    {/* AFTER-PAYMENT MERCHANT MESSAGE / REDIRECT CTA */}
                    <div className="rounded-[22px] border border-[#EEF0F1] bg-white p-4">
                      <p className="text-[13.5px] leading-[1.45] font-medium text-[#0A0D12]">
                        {link.afterPaymentMessage}
                      </p>
                      {customerNote.trim() ? (
                        <p className="mt-1.5 text-[12px] font-medium text-[#6B7280]">
                          {link.noteLabel}:{" "}
                          <span className="font-semibold text-[#0A0D12]">
                            {customerNote.trim()}
                          </span>
                        </p>
                      ) : null}
                      {link.afterPaymentMode === "redirect" &&
                      link.redirectUrl ? (
                        <a
                          href={link.redirectUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="genie-btn-obsidian mt-3 h-10 w-full text-[13.5px] no-underline"
                        >
                          <span>Continue to {shopName}</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      ) : null}
                    </div>

                    {/* Verified Receipt Strip */}
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-[#EEF0F1] bg-white px-4 py-3">
                      <div className="flex items-center gap-3">
                        <a
                          href={activeReceipt.proof.explorerUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0 rounded-[10px] border border-[#EEF0F1] bg-white p-1"
                        >
                          <QRCodeSVG
                            value={activeReceipt.proof.explorerUrl}
                            size={40}
                            level="M"
                            bgColor="#FFFFFF"
                            fgColor="#0A0D12"
                          />
                        </a>
                        <div>
                          <p
                            className="text-[12.5px] font-semibold text-[#0A0D12] tabular-nums"
                            style={{ fontFamily: "var(--font-mono)" }}
                          >
                            {activeReceipt.receiptNumber} ·{" "}
                            {formatLatencyMs(
                              activeReceipt.telemetry.totalLatencyMs,
                            )}
                          </p>
                          <p className="text-[11px] font-semibold text-[#065F46]">
                            {activeReceipt.proof.explorerStatus === "committed"
                              ? "Anchored on Solana L1 ✓"
                              : "Verified on Intel TDX PER ✓"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openReceiptDrawer(activeReceipt)}
                          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full bg-[#F6F7F8] px-3 text-[12px] font-semibold text-[#0A0D12]"
                        >
                          <ReceiptText className="h-3.5 w-3.5 text-[#535862]" />
                          <span>Receipt</span>
                        </button>
                        <a
                          href={activeReceipt.proof.explorerUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-8 items-center gap-1 rounded-full bg-[#F0F8FF] px-3 text-[12px] font-semibold text-[#0069E0]"
                        >
                          <span>Explorer</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </div>

                    {/* Actions Row */}
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {!isLinkUnavailable ? (
                        <button
                          type="button"
                          onClick={() => {
                            setStage("ready");
                            setCheckoutError(null);
                          }}
                          className="genie-btn-obsidian h-[50px] w-full"
                        >
                          <RefreshCw className="h-4 w-4" />
                          <span>Pay Again</span>
                        </button>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => setCustomerTab("wallet")}
                        className={`inline-flex h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-[32px] bg-white px-5 text-[14.5px] font-semibold text-[#0A0D12] ${
                          isLinkUnavailable ? "sm:col-span-2" : ""
                        }`}
                        style={{
                          boxShadow:
                            "var(--shadow-btn-light, 0 1px 2px 0 rgba(113, 118, 128, 0.12), 0 0 0 1px rgba(232, 234, 236, 0.9))",
                        }}
                      >
                        <Wallet className="h-4 w-4 text-[#535862]" />
                        <span>View My Wallet</span>
                      </button>
                    </div>
                  </>
                ) : isTapping ? (
                  /* STATE 1.5: LIVE 60FPS PRIZE REEL GACHA */
                  <>
                    <div
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[20px] px-4 py-3 text-white"
                      style={brandedBarStyle}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-semibold">
                          TapMaybe Card
                        </span>
                        <span className="text-white/40">·</span>
                        <span
                          className="text-[15px] font-medium tabular-nums"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          {usdcDisplay}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/18 px-3 py-1 text-[11.5px] font-semibold text-white">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#A8ECC7]" />
                        <span>
                          {activeLineLabel} · {formatMicroUsd(activeAmountMicro)}
                        </span>
                      </span>
                    </div>

                    <RewardGachaReel
                      resolvedOutcome={pendingOutcome}
                      orderPriceText={formatMicroUsd(activeAmountMicro)}
                      onComplete={completeGachaReveal}
                    />
                  </>
                ) : (
                  /* STATE 1: READY — WALLET IDENTITY 3D CARD + PAY CTA */
                  <>
                    {/* Glossy Branded 3D TapMaybe Card */}
                    <div
                      className="genie-card-3d mx-auto flex min-h-[214px] w-full max-w-[460px] flex-col justify-between p-5 text-white sm:p-6"
                      style={brandedCardStyle}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="text-[15px] font-medium text-white"
                            style={{ fontFamily: "var(--font-display)" }}
                          >
                            TapMaybe Card
                          </span>
                          <span
                            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white"
                            style={{
                              backgroundColor: "rgba(255, 255, 255, 0.18)",
                              border: "1px solid rgba(255, 255, 255, 0.28)",
                            }}
                          >
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{
                                backgroundColor:
                                  !isWalletConnected ||
                                  isWalletSyncing ||
                                  needsActivation
                                    ? "#FFF2BE"
                                    : "#A8ECC7",
                              }}
                            />
                            {!isWalletConnected
                              ? "Wallet Required"
                              : isWalletSyncing
                                ? "Syncing"
                                : needsActivation
                                  ? "Setup"
                                  : "Ready"}
                          </span>
                        </div>

                        {isWalletConnected && !isWalletSyncing ? (
                          <button
                            type="button"
                            onClick={() => void pos.topUp()}
                            disabled={pos.isTopUpLoading || pos.isAtBalanceCap}
                            className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-white px-3 text-[12px] font-semibold text-[#0A0D12] transition-transform hover:scale-[1.03] disabled:opacity-65"
                            style={{
                              boxShadow: "0 2px 10px rgba(0, 42, 102, 0.18)",
                            }}
                          >
                            {pos.isTopUpLoading ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0069E0]" />
                            ) : pos.topUpToast ? (
                              <Check className="h-3.5 w-3.5 text-[#065F46]" />
                            ) : null}
                            <span>
                              {pos.isAtBalanceCap
                                ? "Max $250"
                                : pos.topUpToast
                                  ? "+$25 Deposited"
                                  : "+ Deposit $25"}
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openWalletModal(true)}
                            className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-white px-3 text-[12px] font-semibold text-[#0A0D12]"
                            style={{
                              boxShadow: "0 2px 10px rgba(0, 42, 102, 0.18)",
                            }}
                          >
                            <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Connect</span>
                          </button>
                        )}
                      </div>

                      <div className="my-3.5">
                        {!isWalletConnected ? (
                          <>
                            <p className="text-[11.5px] font-medium text-white/80">
                              Wallet Identity
                            </p>
                            <p
                              className="mt-1 text-[26px] leading-tight font-medium tracking-[-0.02em] text-white sm:text-[30px]"
                              style={{ fontFamily: "var(--font-display)" }}
                            >
                              Connect Wallet
                            </p>
                            <p className="mt-1 text-[12px] font-medium text-white/80">
                              Your Solana wallet holds your balance &amp; stock
                              rewards
                            </p>
                          </>
                        ) : isWalletSyncing ? (
                          <div className="flex items-center gap-2 py-2 text-[20px] font-medium text-white">
                            <Loader2 className="h-5 w-5 animate-spin" />
                            <span>Syncing balance...</span>
                          </div>
                        ) : (
                          <>
                            <p className="text-[11.5px] font-medium text-white/80">
                              {session?.walletAddress
                                ? `Wallet · ${truncateAddress(session.walletAddress, 4, 4)}`
                                : "Connected Solana Wallet"}
                            </p>
                            <div className="mt-1 flex items-baseline gap-2">
                              <span
                                className="text-[38px] leading-none font-medium tracking-[-0.02em] text-white tabular-nums sm:text-[42px]"
                                style={{ fontFamily: "var(--font-display)" }}
                              >
                                {usdcDisplay}
                              </span>
                              <span className="text-[12px] font-medium text-white/70">
                                USDC
                              </span>
                            </div>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCustomerTab("wallet")}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold text-white"
                          style={{
                            backgroundColor: "rgba(10, 13, 18, 0.22)",
                            border: "1px solid rgba(255, 255, 255, 0.24)",
                          }}
                        >
                          <StockLogoIcon
                            symbol="NVDAx"
                            size={13}
                            color="#9AE62E"
                          />
                          <span>NVDA</span>
                          <span
                            className="tabular-nums"
                            style={{ fontFamily: "var(--font-mono)" }}
                          >
                            {isWalletConnected
                              ? formatMicroUsd(
                                  balances?.holdings.nvdax.usdValueMicro ?? 0,
                                )
                              : "—"}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setCustomerTab("wallet")}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold text-white"
                          style={{
                            backgroundColor: "rgba(10, 13, 18, 0.22)",
                            border: "1px solid rgba(255, 255, 255, 0.24)",
                          }}
                        >
                          <StockLogoIcon
                            symbol="NETx"
                            size={14}
                            color="#FF9A3C"
                          />
                          <span>NET</span>
                          <span
                            className="tabular-nums"
                            style={{ fontFamily: "var(--font-mono)" }}
                          >
                            {isWalletConnected
                              ? formatMicroUsd(
                                  balances?.holdings.netx.usdValueMicro ?? 0,
                                )
                              : "—"}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Error or Action CTA */}
                    <div className="mx-auto flex w-full max-w-[460px] flex-col items-center gap-3">
                      {checkoutError ? (
                        <div className="flex w-full items-start gap-2.5 rounded-[20px] bg-white p-3.5 text-[#9A3412]">
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F26110]" />
                          <p className="text-[12.5px] font-medium">
                            {checkoutError}
                          </p>
                        </div>
                      ) : null}

                      {!isWalletConnected ? (
                        <button
                          type="button"
                          onClick={() => openWalletModal(true)}
                          className="genie-btn-obsidian h-[56px] w-full text-[16px]"
                        >
                          <Wallet className="h-4.5 w-4.5" aria-hidden="true" />
                          <span>Connect Solana Wallet</span>
                        </button>
                      ) : isWalletSyncing ? (
                        <button
                          type="button"
                          disabled
                          className="genie-btn-obsidian h-[56px] w-full opacity-80"
                        >
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Loading wallet identity...</span>
                        </button>
                      ) : needsActivation ? (
                        <button
                          type="button"
                          onClick={() => void pos.activateWallet()}
                          disabled={pos.isActivatingWallet}
                          className="genie-btn-obsidian h-[54px] w-full"
                        >
                          {pos.isActivatingWallet ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <ShieldCheck className="h-4 w-4" />
                          )}
                          <span>
                            {pos.isActivatingWallet
                              ? "Enabling 1-Tap Checkout..."
                              : "Enable 1-Tap Wallet Checkout"}
                          </span>
                        </button>
                      ) : insufficientBalance ? (
                        <button
                          type="button"
                          onClick={() => void pos.topUp()}
                          disabled={pos.isTopUpLoading}
                          className="genie-btn-obsidian h-[56px] w-full"
                        >
                          {pos.isTopUpLoading ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Plus className="h-4 w-4" />
                          )}
                          <span>Deposit $25.00 Devnet USDC</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handlePayNow()}
                          disabled={
                            (pos.isHydrating && !balances) || !isAmountValid
                          }
                          className="genie-btn-obsidian h-[56px] w-full text-[16.5px] disabled:opacity-50"
                        >
                          <span className="genie-btn-roll-wrap">
                            <span className="genie-btn-roll-text">
                              Pay {formatMicroUsd(activeAmountMicro)}
                            </span>
                          </span>
                        </button>
                      )}

                      <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1.5 text-center">
                        <span className="text-[12.5px] font-medium text-[#2D4A68]">
                          Instant private payment · Zero wallet pop-ups
                        </span>
                        <button
                          type="button"
                          onClick={openStackDrawer}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white/85 px-2.5 py-0.5 text-[11.5px] font-semibold text-[#0069E0]"
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                          <span>
                            Verified on Solana
                            {pos.liveLatencyMs !== null
                              ? ` · ${formatLatencyMs(pos.liveLatencyMs)}`
                              : " · <1s"}
                          </span>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </section>
            </div>
          </div>
        )}
      </main>

      <footer className="w-full px-4 pb-6 text-center">
        <button
          type="button"
          onClick={openStackDrawer}
          className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-white/90 px-4 py-2 text-[12px] font-medium text-[#535862] transition-all hover:bg-white hover:text-[#0A0D12]"
          style={{
            boxShadow:
              "0 1px 2px rgba(4, 69, 144, 0.06), 0 0 0 1px rgba(232, 234, 236, 0.8)",
          }}
        >
          <span className="h-2 w-2 rounded-full bg-[#10B981]" />
          <ShieldCheck
            className="h-3.5 w-3.5"
            style={{ color: theme.badgeText }}
          />
          <span>
            Powered by TapMaybe · Solana &amp; MagicBlock · Verified On-Chain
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
        onSelectReceipt={(chosen) => setDrawerReceiptId(chosen.id)}
        proofOfWork={pos.proofOfWork}
        executionRail={pos.executionRail}
        isShieldedTee={pos.isShieldedTee}
        liveLatencyMs={pos.liveLatencyMs}
      />

      <PortfolioWithdrawModal
        open={portfolioOpen}
        onClose={() => setPortfolioOpen(false)}
        balances={balances}
        session={session}
        connectedWalletAddress={pos.connectedWalletAddress}
        onBalancesUpdated={pos.updateBalances}
        onRefreshState={pos.refreshState}
      />
    </div>
  );
}
