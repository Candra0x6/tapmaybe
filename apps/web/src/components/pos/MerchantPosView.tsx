"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  ECONOMICS_PRESETS,
  MAX_CUSTOM_ORDER_MICRO_USDC,
  MENU_ITEM_ICONS,
  MIN_CUSTOM_ORDER_MICRO_USDC,
  computeEstimatedFreeCoffeesCovered,
  formatLatencyMs,
  formatMicroUsd,
  formatOrderItemsLabel,
  truncateAddress,
  type CreateOrderItemInputDTO,
  type EconomicsPresetId,
  type MenuItemDTO,
  type MenuItemIcon,
  type MenuItemInputDTO,
  type MerchantDashboardResponse,
  type MerchantOrderDTO,
  type ReceiptDTO,
  type WithdrawResponse,
} from "@tapmaybe/shared";
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  Delete,
  ExternalLink,
  Loader2,
  Minus,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import {
  createMerchantOrder,
  fundMerchantPool,
  getMerchantDashboard,
  getMerchantOrder,
  isApiClientError,
  isValidSolanaAddress,
  updateMerchantConfig,
  withdrawMerchantRevenue,
} from "@/lib/api";
import { MenuIconBadge } from "./MenuIconBadge";

export interface MerchantPosViewProps {
  connectedWalletAddress: string | null;
  onPayAsCustomer: (order: MerchantOrderDTO) => void;
  onPendingOrderChange?: (order: MerchantOrderDTO | null) => void;
  onMerchantMutated?: () => void;
}

type RegisterTab = "menu" | "keypad";

const QUICK_KEYPAD_PRESETS = [
  { label: "$5.00", value: "5.00" },
  { label: "$7.50", value: "7.50" },
  { label: "$12.00", value: "12.00" },
  { label: "$25.00", value: "25.00" },
] as const;

const QUICK_IDLE_BILLS = [
  {
    label: "$5.00 Iced Latte",
    amountMicroUsdc: 5_000_000,
    orderLabel: "Iced Latte",
    items: [
      {
        slug: "iced-latte",
        name: "Iced Latte",
        quantity: 1,
        unitPriceMicroUsdc: 5_000_000,
      },
    ] satisfies CreateOrderItemInputDTO[],
  },
  {
    label: "$7.50 Custom Coffee",
    amountMicroUsdc: 7_500_000,
    orderLabel: "Custom Coffee Order",
  },
  {
    label: "$12.00 Brunch Bundle",
    amountMicroUsdc: 12_000_000,
    orderLabel: "Brunch Bundle (Latte + Pastry)",
  },
] as const;

const PROMO_SPLIT_OPTIONS = [
  { label: "2%", bps: 200 },
  { label: "4%", bps: 400 },
  { label: "6%", bps: 600 },
  { label: "8%", bps: 800 },
] as const;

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

function slugifyMenuName(name: string, existingSlugs: Set<string>): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 36) || "item";
  if (!existingSlugs.has(base)) return base;
  let suffix = 2;
  while (existingSlugs.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  return `${base}-${suffix}`;
}

function getVrfOutcomeBadge(receipt: ReceiptDTO): {
  label: string;
  detail: string;
  bg: string;
  ink: string;
} {
  if (receipt.outcome === "free_rebate") {
    return {
      label: "100% FREE REBATE",
      detail: `VRF Roll #${receipt.vrf.roll} · Covered by Reward Pool`,
      bg: "#D3F6E3",
      ink: "#065F46",
    };
  }
  if (receipt.outcome === "stock_nvdax" && receipt.stockReward) {
    return {
      label: `+$0.50 NVDAx BONUS`,
      detail: `${receipt.stockReward.companyName} · Magic ATA (0 SOL rent)`,
      bg: "#F1E6FF",
      ink: "#5B21B6",
    };
  }
  if (receipt.outcome === "stock_netx" && receipt.stockReward) {
    return {
      label: `+$0.50 NETx BONUS`,
      detail: `${receipt.stockReward.companyName} · Magic ATA (0 SOL rent)`,
      bg: "#F1E6FF",
      ink: "#5B21B6",
    };
  }
  return {
    label: "SHIELDED PAID",
    detail: `${formatMicroUsd(receipt.accounting.promoToPoolUsdcMicro, { showPlus: true })} routed to Reward Pool`,
    bg: "#EBF6FF",
    ink: "#0069E0",
  };
}

function getPaidStageBackground(receipt?: ReceiptDTO): string {
  if (!receipt) {
    return "linear-gradient(180deg, #E2FBEF 0%, #D3F6E3 100%)";
  }
  if (receipt.outcome === "free_rebate") {
    return "linear-gradient(180deg, #E2FBEF 0%, #D3F6E3 100%)";
  }
  if (
    receipt.outcome === "stock_nvdax" ||
    receipt.outcome === "stock_netx"
  ) {
    return "linear-gradient(180deg, #F6EEFF 0%, #F1E6FF 100%)";
  }
  return "linear-gradient(180deg, #F2F9FF 0%, #EBF6FF 100%)";
}

