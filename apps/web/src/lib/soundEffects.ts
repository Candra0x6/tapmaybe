"use client";

import type { OutcomeKind } from "@tapmaybe/shared";

const MUTE_STORAGE_KEY = "tapmaybe_sfx_muted";
const MUTE_EVENT = "tapmaybe-sfx-mute-changed";

let sharedAudioCtx: AudioContext | null = null;
let cachedMuted: boolean | null = null;

function readMutedFromStorage(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function isSoundMuted(): boolean {
  if (cachedMuted !== null) return cachedMuted;
  cachedMuted = readMutedFromStorage();
  return cachedMuted;
}

export function setSoundMuted(muted: boolean): void {
  cachedMuted = muted;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? "1" : "0");
    } catch {
      // Ignore storage quota / private mode failures
    }
    window.dispatchEvent(new CustomEvent(MUTE_EVENT, { detail: { muted } }));
  }
}

export function toggleSoundMuted(): boolean {
  const next = !isSoundMuted();
  setSoundMuted(next);
  if (!next) {
    unlockAudio();
    playSoftClick();
  }
  return next;
}

export function subscribeSoundMute(
  callback: (muted: boolean) => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<{ muted: boolean }>).detail;
    callback(Boolean(detail?.muted));
  };
  window.addEventListener(MUTE_EVENT, handler);
  return () => window.removeEventListener(MUTE_EVENT, handler);
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined" || isSoundMuted()) return null;
  const AudioCtx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === "suspended") {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Call synchronously inside click/tap handlers so iOS Safari, Android Chrome,
 * and Desktop Brave immediately unlock Web Audio for the upcoming gacha & reveal.
 */
export function unlockAudio(): void {
  if (typeof window === "undefined" || isSoundMuted()) return;
  const ctx = getAudioContext();
  if (ctx && ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }
}

function scheduleTone(
  ctx: AudioContext,
  opts: {
    freq: number;
    endFreq?: number;
    startOffsetSec: number;
    durationSec: number;
    gainPeak: number;
    type?: OscillatorType;
  },
): void {
  const start = ctx.currentTime + opts.startOffsetSec;
  const end = start + opts.durationSec;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = opts.type ?? "sine";
  osc.frequency.setValueAtTime(opts.freq, start);
  if (opts.endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, opts.endFreq),
      end,
    );
  }

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(opts.gainPeak, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(end + 0.015);
}

/** Subtle UI toggle / unmute confirmation click. */
export function playSoftClick(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  scheduleTone(ctx, {
    freq: 760,
    endFreq: 980,
    startOffsetSec: 0,
    durationSec: 0.055,
    gainPeak: 0.06,
    type: "sine",
  });
}

/** Apple Pay-inspired tactile NFC tap impulse when Pay button is pressed. */
export function playTapStart(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  scheduleTone(ctx, {
    freq: 523.25, // C5
    endFreq: 659.25, // E5
    startOffsetSec: 0,
    durationSec: 0.09,
    gainPeak: 0.09,
    type: "triangle",
  });
  scheduleTone(ctx, {
    freq: 1046.5, // C6 subtle crystal harmonic
    startOffsetSec: 0.02,
    durationSec: 0.08,
    gainPeak: 0.035,
    type: "sine",
  });
}

/**
 * Crisp precision picker tick fired on every tile crossing in RewardGachaReel.
 * `decelProgress` (0 during cruise -> 1 right before stop) gently raises pitch
 * and adds physical tension as the reel slows toward the winning tile.
 */
export function playReelTick(decelProgress = 0): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const clamped = Math.max(0, Math.min(1, decelProgress));
  const baseFreq = 640 + clamped * 340;
  const gainPeak = 0.042 + clamped * 0.026;

  scheduleTone(ctx, {
    freq: baseFreq,
    endFreq: baseFreq * 0.62,
    startOffsetSec: 0,
    durationSec: 0.026,
    gainPeak,
    type: "triangle",
  });
  scheduleTone(ctx, {
    freq: baseFreq * 2.1,
    startOffsetSec: 0,
    durationSec: 0.014,
    gainPeak: gainPeak * 0.35,
    type: "sine",
  });
}

/** Crisp tactile lock chime the instant the winning gacha card snaps into center. */
export function playWinnerLock(outcome: OutcomeKind): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  if (outcome === "free_rebate") {
    // Bright emerald jackpot lock + ascending shimmer
    const notes = [523.25, 659.25, 783.99, 987.77, 1046.5]; // C5 E5 G5 B5 C6
    notes.forEach((freq, idx) => {
      scheduleTone(ctx, {
        freq,
        startOffsetSec: idx * 0.055,
        durationSec: idx === notes.length - 1 ? 0.42 : 0.2,
        gainPeak: idx === notes.length - 1 ? 0.11 : 0.08,
        type: "sine",
      });
      scheduleTone(ctx, {
        freq: freq * 2,
        startOffsetSec: idx * 0.055 + 0.01,
        durationSec: 0.14,
        gainPeak: 0.022,
        type: "triangle",
      });
    });
    return;
  }

  if (outcome === "stock_nvdax" || outcome === "stock_netx") {
    // Luxe fintech equity-drop chord (D5 F#5 A5 D6)
    const notes = [587.33, 739.99, 880.0, 1174.66];
    notes.forEach((freq, idx) => {
      scheduleTone(ctx, {
        freq,
        startOffsetSec: idx * 0.06,
        durationSec: idx === notes.length - 1 ? 0.38 : 0.22,
        gainPeak: idx === notes.length - 1 ? 0.105 : 0.075,
        type: "triangle",
      });
      scheduleTone(ctx, {
        freq: freq * 1.5,
        startOffsetSec: idx * 0.06 + 0.015,
        durationSec: 0.16,
        gainPeak: 0.02,
        type: "sine",
      });
    });
    return;
  }

  // Standard Paid: iconic crisp 2-note Apple Pay confirmation chime (G5 -> C6)
  scheduleTone(ctx, {
    freq: 783.99, // G5
    startOffsetSec: 0,
    durationSec: 0.13,
    gainPeak: 0.085,
    type: "sine",
  });
  scheduleTone(ctx, {
    freq: 1046.5, // C6
    startOffsetSec: 0.085,
    durationSec: 0.28,
    gainPeak: 0.095,
    type: "sine",
  });
}

/** Crisp credit-added blip when user tops up +$25 test balance. */
export function playTopUp(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  scheduleTone(ctx, {
    freq: 880.0, // A5
    startOffsetSec: 0,
    durationSec: 0.09,
    gainPeak: 0.07,
    type: "sine",
  });
  scheduleTone(ctx, {
    freq: 1318.51, // E6
    startOffsetSec: 0.065,
    durationSec: 0.18,
    gainPeak: 0.08,
    type: "sine",
  });
}

/** Warm POS confirmation chime on Merchant laptop when QR bill flips to PAID live. */
export function playMerchantPaid(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  scheduleTone(ctx, {
    freq: 659.25, // E5
    startOffsetSec: 0,
    durationSec: 0.12,
    gainPeak: 0.085,
    type: "sine",
  });
  scheduleTone(ctx, {
    freq: 987.77, // B5
    startOffsetSec: 0.09,
    durationSec: 0.14,
    gainPeak: 0.09,
    type: "sine",
  });
  scheduleTone(ctx, {
    freq: 1318.51, // E6
    startOffsetSec: 0.18,
    durationSec: 0.3,
    gainPeak: 0.085,
    type: "sine",
  });
}
