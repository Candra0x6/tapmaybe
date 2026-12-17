# TapMaybe — Product Requirements Document (PRD)

> **Product:** TapMaybe — Single-Page Shielded Instant Coffee POS with Sub-Second On-Chain VRF Rewards  
> **Competition:** Solana Blitz v11 (MagicBlock) — *"Play the Market: Entertainment Finance"* (Dec 15–22, 2026)  
> **Version:** 1.0 (Phase 1B Convergence Freeze)  
> **Author:** PM / Product Lead  
> **Upstream Inputs:** `client.md`, `docs/01-research/TECH_FEASIBILITY.md`, `docs/01-research/BLITZ_V11_STRATEGY.md`, `docs/01-research/DESIGN_EXTRACTION_GENIESTUDIO.md`, `docs/01-research/UX_WIREFRAME_SPEC.md`

---

## 1. Product Vision & Solana Blitz v11 Alignment

### 1.1 Vision Statement
**TapMaybe turns an everyday $5 coffee checkout into a shielded, zero-loss Entertainment Finance loop on Solana.** In a single tap (<1 second, zero wallet pop-ups), buyers pay privately inside a hardware-secured Intel TDX enclave, fund a transparent Merchant Reward Pool via the merchant's 4% promotional budget, and trigger a provably fair on-chain VRF draw that awards either a **100% Free Instant Rebate**, fractional tokenized stocks (**`NVDAx`** — NVIDIA Corp. or **`NETx`** — Cloudflare, Inc.) delivered with zero rent via **Magic ATAs**, or a clean **Shielded Payment** that boosts the pool for the next customer.

### 1.2 Problem Solved (Why Vanilla L1 & Web2 Loyalty Fail)
1. **Public Payment Leakage:** Standard Solana L1 retail checkouts broadcast every customer's wallet balance, coffee schedule, and merchant revenue to the public ledger.
2. **Checkout Latency & Wallet Friction:** 5–15 second L1 confirmation waits, wallet-connect walls, and signature pop-ups break real-world POS ergonomics.
3. **Rent-Killed Micro-Rewards:** Dropping `$0.50` of fractional tokenized stocks to a new buyer is economically broken on L1 when creating an Associated Token Account costs ~`0.002039 SOL` rent upfront.
4. **Opaque, Loss-Prone "Entertainment Finance":** Speculative gacha apps drain user capital on bad pulls, whereas Web2 merchant loyalty programs rely on opaque points rather than verifiable real assets.

### 1.3 Alignment to Solana Blitz v11 (*"Play the Market: Entertainment Finance"*)
TapMaybe directly executes MagicBlock's core Entertainment Finance thesis — *"keep the thrill, change the asset, and build products that create value for users instead of draining them"* — while lighting up all four pillars of the MagicBlock stack and all three addresses scanned by `build.magicblock.app`'s automated Proof-of-Work gate:

| MagicBlock Pillar | TapMaybe Product Implementation | Judge-Visible Proof |
| --- | --- | --- |
| **Real-Time (`Intel TDX PER` + `Magic Router`)** | Pre-delegated eSPL checkout + VRF resolution in `<1s` (`10ms` ER blocks, `0` lamports tx fee). | Live measured latency pill (`~380ms • Intel TDX PER`) + instant rolling odometer reveal. |
| **Confidentiality (`Private Payments API` + `PER`)** | Delegated eSPL balances (`tUSDC`, `NVDAx`, `NETx`) execute inside `devnet-tee.magicblock.app` Intel TDX enclaves where token accounts are owner-only readable by default. | `Shielded • Intel TDX PER` receipt badge + TEE attestation verification. |
| **Provable Fairness (`Free Ephemeral VRF`)** | Every tap triggers an authentic on-chain `DEFAULT_EPHEMERAL_QUEUE` (`0` lamports) VRF request + scoped `#[vrf_callback]` with transparent 35/35/30 demo odds. | Scannable SVG QR code + `Verify VRF on Explorer ↗` link + randomness hash on every receipt. |
| **Zero Rent & Gasless (`Magic ATAs` + Delegated Session)** | Fractional `NVDAx`/`NETx` drops materialize directly at the buyer's canonical ATA with `0 SOL` rent; Judge Demo Card runs zero-popup taps. | Instant `+$0.50 NVDAx` / `+$0.50 NETx` balance update on wallets that never held those mints. |
| **Automated Proof-of-Work (`build.magicblock.app`)** | Active Devnet delegations, VRF CPIs, Private Payment routing, and fee collection across all 3 required addresses. | Collapsible `"On-Chain Proof & Stack"` drawer exposing live **Program ID**, **Relayer Wallet**, and **`platformFeeAccount` (Fee Vault)**. |

### 1.4 Canonical Asset Metadata (Strictly Enforced Everywhere)
All UI copy, thermal receipts, Metaplex Devnet token metadata, documentation, and demo materials MUST use these exact names and tickers:

