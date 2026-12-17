"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { Transaction, VersionedTransaction } from "@solana/web3.js";
import {
  DEFAULT_MENU_ITEM,
  DEFAULT_SHOP_NAME,
  DEFAULT_SHOP_TAGLINE,
  DEFAULT_STOREFRONT_BRANDING,
  MENU_CATALOG,
  formatMicroUsd,
  type ApiErrorCode,
  type BalancesDTO,
  type CheckoutDataDTO,
  type EconomicsConfigDTO,
  type ExecutionRail,
  type MenuItemDTO,
  type MenuItemSlug,
  type MerchantOrderDTO,
  type OutcomeKind,
  type PosStateDataDTO,
  type ProofOfWorkStackDTO,
  type ReceiptDTO,
  type RewardPoolDTO,
  type SessionInfoDTO,
  type StockSymbol,
  type StorefrontBrandingDTO,
} from "@tapmaybe/shared";
import {
  confirmWalletActivate,
  connectWalletSession,
  createIdempotencyKey,
  decodeBase64ToBytes,
  encodeBytesToBase64,
  fetchHealth,
  fetchPosState,
  fetchReceipt,
  isApiClientError,
  postCheckout,
  postTopUp,
  prepareWalletActivate,
  switchToDemoSession,
} from "@/lib/api";
import { playTapStart, playTopUp, unlockAudio } from "@/lib/soundEffects";

export type PosStage = "ready" | "tapping" | "revealing" | "error";

export type RevealBranch = "free_rebate" | "stock_bonus" | "normal_paid";

export interface PosErrorState {
  code: ApiErrorCode;
  message: string;
  retryable: boolean;
}

export interface PoolDeltaBanner {
  amountMicro: number;
  key: number;
}

const POLL_INTERVAL_MS = 900;
const POLL_MAX_ATTEMPTS = 17; // ~15.3 seconds

function outcomeToBranch(outcome: OutcomeKind): RevealBranch {
  if (outcome === "free_rebate") return "free_rebate";
  if (outcome === "stock_nvdax" || outcome === "stock_netx") {
    return "stock_bonus";
  }
  return "normal_paid";
}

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

export interface UsePosMachineResult {
  // Data
  isHydrating: boolean;
  posState: PosStateDataDTO | null;
  shopName: string;
  tagline: string;
  branding: StorefrontBrandingDTO;
  economics: EconomicsConfigDTO | null;
  activeMerchantOrder: MerchantOrderDTO | null;
  selectedMerchantOrder: MerchantOrderDTO | null;
  menu: readonly MenuItemDTO[];
  selectedSlug: MenuItemSlug;
  selectedItem: MenuItemDTO;
  session: SessionInfoDTO | null;
  balances: BalancesDTO | null;
  pool: RewardPoolDTO | null;
  proofOfWork: ProofOfWorkStackDTO | null;
  recentReceipts: ReceiptDTO[];
  activeReceipt: ReceiptDTO | null;
  isViewingHistory: boolean;

  // Stage & Feedback
  stage: PosStage;
  pendingOutcome: OutcomeKind | null;
  revealBranch: RevealBranch | null;
  errorState: PosErrorState | null;
  isTopUpLoading: boolean;
  topUpToast: string | null;
  poolDeltaBanner: PoolDeltaBanner | null;
  stockPulseSymbol: StockSymbol | null;
  insufficientBalance: boolean;
  isAtBalanceCap: boolean;
  isActivatingWallet: boolean;
  isSwitchingMode: boolean;

  // Telemetry & Identity
  executionRail: ExecutionRail;
  isShieldedTee: boolean;
  liveLatencyMs: number | null;
  connectedWalletAddress: string | null;
  isWalletConnected: boolean;
  isWalletSyncing: boolean;

