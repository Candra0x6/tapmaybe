import type {
  EconomicsPresetDefinition,
  EconomicsPresetId,
  ExecutionRail,
  MenuItemDTO,
  MenuItemIcon,
  MenuItemId,
  MenuItemSlug,
  RailSeedTag,
  StockCompanyName,
  StockSymbol,
  StorefrontBrandingDTO,
  StorefrontIconId,
  StorefrontThemeId,
  StorefrontThemePalette,
} from "./types";

// ---------------------------------------------------------------------------
// Deployed TapMaybe Program ID & Verified Devnet External Program IDs
// ---------------------------------------------------------------------------

export const TAPMAYBE_PROGRAM_ID =
  "HgVKBsXiVjnfpFVcGrsEtq2diaGweK8ptg6vVTLzPYKd" as const;

export const DELEGATION_PROGRAM_ID =
  "DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh" as const;

export const PERMISSION_PROGRAM_ID =
  "ACLseoPoyC3cBqoUtkbjZ4aDrkurZW86v19pXz2XQnp1" as const;

export const ESPL_PROGRAM_ID =
  "SPLxh1LVZzEkX99H6rqYizhytLWPZVV296zyYDPagv2" as const;

export const VRF_PROGRAM_ID =
  "Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz" as const;

export const DEFAULT_EPHEMERAL_QUEUE =
  "5hBR571xnXppuCPveTrctfTU7tJLSN94nq7kv7FRK5Tc" as const;

export const DEFAULT_QUEUE =
  "Cuj97ggrhhidhbu39TijNVqE74xvKJ69gDervRUXAxGh" as const;

export const TEE_VALIDATOR =
  "MTEWGuqxUpYZGFJQcp8tLN7x5v9BSeoFHYWQQ3n3xzo" as const;

export const ASIA_ER_VALIDATOR =
  "MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57" as const;

export const TOKEN_PROGRAM_ID_STR =
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" as const;

export const ASSOCIATED_TOKEN_PROGRAM_ID_STR =
  "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL" as const;

export const MAGIC_PROGRAM_ID =
  "Magic11111111111111111111111111111111111111" as const;

export const MAGIC_CONTEXT_ID =
  "MagicContext1111111111111111111111111111111" as const;

export const MAGIC_ATA_CLOSE_AUTHORITY =
  "SysvarRent111111111111111111111111111111111" as const;

// ---------------------------------------------------------------------------
// Default Devnet & MagicBlock Endpoints
// ---------------------------------------------------------------------------

export const DEFAULT_SOLANA_DEVNET_RPC_URL =
  "https://rpc.magicblock.app/devnet" as const;

export const DEFAULT_MAGICBLOCK_TEE_RPC_URL =
  "https://devnet-tee.magicblock.app" as const;

export const DEFAULT_MAGICBLOCK_ER_FALLBACK_URL =
  "https://devnet-as.magicblock.app" as const;

export const DEFAULT_MAGICBLOCK_PAYMENTS_API_URL =
  "https://payments.magicblock.app" as const;

export const MAGICBLOCK_STATUS_API_URL =
  "https://status.magicblock.app/api/services" as const;

// ---------------------------------------------------------------------------
// PDA Seed Strings (Exact Match to programs/tapmaybe/src/constants.rs)
// ---------------------------------------------------------------------------

export const PDA_SEEDS = {
  MERCHANT: "merchant",
  REWARD_POOL: "reward_pool",
  SESSION: "session",
  VAULT_AUTH: "vault_auth",
  ER_FEE_PAYER: "er_fee_payer",
  MAGIC_FEE_VAULT: "magic-fee-vault",
} as const;

// ---------------------------------------------------------------------------
// Execution Rails Metadata
// ---------------------------------------------------------------------------

export const RAIL_SEED_TAG: Record<ExecutionRail, RailSeedTag> = {
  tee_per: 0,
  er_asia: 1,
  devnet_l1: 2,
};

export const RAIL_DISPLAY_LABEL: Record<ExecutionRail, string> = {
  tee_per: "Devnet · Intel TDX PER",
  er_asia: "Devnet · ER Fast Mode",
  devnet_l1: "Devnet · Solana L1 VRF",
};