| Ticker | Official Issuer / Name | Role in TapMaybe (Devnet Standard SPL, 6 Decimals) |
| --- | --- | --- |
| **`tUSDC`** *(displayed as `USDC`)* | Test USD Coin (Devnet Mint) | Checkout currency, Judge Demo Card balance (`$25.00`), Merchant settlement, Reward Pool, and Fee Vault. |
| **`NVDAx`** | **NVIDIA Corp.** (xStock Tokenized Equity) | Branch B fractional stock reward (`+$0.50` notional drop via Magic ATA). |
| **`NETx`** | **Cloudflare, Inc.** (xStock Tokenized Equity) | Branch B fractional stock reward (`+$0.50` notional drop via Magic ATA). *(Never mislabel as Netflix.)* |

---

## 2. Target Users & End-to-End 6-Stage User Flow (`client.md`)

### 2.1 Primary Personas
1. **Online Hackathon Judge / MagicBlock Forge Reviewer (Primary):** Needs to experience the full shielded payment + sub-second VRF surprise + Explorer verification within **10 seconds of landing on the URL**, in **1–2 clicks**, with zero faucet hunting and zero wallet pop-ups.
2. **Crypto-Native Reviewer (Secondary):** Wants the option to connect their own Solana Devnet wallet (Phantom / Solflare / Backpack), inspect live Program ID / Fee Vault / Pool PDA accounts, and verify VRF callbacks on Solana Explorer.
3. **Everyday Coffee Buyer / Coffee Shop Merchant (Product Narrative):** Demonstrates how real retail commerce replaces opaque 4% loyalty/card fees with positive-sum, zero-loss Entertainment Finance.

### 2.2 Single-Page 6-Stage Journey (Zero Route Switches)
Mapped 1:1 to `client.md`:

```text
[1. Open URL & Demo Card Ready] ──► [2. Select 1 of 3 Menu Items (Latte Pre-Selected)] ──► [3. Click "Tap Virtual Card"]
                                                                                                         │
      ┌──────────────────────────────────────────────────────────────────────────────────────────────────┘
      ▼
[4. Shielded PER Payment + Free Ephemeral VRF (<1s)]
      ├──► Branch A (35%): 100% FREE REBATE  ($5.00 covered by Merchant Reward Pool; buyer net paid = $0.00)
      ├──► Branch B (35%): STOCK BONUS       (Paid $5.00 privately + $0.50 NVDAx or NETx via Magic ATA)
      └──► Branch C (30%): NORMAL SHIELDED   (Paid $5.00 privately + 4% promo boosts Reward Pool + Fee Vault)
      │
      ▼
[5. Instant Surprise Reveal + Sliding Thermal Receipt w/ QR & Explorer Link] ──► [6. 1-Second Loop ("Tap Again" / Next Item)]
```

---

## 3. Functional Requirements (Mapped 1:1 to `client.md`)

### FR-1: Zero-Popup Judge Demo Card & Optional External Wallet (`client.md` Stage 1 & Section 3)
- **FR-1.1 Pre-Funded Default Session:** On initial page load (with zero manual setup), the web app provisions or attaches an active Devnet **Judge Demo Card** pre-loaded with **`$25.00 tUSDC`** delegated on `devnet-tee.magicblock.app`, displaying the status pill **`"Shielded Checkout Ready"`**.
- **FR-1.2 Zero Wallet Pop-Ups:** Tapping to pay with the Judge Demo Card MUST NOT open any browser extension popup or signature modal; transactions are signed seamlessly via the pre-authorized Devnet demo session.
- **FR-1.3 Live Fractional Equity Portfolio Badges:** The bottom row of the 3D Virtual Card MUST display live accrued holdings pills for **`NVDAx`** (NVIDIA Corp.) and **`NETx`** (Cloudflare, Inc.) formatted in USD value (e.g., `NVDAx $0.00` → `NVDAx $0.50`) that animate immediately upon Branch B wins.
- **FR-1.4 1-Click `+ Top Up Test USDC`:** A compact **`+ Top Up Test USDC`** button MUST sit in the top-right corner of the 3D Virtual Card:
  - Clicking credits **`+$25.00 tUSDC`** directly into the active card's delegated eATA in **`<1s`** (via a single ER transfer from the pre-delegated Devnet Faucet eATA) without leaving the POS page.
  - Displays brief inline confirmation (`+$25.00 Added` for `1.5s`) and stops event propagation (`e.stopPropagation()`) so it never accidentally triggers a checkout tap.
  - Enforces abuse safeguards (server-side rate limit + max card balance cap of `$100.00 tUSDC`) while always allowing repeated judge testing.
  - When card balance `< selected item price`, the `+ Top Up Test USDC` pill subtly pulses and the primary CTA guides the user (`Top Up Test USDC to Continue`).
