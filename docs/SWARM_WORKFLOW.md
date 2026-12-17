# TapMaybe — 3-Phase Multi-Agent Swarm Engineering Workflow

> **Competition:** Solana Blitz v11 (MagicBlock) — *"Play the Market: Entertainment Finance"* (Dec 15–22, 2026)  
> **Product:** TapMaybe — Single-Page Shielded Instant Coffee Checkout with Sub-Second On-Chain VRF Rewards (`100% Free Rebate` / Fractional `NVDAx` & `NETx` Stock via Magic ATAs / Private Payment + Merchant Reward Pool)  
> **UI Style Reference:** 100% Visual Language Replication of `https://geniestudio.app/?ref=a1.gallery` (7-Layer Extraction + Visual Diff Gate)  
> **Documentation Language:** English (all specs, code, contracts, README, pitch, and audit artifacts)

---

## 1. Swarm Governance & Engineering Operating Model

To match a senior professional software engineering organization and avoid multi-agent drift, merge conflicts, or speculative APIs, every phase obeys six non-negotiable rules:

1. **Dedicated PM / Delivery Orchestration (`pm`)**  
   Maintains the live task ledger (`docs/02-dev/TASKS.md`), enforces phase gates, resolves cross-team blockers, verifies scope against `client.md` and Solana Blitz v11 judging criteria, and signs off every wave handoff.
2. **Contract-First Development (Freeze Before Code)**  
   No application code starts until `architect` freezes:
   - On-chain Program IDL & account schemas (`docs/contracts/PROGRAM_SPEC.md`)
   - Shared TypeScript domain types (`packages/shared/`)
   - Backend API & session contract (`docs/contracts/API_CONTRACT.md`)
   - 7-Layer Genie Studio Design Extraction Sheet & 1-page POS wireframe (`docs/01-research/DESIGN_EXTRACTION_GENIESTUDIO.md`, `docs/01-research/UX_WIREFRAME_SPEC.md`)
3. **Strict File & Directory Ownership**  
   Every agent has explicit write boundaries so parallel waves never collide:
   - `pm` → `docs/01-research/PRD.md`, `docs/02-dev/TASKS.md`, `docs/03-submit/SUBMISSION_CHECKLIST.md`
   - `architect` → `docs/01-research/ARCHITECTURE.md`, `docs/contracts/`, `packages/shared/`, root workspace configs
   - `solana-eng` → `programs/tapmaybe/`, `Anchor.toml`, `scripts/devnet/`
   - `be-eng` → `apps/api/` (or Next.js server modules `apps/web/src/server/` if unified)
   - `designer` → `docs/01-research/DESIGN_EXTRACTION_GENIESTUDIO.md`, `docs/01-research/UX_WIREFRAME_SPEC.md`, `apps/web/src/styles/`, design tokens & visual diff audits
   - `fe-eng` → `apps/web/src/components/`, `apps/web/src/hooks/`, `apps/web/src/lib/`, `apps/web/src/app/` (excluding `src/server/` and token foundations owned by `be-eng`/`designer`)
   - `qa-devops` → `tests/`, CI/deployment scripts, E2E judge journey harness, security & visual audit reports
4. **Live Verification Over Assumption**  
   Every MagicBlock/Solana primitive (`Private Ephemeral Rollup / Intel TDX`, `Private Payments API`, `Free Ephemeral VRF`, `Magic ATAs`, `Magic Router`) must be verified against live documentation, installed crate/npm versions, and actual Devnet behavior in Phase 1 before architecture freeze.
5. **Hardware & Build Concurrency Safety**  
   Never run Rust/Anchor SBF compilation (`anchor build`) simultaneously with Next.js production builds (`pnpm build`). Heavy builds are serialized and capped at 4 cores / 4 GB Node heap.
6. **Public Release & Hygiene Discipline**  
   - Zero personal names or personal emails in repo files, metadata, URLs, or deployments.
   - Zero speculative feature flags or unneeded environment variables; only real runtime config (RPC/ER endpoints, Program ID, Token Mints, Devnet treasury/relayer keypair).