  // Actions
  selectItem: (slug: MenuItemSlug) => void;
  selectMerchantOrder: (order: MerchantOrderDTO | null) => void;
  updateBalances: (nextBalances: BalancesDTO) => void;
  tapToPay: () => Promise<void>;
  completeGachaReveal: () => void;
  topUp: () => Promise<void>;
  tapAgain: () => void;
  inspectReceipt: (receipt: ReceiptDTO) => void;
  activateWallet: () => Promise<void>;
  switchToDemoCard: () => Promise<void>;
  switchToConnectedWallet: () => Promise<void>;
  refreshState: () => Promise<void>;
}

export interface UsePosMachineInitial {
  shopName?: string;
  tagline?: string;
  branding?: StorefrontBrandingDTO;
}

export function usePosMachine(
  initial?: UsePosMachineInitial,
): UsePosMachineResult {
  const wallet = useWallet();
  const connectedWalletAddress =
    wallet.connected && wallet.publicKey ? wallet.publicKey.toBase58() : null;

  const [isHydrating, setIsHydrating] = useState(true);
  const [posState, setPosState] = useState<PosStateDataDTO | null>(null);
  const [selectedSlug, setSelectedSlug] = useState<MenuItemSlug>(
    DEFAULT_MENU_ITEM.slug,
  );
  const [selectedMerchantOrder, setSelectedMerchantOrder] =
    useState<MerchantOrderDTO | null>(null);
  const [stage, setStage] = useState<PosStage>("ready");
  const [pendingOutcome, setPendingOutcome] = useState<OutcomeKind | null>(
    null,
  );
  const [activeReceipt, setActiveReceipt] = useState<ReceiptDTO | null>(null);
  const [isViewingHistory, setIsViewingHistory] = useState(false);
  const [errorState, setErrorState] = useState<PosErrorState | null>(null);

  const [isTopUpLoading, setIsTopUpLoading] = useState(false);
  const [topUpToast, setTopUpToast] = useState<string | null>(null);
  const [poolDeltaBanner, setPoolDeltaBanner] =
    useState<PoolDeltaBanner | null>(null);
  const [stockPulseSymbol, setStockPulseSymbol] =
    useState<StockSymbol | null>(null);

  const [isActivatingWallet, setIsActivatingWallet] = useState(false);
  const [isSwitchingMode, setIsSwitchingMode] = useState(false);
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);
  const [healthLatencyMs, setHealthLatencyMs] = useState<number | null>(null);

  // Refs for cleanup & preventing race conditions
  const inFlightCheckoutRef = useRef(false);
  const pendingCheckoutRef = useRef<{
    result: CheckoutDataDTO;
    activeOrderId: string | null;
  } | null>(null);
  const gachaSafetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollTokenRef = useRef(0);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const poolDeltaTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stockPulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncedWalletRef = useRef<string | null>(null);
  const manualDemoOverrideRef = useRef<string | null>(null);

  const stopReceiptPolling = useCallback(() => {
    pollTokenRef.current += 1;
    if (pollTimerRef.current !== null) {
      clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const showToast = useCallback((message: string, durationMs = 2800) => {
    if (toastTimerRef.current !== null) {
      clearTimeout(toastTimerRef.current);
    }
    setTopUpToast(message);
    toastTimerRef.current = setTimeout(() => {
      setTopUpToast(null);
      toastTimerRef.current = null;
    }, durationMs);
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

          setActiveReceipt((prev) =>
            prev && prev.id === updated.id ? updated : prev,
          );
          setPosState((prev) => {
            if (!prev) return prev;
            const exists = prev.recentReceipts.some((r) => r.id === updated.id);
            const nextReceipts = exists
              ? prev.recentReceipts.map((r) =>
                  r.id === updated.id ? updated : r,
                )
              : [updated, ...prev.recentReceipts].slice(0, 12);
            return { ...prev, recentReceipts: nextReceipts };
          });

          if (updated.proof.explorerStatus !== "committing") {
            return;
          }
        } catch {
          // Silently continue polling until max attempts
        }

        if (attempts < POLL_MAX_ATTEMPTS && pollTokenRef.current === token) {
          pollTimerRef.current = setTimeout(tick, POLL_INTERVAL_MS);
        }
      };

      pollTimerRef.current = setTimeout(tick, POLL_INTERVAL_MS);
    },
    [stopReceiptPolling],
  );

  const applyFreshState = useCallback(
    (next: PosStateDataDTO, preserveActiveReceipt = false) => {
      setPosState(next);
      if (!preserveActiveReceipt && next.recentReceipts.length > 0) {
        const latest = next.recentReceipts[0];
        if (latest) {
          setLastLatencyMs((prev) => prev ?? latest.telemetry.totalLatencyMs);
        }
      }
    },
    [],
  );

  // Initial hydration + light health probe
  const refreshState = useCallback(async () => {
    try {
      const data = await fetchPosState();
      applyFreshState(data, true);
      setErrorState(null);
    } catch (err) {
      if (isApiClientError(err)) {
        setErrorState({
          code: err.code,
          message: err.message,
          retryable: err.retryable,
        });
      }
    } finally {
      setIsHydrating(false);
    }
  }, [applyFreshState]);

  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;

    async function hydrate() {
      try {
        const data = await fetchPosState(undefined, controller.signal);
        if (!mounted) return;
        applyFreshState(data);
        setErrorState(null);
      } catch (err) {
        if (!mounted || controller.signal.aborted) return;
        if (isApiClientError(err)) {
          setErrorState({
            code: err.code,
            message: err.message,
            retryable: err.retryable,
          });
        }
      } finally {
        if (mounted) {
          setIsHydrating(false);
        }
      }
    }

    async function probeHealth() {
      try {
        const health = await fetchHealth(controller.signal);
        if (!mounted) return;
        const activeRailStatus = health.rails[health.activeRail];
        if (
          activeRailStatus &&
          typeof activeRailStatus.rpcLatencyMs === "number"
        ) {
          setHealthLatencyMs(activeRailStatus.rpcLatencyMs);
        }
      } catch {
        // Health probe is purely informational
      }
    }

    void hydrate();
    void probeHealth();

    return () => {
      mounted = false;
      controller.abort();
      stopReceiptPolling();
      if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
      if (poolDeltaTimerRef.current !== null) {
        clearTimeout(poolDeltaTimerRef.current);
      }
      if (stockPulseTimerRef.current !== null) {
        clearTimeout(stockPulseTimerRef.current);
      }
    };
  }, [applyFreshState, stopReceiptPolling]);

  // Sync when user connects or disconnects an external Solana wallet (Wallet = Identity)
  useEffect(() => {
    if (!connectedWalletAddress) {
      syncedWalletRef.current = null;
      manualDemoOverrideRef.current = null;
      setActiveReceipt(null);
      setIsViewingHistory(false);
      setStage("ready");
      setErrorState(null);
      return;
    }

    if (syncedWalletRef.current === connectedWalletAddress) {
      return;
    }

    let cancelled = false;
    syncedWalletRef.current = connectedWalletAddress;

    async function bindWallet() {
      setIsSwitchingMode(true);
      try {
        const next = await connectWalletSession(connectedWalletAddress!);
        if (cancelled) return;
        applyFreshState(next, true);
        setActiveReceipt(null);
        setStage("ready");
        setErrorState(null);
      } catch (err) {
        if (cancelled) return;
        syncedWalletRef.current = null;
        if (isApiClientError(err)) {
          setErrorState({
            code: err.code,
            message: err.message,
            retryable: err.retryable,
          });
        }
      } finally {
        if (!cancelled) {
          setIsSwitchingMode(false);
        }
      }
    }

    void bindWallet();

    return () => {
      cancelled = true;
    };
  }, [applyFreshState, connectedWalletAddress]);

  const menu = useMemo<readonly MenuItemDTO[]>(
    () => (posState?.menu?.length ? posState.menu : MENU_CATALOG),
    [posState?.menu],
  );

  const selectedItem = useMemo<MenuItemDTO>(() => {
    return (
      menu.find((item) => item.slug === selectedSlug) ??
      menu[0] ??
      DEFAULT_MENU_ITEM
    );
  }, [menu, selectedSlug]);

  const isWalletConnected = Boolean(connectedWalletAddress);
  const rawSession = posState?.session ?? null;
  const isWalletBound = Boolean(
    connectedWalletAddress &&
      rawSession?.mode === "wallet" &&
      rawSession.walletAddress === connectedWalletAddress,
  );
  const isWalletSyncing = Boolean(
    connectedWalletAddress && (isSwitchingMode || !isWalletBound),
  );

  // Wallet-first identity: never expose anonymous Demo Card balance or receipts before connect
  const session = isWalletBound ? rawSession : null;
  const balances = isWalletBound ? (posState?.balances ?? null) : null;
  const pool = posState?.pool ?? null;
  const proofOfWork = posState?.proofOfWork ?? null;
  const recentReceipts = isWalletBound ? (posState?.recentReceipts ?? []) : [];
  const shopName =
    posState?.shopName ?? initial?.shopName ?? DEFAULT_SHOP_NAME;
  const tagline =
    posState?.tagline ?? initial?.tagline ?? DEFAULT_SHOP_TAGLINE;
  const branding =
    posState?.branding ?? initial?.branding ?? DEFAULT_STOREFRONT_BRANDING;
  const economics = posState?.economics ?? null;
  const activeMerchantOrder =
    posState?.activeMerchantOrder &&
    posState.activeMerchantOrder.status === "pending"
      ? posState.activeMerchantOrder
      : selectedMerchantOrder && selectedMerchantOrder.status === "pending"
        ? selectedMerchantOrder
        : null;

  const targetPriceMicro = selectedMerchantOrder
    ? selectedMerchantOrder.amountMicroUsdc
    : selectedItem.priceUsdcMicro;

  const insufficientBalance = Boolean(
    balances && balances.usdcMicro < targetPriceMicro,
  );

  const isAtBalanceCap = Boolean(
    balances &&
      session &&
      balances.usdcMicro >= session.maxBalanceUsdcMicro,
  );

  const revealBranch = useMemo<RevealBranch | null>(() => {
    if (stage !== "revealing" || !activeReceipt) return null;
    return outcomeToBranch(activeReceipt.outcome);
  }, [stage, activeReceipt]);

  const selectItem = useCallback((slug: MenuItemSlug) => {
    if (inFlightCheckoutRef.current) return;
    setSelectedMerchantOrder(null);
    setSelectedSlug(slug);
    setErrorState(null);
    setStage((current) =>
      current === "revealing" || current === "error" ? "ready" : current,
    );
  }, []);

  const selectMerchantOrder = useCallback((order: MerchantOrderDTO | null) => {
    if (inFlightCheckoutRef.current) return;
    setSelectedMerchantOrder(
      order && order.status === "pending" ? order : null,
    );
    setErrorState(null);
    setStage((current) =>
      current === "revealing" || current === "error" ? "ready" : current,
    );
  }, []);

  const updateBalances = useCallback((nextBalances: BalancesDTO) => {
    setPosState((prev) =>
      prev ? { ...prev, balances: nextBalances } : prev,
    );
  }, []);

  const tapAgain = useCallback(() => {
    if (inFlightCheckoutRef.current) return;
    setErrorState(null);
    setStage("ready");
  }, []);

  const inspectReceipt = useCallback(
    (receipt: ReceiptDTO) => {
      setActiveReceipt(receipt);
      setIsViewingHistory(true);
      if (receipt.proof.explorerStatus === "committing") {
        startReceiptPolling(receipt.id);
      }
    },
    [startReceiptPolling],
  );

  const topUp = useCallback(async () => {
    if (isTopUpLoading || !connectedWalletAddress) return;
    setIsTopUpLoading(true);
    try {
      const result = await postTopUp({ walletAddress: connectedWalletAddress });

      setPosState((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          balances: {
            ...prev.balances,
            usdcMicro: result.newBalanceUsdcMicro,
          },
          session: {
            ...prev.session,
            topUpsRemainingInWindow: result.topUpsRemainingInWindow,
          },
        };
      });

      setErrorState((prev) =>
        prev?.code === "INSUFFICIENT_BALANCE" ? null : prev,
      );
      setStage((current) => (current === "error" ? "ready" : current));
      playTopUp();

      showToast(
        `${formatMicroUsd(result.creditedUsdcMicro, { showPlus: true })} tUSDC added!`,
      );
    } catch (err) {
      if (isApiClientError(err)) {
        if (err.code === "BALANCE_CAP_REACHED") {
          showToast("Balance cap ($250.00) reached", 2600);
        } else if (err.code === "RATE_LIMITED") {
          showToast(err.message, 3200);
        } else {
          setErrorState({
            code: err.code,
            message: err.message,
            retryable: err.retryable,
          });
        }
      }
    } finally {
      setIsTopUpLoading(false);
    }
  }, [connectedWalletAddress, isTopUpLoading, showToast]);

  const activateWallet = useCallback(async () => {
    if (isActivatingWallet || !connectedWalletAddress) return;
    if (!wallet.signTransaction) {
      setErrorState({
        code: "WALLET_NOT_ACTIVATED",
        message:
          "Connected wallet does not support transaction signing. Switch back to Judge Demo Card for instant checkout.",
        retryable: false,
      });
      return;
    }

    setIsActivatingWallet(true);
    setErrorState(null);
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

      const nextState = await confirmWalletActivate({
        walletAddress: connectedWalletAddress,
        signedL1TxBase64,
        signedErApproveTxBase64,
      });

      applyFreshState(nextState, true);
      setStage("ready");
      showToast("Shielded Checkout activated!");
    } catch (err) {
      if (isApiClientError(err)) {
        setErrorState({
          code: err.code,
          message: err.message,
          retryable: err.retryable,
        });
      } else {
        setErrorState({
          code: "WALLET_SIGNATURE_INVALID",
          message:
            err instanceof Error
              ? err.message
              : "Wallet activation was cancelled or failed. You can retry or use Judge Demo Card.",
          retryable: true,
        });
      }
    } finally {
      setIsActivatingWallet(false);
    }
  }, [
    applyFreshState,
    connectedWalletAddress,
    isActivatingWallet,
    showToast,
    wallet,
  ]);

  const switchToDemoCard = useCallback(async () => {
    if (isSwitchingMode || inFlightCheckoutRef.current) return;
    setIsSwitchingMode(true);
    setErrorState(null);
    if (connectedWalletAddress) {
      manualDemoOverrideRef.current = connectedWalletAddress;
    }
    try {
      const next = await switchToDemoSession();
      applyFreshState(next, true);
      setStage("ready");
      showToast("Switched to Judge Demo Card");
    } catch (err) {
      if (isApiClientError(err)) {
        setErrorState({
          code: err.code,
          message: err.message,
          retryable: err.retryable,
        });
      }
    } finally {
      setIsSwitchingMode(false);
    }
  }, [applyFreshState, connectedWalletAddress, isSwitchingMode, showToast]);

  const switchToConnectedWallet = useCallback(async () => {
    if (
      !connectedWalletAddress ||
      isSwitchingMode ||
      inFlightCheckoutRef.current
    ) {
      return;
    }
    manualDemoOverrideRef.current = null;
    syncedWalletRef.current = connectedWalletAddress;
    setIsSwitchingMode(true);
    setErrorState(null);
    try {
      const next = await connectWalletSession(connectedWalletAddress);
      applyFreshState(next, true);
      setStage("ready");
    } catch (err) {
      if (isApiClientError(err)) {
        setErrorState({
          code: err.code,
          message: err.message,
          retryable: err.retryable,
        });
      }
    } finally {
      setIsSwitchingMode(false);
    }
  }, [applyFreshState, connectedWalletAddress, isSwitchingMode]);

  const completeGachaReveal = useCallback(() => {
    if (gachaSafetyTimerRef.current !== null) {
      clearTimeout(gachaSafetyTimerRef.current);
      gachaSafetyTimerRef.current = null;
    }

    const pending = pendingCheckoutRef.current;
    if (!pending) return;
    pendingCheckoutRef.current = null;

    const { result, activeOrderId } = pending;
    const {
      receipt,
      balances: nextBalances,
      pool: nextPool,
      order: settledOrder,
    } = result;

    setActiveReceipt((prev) =>
      prev &&
      prev.id === receipt.id &&
      prev.proof.explorerStatus === "committed"
        ? prev
        : receipt,
    );
    setIsViewingHistory(false);
    setLastLatencyMs(receipt.telemetry.totalLatencyMs);

    if (activeOrderId || settledOrder) {
      setSelectedMerchantOrder(null);
    }

    setPosState((prev) => {
      if (!prev) return prev;
      const existing = prev.recentReceipts.find((r) => r.id === receipt.id);
      const bestReceipt =
        existing && existing.proof.explorerStatus === "committed"
          ? existing
          : receipt;
      const filtered = prev.recentReceipts.filter((r) => r.id !== receipt.id);
      const settledId = settledOrder?.orderId ?? activeOrderId ?? null;
      const nextActiveMerchantOrder =
        settledId && prev.activeMerchantOrder?.orderId === settledId
          ? null
          : prev.activeMerchantOrder;
      return {
        ...prev,
        balances: nextBalances,
        pool: nextPool,
        activeMerchantOrder: nextActiveMerchantOrder,
        session: {
          ...prev.session,
          totalTaps: prev.session.totalTaps + 1,
        },
        recentReceipts: [bestReceipt, ...filtered].slice(0, 12),
      };
    });

    if (receipt.accounting.poolDeltaUsdcMicro !== 0) {
      if (poolDeltaTimerRef.current !== null) {
        clearTimeout(poolDeltaTimerRef.current);
      }
      setPoolDeltaBanner({
        amountMicro: receipt.accounting.poolDeltaUsdcMicro,
        key: Date.now(),
      });
      poolDeltaTimerRef.current = setTimeout(() => {
        setPoolDeltaBanner(null);
        poolDeltaTimerRef.current = null;
      }, 3200);
    }

    if (receipt.stockReward) {
      if (stockPulseTimerRef.current !== null) {
        clearTimeout(stockPulseTimerRef.current);
      }
      setStockPulseSymbol(receipt.stockReward.symbol);
      stockPulseTimerRef.current = setTimeout(() => {
        setStockPulseSymbol(null);
        stockPulseTimerRef.current = null;
      }, 3200);
    }

    setPendingOutcome(null);
    setStage("revealing");
    inFlightCheckoutRef.current = false;
  }, []);

  const tapToPay = useCallback(async () => {
    if (
      inFlightCheckoutRef.current ||
      isActivatingWallet ||
      !connectedWalletAddress ||
      isWalletSyncing
    ) {
      return;
    }

    if (session?.needsWalletActivation) {
      await activateWallet();
      return;
    }

    const activeOrderTarget =
      selectedMerchantOrder && selectedMerchantOrder.status === "pending"
        ? selectedMerchantOrder
        : null;
    const chargePriceMicro = activeOrderTarget
      ? activeOrderTarget.amountMicroUsdc
      : selectedItem.priceUsdcMicro;
    const chargeLabel = activeOrderTarget
      ? activeOrderTarget.label
      : selectedItem.name;

    if (insufficientBalance) {
      setErrorState({
        code: "INSUFFICIENT_BALANCE",
        message: `You need ${formatMicroUsd(chargePriceMicro)} tUSDC for ${chargeLabel}. Tap "+ Top Up Test USDC" for an instant free refill.`,
        retryable: true,
      });
      return;
    }

    unlockAudio();
    playTapStart();
    inFlightCheckoutRef.current = true;
    pendingCheckoutRef.current = null;
    setPendingOutcome(null);
    setErrorState(null);
    setStage("tapping");

    const idempotencyKey = createIdempotencyKey();

    try {
      const result = await postCheckout(
        activeOrderTarget
          ? {
              orderId: activeOrderTarget.orderId,
              idempotencyKey,
            }
          : {
              itemSlug: selectedItem.slug,
              idempotencyKey,
            },
      );

      pendingCheckoutRef.current = {
        result,
        activeOrderId: activeOrderTarget?.orderId ?? null,
      };
      setPendingOutcome(result.receipt.outcome);

      // Start L1 proof polling immediately in background while gacha reel decelerates
      if (result.receipt.proof.explorerStatus === "committing") {
        startReceiptPolling(result.receipt.id);
      }

      // Safety fallback in case browser tab is backgrounded and pauses rAF
      if (gachaSafetyTimerRef.current !== null) {
        clearTimeout(gachaSafetyTimerRef.current);
      }
      gachaSafetyTimerRef.current = setTimeout(() => {
        completeGachaReveal();
      }, 4200);
    } catch (err) {
      pendingCheckoutRef.current = null;
      setPendingOutcome(null);
      inFlightCheckoutRef.current = false;
      if (isApiClientError(err)) {
        if (
          err.code === "ORDER_ALREADY_PAID" ||
          err.code === "ORDER_EXPIRED" ||
          err.code === "ORDER_NOT_FOUND"
        ) {
          setSelectedMerchantOrder(null);
          void refreshState();
        }
        setErrorState({
          code: err.code,
          message: err.message,
          retryable: err.retryable,
        });
      } else {
        setErrorState({
          code: "INTERNAL_ERROR",
          message: "Checkout did not complete. Please tap again to retry.",
          retryable: true,
        });
      }
      setStage("error");
    }
  }, [
    activateWallet,
    completeGachaReveal,
    connectedWalletAddress,
    insufficientBalance,
    isActivatingWallet,
    isWalletSyncing,
    refreshState,
    selectedItem.name,
    selectedItem.priceUsdcMicro,
    selectedItem.slug,
    selectedMerchantOrder,
    session?.needsWalletActivation,
    startReceiptPolling,
  ]);

  const executionRail: ExecutionRail =
    activeReceipt?.telemetry.executionRail ??
    proofOfWork?.executionRail ??
    "tee_per";

  const isShieldedTee =
    activeReceipt?.telemetry.isShieldedTee ??
    proofOfWork?.isShieldedTee ??
    executionRail === "tee_per";

  const liveLatencyMs = lastLatencyMs ?? healthLatencyMs;

  return {
    isHydrating,
    posState,
    shopName,
    tagline,
    branding,
    economics,
    activeMerchantOrder,
    selectedMerchantOrder,
    menu,
    selectedSlug,
    selectedItem,
    session,
    balances,
    pool,
    proofOfWork,
    recentReceipts,
    activeReceipt,
    isViewingHistory,
    stage,
    pendingOutcome,
    revealBranch,
    errorState,
    isTopUpLoading,
    topUpToast,
    poolDeltaBanner,
    stockPulseSymbol,
    insufficientBalance,
    isAtBalanceCap,
    isActivatingWallet,
    isSwitchingMode,
    executionRail,
    isShieldedTee,
    liveLatencyMs,
    connectedWalletAddress,
    isWalletConnected,
    isWalletSyncing,
    selectItem,
    selectMerchantOrder,
    updateBalances,
    tapToPay,
    completeGachaReveal,
    topUp,
    tapAgain,
    inspectReceipt,
    activateWallet,
    switchToDemoCard,
    switchToConnectedWallet,
    refreshState,
  };
}
