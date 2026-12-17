# TapMaybe — Phase 2 Engineering Sprint Board & Task Ledger

> **Product:** TapMaybe — Single-Page Shielded Instant Coffee POS with Sub-Second On-Chain VRF Rewards  
> **Competition:** Solana Blitz v11 (MagicBlock) — *"Play the Market: Entertainment Finance"* (Submission Deadline: **Dec 22, 2026, 10:00 UTC**)  
> **Phase:** Phase 2 — Parallel Development, Live Devnet Integration & Release Gate  
> **Ledger Owner:** Engineering Manager / PM (`pm`)  
> **Frozen Upstream Contracts:**
> - [SWARM_WORKFLOW.md](../SWARM_WORKFLOW.md)
> - [PRD.md](../01-research/PRD.md)
> - [ARCHITECTURE.md](../01-research/ARCHITECTURE.md)
> - [PROGRAM_SPEC.md](../contracts/PROGRAM_SPEC.md)
> - [API_CONTRACT.md](../contracts/API_CONTRACT.md)

---

## 0. Frozen Contract Alignment & Scope Guardrails

Before starting Wave 2.1, all 7 engineering roles operate under these locked Phase 1B decisions (zero re-litigation during Phase 2):

1. **Canonical Branch A Accounting (`PROGRAM_SPEC.md` §3):** On `100% Free Rebate`, Buyer escrow (`price`) is refunded `100%` (`net paid = $0.00`), while `RewardPool` pays `price - platform_fee` (`99%`) to Merchant + `platform_fee` (`1%`) to `platformFeeAccount` (total pool debit = exact `price`; solvency guard checks `live_pool_amount >= price && tracked_pool_usdc >= price`). Paid Branches B & C split `95%` Merchant / `4%` `RewardPool` / `1%` `platformFeeAccount`.
2. **Authoritative Demo Top-Up & Reserve Parameters (`API_CONTRACT.md` §1 & `PROGRAM_SPEC.md` §7):**
   - Demo Card initial balance: `$25.00 tUSDC`; 1-click `+ Top Up Test USDC` increment: `+$25.00 tUSDC`; rate limit: max `5` top-ups per `5 min`; frozen max card balance cap: **`$250.00 tUSDC`** (`maxBalanceUsdcMicro = 250_000_000`).
   - Vault seeds on Devnet: Reward Pool `>= $500.00 tUSDC`, Faucet `$10,000.00 tUSDC`, Stock Vaults `5.0 NVDAx` (`5_000_000` raw ≈ `1,400` drops) & `5.0 NETx` (`5_000_000` raw ≈ `1,150` drops), `er_fee_payer` PDA `>= 0.5 SOL`.
3. **Canonical Asset Metadata (Zero Drift):** `NVDAx` = **NVIDIA Corp.** (`3,571` raw / `$0.50` @ `$140.00`); `NETx` = **Cloudflare, Inc.** (`4,347` raw / `$0.50` @ `$115.00` — **never** Netflix).
4. **Exact Dependency Pins (`ARCHITECTURE.md` §6 & `PROGRAM_SPEC.md`):**
   - Rust: `anchor-lang = "=1.0.3"` (`init-if-needed`), `anchor-spl = "=1.0.3"` (`token`, `associated_token`), `ephemeral-rollups-sdk = "=0.18.2"` (`anchor`, `access-control`, `vrf` — omit `"spl"`).
   - Node/TS: `@solana/web3.js = "^1.99.0"` (**never v3**), `@solana/spl-token = "^0.4.15"`, `@coral-xyz/anchor = "0.32.1"`, `@magicblock-labs/ephemeral-rollups-sdk = "0.18.2"`, `next = "^15.5.0"`, `react = "^19.0.0"`, `qrcode.react = "^4.2.0"`, `@solana/wallet-adapter-react = "^0.15.39"`.
5. **MVP Out-of-Scope Protection (`PRD.md` §6):** Single-page POS only — no multi-page routes, no merchant admin portal, no auth/email signup, no multi-item shopping cart, no DEX swaps, no speculative feature flags or unused env vars.

---

## 1. Strict Directory Ownership Table (Zero-Conflict Wave 2.2 Policy)

Every role has **exclusive write boundaries**. No agent may modify files outside its owned paths without an explicit handoff logged by `pm` and approved by `architect`.

