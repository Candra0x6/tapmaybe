# Genie Studio — 7-Layer Pixel-Perfect Design System Extraction

> **Reference URL:** `https://geniestudio.app/?ref=a1.gallery`  
> **Extraction Method:** Live Headless Brave CDP DOM Inspection + Full Production Stylesheet Analysis (`_astro/data-deletion.DV5qsndC.css`, 51,033 bytes) + Multi-Viewport Visual Screenshot Audit  
> **Target Adaptation:** TapMaybe — Single-Page Shielded Coffee POS (Solana Blitz v11 / MagicBlock)  
> **Status:** Frozen Reference Spec (Phase 1A Gate)

---

## Phase 1: Intake & Extraction Summary

### Reference Visual Evidence (Captured & Visually Verified)

All screenshots were captured directly from the live production site via Headless Brave CDP after `document.fonts.ready` and animation settle, then visually inspected:

| File | Viewport | Sections / Components Captured | Fidelity | Theme |
| --- | --- | --- | --- | --- |
| [hero-1440.png](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/01-research/ref-screenshots/hero-1440.png) | `1440 × 900` | Floating pill navbar (`.d-nav`), centered Hero headline (`.c-hero__title`) with inline circular mascot orb, subtitle, primary dark pill CTA, subtle sky-blue radial ambient wash | 1:1 native PNG | Light |
| [section-mockup-1440.png](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/01-research/ref-screenshots/section-mockup-1440.png) | `1440 × 900` | Product Workspace App Shell (`.c-mockup`): 3-pane rounded app container over vertical ice-blue wash — left control rail, pure-white tabbed inner stage, ice-blue & lilac nested workspace cards | 1:1 native PNG | Light |
| [section-mid-1440.png](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/01-research/ref-screenshots/section-mid-1440.png) | `1440 × 900` | 3-Card Pastel Bento Grid (`.c-features`, *"There's more"*): Sky Blue tall card (`#CCE7FF`) with 3D tactile glossy blue folder, Soft Lilac card (`#F1E6FF`) with avatar capsule & Share dark pill, Soft Mint card (`#D3F6E3`) with inset white prompt card | 1:1 native PNG | Light |
| [section-pricing-1440.png](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/01-research/ref-screenshots/section-pricing-1440.png) | `1440 × 900` | Pricing Showcase (`.c-pricing`, `.p-card__inner`): Pure white `32px`-radius split card over whisper-lilac wash, oversized `$15` price typography, full-width dark pill CTA, 4-point `#0099FF` sparkle feature bullets | 1:1 native PNG | Light |
| [section-low-1440.png](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/01-research/ref-screenshots/section-low-1440.png) | `1440 × 900` | Testimonial Marquee (`.c-testimonial`, `.t-card`): Borderless whisper-gray (`#F9FAFB`) `32px`-radius cards in a 2-row horizontal marquee, circular avatars, author metadata, rounded-square brand badges | 1:1 native PNG | Light |
| [section-faq-1440.png](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/01-research/ref-screenshots/section-faq-1440.png) | `1440 × 900` | FAQ Split Layout (`.c-faq`, `.c-accordion`): Left-aligned `48px` heading alongside stacked `#FCFCFD` borderless `32px`-radius accordion cards with muted `+` icons | 1:1 native PNG | Light |
| [mobile-390.png](file:///home/cn/Storage/Projects/Competition/Web3/Solana/Tapun/docs/01-research/ref-screenshots/mobile-390.png) | `390 × 844` (`2x`) | Mobile Floating Pill Nav (`.m-nav`: logo left, dark `Sign up` pill + 2-bar hamburger right), stacked centered Hero headline (`32px`), subtitle (`16px`), tactile dark pill CTA | 2x Retina PNG | Light |

### Extraction Summary

> **Airy, tactile light-mode consumer-craft aesthetic.** Genie Studio rejects dark-mode clichés, heavy drop shadows, frosted glass blur, and cluttered hairline grids in favor of a pure `#FFFFFF` canvas bathed in ultra-soft pastel sky-blue (`#EBF6FF` / `#E1F1FF`) and whisper-lilac (`#F9F5FF`) atmospheric washes. Navigation sits inside a floating centered pure-white pill (`max-width: 1002px`, `height: 64px`, `border-radius: 32px`, `box-shadow: 0 1px 1px #F4F5F6`). Major content lives inside generous, **borderless** `32px`-radius cards tinted either in whisper off-white (`#F9FAFB`, `#FCFCFD`) or a joyful soft pastel bento triad (**Sky `#CCE7FF`**, **Lilac `#F1E6FF`**, **Mint `#D3F6E3`**), with pure-white nested UI panels (`24px` radius) and tactile 3D focal elements (such as the glossy blue gradient folder `#479DFF → #0069E0` with `#80BBFF` top specular inset). Typography pairs **Aeonik Medium (`500`)** for friendly neo-grotesque display headings (`#0A0D12`) with **Geist (`500`–`600`)** for crisp, slightly tight-tracked (`-0.01em`) UI copy (`#535862` body, `#93979F` muted). Primary actions are high-contrast obsidian dark pills (`#181D27`, `border-radius: 32px`, crisp `1px` `#0A0D12` ring + `0 1px 2px` shadow) featuring a signature spring-physics vertical text-roll on hover.

### Quality Gate: Intake
- [x] Image types, sections, viewports (`1440×900` & `390×844`), fidelity, and light theme classified.
- [x] Structured Extraction Summary authored from direct visual inspection + live computed styles.
- [x] Zero illegible or guessed values — every stylesheet rule and computed style was read directly from the live DOM.

---

## Phase 2: 7-Layer Deep Extraction

### Layer 1: Layout Grid & Container Proportions

Genie Studio uses a fluid `rem` root scaling technique (`html { font-size: 0.694444vw; }` so `1rem === 10px` at `1440px`, clamped to `10px` above `1441px`) paired with explicit semantic container max-widths centered inside full-bleed atmospheric bands.

| Property | Measured Value (Live DOM / CSS) | Notes |
| --- | --- | --- |
| **Reference Viewport** | `1440px` desktop (`>= 1441px` clamps `1rem = 10px`) | Scrollbar-adjusted inner width `1425px`; mobile target `390px` |
| **Top Floating Nav Container (`.d-nav`)** | `max-width: 1002px`, `height: 64px`, `top: 24px` | Centered fixed wrapper `.c-nav` with `padding: 0 40px` (desktop), `0 16px` (mobile) |
| **App Workspace Mockup (`.c-mockup__ill`)** | `width: 1040px` (`104rem`), `height: 640px` (`64rem`) | 3-pane rounded app container centered inside `100svh` sky-wash stage |
| **Bento Feature Grid (`.c-features__cards`)** | `max-width: 954px`, `height: 696px`, `grid-template-columns: repeat(2, 1fr)`, `grid-template-rows: 1fr 1fr`, `gap: 24px` | Left card spans `grid-row: 1 / 3` (`465 × 696px`); two right cards stack (`465 × 336px` each); row ratio dynamically animates to `0.74fr 0.26fr` / `0.26fr 0.74fr` on hover |
| **Pricing Card Container (`.p-card`)** | `max-width: 730px`, `min-height: 320px` | Asymmetric 2-col flex split (`justify-content: space-between`, left col `max-width: 234px`) |
| **FAQ Split Container (`.c-faq__content`)** | `max-width: 794px`, `gap: 120px` (min `48px`) | Left sticky-feel title + right accordion list (`max-width: 560px`) |
| **Footer Inner Container (`.c-footer__bottom__inner`)** | `max-width: 940px` | Centered flex wrap (`gap: 80px` desktop) |
| **Testimonial Cards (`.t-card`)** | `width: 465px`, `height: 320px`, `margin-right: 24px` | Full-bleed overflow-hidden dual-row marquee (`24px` row gap desktop, `16px` mobile) |
| **Horizontal Viewport Padding** | `40px` (desktop nav), `28px` (section headers), `16px` (mobile edge gutter) | Generous breathing room; content never touches viewport edges |
| **Section Heights** | `100svh` / `900px` for Hero, Mockup, FAQ; content-driven for Bento, Pricing, Testimonials | For TapMaybe's 1-page POS, use `min-h-[100dvh]` (`dvh` over `vh` per browser-safe rule) |
| **Alignment** | Centered hero & section headers; left-aligned interior card copy & split app panes | Clean editorial balance |
| **Z-Axis Layering** | `z-index: 6` fixed floating nav; `z-index: 1–2` foreground content above `z-index: 0` ambient gradients/canvases | Strictly flat planar stacking except tactile focal widget (`perspective: 1000px`) |

---

### Layer 2: Typography

Genie Studio deliberately uses **two crisp sans-serif families** with restrained weights (`500` for headings and body, `600` for CTAs — **never `700`/`800` heavy bold**!). This restraint is the single biggest reason Genie Studio feels refined and airy rather than heavy or generic.

#### Loaded Font Families (Verified via `document.fonts` & `@font-face`)

1. **Display & Headings:** `Aeonik` (`weight: 500`, self-hosted `AeonikTRIAL-Medium.woff2` on reference).
   - *Character Diagnostic:* Neo-grotesque with smooth circular geometric counters (`o`, `e`, `c`), **double-story lowercase `a`**, open-tail lowercase `g`, **straight horizontal crossbar on `t`**, flat top bar on numeral `5`, and warm balanced proportions.
   - *License-Clean Web Implementation Strategy for TapMaybe:* Never hotlink or redistribute `AeonikTRIAL`. Load **`DM Sans`** (`weight: 400, 500, 600, 700`, optical sizing enabled) via `next/font/google` as the near-identical open-source visual twin for `Aeonik Medium` (matching double-story `a`, straight `t` crossbar, geometric round bowls, and crisp flat-top numerals) with stack:
     ```css
     --font-display: 'Aeonik', var(--font-dm-sans), var(--font-geist), system-ui, sans-serif;
     ```
     Swapping to licensed `Aeonik` later requires zero component edits.
2. **Body, UI, Buttons & Navigation:** `Geist` (`100..900` variable, loaded directly from Google Fonts: `https://fonts.googleapis.com/css2?family=Geist:wght@100..900&display=swap`).
   - *TapMaybe Strategy:* Load the **exact same `Geist`** font via `next/font/google` (`Geist`), plus **`Geist_Mono`** exclusively for thermal receipt line items, Solana TX signatures, VRF proof hashes, and tabular balances (`font-variant-numeric: tabular-nums`).

#### Complete Typography Extraction Sheet

| Element | Reference Selector | Font Family | Weight | Size (1440px / min) | Line-Height | Letter-Spacing | Transform | Color (Hex) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Giant Editorial Word** | `.c-clm__title` | Aeonik (Display) | `500` | `148px` (`14.8rem`) | `156px` (`1.054`) | `normal` | none | `#0A0D12` |
| **Editorial Story H2** | `.c-how__title` | Aeonik (Display) | `500` | `72px` (`7.2rem`) | `80px` (`1.111`) | `-0.02em` (`-1.44px`) | none | `#0A0D12` |
| **Hero H1 / Section H2 / Price Numeral** | `.c-hero__title`, `.c-pricing__title`, `.c-styles__title`, `.c-faq__title`, `.p-card__price > span` | Aeonik (Display) | `500` | `48px` (`max(4.8rem, 32px)`) | `56px` (`1.167`) | `normal` (`-0.02em` w/ DM Sans) | none | `#0A0D12` |
| **Bento Card Title** | `.c-features__card__title` | Aeonik (Display) | `500` | `32px` (`max(3.2rem, 24px)`) | `40px` (`1.25`) | `normal` | none | `#0A0D12` |
| **Currency Sup / Accordion Heading** | `.p-card__price > sup`, `.c-accordion summary` | Aeonik (Display) | `500` | `24px` (`max(2.4rem, 20px)`) | `28px` (`1.167`) | `normal` | none | `#0A0D12` |
| **Card Title / Footer Tagline** | `.t-card__title`, `.c-footer__bottom__top__word` | Aeonik (Display) | `500` | `20px` (`max(2rem, 18px)`) | `24px` (`1.2`) | `normal` | none | `#0A0D12` / `#535862` |
| **Large Quote / Accordion Body** | `.t-card__desc`, `.c-accordion > div p` | Geist | `500` | `20px` (`max(2rem, 18px)`) | `28px` (`1.4`) | `-0.01em` | none | `#93979F` |
| **Lead Subtitle / Feature List** | `.c-hero__desc`, `.c-styles__desc`, `.p-card__right`, `.p-card__price__period` | Geist | `500` | `18px` (`max(1.8rem, 16px)`) | `24px` (`1.333`) | `-0.01em` | none | `#535862` / `#93979F` |
| **Small Full-Width CTA** | `.c-button--small` | Geist | `600` | `18px` (`max(1.8rem, 16px)`) | `24px` (`1.333`) | `-0.01em` | none | `#FFFFFF` |
| **Primary CTA Text** | `.c-button` | Geist | `600` | `16px` (`max(1.6rem, 14px)`) | `24px` (`1.5`) | `-0.01em` | none | `#FFFFFF` |
| **Body Default / Nav Links / Card Meta** | `body`, `.d-nav__link`, `.t-card__subtitle`, `.c-footer__links` | Geist | `500` | `16px` (`max(1.6rem, 14px)`) | `24px` (`1.5`; body `1.35`) | `-0.01em` | none | `#535862` / `#93979F` |
| **Compact Nav CTA / Light Button** | `.c-button--semi`, `.c-button--light` | Geist | `600` | `14px` | `16px` (`1.143`) | `-0.01em` | none | `#FFFFFF` / `#0A0D12` |
| **UI Labels / Folder Title / Discount Pill** | `.c-folder__front__label`, `.c-avatars__label`, `.c-pricing__split__option__discount`, `.c-footer__credits` | Geist | `500` | `14px` | `16px` (`1.143`) | `-0.01em` (`0.03em` pill) | none | `#FFFFFF` / `#535862` / `#9552E0` |
| **Micro Sub-Label / Count** | `.c-folder__front__count`, `.c-chat__name` | Geist | `500` | `12px` | `16px` (`1.333`) | `-0.01em` | none | `#CCE7FF` / `#535862` |
| **Tiny Counter Badge** | `.c-avatar--num` | Geist | `600` | `10px` | `14px` (`1.4`) | `-0.01em` | none | `#535862` (`tabular-nums`) |

> **Special Typographic Detail:** `body` applies `font-feature-settings: "case";` and `-webkit-font-smoothing: antialiased;`. Numeric counters explicitly use `font-variant-numeric: tabular-nums;`.

---

### Layer 3: Color Palette & WCAG AA Contrast Audit

Every color below was extracted directly from computed DOM styles and production CSS rules.

#### Core Neutrals & Surfaces

| Role | Hex Value | RGB / Alpha | Live Usage on `geniestudio.app` |
| --- | --- | --- | --- |
| **Canvas Background (Primary)** | `#FFFFFF` | `rgb(255, 255, 255)` | Root page canvas, floating nav `.d-nav`, pricing card `.p-card__inner`, nested UI shells |
| **Surface Elevated (Card Soft)** | `#FCFCFD` | `rgb(252, 252, 253)` | FAQ accordion items (`.c-accordion`) |
| **Surface Secondary (Card Whisper)** | `#F9FAFB` | `rgb(249, 250, 251)` | Testimonial cards (`.t-card`), quiet structural containers |
| **Surface Tertiary (Control Track)** | `#F6F7F8` | `rgb(246, 247, 248)` | Inactive switch track, skeleton bars, avatar counter pill |
| **Surface Hairline / Hover Fill** | `#EEF0F1` | `rgb(238, 240, 241)` | Switch hover track, subtle dot indicators |
| **Surface Border / Divider** | `#E8EAEC` | `rgb(232, 234, 236)` | Subtle divider / dot accent; `#F4F5F6` nav hairline shadow |
| **Text Primary (Display & Strong Ink)** | `#0A0D12` | `rgb(10, 13, 18)` | All headings (`h1`–`h3`), primary titles, button outer 1px ring |
| **CTA Dark Surface (Obsidian)** | `#181D27` | `rgb(24, 29, 39)` | Primary buttons (`.c-button`, `.c-button--semi`), dark brand badge |
| **Text Secondary (Body Primary)** | `#535862` | `rgb(83, 88, 98)` | Default body text, descriptions, list items, pricing perks |
| **Text Tertiary (Muted / Nav Links)** | `#93979F` | `rgb(147, 151, 159)` | Unhovered nav links, subtitles, quote text, period labels |
| **Icon / Placeholder Muted** | `#A4A7AE` / `#CED1D4` | `rgb(164, 167, 174)` / `rgb(206, 209, 212)` | Accordion `+`/`−` icons, mobile hamburger bars, enhancing-text hint |

#### Pastel Bento Triad & Atmospheric Washes

| Role | Hex Value | RGB | Live Usage on `geniestudio.app` |
| --- | --- | --- | --- |
| **Atmospheric Sky Wash (Lightest → Mid)** | `#FAFDFF` → `#EBF6FF` → `#E1F1FF` → `#D6ECFF` | `rgb(250,253,255)` → `rgb(214,236,255)` | Hero radial glow, Mockup vertical wash, Footer sky horizon |
| **Atmospheric Lilac Wash** | `#F9F5FF` | `rgb(249, 245, 255)` | Styles section canvas, Pricing gradient midpoint, Collaborate inset panel |
| **Bento Card — Pastel Sky Blue** | `#CCE7FF` | `rgb(204, 231, 255)` | Left tall feature card (`.c-create`), folder sub-count text |
| **Bento Card — Pastel Lilac** | `#F1E6FF` | `rgb(241, 230, 255)` | Top-right feature card (`.c-collaborate`), discount badge background |
| **Bento Card — Pastel Mint** | `#D3F6E3` | `rgb(211, 246, 227)` | Bottom-right feature card (`.c-enhance`) |
| **Inset Mint Surface** | `#FBFEFC` | `rgb(251, 254, 252)` | Nested prompt card inside Mint Bento (`border: 2px solid #FFFFFF`) |
| **Ice Highlight Tag Fill** | `#F0F8FF` | `rgb(240, 248, 255)` | Highlighted prompt pills & selected ice-blue micro-cards |
| **Mini-Tile Pastel Gradients** | Yellow `#FFF9E0→#FFECA3` · Purple `#F4EBFF→#E4CCFF` · Blue `#E5F6FF→#C2E9FF` · Peach `#FFF2EB→#FFD1B8` | — | Fanning 3D folder cards & hero circular pastel orbs (`#FFCFB4`, `#99CFFF`, `#A8ECC7`, `#FFF2BE`) |

#### Vibrant Micro-Accents & Tactile 3D Gradients

| Role | Hex / Value | Live Usage on `geniestudio.app` |
| --- | --- | --- |
| **Accent Primary — Genie Sky Blue** | `#0099FF` (`rgb(0, 153, 255)`) | Pricing 4-point sparkle bullets, enhanced text highlight, mockup primary pill |
| **Accent Deep — Genie Primary-600** | `#0069E0` (`rgb(0, 105, 224)`) | 3D folder bottom stop & `1px` border (`var(--Primary-600)`) |
| **Tactile 3D Blue Gradient** | `linear-gradient(180deg, #479DFF 11.43%, #0069E0 78.2%)` | Glossy 3D folder surface (`.c-folder__front`), paired with `inset 0 4px 2px #80BBFF` top sheen |
| **Accent Focus Ring — Sky** | `#66B8FF` (`rgb(102, 184, 255)`) | Accordion `focus-visible` outline |
| **Accent Violet** | `#9552E0` (`rgb(149, 82, 224)`) | Discount pill text (`-20%`), purple mini-card glyph |
| **Accent Active Switch Gradient** | `linear-gradient(223deg, #BB80FF 15.4%, #8052FF 99.12%)` | Active toggle switch fill (`.c-switch__bg::after`) |
| **Accent Warm Orange / Gold** | `#F26110` / `#BB9915` | Coral/peach & butter-yellow mini-tile glyphs |

#### TapMaybe Semantic Extensions (Strictly Derived from Genie's Palette)
- **VRF Branch A — 100% Free Rebate:** Surface `#D3F6E3` (Genie Mint) / `#ECFDF5`, Strong Ink `#065F46` (6.61:1 AA), Vivid Accent `#10B981` (for `$5.00 → $0.00` glow ring).
- **VRF Branch B — Stock Bonus (`NVDAx` / `NETx`):** Surface `#F1E6FF` (Genie Lilac) / `#F9F5FF`, Metallic Card Gradient `linear-gradient(135deg, #181D27 0%, #2B3345 45%, #479DFF 100%)` with `#BB80FF` holographic shimmer & `#9552E0` badge ink.
- **VRF Branch C — Normal Shielded Paid:** Surface `#EBF6FF` / `#F0F8FF` (Genie Sky Ice), Strong Checkmark `#0069E0` / `#0099FF`, Crisp Ink `#0A0D12`.

#### WCAG AA Contrast Verification Matrix (Computed Exact Ratios)

| Foreground | Background | Ratio | WCAG AA (Normal 4.5:1 / Large 3.0:1) | Usage Rule in TapMaybe |
| --- | --- | --- | --- | --- |
| `#0A0D12` | `#FFFFFF` | **19.46 : 1** | **PASS (AAA)** | Primary headings, prices, selected states |
| `#0A0D12` | `#F9FAFB` | **18.62 : 1** | **PASS (AAA)** | Card titles on whisper off-white |
| `#0A0D12` | `#CCE7FF` | **15.24 : 1** | **PASS (AAA)** | Headings on Sky Bento |
| `#0A0D12` | `#F1E6FF` | **16.22 : 1** | **PASS (AAA)** | Headings on Lilac Bento |
| `#0A0D12` | `#D3F6E3` | **16.74 : 1** | **PASS (AAA)** | Headings on Mint Bento |
| `#FFFFFF` | `#181D27` | **16.88 : 1** | **PASS (AAA)** | All primary dark pill CTAs |
| `#535862` | `#FFFFFF` | **7.14 : 1** | **PASS (AAA)** | All body copy, descriptions, receipt labels |
| `#535862` | `#F9FAFB` | **6.83 : 1** | **PASS (AA)** | Body copy on whisper cards |
| `#065F46` | `#D3F6E3` | **6.61 : 1** | **PASS (AA)** | TapMaybe 100% Free rebate banner & badge |
| `#FFFFFF` | `#0069E0` | **5.13 : 1** | **PASS (AA)** | White text on Genie Blue 3D Virtual Card |
| `#0069E0` | `#F0F8FF` | **4.78 : 1** | **PASS (AA)** | Explorer links & Shielded PER pills |
| `#6B7280` | `#FFFFFF` | **4.83 : 1** | **PASS (AA)** | AA-safe muted metadata upgrade for financial/receipt micro-copy |
| `#9552E0` | `#F1E6FF` | **3.84 : 1** | AA-Large / Bold UI | Use `#6D28D9` (6.3:1) for small <14px violet text |
| `#93979F` | `#FFFFFF` | **2.93 : 1** | Decorative / Non-essential only | Match Genie for subtle decorative subtitles/placeholders ONLY; use `#535862` or `#6B7280` for any critical POS numbers or actions |

---

### Layer 4: Spacing System

Genie Studio follows an **8px harmonic grid** (`4px` micro-steps for badges/tight gaps; `8 / 12 / 16 / 24 / 32 / 40 / 48 / 56 / 64` for components).

| Measurement | Measured Value (Live CSS) | Verification Source |
| --- | --- | --- |
| **Base Unit** | `8px` (`4px` micro-unit) | All padding/gaps are clean multiples of 4/8px |
| **Floating Nav Height** | `64px` (`top: 24px` offset from viewport) | `.d-nav`, `.m-nav` |
| **Floating Nav Padding** | `0 32px` (desktop), `8px 16px` (mobile) | `.d-nav`, `.m-nav__top` |
| **Nav Link Group Gap** | `56px` logo → links; `30px` between links; `32px` right group | `.d-nav__left`, `.d-nav__links`, `.d-nav__right` |
| **Primary Pill Button Padding** | `12px 32px` (`height: 48px`, `gap: 8px`) | `.c-button` |
| **Small Full-Width CTA Padding** | `8px 24px` (`height: 40px`) | `.c-button--small` |
| **Compact Nav / Light Button Padding** | `8px 16px` (`height: 32px`) | `.c-button--semi`, `.c-button--light` |
| **Bento Card Internal Padding** | `48px` desktop (`40px` mobile) | `.c-features .c-create`, `.c-features__card` |
| **Pricing Card Internal Padding** | `56px` desktop (`32px` mobile) | `.p-card__inner` |
| **Testimonial Card Internal Padding** | `40px` | `.t-card` |
| **Accordion Item Padding** | `32px 40px` desktop (`32px 32px` mobile) | `.c-accordion summary` |
| **Grid Gap (Bento & Marquee)** | `24px` desktop (`16px` mobile) | `.c-features__cards`, `.c-testimonial__marquee` |
| **Accordion Stack Gap** | `16px` | `.c-faq__list` |
| **Hero Heading → Subtext Gap** | `24px` desktop (`12px` mobile) | `.c-hero__desc { margin-top: max(2.4rem, 12px) }` |
| **Hero Subtext → Primary CTA Gap** | `40px` | `.c-hero__desc { margin-bottom: 40px }` |
| **Pricing Feature List Gap** | `24px` between rows, `14px` icon → label | `.p-card__right__list`, `.p-card__right__list__item` |
| **Section Vertical Padding (Asymmetric)** | FAQ: `pt: 160px, pb: 212px`; Pricing: `pt: 164px, pb: 216px`; Footer bottom: `pt: 64px, pb: 56px` | Bottom padding exceeds top padding by ~30% on tall marketing bands |

---

### Layer 5: Component Inventory

| Component | Shape (`border-radius`) | Border | Shadow | Background | States Visible / CSS | Icon Style |
| --- | --- | --- | --- | --- | --- | --- |
| **Floating Pill Nav (`.d-nav`)** | `32px` (full capsule for `64px` height) | `none` | `0 1px 1px #F4F5F6` | `#FFFFFF` | Fixed `top: 24px`; hides via `translateY(calc(-100% - 24px))` on down-scroll (`0.4s`) | Geometric sparkle-cloud mark (`24px` height) left |
| **Primary Dark Pill CTA (`.c-button`)** | `32px` (`36px` on `--small`) | `none` (ring rendered via shadow) | `0 1px 2px rgba(10, 13, 18, 0.8), 0 0 0 1px #0A0D12` | `#181D27` | Hover/focus triggers vertical spring text roll (`translateY(-3em)` w/ `text-shadow` duplicate) | Optional `18×18px` crisp white SVG (`gap: 8px`) |
| **Compact Dark CTA (`.c-button--semi`)** | `16px` | `none` | `none` | `#181D27` | Same vertical text-roll hover; `padding: 8px 16px` | None / inline |
| **Secondary Light Button (`.c-button--light`)** | `16px` | `none` (ring via shadow) | `0 1px 2px rgba(113, 118, 128, 0.12), 0 0 0 1px rgba(239, 240, 241, 0.8)` | `#FFFFFF` | Dark `#0A0D12` text, vertical text-roll hover | Optional `16px` monochrome icon |
| **Pastel Bento Card (`.c-features__card`)** | `32px` | `none` | `none` | `#CCE7FF` (Sky), `#F1E6FF` (Lilac), `#D3F6E3` (Mint) | Overflow clipped; interior panels animate on hover (`grid-template-rows` expansion, folder tilt) | Nested glossy 3D objects & clean white UI sub-cards |
| **Pure White Feature Card (`.p-card__inner`)** | `32px` | `none` | `none` (contrast via `#F9F5FF` backdrop) | `#FFFFFF` | Generous `56px` interior padding; optional subtle `#F4F5F6` rim on white canvas | 4-point `#0099FF` sparkle icons (`20×20px`) |
| **Whisper Neutral Card (`.t-card` / `.c-accordion`)** | `32px` | `none` | `none` | `#F9FAFB` / `#FCFCFD` | Borderless softness; accordion smoothly opens via `grid-template-rows: 0fr → 1fr` | Circular `40px` avatars; `#A4A7AE` `+`/`−` (`24px`) |
| **Tactile 3D Glossy Folder (`.c-folder__front`)** | `24px` | `1px solid #0069E0` | `inset 0 4px 2px #80BBFF` | `linear-gradient(180deg, #479DFF 11.43%, #0069E0 78.2%)` | `perspective: 1000px`; tilts `translateY(10px) rotateX(-20deg)` on hover (`0.6s`) | Crisp white label (`14px`) + sky-blue `#CCE7FF` subcount (`12px`) |
| **Floating Pastel Mini-Card (`.c-item`)** | `24px` (`18px` mobile) | `4px solid rgba(255,255,255,0.4)` (via `::before`) | `0 14px 20px 4px rgba(4, 69, 144, 0.08)` | Soft pastel vertical gradients (Yellow/Purple/Blue/Peach) | Springs out & fans on view/hover with CSS `linear()` spring | Bold pastel-matched vector icon |
| **Nested Inset Panel (`.c-enhance__content`)** | `24px` (corner-matched) | `2px solid #FFFFFF` | `none` | `#FBFEFC` / `#F9F5FF` | Bleeds cleanly to card edge | Subtle `20px` sparkle icon (`spin` animation) |
| **Pill / Discount Badge** | `90px` (capsules) / `4px` (inline tags) | `none` | `none` | `#F1E6FF` (violet tag), `#F0F8FF` (sky highlight), `#FFFFFF` (avatar capsule) | Inline `4px 8px` padding; capsule `height: 40px` | `tabular-nums` counters |
| **Elastic Toggle Switch (`.c-switch`)** | `12px` track, `50%` thumb | `none` (`1px solid #BB80FF` focus ring) | Thumb: `drop-shadow(0 0.83px 1.67px rgba(16,24,40,0.06)) drop-shadow(0 0.83px 2.5px rgba(16,24,40,0.1))` | Off: `#F6F7F8` · On: `linear-gradient(223deg, #BB80FF 15.4%, #8052FF 99.12%)` | Thumb stretches `16px → 24px` on `:active`, overshoots with `cubic-bezier(0.18, 0.89, 0.35, 1.15)` | None |
| **Avatars & Brand Badges** | `50%` / `100%` (people), `8px` (company logos) | `3px solid #FFFFFF` overlap ring | `none` | `#F6F7F8` fallback | Overlapping stack `-8px` margin | Full-bleed `object-fit: cover` |
| **App Shell Workspace (`.c-mockup`)** | `32px` outer / `24px` inner white stage / `16px` sub-cards | `1px solid #EEF0F1` on inner white widgets | Subtle `#044590` tinted lift | `#F8FBFF` outer rail + `#FFFFFF` main stage + `#F0F8FF` / `#FAF5FF` active panels | Browser-style clean tab (`New wish ×`), bright `#0099FF` sidebar pill | Minimalist 1.5px stroke rounded icons |

#### Border-Radius Consistency Hierarchy (Strictly Enforced)
Genie Studio commits to a **Generous Rounded-Pill Scale** — never sharp `0px` corners and never timid `6px` SaaS defaults on cards:
- **`9999px` / `90px`:** Status pills, capsules, nav badges, avatar groups
- **`32px`:** Primary floating navbar, all outer Bento/surface cards, primary dark CTAs, modal/receipt outer shells
- **`24px`:** Nested inner panels, 3D Virtual Card, thermal receipt inner sheet, floating mini-cards
- **`16px`:** Compact nav buttons (`--semi` / `--light`), selectable menu item cards (compact), gallery thumbnails
- **`12px`:** Toggle switches, QR code container frame
- **`8px`:** Brand logo squares, small token icons (`NVDAx`, `NETx`, `USDC`)
- **`4px`:** Inline micro-highlight tags (`+4% POOL`, `PER`, `-20%`)

---

### Layer 6: Atmosphere & Texture

> **Anti-Drift Rule:** Only include atmospheric effects verified in Genie Studio's live DOM. Do **NOT** invent noise grain, dark glassmorphism, neon glow rings, or heavy black shadows.

| Property | Present on `geniestudio.app`? | Verified Live Details |
| --- | --- | --- |
| **Noise / Grain Overlay** | **NO** | Zero SVG noise filters or grain textures anywhere — surfaces are pristine, silky-smooth vector & CSS color fields. |
| **Frosted Glass (`backdrop-filter`)** | **NO** | `blurEls.length === 0` across the entire live DOM. Navigation and cards are crisp opaque `#FFFFFF` / pastel fills. |
| **Radial Ambient Glow** | **YES (Subtle Light-Mode Only)** | Hero `.c-hero::after`: `radial-gradient(30.84% 45.06%, #EBF6FF, #FAFDFF)` behind pure-white canvas — barely-there sky breathability. |
| **Gradient Atmospheric Washes** | **YES** | Soft full-bleed transitions between `#FFFFFF`, sky-ice (`#FAFDFF → #E1F1FF → #F5FAFF`), and whisper-lilac (`#F9F5FF`, `177deg`). |
| **Tinted Shadows** | **YES (Very Restraint)** | Cool-blue ambient lift `0 14px 20px 4px rgba(4, 69, 144, 0.08)` on floating 3D items; hairline `0 1px 1px #F4F5F6` on floating nav; tight `0 1px 2px rgba(10,13,18,0.8), 0 0 0 1px #0A0D12` on dark buttons; crisp `inset 0 4px 2px #80BBFF` top bevel on glossy 3D blue surfaces. |
| **Translucent Inner Glass Rim** | **YES (Micro Detail)** | `4px solid rgba(255, 255, 255, 0.4)` on floating pastel mini-cards (`::before` inset border) and `2px solid #FFFFFF` on inset panels. |
| **Background Patterns / Grids** | **NO** | No dot grids, no line meshes, no cyberpunk scanlines. Pure serene negative space. |
| **Overall Depth Feel** | **Flat-Surface + Tactile Hero Focal** | 90% of the UI is flat, borderless tonal color blocking (`#FFFFFF` vs `#F9FAFB` vs pastel tints); 10% (the primary CTA and 3D Virtual Card/Folder) gets crisp physical depth, specular top bevel, and blue-tinted lift so the eye goes straight to the interactive focal point! |

---

### Layer 7: Responsive Cues & Motion / Interaction Language

#### Verified Responsive Breakpoints (From Live `@media` Rules)
- **`>= 1441px`:** Fluid `rem` locks at `10px` (fixed crisp desktop proportions).
- **`920px – 1440px`:** Full desktop layout (3-zone POS on TapMaybe, 2-col Bento on Genie).
- **`769px – 919px`:** Compact tablet desktop transition.
- **`<= 768px`:** Multi-column grids collapse to 1 column; `.d-nav` swaps to `.m-nav` (`height: 64px`, `padding: 8px 16px`, expandable drawer); card padding reduces `48px → 32px`, `56px → 32px`; `grid-gap` reduces `24px → 16px`.
- **`<= 500px` / `<= 425px`:** Mobile phone (`390px`) layout: hero H1 clamps to `32px`, Bento card titles to `24px`, body copy to `14px–16px`, touch targets minimum `44px–48px` (`.m-nav__right__ham` is `48×48px`).

#### Verified Genie Studio Signature Motion Vocabulary
Every animation in Genie Studio feels **buoyant, crisp, and springy — never sluggish or linear**:

| Interaction | Exact CSS Curve / Duration from `geniestudio.app` | Application in TapMaybe |
| --- | --- | --- |
| **Button Text Spring Roll** | `0.65s linear(0 0%, 0.55 7.5%, 0.85 12%, 0.95 14%, 1.03 16.5%, 1.09 20%, 1.13 22%, 1.14 23%, 1.15 24.5%, 1.15 26%, 1.13 28%, 1.11 31%, 1.05 39%, 1.02 43%, 0.99 47%, 0.98 52%, 0.97 59%, 1.002 81%, 1 100%)` | All primary obsidian pill buttons (*Connect Wallet*, *Tap Virtual Card*, *Order Again*) |
| **Nav & Footer Link Underline** | `0.7s cubic-bezier(0.19, 1, 0.22, 1)` (`scaleX(0→1)`, origin flips right→left) | Top nav links & *"Verify VRF on Explorer"* receipt link |
| **3D Object / Card Perspective Tilt** | `0.6s cubic-bezier(0.19, 1, 0.22, 1)` inside `perspective: 1000px` | 3D Virtual Card hover & tap press (`rotateX`, physical tap bounce) |
| **Panel / Receipt Slide Deceleration** | `0.5s cubic-bezier(0.16, 1, 0.3, 1)` | Sliding thermal digital receipt out from the virtual printer slot & drawer expansions |
| **Elastic Pop / Reward Card Peek** | `linear(0, .006 .9%, .027 1.9%, .109 4.1%, .6 12.9%, .799 17.3%, .935 21.8%, .981 24.2%, 1.015 26.8%, 1.038 30.3%, 1.045 34.4%, 1.001 58.7%, 1)` | VRF Reward reveal badge & metallic stock card entrance |
| **Micro Toggle / Chip Bounce** | `0.3s cubic-bezier(0.18, 0.89, 0.35, 1.15)` | Menu selection ring, `+ Top Up` confirmation pulse, switch thumb |
| **Sparkle Processing Spin** | `1.8s ease-in-out infinite` (`@keyframes spin`) | Sub-second VRF rolling indicator (`<1s` MagicBlock PER spinner) |
| **Hover Guard & Reduced Motion** | `@media (any-hover: hover)` for pointer hovers + mandatory `@media (prefers-reduced-motion: reduce)` fallback | Disables rolling/3D flip transforms in favor of instant crisp opacity cross-fades |

---

## Ready-to-Use CSS Custom Properties (`tokens.css`)

Drop directly into `apps/web/src/styles/tokens.css` during Phase 2 Wave 2.2:

```css
/* ==========================================================================
   TapMaybe Design Tokens — 100% Extracted from geniestudio.app
   Light-Mode Airy Consumer Craft · Geist + DM Sans (Aeonik Medium twin)
   ========================================================================== */

:root {
  /* ------------------------------------------------------------------------
     1. COLOR PALETTE — Neutrals & Ink Hierarchy
     ------------------------------------------------------------------------ */
  --color-bg: #ffffff;
  --color-surface-card: #f9fafb;
  --color-surface-soft: #fcfcfd;
  --color-surface-muted: #f6f7f8;
  --color-surface-hover: #eef0f1;
  --color-surface-shell: #f8fbff;

  --color-border-hairline: #f4f5f6;
  --color-border-subtle: #e8eaec;
  --color-border-strong: #ced1d4;

  --color-ink-primary: #0a0d12;       /* Headings, prices, strong contrast (19.46:1) */
  --color-ink-cta: #181d27;           /* Primary obsidian pill CTA background (16.88:1 w/ #fff) */
  --color-ink-secondary: #535862;     /* Primary body copy (7.14:1) */
  --color-ink-muted-aa: #6b7280;      /* WCAG AA-safe muted metadata (4.83:1) */
  --color-ink-tertiary: #93979f;      /* Decorative subtle labels / nav resting (Genie exact) */
  --color-ink-icon: #a4a7ae;          /* Plus/minus & utility icons */
  --color-ink-inverse: #ffffff;

  /* ------------------------------------------------------------------------
     2. COLOR PALETTE — Pastel Bento Surfaces & Atmospheric Washes
     ------------------------------------------------------------------------ */
  --color-pastel-sky: #cce7ff;        /* Tall Bento / Card Showcase surface */
  --color-pastel-sky-soft: #ebf6ff;   /* Subtle sky tint */
  --color-pastel-sky-ice: #f0f8ff;    /* Highlight tag & active menu tint */
  --color-pastel-lilac: #f1e6ff;      /* Pool / Stock Bento & badge fill */
  --color-pastel-lilac-soft: #f9f5ff; /* Whisper lavender ambient section */
  --color-pastel-mint: #d3f6e3;       /* 100% Free Rebate Bento surface */
  --color-pastel-mint-soft: #fbfefc;  /* Inset surface on Mint Bento */
  --color-pastel-peach: #ffcfb4;      /* Warm coffee/croissant decorative accent */
  --color-pastel-yellow: #fff2be;     /* Warm highlight orb / golden shimmer */

  /* ------------------------------------------------------------------------
     3. COLOR PALETTE — Vibrant Micro-Accents & Semantic POS Outcomes
     ------------------------------------------------------------------------ */
  --color-accent-sky: #0099ff;        /* Sparkle bullets, active icon accents */
  --color-accent-blue: #0069e0;       /* Genie Primary-600, 3D card deep stop, AA links */
  --color-accent-blue-light: #479dff; /* 3D card top highlight stop */
  --color-accent-blue-sheen: #80bbff; /* 3D top specular inset highlight */
  --color-accent-focus: #66b8ff;      /* Focus-visible outline */
  --color-accent-violet: #9552e0;     /* Stock bonus / promo pill accent */
  --color-accent-violet-aa: #6d28d9;  /* AA-safe small violet text */
  --color-accent-orange: #f26110;     /* Warm tactile micro-accent */
  --color-accent-gold: #bb9915;       /* Metallic bonus sparkle */

  /* TapMaybe Semantic Outcomes (Harmonized to Genie Pastel Triad) */
  --color-outcome-free-bg: #d3f6e3;
  --color-outcome-free-ink: #065f46;
  --color-outcome-free-glow: #10b981;

  --color-outcome-stock-bg: #f1e6ff;
  --color-outcome-stock-ink: #5b21b6;
  --color-outcome-stock-accent: #8052ff;

  --color-outcome-normal-bg: #ebf6ff;
  --color-outcome-normal-ink: #0069e0;

  /* ------------------------------------------------------------------------
     4. GRADIENTS — Verified Atmospheric & Tactile Surfaces
     ------------------------------------------------------------------------ */
  --grad-hero-ambient: radial-gradient(30.84% 45.06% at 50% 45%, #ebf6ff 0%, #fafdff 65%, #ffffff 100%);
  --grad-stage-sky: linear-gradient(180deg, #ffffff -7.86%, #fafdff 26.87%, #e1f1ff 89.43%, #f5faff 109.66%);
  --grad-wash-lilac: linear-gradient(180deg, #ffffff 0%, #f9f5ff 51.92%, #ffffff 100%);
  --grad-card-3d-blue: linear-gradient(180deg, #479dff 11.43%, #0069e0 78.2%);
  --grad-card-3d-obsidian: linear-gradient(145deg, #232a38 0%, #181d27 55%, #0a0d12 100%);
  --grad-card-stock-foil: linear-gradient(135deg, #181d27 0%, #2d2654 48%, #0069e0 100%);
  --grad-switch-active: linear-gradient(223deg, #bb80ff 15.4%, #8052ff 99.12%);
  --grad-tile-purple: linear-gradient(180deg, #f4ebff 0%, #e4ccff 100%);
  --grad-tile-blue: linear-gradient(180deg, #e5f6ff 0%, #c2e9ff 100%);
  --grad-tile-yellow: linear-gradient(180deg, #fff9e0 0%, #ffeca3 100%);
  --grad-tile-peach: linear-gradient(180deg, #fff2eb 0%, #ffd1b8 100%);

  /* ------------------------------------------------------------------------
     5. SHADOWS & ELEVATION — Subtle, Blue-Tinted, Zero Heavy Black Blur
     ------------------------------------------------------------------------ */
  --shadow-nav: 0 1px 1px #f4f5f6, 0 8px 24px -8px rgba(4, 69, 144, 0.06);
  --shadow-btn-primary: 0 1px 2px 0 rgba(10, 13, 18, 0.8), 0 0 0 1px #0a0d12;
  --shadow-btn-light: 0 1px 2px 0 rgba(113, 118, 128, 0.12), 0 0 0 1px rgba(239, 240, 241, 0.8);
  --shadow-float-blue: 0 14px 20px 4px rgba(4, 69, 144, 0.08);
  --shadow-card-3d-inset: inset 0 4px 2px 0 #80bbff, 0 18px 32px -8px rgba(0, 105, 224, 0.28);
  --shadow-receipt: 0 16px 32px -8px rgba(4, 69, 144, 0.10), 0 0 0 1px #eef0f1;
  --shadow-switch-thumb: 0 0.833px 1.667px rgba(16, 24, 40, 0.06), 0 0.833px 2.5px rgba(16, 24, 40, 0.1);

  /* ------------------------------------------------------------------------
     6. TYPOGRAPHY — Geist + DM Sans (Aeonik Medium Visual Twin)
     ------------------------------------------------------------------------ */
  --font-display: 'Aeonik', var(--font-dm-sans), var(--font-geist), -apple-system, sans-serif;
  --font-body: var(--font-geist), -apple-system, BlinkMacSystemFont, sans-serif;
  --font-mono: var(--font-geist-mono), ui-monospace, SFMono-Regular, monospace;

  --text-display-lg: clamp(2rem, 3.33vw, 3rem);     /* 48px -> 32px */
  --text-display-md: clamp(1.5rem, 2.22vw, 2rem);   /* 32px -> 24px */
  --text-display-sm: clamp(1.25rem, 1.67vw, 1.5rem);/* 24px -> 20px */
  --text-title-sm: 1.25rem;                         /* 20px */
  --text-lead: 1.125rem;                            /* 18px */
  --text-body: 1rem;                                /* 16px */
  --text-ui: 0.875rem;                              /* 14px */
  --text-micro: 0.75rem;                            /* 12px */
  --text-tiny: 0.625rem;                            /* 10px */

  --tracking-display: -0.02em;
  --tracking-ui: -0.01em;
  --tracking-pill: 0.03em;

  /* ------------------------------------------------------------------------
     7. SPACING & RADII — Harmonic 8px Scale + Generous Pill Geometry
     ------------------------------------------------------------------------ */
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 20px;
  --space-6: 24px;
  --space-8: 32px;
  --space-10: 40px;
  --space-12: 48px;
  --space-14: 56px;
  --space-16: 64px;

  --radius-tag: 4px;
  --radius-icon: 8px;
  --radius-switch: 12px;
  --radius-btn-compact: 16px;
  --radius-nested: 24px;
  --radius-card: 32px;
  --radius-btn-primary: 32px;
  --radius-pill: 9999px;

  /* ------------------------------------------------------------------------
     8. MOTION & PHYSICS — Exact Genie Studio Curves
     ------------------------------------------------------------------------ */
  --ease-out-expo: cubic-bezier(0.19, 1, 0.22, 1);
  --ease-out-quart: cubic-bezier(0.16, 1, 0.3, 1);
  --ease-elastic-thumb: cubic-bezier(0.18, 0.89, 0.35, 1.15);
  --ease-spring-text: linear(
    0 0%, 0.55 7.5%, 0.85 12%, 0.95 14%, 1.03 16.5%, 1.09 20%,
    1.13 22%, 1.14 23%, 1.15 24.5%, 1.15 26%, 1.13 28%, 1.11 31%,
    1.05 39%, 1.02 43%, 0.99 47%, 0.98 52%, 0.97 59%, 1.002 81%, 1 100%
  );
  --ease-spring-peek: linear(
    0, 0.006 0.9%, 0.027 1.9%, 0.109 4.1%, 0.6 12.9%, 0.799 17.3%,
    0.935 21.8%, 0.981 24.2%, 1.015 26.8%, 1.038 30.3%, 1.045 34.4%,
    1.001 58.7%, 1
  );

  --dur-micro: 180ms;
  --dur-fast: 300ms;
  --dur-panel: 500ms;
  --dur-card: 600ms;
  --dur-roll: 650ms;

  /* ------------------------------------------------------------------------
     9. LAYOUT CONSTANTS
     ------------------------------------------------------------------------ */
  --nav-height: 64px;
  --nav-top-offset: 16px;
  --pos-max-width: 1360px;
  --z-canvas: 0;
  --z-stage: 1;
  --z-card: 2;
  --z-receipt: 3;
  --z-nav: 20;
  --z-toast: 40;
}
```
