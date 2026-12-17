# TapMaybe — Single-Page Coffee POS UX Wireframe & Motion Specification

> **Design System Foundation:** 100% Genie Studio Visual Language ([DESIGN_EXTRACTION_GENIESTUDIO.md](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/01-research/DESIGN_EXTRACTION_GENIESTUDIO.md))  
> **Product Flow Source:** [client.md](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/client.md)  
> **Core UX Rule:** **Zero screen switches. Zero wallet pop-ups on Judge Demo Card. Complete checkout + verifiable VRF receipt in 1–2 clicks (<1 second).**  
> **Status:** Frozen UX & Motion Spec (Phase 1A Gate)

---

## 1. Visual Translation Map: Genie Studio → TapMaybe POS

Every single visual pattern from `geniestudio.app` maps 1:1 to a functional component in TapMaybe so the product looks and feels unmistakably like Genie Studio's own native POS app:

| Genie Studio Reference Element | Verified Style Token | TapMaybe Coffee POS Component |
| --- | --- | --- |
| Floating Pill Navbar (`.d-nav`) | `#FFFFFF`, `h: 64px`, `radius: 32px`, `shadow: 0 1px 1px #F4F5F6` | Floating Top Bar (`TapMaybe` logo left, `Devnet • Intel TDX PER` pill center, `Connect Wallet` right) |
| Sky-Ice Stage Wash (`.c-mockup__inner`) | `linear-gradient(#FFF, #FAFDFF, #E1F1FF, #F5FAFF)` | Full-viewport `100dvh` ambient POS canvas backdrop |
| Sky Blue Bento Card (`.c-features .c-create`) | `#CCE7FF`, `radius: 32px`, borderless | Center Checkout Stage (idle default; transitions to Mint `#D3F6E3` / Lilac `#F1E6FF` / Sky Ice `#EBF6FF` on VRF outcome) |
| Tactile Glossy 3D Blue Folder (`.c-folder__front`) | `linear-gradient(#479DFF, #0069E0)`, `inset 0 4px 2px #80BBFF`, `radius: 24px`, `perspective: 1000px` | **Interactive 3D Virtual Card** (`Shielded Checkout Ready`, `$25.00 USDC`, `NVDAx`/`NETx` pills, `+ Top Up Test USDC`) |
| Lilac Bento Card (`.c-features .c-collaborate`) | `#F1E6FF`, `radius: 32px`, nested `#F9F5FF` panel | **Live Merchant Reward Pool Card** (pool balance, 4% promo rate, 35/35/30 VRF odds bar) |
| Whisper Neutral Card (`.t-card` / `.c-accordion`) | `#F9FAFB`, `radius: 32px`, borderless | Left Cashier Menu container & Right Receipt Printer housing |
| Pure White Elevated Card (`.p-card__inner`) | `#FFFFFF`, `radius: 32px` / `24px`, crisp contrast | Sliding White Thermal Digital Receipt & active menu card |
| Primary Obsidian Pill Button (`.c-button`) | `#181D27`, `radius: 32px`, `Geist 600`, spring vertical text-roll hover | **`Tap Virtual Card — Pay $5.00`** & **`Order Again / Tap Again`** |
| Compact Dark / Light Pill (`.c-button--semi` / `--light`) | `radius: 16px`, `padding: 8px 16px`, `14px Geist 600` | `Connect Wallet` (top bar) & `+ Top Up Test USDC` (card corner) |
| Pastel Mini-Tiles (`.c-item`) | Soft vertical pastel gradients + `4px` translucent white rim | Coffee/Matcha/Croissant menu icons & stock ticker badges |
| 4-Point Sky Sparkle (`#0099FF`) | Pricing list bullets & prompt enhancer spin | Brand mark accent, VRF processing spinner, & receipt trust bullets |

---

## 2. Desktop Single-Viewport Architecture (`1440×900` & `1280×800`)

The entire POS fits inside **one clean viewport (`min-h-[100dvh]`)** without awkward vertical scrolling on standard `1440×900` and `1280×800` laptop/desktop displays.

### Viewport Budget Breakdown

| Band | Height (`1440×900`) | Height (`1280×800`) | Notes |
| --- | --- | --- | --- |
| Top Viewport Breathing Padding | `16px` | `12px` | Matches Genie's floating nav gap |
| Floating Pill Top Bar | `60px` | `56px` | `max-width: 1360px`, centered, `border-radius: 32px` |
| Gap (Nav → POS Grid) | `20px` | `14px` | Crisp separation |
| **3-Zone Bento POS Workspace** | `780px` (`calc(100dvh - 116px)`) | `696px` (`calc(100dvh - 102px)`) | `max-width: 1360px`, `min-height: 660px`, zero clipping |
| Bottom Breathing Padding | `20px` | `16px` | Optical balance |

### Desktop Spatial Wireframe (`1440×900`)