- **FR-1.5 Optional `Connect Wallet`:** The floating top bar MUST provide a secondary **`Connect Wallet`** button supporting standard Solana wallets (Phantom, Solflare, Backpack):
  - Connecting exposes a 1-click **"Activate Shielded Card"** onboarding step (mints `$25.00 tUSDC` on Devnet + executes `delegateSpl` to the TEE validator + optional session delegate key for popup-free taps).
  - Connected users can switch back to the **Judge Demo Card** in 1 click at any time.
  - Won `NVDAx`/`NETx` Magic ATA balances on a connected wallet include an optional **"Withdraw to L1 Wallet"** action calling `withdrawSpl(..., { magicAtaSource: true })`.

### FR-2: Static 3-Item Cashier Menu (`client.md` Stage 2 & Section 3)
- **FR-2.1 Fixed Menu Catalog:** Display exactly **3 static menu items** in the Left Zone (desktop) / compact 3-column row above the card (mobile):
  1. **Iced Latte — `$5.00`** (`House espresso & cold oat milk`) — **PRE-SELECTED BY DEFAULT ON INITIAL PAGE LOAD** so a judge can open the URL and press **"Tap Virtual Card"** immediately in 1 click.
  2. **Matcha — `$6.00`** (`Ceremonial Uji green tea`)
  3. **Croissant — `$4.00`** (`Flaky French butter pastry`)
- **FR-2.2 Instant Price Lock & Reset:** Clicking any menu card immediately locks its price (`$5.00`, `$6.00`, or `$4.00`) into the Center Checkout Stage and primary CTA label (`Tap Virtual Card — Pay $X.00`). If a previous VRF reveal is currently on screen, clicking any menu card resets the stage directly to `Ready` for a 1-click next tap.

### FR-3: Live Merchant Reward Pool & Transparent VRF Odds Indicator (`client.md` Stage 2 & Section 3)
- **FR-3.1 Live On-Chain Pool Readout:** Display the live Devnet **Merchant Reward Pool** `tUSDC` balance (pre-seeded generously, e.g., `$500.00 tUSDC`) with animated micro-deltas after every checkout (`+$0.20` on `$5.00` Normal/Stock taps, `-$5.00 Paid Rebate` on Free Rebate wins).
- **FR-3.2 Promo Budget Transparency:** Clearly show the **`4% Promo Funded`** badge and explanatory caption confirming that 4% of every paid order funds the live pool at zero extra cost to the buyer.
- **FR-3.3 Transparent Demo VRF Odds Strip:** Render a 3-segment proportional progress bar and legend directly inside the Reward Pool card reflecting the live on-chain VRF thresholds:
  - **35% Free 100%** (Mint `#10B981`, VRF roll `0..=34`)
  - **35% Stock Bonus — `NVDAx` / `NETx`** (Violet `#8052FF`, VRF roll `35..=69`; `randomness[1] & 1 == 0` → `NVDAx`, `1` → `NETx`)
  - **30% Normal Shielded** (Sky `#479DFF`, VRF roll `70..=99`)
- **FR-3.4 Demo vs. Mainnet Economics Tooltip:** Include a concise `Demo Odds (Live On-Chain VRF)` tooltip clarifying that odds are genuinely resolved on-chain via MagicBlock Free Ephemeral VRF and tuned to 35/35/30 on Devnet so reviewers experience all 3 branches within 2–4 taps (whereas mainnet merchants configure dynamic odds from their 4% promo budget).

### FR-4: Interactive 3D Virtual Card Tap & Sub-Second Execution (`client.md` Stage 3)
- **FR-4.1 Dual Tap Trigger:** Users can initiate checkout by clicking either the primary dark pill CTA **`Tap Virtual Card — Pay $5.00`** (reflecting the active menu price) OR directly clicking the glossy 3D Virtual Card surface. Double-taps while a transaction is in-flight MUST be debounced/guarded.
- **FR-4.2 Tactile Press & Rolling Odometer (<1s):** On click:
  1. The 3D Virtual Card executes a tactile NFC tap bounce (`translateY(10px) rotateX(-16deg) scale(0.96)`) with concentric contactless ripples.
  2. The Center Stage fixed-height slot displays a rapidly rolling price odometer (`$5.00` cycling smoothly) alongside a spinning 4-point `#0099FF` sparkle and status `Shielded TDX PER → Drawing MagicBlock VRF...`.
  3. Behind the scenes, the single-session ER flow executes `checkout_and_roll` on `devnet-tee.magicblock.app` (`10ms` blocks, `0` lamports), triggers **Free Ephemeral VRF** (`DEFAULT_EPHEMERAL_QUEUE`), and resolves `callback_resolve_checkout` (`#[vrf_callback]`).
