# TapMaybe — Wave 2.4 QA, 7-Layer Visual Diff & Release Audit Report

> **Product:** TapMaybe — Single-Page Shielded Instant Coffee POS with Sub-Second On-Chain VRF Rewards  
> **Competition:** Solana Blitz v11 (MagicBlock) — *"Play the Market: Entertainment Finance"*  
> **Audit Owner:** QA, Visual Diff & Release Audit Engineer (`qa-devops`)  
> **Audit Date:** 2026-12-16  
> **Exit Gate 2 Verdict:** **PASS (READY FOR PHASE 3 RELEASE & SUBMISSION)**  

---

## 1. Executive Summary

TapMaybe passed end-to-end production build verification, live Solana Devnet + MagicBlock Intel TDX PER browser QA, 7-layer pixel-level Visual Diff inspection against `geniestudio.app`, security & secret hygiene scanning, and Devnet vault replenishment.

| Verification Gate | Result | Key Metrics / Evidence |
| --- | :---: | --- |
| **Workspace Typecheck (`pnpm typecheck`)** | **PASS** | `0` errors across `@tapmaybe/shared`, `@tapmaybe/web`, `@tapmaybe/devnet-scripts` |
| **Serialized Production Build (`pnpm --filter @tapmaybe/web build`)** | **PASS** | `0` errors; `cpus: 4`, `workerThreads: false`, `productionBrowserSourceMaps: false`; First Load JS `223 kB` |
| **Cold-Start Incognito Browser E2E (Brave CDP `:9222`)** | **PASS** | **`0` console errors**, **`0` hydration warnings**, **`0` page exceptions**, **`0` network failures (4xx/5xx)** |
| **Live Intel TDX PER + Free Ephemeral VRF Checkouts** | **PASS** | All 3 authentic VRF outcomes observed (`free_rebate`, `stock_bonus` NVDAx & NETx via Magic ATA, `normal_paid`); felt latency **`325 ms – 668 ms`** (paid/free) & **`1.00 s – 1.04 s`** (first-win Magic ATA drop) |
| **7-Layer Visual Diff vs `geniestudio.app`** | **PASS** | `7 / 7` layers verified PASS across `1440×900`, `1280×800`, and `390×844` after 6 surgical polish fixes |
| **Security, Privacy & Secret Hygiene Audit** | **PASS** | `0` personal identifiers, `0` `workers.dev` URLs, `0` `"Netflix"` asset errors, `0` leaked server secrets in `.next/static` or repo; all `.env.local` / `.tapmaybe-keys/` / `target/` gitignored |
| **Devnet Vault Replenishment & Proof-of-Work** | **PASS** | `58` confirmed L1 Program txs, `28` confirmed L1 RewardPool commits (`32` on-chain draws), `RewardPool = $500.00 tUSDC`, `NVDAx = 5.0`, `NETx = 5.0`, `er_fee_payer = 0.2490 SOL` |

---

## 2. Production Build Verification (Serialized, RAM-Safe)

Executed strictly serialized with no concurrent Rust/Anchor build processes running and hardware safety config verified in [next.config.ts](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/apps/web/next.config.ts):

- **Config Guards Verified:** `experimental: { cpus: 4, workerThreads: false }`, `productionBrowserSourceMaps: false`, `transpilePackages: ["@tapmaybe/shared"]`.
- **Typecheck (`pnpm typecheck`):** Exited `0` across all 3 workspace packages (`@tapmaybe/shared`, `@tapmaybe/web`, `@tapmaybe/devnet-scripts`).
- **Final Post-Polish Production Build (`pnpm --filter @tapmaybe/web build`):** Exited `0` (`Next.js 15.5.31`, `5/5` static pages generated cleanly including `/icon.svg`, all 6 App Router API routes compiled cleanly):

| Route | Type | Size | First Load JS |
| --- | :---: | :---: | :---: |
| `/` | Static | `25.3 kB` | `223 kB` |
| `/_not-found` | Static | `992 B` | `104 kB` |
| `/icon.svg` | Static | `0 B` | `0 B` |
| `/api/health`, `/api/state`, `/api/session`, `/api/topup`, `/api/checkout`, `/api/receipt/[id]` | Dynamic (Node.js) | `139 B` each | `103 kB` |

