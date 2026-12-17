# TapMaybe

**Shielded Instant POS & Entertainment Finance Payment Links on Solana**

> Turn every $5 coffee checkout into a sub-second, private, zero-loss Entertainment Finance moment — powered by **MagicBlock Intel TDX Private Ephemeral Rollups (PER)**, **Free Ephemeral VRF**, **Zero-Rent Magic ATAs**, and **Solana Devnet L1 Settlement**.

Built for **Solana Blitz v11: *"Play the Market: Entertainment Finance"*** (MagicBlock, Dec 15–22, 2026).

- **59s 60fps Launch Demo Video:** [`docs/03-submit/demo-video.mp4`](./docs/03-submit/demo-video.mp4) ([Storyboard & Script](./docs/03-submit/DEMO_SCRIPT.md))
- **11-Slide Pitch Deck:** [`docs/03-submit/PITCH_DECK.md`](./docs/03-submit/PITCH_DECK.md)
- **Cold-Start QA & On-Chain Audit:** [`docs/03-submit/FINAL_AUDIT_REPORT.md`](./docs/03-submit/FINAL_AUDIT_REPORT.md)

---

## Live Production Deployment (Solana Devnet + Intel TDX PER)

| Surface | Live HTTPS URL | Purpose |
| --- | --- | --- |
| **Merchant SaaS Dashboard** | https://tapmaybe-production.up.railway.app | 5-workspace Merchant Portal: Payment Links Studio (`/p/[code]`), POS Terminal, Orders, Treasury, and On-Chain Rewards & Catalog |
| **Branded Customer Storefront** | https://tapmaybe-production.up.railway.app/s/tapmaybe-cafe | Permanent branded Pay Page with mandatory Solana Wallet identity (`0.000 SOL` gas, auto-seeded `$25` Devnet USDC), 60fps VRF Prize Reel, Thermal Receipt, and 0-SOL-gas L1 withdrawals |
| **Reusable Hosted Payment Links** | https://tapmaybe-production.up.railway.app/p/tapmaybe-cafe | Shareable Stripe-style links supporting Full Counter Menu, Fixed-Price Drops (`/p/iced-latte-drop`), and Open-Price Tip Jars (`/p/coffee-tip-jar`) |
| **Live Health & Proof-of-Work** | https://tapmaybe-production.up.railway.app/api/health | Real-time Intel TDX attestation status, active execution rail, vault solvency, and registered Blitz v11 Proof-of-Work addresses |
| **Solana Explorer (Program)** | https://explorer.solana.com/address/HgVKBsXiVjnfpFVcGrsEtq2diaGweK8ptg6vVTLzPYKd?cluster=devnet | Deployed Anchor `1.0.3` sBPFv3 program (`14` instructions) |
| **Solana Explorer (Fee Vault)** | https://explorer.solana.com/address/eqoZrZJx8x5CQsdoboCu3rwANcqXbgh4LppjgGbcKhK?cluster=devnet | Live `platformFeeAccount` receiving `1%` protocol fees on every checkout |

---

## Try It in 30 Seconds (0 SOL Gas Required)

### Path 1 — Customer Checkout (`/s/tapmaybe-cafe`)
1. Open https://tapmaybe-production.up.railway.app/s/tapmaybe-cafe.
2. Click **`Connect Solana Wallet`** to connect **Phantom, Solflare, or Backpack** (Wallet Standard). Your wallet is your real on-chain identity for balances, top-ups, stock rewards, and personal receipts.
3. Click **`Enable 1-Tap Shielded Checkout`** once (0 SOL gas required — the relayer pays all SOL fees, delegates your eSPL account to Intel TDX PER, and auto-seeds **`$25.00` Devnet tUSDC** into your wallet). Click **`+ Add $25`** any time to refill.
4. Tap **Pay** on any item (e.g., *Iced Latte — $5.00*) — subsequent taps are 100% popup-free inside Intel TDX PER.
5. Watch the **60fps C¹-continuous Prize Reel Gacha** spin with synthesized Web Audio SFX (mute toggle in header) while Intel TDX PER + Free Ephemeral VRF resolve your order on-chain in `< 1s`:
   - **100% Free Rebate:** Odometer rolls `$5.00 -> $0.00` — buyer pays `$0.00` while the Merchant Reward Pool settles the cafe in full.
   - **Fractional Stock Drop (`+$0.50 NVDAx` or `+$0.50 NETx`):** Metallic equity card flips open with official **NVIDIA Corp.** or **Cloudflare, Inc.** branding, delivered with **`0` SOL rent** via Magic ATAs.
   - **Shielded Paid:** Instant private confirmation plus a live **`4%` Reward Pool boost** feeding the next customer's surprise.
