import { PublicKey } from "@solana/web3.js";
import { z } from "zod";
import {
  MAX_CUSTOM_ORDER_MICRO_USDC,
  MAX_POOL_FUND_MICRO_USDC,
  MAX_PROMO_BPS,
  MIN_CUSTOM_ORDER_MICRO_USDC,
  MIN_POOL_FUND_MICRO_USDC,
} from "./constants";

/**
 * Validates a base58-encoded 32-byte Solana PublicKey string.
 */
export const base58PubkeySchema = z
  .string()
  .trim()
  .min(32, "Invalid Solana address")
  .max(44, "Invalid Solana address")
  .refine(
    (value) => {
      try {
        const key = new PublicKey(value);
        return key.toBase58() === value;
      } catch {
        return false;
      }
    },
    { message: "Must be a valid canonical base58 Solana public key" },
  );

/** Canonical Solana base58 address validator (v2 alias). */
export const solanaAddressSchema = base58PubkeySchema;

export const defaultMenuItemSlugSchema = z.enum([
  "iced-latte",
  "matcha",
  "croissant",
]);

export const menuItemSlugSchema = z
  .string()
  .trim()
  .min(1, "Menu item slug is required")
  .max(48, "Menu item slug must be at most 48 characters")
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Menu item slug must be lowercase letters, numbers, and hyphens",
  );

export const menuItemIconSchema = z.enum([
  "latte",
  "matcha",
  "croissant",
  "espresso",
  "boba",
  "custom",
]);

export const economicsPresetSchema = z.enum(["demo", "cafe", "custom"]);

export const withdrawAssetTypeSchema = z.enum(["USDC", "NVDAx", "NETx"]);

export const merchantOrderStatusSchema = z.enum(["pending", "paid", "expired"]);

export const executionRailSchema = z.enum(["tee_per", "er_asia", "devnet_l1"]);

export const outcomeKindSchema = z.enum([
  "free_rebate",
  "stock_nvdax",
  "stock_netx",
  "normal_paid",
]);

export const base64PayloadSchema = z
  .string()
  .trim()
  .min(16, "Invalid base64 transaction payload")
  .max(8192, "Transaction payload too large")
  .regex(/^[A-Za-z0-9+/=]+$/, "Must be valid base64");

// ---------------------------------------------------------------------------
// API Request Validators (API_CONTRACT.md §3)
// ---------------------------------------------------------------------------

/** GET /api/state?wallet=... */
export const stateQuerySchema = z.object({
  wallet: base58PubkeySchema.optional(),
});

/** POST /api/session */
export const sessionRequestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("init_demo") }),
  z.object({ action: z.literal("reset_demo") }),
  z.object({ action: z.literal("switch_to_demo") }),
  z.object({
    action: z.literal("connect_wallet"),
    walletAddress: base58PubkeySchema,
  }),
  z.object({
    action: z.literal("prepare_wallet_activate"),
    walletAddress: base58PubkeySchema,
  }),
  z.object({
    action: z.literal("confirm_wallet_activate"),
    walletAddress: base58PubkeySchema,
    signedL1TxBase64: base64PayloadSchema,
    signedErApproveTxBase64: base64PayloadSchema.optional(),
  }),
]);

/** POST /api/topup */
export const topUpRequestSchema = z.object({
  walletAddress: base58PubkeySchema.nullable().optional(),
});

/** GET /api/orders/:id */
export const orderIdParamSchema = z
  .string()
  .trim()
  .min(4, "Invalid order ID")
  .max(64, "Invalid order ID")
  .regex(/^[A-Za-z0-9_-]+$/, "Order ID contains disallowed characters");

export const paymentLinkTypeSchema = z.enum([
  "fixed_item",
  "customer_amount",
  "storefront_menu",
]);

export const paymentLinkAfterPaymentModeSchema = z.enum([
  "confirmation",
  "redirect",
]);

