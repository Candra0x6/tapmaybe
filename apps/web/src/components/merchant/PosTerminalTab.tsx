"use client";

import { useMemo, useState } from "react";
import {
  MAX_CUSTOM_ORDER_MICRO_USDC,
  MIN_CUSTOM_ORDER_MICRO_USDC,
  formatMicroUsd,
  formatOrderItemsLabel,
  type CreateOrderItemInputDTO,
  type CreateOrderRequest,
  type MerchantDashboardResponse,
  type MerchantOrderDTO,
} from "@tapmaybe/shared";
import {
  AlertCircle,
  Delete,
  Grid2x2,
  Hash,
  Loader2,
  Minus,
  Plus,
  QrCode,
  ReceiptText,
  Sparkles,
  Trash2,
} from "lucide-react";
import { MenuIconBadge } from "@/components/pos/MenuIconBadge";
import type { MerchantTabId } from "./merchantHelpers";

export interface PosTerminalTabProps {
  dashboard: MerchantDashboardResponse;
  activePendingOrder: MerchantOrderDTO | null;
  isCreatingOrder: boolean;
  orderError: string | null;
  onClearError: () => void;
  onCreateOrder: (payload: CreateOrderRequest) => Promise<boolean>;
  onReopenPendingQr: () => void;
  onNavigateTab: (tab: MerchantTabId) => void;
}

type RegisterMode = "catalog" | "keypad";

interface CustomTicketLine {
  id: string;
  label: string;
  amountMicroUsdc: number;
  quantity: number;
}

const KEYPAD_KEYS = [
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  ".",
  "0",
  "BACK",
] as const;

const KEYPAD_PRESETS = [
  { label: "$5.00", value: "5.00" },
  { label: "$7.50", value: "7.50" },
  { label: "$12.00", value: "12.00" },
  { label: "$25.00", value: "25.00" },
] as const;

