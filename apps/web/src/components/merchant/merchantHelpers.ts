import {
  formatMicroUsd,
  type ExecutionRail,
  type MerchantOrderDTO,
  type MerchantOrderStatus,
  type ReceiptDTO,
} from "@tapmaybe/shared";

export type MerchantTabId =
  | "links"
  | "terminal"
  | "orders"
  | "treasury"
  | "rewards";

export interface OutcomeDisplayMeta {
  label: string;
  shortLabel: string;
  detail: string;
  bg: string;
  ink: string;
}

export function getOutcomeDisplayMeta(receipt: ReceiptDTO): OutcomeDisplayMeta {
  if (receipt.outcome === "free_rebate") {
    return {
      label: "100% Free Rebate",
      shortLabel: "100% Free",
      detail: `VRF Roll #${receipt.vrf.roll} · Covered by Reward Pool`,
      bg: "#D3F6E3",
      ink: "#065F46",
    };
  }

  if (receipt.outcome === "stock_nvdax") {
    return {
      label: "+$0.50 NVIDIA (NVDA)",
      shortLabel: "+$0.50 NVDAx",
      detail: "NVIDIA Corp. (NVDAx) · Magic ATA (0 SOL rent)",
      bg: "#F1E6FF",
      ink: "#5B21B6",
    };
  }

  if (receipt.outcome === "stock_netx") {
    return {
      label: "+$0.50 Cloudflare (NET)",
      shortLabel: "+$0.50 NETx",
      detail: "Cloudflare, Inc. (NETx) · Magic ATA (0 SOL rent)",
      bg: "#F1E6FF",
      ink: "#5B21B6",
    };
  }

  const contribution = formatMicroUsd(receipt.accounting.promoToPoolUsdcMicro, {
    showPlus: true,
  });

  return {
    label: "Standard Shielded",
    shortLabel: "Standard",
    detail: `${contribution} auto-contributed to Reward Pool`,
    bg: "#EBF6FF",
    ink: "#0069E0",
  };
}

export function getOrderStatusStyle(status: MerchantOrderStatus): {
  label: string;
  bg: string;
  ink: string;
  dot: string;
} {
  if (status === "paid") {
    return {
      label: "Paid",
      bg: "#D3F6E3",
      ink: "#065F46",
      dot: "#10B981",
    };
  }

  if (status === "pending") {
    return {
      label: "Pending",
      bg: "#EBF6FF",
      ink: "#0069E0",
      dot: "#0099FF",
    };
  }

  return {
    label: "Expired",
    bg: "#F6F7F8",
    ink: "#6B7280",
    dot: "#93979F",
  };
}

export function isRewardWinOrder(order: MerchantOrderDTO): boolean {
  const outcome = order.receipt?.outcome;
  return (
    outcome === "free_rebate" ||
    outcome === "stock_nvdax" ||
    outcome === "stock_netx"
  );
}

export function getRailTooltip(rail: ExecutionRail): string {
  switch (rail) {
    case "tee_per":
      return "Intel TDX Private Ephemeral Rollup";
    case "er_asia":
      return "MagicBlock Ephemeral Rollup Fast Mode";
    case "devnet_l1":
      return "Solana Devnet L1 VRF";
  }
}

export function slugifyMenuName(
  name: string,
  existingSlugs: Set<string>,
): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 36) || "item";

  if (!existingSlugs.has(base)) {
    return base;
  }

  let suffix = 2;
  while (existingSlugs.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  return `${base}-${suffix}`;
}

export function formatOrderTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  const diffMs = Date.now() - date.getTime();
  if (diffMs >= 0 && diffMs < 60_000) {
    return "Just now";
  }
  if (diffMs >= 60_000 && diffMs < 3_600_000) {
    const mins = Math.floor(diffMs / 60_000);
    return `${mins}m ago`;
  }

  return date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatFullDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
