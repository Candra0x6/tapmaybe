# TapMaybe — Pitch Deck

> **Competition:** Solana Blitz v11 (MagicBlock) — *"Play the Market: Entertainment Finance"*  
> **Live Merchant SaaS Dashboard:** https://tapmaybe-production.up.railway.app  
> **Live Customer Storefront Pay Link:** https://tapmaybe-production.up.railway.app/s/tapmaybe-cafe  
> **Live Health & Proof-of-Work API:** https://tapmaybe-production.up.railway.app/api/health  
> **Deployed Program ID (Devnet):** `HgVKBsXiVjnfpFVcGrsEtq2diaGweK8ptg6vVTLzPYKd`

---

## Slide 1 — Cover

# TapMaybe
### Every Coffee Tap Is a Private, Zero-Loss Market Play on Solana

- **What it is:** A Stripe Payment Links–style B2B2C Merchant POS and Branded Checkout platform powered by **MagicBlock Intel TDX PER**, **Free Ephemeral VRF**, and **Zero-Rent Magic ATAs**.
- **The Experience:** Merchants accept instant private USDC payments; customers trigger a `< 1s` provably fair VRF Prize Reel to win **100% Free Rebates** or fractional **NVIDIA (`NVDAx`)** & **Cloudflare (`NETx`)** equity.
- **Live Today on Solana Devnet:** Connect Phantom / Solflare / Backpack with **`0` SOL gas** (`$25` Devnet USDC auto-seeded on 1-time activation) at `/s/tapmaybe-cafe`.

> **Visual Direction:** Split showcase — left shows the clean Merchant POS Terminal & live QR; right shows the glossy branded Customer Pay Page mid-spin on the Prize Reel locking onto `+$0.50 NVIDIA (NVDAx)`.  
> **Speaker Note (10s):** *"Buying a $5 coffee shouldn't broadcast your wallet history — and it should be the most fun way on earth to own real stocks. Meet TapMaybe, live today on Solana Devnet and MagicBlock Intel TDX PER."*

---

## Slide 2 — The Problem

### Retail Loyalty Is Boring — and Vanilla On-Chain Payments Break Checkout

| Broken Retail Loyalty (Web2) | Broken Retail Crypto (Vanilla L1) |
| --- | --- |
| Merchants burn **~4% of revenue** on card processing fees, punch cards, and unmemorable discounts. | **5–15s L1 finality & wallet popups** stall physical checkout lines immediately. |
| Customers get expiring points with zero upside or shareable thrill. | **Public ledgers leak everything** — daily spending habits, personal balances, and merchant cash flow. |
| Promotional odds and reward budgets are opaque and unverified. | **~$0.30 SOL ATA rent per token** kills `$0.50` micro-equity rewards before they start. |

> **Visual Direction:** Two-column contrast diagram showing a stalled checkout line on public L1 alongside a dusty paper coffee punch card.  
> **Speaker Note (15s):** *"Merchants already spend 4% trying to bring shoppers back, yet nobody gets excited about a 10-stamp punch card. Meanwhile, vanilla L1 crypto checkout fails at the counter: slow confirmations, signing popups, exposed balances, and ATA rent that destroys micro-rewards."*

---

## Slide 3 — The Solution

### Stripe Payment Links Meets Zero-Loss Entertainment Finance

TapMaybe turns a merchant's existing **4% promotional budget** into an on-chain, provably fair consumer reward engine:

1. **Merchant Launches in 30 Seconds (`/`):** Share a permanent branded Pay Link (`/s/[slug]`), print a Counter Stand QR, or ring up an itemized bill (`/pay/[orderId]`) on the POS Terminal.
2. **Customer Connects Wallet Once & Pays in `< 1 Second` (`/s/[slug]`):** Connect **Phantom / Solflare / Backpack** as your real on-chain identity (1-time 0-SOL-gas setup auto-seeds `$25` Devnet USDC). Every subsequent tap is 100% popup-free inside **Intel TDX PER**.
3. **Every Tap Fires a Free Ephemeral VRF Roll:** A 60fps C¹-continuous **Prize Reel Gacha** reveals one of three positive-sum outcomes — with raw VRF randomness committed straight to Solana Devnet L1.