6. Inspect the sliding **Thermal Receipt** (scannable QR + **"Verify on Solana Explorer"** link + collapsible On-Chain Proof Drawer) or switch to the **`Wallet`** tab to withdraw your personal `USDC`, `NVDAx`, or `NETx` directly to Solana Devnet L1 (0 SOL gas sponsored by the relayer).

### Path 2 — Merchant SaaS Dashboard (`/`)
1. Open https://tapmaybe-production.up.railway.app.
2. Explore the 5 persistent sidebar workspaces:
   - **`Payment Links`** — Stripe-style reusable checkout links (`/p/tapmaybe-cafe` Full Menu, `/p/iced-latte-drop` Fixed Product, `/p/coffee-tip-jar` Customer-Chooses-Price), printable Counter Stand QR posters, embeddable Buy Buttons, and **Storefront Branding Studio** (Shop Name, Tagline, `/s/[slug]`, Welcome Note, 4 Curated Accent Themes: *Ocean Blue*, *Matcha Emerald*, *Violet Studio*, *Obsidian Slate*; 6 Store Badge Icons; Reward Teaser toggle).
   - **`POS Terminal`** — Menu catalog + Numeric Keypad + 1-click Quick Ring creating live `/pay/[orderId]` QR bills that celebrate with a ~650ms morph + synthesized chime the moment a buyer pays.
   - **`Orders`** — Live order ledger with itemized details, VRF outcomes, and Solana Explorer verification drawer.
   - **`Treasury`** — Live ER + L1 merchant revenue balances, 1-click L1 withdrawal, and Reward Pool funding (`fund_reward_pool`).
   - **`Rewards & Catalog`** — Live menu editor plus on-chain **`update_merchant_config`** campaign switches (**Launch / Demo `35% / 35% / 30%`** vs self-funding **Real Cafe `2% / 8% / 90%`** and configurable `promoBps` up to `15%`).

---

## Why TapMaybe Exists

> *"Keep the thrill, change the asset, and build products that create value for users instead of draining them."*

Traditional retail loyalty and vanilla on-chain payments share a structural gap:
- **Merchants already spend ~4%** on payment fees, punch cards, and unmemorable discounts that fail to create organic word-of-mouth.
- **Public L1 blockchains break in-person retail:** 5–15s confirmation waits stall checkout lines, wallet signature popups kill conversion, public ledgers broadcast daily spending habits and merchant revenue, and `~$0.30` SPL ATA rent makes `$0.50` fractional stock rewards economically unviable.

**TapMaybe fixes all four at once using MagicBlock's full stack:**

| Challenge | MagicBlock Primitive in TapMaybe | Consumer & Merchant Impact |
| --- | --- | --- |
| **Checkout Speed** | **Intel TDX PER (`devnet-tee`)** (`10 ms` block time, `0` lamports ER tx fee) | Sub-second tap-to-reveal (`< 1,000 ms` p95) with async L1 receipt commitment |
| **Verifiable Fairness** | **Free Ephemeral VRF (`Vrf1RNUj...`)** (`0` lamports queue, `#[vrf_callback]`) | Provably fair outcomes with raw 32-byte randomness anchored on Solana Explorer |
| **Financial Privacy** | **Delegated eSPL inside Intel TDX Enclave** (verified TDX hardware attestation) | Private buyer balances and confidential checkout flows — never a mixer |
| **Zero-Rent Equity Drops** | **Magic ATAs (`eSPL ix 36`)** paired atomically with `settle_stock_bonus` | Buyers receive real `NVDAx` (NVIDIA Corp.) and `NETx` (Cloudflare, Inc.) with `0` SOL rent |
| **Protocol Monetization** | **`platformFeeAccount` Fee Vault** + **`MagicIntentBundleBuilder`** | Transparent `1%` protocol fee on every checkout + permanent Devnet L1 audit trail |

---

## System Architecture

