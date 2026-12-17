import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_ORDER_EXPIRY_MS,
  DEFAULT_SHOP_NAME,
  DEFAULT_SHOP_TAGLINE,
  DEFAULT_STOREFRONT_BRANDING,
  MAX_CUSTOM_ORDER_MICRO_USDC,
  MENU_CATALOG,
  MIN_CUSTOM_ORDER_MICRO_USDC,
  STOREFRONT_ICON_IDS,
  STOREFRONT_THEME_IDS,
  formatMicroUsd,
  formatOrderItemsLabel,
  normalizeMenuItem,
  type CreateOrderRequest,
  type CreatePaymentLinkRequest,
  type MenuItemDTO,
  type MenuItemIcon,
  type MenuItemInputDTO,
  type MerchantOrderDTO,
  type MerchantOrderItemDTO,
  type MerchantShopProfile,
  type PaymentLinkDTO,
  type ReceiptDTO,
  type ReceiptProofLinksDTO,
  type StorefrontBrandingDTO,
  type StorefrontIconId,
  type StorefrontThemeId,
  type UpdatePaymentLinkRequest,
} from "@tapmaybe/shared";
import { TapMaybeApiError } from "./http";

function resolveMerchantStoreFilePath(): string {
  const dataDir = process.env.TAPMAYBE_DATA_DIR?.trim();
  if (dataDir) {
    return path.join(dataDir, "tapmaybe-merchant.json");
  }
  return "/tmp/tapmaybe-merchant-v2.json";
}

const MAX_STORED_ORDERS = 200;
const MAX_PAYMENT_LINKS = 50;
const ORDER_LOCK_TTL_MS = 20_000;

interface PersistedMerchantStoreFile {
  version: 2;
  shop: MerchantShopProfile;
  paymentLinks?: PaymentLinkDTO[];
  orders: MerchantOrderDTO[];
  activeOrderId: string | null;
  lastEconomicsUpdateTx?: string;
  lastEconomicsUpdateExplorerUrl?: string;
  totalSettledOrders: number;
  totalGrossVolumeMicroUsdc: number;
  totalFreeRebatesCoveredCount: number;
  recordedReceiptIds?: string[];
}

interface MerchantStoreState {
  loaded: boolean;
  shop: MerchantShopProfile;
  paymentLinks: Map<string, PaymentLinkDTO>;
  orders: Map<string, MerchantOrderDTO>;
  activeOrderId: string | null;
  lastEconomicsUpdateTx?: string;
  lastEconomicsUpdateExplorerUrl?: string;
  totalSettledOrders: number;
  totalGrossVolumeMicroUsdc: number;
  totalFreeRebatesCoveredCount: number;
  recordedReceiptIds: Set<string>;
  orderLocks: Map<string, number>;
}

const globalRef = globalThis as unknown as {
  __tapmaybeMerchantStore?: MerchantStoreState;
};

function normalizeBranding(raw: unknown): StorefrontBrandingDTO {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_STOREFRONT_BRANDING };
  }
  const obj = raw as Record<string, unknown>;
  const rawSlug =
    typeof obj.slug === "string"
      ? obj.slug
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, "-")
          .replace(/^-+|-+$/g, "")
      : "";
  const accentTheme =
    typeof obj.accentTheme === "string" &&
    STOREFRONT_THEME_IDS.includes(obj.accentTheme as StorefrontThemeId)
      ? (obj.accentTheme as StorefrontThemeId)
      : DEFAULT_STOREFRONT_BRANDING.accentTheme;
  const icon =
    typeof obj.icon === "string" &&
    STOREFRONT_ICON_IDS.includes(obj.icon as StorefrontIconId)
      ? (obj.icon as StorefrontIconId)
      : DEFAULT_STOREFRONT_BRANDING.icon;
  const welcomeNote =
    typeof obj.welcomeNote === "string" && obj.welcomeNote.trim()
      ? obj.welcomeNote.trim().slice(0, 140)
      : DEFAULT_STOREFRONT_BRANDING.welcomeNote;
  const showRewardTeaser =
    typeof obj.showRewardTeaser === "boolean"
      ? obj.showRewardTeaser
      : DEFAULT_STOREFRONT_BRANDING.showRewardTeaser;

  return {
    slug: rawSlug.length >= 2 ? rawSlug.slice(0, 48) : DEFAULT_STOREFRONT_BRANDING.slug,
    accentTheme,
    icon,
    welcomeNote,
    showRewardTeaser,
  };
}

function createDefaultShopProfile(): MerchantShopProfile {
  return {
    shopName: DEFAULT_SHOP_NAME,
    tagline: DEFAULT_SHOP_TAGLINE,
    branding: { ...DEFAULT_STOREFRONT_BRANDING },
    menu: MENU_CATALOG.map((item) => ({ ...item })),
    updatedAt: new Date().toISOString(),
  };
}

