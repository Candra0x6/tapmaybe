# TapMaybe — Frozen System Architecture & Engineering Blueprint

> **Competition:** Solana Blitz v11 (MagicBlock) — *"Play the Market: Entertainment Finance"*  
> **Phase Gate:** Phase 1B Architectural Freeze (Authoritative Contract for Phase 2 Parallel Build)  
> **Target UX:** Single-page shielded coffee checkout with sub-second (`< 1,000 ms`) on-chain VRF surprise reveals (`100% Free Rebate` / fractional `NVDAx` & `NETx` stock via Magic ATAs / normal shielded pay + `4%` Merchant Reward Pool)  
> **Companion Frozen Contracts:**
> - Smart Contract & Devnet Bootstrap Spec: [PROGRAM_SPEC.md](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/contracts/PROGRAM_SPEC.md)
> - Shared Types & REST API Contract: [API_CONTRACT.md](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/contracts/API_CONTRACT.md)
> - UX & Genie Studio Design System: [DESIGN_EXTRACTION_GENIESTUDIO.md](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/01-research/DESIGN_EXTRACTION_GENIESTUDIO.md), [UX_WIREFRAME_SPEC.md](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/01-research/UX_WIREFRAME_SPEC.md)

---

## 1. Architectural Vision & Non-Negotiable Principles

TapMaybe is engineered as a **100% genuine Solana Devnet + MagicBlock** consumer Entertainment Finance application designed to feel instantaneous (`< 1s` tap-to-reveal, zero wallet pop-ups on Judge Demo Card) while lighting up every Solana Blitz v11 Proof-of-Work verification signal (**Program Address**, **Relayer Wallet**, and **`platformFeeAccount` Fee Vault**).

### Five Non-Negotiable Engineering Invariants
1. **Zero Fake Outcomes, Zero Mocked Randomness:** Every checkout outcome (`Free Rebate`, `NVDAx`/`NETx` Stock Drop, or `Normal Shielded Paid`) is resolved on-chain by MagicBlock's Free Ephemeral VRF (`#[vrf_callback]`) inside our deployed Anchor `=1.0.3` program (`ephemeral-rollups-sdk =0.18.2`).
2. **Sub-Second Checkout Loop (`< 1,000 ms` Perceived Latency):** All per-tap state transitions execute inside pre-delegated MagicBlock Intel TDX PER accounts (`10 ms` block time, `0` lamports tx fee). Solana Devnet L1 proof commitment (`commit_receipt` via `MagicIntentBundleBuilder` + `.magic_fee_vault(...)`) runs **asynchronously right after reveal**, upgrading the receipt's QR code & Explorer link seamlessly without blocking the coffee tap.
3. **Strict Conservation-of-Funds & Solvent Pool Guard:**
   - Every checkout conserves micro-USDC (`10^-6`) down to the exact unit.
   - Merchants never lose revenue: on paid branches (B & C), the buyer pays `price` (`4%` promo → `RewardPool`, `1%` protocol fee → `platformFeeAccount`, `95%` net → `Merchant`); on Branch A (`100% Free Rebate`), the buyer's escrowed `price` is refunded `100%` (net paid `$0.00`) while `RewardPool` pays `99%` to `Merchant` + `1%` to `platformFeeAccount` (total pool debit = exact `price`).
   - If `RewardPool` ever drops below `price`, Branch A gracefully degrades on-chain to Branch B (if stock vault funded) or Branch C — vaults can **never** underflow.
4. **Zero-Friction Judge Onboarding + Optional Wallet Adapter:** Landing on `/` auto-provisions an isolated, pre-funded (`$25.00 tUSDC`), pre-delegated Devnet Judge Demo Card via `HttpOnly` cookie with **Iced Latte ($5.00)** pre-selected. Judges can also connect Phantom/Solflare/Backpack optionally and receive 1-click `+ Top Up Test USDC`.
5. **Single-Deployment Unified Next.js App + Strict Swarm Ownership:** One Next.js 15 App Router app (`apps/web`) serves both the Genie Studio POS frontend and the backend relayer/orchestrator API (`apps/web/src/app/api/*` + `apps/web/src/server/*`) — zero CORS overhead, zero multi-service deployment drift, and clean directory boundaries between `be-eng` and `fe-eng`.

---

## 2. End-to-End System Architecture