### End-to-End B2B2C Topology

```mermaid
flowchart LR
    subgraph Clients["Browser Clients (Next.js 15 App Router)"]
        MERCH["Merchant SaaS Dashboard (/) — POS Terminal, Pay Page Studio, Orders, Treasury, Rewards"]
        CUST["Customer Pay Pages (/s/slug and /pay/orderId) — Pure Branded Checkout, Prize Reel, Wallet"]
        WALLET["Mandatory Solana Wallet Adapter — Phantom, Solflare, Backpack (Identity)"]
    end

    subgraph Server["Unified Relayer and API Layer (apps/web/src/server)"]
        API["REST API Routes — checkout, orders, merchant, withdraw, topup, receipt, health"]
        POOL["Wallet-Bound Sessions — 0-SOL-Gas Sponsored Activation, Auto-$25 Devnet Seed & Receipt Isolation"]
        ORCH["MagicBlock Orchestrator — TDX Auth Cache, 3-Rail Failover, WS VRF Watcher, Async L1 Committer"]
    end

    subgraph MagicBlock["MagicBlock Intel TDX PER (devnet-tee · 10ms · 0 lamports)"]
        PROG["TapMaybe Anchor Program 1.0.3 — 14 Instructions"]
        VRF["Free Ephemeral VRF Oracle — Queue 5hBR571x"]
        ESPL["Delegated eSPL Vaults — Buyer, Escrow, RewardPool, Merchant, FeeVault, NVDAx, NETx"]
        MATA["Zero-Rent Magic ATAs — eSPL ix 36 + settle_stock_bonus"]
    end

    subgraph SolanaL1["Solana Devnet L1 (rpc.magicblock.app/devnet)"]
        L1STATE["Committed CheckoutSession and RewardPool PDAs"]
        MINTS["SPL Mints (6 dec + Metadata) — tUSDC, NVDAx (NVIDIA), NETx (Cloudflare)"]
        EXP["Solana Explorer Public Proof and L1 Withdrawals"]
    end

    MERCH -->|"HTTPS JSON"| API
    CUST -->|"HTTPS JSON + HttpOnly Cookie"| API
    WALLET -->|"Mandatory Connect + 1-Time 0-SOL-Gas Sign"| CUST
    API --> POOL
    API --> ORCH
    ORCH -->|"1. Atomic Checkout + VRF Request"| PROG
    PROG -->|"2. Scoped VRF CPI"| VRF
    VRF -->|"3. vrf_callback Settlement"| PROG
    PROG <-->|"4. Confidential eSPL Transfers"| ESPL
    ORCH -.->|"4b. Branch B: Atomic ix 36 + settle_stock_bonus"| MATA
    MATA --> PROG
    PROG -->|"5. Async commit_receipt + magic_fee_vault"| L1STATE
    L1STATE --> EXP
    MINTS -.->|"Bootstrapped and Delegated Once"| ESPL
```

### Sub-Second Checkout & Async L1 Settlement Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Buyer as Customer Browser
    participant API as POST /api/checkout
    participant TEE as Intel TDX PER (devnet-tee)
    participant VRF as Free Ephemeral VRF Oracle
    participant L1 as Solana Devnet L1

    Buyer->>API: Tap Pay (Storefront item or Merchant POS orderId)
    API->>TEE: Atomic ER Tx [create_checkout or create_custom_checkout, request_vrf_roll]
    Note over TEE: Escrows order USDC and fires scoped Free VRF CPI (0 lamports)
    TEE->>VRF: Ephemeral Queue Dispatch (10ms block)
    VRF->>TEE: vrf_callback (roll 0..99, exact conservation-of-funds settlement)
    Note over TEE: Branch A: 100% Free Rebate | Branch B: Stock Win + Paid Split | Branch C: Paid Split + 4% Pool
    TEE-->>API: Account state fulfilled on PER

    opt Branch B — Fractional Stock Bonus (NVDAx or NETx)
        API->>TEE: Atomic ER Tx [eSPL ix 36 Magic ATA, settle_stock_bonus]
        Note over TEE: Zero SOL rent for buyer; positive balance invariant satisfied atomically
        TEE-->>API: Stock credited to buyer canonical ATA
    end

    API-->>Buyer: HTTP 200 Receipt + VRF Hash + Updated Balances (sub-second reveal)
    Note over Buyer: 60fps C1 Prize Reel locks on winner + Thermal Receipt slides out

    par Background Non-Blocking L1 Proof Commit
        API->>TEE: commit_receipt (MagicIntentBundleBuilder + magic_fee_vault)
        TEE->>L1: Commits CheckoutSession + RewardPool PDAs to Devnet L1
        L1-->>API: L1 Commitment Signature returned
    end

    Buyer->>API: Poll GET /api/receipt/:id
    API-->>Buyer: Live Solana Explorer Tx URL upgrades receipt QR