---

## 3. 7-Layer Visual Diff Audit vs `geniestudio.app`

Every screenshot captured from the live production build on port `3098` was visually inspected side-by-side against the frozen reference captures in [docs/01-research/ref-screenshots/](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/01-research/ref-screenshots/) (`hero-1440.png`, `section-mockup-1440.png`, `section-mid-1440.png`, `section-pricing-1440.png`, `mobile-390.png`).

### Captured QA Visual Evidence ([docs/02-dev/qa-screenshots/](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/02-dev/qa-screenshots/))

| Capture File | Viewport | State / Visual Coverage |
| --- | :---: | --- |
| [pos-idle-1440.png](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/02-dev/qa-screenshots/pos-idle-1440.png) | `1440×900` | Cold-start idle POS: floating white pill nav, Iced Latte (`$5.00`) pre-selected, glossy 3D blue Demo Card (`$25.00 tUSDC`), Reward Pool, dashed Ready-to-Print dock |
| [pos-idle-1280.png](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/02-dev/qa-screenshots/pos-idle-1280.png) | `1280×800` | Compact laptop viewport: zero overflow, single-line card header pills, full 3-column bento balance |
| [pos-idle-mobile-390.png](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/02-dev/qa-screenshots/pos-idle-mobile-390.png) | `390×844` (`2x`) | Mobile POS: crisp `TapMaybe` brand (no truncation), 3-col menu row (`Butter Croissant` unclipped), 3D card + primary obsidian CTA above the fold (`bottom = 726px <= 844px`) |
| [pos-outcome-free-1440.png](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/02-dev/qa-screenshots/pos-outcome-free-1440.png) | `1440×900` | Branch A (`100% Free Rebate`, VRF Roll `#13`, `325 ms`): Mint `#D3F6E3` wash, struck `$6.00` -> `$0.00`, emerald glow ring, sliding thermal receipt w/ QR |
| [pos-outcome-stock-1440.png](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/02-dev/qa-screenshots/pos-outcome-stock-1440.png) | `1440×900` | Branch B (`NVDAx Stock Bonus`, VRF Roll `#58`, `1.00 s`): Lilac `#F1E6FF` wash, 3D metallic foil card (`NVIDIA Corp.`, `0 SOL rent`, `+0.003571 NVDAx`), live card badge `NVDAx $0.50` |
| [pos-outcome-normal-1440.png](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/02-dev/qa-screenshots/pos-outcome-normal-1440.png) | `1440×900` | Branch C (`Normal Shielded Paid`, VRF Roll `#97`, `668 ms`): Sky-ice `#EBF6FF` wash, Apple Pay checkmark, `+$0.20 added to Merchant Reward Pool`, receipt 4% + 1% split |
| [pos-proof-drawer-1440.png](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/02-dev/qa-screenshots/pos-proof-drawer-1440.png) | `1440×900` | Expanded `"On-Chain Proof & Stack"` drawer showing all 7 copyable Devnet addresses & Explorer links cleanly in one viewport |
| [pos-wallet-modal-1440.png](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/02-dev/qa-screenshots/pos-wallet-modal-1440.png) | `1440×900` | Genie Studio pure-white light-mode Solana Wallet Adapter modal (`rgb(255, 255, 255)`, `32px` radius, Phantom & Solflare cards) + `L1 Proof Anchored ✓` badge on receipt |

### 7-Layer Visual Diff Verdict Table

