# TapMaybe — Solana Blitz v11 Hackathon Strategy Blueprint

> **Competition:** Solana Blitz v11 — *"Play the Market: Entertainment Finance"* (MagicBlock)  
> **Event Window:** December 15, 2026 (10:00 UTC / 18:00 SGT Kickoff) → December 22, 2026 (10:00 UTC Deadline)  
> **Registration & Submission Portal:** `https://luma.com/9psgd8hp` · `https://build.magicblock.app/?stage=blitz#submit`  
> **Strategic Target:** Podium Finish (1st Place `$500 USDC` + Wizardio's Choice contention) **AND** Direct Fast-Track into **MagicBlock Forge (Epoch 03)**  
> **Prepared For:** Phase 1 Convergence (`pm`, `architect`) & Phase 2 Engineering Squad (`solana-eng`, `be-eng`, `designer`, `fe-eng`, `qa-devops`)

---

## 1. Solana Blitz v11 Intelligence Brief

### 1.1 Official Event Parameters & Rules
Verified directly from MagicBlock's official Blitz v11 announcement (`luma.com/9psgd8hp`) and submission platform (`build.magicblock.app`):

| Parameter | Verified Specification |
| --- | --- |
| **Theme** | **"Play the Market: Entertainment Finance"** — *"real ownership with game mechanics on top. Users trade, collect, compete and win assets they actually own, in apps that are fun to use."* |
| **Duration** | 7-day global online sprint: **Dec 15, 2026 10:00 UTC → Dec 22, 2026 10:00 UTC** |
| **Mandatory Tech Integration** | Native integration with MagicBlock's Solana stack: **Ephemeral Rollups (ER)**, **Private Ephemeral Rollups (PER / Intel TDX)**, **MagicBlock VRF**, **Private Payments API**, **Magic ATAs**, session keys, or cranks/oracles. |
| **Deliverable Mandate** | Functional live MVP (not slideware), public GitHub repository, live web URL, Pitch & Demo video, Explorer integration proof, and on-chain addresses for automated Proof-of-Work verification. |
| **Cross-Submission Policy** | MagicBlock explicitly allows cross-submission for projects aligned with concurrent ecosystem sprints (e.g., CoinGecko's Long Tail Hackathon, Dec 1–15, winners Dec 22) provided the app fits the Entertainment Finance theme and integrates MagicBlock natively. |

### 1.2 Official Prize Tracks & Ecosystem Alignment

| Track / Award | Reward | What Wins It |
| --- | --- | --- |
| **1st Prize** | **$500 USDC** | Highest combined score across theme fit, technical depth on MagicBlock primitives, sub-second UX polish, and mainnet viability. |
| **2nd Prize** | **$250 USDC** | Strong working MVP with clear ER/PER or VRF showcase and high entertainment value. |
| **3rd Prize** | **$150 USDC** | Creative, playable on-chain loop with verified MagicBlock integration. |
| **Wizardio's Choice** | **$100 USDC** | MagicBlock's signature community/mascot award for unforgettable flair, clever twist on the theme, or joyful consumer UX (e.g., `ripStokx` in v10, `HoldOut` in v8). |
| **Sponsor Bounties Note** | *None formally listed on v11 Luma* | While no standalone xStocks/Backed corporate bounty is listed on Blitz v11's Luma page, **tokenized stocks (`xStocks`)** and **Private Payments** are explicitly spotlighted by MagicBlock's leadership (evidenced by `ripStokx` winning Wizardio's Choice in v10 and 4 Private Payments apps entering Forge Epoch 02). |
| **The Real Grand Prize: MagicBlock Forge** | Mainnet launch support, 1-on-1 engineering & mentor coaching, marketing amplification, pipeline to **Founders Camp** | Proven on-chain Proof of Work (Program + Relayer Wallet + `platformFeeAccount` Fee Vault activity), real retention loop, and credible path to mainnet volume. |

### 1.3 Judging Criteria & Automated Proof-of-Work Verification
Submissions on `build.magicblock.app` are evaluated across **three qualitative pillars** reinforced by **one automated on-chain verification gate**:

1. **Creativity & Entertainment Finance Fit**
   - Does the product embody MagicBlock CEO Andrea Fortugno's explicit thesis: **"Keep the thrill, change the asset, and build products that create value for users instead of draining them"**?
   - Does it fuse *real asset ownership* (take it away = regular game) with *genuine fun* (take it away = boring finance app)?
2. **Technical Depth & Authentic MagicBlock Stack Usage**
   - Does the app solve a problem that is genuinely broken on vanilla L1 Solana (latency, gas/ATA rent friction, public payment leakage, manipulable randomness)?
   - **CRITICAL — Automated Proof-of-Work Scanner (`build.magicblock.app`):** The submission form explicitly inspects **recent Devnet and Mainnet activity** across three submitted on-chain addresses and explicitly warns *"Ordinary transfers and swaps don't count"*:
     - **Program Address:** Tracks delegations, VRF requests, and private payments executed through our Anchor program.
     - **Wallet Address:** Tracks our relayer / fee payer / app wallet signing private payments.
     - **Fee Vault (`platformFeeAccount`):** Tracks every private payment that routes protocol fees to our `platformFeeAccount` (or its owner wallet).
3. **Solana Ecosystem Showcase & Consumer Polish**
   - Does a judge feel the "Wait—that just settled on Solana privately with provable VRF in under a second?!" moment within 10 seconds of landing on the URL?
4. **MagicBlock Forge Fast-Track Triggers (Post-Blitz Acceleration)**
   - MagicBlock's builder ladder runs `01 Blitz Hackathon (MVP)` → `02 MagicBlock Forge (Mainnet + Real Users)` → `03 Founders Camp (Funded Business)`.
   - Forge Epoch 02 accepted 12 mainnet teams concentrated in **Gacha/PvP** (`bye.fun`, `Catchem`, `Gabox`, `JanKenDeGen`), **Games**, and **Private Payments & DeFi** (`Swish`, `Loofta`, `Noirwire`, `Ninetails`).
   - TapMaybe uniquely bridges **both high-priority Forge verticals** (Entertainment Finance Gacha/Rebate + Confidential Consumer Payments) with a built-in merchant revenue model (`platformFeeAccount` commission) that directly feeds MagicBlock's automated Proof-of-Work tracker.

---

## 2. Forensic Analysis of Previous Solana Blitz Winners (v7–v10)

Analyzing verified winners from MagicBlock's official recaps reveals consistent judge preferences across 485+ Blitz submissions:

| Edition & Scale | Verified Winners / Finalists | Core Concept | MagicBlock Primitives Used | Why Judges Loved It |
| --- | --- | --- | --- | --- |
| **Blitz v10** *(Nov 2026 — 102 apps, record +57%, Entertainment Finance)* | **PNL Royale** (1st) | Trading battle royale; worst trader eliminated each round | **Private Ephemeral Rollups (PER)** (hidden trades) | Combined financial tension with confidentiality that standard L1 cannot support. |
| **Blitz v10** | **BlowUp** (2nd) | 6-player 3D arena hot-potato bomb game | **ER + MagicBlock VRF** (provably fair detonation) | Instant tactile suspense + verifiable randomness. |
| **Blitz v10** | **Mid-Rip** (3rd) | Open card packs 1 card at a time or sell unopened remainder at decaying price | **ER + VRF** | Novel game-theory twist on gacha pack mechanics. |
| **Blitz v10** | **ripStokx** (Wizardio's Choice) | Card packs where every card holds **tokenized stocks** | **ER + VRF + Tokenized Equities** | Directly executed *"keep the thrill, change the asset"* with real equities. |
| **Blitz v9** *(Oct 2026 — 55 apps)* | **Battle Cities** (1st), **GachaStock** (Finalist), **RadiantsDAO Clock In** (4th) | Real-time 3D tank combat; zero-fee stock market gacha draws | **ER (real-time ticks) + VRF** | Visceral latency proof + zero-fee rapid loop. |
| **Blitz v8** *(Global Startup Village)* | **Herd**, **Ultra Pong**, **Alerith**, **HoldOut** (Wizardio's Choice) | Sealed-answer mobile party game; 20 TPS survival Pong; sub-50ms RPG arena + VRF loot | **PER (sealed state), ER (sub-50ms), VRF** | Clear sub-50ms speed proof + mobile/consumer immediacy + repeat Blitz mastery. |
| **Blitz v7** *(Collaboration)* | **BlitzMine**, **Tenor**, **Oobe Protocol** | Real-time VRF mining; private multi-dealer FX RFQ; AI agent MCP server | **ER + VRF**, **PER (hidden quotes)**, native MagicBlock SDK | Showcased both high-velocity games and serious institutional/commercial privacy. |

### The 6 Winning Patterns Judges Reward
1. **Multi-Primitive Synergy Over Single-Feature Wrappers:** Look at v10's podium: 1st used **PER**, 2nd used **VRF**, Wizardio's Choice used **tokenized stocks**. Almost no project combines **Private Payments (Intel TDX PER) + Free Ephemeral VRF + Magic ATAs + Tokenized Equities (`NVDAx`/`NETx`)** inside a single coherent sub-second user action. TapMaybe does.
2. **Felt Sub-Second Latency, Not Claimed Latency:** Winners make speed *emotionally tangible* (rolling odometers, 20 TPS physics, instant reveals) AND expose real millisecond telemetry so judges can verify it isn't a mocked Web2 timer.
3. **Zero-Friction 10-Second Judge Onboarding:** Judges review 100+ apps in a few days. Every extra click, wallet approval popup, or faucet hunt kills scoring momentum. Apps that let a judge feel the core loop within **1 click of page load** jump to the top 5% immediately.
4. **Transparent Odds & User-Verifiable On-Chain Proofs:** MagicBlock's official Entertainment Finance manifesto explicitly quotes CEO Andrea Fortugno: *"the odds and risks in these apps should be transparent. With our VRF, users can check every outcome for themselves."*
5. **Positive-Sum / Zero-Loss Consumer Economics:** MagicBlock's blog specifically praises no-loss Entertainment Finance models (like `Moocon` no-loss lottery and `Walletor` fee-rebate draws) and highlights Solana's Request for Startups: *"apps that bring the accessibility of everyday savings apps together with the energy of social trading, so people take part in asset markets through an experience they want to return to."*
6. **Tight 60–90s Live-Click Demo Video:** Judges watch the demo video *before* opening the repo or live app. Winners spend 0 seconds on generic crypto macro slides and go straight into live sub-second execution + Solana Explorer verification.

---

## 3. Strategic Positioning for TapMaybe

### 3.1 Core Positioning Statement
> **TapMaybe turns an everyday $5 coffee tap into a shielded, zero-loss Entertainment Finance game on Solana — where every checkout clears privately in under a second via Intel TDX PER, grows a transparent Merchant Reward Pool, and triggers a provably fair Free Ephemeral VRF draw for a 100% Free Rebate or instant fractional stocks (`NVDAx` / `NETx`) delivered with zero rent via Magic ATAs.**

### 3.2 Why TapMaybe Out-Positions Blitz v10's Winners
Blitz v10 proved judges love tokenized stock packs (`ripStokx`) and private financial games (`PNL Royale`), **but** pack-rippers and trading battle royales still suffer from a classic crypto ceiling: users must actively deposit speculative capital and risk losing it.

TapMaybe elevates the narrative into **Everyday Zero-Loss Entertainment Finance**:

| Dimension | Typical Pack-Ripper / Speculative Game | **TapMaybe (Shielded Everyday EnFinance)** |
| --- | --- | --- |
| **User Downside** | Can lose stake on a bad pull or bad trade | **Zero loss.** Worst case (Branch C), the customer still gets their $5 coffee, paid privately, while the merchant's 4% promo budget boosts the pool for the next tap. |
| **Asset Quality** | Memecoins, points, or synthetic vouchers | **Real value:** Instant `$5.00` USDC 100% rebate OR fractional regulated equities (**`NVDAx`** — NVIDIA Corp., **`NETx`** — Cloudflare, Inc. via xStocks/Token-2022 semantics). *(Important: `NETx` is Cloudflare, Inc. — never mislabel it as Netflix.)* |
| **Merchant Economics** | Subsidized unsustainable yield | **100% merchant settlement guaranteed.** Merchants replace opaque 4% loyalty/card-promo budgets with a provably fair on-chain reward pool that drives repeat foot traffic. |
| **Privacy Necessity** | Optional gimmick | **Commercial prerequisite** (mirroring MagicBlock's Loofta Pay thesis): public ledgers leak daily habits, balances, and merchant revenue. Intel TDX PER shields coffee payments in <50ms without slow ZK/mixer UX. |
| **Onboarding Friction** | Requires existing wallet + SOL for ATA rent | **Zero rent & zero pop-up:** Magic ATAs drop `NVDAx`/`NETx` directly to a recipient with no pre-created stock token account, and the pre-funded Judge Demo Card lets anyone tap in 1 click. |

### 3.3 Exact Mapping to MagicBlock's Official 4-Pillar Entertainment Finance Stack
Every pillar in MagicBlock's `/blog/entertainment-finance-on-magicblock` playbook maps 1:1 to a visible feature in TapMaybe:

1. **Real-Time (`ER / Intel TDX PER` + `Magic Router`):** A coffee checkout line dies if a terminal hangs for 8–15 seconds waiting for L1 finality and wallet popups. TapMaybe executes payment + VRF draw + outcome reveal in **<1 second end-to-end** (sub-50ms enclave execution), committing clean settlement back to Solana.
2. **Fairness (`Free Ephemeral VRF`):** Every tap triggers an authentic on-chain VRF draw (`ephemeral-vrf-sdk`). Transparent demo odds (**35% 100% Free Rebate / 35% Fractional Stock Bonus / 30% Normal Shielded Pay**) are shown upfront above the pay terminal, and every digital receipt prints a **scannable QR code + `"Verify VRF on Explorer"`** link.
3. **Privacy (`Private Payments API` + `Intel TDX PER`):** Buyer balances, daily spending cadence, and checkout details execute inside hardware-secured Intel TDX enclaves—primitive-level compliant confidentiality, never a mixer—while still routing verifiable protocol fees to **`platformFeeAccount` (Fee Vault)**.
4. **Free Transactions & Zero Rent (`Gasless ER Session` + `Magic ATAs`):** Micro-purchases ($4–$6) and micro-equity drops (`+$0.50 NVDAx`) are economically dead if users pay gas or ~$0.30 SOL ATA rent per new stock ticker. Gasless ER sessions + **Magic ATAs** make fractional stock cashback instant even when a buyer's wallet has never held `NVDAx` or `NETx`.

### 3.4 Recommended Submission Metadata (`build.magicblock.app`)
- **Categories (pick 3 max):** `Payments`, `Consumer`, `Privacy` *(alternatively swap `Privacy` ↔ `DeFi` if emphasizing tokenized stocks, though `Payments + Consumer + Privacy` sharply differentiates TapMaybe from crowded trading bots while keeping Entertainment Finance front and center in the headline).*
- **Mandatory Proof-of-Work Addresses to Register:**
  1. **Program Address:** Deployed TapMaybe Devnet Anchor Program ID (with active ER delegations, VRF requests, and private payment instructions).
  2. **Wallet Address:** TapMaybe Devnet Relayer / Judge Session Payer public key.
  3. **Fee Vault:** Live `platformFeeAccount` address receiving TapMaybe protocol fees from every Private Payment call.

---

## 4. Must-Have Judge Wow-Factors for Phase 2

These six concrete product & engineering elements directly convert MagicBlock's judging rubric into unforgettable, undeniable moments during a 60-second judge review. Every item fits cleanly inside TapMaybe's **single-page POS layout** (`client.md`) and `geniestudio.app` visual system without adding clutter.

### Wow-Factor 1: Pre-Loaded Zero-Popup Judge Demo Card (`1-Click to Magic`)
- **Spec:** On initial page load, **Iced Latte ($5.00)** is pre-selected, and the 3D Virtual Card is immediately live in **"Shielded Checkout Ready"** state pre-loaded with **`$25.00 USDC`** on Devnet.
- **UX Details:**
  - Zero wallet connect wall and zero Phantom/Solflare signing popup during taps (powered by backend-managed Devnet session key / delegated demo session).
  - Compact **`+ Top Up Test USDC`** button directly on the virtual card corner for instant 1-click Devnet refill if a judge taps 10+ times.
  - Compact live **Stock Holdings Pill** on the card (`NVDAx` / `NETx` real-time accrued balance) so judges immediately watch their fractional equity portfolio grow as they buy coffee.
  - Optional **`Connect Wallet`** button in the top header for crypto-native judges who want to test with their own Devnet wallet.

### Wow-Factor 2: Real Sub-Second Execution Telemetry Badge
- **Spec:** Display a crisp, understated live latency badge on the terminal / receipt (e.g., **`340ms • Intel TDX PER`**) computed from **real measured round-trip execution timestamps** (never hardcoded fake numbers).
- **Hover / Expand Micro-Breakdown:** Clicking or hovering reveals exact stage timings: `Private Pay (PER): XXms` · `Ephemeral VRF Roll: XXms` · `State Sync: XXms`.
- **Why It Wins:** MagicBlock judges obsess over latency feel. Turning sub-second execution into a subtle, verifiable telemetry badge visually proves why ER/PER beats L1 confirmation times.

### Wow-Factor 3: Live Merchant Reward Pool Ticker & Transparent Win-Odds Strip
- **Spec:** Positioned directly above the pay action area (`client.md` Step 2), displaying:
  - **Live On-Chain Pool Balance** (seeded on Devnet ahead of judging, e.g., `$250.00 USDC`, updating in real time on every tap: `+$0.20` on Normal taps, `-$5.00` on Free Rebate wins).
  - **Transparent VRF Odds Bar:** `35% Free Rebate` · `35% Stock Drop (NVDAx/NETx)` · `30% Shielded Pay` with a subtle `Demo Odds (On-Chain VRF)` tooltip explaining production economics (e.g., merchant-configurable 4% promo budget dynamically scaling jackpot odds on mainnet).
- **Why It Wins:** Guarantees judges experience **all 3 authentic on-chain VRF outcomes within 2–4 taps** while honoring Andrea Fortugno's transparent-odds standard.

### Wow-Factor 4: Three Distinct, High-Dopamine Outcome Reveals (Single-Page, 1s Loop)
Every tap must feel tactile, musical/crisp visually, and unmistakable in under 1 second:
1. **Branch A — 100% FREE Instant Rebate:** Rapid rolling odometer animates `$5.00 → $0.00`, emerald celebration glow triggers **"100% FREE — COVERED BY MERCHANT POOL!"**, customer USDC balance stays untouched, Merchant Pool ticks down `-$5.00`, and thermal receipt prints `Instant Rebate: -$5.00` / `TOTAL PAID: $0.00`.
2. **Branch B — Fractional Equity Drop (`NVDAx` / `NETx` via Magic ATA):** 3D metallic equity card flips smoothly revealing asset badge & **`+$0.50 NVDAx BONUS ADDED!`** (or `+$0.50 NETx`), with a subtle **`Magic ATA • 0 SOL Rent`** pill; virtual card's stock portfolio increments immediately.
3. **Branch C — Normal Shielded Payment:** Crisp Apple-Pay-style emerald/minimal check: **"Paid Privately • $5.00"** accompanied by a gratifying **`+$0.20 fed Merchant Reward Pool`** micro-animation so even the non-bonus outcome communicates zero-loss value + positive-sum pool growth.
- **1-Second Reset Loop:** Single **"Tap Again"** button (or clicking any of the 3 menu items: *Iced Latte $5*, *Matcha $6*, *Croissant $4*) resets the terminal cleanly in place—zero route transitions, zero page reloads.

### Wow-Factor 5: Sliding Thermal Receipt with Real QR + `"Verify VRF on Explorer"`
- **Spec:** After every tap, a crisp white thermal receipt slides smoothly out of the right-hand slot displaying:
  - Item name, price, final amount paid, reward outcome, privacy badge (`Shielded via Intel TDX PER`), and measured latency.
  - **Real scannable QR code** encoding the Devnet Explorer URL for that exact transaction/VRF proof.
  - Direct clickable **`Verify VRF on Explorer ↗`** button opening the live Solana Devnet transaction / VRF proof account in a new tab.
  - Truncated VRF randomness hash + slot number so technical judges immediately verify authentic on-chain entropy.

### Wow-Factor 6: Collapsible `"On-Chain Proof & Stack"` Inspector Pill (For Technical Judges & Forge Reviewers)
- **Spec:** A clean, unobtrusive pill in the footer/header (preserving `geniestudio.app`'s airy minimalism) that opens a sleek slide-over drawer displaying live copyable Devnet links for:
  - Deployed **TapMaybe Program ID**
  - **`platformFeeAccount` (Fee Vault)** with live cumulative fees collected
  - **Merchant Reward Pool PDA** with live USDC reserve
  - **Relayer / Session Payer Address**
  - **Last 5 Verified Taps** (Branch, Latency ms, VRF Hash, Explorer Link)
- **Why It Wins:** Lets MagicBlock engineers verify all 3 Proof-of-Work addresses (`Program`, `Wallet`, `Fee Vault`) in 5 seconds without digging through GitHub or browser DevTools.

---

## 5. Anti-Patterns to Avoid (Hard Guardrails)

| Anti-Pattern | Why It Kills Blitz v11 / Forge Chances | TapMaybe Mandatory Safeguard |
| --- | --- | --- |
| **Wallet Connect Wall / Popup per Tap** | Kills the "sub-second coffee tap" story; judges abandon if asked to fund a Devnet wallet and approve 3 Phantom modals just to buy 1 virtual coffee. | Pre-loaded `$25.00 USDC` Judge Demo Card ready on first paint; optional Connect Wallet kept secondary. |
| **Fake Off-Chain Randomness (`Math.random()`)** | Instant disqualification or steep technical penalty; MagicBlock judges inspect VRF callbacks and Explorer proofs. | 100% genuine on-chain `Free Ephemeral VRF` callback; every receipt links to a verifiable Devnet tx/account. |
| **Bypassing `platformFeeAccount` / "Ordinary Transfers"** | `build.magicblock.app` explicitly ignores ordinary transfers/swaps when scanning submitted addresses for Proof of Work. | Route real Private Payment fees to `platformFeeAccount`, execute real ER/PER delegations, and log real VRF CPI requests under our deployed Program ID. |
| **Slow Base-Layer-Only Checkout** | Waiting 5–15s on L1 confirmation makes the app feel indistinguishable from a 2022 Solana Pay demo. | Execute inside ER/PER session with delegated state + live latency telemetry; settle/commit asynchronously or seamlessly so tap-to-reveal stays `<1s`. |
| **Stingy Mainnet Odds During Demo (e.g., 1% Win Rate)** | A judge taps 3 times, gets 3 "Normal Paid" results, never sees the Free Rebate or Stock Card Flip, and assumes the features are broken or vaporware. | Seed Devnet Reward Pool generously and lock Demo Mode VRF bounds to **35% Free / 35% Stock / 30% Normal** (clearly labeled as Demo Odds). |
| **Multi-Page Flows, Cluttered Modals, or Generic Crypto Dark-Slop** | Breaks `client.md`'s single-page 1–2 click contract and dilutes consumer Entertainment Finance appeal. | Strict single-page POS workspace following 100% of `geniestudio.app`'s 7-layer extracted design system. |
| **Ticker / Asset Factual Errors** | Confusing `NETx` (Cloudflare, Inc.) with Netflix destroys credibility with fintech/RWA judges. | Always render accurate real-world metadata: **`NVDAx` (NVIDIA Corp.)** and **`NETx` (Cloudflare, Inc.)** under xStocks tokenized equity framing. |
| **Personal Identity Leaks or `*.workers.dev` URLs** | Violates project release hygiene and looks unprofessional for public product/Forge review. | Zero personal names or personal emails in repo/metadata/docs/URLs; deploy cleanly on a branded public product slug (e.g., Cloudflare Pages `tapmaybe.pages.dev` or Vercel product slug). |
| **Unfunded Devnet Vaults on Judging Day** | If the Merchant Reward Pool or Devnet SOL relayer runs dry during Dec 22–24 judging, every tap fails live. | Pre-seed generous Devnet USDC & stock reserves, add automated balance health checks + rate-limited refill safeguards in `qa-devops`. |

---

## 6. Top 5 Winning Levers for Phase 2 Execution

To maximize both Blitz v11 podium odds and MagicBlock Forge selection, Phase 2 engineering waves must treat these **5 levers** as P0 non-negotiables:

1. **Lever 1 — Authentic Multi-Primitive Proof-of-Work Core (`solana-eng` + `architect`)**
   - Ship a real deployed Devnet Anchor program combining **Intel TDX PER / Private Payments API**, **Free Ephemeral VRF (35/35/30)**, **Magic ATA stock delivery (`NVDAx`/`NETx`)**, **4% Merchant Reward Pool accounting**, and **`platformFeeAccount` Fee Vault** routing — ensuring `build.magicblock.app`'s automated Proof-of-Work scanner lights up green on all 3 addresses.
2. **Lever 2 — Sub-Second Zero-Popup Judge Demo Engine (`be-eng` + `architect`)**
   - Deliver an instant-on `$25.00 USDC` Judge Demo Card with pre-selected *Iced Latte ($5.00)*, zero wallet popups, real measured latency telemetry (`<1s` tap-to-reveal), and a 1-click `+ Top Up Test USDC` refill so judges reach "aha!" in under 5 seconds.
3. **Lever 3 — Tactile Genie Studio POS Craft & 3-Branch Dopamine Reveals (`designer` + `fe-eng`)**
   - Replicate `geniestudio.app`'s crisp visual language on a single uncluttered page while making all 3 outcomes viscerally unforgettable: `$5.00 → $0.00` odometer rebate, 3D metallic `NVDAx`/`NETx` Magic ATA card flip, and Apple-Pay-clean shielded check with animated `+$0.20 → Pool` pulse.
4. **Lever 4 — Undeniable Verifiability on Every Receipt (`fe-eng` + `be-eng`)**
   - Pair every sliding thermal receipt with a real scannable QR code, VRF randomness hash, live `"Verify VRF on Explorer"` link, and a subtle `"On-Chain Proof & Stack"` inspector drawer showing live Program ID, Fee Vault balance, and Pool reserves.
5. **Lever 5 — Cold-Start Judge Reliability & Accounting Invariants (`qa-devops` + `pm`)**
   - Prove 100% merchant settlement, non-negative pool/vault invariants, generous Devnet vault seeding (surviving 200+ consecutive judge taps), zero console errors, and an unassisted cold-start E2E pass observing all 3 authentic VRF outcomes before Phase 3 video capture.

---

## 7. Phase 3 Preview — 75-Second Demo Video & Pitch Blueprint

When Phase 2 clears Exit Gate 2, `pitch-writer` and `demo-producer` should lock onto this high-conversion narrative arc:

| Timestamp | Visual On Screen | Core Message to Judges |
| --- | --- | --- |
| **0:00–0:10** | Open TapMaybe live URL (pre-selected *Iced Latte $5*, `$25.00` card ready). **Immediate tap #1** — no intro slides! | *"Buying a $5 coffee shouldn't leak your wallet history—and it can be the most fun way to own real stocks. Watch TapMaybe on MagicBlock."* |
| **0:10–0:32** | Rapidly execute 3 consecutive taps (<1s each) showcasing live latency telemetry (`~300–600ms`) and hitting all 3 authentic VRF outcomes (**100% Free Rebate `$5 → $0`**, **`+$0.50 NVDAx` metallic card flip via Magic ATA**, **Shielded Paid + Pool tick-up**). | Highlight zero popups, zero loss (you always get your coffee), merchant gets 100% settlement, and Magic ATAs drop real equity with zero SOL rent. |
| **0:32–0:50** | Click **`Verify VRF on Explorer`** directly from the sliding thermal receipt + open the **`On-Chain Proof`** drawer showing live Program ID, VRF callback, and `platformFeeAccount` Fee Vault. | Prove it is 100% real on-chain Devnet execution—not off-chain mocks—built on Intel TDX PER, Private Payments API, Free Ephemeral VRF, and Magic ATAs. |
| **0:50–1:10** | Crisp architecture diagram overlay (Merchant 4% Promo → Reward Pool + Fee Vault → PER + VRF + Magic ATA → Solana Settlement) + Forge Mainnet roadmap. | Echo MagicBlock's exact thesis: *"Keep the thrill, change the asset, create value instead of draining users. TapMaybe is ready for Mainnet & MagicBlock Forge."* |
| **1:10–1:15** | End card: Live URL, GitHub Repo, Devnet Program ID, *"Try it in 1 click—$25 Demo Card pre-loaded."* | Invite judges to tap immediately. |