export const RAIL_VALIDATOR_IDENTITY: Record<ExecutionRail, string | null> = {
  tee_per: TEE_VALIDATOR,
  er_asia: ASIA_ER_VALIDATOR,
  devnet_l1: null,
};

// ---------------------------------------------------------------------------
// Economics, VRF Odds, Limits & Cookie Config
// ---------------------------------------------------------------------------

export const USDC_DECIMALS = 6 as const;
export const MICRO_USDC_PER_USD = 1_000_000 as const;

export const PROMO_BPS = 400 as const; // 4.00% -> Reward Pool
export const MAX_PROMO_BPS = 1500 as const; // 15.00% upper bound for merchant config
export const PLATFORM_FEE_BPS = 100 as const; // 1.00% -> platformFeeAccount (Fee Vault)
export const BPS_DENOMINATOR = 10_000 as const;

export const FREE_THRESHOLD = 35 as const; // rolls 0..=34 (35%)
export const STOCK_THRESHOLD = 70 as const; // rolls 35..=69 (35%); 70..=99 (30%)

export const VRF_ODDS = {
  freePct: 35,
  stockPct: 35,
  normalPct: 30,
  isDemoOdds: true,
} as const;

export const ECONOMICS_PRESETS: Readonly<
  Record<EconomicsPresetId, EconomicsPresetDefinition>
> = {
  demo: {
    id: "demo",
    label: "Hackathon Demo",
    description:
      "High-frequency wins so judges experience all 3 VRF outcomes in 2–3 taps",
    promoBps: 400,
    freeThreshold: 35,
    stockThreshold: 70,
  },
  cafe: {
    id: "cafe",
    label: "Real Cafe Economics",
    description:
      "Mathematically sustainable retail margins (4% promo funds 2% free rebates + 8% stock drops)",
    promoBps: 400,
    freeThreshold: 2,
    stockThreshold: 10,
  },
} as const;

export const MIN_CUSTOM_ORDER_MICRO_USDC = 500_000 as const; // $0.50
export const MAX_CUSTOM_ORDER_MICRO_USDC = 250_000_000 as const; // $250.00
export const MIN_POOL_FUND_MICRO_USDC = 500_000 as const; // $0.50
export const MAX_POOL_FUND_MICRO_USDC = 10_000_000_000 as const; // $10,000.00

export const DEFAULT_SHOP_NAME = "TapMaybe Cafe" as const;
export const DEFAULT_SHOP_TAGLINE =
  "Specialty coffee · Instant on-chain rewards" as const;
export const DEFAULT_STOREFRONT_SLUG = "tapmaybe-cafe" as const;
export const DEFAULT_STOREFRONT_WELCOME_NOTE =
  "Tap to pay privately in seconds — every order rolls for 100% free or real NVIDIA & Cloudflare shares." as const;
export const DEFAULT_ORDER_EXPIRY_MS = 15 * 60 * 1_000;

export const STOREFRONT_THEME_IDS: readonly StorefrontThemeId[] = [
  "ocean",
  "matcha",
  "violet",
  "obsidian",
] as const;

export const STOREFRONT_ICON_IDS: readonly StorefrontIconId[] = [
  "coffee",
  "matcha",
  "croissant",
  "store",
  "sparkle",
  "bolt",
] as const;

export const STOREFRONT_THEMES: Readonly<
  Record<StorefrontThemeId, StorefrontThemePalette>