| Layer | Genie Studio Reference Spec | TapMaybe Measured / Visual Audit | Verdict |
| --- | --- | --- | :---: |
| **1. Layout Grid & Proportions** | Floating centered pill nav (`64px`), generous 3-zone bento shell, zero horizontal overflow across `1440`, `1280`, `390` | `overflowX = false` at `1440×900`, `1280×800`, `390×844`; full POS fits in `1440×900` (`fitsOneViewportHeight: true`); mobile primary CTA sits above fold (`bottom: 726px <= 844px`) | **PASS** |
| **2. Typography** | `Aeonik 500` twin (`DM Sans 500`) display, `Geist 500/600` UI (no heavy 700/800 slop), `Geist Mono` tabular numerals | `document.fonts` verified all 3 loaded: `["DM Sans", "Geist", "Geist Mono"]`; `h1` computed `DM Sans` weight `500`, body `Geist`, receipt/balances `Geist Mono` `tabular-nums` | **PASS** |
| **3. Color Palette & WCAG AA** | Pure `#FFFFFF` canvas, sky-ice gradient wash (`#FAFDFF → #E1F1FF`), pastel bento triad (`#CCE7FF`, `#F1E6FF`, `#D3F6E3`), whisper `#F9FAFB`, obsidian `#181D27` CTAs, WCAG AA contrast | Exact hex palette matched; `#065F46` on Mint (`6.61:1`), `#5B21B6`/`#6D28D9` on Lilac (`>6.3:1`), `#0069E0` on `#F0F8FF` (`4.78:1`), `#FFFFFF` on `#181D27` (`16.88:1`); wallet modal verified pure white `rgb(255, 255, 255)` | **PASS** |
| **4. Spacing System** | Harmonic `8px` spacing scale (`16/20/24/32px`), generous card breathing room, balanced vertical grouping | Balanced padding across all 3 columns; Reward Pool stays tightly grouped (`justify-start gap-4`); wallet modal title cleared cleanly below close button | **PASS** |
| **5. Component Inventory & Radii** | `32px` outer bento & nav pills, `24px` 3D glossy blue card (`#479DFF → #0069E0` + `#80BBFF` specular bevel), serrated white thermal receipt, obsidian pill CTAs | All radii (`32px`/`24px`/`16px`/`9999px`) & glossy 3D specular card match `geniestudio.app` `.c-folder__front` and `.c-features__card`; clean scannable SVG QR & serrated zigzag receipt edge | **PASS** |
| **6. Atmosphere & Texture** | Zero grain/noise, **zero `backdrop-filter` blur (`blurEls === 0`)**, cool blue-tinted soft elevation (`rgba(4, 69, 144, 0.08)`), flat tonal layering | Computed `blurEls === 0` across all 3 viewports; zero noise filters; soft sky-ice wash and blue-tinted 3D lift verified | **PASS** |
| **7. Responsive & Motion Cues** | Mobile `390×844` adaptation, `>=44px` touch targets, `#66B8FF` focus rings, GPU-only transforms, `prefers-reduced-motion: reduce` fallback | `prefers-reduced-motion: reduce` verified active via CDP `Emulation.setEmulatedMedia` (`mediaMatches: true`, `pingAnimationDuration: 1e-05s`); smooth GPU transitions & instant reset verified | **PASS** |

### Visual Polish Fixes Executed During Wave 2.4 Inspection Loop

Six concrete defects were detected during the first screenshot inspection pass and immediately remediated, rebuilt, and visually re-verified:

1. **Zero-404 Favicon Fix ([icon.svg](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/apps/web/src/app/icon.svg) & [favicon.ico](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/apps/web/public/favicon.ico)):** Eliminated the `/favicon.ico` 404 console error by adding the TapMaybe glossy blue card+sparkle SVG icon and valid 32×32 ICO binary.
2. **Removed Double `+` Icon & Card Header Wrapping ([CheckoutStage.tsx](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/apps/web/src/components/pos/CheckoutStage.tsx)):** Removed redundant `<Plus />` icon next to `"+ Top Up Test USDC"` and added `whitespace-nowrap shrink-0` + compact mobile padding so `"Shielded Checkout Ready"` and `"+ Top Up Test USDC"` remain on one crisp line at `1440`, `1280`, and `390`.
3. **Eliminated Mobile `390px` Brand Truncation ([TopNav.tsx](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/apps/web/src/components/pos/TopNav.tsx)):** Prevented `"TapMaybe"` from truncating to `"TapMay..."` on `390×844` by removing `truncate` and refining mobile pill spacing.
4. **Fixed Mobile `"Butter Croissant"` Clipping & Desktop Reward Pool Vertical Gap ([MenuColumn.tsx](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/apps/web/src/components/pos/MenuColumn.tsx)):** Constrained mobile menu title container with `w-full` and crisp line wrap so `"Butter Croissant"` stays inside its tile border; changed `RewardPoolCard` from `justify-between` to `justify-start gap-4` so expanding the Proof Drawer never creates an awkward empty gap inside the purple bento card.
5. **Cleared Wallet Modal Title from Close Button ([globals.css](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/apps/web/src/styles/globals.css)):** Increased `.wallet-adapter-modal-title` top padding (`36px → 52px`) and set `font-size: 22px` so the top-right `×` close button has generous whitespace clearance from the modal heading.
6. **Prevented Clipping of Active Receipt History Ring ([ThermalReceiptPanel.tsx](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/apps/web/src/components/pos/ThermalReceiptPanel.tsx)):** Updated the `Recent Verified Taps` scroll container padding (`pr-0.5 → p-1`) so the active `#0099FF` ring renders intact on all four edges.