> **Visual Direction:** 3-step horizontal flow: `Merchant QR / Pay Link` → `Sub-Second Private PER Tap` → `VRF Prize Reel + Explorer Receipt`.  
> **Speaker Note (15s):** *"We took MagicBlock's Entertainment Finance thesis — keep the thrill, change the asset, create value instead of draining users — and embedded it into everyday B2B2C commerce."*

---

## Slide 4 — The 3 Authentic VRF Outcomes (Zero-Loss Consumer Magic)

### Worst Case: You Get Your Coffee Privately. Best Case: It's Free or You Own NVIDIA & Cloudflare.

| Outcome | Visual & Audio Reveal | Customer Experience | Merchant Impact |
| --- | --- | --- | --- |
| **Branch A: 100% Free Rebate** | `$5.00 -> $0.00` odometer roll + emerald celebration chime | **Pays `$0.00`** — escrow refunded 100% on-chain | **100% gross sale covered** by the Merchant Reward Pool |
| **Branch B: Fractional Equity Drop** | Metallic stock card flip with official **NVIDIA (`NVDAx`)** or **Cloudflare (`NETx`)** brand SVG | Receives **`+$0.50` real tokenized stock** via zero-rent **Magic ATA** (`0` SOL rent), withdrawable to L1 | **`95%` net settled** + **`4%`** feeds Reward Pool |
| **Branch C: Shielded Paid** | Crisp private confirmation + animated pool tick-up | **Zero loss** — gets coffee privately while their order boosts the Reward Pool for the next tap | **`95%` net settled** + **`4%`** feeds Reward Pool |

> **Visual Direction:** Three crisp consumer cards side-by-side showing the `$0.00` Free Rebate badge, the metallic `NVDAx` / `NETx` cards, and the Shielded Paid receipt with `+$0.20 → Pool`.  
> **Speaker Note (20s):** *"Unlike speculative pack-rippers where bad pulls lose your stake, TapMaybe is strictly zero-loss. Every customer gets their coffee, merchants never lose revenue, and every surprise is backed by real USDC or fractional NVIDIA and Cloudflare shares."*

---

## Slide 5 — Full B2B2C Product Architecture (Shipped & Live)

### Real SaaS Merchant Operations + 100% Pure Consumer Checkout

**Merchant SaaS Dashboard (`/`) — 5 Persistent Sidebar Workspaces:**
- **`POS Terminal`** — Menu catalog + numeric keypad + 1-click Quick Ring + live **650ms QR payment morph celebration & sound** when paid.
- **`Pay Page & Link`** — Permanent `/s/[slug]` URL, Counter Stand QR, live preview, and branding studio (Shop Name, Tagline, Slug, Welcome Note, **4 Accent Themes** [*Ocean Blue / Matcha Emerald / Violet Studio / Obsidian Slate*], **6 Store Badge Icons**, Reward Teaser toggle).
- **`Orders`** — Real-time order ledger with receipt & Solana Explorer verification drawer.
- **`Treasury`** — Live ER + L1 revenue tracking, 1-click L1 withdrawal, and Reward Pool top-ups.
- **`Rewards & Catalog`** — Live menu editor + on-chain **`update_merchant_config`** campaign toggles (**Launch/Demo `35/35/30`** vs **Real Cafe `2/8/90`**).

**Consumer Branded Checkout (`/s/[slug]` & `/pay/[orderId]`):**
- Zero merchant buttons or admin clutter — `Pay | Wallet` tabs only.
- Mandatory **Solana Wallet Identity** (Phantom / Solflare / Backpack) — balances, `$25` faucet refills, stock holdings, and receipts are strictly bound to your connected wallet (1-time 0-SOL-gas activation unlocks popup-free PER taps).
- Sliding **Thermal Receipt** with scannable QR, `"Verify on Solana Explorer"`, collapsible **On-Chain Proof Drawer**, and real **0-SOL-gas Devnet L1 withdrawals** (`USDC`, `NVDAx`, `NETx`).