function createDefaultPaymentLinks(): Map<string, PaymentLinkDTO> {
  const now = new Date().toISOString();
  const defaults: PaymentLinkDTO[] = [
    {
      id: "plink_storefront_main",
      code: DEFAULT_STOREFRONT_BRANDING.slug,
      title: "Full Counter Menu",
      description:
        "Complete specialty coffee & pastry menu with instant private checkout and VRF rewards.",
      type: "storefront_menu",
      active: true,
      inactiveMessage:
        "This menu link is currently paused by the merchant. Please check back shortly.",
      adjustableQuantity: false,
      minQuantity: 1,
      maxQuantity: 10,
      collectNote: true,
      noteLabel: "Name for cup or table #",
      notePlaceholder: "e.g. Alex · Table 4 · Oat milk",
      noteRequired: false,
      maxPayments: null,
      afterPaymentMode: "confirmation",
      afterPaymentMessage:
        "Thanks for ordering! Your drink is being prepared at the bar.",
      payPath: `/p/${DEFAULT_STOREFRONT_BRANDING.slug}`,
      createdAt: now,
      updatedAt: now,
      stats: {
        paymentsCount: 0,
        grossVolumeMicroUsdc: 0,
        grossVolumeFormatted: "$0.00",
        freeWinsCount: 0,
        stockWinsCount: 0,
      },
    },
    {
      id: "plink_latte_drop",
      code: "iced-latte-drop",
      title: "Iced Latte Express",
      description:
        "House espresso & cold oat milk — skip the line and roll for 100% free or NVDA / NET shares.",
      type: "fixed_item",
      active: true,
      inactiveMessage:
        "Today's Iced Latte drop has ended. Check our main menu link for available drinks.",
      itemSlug: "iced-latte",
      unitPriceMicroUsdc: 5_000_000,
      unitPriceFormatted: "$5.00",
      itemIcon: "latte",
      adjustableQuantity: true,
      minQuantity: 1,
      maxQuantity: 10,
      collectNote: true,
      noteLabel: "Name for cup",
      notePlaceholder: "e.g. Sam · Less ice",
      noteRequired: false,
      maxPayments: null,
      afterPaymentMode: "confirmation",
      afterPaymentMessage:
        "Order received! Show your digital receipt at the espresso bar.",
      payPath: "/p/iced-latte-drop",
      createdAt: now,
      updatedAt: now,
      stats: {
        paymentsCount: 0,
        grossVolumeMicroUsdc: 0,
        grossVolumeFormatted: "$0.00",
        freeWinsCount: 0,
        stockWinsCount: 0,
      },
    },
    {
      id: "plink_tip_jar",
      code: "coffee-tip-jar",
      title: "Barista Tip Jar",
      description:
        "Choose any amount to support our baristas — every tip still rolls for instant stock rewards.",
      type: "customer_amount",
      active: true,
      inactiveMessage: "This tip jar link is temporarily closed.",
      itemIcon: "espresso",
      adjustableQuantity: false,
      minQuantity: 1,
      maxQuantity: 1,
      suggestedAmountsMicroUsdc: [2_000_000, 5_000_000, 10_000_000],
      minAmountMicroUsdc: MIN_CUSTOM_ORDER_MICRO_USDC,
      maxAmountMicroUsdc: MAX_CUSTOM_ORDER_MICRO_USDC,
      collectNote: true,
      noteLabel: "Message for the team",
      notePlaceholder: "Loved the matcha today!",
      noteRequired: false,
      maxPayments: null,
      afterPaymentMode: "confirmation",
      afterPaymentMessage: "Thank you so much for supporting our baristas!",
      payPath: "/p/coffee-tip-jar",
      createdAt: now,
      updatedAt: now,
      stats: {
        paymentsCount: 0,
        grossVolumeMicroUsdc: 0,
        grossVolumeFormatted: "$0.00",
        freeWinsCount: 0,
        stockWinsCount: 0,
      },
    },
  ];

  const map = new Map<string, PaymentLinkDTO>();
  for (const link of defaults) {
    map.set(link.id, link);
  }
  return map;
}

function getStore(): MerchantStoreState {
  if (!globalRef.__tapmaybeMerchantStore) {
    globalRef.__tapmaybeMerchantStore = {
      loaded: false,
      shop: createDefaultShopProfile(),
      paymentLinks: createDefaultPaymentLinks(),
      orders: new Map<string, MerchantOrderDTO>(),
      activeOrderId: null,
      totalSettledOrders: 0,
      totalGrossVolumeMicroUsdc: 0,
      totalFreeRebatesCoveredCount: 0,
      recordedReceiptIds: new Set<string>(),
      orderLocks: new Map<string, number>(),
    };
  }
  const store = globalRef.__tapmaybeMerchantStore;
  if (!store.loaded) {
    store.loaded = true;
    loadFromDisk(store);
  }
  return store;
}