```

---

## Economics, Conservation of Funds & On-Chain Transparency

### Zero-Drift On-Chain Accounting (Exact to `10^-6 USDC`)

Every checkout enforces strict micro-USDC conservation (`Σ Debits == Σ Credits`) using checked `u128` arithmetic inside `vrf_callback`. **Merchants receive 100% of gross sales minus transparent protocol/promo splits on every single order — even when the customer wins 100% Free.**

| Outcome Branch | Trigger (Demo Preset `35 / 35 / 30`) | Customer Net Paid | Merchant Settlement | Reward Pool Delta | Protocol Fee (`platformFeeAccount`) | Bonus Asset |
| --- | --- | --- | --- | --- | --- | --- |
| **Branch A: 100% Free Rebate** | `roll < free_threshold` (`0..34`) & solvent pool | **`$0.00`** (escrow refunded `100%`) | **`99%`** of price (paid from Reward Pool) | **`-100%`** of price | **`1%`** of price (paid from Reward Pool) | Full order rebate |
| **Branch B: Fractional Stock** | `free_threshold <= roll < stock_threshold` (`35..69`) | **`100%`** of price | **`95%`** of price | **`+4%`** promo inflow | **`1%`** of price | **`+$0.50`** `NVDAx` (`3,571` raw @ `$140`) or `NETx` (`4,347` raw @ `$115`) via zero-rent Magic ATA |
| **Branch C: Shielded Paid** | `roll >= stock_threshold` (`70..99`) | **`100%`** of price | **`95%`** of price | **`+4%`** promo inflow | **`1%`** of price | None (zero-loss coffee + pool grows) |

- **Solvent Pool Guard (Zero Underflow Guarantee):** Before executing Branch A, `vrf_callback` checks live SPL vault bytes (`live_pool_amount >= price && reward_pool.tracked_pool_usdc >= price`). If depleted, execution degrades cleanly to Branch B (if stock vault is funded) or Branch C — vaults can never underflow.
- **Sustainable Retail Economics vs. Demo Mode:** Merchants switch live on-chain via `update_merchant_config`:
  - **Launch / Demo Campaign (`35% Free / 35% Stock / 30% Standard`):** High-frequency win rates so judges and launch shoppers experience all three VRF outcomes in 2–4 taps.
  - **Real Cafe Campaign (`2% Free / 8% Stock / 90% Standard`, `4%` promo):** On a `$5.00` average order, expected pool inflow (`$0.196`) exceeds expected rebate + stock cost (`$0.140`), making the reward pool mathematically self-sustaining.

### Strict On-Chain vs. Off-Chain Boundary

| Layer | Exact Scope |
| --- | --- |
| **100% On-Chain (Solana Devnet + Intel TDX PER)** | Every USDC checkout escrow & settlement, 100% merchant revenue settlement, `4%` Reward Pool promo split (`promoBps`, merchant-configurable up to `15%`), `1%` protocol fee routed to `platformFeeAccount`, authentic Free Ephemeral VRF randomness & `#[vrf_callback]`, `100%` Free Rebate payout from Reward Pool, fractional `NVDAx` & `NETx` transfers via zero-rent Magic ATAs, `update_merchant_config` economics changes, Reward Pool funding (`fund_reward_pool`), and real Solana Devnet L1 withdrawals (`USDC`, `NVDAx`, `NETx`). |
| **Lightweight Off-Chain UI Metadata (By Design)** | Storefront presentation settings (shop name, tagline, slug, accent theme palette, store badge icon, welcome note, reward teaser toggle) and itemized cashier ticket display labels / payment link metadata. |

---

## Smart Contract Specification (`programs/tapmaybe`)

