"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { Transaction, VersionedTransaction } from "@solana/web3.js";
import {
  DEFAULT_SHOP_TAGLINE,
  DEFAULT_STOREFRONT_BRANDING,
  VRF_ODDS,
  computeEstimatedFreeCoffeesCovered,
  formatLatencyMs,
  formatMicroUsd,
  formatStockAmount,
  getStorefrontTheme,
  truncateAddress,
  type BalancesDTO,
  type CheckoutDataDTO,
  type EconomicsConfigDTO,
  type MerchantOrderDTO,
  type OutcomeKind,
  type PosStateDataDTO,
  type ReceiptDTO,
  type RewardPoolDTO,
  type StockSymbol,
  type StorefrontBrandingDTO,
  type StorefrontThemePalette,
} from "@tapmaybe/shared";
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Shield,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
  Wallet,
} from "lucide-react";
import {
  confirmWalletActivate,
  connectWalletSession,
  createIdempotencyKey,
  decodeBase64ToBytes,
  encodeBytesToBase64,
  fetchPosState,
  fetchReceipt,
  getMerchantOrder,
  isApiClientError,
  postCheckout,
  postTopUp,
  prepareWalletActivate,
} from "@/lib/api";
import {
  ReceiptVerificationDrawer,
  type VerificationDrawerTab,
} from "@/components/customer/ReceiptVerificationDrawer";
import { RewardGachaReel } from "@/components/customer/RewardGachaReel";
import {
  isSoundMuted,
  playTapStart,
  playTopUp,
  subscribeSoundMute,
  toggleSoundMuted,
  unlockAudio,
} from "@/lib/soundEffects";
import { PortfolioWithdrawModal } from "./PortfolioWithdrawModal";
import { StockLogoBadge, StockLogoIcon } from "./StockLogoBadge";
import { StorefrontIconBadge } from "./StorefrontIconBadge";

export interface MobileOrderCheckoutProps {
  orderId: string;
  initialShopName?: string;
  initialTagline?: string;
  initialBranding?: StorefrontBrandingDTO;
}

type CheckoutPhase = "loading" | "ready" | "tapping" | "paid" | "error";

const POLL_INTERVAL_MS = 900;
const POLL_MAX_ATTEMPTS = 17;

function deserializeSolanaTx(
  base64: string,
): Transaction | VersionedTransaction {
  const bytes = decodeBase64ToBytes(base64);
  try {
    let offset = 0;
    let sigCount = 0;
    let shift = 0;
    while (offset < bytes.length) {
      const byte = bytes[offset] ?? 0;
      offset += 1;
      sigCount |= (byte & 0x7f) << shift;
      if ((byte & 0x80) === 0) break;
      shift += 7;
    }
    const msgStart = offset + sigCount * 64;
    const isVersioned =
      msgStart < bytes.length && ((bytes[msgStart] ?? 0) & 0x80) !== 0;
    if (isVersioned) {
      return VersionedTransaction.deserialize(bytes);
    }
    return Transaction.from(bytes);
  } catch {
    return VersionedTransaction.deserialize(bytes);
  }
}

function serializeSignedTx(tx: Transaction | VersionedTransaction): string {
  if (tx instanceof VersionedTransaction) {
    return encodeBytesToBase64(tx.serialize());
  }
  return encodeBytesToBase64(
    tx.serialize({ requireAllSignatures: false, verifySignatures: false }),
  );
}

function getStockDisplay(symbol: StockSymbol): {
  ticker: string;
  name: string;
  accent: string;
} {
  if (symbol === "NVDAx") {
    return { ticker: "NVDA", name: "NVIDIA", accent: "#76B900" };
  }
  return { ticker: "NET", name: "Cloudflare", accent: "#F6821F" };
}

function getRevealStageStyle(
  outcome: OutcomeKind | null,
  theme: StorefrontThemePalette,
): CSSProperties {
  if (outcome === "free_rebate") {
    return {
      background:
        "linear-gradient(180deg, #E2FBEF 0%, var(--color-pastel-mint, #D3F6E3) 100%)",
    };
  }
  if (outcome === "stock_nvdax" || outcome === "stock_netx") {
    return {
      background:
        "linear-gradient(180deg, #F6EEFF 0%, var(--color-pastel-lilac, #F1E6FF) 100%)",
    };
  }
  return {
    background: theme.stageGradient,
  };
}