function normalizePersistedMenu(rawMenu: unknown): MenuItemDTO[] {
  if (!Array.isArray(rawMenu) || rawMenu.length === 0) {
    return MENU_CATALOG.map((item) => ({ ...item }));
  }

  const out: MenuItemDTO[] = [];
  const usedIds = new Set<number>();
  let nextId = 1;

  for (let i = 0; i < rawMenu.length; i += 1) {
    const raw = rawMenu[i];
    if (!raw || typeof raw !== "object") continue;
    const obj = raw as Record<string, unknown>;
    const slug = typeof obj.slug === "string" ? obj.slug.trim() : "";
    const name = typeof obj.name === "string" ? obj.name.trim() : "";
    const subtitle = typeof obj.subtitle === "string" ? obj.subtitle.trim() : "";
    const rawPrice =
      typeof obj.priceMicroUsdc === "number"
        ? obj.priceMicroUsdc
        : typeof obj.priceUsdcMicro === "number"
          ? obj.priceUsdcMicro
          : 0;
    const icon =
      typeof obj.icon === "string" &&
      ["latte", "matcha", "croissant", "espresso", "boba", "custom"].includes(
        obj.icon,
      )
        ? (obj.icon as MenuItemDTO["icon"])
        : "custom";

    if (!slug || !name || rawPrice < MIN_CUSTOM_ORDER_MICRO_USDC) continue;

    let id =
      typeof obj.id === "number" && Number.isInteger(obj.id) && obj.id > 0
        ? obj.id
        : nextId;
    while (usedIds.has(id)) {
      id = nextId;
      nextId += 1;
    }
    usedIds.add(id);
    if (id >= nextId) nextId = id + 1;

    out.push(
      normalizeMenuItem(
        {
          id,
          slug,
          name,
          subtitle,
          priceMicroUsdc: Math.trunc(rawPrice),
          icon,
          isDefault: Boolean(obj.isDefault),
        },
        id,
      ),
    );
  }

  if (out.length === 0) {
    return MENU_CATALOG.map((item) => ({ ...item }));
  }

  if (!out.some((item) => item.isDefault)) {
    out[0] = { ...out[0]!, isDefault: true };
  }

  return out;
}

function loadFromDisk(store: MerchantStoreState): void {
  try {
    const filePath = resolveMerchantStoreFilePath();
    if (!fs.existsSync(filePath)) return;
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<PersistedMerchantStoreFile>;

    if (parsed.shop && typeof parsed.shop === "object") {
      store.shop = {
        shopName:
          typeof parsed.shop.shopName === "string" && parsed.shop.shopName.trim()
            ? parsed.shop.shopName.trim()
            : DEFAULT_SHOP_NAME,
        tagline:
          typeof parsed.shop.tagline === "string" && parsed.shop.tagline.trim()
            ? parsed.shop.tagline.trim()
            : DEFAULT_SHOP_TAGLINE,
        branding: normalizeBranding(parsed.shop.branding),
        menu: normalizePersistedMenu(parsed.shop.menu),
        updatedAt:
          typeof parsed.shop.updatedAt === "string"
            ? parsed.shop.updatedAt
            : new Date().toISOString(),
      };
    }

    if (Array.isArray(parsed.paymentLinks) && parsed.paymentLinks.length > 0) {
      store.paymentLinks.clear();
      for (const link of parsed.paymentLinks) {
        if (link && typeof link.id === "string" && typeof link.code === "string") {
          store.paymentLinks.set(link.id, {
            ...link,
            payPath: `/p/${link.code}`,
            stats: {
              paymentsCount: link.stats?.paymentsCount ?? 0,
              grossVolumeMicroUsdc: link.stats?.grossVolumeMicroUsdc ?? 0,
              grossVolumeFormatted: formatMicroUsd(
                link.stats?.grossVolumeMicroUsdc ?? 0,
              ),
              freeWinsCount: link.stats?.freeWinsCount ?? 0,
              stockWinsCount: link.stats?.stockWinsCount ?? 0,
              ...(link.stats?.lastPaidAt
                ? { lastPaidAt: link.stats.lastPaidAt }
                : {}),
            },
          });
        }
      }
    }

    if (Array.isArray(parsed.orders)) {
      for (const order of parsed.orders) {
        if (order && typeof order.orderId === "string") {
          store.orders.set(order.orderId, order);
        }
      }
    }

    if (
      typeof parsed.activeOrderId === "string" &&
      store.orders.has(parsed.activeOrderId)
    ) {
      store.activeOrderId = parsed.activeOrderId;
    }

    if (typeof parsed.lastEconomicsUpdateTx === "string") {
      store.lastEconomicsUpdateTx = parsed.lastEconomicsUpdateTx;
    }
    if (typeof parsed.lastEconomicsUpdateExplorerUrl === "string") {
      store.lastEconomicsUpdateExplorerUrl = parsed.lastEconomicsUpdateExplorerUrl;
    }

    if (
      typeof parsed.totalSettledOrders === "number" &&
      Number.isFinite(parsed.totalSettledOrders) &&
      parsed.totalSettledOrders >= 0
    ) {
      store.totalSettledOrders = Math.trunc(parsed.totalSettledOrders);
    }
    if (
      typeof parsed.totalGrossVolumeMicroUsdc === "number" &&
      Number.isFinite(parsed.totalGrossVolumeMicroUsdc) &&
      parsed.totalGrossVolumeMicroUsdc >= 0
    ) {
      store.totalGrossVolumeMicroUsdc = Math.trunc(
        parsed.totalGrossVolumeMicroUsdc,
      );
    }
    if (
      typeof parsed.totalFreeRebatesCoveredCount === "number" &&
      Number.isFinite(parsed.totalFreeRebatesCoveredCount) &&
      parsed.totalFreeRebatesCoveredCount >= 0
    ) {
      store.totalFreeRebatesCoveredCount = Math.trunc(
        parsed.totalFreeRebatesCoveredCount,
      );
    }
    if (Array.isArray(parsed.recordedReceiptIds)) {
      for (const id of parsed.recordedReceiptIds) {
        if (typeof id === "string") {
          store.recordedReceiptIds.add(id);
        }
      }
    }
  } catch {
    // Non-fatal: start fresh in memory if temp file is unreadable
  }
}

