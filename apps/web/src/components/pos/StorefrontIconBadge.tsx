"use client";

import {
  getStorefrontTheme,
  type StorefrontIconId,
  type StorefrontThemeId,
} from "@tapmaybe/shared";
import {
  Coffee,
  Croissant,
  Leaf,
  Sparkles,
  Store,
  Zap,
} from "lucide-react";

export interface StorefrontIconBadgeProps {
  icon: StorefrontIconId;
  themeId?: StorefrontThemeId;
  size?: "xs" | "sm" | "md" | "lg";
  variant?: "glossy" | "soft";
}

const SIZE_CLASSES: Record<
  NonNullable<StorefrontIconBadgeProps["size"]>,
  { box: string; icon: string }
> = {
  xs: { box: "h-7 w-7 rounded-[9px]", icon: "h-3.5 w-3.5" },
  sm: { box: "h-8 w-8 rounded-[10px]", icon: "h-4 w-4" },
  md: { box: "h-10 w-10 rounded-[13px]", icon: "h-[18px] w-[18px]" },
  lg: { box: "h-11 w-11 rounded-[14px]", icon: "h-5 w-5" },
};

export const STOREFRONT_ICON_META: Readonly<
  Record<StorefrontIconId, { label: string }>
> = {
  coffee: { label: "Coffee" },
  matcha: { label: "Matcha" },
  croissant: { label: "Bakery" },
  store: { label: "Boutique" },
  sparkle: { label: "Studio" },
  bolt: { label: "Express" },
};

function renderIcon(icon: StorefrontIconId, className: string) {
  switch (icon) {
    case "coffee":
      return <Coffee className={className} aria-hidden="true" />;
    case "matcha":
      return <Leaf className={className} aria-hidden="true" />;
    case "croissant":
      return <Croissant className={className} aria-hidden="true" />;
    case "store":
      return <Store className={className} aria-hidden="true" />;
    case "sparkle":
      return <Sparkles className={className} aria-hidden="true" />;
    case "bolt":
      return <Zap className={className} aria-hidden="true" />;
  }
}

export function StorefrontIconBadge({
  icon,
  themeId = "ocean",
  size = "sm",
  variant = "glossy",
}: StorefrontIconBadgeProps) {
  const theme = getStorefrontTheme(themeId);
  const dims = SIZE_CLASSES[size];

  if (variant === "soft") {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center ${dims.box}`}
        style={{
          backgroundColor: theme.softBg,
          border: `1px solid ${theme.softBorder}`,
          color: theme.badgeText,
        }}
      >
        {renderIcon(icon, dims.icon)}
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center text-white ${dims.box}`}
      style={{
        background: theme.cardGradient,
        border: `1px solid ${theme.cardBorder}`,
        boxShadow: `inset 0 1.5px 1px 0 ${theme.cardSheen}, 0 4px 10px -3px rgba(10, 13, 18, 0.22)`,
      }}
    >
      {renderIcon(icon, dims.icon)}
    </span>
  );
}