- **FR-4.3 Real Measured Execution Telemetry:** The top status pill and digital receipt MUST display real measured wall-clock execution latency (e.g., `412ms • Intel TDX PER`), with stage breakdown (`Private Pay (PER)`, `Ephemeral VRF Roll`, `State Sync`, `L1 Proof Commit`) available on hover/click or inside the Proof drawer. Fabricated or static timings are strictly forbidden.

### FR-5: All 3 VRF Outcome Branches — Exact Asset Flows, UI Copy & Receipt Line Items (`client.md` Stages 4 & 5)
Immediately upon confirmed VRF callback on the ER, the Center Stage surface smoothly morphs to the branch's Genie Studio pastel wash and reveals the exact outcome below (illustrated for Iced Latte `$5.00`; amounts scale dynamically for Matcha `$6.00` and Croissant `$4.00`):

| VRF Branch (On-Chain Roll) | Exact Money & Asset Flow (Behind the Scenes) | Exact Checkout Stage Reveal & Copy | Exact Thermal Digital Receipt Line Items |
| --- | --- | --- | --- |
| **Branch A: 100% Free Instant Rebate** *(VRF `0..=34`, 35%)* | Buyer's `$5.00` escrow is atomically refunded (**buyer net paid = `$0.00`**, USDC balance untouched). **Merchant Reward Pool** pays **`$5.00`** (`item_price`) covering 100% of the coffee sale value (platform commission routed to `platformFeeAccount`; merchant receives full coffee settlement without taking any promo loss). | Surface morphs to **Mint `#D3F6E3`** + emerald glow ring.<br>Badge: `✦ INSTANT REBATE WON`<br>Odometer snaps: ~~`$5.00`~~ → **`$0.00`**<br>Headline: **`100% FREE — COVERED BY MERCHANT POOL!`**<br>Sub-copy: `Merchant paid $5.00 in full • Your balance stayed untouched` | `Iced Latte (1x)` …… `$5.00`<br>`Instant Rebate (Pool)` …… **`-$5.00`**<br>**`TOTAL PAID`** …… **`$0.00`**<br>Badge: `Shielded • Intel TDX PER` + latency + scannable QR + `Verify VRF on Explorer ↗` |
| **Branch B: Fractional Stock Bonus (`NVDAx` / `NETx`)** *(VRF `35..=69`, 35%; 50/50 ticker split)* | Buyer pays **`$5.00`** privately inside Intel TDX PER (4% promo `$0.20` → Merchant Reward Pool; platform fee → `platformFeeAccount`; net coffee revenue → Merchant). Atomically via **Magic ATA** (`0 SOL` rent, no prior token account needed), Stock Reward Vault delivers **`$0.50`** of **`NVDAx`** *(NVIDIA Corp.)* or **`NETx`** *(Cloudflare, Inc.)* to buyer's canonical ATA. | Surface morphs to **Lilac `#F1E6FF`**.<br>3D metallic foil card flips (`rotateY -180deg → 0deg`) with asset badge (`NVDAx` or `NETx`).<br>Headline: **`+$0.50 NVDAx BONUS ADDED!`** *(or **`+$0.50 NETx BONUS ADDED!`**)*<br>Sub-copy: `Coffee paid privately ($5.00) • Fractional equity (NVIDIA Corp. / Cloudflare, Inc.) auto-credited via Magic ATA` + `Magic ATA • 0 SOL Rent` pill. | `Iced Latte (1x)` …… `$5.00`<br>`Magic ATA Stock Drop` …… **`+$0.50 NVDAx`** *(or `NETx`)*<br>**`TOTAL PAID`** …… **`$5.00`**<br>Highlight line: **`REWARD: +$0.50 NVDAx — NVIDIA Corp. (via Magic ATA)`** *(or `NETx — Cloudflare, Inc.`)*<br>Badge: `Shielded • Intel TDX PER` + latency + scannable QR + `Verify VRF on Explorer ↗` |
| **Branch C: Normal Shielded Payment** *(VRF `70..=99`, 30%)* | Buyer pays **`$5.00`** privately inside Intel TDX PER (zero extra loss; buyer gets their coffee). Merchant's **4% promo budget (`$0.20`)** is credited to **Merchant Reward Pool**, platform commission is credited to **`platformFeeAccount` (Fee Vault)**, and net coffee revenue settles to Merchant. | Surface morphs to **Sky Ice `#EBF6FF`**.<br>Clean Apple Pay-style SVG checkmark draws.<br>Headline: **`Paid Privately • $5.00`**<br>Pool Pill: **`+$0.20 (4%) added to Merchant Reward Pool`** | `Iced Latte (1x)` …… `$5.00`<br>`Pool Contribution (4%)` …… `+$0.20`<br>**`TOTAL PAID`** …… **`$5.00 (Shielded Payment)`**<br>Note: `4% merchant promo funded Reward Pool`<br>Badge: `Shielded • Intel TDX PER` + latency + scannable QR + `Verify VRF on Explorer ↗` |