> = {
  ocean: {
    id: "ocean",
    label: "Ocean Blue",
    description: "Signature bright sky & glossy cobalt card",
    swatchHex: "#0069E0",
    cardGradient: "linear-gradient(180deg, #479DFF 11.43%, #0069E0 78.2%)",
    cardBorder: "#0069E0",
    cardSheen: "#80BBFF",
    cardShadow: "0 20px 40px -12px rgba(0, 105, 224, 0.34)",
    stageGradient: "linear-gradient(180deg, #D9EEFF 0%, #CCE7FF 100%)",
    pageBackground:
      "linear-gradient(180deg, #FFFFFF -7.86%, #FAFDFF 26.87%, #E1F1FF 89.43%, #F5FAFF 109.66%)",
    accentColor: "#0099FF",
    softBg: "#F0F8FF",
    softBorder: "#CCE7FF",
    badgeText: "#0069E0",
  },
  matcha: {
    id: "matcha",
    label: "Matcha Emerald",
    description: "Fresh botanical mint & velvet green card",
    swatchHex: "#0E9F6E",
    cardGradient: "linear-gradient(180deg, #34D399 11.43%, #057A55 78.2%)",
    cardBorder: "#057A55",
    cardSheen: "#A7F3D0",
    cardShadow: "0 20px 40px -12px rgba(5, 122, 85, 0.30)",
    stageGradient: "linear-gradient(180deg, #E2FBEF 0%, #D3F6E3 100%)",
    pageBackground:
      "linear-gradient(180deg, #FFFFFF -7.86%, #F9FEFB 26.87%, #DCFCEB 89.43%, #F3FDF8 109.66%)",
    accentColor: "#10B981",
    softBg: "#ECFDF5",
    softBorder: "#A7F3D0",
    badgeText: "#065F46",
  },
  violet: {
    id: "violet",
    label: "Violet Studio",
    description: "Soft pastel lilac & vivid iris card",
    swatchHex: "#7C3AED",
    cardGradient: "linear-gradient(180deg, #9C78FF 11.43%, #5B21B6 78.2%)",
    cardBorder: "#5B21B6",
    cardSheen: "#DDD6FE",
    cardShadow: "0 20px 40px -12px rgba(91, 33, 182, 0.30)",
    stageGradient: "linear-gradient(180deg, #F5EEFF 0%, #EBDCFF 100%)",
    pageBackground:
      "linear-gradient(180deg, #FFFFFF -7.86%, #FCFAFF 26.87%, #EFE5FF 89.43%, #F9F5FF 109.66%)",
    accentColor: "#8052FF",
    softBg: "#F9F5FF",
    softBorder: "#E9D5FF",
    badgeText: "#5B21B6",
  },
  obsidian: {
    id: "obsidian",
    label: "Obsidian Slate",
    description: "Editorial monochrome ink & brushed graphite card",
    swatchHex: "#181D27",
    cardGradient: "linear-gradient(180deg, #343C4C 11.43%, #11151E 78.2%)",
    cardBorder: "#181D27",
    cardSheen: "#697386",
    cardShadow: "0 20px 40px -12px rgba(10, 13, 18, 0.34)",
    stageGradient: "linear-gradient(180deg, #F2F4F7 0%, #E6EAF0 100%)",
    pageBackground:
      "linear-gradient(180deg, #FFFFFF -7.86%, #FAFBFC 26.87%, #EAEEF3 89.43%, #F6F7F9 109.66%)",
    accentColor: "#181D27",
    softBg: "#F6F7F8",
    softBorder: "#D9DDE3",
    badgeText: "#181D27",
  },
} as const;

export const DEFAULT_STOREFRONT_BRANDING: StorefrontBrandingDTO = {
  slug: DEFAULT_STOREFRONT_SLUG,
  accentTheme: "ocean",
  icon: "coffee",
  welcomeNote: DEFAULT_STOREFRONT_WELCOME_NOTE,
  showRewardTeaser: true,
};

export function getStorefrontTheme(
  themeId?: StorefrontThemeId | null,
): StorefrontThemePalette {
  if (themeId && themeId in STOREFRONT_THEMES) {
    return STOREFRONT_THEMES[themeId];
  }
  return STOREFRONT_THEMES.ocean;
}

export const MENU_ITEM_ICONS: readonly MenuItemIcon[] = [
  "latte",
  "matcha",
  "croissant",
  "espresso",
  "boba",
  "custom",
] as const;

export const STOCK_BONUS_VALUE_MICRO_USD = 500_000 as const; // $0.50

