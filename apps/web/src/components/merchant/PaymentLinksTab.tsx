"use client";

import { useEffect, useMemo, useState } from "react";
import {
  DEFAULT_STOREFRONT_BRANDING,
  MAX_CUSTOM_ORDER_MICRO_USDC,
  MENU_ITEM_ICONS,
  MIN_CUSTOM_ORDER_MICRO_USDC,
  formatMicroUsd,
  getStorefrontTheme,
  type CreatePaymentLinkRequest,
  type MenuItemIcon,
  type MerchantDashboardResponse,
  type PaymentLinkAfterPaymentMode,
  type PaymentLinkDTO,
  type PaymentLinkType,
} from "@tapmaybe/shared";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Coins,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  Minus,
  Palette,
  PauseCircle,
  PlayCircle,
  Plus,
  QrCode,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  Volume2,
  Wallet,
} from "lucide-react";
import {
  createPaymentLinkApi,
  deletePaymentLinkApi,
  isApiClientError,
  updatePaymentLinkApi,
} from "@/lib/api";
import { MenuIconBadge } from "@/components/pos/MenuIconBadge";
import { StockLogoIcon } from "@/components/pos/StockLogoBadge";
import { StorefrontIconBadge } from "@/components/pos/StorefrontIconBadge";
import { PayPageTab } from "./PayPageTab";
import { SharePaymentLinkModal } from "./SharePaymentLinkModal";

export interface PaymentLinksTabProps {
  dashboard: MerchantDashboardResponse;
  onDashboardUpdated: (nextDashboard: MerchantDashboardResponse) => void;
  onMerchantDataChanged?: () => void;
}

type LinksSubView = "links" | "create" | "branding";

function sanitizeSlugInput(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+/, "")
    .slice(0, 40);
}

function getLinkTypeMeta(type: PaymentLinkType): {
  label: string;
  bg: string;
  ink: string;
} {
  switch (type) {
    case "fixed_item":
      return { label: "Fixed Product", bg: "#EBF6FF", ink: "#0069E0" };
    case "customer_amount":
      return { label: "Customer Chooses Price", bg: "#F1E6FF", ink: "#5B21B6" };
    case "storefront_menu":
      return { label: "Full Menu", bg: "#D3F6E3", ink: "#065F46" };
  }
}

function getLinkStatusBadge(link: PaymentLinkDTO): {
  label: string;
  bg: string;
  ink: string;
  dot: string;
} {
  if (
    link.maxPayments !== null &&
    link.stats.paymentsCount >= link.maxPayments
  ) {
    return {
      label: "Limit Reached",
      bg: "#FFF2EB",
      ink: "#9A3412",
      dot: "#F26110",
    };
  }
  if (link.active) {
    return {
      label: "Active",
      bg: "#D3F6E3",
      ink: "#065F46",
      dot: "#10B981",
    };
  }
  return {
    label: "Paused",
    bg: "#F6F7F8",
    ink: "#6B7280",
    dot: "#93979F",
  };
}