```text
+---------------------------------------------------------------------------------------------------+
|  [ ✦ tapmaybe ]              ( • Devnet · Intel TDX PER · 380ms )     [Demo Active] [Connect Wallet] |
+---------------------------------------------------------------------------------------------------+
                                            (20px gap)
+---------------------------+ +---------------------------------------+ +---------------------------+
| LEFT ZONE (336px / 25%)   | | CENTER ZONE (1fr / ~46%, min 520px)   | | RIGHT ZONE (368px / 28%)  |
|                           | |                                       | |                           |
| +-- Order Menu (#FFF) --+ | | +-- Checkout Stage (#CCE7FF Bento) -+ | | +-- Receipt Dock (#F9FAFB)|
| | Order Menu   [1-Tap]  | | | |                                   | | | |  [==================]   |
| |                       | | | |  Iced Latte · $5.00   [Zero Pop-up]| | | |  Digital Receipt & Proof|
| | [☕] Iced Latte  $5.00| | | |                                   | | | |                         |
| |  Selected · ✦ Ready   | | | |  +-----------------------------+  | | | | +---------------------+ |
| |                       | | | |  | [● Shielded Ready] [+TopUp] |  | | | | |  TAPMAYBE · DEVNET  | |
| | [🍵] Matcha      $6.00| | | |  |                             |  | | | | |  #TM-0042 · 13:04   | |
| |                       | | | |  |  $25.00 USDC                |  | | | | |  -----------------  | |
| | [🥐] Croissant   $4.00| | | |  |  Judge Demo Card · Devnet   |  | | | | |  Iced Latte   $5.00 | |
| +-----------------------+ | | |  |                             |  | | | | |  Rebate      -$5.00 | |
|         (16px gap)        | | |  | [NVDAx $0.50] [NETx $0.00] ✦|  | | | | |  TOTAL PAID   $0.00 | |
| +-- Reward Pool (#F1E6FF)-+ | |  +-----------------------------+  | | | | |  -----------------  | |
| | ✦ Merchant Reward Pool| | | |                                   | | | | |  [Shielded PER] 410ms | |
| |                       | | | |     +-----------------------+     | | | | |  +-----+ Verify VRF   | |
| | $124.80 USDC   [+4%]  | | | |     |  REVEAL / ODOMETER    |     | | | | |  | QR  | on Explorer↗ | |
| | Funded by 4% merchant | | | |     |  $5.00  (or Outcome)  |     | | | | |  +-----+              | |
| | promo on every tap    | | | |     +-----------------------+     | | | | |                       | |
| |                       | | | |                                   | | | | |  [ Order / Tap Again ]| |
| | [===35%===|===35%===|30]  | |     +-----------------------+     | | | | +---------------------+ |
| | ●35% Free ●35% Stock  | | | |     | ✦ Tap Virtual Card    |     | | | |   vvvvvvvvvvvvvvvvvvv   |
| | ●30% Normal · Live VRF| | | |     |      Pay $5.00        |     | | | |                         |
| +-----------------------+ | | |     +-----------------------+     | | | | Recent Taps (Live)      |
|                           | | +-----------------------------------+ | | | [Latte] FREE $0     ↗   |
+---------------------------+ +---------------------------------------+ | | [Matcha] +$0.50 NVDA ↗  |
                                                                        +---------------------------+
```

### Column Track Specification
- **`>= 1360px` (`1440×900`):** `grid-template-columns: 336px minmax(520px, 1fr) 368px; gap: 20px;`
- **`1120px – 1359px` (`1280×800`):** `grid-template-columns: 292px minmax(460px, 1fr) 332px; gap: 16px;`
- **`860px – 1119px` (Small Laptop / Tablet Landscape):** 2-column grid — Left Menu+Pool (`320px`) alongside Center Checkout (`1fr`), with Receipt & Proof cleanly spanning below (`grid-column: 1 / -1`) in a 2-col horizontal card (`Receipt left` | `Recent Taps right`).
- **`<= 859px` (Tablet Portrait & Mobile `390px`):** Single-column thumb-first vertical stack (detailed in Section 7).

---

## 3. Zone-by-Zone Component & Visual Specification

### 3.1 Top Bar (Floating Genie Pill Navigation)

Exact replication of Genie Studio's `.d-nav` capsule (`#FFFFFF`, `border-radius: 32px`, `box-shadow: var(--shadow-nav)`, `padding: 0 24px`):