---

## 2. Phase 1 — Research, Feasibility & Architecture Blueprint

**Goal:** Eliminate every technical unknown on Solana Devnet + MagicBlock, align tightly to Solana Blitz v11 judging criteria, extract 100% of `geniestudio.app`'s visual system from live DOM & screenshots, and freeze all engineering contracts.

### Phase 1 Swarm Roster (Parallel Tracks → Architect Freeze)

| Wave | Agent Role | Focus & Responsibilities | Output Artifacts |
| --- | --- | --- | --- |
| **1A (Parallel)** | `protocol-researcher` | Verify live MagicBlock docs, crates, npm packages, Devnet endpoints, Intel TDX / Private Ephemeral Rollups, Private Payments API / ephemeral SPL transfers, Free Ephemeral VRF (`ephemeral-vrf-sdk`), Magic ATAs / delegation, and `NVDAx`/`NETx` Devnet mint setup. Confirm what runs live on Devnet today and exact SDK versions. | `docs/01-research/TECH_FEASIBILITY.md` |
| **1A (Parallel)** | `hackathon-analyst` | Deep-dive Solana Blitz v11 (*"Play the Market: Entertainment Finance"*, Dec 15–22, 2026): submission portal (`build.magicblock.app`), mandatory MagicBlock criteria, judging rubric weights, Wizardio's Choice & MagicBlock Forge fast-track triggers, and demo wow-factors. | `docs/01-research/BLITZ_V11_STRATEGY.md` |
| **1A (Parallel)** | `designer` (`ux-researcher`) | Capture live screenshots and computed DOM styles from `https://geniestudio.app/?ref=a1.gallery` via headless Chrome CDP. Execute the full 7-Layer Pixel-Perfect Extraction Sheet (Grid, Typography, Color, Spacing, Components, Atmosphere, Interaction) and translate it into TapMaybe's 1-page POS wireframe (left/center/right layout + 3D Virtual Card + 3 VRF reveal animations + sliding thermal receipt). | `docs/01-research/DESIGN_EXTRACTION_GENIESTUDIO.md`, `docs/01-research/UX_WIREFRAME_SPEC.md`, `docs/01-research/ref-screenshots/` |
| **1B (Convergence)** | `pm` | Synthesize `client.md` + Wave 1A findings into an unambiguous English PRD, judge-journey acceptance criteria, and Risk Register (with concrete fallback plans if any MagicBlock Devnet service has rate limits or latency variance). | `docs/01-research/PRD.md`, `docs/01-research/RISK_REGISTER.md` |
| **1B (Convergence)** | `architect` | Design end-to-end system architecture, monorepo layout, Anchor program accounts & instruction specs, accounting invariants (100% merchant settlement, 4% promo split → Merchant Reward Pool, Fee Vault commission, instant 100% rebate, Magic ATA stock transfer, 35/35/30 VRF bounds), API endpoints, and shared TypeScript contracts. | `docs/01-research/ARCHITECTURE.md`, `docs/contracts/PROGRAM_SPEC.md`, `docs/contracts/API_CONTRACT.md` |

### Exit Gate 1 (Phase 1 → Phase 2)
- [ ] MagicBlock Devnet RPC, PER/ER delegation, VRF SDK, and SPL/Magic ATA architecture verified with real crates/packages.
- [ ] Live screenshots + computed CSS tokens captured from `https://geniestudio.app/` and all 7 Extraction Layers populated.
- [ ] `PRD.md`, `ARCHITECTURE.md`, `PROGRAM_SPEC.md`, `API_CONTRACT.md`, and `UX_WIREFRAME_SPEC.md` complete and frozen.

---

## 3. Phase 2 — Development Swarm (7-Role Professional Engineering Squad)

**Goal:** Build, integrate, visually verify, and ship the production-grade TapMaybe web application and live Solana Devnet + MagicBlock program.