export const INITIAL_DEMO_BALANCE_USDC_MICRO = 25_000_000 as const; // $25.00
export const TOP_UP_AMOUNT_USDC_MICRO = 25_000_000 as const; // $25.00
export const MAX_BALANCE_USDC_MICRO = 250_000_000 as const; // $250.00

export const TOP_UP_WINDOW_MS = 5 * 60 * 1_000;
export const TOP_UP_MAX_PER_WINDOW = 5 as const;

export const CHECKOUT_WINDOW_MS = 5 * 60 * 1_000;
export const CHECKOUT_MAX_PER_WINDOW = 30 as const;

export const DEMO_CARD_POOL_SIZE = 16 as const;

export const SESSION_COOKIE_NAME = "tapmaybe_sid" as const;
export const SESSION_COOKIE_MAX_AGE_SECONDS = 86_400 as const;

// ---------------------------------------------------------------------------
// Frozen Coffee Menu Catalog (API_CONTRACT.md §1)
// ---------------------------------------------------------------------------

export const MENU_CATALOG: readonly MenuItemDTO[] = [
  {
    id: 1,
    slug: "iced-latte",
    name: "Iced Latte",
    subtitle: "House espresso & cold oat milk",
    priceUsdcMicro: 5_000_000,
    priceMicroUsdc: 5_000_000,
    priceFormatted: "$5.00",
    icon: "latte",
    isDefault: true,
  },
  {
    id: 2,
    slug: "matcha",
    name: "Matcha",
    subtitle: "Ceremonial Uji green tea",
    priceUsdcMicro: 6_000_000,
    priceMicroUsdc: 6_000_000,
    priceFormatted: "$6.00",
    icon: "matcha",
    isDefault: false,
  },
  {
    id: 3,
    slug: "croissant",
    name: "Croissant",
    subtitle: "Flaky French butter pastry",
    priceUsdcMicro: 4_000_000,
    priceMicroUsdc: 4_000_000,
    priceFormatted: "$4.00",
    icon: "croissant",
    isDefault: false,
  },
] as const;

export const DEFAULT_MENU_ITEM: MenuItemDTO = MENU_CATALOG[0]!;

export const MENU_PRICES_BY_ID: readonly [number, number, number] = [
  5_000_000,
  6_000_000,
  4_000_000,
];

export function findMenuItemBySlug(
  slug: MenuItemSlug,
  catalog: readonly MenuItemDTO[] = MENU_CATALOG,
): MenuItemDTO | undefined {
  return catalog.find((entry) => entry.slug === slug);
}

export function getMenuItemBySlug(
  slug: MenuItemSlug,
  catalog: readonly MenuItemDTO[] = MENU_CATALOG,
): MenuItemDTO {
  const item = findMenuItemBySlug(slug, catalog);
  if (!item) {
    throw new Error(`Unknown menu item slug: ${slug}`);
  }
  return item;
}

export function getMenuItemById(
  id: MenuItemId,
  catalog: readonly MenuItemDTO[] = MENU_CATALOG,
): MenuItemDTO {
  const item = catalog.find((entry) => entry.id === id);
  if (!item) {
    throw new Error(`Unknown menu item id: ${id}`);
  }
  return item;
}

// ---------------------------------------------------------------------------
// Frozen Tokenized Stock Metadata (API_CONTRACT.md §1)
// ---------------------------------------------------------------------------

export interface StockAssetMeta {
  readonly symbol: StockSymbol;
  readonly companyName: StockCompanyName;
  readonly decimals: 6;
  readonly referencePriceUsdMicro: number;
  readonly payoutRaw: number;
}

export const STOCK_METADATA: Readonly<Record<StockSymbol, StockAssetMeta>> = {
  NVDAx: {
    symbol: "NVDAx",
    companyName: "NVIDIA Corp.",
    decimals: 6,
    referencePriceUsdMicro: 140_000_000,
    payoutRaw: 3_571, // ~$0.50 @ $140.00/share
  },
  NETx: {
    symbol: "NETx",
    companyName: "Cloudflare, Inc.",
    decimals: 6,
    referencePriceUsdMicro: 115_000_000,
    payoutRaw: 4_347, // ~$0.50 @ $115.00/share
  },
} as const;