### FR-6: Sliding Digital Thermal Receipt, Scannable QR & `"On-Chain Proof & Stack"` Drawer (`client.md` Stage 5)
- **FR-6.1 Sliding Paper Receipt Animation:** Upon VRF resolution, a crisp white thermal receipt card (`#FFFFFF`, monospace tabular financial lines) slides smoothly downward from the Right Zone printer slot (`translateY(-104%) → 0%`). Prior to the first tap, the dock shows a clean dashed-border `"Ready to Print"` empty state.
- **FR-6.2 Non-Blocking Async L1 Proof Commitment:** To preserve `<1s` perceived latency while delivering a public, auth-free Solana Explorer link:
  1. The receipt prints immediately upon confirmed TEE VRF callback (`<1s`) with the ER transaction signature, VRF randomness hash, and a subtle `"Committing L1 proof..."` indicator.
  2. In the background (`0ms` added to tap UX), the relayer triggers `commit_receipt` (using `MagicIntentBundleBuilder` + `magic_fee_vault`) and resolves `GetCommitmentSignature`.
  3. Within ~1–2.5s, the receipt upgrades seamlessly in place to display the live Solana Devnet L1 transaction hash, **scannable SVG QR code** (`https://explorer.solana.com/tx/<baseCommitSig>?cluster=devnet`), and clickable **`Verify VRF on Explorer ↗`** link (opens in new tab; clicking the QR code also opens the link).
- **FR-6.3 Session History Mini-Strip:** Directly below the receipt printer dock, show the live session tap counter and compact history rows (item, latency, outcome pill, Explorer `↗`). Clicking any history row reloads that receipt into the thermal viewer.
- **FR-6.4 Collapsible `"On-Chain Proof & Stack"` Drawer:** Provide an unobtrusive pill in the footer/top-bar that slides open a clean proof inspector displaying live, copyable Devnet links & real-time telemetry:
  - **Deployed TapMaybe Program ID** (with Solana Explorer link)
  - **Relayer / Session Payer Wallet Address** (with Explorer link)
  - **`platformFeeAccount` (Fee Vault)** address + live cumulative protocol fees collected (`tUSDC`)
  - **Merchant Reward Pool PDA** address + live `tUSDC` reserve & `NVDAx` / `NETx` stock vault reserves
  - **Runtime Mode & Attestation Badge** (`Intel TDX PER Verified` or `ER Fast Mode` if fallback active)
  - **Measured Latency Telemetry** (`Private Pay (PER)`, `Ephemeral VRF Roll`, `State Sync`, `L1 Commit`) + Last 5 Verified Taps log.

### FR-7: 1-Second Repeat Loop (`client.md` Stage 6)
- **FR-7.1 Instant Reset Controls:** Both the Center Stage post-reveal CTA (**`Tap Again — Pay $X.00`**) and the Thermal Receipt bottom CTA (**`Order Again / Tap Again`**) reset the checkout stage cleanly in place — OR the user can click any of the 3 menu items directly to switch items and immediately tap again.
- **FR-7.2 Live State Synchronization:** On every reveal, the Virtual Card `tUSDC` balance, `NVDAx`/`NETx` portfolio badges, and Merchant Reward Pool balance MUST update automatically in real time from confirmed ER state before the next tap begins.

---

## 4. Accounting Invariants & On-Chain Solvency Guarantees

Every transaction settled by the TapMaybe Anchor program MUST strictly obey the following mathematical invariants down to the single micro-USDC base unit (`10^-6 tUSDC`):

### 4.1 Configurable Basis Points (`MerchantConfig` PDA)
- `promo_bps = 400` (**4.00%** merchant promotional allocation → Merchant Reward Pool).
- `platform_fee_bps = 100` (**1.00%** protocol commission → `platformFeeAccount` Fee Vault; configurable in `MerchantConfig`, constrained so `promo_bps + platform_fee_bps <= 2_000`).
- `stock_bonus_notional = 500_000` (**`$0.50`** notional fractional `NVDAx` or `NETx` drop per Branch B win, funded from pre-seeded Stock Reward Vaults).

### 4.2 Exact Conservation & Per-Branch Settlement Table
Let $P$ be the item price in micro-USDC (`Iced Latte = 5_000_000`, `Matcha = 6_000_000`, `Croissant = 4_000_000`), `promo = floor(P * 400 / 10_000)`, and `fee = floor(P * platform_fee_bps / 10_000)`.

