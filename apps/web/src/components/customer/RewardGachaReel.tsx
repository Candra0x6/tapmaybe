"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { OutcomeKind } from "@tapmaybe/shared";
import { Check, Sparkles } from "lucide-react";
import { StockLogoIcon } from "@/components/pos/StockLogoBadge";
import { playReelTick, playWinnerLock } from "@/lib/soundEffects";

export interface RewardGachaReelProps {
  /** Null while Solana Intel TDX PER + Free VRF is still resolving; non-null triggers C1 deceleration lock. */
  resolvedOutcome: OutcomeKind | null;
  /** Formatted order price shown on the standard tile (e.g. "$5.00"). */
  orderPriceText: string;
  /** Compact sizing for narrow 390px mobile /pay/[orderId] screens. */
  compact?: boolean;
  /** Fires once the reel finishes decelerating and completes the winner lock beat. */
  onComplete: () => void;
}

interface ReelTileDef {
  kind: OutcomeKind;
  badge: string;
  headline: string;
  sublabel: string;
  bg: string;
  border: string;
  lockedBorder: string;
  lockedShadow: string;
  badgeBg: string;
  badgeText: string;
  accentColor: string;
}

/**
 * 4-tile repeating cycle: every outcome repeats every exactly 4 tiles
 * so adjacent tiles never duplicate and deceleration distance D is tightly bounded.
 */
const CYCLE_ORDER: readonly OutcomeKind[] = [
  "free_rebate",
  "stock_nvdax",
  "normal_paid",
  "stock_netx",
];

const TOTAL_CYCLES = 10; // 40 tiles total — zero risk of edge gaps at any viewport
const START_TILE_INDEX = 6; // 6 tiles buffered on left (> 800px)

// Physics constants (C1-continuous velocity-matched deceleration: T = p * D / v0)
const CRUISE_VELOCITY_PX_S = 2050;
const ACCEL_DURATION_MS = 180;
const MIN_CRUISE_BEFORE_DECEL_MS = 380;
const DECEL_POWER = 3.1;
const MIN_DECEL_DISTANCE_PX = 580;
const LOCK_BEAT_MS = 420;

function getTileMeta(kind: OutcomeKind, orderPriceText: string): ReelTileDef {
  switch (kind) {
    case "free_rebate":
      return {
        kind,
        badge: "100% Free",
        headline: "$0.00",
        sublabel: "On the house",
        bg: "#ECFDF5",
        border: "#A7F3D0",
        lockedBorder: "#10B981",
        lockedShadow: "0 10px 26px -6px rgba(16, 185, 129, 0.34)",
        badgeBg: "#D3F6E3",
        badgeText: "#065F46",
        accentColor: "#10B981",
      };
    case "stock_nvdax":
      return {
        kind,
        badge: "NVIDIA",
        headline: "+$0.50",
        sublabel: "NVDA Shares",
        bg: "#F5F0FF",
        border: "#DDD6FE",
        lockedBorder: "#8052FF",
        lockedShadow: "0 10px 26px -6px rgba(128, 82, 255, 0.32)",
        badgeBg: "#EDE9FE",
        badgeText: "#5B21B6",
        accentColor: "#76B900",
      };
    case "stock_netx":
      return {
        kind,
        badge: "Cloudflare",
        headline: "+$0.50",
        sublabel: "NET Shares",
        bg: "#F0F8FF",
        border: "#BAE6FD",
        lockedBorder: "#0069E0",
        lockedShadow: "0 10px 26px -6px rgba(0, 105, 224, 0.3)",
        badgeBg: "#E0F2FE",
        badgeText: "#0369A1",
        accentColor: "#F6821F",
      };
    case "normal_paid":
    default:
      return {
        kind: "normal_paid",
        badge: "Instant Pay",
        headline: orderPriceText,
        sublabel: "Boosts Pool",
        bg: "#FFFFFF",
        border: "#E5E7EB",
        lockedBorder: "#0099FF",
        lockedShadow: "0 10px 24px -6px rgba(0, 153, 255, 0.25)",
        badgeBg: "#F3F4F6",
        badgeText: "#374151",
        accentColor: "#0099FF",
      };
  }
}