> **Visual Direction:** Dual-screen product composition showing desktop Merchant Dashboard on the left and mobile branded `/s/tapmaybe-cafe` checkout on the right.  
> **Speaker Note (20s):** *"This isn't a single-button toy. It is a full two-sided Stripe Payment Links architecture: merchants get a real POS, branding studio, treasury, and on-chain campaign controls, while shoppers see only a fast, joyful branded checkout."*

---

## Slide 6 — Why Only MagicBlock Makes This Possible

### Four MagicBlock Primitives Working in One Sub-Second Atomic Loop

1. **Intel TDX Private Ephemeral Rollups (`devnet-tee.magicblock.app`):**
   - Verified Intel TDX hardware attestation (`verifyTeeIntegrity`), `10 ms` block times, `0` lamports execution fee, and confidential eSPL token accounts by default.
   - Automatic **3-rail failover** inside one program (`tee_per` → `er_asia` → `devnet_l1`) transparently reported on every receipt.
2. **Free Ephemeral VRF (`Vrf1RNUj...` / Queue `5hBR571x...`):**
   - `0` lamports per draw; compile-time scoped `#[vrf_callback]` enforces tamper-proof randomness and monotonic `order_nonce` replay protection.
3. **Zero-Rent Magic ATAs (`eSPL ix 36` + `settle_stock_bonus`):**
   - First-time stock winners receive `NVDAx` or `NETx` in a single atomic ER transaction with **`0` SOL rent** and zero pre-created stock token accounts.
4. **Async L1 Proof Settlement (`MagicIntentBundleBuilder` + `.magic_fee_vault`):**
   - `commit_receipt` anchors `CheckoutSession` and `RewardPool` PDAs to Solana Devnet L1 right after reveal without adding a single millisecond to tap latency.

> **Visual Direction:** Clean architecture diagram highlighting the 4 MagicBlock primitives feeding into one sub-second checkout arrow.  
> **Speaker Note (20s):** *"Remove any one of these four MagicBlock primitives and the product breaks: without PER it leaks spending and stalls, without Free VRF the odds aren't provably fair or cheap, and without Magic ATAs a $0.50 stock drop costs $0.30 in SOL rent."*

---

## Slide 7 — Unit Economics & On-Chain Conservation of Funds

### Mathematically Self-Sustaining Retail Margins — Verified to `10^-6 USDC`

| Metric | Launch / Demo Preset (Live Default) | Real Cafe Preset (Mainnet Retail) |
| --- | --- | --- |
| **On-Chain VRF Odds** | `35%` Free · `35%` Stock · `30%` Standard | `2%` Free · `8%` Stock · `90%` Standard |
| **Merchant Promo Split (`promoBps`)** | `4.00%` (configurable on-chain up to `15%`) | `4.00%` |
| **Protocol Fee (`platformFeeAccount`)** | `1.00%` on every checkout | `1.00%` on every checkout |
| **Expected Pool Inflow (`$5` Avg Ticket)** | Demo pool pre-seeded `~$500 USDC` for instant judge testing | **`+$0.196 / order`** (`98% × $0.20`) |
| **Expected Reward Outflow (`$5` Avg Ticket)** | High-frequency showcase | **`-$0.140 / order`** (`2% × $5.00 + 8% × $0.50`) |
| **Net Pool Margin** | Protected by on-chain solvency guard | **`+$0.056 / order` surplus (self-funding)** |

**Strict Accounting Transparency:**
- **100% On-Chain:** USDC escrow & merchant gross settlement, `4%` Reward Pool split, `1%` `platformFeeAccount` protocol fee, Free VRF randomness & callback, `100%` Free Rebates, `NVDAx`/`NETx` Magic ATA transfers, `update_merchant_config`, Reward Pool funding, and L1 withdrawals.
- **Off-Chain UI Metadata (By Design):** Storefront branding (shop name, tagline, theme, icon, welcome note, slug) and itemized cashier ticket display labels.