```mermaid
flowchart LR
    subgraph Client["Browser Client (apps/web · Next.js 15 App Router)"]
        UI["Genie Studio 1-Page POS<br/>Pre-selected Latte $5 · 3D Card · Receipt + QR"]
        WA["Optional Solana Wallet Adapter<br/>Phantom · Solflare · Backpack"]
    end

    subgraph Server["Unified Backend & Relayer (apps/web/src/server + /api/*)"]
        API["REST API Layer<br/>/state · /session · /topup · /checkout · /receipt/:id · /health"]
        POOL["Demo Card Keypair Pool (16 Pre-Delegated Devnet Cards)<br/>HttpOnly Session Cookie · Rate Limiter · Receipt Store"]
        ORCH["MagicBlock Orchestrator<br/>TEE Auth Cache · ER Tx Builder · WS VRF Watcher · Async L1 Committer"]
        PP["Private Payments API Client<br/>payments.magicblock.app (cluster: devnet-private)"]
    end

    subgraph MagicBlock["MagicBlock Intel TDX PER (devnet-tee.magicblock.app · 10ms · 0 lamports)"]
        PROG["TapMaybe Anchor Program (=1.0.3)<br/>create_checkout · request_vrf_roll · vrf_callback · settle_stock_bonus · commit_receipt"]
        VRF["Free Ephemeral VRF Oracle<br/>DEFAULT_EPHEMERAL_QUEUE (0 lamports)"]
        ESPL["Delegated eSPL Accounts (Model A, Private by Default)<br/>Buyer eATA · Escrow · RewardPool · Merchant · FeeVault · NVDAx/NETx Vaults"]
        MATA["Magic ATAs (eSPL ix 36)<br/>Zero-Rent Buyer NVDAx / NETx Delivery"]
    end

    subgraph SolanaL1["Solana Devnet L1 (rpc.magicblock.app/devnet)"]
        L1STATE["Committed CheckoutSession & RewardPool PDAs"]
        MINTS["Verified SPL Mints (6 dec + Metaplex Metadata)<br/>tUSDC · NVDAx (NVIDIA Corp.) · NETx (Cloudflare, Inc.)"]
        EXP["Public Solana Explorer Proof<br/>explorer.solana.com/tx/{commitSig}?cluster=devnet"]
    end

    UI -->|"HTTPS JSON + HttpOnly Cookie"| API
    WA -.->|"Optional 1-Time Activate / Sign"| UI
    API --> POOL
    API --> ORCH
    ORCH --> PP
    PP -.->|"Shield Deposit / Private Balance / Attestation"| MagicBlock
    ORCH -->|"1. Atomic [create_checkout, request_vrf_roll]"| PROG
    PROG -->|"2. Scoped CPI (PROGRAM_IDENTITY)"| VRF
    VRF -->|"3. #[vrf_callback] (35/35/30 Roll)"| PROG
    PROG <-->|"4. Private eSPL Transfers"| ESPL
    ORCH -.->|"4b. First Stock Win Only: [ix 36, settle_stock_bonus]"| MATA
    MATA --> PROG
    PROG -->|"5. Async MagicIntentBundleBuilder + magic_fee_vault"| L1STATE
    L1STATE --> EXP
    MINTS -.->|"Bootstrapped & Delegated Once"| ESPL
```

---

## 3. Sub-Second Checkout Sequence & Latency Budget (`< 1,000 ms`)

```mermaid
sequenceDiagram
    autonumber
    actor Judge as Judge Browser
    participant API as POST /api/checkout
    participant TEE as Intel TDX PER (devnet-tee)
    participant VRF as Free Ephemeral VRF Oracle
    participant L1 as Solana Devnet L1

    Judge->>API: Tap Virtual Card (itemId="iced-latte", idempotencyKey)
    Note over API: T+0ms: Validate cookie/session & balance
    API->>TEE: Single Atomic ER Tx: [create_checkout, request_vrf_roll] (0 lamports)
    Note over TEE: Locks $5.00 tUSDC in Escrow; fires Free VRF CPI
    TEE-->>API: ER Tx Confirmed (~180-240ms)
    TEE->>VRF: Ephemeral Queue Dispatch (10ms block)
    VRF->>TEE: #[vrf_callback] (roll 0..99, settles tUSDC atomically)
    Note over TEE: Branch A (0..34): Refund Buyer $5, Pool -> Merchant/FeeVault<br/>Branch B (35..69): Pay split + Stock drop (NVDAx/NETx)<br/>Branch C (70..99): Pay split (4% Pool, 1% FeeVault, 95% Merchant)
    TEE-->>API: WS AccountChange on CheckoutSession (Fulfilled, T+380-620ms)

    opt Branch B AND First-Ever Win of This Ticker (Magic ATA missing)
        API->>TEE: Atomic ER Tx: [ensureMagicAtaDestinationIx (ix 36), settle_stock_bonus]
        TEE-->>API: Confirmed (+160-210ms, zero buyer SOL rent)
    end

    API-->>Judge: HTTP 200 Receipt + VRF Hash + Updated Balances & Pool (T+450-850ms!)
    Note over Judge: Immediate Odometer / Card Flip / Checkmark + Sliding Thermal Receipt

    par Non-Blocking Background L1 Proof Anchor (0ms UX delay)
        API->>TEE: commit_receipt (MagicIntentBundleBuilder + magic_fee_vault)
        TEE->>L1: Settles CheckoutSession + RewardPool PDAs
        L1-->>API: GetCommitmentSignature -> baseCommitSig (T+1.2-2.2s)
    end

    Judge->>API: Poll GET /api/receipt/:id (every 500ms until committed)
    API-->>Judge: explorerStatus="committed", explorerUrl="https://explorer.solana.com/tx/..."
    Note over Judge: QR Code & "Verify VRF on Explorer" upgrade live
```