export function MobileOrderCheckout({
  orderId,
  initialShopName,
  initialTagline,
  initialBranding,
}: MobileOrderCheckoutProps) {
  const wallet = useWallet();
  const { setVisible } = useWalletModal();
  const [mounted, setMounted] = useState(false);
  const [muted, setMuted] = useState(false);

  const connectedWalletAddress =
    mounted && wallet.connected && wallet.publicKey
      ? wallet.publicKey.toBase58()
      : null;

  const [phase, setPhase] = useState<CheckoutPhase>("loading");
  const [pendingOutcome, setPendingOutcome] = useState<OutcomeKind | null>(
    null,
  );
  const [order, setOrder] = useState<MerchantOrderDTO | null>(null);
  const [orderTagline, setOrderTagline] = useState<string>(
    initialTagline ?? DEFAULT_SHOP_TAGLINE,
  );
  const [orderBranding, setOrderBranding] = useState<StorefrontBrandingDTO>(
    initialBranding ?? DEFAULT_STOREFRONT_BRANDING,
  );
  const [rewardPool, setRewardPool] = useState<RewardPoolDTO | null>(null);
  const [economics, setEconomics] = useState<EconomicsConfigDTO | null>(null);
  const [posState, setPosState] = useState<PosStateDataDTO | null>(null);
  const [receipt, setReceipt] = useState<ReceiptDTO | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isNotFound, setIsNotFound] = useState(false);

  const [isTopUpLoading, setIsTopUpLoading] = useState(false);
  const [topUpToast, setTopUpToast] = useState<string | null>(null);
  const [isActivatingWallet, setIsActivatingWallet] = useState(false);
  const [isWalletSyncing, setIsWalletSyncing] = useState(false);
  const [rewardsExpanded, setRewardsExpanded] = useState(false);
  const [portfolioOpen, setPortfolioOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<VerificationDrawerTab>("stack");
  const [reloadNonce, setReloadNonce] = useState(0);

  const inFlightRef = useRef(false);
  const pendingCheckoutRef = useRef<CheckoutDataDTO | null>(null);
  const gachaSafetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollTokenRef = useRef(0);
  const syncedWalletRef = useRef<string | null>(null);

  useEffect(() => {
    setMounted(true);
    setMuted(isSoundMuted());
    return subscribeSoundMute(setMuted);
  }, []);

  const stopReceiptPolling = useCallback(() => {
    pollTokenRef.current += 1;
    if (pollTimerRef.current !== null) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const startReceiptPolling = useCallback(
    (receiptId: string) => {
      stopReceiptPolling();
      const token = pollTokenRef.current;
      let attempts = 0;

      const tick = async () => {
        if (pollTokenRef.current !== token) return;
        attempts += 1;

        try {
          const { receipt: updated } = await fetchReceipt(receiptId);
          if (pollTokenRef.current !== token) return;
          setReceipt(updated);
          if (updated.proof.explorerStatus !== "committing") {
            return;
          }
        } catch {
          // Continue polling cleanly
        }

        if (attempts < POLL_MAX_ATTEMPTS && pollTokenRef.current === token) {
          pollTimerRef.current = setTimeout(tick, POLL_INTERVAL_MS);
        }
      };

      pollTimerRef.current = setTimeout(tick, POLL_INTERVAL_MS);
    },
    [stopReceiptPolling],
  );

  const refreshPosState = useCallback(async () => {
    try {
      const next = await fetchPosState();
      setPosState(next);
    } catch {
      // Non-fatal refresh
    }
  }, []);

  // Initial parallel load of Order + Customer Session/Balances
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      setPhase("loading");
      setErrorMessage(null);
      setIsNotFound(false);

      try {
        const [orderRes, stateRes] = await Promise.all([
          getMerchantOrder(orderId, controller.signal),
          fetchPosState(undefined, controller.signal),
        ]);
        if (!active) return;

        setOrder(orderRes.order);
        setOrderTagline(
          orderRes.tagline ?? stateRes.tagline ?? DEFAULT_SHOP_TAGLINE,
        );
        setOrderBranding(
          orderRes.branding ??
            stateRes.branding ??
            DEFAULT_STOREFRONT_BRANDING,
        );
        setRewardPool(orderRes.rewardPool);
        setEconomics(orderRes.economics);
        setPosState(stateRes);

        if (orderRes.order.status === "paid") {
          setPhase("paid");
          if (orderRes.order.receipt) {
            setReceipt(orderRes.order.receipt);
            if (orderRes.order.receipt.proof.explorerStatus === "committing") {
              startReceiptPolling(orderRes.order.receipt.id);
            }
          }
        } else if (orderRes.order.status === "expired") {
          setPhase("error");
          setErrorMessage(
            "This payment QR has expired. Ask the cashier for a fresh QR code.",
          );
        } else {
          setPhase("ready");
        }
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        if (isApiClientError(err)) {
          if (err.code === "ORDER_NOT_FOUND") {
            setIsNotFound(true);
          }
          setErrorMessage(err.message);
        } else {
          setErrorMessage("Could not load payment bill. Please retry.");
        }
        setPhase("error");
      }
    }

    void load();

    return () => {
      active = false;
      controller.abort();
      stopReceiptPolling();
    };
  }, [orderId, reloadNonce, startReceiptPolling, stopReceiptPolling]);

  // Bind connected Solana wallet as user identity
  useEffect(() => {
    if (!connectedWalletAddress) {
      syncedWalletRef.current = null;
      setIsWalletSyncing(false);
      return;
    }
    if (syncedWalletRef.current === connectedWalletAddress) return;
    syncedWalletRef.current = connectedWalletAddress;

    let cancelled = false;
    setIsWalletSyncing(true);
    async function bind() {
      try {
        const next = await connectWalletSession(connectedWalletAddress!);
        if (!cancelled) {
          setPosState(next);
        }
      } catch {
        syncedWalletRef.current = null;
      } finally {
        if (!cancelled) {
          setIsWalletSyncing(false);
        }
      }
    }
    void bind();

    return () => {
      cancelled = true;
    };
  }, [connectedWalletAddress]);

  const isWalletConnected = Boolean(connectedWalletAddress);
  const rawSession = posState?.session ?? null;
  const isWalletBound = Boolean(
    connectedWalletAddress &&
      rawSession?.mode === "wallet" &&
      rawSession.walletAddress === connectedWalletAddress,
  );
  const walletSyncing = Boolean(
    connectedWalletAddress && (isWalletSyncing || !isWalletBound),
  );
  const session = isWalletBound ? rawSession : null;
  const balances = isWalletBound ? (posState?.balances ?? null) : null;
  const proofOfWork = posState?.proofOfWork ?? null;
  const needsActivation = Boolean(
    isWalletConnected && !walletSyncing && session?.needsWalletActivation,
  );
  const insufficientBalance = Boolean(
    isWalletConnected &&
      order &&
      balances &&
      balances.usdcMicro < order.amountMicroUsdc,
  );
  const isAtBalanceCap = Boolean(
    balances && session && balances.usdcMicro >= session.maxBalanceUsdcMicro,
  );

  const handleTopUp = async () => {
    if (isTopUpLoading || !connectedWalletAddress) return;
    setIsTopUpLoading(true);
    setErrorMessage(null);
    try {
      const result = await postTopUp({ walletAddress: connectedWalletAddress });
      setPosState((prev) =>
        prev
          ? {
              ...prev,
              balances: {
                ...prev.balances,
                usdcMicro: result.newBalanceUsdcMicro,
              },
              session: {
                ...prev.session,
                topUpsRemainingInWindow: result.topUpsRemainingInWindow,
              },
            }
          : prev,
      );
      playTopUp();
      setTopUpToast(
        `${formatMicroUsd(result.creditedUsdcMicro, { showPlus: true })} added`,
      );
      setTimeout(() => setTopUpToast(null), 2600);
    } catch (err) {
      if (isApiClientError(err)) {
        setErrorMessage(err.message);
      }
    } finally {
      setIsTopUpLoading(false);
    }
  };

  const handleActivateWallet = async () => {
    if (isActivatingWallet || !connectedWalletAddress || !wallet.signTransaction) {
      return;
    }
    setIsActivatingWallet(true);
    setErrorMessage(null);
    try {
      const prepared = await prepareWalletActivate(connectedWalletAddress);
      const l1Tx = deserializeSolanaTx(prepared.l1TransactionBase64);
      const signedL1 = await wallet.signTransaction(l1Tx);
      const signedL1TxBase64 = serializeSignedTx(signedL1);

      let signedErApproveTxBase64: string | undefined;
      if (prepared.erApproveTransactionBase64) {
        const erTx = deserializeSolanaTx(prepared.erApproveTransactionBase64);
        const signedEr = await wallet.signTransaction(erTx);
        signedErApproveTxBase64 = serializeSignedTx(signedEr);
      }

      const next = await confirmWalletActivate({
        walletAddress: connectedWalletAddress,
        signedL1TxBase64,
        signedErApproveTxBase64,
      });
      setPosState(next);
    } catch (err) {
      setErrorMessage(
        isApiClientError(err)
          ? err.message
          : "Wallet setup was cancelled. Tap Enable 1-Tap Shielded Checkout to retry.",
      );
    } finally {
      setIsActivatingWallet(false);
    }
  };

  const handleGachaComplete = useCallback(() => {
    if (gachaSafetyTimerRef.current !== null) {
      clearTimeout(gachaSafetyTimerRef.current);
      gachaSafetyTimerRef.current = null;
    }

    const result = pendingCheckoutRef.current;
    if (!result) return;
    pendingCheckoutRef.current = null;

    setReceipt((prev) =>
      prev &&
      prev.id === result.receipt.id &&
      prev.proof.explorerStatus === "committed"
        ? prev
        : result.receipt,
    );
    setRewardPool(result.pool);
    setPosState((prev) =>
      prev
        ? {
            ...prev,
            balances: result.balances,
            pool: result.pool,
          }
        : prev,
    );
    if (result.order) {
      setOrder(result.order);
    } else {
      setOrder((prev) =>
        prev
          ? { ...prev, status: "paid", receipt: result.receipt }
          : prev,
      );
    }
    setPendingOutcome(null);
    setPhase("paid");
    inFlightRef.current = false;
  }, []);

  const handlePayOrder = async () => {
    if (!order || inFlightRef.current || isActivatingWallet || walletSyncing) {
      return;
    }
    if (!isWalletConnected) {
      setVisible(true);
      return;
    }
    if (needsActivation) {
      await handleActivateWallet();
      return;
    }
    if (insufficientBalance) {
      await handleTopUp();
      return;
    }

    unlockAudio();
    playTapStart();
    inFlightRef.current = true;
    pendingCheckoutRef.current = null;
    setPendingOutcome(null);
    setPhase("tapping");
    setErrorMessage(null);

    try {
      const result = await postCheckout({
        orderId: order.orderId,
        idempotencyKey: createIdempotencyKey(),
      });

      pendingCheckoutRef.current = result;
      setPendingOutcome(result.receipt.outcome);

      // Start L1 proof polling immediately in background while gacha reel decelerates
      if (result.receipt.proof.explorerStatus === "committing") {
        startReceiptPolling(result.receipt.id);
      }

      if (gachaSafetyTimerRef.current !== null) {
        clearTimeout(gachaSafetyTimerRef.current);
      }
      gachaSafetyTimerRef.current = setTimeout(() => {
        handleGachaComplete();
      }, 4200);
    } catch (err) {
      pendingCheckoutRef.current = null;
      setPendingOutcome(null);
      inFlightRef.current = false;
      if (isApiClientError(err)) {
        if (err.code === "ORDER_ALREADY_PAID") {
          try {
            const latest = await getMerchantOrder(order.orderId);
            setOrder(latest.order);
            if (latest.order.receipt) {
              setReceipt(latest.order.receipt);
            }
            setPhase("paid");
            return;
          } catch {
            // Fall through to error message
          }
        }
        setErrorMessage(err.message);
      } else {
        setErrorMessage("Payment did not complete. Tap again to retry.");
      }
      setPhase("ready");
    }
  };

  const handleBalancesUpdated = (nextBalances: BalancesDTO) => {
    setPosState((prev) =>
      prev ? { ...prev, balances: nextBalances } : prev,
    );
  };

  const freePct =
    economics?.freeOddsPct ?? rewardPool?.odds.freePct ?? VRF_ODDS.freePct;
  const stockPct =
    economics?.stockOddsPct ?? rewardPool?.odds.stockPct ?? VRF_ODDS.stockPct;
  const normalPct =
    economics?.normalOddsPct ?? rewardPool?.odds.normalPct ?? VRF_ODDS.normalPct;

  const poolBalanceFormatted = rewardPool
    ? formatMicroUsd(rewardPool.balanceUsdcMicro)
    : "$500.00";
  const estimatedFreeOrders = rewardPool
    ? (rewardPool.estimatedFreeCoffeesCovered ??
      computeEstimatedFreeCoffeesCovered(rewardPool.balanceUsdcMicro))
    : 100;

  const usdcDisplay = balances ? formatMicroUsd(balances.usdcMicro) : "$0.00";
  const nvdaxHolding = balances?.holdings.nvdax ?? null;
  const netxHolding = balances?.holdings.netx ?? null;
  const activeBranding =
    orderBranding ?? posState?.branding ?? DEFAULT_STOREFRONT_BRANDING;
  const theme = getStorefrontTheme(activeBranding.accentTheme);
  const storefrontPath = `/s/${activeBranding.slug || DEFAULT_STOREFRONT_BRANDING.slug}`;
  const showRewardTeaser = activeBranding.showRewardTeaser !== false;
  const welcomeNote = activeBranding.welcomeNote?.trim() ?? "";

  return (
    <div
      className="min-h-dvh w-full overflow-x-clip transition-colors duration-300"
      style={{ background: theme.pageBackground }}
    >
      <div className="mx-auto flex min-h-dvh w-full max-w-[460px] flex-col gap-4 px-4 py-4">
        {/* Clean Pure Branded Mobile Checkout Top Bar */}
        <header
          className="flex h-[56px] items-center justify-between gap-2 rounded-[32px] border border-[#F4F5F6] bg-white px-3.5"
          style={{
            boxShadow:
              "var(--shadow-nav, 0 1px 1px #F4F5F6, 0 8px 24px -8px rgba(4, 69, 144, 0.06))",
          }}
        >
          <Link
            href={storefrontPath}
            className="flex min-w-0 shrink items-center gap-2 focus-visible:outline-2 focus-visible:outline-[#66B8FF]"
          >
            <StorefrontIconBadge
              icon={activeBranding.icon}
              themeId={activeBranding.accentTheme}
              size="xs"
            />
            <span
              className="truncate text-[14.5px] font-medium tracking-[-0.02em] text-[#0A0D12] sm:text-[15.5px]"
              style={{
                fontFamily:
                  "var(--font-display, var(--font-dm-sans), sans-serif)",
              }}
            >
              {order?.shopName ??
                posState?.shopName ??
                initialShopName ??
                "TapMaybe Cafe"}
            </span>
          </Link>

          <button
            type="button"
            onClick={() => {
              setDrawerTab("stack");
              setDrawerOpen(true);
            }}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full px-2 py-1 text-[10.5px] font-semibold whitespace-nowrap transition-opacity hover:opacity-90 sm:gap-1.5 sm:px-2.5 sm:text-[11px]"
            style={{
              backgroundColor: theme.softBg,
              color: theme.badgeText,
            }}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
            <span>
              Verified<span className="hidden sm:inline"> · &lt;1s</span>
            </span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMuted(toggleSoundMuted())}
              aria-label={muted ? "Unmute sound effects" : "Mute sound effects"}
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F6F7F8] text-[#535862] transition-colors hover:bg-[#EEF0F1] hover:text-[#0A0D12]"
            >
              {mounted && muted ? (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            {connectedWalletAddress ? (
              <button
                type="button"
                onClick={() => setVisible(true)}
                className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[#F6F7F8] px-2.5 text-[11px] font-semibold text-[#0A0D12]"
                style={{
                  fontFamily:
                    "var(--font-mono, var(--font-geist-mono), monospace)",
                }}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
                {truncateAddress(connectedWalletAddress, 3, 3)}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setVisible(true)}
                aria-label="Connect Solana Wallet"
                className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[#181D27] px-2.5 text-[11.5px] font-semibold text-white"
              >
                <Wallet className="h-3.5 w-3.5 text-white/90" aria-hidden="true" />
                <span>Connect</span>
              </button>
            )}
          </div>
        </header>

        {/* LOADING SKELETON */}
        {phase === "loading" ? (
          <div className="space-y-4">
            <div className="h-[190px] animate-pulse rounded-[32px] bg-white/90" />
            <div className="h-[340px] animate-pulse rounded-[32px] bg-[#CCE7FF]/75" />
          </div>
        ) : null}

        {/* NOT FOUND / HARD ERROR */}
        {phase === "error" && (!order || isNotFound) ? (
          <section className="flex flex-col items-center rounded-[32px] border border-[#F4F5F6] bg-white p-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FFF2EB]">
              <AlertCircle className="h-6 w-6 text-[#F26110]" />
            </div>
            <h1
              className="mt-3 text-[22px] font-medium text-[#0A0D12]"
              style={{
                fontFamily:
                  "var(--font-display, var(--font-dm-sans), sans-serif)",
              }}
            >
              {isNotFound ? "Order Not Found" : "Bill Unavailable"}
            </h1>
            <p className="mt-1.5 text-[13.5px] font-medium text-[#535862]">
              {errorMessage ??
                "This payment bill could not be located at the counter."}
            </p>
            <div className="mt-5 flex w-full flex-col gap-2">
              {!isNotFound ? (
                <button
                  type="button"
                  onClick={() => setReloadNonce((n) => n + 1)}
                  className="genie-btn-obsidian h-12 w-full text-[14.5px]"
                >
                  <RefreshCw className="h-4 w-4" />
                  Retry Loading Bill
                </button>
              ) : null}
              <Link
                href={storefrontPath}
                className={`inline-flex h-12 w-full items-center justify-center gap-2 rounded-[32px] text-[14.5px] font-semibold ${
                  isNotFound
                    ? "bg-[#181D27] text-white"
                    : "bg-[#F6F7F8] text-[#0A0D12]"
                }`}
              >
                <ArrowLeft className="h-4 w-4" />
                Visit Store Page
              </Link>
            </div>
          </section>
        ) : null}

        {/* MAIN BILL + CHECKOUT FLOW */}
        {order && phase !== "loading" ? (
          <>
            {/* Calm Merchant Order Summary Card */}
            <section
              aria-label="Order Summary"
              className="rounded-[32px] border border-[#F4F5F6] bg-white p-5"
              style={{
                boxShadow:
                  "var(--shadow-nav, 0 1px 1px #F4F5F6, 0 8px 24px -8px rgba(4, 69, 144, 0.06))",
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h1
                    className="truncate text-[22px] leading-[1.2] font-medium tracking-[-0.02em] text-[#0A0D12]"
                    style={{
                      fontFamily:
                        "var(--font-display, var(--font-dm-sans), sans-serif)",
                    }}
                  >
                    {order.shopName}
                  </h1>
                  <p className="mt-1 inline-flex items-center gap-1.5 text-[12px] font-medium text-[#535862]">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#10B981]" />
                    <span className="truncate">
                      {orderTagline || "Instant Rewards Enabled"}
                    </span>
                  </p>
                </div>

                <span
                  className="shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold"
                  style={{
                    backgroundColor:
                      order.status === "paid"
                        ? "#D3F6E3"
                        : order.status === "expired"
                          ? "#FFF2EB"
                          : theme.softBg,
                    color:
                      order.status === "paid"
                        ? "#065F46"
                        : order.status === "expired"
                          ? "#9A3412"
                          : theme.badgeText,
                  }}
                >
                  {order.status === "paid"
                    ? "Paid ✓"
                    : order.status === "expired"
                      ? "Expired"
                      : "Open Bill"}
                </span>
              </div>

              {welcomeNote ? (
                <p
                  className="mt-3 rounded-[14px] border px-3 py-2 text-[12px] leading-[1.45] font-medium text-[#535862]"
                  style={{
                    backgroundColor: theme.softBg,
                    borderColor: theme.softBorder,
                  }}
                >
                  {welcomeNote}
                </p>
              ) : null}

              {/* Itemized Line Items */}
              <div className="mt-4 rounded-[20px] bg-[#F9FAFB] p-3.5">
                {order.items.length > 0 ? (
                  <div className="space-y-1.5">
                    {order.items.map((item, index) => (
                      <div
                        key={`${item.name}-${index}`}
                        className="flex items-center justify-between gap-2 text-[13.5px]"
                      >
                        <span className="truncate font-medium text-[#535862]">
                          {item.quantity}x {item.name}
                        </span>
                        <span
                          className="shrink-0 font-semibold text-[#0A0D12] tabular-nums"
                          style={{
                            fontFamily:
                              "var(--font-mono, var(--font-geist-mono), monospace)",
                          }}
                        >
                          {formatMicroUsd(
                            item.quantity * item.unitPriceMicroUsdc,
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 text-[13.5px]">
                    <span className="font-medium text-[#535862]">
                      {order.label}
                    </span>
                    <span
                      className="font-semibold text-[#0A0D12] tabular-nums"
                      style={{
                        fontFamily:
                          "var(--font-mono, var(--font-geist-mono), monospace)",
                      }}
                    >
                      {order.amountFormatted}
                    </span>
                  </div>
                )}

                <div className="mt-3 flex items-baseline justify-between border-t border-[#E8EAEC] pt-3">
                  <span className="text-[12.5px] font-medium text-[#535862]">
                    Total Due ·{" "}
                    <span
                      style={{
                        fontFamily:
                          "var(--font-mono, var(--font-geist-mono), monospace)",
                      }}
                    >
                      #{order.orderId}
                    </span>
                  </span>
                  <span
                    className="text-[32px] leading-none font-medium tracking-[-0.03em] text-[#0A0D12] tabular-nums"
                    style={{
                      fontFamily:
                        "var(--font-display, var(--font-dm-sans), sans-serif)",
                    }}
                  >
                    {order.amountFormatted}
                  </span>
                </div>
              </div>

              {/* Calm Lilac Reward Teaser (Progressive Disclosure) */}
              {showRewardTeaser ? (
              <div className="mt-3.5 rounded-[18px] border border-[#F1E6FF] bg-[#F9F5FF] p-3">
                <div className="flex items-start gap-2">
                  <Sparkles
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8052FF]"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] leading-[1.4] font-medium text-[#0A0D12]">
                      Every tap can win{" "}
                      <span className="font-semibold text-[#065F46]">
                        100% Free
                      </span>{" "}
                      or{" "}
                      <span className="font-semibold text-[#5B21B6]">
                        NVDA / NET shares
                      </span>
                    </p>
                    <button
                      type="button"
                      onClick={() => setRewardsExpanded((v) => !v)}
                      aria-expanded={rewardsExpanded}
                      className="mt-1 inline-flex cursor-pointer items-center gap-1 text-[11.5px] font-semibold text-[#6D28D9]"
                    >
                      <span>
                        How rewards work · Pool {poolBalanceFormatted}
                      </span>
                      <ChevronDown
                        className={`h-3 w-3 transition-transform ${
                          rewardsExpanded ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {rewardsExpanded ? (
                  <div className="mt-2.5 space-y-2 border-t border-[#F1E6FF] pt-2.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                      <span className="rounded-full bg-[#D3F6E3] px-2 py-0.5 text-[#065F46]">
                        {freePct}% Free
                      </span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[#6D28D9]">
                        {stockPct}% Stock
                      </span>
                      <span className="rounded-full bg-[#EBF6FF] px-2 py-0.5 text-[#0069E0]">
                        {normalPct}% Standard
                      </span>
                    </div>
                    <p className="text-[11px] font-medium text-[#6B7280]">
                      Reward pool covers ~{estimatedFreeOrders} free orders ·
                      Verifiably fair on Solana.
                    </p>
                  </div>
                ) : null}
              </div>
              ) : null}
            </section>

            {/* Focused Payment & Celebration Sheet (Pastel Bento) */}
            <section
              aria-label="TapMaybe Card Checkout"
              className="flex flex-col gap-4 rounded-[32px] p-4 transition-colors duration-[450ms] sm:p-5"
              style={getRevealStageStyle(
                phase === "paid" && receipt ? receipt.outcome : null,
                theme,
              )}
            >
              {/* Glossy 3D Branded TapMaybe Card (Compact when Tapping or Paid so Gacha Reel / Reveal gets 100% Spotlight) */}
              {phase === "paid" || phase === "tapping" ? (
                <div
                  className="flex items-center justify-between gap-2 rounded-[20px] px-4 py-3 text-white"
                  style={{
                    background: theme.cardGradient,
                    border: `1px solid ${theme.cardBorder}`,
                    boxShadow: `inset 0 2px 1px 0 ${theme.cardSheen}`,
                  }}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-semibold">
                      TapMaybe Card
                    </span>
                    <span className="text-white/45">·</span>
                    <span
                      className="text-[15px] font-medium tabular-nums"
                      style={{
                        fontFamily:
                          "var(--font-mono, var(--font-geist-mono), monospace)",
                      }}
                    >
                      {usdcDisplay}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPortfolioOpen(true)}
                    className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full bg-white/20 px-2.5 text-[11px] font-semibold text-white"
                  >
                    <span>Wallet</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <div
                  className="genie-card-3d flex min-h-[196px] w-full flex-col justify-between p-4 text-white"
                  style={{
                    background: theme.cardGradient,
                    border: `1px solid ${theme.cardBorder}`,
                    boxShadow: `inset 0 2px 1px 0 ${theme.cardSheen}, ${theme.cardShadow}`,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="text-[14px] font-medium text-white"
                        style={{
                          fontFamily:
                            "var(--font-display, var(--font-dm-sans), sans-serif)",
                        }}
                      >
                        TapMaybe Card
                      </span>
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-white"
                        style={{
                          backgroundColor: "rgba(255, 255, 255, 0.18)",
                          border: "1px solid rgba(255, 255, 255, 0.28)",
                        }}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{
                            backgroundColor:
                              !isWalletConnected || walletSyncing || needsActivation
                                ? "#FFF2BE"
                                : "#A8ECC7",
                          }}
                        />
                        {!isWalletConnected
                          ? "Wallet Required"
                          : walletSyncing
                            ? "Syncing"
                            : needsActivation
                              ? "Setup"
                              : "Ready"}
                      </span>
                    </div>

                    {isWalletConnected && !walletSyncing ? (
                      <button
                        type="button"
                        onClick={() => void handleTopUp()}
                        disabled={isTopUpLoading || isAtBalanceCap}
                        className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-white px-2.5 text-[11px] font-semibold text-[#0A0D12] disabled:opacity-60"
                      >
                        {isTopUpLoading ? (
                          <Loader2 className="h-3 w-3 animate-spin text-[#0069E0]" />
                        ) : topUpToast ? (
                          <Check className="h-3 w-3 text-[#065F46]" />
                        ) : null}
                        <span>
                          {isAtBalanceCap
                            ? "Max $250"
                            : topUpToast ?? "+ Add $25"}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setVisible(true)}
                        className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-white px-2.5 text-[11px] font-semibold text-[#0A0D12]"
                      >
                        <Wallet className="h-3 w-3" aria-hidden="true" />
                        <span>Connect</span>
                      </button>
                    )}
                  </div>

                  <div className="my-2.5 flex items-end justify-between">
                    {!isWalletConnected ? (
                      <div>
                        <p className="text-[11px] font-medium text-white/80">
                          Wallet Identity
                        </p>
                        <p
                          className="mt-1 text-[24px] leading-tight font-medium tracking-[-0.02em] text-white"
                          style={{
                            fontFamily:
                              "var(--font-display, var(--font-dm-sans), sans-serif)",
                          }}
                        >
                          Connect Wallet
                        </p>
                        <p className="mt-0.5 text-[11.5px] font-medium text-white/80">
                          Your Solana wallet holds your balance &amp; stock
                          rewards
                        </p>
                      </div>
                    ) : walletSyncing ? (
                      <div className="flex items-center gap-2 py-2 text-[18px] font-medium text-white">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Syncing wallet balance...</span>
                      </div>
                    ) : (
                      <div>
                        <p className="text-[11px] font-medium text-white/80">
                          {connectedWalletAddress
                            ? `Wallet · ${truncateAddress(connectedWalletAddress, 4, 4)}`
                            : "Connected Wallet"}
                        </p>
                        <div className="mt-1 flex items-baseline gap-1.5">
                          <span
                            className="text-[34px] leading-none font-medium tracking-[-0.02em] text-white tabular-nums"
                            style={{
                              fontFamily:
                                "var(--font-display, var(--font-dm-sans), sans-serif)",
                            }}
                          >
                            {usdcDisplay}
                          </span>
                          <span className="text-[11.5px] font-medium text-white/65">
                            USDC
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        isWalletConnected
                          ? setPortfolioOpen(true)
                          : setVisible(true)
                      }
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold text-white"
                      style={{
                        backgroundColor: "rgba(10, 13, 18, 0.22)",
                        border: "1px solid rgba(255, 255, 255, 0.24)",
                      }}
                    >
                      <StockLogoIcon symbol="NVDAx" size={12} color="#9AE62E" />
                      <span>NVDA</span>
                      <span
                        className="text-[#E1F1FF] tabular-nums"
                        style={{
                          fontFamily:
                            "var(--font-mono, var(--font-geist-mono), monospace)",
                        }}
                      >
                        {isWalletConnected
                          ? formatMicroUsd(nvdaxHolding?.usdValueMicro ?? 0)
                          : "—"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        isWalletConnected
                          ? setPortfolioOpen(true)
                          : setVisible(true)
                      }
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold text-white"
                      style={{
                        backgroundColor: "rgba(10, 13, 18, 0.22)",
                        border: "1px solid rgba(255, 255, 255, 0.24)",
                      }}
                    >
                      <StockLogoIcon symbol="NETx" size={13} color="#FF9A3C" />
                      <span>NET</span>
                      <span
                        className="text-[#E1F1FF] tabular-nums"
                        style={{
                          fontFamily:
                            "var(--font-mono, var(--font-geist-mono), monospace)",
                        }}
                      >
                        {isWalletConnected
                          ? formatMicroUsd(netxHolding?.usdValueMicro ?? 0)
                          : "—"}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* Error banner if any */}
              {errorMessage && phase !== "paid" ? (
                <div className="flex items-start gap-2.5 rounded-[20px] bg-white p-3.5 text-[#9A3412]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F26110]" />
                  <p className="text-[12.5px] font-medium">{errorMessage}</p>
                </div>
              ) : null}

              {/* LIVE 60FPS HORIZONTAL PRIZE REEL GACHA */}
              {phase === "tapping" ? (
                <RewardGachaReel
                  compact
                  resolvedOutcome={pendingOutcome}
                  orderPriceText={order.amountFormatted}
                  onComplete={handleGachaComplete}
                />
              ) : null}

              {/* READY THUMB-ZONE CTA */}
              {phase === "ready" && order.status === "pending" ? (
                !isWalletConnected ? (
                  <div className="flex flex-col items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setVisible(true)}
                      className="genie-btn-obsidian h-[56px] w-full text-[15.5px]"
                    >
                      <Wallet className="h-4 w-4" aria-hidden="true" />
                      <span>Connect Solana Wallet</span>
                    </button>
                    <p className="text-center text-[11.5px] font-medium text-[#2D4A68]">
                      Your wallet is your identity · Free $25 Devnet USDC on
                      1-time setup
                    </p>
                  </div>
                ) : walletSyncing ? (
                  <button
                    type="button"
                    disabled
                    className="genie-btn-obsidian h-[54px] w-full text-[15px] opacity-80"
                  >
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Loading wallet balance...</span>
                  </button>
                ) : needsActivation ? (
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => void handleActivateWallet()}
                      disabled={isActivatingWallet}
                      className="genie-btn-obsidian h-[54px] w-full text-[15px]"
                    >
                      {isActivatingWallet ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ShieldCheck className="h-4 w-4" />
                      )}
                      <span>
                        {isActivatingWallet
                          ? "Enabling 1-Tap Checkout..."
                          : "Enable 1-Tap Shielded Checkout"}
                      </span>
                    </button>
                    <p className="text-center text-[11.5px] font-medium text-[#2D4A68]">
                      1 free signature (0 SOL gas) · Auto-funds $25.00 test USDC
                    </p>
                  </div>
                ) : insufficientBalance ? (
                  <button
                    type="button"
                    onClick={() => void handleTopUp()}
                    disabled={isTopUpLoading}
                    className="genie-btn-obsidian h-[54px] w-full text-[15px]"
                  >
                    {isTopUpLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
                    <span>Add $25.00 Test Balance</span>
                  </button>
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handlePayOrder()}
                      className="genie-btn-obsidian h-[56px] w-full text-[16px]"
                    >
                      <span className="genie-btn-roll-wrap">
                        <span className="genie-btn-roll-text">
                          Pay {order.amountFormatted}
                        </span>
                      </span>
                    </button>
                    <p className="text-center text-[12px] font-medium text-[#2D4A68]">
                      Instant private payment · Zero wallet pop-ups
                    </p>
                  </div>
                )
              ) : null}

              {/* OUTCOME CELEBRATION REVEALS WHEN PAID */}
              {phase === "paid" && receipt ? (
                <div className="space-y-3">
                  {/* Outcome A: 100% Free Rebate */}
                  {receipt.outcome === "free_rebate" ? (
                    <div className="stage-free-glow relative rounded-[24px] bg-white p-5 text-center">
                      <div className="flex justify-center">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#D3F6E3] px-3 py-0.5 text-[11.5px] font-semibold text-[#065F46]">
                          <Sparkles className="h-3 w-3" />
                          On the house
                        </span>
                      </div>
                      <div className="odometer-drop-free mt-3 justify-center">
                        <span
                          className="odometer-old-price text-[20px] font-medium"
                          style={{
                            fontFamily:
                              "var(--font-display, var(--font-dm-sans), sans-serif)",
                          }}
                        >
                          {formatMicroUsd(
                            receipt.accounting.itemPriceUsdcMicro,
                          )}
                        </span>
                        <span
                          className="odometer-new-price text-[42px] leading-none font-medium"
                          style={{
                            fontFamily:
                              "var(--font-display, var(--font-dm-sans), sans-serif)",
                          }}
                        >
                          $0.00
                        </span>
                      </div>
                      <p
                        className="mt-2 text-[18px] font-medium text-[#0A0D12]"
                        style={{
                          fontFamily:
                            "var(--font-display, var(--font-dm-sans), sans-serif)",
                        }}
                      >
                        $0.00 — On the house!
                      </p>
                      <p className="mt-1 text-[12.5px] font-medium text-[#535862]">
                        Your order is 100% free, covered by {order.shopName}
                        &apos;s reward pool.
                      </p>
                    </div>
                  ) : null}

                  {/* Outcome B: 3D Metallic Stock Bonus Card */}
                  {(receipt.outcome === "stock_nvdax" ||
                    receipt.outcome === "stock_netx") &&
                  receipt.stockReward ? (
                    <div className="space-y-2.5">
                      {(() => {
                        const info = getStockDisplay(
                          receipt.stockReward.symbol,
                        );
                        return (
                          <>
                            <div className="equity-flip-scene">
                              <div className="genie-card-stock equity-flip-card rounded-[22px] p-4 text-white">
                                <div className="flex items-center gap-3">
                                  <StockLogoBadge
                                    symbol={receipt.stockReward.symbol}
                                    size="lg"
                                    surface="glass"
                                  />
                                  <div className="min-w-0">
                                    <p className="text-[11.5px] font-semibold text-[#E4CCFF]">
                                      {info.name} · {info.ticker}
                                    </p>
                                    <p
                                      className="mt-0.5 text-[19px] leading-tight font-medium text-white"
                                      style={{
                                        fontFamily:
                                          "var(--font-display, var(--font-dm-sans), sans-serif)",
                                      }}
                                    >
                                      +
                                      {formatMicroUsd(
                                        receipt.stockReward.usdValueMicro,
                                      )}{" "}
                                      {info.name} ({info.ticker})
                                    </p>
                                    <p
                                      className="mt-0.5 text-[11.5px] font-medium text-[#CCE7FF] tabular-nums"
                                      style={{
                                        fontFamily:
                                          "var(--font-mono, var(--font-geist-mono), monospace)",
                                      }}
                                    >
                                      +
                                      {formatStockAmount(
                                        receipt.stockReward.amountRaw,
                                      )}{" "}
                                      shares
                                    </p>
                                  </div>
                                </div>
                              </div>
                            </div>
                            <div className="rounded-[18px] bg-white px-4 py-3 text-center">
                              <p className="text-[13px] font-semibold text-[#0A0D12]">
                                Fractional stock added directly to your TapMaybe
                                Wallet.
                              </p>
                              <p className="mt-0.5 text-[11.5px] font-medium text-[#535862]">
                                Zero brokerage fees · Claimable to Solana L1
                                anytime.
                              </p>
                            </div>
                          </>
                        );
                      })()}
                    </div>
                  ) : null}

                  {/* Outcome C: Normal Paid */}
                  {receipt.outcome === "normal_paid" ? (
                    <div className="stage-reveal-pop flex flex-col items-center rounded-[24px] bg-white p-5 text-center">
                      <div className="shield-check-circle">
                        <svg
                          width="22"
                          height="22"
                          viewBox="0 0 24 24"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path
                            d="M5.5 12.5L9.8 16.8L18.5 7.8"
                            className="shield-check-path"
                          />
                        </svg>
                      </div>
                      <p
                        className="mt-3 text-[22px] font-medium text-[#0A0D12]"
                        style={{
                          fontFamily:
                            "var(--font-display, var(--font-dm-sans), sans-serif)",
                        }}
                      >
                        Paid{" "}
                        {formatMicroUsd(receipt.accounting.buyerPaidUsdcMicro)}
                      </p>
                      <p className="mt-1 text-[12.5px] font-medium text-[#535862]">
                        Instant private payment complete · Your tap boosted the
                        community reward pool.
                      </p>
                      {receipt.accounting.promoToPoolUsdcMicro > 0 ? (
                        <span className="mt-2.5 inline-flex rounded-full bg-[#F1E6FF] px-3 py-0.5 text-[11.5px] font-semibold text-[#6D28D9]">
                          {formatMicroUsd(
                            receipt.accounting.promoToPoolUsdcMicro,
                            { showPlus: true },
                          )}{" "}
                          added to reward pool
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Already Paid Fallback without receipt payload */}
              {phase === "paid" && !receipt ? (
                <div className="flex items-center gap-3 rounded-[24px] bg-white p-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#D3F6E3]">
                    <Check className="h-5 w-5 text-[#065F46]" />
                  </div>
                  <div>
                    <p className="text-[14.5px] font-semibold text-[#0A0D12]">
                      Bill Paid &amp; Settled ✓
                    </p>
                    <p className="text-[12px] font-medium text-[#535862]">
                      Order #{order.orderId} ({order.amountFormatted}) has
                      already been paid.
                    </p>
                  </div>
                </div>
              ) : null}
            </section>

            {/* Sliding Thermal Receipt & Proof Card (when paid) */}
            {phase === "paid" && receipt ? (
              <section
                aria-label="Digital Receipt"
                className="rounded-[32px] bg-[#F9FAFB] p-4"
              >
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <span
                    className="text-[16px] font-medium text-[#0A0D12]"
                    style={{
                      fontFamily:
                        "var(--font-display, var(--font-dm-sans), sans-serif)",
                    }}
                  >
                    Digital Receipt
                  </span>
                  {receipt.proof.explorerStatus === "committed" ? (
                    <span className="rounded-full bg-[#D3F6E3] px-2.5 py-0.5 text-[11px] font-semibold text-[#065F46]">
                      L1 Proof Anchored ✓
                    </span>
                  ) : receipt.proof.explorerStatus === "committing" ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F0F8FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#0069E0]">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#0099FF]" />
                      Anchoring L1 proof...
                    </span>
                  ) : (
                    <span className="rounded-full bg-[#EBF6FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#0069E0]">
                      Verified ✓
                    </span>
                  )}
                </div>

                <article className="genie-thermal-paper thermal-receipt-enter p-4">
                  <div
                    className="flex items-start justify-between gap-2 text-[10.5px] text-[#6B7280]"
                    style={{
                      fontFamily:
                        "var(--font-mono, var(--font-geist-mono), monospace)",
                    }}
                  >
                    <div>
                      <p className="font-semibold text-[#0A0D12] uppercase">
                        {order.shopName.toUpperCase()} • SOLANA DEVNET
                      </p>
                      <p className="mt-0.5">
                        {receipt.receiptNumber} · #{order.orderId}
                      </p>
                    </div>
                    <span className="rounded-[6px] bg-[#F6F7F8] px-2 py-0.5 font-semibold text-[#535862]">
                      {formatLatencyMs(receipt.telemetry.totalLatencyMs)}
                    </span>
                  </div>

                  <hr className="genie-thermal-divider my-2.5" />

                  <div
                    className="space-y-1.5 text-[12px] tabular-nums"
                    style={{
                      fontFamily:
                        "var(--font-mono, var(--font-geist-mono), monospace)",
                    }}
                  >
                    <div className="flex items-center justify-between text-[#535862]">
                      <span className="truncate">{order.label}</span>
                      <span className="font-medium text-[#0A0D12]">
                        {formatMicroUsd(receipt.accounting.itemPriceUsdcMicro)}
                      </span>
                    </div>
                    {receipt.outcome === "free_rebate" ? (
                      <div className="flex items-center justify-between font-semibold text-[#065F46]">
                        <span>Instant Rebate</span>
                        <span>
                          -{formatMicroUsd(receipt.accounting.rebateUsdcMicro)}
                        </span>
                      </div>
                    ) : null}
                    <div className="flex items-center justify-between border-t border-[#EEF0F1] pt-2 text-[13px] font-semibold text-[#0A0D12]">
                      <span>TOTAL PAID</span>
                      <span>
                        {formatMicroUsd(receipt.accounting.buyerPaidUsdcMicro)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F0F8FF] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#0069E0]">
                      <Shield className="h-3 w-3" />
                      Intel TDX Shielded
                    </span>
                    <span
                      className="rounded-full bg-[#F6F7F8] px-2.5 py-0.5 text-[10.5px] font-medium text-[#535862]"
                      style={{
                        fontFamily:
                          "var(--font-mono, var(--font-geist-mono), monospace)",
                      }}
                    >
                      VRF #{receipt.vrf.roll}/100 ·{" "}
                      {receipt.vrf.randomnessHex.slice(0, 8)}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center gap-3 rounded-[16px] bg-[#F9FAFB] p-2.5">
                    <a
                      href={receipt.proof.explorerUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 rounded-[10px] border border-[#EEF0F1] bg-white p-1.5"
                    >
                      <QRCodeSVG
                        value={receipt.proof.explorerUrl}
                        size={64}
                        level="M"
                        bgColor="#FFFFFF"
                        fgColor="#0A0D12"
                        marginSize={1}
                      />
                    </a>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11.5px] font-semibold text-[#0A0D12]">
                        Verifiable Solana Proof
                      </p>
                      <a
                        href={receipt.proof.explorerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#0069E0] hover:underline"
                      >
                        <span>Verify on Solana Explorer</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                </article>
              </section>
            ) : null}

            {/* Bottom Navigation & L1 Withdraw CTAs */}
            <div className="mt-auto flex flex-col gap-2.5 pt-1 pb-2">
              {phase === "paid" ? (
                <button
                  type="button"
                  onClick={() => setPortfolioOpen(true)}
                  className="genie-btn-obsidian h-[50px] w-full text-[14.5px]"
                >
                  <ArrowUpRight className="h-4 w-4 text-[#80BBFF]" />
                  <span>Withdraw Rewards to L1 Wallet</span>
                </button>
              ) : null}

              <Link
                href={storefrontPath}
                className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-[32px] bg-white px-5 text-[13.5px] font-semibold text-[#0A0D12] transition-colors hover:bg-[#F9FAFB] focus-visible:outline-2 focus-visible:outline-[#66B8FF]"
                style={{
                  boxShadow: "0 1px 2px rgba(4, 69, 144, 0.08)",
                }}
              >
                <ArrowLeft className="h-4 w-4 text-[#535862]" />
                <span>Visit Store Page</span>
              </Link>
            </div>
          </>
        ) : null}
      </div>

      <PortfolioWithdrawModal
        open={portfolioOpen}
        onClose={() => setPortfolioOpen(false)}
        balances={balances}
        session={session}
        connectedWalletAddress={connectedWalletAddress}
        onBalancesUpdated={handleBalancesUpdated}
        onRefreshState={refreshPosState}
      />

      <ReceiptVerificationDrawer
        open={drawerOpen}
        activeTab={drawerTab}
        onChangeTab={setDrawerTab}
        onClose={() => setDrawerOpen(false)}
        receipt={receipt}
        recentReceipts={receipt ? [receipt] : []}
        proofOfWork={proofOfWork}
        executionRail={
          receipt?.telemetry.executionRail ??
          proofOfWork?.executionRail ??
          "tee_per"
        }
        isShieldedTee={
          receipt?.telemetry.isShieldedTee ??
          proofOfWork?.isShieldedTee ??
          true
        }
        liveLatencyMs={receipt?.telemetry.totalLatencyMs ?? null}
      />
    </div>
  );
}