### Phase 2 Squad Roster & Ownership Matrix

| Role | Title | Primary Ownership | Core Deliverables |
| --- | --- | --- | --- |
| **`pm`** | Engineering Manager / Delivery Lead | `docs/02-dev/TASKS.md` | Sprint waves, task decomposition, dependency tracking, scope protection, wave sign-off, release readiness. |
| **`architect`** | Staff Engineer / Tech Lead | `packages/shared/`, root monorepo | Monorepo scaffold, frozen TS types/schemas, IDL sync, PR/integration review across Solana/BE/FE, latency tuning (<1s UX). |
| **`solana-eng`** | Smart Contract Engineer (Rust/Anchor) | `programs/tapmaybe/`, `scripts/devnet/` | Anchor program: `MerchantConfig`, `RewardPool`, `FeeVault`, `CheckoutReceipt`, `SessionState`; Private Ephemeral Rollup delegation & commit; Free Ephemeral VRF request + verified callback (35% Free / 35% Stock / 30% Normal); Magic ATA stock payout (`NVDAx`/`NETx`); Devnet deploy + pool seeding + Anchor tests. |
| **`be-eng`** | Backend & Relayer Engineer | `apps/web/src/server/` (or `apps/api/`) | Judge Demo Card pre-funded Devnet session engine (zero wallet pop-up), 1-click `+ Top Up Test USDC` rate-limited Devnet faucet, Private Payments / Magic Router transaction orchestrator, real-time Pool & Portfolio state API, VRF & Explorer proof URL resolver. |
| **`designer`** | Design Systems & Motion Engineer | `apps/web/src/styles/`, `tokens.css` | Exact `geniestudio.app` CSS variables, fonts, bento surfaces, borders, shadows, 3D Virtual Card tactile polish, rolling price odometer, metallic `NVDAx`/`NETx` card flip, Apple Pay checkmark, sliding thermal receipt, and Phase 4 Visual Diff against reference screenshots. |
| **`fe-eng`** | Frontend & Web3 Application Engineer | `apps/web/src/components/`, `apps/web/src/hooks/`, `apps/web/src/app/` | Full single-page POS experience: pre-selected *Iced Latte ($5)* + 2 menu cards, interactive 3D Virtual Card (`Shielded Checkout Ready`, balance, stock holdings, `+ Top Up Test USDC`), optional *Connect Wallet*, live Merchant Reward Pool & win-odds bar, 3 VRF outcome reveals, sliding thermal receipt with QR + `"Verify VRF on Explorer"`, 1-second *"Tap Again"* loop. |
| **`qa-devops`** | QA, Security & Release Engineer | `tests/`, deployment configs | Accounting invariant tests, automated browser E2E judge-journey verification (all 3 VRF outcomes + Top-Up + Explorer links + Connect Wallet), visual screenshot comparison, secret/key hygiene audit, clean production build & deploy check. |

### Phase 2 Execution Waves

```text
Wave 2.1 (Scaffold & Contracts)
  [architect + pm]
    └─► Init pnpm monorepo, packages/shared types, Anchor workspace, Next.js app, TASKS.md
          │
Wave 2.2 (Parallel Core Build — Strict Directory Isolation)
  ├──► [solana-eng]  Anchor program + VRF + PER/MagicBlock integration + Devnet deploy & seed
  ├──► [be-eng]      Session/Demo Card engine + Devnet Top-Up API + Magic Router/Private Payment service
  ├──► [designer]    Genie Studio 100% design tokens, typography, motion choreography, 3D card & receipt CSS
  └──► [fe-eng]      1-page POS app wired to frozen API contract + mock fallback during parallel build
          │
Wave 2.3 (Live Devnet Integration & Sub-Second Tuning)
  [architect + solana-eng + be-eng + fe-eng]
    └─► Bind FE ↔ BE ↔ Live Devnet Program + MagicBlock PER/VRF/Magic ATA
    └─► Verify real on-chain Explorer links, real SPL balances, real pool accounting
          │
Wave 2.4 (Visual Diff, QA, Security Audit & Release Gate)
  [qa-devops + designer + pm]
    └─► Headless browser screenshot capture → Visual Diff vs geniestudio.app screenshots
    └─► Automated E2E judge flow test (0 console errors, all 3 VRF branches observed, QR verified)
    └─► Accounting invariant check + security/hygiene audit + production build verification
```