### Latency Budget Breakdown (Measured Target on `devnet-tee`)

| Stage | Operation | Target Budget | Notes |
| --- | --- | --- | --- |
| **T1 — Request Validation** | Cookie lookup, rate check, local state sanity | `5 – 15 ms` | In-memory session map + cached TEE auth token |
| **T2 — Checkout + VRF Request** | Atomic `[create_checkout, request_vrf_roll]` on `devnet-tee` (`10 ms` block) | `180 – 250 ms` | Pre-fetched ER blockhash cache (refreshed every 15s) |
| **T3 — VRF Oracle Fulfillment** | Free Ephemeral VRF callback + WS `onAccountChange` push | `180 – 340 ms` | Direct authenticated WSS subscription per active session |
| **T4 — Magic ATA Dispatch (Branch B first win only)** | Atomic `[ensureMagicAtaDestinationIx (ix 36), settle_stock_bonus]` | `0 ms` (repeat/A/C) / `160 – 210 ms` (1st win) | Skipped automatically once buyer's canonical Magic ATA exists |
| **T5 — State Read & JSON Serialize** | Read updated `CheckoutSession`, `RewardPool`, private eATAs | `30 – 70 ms` | Parallelized `getMultipleAccountsInfo` on authenticated TEE connection |
| **Total Tap-to-Reveal (`p50` / `p95`)** | **End-to-End API Round-Trip** | **`420 ms` (`p50`) / `860 ms` (`p95`)** | Strictly `< 1,000 ms` across all 3 outcomes; UI displays real measured `latencyMs` |
| **Async Background L1 Commit** | `commit_receipt` + `GetCommitmentSignature` | `1,200 – 2,200 ms` *(non-blocking)* | Runs detached after HTTP 200; receipt QR starts with verifiable PDA URL and upgrades to L1 Tx URL |

---

## 4. Monorepo Directory Tree & Strict Agent Ownership

All workspace packages use `pnpm` (`>= 10`) with serialized heavy builds (`anchor build` NEVER runs concurrently with `pnpm build`).