export const paymentLinkCodeSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "Payment link slug must be at least 2 characters")
  .max(48, "Payment link slug must be at most 48 characters")
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Payment link slug must use lowercase letters, numbers, and hyphens only",
  );

/** POST /api/checkout (v1 itemSlug + v2 orderId / customAmountMicroUsdc + v5 paymentLinkCode) */
export const checkoutRequestSchema = z
  .object({
    itemSlug: menuItemSlugSchema.optional(),
    orderId: orderIdParamSchema.optional(),
    paymentLinkCode: paymentLinkCodeSchema.optional(),
    quantity: z
      .number()
      .int("quantity must be an integer")
      .min(1, "Minimum quantity is 1")
      .max(25, "Maximum quantity is 25")
      .optional(),
    customerNote: z
      .string()
      .trim()
      .max(160, "Customer note must be at most 160 characters")
      .optional(),
    customAmountMicroUsdc: z
      .number()
      .int("customAmountMicroUsdc must be an integer")
      .min(
        MIN_CUSTOM_ORDER_MICRO_USDC,
        `Minimum order amount is $${(MIN_CUSTOM_ORDER_MICRO_USDC / 1_000_000).toFixed(2)}`,
      )
      .max(
        MAX_CUSTOM_ORDER_MICRO_USDC,
        `Maximum order amount is $${(MAX_CUSTOM_ORDER_MICRO_USDC / 1_000_000).toFixed(2)}`,
      )
      .optional(),
    customLabel: z
      .string()
      .trim()
      .min(1, "customLabel cannot be empty")
      .max(120, "customLabel must be at most 120 characters")
      .optional(),
    idempotencyKey: z
      .string()
      .trim()
      .min(8, "idempotencyKey must be at least 8 characters")
      .max(64, "idempotencyKey must be at most 64 characters")
      .regex(
        /^[A-Za-z0-9_.:-]+$/,
        "idempotencyKey contains disallowed characters",
      ),
  })
  .refine(
    (data) =>
      data.itemSlug !== undefined ||
      data.orderId !== undefined ||
      data.paymentLinkCode !== undefined ||
      data.customAmountMicroUsdc !== undefined,
    {
      message:
        "Checkout requires one of: itemSlug, orderId, paymentLinkCode, or customAmountMicroUsdc",
    },
  );

/** GET /api/receipt/:id */
export const receiptIdParamSchema = z
  .string()
  .trim()
  .min(4, "Invalid receipt ID")
  .max(80, "Invalid receipt ID")
  .regex(/^[A-Za-z0-9_-]+$/, "Receipt ID contains disallowed characters");

// ---------------------------------------------------------------------------
// TapMaybe v2 API Request Validators (API_CONTRACT_V2.md)
// ---------------------------------------------------------------------------

export const menuItemInputSchema = z.object({
  id: z.number().int().positive().max(999).optional(),
  slug: menuItemSlugSchema,
  name: z
    .string()
    .trim()
    .min(1, "Item name is required")
    .max(60, "Item name must be at most 60 characters"),
  subtitle: z
    .string()
    .trim()
    .max(120, "Item subtitle must be at most 120 characters"),
  priceMicroUsdc: z
    .number()
    .int("priceMicroUsdc must be an integer")
    .min(
      MIN_CUSTOM_ORDER_MICRO_USDC,
      `Minimum item price is $${(MIN_CUSTOM_ORDER_MICRO_USDC / 1_000_000).toFixed(2)}`,
    )
    .max(
      MAX_CUSTOM_ORDER_MICRO_USDC,
      `Maximum item price is $${(MAX_CUSTOM_ORDER_MICRO_USDC / 1_000_000).toFixed(2)}`,
    ),
  priceUsdcMicro: z.number().int().positive().optional(),
  priceFormatted: z.string().trim().max(32).optional(),
  icon: menuItemIconSchema,
  isDefault: z.boolean().optional(),
});