| Metric | Branch A: 100% Free Rebate (`pool >= P`) | Branch B: Stock Bonus (`NVDAx` / `NETx`) | Branch C: Normal Shielded Paid |
| --- | --- | --- | --- |
| **Gross Coffee Sale Settled** | **`100%` (`$5.00` / `$6.00` / `$4.00`)** | **`100%` (`$5.00` / `$6.00` / `$4.00`)** | **`100%` (`$5.00` / `$6.00` / `$4.00`)** |
| **Buyer Net `tUSDC` Delta** | **`$0.00`** (escrow refunded 100%) | **`-P`** (`-$5.00`) | **`-P`** (`-$5.00`) |
| **Merchant Reward Pool `tUSDC` Delta** | **`-P`** (`-$5.00`) | **`+promo`** (`+$0.20` on `$5`) | **`+promo`** (`+$0.20` on `$5`) |
| **`platformFeeAccount` (Fee Vault) Delta** | **`+fee`** (`+$0.05` on `$5`) | **`+fee`** (`+$0.05` on `$5`) | **`+fee`** (`+$0.05` on `$5`) |
| **Merchant Revenue eATA Net Delta** | **`+(P - fee)`** (`+$4.95` on `$5`, 0% promo recycle) | **`+(P - promo - fee)`** (`+$4.75` on `$5`) | **`+(P - promo - fee)`** (`+$4.75` on `$5`) |
| **Stock Vault → Buyer Magic ATA** | `0` | **`+$0.50` (`NVDAx` or `NETx`)** | `0` |