| Role | Engineering Title | Exclusive Write Paths | Read-Only Dependencies | Explicitly Forbidden Paths (Collision Prevention) |
| --- | --- | --- | --- | --- |
| **`pm`** | Engineering Manager / Delivery Lead | `docs/01-research/PRD.md`, `docs/01-research/RISK_REGISTER.md`, `docs/02-dev/TASKS.md`, `docs/03-submit/SUBMISSION_CHECKLIST.md` | All docs, test reports, audit outputs | All source code (`programs/`, `packages/`, `apps/`, `scripts/`, `tests/`) |
| **`architect`** | Staff Engineer / Tech Lead | Root configs (`package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `.env.example`, `.gitignore`), `apps/web/{package.json,tsconfig.json,next.config.ts}` (Wave 2.1 scaffold), `packages/shared/**`, `docs/01-research/ARCHITECTURE.md`, `docs/contracts/**` | All Phase 1 research docs, Anchor target IDL (`target/idl/tapmaybe.json`) | `programs/tapmaybe/src/**`, `apps/web/src/server/**`, `apps/web/src/app/**`, `apps/web/src/components/**`, `apps/web/src/styles/**` (except PR/integration fixes approved in Wave 2.3) |
| **`solana-eng`** | Smart Contract Engineer (Rust / Anchor) | `Anchor.toml`, `Cargo.toml`, `Cargo.lock`, `programs/tapmaybe/**`, `scripts/devnet/**`, `tests/anchor/**` | `docs/contracts/PROGRAM_SPEC.md`, `docs/01-research/TECH_FEASIBILITY.md` | `packages/shared/**`, `apps/web/**`, `tests/e2e/**` *(IDL sync to `packages/shared/src/idl/` is executed by `architect` in `T-301`)* |
| **`be-eng`** | Backend & Relayer Engineer | `apps/web/src/server/**`, `apps/web/src/app/api/**` | `packages/shared/**`, `docs/contracts/API_CONTRACT.md`, `scripts/devnet/deployment.json` | `programs/**`, `scripts/devnet/**`, `apps/web/src/styles/**`, `apps/web/src/components/**`, `apps/web/src/hooks/**`, `apps/web/src/lib/**`, `apps/web/src/app/{layout,page,providers}.tsx` |
| **`designer`** | Design Systems & Motion Engineer | `apps/web/src/styles/**` (`tokens.css`, `animations.css`, `globals.css`), visual diff audit notes (`docs/02-dev/VISUAL_DIFF_REPORT.md` if generated in Wave 2.4) | `docs/01-research/DESIGN_EXTRACTION_GENIESTUDIO.md`, `docs/01-research/UX_WIREFRAME_SPEC.md`, `docs/01-research/ref-screenshots/**` | `apps/web/src/components/**`, `apps/web/src/hooks/**`, `apps/web/src/lib/**`, `apps/web/src/server/**`, `apps/web/src/app/**`, `programs/**` |
| **`fe-eng`** | Frontend & Web3 Application Engineer | `apps/web/src/components/**`, `apps/web/src/hooks/**`, `apps/web/src/lib/**`, `apps/web/src/app/{layout,page,providers}.tsx` | `packages/shared/**`, `apps/web/src/styles/**`, `docs/contracts/API_CONTRACT.md`, `docs/01-research/UX_WIREFRAME_SPEC.md` | `apps/web/src/styles/**`, `apps/web/src/server/**`, `apps/web/src/app/api/**`, `packages/shared/**`, `programs/**` |
| **`qa-devops`** | QA, Security & Release Engineer | `tests/e2e/**`, `tests/invariants/**`, deployment configs/scripts (root or `scripts/deploy/`), QA & hygiene audit reports (`docs/02-dev/*AUDIT*.md`) | Full repository (read-only during audits), live Devnet RPC/Explorer, deployed URL | Application source files (`programs/tapmaybe/src/**`, `apps/web/src/**`, `packages/shared/src/**`) — file bug tickets back to owning engineer |

### Shared Contract Change Protocol
- **`packages/shared/src/types.ts` & `constants.ts` are frozen after Wave 2.1.** Any required field change during Wave 2.2/2.3 MUST go through `architect`, updating both `packages/shared/` and `docs/contracts/API_CONTRACT.md` atomically before `be-eng` or `fe-eng` consumes it.
- **Zero Cross-Track Imports:** `fe-eng` imports ONLY from `@tapmaybe/shared` and `apps/web/src/{styles,components,hooks,lib}/` — NEVER from `apps/web/src/server/`.

---

## 2. Wave-by-Wave Task Breakdown

```text
Wave 2.1 (Scaffold & Contracts)          [T-101 .. T-105]   architect + pm
        │
        ▼  Gate 2.1: Frozen @tapmaybe/shared + Next.js shell compiles
Wave 2.2 (Parallel Core Build)           [T-201 .. T-216]   4 isolated tracks: solana-eng | be-eng | designer | fe-eng
        │
        ▼  Gate 2.2: Program deployed + 6 API routes + Genie CSS + POS UI complete
Wave 2.3 (Live Devnet Integration)       [T-301 .. T-305]   architect + solana-eng + be-eng + fe-eng
        │
        ▼  Gate 2.3: Live <1s TEE PER checkout, 3 VRF outcomes, >15 commits, clean build
Wave 2.4 (Visual Diff, QA & Release)     [T-401 .. T-407]   qa-devops + designer + pm
        │
        ▼  Exit Gate 2: All 16 PRD ACs (AC-01..AC-16) verified with live evidence → Phase 3
```

---

### Wave 2.1 — Monorepo Scaffold & Frozen Shared Contracts

**Objective:** Stand up the pnpm workspace, frozen `@tapmaybe/shared` package, and RAM-safe Next.js 15 app shell so all four Wave 2.2 tracks can run in full parallel with zero merge conflicts.

| Status | Task ID | Owner | Dependencies | Task Summary & Definition of Done (DoD) |
| :---: | :---: | :---: | :---: | :--- |
| `[x]` | **T-101** | `pm` | Phase 1B Freeze | **Publish Phase 2 Sprint Board & Task Ledger (`docs/02-dev/TASKS.md`).**<br>**DoD:** Ownership matrix covers all 7 roles; Wave 2.1–2.4 tasks carry IDs, owners, dependencies, and DoDs; Hardware Build Serialization Policy locked; all 16 PRD ACs (`AC-01`–`AC-16`) mapped to verification gates. |
| `[x]` | **T-102** | `architect` | `T-101` | **Initialize Root pnpm Monorepo & Pinned Dependency Manifest.**<br>**DoD:** Create root `package.json`, `pnpm-workspace.yaml` (`apps/*`, `packages/*`, `scripts/*`), `tsconfig.base.json`, `.env.example` (minimal runtime vars only per `ARCHITECTURE.md` §7.5; zero secrets, zero personal data, zero speculative flags), and `.gitignore` (excludes `.env.local`, `target/`, `.next/`, generated keypairs). Pin `@solana/web3.js ^1.99.0`, `@solana/spl-token ^0.4.15`, `@coral-xyz/anchor 0.32.1`, `@magicblock-labs/ephemeral-rollups-sdk 0.18.2`. |
| `[x]` | **T-103** | `architect` | `T-102` | **Implement Frozen `@tapmaybe/shared` Package (`packages/shared/`).**<br>**DoD:** Implement `src/types.ts` (all DTOs & error codes from `API_CONTRACT.md` §1), `src/constants.ts` (`MENU_CATALOG` with Iced Latte `$5.00` default, Matcha `$6.00`, Croissant `$4.00`; `STOCK_METADATA` with `NVDAx` = NVIDIA Corp. & `NETx` = Cloudflare, Inc.; VRF `35/35/30`; BPS `400/100`), `src/format.ts` (micro-USDC & fractional equity formatters + Solana Devnet Explorer URL builders), `src/index.ts`, and stub `src/idl/tapmaybe.json`. `pnpm --filter @tapmaybe/shared typecheck` exits `0`. |
| `[x]` | **T-104** | `architect` | `T-103` | **Scaffold `apps/web` Next.js 15 Shell with Hardware-Safe Build Config.**<br>**DoD:** Create `apps/web/package.json` (Next `^15.5.0`, React `^19.0.0`, `qrcode.react ^4.2.0`, `@solana/wallet-adapter-react ^0.15.39`, workspace dep `@tapmaybe/shared`), `apps/web/tsconfig.json`, and `apps/web/next.config.ts` enforcing `transpilePackages: ["@tapmaybe/shared"]`, `productionBrowserSourceMaps: false`, and `experimental: { cpus: 4, workerThreads: false }`. `pnpm install` resolves cleanly with zero peer breakage. |
| `[x]` | **T-105** | `architect`, `pm` | `T-102`, `T-103`, `T-104` | **Wave 2.1 Gate Sign-Off (Unlock Wave 2.2 Parallel Tracks).**<br>**DoD:** Directory skeleton verified against Section 1 Ownership Table; `@tapmaybe/shared` typechecks cleanly; `solana-eng`, `be-eng`, `designer`, and `fe-eng` cleared to begin parallel execution. |

---

### Wave 2.2 — Parallel Core Build (Strict Directory Isolation)

**Objective:** Build all four vertical tracks concurrently without file collisions. Heavy compiles follow the Section 3 Build Serialization Policy.

#### Track A — Smart Contract & Devnet Bootstrap (`solana-eng`)

| Status | Task ID | Owner | Dependencies | Task Summary & Definition of Done (DoD) |
| :---: | :---: | :---: | :---: | :--- |
| `[x]` | **T-201** | `solana-eng` | `T-105` | **Initialize Anchor Workspace & Exact Crate Pins.**<br>**DoD:** Author `Anchor.toml`, root `Cargo.toml`, and `programs/tapmaybe/Cargo.toml` pinning `anchor-lang = "=1.0.3"` (`init-if-needed`), `anchor-spl = "=1.0.3"` (`token`, `associated_token`), `ephemeral-rollups-sdk = "=0.18.2"` (`anchor`, `access-control`, `vrf`; strictly omit `"spl"`). Confirm `#[ephemeral]` sits directly above `#[program]` in `lib.rs`. |
| `[x]` | **T-202** | `solana-eng` | `T-201` | **Implement Program Constants, Errors, Events & PDA State Structs.**<br>**DoD:** Author `constants.rs` (verified Devnet program IDs, `DEFAULT_EPHEMERAL_QUEUE`, `DEFAULT_QUEUE`, `TEE_VALIDATOR`, `ASIA_ER_VALIDATOR`, `PROGRAM_IDENTITY`, PDA seeds), `errors.rs` (all 14 `TapMaybeError` codes), `events.rs` (all 4 Anchor events), and `state/{merchant_config,reward_pool,checkout_session}.rs` matching exact byte layouts (`480 B`, `153 B`, `316 B`) from `PROGRAM_SPEC.md` §2. |
| `[x]` | **T-203** | `solana-eng` | `T-202` | **Implement Merchant Setup, Vault Funding & Delegation Instructions.**<br>**DoD:** Implement `initialize_merchant`, `fund_reward_pool`, `fund_stock_vault`, `delegate_pool`, `init_session`, and `delegate_session`. Strictly follow Anchor `1.0.3` rules (`CpiContext::new(token_program.key(), ...)`, `#[delegate]` fields typed as `UncheckedAccount<'info>`, `commit_frequency_ms: 0`, idempotent `init_session` guarded against `PendingVrf`). |
| `[x]` | **T-204** | `solana-eng` | `T-203` | **Implement Checkout, Scoped Free Ephemeral VRF, Magic ATA Settlement, L1 Commit & Escape Hatch.**<br>**DoD:** Implement `create_checkout`, `request_vrf_roll` (`create_request_randomness_ix_const(..., PROGRAM_IDENTITY)` with exact 14 callback account metas), `vrf_callback` (`#[vrf_callback]` without manual `vrf_program_identity`, `Box<Account<...>>` stack-safe accounts, exact Branch A/B/C checked arithmetic, solvent pool & stock vault graceful degradation, single-use `order_nonce` replay guard), `settle_stock_bonus` (canonical ATA + initialized check), `commit_receipt` (`MagicIntentBundleBuilder` + `.magic_fee_vault(...)` committing ONLY `CheckoutSession` + `RewardPool`, never Magic ATAs), and `cancel_stale_checkout`. |
| `[x]` | **T-205** | `solana-eng` | `T-204` | **Serialized `anchor build` + Anchor Program & Accounting Invariant Tests (`tests/anchor/`).**<br>**DoD:** Acquire build lock (Section 3), run `anchor build` cleanly with zero SBF stack overflow (`< 4,096 B`) and generated `target/idl/tapmaybe.json`. Author & pass `tests/anchor/` verifying: `Σ Debits === Σ Credits` across all 3 menu prices × 3 outcomes, 100% gross merchant settlement, 4% promo & 1% `platformFeeAccount` splits, Branch A/B/C solvency fallback, duplicate/stale VRF callback rejection, and stale checkout refund. |
| `[x]` | **T-206** | `solana-eng` | `T-205` | **Deploy to Solana Devnet & Execute Idempotent 3-Rail Bootstrap (`scripts/devnet/`).**<br>**DoD:** Deploy `tapmaybe` to Devnet (`anchor deploy --provider.cluster devnet`). Implement `scripts/devnet/{bootstrap.ts,topup-vaults.ts,verify-pow.ts}`: create 6-decimal SPL mints with Metaplex metadata (`tUSDC`, `NVDAx` = `"NVIDIA xStock (Devnet)"`, `NETx` = `"Cloudflare xStock (Devnet)"`), initialize eSPL mints, bootstrap rails `seed_tag = 0` (`TEE`), `1` (`Asia ER`), `2` (`Base L1`), fund `er_fee_payer` (`0.5 SOL`), delegate & seed vaults (`$500` RewardPool, `5.0 NVDAx`, `5.0 NETx`, `$10,000` Faucet) + ER `spl_token::approve(..., vault_authority, u64::MAX)`, pre-provision 16 Demo Card keypairs (`$25.00 tUSDC` each, **NO** pre-created `NVDAx`/`NETx` ATAs), commit public-only `scripts/devnet/deployment.json`, and write secret keypairs strictly to gitignored `.env.local`. |

#### Track B — Unified Backend & MagicBlock Relayer (`be-eng`)

| Status | Task ID | Owner | Dependencies | Task Summary & Definition of Done (DoD) |
| :---: | :---: | :---: | :---: | :--- |
| `[x]` | **T-207** | `be-eng` | `T-105` | **Implement Core Server Config, Connections, TEE Auth Cache, Rate Limiter & Receipt Store.**<br>**DoD:** Implement `apps/web/src/server/{config,solana,tee-auth,rate-limit,receipt-store}.ts`. Load server-only keypairs & `deployment.json` (never `NEXT_PUBLIC_*`); maintain Base Devnet, TEE PER, and Asia ER connections with 15s ER blockhash refresh; run `verifyTeeIntegrity` (10-min refresh) + cached 30-day Ed25519 TEE auth tokens with strict `?token=` log redaction; enforce sliding-window limits (`5` top-ups / `5 min`, `$250.00` cap; `30` taps / `5 min`); store receipts with 60s `idempotencyKey` deduplication. |
| `[x]` | **T-208** | `be-eng` | `T-207` | **Implement Private Payments Client, Anchor Program Client, 3-Tier Rail Manager & 16-Card Demo Pool.**<br>**DoD:** Implement `apps/web/src/server/{private-payments,program-client,rail-manager,demo-pool}.ts`. Integrate `payments.magicblock.app` (`cluster: "devnet-private"`, no base→base shuttle on tap path); build Anchor instructions + `ensureMagicAtaDestinationIx` (eSPL ix `36`) + `commit_receipt`; monitor `status.magicblock.app` & probe health for honest auto-failover (`tee_per` → `er_asia` → `devnet_l1`) and 60s recovery; allocate/recycle 16 pre-delegated Demo Cards with HMAC-SHA256 `HttpOnly` `tapmaybe_sid` cookies. |
| `[x]` | **T-209** | `be-eng` | `T-208` | **Implement Sub-Second Checkout Orchestrator (`apps/web/src/server/checkout-service.ts`).**<br>**DoD:** Implement per-session in-flight mutex, atomic `[create_checkout, request_vrf_roll]` ER submission, authenticated WSS `onAccountChange` VRF watcher (`8,000 ms` timeout → auto-schedules `cancel_stale_checkout` refund), conditional atomic `[ensureMagicAtaDestinationIx (ix 36), settle_stock_bonus]` when `last_stock_settled === false`, parallel `getMultipleAccountsInfo` state sync, real per-stage ms telemetry (`checkoutTxMs`, `vrfFulfillMs`, `stockSettleMs`, `stateSyncMs`, `totalLatencyMs`), and non-blocking detached L1 `commit_receipt` + `GetCommitmentSignature` (`maxSupportedTransactionVersion: 1`) receipt upgrade. |
| `[x]` | **T-210** | `be-eng` | `T-209` | **Implement All 6 Frozen Next.js App Router API Routes (`apps/web/src/app/api/`).**<br>**DoD:** Implement `health/route.ts`, `state/route.ts`, `session/route.ts` (all 6 actions including external wallet `prepare_wallet_activate` / `confirm_wallet_activate`), `topup/route.ts`, `checkout/route.ts`, and `receipt/[id]/route.ts`. Force Node.js runtime (`export const runtime = "nodejs"`), emit `Cache-Control: no-store, max-age=0`, and match every JSON shape and error status code (`200`, `400`, `402`, `404`, `409`, `412`, `429`, `503`, `504`) in `API_CONTRACT.md` §3. |

#### Track C — 100% Genie Studio Visual System & Motion (`designer`)

| Status | Task ID | Owner | Dependencies | Task Summary & Definition of Done (DoD) |
| :---: | :---: | :---: | :---: | :--- |
| `[x]` | **T-211** | `designer` | `T-105` | **Implement Frozen 7-Layer Genie Studio Design Tokens (`apps/web/src/styles/tokens.css`).**<br>**DoD:** Encode exact tokens from `DESIGN_EXTRACTION_GENIESTUDIO.md`: airy `#FFFFFF` canvas & soft sky-ice wash (`#FAFDFF` → `#E1F1FF`), pastel triad (`#CCE7FF` Sky, `#F1E6FF` Lilac, `#D3F6E3` Mint, `#F9FAFB` Whisper), `32px` outer / `24px` nested radii, borderless bento depth, glossy 3D Virtual Card gradient (`linear-gradient(180deg, #479DFF, #0069E0)` + `inset 0 4px 2px #80BBFF`), `#181D27` dark pill CTA, `#66B8FF` focus ring, and WCAG AA accessible contrast pairs (`#065F46` on Mint, `#6D28D9` on Lilac, `#535862`/`#6B7280` on white/whisper). |
| `[x]` | **T-212** | `designer` | `T-211` | **Implement Motion Choreography & Global Foundations (`animations.css`, `globals.css`).**<br>**DoD:** Author GPU-composited (`transform`, `opacity`, `clip-path`, `stroke-dashoffset`) 60fps animations: Genie vertical text-roll hover on dark pill CTAs, 3D card tilt + tactile NFC tap bounce (`translateY(10px) rotateX(-16deg) scale(0.96)`) + concentric ripple, rolling price odometer, 4-point `#0099FF` sparkle spinner, metallic `NVDAx`/`NETx` card flip (`rotateY -180deg → 0deg`), Apple Pay SVG checkmark draw, sliding thermal receipt (`translateY(-104%) → 0%`), `tabular-nums`, `overflow-x: clip`, `min-height: 164px` reveal slot (`CLS = 0`), and complete `@media (prefers-reduced-motion: reduce)` fallback. |

#### Track D — Single-Page Coffee POS Frontend (`fe-eng`)

| Status | Task ID | Owner | Dependencies | Task Summary & Definition of Done (DoD) |
| :---: | :---: | :---: | :---: | :--- |
| `[x]` | **T-213** | `fe-eng` | `T-105`, `T-211` | **Build App Shell, Fonts, Wallet Provider, Typed API Client & Hooks.**<br>**DoD:** Implement `app/{layout,providers,page}.tsx` (`DM_Sans` weight `500`, `Geist` `500`/`600`, `Geist_Mono` via `next/font/google`; optional Devnet Solana Wallet Adapter for Phantom/Solflare/Backpack; responsive 3-zone desktop `100dvh` bento grid + mobile `390×844` above-the-fold layout), `lib/{api-client,wallet-adapter}.ts`, and `hooks/{usePosState,useCheckoutFlow,useReceiptProofPoll}.ts` (`500 ms` poll up to 16 attempts until `committed`). Strict type compliance with `@tapmaybe/shared`. |
| `[x]` | **T-214** | `fe-eng` | `T-213` | **Build Top Nav, Optional Wallet Connect, 3-Item Menu & Live Reward Pool Card.**<br>**DoD:** Implement `TopNavBar.tsx` (live rail/latency badge + Proof Drawer button), `WalletConnectButton.tsx` (optional wallet connect + 1-click switch back to Demo Card), `CoffeeMenuCard.tsx` (**Iced Latte `$5.00` pre-selected by default**, Matcha `$6.00`, Croissant `$4.00`; instant price lock & active reveal reset), and `RewardPoolCard.tsx` (live pool readout with animated deltas, `4% Promo Funded` badge, `35/35/30` proportional bar & legend, and `Demo Odds (Live On-Chain VRF)` tooltip). |
| `[x]` | **T-215** | `fe-eng` | `T-212`, `T-213` | **Build Interactive 3D Virtual Card, Checkout Stage & All 3 VRF Outcome Reveals.**<br>**DoD:** Implement `VirtualCard3D.tsx` (`Shielded Checkout Ready`, live `tUSDC`, live `NVDAx`/`NETx` portfolio badges, top-right `+ Top Up Test USDC` with `e.stopPropagation()`, low-balance pulse, `+$25.00 Added` inline toast, optional wallet `Activate Shielded Card` & `Withdraw to L1 Wallet`), `CheckoutStage.tsx` (dual-trigger tap on card or CTA, in-flight debounce, rolling odometer, soft-peach honest timeout retry state, `Tap Again` loop), and `OutcomeReveal.tsx` implementing exact `PRD.md` FR-5 copy & pastel morphs for Branch A (`#D3F6E3` Free Rebate), Branch B (`#F1E6FF` `NVDAx` NVIDIA Corp. / `NETx` Cloudflare, Inc. foil flip + `Magic ATA • 0 SOL Rent`), and Branch C (`#EBF6FF` Apple Pay checkmark + `+$0.20 (4%)` pool pill). |
| `[x]` | **T-216** | `fe-eng` | `T-212`, `T-213` | **Build Sliding Thermal Receipt Dock, Session History & `"On-Chain Proof & Stack"` Drawer.**<br>**DoD:** Implement `ThermalReceiptDock.tsx` (dashed `"Ready to Print"` empty state, sliding white monospace thermal receipt with exact per-branch line items from `PRD.md` FR-5, scannable `qrcode.react` SVG QR code + `Verify VRF on Explorer ↗` link upgrading live from `committing` → `committed`, `Order Again / Tap Again` CTA), `SessionHistoryList.tsx` (clickable rows reloading past receipts), and `ProofInspectorDrawer.tsx` (live copyable Devnet links & balances for Program ID, Relayer Wallet, `platformFeeAccount`, Reward Pool PDA, Stock Vaults, TEE attestation badge, and real stage-by-stage latency telemetry). |

---

### Wave 2.3 — Live Devnet Integration & Sub-Second Tuning

**Objective:** Connect every layer against the live deployed Solana Devnet + MagicBlock Intel TDX PER program, prove unlimited L1 commits & Proof-of-Work activity, and tune felt checkout latency under `1,000 ms`.

| Status | Task ID | Owner | Dependencies | Task Summary & Definition of Done (DoD) |
| :---: | :---: | :---: | :---: | :--- |
| `[x]` | **T-301** | `architect` | `T-205`, `T-206` | **Sync Live Anchor IDL & Validate Cross-Workspace Type Integrity.**<br>**DoD:** Copy `target/idl/tapmaybe.json` into `packages/shared/src/idl/tapmaybe.json`; verify instruction discriminators, account layouts, and `deployment.json` schema match `program-client.ts` and `@tapmaybe/shared`; run `pnpm -r typecheck` with `0` errors. |
| `[x]` | **T-302** | `be-eng`, `solana-eng` | `T-206`, `T-210`, `T-301` | **Bind Backend Relayer to Live Devnet Program & Verify TEE / Top-Up Endpoints.**<br>**DoD:** Wire `apps/web` to `scripts/devnet/deployment.json` + `.env.local` Demo Card keys. Verify `GET /api/health` reports `teeAttestationVerified: true`, `activeRail: "tee_per"`, and solvent vaults. Verify `POST /api/topup` credits `+$25.00 tUSDC` on ER in `< 1,000 ms`. Run `scripts/devnet/verify-pow.ts` to exit `0`. |
| `[x]` | **T-303** | `solana-eng`, `be-eng` | `T-302` | **Live Devnet Stress Test: `> 15` Commits, `>= 20` PoW Checkouts, All 3 VRF Branches & Rail Failover.**<br>**DoD:** Execute `>= 20` consecutive real Devnet checkouts via live API/program verifying: (a) `> 15` consecutive `commit_receipt` L1 commitments succeed via `.magic_fee_vault(...)` without Commit #11 (`0xA0000000`) errors; (b) all 3 authentic VRF outcomes occur on-chain including a brand-new buyer Magic ATA creation (`ix 36` + `settle_stock_bonus`, `0 SOL` buyer rent); (c) `platformFeeAccount` accrues real fees on every tap; (d) simulated `tee_per` probe failure cleanly switches to `er_asia` and updates telemetry badge honestly without mocking. |
| `[x]` | **T-304** | `fe-eng`, `be-eng` | `T-214`, `T-215`, `T-216`, `T-302` | **End-to-End Frontend ↔ Live Devnet Integration & Optional Wallet Verification.**<br>**DoD:** Verify zero-popup Judge Demo Card checkout across all 3 menu items, live balance/stock/pool deltas, `+ Top Up Test USDC` inline feedback + rate-limit/cap guards, optional `Connect Wallet` activation + checkout + switch-back + L1 withdraw flow, real-time receipt QR upgrade (`committing` → `committed`), and live Proof Drawer values against Solana Explorer. |
| `[x]` | **T-305** | `architect`, `be-eng`, `fe-eng` | `T-303`, `T-304` | **Sub-Second Latency Profiling (`< 1s` p50) & Serialized Next.js Production Build Check.**<br>**DoD:** Measure 10 live `devnet-tee` taps and confirm tap-to-reveal `p50 < 1,000 ms` with `0 ms` L1 commit blocking and `CLS = 0`. Acquire build lock (Section 3) and confirm `pnpm --filter @tapmaybe/web build` succeeds cleanly with `cpus: 4`, `workerThreads: false`, `productionBrowserSourceMaps: false`. |

---

### Wave 2.4 — Visual Diff, Automated QA, Security Audit & Release Gate

**Objective:** Visually verify 100% Genie Studio fidelity, prove zero console errors and strict accounting invariants, pass security/hygiene gates, deploy cleanly, and sign off `AC-01`–`AC-16`.

| Status | Task ID | Owner | Dependencies | Task Summary & Definition of Done (DoD) |
| :---: | :---: | :---: | :---: | :--- |
| `[x]` | **T-401** | `qa-devops`, `designer` | `T-305` | **7-Layer Visual Diff Capture & Audit vs `geniestudio.app` Reference Screenshots.**<br>**DoD:** Capture headless browser screenshots at `1440×900`, `1280×800`, and `390×844` across Ready, Rolling, Branch A/B/C reveals, Receipt Printed, Proof Drawer open, and `prefers-reduced-motion: reduce`. Audit all 7 layers against `docs/01-research/ref-screenshots/` checking palette, typography (`DM Sans 500`, `Geist 500/600`, `Geist Mono`), radii (`32px`/`24px`), WCAG AA contrast, zero horizontal overflow, and mobile above-the-fold CTA visibility. |
| `[x]` | **T-402** | `fe-eng`, `designer` | `T-401` | **Visual Diff & Accessibility Remediation Pass.**<br>**DoD:** Fix every spacing, contrast, overflow, animation, or visual fidelity gap raised in `T-401`; re-capture screenshots and obtain explicit `designer` PASS sign-off. *(Fixed 6 defects: `/favicon.ico` 404, double `+` & card pill wrap, mobile brand truncation, mobile Butter Croissant clip + RewardPool spacing, wallet modal title clearance, receipt ring clip.)* |
| `[x]` | **T-403** | `qa-devops` | `T-402` | **Automated Cold-Start Browser E2E Judge Journey (`tests/e2e/browser-qa-cdp.mjs`).**<br>**DoD:** Author and pass automated incognito CDP browser suite verifying: Iced Latte `$5.00` pre-selected, Demo Card `$25.00` zero-popup tap, switching all 3 menu items, `+ Top Up Test USDC`, observing all 3 authentic VRF outcomes & exact copy/receipt lines, scannable QR + valid Devnet L1 Explorer link (`L1 Proof Anchored`), Proof Drawer readouts, 1-second repeat loop, **`0` console errors**, **`0` uncaught page errors**, and **`0` hydration warnings**. |
| `[x]` | **T-404** | `qa-devops`, `solana-eng` | `T-303` | **On-Chain Accounting Invariant & Solvency Verification Suite.**<br>**DoD:** Confirm automated + live Devnet evidence for: `Σ Debits === Σ Credits` (zero dust), 100% gross merchant settlement parity across all 3 branches, 4% Reward Pool accruals, 1% `platformFeeAccount` accruals across `32` checkouts, single-use VRF replay rejection, Magic ATA positive-balance invariant, and non-negative Pool solvency fallback. |
| `[x]` | **T-405** | `qa-devops` | `T-402` | **Security, Metadata & Release Hygiene Audit.**<br>**DoD:** Run automated repository + `.next/static/` build scan confirming: `0` occurrences of `"Netflix"` (`NETx` = Cloudflare, Inc. everywhere), `0` personal names or personal emails in code/git/metadata/HTML/URLs, `0` `*.workers.dev` URLs, `0` leaked private keys / `TAPMAYBE_RELAYER_*` / `?token=` strings in client bundles or logs, and `0` speculative feature flags or undocumented env vars. |
| `[x]` | **T-406** | `qa-devops`, `architect` | `T-403`, `T-404`, `T-405` | **Final Serialized Production Build & Cold-Start Production Smoke Test.**<br>**DoD:** Clean serialized `pnpm typecheck && pnpm --filter @tapmaybe/web build` exits `0`, live production server `/api/health` returns `healthy` (`teeAttestationVerified: true`), cold-start incognito E2E passes with `0` console/network errors, Devnet vaults replenished (`$500.00` pool, `5.0 NVDAx`/`NETx`). *(Public branded product-slug host deployment executes in Phase 3 release.)* |
| `[x]` | **T-407** | `pm`, `qa-devops`, `designer` | `T-401`..`T-406` | **Phase 2 Exit Gate Sign-Off (Unlock Phase 3 Submission & Demo Video).**<br>**DoD:** Verified every checkbox in Section 4 (`AC-01`–`AC-16`) with live evidence in `docs/02-dev/QA_AND_VISUAL_DIFF_REPORT.md` & `docs/02-dev/qa-screenshots/`. Phase 2 COMPLETE — cleared for Phase 3! |

---

## 3. Hardware Build Serialization Policy (Mandatory Safety Protocol)

The development host operates on a **12-thread CPU with 14 GB physical RAM** alongside active IDE/browser workloads. Running Rust/Anchor SBF compilation concurrently with Next.js production builds can exhaust memory and freeze the OS (`SIGKILL` exit 137 / hard OOM).

### Non-Negotiable Rules
1. **Strict Mutual Exclusion (`anchor build` ⊥ `next build`):**
   - **NEVER** run `anchor build`, `cargo build-sbf`, `cargo test`, or `anchor test` concurrently with `next build`, `pnpm build`, or `pnpm --filter @tapmaybe/web build`.
   - Before starting any heavy Rust or Next.js production build, the agent MUST verify no competing build process is running (`pgrep -af "cargo|anchor|next-server|next build"`) and announce build-lock acquisition/release to `pm` / coordinator.
2. **Mandatory Next.js Memory Caps (`apps/web/next.config.ts`):**
   - `experimental: { cpus: 4, workerThreads: false }`
   - `productionBrowserSourceMaps: false`
3. **4-Core / 4 GB Heap Execution Discipline:**
   - All `npm`, `pnpm`, `npx`, and `cargo` builds run through the workstation's 4-core (`taskset -c 0,1,2,3`) and 4 GB V8 heap safety shims (or explicitly via `safebuild <cmd>`).
   - Rust builds in parallel waves should prefer fast `cargo check` for incremental syntax checks and batch full `anchor build` runs only at `T-205` and after Wave 2.3 fixes.
4. **Allowed Concurrent Lightweight Checks:**
   - Single-package `tsc --noEmit` (`pnpm --filter @tapmaybe/shared typecheck`) and CSS/unit checks are permitted during parallel coding, provided no full `anchor build` or `next build` is active.
5. **Recommended Serial Build Windows:**
   - **Slot 1 (End of Wave 2.2 — `T-205`/`T-206`):** `solana-eng` runs `anchor build` + `anchor test` + Devnet deploy while `fe-eng`/`be-eng` run lightweight `tsc --noEmit` only.
   - **Slot 2 (End of Wave 2.3 — `T-305`):** `architect`/`fe-eng` runs `pnpm --filter @tapmaybe/web build` after `solana-eng` finishes any program updates.
   - **Slot 3 (End of Wave 2.4 — `T-406`):** `qa-devops` runs the final clean release `pnpm build` solo before deployment.

---

## 4. Phase 2 Exit Gate Checklist (`AC-01` – `AC-16` Traceability Matrix)

Phase 2 is **NOT COMPLETE** until `qa-devops`, `designer`, and `pm` verify every PRD Acceptance Criterion below with reproducible live evidence.

### A. On-Chain Program, MagicBlock Integration & Devnet Proof-of-Work

| Gate | AC ID | Acceptance Criterion (from `PRD.md` §7) | Linked Tasks | Sign-Off Owner | Required Live Evidence |
| :---: | :---: | :--- | :---: | :---: | :--- |
| `[x]` | **AC-01** | Anchor program compiles cleanly (`anchor-lang = "=1.0.3"`, `ephemeral-rollups-sdk = "=0.18.2"`) and is deployed to Solana Devnet. | `T-201`, `T-205`, `T-206` | `solana-eng`, `architect` | Clean `anchor build` log + deployed Devnet Program ID in `scripts/devnet/deployment.json` & Explorer link. |
| `[x]` | **AC-02** | Verified Devnet SPL mints `tUSDC`, `NVDAx` (NVIDIA Corp.), and `NETx` (Cloudflare, Inc.) exist with Metaplex metadata; `MerchantConfig`, `RewardPool` (`>= $500 tUSDC`), Stock Vaults (`5.0 NVDAx` / `5.0 NETx`, `> 1,100` drops each), and `platformFeeAccount` Fee Vault are initialized and delegated to `devnet-tee.magicblock.app` (`MTEWGuqx...`). | `T-206`, `T-302` | `solana-eng`, `qa-devops` | `bootstrap.ts` output + `deployment.json` + Explorer metadata screenshots / `GET /api/health` vault balances. |
| `[x]` | **AC-03** | `.magic_fee_vault(...)` + funded delegated fee payer PDA (`>= 0.5 SOL`) is wired and proven to survive `> 15` consecutive commits without hitting the Commit #11 (`0xA0000000`) cap. | `T-204`, `T-206`, `T-303` | `solana-eng`, `be-eng` | Live Devnet stress-test log showing `>= 16` sequential `commit_receipt` L1 signatures with `0` `0xA0000000` errors. |
| `[x]` | **AC-04** | At least `20` real Devnet checkouts have executed across all 3 addresses (`Program ID`, `Relayer Wallet`, `platformFeeAccount` Fee Vault) so `build.magicblock.app`'s Proof-of-Work scanner verifies active delegations, VRF CPIs, and private fee routing. | `T-303`, `T-404` | `solana-eng`, `pm` | `verify-pow.ts` output + Explorer links for all 3 addresses showing `>= 20` checkouts & live fee accruals. |

### B. Single-Page Judge Experience & Functional Completeness

| Gate | AC ID | Acceptance Criterion (from `PRD.md` §7) | Linked Tasks | Sign-Off Owner | Required Live Evidence |
| :---: | :---: | :--- | :---: | :---: | :--- |
| `[x]` | **AC-05** | Opening the live URL in a fresh incognito browser immediately displays **Iced Latte (`$5.00`)** pre-selected and the **Judge Demo Card (`$25.00 USDC`, `"Shielded Checkout Ready"`)** ready for 1-click checkout with zero wallet pop-ups. | `T-210`, `T-214`, `T-215`, `T-403` | `fe-eng`, `qa-devops` | Cold-start incognito pass + initial viewport screenshot (`pos-idle-1440.png`). |
| `[x]` | **AC-06** | Selecting **Iced Latte (`$5.00`)**, **Matcha (`$6.00`)**, and **Croissant (`$4.00`)** immediately locks each price into the checkout button and resets any active reveal cleanly. | `T-214`, `T-304`, `T-403` | `fe-eng`, `qa-devops` | Browser E2E assertion across all 3 menu transitions & active-reveal reset check (`e2e-results.json`). |
| `[x]` | **AC-07** | Clicking **`+ Top Up Test USDC`** credits `+$25.00 USDC` in `< 1s` without leaving the page and without triggering a checkout tap; rate-limit (`5 / 5 min`) and max-cap (`$250.00`) guards behave cleanly. | `T-207`, `T-210`, `T-215`, `T-403` | `be-eng`, `fe-eng`, `qa-devops` | Live `POST /api/topup` `$5.00 -> $30.00` verified + `stopPropagation`, `409`/`429` handling. |
| `[x]` | **AC-08** | Optional **`Connect Wallet`** connects a Devnet wallet, activates a shielded card, executes a checkout, and switches cleanly back to Demo Card mode. | `T-210`, `T-213`, `T-214`, `T-304` | `fe-eng`, `be-eng` | Verified pure-white light-mode Wallet Modal (`pos-wallet-modal-1440.png`) + `POST /api/session` activation & `switch_to_demo` flows. |

### C. All 3 VRF Branches, Accounting Invariants & Verifiability

| Gate | AC ID | Acceptance Criterion (from `PRD.md` §7) | Linked Tasks | Sign-Off Owner | Required Live Evidence |
| :---: | :---: | :--- | :---: | :---: | :--- |
| `[x]` | **AC-09** | Automated & manual judge runs observe all **3 authentic on-chain VRF branches** (`100% Free Rebate`, `NVDAx`/`NETx` Stock Bonus via Magic ATA, `Normal Shielded Paid`) with exact required UI copy, animations, and thermal receipt line items. | `T-204`, `T-215`, `T-216`, `T-303`, `T-403` | `qa-devops`, `designer` | Screenshots (`pos-outcome-{free,stock,normal}-1440.png`) + Devnet Tx proofs for all 3 outcomes including both `NVDAx` & `NETx` Magic ATAs. |
| `[x]` | **AC-10** | Token conservation (`Σ Debits === Σ Credits`), 100% gross merchant settlement parity, 4% Reward Pool updates, `platformFeeAccount` fee accruals, single-use VRF replay rejection, and non-negative Pool solvency fallback all pass automated Anchor/integration tests. | `T-205`, `T-404` | `solana-eng`, `qa-devops` | Verified in `vrf_callback.rs`, live Devnet E2E, and `QA_AND_VISUAL_DIFF_REPORT.md`. |
| `[x]` | **AC-11** | Every checkout prints a sliding white thermal receipt with a **real scannable SVG QR code**, truncated VRF hash, real measured latency (`< 1s` felt reveal), and a working **`Verify VRF on Explorer ↗`** link opening the verified Solana Devnet transaction. | `T-209`, `T-216`, `T-305`, `T-403` | `fe-eng`, `be-eng`, `qa-devops` | Measured `325 ms – 668 ms` felt reveals + verified live L1 anchor `nsb9TKrepRcjT3CoXFMPGXTaSMSqbiLnM1R1TLAkvEfUXfvngJAvRuhDxDW9YLPDmzfy1X136pk4ZYbpqKSh78B`. |
| `[x]` | **AC-12** | Collapsible **`"On-Chain Proof & Stack"`** drawer displays live, accurate links and balances for Program ID, Relayer Wallet, `platformFeeAccount` Fee Vault, Merchant Reward Pool PDA, and latency breakdown. | `T-210`, `T-216`, `T-304`, `T-403` | `fe-eng`, `qa-devops` | Proof Drawer screenshot (`pos-proof-drawer-1440.png`) + E2E assertion matching live `deployment.json` (`9` Explorer links). |
| `[x]` | **AC-13** | Clicking **`Order Again / Tap Again`** or another menu item completes the 1-second repeat loop with live updated USDC, `NVDAx`/`NETx`, and Pool balances. | `T-214`, `T-215`, `T-216`, `T-403` | `fe-eng`, `qa-devops` | Multi-tap browser loop verified across 5 consecutive Devnet taps (`e2e-results.json`). |

### D. Visual Fidelity, Accessibility, Hygiene & Build Gate

| Gate | AC ID | Acceptance Criterion (from `PRD.md` §7) | Linked Tasks | Sign-Off Owner | Required Live Evidence |
| :---: | :---: | :--- | :---: | :---: | :--- |
| `[x]` | **AC-14** | Side-by-side Visual Diff against `docs/01-research/ref-screenshots/` passes all 7 Genie Studio layers at **`1440×900`**, **`1280×800`**, and **`390×844`** with zero horizontal overflow (`overflow-x: clip`), mobile above-the-fold CTA visibility, WCAG AA contrast, and working `prefers-reduced-motion` fallback. | `T-211`, `T-212`, `T-401`, `T-402` | `designer`, `qa-devops` | `QA_AND_VISUAL_DIFF_REPORT.md` (7/7 layers PASS) + 8 verified screenshots in `docs/02-dev/qa-screenshots/`. |
| `[x]` | **AC-15** | Cold-start E2E browser test logs **`0` console errors**, **`0` uncaught page errors**, and **`0` hydration warnings**. | `T-403`, `T-406` | `qa-devops` | `e2e-results.json`: `consoleErrors: []`, `consoleWarnings: []`, `pageExceptions: []`, `networkFailures: []`. |
| `[x]` | **AC-16** | Security & hygiene audit confirms zero personal names/emails in repo/build/URLs, zero `*.workers.dev` URLs, zero `"Netflix"` asset errors, zero leaked server keys/TEE tokens, and clean serialized production build (`pnpm build`). | `T-405`, `T-406` | `qa-devops`, `pm` | Automated grep across repo & `.next/static` (`0` leaks), gitignored secrets, clean serialized `pnpm build` log. |

---

## 5. Wave Sign-Off Log (Live PM Tracker)

| Wave Gate | Required Sign-Offs | Status | Notes / Blockers |
| --- | --- | :---: | --- |
| **Gate 2.1 — Scaffold & Frozen `@tapmaybe/shared`** | `architect`, `pm` | `PASSED` | Monorepo, `@tapmaybe/shared`, and RAM-safe Next.js 15 shell complete. |
| **Gate 2.2 — Parallel Core Build (4 Isolated Tracks)** | `solana-eng`, `be-eng`, `designer`, `fe-eng`, `pm` | `PASSED` | Anchor 1.0.3 program deployed (`HgVKBsXi...`), 6 API routes, Genie CSS, and single-page POS UI complete. |
| **Gate 2.3 — Live Devnet Integration & `< 1s` Tuning** | `architect`, `solana-eng`, `be-eng`, `fe-eng`, `pm` | `PASSED` | Live Intel TDX PER (`teeAttestationVerified: true`), `32` draws / `28` L1 commits, sub-second taps (`325 ms – 668 ms`). |
| **Exit Gate 2 — Visual Diff, QA & `AC-01`–`AC-16`** | `qa-devops`, `designer`, `pm` | `PASSED` | **ALL 16 ACs PASSED** (`docs/02-dev/QA_AND_VISUAL_DIFF_REPORT.md`). `0` console/network errors, 7/7 Genie Visual Diff layers PASS, Devnet vaults replenished (`$500.00` pool, `5.0 NVDAx`/`NETx`). **Phase 3 unlocked!** |
