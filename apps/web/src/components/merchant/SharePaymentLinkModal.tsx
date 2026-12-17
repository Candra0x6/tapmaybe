"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { QRCodeSVG } from "qrcode.react";
import {
  DEFAULT_STOREFRONT_BRANDING,
  getStorefrontTheme,
  type PaymentLinkDTO,
  type StorefrontBrandingDTO,
} from "@tapmaybe/shared";
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Link2,
  QrCode,
  X,
} from "lucide-react";

export interface SharePaymentLinkModalProps {
  link: PaymentLinkDTO | null;
  shopName: string;
  branding?: StorefrontBrandingDTO;
  open: boolean;
  onClose: () => void;
}

type ShareTab = "qr" | "embed";

export function SharePaymentLinkModal({
  link,
  shopName,
  branding = DEFAULT_STOREFRONT_BRANDING,
  open,
  onClose,
}: SharePaymentLinkModalProps) {
  const [origin, setOrigin] = useState("");
  const [activeTab, setActiveTab] = useState<ShareTab>("qr");
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedEmbed, setCopiedEmbed] = useState(false);
  const [downloadingPng, setDownloadingPng] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  useEffect(() => {
    setCopiedUrl(false);
    setCopiedEmbed(false);
    setActiveTab("qr");
  }, [link?.id, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !link) return null;

  const theme = getStorefrontTheme(branding.accentTheme);
  const fullUrl = origin ? `${origin}${link.payPath}` : link.payPath;

  const priceSubtitle =
    link.type === "fixed_item" && link.unitPriceFormatted
      ? `${link.unitPriceFormatted} USDC${link.adjustableQuantity ? " · Qty adjustable" : ""}`
      : link.type === "customer_amount"
        ? "Customer chooses amount"
        : "Full Storefront Menu";

  const embedButtonLabel =
    link.type === "fixed_item" && link.unitPriceFormatted
      ? `Pay ${link.unitPriceFormatted} · ${link.title}`
      : link.type === "customer_amount"
        ? `${link.title} with TapMaybe`
        : `Order from ${shopName}`;

  const embedSnippet = `<a href="${fullUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:8px;padding:12px 22px;border-radius:9999px;background:#181D27;color:#FFFFFF;font-family:-apple-system,BlinkMacSystemFont,sans-serif;font-size:15px;font-weight:600;text-decoration:none;box-shadow:0 8px 20px -6px rgba(10,13,18,0.28);">${embedButtonLabel}</a>`;

  const copyText = async (target: "url" | "embed", value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      if (target === "url") {
        setCopiedUrl(true);
        setTimeout(() => setCopiedUrl(false), 1800);
      } else {
        setCopiedEmbed(true);
        setTimeout(() => setCopiedEmbed(false), 1800);
      }
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const handleDownloadQrPng = async () => {
    if (downloadingPng) return;
    setDownloadingPng(true);
    try {
      const qrDataUrl = await QRCode.toDataURL(fullUrl, {
        width: 560,
        margin: 2,
        errorCorrectionLevel: "M",
        color: { dark: "#0A0D12", light: "#FFFFFF" },
      });

      const canvas = document.createElement("canvas");
      canvas.width = 840;
      canvas.height = 1040;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Crisp light poster background
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Soft theme header band
      ctx.fillStyle = theme.softBg;
      ctx.fillRect(0, 0, canvas.width, 220);

      // Shop Name
      ctx.fillStyle = theme.badgeText;
      ctx.font = "600 24px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(shopName.toUpperCase(), canvas.width / 2, 76);

      // Payment Link Title
      ctx.fillStyle = "#0A0D12";
      ctx.font = "600 40px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillText(link.title.slice(0, 32), canvas.width / 2, 134);

      // Price / Mode subtitle
      ctx.fillStyle = "#535862";
      ctx.font = "500 24px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillText(priceSubtitle, canvas.width / 2, 180);

      // Draw crisp QR image centered
      const qrImg = new Image();
      await new Promise<void>((resolve, reject) => {
        qrImg.onload = () => resolve();
        qrImg.onerror = reject;
        qrImg.src = qrDataUrl;
      });
      ctx.drawImage(qrImg, (canvas.width - 560) / 2, 265, 560, 560);

      // Footer instructions & short URL
      ctx.fillStyle = "#0A0D12";
      ctx.font = "600 24px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillText(
        "Scan to pay privately & roll for instant rewards",
        canvas.width / 2,
        890,
      );

      ctx.fillStyle = "#6B7280";
      ctx.font = "500 20px monospace";
      ctx.fillText(fullUrl.slice(0, 56), canvas.width / 2, 940);

      ctx.fillStyle = "#93979F";
      ctx.font = "500 18px -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.fillText("Powered by TapMaybe · Solana & MagicBlock", canvas.width / 2, 992);

      const pngUrl = canvas.toDataURL("image/png");
      const anchor = document.createElement("a");
      anchor.href = pngUrl;
      anchor.download = `tapmaybe-${link.code}-qr.png`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    } catch {
      // Fallback ignored gracefully
    } finally {
      setDownloadingPng(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-link-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(10, 13, 18, 0.34)" }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="stage-reveal-pop relative w-full max-w-[500px] overflow-hidden rounded-[32px] bg-white"
        style={{
          boxShadow:
            "0 24px 56px -12px rgba(4, 69, 144, 0.22), 0 0 0 1px #EEF0F1",
        }}
      >
        {/* Header */}
        <div
          className="px-6 pt-5 pb-4"
          style={{ backgroundColor: theme.softBg }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold"
                style={{ color: theme.badgeText }}
              >
                <Link2 className="h-3 w-3" aria-hidden="true" />
                <span>Share Payment Link</span>
              </span>
              <h2
                id="share-link-modal-title"
                className="mt-2 truncate text-[22px] leading-tight font-medium tracking-[-0.02em] text-[#0A0D12]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {link.title}
              </h2>
              <p className="mt-0.5 text-[13px] font-medium text-[#535862]">
                {priceSubtitle}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close share modal"
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-[#535862] transition-colors hover:text-[#0A0D12]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Segmented Share Mode Switcher */}
          <div
            role="tablist"
            aria-label="Share format"
            className="mt-4 inline-flex rounded-full bg-white/80 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "qr"}
              onClick={() => setActiveTab("qr")}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-all ${
                activeTab === "qr"
                  ? "bg-[#181D27] text-white"
                  : "text-[#535862] hover:text-[#0A0D12]"
              }`}
            >
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Link &amp; QR PNG</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "embed"}
              onClick={() => setActiveTab("embed")}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-all ${
                activeTab === "embed"
                  ? "bg-[#181D27] text-white"
                  : "text-[#535862] hover:text-[#0A0D12]"
              }`}
            >
              <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Embed Buy Button</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6">
          {activeTab === "qr" ? (
            <div className="space-y-4">
              {/* Direct Copyable Link */}
              <div className="flex items-center gap-2 rounded-full border border-[#E8EAEC] bg-[#F9FAFB] py-1.5 pr-1.5 pl-4">
                <span
                  className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-[#0A0D12]"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  {fullUrl}
                </span>
                <button
                  type="button"
                  onClick={() => void copyText("url", fullUrl)}
                  className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[#181D27] px-3.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#0A0D12]"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#A8ECC7]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>

              {/* Scannable Counter Stand QR Preview */}
              <div className="flex flex-col items-center rounded-[24px] border border-[#EEF0F1] bg-[#F9FAFB] p-5">
                <div className="rounded-[20px] border border-[#E8EAEC] bg-white p-4">
                  <QRCodeSVG
                    value={fullUrl}
                    size={192}
                    bgColor="#FFFFFF"
                    fgColor="#0A0D12"
                    level="M"
                  />
                </div>
                <p className="mt-3 text-[12.5px] font-medium text-[#6B7280]">
                  Scan with any smartphone or print for your counter stand
                </p>
              </div>

              {/* Download PNG + Open Live Page */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => void handleDownloadQrPng()}
                  disabled={downloadingPng}
                  className="genie-btn-obsidian h-11 w-full text-[13.5px]"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {downloadingPng ? "Preparing..." : "Download QR PNG"}
                  </span>
                </button>

                <a
                  href={link.payPath}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="genie-btn-secondary h-11 w-full text-[13.5px] no-underline"
                >
                  <span>Open Live Page</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Live Preview of Embedded Buy Button */}
              <div className="rounded-[22px] border border-[#EEF0F1] bg-[#F9FAFB] p-5 text-center">
                <p className="text-[11.5px] font-semibold tracking-[0.02em] text-[#6B7280] uppercase">
                  Button Preview
                </p>
                <div className="mt-4 flex justify-center">
                  <a
                    href={link.payPath}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="genie-btn-obsidian h-11 px-6 text-[14px] no-underline"
                  >
                    <span>{embedButtonLabel}</span>
                  </a>
                </div>
              </div>

              {/* Copyable HTML Snippet */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[12.5px] font-semibold text-[#0A0D12]">
                    HTML Embed Code
                  </span>
                  <span className="text-[11.5px] font-medium text-[#6B7280]">
                    Works on any website, Notion, or Webflow
                  </span>
                </div>
                <pre
                  className="max-h-[130px] overflow-x-auto rounded-[18px] border border-[#E8EAEC] bg-[#F9FAFB] p-3.5 text-[11.5px] leading-[1.5] text-[#0A0D12]"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  <code>{embedSnippet}</code>
                </pre>
              </div>

              <button
                type="button"
                onClick={() => void copyText("embed", embedSnippet)}
                className="genie-btn-obsidian h-11 w-full text-[14px]"
              >
                {copiedEmbed ? (
                  <>
                    <Check className="h-4 w-4 text-[#A8ECC7]" />
                    <span>HTML Snippet Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>Copy Embed Snippet</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