> **Architectural Clarification Note (For `architect` in `PROGRAM_SPEC.md`):**
> Across **all 3 branches**, the Merchant ALWAYS settles 100% of the gross item price (the Merchant never absorbs a `$5.00` free-coffee loss on Branch A or pays out-of-pocket for Branch B's `$0.50` equity drop). On paid orders (Branches B & C), the Merchant's pre-configured 4% promo budget (`promo_bps`) funds the Reward Pool and the 1% platform commission (`platform_fee_bps`) routes to `platformFeeAccount`. On Branch A, the Reward Pool covers 100% of the `$5.00` sale price while routing `fee` to `platformFeeAccount` so EVERY completed tap logs verifiable Fee Vault Proof-of-Work activity on Devnet. If `architect` prefers crediting full `P` (`$5.00`) to Merchant on Branch A by debiting `P + fee` from Pool (with solvency threshold `pool >= P + fee`), either form satisfies strict conservation; `PROGRAM_SPEC.md` shall lock the single canonical formula before Wave 2.2.

### 4.3 Mandatory On-Chain Invariants (Tested by `qa-devops`)
1. **Strict Token Conservation (`Σ Debits === Σ Credits`):** On every checkout instruction and VRF callback, total `tUSDC` debited across Buyer and Reward Pool MUST equal total `tUSDC` credited across Merchant, Reward Pool, and `platformFeeAccount` to the exact integer base unit (`0` dust lost, `0` inflation).
2. **Merchant 100% Sale Parity:** Merchant revenue NEVER decreases on any outcome; Merchant receives full gross settlement (`P` less standard configured fee/promo splits) whether Buyer wins Branch A, Branch B, or Branch C.
3. **Non-Negative Pool & Automatic Graceful Solvency Fallback:**
   - The Reward Pool `tUSDC` balance MUST NEVER underflow or revert a checkout.
   - If VRF rolls Branch A (`0..=34`) while `reward_pool_balance < required_rebate`, the callback MUST automatically and deterministically degrade to **Branch B** (if stock vault funded) or **Branch C** (Normal Shielded Paid), recording both `raw_vrf_roll` and `effective_outcome` on `CheckoutReceipt` for audit transparency.
   - Similarly, if VRF rolls Branch B (`35..=69`) while the chosen stock vault is empty, try the alternate stock vault (`NVDAx` ↔ `NETx`); if both are depleted, degrade deterministically to **Branch C**.
4. **Single-Use VRF Callback Replay Protection:** Every `CheckoutReceipt` transitions strictly `Pending(order_nonce) -> Fulfilled`. Duplicate callbacks, unauthenticated non-scoped callers, or superseded `order_nonce` callbacks MUST fail closed on-chain.
5. **Magic ATA Positive-Balance Invariant:** `CreateMagicAta` / `EnsureMagicAtaDestination` MUST ONLY be invoked when Branch B wins and MUST be paired with a positive SPL transfer (`amount > 0`) in the same ER transaction.

---

## 5. Non-Functional Requirements (NFRs)

### 5.1 Latency & Performance
- **Felt Tap-to-Reveal UX:** `< 1,000ms` p50 target (`~350ms–700ms` measured on `devnet-tee.magicblock.app`).
- **1-Click Top-Up UX:** `< 1,000ms` (`~200ms` single ER transfer).
- **Non-Blocking L1 Proof Commit:** `0ms` added to tap-to-reveal UX; background `commit_receipt` populates the public Devnet Explorer link & QR within `1.5s–3.5s`.
- **Animation Performance:** Strictly 60fps GPU-composited properties (`transform`, `opacity`, `clip-path`, `stroke-dashoffset`); zero cumulative layout shift (`CLS = 0`) across Ready → Rolling → Reveal transitions.

### 5.2 Visual Fidelity (`100% geniestudio.app` Design System)
- Exact replication of all 7 extracted layers in `docs/01-research/DESIGN_EXTRACTION_GENIESTUDIO.md` and `docs/01-research/UX_WIREFRAME_SPEC.md`:
  - Light-mode airy `#FFFFFF` canvas with soft sky-ice wash (`#FAFDFF` → `#E1F1FF`), zero dark-slop or harsh hairline SaaS boxes.
  - Borderless `32px`-radius bento cards in Genie's pastel triad (**Sky `#CCE7FF`**, **Lilac `#F1E6FF`**, **Mint `#D3F6E3`**, **Whisper `#F9FAFB`**), `24px`-radius nested white panels & tactile 3D glossy blue Virtual Card (`linear-gradient(180deg, #479DFF, #0069E0)` + `inset 0 4px 2px #80BBFF`).
  - Typography strictly via `next/font/google`: `DM Sans` (`--font-display`, weight `500`), `Geist` (weights `500`–`600`, never heavy `700`/`800` slop), and `Geist Mono` (`tabular-nums`) for receipts, balances, and hashes.
  - Primary dark pill CTAs (`#181D27`, `radius: 32px`) featuring Genie's signature spring vertical text-roll hover micro-interaction.
- Must pass Phase 2 Exit Gate side-by-side Visual Diff audit against `docs/01-research/ref-screenshots/`.

### 5.3 Responsive Viewports & Accessibility (WCAG AA)
- **Desktop (`1440×900` & `1280×800`):** Full 3-zone bento POS workspace fits cleanly within one `100dvh` viewport without awkward vertical scrolling and with zero horizontal overflow (`overflow-x: clip`).
- **Mobile (`390×844`):** Top bar + 3-item menu row + 3D Virtual Card + `Tap Virtual Card` primary CTA ALL render above the fold; receipt slides cleanly below; every tap target meets `>= 44×44px`; zero horizontal overflow.
- **WCAG AA Contrast:** All readable text and financial numbers MUST meet `>= 4.5:1` (normal) / `>= 3.0:1` (large): `#535862` / `#6B7280` on white/whisper surfaces, `#065F46` on `#D3F6E3` Mint, `#6D28D9` for `<14px` violet text on `#F1E6FF`, `#FFFFFF` on `#0069E0` / `#181D27`.
- **Keyboard & Motion Accessibility:** Visible `#66B8FF` focus outlines (`outline: 2px solid #66B8FF; outline-offset: 3px`) on all interactive controls; complete `@media (prefers-reduced-motion: reduce)` fallback disabling continuous motion while preserving crisp instant state feedback.

### 5.4 Reliability, Security & Release Hygiene
- **Zero Console Errors:** Zero console errors, zero uncaught exceptions, zero React hydration mismatches across initial load, tap loop, top-up, wallet modal, and drawer toggle.
- **Zero Mocked Outcomes:** Every VRF outcome is genuinely produced on-chain. If Devnet RPC or the VRF oracle stalls beyond timeout, show a soft peach recovery state with a 1-click idempotent retry button (never fake a win/loss).
- **Zero Personal Info Leaks:** Zero personal names, personal handles, or personal emails anywhere in code, git metadata, `package.json`, HTML `<meta>` tags, UI copy, docs, or deployment URLs.
- **Public Deployment Discipline:** Deploy strictly under a clean branded product slug (e.g., Cloudflare Pages `tapmaybe.pages.dev` via `wrangler@4.82.2 pages deploy` or clean Vercel product URL). NEVER deploy on `*.workers.dev`.
- **No Speculative Feature Flags or Unused Env Vars:** Include only required runtime config (RPC/ER/TEE endpoints, Program ID, Mint addresses, server-side relayer/treasury credentials). Server secrets (`RELAYER_SECRET_KEY`, TEE auth tokens) MUST never appear in `NEXT_PUBLIC_*` variables, client bundles, or logs.
- **Hardware Build Safety:** On the 14GB RAM development host, `anchor build` and `pnpm build` MUST run serialized (never concurrently), and Next.js MUST configure `experimental: { cpus: 4, workerThreads: false }` and `productionBrowserSourceMaps: false`.

---

## 6. Explicit Out-of-Scope Boundaries (MVP Scope Protection)

To preserve execution velocity ahead of the **Dec 22, 2026 (10:00 UTC)** deadline, the following are explicitly **OUT OF SCOPE** for Blitz v11:
- Multi-page navigation, merchant admin dashboard, user login/email signup flows, or multi-item shopping carts.
- Mainnet-beta real-money deployment or live Jupiter/DEX stock swaps (Devnet verified `tUSDC`, `NVDAx`, and `NETx` SPL mints with seeded vaults provide deterministic, zero-failure judge demos).
- Hardware NFC reader integration (simulated tactilely via the 3D Virtual Card).
- Arbitrary user-configurable VRF odds UI (odds are contract-configured in `MerchantConfig` and transparently displayed as `35/35/30` Demo Mode).

---

## 7. Phase 2 Exit Gate — Acceptance Criteria Checklist

Phase 2 is **NOT DONE** until `qa-devops`, `designer`, and `pm` sign off every item below with live evidence:

### A. On-Chain Program, MagicBlock Integration & Devnet Proof-of-Work
- [ ] **AC-01:** Anchor program compiles cleanly (`anchor-lang = "=1.0.3"`, `ephemeral-rollups-sdk = "=0.18.2"`) and is deployed to Solana Devnet.
- [ ] **AC-02:** Verified Devnet SPL mints `tUSDC`, `NVDAx` (NVIDIA Corp.), and `NETx` (Cloudflare, Inc.) exist with Metaplex metadata; `MerchantConfig`, `RewardPool` (`>= $500 tUSDC`), Stock Vaults (`>= 500` units each), and `platformFeeAccount` Fee Vault are initialized and delegated to `devnet-tee.magicblock.app` (`MTEWGuqx...`).
- [ ] **AC-03:** `.magic_fee_vault(...)` + funded delegated fee payer PDA (`>= 0.5 SOL`) is wired and proven to survive `> 15` consecutive commits without hitting the Commit #11 (`0xA0000000`) cap.
- [ ] **AC-04:** At least 20 real Devnet checkouts have executed across all 3 addresses (`Program ID`, `Relayer Wallet`, `platformFeeAccount` Fee Vault) so `build.magicblock.app`'s Proof-of-Work scanner verifies active delegations, VRF CPIs, and private fee routing.

### B. Single-Page Judge Experience & Functional Completeness
- [ ] **AC-05:** Opening the live URL in a fresh incognito browser immediately displays **Iced Latte ($5.00)** pre-selected and the **Judge Demo Card (`$25.00 USDC`, `"Shielded Checkout Ready"`)** ready for 1-click checkout with zero wallet pop-ups.
- [ ] **AC-06:** Selecting **Iced Latte ($5.00)**, **Matcha ($6.00)**, and **Croissant ($4.00)** immediately locks each price into the checkout button and resets any active reveal cleanly.
- [ ] **AC-07:** Clicking **`+ Top Up Test USDC`** credits `+$25.00 USDC` in `<1s` without leaving the page and without triggering a checkout tap; rate-limit and max-cap guards behave cleanly.
- [ ] **AC-08:** Optional **`Connect Wallet`** connects a Devnet wallet, activates a shielded card, executes a checkout, and switches cleanly back to Demo Card mode.

### C. All 3 VRF Branches, Accounting Invariants & Verifiability
- [ ] **AC-09:** Automated & manual judge runs observe all **3 authentic on-chain VRF branches** (`100% Free Rebate`, `NVDAx`/`NETx` Stock Bonus via Magic ATA, `Normal Shielded Paid`) with exact required UI copy, animations, and thermal receipt line items.
- [ ] **AC-10:** Token conservation (`Σ Debits === Σ Credits`), 100% gross merchant settlement parity, 4% Reward Pool updates, `platformFeeAccount` fee accruals, single-use VRF replay rejection, and non-negative Pool solvency fallback all pass automated Anchor/integration tests.
- [ ] **AC-11:** Every checkout prints a sliding white thermal receipt with a **real scannable SVG QR code**, truncated VRF hash, real measured latency (`<1s` felt reveal), and a working **`Verify VRF on Explorer ↗`** link opening the verified Solana Devnet transaction.
- [ ] **AC-12:** Collapsible **`"On-Chain Proof & Stack"`** drawer displays live, accurate links and balances for Program ID, Relayer Wallet, `platformFeeAccount` Fee Vault, Merchant Reward Pool PDA, and latency breakdown.
- [ ] **AC-13:** Clicking **`Order Again / Tap Again`** or another menu item completes the 1-second repeat loop with live updated USDC, `NVDAx`/`NETx`, and Pool balances.

### D. Visual Fidelity, Accessibility, Hygiene & Build Gate
- [ ] **AC-14:** Side-by-side Visual Diff against `docs/01-research/ref-screenshots/` passes all 7 Genie Studio layers at **`1440×900`**, **`1280×800`**, and **`390×844`** with zero horizontal overflow (`overflow-x: clip`), mobile above-the-fold CTA visibility, WCAG AA contrast, and working `prefers-reduced-motion` fallback.
- [ ] **AC-15:** Cold-start E2E browser test logs **0 console errors**, **0 uncaught page errors**, and **0 hydration warnings**.
- [ ] **AC-16:** Security & hygiene audit confirms zero personal names/emails in repo/build/URLs, zero `*.workers.dev` URLs, zero leaked server keys/TEE tokens, and clean serialized production build (`pnpm build`).