export function PaymentLinksTab({
  dashboard,
  onDashboardUpdated,
  onMerchantDataChanged,
}: PaymentLinksTabProps) {
  const { shop, paymentLinks, rewardPool } = dashboard;
  const branding = shop.branding ?? DEFAULT_STOREFRONT_BRANDING;
  const theme = getStorefrontTheme(branding.accentTheme);

  const [subView, setSubView] = useState<LinksSubView>("links");
  const [origin, setOrigin] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [shareModalLink, setShareModalLink] = useState<PaymentLinkDTO | null>(
    null,
  );
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  // Builder form state (+ New Payment Link)
  const [linkType, setLinkType] = useState<PaymentLinkType>("fixed_item");
  const [titleDraft, setTitleDraft] = useState("");
  const [descDraft, setDescDraft] = useState("");
  const [codeDraft, setCodeDraft] = useState("");
  const [codeTouched, setCodeTouched] = useState(false);
  const [selectedCatalogSlug, setSelectedCatalogSlug] = useState<string>(
    shop.menu[0]?.slug ?? "custom",
  );
  const [priceDraft, setPriceDraft] = useState(
    shop.menu[0] ? (shop.menu[0].priceMicroUsdc / 1_000_000).toFixed(2) : "5.00",
  );
  const [iconDraft, setIconDraft] = useState<MenuItemIcon>(
    shop.menu[0]?.icon ?? "latte",
  );
  const [adjustableQty, setAdjustableQty] = useState(true);
  const [maxQtyDraft, setMaxQtyDraft] = useState("10");
  const [presetAmountsDraft, setPresetAmountsDraft] = useState("2, 5, 10");
  const [collectNote, setCollectNote] = useState(true);
  const [noteLabelDraft, setNoteLabelDraft] = useState("Name for cup or table #");
  const [notePlaceholderDraft, setNotePlaceholderDraft] = useState(
    "e.g. Alex · Table 4",
  );
  const [noteRequired, setNoteRequired] = useState(false);
  const [limitPayments, setLimitPayments] = useState(false);
  const [maxPaymentsDraft, setMaxPaymentsDraft] = useState("25");
  const [inactiveMessageDraft, setInactiveMessageDraft] = useState(
    "This payment link is no longer accepting payments.",
  );
  const [afterPaymentMode, setAfterPaymentMode] =
    useState<PaymentLinkAfterPaymentMode>("confirmation");
  const [afterPaymentMsgDraft, setAfterPaymentMsgDraft] = useState(
    "Thanks for your order! Show this digital receipt at the counter.",
  );
  const [redirectUrlDraft, setRedirectUrlDraft] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [previewQty, setPreviewQty] = useState(1);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  const summary = useMemo(() => {
    let activeCount = 0;
    let totalPayments = 0;
    let totalVolumeMicro = 0;
    let totalFreeWins = 0;
    let totalStockWins = 0;
    for (const link of paymentLinks) {
      if (link.active) activeCount += 1;
      totalPayments += link.stats.paymentsCount;
      totalVolumeMicro += link.stats.grossVolumeMicroUsdc;
      totalFreeWins += link.stats.freeWinsCount;
      totalStockWins += link.stats.stockWinsCount;
    }
    return {
      activeCount,
      totalCount: paymentLinks.length,
      totalPayments,
      totalVolumeFormatted: formatMicroUsd(totalVolumeMicro),
      totalFreeWins,
      totalStockWins,
    };
  }, [paymentLinks]);

  const parsedPriceMicro = useMemo(() => {
    const num = Number(priceDraft);
    if (!Number.isFinite(num) || num <= 0) return 0;
    return Math.round(num * 1_000_000);
  }, [priceDraft]);

  const parsedSuggestedMicros = useMemo(() => {
    const parts = presetAmountsDraft
      .split(",")
      .map((s) => Number(s.trim().replace(/^\$/, "")))
      .filter((n) => Number.isFinite(n) && n >= 0.5 && n <= 250)
      .slice(0, 5)
      .map((n) => Math.round(n * 1_000_000));
    return parts.length > 0 ? parts : [2_000_000, 5_000_000, 10_000_000];
  }, [presetAmountsDraft]);

  const resetCreateForm = () => {
    setLinkType("fixed_item");
    setTitleDraft("");
    setDescDraft("");
    setCodeDraft("");
    setCodeTouched(false);
    const first = shop.menu[0];
    setSelectedCatalogSlug(first?.slug ?? "custom");
    setPriceDraft(first ? (first.priceMicroUsdc / 1_000_000).toFixed(2) : "5.00");
    setIconDraft(first?.icon ?? "latte");
    setAdjustableQty(true);
    setMaxQtyDraft("10");
    setPresetAmountsDraft("2, 5, 10");
    setCollectNote(true);
    setNoteLabelDraft("Name for cup or table #");
    setNotePlaceholderDraft("e.g. Alex · Table 4");
    setNoteRequired(false);
    setLimitPayments(false);
    setMaxPaymentsDraft("25");
    setInactiveMessageDraft("This payment link is no longer accepting payments.");
    setAfterPaymentMode("confirmation");
    setAfterPaymentMsgDraft(
      "Thanks for your order! Show this digital receipt at the counter.",
    );
    setRedirectUrlDraft("");
    setCreateError(null);
    setPreviewQty(1);
  };

  const handleCopyLink = async (link: PaymentLinkDTO) => {
    const url = origin ? `${origin}${link.payPath}` : link.payPath;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(link.id);
      setTimeout(() => setCopiedId((prev) => (prev === link.id ? null : prev)), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleToggleActive = async (link: PaymentLinkDTO) => {
    if (togglingId) return;
    setListError(null);
    setTogglingId(link.id);
    try {
      const { paymentLink: updated } = await updatePaymentLinkApi(link.id, {
        active: !link.active,
      });
      onDashboardUpdated({
        ...dashboard,
        paymentLinks: dashboard.paymentLinks.map((item) =>
          item.id === updated.id ? updated : item,
        ),
      });
      onMerchantDataChanged?.();
    } catch (err) {
      setListError(
        isApiClientError(err) ? err.message : "Could not update payment link.",
      );
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeleteLink = async (link: PaymentLinkDTO) => {
    if (deletingId) return;
    setListError(null);
    setDeletingId(link.id);
    try {
      await deletePaymentLinkApi(link.id);
      onDashboardUpdated({
        ...dashboard,
        paymentLinks: dashboard.paymentLinks.filter(
          (item) => item.id !== link.id,
        ),
      });
      onMerchantDataChanged?.();
    } catch (err) {
      setListError(
        isApiClientError(err) ? err.message : "Could not delete payment link.",
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleCreateSubmit = async () => {
    if (isCreating) return;
    setCreateError(null);

    const trimmedTitle = titleDraft.trim();
    if (trimmedTitle.length < 2) {
      setCreateError("Please enter a link title (at least 2 characters).");
      return;
    }

    if (
      linkType === "fixed_item" &&
      (parsedPriceMicro < MIN_CUSTOM_ORDER_MICRO_USDC ||
        parsedPriceMicro > MAX_CUSTOM_ORDER_MICRO_USDC)
    ) {
      setCreateError("Unit price must be between $0.50 and $250.00.");
      return;
    }

    const normalizedCode = sanitizeSlugInput(codeDraft).replace(/-+$/, "");
    const maxQtyNum = Math.max(1, Math.min(25, Number(maxQtyDraft) || 10));
    const maxPaymentsNum = limitPayments
      ? Math.max(1, Math.min(10_000, Math.trunc(Number(maxPaymentsDraft) || 1)))
      : null;

    if (afterPaymentMode === "redirect") {
      const urlTrim = redirectUrlDraft.trim();
      if (!urlTrim.startsWith("https://") && !urlTrim.startsWith("http://")) {
        setCreateError("Redirect URL must start with https:// or http://");
        return;
      }
    }

    const payload: CreatePaymentLinkRequest = {
      title: trimmedTitle,
      ...(descDraft.trim() ? { description: descDraft.trim() } : {}),
      ...(normalizedCode.length >= 2 ? { code: normalizedCode } : {}),
      type: linkType,
      ...(linkType === "fixed_item"
        ? {
            ...(selectedCatalogSlug !== "custom"
              ? { itemSlug: selectedCatalogSlug }
              : {}),
            unitPriceMicroUsdc: parsedPriceMicro,
            itemIcon: iconDraft,
            adjustableQuantity: adjustableQty,
            minQuantity: 1,
            maxQuantity: adjustableQty ? maxQtyNum : 1,
          }
        : {}),
      ...(linkType === "customer_amount"
        ? {
            itemIcon: iconDraft,
            suggestedAmountsMicroUsdc: parsedSuggestedMicros,
          }
        : {}),
      collectNote,
      ...(collectNote
        ? {
            noteLabel: noteLabelDraft.trim() || "Note for merchant",
            notePlaceholder:
              notePlaceholderDraft.trim() || "e.g. Name for cup or table #",
            noteRequired,
          }
        : {}),
      maxPayments: maxPaymentsNum,
      inactiveMessage:
        inactiveMessageDraft.trim() ||
        "This payment link is no longer accepting payments.",
      afterPaymentMode,
      afterPaymentMessage:
        afterPaymentMsgDraft.trim() || "Payment confirmed! Thank you.",
      ...(afterPaymentMode === "redirect"
        ? { redirectUrl: redirectUrlDraft.trim() }
        : {}),
    };

    setIsCreating(true);
    try {
      const { paymentLink: created } = await createPaymentLinkApi(payload);
      onDashboardUpdated({
        ...dashboard,
        paymentLinks: [created, ...dashboard.paymentLinks],
      });
      onMerchantDataChanged?.();
      resetCreateForm();
      setSubView("links");
      setShareModalLink(created);
    } catch (err) {
      setCreateError(
        isApiClientError(err)
          ? err.message
          : "Could not create payment link. Please retry.",
      );
    } finally {
      setIsCreating(false);
    }
  };

  // If user selected Brand Settings sub-tab, render the existing PayPageTab Branding Studio cleanly with a top return switcher
  if (subView === "branding") {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Payment Links views"
            className="inline-flex rounded-full border border-[#E8EAEC] bg-[#F6F7F8] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={false}
              onClick={() => setSubView("links")}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-semibold text-[#535862] transition-colors hover:text-[#0A0D12]"
            >
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Payment Links ({paymentLinks.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={true}
              onClick={() => setSubView("branding")}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-4 py-1.5 text-[13px] font-semibold text-[#0A0D12]"
              style={{ boxShadow: "0 1px 2px rgba(10, 13, 18, 0.08)" }}
            >
              <Palette className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Checkout Branding</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              resetCreateForm();
              setSubView("create");
            }}
            className="genie-btn-obsidian h-10 px-4 text-[13.5px]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Payment Link</span>
          </button>
        </div>

        <PayPageTab
          dashboard={dashboard}
          onDashboardUpdated={onDashboardUpdated}
          onMerchantDataChanged={onMerchantDataChanged}
        />
      </div>
    );
  }

  // =========================================================================
  // CREATE VIEW (+ NEW PAYMENT LINK — STRIPE 2-COLUMN BUILDER + LIVE PREVIEW)
  // =========================================================================
  if (subView === "create") {
    const previewSlug =
      sanitizeSlugInput(codeDraft || titleDraft).replace(/-+$/, "") ||
      "your-payment-link";
    const previewTitle = titleDraft.trim() || "Untitled Payment Link";
    const previewTotalMicro =
      linkType === "fixed_item"
        ? (parsedPriceMicro || 5_000_000) * (adjustableQty ? previewQty : 1)
        : linkType === "customer_amount"
          ? parsedSuggestedMicros[1] ?? parsedSuggestedMicros[0] ?? 5_000_000
          : shop.menu[0]?.priceMicroUsdc ?? 5_000_000;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <button
              type="button"
              onClick={() => setSubView("links")}
              className="inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-semibold text-[#535862] transition-colors hover:text-[#0A0D12]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to Payment Links</span>
            </button>
            <h1
              className="mt-1.5 text-[28px] leading-tight font-medium tracking-[-0.02em] text-[#0A0D12]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Create Payment Link
            </h1>
            <p className="mt-0.5 text-[14px] font-medium text-[#535862]">
              Generate a reusable checkout URL with instant private settlement
              and VRF rewards.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* LEFT COLUMN (7 cols): Stripe-Grade Payment Link Configuration */}
          <section
            aria-label="Payment Link Builder"
            className="space-y-6 rounded-[32px] border border-[#E8EAEC] bg-white p-5 sm:p-6 lg:col-span-7"
            style={{
              boxShadow: "0 12px 30px -14px rgba(4, 69, 144, 0.06)",
            }}
          >
            {/* 1. Pricing Type Selector */}
            <div>
              <h2 className="text-[15px] font-semibold text-[#0A0D12]">
                1. Choose link type
              </h2>
              <div
                role="radiogroup"
                aria-label="Payment link type"
                className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3"
              >
                {(
                  [
                    {
                      id: "fixed_item",
                      label: "Fixed Product",
                      hint: "Single item + optional qty",
                      icon: ShoppingBag,
                    },
                    {
                      id: "customer_amount",
                      label: "Customer Chooses",
                      hint: "Tips, donations, custom",
                      icon: Coins,
                    },
                    {
                      id: "storefront_menu",
                      label: "Full Menu",
                      hint: "Entire store catalog",
                      icon: Store,
                    },
                  ] as const
                ).map((option) => {
                  const Icon = option.icon;
                  const selected = linkType === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        setLinkType(option.id);
                        setCreateError(null);
                      }}
                      className={`flex cursor-pointer flex-col items-start rounded-[20px] border p-3.5 text-left transition-all ${
                        selected
                          ? "bg-white"
                          : "border-[#E8EAEC] bg-[#F9FAFB] hover:bg-white"
                      }`}
                      style={
                        selected
                          ? {
                              borderColor: theme.accentColor,
                              boxShadow: `0 0 0 1px ${theme.accentColor}`,
                            }
                          : undefined
                      }
                    >
                      <div
                        className="flex h-8 w-8 items-center justify-center rounded-[10px]"
                        style={
                          selected
                            ? {
                                backgroundColor: theme.softBg,
                                color: theme.badgeText,
                              }
                            : { backgroundColor: "#EEF0F1", color: "#535862" }
                        }
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <p className="mt-2.5 text-[13.5px] font-semibold text-[#0A0D12]">
                        {option.label}
                      </p>
                      <p className="mt-0.5 text-[11.5px] font-medium text-[#6B7280]">
                        {option.hint}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <hr className="border-[#F4F5F6]" />

            {/* 2. Title, URL Slug, Description */}
            <div className="space-y-4">
              <h2 className="text-[15px] font-semibold text-[#0A0D12]">
                2. Link details
              </h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="plink-title"
                    className="mb-1.5 block text-[12.5px] font-semibold text-[#0A0D12]"
                  >
                    Link Title
                  </label>
                  <input
                    id="plink-title"
                    type="text"
                    maxLength={80}
                    value={titleDraft}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTitleDraft(val);
                      if (!codeTouched) {
                        setCodeDraft(sanitizeSlugInput(val));
                      }
                    }}
                    placeholder={
                      linkType === "customer_amount"
                        ? "e.g. Barista Tip Jar"
                        : linkType === "storefront_menu"
                          ? "e.g. Weekend Cafe Menu"
                          : "e.g. Matcha Limited Drop"
                    }
                    className="h-11 w-full rounded-[14px] border border-[#E8EAEC] bg-[#F9FAFB] px-3.5 text-[14px] font-medium text-[#0A0D12] placeholder:text-[#93979F] focus:border-[#0099FF] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="plink-code"
                    className="mb-1.5 block text-[12.5px] font-semibold text-[#0A0D12]"
                  >
                    Custom URL Slug
                  </label>
                  <div className="flex h-11 items-center overflow-hidden rounded-[14px] border border-[#E8EAEC] bg-[#F9FAFB] focus-within:border-[#0099FF] focus-within:bg-white">
                    <span
                      className="shrink-0 border-r border-[#E8EAEC] bg-[#F3F4F6] px-3 py-2.5 text-[12.5px] font-semibold text-[#6B7280]"
                      style={{ fontFamily: "var(--font-mono)" }}
                    >
                      /p/
                    </span>
                    <input
                      id="plink-code"
                      type="text"
                      maxLength={40}
                      value={codeDraft}
                      onChange={(e) => {
                        setCodeTouched(true);
                        setCodeDraft(sanitizeSlugInput(e.target.value));
                      }}
                      placeholder="matcha-drop"
                      className="h-full w-full min-w-0 bg-transparent px-3 text-[13.5px] font-medium text-[#0A0D12] placeholder:text-[#93979F] focus:outline-none"
                      style={{ fontFamily: "var(--font-mono)" }}
                    />
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="plink-desc"
                    className="mb-1.5 block text-[12.5px] font-semibold text-[#0A0D12]"
                  >
                    Short Description (optional)
                  </label>
                  <input
                    id="plink-desc"
                    type="text"
                    maxLength={200}
                    value={descDraft}
                    onChange={(e) => setDescDraft(e.target.value)}
                    placeholder="Ceremonial Uji matcha — skip the queue & roll for instant rewards"
                    className="h-11 w-full rounded-[14px] border border-[#E8EAEC] bg-[#F9FAFB] px-3.5 text-[13.5px] font-medium text-[#0A0D12] placeholder:text-[#93979F] focus:border-[#0099FF] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* 3. Pricing Config */}
            {linkType === "fixed_item" ? (
              <div className="space-y-4 rounded-[22px] bg-[#F9FAFB] p-4">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="plink-catalog-item"
                      className="mb-1.5 block text-[12.5px] font-semibold text-[#0A0D12]"
                    >
                      Prefill from Catalog
                    </label>
                    <select
                      id="plink-catalog-item"
                      value={selectedCatalogSlug}
                      onChange={(e) => {
                        const slug = e.target.value;
                        setSelectedCatalogSlug(slug);
                        const match = shop.menu.find((m) => m.slug === slug);
                        if (match) {
                          setPriceDraft(
                            (match.priceMicroUsdc / 1_000_000).toFixed(2),
                          );
                          setIconDraft(match.icon);
                          if (!titleDraft.trim()) {
                            setTitleDraft(match.name);
                            if (!codeTouched) {
                              setCodeDraft(sanitizeSlugInput(match.name));
                            }
                          }
                        }
                      }}
                      className="h-11 w-full rounded-[14px] border border-[#E8EAEC] bg-white px-3 text-[13.5px] font-medium text-[#0A0D12] focus:border-[#0099FF] focus:outline-none"
                    >
                      {shop.menu.map((item) => (
                        <option key={item.slug} value={item.slug}>
                          {item.name} ({item.priceFormatted})
                        </option>
                      ))}
                      <option value="custom">Custom product / price</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="plink-price"
                      className="mb-1.5 block text-[12.5px] font-semibold text-[#0A0D12]"
                    >
                      Unit Price (USDC)
                    </label>
                    <div className="flex h-11 items-center overflow-hidden rounded-[14px] border border-[#E8EAEC] bg-white focus-within:border-[#0099FF]">
                      <span
                        className="px-3 text-[14px] font-semibold text-[#6B7280]"
                        style={{ fontFamily: "var(--font-mono)" }}
                      >
                        $
                      </span>
                      <input
                        id="plink-price"
                        type="number"
                        step="0.50"
                        min="0.50"
                        max="250"
                        value={priceDraft}
                        onChange={(e) => setPriceDraft(e.target.value)}
                        className="h-full w-full bg-transparent pr-3 text-[14px] font-semibold text-[#0A0D12] tabular-nums focus:outline-none"
                        style={{ fontFamily: "var(--font-mono)" }}
                      />
                    </div>
                  </div>
                </div>

                {/* Icon selector */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[12px] font-semibold text-[#6B7280]">
                    Icon:
                  </span>
                  {MENU_ITEM_ICONS.map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => setIconDraft(ic)}
                      className={`cursor-pointer rounded-[12px] border p-1 transition-all ${
                        iconDraft === ic
                          ? "border-[#0099FF] bg-white"
                          : "border-transparent opacity-70 hover:opacity-100"
                      }`}
                    >
                      <MenuIconBadge icon={ic} size="sm" />
                    </button>
                  ))}
                </div>

                {/* Adjustable Quantity Toggle */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E8EAEC] pt-3.5">
                  <div>
                    <p className="text-[13.5px] font-semibold text-[#0A0D12]">
                      Let customers adjust quantity
                    </p>
                    <p className="text-[12px] font-medium text-[#6B7280]">
                      Adds a − / + stepper directly on the hosted checkout page.
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    {adjustableQty ? (
                      <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#535862]">
                        <span>Max</span>
                        <input
                          type="number"
                          min="2"
                          max="25"
                          value={maxQtyDraft}
                          onChange={(e) => setMaxQtyDraft(e.target.value)}
                          aria-label="Maximum quantity"
                          className="h-8 w-14 rounded-[10px] border border-[#E8EAEC] bg-white px-2 text-center text-[12.5px] font-semibold text-[#0A0D12] tabular-nums"
                          style={{ fontFamily: "var(--font-mono)" }}
                        />
                      </div>
                    ) : null}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={adjustableQty}
                      aria-label="Let customers adjust quantity"
                      onClick={() => setAdjustableQty((v) => !v)}
                      className="relative inline-flex h-6 w-11 cursor-pointer items-center rounded-full transition-colors"
                      style={{
                        backgroundColor: adjustableQty
                          ? theme.swatchHex
                          : "#D1D5DB",
                      }}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          adjustableQty ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>
            ) : linkType === "customer_amount" ? (
              <div className="space-y-3 rounded-[22px] bg-[#F9FAFB] p-4">
                <label
                  htmlFor="plink-presets"
                  className="block text-[12.5px] font-semibold text-[#0A0D12]"
                >
                  Quick-Select Preset Amounts (USD, comma-separated)
                </label>
                <input
                  id="plink-presets"
                  type="text"
                  value={presetAmountsDraft}
                  onChange={(e) => setPresetAmountsDraft(e.target.value)}
                  placeholder="2, 5, 10, 25"
                  className="h-11 w-full rounded-[14px] border border-[#E8EAEC] bg-white px-3.5 text-[14px] font-medium text-[#0A0D12]"
                  style={{ fontFamily: "var(--font-mono)" }}
                />
                <p className="text-[12px] font-medium text-[#6B7280]">
                  Customers can tap a preset chip or type any amount from $0.50
                  to $250.00.
                </p>
              </div>
            ) : (
              <div className="rounded-[22px] bg-[#F9FAFB] p-4 text-[13px] font-medium text-[#535862]">
                Displays your live store menu ({shop.menu.length} items) so
                customers can pick any item and pay in one tap.
              </div>
            )}

            <hr className="border-[#F4F5F6]" />

            {/* 4. Custom Field & Payment Limits */}
            <div className="space-y-4">
              <h2 className="text-[15px] font-semibold text-[#0A0D12]">
                3. Customer field &amp; limits
              </h2>

              {/* Collect Customer Note Toggle */}
              <div className="space-y-3 rounded-[20px] bg-[#F9FAFB] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[13.5px] font-semibold text-[#0A0D12]">
                      Add custom field on checkout
                    </p>
                    <p className="text-[12px] font-medium text-[#6B7280]">
                      Collect cup name, table number, Instagram handle, or order
                      note.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={collectNote}
                    aria-label="Add custom field on checkout"
                    onClick={() => setCollectNote((v) => !v)}
                    className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors"
                    style={{
                      backgroundColor: collectNote
                        ? theme.swatchHex
                        : "#D1D5DB",
                    }}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        collectNote ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                {collectNote ? (
                  <div className="grid grid-cols-1 gap-3 border-t border-[#E8EAEC] pt-3 sm:grid-cols-2">
                    <input
                      type="text"
                      maxLength={60}
                      value={noteLabelDraft}
                      onChange={(e) => setNoteLabelDraft(e.target.value)}
                      placeholder="Field label (e.g. Name for cup)"
                      className="h-10 rounded-[12px] border border-[#E8EAEC] bg-white px-3 text-[13px] font-medium text-[#0A0D12]"
                    />
                    <input
                      type="text"
                      maxLength={100}
                      value={notePlaceholderDraft}
                      onChange={(e) => setNotePlaceholderDraft(e.target.value)}
                      placeholder="Placeholder hint"
                      className="h-10 rounded-[12px] border border-[#E8EAEC] bg-white px-3 text-[13px] font-medium text-[#0A0D12]"
                    />
                    <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] font-medium text-[#535862] sm:col-span-2">
                      <input
                        type="checkbox"
                        checked={noteRequired}
                        onChange={(e) => setNoteRequired(e.target.checked)}
                        className="h-4 w-4 rounded border-[#CED1D4]"
                      />
                      <span>Require customer to fill this field before paying</span>
                    </label>
                  </div>
                ) : null}
              </div>

              {/* Payment Cap Toggle */}
              <div className="space-y-3 rounded-[20px] bg-[#F9FAFB] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[13.5px] font-semibold text-[#0A0D12]">
                      Limit total number of payments
                    </p>
                    <p className="text-[12px] font-medium text-[#6B7280]">
                      Auto-deactivates the link once your inventory or drop cap
                      is reached.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={limitPayments}
                    aria-label="Limit total number of payments"
                    onClick={() => setLimitPayments((v) => !v)}
                    className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors"
                    style={{
                      backgroundColor: limitPayments
                        ? theme.swatchHex
                        : "#D1D5DB",
                    }}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        limitPayments ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                {limitPayments ? (
                  <div className="grid grid-cols-1 gap-3 border-t border-[#E8EAEC] pt-3 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor="plink-max-payments"
                        className="mb-1 block text-[11.5px] font-semibold text-[#535862]"
                      >
                        Max Payments
                      </label>
                      <input
                        id="plink-max-payments"
                        type="number"
                        min="1"
                        max="10000"
                        value={maxPaymentsDraft}
                        onChange={(e) => setMaxPaymentsDraft(e.target.value)}
                        className="h-10 w-full rounded-[12px] border border-[#E8EAEC] bg-white px-3 text-[13.5px] font-semibold text-[#0A0D12] tabular-nums"
                        style={{ fontFamily: "var(--font-mono)" }}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="plink-inactive-msg"
                        className="mb-1 block text-[11.5px] font-semibold text-[#535862]"
                      >
                        Message after limit reached
                      </label>
                      <input
                        id="plink-inactive-msg"
                        type="text"
                        maxLength={180}
                        value={inactiveMessageDraft}
                        onChange={(e) =>
                          setInactiveMessageDraft(e.target.value)
                        }
                        className="h-10 w-full rounded-[12px] border border-[#E8EAEC] bg-white px-3 text-[13px] font-medium text-[#0A0D12]"
                      />
                    </div>
                  </div>
                ) : null}
              </div>
            </div>

            <hr className="border-[#F4F5F6]" />

            {/* 5. After Payment Behavior */}
            <div className="space-y-3">
              <h2 className="text-[15px] font-semibold text-[#0A0D12]">
                4. After payment
              </h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setAfterPaymentMode("confirmation")}
                  className={`cursor-pointer rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors ${
                    afterPaymentMode === "confirmation"
                      ? "bg-[#181D27] text-white"
                      : "bg-[#F6F7F8] text-[#535862] hover:text-[#0A0D12]"
                  }`}
                >
                  Custom confirmation message
                </button>
                <button
                  type="button"
                  onClick={() => setAfterPaymentMode("redirect")}
                  className={`cursor-pointer rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors ${
                    afterPaymentMode === "redirect"
                      ? "bg-[#181D27] text-white"
                      : "bg-[#F6F7F8] text-[#535862] hover:text-[#0A0D12]"
                  }`}
                >
                  Redirect / Continue URL
                </button>
              </div>

              {afterPaymentMode === "confirmation" ? (
                <input
                  type="text"
                  maxLength={180}
                  value={afterPaymentMsgDraft}
                  onChange={(e) => setAfterPaymentMsgDraft(e.target.value)}
                  placeholder="Thanks for ordering! Show this receipt at the bar."
                  className="h-11 w-full rounded-[14px] border border-[#E8EAEC] bg-[#F9FAFB] px-3.5 text-[13.5px] font-medium text-[#0A0D12] focus:border-[#0099FF] focus:bg-white focus:outline-none"
                />
              ) : (
                <input
                  type="url"
                  value={redirectUrlDraft}
                  onChange={(e) => setRedirectUrlDraft(e.target.value)}
                  placeholder="https://yourstore.com/thank-you"
                  className="h-11 w-full rounded-[14px] border border-[#E8EAEC] bg-[#F9FAFB] px-3.5 text-[13.5px] font-medium text-[#0A0D12] focus:border-[#0099FF] focus:bg-white focus:outline-none"
                  style={{ fontFamily: "var(--font-mono)" }}
                />
              )}
            </div>

            {createError ? (
              <div className="flex items-start gap-2 rounded-[16px] bg-[#FFF2EB] px-4 py-3 text-[13px] font-medium text-[#9A3412]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F26110]" />
                <span>{createError}</span>
              </div>
            ) : null}

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => setSubView("links")}
                disabled={isCreating}
                className="genie-btn-secondary h-11 px-5 text-[13.5px]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleCreateSubmit()}
                disabled={isCreating}
                className="genie-btn-obsidian h-11 px-6 text-[14px]"
              >
                {isCreating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Creating...</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    <span>Create Payment Link</span>
                  </>
                )}
              </button>
            </div>
          </section>

          {/* RIGHT COLUMN (5 cols sticky): Live Interactive Hosted Checkout Preview */}
          <aside
            aria-label="Live Payment Link Preview"
            className="lg:sticky lg:top-6 lg:col-span-5"
          >
            <div
              className="overflow-hidden rounded-[28px] border border-[#E8EAEC] bg-white"
              style={{
                boxShadow: "0 12px 30px -14px rgba(4, 69, 144, 0.08)",
              }}
            >
              {/* Browser Chrome */}
              <div className="flex items-center justify-between gap-2 border-b border-[#F4F5F6] bg-[#F9FAFB] px-4 py-2.5">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#E5E7EB]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#E5E7EB]" />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#E5E7EB]" />
                </div>
                <span
                  className="truncate rounded-full bg-white px-3 py-0.5 text-[11px] font-medium text-[#535862]"
                  style={{
                    fontFamily: "var(--font-mono)",
                    boxShadow: "0 0 0 1px #E8EAEC",
                  }}
                >
                  /p/{previewSlug}
                </span>
                <span className="text-[10.5px] font-semibold text-[#6B7280]">
                  Preview
                </span>
              </div>

              <div
                className="space-y-3 p-4"
                style={{ background: theme.pageBackground }}
              >
                {/* Mini Customer Nav */}
                <div className="flex items-center justify-between gap-2 rounded-full border border-[#F4F5F6] bg-white px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <StorefrontIconBadge
                      icon={branding.icon}
                      themeId={branding.accentTheme}
                      size="xs"
                    />
                    <span
                      className="truncate text-[13px] font-medium text-[#0A0D12]"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      {shop.shopName}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-[#535862]">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#F6F7F8]">
                      <Volume2 className="h-3 w-3" />
                    </span>
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#E8EAEC] bg-white">
                      <Wallet className="h-3 w-3" />
                    </span>
                  </div>
                </div>

                {/* Mini Order Summary */}
                <div className="space-y-3 rounded-[22px] border border-[#F4F5F6] bg-white p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p
                        className="truncate text-[16px] font-medium text-[#0A0D12]"
                        style={{ fontFamily: "var(--font-display)" }}
                      >
                        {previewTitle}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-[11.5px] font-medium text-[#6B7280]">
                        {descDraft.trim() ||
                          "Instant private checkout with Solana VRF rewards."}
                      </p>
                    </div>
                    {limitPayments ? (
                      <span className="shrink-0 rounded-full bg-[#FFF2EB] px-2 py-0.5 text-[10px] font-semibold text-[#9A3412]">
                        {maxPaymentsDraft || "25"} left
                      </span>
                    ) : null}
                  </div>

                  {linkType === "fixed_item" ? (
                    <div
                      className="flex items-center justify-between gap-2 rounded-[16px] border p-2.5"
                      style={{
                        backgroundColor: theme.softBg,
                        borderColor: theme.softBorder,
                      }}
                    >
                      <div className="flex items-center gap-2">
                        <MenuIconBadge icon={iconDraft} size="sm" />
                        <div>
                          <p className="text-[12.5px] font-semibold text-[#0A0D12]">
                            {formatMicroUsd(parsedPriceMicro || 5_000_000)}
                          </p>
                          <p className="text-[10.5px] font-medium text-[#6B7280]">
                            per unit
                          </p>
                        </div>
                      </div>
                      {adjustableQty ? (
                        <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-2 py-1">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewQty((q) => Math.max(1, q - 1))
                            }
                            className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-[#F6F7F8] text-[#0A0D12]"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span
                            className="min-w-4 text-center text-[12px] font-semibold tabular-nums"
                            style={{ fontFamily: "var(--font-mono)" }}
                          >
                            {previewQty}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewQty((q) =>
                                Math.min(Number(maxQtyDraft) || 10, q + 1),
                              )
                            }
                            className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full bg-[#F6F7F8] text-[#0A0D12]"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : linkType === "customer_amount" ? (
                    <div className="flex flex-wrap gap-1.5">
                      {parsedSuggestedMicros.map((amt, i) => (
                        <span
                          key={`${amt}_${i}`}
                          className="rounded-full px-3 py-1 text-[11.5px] font-semibold tabular-nums"
                          style={
                            i === 1
                              ? {
                                  backgroundColor: theme.softBg,
                                  color: theme.badgeText,
                                  border: `1.5px solid ${theme.accentColor}`,
                                  fontFamily: "var(--font-mono)",
                                }
                              : {
                                  backgroundColor: "#F6F7F8",
                                  color: "#535862",
                                  fontFamily: "var(--font-mono)",
                                }
                          }
                        >
                          {formatMicroUsd(amt)}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {shop.menu.slice(0, 2).map((item, idx) => (
                        <div
                          key={item.slug}
                          className="flex items-center justify-between rounded-[14px] px-2.5 py-2"
                          style={
                            idx === 0
                              ? {
                                  backgroundColor: theme.softBg,
                                  border: `1.5px solid ${theme.accentColor}`,
                                }
                              : { backgroundColor: "#F9FAFB" }
                          }
                        >
                          <span className="text-[12px] font-semibold text-[#0A0D12]">
                            {item.name}
                          </span>
                          <span
                            className="text-[12px] font-semibold tabular-nums"
                            style={{ fontFamily: "var(--font-mono)" }}
                          >
                            {item.priceFormatted}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {collectNote ? (
                    <div>
                      <p className="mb-1 text-[11px] font-semibold text-[#0A0D12]">
                        {noteLabelDraft.trim() || "Note for merchant"}
                        {noteRequired ? (
                          <span className="ml-0.5 text-[#F26110]">*</span>
                        ) : null}
                      </p>
                      <div className="rounded-[12px] border border-[#E8EAEC] bg-[#F9FAFB] px-3 py-2 text-[11.5px] text-[#93979F]">
                        {notePlaceholderDraft.trim() || "Enter note..."}
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* Mini Branded Payment Card */}
                <div
                  className="space-y-2.5 rounded-[22px] p-3.5"
                  style={{ background: theme.stageGradient }}
                >
                  <div
                    className="rounded-[18px] p-3.5 text-white"
                    style={{
                      background: theme.cardGradient,
                      border: `1px solid ${theme.cardBorder}`,
                      boxShadow: `inset 0 2px 1px 0 ${theme.cardSheen}`,
                    }}
                  >
                    <div className="flex items-center justify-between text-[11px] font-medium">
                      <span>TapMaybe Card</span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#0A0D12]">
                        + Deposit $25
                      </span>
                    </div>
                    <p
                      className="mt-2 text-[22px] leading-none font-medium tabular-nums"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      $25.00
                    </p>
                    <div className="mt-2 flex items-center gap-1.5 text-[10px] font-semibold">
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/20 px-2 py-0.5">
                        <StockLogoIcon symbol="NVDAx" size={10} color="#9AE62E" />
                        <span>NVDA</span>
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/20 px-2 py-0.5">
                        <StockLogoIcon symbol="NETx" size={11} color="#FF9A3C" />
                        <span>NET</span>
                      </span>
                    </div>
                  </div>

                  <div className="flex h-10 w-full items-center justify-center rounded-full bg-[#181D27] text-[13px] font-semibold text-white">
                    Pay {formatMicroUsd(previewTotalMicro)}
                  </div>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>
    );
  }

  // =========================================================================
  // DEFAULT LIST VIEW: STRIPE PAYMENT LINKS DASHBOARD
  // =========================================================================
  return (
    <div className="space-y-6">
      {/* Header + Sub-tabs + Primary Create CTA */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1
              className="text-[28px] leading-tight font-medium tracking-[-0.02em] text-[#0A0D12]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Payment Links
            </h1>
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold"
              style={{
                backgroundColor: theme.softBg,
                color: theme.badgeText,
              }}
            >
              <span className="h-2 w-2 rounded-full bg-[#10B981]" />
              <span>{summary.activeCount} Active</span>
            </span>
          </div>
          <p className="mt-1 text-[14px] font-medium text-[#535862]">
            Create reusable checkout links, print counter QR posters, or embed
            Buy Buttons anywhere.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="tablist"
            aria-label="Payment Links views"
            className="inline-flex rounded-full border border-[#E8EAEC] bg-[#F6F7F8] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={true}
              onClick={() => setSubView("links")}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[12.5px] font-semibold text-[#0A0D12]"
              style={{ boxShadow: "0 1px 2px rgba(10, 13, 18, 0.08)" }}
            >
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Links</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={false}
              onClick={() => setSubView("branding")}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold text-[#535862] transition-colors hover:text-[#0A0D12]"
            >
              <Palette className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Branding</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              resetCreateForm();
              setSubView("create");
            }}
            className="genie-btn-obsidian h-10 px-4 text-[13.5px]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Payment Link</span>
          </button>
        </div>
      </div>

      {/* Calm 3-Card KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-[24px] border border-[#E8EAEC] bg-white p-5">
          <p className="text-[12.5px] font-semibold text-[#6B7280]">
            Active Payment Links
          </p>
          <p
            className="mt-2 text-[32px] leading-none font-medium tracking-[-0.02em] text-[#0A0D12] tabular-nums"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {summary.activeCount}
            <span className="ml-1.5 text-[15px] font-medium text-[#93979F]">
              / {summary.totalCount}
            </span>
          </p>
          <p className="mt-2 text-[12px] font-medium text-[#6B7280]">
            Reusable URLs · QR PNG · Embeds
          </p>
        </div>

        <div className="rounded-[24px] border border-[#E8EAEC] bg-white p-5">
          <p className="text-[12.5px] font-semibold text-[#6B7280]">
            Payments via Links
          </p>
          <p
            className="mt-2 text-[32px] leading-none font-medium tracking-[-0.02em] text-[#0A0D12] tabular-nums"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {summary.totalPayments}
          </p>
          <p className="mt-2 text-[12px] font-medium text-[#6B7280]">
            {summary.totalFreeWins} Free · {summary.totalStockWins} Stock wins
          </p>
        </div>

        <div className="rounded-[24px] border border-[#F1E6FF] bg-[#FCFAFF] p-5">
          <div className="flex items-center justify-between">
            <p className="text-[12.5px] font-semibold text-[#5B21B6]">
              Link Volume · Pool
            </p>
            <Sparkles className="h-4 w-4 text-[#8052FF]" aria-hidden="true" />
          </div>
          <p
            className="mt-2 text-[32px] leading-none font-medium tracking-[-0.02em] text-[#0A0D12] tabular-nums"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {summary.totalVolumeFormatted}
          </p>
          <p className="mt-2 text-[12px] font-medium text-[#535862]">
            Reward pool live: {formatMicroUsd(rewardPool.balanceUsdcMicro)}
          </p>
        </div>
      </div>

      {listError ? (
        <div className="flex items-start gap-2 rounded-[18px] bg-[#FFF2EB] px-4 py-3 text-[13px] font-medium text-[#9A3412]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F26110]" />
          <span>{listError}</span>
        </div>
      ) : null}

      {/* Payment Links Cards Ledger */}
      <section
        aria-label="Payment Links List"
        className="space-y-3"
      >
        {paymentLinks.length === 0 ? (
          <div className="flex flex-col items-center rounded-[28px] border border-[#E8EAEC] bg-white px-6 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#F0F8FF] text-[#0069E0]">
              <Link2 className="h-5 w-5" />
            </div>
            <h2
              className="mt-4 text-[20px] font-medium text-[#0A0D12]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Create your first Payment Link
            </h2>
            <p className="mt-1 max-w-[360px] text-[13.5px] font-medium text-[#6B7280]">
              Share a link anywhere so customers can pay privately on Solana and
              roll for 100% free or NVDA/NET shares.
            </p>
            <button
              type="button"
              onClick={() => {
                resetCreateForm();
                setSubView("create");
              }}
              className="genie-btn-obsidian mt-5 h-11 px-6 text-[14px]"
            >
              <Plus className="h-4 w-4" />
              <span>New Payment Link</span>
            </button>
          </div>
        ) : (
          paymentLinks.map((link) => {
            const typeMeta = getLinkTypeMeta(link.type);
            const statusMeta = getLinkStatusBadge(link);
            const isCopied = copiedId === link.id;
            const isToggling = togglingId === link.id;
            const isDeleting = deletingId === link.id;
            const isPrimaryStorefront = link.id === "plink_storefront_main";

            return (
              <article
                key={link.id}
                className="flex flex-col gap-4 rounded-[26px] border border-[#E8EAEC] bg-white p-5 transition-all hover:border-[#D5DCE4] sm:p-6"
                style={{
                  boxShadow: "0 6px 20px -14px rgba(4, 69, 144, 0.10)",
                }}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  {/* Left: Icon + Title + Badges + URL */}
                  <div className="flex min-w-0 items-start gap-3.5">
                    {link.type === "storefront_menu" ? (
                      <StorefrontIconBadge
                        icon={branding.icon}
                        themeId={branding.accentTheme}
                        size="md"
                      />
                    ) : (
                      <MenuIconBadge
                        icon={link.itemIcon ?? "custom"}
                        size="md"
                      />
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-[16.5px] font-semibold tracking-[-0.01em] text-[#0A0D12]">
                          {link.title}
                        </h2>
                        <span
                          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                          style={{
                            backgroundColor: statusMeta.bg,
                            color: statusMeta.ink,
                          }}
                        >
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: statusMeta.dot }}
                          />
                          {statusMeta.label}
                        </span>
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                          style={{
                            backgroundColor: typeMeta.bg,
                            color: typeMeta.ink,
                          }}
                        >
                          {typeMeta.label}
                          {link.type === "fixed_item" && link.unitPriceFormatted
                            ? ` · ${link.unitPriceFormatted}`
                            : ""}
                        </span>
                      </div>

                      <p className="mt-1 line-clamp-1 text-[13px] font-medium text-[#535862]">
                        {link.description}
                      </p>

                      {/* URL & Feature Micro-Tags */}
                      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11.5px] font-medium">
                        <span
                          className="inline-flex items-center gap-1 rounded-full bg-[#F6F7F8] px-2.5 py-1 font-semibold text-[#0A0D12]"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          <Link2 className="h-3 w-3 text-[#6B7280]" />
                          {link.payPath}
                        </span>

                        {link.adjustableQuantity ? (
                          <span className="rounded-full bg-[#F9FAFB] px-2.5 py-1 text-[#535862]">
                            Qty {link.minQuantity}–{link.maxQuantity}
                          </span>
                        ) : null}

                        {link.collectNote ? (
                          <span className="rounded-full bg-[#F9FAFB] px-2.5 py-1 text-[#535862]">
                            Field: {link.noteLabel}
                          </span>
                        ) : null}

                        {link.maxPayments !== null ? (
                          <span
                            className="rounded-full bg-[#FFF2EB] px-2.5 py-1 font-semibold text-[#9A3412] tabular-nums"
                            style={{ fontFamily: "var(--font-mono)" }}
                          >
                            Cap: {link.stats.paymentsCount}/{link.maxPayments}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  {/* Right: Per-Link Metrics + Actions */}
                  <div className="flex flex-col gap-3 border-t border-[#F4F5F6] pt-3 lg:shrink-0 lg:items-end lg:border-t-0 lg:pt-0">
                    {/* Per-Link Live Stats */}
                    <div className="flex flex-wrap items-center gap-4 text-[12.5px]">
                      <div>
                        <span className="text-[#6B7280]">Paid: </span>
                        <span
                          className="font-semibold text-[#0A0D12] tabular-nums"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          {link.stats.paymentsCount}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#6B7280]">Volume: </span>
                        <span
                          className="font-semibold text-[#0A0D12] tabular-nums"
                          style={{ fontFamily: "var(--font-mono)" }}
                        >
                          {link.stats.grossVolumeFormatted}
                        </span>
                      </div>
                      {link.stats.freeWinsCount > 0 ||
                      link.stats.stockWinsCount > 0 ? (
                        <div className="flex items-center gap-1.5">
                          {link.stats.freeWinsCount > 0 ? (
                            <span className="rounded-full bg-[#D3F6E3] px-2 py-0.5 text-[11px] font-semibold text-[#065F46]">
                              {link.stats.freeWinsCount} Free
                            </span>
                          ) : null}
                          {link.stats.stockWinsCount > 0 ? (
                            <span className="rounded-full bg-[#F1E6FF] px-2 py-0.5 text-[11px] font-semibold text-[#5B21B6]">
                              {link.stats.stockWinsCount} Stock
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                    </div>

                    {/* Action Toolbar */}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleCopyLink(link)}
                        className="genie-btn-secondary h-9 px-3 text-[12.5px]"
                      >
                        {isCopied ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#0E9F6E]" />
                            <span className="text-[#065F46]">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy Link</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setShareModalLink(link)}
                        className="genie-btn-secondary h-9 px-3 text-[12.5px]"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        <span>QR / Embed</span>
                      </button>

                      <a
                        href={link.payPath}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="genie-btn-obsidian h-9 px-3.5 text-[12.5px] no-underline"
                      >
                        <span>Open</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>

                      <button
                        type="button"
                        disabled={isToggling}
                        onClick={() => void handleToggleActive(link)}
                        title={link.active ? "Deactivate link" : "Activate link"}
                        className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-full border border-[#E8EAEC] bg-white px-3 text-[12px] font-semibold text-[#535862] transition-colors hover:bg-[#F9FAFB] hover:text-[#0A0D12] disabled:opacity-50"
                      >
                        {isToggling ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : link.active ? (
                          <PauseCircle className="h-3.5 w-3.5" />
                        ) : (
                          <PlayCircle className="h-3.5 w-3.5 text-[#0E9F6E]" />
                        )}
                        <span>{link.active ? "Pause" : "Activate"}</span>
                      </button>

                      {!isPrimaryStorefront ? (
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => void handleDeleteLink(link)}
                          aria-label={`Delete ${link.title}`}
                          title="Delete payment link"
                          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#E8EAEC] bg-white text-[#6B7280] transition-colors hover:border-[#FED7AA] hover:bg-[#FFF2EB] hover:text-[#9A3412] disabled:opacity-50"
                        >
                          {isDeleting ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </section>

      <SharePaymentLinkModal
        link={shareModalLink}
        shopName={shop.shopName}
        branding={branding}
        open={Boolean(shareModalLink)}
        onClose={() => setShareModalLink(null)}
      />
    </div>
  );
}