1. **Left — TapMaybe Brand Mark:**
   - Rounded-square `#0A0D12` app icon (`28×28px`, `border-radius: 8px`) housing a crisp white minimalist coffee-cup silhouette fused with Genie's 4-point sparkle (`✦`).
   - Wordmark **`tapmaybe`** in `--font-display`, `20px`, `weight: 500`, `letter-spacing: -0.02em`, `#0A0D12` (echoing Genie's clean lowercase geometric logo lockup).
2. **Center — Live Network & Privacy Telemetry Pill:**
   - Capsule container: `background: #F0F8FF`, `border-radius: 9999px`, `padding: 6px 14px`, `display: inline-flex`, `gap: 8px`, `align-items: center`.
   - Status pulse dot (`8×8px` circle in `#0099FF` with soft radiating halo when PER session is active).
   - Text (`Geist 500`, `13px`, `#0069E0`): **`Devnet`** · **`Intel TDX PER`** + subtle separator + live latency readout (e.g., `Ready` before first tap, updating to `~380ms VRF` after settlement, `tabular-nums`).
3. **Right — Session Status & Optional Wallet Connection:**
   - **Demo Mode Chip** (visible when using Judge Demo Card): Soft mint capsule (`#D3F6E3`, `#065F46`, `12px Geist 600`, `padding: 6px 12px`, `border-radius: 9999px`): `● Demo Card Active`.
   - **`Connect Wallet` Button** (optional override for judges wanting Phantom/Solflare): Exact Genie `.c-button--semi` (`background: #181D27`, `color: #FFFFFF`, `border-radius: 16px`, `padding: 8px 16px`, `height: 36px`, `14px Geist 600`, vertical spring text-roll on hover). When connected, switches to light `.c-button--light` pill displaying truncated pubkey (`7xK9…4mPq`) + quick switch toggle back to Demo Card.

---

### 3.2 Left Zone — Cashier Menu & Live Merchant Pool

Stacked vertical flex column (`display: flex; flex-direction: column; gap: 16px; height: 100%;`).

#### Module A: Cashier Menu (`#FFFFFF` Card, `border-radius: 32px`, `padding: 22px`, `box-shadow: var(--shadow-nav)`)
- **Header Row:** Title `Coffee Menu` (`20px`, `--font-display`, `weight: 500`, `#0A0D12`) on left; micro-tag `1-Tap Pay` (`12px Geist 600`, `#0069E0` on `#F0F8FF`, `border-radius: 9999px`, `padding: 4px 10px`) on right.
- **3 Static Menu Cards** (`gap: 10px`):

| Item | Price | Default State | Pastel Icon Tile (`44×44px`, `radius: 14px`) | Subtitle |
| --- | --- | --- | --- | --- |
| **Iced Latte** | **`$5.00`** | **PRE-SELECTED on initial load** | Warm Peach (`#FFF2EB → #FFD1B8`, `#F26110` coffee-cup SVG) | `House espresso & cold oat milk` |
| **Matcha** | **`$6.00`** | Resting selectable | Soft Mint (`#D3F6E3 → #A8ECC7`, `#065F46` matcha-whisk SVG) | `Ceremonial Uji green tea` |
| **Croissant** | **`$4.00`** | Resting selectable | Butter Yellow (`#FFF9E0 → #FFECA3`, `#BB9915` croissant SVG) | `Flaky French butter pastry` |

- **Menu Item Surface States:**
  - *Resting:* `background: #F9FAFB`, `border-radius: 20px`, `padding: 12px 14px`, `border: 2px solid transparent`.
  - *Hover (`any-hover: hover`):* `background: #F0F8FF`, `transform: translateY(-1px)`.
  - *Selected (Default: Iced Latte):* `background: #F0F8FF`, `border: 2px solid #0099FF`, `box-shadow: 0 6px 16px -6px rgba(0, 105, 224, 0.14)`, price rendered in `#0A0D12` (`18px Geist 600 tabular-nums`) with a small sky-blue 4-point sparkle check badge (`#0099FF`).
- **Behavior Rule (Zero Friction):** Clicking any menu card immediately locks its price into the Center Checkout Stage AND, if a previous VRF reveal is currently displayed, cleanly resets the stage back to `Ready` so the judge can tap immediately.

#### Module B: Transparent Live Merchant Reward Pool (Genie Lilac Bento `#F1E6FF`, `border-radius: 32px`, `padding: 22px`, `flex: 1`)
- **Top Label Row:** 4-point violet sparkle (`#9552E0`) + `Merchant Reward Pool` (`14px Geist 600`, `#5B21B6`) + live pill `4% Promo Funded` (`#FFFFFF`, `#6D28D9`, `11px Geist 600`, `border-radius: 9999px`, `padding: 3px 9px`).
- **Live Pool Balance Readout:**
  - Big display figure: **`$124.80`** (`--font-display`, `34px`, `weight: 500`, `line-height: 1.1`, `#0A0D12`, `tabular-nums`) + `USDC` (`14px Geist 500`, `#6B7280`).
  - Micro delta toast next to balance on checkout completion: e.g. `+$0.20` (emerald/sky fade-up) on Normal/Stock taps, or `-$5.00 Paid Rebate` (mint highlight) when a user wins 100% Free!
- **Inset Transparency Panel** (Genie's nested `#F9F5FF` / `#FFFFFF` panel, `border-radius: 20px`, `padding: 14px`, `border: 2px solid rgba(255,255,255,0.85)`):
  - Copy (`13px Geist 500`, `#535862`, `line-height: 1.4`): *Every coffee funds 4% into this live Devnet pool. Win 100% instant rebate or fractional stock—zero extra cost.*
  - **Live Demo VRF Win Odds Bar** (`height: 10px`, `border-radius: 9999px`, `overflow: hidden`, `display: flex`, `gap: 3px`, `margin-top: 12px`):
    - Segment 1 (`35%` width): `#10B981` (Mint Green — **Free 100%**)
    - Segment 2 (`35%` width): `#8052FF` (Genie Violet — **NVDAx / NETx Stock**)
    - Segment 3 (`30%` width): `#479DFF` (Genie Sky — **Normal Shielded**)
  - **3-Column Odds Legend** (`12px Geist 600`, `margin-top: 10px`):
    - `● 35% Free` (`#065F46`) · `● 35% Stock` (`#6D28D9`) · `● 30% Paid` (`#0069E0`)
  - Bottom trust caption (`11px Geist 500`, `#6B7280`): `Verified on-chain via MagicBlock Free Ephemeral VRF`

---

### 3.3 Center Zone — Interactive 3D Virtual Card & Checkout Stage

This is the hero centerpiece of the single-page POS (`border-radius: 32px`, `padding: 26px 28px`, `display: flex; flex-direction: column; justify-content: space-between; align-items: center;`).
Its background color is **state-reactive** using Genie Studio's exact pastel bento palette (smooth `background-color 450ms cubic-bezier(0.16, 1, 0.3, 1)` transition):
- **Idle / Processing:** `#CCE7FF` (Genie Sky Bento)
- **Outcome A (100% Free):** `#D3F6E3` (Genie Mint Bento)
- **Outcome B (Stock Bonus):** `#F1E6FF` (Genie Lilac Bento)
- **Outcome C (Normal Shielded):** `#EBF6FF` (Genie Sky Ice)

#### Layer 1 (Top of Center Stage): Locked Order Header
- Compact pure-white capsule pill (`background: rgba(255,255,255,0.88)`, `border-radius: 9999px`, `padding: 6px 16px`, `gap: 10px`):
  - Active item name & price: `Iced Latte` · **`$5.00 USDC`** (`14px Geist 600`, `#0A0D12`)
  - Divider dot `•` + `No Wallet Pop-up` (`13px Geist 500`, `#535862`)

#### Layer 2 (Center Focal Object): Interactive 3D Virtual Card
Styled directly from Genie Studio's glossy 3D blue folder (`.c-folder__front`), sized proportionally like an iconic physical payment card (`width: 100%`, `max-width: 416px`, `aspect-ratio: 1.62 / 1`, `min-height: 236px`):
- **Surface:** `background: linear-gradient(180deg, #479DFF 11.43%, #0069E0 78.2%)`
- **Border & Bevel:** `border: 1px solid #0069E0`, `border-radius: 24px`, `box-shadow: inset 0 4px 2px 0 #80BBFF, 0 18px 32px -8px rgba(0, 105, 224, 0.28)`
- **Subtle Surface Specular:** Diagonal soft radial highlight (`rgba(255,255,255,0.22)` top-left corner) that tracks pointer coordinates slightly on hover (capped at `±6deg` `rotateX`/`rotateY` inside `perspective: 1000px`).
- **Card Interior Layout (`padding: 20px 22px`, `flex-col justify-between`):**
  - **Top Row:**
    - Left: **`Shielded Checkout Ready`** translucent pill (`background: rgba(255,255,255,0.18)`, `border: 1px solid rgba(255,255,255,0.28)`, `border-radius: 9999px`, `padding: 5px 11px`, pulsing `#A8ECC7` mint dot + `12px Geist 600 #FFFFFF`).
    - Right: **1-Click `+ Top Up Test USDC` Corner Button** (`background: #FFFFFF`, `color: #0A0D12`, `border-radius: 9999px`, `padding: 6px 12px`, `font-size: 12px`, `font-weight: 600`, `box-shadow: 0 2px 8px rgba(0, 42, 102, 0.16)`, hover scale `1.03`, active `0.96`).
      - Clicking refills `+$25.00 USDC` on Devnet in `<1s`, displays crisp inline confirmation `+ $25.00 Added` for `1.5s`, and **never interrupts or leaves the POS page**! (Note: stopping click propagation `e.stopPropagation()` so tapping `+ Top Up` never accidentally triggers checkout.)
      - If balance drops below selected item price (e.g. `< $5.00`), this corner button pulses softly with a warm `#FFF2BE` halo and primary CTA reads `Top Up Test USDC to Continue`.
  - **Middle Row (Primary Balance):**
    - Eyebrow: `AVAILABLE BALANCE · DEVNET SESSION` (`11px Geist 500`, `letter-spacing: 0.06em`, `color: #CCE7FF`)
    - Amount: **`$25.00`** `USDC` (`--font-display`, `38px`, `weight: 500`, `line-height: 1.05`, `#FFFFFF`, `tabular-nums` — animates smoothly with counter roll on spend/top-up!).
  - **Bottom Row (Live Tokenized Stock Portfolio & NFC Emblem):**
    - Left: Live equity holding pills (`display: flex; gap: 8px; flex-wrap: wrap`):
      - `NVDAx` pill (`background: rgba(10, 13, 18, 0.24)`, `border: 1px solid rgba(255,255,255,0.20)`, `border-radius: 9999px`, `padding: 5px 10px`, crisp green/white `NVDAx` chip + `$0.00` value in `12px Geist Mono 600 #FFFFFF`; flashes with lilac glow when incremented by `+$0.50`!).
      - `NETx` pill (same styling, crisp orange/white `NETx` chip + `$0.00`).
    - Right: Contactless NFC wave icon + Genie 4-point sparkle (`28px`, `#FFFFFF` at `0.9` opacity).

#### Layer 3 (Dynamic Stage Below Card): Odometer & All 3 VRF Surprise Reveal States

Dedicated fixed-height slot (`width: 100%`, `max-width: 440px`, `min-height: 164px`, `display: flex; flex-direction: column; align-items: center; justify-content: center;`) so transitioning between Ready → Rolling → Reveal causes **zero vertical layout jump**!

| State | Visual Composition | Exact Copy & Elements |
| --- | --- | --- |
| **State 0: Ready (Default)** | Crisp quiet price summary + Primary Obsidian Pill CTA | Sub-line: `Private Payment + Instant On-Chain VRF Draw` (`13px Geist 500`, `#2D4A68`)<br>**Primary CTA (`.c-button`):** **`✦ Tap Virtual Card — Pay $5.00`** (`width: 100%`, `height: 54px`, `#181D27`, `border-radius: 32px`, `--shadow-btn-primary`, `16px Geist 600`, Genie spring vertical text-roll on hover). *(Clicking the 3D card itself ALSO triggers checkout!)* |
| **State 1: Tapping & Rolling (`<1000ms`)** | Pure white elevated status pill (`radius: 24px`, `padding: 18px 24px`, `--shadow-float-blue`) | **Rolling Price Odometer** (`32px --font-display tabular-nums`, digits rolling swiftly through `$5.00 → $0.00 → +NVDAx → $5.00`) + spinning 4-point `#0099FF` sparkle (`1.8s spin`) + micro-status `Shielded TDX PER → Drawing MagicBlock VRF...` |
| **State 2A: 100% FREE REBATE (`35%`)** | Pure white card (`radius: 24px`, `padding: 18px 22px`, glowing emerald ring `0 0 0 4px rgba(16, 185, 129, 0.22), var(--shadow-float-blue)`) | Top badge (`#D3F6E3`, `#065F46`, `12px Geist 600`): `✦ INSTANT REBATE WON`<br>Animated strike/drop: ~~`$5.00`~~ → **`$0.00`** (`32px`, `#065F46`, `tabular-nums`)<br>Headline (`15px Geist 600`, `#0A0D12`): **`100% FREE — COVERED BY MERCHANT POOL!`**<br>Sub-copy (`12px Geist 500`, `#535862`): `Merchant paid $5.00 in full • Your balance stayed untouched` |
| **State 2B: BONUS STOCK (`35%`)** | **Metallic 3D Flipping Stock Card** (`rotateY` flip reveal, `--grad-card-stock-foil`, `radius: 20px`, `padding: 16px 20px`, diagonal metallic sheen sweep + `1px solid rgba(187, 128, 255, 0.45)`) | Left: Rotating rounded-12px metallic badge (`NVDAx` or `NETx` logo + `RWD` sparkle)<br>Right:<br>- Headline (`16px Geist 600`, `#FFFFFF`): **`+$0.50 NVDAx BONUS ADDED!`** *(or `NETx`)*<br>- Sub-copy (`12px Geist 500`, `#E4CCFF`): `Coffee paid privately ($5.00) • Fractional equity auto-credited via Magic ATA` |
| **State 2C: NORMAL SHIELDED PAID (`30%`)** | Crisp pure white Apple Pay-style confirmation card (`radius: 24px`, `padding: 18px 22px`, `--shadow-float-blue`) | Animated SVG Checkmark Circle (`40×40px`, `#EBF6FF` fill, `#0069E0` smooth stroke-draw checkmark)<br>Headline (`17px Geist 600`, `#0A0D12`): **`Paid Privately • $5.00`**<br>Pool Pill (`#F1E6FF`, `#6D28D9`, `12px Geist 600`, `radius: 9999px`): `+$0.20 (4%) added to Merchant Reward Pool` |

- **Post-Reveal Primary Action (Bottom of Center Stage in States 2A / 2B / 2C):**
  - Clean obsidian pill **`✦ Tap Again — Pay $5.00`** (`height: 46px`, `width: 100%`, `max-width: 340px`, `#181D27`, `radius: 32px`) so the judge can tap repeatedly in 1-second loops without moving their mouse!

---

### 3.4 Right Zone — Sliding Thermal Digital Receipt & On-Chain Proof

Housed inside Genie's borderless whisper off-white container (`background: #F9FAFB`, `border-radius: 32px`, `padding: 20px`, `display: flex; flex-direction: column; gap: 14px;`).

#### Part 1: Virtual Thermal Printer Slot & Sliding Paper Receipt
- **Printer Slot Header:**
  - Title row: `Digital Receipt` (`16px --font-display 500`, `#0A0D12`) + status pill (`Idle` gray OR `Verified On-Chain` mint `#D3F6E3` / `#065F46`).
  - Physical-metaphor paper feed slot: `width: 100%`, `height: 10px`, `border-radius: 9999px`, `background: #E8EAEC`, `box-shadow: inset 0 2px 4px rgba(10, 13, 18, 0.16)` with overflow clip mask below it (`overflow: hidden; padding: 0 6px 12px;`) so the pure-white paper receipt literally **slides out downward from inside the slot**!
- **Pre-Tap Empty State (Initial Load):**
  - Soft dashed-border crisp card (`#FFFFFF`, `border: 1.5px dashed #CED1D4`, `border-radius: 20px`, `padding: 28px 20px`, centered):
  - Subtle 4-point `#0099FF` sparkle icon + `Ready to Print` (`15px Geist 600`, `#0A0D12`) + `Tap the virtual card to receive a shielded payment receipt with scannable VRF QR proof.` (`13px Geist 500`, `#6B7280`).
- **Active Sliding Crisp White Receipt Sheet** (`#FFFFFF`, `border-radius: 6px 6px 18px 18px`, `padding: 18px 18px 16px`, `box-shadow: var(--shadow-receipt)`, subtle micro-serrated/perforated thermal top accent):
  1. **Receipt Meta Header (`Geist Mono`, `11px`, `#6B7280`):**
     - Left: `TAPMAYBE COFFEE POS` · Right: `DEVNET #TM-0042`
  2. **Hairline Dashed Divider:** `1px dashed #E8EAEC` (`margin: 10px 0`)
  3. **Financial Line Items (`Geist Mono`, `13px`, `tabular-nums`):**
     - Row 1: `Iced Latte (1x)` ……………… `$5.00` (`#0A0D12`)
     - Row 2 (Branch-Dependent):
       - **Branch A:** `Instant Rebate (Pool)` …… **`-$5.00`** (`#065F46`)
       - **Branch B:** `Magic ATA Stock Drop` …… **`+$0.50 NVDAx`** (`#6D28D9`)
       - **Branch C:** `Pool Contribution (4%)` …… `+$0.20` (`#0069E0`)
     - Bold Total Row (`15px Geist 600`, `#0A0D12`, top solid `1px #EEF0F1`, `padding-top: 8px`):
       - **Branch A:** `TOTAL PAID` …… **`$0.00`** *(highlighted mint pill)*
       - **Branch B:** `TOTAL PAID` …… **`$5.00`** + badge `REWARD: +NVDAx (via Magic ATA)`
       - **Branch C:** `TOTAL PAID` …… **`$5.00`** `(Shielded Payment)`
  4. **Privacy & Latency Badges Row (`display: flex; gap: 6px; flex-wrap: wrap; margin: 12px 0`):**
     - `Shielded • Intel TDX PER` (`#F0F8FF`, `#0069E0`, `11px Geist 600`, `radius: 9999px`, `padding: 4px 10px`)
     - `VRF 412ms` (`#F6F7F8`, `#535862`, `11px Geist Mono 600`, `radius: 9999px`, `padding: 4px 10px`)
  5. **Real Scannable QR Code + On-Chain Explorer Proof Row (`display: flex; align-items: center; gap: 14px; background: #F9FAFB; border-radius: 16px; padding: 10px 12px;`):**
     - **Left:** **Real scannable SVG QR Code** (`78×78px`, rendered via deterministic QR library e.g. `qrcode.react` with high contrast `#0A0D12` modules on `#FFFFFF` quiet-zone padding `6px`, `border-radius: 10px`, `border: 1px solid #EEF0F1`) encoding the live Solana Explorer Devnet transaction URL (`https://explorer.solana.com/tx/<sig>?cluster=devnet`). Clicking the QR code also opens the Explorer link!
     - **Right:**
       - Label: `On-Chain VRF Proof` (`12px Geist 600`, `#0A0D12`)
       - Truncated TX hash (`11px Geist Mono`, `#6B7280`, e.g. `4xP9...k8Qm`) with 1-click copy icon
       - **`Verify VRF on Explorer ↗`** link (`13px Geist 600`, `#0069E0`, Genie animated scaleX underline on hover, `target="_blank" rel="noopener noreferrer"`).
  6. **1-Second Loop CTA (`margin-top: 12px`):**
     - Full-width compact Genie button **`Order Again / Tap Again`** (`height: 40px`, `#181D27`, `#FFFFFF`, `border-radius: 32px`, `14px Geist 600`).

#### Part 2: Recent Transactions Mini-Strip (Bottom of Right Zone)
- Label: `Session History` (`12px Geist 600`, `#6B7280`) + tap counter (`3 taps`).
- Up to 3 visible compact rows (scrollable if >3, `gap: 8px`):
  - Each row: `background: #FFFFFF`, `border-radius: 16px`, `padding: 9px 12px`, `display: flex; align-items: center; justify-content: space-between;`.
  - Left: Item name (`13px Geist 600`, `#0A0D12`) + latency (`390ms`, `11px Geist Mono`, `#6B7280`).
  - Right: Outcome pill (`FREE $0` Mint / `+$0.50 NVDAx` Lilac / `PAID $5` Sky) + clickable mini external Explorer link (`↗`). Clicking any past row also loads that receipt back into the thermal viewer!

---

## 4. Complete User State Machine (Zero Dead-Ends)

```text
[IDLE / READY]  (Iced Latte $5.00 pre-selected · Demo Card $25.00 USDC active)
   │
   ├── Click Menu Item (Latte / Matcha / Croissant) ──► Updates locked price ($5 / $6 / $4)
   ├── Click [+ Top Up Test USDC]                   ──► +$25.00 USDC in <1s (stays IDLE)
   ├── Click [Connect Wallet]                       ──► Connects Phantom/Solflare (or switch back to Demo)
   │
   └── Click [Tap Virtual Card] (card OR button)
          │
          ▼
   [PROCESSING (< 1000ms)]  (Card bounce · Odometer rolling · PER + Free Ephemeral VRF live call)
          │
          ├──► [OUTCOME A: 100% FREE REBATE]  (Mint wash · $5→$0 glow · Pool -$5 · Balance unchanged)
          ├──► [OUTCOME B: BONUS STOCK]       (Lilac wash · 3D NVDAx/NETx card flip · Portfolio +$0.50)
          ├──► [OUTCOME C: NORMAL SHIELDED]   (Sky Ice wash · Apple Pay check · Pool +4%)
          └──► [ERROR FALLBACK (if RPC fails)] (Soft peach card · clear Retry 1-click pill · zero freeze)
                    │
                    ▼
          [RECEIPT SLIDES OUT]  (White thermal paper · Scannable QR · Verify Explorer ↗)
                    │
                    └── Click [Tap Again] / [Order Again] / Any Menu Item ──► [IDLE / READY] (<1s loop)
```

---

## 5. Responsive Mobile Architecture (`390×844`)

Adapts Genie Studio's exact mobile collapse rules (`<= 768px` / `<= 425px`):

```text
+-----------------------------------+
| [✦ tapmaybe]  (• PER)  [Connect]  |  <- Floating pill nav (56px, radius 32px)
+-----------------------------------+
| [☕ Latte $5*] [🍵 Matcha $6] [🥐 $4] |  <- Compact 3-col menu selector (min-h 64px)
+-----------------------------------+
| +-------------------------------+ |
| |  CENTER CHECKOUT (#CCE7FF)    | |
| |  +-------------------------+  | |
| |  | [● Ready]   [+ Top Up]  |  | |  <- 3D Virtual Card (full width, radius 24px)
| |  | $25.00 USDC             |  | |
| |  | [NVDAx $0] [NETx $0]  ✦ |  | |
| |  +-------------------------+  | |
| |                               | |
| |  [ Odometer / Reveal Slot ]   | |
| |                               | |
| |  [ ✦ Tap Virtual Card — $5 ]  | |  <- 52px tall thumb-reachable CTA!
| +-------------------------------+ |
+-----------------------------------+
| [===== Digital Receipt Slot ====] |  <- Slides out smoothly right below CTA on tap
| |   White Thermal Receipt + QR  | |
| |   [ Verify VRF on Explorer ↗] | |
| +-------------------------------+ |
+-----------------------------------+
| +-------------------------------+ |
| | ✦ Merchant Pool  $124.80 USDC | |  <- Lilac Bento Pool & Win Odds card
| | [===35%===|===35%===|===30%==]| |
| +-------------------------------+ |
+-----------------------------------+
| Recent Taps (compact cards)       |
+-----------------------------------+
```

**Mobile Ergonomics Guarantees:**
- Every interactive target (`menu tiles`, `+ Top Up`, `Tap Virtual Card`, `Connect Wallet`, `Order Again`) meets **`min-height: 44px`** WCAG/Apple touch-target rules.
- At `390×844`, the **Top Bar + 3-Item Menu Row + 3D Virtual Card + `Tap Virtual Card — Pay $5.00` CTA** ALL appear **above the fold** so a mobile judge can tap immediately without scrolling!
- Zero horizontal overflow (`overflow-x: clip` on root stage).

---

## 6. Motion Choreography & Accessibility Contract

All motion stays strictly GPU-composited (`transform`, `opacity`, `clip-path`, `stroke-dashoffset`) at 60fps and uses **Genie Studio's exact easing curves** from [DESIGN_EXTRACTION_GENIESTUDIO.md](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/01-research/DESIGN_EXTRACTION_GENIESTUDIO.md).

### Sub-Second Tap-to-Reveal Timeline (`0ms → 950ms`)

| Time Window | Element | Motion Spec | Curve |
| --- | --- | --- | --- |
| **`0ms – 180ms`** | 3D Virtual Card | Physical NFC press-down: `translateY(10px) rotateX(-16deg) scale(0.96)` → spring rebound to `0` | `cubic-bezier(0.19, 1, 0.22, 1)` |
| **`0ms – 650ms`** | Contactless Ripple | 2 concentric translucent white rings (`opacity 0.5 → 0`, `scale 0.85 → 1.45`) behind card | `cubic-bezier(0.16, 1, 0.3, 1)` |
| **`80ms – 720ms`** | Price Odometer | Vertical digit drum scroll (`translateY`) cycling rapidly across `$5.00 / $0.00` while VRF resolves | Continuous ease-in-out spin → snap stop |
| **`On VRF Resolve (~400–750ms)`** | Center Stage Surface | Smooth pastel wash morph (`#CCE7FF` → `#D3F6E3` / `#F1E6FF` / `#EBF6FF`) | `450ms cubic-bezier(0.16, 1, 0.3, 1)` |
| **`+0ms – 420ms`** | **Branch A Reveal** | Odometer snaps `$5.00 → $0.00`; emerald glow ring expands; reveal card springs in (`scale 0.92 → 1`) | `--ease-spring-peek` (`linear(...)`) |
| **`+0ms – 560ms`** | **Branch B Reveal** | Metallic 3D stock card performs crisp horizontal spin-flip (`rotateY(-180deg) scale(0.86)` → `rotateY(0deg) scale(1)`) + diagonal specular foil sweep | `560ms cubic-bezier(0.16, 1, 0.3, 1)` |
| **`+0ms – 380ms`** | **Branch C Reveal** | White circle pops (`scale 0.8 → 1`) + SVG checkmark stroke draws (`stroke-dashoffset: 36 → 0`) | `380ms cubic-bezier(0.16, 1, 0.3, 1)` |
| **`+120ms – 620ms`** | **Thermal Digital Receipt** | Slides smoothly downward from printer slot (`translateY(-104%)` → `translateY(0%)`, `opacity: 0.4 → 1`) | `500ms cubic-bezier(0.16, 1, 0.3, 1)` |
| **`+200ms – 550ms`** | Balance / Pool / Portfolio | Numeric counters smoothly interpolate (`tabular-nums`); updated pill flashes subtle ring (`180ms`) | `350ms cubic-bezier(0.16, 1, 0.3, 1)` |

### Hover & Micro-Interaction Rules
- **Genie Signature Pill Button Roll:** Wrapped inside `@media (any-hover: hover)` — `.c-button__text` duplicates via `text-shadow: 0 3em 0 currentColor` and rolls upward `translateY(-3em)` over `650ms var(--ease-spring-text)`.
- **Link Underline Reveal:** *"Verify VRF on Explorer ↗"* uses `::after` `scaleX(0 → 1)` over `700ms cubic-bezier(0.19, 1, 0.22, 1)` flipping `transform-origin` from `right` to `left`.
- **Keyboard Focus Visibility:** Every interactive control uses `outline: 2px solid #66B8FF; outline-offset: 3px;` (exact Genie focus ring token).

### Mandatory `prefers-reduced-motion` Fallback

```css
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }

  /* Keep clear visual feedback via instant crisp state swaps */
  .virtual-card:active {
    transform: none !important;
    opacity: 0.94;
  }

  .receipt-paper {
    transform: none !important;
    opacity: 1 !important;
  }

  .c-button:hover .c-button__text {
    transform: none !important;
  }
}
```

---

## 7. Phase 2 Handoff Checklist (For `designer`, `fe-eng`, `qa-devops`)

- [ ] Load `Geist`, `DM_Sans` (`weight: ["400","500","600","700"]`), and `Geist_Mono` via `next/font/google` in `apps/web/src/app/layout.tsx` (zero external font hotlinking).
- [ ] Apply [tokens.css](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/01-research/DESIGN_EXTRACTION_GENIESTUDIO.md#ready-to-use-css-custom-properties-tokenscss) verbatim as the single source of truth.
- [ ] Pre-select **Iced Latte ($5.00)** and pre-activate **Judge Demo Card ($25.00 USDC)** on page load.
- [ ] Ensure `+ Top Up Test USDC` is accessible in 1 click from the top-right corner of the Virtual Card without leaving the page.
- [ ] Render a **real scannable QR code** on every printed receipt pointing to the live Solana Devnet Explorer TX URL alongside *"Verify VRF on Explorer"*.
- [ ] Verify Phase 4 Visual Diff side-by-side against [ref-screenshots/](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/01-research/ref-screenshots/) at `1440×900`, `1280×800`, and `390×844` with zero console errors and zero horizontal overflow.
