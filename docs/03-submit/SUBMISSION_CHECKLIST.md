# TapMaybe — Solana Blitz v11 Submission Checklist

> **Submission Portal:** https://build.magicblock.app/?stage=blitz#submit  
> **Hackathon Window:** Solana Blitz v11 — *"Play the Market: Entertainment Finance"* (Dec 15–22, 2026)  
> **Production Deployment:** Railway HTTPS (`https://tapmaybe-production.up.railway.app`)

---

## 1. Pre-Submit Asset Verification

| # | Deliverable | Location / Live URL | Status |
| --- | --- | --- | --- |
| 1 | **Live Merchant SaaS Dashboard** | https://tapmaybe-production.up.railway.app | Verified HTTP 200 |
| 2 | **Live Branded Customer Storefront** | https://tapmaybe-production.up.railway.app/s/tapmaybe-cafe | Verified HTTP 200 (Wallet Identity + 0 SOL gas) |
| 3 | **Live Health & Proof-of-Work Endpoint** | https://tapmaybe-production.up.railway.app/api/health | Verified `healthy` + `tee_per` + `teeAttestationVerified: true` |
| 4 | **Root Documentation (`README.md`)** | `README.md` | Complete (Architecture Mermaid, 14 ix table, PoW registry, local dev) |
| 5 | **Pitch Deck (11 Slides)** | `docs/03-submit/PITCH_DECK.md` | Complete (Problem, Solution, MagicBlock stack, Unit Economics, Forge roadmap) |
| 6 | **Copy-Paste Submission Form Kit** | `docs/03-submit/SUBMISSION_COPY.md` | Complete (Taglines, Categories, Description, MagicBlock technical Q&A, Judge Guide) |
| 7 | **Demo Video (1920×1080 H.264 + AAC)** | `docs/03-submit/demo-video.mp4` | Complete (`59.0s`, **60 fps** spring-physics kinetic launch film with neural English VO + 118 BPM groove & elastic UI SFX) |
| 8 | **Demo Video Storyboard Script** | `docs/03-submit/DEMO_SCRIPT.md` | Complete |
| 9 | **Cold-Start QA & Security Audit** | `docs/03-submit/FINAL_AUDIT_REPORT.md` | Complete (Live HTTPS + Devnet PoW + Privacy/PII `0` leaks) |
| 10 | **Public GitHub Repository** | https://github.com/Candra0x6/tapmaybe | Live & Public (`main`) |
| 11 | **GitHub Release (`v1.0.0` — MP4 + Deck)** | https://github.com/Candra0x6/tapmaybe/releases/tag/v1.0.0 | Published |

---

## 2. Exact Proof-of-Work Addresses to Paste on `build.magicblock.app`

| Portal Field | Exact Solana Devnet Address |
| --- | --- |
| **Program Address** | `HgVKBsXiVjnfpFVcGrsEtq2diaGweK8ptg6vVTLzPYKd` |
| **Wallet Address (Relayer / Authority)** | `xXWLoU5gFv1SQJ1sM6sSjhD6vW7xFXE4EwtwiMGwC5X` |
| **Fee Vault (`platformFeeAccount`)** | `eqoZrZJx8x5CQsdoboCu3rwANcqXbgh4LppjgGbcKhK` |

**Verified Live Explorer Transactions (Optional Extra Links):**
- **Finalized Devnet Checkout (`#TM-0006`, `stock_netx`, VRF Roll `#56`, Slot `533931674`):**  
  `https://explorer.solana.com/tx/42nBbt3ouyfg6x8DBBPsMRnt3NsJefQ6WQdJ3A3Ec4HcZyWmy51yzUre3EpS6mzcmPN9uPubkJZgHmd4nDuYtyre?cluster=devnet`
- **Live On-Chain Economics Update (`update_merchant_config`):**  
  `https://explorer.solana.com/tx/5MzZFbV1BPV4dAdAVPXQ8GyF95gpwQ7sjCvQ9uNuJqsXj7BLMshRS3JS2fhfRwDgUxDQwHctmfidx3hhfMpCHiHQ?cluster=devnet`

---

## 3. Recommended Portal Selections (`build.magicblock.app`)

- **Project Name:** `TapMaybe`
- **One-Liner:** `Private sub-second POS & Pay Links turning coffee taps into VRF stock & rebates`
- **Categories (pick 3):** `Payments`, `Consumer`, `Privacy`
- **Demo URL:** `https://tapmaybe-production.up.railway.app/s/tapmaybe-cafe`
- **Merchant Dashboard URL (include in description & testing notes):** `https://tapmaybe-production.up.railway.app`
- **Demo Video:** Upload `docs/03-submit/demo-video.mp4` (or host unlisted on YouTube/Loom and paste the link)
- **Pitch Deck:** Export `docs/03-submit/PITCH_DECK.md` to PDF/Slides or link directly in GitHub repo

---

## 4. Public GitHub Repository Push (Run Once When Ready)

> `.gitignore` already excludes `.env.local`, `.tapmaybe-keys/`, `*.keypair.json`, `target/`, `.next/`, and `node_modules/`. Confirm `git status` shows **zero** secret files before pushing.

```bash
# 1. Verify clean tree (no .env.local or .tapmaybe-keys)
git status

# 2. Initialize first commit (if not yet committed)
git add .
git commit -m "feat: TapMaybe v4.5 — Shielded POS & Pay Links on MagicBlock Intel TDX PER"

# 3. Create public repo & push (using GitHub CLI or manual remote)
git remote add origin https://github.com/<your-org-or-handle>/tapmaybe.git
git branch -M main
git push -u origin main
```

---

## 5. Final Pre-Click Sanity Checks

- [x] `https://tapmaybe-production.up.railway.app` loads Merchant SaaS Dashboard cleanly (`HTTP 200`, `0` console errors)
- [x] `https://tapmaybe-production.up.railway.app/s/tapmaybe-cafe` requires Solana Wallet connection as real customer identity (`Connect Solana Wallet` gate, `0` leaked anonymous balance)
- [x] `https://tapmaybe-production.up.railway.app/api/health` returns `status: "healthy"`, `activeRail: "tee_per"`, `teeAttestationVerified: true`, and funded vaults
- [x] `NVDAx` labeled **NVIDIA Corp.** and `NETx` labeled **Cloudflare, Inc.** consistently across UI, API, and docs
- [x] Zero personal names, emails, private keys, or internal test domains in public repo, build output, docs, or video
- [ ] Submit form on https://build.magicblock.app/?stage=blitz#submit before Dec 22, 2026 deadline
- [ ] Post launch thread on X tagging `@magicblock` (copy ready in `docs/03-submit/SUBMISSION_COPY.md` §8)
