"use client";

import { useEffect, useState } from "react";
import {
  ECONOMICS_PRESETS,
  MAX_CUSTOM_ORDER_MICRO_USDC,
  MENU_ITEM_ICONS,
  MIN_CUSTOM_ORDER_MICRO_USDC,
  type EconomicsPresetId,
  type MenuItemIcon,
  type MenuItemInputDTO,
  type MerchantDashboardResponse,
} from "@tapmaybe/shared";
import {
  AlertCircle,
  Check,
  ExternalLink,
  Loader2,
  Plus,
  Sparkles,
  Store,
  Trash2,
  X,
} from "lucide-react";
import { isApiClientError, updateMerchantConfig } from "@/lib/api";
import { MenuIconBadge } from "@/components/pos/MenuIconBadge";
import { slugifyMenuName } from "./merchantHelpers";

export interface RewardsCatalogTabProps {
  dashboard: MerchantDashboardResponse;
  onDashboardUpdated: (nextDashboard: MerchantDashboardResponse) => void;
  onMerchantDataChanged?: () => void;
}

const PROMO_RATE_OPTIONS = [
  { label: "2%", bps: 200 },
  { label: "4%", bps: 400 },
  { label: "6%", bps: 600 },
  { label: "8%", bps: 800 },
] as const;

const CAMPAIGN_CARDS: readonly {
  id: EconomicsPresetId;
  title: string;
  badge: string;
  oddsLine: string;
  subtitle: string;
}[] = [
  {
    id: "demo",
    title: "Launch / Demo Campaign",
    badge: "High Frequency",
    oddsLine: "35% Free Order · 35% Stock Bonus (NVDA / NET) · 30% Standard",
    subtitle: "Ideal for live demos & launch promotions",
  },
  {
    id: "cafe",
    title: "Sustainable Cafe Campaign",
    badge: "Retail Margins",
    oddsLine: "2% Free Order · 8% Stock Bonus (NVDA / NET) · 90% Standard",
    subtitle: "Self-funding long-term retail margins",
  },
] as const;