Built with **Anchor `=1.0.3`** (sBPFv3), **`anchor-spl =1.0.3`**, and **`ephemeral-rollups-sdk =0.18.2`** (`features = ["anchor", "access-control", "vrf"]`).

### All 14 Deployed Program Instructions

| # | Instruction | Runtime | Signers | Responsibility |
| --- | --- | --- | --- | --- |
| 1 | `initialize_merchant` | L1 Base | `authority` | Initializes `MerchantConfig` & `RewardPool` PDAs for a rail (`seed_tag`: `0=tee_per`, `1=er_asia`, `2=devnet_l1`), validates BPS & VRF bounds, binds SPL mints & vault ATAs. |
| 2 | `fund_reward_pool` | L1 / ER | `funder` | Deposits `tUSDC` into `reward_pool_usdc_ata` and updates `tracked_pool_usdc`. |
| 3 | `fund_stock_vault` | L1 / ER | `funder` | Deposits `NVDAx` or `NETx` into its respective bonus vault ATA and updates vault tracking. |
| 4 | `delegate_pool` | L1 Base | `authority` | `#[delegate]` instruction delegating `RewardPool` PDA (and `er_fee_payer` PDA) to the target MagicBlock validator (`commit_frequency_ms: 0`). |
| 5 | `init_session` | L1 Base | `payer`, `buyer` | Idempotently initializes per-buyer `CheckoutSession` PDA and optional popup-free `session_delegate`. |
| 6 | `delegate_session` | L1 Base | `payer` | `#[delegate]` instruction delegating a buyer's `CheckoutSession` PDA to the active validator. |
| 7 | `create_checkout` | ER / PER / L1 | `authority` | Escrows a catalog menu item (`item_id` `1..=3`) from `buyer_usdc_ata -> escrow_usdc_ata`, increments monotonic `order_nonce`, marks `PendingVrf`. |
| 8 | `create_custom_checkout` | ER / PER / L1 | `authority` | Escrows any custom POS or payment-link bill (`$0.50`–`$250.00` micro-USDC) from `buyer_usdc_ata -> escrow_usdc_ata` with `pending_item_id = 0`. |
| 9 | `update_merchant_config` | L1 Base | `authority` or `merchant_wallet` | Updates live merchant campaign economics on-chain: `promo_bps` (`<= 1,500`), `free_threshold`, `stock_threshold`, and catalog `menu_prices`. |
| 10 | `request_vrf_roll` | ER / PER / L1 | `payer` | `#[vrf]` instruction bundled atomically with checkout; invokes `create_request_randomness_ix_const(..., PROGRAM_IDENTITY)` on `DEFAULT_EPHEMERAL_QUEUE` (`0` lamports) with all 14 callback account metas. |
| 11 | `vrf_callback` | ER / PER / L1 | `vrf_program_identity` | `#[vrf_callback]` handler verifying compile-time scoped VRF identity & `expected_nonce`, computing deterministic `roll` (`0..=99`), and executing Branch A/B/C SPL transfers via `vault_authority` PDA. |
| 12 | `settle_stock_bonus` | ER / PER / L1 | `payer` | Paired atomically in one ER tx after `eSPL ix 36` (`ensureMagicAtaDestinationIx`) to credit won `NVDAx` or `NETx` to the buyer's zero-rent Magic ATA and lock `last_stock_settled = true`. |
| 13 | `commit_receipt` | ER / PER | `payer` | `#[commit]` instruction committing `CheckoutSession` + `RewardPool` PDAs to Solana Devnet L1 via `MagicIntentBundleBuilder` + `.magic_fee_vault(...)`. |
| 14 | `cancel_stale_checkout` | ER / PER / L1 | `authority` | Escape-hatch refund returning escrowed `tUSDC` to the buyer if a VRF oracle ever fails to respond past the slot threshold. |

### Automatic 3-Rail Execution Failover

A single deployed Program ID operates three isolated rails via `seed_tag: u8` (`0`, `1`, `2`) sharing the same SPL mints and `platformFeeAccount`:
1. **Primary (`tee_per`, `seed_tag = 0`):** Intel TDX Private Ephemeral Rollup (`https://devnet-tee.magicblock.app`, validator `MTEWGuqxUpYZGFJQcp8tLN7x5v9BSeoFHYWQQ3n3xzo`, live hardware TDX attestation verified).
2. **Fallback 1 (`er_asia`, `seed_tag = 1`):** MagicBlock Asia ER (`https://devnet-as.magicblock.app`, validator `MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57`).
3. **Fallback 2 (`devnet_l1`, `seed_tag = 2`):** Solana Devnet Base Layer (`https://rpc.magicblock.app/devnet`) with base-layer VRF queue.

