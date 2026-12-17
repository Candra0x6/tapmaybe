"use client";

import { useCallback, useEffect, useState } from "react";
import {
  DEFAULT_STOREFRONT_BRANDING,
  getStorefrontTheme,
  type CreateOrderRequest,
  type MerchantDashboardResponse,
  type MerchantOrderDTO,
} from "@tapmaybe/shared";
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Landmark,
  Link2,
  MonitorSmartphone,
  ReceiptText,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import {
  createMerchantOrder,
  getMerchantDashboard,
  getMerchantOrder,
  isApiClientError,
} from "@/lib/api";
import { StorefrontIconBadge } from "@/components/pos/StorefrontIconBadge";
import { ChargeQrModal } from "./ChargeQrModal";
import { OrdersTab } from "./OrdersTab";
import { PaymentLinksTab } from "./PaymentLinksTab";
import { PosTerminalTab } from "./PosTerminalTab";
import { RewardsCatalogTab } from "./RewardsCatalogTab";
import { TreasuryTab } from "./TreasuryTab";
import { getRailTooltip, type MerchantTabId } from "./merchantHelpers";

export interface MerchantPortalShellProps {
  onMerchantDataChanged?: () => void;
}

function TapMaybeLogoMark({ compact = false }: { compact?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center ${
        compact ? "h-7 w-7 rounded-[9px]" : "h-8 w-8 rounded-[10px]"
      }`}
      style={{
        background:
          "var(--grad-card-3d-blue, linear-gradient(180deg, #479DFF 11.43%, #0069E0 78.2%))",
        border: "1px solid var(--color-accent-blue, #0069E0)",
        boxShadow:
          "inset 0 2px 1px 0 var(--color-accent-blue-sheen, #80BBFF), 0 4px 10px -2px rgba(0, 105, 224, 0.28)",
      }}
    >
      <svg
        width={compact ? "15" : "17"}
        height={compact ? "15" : "17"}
        viewBox="0 0 20 20"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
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
  );
}

export function MerchantPortalShell({
  onMerchantDataChanged,
}: MerchantPortalShellProps) {
  const [activeTab, setActiveTab] = useState<MerchantTabId>("links");
  const [dashboard, setDashboard] = useState<MerchantDashboardResponse | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [origin, setOrigin] = useState("");
  const [copiedSidebarLink, setCopiedSidebarLink] = useState(false);

  // Live QR Modal & Order state
  const [activeOrder, setActiveOrder] = useState<MerchantOrderDTO | null>(null);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isCreatingOrder, setIsCreatingOrder] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  const hydrateDashboard = useCallback(
    async (options?: { syncActiveOrder?: boolean; silent?: boolean }) => {
      if (!options?.silent) {
        setIsRefreshing(true);
      }
      try {
        const data = await getMerchantDashboard();
        setDashboard(data);
        setLoadError(null);

        if (options?.syncActiveOrder && data.activeOrder) {
          setActiveOrder((prev) => {
            if (!prev) return data.activeOrder;
            if (prev.orderId === data.activeOrder?.orderId) {
              return data.activeOrder;
            }
            return prev;
          });
        }
      } catch (err) {
        setLoadError(
          isApiClientError(err)
            ? err.message
            : "Unable to load Merchant Portal. Please retry.",
        );
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [],
  );

  useEffect(() => {
    void hydrateDashboard({ syncActiveOrder: true, silent: true });
  }, [hydrateDashboard]);

  // Resolve currently pending order for polling and indicators
  const pendingOrder: MerchantOrderDTO | null =
    activeOrder && activeOrder.status === "pending"
      ? activeOrder
      : dashboard?.activeOrder && dashboard.activeOrder.status === "pending"
        ? dashboard.activeOrder
        : null;

  const pendingOrderId = pendingOrder?.orderId ?? null;

  // Live 650ms polling via getMerchantOrder(orderId) while an order is pending
  useEffect(() => {
    if (!pendingOrderId) return;

    let cancelled = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const poll = async () => {
      try {
        const res = await getMerchantOrder(pendingOrderId);
        if (cancelled) return;

        if (res.order.status !== "pending") {
          setActiveOrder(res.order);
          setIsQrModalOpen(true);
          onMerchantDataChanged?.();
          void hydrateDashboard({ syncActiveOrder: false, silent: true });
          return;
        }
      } catch {
        // Ignore transient network hiccups and keep polling
      }

      if (!cancelled) {
        timerId = setTimeout(poll, 650);
      }
    };

    timerId = setTimeout(poll, 650);

    return () => {
      cancelled = true;
      if (timerId !== null) {
        clearTimeout(timerId);
      }
    };
  }, [hydrateDashboard, onMerchantDataChanged, pendingOrderId]);

  const handleCreateOrder = async (
    payload: CreateOrderRequest,
  ): Promise<boolean> => {
    if (isCreatingOrder) return false;
    setOrderError(null);
    setIsCreatingOrder(true);

    try {
      const { order } = await createMerchantOrder(payload);
      setActiveOrder(order);
      setIsQrModalOpen(true);
      onMerchantDataChanged?.();
      void hydrateDashboard({ syncActiveOrder: false, silent: true });
      return true;
    } catch (err) {
      setOrderError(
        isApiClientError(err)
          ? err.message
          : "Could not create QR bill. Please retry.",
      );
      return false;
    } finally {
      setIsCreatingOrder(false);
    }
  };

  const handleStartNewSale = () => {
    setIsQrModalOpen(false);
    setActiveOrder(null);
  };

  const handleOpenPendingQr = (order: MerchantOrderDTO) => {
    setActiveOrder(order);
    setIsQrModalOpen(true);
  };

  const storeName = dashboard?.shop.shopName ?? "TapMaybe Cafe";
  const shopBranding = dashboard?.shop.branding ?? DEFAULT_STOREFRONT_BRANDING;
  const shopTheme = getStorefrontTheme(shopBranding.accentTheme);
  const primaryActiveLink =
    dashboard?.paymentLinks?.find((l) => l.active) ??
    dashboard?.paymentLinks?.[0] ??
    null;
  const liveStorefrontPath =
    primaryActiveLink?.payPath ??
    `/p/${shopBranding.slug || DEFAULT_STOREFRONT_BRANDING.slug}`;
  const liveStorefrontUrl = origin
    ? `${origin}${liveStorefrontPath}`
    : liveStorefrontPath;
  const activeLinksCount =
    dashboard?.paymentLinks?.filter((l) => l.active).length ?? 0;
  const settledOrdersCount = dashboard?.revenue.totalSettledOrders ?? 0;
  const liveRevenueFormatted = dashboard?.revenue.erFormatted ?? "$0.00";
  const railTooltip = dashboard
    ? getRailTooltip(dashboard.activeRail)
    : "Intel TDX Private Ephemeral Rollup";

  const handleCopyStorefrontLink = async () => {
    try {
      await navigator.clipboard.writeText(liveStorefrontUrl);
      setCopiedSidebarLink(true);
      setTimeout(() => setCopiedSidebarLink(false), 1800);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const navItems: readonly {
    id: MerchantTabId;
    label: string;
    mobileLabel: string;
    icon: typeof MonitorSmartphone;
  }[] = [
    {
      id: "links",
      label: "Payment Links",
      mobileLabel: "Links",
      icon: Link2,
    },
    {
      id: "terminal",
      label: "POS Terminal",
      mobileLabel: "POS",
      icon: MonitorSmartphone,
    },
    {
      id: "orders",
      label: "Orders",
      mobileLabel: "Orders",
      icon: ReceiptText,
    },
    {
      id: "treasury",
      label: "Treasury",
      mobileLabel: "Treasury",
      icon: Landmark,
    },
    {
      id: "rewards",
      label: "Rewards & Catalog",
      mobileLabel: "Rewards",
      icon: Sparkles,
    },
  ];

  return (
    <div className="genie-page-bg flex min-h-[100dvh] w-full flex-col lg:flex-row">
      {/* ===================================================================
          DESKTOP PERSISTENT LEFT SIDEBAR (244px · PURE #FFFFFF · STRIPE STYLE)
         =================================================================== */}
      <aside
        aria-label="Merchant Portal Navigation"
        className="sticky top-0 hidden h-[100dvh] w-[244px] shrink-0 flex-col border-r border-[#E8EAEC] bg-white lg:flex"
      >
        {/* Top Brand + Active Store */}
        <div className="border-b border-[#F4F5F6] px-5 pt-6 pb-5">
          <div className="flex items-center gap-2.5">
            <TapMaybeLogoMark />
            <span
              className="text-[19px] font-medium tracking-[-0.02em] text-[#0A0D12]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              TapMaybe
            </span>
            <span className="rounded-full bg-[#F0F8FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#0069E0]">
              Merchant
            </span>
          </div>

          <div className="mt-4 flex items-center gap-2.5 rounded-[14px] bg-[#F9FAFB] px-3 py-2.5">
            <StorefrontIconBadge
              icon={shopBranding.icon}
              themeId={shopBranding.accentTheme}
              size="xs"
            />
            <div className="min-w-0">
              <p className="truncate text-[13.5px] font-semibold text-[#0A0D12]">
                {storeName}
              </p>
              <p
                className="truncate text-[11px] font-medium text-[#6B7280]"
                style={{ fontFamily: "var(--font-mono)" }}
              >
                {liveStorefrontPath}
              </p>
            </div>
          </div>
        </div>

        {/* 4 Workspace Navigation Items */}
        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Workspaces">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={isActive ? "page" : undefined}
                className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-[14px] px-3 py-2.5 text-[14px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] ${
                  isActive
                    ? "bg-[#F0F8FF] font-semibold text-[#0069E0]"
                    : "font-medium text-[#535862] hover:bg-[#F9FAFB] hover:text-[#0A0D12]"
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? "text-[#0069E0]" : "text-[#6B7280]"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </span>

                {/* Dynamic Contextual Micro-Badges */}
                {item.id === "links" ? (
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                      isActive
                        ? "bg-white text-[#0069E0]"
                        : "bg-[#F6F7F8] text-[#6B7280]"
                    }`}
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {activeLinksCount}
                  </span>
                ) : null}

                {item.id === "terminal" && pendingOrder ? (
                  <span
                    aria-label="Open QR bill active"
                    title="Open QR bill awaiting customer tap"
                    className="genie-status-pulse"
                  />
                ) : null}

                {item.id === "orders" ? (
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                      isActive
                        ? "bg-white text-[#0069E0]"
                        : "bg-[#F6F7F8] text-[#6B7280]"
                    }`}
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {settledOrdersCount}
                  </span>
                ) : null}

                {item.id === "treasury" ? (
                  <span
                    className={`shrink-0 text-[12px] font-semibold tabular-nums ${
                      isActive ? "text-[#0069E0]" : "text-[#6B7280]"
                    }`}
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {liveRevenueFormatted}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Bottom Live Customer Pay Link Card + Network Status */}
        <div className="space-y-2.5 border-t border-[#F4F5F6] px-4 py-4">
          <div
            className="rounded-[18px] border p-3"
            style={{
              backgroundColor: shopTheme.softBg,
              borderColor: shopTheme.softBorder,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className="text-[11px] font-semibold"
                style={{ color: shopTheme.badgeText }}
              >
                Customer Pay Link
              </span>
              <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
            </div>

            <p
              className="mt-1 truncate text-[12px] font-semibold text-[#0A0D12]"
              style={{ fontFamily: "var(--font-mono)" }}
              title={liveStorefrontUrl}
            >
              {liveStorefrontPath}
            </p>

            <div className="mt-2.5 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => void handleCopyStorefrontLink()}
                className="inline-flex h-8 cursor-pointer items-center justify-center gap-1 rounded-full bg-white px-2 text-[11.5px] font-semibold text-[#0A0D12] transition-colors hover:bg-[#F9FAFB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
                style={{ boxShadow: "0 1px 2px rgba(10, 13, 18, 0.06)" }}
              >
                {copiedSidebarLink ? (
                  <>
                    <Check
                      className="h-3 w-3 text-[#0E9F6E]"
                      aria-hidden="true"
                    />
                    <span className="text-[#065F46]">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>

              <a
                href={liveStorefrontPath}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center justify-center gap-1 rounded-full bg-[#181D27] px-2 text-[11.5px] font-semibold text-white no-underline transition-colors hover:bg-[#0A0D12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
              >
                <span>Open</span>
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div
            title={railTooltip}
            className="flex items-center gap-2 rounded-full bg-[#F6F7F8] px-3 py-1.5 text-[11.5px] font-semibold text-[#535862]"
          >
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#10B981] opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#10B981]" />
            </span>
            <span className="truncate">Solana Devnet · Active</span>
          </div>
        </div>
      </aside>

      {/* ===================================================================
          MOBILE HEADER (< lg): BRAND BAR + FITTED 5-TAB PILL BAR (ZERO OVERFLOW)
         =================================================================== */}
      <header className="sticky top-0 z-30 border-b border-[#E8EAEC] bg-white lg:hidden">
        <div className="flex items-center justify-between gap-2 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <TapMaybeLogoMark compact />
            <span
              className="truncate text-[16px] font-medium tracking-[-0.02em] text-[#0A0D12]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {storeName}
            </span>
            <span className="shrink-0 rounded-full bg-[#F0F8FF] px-2 py-0.5 text-[10.5px] font-semibold text-[#0069E0]">
              Merchant
            </span>
          </div>

          <a
            href={liveStorefrontPath}
            target="_blank"
            rel="noopener noreferrer"
            className="genie-btn-obsidian h-8 shrink-0 rounded-full px-3 text-[11.5px] no-underline"
          >
            <span>Pay Page</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>

        <nav
          aria-label="Merchant workspaces"
          className="px-3 pb-2.5"
        >
          <div className="grid grid-cols-5 gap-1 rounded-full bg-[#F6F7F8] p-1">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={`inline-flex h-8 cursor-pointer items-center justify-center gap-1 rounded-full px-1 text-[11px] font-semibold whitespace-nowrap transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] ${
                    isActive
                      ? "bg-white text-[#0A0D12]"
                      : "text-[#535862] hover:text-[#0A0D12]"
                  }`}
                  style={
                    isActive
                      ? { boxShadow: "0 1px 2px rgba(10, 13, 18, 0.08)" }
                      : undefined
                  }
                >
                  <span>{item.mobileLabel}</span>
                  {item.id === "terminal" && pendingOrder ? (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#0099FF]"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* ===================================================================
          SPACIOUS CENTERED WORKSPACE CANVAS
         =================================================================== */}
      <main className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-[1120px] px-4 py-5 sm:px-6 sm:py-7">
          {isLoading && !dashboard ? (
            <div className="space-y-6">
              <div className="h-10 w-60 animate-pulse rounded-[16px] bg-white/80" />
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="h-[460px] animate-pulse rounded-[28px] bg-white/85 lg:col-span-7" />
                <div className="h-[460px] animate-pulse rounded-[28px] bg-white/85 lg:col-span-5" />
              </div>
            </div>
          ) : loadError && !dashboard ? (
            <div className="flex flex-col items-center justify-center rounded-[32px] border border-[#E8EAEC] bg-white px-6 py-16 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FFF2EB] text-[#F26110]">
                <AlertCircle className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2
                className="mt-4 text-[22px] font-medium tracking-[-0.02em] text-[#0A0D12]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Unable to reach Merchant Portal
              </h2>
              <p className="mt-1.5 max-w-[380px] text-[14px] font-medium text-[#535862]">
                {loadError}
              </p>
              <button
                type="button"
                onClick={() => void hydrateDashboard({ syncActiveOrder: true })}
                className="genie-btn-obsidian mt-5 h-11 px-6 text-[14px]"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Retry Connection</span>
              </button>
            </div>
          ) : dashboard ? (
            <>
              {activeTab === "links" ? (
                <PaymentLinksTab
                  dashboard={dashboard}
                  onDashboardUpdated={(nextDashboard) =>
                    setDashboard(nextDashboard)
                  }
                  onMerchantDataChanged={onMerchantDataChanged}
                />
              ) : null}

              {activeTab === "terminal" ? (
                <PosTerminalTab
                  dashboard={dashboard}
                  activePendingOrder={
                    pendingOrder && !isQrModalOpen ? pendingOrder : null
                  }
                  isCreatingOrder={isCreatingOrder}
                  orderError={orderError}
                  onClearError={() => setOrderError(null)}
                  onCreateOrder={handleCreateOrder}
                  onReopenPendingQr={() => {
                    if (pendingOrder) {
                      handleOpenPendingQr(pendingOrder);
                    }
                  }}
                  onNavigateTab={setActiveTab}
                />
              ) : null}

              {activeTab === "orders" ? (
                <OrdersTab
                  dashboard={dashboard}
                  isRefreshing={isRefreshing}
                  onRefresh={() =>
                    void hydrateDashboard({ syncActiveOrder: false })
                  }
                  onOpenPendingQr={handleOpenPendingQr}
                  onGoToPos={() => setActiveTab("terminal")}
                />
              ) : null}

              {activeTab === "treasury" ? (
                <TreasuryTab
                  dashboard={dashboard}
                  onDashboardUpdated={(updater) =>
                    setDashboard((prev) => (prev ? updater(prev) : prev))
                  }
                  onRefreshDashboard={() =>
                    hydrateDashboard({ syncActiveOrder: false, silent: true })
                  }
                  onMerchantDataChanged={onMerchantDataChanged}
                />
              ) : null}

              {activeTab === "rewards" ? (
                <RewardsCatalogTab
                  dashboard={dashboard}
                  onDashboardUpdated={(nextDashboard) =>
                    setDashboard(nextDashboard)
                  }
                  onMerchantDataChanged={onMerchantDataChanged}
                />
              ) : null}
            </>
          ) : null}
        </div>
      </main>

      {/* Live Charge QR & Payment Celebration Modal */}
      <ChargeQrModal
        order={activeOrder}
        open={isQrModalOpen}
        onClose={() => setIsQrModalOpen(false)}
        onStartNewSale={handleStartNewSale}
      />
    </div>
  );
}
