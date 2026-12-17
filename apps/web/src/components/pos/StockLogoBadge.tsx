"use client";

import type { StockSymbol } from "@tapmaybe/shared";

const NVIDIA_PATH =
  "M8.948 8.798v-1.43a6.7 6.7 0 0 1 .424-.018c3.922-.124 6.493 3.374 6.493 3.374s-2.774 3.851-5.75 3.851c-.398 0-.787-.062-1.158-.185v-4.346c1.528.185 1.837.857 2.747 2.385l2.04-1.714s-1.492-1.952-4-1.952a6.016 6.016 0 0 0-.796.035m0-4.735v2.138l.424-.027c5.45-.185 9.01 4.47 9.01 4.47s-4.08 4.964-8.33 4.964c-.37 0-.733-.035-1.095-.097v1.325c.3.035.61.062.91.062 3.957 0 6.82-2.023 9.593-4.408.459.371 2.34 1.263 2.73 1.652-2.633 2.208-8.772 3.984-12.253 3.984-.335 0-.653-.018-.971-.053v1.864H24V4.063zm0 10.326v1.131c-3.657-.654-4.673-4.46-4.673-4.46s1.758-1.944 4.673-2.262v1.237H8.94c-1.528-.186-2.73 1.245-2.73 1.245s.68 2.412 2.739 3.11M2.456 10.9s2.164-3.197 6.5-3.533V6.201C4.153 6.59 0 10.653 0 10.653s2.35 6.802 8.948 7.42v-1.237c-4.84-.6-6.492-5.936-6.492-5.936z";

const CLOUDFLARE_PATH =
  "M16.5088 16.8447c.1475-.5068.0908-.9707-.1553-1.3154-.2246-.3164-.6045-.499-1.0615-.5205l-8.6592-.1123a.1559.1559 0 0 1-.1333-.0713c-.0283-.042-.0351-.0986-.021-.1553.0278-.084.1123-.1484.2036-.1562l8.7359-.1123c1.0351-.0489 2.1601-.8868 2.5537-1.9136l.499-1.3013c.0215-.0561.0293-.1128.0147-.168-.5625-2.5463-2.835-4.4453-5.5499-4.4453-2.5039 0-4.6284 1.6177-5.3876 3.8614-.4927-.3658-1.1187-.5625-1.794-.499-1.2026.119-2.1665 1.083-2.2861 2.2856-.0283.31-.0069.6128.0635.894C1.5683 13.171 0 14.7754 0 16.752c0 .1748.0142.3515.0352.5273.0141.083.0844.1475.1689.1475h15.9814c.0909 0 .1758-.0645.2032-.1553l.12-.4268zm2.7568-5.5634c-.0771 0-.1611 0-.2383.0112-.0566 0-.1054.0415-.127.0976l-.3378 1.1744c-.1475.5068-.0918.9707.1543 1.3164.2256.3164.6055.498 1.0625.5195l1.8437.1133c.0557 0 .1055.0263.1329.0703.0283.043.0351.1074.0214.1562-.0283.084-.1132.1485-.204.1553l-1.921.1123c-1.041.0488-2.1582.8867-2.5527 1.914l-.1406.3585c-.0283.0713.0215.1416.0986.1416h6.5977c.0771 0 .1474-.0489.169-.126.1122-.4082.1757-.837.1757-1.2803 0-2.6025-2.125-4.727-4.7344-4.727";

export interface StockLogoIconProps {
  symbol: StockSymbol;
  size?: number;
  className?: string;
  color?: string;
}

/** Crisp inline official brand vector mark for NVIDIA (NVDAx) or Cloudflare (NETx). */
export function StockLogoIcon({
  symbol,
  size = 16,
  className = "",
  color,
}: StockLogoIconProps) {
  const isNvidia = symbol === "NVDAx";
  const fill = color ?? (isNvidia ? "#76B900" : "#F38020");

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path d={isNvidia ? NVIDIA_PATH : CLOUDFLARE_PATH} fill={fill} />
    </svg>
  );
}

export interface StockLogoBadgeProps {
  symbol: StockSymbol;
  size?: "sm" | "md" | "lg";
  surface?: "dark" | "light" | "glass";
  className?: string;
}

/**
 * Authentic NVIDIA / Cloudflare brand squircle badge for Wallet rows,
 * Withdraw Modal, 3D Equity Flip Cards, and Gacha Reel tiles.
 */
export function StockLogoBadge({
  symbol,
  size = "md",
  surface = "dark",
  className = "",
}: StockLogoBadgeProps) {
  const isNvidia = symbol === "NVDAx";

  const boxClass =
    size === "sm"
      ? "h-7 w-7 rounded-[9px]"
      : size === "lg"
        ? "h-12 w-12 rounded-[14px]"
        : "h-10 w-10 rounded-[13px]";

  const iconSize = size === "sm" ? 16 : size === "lg" ? 26 : 22;

  const surfaceStyle =
    surface === "glass"
      ? {
          backgroundColor: "rgba(255, 255, 255, 0.14)",
          border: "1px solid rgba(255, 255, 255, 0.28)",
          boxShadow: "inset 0 1px 1px rgba(255, 255, 255, 0.34)",
        }
      : surface === "light"
        ? {
            backgroundColor: isNvidia ? "#F1FBE4" : "#FFF4E8",
            border: `1px solid ${isNvidia ? "#C7E99B" : "#FBD4B0"}`,
          }
        : {
            backgroundColor: isNvidia ? "#121A10" : "#1C1410",
            border: `1px solid ${isNvidia ? "rgba(118, 185, 0, 0.34)" : "rgba(243, 128, 32, 0.36)"}`,
            boxShadow: "0 2px 6px rgba(10, 13, 18, 0.14)",
          };

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center ${boxClass} ${className}`}
      style={surfaceStyle}
      aria-label={isNvidia ? "NVIDIA logo" : "Cloudflare logo"}
    >
      <StockLogoIcon
        symbol={symbol}
        size={iconSize}
        color={
          surface === "glass"
            ? isNvidia
              ? "#9AE62E"
              : "#FF9A3C"
            : isNvidia
              ? "#76B900"
              : "#F38020"
        }
      />
    </span>
  );
}