export function MerchantPosView({
  connectedWalletAddress,
  onPayAsCustomer,
  onPendingOrderChange,
  onMerchantMutated,
}: MerchantPosViewProps) {
  const [dashboard, setDashboard] = useState<MerchantDashboardResponse | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Active stage order (pending QR / newly paid celebration / inspected ledger bill)
  const [stageOrder, setStageOrder] = useState<MerchantOrderDTO | null>(null);
  const [origin, setOrigin] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);

  // Left Column: Shop Profile inline edit
  const [editingShop, setEditingShop] = useState(false);
  const [shopNameDraft, setShopNameDraft] = useState("");
  const [shopTaglineDraft, setShopTaglineDraft] = useState("");
  const [isSavingShop, setIsSavingShop] = useState(false);

  // Left Column: Register mode (Menu Register | Custom Keypad)
  const [registerTab, setRegisterTab] = useState<RegisterTab>("menu");
  const [cartQuantities, setCartQuantities] = useState<Record<string, number>>(
    {},
  );
  const [keypadValue, setKeypadValue] = useState("7.50");
  const [keypadLabel, setKeypadLabel] = useState("");
  const [isCreatingOrder, setIsCreatingOrder] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);

  // Left Column: Add Menu Item inline form
  const [addingItem, setAddingItem] = useState(false);
  const [newItemName, setNewItemName] = useState("");
  const [newItemSubtitle, setNewItemSubtitle] = useState("");
  const [newItemPrice, setNewItemPrice] = useState("5.50");
  const [newItemIcon, setNewItemIcon] = useState<MenuItemIcon>("espresso");
  const [isSavingMenu, setIsSavingMenu] = useState(false);
  const [menuError, setMenuError] = useState<string | null>(null);

  // Right Column: Merchant Revenue L1 Withdraw
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawDest, setWithdrawDest] = useState("");
  const [withdrawAmountInput, setWithdrawAmountInput] = useState("");
  const [isWithdrawingRev, setIsWithdrawingRev] = useState(false);
  const [withdrawResult, setWithdrawResult] = useState<WithdrawResponse | null>(
    null,
  );
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  // Right Column: Pool Funding + On-Chain Economics
  const [isFundingPool, setIsFundingPool] = useState(false);
  const [poolFundProof, setPoolFundProof] = useState<{
    txSignature: string;
    explorerUrl: string;
    amountMicro: number;
  } | null>(null);
  const [poolError, setPoolError] = useState<string | null>(null);

  const [selectedPreset, setSelectedPreset] =
    useState<EconomicsPresetId>("demo");
  const [selectedPromoBps, setSelectedPromoBps] = useState<number>(400);
  const [isSavingEconomics, setIsSavingEconomics] = useState(false);
  const [economicsProof, setEconomicsProof] = useState<{
    txSignature: string;
    explorerUrl: string;
  } | null>(null);
  const [economicsError, setEconomicsError] = useState<string | null>(null);

  const initializedConfigRef = useRef(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  // Auto-fill connected wallet into withdraw input when blank
  useEffect(() => {
    if (connectedWalletAddress && !withdrawDest.trim()) {
      setWithdrawDest(connectedWalletAddress);
    }
  }, [connectedWalletAddress, withdrawDest]);

  const hydrateDashboard = useCallback(
    async (options?: { syncStageOrder?: boolean }) => {
      try {
        const data = await getMerchantDashboard();
        setDashboard(data);
        setLoadError(null);

        if (!initializedConfigRef.current) {
          initializedConfigRef.current = true;
          setSelectedPreset(
            data.economics.preset === "cafe" ? "cafe" : "demo",
          );
          setSelectedPromoBps(data.economics.promoBps);
          setShopNameDraft(data.shop.shopName);
          setShopTaglineDraft(data.shop.tagline);
        }

        if (options?.syncStageOrder && data.activeOrder) {
          setStageOrder((prev) => {
            if (!prev) return data.activeOrder;
            if (prev.orderId === data.activeOrder?.orderId) {
              return data.activeOrder;
            }
            return prev;
          });
        }

        onPendingOrderChange?.(
          data.activeOrder && data.activeOrder.status === "pending"
            ? data.activeOrder
            : null,
        );
      } catch (err) {
        if (isApiClientError(err)) {
          setLoadError(err.message);
        } else {
          setLoadError("Unable to load Merchant POS dashboard. Please retry.");
        }
      } finally {
        setIsLoading(false);
      }
    },
    [onPendingOrderChange],
  );

  useEffect(() => {
    void hydrateDashboard({ syncStageOrder: true });
  }, [hydrateDashboard]);

  // Live 650ms polling while the displayed order is pending!
  useEffect(() => {
    if (!stageOrder || stageOrder.status !== "pending") return;

    let cancelled = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    const targetOrderId = stageOrder.orderId;

    const poll = async () => {
      try {
        const res = await getMerchantOrder(targetOrderId);
        if (cancelled) return;

        if (res.order.status !== "pending") {
          setStageOrder(res.order);
          onPendingOrderChange?.(null);
          onMerchantMutated?.();
          void hydrateDashboard({ syncStageOrder: false });
          return;
        }
      } catch {
        // Keep polling gracefully on transient hiccups
      }

      if (!cancelled) {
        timerId = setTimeout(poll, 650);
      }
    };

    timerId = setTimeout(poll, 650);

    return () => {
      cancelled = true;
      if (timerId !== null) clearTimeout(timerId);
    };
  }, [
    hydrateDashboard,
    onMerchantMutated,
    onPendingOrderChange,
    stageOrder,
  ]);

  const menu = useMemo(
    () => dashboard?.shop.menu ?? [],
    [dashboard?.shop.menu],
  );

  // Cart items & total for Menu Register mode
  const cartLineItems = useMemo<CreateOrderItemInputDTO[]>(() => {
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

  const cartTotalMicro = useMemo(
    () =>
      cartLineItems.reduce(
        (sum, item) => sum + item.quantity * item.unitPriceMicroUsdc,
        0,
      ),
    [cartLineItems],
  );

  // Custom Keypad total
  const keypadAmountMicro = useMemo(() => {
    const num = Number(keypadValue);
    if (!Number.isFinite(num) || num <= 0) return 0;
    return Math.round(num * 1_000_000);
  }, [keypadValue]);

  const activeChargeTotalMicro =
    registerTab === "menu" ? cartTotalMicro : keypadAmountMicro;

  const isChargeAmountValid =
    activeChargeTotalMicro >= MIN_CUSTOM_ORDER_MICRO_USDC &&
    activeChargeTotalMicro <= MAX_CUSTOM_ORDER_MICRO_USDC;

  const incrementMenuItem = (slug: string) => {
    setOrderError(null);
    setCartQuantities((prev) => ({
      ...prev,
      [slug]: Math.min(99, (prev[slug] ?? 0) + 1),
    }));
  };

  const decrementMenuItem = (slug: string) => {
    setOrderError(null);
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

  const handleKeypadPress = (key: (typeof KEYPAD_KEYS)[number]) => {
    setOrderError(null);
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

  const handleCreateOrder = async (customQuick?: {
    items?: CreateOrderItemInputDTO[];
    amountMicroUsdc?: number;
    label?: string;
  }) => {
    if (isCreatingOrder) return;
    setOrderError(null);

    let payload: {
      items?: CreateOrderItemInputDTO[];
      amountMicroUsdc?: number;
      label?: string;
    };

    if (customQuick) {
      payload = customQuick;
    } else if (registerTab === "menu") {
      if (cartLineItems.length === 0) {
        setOrderError("Tap at least one menu item to ring up a bill.");
        return;
      }
      payload = {
        items: cartLineItems,
        label: formatOrderItemsLabel(cartLineItems),
      };
    } else {
      if (!isChargeAmountValid) {
        setOrderError("Custom bill must be between $0.50 and $250.00.");
        return;
      }
      payload = {
        amountMicroUsdc: keypadAmountMicro,
        label: keypadLabel.trim() || "Custom Counter Charge",
      };
    }

    setIsCreatingOrder(true);
    try {
      const { order } = await createMerchantOrder(payload);
      setStageOrder(order);
      setCopiedLink(false);
      setCartQuantities({});
      setKeypadLabel("");
      onPendingOrderChange?.(order);
      onMerchantMutated?.();
      void hydrateDashboard({ syncStageOrder: false });
    } catch (err) {
      if (isApiClientError(err)) {
        setOrderError(err.message);
      } else {
        setOrderError("Could not generate order QR. Please retry.");
      }
    } finally {
      setIsCreatingOrder(false);
    }
  };

  const handleSaveShopProfile = async () => {
    if (isSavingShop || !shopNameDraft.trim()) return;
    setIsSavingShop(true);
    try {
      const res = await updateMerchantConfig({
        shopName: shopNameDraft.trim(),
        tagline: shopTaglineDraft.trim() || undefined,
      });
      setDashboard(res.dashboard);
      setEditingShop(false);
      onMerchantMutated?.();
    } catch (err) {
      setOrderError(
        isApiClientError(err) ? err.message : "Failed to update shop name.",
      );
    } finally {
      setIsSavingShop(false);
    }
  };

  const handleAddMenuItem = async () => {
    if (isSavingMenu || !dashboard) return;
    setMenuError(null);

    const trimmedName = newItemName.trim();
    if (!trimmedName) {
      setMenuError("Enter an item name.");
      return;
    }

    const parsedPrice = Number(newItemPrice);
    if (!Number.isFinite(parsedPrice)) {
      setMenuError("Enter a valid price.");
      return;
    }

    const priceMicroUsdc = Math.round(parsedPrice * 1_000_000);
    if (
      priceMicroUsdc < MIN_CUSTOM_ORDER_MICRO_USDC ||
      priceMicroUsdc > MAX_CUSTOM_ORDER_MICRO_USDC
    ) {
      setMenuError("Price must be between $0.50 and $250.00.");
      return;
    }

    if (dashboard.shop.menu.length >= 12) {
      setMenuError("Maximum 12 menu items reached.");
      return;
    }

    const existingSlugs = new Set(dashboard.shop.menu.map((m) => m.slug));
    const nextId =
      dashboard.shop.menu.reduce((max, item) => Math.max(max, item.id), 0) + 1;
    const newItem: MenuItemInputDTO = {
      id: nextId,
      slug: slugifyMenuName(trimmedName, existingSlugs),
      name: trimmedName,
      subtitle: newItemSubtitle.trim() || "Fresh house menu item",
      priceMicroUsdc,
      icon: newItemIcon,
      isDefault: false,
    };

    const nextMenu: MenuItemInputDTO[] = [
      ...dashboard.shop.menu.map((m) => ({
        id: m.id,
        slug: m.slug,
        name: m.name,
        subtitle: m.subtitle,
        priceMicroUsdc: m.priceMicroUsdc,
        icon: m.icon,
        isDefault: m.isDefault,
      })),
      newItem,
    ];

    setIsSavingMenu(true);
    try {
      const res = await updateMerchantConfig({ menu: nextMenu });
      setDashboard(res.dashboard);
      setAddingItem(false);
      setNewItemName("");
      setNewItemSubtitle("");
      setNewItemPrice("5.50");
      onMerchantMutated?.();
    } catch (err) {
      setMenuError(
        isApiClientError(err) ? err.message : "Failed to save new menu item.",
      );
    } finally {
      setIsSavingMenu(false);
    }
  };

  const handleRemoveMenuItem = async (slugToRemove: string) => {
    if (isSavingMenu || !dashboard || dashboard.shop.menu.length <= 1) return;
    setMenuError(null);

    const remaining = dashboard.shop.menu
      .filter((item) => item.slug !== slugToRemove)
      .map((item, idx) => ({
        id: item.id,
        slug: item.slug,
        name: item.name,
        subtitle: item.subtitle,
        priceMicroUsdc: item.priceMicroUsdc,
        icon: item.icon,
        isDefault: idx === 0 ? true : Boolean(item.isDefault),
      }));

    setIsSavingMenu(true);
    try {
      const res = await updateMerchantConfig({ menu: remaining });
      setDashboard(res.dashboard);
      setCartQuantities((prev) => {
        if (!(slugToRemove in prev)) return prev;
        const clone = { ...prev };
        delete clone[slugToRemove];
        return clone;
      });
      onMerchantMutated?.();
    } catch (err) {
      setMenuError(
        isApiClientError(err) ? err.message : "Failed to remove menu item.",
      );
    } finally {
      setIsSavingMenu(false);
    }
  };

  const handleFundPool = async () => {
    if (isFundingPool) return;
    setIsFundingPool(true);
    setPoolError(null);
    setPoolFundProof(null);

    try {
      const res = await fundMerchantPool({ amountMicroUsdc: 50_000_000 });
      setPoolFundProof({
        txSignature: res.txSignature,
        explorerUrl: res.explorerUrl,
        amountMicro: res.fundedMicroUsdc,
      });
      setDashboard((prev) =>
        prev ? { ...prev, rewardPool: res.rewardPool } : prev,
      );
      onMerchantMutated?.();
    } catch (err) {
      setPoolError(
        isApiClientError(err)
          ? err.message
          : "Pool deposit failed. Please retry.",
      );
    } finally {
      setIsFundingPool(false);
    }
  };

  const handleSaveEconomics = async () => {
    if (isSavingEconomics) return;
    setIsSavingEconomics(true);
    setEconomicsError(null);
    setEconomicsProof(null);

    const presetDef = ECONOMICS_PRESETS[selectedPreset];
    const isExactNamedPreset = selectedPromoBps === presetDef.promoBps;

    try {
      const res = await updateMerchantConfig({
        preset: isExactNamedPreset ? selectedPreset : "custom",
        promoBps: selectedPromoBps,
        freeThreshold: presetDef.freeThreshold,
        stockThreshold: presetDef.stockThreshold,
      });
      setDashboard(res.dashboard);
      if (res.onChainTx && res.explorerUrl) {
        setEconomicsProof({
          txSignature: res.onChainTx,
          explorerUrl: res.explorerUrl,
        });
      }
      onMerchantMutated?.();
    } catch (err) {
      setEconomicsError(
        isApiClientError(err)
          ? err.message
          : "Failed to sync on-chain economics.",
      );
    } finally {
      setIsSavingEconomics(false);
    }
  };

  const handleWithdrawRevenue = async () => {
    if (isWithdrawingRev || !dashboard) return;
    setWithdrawError(null);
    setWithdrawResult(null);

    const dest = withdrawDest.trim();
    if (!isValidSolanaAddress(dest)) {
      setWithdrawError(
        "Enter a valid Solana Devnet wallet address (or tap \"Use Merchant L1 Wallet\").",
      );
      return;
    }

    let amountMicroUsdc: number | undefined;
    if (withdrawAmountInput.trim().length > 0) {
      const parsed = Number(withdrawAmountInput.trim());
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setWithdrawError("Enter a valid USD amount greater than $0.00.");
        return;
      }
      amountMicroUsdc = Math.round(parsed * 1_000_000);
    }

    setIsWithdrawingRev(true);
    try {
      const res = await withdrawMerchantRevenue({
        ...(amountMicroUsdc !== undefined ? { amountMicroUsdc } : {}),
        destinationWallet: dest,
      });
      setWithdrawResult(res);
      setWithdrawAmountInput("");
      if (res.revenue) {
        setDashboard((prev) =>
          prev ? { ...prev, revenue: res.revenue! } : prev,
        );
      } else {
        void hydrateDashboard({ syncStageOrder: false });
      }
    } catch (err) {
      setWithdrawError(
        isApiClientError(err)
          ? err.message
          : "Merchant L1 withdrawal failed. Please retry.",
      );
    } finally {
      setIsWithdrawingRev(false);
    }
  };

  const payUrl = stageOrder
    ? origin
      ? `${origin}${stageOrder.payPath}`
      : stageOrder.payPath
    : "";

  const handleCopyPayLink = async () => {
    if (!payUrl) return;
    try {
      await navigator.clipboard.writeText(payUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const rewardPool = dashboard?.rewardPool ?? null;
  const revenue = dashboard?.revenue ?? null;
  const economics = dashboard?.economics ?? null;
  const runwayCoffees = rewardPool
    ? (rewardPool.estimatedFreeCoffeesCovered ??
      computeEstimatedFreeCoffeesCovered(rewardPool.balanceUsdcMicro))
    : 100;

  if (isLoading && !dashboard) {
    return (
      <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-[340px_minmax(0,1fr)_360px] lg:gap-5">
        <div className="h-[540px] animate-pulse rounded-[32px] bg-white/85" />
        <div className="h-[540px] animate-pulse rounded-[32px] bg-[#CCE7FF]/70" />
        <div className="h-[540px] animate-pulse rounded-[32px] bg-[#F1E6FF]/70" />
      </div>
    );
  }

  if (loadError && !dashboard) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center rounded-[32px] bg-white p-8 text-center">
        <AlertCircle className="h-8 w-8 text-[#F26110]" />
        <h2
          className="mt-3 text-[20px] font-medium text-[#0A0D12]"
          style={{
            fontFamily:
              "var(--font-display, var(--font-dm-sans), sans-serif)",
          }}
        >
          Merchant POS Offline
        </h2>
        <p className="mt-1 max-w-[360px] text-[13.5px] font-medium text-[#535862]">
          {loadError}
        </p>
        <button
          type="button"
          onClick={() => {
            setIsLoading(true);
            void hydrateDashboard({ syncStageOrder: true });
          }}
          className="mt-4 inline-flex h-11 cursor-pointer items-center gap-2 rounded-[32px] bg-[#181D27] px-6 text-[14px] font-semibold text-white"
        >
          <RefreshCw className="h-4 w-4" />
          Retry Connection
        </button>
      </div>
    );
  }

  return (
    <div className="grid flex-1 grid-cols-1 items-stretch gap-4 lg:grid-cols-[340px_minmax(0,1fr)_360px] lg:gap-5">
      {/* ===================================================================
          LEFT COLUMN — Cashier Register & Custom Menu
         =================================================================== */}
      <section
        aria-label="Merchant Cashier Register"
        className="flex h-full flex-col justify-between gap-4 rounded-[32px] bg-white p-4 sm:p-5"
        style={{
          boxShadow:
            "var(--shadow-nav, 0 1px 1px #F4F5F6, 0 8px 24px -8px rgba(4, 69, 144, 0.06))",
        }}
      >
        <div className="flex flex-col gap-3.5">
          {/* Shop Header + Inline Edit */}
          {editingShop ? (
            <div className="rounded-[20px] border border-[#E8EAEC] bg-[#F9FAFB] p-3">
              <p className="text-[11px] font-semibold tracking-[0.04em] text-[#6B7280] uppercase">
                Edit Storefront Profile
              </p>
              <input
                type="text"
                value={shopNameDraft}
                onChange={(e) => setShopNameDraft(e.target.value)}
                maxLength={60}
                placeholder="Shop Name"
                aria-label="Shop name"
                className="mt-2 h-9 w-full rounded-[12px] border border-[#E8EAEC] bg-white px-3 text-[13.5px] font-semibold text-[#0A0D12] focus:border-[#0099FF] focus:outline-none"
              />
              <input
                type="text"
                value={shopTaglineDraft}
                onChange={(e) => setShopTaglineDraft(e.target.value)}
                maxLength={120}
                placeholder="Short tagline"
                aria-label="Shop tagline"
                className="mt-1.5 h-8 w-full rounded-[12px] border border-[#E8EAEC] bg-white px-3 text-[12px] font-medium text-[#535862] focus:border-[#0099FF] focus:outline-none"
              />
              <div className="mt-2.5 flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setEditingShop(false)}
                  className="h-8 cursor-pointer rounded-full bg-[#EEF0F1] px-3 text-[11.5px] font-semibold text-[#535862]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveShopProfile()}
                  disabled={isSavingShop || !shopNameDraft.trim()}
                  className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-full bg-[#181D27] px-3.5 text-[11.5px] font-semibold text-white disabled:opacity-50"
                >
                  {isSavingShop ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Check className="h-3 w-3" />
                  )}
                  Save
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10.5px] font-semibold tracking-[0.05em] text-[#0069E0] uppercase">
                  <Store className="h-3 w-3" aria-hidden="true" />
                  <span>MERCHANT REGISTER</span>
                </div>
                <h1
                  className="mt-0.5 truncate text-[21px] leading-[1.2] font-medium tracking-[-0.02em] text-[#0A0D12]"
                  style={{
                    fontFamily:
                      "var(--font-display, var(--font-dm-sans), sans-serif)",
                  }}
                >
                  {dashboard?.shop.shopName ?? "TapMaybe Cafe"}
                </h1>
                <p className="mt-0.5 truncate text-[12px] font-medium text-[#6B7280]">
                  {dashboard?.shop.tagline}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShopNameDraft(dashboard?.shop.shopName ?? "");
                  setShopTaglineDraft(dashboard?.shop.tagline ?? "");
                  setEditingShop(true);
                }}
                aria-label="Edit shop name"
                title="Edit shop profile"
                className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[#F6F7F8] px-2.5 text-[11.5px] font-semibold text-[#535862] transition-colors hover:bg-[#EEF0F1] hover:text-[#0A0D12] focus-visible:outline-2 focus-visible:outline-[#66B8FF]"
              >
                <Pencil className="h-3 w-3" />
                <span>Edit</span>
              </button>
            </div>
          )}

          {/* Segmented Switcher: Menu Register | Custom Keypad ($) */}
          <div
            role="tablist"
            aria-label="Register Input Mode"
            className="grid grid-cols-2 rounded-full bg-[#F6F7F8] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={registerTab === "menu"}
              onClick={() => setRegisterTab("menu")}
              className={`cursor-pointer rounded-full py-1.5 text-[12.5px] font-semibold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-[#66B8FF] ${
                registerTab === "menu"
                  ? "bg-white text-[#0A0D12]"
                  : "text-[#535862] hover:text-[#0A0D12]"
              }`}
              style={
                registerTab === "menu"
                  ? { boxShadow: "0 1px 2px rgba(10, 13, 18, 0.08)" }
                  : undefined
              }
            >
              Menu Register
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={registerTab === "keypad"}
              onClick={() => setRegisterTab("keypad")}
              className={`cursor-pointer rounded-full py-1.5 text-[12.5px] font-semibold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-[#66B8FF] ${
                registerTab === "keypad"
                  ? "bg-white text-[#0A0D12]"
                  : "text-[#535862] hover:text-[#0A0D12]"
              }`}
              style={
                registerTab === "keypad"
                  ? { boxShadow: "0 1px 2px rgba(10, 13, 18, 0.08)" }
                  : undefined
              }
            >
              Custom Keypad ($)
            </button>
          </div>

          {/* MODE A: MENU REGISTER */}
          {registerTab === "menu" ? (
            <div className="flex flex-col gap-2.5">
              <div className="flex max-h-[290px] flex-col gap-2 overflow-y-auto pr-0.5">
                {menu.map((item: MenuItemDTO) => {
                  const qty = cartQuantities[item.slug] ?? 0;
                  return (
                    <div
                      key={item.slug}
                      className="flex items-center gap-2 rounded-[18px] p-2 transition-all duration-150"
                      style={{
                        backgroundColor: qty > 0 ? "#F0F8FF" : "#F9FAFB",
                        border:
                          qty > 0
                            ? "1.5px solid #0099FF"
                            : "1.5px solid transparent",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => incrementMenuItem(item.slug)}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left focus-visible:outline-2 focus-visible:outline-[#66B8FF]"
                      >
                        <MenuIconBadge icon={item.icon} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13.5px] font-semibold text-[#0A0D12]">
                            {item.name}
                          </p>
                          <p
                            className="text-[12px] font-medium text-[#0069E0] tabular-nums"
                            style={{
                              fontFamily:
                                "var(--font-mono, var(--font-geist-mono), monospace)",
                            }}
                          >
                            {formatMicroUsd(item.priceMicroUsdc)}
                          </p>
                        </div>
                      </button>

                      {qty > 0 ? (
                        <div className="flex shrink-0 items-center gap-1 rounded-full bg-white p-0.5 shadow-xs">
                          <button
                            type="button"
                            onClick={() => decrementMenuItem(item.slug)}
                            aria-label={`Remove one ${item.name}`}
                            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-[#F6F7F8] text-[#0A0D12] hover:bg-[#EEF0F1]"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span
                            className="min-w-[18px] text-center text-[12px] font-semibold text-[#0A0D12] tabular-nums"
                            style={{
                              fontFamily:
                                "var(--font-mono, var(--font-geist-mono), monospace)",
                            }}
                          >
                            {qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => incrementMenuItem(item.slug)}
                            aria-label={`Add one ${item.name}`}
                            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-[#0069E0] text-white hover:bg-[#0055B8]"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleRemoveMenuItem(item.slug)}
                          disabled={isSavingMenu || menu.length <= 1}
                          title={
                            menu.length <= 1
                              ? "Keep at least 1 menu item"
                              : `Remove ${item.name} from menu`
                          }
                          aria-label={`Remove ${item.name} from menu`}
                          className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#93979F] transition-colors hover:bg-[#FFF2EB] hover:text-[#F26110] disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Cart Summary Chips */}
              {cartLineItems.length > 0 ? (
                <div className="rounded-[18px] bg-[#F0F8FF] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#0069E0]">
                      Live Order Cart
                    </span>
                    <button
                      type="button"
                      onClick={() => setCartQuantities({})}
                      className="cursor-pointer text-[11px] font-semibold text-[#535862] hover:text-[#0A0D12]"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {cartLineItems.map((line) => (
                      <span
                        key={line.slug ?? line.name}
                        className="inline-flex items-center rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#0A0D12]"
                      >
                        {line.quantity}x {line.name}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Add Menu Item Inline Form */}
              {addingItem ? (
                <div className="rounded-[20px] border border-[#E8EAEC] bg-[#F9FAFB] p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-semibold text-[#0A0D12]">
                      New Menu Item
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAddingItem(false);
                        setMenuError(null);
                      }}
                      className="cursor-pointer text-[#6B7280] hover:text-[#0A0D12]"
                      aria-label="Cancel add menu item"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-2 grid grid-cols-[1fr_86px] gap-2">
                    <input
                      type="text"
                      value={newItemName}
                      onChange={(e) => setNewItemName(e.target.value)}
                      placeholder="e.g. Oat Flat White"
                      maxLength={60}
                      className="h-9 rounded-[12px] border border-[#E8EAEC] bg-white px-2.5 text-[12.5px] font-medium text-[#0A0D12] focus:border-[#0099FF] focus:outline-none"
                    />
                    <div className="relative">
                      <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[12px] font-semibold text-[#6B7280]">
                        $
                      </span>
                      <input
                        type="number"
                        step="0.25"
                        min="0.50"
                        max="250"
                        value={newItemPrice}
                        onChange={(e) => setNewItemPrice(e.target.value)}
                        aria-label="Item price in USD"
                        className="h-9 w-full rounded-[12px] border border-[#E8EAEC] bg-white pr-2 pl-6 text-[12.5px] font-medium text-[#0A0D12] tabular-nums focus:border-[#0099FF] focus:outline-none"
                        style={{
                          fontFamily:
                            "var(--font-mono, var(--font-geist-mono), monospace)",
                        }}
                      />
                    </div>
                  </div>

                  <input
                    type="text"
                    value={newItemSubtitle}
                    onChange={(e) => setNewItemSubtitle(e.target.value)}
                    placeholder="Optional subtitle (e.g. Double shot & oat)"
                    maxLength={120}
                    className="mt-1.5 h-8 w-full rounded-[12px] border border-[#E8EAEC] bg-white px-2.5 text-[11.5px] font-medium text-[#535862] focus:border-[#0099FF] focus:outline-none"
                  />

                  <div className="mt-2 flex flex-wrap gap-1">
                    {MENU_ITEM_ICONS.map((icon) => (
                      <button
                        key={icon}
                        type="button"
                        onClick={() => setNewItemIcon(icon)}
                        className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold capitalize transition-colors ${
                          newItemIcon === icon
                            ? "bg-[#0069E0] text-white"
                            : "bg-white text-[#535862] hover:bg-[#F0F8FF]"
                        }`}
                      >
                        {icon}
                      </button>
                    ))}
                  </div>

                  {menuError ? (
                    <p className="mt-1.5 text-[11px] font-medium text-[#9A3412]">
                      {menuError}
                    </p>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => void handleAddMenuItem()}
                    disabled={isSavingMenu}
                    className="mt-2.5 inline-flex h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#181D27] text-[12px] font-semibold text-white hover:bg-[#232A38] disabled:opacity-55"
                  >
                    {isSavingMenu ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                    Save Item to Live Menu
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setAddingItem(true)}
                  className="inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-[16px] border border-dashed border-[#CED1D4] bg-[#FCFCFD] text-[12.5px] font-semibold text-[#535862] transition-colors hover:border-[#0099FF] hover:bg-[#F0F8FF] hover:text-[#0069E0] focus-visible:outline-2 focus-visible:outline-[#66B8FF]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Menu Item</span>
                </button>
              )}
            </div>
          ) : (
            /* MODE B: CUSTOM KEYPAD ($) */
            <div className="flex flex-col gap-2.5">
              <div className="rounded-[22px] bg-[#F9FAFB] p-3.5 text-center">
                <p className="text-[10.5px] font-semibold tracking-[0.06em] text-[#6B7280] uppercase">
                  Custom Charge Amount
                </p>
                <div className="mt-1 flex items-baseline justify-center gap-1">
                  <span
                    className="text-[36px] leading-none font-medium tracking-[-0.03em] text-[#0A0D12] tabular-nums"
                    style={{
                      fontFamily:
                        "var(--font-display, var(--font-dm-sans), sans-serif)",
                    }}
                  >
                    ${keypadValue || "0"}
                  </span>
                  <span className="text-[12.5px] font-medium text-[#6B7280]">
                    tUSDC
                  </span>
                </div>
                <input
                  type="text"
                  value={keypadLabel}
                  onChange={(e) => setKeypadLabel(e.target.value)}
                  maxLength={120}
                  placeholder='Optional label (e.g. "2x Latte + Oat")'
                  aria-label="Optional custom order label"
                  className="mt-2.5 h-8 w-full rounded-[12px] border border-[#E8EAEC] bg-white px-3 text-center text-[12px] font-medium text-[#0A0D12] placeholder:text-[#93979F] focus:border-[#0099FF] focus:outline-none"
                />
              </div>

              {/* Quick Presets */}
              <div className="grid grid-cols-4 gap-1.5">
                {QUICK_KEYPAD_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setKeypadValue(preset.value);
                      setOrderError(null);
                    }}
                    className="h-8 cursor-pointer rounded-full bg-[#F0F8FF] text-[12px] font-semibold text-[#0069E0] tabular-nums transition-colors hover:bg-[#CCE7FF] focus-visible:outline-2 focus-visible:outline-[#66B8FF]"
                    style={{
                      fontFamily:
                        "var(--font-mono, var(--font-geist-mono), monospace)",
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* 3x4 Tactile Numeric Keypad */}
              <div className="grid grid-cols-3 gap-1.5">
                {KEYPAD_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleKeypadPress(key)}
                    aria-label={key === "BACK" ? "Backspace" : `Digit ${key}`}
                    className="flex h-11 cursor-pointer items-center justify-center rounded-[16px] bg-[#F9FAFB] text-[16px] font-semibold text-[#0A0D12] transition-colors hover:bg-[#F0F8FF] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#66B8FF]"
                  >
                    {key === "BACK" ? (
                      <Delete className="h-4 w-4 text-[#535862]" />
                    ) : (
                      key
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Charge CTA */}
        <div className="flex flex-col gap-2">
          {orderError ? (
            <p className="rounded-[14px] bg-[#FFF2EB] px-3 py-2 text-[11.5px] font-medium text-[#9A3412]">
              {orderError}
            </p>
          ) : null}

          <button
            type="button"
            onClick={() => void handleCreateOrder()}
            disabled={isCreatingOrder || !isChargeAmountValid}
            className="inline-flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-[32px] px-5 text-[14.5px] font-semibold text-white transition-all duration-200 hover:-translate-y-[1px] hover:bg-[#232A38] active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF] disabled:cursor-not-allowed disabled:opacity-50"
            style={{
              backgroundColor: "var(--color-ink-cta, #181D27)",
              boxShadow:
                "var(--shadow-btn-primary, 0 1px 2px 0 rgba(10, 13, 18, 0.8), 0 0 0 1px #0A0D12)",
            }}
          >
            {isCreatingOrder ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <QrCode className="h-4 w-4 text-[#80BBFF]" aria-hidden="true" />
            )}
            <span>
              Charge &amp; Generate QR —{" "}
              {formatMicroUsd(activeChargeTotalMicro)}
            </span>
          </button>
        </div>
      </section>

      {/* ===================================================================
          CENTER COLUMN — Live Payment Counter & Scannable QR Stage
         =================================================================== */}
      <section
        aria-label="Live Counter QR Payment Stage"
        className="relative flex h-full flex-col items-center justify-between gap-4 overflow-hidden rounded-[32px] p-5 transition-colors duration-[450ms] sm:p-6 lg:p-7"
        style={{
          background:
            stageOrder?.status === "paid"
              ? getPaidStageBackground(stageOrder.receipt)
              : "linear-gradient(180deg, #D9EEFF 0%, var(--color-pastel-sky, #CCE7FF) 100%)",
        }}
      >
        {/* STATE 1: IDLE — Ready to ring up an order */}
        {!stageOrder ? (
          <div className="my-auto flex w-full max-w-[420px] flex-col items-center text-center">
            <div
              className="flex h-16 w-16 items-center justify-center rounded-[22px] bg-white"
              style={{
                boxShadow:
                  "var(--shadow-float-blue, 0 14px 20px 4px rgba(4, 69, 144, 0.08))",
              }}
            >
              <QrCode className="h-8 w-8 text-[#0069E0]" aria-hidden="true" />
            </div>

            <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-[11.5px] font-semibold text-[#0069E0]">
              <Sparkles className="h-3.5 w-3.5 text-[#0099FF]" />
              Two-Sided Mobile &amp; Counter POS
            </span>

            <h2
              className="mt-3 text-[26px] leading-[1.18] font-medium tracking-[-0.02em] text-[#0A0D12] sm:text-[30px]"
              style={{
                fontFamily:
                  "var(--font-display, var(--font-dm-sans), sans-serif)",
              }}
            >
              Live Counter Terminal
            </h2>

            <p className="mt-2 max-w-[350px] text-[14px] leading-[1.5] font-medium text-[#2D4A68]">
              Ring up an order on the left to generate a live scannable payment
              QR for your customer&apos;s phone — or launch an instant test bill
              below.
            </p>

            {/* 1-Click Quick-Bill Buttons */}
            <div className="mt-6 flex w-full flex-col gap-2">
              <p className="text-[11px] font-semibold tracking-[0.05em] text-[#2D4A68]/80 uppercase">
                1-Click Judge Quick Bills
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {QUICK_IDLE_BILLS.map((bill) => (
                  <button
                    key={bill.label}
                    type="button"
                    disabled={isCreatingOrder}
                    onClick={() =>
                      void handleCreateOrder({
                        ...("items" in bill ? { items: [...bill.items] } : {}),
                        amountMicroUsdc: bill.amountMicroUsdc,
                        label: bill.orderLabel,
                      })
                    }
                    className="flex cursor-pointer flex-col items-center justify-center rounded-[20px] bg-white px-3 py-3 text-center transition-all duration-200 hover:-translate-y-[2px] hover:bg-[#F0F8FF] focus-visible:outline-2 focus-visible:outline-[#66B8FF] disabled:opacity-55"
                    style={{
                      boxShadow:
                        "0 8px 18px -6px rgba(4, 69, 144, 0.12), 0 0 0 1px rgba(255,255,255,0.9)",
                    }}
                  >
                    <span
                      className="text-[15px] font-semibold text-[#0069E0] tabular-nums"
                      style={{
                        fontFamily:
                          "var(--font-mono, var(--font-geist-mono), monospace)",
                      }}
                    >
                      {formatMicroUsd(bill.amountMicroUsdc)}
                    </span>
                    <span className="mt-0.5 text-[11.5px] font-semibold text-[#0A0D12]">
                      {bill.orderLabel.replace(" Order", "")}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {/* STATE 2: PENDING BILL — Scannable QR Stage */}
        {stageOrder && stageOrder.status === "pending" ? (
          <div className="flex w-full max-w-[430px] flex-1 flex-col items-center justify-between gap-4">
            {/* Top Status Strip */}
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <span
                className="rounded-full bg-white/90 px-3 py-1 text-[11.5px] font-semibold text-[#0A0D12] tabular-nums"
                style={{
                  fontFamily:
                    "var(--font-mono, var(--font-geist-mono), monospace)",
                }}
              >
                #{stageOrder.orderId}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11.5px] font-semibold text-[#0069E0]">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#0099FF] opacity-70" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#0099FF]" />
                </span>
                Waiting for Customer Tap...
              </span>
            </div>

            {/* Pure-White Inner QR Card */}
            <div
              className="flex w-full flex-col items-center rounded-[28px] bg-white p-5 text-center sm:p-6"
              style={{
                boxShadow:
                  "var(--shadow-float-blue, 0 14px 20px 4px rgba(4, 69, 144, 0.08))",
              }}
            >
              <p className="text-[11px] font-semibold tracking-[0.05em] text-[#6B7280] uppercase">
                {stageOrder.shopName} · Scan with Phone Camera
              </p>

              <div className="mt-1.5 flex items-baseline justify-center gap-1.5">
                <span
                  className="text-[40px] leading-none font-medium tracking-[-0.03em] text-[#0A0D12] tabular-nums sm:text-[44px]"
                  style={{
                    fontFamily:
                      "var(--font-display, var(--font-dm-sans), sans-serif)",
                  }}
                >
                  {stageOrder.amountFormatted}
                </span>
                <span className="text-[13px] font-medium text-[#6B7280]">
                  tUSDC
                </span>
              </div>

              <p className="mt-1 text-[13.5px] font-semibold text-[#535862]">
                {stageOrder.label}
              </p>

              {/* High-Contrast Scannable QR Code */}
              <div className="mt-4 rounded-[22px] border border-[#E8EAEC] bg-white p-3.5">
                <QRCodeSVG
                  value={payUrl || stageOrder.payPath}
                  size={200}
                  level="M"
                  bgColor="#FFFFFF"
                  fgColor="#0A0D12"
                  marginSize={2}
                  title={`Scan to pay ${stageOrder.amountFormatted} at ${stageOrder.shopName}`}
                />
              </div>

              <p
                className="mt-3 max-w-full truncate rounded-full bg-[#F9FAFB] px-3 py-1 text-[11px] font-medium text-[#6B7280]"
                style={{
                  fontFamily:
                    "var(--font-mono, var(--font-geist-mono), monospace)",
                }}
              >
                {payUrl || stageOrder.payPath}
              </p>
            </div>

            {/* Action Strip */}
            <div className="flex w-full flex-col gap-2">
              <button
                type="button"
                onClick={() => onPayAsCustomer(stageOrder)}
                className="inline-flex h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-[32px] px-5 text-[14.5px] font-semibold text-white transition-all duration-200 hover:-translate-y-[1px] hover:bg-[#232A38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
                style={{
                  backgroundColor: "var(--color-ink-cta, #181D27)",
                  boxShadow:
                    "var(--shadow-btn-primary, 0 1px 2px 0 rgba(10, 13, 18, 0.8), 0 0 0 1px #0A0D12)",
                }}
              >
                <Sparkles className="h-4 w-4 text-[#80BBFF]" />
                <span>Pay as Customer Here</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyPayLink()}
                  className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-[18px] bg-white px-3 text-[12.5px] font-semibold text-[#0A0D12] transition-colors hover:bg-[#F0F8FF] focus-visible:outline-2 focus-visible:outline-[#66B8FF]"
                  style={{
                    boxShadow: "0 1px 2px rgba(4, 69, 144, 0.08)",
                  }}
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#065F46]" />
                      <span className="text-[#065F46]">Copied ✓</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-[#535862]" />
                      <span>Copy Pay Link</span>
                    </>
                  )}
                </button>

                <a
                  href={payUrl || stageOrder.payPath}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-[18px] bg-white px-3 text-[12.5px] font-semibold text-[#0069E0] transition-colors hover:bg-[#F0F8FF] focus-visible:outline-2 focus-visible:outline-[#66B8FF]"
                  style={{
                    boxShadow: "0 1px 2px rgba(4, 69, 144, 0.08)",
                  }}
                >
                  <span>Open /pay Link</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>

              <button
                type="button"
                onClick={() => setStageOrder(null)}
                className="mt-0.5 cursor-pointer text-center text-[12px] font-semibold text-[#2D4A68] hover:text-[#0A0D12]"
              >
                Dismiss QR &amp; Ring Up Another Order
              </button>
            </div>
          </div>
        ) : null}

        {/* STATE 3: REAL-TIME PAID CELEBRATION */}
        {stageOrder && stageOrder.status === "paid" ? (
          <div className="my-auto flex w-full max-w-[430px] flex-col items-center gap-4 text-center">
            {/* Animated Checkmark Seal */}
            <div
              className="flex h-16 w-16 items-center justify-center rounded-full bg-[#065F46] text-white"
              style={{
                boxShadow: "0 0 0 8px rgba(16, 185, 129, 0.22)",
              }}
            >
              <Check className="h-8 w-8 stroke-[2.5]" />
            </div>

            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-[11px] font-semibold text-[#065F46]">
                <ShieldCheck className="h-3.5 w-3.5" />
                INSTANT INTEL TDX PER SETTLEMENT
              </span>
              <h2
                className="mt-2.5 text-[22px] leading-[1.2] font-medium tracking-[-0.02em] text-[#0A0D12] sm:text-[26px]"
                style={{
                  fontFamily:
                    "var(--font-display, var(--font-dm-sans), sans-serif)",
                  textWrap: "balance",
                }}
              >
                PAID — {stageOrder.amountFormatted}{" "}
                <span className="whitespace-nowrap">SETTLED ON-CHAIN ✓</span>
              </h2>
              <p className="mt-1 text-[13px] font-semibold text-[#535862]">
                {stageOrder.label} ·{" "}
                <span
                  style={{
                    fontFamily:
                      "var(--font-mono, var(--font-geist-mono), monospace)",
                  }}
                >
                  #{stageOrder.orderId}
                </span>
              </p>
            </div>

            {/* Explicit Merchant Proof Callout */}
            {stageOrder.receipt ? (
              <div
                className="w-full rounded-[24px] bg-white p-4 text-left"
                style={{
                  boxShadow:
                    "var(--shadow-float-blue, 0 14px 20px 4px rgba(4, 69, 144, 0.08))",
                }}
              >
                <div className="rounded-[16px] bg-[#D3F6E3]/65 px-3.5 py-2.5">
                  <p className="text-[12.5px] leading-[1.4] font-semibold text-[#065F46]">
                    Merchant Revenue Credited:{" "}
                    <span
                      className="tabular-nums"
                      style={{
                        fontFamily:
                          "var(--font-mono, var(--font-geist-mono), monospace)",
                      }}
                    >
                      +
                      {formatMicroUsd(
                        stageOrder.receipt.accounting.merchantNetUsdcMicro,
                      )}{" "}
                      tUSDC
                    </span>{" "}
                    (100% protected even on Free Rebate!)
                  </p>
                </div>

                {/* Customer VRF Outcome Badge */}
                {(() => {
                  const vrfBadge = getVrfOutcomeBadge(stageOrder.receipt);
                  return (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[12px] font-medium text-[#535862]">
                        Customer VRF Outcome
                      </span>
                      <span
                        className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                        style={{
                          backgroundColor: vrfBadge.bg,
                          color: vrfBadge.ink,
                        }}
                      >
                        {vrfBadge.label}
                      </span>
                    </div>
                  );
                })()}

                <p className="mt-1 text-[11.5px] font-medium text-[#6B7280]">
                  {getVrfOutcomeBadge(stageOrder.receipt).detail}
                </p>

                <div
                  className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EEF0F1] pt-2.5 text-[11.5px] text-[#535862] tabular-nums"
                  style={{
                    fontFamily:
                      "var(--font-mono, var(--font-geist-mono), monospace)",
                  }}
                >
                  <span>
                    {stageOrder.receipt.receiptNumber} ·{" "}
                    {formatLatencyMs(
                      stageOrder.receipt.telemetry.totalLatencyMs,
                    )}
                  </span>
                  <a
                    href={stageOrder.receipt.proof.explorerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#0069E0] hover:underline"
                  >
                    <span>Verify on Explorer</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            ) : null}

            <button
              type="button"
              onClick={() => setStageOrder(null)}
              className="inline-flex h-[50px] w-full cursor-pointer items-center justify-center gap-2 rounded-[32px] px-6 text-[15px] font-semibold text-white transition-all duration-200 hover:-translate-y-[1px] hover:bg-[#232A38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#66B8FF]"
              style={{
                backgroundColor: "var(--color-ink-cta, #181D27)",
                boxShadow:
                  "var(--shadow-btn-primary, 0 1px 2px 0 rgba(10, 13, 18, 0.8), 0 0 0 1px #0A0D12)",
              }}
            >
              <Plus className="h-4 w-4" />
              <span>Ring Up Next Order</span>
            </button>
          </div>
        ) : null}

        {/* STATE 4: EXPIRED ORDER */}
        {stageOrder && stageOrder.status === "expired" ? (
          <div className="my-auto flex w-full max-w-[380px] flex-col items-center rounded-[26px] bg-white p-6 text-center">
            <AlertCircle className="h-8 w-8 text-[#F26110]" />
            <h2
              className="mt-2.5 text-[20px] font-medium text-[#0A0D12]"
              style={{
                fontFamily:
                  "var(--font-display, var(--font-dm-sans), sans-serif)",
              }}
            >
              QR Bill Expired
            </h2>
            <p className="mt-1 text-[13px] font-medium text-[#535862]">
              Order #{stageOrder.orderId} ({stageOrder.amountFormatted}) passed
              its checkout window.
            </p>
            <button
              type="button"
              onClick={() => setStageOrder(null)}
              className="mt-4 inline-flex h-11 w-full cursor-pointer items-center justify-center rounded-[32px] bg-[#181D27] text-[14px] font-semibold text-white"
            >
              Ring Up Fresh Order
            </button>
          </div>
        ) : null}
      </section>

      {/* ===================================================================
          RIGHT COLUMN — Merchant Treasury, On-Chain Economics & Sales Ledger
         =================================================================== */}
      <div className="flex h-full flex-col gap-4">
        {/* 1. Merchant Revenue Vault Card */}
        <section
          aria-label="Merchant Revenue Vault"
          className="overflow-hidden rounded-[32px] border border-[#D3F6E3] bg-[#FBFEFC]"
        >
          {/* Mint Header Band */}
          <div className="bg-[#D3F6E3] px-5 pt-4 pb-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-semibold text-[#065F46]">
                Merchant Revenue Vault
              </span>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[10.5px] font-semibold text-[#065F46]">
                Intel TDX PER
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-1.5">
                <span
                  className="text-[30px] leading-none font-medium tracking-[-0.02em] text-[#0A0D12] tabular-nums"
                  style={{
                    fontFamily:
                      "var(--font-display, var(--font-dm-sans), sans-serif)",
                  }}
                >
                  {revenue?.erFormatted ?? "$0.00"}
                </span>
                <span className="text-[12.5px] font-medium text-[#065F46]">
                  tUSDC
                </span>
              </div>
              <span
                className="text-[11px] font-semibold text-[#065F46]/85 tabular-nums"
                style={{
                  fontFamily:
                    "var(--font-mono, var(--font-geist-mono), monospace)",
                }}
              >
                L1: {revenue?.l1Formatted ?? "$0.00"}
              </span>
            </div>
          </div>

          <div className="p-4">
            {/* Compact KPI Strip */}
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-[16px] bg-[#F9FAFB] px-3 py-2">
                <p className="text-[10.5px] font-semibold text-[#6B7280]">
                  Gross Volume
                </p>
                <p
                  className="mt-0.5 text-[14.5px] font-semibold text-[#0A0D12] tabular-nums"
                  style={{
                    fontFamily:
                      "var(--font-mono, var(--font-geist-mono), monospace)",
                  }}
                >
                  {revenue?.totalGrossVolumeFormatted ?? "$0.00"}
                </p>
                <p className="text-[10px] font-medium text-[#6B7280]">
                  {revenue?.totalSettledOrders ?? 0} settled orders
                </p>
              </div>

              <div className="rounded-[16px] bg-[#F9FAFB] px-3 py-2">
                <p className="text-[10.5px] font-semibold text-[#6B7280]">
                  Free Rebates Covered
                </p>
                <p
                  className="mt-0.5 text-[14.5px] font-semibold text-[#065F46] tabular-nums"
                  style={{
                    fontFamily:
                      "var(--font-mono, var(--font-geist-mono), monospace)",
                  }}
                >
                  {revenue?.totalFreeRebatesCoveredCount ?? 0}
                </p>
                <p className="text-[10px] font-medium text-[#6B7280]">
                  100% merchant protected
                </p>
              </div>
            </div>

            {/* Collapsible Withdraw Revenue to L1 */}
            <button
              type="button"
              onClick={() => setWithdrawOpen((prev) => !prev)}
              aria-expanded={withdrawOpen}
              className="mt-3 flex h-9 w-full cursor-pointer items-center justify-between rounded-[16px] bg-[#F6F7F8] px-3.5 text-[12px] font-semibold text-[#0A0D12] transition-colors hover:bg-[#EEF0F1] focus-visible:outline-2 focus-visible:outline-[#66B8FF]"
            >
              <span className="inline-flex items-center gap-1.5">
                <ArrowUpRight className="h-3.5 w-3.5 text-[#065F46]" />
                Withdraw Revenue to L1
              </span>
              <ChevronDown
                className={`h-4 w-4 text-[#6B7280] transition-transform duration-200 ${
                  withdrawOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {withdrawOpen ? (
              <div className="mt-2.5 space-y-2 rounded-[18px] border border-[#E8EAEC] bg-white p-3">
                <input
                  type="text"
                  value={withdrawDest}
                  onChange={(e) => {
                    setWithdrawDest(e.target.value);
                    setWithdrawError(null);
                  }}
                  placeholder="Destination Solana Devnet wallet..."
                  aria-label="Merchant withdrawal destination Solana wallet"
                  className="h-9 w-full rounded-[12px] border border-[#E8EAEC] bg-[#F9FAFB] px-3 text-[11.5px] font-medium text-[#0A0D12] focus:border-[#0099FF] focus:bg-white focus:outline-none"
                  style={{
                    fontFamily:
                      "var(--font-mono, var(--font-geist-mono), monospace)",
                  }}
                />

                {revenue?.merchantWallet ? (
                  <button
                    type="button"
                    onClick={() => {
                      setWithdrawDest(revenue.merchantWallet);
                      setWithdrawError(null);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#F0F8FF] px-2.5 py-1 text-[10.5px] font-semibold text-[#0069E0] hover:bg-[#CCE7FF]"
                  >
                    <Wallet className="h-3 w-3" />
                    Use Merchant L1 Wallet (
                    {truncateAddress(revenue.merchantWallet, 4, 4)})
                  </button>
                ) : null}

                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[11.5px] font-semibold text-[#6B7280]">
                      $
                    </span>
                    <input
                      type="number"
                      step="0.50"
                      min="0.01"
                      value={withdrawAmountInput}
                      onChange={(e) => setWithdrawAmountInput(e.target.value)}
                      placeholder="Amount (blank = Max)"
                      aria-label="Revenue withdrawal amount in USD"
                      className="h-9 w-full rounded-[12px] border border-[#E8EAEC] bg-[#F9FAFB] pr-2 pl-6 text-[12px] font-medium text-[#0A0D12] tabular-nums focus:border-[#0099FF] focus:bg-white focus:outline-none"
                      style={{
                        fontFamily:
                          "var(--font-mono, var(--font-geist-mono), monospace)",
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setWithdrawAmountInput("")}
                    className="h-9 cursor-pointer rounded-[12px] bg-[#F6F7F8] px-2.5 text-[11.5px] font-semibold text-[#535862] hover:bg-[#EEF0F1]"
                  >
                    Max
                  </button>
                </div>

                {withdrawError ? (
                  <p className="text-[11px] font-medium text-[#9A3412]">
                    {withdrawError}
                  </p>
                ) : null}

                {withdrawResult ? (
                  <div className="rounded-[14px] bg-[#D3F6E3] p-2.5 text-[11.5px] font-semibold text-[#065F46]">
                    <p>Withdrew {withdrawResult.amountFormatted} ✓</p>
                    <a
                      href={withdrawResult.explorerUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-[#065F46] underline"
                    >
                      View L1 TX on Explorer
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                ) : null}

                <button
                  type="button"
                  onClick={() => void handleWithdrawRevenue()}
                  disabled={
                    isWithdrawingRev ||
                    (revenue?.erMicroUsdc ?? 0) <= 0 ||
                    !isValidSolanaAddress(withdrawDest.trim())
                  }
                  className="inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-[32px] bg-[#181D27] text-[12px] font-semibold text-white hover:bg-[#232A38] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isWithdrawingRev ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Settling to Devnet L1...
                    </>
                  ) : (
                    <>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                      Send Revenue to L1 Wallet
                    </>
                  )}
                </button>
              </div>
            ) : null}
          </div>
        </section>

        {/* 2. Merchant Reward Pool & On-Chain Economics (Lilac Bento) */}
        <section
          aria-label="Reward Pool and On-Chain Economics"
          className="rounded-[32px] bg-[#F1E6FF] p-4 sm:p-5"
        >
          {/* Pool Solvency + +$50 Top-up */}
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[12px] font-semibold text-[#5B21B6]">
                Reward Pool Solvency
              </p>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span
                  className="text-[26px] leading-none font-medium tracking-[-0.02em] text-[#0A0D12] tabular-nums"
                  style={{
                    fontFamily:
                      "var(--font-display, var(--font-dm-sans), sans-serif)",
                  }}
                >
                  {formatMicroUsd(rewardPool?.balanceUsdcMicro ?? 0)}
                </span>
                <span className="text-[11.5px] font-medium text-[#5B21B6]">
                  tUSDC
                </span>
              </div>
              <p className="mt-0.5 text-[11px] font-medium text-[#6D28D9]">
                Covers ~{runwayCoffees} free coffees
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleFundPool()}
              disabled={isFundingPool}
              className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-white px-3 text-[12px] font-semibold text-[#5B21B6] transition-transform hover:-translate-y-[1px] focus-visible:outline-2 focus-visible:outline-[#66B8FF] disabled:opacity-60"
              style={{ boxShadow: "0 2px 8px rgba(91, 33, 182, 0.12)" }}
            >
              {isFundingPool ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              <span>Deposit $50</span>
            </button>
          </div>

          {poolFundProof ? (
            <div className="mt-2 flex items-center justify-between gap-2 rounded-[14px] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#065F46]">
              <span>
                +{formatMicroUsd(poolFundProof.amountMicro)} funded live ✓
              </span>
              <a
                href={poolFundProof.explorerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 text-[#0069E0] hover:underline"
              >
                TX <ExternalLink className="h-2.5 w-2.5" />
              </a>
            </div>
          ) : null}

          {poolError ? (
            <p className="mt-2 rounded-[12px] bg-[#FFF2EB] px-2.5 py-1.5 text-[11px] font-medium text-[#9A3412]">
              {poolError}
            </p>
          ) : null}

          {/* Live On-Chain Economics Switcher */}
          <div className="mt-3.5 rounded-[22px] border-2 border-white bg-[#F9F5FF] p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11.5px] font-semibold text-[#5B21B6]">
                On-Chain VRF Economics
              </p>
              <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#6D28D9]">
                {economics
                  ? `${economics.freeOddsPct}% / ${economics.stockOddsPct}% / ${economics.normalOddsPct}%`
                  : "35% / 35% / 30%"}
              </span>
            </div>

            {/* 2 Preset Cards */}
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {(["demo", "cafe"] as const).map((presetKey) => {
                const def = ECONOMICS_PRESETS[presetKey];
                const isActive = selectedPreset === presetKey;
                return (
                  <button
                    key={presetKey}
                    type="button"
                    onClick={() => {
                      setSelectedPreset(presetKey);
                      setEconomicsError(null);
                    }}
                    className="cursor-pointer rounded-[14px] bg-white p-2.5 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-[#66B8FF]"
                    style={{
                      border: isActive
                        ? "2px solid #8052FF"
                        : "2px solid transparent",
                    }}
                  >
                    <p className="text-[11.5px] font-semibold text-[#0A0D12]">
                      {presetKey === "demo" ? "Hackathon Demo" : "Real Cafe"}
                    </p>
                    <p className="mt-0.5 text-[10.5px] font-medium text-[#6D28D9]">
                      {def.freeThreshold}% Free /{" "}
                      {def.stockThreshold - def.freeThreshold}% Stock
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Promo Split Pills */}
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#535862]">
                Promo Split
              </span>
              <div className="flex items-center gap-1">
                {PROMO_SPLIT_OPTIONS.map((opt) => (
                  <button
                    key={opt.bps}
                    type="button"
                    onClick={() => setSelectedPromoBps(opt.bps)}
                    className={`cursor-pointer rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                      selectedPromoBps === opt.bps
                        ? "bg-[#5B21B6] text-white"
                        : "bg-white text-[#535862] hover:bg-[#F1E6FF]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleSaveEconomics()}
              disabled={isSavingEconomics}
              className="mt-2.5 inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-[32px] bg-[#181D27] text-[12px] font-semibold text-white transition-colors hover:bg-[#232A38] focus-visible:outline-2 focus-visible:outline-[#66B8FF] disabled:opacity-55"
            >
              {isSavingEconomics ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Updating Devnet L1...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5 text-[#BB80FF]" />
                  <span>Save On-Chain</span>
                </>
              )}
            </button>

            {economicsProof ? (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-1 rounded-[12px] bg-[#D3F6E3] px-2.5 py-1.5 text-[10.5px] font-semibold text-[#065F46]">
                <span>Synced live to Intel TDX PER at t=0s ✓</span>
                <a
                  href={economicsProof.explorerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-0.5 underline"
                >
                  {truncateAddress(economicsProof.txSignature, 4, 4)}
                  <ExternalLink className="h-2.5 w-2.5" />
                </a>
              </div>
            ) : null}

            {economicsError ? (
              <p className="mt-1.5 text-[11px] font-medium text-[#9A3412]">
                {economicsError}
              </p>
            ) : null}
          </div>
        </section>

        {/* 3. Live Orders & Payout Ledger */}
        <section
          aria-label="Live Orders and Payout Ledger"
          className="flex flex-1 flex-col rounded-[28px] border border-[#E8EAEC] bg-[#F9FAFB] p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              className="text-[15px] font-medium tracking-[-0.01em] text-[#0A0D12]"
              style={{
                fontFamily:
                  "var(--font-display, var(--font-dm-sans), sans-serif)",
              }}
            >
              Live Orders &amp; Ledger
            </h2>
            <span
              className="rounded-full bg-white px-2 py-0.5 text-[10.5px] font-semibold text-[#535862] tabular-nums"
              style={{
                fontFamily:
                  "var(--font-mono, var(--font-geist-mono), monospace)",
              }}
            >
              {dashboard?.recentOrders.length ?? 0} bills
            </span>
          </div>

          {!dashboard?.recentOrders.length ? (
            <p className="my-auto py-6 text-center text-[12px] font-medium text-[#6B7280]">
              Generated counter bills &amp; settled payouts will stream here in
              real time.
            </p>
          ) : (
            <div className="mt-2.5 flex max-h-[200px] flex-col gap-1.5 overflow-y-auto pr-0.5">
              {dashboard.recentOrders.map((ord) => {
                const isSelected = stageOrder?.orderId === ord.orderId;
                const vrf = ord.receipt ? getVrfOutcomeBadge(ord.receipt) : null;

                return (
                  <div
                    key={ord.orderId}
                    className="flex items-center justify-between gap-2 rounded-[14px] bg-white px-3 py-2 transition-all"
                    style={{
                      boxShadow: isSelected
                        ? "0 0 0 1.5px #0099FF"
                        : "0 1px 2px rgba(10, 13, 18, 0.04)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setStageOrder(ord)}
                      className="min-w-0 flex-1 cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-[#66B8FF]"
                    >
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-[12.5px] font-semibold text-[#0A0D12]">
                          {ord.label}
                        </p>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span
                          className="text-[11px] font-semibold text-[#0069E0] tabular-nums"
                          style={{
                            fontFamily:
                              "var(--font-mono, var(--font-geist-mono), monospace)",
                          }}
                        >
                          {ord.amountFormatted}
                        </span>
                        <span
                          className="rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold uppercase"
                          style={{
                            backgroundColor:
                              ord.status === "paid"
                                ? "#D3F6E3"
                                : ord.status === "pending"
                                  ? "#EBF6FF"
                                  : "#F6F7F8",
                            color:
                              ord.status === "paid"
                                ? "#065F46"
                                : ord.status === "pending"
                                  ? "#0069E0"
                                  : "#6B7280",
                          }}
                        >
                          {ord.status}
                        </span>
                        {vrf ? (
                          <span
                            className="rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold"
                            style={{
                              backgroundColor: vrf.bg,
                              color: vrf.ink,
                            }}
                          >
                            {vrf.label}
                          </span>
                        ) : null}
                      </div>
                    </button>

                    {ord.receipt ? (
                      <a
                        href={ord.receipt.proof.explorerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`View ${ord.orderId} proof on Explorer`}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F0F8FF] text-[#0069E0] hover:bg-[#CCE7FF]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