> **Visual Direction:** Clean unit-economics waterfall bar showing `$5.00` order → `$4.75` Merchant (`95%`) + `$0.20` Reward Pool (`4%`) + `$0.05` Protocol Fee (`1%`), plus the `+$0.056` Real Cafe surplus callout.  
> **Speaker Note (20s):** *"Every micro-USDC is conserved on-chain, and our on-chain solvency guard guarantees vaults can never underflow. Flip one switch in Rewards & Catalog to Real Cafe mode, and a merchant's 4% promo budget permanently self-funds 2% free coffees and 8% stock drops."*

---

## Slide 8 — Live Solana Devnet Proof of Work (Not Slideware)

### Every Blitz v11 Proof-of-Work Signal Is Live & Publicly Verifiable

| Proof-of-Work Artifact | Live Verified Devnet Value |
| --- | --- |
| **Anchor Program ID (14 ix, sBPFv3)** | `HgVKBsXiVjnfpFVcGrsEtq2diaGweK8ptg6vVTLzPYKd` |
| **Relayer / Authority Wallet** | `xXWLoU5gFv1SQJ1sM6sSjhD6vW7xFXE4EwtwiMGwC5X` |
| **Protocol Fee Vault (`platformFeeAccount`)** | `eqoZrZJx8x5CQsdoboCu3rwANcqXbgh4LppjgGbcKhK` (USDC ATA `25hcBJWuGZqsocaYnKMPv5nyZ8ftJYYTwfwyG5CKh8Hi`) |
| **Primary Rail & Attestation** | Intel TDX PER (`MTEWGuqxUpYZGFJQcp8tLN7x5v9BSeoFHYWQQ3n3xzo`) — Hardware Attestation Verified |
| **Tokenized Equity Mints** | `NVDAx` (NVIDIA Corp.: `68iWANec...66MG6`) · `NETx` (Cloudflare, Inc.: `A6XjPFG8...7Kg9E`) |
| **Verified Checkout TX (PER → L1)** | `#TM-0006` (`stock_netx`, VRF Roll `#56`) — [Explorer Link](https://explorer.solana.com/tx/42nBbt3ouyfg6x8DBBPsMRnt3NsJefQ6WQdJ3A3Ec4HcZyWmy51yzUre3EpS6mzcmPN9uPubkJZgHmd4nDuYtyre?cluster=devnet) |
| **Verified Economics Update TX (L1)** | `update_merchant_config` — [Explorer Link](https://explorer.solana.com/tx/5MzZFbV1BPV4dAdAVPXQ8GyF95gpwQ7sjCvQ9uNuJqsXj7BLMshRS3JS2fhfRwDgUxDQwHctmfidx3hhfMpCHiHQ?cluster=devnet) |

> **Visual Direction:** Live terminal / Explorer proof card displaying green checkmarks on Program, Relayer Wallet, Fee Vault, TDX Attestation, and real Devnet TX hashes.  
> **Speaker Note (15s):** *"Nothing is mocked. Our 14-instruction Anchor 1.0.3 program, Intel TDX PER rail, Free Ephemeral VRF callbacks, Magic ATAs, and `platformFeeAccount` Fee Vault are live right now on Devnet and verifiable via `/api/health` and Solana Explorer."*

---

## Slide 9 — Competitive Landscape & Moat

### Owning the Uncontested Quadrant: Private + Everyday + Zero-Loss Real Assets

| Dimension | Web2 POS (Stripe / Square) | Public Crypto Pay (Solana Pay) | Speculative Gacha / Pack-Rippers | **TapMaybe** |
| --- | --- | --- | --- | --- |
| **Sub-Second Checkout** | Yes (Web2 rails) | No (L1 waits + popups) | Mixed | **Yes (`< 1s` Intel TDX PER)** |
| **Consumer Financial Privacy** | Closed proprietary silo | None (fully public ledger) | Rarely | **Yes (Hardware TDX PER)** |
| **Zero-Loss User Economics** | Boring points | No reward loop | No (can lose stake) | **Yes (Always get item + real equity/rebate upside)** |
| **Provably Fair Real-Asset Rewards** | No | No | Often memecoins / high friction | **Yes (Free VRF + Zero-Rent `NVDAx` / `NETx`)** |
| **Built-In B2B2C Merchant Revenue** | 2.9% + $0.30 fee | Low adoption | Pure user churn | **Yes (1% Protocol Fee Vault + Self-Funding 4% Pool)** |

> **Visual Direction:** Clean comparison matrix with the TapMaybe column highlighted in Ocean Blue.  
> **Speaker Note (15s):** *"Web2 POS owns speed but lacks provably fair equity rewards; Solana Pay lacks privacy and delight; pack-rippers require speculative loss. TapMaybe bridges MagicBlock's two strongest Forge verticals — Private Payments and Entertainment Finance — in one sustainable merchant loop."*

---

## Slide 10 — Roadmap & MagicBlock Forge Path to Mainnet

### Built for Mainnet Commerce & MagicBlock Forge Epoch 03

- **Phase 1 — Solana Blitz v11 (Shipped Today):**
  - Full B2B2C Merchant Dashboard + Branded Customer Pay Links (`/s/[slug]`, `/pay/[orderId]`).
  - 14-instruction Anchor `1.0.3` program on Intel TDX PER with Free VRF, Magic ATAs, 3-rail failover, on-chain campaign rules, and real Devnet L1 withdrawals.
- **Phase 2 — MagicBlock Forge (Mainnet Launch, Weeks 1–6):**
  - Integrate mainnet USDC + regulated tokenized equity liquidity (`xStocks` / Backed) with automated merchant inventory rebalancing.
  - Multi-merchant self-serve onboarding with non-custodial squad/multisig treasuries and NFC Tap-to-Pay mobile web checkout.
  - Real cafe & pop-up event pilots (Solana ecosystem conferences & independent specialty coffee shops).
- **Phase 3 — Programmable Retail Entertainment Finance (Scale):**
  - Brand-sponsored reward pools (e.g., partner brands subsidizing higher VRF odds for happy hours).
  - Embeddable Payment Links & Buy Buttons for online creators, cafes, and retail merchants worldwide.

> **Visual Direction:** 3-milestone horizontal roadmap (`Blitz v11 Shipped` → `Forge Mainnet Pilots` → `Global Retail EnFinance`).  
> **Speaker Note (15s):** *"With a built-in 1% protocol fee vault, self-funding merchant economics, and Stripe-grade Payment Links UX, TapMaybe is engineered from day one to graduate from Blitz v11 straight into MagicBlock Forge and live mainnet merchants."*

---

## Slide 11 — Try TapMaybe Live Right Now

### 30-Second Judge Challenge (0 SOL Gas Required)

1. **Open the Branded Customer Storefront:**  
   https://tapmaybe-production.up.railway.app/s/tapmaybe-cafe
2. **Connect Phantom / Solflare / Backpack** & click **`Enable 1-Tap Shielded Checkout`** once (0 SOL gas — auto-seeds `$25.00` Devnet USDC). Tap Pay twice to feel the popup-free sub-second Intel TDX PER reveal and watch the VRF Prize Reel lock in real time.
3. **Click `"Verify on Solana Explorer"`** on your thermal receipt to inspect your live VRF roll on Devnet L1, or open **`Wallet`** to withdraw your `USDC`, `NVDAx`, or `NETx` to L1 gaslessly.
4. **Open the Merchant SaaS Dashboard:**  
   https://tapmaybe-production.up.railway.app  
   Ring up a POS bill, watch the live 650ms QR celebration, customize the storefront theme, or flip campaign odds on-chain in `Rewards & Catalog`.

**Live Telemetry & Proof-of-Work:** https://tapmaybe-production.up.railway.app/api/health  
**Program Explorer:** https://explorer.solana.com/address/HgVKBsXiVjnfpFVcGrsEtq2diaGweK8ptg6vVTLzPYKd?cluster=devnet

> **Visual Direction:** Minimalist bright finish card with scannable QR codes pointing to `/s/tapmaybe-cafe` and `/`.  
> **Speaker Note (10s):** *"Don't take our word for it — open `/s/tapmaybe-cafe`, connect your wallet with zero SOL gas, tap twice, and verify your own VRF roll on Solana Explorer. Thank you!"*