```text
Tapun/
├── package.json                          # Root pnpm scripts & devDependencies [architect]
├── pnpm-workspace.yaml                   # Workspace globs: apps/*, packages/*, scripts/* [architect]
├── tsconfig.base.json                    # Shared strict TypeScript config [architect]
├── Anchor.toml                           # Anchor 1.0.1 CLI config (Devnet + localnet) [solana-eng]
├── Cargo.toml                            # Rust workspace manifest [solana-eng]
├── .env.example                          # Minimal runtime config template (NO secrets, NO personal data) [architect]
│
├── docs/
│   ├── SWARM_WORKFLOW.md                 # Swarm governance [pm]
│   ├── 01-research/
│   │   ├── TECH_FEASIBILITY.md           # Verified Devnet/MagicBlock protocol report
│   │   ├── BLITZ_V11_STRATEGY.md         # Competition rubric & positioning
│   │   ├── DESIGN_EXTRACTION_GENIESTUDIO.md  # 7-layer Genie Studio tokens
│   │   ├── UX_WIREFRAME_SPEC.md          # 1-page POS wireframe & motion spec
│   │   ├── PRD.md                        # Product requirements [pm]
│   │   ├── RISK_REGISTER.md              # Risks & fallbacks [pm]
│   │   └── ARCHITECTURE.md               # THIS FILE [architect]
│   ├── contracts/
│   │   ├── PROGRAM_SPEC.md               # Frozen Anchor 1.0.3 / ER 0.18.2 spec [architect]
│   │   └── API_CONTRACT.md               # Frozen TS types & REST API spec [architect]
│   ├── 02-dev/
│   │   └── TASKS.md                      # Sprint wave ledger [pm]
│   └── 03-submit/                        # Phase 3 pitch, demo script, audit [pm / pitch-writer / judge-qa]
│
├── packages/
│   └── shared/                           # @tapmaybe/shared [architect]
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── index.ts                  # Barrel exports
│           ├── constants.ts              # Menu items, VRF odds (35/35/30), bps (400/100), token metadata
│           ├── types.ts                  # Frozen domain, telemetry, receipt & API DTO interfaces
│           ├── format.ts                 # Micro-USDC / fractional equity formatting & Explorer URL builders
│           └── idl/
│               └── tapmaybe.json         # Synced Anchor IDL (copied after Wave 2.2 build)
│
├── programs/
│   └── tapmaybe/                         # Deployed Solana Anchor Program [solana-eng]
│       ├── Cargo.toml                    # Pinned anchor-lang =1.0.3, anchor-spl =1.0.3, ephemeral-rollups-sdk =0.18.2
│       └── src/
│           ├── lib.rs                    # #[ephemeral] #[program] entrypoint & instruction dispatch
│           ├── constants.rs              # PDA seeds, queue IDs, BPS bounds, VRF thresholds
│           ├── errors.rs                 # TapMaybeError codes
│           ├── events.rs                 # CheckoutCreatedEvent, CheckoutResolvedEvent, StockSettledEvent, ReceiptCommittedEvent
│           ├── state/
│           │   ├── mod.rs
│           │   ├── merchant_config.rs    # MerchantConfig PDA (immutable config + vault addresses)
│           │   ├── reward_pool.rs        # RewardPool PDA (delegated mutable pool & PoW counters)
│           │   └── checkout_session.rs   # CheckoutSession PDA (delegated per-buyer state & receipt proof)
│           └── instructions/
│               ├── mod.rs
│               ├── initialize_merchant.rs
│               ├── fund_reward_pool.rs
│               ├── fund_stock_vault.rs
│               ├── delegate_pool.rs
│               ├── init_session.rs
│               ├── delegate_session.rs
│               ├── create_checkout.rs
│               ├── request_vrf_roll.rs
│               ├── vrf_callback.rs
│               ├── settle_stock_bonus.rs
│               ├── commit_receipt.rs
│               └── cancel_stale_checkout.rs
│
├── scripts/
│   └── devnet/                           # Devnet setup & maintenance [solana-eng]
│       ├── package.json
│       ├── bootstrap.ts                  # Create mints, init 3 rails (TEE/ER/L1), delegate, seed vaults & 16 demo cards
│       ├── topup-vaults.ts               # Re-seed pool/stock/faucet/SOL reserves before judging
│       ├── verify-pow.ts                 # Verify Program, Relayer, FeeVault, TEE quote & live VRF health
│       └── deployment.json               # Public Devnet addresses generated by bootstrap (committed; NO secret keys)
│
├── apps/
│   └── web/                              # Unified Next.js 15 App (Frontend + Backend API)
│       ├── package.json
│       ├── next.config.ts                # Enforces RAM/CPU safety (cpus: 4, workerThreads: false, no prod sourcemaps)
│       ├── tsconfig.json
│       └── src/
│           ├── app/
│           │   ├── layout.tsx            # Geist, DM_Sans, Geist_Mono via next/font/google [fe-eng]
│           │   ├── providers.tsx         # Optional Solana Wallet Adapter provider [fe-eng]
│           │   ├── page.tsx              # Single-page Coffee POS shell [fe-eng]
│           │   └── api/                  # Thin App Router Route Handlers [be-eng]
│           │       ├── health/route.ts
│           │       ├── state/route.ts
│           │       ├── session/route.ts
│           │       ├── topup/route.ts
│           │       ├── checkout/route.ts
│           │       └── receipt/[id]/route.ts
│           ├── server/                   # Core Backend & Relayer Engine (Node runtime only) [be-eng]
│           │   ├── config.ts             # Env + deployment.json loader & keypair parser
│           │   ├── solana.ts             # Base Devnet, TEE PER, Asia ER connections + blockhash cache
│           │   ├── tee-auth.ts           # verifyTeeIntegrity + Ed25519 challenge/login token cache
│           │   ├── private-payments.ts   # payments.magicblock.app REST client (cluster: "devnet-private")
│           │   ├── program-client.ts     # Anchor ix builders + Magic ATA ix 36 + MagicIntentBundle commit
│           │   ├── rail-manager.ts       # Health monitor + automatic TEE -> Asia ER -> L1 rail selection
│           │   ├── demo-pool.ts          # 16 pre-delegated Demo Card allocator, HttpOnly HMAC cookie signer
│           │   ├── rate-limit.ts         # Sliding-window rate limiter for top-ups & checkouts
│           │   ├── receipt-store.ts      # Atomic JSON/memory receipt ledger & async L1 commit tracker
│           │   └── checkout-service.ts   # End-to-end sub-second checkout orchestrator
│           ├── styles/                   # 100% Genie Studio Visual System [designer]
│           │   ├── tokens.css            # Frozen CSS custom properties from DESIGN_EXTRACTION_GENIESTUDIO.md
│           │   ├── animations.css        # Genie spring curves, 3D card tilt, odometer, foil flip, receipt slide
│           │   └── globals.css           # Base typography, tabular-nums, focus rings, reduced-motion fallback
│           ├── components/               # Modular POS UI Components [fe-eng]
│           │   ├── TopNavBar.tsx
│           │   ├── CoffeeMenuCard.tsx
│           │   ├── RewardPoolCard.tsx
│           │   ├── VirtualCard3D.tsx
│           │   ├── CheckoutStage.tsx
│           │   ├── OutcomeReveal.tsx
│           │   ├── ThermalReceiptDock.tsx
│           │   ├── SessionHistoryList.tsx
│           │   ├── ProofInspectorDrawer.tsx
│           │   └── WalletConnectButton.tsx
│           ├── hooks/                    # Client State & Polling Hooks [fe-eng]
│           │   ├── usePosState.ts
│           │   ├── useCheckoutFlow.ts
│           │   └── useReceiptProofPoll.ts
│           └── lib/                      # Client Utilities [fe-eng]
│               ├── api-client.ts         # Typed fetch wrapper matching API_CONTRACT.md
│               └── wallet-adapter.ts     # Phantom/Solflare/Backpack setup (Devnet)
│
└── tests/                                # Automated Test Suites [qa-devops & solana-eng]
    ├── anchor/                           # Anchor program & accounting invariant tests [solana-eng]
    └── e2e/                              # Playwright cold-start judge flow & visual diff tests [qa-devops]
```