Every receipt and `/api/health` response explicitly discloses `activeRail` and `teeAttestationVerified`.

---

## Verified Live Solana Devnet Proof-of-Work Registry

### Core Proof-of-Work & Infrastructure Addresses

| Component | Solana Devnet Address |
| --- | --- |
| **TapMaybe Program ID (Anchor 1.0.3)** | `HgVKBsXiVjnfpFVcGrsEtq2diaGweK8ptg6vVTLzPYKd` |
| **Relayer / Authority Wallet** | `xXWLoU5gFv1SQJ1sM6sSjhD6vW7xFXE4EwtwiMGwC5X` |
| **Platform Fee Vault (`platformFeeAccount`)** | `eqoZrZJx8x5CQsdoboCu3rwANcqXbgh4LppjgGbcKhK` |
| **Platform Fee Vault USDC ATA** | `25hcBJWuGZqsocaYnKMPv5nyZ8ftJYYTwfwyG5CKh8Hi` |
| **Merchant Wallet** | `BXdYiWqNiJU9a1WukxJgfRN34KvpRF3k24AoqhrSSUex` |
| **Merchant USDC ATA** | `56c76tsocmbVqxMeEMzckakfxXUUvED7QyVYd9zWYrp7` |
| **Intel TDX PER Validator (`devnet-tee`)** | `MTEWGuqxUpYZGFJQcp8tLN7x5v9BSeoFHYWQQ3n3xzo` |
| **Fallback Asia ER Validator (`devnet-as`)** | `MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57` |
| **MagicBlock VRF Program** | `Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz` |
| **Free Ephemeral VRF Queue (`0` lamports)** | `5hBR571xnXppuCPveTrctfTU7tJLSN94nq7kv7FRK5Tc` |

### Token Mints (6 Decimals + SPL Metadata) & Primary TEE PDAs

| Asset / PDA | Solana Devnet Address | Notes |
| --- | --- | --- |
| **`tUSDC` Mint** | `6gXKT27N9xYSpnHE28Rk7JPfBEVoJedMHaxR5SdRDvDf` | Checkout settlement & Reward Pool currency |
| **`NVDAx` Mint** | `68iWANecyHkkykmoPYrDXNoSgwLFH2BUQjvKePC66MG6` | **NVIDIA Corp.** tokenized equity bonus (`3,571` raw = `$0.50` @ `$140.00`) |
| **`NETx` Mint** | `A6XjPFG83ckpe5iVxJNPpWEPRGc4MZVvAGqFQFw7Kg9E` | **Cloudflare, Inc.** tokenized equity bonus (`4,347` raw = `$0.50` @ `$115.00`) |
| **`MerchantConfig` PDA (`tee_per`)** | `DuNfk5bUi34o34nzFhc5YFXJdyusCrYmC1EPC7dFHbp3` | On-chain merchant rules, mints, and vault bindings |
| **`RewardPool` PDA (`tee_per`)** | `6L4Je8H3Ro47q8qvHBnWEYZpnwune2VoYqTinmCNRo9u` | Delegated pool ledger & PoW counters |
| **`RewardPool` USDC Vault ATA (`tee_per`)** | `GZfYrcpiKDU78ztAa9YM7EFVY2j6a6zaaZQVZ2qo4nVt` | Seeded `~$500 USDC` on Devnet |
| **`VaultAuthority` Signer PDA (`tee_per`)** | `3o8fKsKEb7W2oEMPCubfWefpc8Fc8d6WKrVX81de1j22` | SPL delegate signer for `vrf_callback` & `settle_stock_bonus` |

### Verified Live Solana Explorer Transactions

- **Live Production Checkout (`#TM-0006`, `stock_netx`, VRF Roll `#56`, Intel TDX PER → L1 Committed):**  
  https://explorer.solana.com/tx/42nBbt3ouyfg6x8DBBPsMRnt3NsJefQ6WQdJ3A3Ec4HcZyWmy51yzUre3EpS6mzcmPN9uPubkJZgHmd4nDuYtyre?cluster=devnet