export const createOrderItemInputSchema = z.object({
  slug: menuItemSlugSchema.optional(),
  name: z
    .string()
    .trim()
    .min(1, "Line item name is required")
    .max(80, "Line item name must be at most 80 characters"),
  quantity: z
    .number()
    .int("quantity must be an integer")
    .min(1, "quantity must be at least 1")
    .max(99, "quantity must be at most 99"),
  unitPriceMicroUsdc: z
    .number()
    .int("unitPriceMicroUsdc must be an integer")
    .min(100_000, "Minimum unit price is $0.10")
    .max(
      MAX_CUSTOM_ORDER_MICRO_USDC,
      `Maximum unit price is $${(MAX_CUSTOM_ORDER_MICRO_USDC / 1_000_000).toFixed(2)}`,
    ),
});

/** POST /api/orders */
export const createOrderRequestSchema = z
  .object({
    items: z
      .array(createOrderItemInputSchema)
      .min(1, "items must contain at least 1 entry when provided")
      .max(20, "At most 20 line items per order")
      .optional(),
    amountMicroUsdc: z
      .number()
      .int("amountMicroUsdc must be an integer")
      .min(
        MIN_CUSTOM_ORDER_MICRO_USDC,
        `Minimum order total is $${(MIN_CUSTOM_ORDER_MICRO_USDC / 1_000_000).toFixed(2)}`,
      )
      .max(
        MAX_CUSTOM_ORDER_MICRO_USDC,
        `Maximum order total is $${(MAX_CUSTOM_ORDER_MICRO_USDC / 1_000_000).toFixed(2)}`,
      )
      .optional(),
    label: z
      .string()
      .trim()
      .min(1, "Order label cannot be empty")
      .max(120, "Order label must be at most 120 characters")
      .optional(),
    expiresInSeconds: z
      .number()
      .int("expiresInSeconds must be an integer")
      .min(60, "Order expiry must be at least 60 seconds")
      .max(86_400, "Order expiry must be at most 24 hours")
      .optional(),
  })
  .superRefine((data, ctx) => {
    const hasItems = Array.isArray(data.items) && data.items.length > 0;
    const hasAmount = data.amountMicroUsdc !== undefined;

    if (!hasItems && !hasAmount) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Provide at least one cart item or a custom amountMicroUsdc",
        path: ["amountMicroUsdc"],
      });
      return;
    }

    if (hasItems && !hasAmount) {
      const total = data.items!.reduce(
        (sum, item) => sum + item.quantity * item.unitPriceMicroUsdc,
        0,
      );
      if (total < MIN_CUSTOM_ORDER_MICRO_USDC) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Order total must be at least $${(MIN_CUSTOM_ORDER_MICRO_USDC / 1_000_000).toFixed(2)}`,
          path: ["items"],
        });
      } else if (total > MAX_CUSTOM_ORDER_MICRO_USDC) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Order total cannot exceed $${(MAX_CUSTOM_ORDER_MICRO_USDC / 1_000_000).toFixed(2)}`,
          path: ["items"],
        });
      }
    }
  });

export const storefrontThemeSchema = z.enum([
  "ocean",
  "matcha",
  "violet",
  "obsidian",
]);

export const storefrontIconSchema = z.enum([
  "coffee",
  "matcha",
  "croissant",
  "store",
  "sparkle",
  "bolt",
]);

export const storefrontSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "Storefront slug must be at least 2 characters")
  .max(48, "Storefront slug must be at most 48 characters")
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Storefront slug must use lowercase letters, numbers, and hyphens only",
  );

export const storefrontBrandingPatchSchema = z.object({
  slug: storefrontSlugSchema.optional(),
  accentTheme: storefrontThemeSchema.optional(),
  icon: storefrontIconSchema.optional(),
  welcomeNote: z
    .string()
    .trim()
    .min(1, "Welcome note cannot be empty")
    .max(140, "Welcome note must be at most 140 characters")
    .optional(),
  showRewardTeaser: z.boolean().optional(),
});