### Strict Ownership Matrix (Zero Collision Guarantee)

| Agent Role | Exclusive Write Paths | Read-Only Dependencies |
| --- | --- | --- |
| **`architect`** | Root workspace configs, `packages/shared/`, `docs/01-research/ARCHITECTURE.md`, `docs/contracts/` | All Phase 1A docs |
| **`solana-eng`** | `Anchor.toml`, `Cargo.toml`, `programs/tapmaybe/`, `scripts/devnet/`, `tests/anchor/` | `docs/contracts/PROGRAM_SPEC.md` |
| **`be-eng`** | `apps/web/src/server/`, `apps/web/src/app/api/` | `packages/shared/`, `docs/contracts/API_CONTRACT.md`, `scripts/devnet/deployment.json` |
| **`designer`** | `apps/web/src/styles/` | `docs/01-research/DESIGN_EXTRACTION_GENIESTUDIO.md`, `UX_WIREFRAME_SPEC.md` |
| **`fe-eng`** | `apps/web/src/components/`, `apps/web/src/hooks/`, `apps/web/src/lib/`, `apps/web/src/app/{layout,page,providers}.tsx` | `packages/shared/`, `apps/web/src/styles/`, `docs/contracts/API_CONTRACT.md` |
| **`qa-devops`** | `tests/e2e/`, `tests/invariants/`, deployment scripts, audit reports | Full repo (read-only during audits) |
| **`pm`** | `docs/01-research/PRD.md`, `docs/01-research/RISK_REGISTER.md`, `docs/02-dev/TASKS.md`, `docs/03-submit/` | All docs |

---

## 5. Key Subsystems Deep Dive

### 5.1 Dual-Mode Wallet & Zero-Popup Judge Demo Card Engine