- **On-Chain Merchant Economics Update (`update_merchant_config` on Devnet L1):**  
  https://explorer.solana.com/tx/5MzZFbV1BPV4dAdAVPXQ8GyF95gpwQ7sjCvQ9uNuJqsXj7BLMshRS3JS2fhfRwDgUxDQwHctmfidx3hhfMpCHiHQ?cluster=devnet

---

## Current Technology Stack & Monorepo Structure

| Layer | Shipped Technologies & Exact Versions |
| --- | --- |
| **Smart Contracts & Rollup SDK** | Rust (`edition = "2021"`), **Anchor `=1.0.3`** (sBPFv3, 14 instructions), **`anchor-spl =1.0.3`** (`token`, `associated_token`), **`ephemeral-rollups-sdk =0.18.2`** (`anchor`, `access-control`, `vrf`) |
| **MagicBlock Primitives** | **Intel TDX Private Ephemeral Rollups (`devnet-tee`)** with hardware attestation verification (`verifyTeeIntegrity`), **Free Ephemeral VRF** (`Vrf1RNUj...` / Queue `5hBR571x...`, `0` lamports), **Zero-Rent Magic ATAs** (`eSPL ix 36` + `settle_stock_bonus`), **Async L1 Proof Commit** (`MagicIntentBundleBuilder` + `.magic_fee_vault`), automatic 3-rail failover (`tee_per` → `er_asia` → `devnet_l1`) |
| **Web Application & UI Craft** | **Next.js `15.5.31`** (App Router, RSC + SSR zero-flash storefront theming), **React `19.0.0`**, **TypeScript `5.9.3`**, **Tailwind CSS `4.3.5`** (`@tailwindcss/postcss`, Genie Studio light-mode token system, `DM Sans` + `Geist` + `Geist Mono`), 60fps C¹-continuous Prize Reel Gacha, procedural **Web Audio API** SFX synthesizer, **`lucide-react 1.93.0`**, **`qrcode 1.5.4`** & **`qrcode.react 4.2.0`** |
| **Solana Client & Wallet Identity** | **`@solana/web3.js ^1.99.0`**, **`@solana/spl-token ^0.4.15`**, **`@coral-xyz/anchor 0.32.1`**, **`@magicblock-labs/ephemeral-rollups-sdk 0.18.2`**, **`@solana/wallet-adapter-react ^0.15.40`**, **`@solana/wallet-adapter-wallets ^0.19.40`** (Phantom, Solflare, Backpack, WalletConnect & Wallet Standard with `autoConnect`), **100% Relayer-Sponsored `0.000 SOL` Gas** onboarding & 2-step user-signed `withdrawSpl` L1 withdrawals |
| **Unified Relayer & Validation** | Next.js Route Handlers (`/api/checkout`, `/api/orders`, `/api/payment-links`, `/api/merchant/*`, `/api/withdraw`, `/api/topup`, `/api/receipt/[id]`, `/api/session`, `/api/state`, `/api/health`), **Zod `3.25.76`** request/DTO schemas, HMAC-signed `HttpOnly` session cookies, strict per-wallet receipt isolation |
| **Monorepo & Production Runtime** | **`pnpm 11.4.0`** workspaces (`@tapmaybe/web`, `@tapmaybe/shared`, `@tapmaybe/devnet-scripts`), multi-stage **Docker (`node:22-slim`)**, deployed on **Railway HTTPS** with `/api/health` liveness probes |