/** POST /api/merchant/config */
export const updateMerchantConfigRequestSchema = z
  .object({
    shopName: z
      .string()
      .trim()
      .min(1, "Shop name cannot be empty")
      .max(60, "Shop name must be at most 60 characters")
      .optional(),
    tagline: z
      .string()
      .trim()
      .min(1, "Tagline cannot be empty")
      .max(120, "Tagline must be at most 120 characters")
      .optional(),
    branding: storefrontBrandingPatchSchema.optional(),
    menu: z
      .array(menuItemInputSchema)
      .min(1, "Menu must include at least 1 item")
      .max(12, "Menu can include at most 12 items")
      .optional(),
    preset: economicsPresetSchema.optional(),
    promoBps: z
      .number()
      .int("promoBps must be an integer")
      .min(0, "promoBps cannot be negative")
      .max(MAX_PROMO_BPS, `promoBps cannot exceed ${MAX_PROMO_BPS} (15%)`)
      .optional(),
    freeThreshold: z
      .number()
      .int("freeThreshold must be an integer")
      .min(0, "freeThreshold must be between 0 and 100")
      .max(100, "freeThreshold must be between 0 and 100")
      .optional(),
    stockThreshold: z
      .number()
      .int("stockThreshold must be an integer")
      .min(0, "stockThreshold must be between 0 and 100")
      .max(100, "stockThreshold must be between 0 and 100")
      .optional(),
  })
  .superRefine((data, ctx) => {
    const hasAnyUpdate =
      data.shopName !== undefined ||
      data.tagline !== undefined ||
      data.branding !== undefined ||
      data.menu !== undefined ||
      data.preset !== undefined ||
      data.promoBps !== undefined ||
      data.freeThreshold !== undefined ||
      data.stockThreshold !== undefined;

    if (!hasAnyUpdate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one merchant configuration field must be provided",
      });
    }

    if (
      data.freeThreshold !== undefined &&
      data.stockThreshold !== undefined &&
      data.freeThreshold > data.stockThreshold
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "freeThreshold must be less than or equal to stockThreshold",
        path: ["freeThreshold"],
      });
    }

    if (
      data.preset === "custom" &&
      data.promoBps === undefined &&
      data.freeThreshold === undefined &&
      data.stockThreshold === undefined
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          'Custom economics preset requires promoBps, freeThreshold, or stockThreshold',
        path: ["preset"],
      });
    }

    if (data.menu) {
      const seen = new Set<string>();
      for (let i = 0; i < data.menu.length; i += 1) {
        const slug = data.menu[i]!.slug;
        if (seen.has(slug)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Duplicate menu item slug "${slug}"`,
            path: ["menu", i, "slug"],
          });
        }
        seen.add(slug);
      }
    }
  });

/** POST /api/payment-links */
const safeRedirectUrlSchema = z
  .string()
  .trim()
  .url("Redirect URL must be a valid http(s) URL")
  .refine(
    (val) => val.startsWith("https://") || val.startsWith("http://"),
    "Redirect URL must start with https:// or http://",
  );

export const createPaymentLinkRequestSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, "Link title must be at least 2 characters")
      .max(80, "Link title must be at most 80 characters"),
    description: z
      .string()
      .trim()
      .max(200, "Description must be at most 200 characters")
      .optional(),
    code: paymentLinkCodeSchema.optional(),
    type: paymentLinkTypeSchema,
    itemSlug: menuItemSlugSchema.optional(),
    unitPriceMicroUsdc: z
      .number()
      .int("unitPriceMicroUsdc must be an integer")
      .min(MIN_CUSTOM_ORDER_MICRO_USDC)
      .max(MAX_CUSTOM_ORDER_MICRO_USDC)
      .optional(),
    itemIcon: menuItemIconSchema.optional(),
    adjustableQuantity: z.boolean().optional(),
    minQuantity: z.number().int().min(1).max(20).optional(),
    maxQuantity: z.number().int().min(1).max(25).optional(),
    suggestedAmountsMicroUsdc: z
      .array(
        z
          .number()
          .int()
          .min(MIN_CUSTOM_ORDER_MICRO_USDC)
          .max(MAX_CUSTOM_ORDER_MICRO_USDC),
      )
      .min(1)
      .max(5)
      .optional(),
    minAmountMicroUsdc: z
      .number()
      .int()
      .min(MIN_CUSTOM_ORDER_MICRO_USDC)
      .max(MAX_CUSTOM_ORDER_MICRO_USDC)
      .optional(),
    maxAmountMicroUsdc: z
      .number()
      .int()
      .min(MIN_CUSTOM_ORDER_MICRO_USDC)
      .max(MAX_CUSTOM_ORDER_MICRO_USDC)
      .optional(),
    collectNote: z.boolean().optional(),
    noteLabel: z.string().trim().min(1).max(60).optional(),
    notePlaceholder: z.string().trim().max(100).optional(),
    noteRequired: z.boolean().optional(),
    maxPayments: z.number().int().min(1).max(10_000).nullable().optional(),
    inactiveMessage: z.string().trim().max(180).optional(),
    afterPaymentMode: paymentLinkAfterPaymentModeSchema.optional(),
    afterPaymentMessage: z.string().trim().max(180).optional(),
    redirectUrl: safeRedirectUrlSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.type === "fixed_item" &&
      data.unitPriceMicroUsdc === undefined &&
      !data.itemSlug
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Fixed item links require either an itemSlug or a unitPriceMicroUsdc",
        path: ["unitPriceMicroUsdc"],
      });
    }
    if (
      data.minQuantity !== undefined &&
      data.maxQuantity !== undefined &&
      data.minQuantity > data.maxQuantity
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "minQuantity cannot exceed maxQuantity",
        path: ["minQuantity"],
      });
    }
    if (data.afterPaymentMode === "redirect" && !data.redirectUrl) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Provide a redirectUrl when afterPaymentMode is redirect",
        path: ["redirectUrl"],
      });
    }
  });

/** PATCH /api/payment-links/:id */
export const updatePaymentLinkRequestSchema = z
  .object({
    title: z.string().trim().min(2).max(80).optional(),
    description: z.string().trim().max(200).optional(),
    active: z.boolean().optional(),
    inactiveMessage: z.string().trim().max(180).optional(),
    unitPriceMicroUsdc: z
      .number()
      .int()
      .min(MIN_CUSTOM_ORDER_MICRO_USDC)
      .max(MAX_CUSTOM_ORDER_MICRO_USDC)
      .optional(),
    itemIcon: menuItemIconSchema.optional(),
    adjustableQuantity: z.boolean().optional(),
    minQuantity: z.number().int().min(1).max(20).optional(),
    maxQuantity: z.number().int().min(1).max(25).optional(),
    suggestedAmountsMicroUsdc: z
      .array(
        z
          .number()
          .int()
          .min(MIN_CUSTOM_ORDER_MICRO_USDC)
          .max(MAX_CUSTOM_ORDER_MICRO_USDC),
      )
      .min(1)
      .max(5)
      .optional(),
    collectNote: z.boolean().optional(),
    noteLabel: z.string().trim().min(1).max(60).optional(),
    notePlaceholder: z.string().trim().max(100).optional(),
    noteRequired: z.boolean().optional(),
    maxPayments: z.number().int().min(1).max(10_000).nullable().optional(),
    afterPaymentMode: paymentLinkAfterPaymentModeSchema.optional(),
    afterPaymentMessage: z.string().trim().max(180).optional(),
    redirectUrl: safeRedirectUrlSchema.nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (Object.keys(data).length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one payment link field must be provided",
      });
    }
    if (
      data.minQuantity !== undefined &&
      data.maxQuantity !== undefined &&
      data.minQuantity > data.maxQuantity
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "minQuantity cannot exceed maxQuantity",
        path: ["minQuantity"],
      });
    }
  });

/** POST /api/merchant/pool */
export const fundPoolRequestSchema = z.object({
  amountMicroUsdc: z
    .number()
    .int("amountMicroUsdc must be an integer")
    .min(
      MIN_POOL_FUND_MICRO_USDC,
      `Minimum pool funding amount is $${(MIN_POOL_FUND_MICRO_USDC / 1_000_000).toFixed(2)}`,
    )
    .max(
      MAX_POOL_FUND_MICRO_USDC,
      `Maximum pool funding amount is $${(MAX_POOL_FUND_MICRO_USDC / 1_000_000).toLocaleString("en-US", { minimumFractionDigits: 2 })}`,
    ),
});

/** POST /api/withdraw (Customer L1 withdrawal: USDC / NVDAx / NETx) */
export const customerWithdrawRequestSchema = z.object({
  asset: withdrawAssetTypeSchema,
  amountRaw: z
    .number()
    .int("amountRaw must be an integer")
    .positive("amountRaw must be greater than 0")
    .max(Number.MAX_SAFE_INTEGER, "amountRaw exceeds safe integer range")
    .optional(),
  destinationWallet: solanaAddressSchema,
  signedTxBase64: z.string().trim().min(16).max(8192).optional(),
});

/** POST /api/merchant/withdraw (Merchant L1 USDC revenue withdrawal) */
export const merchantWithdrawRequestSchema = z.object({
  amountMicroUsdc: z
    .number()
    .int("amountMicroUsdc must be an integer")
    .positive("amountMicroUsdc must be greater than 0")
    .max(Number.MAX_SAFE_INTEGER, "amountMicroUsdc exceeds safe integer range")
    .optional(),
  destinationWallet: solanaAddressSchema,
});

// ---------------------------------------------------------------------------
// Devnet Deployment Manifest Validator (scripts/devnet/deployment.json)
// ---------------------------------------------------------------------------

export const railDeploymentConfigSchema = z.object({
  seedTag: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  validator: base58PubkeySchema.nullable(),
  rpcUrl: z.string().url(),
  merchantConfigPda: base58PubkeySchema,
  rewardPoolPda: base58PubkeySchema,
  vaultAuthorityPda: base58PubkeySchema,
  erFeePayerPda: base58PubkeySchema,
  escrowUsdcAta: base58PubkeySchema,
  rewardPoolUsdcAta: base58PubkeySchema,
  merchantUsdcAta: base58PubkeySchema,
  feeVaultUsdcAta: base58PubkeySchema,
  nvdaxVaultAta: base58PubkeySchema,
  netxVaultAta: base58PubkeySchema,
  faucetUsdcAta: base58PubkeySchema,
});

export const demoCardDeploymentEntrySchema = z.object({
  index: z.number().int().min(0),
  walletAddress: base58PubkeySchema,
  usdcAta: base58PubkeySchema,
  sessions: z.object({
    tee_per: base58PubkeySchema,
    er_asia: base58PubkeySchema,
    devnet_l1: base58PubkeySchema,
  }),
});

export const deploymentConfigSchema = z.object({
  cluster: z.literal("devnet"),
  programId: base58PubkeySchema,
  authority: base58PubkeySchema,
  merchantWallet: base58PubkeySchema,
  platformFeeAccount: base58PubkeySchema,
  poolOwner: base58PubkeySchema,
  escrowOwner: base58PubkeySchema,
  faucetOwner: base58PubkeySchema,
  mints: z.object({
    usdc: base58PubkeySchema,
    nvdax: base58PubkeySchema,
    netx: base58PubkeySchema,
  }),
  rails: z.object({
    tee_per: railDeploymentConfigSchema,
    er_asia: railDeploymentConfigSchema,
    devnet_l1: railDeploymentConfigSchema,
  }),
  demoCards: z.array(demoCardDeploymentEntrySchema).min(1),
  deployedAtIso: z.string().datetime(),
});