function persistToDisk(store: MerchantStoreState): void {
  try {
    if (store.orders.size > MAX_STORED_ORDERS) {
      const sorted = Array.from(store.orders.values()).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      );
      const kept = sorted.slice(0, MAX_STORED_ORDERS);
      store.orders.clear();
      for (const order of kept) {
        store.orders.set(order.orderId, order);
      }
      if (store.activeOrderId && !store.orders.has(store.activeOrderId)) {
        store.activeOrderId = null;
      }
    }

    const recentReceiptIds = Array.from(store.recordedReceiptIds).slice(-500);
    if (store.recordedReceiptIds.size > 500) {
      store.recordedReceiptIds = new Set(recentReceiptIds);
    }

    const payload: PersistedMerchantStoreFile = {
      version: 2,
      shop: store.shop,
      paymentLinks: Array.from(store.paymentLinks.values()),
      orders: Array.from(store.orders.values()),
      activeOrderId: store.activeOrderId,
      ...(store.lastEconomicsUpdateTx
        ? { lastEconomicsUpdateTx: store.lastEconomicsUpdateTx }
        : {}),
      ...(store.lastEconomicsUpdateExplorerUrl
        ? {
            lastEconomicsUpdateExplorerUrl: store.lastEconomicsUpdateExplorerUrl,
          }
        : {}),
      totalSettledOrders: store.totalSettledOrders,
      totalGrossVolumeMicroUsdc: store.totalGrossVolumeMicroUsdc,
      totalFreeRebatesCoveredCount: store.totalFreeRebatesCoveredCount,
      recordedReceiptIds: recentReceiptIds,
    };

    const filePath = resolveMerchantStoreFilePath();
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmpPath = `${filePath}.${process.pid}.${crypto
      .randomBytes(3)
      .toString("hex")}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(payload), {
      encoding: "utf8",
      mode: 0o600,
    });
    fs.renameSync(tmpPath, filePath);
  } catch {
    // Non-fatal on read-only serverless filesystems
  }
}

function expireOrderIfNeeded(
  store: MerchantStoreState,
  order: MerchantOrderDTO,
  nowMs: number,
): boolean {
  if (order.status !== "pending") return false;
  const expiresMs = Date.parse(order.expiresAt);
  if (!Number.isNaN(expiresMs) && nowMs >= expiresMs) {
    order.status = "expired";
    if (store.activeOrderId === order.orderId) {
      store.activeOrderId = null;
    }
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Shop Profile & Menu Catalog Operations
// ---------------------------------------------------------------------------

export function getMerchantShopProfile(): MerchantShopProfile {
  const store = getStore();
  return {
    ...store.shop,
    branding: { ...store.shop.branding },
    menu: store.shop.menu.map((item) => ({ ...item })),
  };
}

export function getMerchantMenu(): MenuItemDTO[] {
  return getStore().shop.menu.map((item) => ({ ...item }));
}

export function updateMerchantShopProfile(patch: {
  shopName?: string;
  tagline?: string;
  branding?: Partial<StorefrontBrandingDTO>;
  menu?: MenuItemInputDTO[];
}): MerchantShopProfile {
  const store = getStore();
  let changed = false;

  if (patch.shopName !== undefined) {
    const trimmed = patch.shopName.trim();
    if (trimmed) {
      store.shop.shopName = trimmed;
      changed = true;
    }
  }

  if (patch.tagline !== undefined) {
    const trimmed = patch.tagline.trim();
    if (trimmed) {
      store.shop.tagline = trimmed;
      changed = true;
    }
  }

  if (patch.branding !== undefined) {
    store.shop.branding = normalizeBranding({
      ...store.shop.branding,
      ...patch.branding,
    });
    changed = true;
  }

  if (patch.menu !== undefined) {
    const usedIds = new Set<number>();
    let nextFallbackId = 1;
    const normalized: MenuItemDTO[] = patch.menu.map((input, idx) => {
      let assignedId =
        input.id !== undefined && Number.isInteger(input.id) && input.id > 0
          ? input.id
          : idx + 1;
      while (usedIds.has(assignedId)) {
        assignedId = nextFallbackId;
        nextFallbackId += 1;
      }
      usedIds.add(assignedId);
      if (assignedId >= nextFallbackId) {
        nextFallbackId = assignedId + 1;
      }
      return normalizeMenuItem({ ...input, id: assignedId }, assignedId);
    });

    if (normalized.length > 0 && !normalized.some((item) => item.isDefault)) {
      normalized[0] = { ...normalized[0]!, isDefault: true };
    }

    store.shop.menu = normalized;
    changed = true;
  }

  if (changed) {
    store.shop.updatedAt = new Date().toISOString();
    persistToDisk(store);
  }

  return getMerchantShopProfile();
}

// ---------------------------------------------------------------------------
// Live Merchant QR Order Registry
// ---------------------------------------------------------------------------

export function createOrder(input: CreateOrderRequest): MerchantOrderDTO {
  const store = getStore();
  const nowMs = Date.now();

  const items: MerchantOrderItemDTO[] = Array.isArray(input.items)
    ? input.items.map((item) => ({
        name: item.name.trim(),
        quantity: Math.trunc(item.quantity),
        unitPriceMicroUsdc: Math.trunc(item.unitPriceMicroUsdc),
      }))
    : [];

  const computedTotal =
    input.amountMicroUsdc !== undefined
      ? Math.trunc(input.amountMicroUsdc)
      : items.reduce(
          (sum, item) => sum + item.quantity * item.unitPriceMicroUsdc,
          0,
        );

  if (
    computedTotal < MIN_CUSTOM_ORDER_MICRO_USDC ||
    computedTotal > MAX_CUSTOM_ORDER_MICRO_USDC
  ) {
    throw new TapMaybeApiError(
      "INVALID_REQUEST",
      `Order total must be between ${formatMicroUsd(MIN_CUSTOM_ORDER_MICRO_USDC)} and ${formatMicroUsd(MAX_CUSTOM_ORDER_MICRO_USDC)}.`,
      400,
      false,
    );
  }

  let orderId = `ord_${crypto.randomBytes(4).toString("hex")}`;
  while (store.orders.has(orderId)) {
    orderId = `ord_${crypto.randomBytes(4).toString("hex")}`;
  }

  const expiryMs =
    input.expiresInSeconds !== undefined
      ? Math.trunc(input.expiresInSeconds) * 1_000
      : DEFAULT_ORDER_EXPIRY_MS;

  const label =
    input.label?.trim() || formatOrderItemsLabel(items, "Custom Charge");

  const order: MerchantOrderDTO = {
    orderId,
    shopName: store.shop.shopName,
    label,
    items,
    amountMicroUsdc: computedTotal,
    amountFormatted: formatMicroUsd(computedTotal),
    status: "pending",
    payPath: `/pay/${orderId}`,
    createdAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(nowMs + expiryMs).toISOString(),
  };

  store.orders.set(orderId, order);
  store.activeOrderId = orderId;
  persistToDisk(store);

  return { ...order, items: order.items.map((i) => ({ ...i })) };
}

export function getOrder(orderId: string): MerchantOrderDTO | null {
  const store = getStore();
  const order = store.orders.get(orderId);
  if (!order) return null;

  if (expireOrderIfNeeded(store, order, Date.now())) {
    persistToDisk(store);
  }

  return {
    ...order,
    items: order.items.map((i) => ({ ...i })),
    ...(order.receipt ? { receipt: { ...order.receipt } } : {}),
  };
}

export function listRecentOrders(limit = 20): MerchantOrderDTO[] {
  const store = getStore();
  const nowMs = Date.now();
  let mutated = false;

  for (const order of store.orders.values()) {
    if (expireOrderIfNeeded(store, order, nowMs)) {
      mutated = true;
    }
  }

  if (mutated) {
    persistToDisk(store);
  }

  return Array.from(store.orders.values())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, Math.max(1, Math.min(limit, 100)))
    .map((order) => ({
      ...order,
      items: order.items.map((i) => ({ ...i })),
      ...(order.receipt ? { receipt: { ...order.receipt } } : {}),
    }));
}

export function getLatestPendingOrder(): MerchantOrderDTO | null {
  const store = getStore();
  const nowMs = Date.now();
  let mutated = false;

  if (store.activeOrderId) {
    const active = store.orders.get(store.activeOrderId);
    if (active) {
      if (expireOrderIfNeeded(store, active, nowMs)) {
        mutated = true;
      }
      if (active.status === "pending") {
        if (mutated) persistToDisk(store);
        return {
          ...active,
          items: active.items.map((i) => ({ ...i })),
        };
      }
    }
    store.activeOrderId = null;
    mutated = true;
  }

  const sorted = Array.from(store.orders.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
  for (const order of sorted) {
    if (expireOrderIfNeeded(store, order, nowMs)) {
      mutated = true;
    }
    if (order.status === "pending") {
      store.activeOrderId = order.orderId;
      mutated = true;
      persistToDisk(store);
      return {
        ...order,
        items: order.items.map((i) => ({ ...i })),
      };
    }
  }

  if (mutated) {
    persistToDisk(store);
  }
  return null;
}

export function acquireOrderPaymentLock(orderId: string): () => void {
  const store = getStore();
  const now = Date.now();
  const existing = store.orderLocks.get(orderId);
  if (existing !== undefined && now - existing < ORDER_LOCK_TTL_MS) {
    throw new TapMaybeApiError(
      "CHECKOUT_IN_FLIGHT",
      "This merchant bill is currently settling on-chain. Please wait a moment.",
      409,
      true,
      { orderId },
    );
  }
  store.orderLocks.set(orderId, now);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    store.orderLocks.delete(orderId);
  };
}

export function markOrderPaid(
  orderId: string,
  receipt: ReceiptDTO,
): MerchantOrderDTO | null {
  const store = getStore();
  const order = store.orders.get(orderId);
  if (!order) return null;

  order.status = "paid";
  order.paidAt = receipt.createdAtIso || new Date().toISOString();
  order.receipt = { ...receipt };
  if (store.activeOrderId === orderId) {
    store.activeOrderId = null;
  }

  persistToDisk(store);

  return {
    ...order,
    items: order.items.map((i) => ({ ...i })),
    receipt: { ...order.receipt },
  };
}

export function updateOrderReceiptProof(
  receiptId: string,
  patch: Partial<ReceiptProofLinksDTO>,
): void {
  const store = getStore();
  let updated = false;

  for (const order of store.orders.values()) {
    if (order.receipt && order.receipt.id === receiptId) {
      order.receipt = {
        ...order.receipt,
        proof: {
          ...order.receipt.proof,
          ...patch,
        },
      };
      updated = true;
    }
  }

  if (updated) {
    persistToDisk(store);
  }
}

// ---------------------------------------------------------------------------
// Economics Update Transparency & Cumulative Settlement Counters
// ---------------------------------------------------------------------------

export function recordEconomicsUpdate(
  txSignature: string,
  explorerUrl: string,
): void {
  const store = getStore();
  store.lastEconomicsUpdateTx = txSignature;
  store.lastEconomicsUpdateExplorerUrl = explorerUrl;
  persistToDisk(store);
}

export function getLastEconomicsUpdate(): {
  lastUpdateTx?: string;
  lastUpdateExplorerUrl?: string;
} {
  const store = getStore();
  return {
    ...(store.lastEconomicsUpdateTx
      ? { lastUpdateTx: store.lastEconomicsUpdateTx }
      : {}),
    ...(store.lastEconomicsUpdateExplorerUrl
      ? { lastUpdateExplorerUrl: store.lastEconomicsUpdateExplorerUrl }
      : {}),
  };
}

export function recordSettledCheckoutMetrics(receipt: ReceiptDTO): void {
  const store = getStore();
  if (store.recordedReceiptIds.has(receipt.id)) {
    return;
  }
  store.recordedReceiptIds.add(receipt.id);
  store.totalSettledOrders += 1;
  store.totalGrossVolumeMicroUsdc += receipt.accounting.merchantGrossUsdcMicro;
  if (receipt.outcome === "free_rebate") {
    store.totalFreeRebatesCoveredCount += 1;
  }
  persistToDisk(store);
}

export function getMerchantCumulativeStats(): {
  totalSettledOrders: number;
  totalGrossVolumeMicroUsdc: number;
  totalFreeRebatesCoveredCount: number;
} {
  const store = getStore();
  return {
    totalSettledOrders: store.totalSettledOrders,
    totalGrossVolumeMicroUsdc: store.totalGrossVolumeMicroUsdc,
    totalFreeRebatesCoveredCount: store.totalFreeRebatesCoveredCount,
  };
}

// ---------------------------------------------------------------------------
// Reusable Payment Links CRUD & Per-Link Analytics (Stripe Payment Links v5)
// ---------------------------------------------------------------------------

function clonePaymentLink(link: PaymentLinkDTO): PaymentLinkDTO {
  return {
    ...link,
    ...(link.suggestedAmountsMicroUsdc
      ? { suggestedAmountsMicroUsdc: [...link.suggestedAmountsMicroUsdc] }
      : {}),
    stats: { ...link.stats },
  };
}

function slugifyLinkCode(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return cleaned.length >= 2
    ? cleaned
    : `link-${crypto.randomBytes(3).toString("hex")}`;
}

function ensureUniqueLinkCode(
  store: MerchantStoreState,
  preferred: string,
  excludeId?: string,
): string {
  const taken = new Set<string>();
  for (const link of store.paymentLinks.values()) {
    if (excludeId && link.id === excludeId) continue;
    taken.add(link.code.toLowerCase());
  }

  const base = slugifyLinkCode(preferred);
  if (!taken.has(base)) return base;

  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  return `${base}-${suffix}`;
}

export function listPaymentLinks(): PaymentLinkDTO[] {
  const store = getStore();
  return Array.from(store.paymentLinks.values())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(clonePaymentLink);
}

export function getPaymentLinkByCode(code: string): PaymentLinkDTO | null {
  const store = getStore();
  const normalized = code.trim().toLowerCase();
  for (const link of store.paymentLinks.values()) {
    if (link.code.toLowerCase() === normalized) {
      return clonePaymentLink(link);
    }
  }
  return null;
}

export function findPaymentLinkByIdOrCode(
  idOrCode: string,
): PaymentLinkDTO | null {
  const store = getStore();
  const byId = store.paymentLinks.get(idOrCode);
  if (byId) return clonePaymentLink(byId);
  return getPaymentLinkByCode(idOrCode);
}

export function createPaymentLink(
  input: CreatePaymentLinkRequest,
): PaymentLinkDTO {
  const store = getStore();
  if (store.paymentLinks.size >= MAX_PAYMENT_LINKS) {
    throw new TapMaybeApiError(
      "INVALID_REQUEST",
      `You can create up to ${MAX_PAYMENT_LINKS} payment links per store.`,
      400,
      false,
    );
  }

  let code: string;
  if (input.code?.trim()) {
    const requested = slugifyLinkCode(input.code);
    const conflict = Array.from(store.paymentLinks.values()).some(
      (link) => link.code.toLowerCase() === requested,
    );
    if (conflict) {
      throw new TapMaybeApiError(
        "PAYMENT_LINK_CODE_TAKEN",
        `Payment link slug "/p/${requested}" is already in use. Choose another slug.`,
        409,
        false,
        { code: requested },
      );
    }
    code = requested;
  } else {
    code = ensureUniqueLinkCode(store, input.title);
  }

  const matchedMenu = input.itemSlug
    ? store.shop.menu.find((item) => item.slug === input.itemSlug)
    : undefined;

  const unitPriceMicroUsdc =
    input.type === "fixed_item"
      ? (input.unitPriceMicroUsdc ?? matchedMenu?.priceMicroUsdc ?? 5_000_000)
      : undefined;

  const itemIcon: MenuItemIcon =
    input.itemIcon ??
    matchedMenu?.icon ??
    (input.type === "customer_amount" ? "espresso" : "custom");

  const minQuantity = Math.max(1, Math.min(20, input.minQuantity ?? 1));
  const maxQuantity = Math.max(
    minQuantity,
    Math.min(25, input.maxQuantity ?? 10),
  );

  const now = new Date().toISOString();
  const id = `plink_${crypto.randomBytes(4).toString("hex")}`;

  const link: PaymentLinkDTO = {
    id,
    code,
    title: input.title.trim(),
    description:
      input.description?.trim() ??
      matchedMenu?.subtitle ??
      (input.type === "customer_amount"
        ? "Choose your own amount — every payment rolls for instant on-chain rewards."
        : "Instant private checkout with verifiable Solana VRF rewards."),
    type: input.type,
    active: true,
    inactiveMessage:
      input.inactiveMessage?.trim() ||
      "This payment link is no longer accepting payments.",
    ...(input.itemSlug ? { itemSlug: input.itemSlug } : {}),
    ...(unitPriceMicroUsdc !== undefined
      ? {
          unitPriceMicroUsdc,
          unitPriceFormatted: formatMicroUsd(unitPriceMicroUsdc),
        }
      : {}),
    itemIcon,
    adjustableQuantity:
      input.type === "fixed_item"
        ? Boolean(input.adjustableQuantity ?? true)
        : false,
    minQuantity,
    maxQuantity,
    ...(input.type === "customer_amount"
      ? {
          suggestedAmountsMicroUsdc:
            input.suggestedAmountsMicroUsdc &&
            input.suggestedAmountsMicroUsdc.length > 0
              ? [...input.suggestedAmountsMicroUsdc]
              : [2_000_000, 5_000_000, 10_000_000],
          minAmountMicroUsdc:
            input.minAmountMicroUsdc ?? MIN_CUSTOM_ORDER_MICRO_USDC,
          maxAmountMicroUsdc:
            input.maxAmountMicroUsdc ?? MAX_CUSTOM_ORDER_MICRO_USDC,
        }
      : {}),
    collectNote: Boolean(input.collectNote),
    noteLabel: input.noteLabel?.trim() || "Note for merchant",
    notePlaceholder:
      input.notePlaceholder?.trim() ||
      "e.g. Name for cup, table #, or request",
    noteRequired: Boolean(input.collectNote && input.noteRequired),
    maxPayments: input.maxPayments !== undefined ? input.maxPayments : null,
    afterPaymentMode: input.afterPaymentMode ?? "confirmation",
    afterPaymentMessage:
      input.afterPaymentMessage?.trim() ||
      "Payment confirmed! Thank you for supporting our store.",
    ...(input.redirectUrl ? { redirectUrl: input.redirectUrl.trim() } : {}),
    payPath: `/p/${code}`,
    createdAt: now,
    updatedAt: now,
    stats: {
      paymentsCount: 0,
      grossVolumeMicroUsdc: 0,
      grossVolumeFormatted: "$0.00",
      freeWinsCount: 0,
      stockWinsCount: 0,
    },
  };

  store.paymentLinks.set(link.id, link);
  persistToDisk(store);
  return clonePaymentLink(link);
}

export function updatePaymentLink(
  idOrCode: string,
  patch: UpdatePaymentLinkRequest,
): PaymentLinkDTO {
  const store = getStore();
  let existing = store.paymentLinks.get(idOrCode);
  if (!existing) {
    const normalized = idOrCode.trim().toLowerCase();
    for (const candidate of store.paymentLinks.values()) {
      if (candidate.code.toLowerCase() === normalized) {
        existing = candidate;
        break;
      }
    }
  }

  if (!existing) {
    throw new TapMaybeApiError(
      "PAYMENT_LINK_NOT_FOUND",
      "Payment link not found.",
      404,
      false,
    );
  }

  const nextUnitPrice =
    patch.unitPriceMicroUsdc !== undefined
      ? patch.unitPriceMicroUsdc
      : existing.unitPriceMicroUsdc;

  const nextMinQty =
    patch.minQuantity !== undefined ? patch.minQuantity : existing.minQuantity;
  const nextMaxQty = Math.max(
    nextMinQty,
    patch.maxQuantity !== undefined ? patch.maxQuantity : existing.maxQuantity,
  );

  const nextCollectNote =
    patch.collectNote !== undefined ? patch.collectNote : existing.collectNote;

  const updated: PaymentLinkDTO = {
    ...existing,
    ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
    ...(patch.description !== undefined
      ? { description: patch.description.trim() }
      : {}),
    ...(patch.active !== undefined ? { active: patch.active } : {}),
    ...(patch.inactiveMessage !== undefined
      ? { inactiveMessage: patch.inactiveMessage.trim() }
      : {}),
    ...(nextUnitPrice !== undefined
      ? {
          unitPriceMicroUsdc: nextUnitPrice,
          unitPriceFormatted: formatMicroUsd(nextUnitPrice),
        }
      : {}),
    ...(patch.itemIcon !== undefined ? { itemIcon: patch.itemIcon } : {}),
    ...(patch.adjustableQuantity !== undefined
      ? { adjustableQuantity: patch.adjustableQuantity }
      : {}),
    minQuantity: nextMinQty,
    maxQuantity: nextMaxQty,
    ...(patch.suggestedAmountsMicroUsdc !== undefined
      ? { suggestedAmountsMicroUsdc: [...patch.suggestedAmountsMicroUsdc] }
      : {}),
    collectNote: nextCollectNote,
    ...(patch.noteLabel !== undefined
      ? { noteLabel: patch.noteLabel.trim() }
      : {}),
    ...(patch.notePlaceholder !== undefined
      ? { notePlaceholder: patch.notePlaceholder.trim() }
      : {}),
    noteRequired:
      nextCollectNote &&
      (patch.noteRequired !== undefined
        ? patch.noteRequired
        : existing.noteRequired),
    ...(patch.maxPayments !== undefined
      ? { maxPayments: patch.maxPayments }
      : {}),
    ...(patch.afterPaymentMode !== undefined
      ? { afterPaymentMode: patch.afterPaymentMode }
      : {}),
    ...(patch.afterPaymentMessage !== undefined
      ? { afterPaymentMessage: patch.afterPaymentMessage.trim() }
      : {}),
    updatedAt: new Date().toISOString(),
  };

  if (patch.redirectUrl === null) {
    delete updated.redirectUrl;
  } else if (patch.redirectUrl !== undefined) {
    updated.redirectUrl = patch.redirectUrl.trim();
  }

  store.paymentLinks.set(updated.id, updated);
  persistToDisk(store);
  return clonePaymentLink(updated);
}

export function deletePaymentLink(idOrCode: string): { deletedId: string } {
  const store = getStore();
  let existing = store.paymentLinks.get(idOrCode);
  if (!existing) {
    const normalized = idOrCode.trim().toLowerCase();
    for (const candidate of store.paymentLinks.values()) {
      if (candidate.code.toLowerCase() === normalized) {
        existing = candidate;
        break;
      }
    }
  }
  if (!existing) {
    throw new TapMaybeApiError(
      "PAYMENT_LINK_NOT_FOUND",
      "Payment link not found.",
      404,
      false,
    );
  }

  store.paymentLinks.delete(existing.id);
  persistToDisk(store);
  return { deletedId: existing.id };
}

export function recordPaymentLinkSettlement(input: {
  linkCode: string;
  receipt: ReceiptDTO;
  label: string;
  items: MerchantOrderItemDTO[];
  customerNote?: string;
}): { paymentLink: PaymentLinkDTO; order: MerchantOrderDTO } | null {
  const store = getStore();
  const normalized = input.linkCode.trim().toLowerCase();
  let target: PaymentLinkDTO | undefined;
  for (const link of store.paymentLinks.values()) {
    if (link.code.toLowerCase() === normalized) {
      target = link;
      break;
    }
  }
  if (!target) return null;

  const paidAt = input.receipt.createdAtIso || new Date().toISOString();
  const nextCount = target.stats.paymentsCount + 1;
  const nextVolume =
    target.stats.grossVolumeMicroUsdc +
    input.receipt.accounting.merchantGrossUsdcMicro;
  const nextFreeWins =
    target.stats.freeWinsCount +
    (input.receipt.outcome === "free_rebate" ? 1 : 0);
  const nextStockWins =
    target.stats.stockWinsCount +
    (input.receipt.outcome === "stock_nvdax" ||
    input.receipt.outcome === "stock_netx"
      ? 1
      : 0);

  const hitLimit =
    target.maxPayments !== null && nextCount >= target.maxPayments;

  const updatedLink: PaymentLinkDTO = {
    ...target,
    active: hitLimit ? false : target.active,
    updatedAt: paidAt,
    stats: {
      paymentsCount: nextCount,
      grossVolumeMicroUsdc: nextVolume,
      grossVolumeFormatted: formatMicroUsd(nextVolume),
      freeWinsCount: nextFreeWins,
      stockWinsCount: nextStockWins,
      lastPaidAt: paidAt,
    },
  };
  store.paymentLinks.set(updatedLink.id, updatedLink);

  const orderId = `ord_${crypto.randomBytes(4).toString("hex")}`;
  const order: MerchantOrderDTO = {
    orderId,
    shopName: store.shop.shopName,
    label: input.label,
    items: input.items.map((item) => ({ ...item })),
    amountMicroUsdc: input.receipt.accounting.itemPriceUsdcMicro,
    amountFormatted: formatMicroUsd(input.receipt.accounting.itemPriceUsdcMicro),
    status: "paid",
    payPath: `/p/${updatedLink.code}`,
    paymentLinkCode: updatedLink.code,
    paymentLinkTitle: updatedLink.title,
    ...(input.customerNote?.trim()
      ? { customerNote: input.customerNote.trim() }
      : {}),
    createdAt: paidAt,
    expiresAt: paidAt,
    paidAt,
    receipt: { ...input.receipt },
  };
  store.orders.set(order.orderId, order);
  persistToDisk(store);

  return {
    paymentLink: clonePaymentLink(updatedLink),
    order: {
      ...order,
      items: order.items.map((item) => ({ ...item })),
      ...(order.receipt ? { receipt: { ...order.receipt } } : {}),
    },
  };
}