| Capability | Mode A: Judge Demo Card *(Default on Load)* | Mode B: Connected External Wallet *(Optional)* |
| --- | --- | --- |
| **Activation** | Instant (`0` clicks). First `GET /api/state` assigns an idle pre-delegated Devnet keypair from the 16-card pool and sets an HMAC-SHA256 signed `HttpOnly` cookie (`tapmaybe_sid`). | Judge clicks `Connect Wallet` in top bar (Phantom / Solflare / Backpack on Devnet) and optionally clicks `Activate Shielded Card` once. |
| **Initial Balance** | `$25.00 tUSDC` already delegated inside Intel TDX PER (`devnet-tee`) with active `CheckoutSession` PDA. | Reads real Devnet `tUSDC` + `NVDAx`/`NETx` balance. One-click `+ Top Up Test USDC` mints/transfers `$25.00 tUSDC` directly to the connected wallet. |
| **Signing During Tap** | Server relayer signs ER tx with the session's assigned Demo Card keypair — **zero pop-ups, `< 1s` execution**. | **Popup-Free Path:** `POST /api/session` (`action: "prepare_wallet"`) builds a 1-time L1 onboarding bundle (mint `$25 tUSDC` if needed + `init_session` + `delegate_session` + `delegateSpl` to TEE + ER session-delegate grant to backend relayer keypair). After 1 signature, taps run with **zero pop-ups**! Users can also disconnect or switch back to Demo Card in 1 click. |
| **Concurrency Isolation** | 16 independent delegated Demo Card keypairs (`demo_card_0`..`demo_card_15`) prevent write-lock contention across concurrent judges. Recycling an idle card resets its balance to `$25.00 tUSDC` on ER (`10 ms`). | Each connected wallet owns its own deterministic `CheckoutSession` PDA (`[b"session", merchant_config, wallet_pubkey]`). |
| **1-Click Top Up** | `POST /api/topup` executes a single ER SPL transfer (`faucet_usdc_ata -> demo_buyer_usdc_ata`, `+$25.00`, `~180 ms`). | `POST /api/topup` sends `+$25.00 tUSDC` on ER (if activated) or mints `+$25.00 tUSDC` on Devnet L1 (if not yet activated). |

### 5.2 Private Ephemeral Rollups (Intel TDX PER) & Private Payments API Integration

TapMaybe uses **eSPL Model A (Delegated SPL inside Intel TDX PER)** combined with the **Private Payments API (`https://payments.magicblock.app`, `cluster: "devnet-private"`)**:

1. **Hardware Enclave Verification:** On server startup (and refreshed every 10 minutes), `tee-auth.ts` executes `verifyTeeIntegrity("https://devnet-tee.magicblock.app")` to verify the live Intel TDX hardware attestation quote, surfacing the verified status in `GET /api/health` and the `"On-Chain Proof & Stack"` inspector drawer.
2. **Confidential Balances by Default:** Inside `devnet-tee.magicblock.app`, SPL token accounts (`tUSDC`, `NVDAx`, `NETx` eATAs and Magic ATAs) are owner-only readable by default. External observers on Devnet cannot scrape buyer balances, coffee spending cadence, or private checkout transfers.
3. **Private Payments API Integration (`cluster: "devnet-private"`):**
   - Used during Devnet bootstrap and external wallet onboarding (`POST /v1/spl/initialize-mint`, `POST /v1/spl/deposit` with `{ cluster: "devnet-private", private: true }`) to shield SPL tokens into Intel TDX PER.
   - Used for authenticated TEE session challenge/login and private balance reads (`/v1/spl/challenge`, `/v1/spl/login`, `/v1/spl/private-balance`).
   - **Never** places queued `base -> base` shuttle transfers on the `< 1s` tap path (`TECH_FEASIBILITY.md` §2.2).
4. **SPL Delegate Authority Pattern for VRF Callbacks:**
   - Because `delegateSpl` requires a keypair owner on base layer, while `#[vrf_callback]` executes with only the VRF Oracle + program PDAs as signers, `bootstrap.ts` delegates the system vault eATAs (`escrow_usdc_ata`, `reward_pool_usdc_ata`, `nvdax_vault_ata`, `netx_vault_ata`) to `devnet-tee` and immediately runs ER-side `spl_token::approve(..., delegate = vault_authority_pda, amount = u64::MAX)`.
   - Inside `vrf_callback`, the Anchor program executes standard `anchor_spl::token::transfer` CPIs signed by `vault_authority` PDA — zero relayer signature required inside the oracle callback, while `platformFeeAccount` (`fee_vault_usdc_ata`) remains a distinct standalone Solana keypair address eligible for MagicBlock's automated Proof-of-Work scanner!

