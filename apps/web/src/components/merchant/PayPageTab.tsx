"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  DEFAULT_STOREFRONT_BRANDING,
  STOREFRONT_ICON_IDS,
  STOREFRONT_THEME_IDS,
  STOREFRONT_THEMES,
  VRF_ODDS,
  formatMicroUsd,
  getStorefrontTheme,
  type MerchantDashboardResponse,
  type StorefrontIconId,
  type StorefrontThemeId,
} from "@tapmaybe/shared";
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  QrCode,
  RotateCcw,
  Sparkles,
  Volume2,
  Wallet,
} from "lucide-react";
import { isApiClientError, updateMerchantConfig } from "@/lib/api";
import {
  STOREFRONT_ICON_META,
  StorefrontIconBadge,
} from "@/components/pos/StorefrontIconBadge";
import { MenuIconBadge } from "@/components/pos/MenuIconBadge";
import { StockLogoIcon } from "@/components/pos/StockLogoBadge";

export interface PayPageTabProps {
  dashboard: MerchantDashboardResponse;
  onDashboardUpdated: (nextDashboard: MerchantDashboardResponse) => void;
  onMerchantDataChanged?: () => void;
}

function sanitizeSlugDraft(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+/, "")
    .slice(0, 40);
}

export function PayPageTab({
  dashboard,
  onDashboardUpdated,
  onMerchantDataChanged,
}: PayPageTabProps) {
  const { shop, economics, rewardPool } = dashboard;
  const savedBranding = shop.branding ?? DEFAULT_STOREFRONT_BRANDING;

  const [origin, setOrigin] = useState("");
  const [copiedHeroLink, setCopiedHeroLink] = useState(false);
  const [copiedQrLink, setCopiedQrLink] = useState(false);

  // Editable branding drafts
  const [shopNameDraft, setShopNameDraft] = useState(shop.shopName);
  const [taglineDraft, setTaglineDraft] = useState(shop.tagline);
  const [slugDraft, setSlugDraft] = useState(savedBranding.slug);
  const [welcomeNoteDraft, setWelcomeNoteDraft] = useState(
    savedBranding.welcomeNote,
  );
  const [accentThemeDraft, setAccentThemeDraft] = useState<StorefrontThemeId>(
    savedBranding.accentTheme,
  );
  const [iconDraft, setIconDraft] = useState<StorefrontIconId>(
    savedBranding.icon,
  );
  const [showRewardTeaserDraft, setShowRewardTeaserDraft] = useState<boolean>(
    savedBranding.showRewardTeaser,
  );

  const [isSaving, setIsSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  // Re-sync drafts whenever persisted shop profile updates externally
  useEffect(() => {
    const nextBranding = shop.branding ?? DEFAULT_STOREFRONT_BRANDING;
    setShopNameDraft(shop.shopName);
    setTaglineDraft(shop.tagline);
    setSlugDraft(nextBranding.slug);
    setWelcomeNoteDraft(nextBranding.welcomeNote);
    setAccentThemeDraft(nextBranding.accentTheme);
    setIconDraft(nextBranding.icon);
    setShowRewardTeaserDraft(nextBranding.showRewardTeaser);
  }, [shop]);

  const savedSlug = savedBranding.slug || DEFAULT_STOREFRONT_BRANDING.slug;
  const livePayPath = `/s/${savedSlug}`;
  const livePayUrl = origin ? `${origin}${livePayPath}` : livePayPath;

  const normalizedSlugDraft = sanitizeSlugDraft(slugDraft).replace(/-+$/, "");
  const isSlugValid = normalizedSlugDraft.length >= 2;

  const hasChanges =
    shopNameDraft.trim() !== shop.shopName ||
    taglineDraft.trim() !== shop.tagline ||
    normalizedSlugDraft !== savedBranding.slug ||
    welcomeNoteDraft.trim() !== savedBranding.welcomeNote ||
    accentThemeDraft !== savedBranding.accentTheme ||
    iconDraft !== savedBranding.icon ||
    showRewardTeaserDraft !== savedBranding.showRewardTeaser;

  const draftTheme = getStorefrontTheme(accentThemeDraft);
  const savedTheme = getStorefrontTheme(savedBranding.accentTheme);
  const previewItems = shop.menu.slice(0, 2);
  const primaryItem = previewItems[0] ?? shop.menu[0];

  const freePct = economics.freeOddsPct ?? VRF_ODDS.freePct;
  const stockPct = economics.stockOddsPct ?? VRF_ODDS.stockPct;
  const poolFormatted = formatMicroUsd(rewardPool.balanceUsdcMicro);

  const copyUrlToClipboard = async (
    target: "hero" | "qr",
    url: string,
  ): Promise<void> => {
    try {
      await navigator.clipboard.writeText(url);
      if (target === "hero") {
        setCopiedHeroLink(true);
        setTimeout(() => setCopiedHeroLink(false), 1800);
      } else {
        setCopiedQrLink(true);
        setTimeout(() => setCopiedQrLink(false), 1800);
      }
    } catch {
      // Clipboard API unavailable in restricted context
    }
  };

  const handleResetDrafts = () => {
    setShopNameDraft(shop.shopName);
    setTaglineDraft(shop.tagline);
    setSlugDraft(savedBranding.slug);
    setWelcomeNoteDraft(savedBranding.welcomeNote);
    setAccentThemeDraft(savedBranding.accentTheme);
    setIconDraft(savedBranding.icon);
    setShowRewardTeaserDraft(savedBranding.showRewardTeaser);
    setSaveError(null);
    setSaveNotice(null);
  };

  const handlePublish = async () => {
    if (isSaving) return;
    setSaveError(null);
    setSaveNotice(null);

    const trimmedName = shopNameDraft.trim();
    const trimmedTagline = taglineDraft.trim();
    const trimmedWelcome = welcomeNoteDraft.trim();

    if (trimmedName.length < 2) {
      setSaveError("Shop name must be at least 2 characters.");
      return;
    }
    if (!isSlugValid) {
      setSaveError(
        "Pay link slug must be at least 2 lowercase letters or numbers.",
      );
      return;
    }

    setIsSaving(true);
    try {
      const res = await updateMerchantConfig({
        shopName: trimmedName,
        tagline: trimmedTagline || shop.tagline,
        branding: {
          slug: normalizedSlugDraft,
          accentTheme: accentThemeDraft,
          icon: iconDraft,
          welcomeNote: trimmedWelcome || DEFAULT_STOREFRONT_BRANDING.welcomeNote,
          showRewardTeaser: showRewardTeaserDraft,
        },
      });
      onDashboardUpdated(res.dashboard);
      onMerchantDataChanged?.();
      setSaveNotice("Pay Page published live");
      setTimeout(() => setSaveNotice(null), 2800);
    } catch (err) {
      setSaveError(
        isApiClientError(err)
          ? err.message
          : "Could not publish Pay Page changes. Please retry.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* ===================================================================
          TOP HEADER
         =================================================================== */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1
              className="text-[28px] leading-tight font-medium tracking-[-0.02em] text-[#0A0D12]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Pay Page &amp; Link
            </h1>
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold"
              style={{
                backgroundColor: savedTheme.softBg,
                color: savedTheme.badgeText,
              }}
            >
              <span className="h-2 w-2 rounded-full bg-[#10B981]" />
              <span>Live Storefront</span>
            </span>
          </div>
          <p className="mt-1 text-[14px] font-medium text-[#535862]">
            Share your permanent customer pay link and customize your checkout
            branding.
          </p>
        </div>

        <a
          href={livePayPath}
          target="_blank"
          rel="noopener noreferrer"
          className="genie-btn-obsidian h-10 shrink-0 self-start px-4 text-[13.5px] no-underline sm:self-auto"
        >
          <span>Open Live Page</span>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>

      {/* ===================================================================
          HERO COPYABLE STOREFRONT LINK BAR (STRIPE PAYMENT LINKS STYLE)
         =================================================================== */}
      <section
        aria-label="Shareable Customer Pay Link"
        className="rounded-[28px] border border-[#E8EAEC] bg-white p-5 sm:p-6"
        style={{
          boxShadow: "0 12px 30px -14px rgba(4, 69, 144, 0.08)",
        }}
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <StorefrontIconBadge
              icon={savedBranding.icon}
              themeId={savedBranding.accentTheme}
              size="md"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[15.5px] font-semibold text-[#0A0D12]">
                  Permanent Customer Pay Link
                </h2>
                <span className="rounded-full bg-[#D3F6E3] px-2.5 py-0.5 text-[11px] font-semibold text-[#065F46]">
                  Active · Wallet Identity
                </span>
              </div>
              <p className="mt-0.5 text-[13px] font-medium text-[#535862]">
                Customers connect their Solana wallet as their identity to top
                up USDC, tap to pay privately, and collect NVIDIA &amp;
                Cloudflare stock rewards.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center lg:shrink-0">
            <div
              className="flex min-w-0 items-center gap-2 rounded-full border border-[#E8EAEC] bg-[#F9FAFB] px-4 py-2.5 text-[13px] font-medium text-[#0A0D12]"
              style={{ fontFamily: "var(--font-mono)" }}
            >
              <Link2
                className="h-3.5 w-3.5 shrink-0 text-[#6B7280]"
                aria-hidden="true"
              />
              <span className="truncate">{livePayUrl}</span>
            </div>

            <button
              type="button"
              onClick={() => void copyUrlToClipboard("hero", livePayUrl)}
              className="genie-btn-secondary h-10 shrink-0 px-4 text-[13px]"
            >
              {copiedHeroLink ? (
                <>
                  <Check
                    className="h-3.5 w-3.5 text-[#0E9F6E]"
                    aria-hidden="true"
                  />
                  <span className="text-[#065F46]">Copied Link</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Pay Link</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* ===================================================================
          2-COLUMN STUDIO: LEFT BRANDING EDITOR (7) · RIGHT LIVE PREVIEW + QR (5)
         =================================================================== */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* LEFT COLUMN: Thin Branding Controls */}
        <section
          aria-label="Pay Page Branding Editor"
          className="space-y-6 rounded-[32px] border border-[#E8EAEC] bg-white p-5 sm:p-6 lg:col-span-7"
          style={{
            boxShadow: "0 12px 30px -14px rgba(4, 69, 144, 0.06)",
          }}
        >
          {/* Identity Inputs */}
          <div>
            <h2
              className="text-[19px] font-medium tracking-[-0.02em] text-[#0A0D12]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Storefront Identity
            </h2>
            <p className="mt-0.5 text-[13px] font-medium text-[#6B7280]">
              Displayed on both your permanent storefront link and per-bill QR
              checkout pages.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="paypage-shop-name"
                  className="mb-1.5 block text-[12.5px] font-semibold text-[#0A0D12]"
                >
                  Shop Name
                </label>
                <input
                  id="paypage-shop-name"
                  type="text"
                  maxLength={48}
                  value={shopNameDraft}
                  onChange={(e) => setShopNameDraft(e.target.value)}
                  placeholder="TapMaybe Cafe"
                  className="h-11 w-full rounded-[14px] border border-[#E8EAEC] bg-[#F9FAFB] px-3.5 text-[14px] font-medium text-[#0A0D12] placeholder:text-[#93979F] focus:border-[#0099FF] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="paypage-slug"
                  className="mb-1.5 block text-[12.5px] font-semibold text-[#0A0D12]"
                >
                  Storefront Link Slug
                </label>
                <div className="flex h-11 items-center overflow-hidden rounded-[14px] border border-[#E8EAEC] bg-[#F9FAFB] focus-within:border-[#0099FF] focus-within:bg-white">
                  <span
                    className="shrink-0 border-r border-[#E8EAEC] bg-[#F3F4F6] px-3 py-2.5 text-[12.5px] font-semibold text-[#6B7280]"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    /s/
                  </span>
                  <input
                    id="paypage-slug"
                    type="text"
                    maxLength={40}
                    value={slugDraft}
                    onChange={(e) =>
                      setSlugDraft(sanitizeSlugDraft(e.target.value))
                    }
                    placeholder="tapmaybe-cafe"
                    className="h-full w-full min-w-0 bg-transparent px-3 text-[13.5px] font-medium text-[#0A0D12] placeholder:text-[#93979F] focus:outline-none"
                    style={{ fontFamily: "var(--font-mono)" }}
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="paypage-tagline"
                  className="mb-1.5 block text-[12.5px] font-semibold text-[#0A0D12]"
                >
                  Short Tagline
                </label>
                <input
                  id="paypage-tagline"
                  type="text"
                  maxLength={80}
                  value={taglineDraft}
                  onChange={(e) => setTaglineDraft(e.target.value)}
                  placeholder="Specialty coffee · Instant on-chain rewards"
                  className="h-11 w-full rounded-[14px] border border-[#E8EAEC] bg-[#F9FAFB] px-3.5 text-[14px] font-medium text-[#0A0D12] placeholder:text-[#93979F] focus:border-[#0099FF] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="paypage-welcome-note"
                    className="text-[12.5px] font-semibold text-[#0A0D12]"
                  >
                    Checkout Welcome Note
                  </label>
                  <span
                    className="text-[11px] font-medium text-[#93979F] tabular-nums"
                    style={{ fontFamily: "var(--font-mono)" }}
                  >
                    {welcomeNoteDraft.length}/140
                  </span>
                </div>
                <textarea
                  id="paypage-welcome-note"
                  rows={2}
                  maxLength={140}
                  value={welcomeNoteDraft}
                  onChange={(e) => setWelcomeNoteDraft(e.target.value)}
                  placeholder="Welcome! Tap to pay and unlock instant on-chain rewards."
                  className="w-full resize-none rounded-[14px] border border-[#E8EAEC] bg-[#F9FAFB] px-3.5 py-2.5 text-[13.5px] leading-[1.45] font-medium text-[#0A0D12] placeholder:text-[#93979F] focus:border-[#0099FF] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </div>

          <hr className="border-[#F4F5F6]" />

          {/* 4 Curated Accent Themes */}
          <div>
            <h3 className="text-[15px] font-semibold text-[#0A0D12]">
              Accent Theme
            </h3>
            <p className="mt-0.5 text-[12.5px] font-medium text-[#6B7280]">
              Curated light-mode palettes calibrated for crisp typography and
              accessible contrast.
            </p>

            <div
              role="radiogroup"
              aria-label="Storefront accent theme"
              className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2"
            >
              {STOREFRONT_THEME_IDS.map((themeId) => {
                const palette = STOREFRONT_THEMES[themeId];
                const isSelected = accentThemeDraft === themeId;

                return (
                  <button
                    key={themeId}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setAccentThemeDraft(themeId)}
                    className={`flex cursor-pointer items-center gap-3 rounded-[20px] border p-3 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] ${
                      isSelected
                        ? "bg-white"
                        : "border-[#E8EAEC] bg-[#F9FAFB] hover:bg-white"
                    }`}
                    style={
                      isSelected
                        ? {
                            borderColor: palette.accentColor,
                            boxShadow: `0 0 0 1px ${palette.accentColor}, 0 8px 18px -8px rgba(10, 13, 18, 0.14)`,
                          }
                        : undefined
                    }
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] text-white"
                      style={{
                        background: palette.cardGradient,
                        border: `1px solid ${palette.cardBorder}`,
                        boxShadow: `inset 0 1.5px 1px 0 ${palette.cardSheen}`,
                      }}
                    >
                      {isSelected ? <Check className="h-4 w-4" /> : null}
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-semibold text-[#0A0D12]">
                        {palette.label}
                      </p>
                      <p className="mt-0.5 truncate text-[11.5px] font-medium text-[#6B7280]">
                        {palette.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 6 Store Badge Icons */}
          <div>
            <h3 className="text-[15px] font-semibold text-[#0A0D12]">
              Store Badge Icon
            </h3>
            <div
              role="radiogroup"
              aria-label="Storefront badge icon"
              className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6"
            >
              {STOREFRONT_ICON_IDS.map((iconId) => {
                const isSelected = iconDraft === iconId;
                return (
                  <button
                    key={iconId}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setIconDraft(iconId)}
                    className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-[18px] border px-2 py-2.5 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] ${
                      isSelected
                        ? "bg-white"
                        : "border-[#E8EAEC] bg-[#F9FAFB] hover:bg-white"
                    }`}
                    style={
                      isSelected
                        ? {
                            borderColor: draftTheme.accentColor,
                            boxShadow: `0 0 0 1px ${draftTheme.accentColor}`,
                          }
                        : undefined
                    }
                  >
                    <StorefrontIconBadge
                      icon={iconId}
                      themeId={accentThemeDraft}
                      size="xs"
                      variant={isSelected ? "glossy" : "soft"}
                    />
                    <span className="text-[11.5px] font-semibold text-[#0A0D12]">
                      {STOREFRONT_ICON_META[iconId].label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <hr className="border-[#F4F5F6]" />

          {/* Reward Teaser Visibility Toggle */}
          <div className="flex items-center justify-between gap-4 rounded-[20px] bg-[#F9FAFB] px-4 py-3.5">
            <div className="min-w-0">
              <p className="text-[13.5px] font-semibold text-[#0A0D12]">
                Show live Reward Pool &amp; odds teaser
              </p>
              <p className="mt-0.5 text-[12px] font-medium text-[#6B7280]">
                Highlight your {freePct}% Free / {stockPct}% NVDA &amp; NET
                instant rewards card inside customer checkout.
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={showRewardTeaserDraft}
              aria-label="Show live Reward Pool and odds teaser"
              onClick={() => setShowRewardTeaserDraft((prev) => !prev)}
              className="relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
              style={{
                backgroundColor: showRewardTeaserDraft
                  ? draftTheme.swatchHex
                  : "#D1D5DB",
              }}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                  showRewardTeaserDraft ? "translate-x-6" : "translate-x-1"
                }`}
                style={{ boxShadow: "0 1px 3px rgba(10, 13, 18, 0.2)" }}
              />
            </button>
          </div>

          {/* Error / Notice feedback */}
          {saveError ? (
            <div className="flex items-start gap-2.5 rounded-[18px] bg-[#FFF2EB] px-4 py-3 text-[13px] font-medium text-[#9A3412]">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-[#F26110]"
                aria-hidden="true"
              />
              <span>{saveError}</span>
            </div>
          ) : null}

          {/* Publish Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2">
              {hasChanges ? (
                <button
                  type="button"
                  onClick={handleResetDrafts}
                  disabled={isSaving}
                  className="genie-btn-secondary h-10 px-4 text-[13px]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              ) : saveNotice ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#D3F6E3] px-3 py-1.5 text-[12.5px] font-semibold text-[#065F46]">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{saveNotice}</span>
                </span>
              ) : (
                <span className="text-[12.5px] font-medium text-[#6B7280]">
                  All storefront settings are live.
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handlePublish()}
              disabled={isSaving || !hasChanges || !isSlugValid}
              className="genie-btn-obsidian h-11 px-6 text-[14px] disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  <span>Publishing...</span>
                </>
              ) : (
                <span>Save &amp; Publish Pay Page</span>
              )}
            </button>
          </div>
        </section>

        {/* RIGHT COLUMN: Live Mini-Preview + Counter Stand QR */}
        <aside
          aria-label="Live Pay Page Preview and Counter QR"
          className="space-y-5 lg:sticky lg:top-6 lg:col-span-5"
        >
          {/* Live Interactive Mini-Preview Frame */}
          <div
            className="overflow-hidden rounded-[28px] border border-[#E8EAEC] bg-white"
            style={{
              boxShadow: "0 12px 30px -14px rgba(4, 69, 144, 0.08)",
            }}
          >
            {/* Browser Chrome Strip */}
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
                /s/{normalizedSlugDraft || savedSlug}
              </span>
              <span className="text-[10.5px] font-semibold text-[#6B7280]">
                Live Preview
              </span>
            </div>

            {/* Branded Mini Checkout Stage */}
            <div
              className="space-y-3 p-4 transition-colors duration-300"
              style={{ background: draftTheme.pageBackground }}
            >
              {/* Mini Customer Nav (Pure Consumer — Zero Merchant Portal Button) */}
              <div className="flex items-center justify-between gap-2 rounded-full border border-[#F4F5F6] bg-white px-3 py-2">
                <div className="flex min-w-0 items-center gap-2">
                  <StorefrontIconBadge
                    icon={iconDraft}
                    themeId={accentThemeDraft}
                    size="xs"
                  />
                  <span
                    className="truncate text-[13px] font-medium tracking-[-0.01em] text-[#0A0D12]"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {shopNameDraft.trim() || shop.shopName}
                  </span>
                </div>

                <div className="inline-flex items-center rounded-full bg-[#F6F7F8] p-0.5 text-[10.5px] font-semibold">
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[#0A0D12]">
                    Pay
                  </span>
                  <span className="px-2.5 py-0.5 text-[#6B7280]">Wallet</span>
                </div>

                <div className="flex items-center gap-1 text-[#535862]">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#F6F7F8]">
                    <Volume2 className="h-3 w-3" aria-hidden="true" />
                  </span>
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#E8EAEC] bg-white">
                    <Wallet className="h-3 w-3" aria-hidden="true" />
                  </span>
                </div>
              </div>

              {/* Mini Store Summary Card */}
              <div className="rounded-[22px] border border-[#F4F5F6] bg-white p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p
                      className="truncate text-[16px] font-medium tracking-[-0.02em] text-[#0A0D12]"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      {shopNameDraft.trim() || shop.shopName}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] font-medium text-[#6B7280]">
                      {taglineDraft.trim() || shop.tagline}
                    </p>
                  </div>
                  <span
                    className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                    style={{
                      backgroundColor: draftTheme.softBg,
                      color: draftTheme.badgeText,
                    }}
                  >
                    Instant Rewards
                  </span>
                </div>

                {welcomeNoteDraft.trim() ? (
                  <p
                    className="mt-2.5 rounded-[12px] px-2.5 py-2 text-[11px] leading-[1.4] font-medium text-[#535862]"
                    style={{
                      backgroundColor: draftTheme.softBg,
                      border: `1px solid ${draftTheme.softBorder}`,
                    }}
                  >
                    {welcomeNoteDraft.trim()}
                  </p>
                ) : null}

                {/* Mini Menu Preview */}
                <div className="mt-2.5 space-y-1.5">
                  {previewItems.map((item, idx) => (
                    <div
                      key={item.slug}
                      className="flex items-center justify-between gap-2 rounded-[14px] px-2.5 py-2"
                      style={
                        idx === 0
                          ? {
                              backgroundColor: draftTheme.softBg,
                              border: `1.5px solid ${draftTheme.accentColor}`,
                            }
                          : {
                              backgroundColor: "#F9FAFB",
                              border: "1.5px solid transparent",
                            }
                      }
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <MenuIconBadge icon={item.icon} size="sm" />
                        <span className="truncate text-[12px] font-semibold text-[#0A0D12]">
                          {item.name}
                        </span>
                      </div>
                      <span
                        className="shrink-0 text-[12px] font-semibold text-[#0A0D12] tabular-nums"
                        style={{ fontFamily: "var(--font-mono)" }}
                      >
                        {item.priceFormatted}
                      </span>
                    </div>
                  ))}
                </div>

                {showRewardTeaserDraft ? (
                  <div className="mt-2.5 flex items-center gap-2 rounded-[14px] border border-[#F1E6FF] bg-[#F9F5FF] px-2.5 py-2 text-[10.5px] font-medium text-[#0A0D12]">
                    <Sparkles
                      className="h-3.5 w-3.5 shrink-0 text-[#8052FF]"
                      aria-hidden="true"
                    />
                    <span className="truncate">
                      Win <strong className="text-[#065F46]">100% Free</strong>{" "}
                      or{" "}
                      <strong className="text-[#5B21B6]">NVDA / NET</strong> ·
                      Pool {poolFormatted}
                    </span>
                  </div>
                ) : null}
              </div>

              {/* Mini Branded 3D Payment Stage */}
              <div
                className="space-y-2.5 rounded-[22px] p-3.5 transition-all duration-300"
                style={{ background: draftTheme.stageGradient }}
              >
                <div
                  className="rounded-[18px] p-3.5 text-white"
                  style={{
                    background: draftTheme.cardGradient,
                    border: `1px solid ${draftTheme.cardBorder}`,
                    boxShadow: `inset 0 2px 1px 0 ${draftTheme.cardSheen}, ${draftTheme.cardShadow}`,
                  }}
                >
                  <div className="flex items-center justify-between text-[11px] font-medium">
                    <span>TapMaybe Card</span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#0A0D12]">
                      + Add $25
                    </span>
                  </div>
                  <p
                    className="mt-2.5 text-[24px] leading-none font-medium tabular-nums"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    $25.00
                  </p>
                  <div className="mt-2.5 flex items-center gap-1.5 text-[10px] font-semibold">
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
                  Pay {primaryItem ? primaryItem.priceFormatted : "$5.00"}
                </div>
              </div>
            </div>
          </div>

          {/* Printable Counter Stand QR Card */}
          <div className="rounded-[28px] border border-[#E8EAEC] bg-white p-5">
            <div className="flex items-center gap-2">
              <div
                className="flex h-8 w-8 items-center justify-center rounded-[10px]"
                style={{
                  backgroundColor: savedTheme.softBg,
                  color: savedTheme.badgeText,
                }}
              >
                <QrCode className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-[14.5px] font-semibold text-[#0A0D12]">
                  Counter Stand QR
                </h3>
                <p className="text-[12px] font-medium text-[#6B7280]">
                  Permanent self-checkout QR for {shop.shopName}
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-col items-center rounded-[22px] border border-[#EEF0F1] bg-[#F9FAFB] p-4">
              <div className="rounded-[18px] border border-[#E8EAEC] bg-white p-3.5">
                <QRCodeSVG
                  value={livePayUrl}
                  size={148}
                  bgColor="#FFFFFF"
                  fgColor="#0A0D12"
                  level="M"
                />
              </div>
              <p
                className="mt-2.5 text-[11.5px] font-semibold text-[#535862]"
                style={{ fontFamily: "var(--font-mono)" }}
              >
                {livePayPath}
              </p>
            </div>

            <div className="mt-3.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void copyUrlToClipboard("qr", livePayUrl)}
                className="genie-btn-secondary h-9 w-full text-[12.5px]"
              >
                {copiedQrLink ? (
                  <>
                    <Check
                      className="h-3.5 w-3.5 text-[#0E9F6E]"
                      aria-hidden="true"
                    />
                    <span className="text-[#065F46]">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>

              <a
                href={livePayPath}
                target="_blank"
                rel="noopener noreferrer"
                className="genie-btn-secondary h-9 w-full text-[12.5px] no-underline"
              >
                <span>Open Page</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