---

## 4. Cold-Start Incognito Browser E2E Results (Live Devnet + Intel TDX PER)

Driven via [tests/e2e/browser-qa-cdp.mjs](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/tests/e2e/browser-qa-cdp.mjs) in an isolated incognito Brave CDP context against production server `http://127.0.0.1:3098` (machine-readable artifact: [e2e-results.json](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/02-dev/qa-screenshots/e2e-results.json)):

- **Runtime Health Preflight (`GET /api/health`):** `status: "healthy"`, `activeRail: "tee_per"`, `teeAttestationVerified: true`, `vrfOracleReady: true`, `rpcLatencyMs: 188 ms`.
- **Console Errors:** **`0`**
- **React Hydration Warnings:** **`0`**
- **Uncaught Page Exceptions:** **`0`**
- **HTTP 4xx/5xx Network Failures:** **`0`**

### Live Browser Tap Execution Log (5 Consecutive Real Devnet Taps)

| Tap # | Menu Item | VRF Roll | Authentic On-Chain Outcome | UI Measured Latency | Card Balance After | Pool Balance After | QR SVG |
| :---: | --- | :---: | --- | :---: | :---: | :---: | :---: |
| 1 *(1-click default)* | Iced Latte (`$5.00`) | `#97` | **Normal Shielded Paid** (`+$0.20` pool, `$0.05` fee) | `668 ms` | `$20.00` | `$471.76` | PASS |
| 2 *(switched menu)* | Matcha Latte (`$6.00`) | `#83` | **Normal Shielded Paid** (`+$0.24` pool, `$0.06` fee) | `358 ms` | `$14.00` | `$472.00` | PASS |
| 3 *(reset from reveal)* | Butter Croissant (`$4.00`) | `#58` | **Stock Bonus: `+$0.50 NVDAx`** *(NVIDIA Corp., Magic ATA `0 SOL` rent)* | `1.00 s` | `$10.00` (`NVDAx $0.50`) | `$472.16` | PASS |
| 4 | Iced Latte (`$5.00`) | `#53` | **Stock Bonus: `+$0.50 NETx`** *(Cloudflare, Inc., Magic ATA `0 SOL` rent)* | `1.04 s` | `$5.00` (`NVDAx $0.50`, `NETx $0.50`) | `$472.36` | PASS |
| *(Top-Up)* | `+ Top Up Test USDC` | — | **`+$25.00 tUSDC`** (`$5.00 → $30.00`, zero accidental tap) | `3.11 s` | `$30.00` | `$472.36` | — |
| 5 | Matcha Latte (`$6.00`) | `#13` | **100% Free Rebate** (`-$6.00` pool, buyer paid `$0.00`) | **`325 ms`** | `$30.00` *(untouched)* | `$466.36` | PASS |