### Exit Gate 2 (Phase 2 → Phase 3)
- [ ] Anchor program compiled cleanly, deployed on Solana Devnet (with MagicBlock ER/VRF config), and Reward Pool seeded.
- [ ] Zero wallet pop-up Judge Demo Card (`$25.00 USDC`), pre-selected *Iced Latte ($5)*, 1-click `+ Top Up Test USDC`, and optional *Connect Wallet* all work end-to-end.
- [ ] All 3 VRF branches (`100% Free Rebate`, `NVDAx/NETx Stock Bonus via Magic ATA`, `Normal Shielded Paid`) execute and produce verifiable Devnet Explorer links + QR receipts.
- [ ] Visual Diff audit against live `geniestudio.app` screenshots passes all 7 layers with zero console errors or overflow.
- [ ] Accounting invariants verified (Merchant receives 100%, 4% promo budget updates Pool, Fee Vault collects commission, no negative vault states).

---

## 4. Phase 3 — Submission, Demo Video & Cold-Start Judge Audit

**Goal:** Package TapMaybe for maximum impact with Solana Blitz v11 judges and MagicBlock Forge reviewers.

| Agent Role | Responsibilities | Output Artifacts |
| --- | --- | --- |
| **`pm`** | Manage final submission checklist (`build.magicblock.app`), verify deadline buffer, confirm all deployed URLs, program IDs, and Explorer proof hashes. | `docs/03-submit/SUBMISSION_CHECKLIST.md` |
| **`pitch-writer`** | Author polished English `README.md` (with Mermaid architecture diagram, live Devnet addresses, quickstart, and 10-second Judge Guide), Hackathon Submission Copy (aligned to *"Play the Market: Entertainment Finance"*), and Pitch Deck slides/outline. | `README.md`, `docs/03-submit/PITCH_DECK.md`, `docs/03-submit/SUBMISSION_COPY.md` |
| **`demo-producer`** | Script and produce a tight 60–90s judge-focused Demo Video showcasing: 1-click checkout (<1s), all 3 VRF outcomes live on Devnet, real Explorer VRF proof verification, and MagicBlock PER/VRF/Magic ATA architecture walkthrough. | `docs/03-submit/DEMO_SCRIPT.md`, `docs/03-submit/demo-video.mp4` |
| **`judge-qa`** | Execute an unassisted cold-start judge simulation in a clean browser profile: verify 10-second onboarding, tap speed, QR/Explorer verification, mobile/desktop responsiveness, repo cleanliness, and rubric scoring. | `docs/03-submit/FINAL_AUDIT_REPORT.md` |

### Exit Gate 3 (Ready to Submit)
- [ ] Live deployed URL tested cold-start with zero errors.
- [ ] Demo video (60–90s), Pitch Deck, Submission Copy, and GitHub README complete and verified.
- [ ] `FINAL_AUDIT_REPORT.md` records PASS across all Solana Blitz v11 mandatory checks.

---

## 5. Dual Execution Compatibility

This workflow runs identically under either execution mode:
- **Native `/swarm` Mode:** Spawn each role as a named worker (`workspace: "share"` for parallel authors in Wave 2.2; `workspace: "inherit"` for `pm`, `architect`, `qa-devops`, and reviewers) and post phase briefs on the shared board.
- **Orchestrated Subagent Mode:** Define typed subagents per role (`protocol-researcher`, `hackathon-analyst`, `designer`, `architect`, `solana-eng`, `be-eng`, `fe-eng`, `qa-devops`) and dispatch wave-by-wave from the PM Coordinator with strict directory boundaries and verification gates.