function getLockedStatusCopy(kind: OutcomeKind, orderPriceText: string): {
  title: string;
  subtitle: string;
  pillBg: string;
  pillText: string;
} {
  switch (kind) {
    case "free_rebate":
      return {
        title: "Winner! 100% Free — On the house",
        subtitle: "Your order is covered by the merchant reward pool",
        pillBg: "#D3F6E3",
        pillText: "#065F46",
      };
    case "stock_nvdax":
      return {
        title: "Winner! +$0.50 NVIDIA (NVDA) Stock",
        subtitle: "Fractional equity added directly to your wallet",
        pillBg: "#F1E6FF",
        pillText: "#5B21B6",
      };
    case "stock_netx":
      return {
        title: "Winner! +$0.50 Cloudflare (NET) Stock",
        subtitle: "Fractional equity added directly to your wallet",
        pillBg: "#E0F2FE",
        pillText: "#0369A1",
      };
    case "normal_paid":
    default:
      return {
        title: `Paid ${orderPriceText} · Pool Boosted`,
        subtitle: "Instant private payment verified on Solana",
        pillBg: "#EBF6FF",
        pillText: "#0069E0",
      };
  }
}

export function RewardGachaReel({
  resolvedOutcome,
  orderPriceText,
  compact = false,
  onComplete,
}: RewardGachaReelProps) {
  const tileWidth = compact ? 116 : 132;
  const tileGap = compact ? 8 : 10;
  const stride = tileWidth + tileGap;
  const cyclePx = CYCLE_ORDER.length * stride;

  const tiles = useMemo<ReelTileDef[]>(() => {
    const list: ReelTileDef[] = [];
    for (let c = 0; c < TOTAL_CYCLES; c += 1) {
      for (const kind of CYCLE_ORDER) {
        list.push(getTileMeta(kind, orderPriceText));
      }
    }
    return list;
  }, [orderPriceText]);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const topNeedleRef = useRef<HTMLDivElement | null>(null);
  const bottomNeedleRef = useRef<HTMLDivElement | null>(null);

  // Refs for rAF physics loop (zero React re-renders per frame)
  const resolvedOutcomeRef = useRef<OutcomeKind | null>(resolvedOutcome);
  const onCompleteRef = useRef(onComplete);
  const completedRef = useRef(false);

  const [reelPhase, setReelPhase] = useState<"spinning" | "locking" | "locked">(
    "spinning",
  );
  const [lockedIndex, setLockedIndex] = useState<number | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    resolvedOutcomeRef.current = resolvedOutcome;
  }, [resolvedOutcome]);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  // Reduced-motion fast path: no horizontal translation, clean instant lock
  useEffect(() => {
    if (!reducedMotion) return;
    if (!resolvedOutcome) {
      setReelPhase("spinning");
      return;
    }
    const targetIdx =
      START_TILE_INDEX +
      CYCLE_ORDER.findIndex((kind) => kind === resolvedOutcome);
    setLockedIndex(targetIdx);
    setReelPhase("locked");
    playWinnerLock(resolvedOutcome);
    const timer = setTimeout(() => {
      if (!completedRef.current) {
        completedRef.current = true;
        onCompleteRef.current();
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [reducedMotion, resolvedOutcome]);

  // 60fps C1-continuous GPU rAF engine
  useEffect(() => {
    if (reducedMotion) return;

    const tileCenter = (idx: number) => idx * stride + tileWidth / 2;
    const minLoopX = tileCenter(START_TILE_INDEX);
    const maxLoopX = minLoopX + cyclePx;

    let rafId = 0;
    let lockTimer: ReturnType<typeof setTimeout> | null = null;
    let tickResetTimer: ReturnType<typeof setTimeout> | null = null;

    const startTime = performance.now();
    let lastTime = startTime;
    let x = minLoopX;
    let velocity = 0;
    let lastTickTile = START_TILE_INDEX;

    let mode: "cruise" | "decel" | "done" = "cruise";
    let decelStartTime = 0;
    let decelStartX = 0;
    let decelDistance = 0;
    let decelDurationMs = 1100;
    let targetTileIdx = START_TILE_INDEX;

    const applyTransform = (pos: number) => {
      const vp = viewportRef.current;
      const track = trackRef.current;
      if (!vp || !track) return;
      const vpWidth = vp.clientWidth || (compact ? 330 : 440);
      const tx = vpWidth / 2 - pos;
      track.style.transform = `translate3d(${tx.toFixed(2)}px, 0, 0)`;
    };

    const pulseNeedle = (decelProgress: number) => {
      playReelTick(decelProgress);
      if (topNeedleRef.current) {
        topNeedleRef.current.style.transform = "translateX(-50%) scaleY(1.22) translateY(1.5px)";
      }
      if (bottomNeedleRef.current) {
        bottomNeedleRef.current.style.transform = "translateX(-50%) scaleY(1.22) translateY(-1.5px)";
      }
      if (tickResetTimer !== null) clearTimeout(tickResetTimer);
      tickResetTimer = setTimeout(() => {
        if (topNeedleRef.current) {
          topNeedleRef.current.style.transform = "translateX(-50%) scaleY(1) translateY(0)";
        }
        if (bottomNeedleRef.current) {
          bottomNeedleRef.current.style.transform = "translateX(-50%) scaleY(1) translateY(0)";
        }
      }, 70);
    };

    applyTransform(x);

    const step = (now: number) => {
      const dtSec = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (mode === "cruise") {
        const elapsedMs = now - startTime;
        const ramp = Math.min(1, elapsedMs / ACCEL_DURATION_MS);
        // Smooth ease-out acceleration ramp into cruise speed
        velocity = CRUISE_VELOCITY_PX_S * (1 - Math.pow(1 - ramp, 2));
        x += velocity * dtSec;

        // Invisible modulo wrap keeps x inside [minLoopX, maxLoopX) with 30+ tiles ahead
        if (x >= maxLoopX) {
          x -= cyclePx;
        }

        const curTile = Math.round((x - tileWidth / 2) / stride);
        if (curTile !== lastTickTile) {
          lastTickTile = curTile;
          pulseNeedle(0);
        }

        applyTransform(x);

        const outcome = resolvedOutcomeRef.current;
        if (outcome && elapsedMs >= MIN_CRUISE_BEFORE_DECEL_MS) {
          // Find the nearest tile matching `outcome` at least MIN_DECEL_DISTANCE_PX ahead
          const outcomeOffset = CYCLE_ORDER.indexOf(outcome);
          const safeOffset = outcomeOffset >= 0 ? outcomeOffset : 2;
          let chosenIdx = START_TILE_INDEX + safeOffset;
          while (tileCenter(chosenIdx) < x + MIN_DECEL_DISTANCE_PX) {
            chosenIdx += CYCLE_ORDER.length;
          }

          targetTileIdx = chosenIdx;
          decelStartX = x;
          decelDistance = tileCenter(chosenIdx) - decelStartX;
          // Exact C1-continuity: derivative of D * (1 - (1 - u)^p) at u=0 is p * D / T === velocity
          const safeV = Math.max(velocity, 900);
          decelDurationMs = ((DECEL_POWER * decelDistance) / safeV) * 1000;
          decelStartTime = now;
          mode = "decel";
          setReelPhase("locking");
        }
      } else if (mode === "decel") {
        const u = Math.min(1, (now - decelStartTime) / decelDurationMs);
        const eased = 1 - Math.pow(1 - u, DECEL_POWER);
        x = decelStartX + decelDistance * eased;

        const curTile = Math.round((x - tileWidth / 2) / stride);
        if (curTile !== lastTickTile) {
          lastTickTile = curTile;
          pulseNeedle(u);
        }

        applyTransform(x);

        if (u >= 1) {
          mode = "done";
          applyTransform(tileCenter(targetTileIdx));
          setLockedIndex(targetTileIdx);
          setReelPhase("locked");
          if (resolvedOutcomeRef.current) {
            playWinnerLock(resolvedOutcomeRef.current);
          }
          lockTimer = setTimeout(() => {
            if (!completedRef.current) {
              completedRef.current = true;
              onCompleteRef.current();
            }
          }, LOCK_BEAT_MS);
          return;
        }
      }

      if (mode !== "done") {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(rafId);
      if (lockTimer !== null) clearTimeout(lockTimer);
      if (tickResetTimer !== null) clearTimeout(tickResetTimer);
    };
  }, [compact, cyclePx, reducedMotion, stride, tileWidth]);

  const lockedMeta =
    reelPhase === "locked" && resolvedOutcome
      ? getLockedStatusCopy(resolvedOutcome, orderPriceText)
      : null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Instant reward draw in progress"
      className="stage-reveal-pop w-full overflow-hidden rounded-[26px] bg-white px-4 py-5 sm:px-5 sm:py-6"
      style={{
        boxShadow:
          "var(--shadow-float-blue, 0 14px 20px 4px rgba(4, 69, 144, 0.08)), 0 0 0 1px rgba(232, 234, 236, 0.8)",
      }}
    >
      {/* Top Status Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold transition-colors duration-200"
            style={{
              backgroundColor: lockedMeta ? lockedMeta.pillBg : "#F0F8FF",
              color: lockedMeta ? lockedMeta.pillText : "#0069E0",
            }}
          >
            <Sparkles
              className={`h-3.5 w-3.5 ${
                reelPhase !== "locked" ? "genie-sparkle-spin" : ""
              }`}
              aria-hidden="true"
            />
            <span>
              {reelPhase === "locked"
                ? "Reward Locked"
                : reelPhase === "locking"
                  ? "Locking your prize..."
                  : "Rolling Instant Reward"}
            </span>
          </span>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F9F5FF] px-2.5 py-1 text-[11px] font-semibold text-[#6D28D9]">
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              reelPhase === "locked"
                ? "bg-[#10B981]"
                : "animate-pulse bg-[#8052FF]"
            }`}
          />
          <span>
            {reelPhase === "locked" ? "Verified On-Chain" : "Live Solana VRF"}
          </span>
        </span>
      </div>

      {/* Headline */}
      <div className="mt-3 text-center">
        <h3
          className="text-[19px] leading-[1.2] font-medium tracking-[-0.02em] text-[#0A0D12] sm:text-[21px]"
          style={{
            fontFamily:
              "var(--font-display, var(--font-dm-sans), sans-serif)",
          }}
        >
          {lockedMeta
            ? lockedMeta.title
            : reelPhase === "locking"
              ? "Slowing down to your reward..."
              : "Drawing your instant reward..."}
        </h3>
        <p className="mt-1 text-[12.5px] font-medium text-[#535862]">
          {lockedMeta
            ? lockedMeta.subtitle
            : "100% Free · +$0.50 NVDA · +$0.50 NET · Instant Pay"}
        </p>
      </div>

      {/* 60fps Horizontal Prize Reel Stage */}
      <div className="relative mt-4 rounded-[22px] bg-[#F9FAFB] py-5">
        {/* Top Precision Pointer Needle */}
        <div
          ref={topNeedleRef}
          aria-hidden="true"
          className="gacha-needle pointer-events-none absolute top-1.5 left-1/2 z-20"
          style={{ transform: "translateX(-50%)" }}
        >
          <svg width="16" height="10" viewBox="0 0 16 10" fill="none">
            <path
              d="M8 10L1.5 1.5C0.9 0.7 1.5 0 2.5 0H13.5C14.5 0 15.1 0.7 14.5 1.5L8 10Z"
              fill={reelPhase === "locked" ? "#0A0D12" : "#0069E0"}
            />
          </svg>
        </div>

        {/* Center Highlight Selection Reticle Frame */}
        <div
          aria-hidden="true"
          className={`gacha-reticle-frame absolute top-3.5 bottom-3.5 left-1/2 z-10 -translate-x-1/2 rounded-[18px] border-2 ${
            reelPhase === "locked"
              ? "border-[#0A0D12]/25 bg-transparent"
              : "border-[#0099FF]/50 bg-[#0099FF]/[0.03]"
          }`}
          style={{ width: `${tileWidth + 10}px` }}
        />

        {/* Masked Scrolling Tape */}
        {reducedMotion ? (
          <div className="flex items-center justify-center px-4 py-2">
            {(() => {
              const displayTile = getTileMeta(
                resolvedOutcome ?? "free_rebate",
                orderPriceText,
              );
              return (
                <div
                  className="flex flex-col items-center justify-center rounded-[16px] border-2 px-4 py-3 text-center"
                  style={{
                    width: `${tileWidth + 24}px`,
                    backgroundColor: displayTile.bg,
                    borderColor:
                      reelPhase === "locked"
                        ? displayTile.lockedBorder
                        : displayTile.border,
                    boxShadow:
                      reelPhase === "locked"
                        ? displayTile.lockedShadow
                        : "none",
                  }}
                >
                  <span
                    className="rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
                    style={{
                      backgroundColor: displayTile.badgeBg,
                      color: displayTile.badgeText,
                    }}
                  >
                    {resolvedOutcome ? displayTile.badge : "Drawing..."}
                  </span>
                  <span
                    className="mt-1.5 text-[20px] leading-none font-medium text-[#0A0D12] tabular-nums"
                    style={{
                      fontFamily:
                        "var(--font-display, var(--font-dm-sans), sans-serif)",
                    }}
                  >
                    {resolvedOutcome ? displayTile.headline : "•••"}
                  </span>
                  <span className="mt-1 text-[11px] font-medium text-[#535862]">
                    {resolvedOutcome
                      ? displayTile.sublabel
                      : "Checking Solana VRF"}
                  </span>
                </div>
              );
            })()}
          </div>
        ) : (
          <div ref={viewportRef} className="gacha-reel-viewport py-1">
            <div
              ref={trackRef}
              className="gacha-reel-track"
              style={{ gap: `${tileGap}px` }}
            >
              {tiles.map((tile, idx) => {
                const isLockedWinner =
                  reelPhase === "locked" && lockedIndex === idx;
                const isDimmed =
                  reelPhase === "locked" &&
                  lockedIndex !== null &&
                  lockedIndex !== idx;

                return (
                  <div
                    key={`${tile.kind}-${idx}`}
                    className={`gacha-tile flex flex-col items-center justify-between rounded-[16px] border px-2.5 py-3 text-center select-none ${
                      isLockedWinner ? "gacha-tile--locked" : ""
                    } ${isDimmed ? "gacha-tile--dimmed" : ""}`}
                    style={{
                      width: `${tileWidth}px`,
                      height: compact ? "92px" : "98px",
                      backgroundColor: tile.bg,
                      borderColor: isLockedWinner
                        ? tile.lockedBorder
                        : tile.border,
                      borderWidth: isLockedWinner ? "2px" : "1px",
                      boxShadow: isLockedWinner
                        ? tile.lockedShadow
                        : "0 1px 2px rgba(4, 69, 144, 0.05)",
                    }}
                  >
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap"
                      style={{
                        backgroundColor: tile.badgeBg,
                        color: tile.badgeText,
                      }}
                    >
                      {tile.kind === "free_rebate" ? (
                        <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                      ) : tile.kind === "stock_nvdax" ? (
                        <StockLogoIcon symbol="NVDAx" size={12} />
                      ) : tile.kind === "stock_netx" ? (
                        <StockLogoIcon symbol="NETx" size={13} />
                      ) : (
                        <Check className="h-2.5 w-2.5" aria-hidden="true" />
                      )}
                      <span>{tile.badge}</span>
                    </span>

                    <span
                      className="text-[20px] leading-none font-medium tracking-[-0.02em] text-[#0A0D12] tabular-nums sm:text-[22px]"
                      style={{
                        fontFamily:
                          "var(--font-display, var(--font-dm-sans), sans-serif)",
                      }}
                    >
                      {tile.headline}
                    </span>

                    <span className="text-[10.5px] font-medium whitespace-nowrap text-[#535862]">
                      {tile.sublabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Bottom Precision Pointer Needle */}
        <div
          ref={bottomNeedleRef}
          aria-hidden="true"
          className="gacha-needle pointer-events-none absolute bottom-1.5 left-1/2 z-20"
          style={{ transform: "translateX(-50%)" }}
        >
          <svg width="16" height="10" viewBox="0 0 16 10" fill="none">
            <path
              d="M8 0L14.5 8.5C15.1 9.3 14.5 10 13.5 10H2.5C1.5 10 0.9 9.3 1.5 8.5L8 0Z"
              fill={reelPhase === "locked" ? "#0A0D12" : "#0069E0"}
            />
          </svg>
        </div>
      </div>

      {/* Subtle Prize Legend Footer */}
      <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2 text-[11px] font-medium text-[#6B7280]">
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
          100% Free
        </span>
        <span aria-hidden="true">·</span>
        <span className="inline-flex items-center gap-1">
          <StockLogoIcon symbol="NVDAx" size={12} />
          +$0.50 NVDA
        </span>
        <span aria-hidden="true">·</span>
        <span className="inline-flex items-center gap-1">
          <StockLogoIcon symbol="NETx" size={13} />
          +$0.50 NET
        </span>
        <span aria-hidden="true">·</span>
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-[#9CA3AF]" />
          Standard Pay
        </span>
      </div>
    </div>
  );
}
