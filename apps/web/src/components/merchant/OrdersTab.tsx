"use client";

import { useEffect, useMemo, useState } from "react";
import {
  formatLatencyMs,
  formatMicroUsd,
  truncateAddress,
  type MerchantDashboardResponse,
  type MerchantOrderDTO,
} from "@tapmaybe/shared";
import {
  ChevronRight,
  ExternalLink,
  QrCode,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import {
  formatFullDateTime,
  formatOrderTimestamp,
  getOrderStatusStyle,
  getOutcomeDisplayMeta,
  isRewardWinOrder,
} from "./merchantHelpers";

export interface OrdersTabProps {
  dashboard: MerchantDashboardResponse;
  isRefreshing: boolean;
  onRefresh: () => void;
  onOpenPendingQr: (order: MerchantOrderDTO) => void;
  onGoToPos: () => void;
}

type OrderFilter = "all" | "paid" | "pending" | "rewards";

export function OrdersTab({
  dashboard,
  isRefreshing,
  onRefresh,
  onOpenPendingQr,
  onGoToPos,
}: OrdersTabProps) {
  const [filter, setFilter] = useState<OrderFilter>("all");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  const orders = dashboard.recentOrders;
  const revenue = dashboard.revenue;

  const counts = useMemo(() => {
    let paid = 0;
    let pending = 0;
    let rewards = 0;
    for (const order of orders) {
      if (order.status === "paid") paid += 1;
      if (order.status === "pending") pending += 1;
      if (isRewardWinOrder(order)) rewards += 1;
    }
    return { all: orders.length, paid, pending, rewards };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    switch (filter) {
      case "paid":
        return orders.filter((order) => order.status === "paid");
      case "pending":
        return orders.filter((order) => order.status === "pending");
      case "rewards":
        return orders.filter((order) => isRewardWinOrder(order));
      default:
        return orders;
    }
  }, [filter, orders]);

  const selectedOrder = useMemo(
    () =>
      selectedOrderId
        ? (orders.find((order) => order.orderId === selectedOrderId) ?? null)
        : null,
    [orders, selectedOrderId],
  );

  useEffect(() => {
    if (!selectedOrder) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedOrderId(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedOrder]);

  const filterOptions: readonly {
    id: OrderFilter;
    label: string;
    count: number;
  }[] = [
    { id: "all", label: "All", count: counts.all },
    { id: "paid", label: "Paid", count: counts.paid },
    { id: "pending", label: "Pending", count: counts.pending },
    { id: "rewards", label: "Rewards Won", count: counts.rewards },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1
            className="text-[28px] leading-tight font-medium tracking-[-0.02em] text-[#0A0D12]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Orders
          </h1>
          <p className="mt-1 text-[14px] font-medium text-[#535862]">
            Settled sales, open QR bills, and verifiable Solana settlement
            proofs.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="genie-btn-secondary h-10 px-4 text-[13px]"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span>Refresh</span>
        </button>
      </div>

      {/* Calm 3-Card KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-[24px] border border-[#E8EAEC] bg-white p-5">
          <p className="text-[12.5px] font-semibold text-[#6B7280]">
            Settled Sales
          </p>
          <p
            className="mt-2 text-[32px] leading-none font-medium tracking-[-0.02em] text-[#0A0D12] tabular-nums"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {revenue.totalSettledOrders}
          </p>
          <p className="mt-2 text-[12px] font-medium text-[#6B7280]">
            Verified counter &amp; QR checkouts
          </p>
        </div>

        <div className="rounded-[24px] border border-[#E8EAEC] bg-white p-5">
          <p className="text-[12.5px] font-semibold text-[#6B7280]">
            Gross Volume
          </p>
          <p
            className="mt-2 text-[32px] leading-none font-medium tracking-[-0.02em] text-[#0A0D12] tabular-nums"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {revenue.totalGrossVolumeFormatted}
          </p>
          <p className="mt-2 text-[12px] font-medium text-[#6B7280]">
            Total order value processed
          </p>
        </div>

        <div className="rounded-[24px] border border-[#D3F6E3] bg-[#FBFEFC] p-5">
          <p className="text-[12.5px] font-semibold text-[#065F46]">
            Free Orders Covered by Pool
          </p>
          <p
            className="mt-2 text-[32px] leading-none font-medium tracking-[-0.02em] text-[#065F46] tabular-nums"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {revenue.totalFreeRebatesCoveredCount}
          </p>
          <p className="mt-2 text-[12px] font-medium text-[#535862]">
            Merchant paid 100% on every free win
          </p>
        </div>
      </div>

      {/* Filter Pill Bar */}
      <div
        role="tablist"
        aria-label="Filter orders"
        className="flex flex-wrap items-center gap-2"
      >
        {filterOptions.map((opt) => {
          const isActive = filter === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setFilter(opt.id)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] ${
                isActive
                  ? "bg-[#181D27] text-white"
                  : "border border-[#E8EAEC] bg-white text-[#535862] hover:bg-[#F9FAFB] hover:text-[#0A0D12]"
              }`}
            >
              <span>{opt.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                  isActive
                    ? "bg-white/15 text-white"
                    : "bg-[#F6F7F8] text-[#6B7280]"
                }`}
                style={{ fontFamily: "var(--font-mono)" }}
              >
                {opt.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Orders Ledger Card */}
      <section
        aria-label="Orders ledger"
        className="overflow-hidden rounded-[24px] border border-[#E8EAEC] bg-white"
      >
        {filteredOrders.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#F0F8FF] text-[#0069E0]">
              <ReceiptText className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2
              className="mt-4 text-[18px] font-medium text-[#0A0D12]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {orders.length === 0
                ? "No orders recorded yet"
                : "No orders match this filter"}
            </h2>
            <p className="mt-1 max-w-[340px] text-[13.5px] font-medium text-[#6B7280]">
              {orders.length === 0
                ? "Create your first QR bill on the POS Terminal to watch live settlements arrive here."
                : "Try selecting another filter tab to inspect settled or pending orders."}
            </p>
            {orders.length === 0 ? (
              <button
                type="button"
                onClick={onGoToPos}
                className="genie-btn-obsidian mt-5 h-11 px-6 text-[14px]"
              >
                Open POS Terminal
              </button>
            ) : null}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#EEF0F1] bg-[#F9FAFB] text-[12px] font-semibold text-[#6B7280]">
                    <th className="py-3.5 pr-4 pl-6">Order ID</th>
                    <th className="px-4 py-3.5">Description</th>
                    <th className="px-4 py-3.5 text-right">Amount</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5">Customer Outcome</th>
                    <th className="py-3.5 pr-6 pl-4 text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF0F1]">
                  {filteredOrders.map((order) => {
                    const statusStyle = getOrderStatusStyle(order.status);
                    const outcome = order.receipt
                      ? getOutcomeDisplayMeta(order.receipt)
                      : null;

                    return (
                      <tr
                        key={order.orderId}
                        onClick={() => setSelectedOrderId(order.orderId)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            setSelectedOrderId(order.orderId);
                          }
                        }}
                        tabIndex={0}
                        className="cursor-pointer transition-colors hover:bg-[#F9FAFB] focus-visible:bg-[#F0F8FF] focus-visible:outline-none"
                      >
                        <td
                          className="py-4 pr-4 pl-6 text-[13px] font-semibold whitespace-nowrap text-[#0A0D12] tabular-nums"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          #{order.orderId}
                        </td>
                        <td className="max-w-[260px] px-4 py-4">
                          <p className="truncate text-[14px] font-semibold text-[#0A0D12]">
                            {order.label}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] font-medium text-[#6B7280]">
                            {order.paymentLinkCode ? (
                              <span
                                className="rounded-full bg-[#F0F8FF] px-2 py-0.5 text-[10.5px] font-semibold text-[#0069E0]"
                                style={{ fontFamily: "var(--font-mono)" }}
                              >
                                /p/{order.paymentLinkCode}
                              </span>
                            ) : order.items.length > 0 ? (
                              <span>
                                {order.items.reduce(
                                  (sum, i) => sum + i.quantity,
                                  0,
                                )}{" "}
                                {order.items.reduce(
                                  (sum, i) => sum + i.quantity,
                                  0,
                                ) === 1
                                  ? "item"
                                  : "items"}
                              </span>
                            ) : null}
                            {order.customerNote ? (
                              <span className="truncate text-[11.5px] text-[#535862]">
                                “{order.customerNote}”
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td
                          className="px-4 py-4 text-right text-[14px] font-semibold whitespace-nowrap text-[#0A0D12] tabular-nums"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          {order.amountFormatted}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <span
                            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold"
                            style={{
                              backgroundColor: statusStyle.bg,
                              color: statusStyle.ink,
                            }}
                          >
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: statusStyle.dot }}
                            />
                            {statusStyle.label}
                          </span>
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          {outcome ? (
                            <span
                              className="inline-flex items-center rounded-full px-2.5 py-1 text-[12px] font-semibold"
                              style={{
                                backgroundColor: outcome.bg,
                                color: outcome.ink,
                              }}
                            >
                              {outcome.shortLabel}
                            </span>
                          ) : (
                            <span className="text-[12.5px] font-medium text-[#93979F]">
                              {order.status === "pending"
                                ? "Awaiting tap"
                                : "No settlement"}
                            </span>
                          )}
                        </td>
                        <td className="py-4 pr-6 pl-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#6B7280]">
                            <span>
                              {formatOrderTimestamp(
                                order.paidAt ?? order.createdAt,
                              )}
                            </span>
                            <ChevronRight
                              className="h-4 w-4 text-[#A4A7AE]"
                              aria-hidden="true"
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card Stack */}
            <div className="divide-y divide-[#EEF0F1] md:hidden">
              {filteredOrders.map((order) => {
                const statusStyle = getOrderStatusStyle(order.status);
                const outcome = order.receipt
                  ? getOutcomeDisplayMeta(order.receipt)
                  : null;

                return (
                  <button
                    key={order.orderId}
                    type="button"
                    onClick={() => setSelectedOrderId(order.orderId)}
                    className="flex w-full cursor-pointer flex-col gap-2.5 px-4 py-4 text-left transition-colors hover:bg-[#F9FAFB] focus-visible:bg-[#F0F8FF] focus-visible:outline-none"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[14.5px] font-semibold text-[#0A0D12]">
                          {order.label}
                        </p>
                        <p
                          className="mt-0.5 text-[12px] font-medium text-[#6B7280] tabular-nums"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          #{order.orderId} ·{" "}
                          {formatOrderTimestamp(
                            order.paidAt ?? order.createdAt,
                          )}
                        </p>
                      </div>
                      <span
                        className="shrink-0 text-[15px] font-semibold text-[#0A0D12] tabular-nums"
                        style={{ fontFamily: "var(--font-mono)" }}
                      >
                        {order.amountFormatted}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold"
                        style={{
                          backgroundColor: statusStyle.bg,
                          color: statusStyle.ink,
                        }}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: statusStyle.dot }}
                        />
                        {statusStyle.label}
                      </span>

                      {outcome ? (
                        <span
                          className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold"
                          style={{
                            backgroundColor: outcome.bg,
                            color: outcome.ink,
                          }}
                        >
                          {outcome.shortLabel}
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* ===================================================================
          RIGHT-HAND SLIDE-OVER ORDER DETAIL & ON-CHAIN PROOF DRAWER
         =================================================================== */}
      {selectedOrder ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-drawer-title"
          className="fixed inset-0 z-50 flex justify-end"
          style={{ backgroundColor: "rgba(10, 13, 18, 0.28)" }}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedOrderId(null);
            }
          }}
        >
          <div
            className="flex h-full w-full max-w-[440px] flex-col border-l border-[#E8EAEC] bg-white"
            style={{
              boxShadow: "-16px 0 40px rgba(4, 69, 144, 0.12)",
            }}
          >
            {/* Drawer Header */}
            <div className="flex items-center justify-between gap-3 border-b border-[#EEF0F1] px-6 py-4">
              <div className="min-w-0">
                <h2
                  id="order-drawer-title"
                  className="text-[19px] font-medium tracking-[-0.02em] text-[#0A0D12]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Order Details
                </h2>
                <p
                  className="mt-0.5 text-[12px] font-medium text-[#6B7280] tabular-nums"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  #{selectedOrder.orderId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrderId(null)}
                aria-label="Close order details"
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F6F7F8] text-[#535862] transition-colors hover:bg-[#EEF0F1] hover:text-[#0A0D12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Drawer Scroll Body */}
            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
              {/* Amount & Status Summary Card */}
              {(() => {
                const statusStyle = getOrderStatusStyle(selectedOrder.status);
                return (
                  <div
                    className="rounded-[24px] p-5"
                    style={{ backgroundColor: statusStyle.bg }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[12px] font-semibold"
                        style={{ color: statusStyle.ink }}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: statusStyle.dot }}
                        />
                        {statusStyle.label}
                      </span>
                      <span className="text-[12px] font-medium text-[#535862]">
                        {formatFullDateTime(
                          selectedOrder.paidAt ?? selectedOrder.createdAt,
                        )}
                      </span>
                    </div>

                    <p
                      className="mt-3.5 text-[36px] leading-none font-medium tracking-[-0.02em] text-[#0A0D12] tabular-nums"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      {selectedOrder.amountFormatted}
                    </p>
                    <p className="mt-1.5 text-[14px] font-medium text-[#535862]">
                      {selectedOrder.label}
                    </p>
                    {selectedOrder.paymentLinkCode ? (
                      <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-0.5 text-[11.5px] font-semibold text-[#0069E0]">
                        <span>Payment Link:</span>
                        <span style={{ fontFamily: "var(--font-mono)" }}>
                          /p/{selectedOrder.paymentLinkCode}
                        </span>
                      </p>
                    ) : null}
                  </div>
                );
              })()}

              {/* Customer Custom Field Note */}
              {selectedOrder.customerNote ? (
                <div className="rounded-[20px] border border-[#E8EAEC] bg-[#F9FAFB] p-4">
                  <p className="text-[11.5px] font-semibold text-[#6B7280]">
                    Customer Note
                  </p>
                  <p className="mt-1 text-[14px] font-medium text-[#0A0D12]">
                    “{selectedOrder.customerNote}”
                  </p>
                </div>
              ) : null}

              {/* Itemized Receipt Lines */}
              {selectedOrder.items.length > 0 ? (
                <div>
                  <h3 className="text-[12.5px] font-semibold text-[#6B7280]">
                    Itemized Receipt
                  </h3>
                  <div className="mt-2 space-y-2 rounded-[20px] border border-[#EEF0F1] bg-[#F9FAFB] p-4">
                    {selectedOrder.items.map((item, idx) => (
                      <div
                        key={`${item.name}_${idx}`}
                        className="flex items-center justify-between gap-3 text-[13.5px]"
                      >
                        <span className="min-w-0 truncate font-medium text-[#0A0D12]">
                          {item.quantity}x {item.name}
                        </span>
                        <span
                          className="shrink-0 font-semibold text-[#0A0D12] tabular-nums"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          {formatMicroUsd(
                            item.quantity * item.unitPriceMicroUsdc,
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Merchant Revenue Math */}
              {selectedOrder.receipt ? (
                <div>
                  <h3 className="text-[12.5px] font-semibold text-[#6B7280]">
                    Merchant Settlement Breakdown
                  </h3>
                  <div className="mt-2 space-y-2.5 rounded-[20px] border border-[#EEF0F1] bg-[#F9FAFB] p-4 text-[13px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#535862]">
                        Gross Order Total
                      </span>
                      <span
                        className="font-semibold text-[#0A0D12] tabular-nums"
                        style={{ fontFamily: "var(--font-mono)" }}
                      >
                        {formatMicroUsd(
                          selectedOrder.receipt.accounting
                            .merchantGrossUsdcMicro,
                        )}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#535862]">
                        Reward Pool Contribution
                      </span>
                      <span
                        className="font-semibold text-[#535862] tabular-nums"
                        style={{ fontFamily: "var(--font-mono)" }}
                      >
                        {selectedOrder.receipt.accounting.promoToPoolUsdcMicro >
                        0
                          ? `-${formatMicroUsd(
                              selectedOrder.receipt.accounting
                                .promoToPoolUsdcMicro,
                            )}`
                          : "$0.00 (Pool covered rebate)"}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#535862]">
                        Platform Fee (1%)
                      </span>
                      <span
                        className="font-semibold text-[#535862] tabular-nums"
                        style={{ fontFamily: "var(--font-mono)" }}
                      >
                        -
                        {formatMicroUsd(
                          selectedOrder.receipt.accounting.platformFeeUsdcMicro,
                        )}
                      </span>
                    </div>

                    <hr className="genie-thermal-divider" />

                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#0A0D12]">
                        Merchant Net Payout
                      </span>
                      <span
                        className="text-[16px] font-semibold text-[#065F46] tabular-nums"
                        style={{ fontFamily: "var(--font-mono)" }}
                      >
                        {formatMicroUsd(
                          selectedOrder.receipt.accounting.merchantNetUsdcMicro,
                          { showPlus: true },
                        )}
                      </span>
                    </div>

                    {selectedOrder.receipt.outcome === "free_rebate" ? (
                      <p className="flex items-start gap-1.5 rounded-[12px] bg-[#D3F6E3] px-3 py-2 text-[12px] font-medium text-[#065F46]">
                        <ShieldCheck
                          className="mt-0.5 h-3.5 w-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          Customer won 100% Free — paid entirely from your
                          Reward Pool while your net payout stayed protected.
                        </span>
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {/* VRF Outcome & Cryptographic Proof */}
              {selectedOrder.receipt ? (
                (() => {
                  const receipt = selectedOrder.receipt;
                  const outcome = getOutcomeDisplayMeta(receipt);
                  return (
                    <div>
                      <h3 className="text-[12.5px] font-semibold text-[#6B7280]">
                        Customer Reward &amp; VRF Proof
                      </h3>
                      <div className="mt-2 space-y-3 rounded-[20px] border border-[#EEF0F1] bg-[#F9FAFB] p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#0A0D12]">
                            <Sparkles
                              className="h-3.5 w-3.5 text-[#8052FF]"
                              aria-hidden="true"
                            />
                            Outcome
                          </span>
                          <span
                            className="rounded-full px-3 py-1 text-[12px] font-semibold"
                            style={{
                              backgroundColor: outcome.bg,
                              color: outcome.ink,
                            }}
                          >
                            {outcome.label}
                          </span>
                        </div>

                        <p className="text-[12.5px] font-medium text-[#535862]">
                          {outcome.detail}
                        </p>

                        <hr className="genie-thermal-divider" />

                        <dl
                          className="grid grid-cols-2 gap-y-2 text-[12px] tabular-nums"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          <dt className="text-[#6B7280]">Receipt</dt>
                          <dd className="text-right font-semibold text-[#0A0D12]">
                            {receipt.receiptNumber}
                          </dd>

                          <dt className="text-[#6B7280]">VRF Roll</dt>
                          <dd className="text-right font-semibold text-[#0A0D12]">
                            #{receipt.vrf.roll} / 100
                          </dd>

                          <dt className="text-[#6B7280]">Settlement Speed</dt>
                          <dd className="text-right font-semibold text-[#0069E0]">
                            {formatLatencyMs(receipt.telemetry.totalLatencyMs)}
                          </dd>

                          <dt className="text-[#6B7280]">Settled Slot</dt>
                          <dd className="text-right font-semibold text-[#0A0D12]">
                            {receipt.vrf.settledSlot.toLocaleString("en-US")}
                          </dd>

                          <dt className="text-[#6B7280]">Randomness</dt>
                          <dd className="text-right font-semibold text-[#535862]">
                            {truncateAddress(receipt.vrf.randomnessHex, 6, 6)}
                          </dd>
                        </dl>
                      </div>
                    </div>
                  );
                })()
              ) : null}
            </div>

            {/* Sticky Drawer Footer */}
            <div className="border-t border-[#EEF0F1] bg-white px-6 py-4">
              {selectedOrder.receipt ? (
                <a
                  href={selectedOrder.receipt.proof.explorerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="genie-btn-obsidian h-12 w-full no-underline"
                >
                  <span>View on Solana Explorer</span>
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              ) : selectedOrder.status === "pending" ? (
                <button
                  type="button"
                  onClick={() => {
                    const orderToOpen = selectedOrder;
                    setSelectedOrderId(null);
                    onOpenPendingQr(orderToOpen);
                  }}
                  className="genie-btn-obsidian h-12 w-full"
                >
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                  <span>Open QR Code</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setSelectedOrderId(null)}
                  className="genie-btn-secondary h-11 w-full"
                >
                  Close Details
                </button>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