```text
.
├── programs/tapmaybe/           # Anchor 1.0.3 sBPFv3 on-chain program (14 instructions, PDAs, events)
├── packages/shared/             # Shared TypeScript DTOs, Zod validators, PDA derivations, Anchor IDL
├── scripts/devnet/              # Idempotent 3-rail Devnet bootstrap, vault top-up, PoW verifier, deployment.json
├── apps/web/
│   └── src/
│       ├── app/
│       │   ├── page.tsx         # Merchant SaaS Dashboard (/)
│       │   ├── s/[slug]/        # Permanent Branded Customer Storefront Pay Page (/s/[slug])
│       │   ├── p/[code]/        # Reusable Hosted Payment Links (/p/[code]: menu, fixed, tip/open)
│       │   ├── pay/[orderId]/   # Live POS Counter QR Bill Checkout (/pay/[orderId])
│       │   └── api/             # Unified Relayer REST API (checkout, orders, payment-links, merchant, withdraw, health)
│       ├── components/
│       │   ├── merchant/        # PaymentLinksTab, PayPageTab, PosTerminalTab, OrdersTab, TreasuryTab, RewardsCatalogTab
│       │   ├── customer/        # StorefrontCheckoutApp, PaymentLinkCheckout, CustomerPayView, CustomerWalletView, PrizeReel
│       │   └── pos/             # MobileOrderCheckout, ThermalReceipt, Official NVDA/NET SVGs, PortfolioWithdrawModal
│       ├── styles/              # Genie Studio design tokens (tokens.css), animations.css, globals.css
│       └── server/              # MagicBlock TDX auth cache, 3-rail failover, eSPL/Magic ATA & 0-SOL-gas L1 withdraw rail
├── Dockerfile                   # Multi-stage Node 22 + pnpm 11.4 production container for Railway
├── tests/                       # Anchor accounting invariant tests & E2E visual/functional audits
└── docs/
    ├── 01-research/ARCHITECTURE.md
    ├── contracts/PROGRAM_SPEC.md
    └── 03-submit/
        ├── demo-video.mp4       # 59.0s 60fps 1080p launch film (H.264 + 48kHz Stereo AAC)
        ├── DEMO_SCRIPT.md       # Scene-by-scene launch film storyboard & beat sheet
        ├── PITCH_DECK.md        # 11-slide hackathon & MagicBlock Forge pitch deck
        ├── SUBMISSION_COPY.md   # Ready-to-paste Blitz v11 submission form & judge guide
        ├── FINAL_AUDIT_REPORT.md# Live HTTPS cold-start QA, Devnet PoW & security audit
        └── SUBMISSION_CHECKLIST.md
```

---

## Local Development & Verification

### Prerequisites
- Node.js `>= 20`, `pnpm >= 10`
- Optional (for smart contract builds): Rust, Solana CLI, Anchor CLI `1.0.1+`

### 1. Install & Configure
```bash
pnpm install
cp .env.example apps/web/.env.local
# Populate TAPMAYBE_RELAYER_KEYPAIR_JSON, TAPMAYBE_DEMO_POOL_KEYPAIRS_JSON, and TAPMAYBE_SESSION_SECRET
```

### 2. Run Locally
```bash
pnpm dev
# Merchant Dashboard:    http://localhost:3000
# Customer Storefront:   http://localhost:3000/s/tapmaybe-cafe
# Health & PoW JSON:     http://localhost:3000/api/health
```

### 3. Typecheck, Build & Devnet Scripts
```bash
pnpm typecheck          # Strict TypeScript check across shared, web, and devnet scripts
pnpm build              # Production Next.js + shared workspace build
pnpm devnet:verify      # Verify live Devnet Program, Relayer, FeeVault, TEE attestation & VRF
pnpm devnet:topup       # Replenish Devnet Reward Pool, Faucet, or Stock Vault reserves
anchor build            # Compile programs/tapmaybe (run separately from pnpm build)
```

---

## Documentation Index

- **59s 60fps Launch Demo Video:** [`docs/03-submit/demo-video.mp4`](./docs/03-submit/demo-video.mp4) ([Storyboard](./docs/03-submit/DEMO_SCRIPT.md))
- **Pitch Deck (11 Slides):** [`docs/03-submit/PITCH_DECK.md`](./docs/03-submit/PITCH_DECK.md)
- **Blitz v11 Submission Copy & Judge Testing Guide:** [`docs/03-submit/SUBMISSION_COPY.md`](./docs/03-submit/SUBMISSION_COPY.md)
- **Cold-Start QA & On-Chain Proof-of-Work Audit:** [`docs/03-submit/FINAL_AUDIT_REPORT.md`](./docs/03-submit/FINAL_AUDIT_REPORT.md)
- **System Architecture Blueprint:** [`docs/01-research/ARCHITECTURE.md`](./docs/01-research/ARCHITECTURE.md)
- **On-Chain Program Specification:** [`docs/contracts/PROGRAM_SPEC.md`](./docs/contracts/PROGRAM_SPEC.md)