export function RewardsCatalogTab({
  dashboard,
  onDashboardUpdated,
  onMerchantDataChanged,
}: RewardsCatalogTabProps) {
  const { shop, economics } = dashboard;

  // Store Profile form state
  const [shopNameDraft, setShopNameDraft] = useState(shop.shopName);
  const [taglineDraft, setTaglineDraft] = useState(shop.tagline);
  const [isSavingStore, setIsSavingStore] = useState(false);
  const [storeSavedNotice, setStoreSavedNotice] = useState(false);
  const [storeError, setStoreError] = useState<string | null>(null);

  // Add Menu Item form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newSubtitle, setNewSubtitle] = useState("");
  const [newPrice, setNewPrice] = useState("5.50");
  const [newIcon, setNewIcon] = useState<MenuItemIcon>("espresso");
  const [isSavingMenu, setIsSavingMenu] = useState(false);
  const [removingSlug, setRemovingSlug] = useState<string | null>(null);
  const [menuError, setMenuError] = useState<string | null>(null);

  // Campaign Rules state
  const [selectedPreset, setSelectedPreset] = useState<EconomicsPresetId>(
    economics.preset === "cafe" ? "cafe" : "demo",
  );
  const [selectedPromoBps, setSelectedPromoBps] = useState<number>(
    economics.promoBps,
  );
  const [isPublishingRules, setIsPublishingRules] = useState(false);
  const [rulesError, setRulesError] = useState<string | null>(null);
  const [publishedProof, setPublishedProof] = useState<{
    txSignature?: string;
    explorerUrl?: string;
  } | null>(
    economics.lastUpdateExplorerUrl
      ? {
          txSignature: economics.lastUpdateTx,
          explorerUrl: economics.lastUpdateExplorerUrl,
        }
      : null,
  );

  // Keep draft synced if dashboard shop updates externally
  useEffect(() => {
    setShopNameDraft(shop.shopName);
    setTaglineDraft(shop.tagline);
  }, [shop.shopName, shop.tagline]);

  const hasStoreChanges =
    shopNameDraft.trim() !== shop.shopName ||
    taglineDraft.trim() !== shop.tagline;

  const handleSaveStoreInfo = async () => {
    if (isSavingStore) return;
    const trimmedName = shopNameDraft.trim();
    if (!trimmedName) {
      setStoreError("Store name cannot be empty.");
      return;
    }

    setIsSavingStore(true);
    setStoreError(null);
    setStoreSavedNotice(false);

    try {
      const res = await updateMerchantConfig({
        shopName: trimmedName,
        tagline: taglineDraft.trim() || undefined,
      });
      onDashboardUpdated(res.dashboard);
      onMerchantDataChanged?.();
      setStoreSavedNotice(true);
      setTimeout(() => setStoreSavedNotice(false), 2600);
    } catch (err) {
      setStoreError(
        isApiClientError(err)
          ? err.message
          : "Unable to save store info. Please retry.",
      );
    } finally {
      setIsSavingStore(false);
    }
  };

  const handleAddMenuItem = async () => {
    if (isSavingMenu) return;
    setMenuError(null);

    const trimmedName = newName.trim();
    if (!trimmedName) {
      setMenuError("Enter a menu item name.");
      return;
    }

    const parsedPrice = Number(newPrice);
    if (!Number.isFinite(parsedPrice)) {
      setMenuError("Enter a valid dollar price.");
      return;
    }

    const priceMicroUsdc = Math.round(parsedPrice * 1_000_000);
    if (
      priceMicroUsdc < MIN_CUSTOM_ORDER_MICRO_USDC ||
      priceMicroUsdc > MAX_CUSTOM_ORDER_MICRO_USDC
    ) {
      setMenuError("Item price must be between $0.50 and $250.00.");
      return;
    }

    if (shop.menu.length >= 12) {
      setMenuError("Catalog supports up to 12 menu items.");
      return;
    }

    const existingSlugs = new Set(shop.menu.map((item) => item.slug));
    const nextId =
      shop.menu.reduce((max, item) => Math.max(max, item.id), 0) + 1;

    const nextMenu: MenuItemInputDTO[] = [
      ...shop.menu.map((item) => ({
        id: item.id,
        slug: item.slug,
        name: item.name,
        subtitle: item.subtitle,
        priceMicroUsdc: item.priceMicroUsdc,
        icon: item.icon,
        isDefault: item.isDefault,
      })),
      {
        id: nextId,
        slug: slugifyMenuName(trimmedName, existingSlugs),
        name: trimmedName,
        subtitle: newSubtitle.trim() || "Signature house menu item",
        priceMicroUsdc,
        icon: newIcon,
        isDefault: false,
      },
    ];

    setIsSavingMenu(true);
    try {
      const res = await updateMerchantConfig({ menu: nextMenu });
      onDashboardUpdated(res.dashboard);
      onMerchantDataChanged?.();
      setNewName("");
      setNewSubtitle("");
      setNewPrice("5.50");
      setShowAddForm(false);
    } catch (err) {
      setMenuError(
        isApiClientError(err)
          ? err.message
          : "Unable to add menu item. Please retry.",
      );
    } finally {
      setIsSavingMenu(false);
    }
  };

  const handleDeleteMenuItem = async (slugToDelete: string) => {
    if (isSavingMenu || shop.menu.length <= 1) return;
    setMenuError(null);
    setRemovingSlug(slugToDelete);
    setIsSavingMenu(true);

    const remaining: MenuItemInputDTO[] = shop.menu
      .filter((item) => item.slug !== slugToDelete)
      .map((item, idx) => ({
        id: item.id,
        slug: item.slug,
        name: item.name,
        subtitle: item.subtitle,
        priceMicroUsdc: item.priceMicroUsdc,
        icon: item.icon,
        isDefault: idx === 0 ? true : Boolean(item.isDefault),
      }));

    try {
      const res = await updateMerchantConfig({ menu: remaining });
      onDashboardUpdated(res.dashboard);
      onMerchantDataChanged?.();
    } catch (err) {
      setMenuError(
        isApiClientError(err)
          ? err.message
          : "Unable to remove menu item. Please retry.",
      );
    } finally {
      setIsSavingMenu(false);
      setRemovingSlug(null);
    }
  };

  const handlePublishRules = async () => {
    if (isPublishingRules) return;
    setIsPublishingRules(true);
    setRulesError(null);

    const presetDef = ECONOMICS_PRESETS[selectedPreset];
    const isExactPreset = selectedPromoBps === presetDef.promoBps;

    try {
      const res = await updateMerchantConfig({
        preset: isExactPreset ? selectedPreset : "custom",
        promoBps: selectedPromoBps,
        freeThreshold: presetDef.freeThreshold,
        stockThreshold: presetDef.stockThreshold,
      });
      onDashboardUpdated(res.dashboard);
      onMerchantDataChanged?.();
      setPublishedProof({
        txSignature: res.onChainTx ?? res.dashboard.economics.lastUpdateTx,
        explorerUrl:
          res.explorerUrl ?? res.dashboard.economics.lastUpdateExplorerUrl,
      });
    } catch (err) {
      setRulesError(
        isApiClientError(err)
          ? err.message
          : "Unable to publish campaign rules on-chain. Please retry.",
      );
    } finally {
      setIsPublishingRules(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1
          className="text-[28px] leading-tight font-medium tracking-[-0.02em] text-[#0A0D12]"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Rewards &amp; Catalog
        </h1>
        <p className="mt-1 text-[14px] font-medium text-[#535862]">
          Configure your storefront profile, POS menu catalog, and live on-chain
          customer reward odds.
        </p>
      </div>

      {/* Two-Column Layout */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* =================================================================
            LEFT CARD (7 cols): STORE PROFILE & MENU CATALOG
           ================================================================= */}
        <section
          aria-label="Store Profile and Menu Catalog"
          className="rounded-[32px] border border-[#E8EAEC] bg-white p-6 lg:col-span-7"
        >
          {/* Store Profile */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-[#F0F8FF] text-[#0069E0]">
              <Store className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                className="text-[19px] font-medium tracking-[-0.02em] text-[#0A0D12]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Store Profile
              </h2>
              <p className="text-[12.5px] font-medium text-[#6B7280]">
                Shown on customer QR bills and digital receipts.
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="store-name-input"
                className="block text-[12px] font-semibold text-[#535862]"
              >
                Shop Name
              </label>
              <input
                id="store-name-input"
                type="text"
                maxLength={48}
                value={shopNameDraft}
                onChange={(event) => {
                  setShopNameDraft(event.target.value);
                  setStoreError(null);
                }}
                className="mt-1.5 h-11 w-full rounded-[14px] border border-[#E8EAEC] bg-[#F9FAFB] px-3.5 text-[14px] font-medium text-[#0A0D12] focus:border-[#0099FF] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="store-tagline-input"
                className="block text-[12px] font-semibold text-[#535862]"
              >
                Tagline
              </label>
              <input
                id="store-tagline-input"
                type="text"
                maxLength={80}
                value={taglineDraft}
                onChange={(event) => {
                  setTaglineDraft(event.target.value);
                  setStoreError(null);
                }}
                className="mt-1.5 h-11 w-full rounded-[14px] border border-[#E8EAEC] bg-[#F9FAFB] px-3.5 text-[14px] font-medium text-[#0A0D12] focus:border-[#0099FF] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="min-h-[20px]">
              {storeSavedNotice ? (
                <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#065F46]">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Store info saved
                </span>
              ) : storeError ? (
                <span className="text-[12.5px] font-medium text-[#9A3412]">
                  {storeError}
                </span>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => void handleSaveStoreInfo()}
              disabled={
                isSavingStore || !hasStoreChanges || !shopNameDraft.trim()
              }
              className="genie-btn-secondary h-10 px-4 text-[13px]"
            >
              {isSavingStore ? (
                <>
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                  <span>Saving...</span>
                </>
              ) : (
                <span>Save Store Info</span>
              )}
            </button>
          </div>

          <hr className="my-6 border-t border-[#EEF0F1]" />

          {/* Menu Catalog Manager */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2
                className="text-[19px] font-medium tracking-[-0.02em] text-[#0A0D12]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Menu Catalog
              </h2>
              <p className="text-[12.5px] font-medium text-[#6B7280]">
                {shop.menu.length} of 12 items synced live to POS Terminal &amp;
                Customer Pay.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowAddForm((prev) => !prev);
                setMenuError(null);
              }}
              className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] ${
                showAddForm
                  ? "bg-[#F6F7F8] text-[#535862] hover:bg-[#EEF0F1]"
                  : "bg-[#181D27] text-white hover:bg-[#0A0D12]"
              }`}
            >
              {showAddForm ? (
                <>
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Close Form</span>
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Menu Item</span>
                </>
              )}
            </button>
          </div>

          {/* Inline Add Menu Item Form */}
          {showAddForm ? (
            <div className="mt-4 space-y-3.5 rounded-[22px] border border-[#E8EAEC] bg-[#F9FAFB] p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="new-item-name"
                    className="block text-[12px] font-semibold text-[#535862]"
                  >
                    Item Name
                  </label>
                  <input
                    id="new-item-name"
                    type="text"
                    maxLength={40}
                    value={newName}
                    onChange={(event) => {
                      setNewName(event.target.value);
                      setMenuError(null);
                    }}
                    placeholder="e.g., Cold Brew Tonic"
                    className="mt-1 h-10 w-full rounded-[12px] border border-[#E8EAEC] bg-white px-3 text-[13.5px] font-medium text-[#0A0D12] placeholder:text-[#93979F] focus:border-[#0099FF] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="new-item-price"
                    className="block text-[12px] font-semibold text-[#535862]"
                  >
                    Price ($)
                  </label>
                  <input
                    id="new-item-price"
                    type="number"
                    step="0.25"
                    min="0.50"
                    max="250"
                    value={newPrice}
                    onChange={(event) => {
                      setNewPrice(event.target.value);
                      setMenuError(null);
                    }}
                    className="mt-1 h-10 w-full rounded-[12px] border border-[#E8EAEC] bg-white px-3 text-[13.5px] font-medium text-[#0A0D12] tabular-nums focus:border-[#0099FF] focus:outline-none"
                    style={{ fontFamily: "var(--font-mono)" }}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="new-item-subtitle"
                  className="block text-[12px] font-semibold text-[#535862]"
                >
                  Subtitle
                </label>
                <input
                  id="new-item-subtitle"
                  type="text"
                  maxLength={64}
                  value={newSubtitle}
                  onChange={(event) => setNewSubtitle(event.target.value)}
                  placeholder="e.g., Single-origin espresso over citrus tonic"
                  className="mt-1 h-10 w-full rounded-[12px] border border-[#E8EAEC] bg-white px-3 text-[13.5px] font-medium text-[#0A0D12] placeholder:text-[#93979F] focus:border-[#0099FF] focus:outline-none"
                />
              </div>

              <div>
                <p className="text-[12px] font-semibold text-[#535862]">
                  Tile Icon
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  {MENU_ITEM_ICONS.map((icon) => {
                    const isSelected = newIcon === icon;
                    return (
                      <button
                        key={icon}
                        type="button"
                        onClick={() => setNewIcon(icon)}
                        aria-label={`Select ${icon} icon`}
                        aria-pressed={isSelected}
                        className={`cursor-pointer rounded-[14px] p-1 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] ${
                          isSelected
                            ? "bg-white ring-2 ring-[#0099FF]"
                            : "opacity-75 hover:opacity-100"
                        }`}
                      >
                        <MenuIconBadge icon={icon} size="sm" />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="genie-btn-secondary h-10 px-4 text-[13px]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isSavingMenu}
                  onClick={() => void handleAddMenuItem()}
                  className="genie-btn-obsidian h-10 px-5 text-[13px]"
                >
                  {isSavingMenu ? (
                    <>
                      <Loader2
                        className="h-3.5 w-3.5 animate-spin"
                        aria-hidden="true"
                      />
                      <span>Adding...</span>
                    </>
                  ) : (
                    <>
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add Item</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : null}

          {menuError ? (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-[14px] bg-[#FFF2EB] px-3.5 py-2.5 text-[12.5px] font-medium text-[#9A3412]"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{menuError}</span>
            </div>
          ) : null}

          {/* Menu Item Rows */}
          <div className="mt-4 space-y-2.5">
            {shop.menu.map((item) => (
              <div
                key={item.slug}
                className="flex items-center justify-between gap-3 rounded-[18px] bg-[#F9FAFB] px-4 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <MenuIconBadge icon={item.icon} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-[#0A0D12]">
                      {item.name}
                    </p>
                    <p className="truncate text-[12px] font-medium text-[#6B7280]">
                      {item.subtitle}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  <span
                    className="text-[14px] font-semibold text-[#0A0D12] tabular-nums"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {item.priceFormatted}
                  </span>

                  <button
                    type="button"
                    disabled={isSavingMenu || shop.menu.length <= 1}
                    onClick={() => void handleDeleteMenuItem(item.slug)}
                    aria-label={`Delete ${item.name}`}
                    title={
                      shop.menu.length <= 1
                        ? "Keep at least one item in your menu"
                        : `Remove ${item.name}`
                    }
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white text-[#6B7280] transition-colors hover:bg-[#FFF2EB] hover:text-[#9A3412] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {removingSlug === item.slug ? (
                      <Loader2
                        className="h-3.5 w-3.5 animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* =================================================================
            RIGHT CARD (5 cols): REWARD CAMPAIGN RULES (LIVE ON-CHAIN)
           ================================================================= */}
        <section
          aria-label="Reward Campaign Rules"
          className="overflow-hidden rounded-[32px] border border-[#E8EAEC] bg-white lg:col-span-5"
        >
          {/* Lilac Header Summary */}
          <div className="bg-[#F1E6FF] px-6 py-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-[#5B21B6]">
                Reward Campaign Rules
              </span>
              <span className="rounded-full bg-white px-3 py-0.5 text-[11.5px] font-semibold text-[#5B21B6]">
                Live On-Chain
              </span>
            </div>

            {/* Active Odds Proportion Bar */}
            <div className="mt-3.5 flex h-2.5 w-full overflow-hidden rounded-full bg-white p-0.5">
              <div
                className="h-full rounded-l-full bg-[#10B981] transition-all duration-300"
                style={{ width: `${economics.freeOddsPct}%` }}
              />
              <div
                className="h-full bg-[#8052FF] transition-all duration-300"
                style={{ width: `${economics.stockOddsPct}%` }}
              />
              <div
                className="h-full rounded-r-full bg-[#0099FF] transition-all duration-300"
                style={{ width: `${economics.normalOddsPct}%` }}
              />
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold text-[#0A0D12] tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                {economics.freeOddsPct}% Free
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#8052FF]" />
                {economics.stockOddsPct}% Stock
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#0099FF]" />
                {economics.normalOddsPct}% Standard
              </span>
            </div>
          </div>

          {/* Campaign Picker & Promo Contribution Rate */}
          <div className="space-y-5 p-6">
            <div className="space-y-3">
              {CAMPAIGN_CARDS.map((card) => {
                const isSelected = selectedPreset === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => {
                      setSelectedPreset(card.id);
                      setRulesError(null);
                    }}
                    aria-pressed={isSelected}
                    className={`w-full cursor-pointer rounded-[22px] p-4 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] ${
                      isSelected
                        ? "bg-[#F9F5FF] ring-2 ring-[#8052FF]"
                        : "border border-[#E8EAEC] bg-white hover:border-[#D4B8FF]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14.5px] font-semibold text-[#0A0D12]">
                        {card.title}
                      </span>
                      {isSelected ? (
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#8052FF] text-white">
                          <Check className="h-3 w-3" aria-hidden="true" />
                        </span>
                      ) : (
                        <span className="rounded-full bg-[#F6F7F8] px-2.5 py-0.5 text-[11px] font-semibold text-[#6B7280]">
                          {card.badge}
                        </span>
                      )}
                    </div>

                    <p className="mt-1.5 text-[12.5px] font-semibold text-[#5B21B6]">
                      {card.oddsLine}
                    </p>
                    <p className="mt-1 text-[12px] font-medium text-[#6B7280]">
                      {card.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Promo Pool Contribution Rate */}
            <div>
              <p className="text-[13px] font-semibold text-[#0A0D12]">
                Promo Pool Contribution Rate
              </p>
              <p className="mt-0.5 text-[12px] font-medium text-[#6B7280]">
                Share of each regular sale auto-routed to your Reward Pool.
              </p>

              <div className="mt-2.5 grid grid-cols-4 gap-2">
                {PROMO_RATE_OPTIONS.map((opt) => {
                  const isActive = selectedPromoBps === opt.bps;
                  return (
                    <button
                      key={opt.bps}
                      type="button"
                      onClick={() => {
                        setSelectedPromoBps(opt.bps);
                        setRulesError(null);
                      }}
                      className={`h-10 cursor-pointer rounded-[14px] text-[13.5px] font-semibold tabular-nums transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] ${
                        isActive
                          ? "bg-[#5B21B6] text-white"
                          : "border border-[#E8EAEC] bg-[#F9FAFB] text-[#535862] hover:bg-[#F1E6FF] hover:text-[#5B21B6]"
                      }`}
                      style={{ fontFamily: "var(--font-mono)" }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Blitz v11 Transparency Note */}
            <p className="rounded-[16px] bg-[#F9FAFB] px-3.5 py-2.5 text-[12px] font-medium text-[#535862]">
              Stock bonuses credit $0.50 fractional{" "}
              <strong className="font-semibold text-[#0A0D12]">
                NVIDIA Corp. (NVDAx)
              </strong>{" "}
              or{" "}
              <strong className="font-semibold text-[#0A0D12]">
                Cloudflare, Inc. (NETx)
              </strong>{" "}
              via zero-rent Magic ATA.
            </p>

            {rulesError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[14px] bg-[#FFF2EB] px-3.5 py-2.5 text-[12.5px] font-medium text-[#9A3412]"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{rulesError}</span>
              </div>
            ) : null}

            {/* Publish CTA */}
            <button
              type="button"
              disabled={isPublishingRules}
              onClick={() => void handlePublishRules()}
              className="genie-btn-obsidian h-12 w-full"
            >
              {isPublishingRules ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  <span>Publishing to Solana Devnet...</span>
                </>
              ) : (
                <>
                  <Sparkles
                    className="h-4 w-4 text-[#BB80FF]"
                    aria-hidden="true"
                  />
                  <span>Publish Rules On-Chain</span>
                </>
              )}
            </button>

            {publishedProof?.explorerUrl ? (
              <div className="rounded-[18px] bg-[#D3F6E3] p-3.5 text-[12.5px] text-[#065F46]">
                <p className="flex items-center gap-1.5 font-semibold">
                  <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Active on Solana Devnet &amp; Intel TDX PER</span>
                </p>
                <a
                  href={publishedProof.explorerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="genie-link-underline mt-1.5 inline-flex font-semibold text-[#065F46]"
                >
                  <span>Verify Config TX on Explorer</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  );
}