- **Non-Blocking Async L1 Proof Anchoring Verified in DOM:** Receipt `#TM-0005` upgraded automatically in place from `Anchoring L1 proof...` to **`L1 Proof Anchored ✓`** in `2,136 ms`, linking directly to verified Solana Devnet L1 transaction [`nsb9TKrepRcjT3CoXFMPGXTaSMSqbiLnM1R1TLAkvEfUXfvngJAvRuhDxDW9YLPDmzfy1X136pk4ZYbpqKSh78B`](https://explorer.solana.com/tx/nsb9TKrepRcjT3CoXFMPGXTaSMSqbiLnM1R1TLAkvEfUXfvngJAvRuhDxDW9YLPDmzfy1X136pk4ZYbpqKSh78B?cluster=devnet).
- **Menu Switching Verified:** `Matcha Latte` -> `Tap Virtual Card — Pay $6.00`; `Butter Croissant` clicked directly while reveal was active -> cleanly reset to `Tap Virtual Card — Pay $4.00`; `Iced Latte` -> `Tap Virtual Card — Pay $5.00`.
- **Light-Mode Wallet Modal Verified:** Clicked `Connect Wallet` -> `.wallet-adapter-modal-wrapper` rendered with `backgroundColor: rgb(255, 255, 255)`, `borderRadius: 32px`, `titleColor: rgb(10, 13, 18)` (`isLightModeWhite: true`) and closed cleanly.

---

## 5. PRD Acceptance Criteria Verification Matrix (`AC-01` – `AC-16`)

| AC ID | Criterion Summary | Status | Verified Live Evidence |
| :---: | --- | :---: | --- |
| **AC-01** | Anchor program compiles (`anchor-lang = "=1.0.3"`, `ephemeral-rollups-sdk = "=0.18.2"`) and deploys to Solana Devnet | **PASS** | Verified in `programs/tapmaybe/Cargo.toml` + live Program `HgVKBsXiVjnfpFVcGrsEtq2diaGweK8ptg6vVTLzPYKd` (`58` confirmed L1 txs) |
| **AC-02** | Devnet SPL mints `tUSDC`, `NVDAx` (NVIDIA Corp.), `NETx` (Cloudflare, Inc.) + vaults initialized & delegated to `devnet-tee.magicblock.app` | **PASS** | `scripts/devnet/deployment.json` + `/api/health` (`teeAttestationVerified: true`, `MTEWGuqx...`) + post-QA vaults replenished (`$500.00 tUSDC`, `5.0 NVDAx`, `5.0 NETx`) |
| **AC-03** | `.magic_fee_vault(...)` + funded delegated `er_fee_payer` PDA survives `> 15` consecutive commits without `0xA0000000` | **PASS** | Wired in `programs/tapmaybe/src/instructions/commit_receipt.rs`; `RewardPool` PDA has `28` confirmed L1 commits (`er_fee_payer = 0.2490 SOL`) |
| **AC-04** | `>= 20` real Devnet checkouts across Program ID, Relayer Wallet, and `platformFeeAccount` Fee Vault | **PASS** | `32` live draws recorded in `RewardPool` (`58` Program L1 txs, `100+` Relayer L1 txs, active Fee Vault `eqoZrZJx8x5CQsdoboCu3rwANcqXbgh4LppjgGbcKhK`) |
| **AC-05** | Fresh incognito load shows Iced Latte (`$5.00`) pre-selected + Judge Demo Card (`$25.00`, `"Shielded Checkout Ready"`) ready for 1-click zero-popup tap | **PASS** | Verified in [pos-idle-1440.png](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/02-dev/qa-screenshots/pos-idle-1440.png) & Tap #1 executed directly with zero pop-ups |
| **AC-06** | Selecting Iced Latte (`$5`), Matcha (`$6`), Croissant (`$4`) locks CTA price and resets active reveal cleanly | **PASS** | Verified in `e2e-results.json` (`menuSwitchChecks`: `$6.00`, `$4.00` from reveal, `$5.00`) |
| **AC-07** | Clicking `+ Top Up Test USDC` credits `+$25.00` in place without triggering checkout; cap/rate guards wired | **PASS** | Verified `$5.00 -> $30.00` live credit with zero accidental tap; rate-limit (`5/5 min`) & `$250.00` cap verified in backend & API E2E |
| **AC-08** | Optional `Connect Wallet` modal & session activation / switch-back flow wired | **PASS** | Pure-white light-mode Solana Wallet Adapter modal verified in [pos-wallet-modal-1440.png](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/02-dev/qa-screenshots/pos-wallet-modal-1440.png); `/api/session` wallet activation & `switch_to_demo` routes built & verified |
| **AC-09** | All 3 authentic on-chain VRF branches (`Free Rebate`, `NVDAx`/`NETx` Magic ATA Stock Bonus, `Normal Shielded`) observed with exact copy & receipts | **PASS** | All 3 branches + both stock tickers (`NVDAx` & `NETx`) witnessed live and captured in `pos-outcome-{free,stock,normal}-1440.png` |
| **AC-10** | Token conservation (`Σ Debits === Σ Credits`), 100% gross merchant settlement, 4%/1% splits, VRF replay guard, solvency fallback | **PASS** | Verified in `vrf_callback.rs` checked arithmetic, `StaleVrfNonce`/`CheckoutNotPending` guards, `A -> B -> C` solvency fallback, and live receipt deltas (`$5.00 -> +$0.20 pool + $0.05 fee`, `$6.00 -> -$6.00 rebate`, `$4.00 -> +$0.16 pool`) |
| **AC-11** | Sliding thermal receipt with scannable SVG QR, VRF hash, real latency, and working Solana Devnet Explorer link | **PASS** | All 5 taps rendered `<svg>` QR + truncated VRF randomness + real ms latency (`325 ms – 1.04 s`) + verified Devnet L1 Explorer link |
| **AC-12** | Collapsible `"On-Chain Proof & Stack"` drawer displays live links & addresses for Program ID, Relayer, `platformFeeAccount`, Reward Pool, and mints | **PASS** | Verified `9` Explorer links & all 7 addresses in [pos-proof-drawer-1440.png](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/02-dev/qa-screenshots/pos-proof-drawer-1440.png) |
| **AC-13** | `Order Again / Tap Again` and menu item click complete 1-second repeat loop with live updated USDC, `NVDAx`/`NETx`, and Pool balances | **PASS** | Verified across 5 consecutive browser taps with live balance updates (`$25 -> $20 -> $14 -> $10 -> $5 -> $30`, `NVDAx $0.50`, `NETx $0.50`, Pool `$471.56 -> $466.36`) |
| **AC-14** | 7-Layer Visual Diff vs `geniestudio.app` passes at `1440×900`, `1280×800`, `390×844` with zero horizontal overflow, mobile CTA above fold, WCAG AA & reduced-motion | **PASS** | All 7 layers & 3 viewports visually verified PASS after polish loop |
| **AC-15** | Cold-start browser E2E logs `0` console errors, `0` uncaught page errors, `0` hydration warnings | **PASS** | `consoleErrors: []`, `consoleWarnings: []`, `pageExceptions: []`, `networkFailures: []` |
| **AC-16** | Zero personal names/emails, zero `workers.dev`, zero `"Netflix"` errors, zero leaked server secrets, clean serialized `pnpm build` | **PASS** | Automated repo + `.next/static` grep returned `0` leaks; `.env.local` / `.tapmaybe-keys/` / `target/` gitignored; clean serialized `pnpm build` passed *(public slug hosting deployment scheduled in Phase 3 release step)* |

---

## 6. Security, Secret Hygiene & Personal Info Audit

- **Client Static Bundle Scan (`apps/web/.next/static/`):** `0` matches for personal identifiers, personal email addresses, `workers.dev`, `"Netflix"`, `TAPMAYBE_RELAYER`, `TAPMAYBE_DEMO_POOL`, or `TAPMAYBE_SESSION_SECRET`.
- **Source & Docs Scan (`apps/`, `packages/`, `programs/`, `scripts/`, `docs/`, `tests/`, root manifests):** `0` personal names or personal emails; `0` occurrences of `"Netflix"` in any application/contract/script source (`NETx` = **Cloudflare, Inc.** everywhere); `0` `?token=` or `workers.dev` references in client code.
- **Git Secret Hygiene (`git ls-files` & `git status --ignored`):** `.env.local`, `apps/web/.env.local`, `.tapmaybe-keys/`, and `target/` are strictly ignored (`!!`) and have `0` tracked files.
- **Process Cleanup:** Temporary QA server on port `3098` terminated cleanly via exit trap (`PORT_3098_CLEAN`, zero orphan `next-server` / `next start` processes).

---

## 7. Live Devnet Proof-of-Work Registry & Replenishment Proofs

| Component | Solana Devnet Address | Explorer Verification |
| --- | --- | --- |
| **TapMaybe Program ID** | `HgVKBsXiVjnfpFVcGrsEtq2diaGweK8ptg6vVTLzPYKd` | [Explorer ↗](https://explorer.solana.com/address/HgVKBsXiVjnfpFVcGrsEtq2diaGweK8ptg6vVTLzPYKd?cluster=devnet) (`58` confirmed L1 txs) |
| **Relayer / Authority Wallet** | `xXWLoU5gFv1SQJ1sM6sSjhD6vW7xFXE4EwtwiMGwC5X` | [Explorer ↗](https://explorer.solana.com/address/xXWLoU5gFv1SQJ1sM6sSjhD6vW7xFXE4EwtwiMGwC5X?cluster=devnet) (`100+` confirmed L1 txs) |
| **`platformFeeAccount` (Fee Vault Owner)** | `eqoZrZJx8x5CQsdoboCu3rwANcqXbgh4LppjgGbcKhK` | [Explorer ↗](https://explorer.solana.com/address/eqoZrZJx8x5CQsdoboCu3rwANcqXbgh4LppjgGbcKhK?cluster=devnet) (Fee eATA: `25hcBJWuGZqsocaYnKMPv5nyZ8ftJYYTwfwyG5CKh8Hi`) |
| **Merchant Reward Pool PDA (`tee_per`)** | `6L4Je8H3Ro47q8qvHBnWEYZpnwune2VoYqTinmCNRo9u` | [Explorer ↗](https://explorer.solana.com/address/6L4Je8H3Ro47q8qvHBnWEYZpnwune2VoYqTinmCNRo9u?cluster=devnet) (`28` confirmed L1 commits) |
| **Intel TDX PER Validator** | `MTEWGuqxUpYZGFJQcp8tLN7x5v9BSeoFHYWQQ3n3xzo` | `https://devnet-tee.magicblock.app` (`teeAttestationVerified: true`) |
| **`tUSDC` Mint** | `6gXKT27N9xYSpnHE28Rk7JPfBEVoJedMHaxR5SdRDvDf` | [Explorer ↗](https://explorer.solana.com/address/6gXKT27N9xYSpnHE28Rk7JPfBEVoJedMHaxR5SdRDvDf?cluster=devnet) |
| **`NVDAx` Mint (NVIDIA Corp.)** | `68iWANecyHkkykmoPYrDXNoSgwLFH2BUQjvKePC66MG6` | [Explorer ↗](https://explorer.solana.com/address/68iWANecyHkkykmoPYrDXNoSgwLFH2BUQjvKePC66MG6?cluster=devnet) |
| **`NETx` Mint (Cloudflare, Inc.)** | `A6XjPFG83ckpe5iVxJNPpWEPRGc4MZVvAGqFQFw7Kg9E` | [Explorer ↗](https://explorer.solana.com/address/A6XjPFG83ckpe5iVxJNPpWEPRGc4MZVvAGqFQFw7Kg9E?cluster=devnet) |
| **Latest Verified L1 Receipt Anchor Tx** | `nsb9TKrepRcjT3CoXFMPGXTaSMSqbiLnM1R1TLAkvEfUXfvngJAvRuhDxDW9YLPDmzfy1X136pk4ZYbpqKSh78B` | [Explorer ↗](https://explorer.solana.com/tx/nsb9TKrepRcjT3CoXFMPGXTaSMSqbiLnM1R1TLAkvEfUXfvngJAvRuhDxDW9YLPDmzfy1X136pk4ZYbpqKSh78B?cluster=devnet) |

### Post-QA Devnet Vault Replenishment (`pnpm devnet:topup`)
- **Reward Pool:** `+$33.64 tUSDC -> $500.00 tUSDC` (ER tx `53USvpaRan7YL1KPELTWptjZsGMh9g7nC6qKFAVM2in9WwqM4ZN5eNygr5Lwm6NhQfVUMjgMzVmnqL8xBamw1oiY`)
- **`NVDAx` Stock Vault:** `+17,855 raw -> 5.000000 NVDAx` (ER tx `4wZZYoUPiW9tYZJhCYaU7bQHXNuEYfQEpccNFsHrbAbh5v3A8ixbWT8bi2ztSUA77pbXckBq7dk8vDmCWKtayQcm`)
- **`NETx` Stock Vault:** `+8,694 raw -> 5.000000 NETx` (ER tx `2voKyjYY9V5A6efUGnoHGwfsNqkW4zwBAx7E5H8TEbjCTc7Wh6QayiLtwz3tPV6pMHgy1cBkJSkV4zwrcNpW74fc`)
- **`er_fee_payer` PDA Balance:** `0.2490 SOL` (ready for continuous L1 commits)