### 5.3 Magic ATA Stock Delivery (`NVDAx` / `NETx`) Without Rent Friction

- **Accurate Real-World Asset Metadata:**
  - **`NVDAx`** — *NVIDIA Corp.* (xStocks tokenized equity framing; Devnet SPL mint, 6 decimals, reference price `$140.00` → `$0.50` bonus = `0.003571 NVDAx` = `3,571` base units).
  - **`NETx`** — *Cloudflare, Inc.* (xStocks tokenized equity framing; Devnet SPL mint, 6 decimals, reference price `$115.00` → `$0.50` bonus = `0.004347 NETx` = `4,347` base units).
- **Two-Path Atomic Materialization (Respecting Both MagicBlock Validator Invariants):**
  1. **Repeat Stock Win (Buyer's Magic ATA already exists):** `vrf_callback` detects `buyer_stock_ata.data_len() == 165` owned by `TOKEN_PROGRAM_ID`, transfers the fractional stock immediately inside the callback, and sets `last_stock_settled = true` (`0 ms` extra overhead).
  2. **First-Time Stock Win (Buyer has never held that stock ticker):** `vrf_callback` settles the `tUSDC` payment atomically and leaves `last_stock_settled = false`. Immediately upon WebSocket notification, `checkout-service.ts` dispatches ONE atomic ER transaction containing:
     - Instruction 0: `ensureMagicAtaDestinationIx` (eSPL ix `36` on `SPLxh1LVZzEkX99H6rqYizhytLWPZVV296zyYDPagv2`, signed by Relayer — `0` SOL rent for buyer),
     - Instruction 1: `tapmaybe::settle_stock_bonus` (transfers `last_stock_amount_raw > 0` in the **exact same transaction**, satisfying MagicBlock's positive-balance-at-end-of-tx invariant and preventing double claims via `last_stock_settled = true`).
  3. **No Direct Commit on Magic ATAs:** `commit_receipt` commits **only** `CheckoutSession` and `RewardPool` PDAs — never Magic ATAs (respecting MagicBlock validator rule §4.3).

### 5.4 Transparent 3-Tier Execution Rail & Automatic Fallback Matrix

Our single deployed Anchor program supports three isolated rail configurations distinguished solely by `merchant_seed_tag: u8` (`0 = tee_per`, `1 = er_asia`, `2 = devnet_l1`), sharing the same Program ID, SPL mints, and `platformFeeAccount`.

| Rail ID | Priority | Endpoint & Validator | VRF Queue | Trigger Condition | UI Telemetry Label |
| --- | --- | --- | --- | --- | --- |
| **`tee_per`** | **Primary** | `https://devnet-tee.magicblock.app` (`MTEWGuqxUpYZGFJQcp8tLN7x5v9BSeoFHYWQQ3n3xzo`) | `DEFAULT_EPHEMERAL_QUEUE` (`0` lamports) | Default when `status.magicblock.app` reports TEE `er: true && vrf_oracle: true` and `/auth/challenge` succeeds `< 2.5s` | `Devnet · Intel TDX PER` |
| **`er_asia`** | **Fallback 1** | `https://devnet-as.magicblock.app` (`MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57`) | `DEFAULT_EPHEMERAL_QUEUE` (`0` lamports) | Auto-failover if `devnet-tee` fails health probe or 2 consecutive auth/RPC timeouts (`> 2.5s`); auto-recovers after 60s healthy probe | `Devnet · ER Fast Mode` |
| **`devnet_l1`** | **Fallback 2** | `https://rpc.magicblock.app/devnet` (Solana Devnet Base Layer) | `DEFAULT_QUEUE` (`Cuj97ggr...`) | Emergency failover only if BOTH `devnet-tee` and `devnet-as` report `er: false` or `vrf_oracle: false` | `Devnet · Solana L1 VRF` |

> **Transparency Mandate:** Every receipt (`ReceiptDTO`) and health response (`HealthResponse`) explicitly reports `executionRail: "tee_per" | "er_asia" | "devnet_l1"` and `isShieldedTee: boolean`. The UI never misrepresents a fallback rail as Intel TDX PER, and never simulates fake VRF outcomes.

---

## 6. Hardware Safety, Build Discipline & Next.js Configuration

To guarantee safe execution on a 14 GB RAM / 12-thread workstation (and clean CI/cloud builds):

1. **Mandatory `apps/web/next.config.ts` Settings:**
   ```ts
   import type { NextConfig } from "next";

   const nextConfig: NextConfig = {
     transpilePackages: ["@tapmaybe/shared"],
     productionBrowserSourceMaps: false,
     experimental: {
       cpus: 4,
       workerThreads: false,
     },
   };

   export default nextConfig;
   ```
2. **Serialized Heavy Builds:** Never run `anchor build` (Rust SBF compilation) and `pnpm --filter @tapmaybe/web build` (Next.js compilation) simultaneously.
3. **Exact Pinned Dependency Matrix (Verified in `TECH_FEASIBILITY.md`):**
   - Rust (`programs/tapmaybe/Cargo.toml`): `anchor-lang = "=1.0.3"`, `anchor-spl = "=1.0.3"`, `ephemeral-rollups-sdk = "=0.18.2"` (`features = ["anchor", "access-control", "vrf"]`).
   - TypeScript (`apps/web`, `scripts/devnet`): `@solana/web3.js = "^1.99.0"` (**NEVER v3**), `@solana/spl-token = "^0.4.15"`, `@coral-xyz/anchor = "0.32.1"`, `@magicblock-labs/ephemeral-rollups-sdk = "0.18.2"`, `next = "^15.5.0"`, `react = "^19.0.0"`, `qrcode.react = "^4.2.0"`, `@solana/wallet-adapter-react = "^0.15.39"`.

---

## 7. Security, Key Hygiene & Deployment Guardrails

1. **Server-Only Keypair Isolation:** Relayer keypair (`TAPMAYBE_RELAYER_KEYPAIR_JSON`) and pre-delegated Demo Card keypairs (`TAPMAYBE_DEMO_POOL_KEYPAIRS_JSON`) live strictly in server-side `.env.local` / secret environment variables (NEVER prefixed `NEXT_PUBLIC_*`, NEVER imported in client components, NEVER committed to git).
2. **Cookie Integrity:** `tapmaybe_sid` uses HMAC-SHA256 signed session tokens (`HttpOnly`, `SameSite=Lax`, `Secure` in production) signed with `TAPMAYBE_SESSION_SECRET`.
3. **Zero Tokenized URL Leaks:** Authenticated TEE URLs (`https://devnet-tee.magicblock.app?token=...`) are strictly redacted from server logs, error payloads, and API responses.
4. **Abuse & Drain Prevention:**
   - `POST /api/topup`: Max `5` requests per `5 minutes` per session/wallet + hard cap at `$250.00 tUSDC` balance.
   - `POST /api/checkout`: Per-session in-flight mutex + `idempotencyKey` deduplication (prevents double taps from spawning duplicate ER transactions) + max `30` taps per `5 minutes` per session.
   - Zero negative balance risk: validated both in `checkout-service.ts` before tx dispatch and strictly enforced on-chain in SPL/Anchor.
5. **Minimal Environment Variables (No Speculative Feature Flags):**
   - `NEXT_PUBLIC_APP_URL` — Public site URL (slug-only, e.g. `https://tapmaybe.vercel.app`, zero personal names/emails)
   - `SOLANA_DEVNET_RPC_URL` — Default `https://rpc.magicblock.app/devnet`
   - `MAGICBLOCK_TEE_RPC_URL` — Default `https://devnet-tee.magicblock.app`
   - `MAGICBLOCK_ER_FALLBACK_URL` — Default `https://devnet-as.magicblock.app`
   - `MAGICBLOCK_PAYMENTS_API_URL` — Default `https://payments.magicblock.app`
   - `TAPMAYBE_DEPLOYMENT_PATH` — Path to `scripts/devnet/deployment.json` (or inline `TAPMAYBE_DEPLOYMENT_JSON` for serverless deployment)
   - `TAPMAYBE_RELAYER_KEYPAIR_JSON` — Base58 or JSON byte array of Devnet relayer/authority keypair
   - `TAPMAYBE_DEMO_POOL_KEYPAIRS_JSON` — JSON array of pre-delegated Devnet Demo Card secret keys
   - `TAPMAYBE_SESSION_SECRET` — 32-byte hex HMAC key for `tapmaybe_sid` cookies
6. **Public Release & Brand Hygiene:** Zero personal names, zero personal emails, zero `*.workers.dev` URLs anywhere in the repository, metadata, OpenGraph tags, or deployment hostnames. Because TapMaybe uses Next.js App Router API routes for its backend relayer (`apps/web/src/app/api/*`), deploy on a Node-capable host using a clean product slug (e.g., Vercel or Railway under `tapmaybe` slug).