export function PosTerminalTab({
  dashboard,
  activePendingOrder,
  isCreatingOrder,
  orderError,
  onClearError,
  onCreateOrder,
  onReopenPendingQr,
  onNavigateTab,
}: PosTerminalTabProps) {
  const [mode, setMode] = useState<RegisterMode>("catalog");
  const [cartQuantities, setCartQuantities] = useState<Record<string, number>>(
    {},
  );
  const [customLines, setCustomLines] = useState<CustomTicketLine[]>([]);
  const [keypadValue, setKeypadValue] = useState("7.50");
  const [keypadNote, setKeypadNote] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  const menu = dashboard.shop.menu;
  const economics = dashboard.economics;

  const catalogItemsInTicket = useMemo<CreateOrderItemInputDTO[]>(() => {
    const items: CreateOrderItemInputDTO[] = [];
    for (const item of menu) {
      const qty = cartQuantities[item.slug] ?? 0;
      if (qty > 0) {
        items.push({
          slug: item.slug,
          name: item.name,
          quantity: qty,
          unitPriceMicroUsdc: item.priceMicroUsdc,
        });
      }
    }
    return items;
  }, [cartQuantities, menu]);

  const customItemsInTicket = useMemo<CreateOrderItemInputDTO[]>(
    () =>
      customLines.map((line) => ({
        name: line.label,
        quantity: line.quantity,
        unitPriceMicroUsdc: line.amountMicroUsdc,
      })),
    [customLines],
  );

  const allTicketItems = useMemo(
    () => [...catalogItemsInTicket, ...customItemsInTicket],
    [catalogItemsInTicket, customItemsInTicket],
  );

  const ticketItemsCount = useMemo(
    () => allTicketItems.reduce((sum, item) => sum + item.quantity, 0),
    [allTicketItems],
  );

  const ticketSubtotalMicro = useMemo(
    () =>
      allTicketItems.reduce(
        (sum, item) => sum + item.quantity * item.unitPriceMicroUsdc,
        0,
      ),
    [allTicketItems],
  );

  const keypadAmountMicro = useMemo(() => {
    const parsed = Number(keypadValue);
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    return Math.round(parsed * 1_000_000);
  }, [keypadValue]);

  const isDirectKeypadCharge =
    mode === "keypad" && allTicketItems.length === 0 && keypadAmountMicro > 0;

  const effectiveTotalMicro = isDirectKeypadCharge
    ? keypadAmountMicro
    : ticketSubtotalMicro;

  const isAmountWithinBounds =
    effectiveTotalMicro >= MIN_CUSTOM_ORDER_MICRO_USDC &&
    effectiveTotalMicro <= MAX_CUSTOM_ORDER_MICRO_USDC;

  const promoPctLabel = Number((economics.promoBps / 100).toFixed(2));
  const campaignBadgeLabel =
    economics.preset === "cafe"
      ? `Cafe Rewards · ${economics.freeOddsPct}% Free / ${economics.stockOddsPct}% Stock`
      : economics.preset === "demo"
        ? `Demo Rewards · ${economics.freeOddsPct}% Free / ${economics.stockOddsPct}% Stock`
        : `Custom Rewards · ${economics.freeOddsPct}% Free / ${economics.stockOddsPct}% Stock`;

  const clearTicket = () => {
    setCartQuantities({});
    setCustomLines([]);
    setLocalError(null);
    onClearError();
  };

  const incrementCatalogItem = (slug: string) => {
    setLocalError(null);
    onClearError();
    setCartQuantities((prev) => ({
      ...prev,
      [slug]: Math.min(99, (prev[slug] ?? 0) + 1),
    }));
  };

  const decrementCatalogItem = (slug: string) => {
    setLocalError(null);
    onClearError();
    setCartQuantities((prev) => {
      const next = (prev[slug] ?? 0) - 1;
      if (next <= 0) {
        const clone = { ...prev };
        delete clone[slug];
        return clone;
      }
      return { ...prev, [slug]: next };
    });
  };

  const updateCustomLineQty = (id: string, delta: number) => {
    setLocalError(null);
    onClearError();
    setCustomLines((prev) =>
      prev
        .map((line) =>
          line.id === id
            ? { ...line, quantity: Math.min(99, line.quantity + delta) }
            : line,
        )
        .filter((line) => line.quantity > 0),
    );
  };

  const handleKeypadKey = (key: (typeof KEYPAD_KEYS)[number]) => {
    setLocalError(null);
    onClearError();
    setKeypadValue((prev) => {
      if (key === "BACK") {
        const sliced = prev.slice(0, -1);
        return sliced.length === 0 ? "0" : sliced;
      }
      if (key === ".") {
        if (prev.includes(".")) return prev;
        return `${prev || "0"}.`;
      }
      if (prev === "0") {
        return key;
      }
      const parts = prev.split(".");
      if (parts.length === 2 && (parts[1]?.length ?? 0) >= 2) {
        return prev;
      }
      if (parts[0] && parts[0].length >= 4 && !prev.includes(".")) {
        return prev;
      }
      return `${prev}${key}`;
    });
  };

  const handleAddKeypadToTicket = () => {
    setLocalError(null);
    onClearError();
    if (
      keypadAmountMicro < MIN_CUSTOM_ORDER_MICRO_USDC ||
      keypadAmountMicro > MAX_CUSTOM_ORDER_MICRO_USDC
    ) {
      setLocalError("Custom amount must be between $0.50 and $250.00.");
      return;
    }

    const label = keypadNote.trim() || "Custom Charge";
    setCustomLines((prev) => [
      ...prev,
      {
        id: `custom_${Date.now()}_${prev.length + 1}`,
        label,
        amountMicroUsdc: keypadAmountMicro,
        quantity: 1,
      },
    ]);
    setKeypadNote("");
    setKeypadValue("0");
  };

  const handleChargeCurrentSale = async () => {
    setLocalError(null);
    onClearError();

    if (effectiveTotalMicro <= 0) {
      setLocalError("Tap menu items or enter an amount to charge.");
      return;
    }

    if (!isAmountWithinBounds) {
      setLocalError("Order total must be between $0.50 and $250.00.");
      return;
    }

    const payload: CreateOrderRequest = isDirectKeypadCharge
      ? {
          amountMicroUsdc: keypadAmountMicro,
          label: keypadNote.trim() || "Custom Counter Charge",
        }
      : {
          items: allTicketItems,
          label: formatOrderItemsLabel(allTicketItems),
        };

    const created = await onCreateOrder(payload);
    if (created) {
      setCartQuantities({});
      setCustomLines([]);
      setKeypadNote("");
    }
  };

  const handleQuickShortcut = async (shortcut: "latte" | "custom") => {
    setLocalError(null);
    onClearError();

    if (shortcut === "latte") {
      const latteItem =
        menu.find((item) => item.slug === "iced-latte") ?? menu[0];
      if (latteItem) {
        await onCreateOrder({
          items: [
            {
              slug: latteItem.slug,
              name: latteItem.name,
              quantity: 1,
              unitPriceMicroUsdc: latteItem.priceMicroUsdc,
            },
          ],
          label: latteItem.name,
        });
        return;
      }
      await onCreateOrder({
        amountMicroUsdc: 5_000_000,
        label: "Iced Latte",
      });
      return;
    }

    await onCreateOrder({
      amountMicroUsdc: 7_500_000,
      label: "Custom Coffee",
    });
  };

  const displayError = localError ?? orderError;

  return (
    <div className="space-y-6">
      {/* ===================================================================
          TOP HEADER — Title + Active Campaign Badge + Catalog/Keypad Toggle
         =================================================================== */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1
              className="text-[28px] leading-tight font-medium tracking-[-0.02em] text-[#0A0D12]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              POS Terminal
            </h1>
            <button
              type="button"
              onClick={() => onNavigateTab("rewards")}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
              style={{
                backgroundColor:
                  economics.preset === "cafe" ? "#D3F6E3" : "#F1E6FF",
                color: economics.preset === "cafe" ? "#065F46" : "#5B21B6",
              }}
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">{campaignBadgeLabel}</span>
            </button>
          </div>
          <p className="mt-1 text-[14px] font-medium text-[#535862]">
            Ring up customer orders and generate instant tap-to-pay QR bills.
          </p>
        </div>

        {/* Catalog | Keypad Segmented Switch */}
        <div
          role="tablist"
          aria-label="Register input mode"
          className="inline-flex shrink-0 self-start rounded-full border border-[#E8EAEC] bg-[#F6F7F8] p-1 sm:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "catalog"}
            onClick={() => setMode("catalog")}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-semibold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] ${
              mode === "catalog"
                ? "bg-white text-[#0A0D12]"
                : "text-[#535862] hover:text-[#0A0D12]"
            }`}
            style={
              mode === "catalog"
                ? { boxShadow: "0 1px 2px rgba(10, 13, 18, 0.08)" }
                : undefined
            }
          >
            <Grid2x2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Catalog</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={mode === "keypad"}
            onClick={() => setMode("keypad")}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-semibold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] ${
              mode === "keypad"
                ? "bg-white text-[#0A0D12]"
                : "text-[#535862] hover:text-[#0A0D12]"
            }`}
            style={
              mode === "keypad"
                ? { boxShadow: "0 1px 2px rgba(10, 13, 18, 0.08)" }
                : undefined
            }
          >
            <Hash className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Keypad</span>
          </button>
        </div>
      </div>

      {/* ===================================================================
          ACTIVE MINIMIZED QR BAR (SO CASHIER NEVER LOSES AN OPEN BILL)
         =================================================================== */}
      {activePendingOrder ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-[#CCE7FF] bg-[#EBF6FF] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="genie-status-pulse" aria-hidden="true" />
            <p className="truncate text-[13.5px] font-semibold text-[#0A0D12]">
              Active QR Bill{" "}
              <span
                className="text-[#0069E0]"
                style={{ fontFamily: "var(--font-mono)" }}
              >
                #{activePendingOrder.orderId}
              </span>{" "}
              <span className="tabular-nums">
                ({activePendingOrder.amountFormatted})
              </span>
              <span className="hidden font-medium text-[#535862] sm:inline">
                {" "}
                · {activePendingOrder.label}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onReopenPendingQr}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[#0069E0] px-4 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#0058BD] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
          >
            <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reopen QR</span>
          </button>
        </div>
      ) : null}

      {/* ===================================================================
          SQUARE POS 65% / 35% SPLIT (CATALOG/KEYPAD LEFT · CURRENT SALE RIGHT)
         =================================================================== */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* LEFT PANE (~65%): Catalog Grid or Numeric Keypad */}
        <div className="lg:col-span-7">
          {mode === "catalog" ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
                {menu.map((item) => {
                  const qty = cartQuantities[item.slug] ?? 0;
                  const isInTicket = qty > 0;

                  return (
                    <button
                      key={item.slug}
                      type="button"
                      onClick={() => incrementCatalogItem(item.slug)}
                      className={`group relative flex cursor-pointer flex-col rounded-[24px] border bg-white p-4 text-left transition-all duration-200 hover:-translate-y-[1px] active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] ${
                        isInTicket
                          ? "border-[#0099FF] bg-[#FAFDFF]"
                          : "border-[#E8EAEC] hover:border-[#CCE7FF]"
                      }`}
                      style={
                        isInTicket
                          ? {
                              boxShadow:
                                "0 8px 20px -8px rgba(0, 105, 224, 0.16)",
                            }
                          : {
                              boxShadow: "0 1px 2px rgba(10, 13, 18, 0.03)",
                            }
                      }
                    >
                      {isInTicket ? (
                        <span
                          aria-label={`${qty} in current sale`}
                          className="absolute top-3.5 right-3.5 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-[#0069E0] px-2 text-[12px] font-semibold text-white tabular-nums"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          {qty}
                        </span>
                      ) : null}

                      <MenuIconBadge icon={item.icon} size="md" />

                      <h2 className="mt-3.5 truncate text-[15px] font-semibold text-[#0A0D12]">
                        {item.name}
                      </h2>
                      <p className="mt-0.5 line-clamp-1 text-[12.5px] font-medium text-[#6B7280]">
                        {item.subtitle}
                      </p>

                      <div className="mt-3.5 flex items-center justify-between gap-2">
                        <span
                          className="text-[16px] font-semibold text-[#0A0D12] tabular-nums"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          {item.priceFormatted}
                        </span>
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#F6F7F8] text-[#535862] transition-colors group-hover:bg-[#EBF6FF] group-hover:text-[#0069E0]">
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between rounded-[20px] bg-[#F9FAFB] px-4 py-3 text-[13px] font-medium text-[#535862]">
                <span>Tap any tile to add +1 to the current sale.</span>
                <button
                  type="button"
                  onClick={() => onNavigateTab("rewards")}
                  className="shrink-0 cursor-pointer font-semibold text-[#0069E0] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
                >
                  Edit Catalog →
                </button>
              </div>
            </div>
          ) : (
            /* KEYPAD MODE */
            <div className="rounded-[28px] border border-[#E8EAEC] bg-white p-5 sm:p-6">
              {/* Custom Amount Display */}
              <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-[22px] bg-[#F9FAFB] px-5 py-4">
                <div>
                  <p className="text-[12px] font-semibold text-[#6B7280]">
                    Custom Amount
                  </p>
                  <p className="mt-0.5 text-[11.5px] font-medium text-[#93979F]">
                    $0.50 – $250.00 USDC
                  </p>
                </div>
                <span
                  className="text-[36px] leading-none font-medium tracking-[-0.02em] text-[#0A0D12] tabular-nums sm:text-[42px]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {formatMicroUsd(keypadAmountMicro)}
                </span>
              </div>

              {/* Quick Preset Chips */}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {KEYPAD_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => {
                      setKeypadValue(preset.value);
                      setLocalError(null);
                      onClearError();
                    }}
                    className={`cursor-pointer rounded-full px-3.5 py-1.5 text-[13px] font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] ${
                      keypadValue === preset.value
                        ? "bg-[#EBF6FF] text-[#0069E0]"
                        : "bg-[#F6F7F8] text-[#535862] hover:bg-[#EEF0F1] hover:text-[#0A0D12]"
                    }`}
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {preset.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setKeypadValue("0");
                    setLocalError(null);
                  }}
                  className="ml-auto cursor-pointer rounded-full px-3 py-1.5 text-[12.5px] font-semibold text-[#6B7280] transition-colors hover:bg-[#F6F7F8] hover:text-[#0A0D12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
                >
                  Clear
                </button>
              </div>

              {/* Optional Bill Note */}
              <div className="mt-4">
                <label
                  htmlFor="pos-keypad-note"
                  className="sr-only"
                >
                  Bill note
                </label>
                <input
                  id="pos-keypad-note"
                  type="text"
                  value={keypadNote}
                  onChange={(e) => setKeypadNote(e.target.value)}
                  maxLength={60}
                  placeholder="Optional note (e.g., 2x Latte + Oat Milk)"
                  className="h-11 w-full rounded-[14px] border border-[#E8EAEC] bg-[#F9FAFB] px-3.5 text-[13.5px] font-medium text-[#0A0D12] placeholder:text-[#93979F] focus:border-[#0099FF] focus:bg-white focus:outline-none"
                />
              </div>

              {/* Tactile 3x4 Numeric Keypad */}
              <div className="mt-4 grid grid-cols-3 gap-2.5">
                {KEYPAD_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleKeypadKey(key)}
                    aria-label={key === "BACK" ? "Backspace" : `Digit ${key}`}
                    className="flex h-13 cursor-pointer items-center justify-center rounded-[18px] bg-[#F6F7F8] text-[19px] font-semibold text-[#0A0D12] transition-all hover:bg-[#EBF6FF] hover:text-[#0069E0] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {key === "BACK" ? (
                      <Delete className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      key
                    )}
                  </button>
                ))}
              </div>

              {/* Add Custom Line to Ticket */}
              <button
                type="button"
                onClick={handleAddKeypadToTicket}
                disabled={keypadAmountMicro < MIN_CUSTOM_ORDER_MICRO_USDC}
                className="genie-btn-secondary mt-4 h-11 w-full"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>
                  Add {formatMicroUsd(keypadAmountMicro)} to Ticket
                </span>
              </button>
            </div>
          )}
        </div>

        {/* =================================================================
            RIGHT PANE (~35%): Persistent Current Sale Ticket
           ================================================================= */}
        <aside
          aria-label="Current Sale Ticket"
          className="flex flex-col rounded-[28px] border border-[#E8EAEC] bg-white p-5 sm:p-6 lg:sticky lg:top-6 lg:col-span-5"
          style={{
            boxShadow: "0 12px 30px -14px rgba(4, 69, 144, 0.08)",
          }}
        >
          {/* Ticket Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2
                className="text-[20px] font-medium tracking-[-0.02em] text-[#0A0D12]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Current Sale
              </h2>
              {ticketItemsCount > 0 ? (
                <span
                  className="rounded-full bg-[#F0F8FF] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#0069E0] tabular-nums"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  {ticketItemsCount}
                </span>
              ) : null}
            </div>

            {allTicketItems.length > 0 ? (
              <button
                type="button"
                onClick={clearTicket}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[12.5px] font-semibold text-[#6B7280] transition-colors hover:bg-[#F6F7F8] hover:text-[#0A0D12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear</span>
              </button>
            ) : null}
          </div>

          {/* Ticket Body */}
          {allTicketItems.length === 0 && !isDirectKeypadCharge ? (
            <div className="mt-5">
              <div className="flex flex-col items-center rounded-[22px] border border-dashed border-[#E8EAEC] bg-[#F9FAFB] px-5 py-8 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#EBF6FF] text-[#0069E0]">
                  <ReceiptText className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-3 max-w-[240px] text-[13.5px] font-medium text-[#535862]">
                  Tap menu items or use Keypad to ring up a sale
                </p>
              </div>

              {/* 1-Click Quick-Ring Shortcuts */}
              <div className="mt-4">
                <p className="text-[11.5px] font-semibold text-[#6B7280]">
                  Quick Ring (1-Click Charge)
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isCreatingOrder}
                    onClick={() => void handleQuickShortcut("latte")}
                    className="flex cursor-pointer flex-col items-start rounded-[16px] border border-[#E8EAEC] bg-[#F9FAFB] px-3.5 py-2.5 text-left transition-colors hover:border-[#CCE7FF] hover:bg-[#F0F8FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] disabled:opacity-55"
                  >
                    <span className="text-[13px] font-semibold text-[#0A0D12]">
                      Iced Latte
                    </span>
                    <span
                      className="mt-0.5 text-[12px] font-semibold text-[#0069E0] tabular-nums"
                      style={{ fontFamily: "var(--font-mono)" }}
                    >
                      $5.00
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isCreatingOrder}
                    onClick={() => void handleQuickShortcut("custom")}
                    className="flex cursor-pointer flex-col items-start rounded-[16px] border border-[#E8EAEC] bg-[#F9FAFB] px-3.5 py-2.5 text-left transition-colors hover:border-[#CCE7FF] hover:bg-[#F0F8FF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] disabled:opacity-55"
                  >
                    <span className="text-[13px] font-semibold text-[#0A0D12]">
                      Custom Coffee
                    </span>
                    <span
                      className="mt-0.5 text-[12px] font-semibold text-[#0069E0] tabular-nums"
                      style={{ fontFamily: "var(--font-mono)" }}
                    >
                      $7.50
                    </span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {/* Catalog Line Items */}
              {catalogItemsInTicket.map((item) => {
                const slug = item.slug ?? item.name;
                return (
                  <div
                    key={slug}
                    className="flex items-center justify-between gap-2.5 rounded-[16px] bg-[#F9FAFB] px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-semibold text-[#0A0D12]">
                        {item.name}
                      </p>
                      <p
                        className="text-[11.5px] font-medium text-[#6B7280] tabular-nums"
                        style={{ fontFamily: "var(--font-mono)" }}
                      >
                        {formatMicroUsd(item.unitPriceMicroUsdc)} each
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <div className="inline-flex items-center rounded-full border border-[#E8EAEC] bg-white p-0.5">
                        <button
                          type="button"
                          onClick={() => decrementCatalogItem(slug)}
                          aria-label={`Remove one ${item.name}`}
                          className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[#535862] hover:bg-[#F6F7F8] hover:text-[#0A0D12]"
                        >
                          <Minus className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <span
                          className="min-w-6 text-center text-[12.5px] font-semibold text-[#0A0D12] tabular-nums"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => incrementCatalogItem(slug)}
                          aria-label={`Add one ${item.name}`}
                          className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[#535862] hover:bg-[#F6F7F8] hover:text-[#0A0D12]"
                        >
                          <Plus className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>

                      <span
                        className="min-w-[54px] text-right text-[13.5px] font-semibold text-[#0A0D12] tabular-nums"
                        style={{ fontFamily: "var(--font-mono)" }}
                      >
                        {formatMicroUsd(
                          item.quantity * item.unitPriceMicroUsdc,
                        )}
                      </span>
                    </div>
                  </div>
                );
              })}

              {/* Added Custom Lines */}
              {customLines.map((line) => (
                <div
                  key={line.id}
                  className="flex items-center justify-between gap-2.5 rounded-[16px] bg-[#F9FAFB] px-3.5 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-semibold text-[#0A0D12]">
                      {line.label}
                    </p>
                    <p
                      className="text-[11.5px] font-medium text-[#6B7280] tabular-nums"
                      style={{ fontFamily: "var(--font-mono)" }}
                    >
                      Custom · {formatMicroUsd(line.amountMicroUsdc)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <div className="inline-flex items-center rounded-full border border-[#E8EAEC] bg-white p-0.5">
                      <button
                        type="button"
                        onClick={() => updateCustomLineQty(line.id, -1)}
                        aria-label={`Decrease quantity for ${line.label}`}
                        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[#535862] hover:bg-[#F6F7F8] hover:text-[#0A0D12]"
                      >
                        <Minus className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <span
                        className="min-w-6 text-center text-[12.5px] font-semibold text-[#0A0D12] tabular-nums"
                        style={{ fontFamily: "var(--font-mono)" }}
                      >
                        {line.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCustomLineQty(line.id, 1)}
                        aria-label={`Increase quantity for ${line.label}`}
                        className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-[#535862] hover:bg-[#F6F7F8] hover:text-[#0A0D12]"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>

                    <span
                      className="min-w-[54px] text-right text-[13.5px] font-semibold text-[#0A0D12] tabular-nums"
                      style={{ fontFamily: "var(--font-mono)" }}
                    >
                      {formatMicroUsd(line.quantity * line.amountMicroUsdc)}
                    </span>
                  </div>
                </div>
              ))}

              {/* Direct Keypad Preview Line (when in Keypad mode with empty cart) */}
              {isDirectKeypadCharge ? (
                <div className="flex items-center justify-between gap-2.5 rounded-[16px] bg-[#F0F8FF] px-3.5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-semibold text-[#0A0D12]">
                      {keypadNote.trim() || "Custom Counter Charge"}
                    </p>
                    <p className="text-[11.5px] font-medium text-[#0069E0]">
                      Ready to charge from Keypad
                    </p>
                  </div>
                  <span
                    className="shrink-0 text-[15px] font-semibold text-[#0A0D12] tabular-nums"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {formatMicroUsd(keypadAmountMicro)}
                  </span>
                </div>
              ) : null}
            </div>
          )}

          {/* Subtotal & Pool Contribution Reassurance */}
          <div className="mt-5 border-t border-dashed border-[#E8EAEC] pt-4">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[14px] font-medium text-[#535862]">
                Total Due
              </span>
              <span
                className="text-[28px] leading-none font-medium tracking-[-0.02em] text-[#0A0D12] tabular-nums"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {formatMicroUsd(effectiveTotalMicro)}
              </span>
            </div>

            <div className="mt-3 flex items-center gap-2 rounded-[14px] bg-[#F0F8FF] px-3.5 py-2.5 text-[12px] font-medium text-[#0069E0]">
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                Includes {promoPctLabel}% auto-contribution to Reward Pool
              </span>
            </div>
          </div>

          {displayError ? (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-[14px] bg-[#FFF2EB] px-3.5 py-2.5 text-[12.5px] font-medium text-[#9A3412]"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{displayError}</span>
            </div>
          ) : null}

          {/* Giant Obsidian Pill CTA */}
          <button
            type="button"
            disabled={
              isCreatingOrder ||
              effectiveTotalMicro <= 0 ||
              !isAmountWithinBounds
            }
            onClick={() => void handleChargeCurrentSale()}
            className="genie-btn-obsidian mt-5 h-[54px] w-full text-[16px]"
          >
            {isCreatingOrder ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Generating QR Bill...</span>
              </>
            ) : effectiveTotalMicro > 0 ? (
              <>
                <QrCode className="h-4 w-4" aria-hidden="true" />
                <span className="tabular-nums">
                  Charge {formatMicroUsd(effectiveTotalMicro)}
                </span>
              </>
            ) : (
              <span>Charge $0.00</span>
            )}
          </button>
        </aside>
      </div>
    </div>
  );
}
