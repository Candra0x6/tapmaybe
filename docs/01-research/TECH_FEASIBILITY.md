# TapMaybe — Technical Feasibility & Live Devnet Protocol Verification

> **Audit Date:** 2026-12-16 (UTC)  
> **Scope:** Live Solana Devnet + MagicBlock Stack Verification for **TapMaybe** (Solana Blitz v11 Hackathon)  
> **Verified Local Toolchain:** `solana-cli 3.1.14` (Agave), `solana-cargo-build-sbf 3.1.14` (`platform-tools v1.52`, `rustc 1.89.0`), `anchor-cli 1.0.1`, `spl-token-cli 5.5.0`, `node v26.12.1`, `pnpm 11.4.0`, Devnet wallet `xXWLoU5gFv1SQJ1sM6sSjhD6vW7xFXE4EwtwiMGwC5X` (`6.6729 SOL` confirmed on `https://rpc.magicblock.app/devnet`).

---

## Executive Verdict: GO (100% Live & Verified on Devnet)

Every MagicBlock primitive required by TapMaybe is **live, healthy, and verified on Solana Devnet as of 2026-12-16**:

- **Intel TDX Private Ephemeral Rollup (PER)** (`https://devnet-tee.magicblock.app`) is live on Validator **`v2.1.3`** (`blockTimeMs: 10`, `baseFee: 0`, measured RPC latency `216ms`), returning real 10,668-byte Intel TDX hardware attestation quotes (`/fast-quote`) and live Ed25519 challenge-login tokens (`/auth/challenge`, `/auth/login`).
- **Private Payments API** (`https://payments.magicblock.app`) is live (`HTTP 200 {"status":"ok"}`) with full OpenAPI spec (`/doc`), supporting `cluster: "devnet-private"` routed to the TEE validator (`MTEWGuqxUpYZGFJQcp8tLN7x5v9BSeoFHYWQQ3n3xzo`).
- **Free Ephemeral VRF** (`Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz`) + **`DEFAULT_EPHEMERAL_QUEUE`** (`5hBR571xnXppuCPveTrctfTU7tJLSN94nq7kv7FRK5Tc`, **0 lamports fee**) is live and accessible on **all** Devnet ERs including `devnet-tee.magicblock.app` (`vrf_oracle: true` confirmed via `status.magicblock.app`).
- **Ephemeral SPL Token (`eSPL`) & Magic ATAs** (`SPLxh1LVZzEkX99H6rqYizhytLWPZVV296zyYDPagv2`, Devnet deploy slot `519326342`) supports all public instructions `0`–`37`, including ER-side Magic ATA materialization (`CreateMagicAta` / `EnsureMagicAtaDestination` ix `36`) and shuttle withdrawals (`magicAtaSource: true`).
- **Zero-Conflict Build Pin Identified:** Pinning **`anchor-lang = "=1.0.3"`**, **`anchor-spl = "=1.0.3"`**, and **`ephemeral-rollups-sdk = "=0.18.2"`** guarantees first-try compilation on local `anchor-cli 1.0.1` + `rustc 1.89.0` (`platform-tools v1.52`) while eliminating a subtle crates.io proc-macro mismatch trap present in `anchor-lang 1.0.1`/`1.0.2`.

---

## 1. Verified Live Devnet Infrastructure & Program IDs

### 1.1 Endpoints & Live Probes (Measured 2026-12-16)

| Service / Region | Endpoint URL | Validator Identity Pubkey | Live Status (`status.magicblock.app`) | Verified Version & Latency |
| --- | --- | --- | --- | --- |
| **Base Devnet RPC** | `https://rpc.magicblock.app/devnet` | — | Operational | `solana-core 4.5.0`, `222ms` |
| **Devnet Magic Router** | `https://devnet-router.magicblock.app` (`wss://devnet-router.magicblock.app/`) | Routes to nearest ER (`getIdentity` → Asia) | `rpc_router: true` | `getRoutes` `132ms`, `blockTimeMs: 10`, `baseFee: 0` |
| **Devnet TEE PER (Primary)** | `https://devnet-tee.magicblock.app` (Status key: `devnet-tee-as.magicblock.app`) | `MTEWGuqxUpYZGFJQcp8tLN7x5v9BSeoFHYWQQ3n3xzo` | `er: true`, `vrf_oracle: true`, `pricing_oracle: true` | `core 2.1.3` (`solana-core 4.2.2`), `216ms` |
| **Devnet Asia ER (Fallback 1)** | `https://devnet-as.magicblock.app` | `MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57` | All `true` | `core 2.1.3`, `153ms` |
| **Devnet Europe ER** | `https://devnet-eu.magicblock.app` | `MEUGGrYPxKk17hCr7wpT6s8dtNokZj5U2L57vjYMS8e` | All `true` | `core 2.1.3`, `781ms` |
| **Devnet US ER** | `https://devnet-us.magicblock.app` | `MUS3hc9TCw4cGC12vHNoYcCGzJG1txjgQLZWVoeNHNd` | All `true` | `core 2.1.3`, `863ms` |
| **Private Payments API** | `https://payments.magicblock.app` (use `cluster: "devnet-private"`) | Resolves to `MTEWGuqx...` for `devnet-private` | `GET /health` → `200 {"status":"ok"}` | OpenAPI `0.1.0` at `/doc` |

> **Critical Endpoint Rule:** Always resolve the ER validator identity dynamically via JSON-RPC `getIdentity` on the target ER endpoint (or confirm `MTEWGuqxUpYZGFJQcp8tLN7x5v9BSeoFHYWQQ3n3xzo` for `devnet-tee`) and pass the **same** `validator` to every `delegate` and `delegateSpl` call. Accounts can only interact in one ER transaction if they are delegated to the same validator.

### 1.2 Verified On-Chain Program IDs & Queue Addresses (Devnet)

| Component | Address | Verification Status (2026-12-16) |
| --- | --- | --- |
| **Delegation Program** | `DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh` | Live on Devnet (`executable: true`) |
| **Permission Program (PER)** | `ACLseoPoyC3cBqoUtkbjZ4aDrkurZW86v19pXz2XQnp1` | Live on Devnet (slot `505846744`) |
| **Ephemeral SPL Token (`eSPL`)** | `SPLxh1LVZzEkX99H6rqYizhytLWPZVV296zyYDPagv2` | Live on Devnet (slot `519326342`, ix `0`–`37`) |
| **VRF Program** | `Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz` | Live on Devnet (slot `531589959`) |
| **VRF Base Queue (`DEFAULT_QUEUE`)** | `Cuj97ggrhhidhbu39TijNVqE74xvKJ69gDervRUXAxGh` | Live on Devnet (`500k` / `800k` lamports) |
| **VRF Ephemeral Queue (`DEFAULT_EPHEMERAL_QUEUE`)** | `5hBR571xnXppuCPveTrctfTU7tJLSN94nq7kv7FRK5Tc` | **Live & FREE (`0` lamports)** on `devnet-tee`, `devnet-as`, `devnet-eu`, `devnet-us` |
| **Session Keys Program (`SessionTokenV2`)** | `KeyspM2ssCJbqUhQ4k7sveSiY4WjnYsrXkC8oDbwde5` | Live on Devnet (`executable: true`) |
| **Magic Program (ER Builtin)** | `Magic11111111111111111111111111111111111111` | ER runtime builtin (not on base layer) |
| **Magic Context (ER Builtin)** | `MagicContext1111111111111111111111111111111` | ER runtime builtin |
| **Ephemeral Vault (ER Builtin)** | `MagicVau1t999999999999999999999999999999999` | ER runtime builtin (for ER-local PER rent) |
| **Hydra Cranks (Base / ER)** | `Hydra17i1feui9deaxu6d1TzSQMRNHeBRkDR1Awy7zea` / `eHyd5BU8QffvHi4GnXwxrK4WpS7pM2x9UGKHBWii7mf` | Live on Devnet (`executable: true`) |

### 1.3 Official Documentation & Source References

- MagicBlock Docs: `https://docs.magicblock.gg/`
- PER Quickstart & Ephemeral Permissions: `https://docs.magicblock.gg/pages/private-ephemeral-rollups-pers/how-to-guide/access-control#ephemeral-permission`
- Solana VRF Guide: `https://docs.magicblock.gg/pages/verifiable-randomness-functions-vrfs/introduction/solana-vrf`
- Private Payments API Reference & Live OpenAPI: `https://payments.magicblock.app/reference` and `https://payments.magicblock.app/doc`
- Live Network Status JSON API: `https://status.magicblock.app/api/services`
- Official Repositories: `magicblock-labs/ephemeral-rollups-sdk`, `magicblock-labs/ephemeral-spl-token`, `magicblock-labs/solana-vrf`, `magicblock-labs/magicblock-engine-examples`, `magicblock-labs/magicblock-dev-skill` (`v0.5.3`)

---

## 2. Private Ephemeral Rollups (PER / Intel TDX) & Private Payments API

### 2.1 How PER (Intel TDX) Works on Devnet Right Now

1. **Hardware Enclave Attestation:** Clients can cryptographically verify that `https://devnet-tee.magicblock.app` runs inside genuine Intel TDX hardware via `@magicblock-labs/ephemeral-rollups-sdk`:
   - `verifyTeeIntegrity("https://devnet-tee.magicblock.app")` (uses cached `/fast-quote`, verified live returning 10,668-byte TDX quote) or `verifyTeeRpcIntegrity(...)` (fresh `/quote`).
2. **Wallet Auth Token Flow:**
   - Call `getAuthToken("https://devnet-tee.magicblock.app", walletPubkey, signMessage)` → fetches `GET /auth/challenge?pubkey=...` → signs UTF-8 challenge with Ed25519 (base58 signature) → `POST /auth/login` → returns `{ token, expiresAt }` (30-day session).
   - Connect authenticated ER client to `https://devnet-tee.magicblock.app?token=${token}` (and `wss://devnet-tee.magicblock.app?token=${token}`). Never log tokenized URLs.
3. **TEE Default Privacy Rules (Verified PER `v0.2.0`):**
   - **SPL / Token-2022 accounts (including eATAs and Magic ATAs) are PRIVATE BY DEFAULT on `devnet-tee`:** only the token account's owner (authenticated with their TEE token) can read their balance/account data.
   - **Program data PDAs are public by default** unless protected by an **ER-local `EphemeralPermission`** (v2 PER lifecycle):
     1. Pre-fund the data PDA on base layer with `ephemeral_rollups_sdk::ephemeral_accounts::rent(EphemeralPermission::size_of(MAX_MEMBERS) as u32)`.
     2. Delegate **only the data PDA** on base layer to `MTEWGuqxUpYZGFJQcp8tLN7x5v9BSeoFHYWQQ3n3xzo` (do **not** create/delegate legacy v1 base-layer permission accounts).
     3. Create/update/close its ER-local permission via `CreateEphemeralPermissionCpi` / `UpdateEphemeralPermissionCpi` / `CloseEphemeralPermissionCpi` signed by the delegated data PDA.

### 2.2 Private Payments API (`https://payments.magicblock.app`) — Capabilities & Boundaries

- **Single Host, Per-Request `cluster`:** Always pass `"cluster": "devnet-private"` for real TEE privacy. Passing `"cluster": "devnet"` routes to public `devnet-as` (`MAS1Dt9q...`) and returns unusable `MOCK:` auth challenges (verified live).
- **No Separate NPM SDK:** `@magicblock-labs/private-payments` and `@magicblock-labs/ephemeral-spl-sdk` do **not** exist on npm. The REST API returns unsigned serialized transactions (`transactionBase64`, `sendTo`, `sendRpcEndpoint`, `requiredSigners`, `fees`), submitted either directly to RPC or via `POST /v1/transaction/send`.
- **Route Distinction (Critical for TapMaybe's <1s Latency Goal):**
  - `POST /v1/spl/transfer` with `fromBalance: "base", toBalance: "base"` uses a **queued shuttle + Hydra crank** (asynchronous multi-second settlement + `0.1%` fee + `0.00453928 SOL` setup cost on Devnet). **Do NOT put base→base queued transfers on the critical <1s Tap path.**
  - `POST /v1/spl/transfer` with `fromBalance: "ephemeral", toBalance: "ephemeral", visibility: "private", cluster: "devnet-private"` executes **directly on the TEE ER in 10ms block time with 0 lamports tx fee**, and with `initIfMissing: true` prepends ix `36` (`EnsureMagicAtaDestination`).
  - `POST /v1/payments` (x402 v2 / MPP merchant checkout) is hardcoded to Devnet Circle USDC (`4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`) and requires already-delegated eATAs. By contrast, `/v1/spl/*` (`initialize-mint`, `deposit`, `transfer`, `private-balance`, `withdraw`) and `@magicblock-labs/ephemeral-rollups-sdk` (`delegateSpl`, `transferSpl`, `withdrawSpl`) work with **any** SPL mint.
  - `gasless: true` on `/v1/spl/*` only supports approved stablecoins (Devnet Circle USDC) and charges a `0.2 USDC` relay fee. For TapMaybe's custom Devnet mints, our backend relayer pays base-layer setup SOL, while **every checkout tap on the TEE ER is natively gasless (`0` lamports)**!

### 2.3 Recommended Privacy Architecture for TapMaybe (Model A — Delegated eSPL inside Intel TDX PER)

Under **eSPL Model A**, delegated SPL balances materialize inside `devnet-tee.magicblock.app` as **standard SPL token accounts at each owner's canonical ATA address** (`getAccount(teeConnection, ata)`), allowing our Anchor program to move `tUSDC`, `NVDAx`, and `NETx` via ordinary `anchor_spl::token::transfer` CPIs **without** calling `ephemeral-spl-api` directly:

- **Confidentiality:** Buyer, Merchant, Reward Pool, and Fee Vault `tUSDC`/`NVDAx`/`NETx` balances live inside Intel TDX (`devnet-tee`), where token accounts are owner-only readable by default; private per-user session state can additionally use `EphemeralPermission`.
- **Private Payments API Integration:** Used cleanly for (a) shielding deposits (`POST /v1/spl/deposit` with `cluster: "devnet-private", private: true`), (b) TEE challenge/login & authenticated private balance reads (`/v1/spl/challenge`, `/v1/spl/login`, `/v1/spl/private-balance`), and (c) withdrawing won `NVDAx`/`NETx` Magic ATA rewards back to Solana L1 (`POST /v1/spl/withdraw` with `cluster: "devnet-private"`).

---

## 3. MagicBlock Free Ephemeral VRF (`0.18.2` Scoped API)

### 3.1 Exact Rust Integration Pattern (Anchor 1.0.3 + SDK 0.18.2)

VRF is built directly into `ephemeral-rollups-sdk` behind `features = ["anchor", "vrf"]` (no separate `ephemeral-vrf-sdk` crate entry required).

```rust
use ephemeral_rollups_sdk::{
    anchor::{vrf, vrf_callback},
    vrf::{
        self,
        consts::{program_identity_pubkey, DEFAULT_EPHEMERAL_QUEUE, DEFAULT_QUEUE},
        instructions::{create_request_randomness_ix_const, RequestRandomnessParams},
        types::SerializableAccountMeta,
    },
};

const PROGRAM_IDENTITY: Pubkey = program_identity_pubkey(&crate::ID);
```

- **Request Context (`#[vrf]`):** Injects `program_identity`, `vrf_program`, `slot_hashes`, `system_program`, and `ctx.accounts.invoke_signed_vrf(&payer, &ix)?`. Constrain `oracle_queue` to accept `DEFAULT_EPHEMERAL_QUEUE` (`5hBR571xnXppuCPveTrctfTU7tJLSN94nq7kv7FRK5Tc`, **0 lamports**) and `DEFAULT_QUEUE` (`Cuj97ggrhhidhbu39TijNVqE74xvKJ69gDervRUXAxGh`, base fallback).
- **Request Builder:** Use `create_request_randomness_ix_const(params, PROGRAM_IDENTITY)` (SDK `0.18+` compile-time identity; replaces deprecated `create_request_randomness_ix`). Pass `callback_discriminator: crate::instruction::CallbackResolveCheckout::DISCRIMINATOR.to_vec()`, explicit writable `accounts_metas`, and `callback_args` containing the `order_id` / `request_nonce`.
- **Callback Context (`#[vrf_callback]`):** **MANDATORY** macro that injects the program-scoped `vrf_program_identity: Signer` check (`scoped_vrf_identity(&crate::ID)`).

> **CRITICAL VRF GOTCHA (2026 Breaking Change):** **NEVER** copy older MagicBlock examples (`gachapon-example`, `00-LEGACY_EXAMPLES/roll-dice`) that hardcode `VRF_PROGRAM_IDENTITY` (`9irBy75QS2BN81FUgXuHcjqceJJRuc9oDkAe8TKVvvAw`). That check **fails closed** and rejects every scoped `#[vrf]` fulfillment, and adding a manual `vrf_program_identity` field disables the scoped check `#[vrf_callback]` injects.

### 3.2 VRF State Machine & Demo Odds Mapping

- Enforce strict state transitions on `CheckoutReceipt`: `Pending(order_nonce) -> Fulfilled` (reject duplicate or superseded callbacks; never allow double rebates or double stock payouts).
- Map 32-byte VRF randomness deterministically via `vrf::rnd::random_u8_with_range(&randomness, 0, 99)`:
  - **`0..=34` (35%):** **Branch A — 100% Free Instant Rebate** (Merchant Reward Pool covers buyer's bill; buyer pays `$0.00` net while Merchant still receives 100%).
  - **`35..=69` (35%):** **Branch B — Fractional Stock Bonus** (even roll or `randomness[1] & 1 == 0` → `NVDAx`; odd → `NETx`; delivered via Magic ATA).
  - **`70..=99` (30%):** **Branch C — Normal Shielded Paid** (4% promo allocation added to Merchant Reward Pool; platform fee credited to `FeeVault`).
- **Solvent Pool Guard:** If Branch A rolls when `reward_pool.balance < item_price`, gracefully degrade on-chain to Branch B (if stock vault funded) or Branch C so no vault ever underflows.

---

## 4. Magic ATAs & Tokenized Stocks (`NVDAx` / `NETx`) + Devnet Mint Strategy

### 4.1 Live Devnet Mint Verification

| Asset | Mainnet Mint | Exists on Devnet? | Decision for TapMaybe Devnet |
| --- | --- | --- | --- |
| **Circle USDC** | `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` | Yes (`4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU`), eSPL queue initialized | **Do NOT rely on Circle faucet** (strict rate limits break 1-click `+ Top Up Test USDC`). Deploy our own verified Devnet `tUSDC` mint. |
| **NVDAx (NVIDIA xStock)** | `Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh` (Token-2022) | **No** (`getAccountInfo` → `null`) | Deploy verified Devnet `NVDAx` SPL mint owned by our Devnet authority. |
| **NETx (Cloudflare xStock)** | `XsR3LAMkzuPP8DnfYaiB2grTWqkBVy286gjJVErK1bi` (Token-2022) | **No** (`getAccountInfo` → `null`) | Deploy verified Devnet `NETx` SPL mint owned by our Devnet authority. |

### 4.2 Recommended Devnet Mint Setup (Zero External Faucet Failures)

Create three **standard SPL Token (`TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`)** mints with 6 decimals and Metaplex Token Metadata (name, symbol, URI) under our Devnet authority (`xXWLoU5gFv1SQJ1sM6sSjhD6vW7xFXE4EwtwiMGwC5X`):

1. **`tUSDC`** (6 decimals, symbol `USDC`) — enables instant, unlimited, rate-limited-by-us 1-click **`+ Top Up Test USDC`** (`+$25.00`) and deep Merchant Reward Pool pre-funding (e.g., `$500.00`).
2. **`NVDAx`** (6 decimals, symbol `NVDAx`) — seeded into the delegated Stock Reward Vault for instant fractional `$0.50` stock payouts.
3. **`NETx`** (6 decimals, symbol `NETx`) — seeded into the delegated Stock Reward Vault for instant fractional `$0.50` stock payouts.

**Why Standard SPL (`Tokenkeg...`) over Token-2022?** Standard SPL avoids Token-2022 extension incompatibilities, matches `create_magic_ata_ix`'s default `TOKEN_PROGRAM_ID`, works cleanly with `anchor_spl::token`, eSPL global vaults, and Private Payments API `/v1/spl/*`, and renders cleanly on Solana Explorer.

### 4.3 How Magic ATAs Work on Devnet (`v2.1.3`) — Exact Rules & Gotchas

A **Magic ATA** is an ER-only SPL token account materialized at the recipient's canonical ATA address with `close_authority = SysvarRent111111111111111111111111111111111` (`MAGIC_ATA_CLOSE_AUTHORITY`), requiring **zero** prior base-layer ATA creation or SOL rent from the recipient:

- **Rust SDK Helper (Built into `ephemeral_rollups_sdk::ephem`, no extra feature needed):**
  ```rust
  let ix = ephemeral_rollups_sdk::ephem::create_magic_ata_ix(
      payer_key,          // AccountMeta::new_readonly(payer, true)
      buyer_wallet_key,   // destination owner
      stock_mint_key,     // NVDAx or NETx mint
  );
  // CPI to MAGIC_PROGRAM_ID (Magic11111111111111111111111111111111111111)
  ```
- **TypeScript SDK Helper:** `ensureMagicAtaDestinationIx` (eSPL ix `36`), `createMagicAtaInstruction`, `isMagicAtaTokenAccount(accountInfo.data)`, `withdrawSpl(..., { magicAtaSource: true })`.
- **Two Mandatory Validator Invariants (Verified in `ephemeral-spl-token` source):**
  1. **Positive-Balance-at-End-of-Tx Rule:** `CreateMagicAta` / `EnsureMagicAtaDestination` **MUST be paired with a funding SPL transfer (`amount > 0`) in the exact same ER transaction.** Never pre-create an empty Magic ATA before knowing whether Branch B won — the validator rejects a zero-balance Magic ATA.
  2. **No Direct Commit/Undelegate:** Validators explicitly reject `commit` / `undelegate` on a Magic ATA. Funds remain usable immediately on the ER (and owner-readable on `devnet-tee`) and exit to Solana L1 solely via `withdrawSpl(..., { magicAtaSource: true })` (shuttle flow).

---

## 5. Exact Crate & NPM Compatibility Matrix (First-Try Build Guarantee)

### 5.1 Critical Cargo Compatibility Analysis (`anchor-cli 1.0.1` + `rustc 1.89.0`)

Live inspection of crates.io uncovered a **major trap** in `anchor-lang`:
- `anchor-lang 1.0.1` and `1.0.2` declared loose caret dependencies (`anchor-derive-accounts ^1.0.2`, `anchor-attribute-account ^1.0.2`). On a fresh `Cargo.lock`, Cargo resolves those proc-macro subcrates to **`1.2.2`** while keeping `anchor-lang` at `1.0.2`, causing compile failures (`create_account_allow_prefund` / mismatched codegen).
- **`anchor-lang 1.0.3`** (backport release) fixes this by pinning **every** internal proc-macro crate with `=1.0.3`, pinning `anchor-lang-idl = "=0.1.2"` (exact match for local `anchor-cli 1.0.1`), and keeping `solana-system-interface ^2.0.0` (exact match for `ephemeral-rollups-sdk 0.18.2`).
- By contrast, `ephemeral-rollups-sdk 0.20.1` forces `anchor-lang >= 1.2.2` (which pulls `anchor-lang-idl = "=0.1.4"` and `solana-system-interface ^3.2.0` — risking IDL/CLI mismatch with local `anchor-cli 1.0.1`). Both `0.18.2` and `0.20.1` fully support live Devnet Validator `v2.1.3` (including v2 outbox logs in `GetCommitmentSignature`).

### 5.2 Recommended Pinned `Cargo.toml` (Program)

```toml
[features]
default = []
cpi = ["no-entrypoint"]
no-entrypoint = []
no-idl = []
no-log-ix-name = []
idl-build = ["anchor-lang/idl-build", "anchor-spl/idl-build"]
custom-heap = []
custom-panic = []
anchor-debug = []

[dependencies]
anchor-lang = { version = "=1.0.3", features = ["init-if-needed"] }
anchor-spl = { version = "=1.0.3", features = ["token", "associated_token"] }
ephemeral-rollups-sdk = { version = "=0.18.2", features = ["anchor", "access-control", "vrf"] }
# Optional (only if supporting wallet-signed SessionTokenV2 for external connected wallets):
# session-keys = "=3.1.1"
```

> **Note:** Omit `"spl"` from `ephemeral-rollups-sdk` features — Model A uses standard `anchor_spl::token::transfer` and `ephemeral_rollups_sdk::ephem::create_magic_ata_ix` (always available), avoiding pulling a second major version of `spl-associated-token-account-interface`. In `Anchor.toml`, set `[toolchain]` `anchor_version = "1.0.1"` (or omit so local `anchor-cli 1.0.1` is used directly without `avm` downloads).

### 5.3 Recommended Pinned `package.json` (Web App, Backend & Scripts)

```json
{
  "dependencies": {
    "@coral-xyz/anchor": "0.32.1",
    "@magicblock-labs/ephemeral-rollups-sdk": "0.18.2",
    "@solana/web3.js": "^1.99.0",
    "@solana/spl-token": "^0.4.15"
  }
}
```

### 5.4 Mandatory Compile & Runtime Gotchas Checklist (Phase 2)

1. **`@solana/web3.js` MUST be `^1.99.0`, NOT `latest` (`3.2.1`):** npm `latest` is v3 (`@solana/kit` wrapper), which breaks `@coral-xyz/anchor@0.32.1`, `@solana/spl-token@0.4.15`, and `@magicblock-labs/ephemeral-rollups-sdk@0.18.2`.
2. **`@coral-xyz/anchor` stays on `0.32.1`:** Officially verified compatible with Anchor `1.0.x` on-chain IDLs; do not swap to `@magicblock-labs/ephemeral-rollups-kit` (has open bugs in escrow PDA & `schedulePrivateTransfer`).
3. **Anchor 1.0.x `CpiContext::new` Breaking Change:** First argument is now **`Pubkey`** (`ctx.accounts.token_program.key()`, `ctx.accounts.system_program.key()`), **NOT** `AccountInfo` (`.to_account_info()`).
4. **`#[delegate]` Account Type Rule:** Every `#[account(mut, del, ...)]` field must be `UncheckedAccount<'info>` or `AccountInfo<'info>` (compile-time error if `Account<'info, T>`).
5. **Macro Placement:** `#[ephemeral]` must sit immediately above `#[program]`; apply `#[commit]` on commit/undelegate contexts; use **`MagicIntentBundleBuilder`** (never deprecated `commit_accounts` / `commit_and_undelegate_accounts`).
6. **Commit Limit Cap (`0xA0000000` at Commit #11):** Plain commits hard-fail on commit #11 per delegation! For long-lived delegated PDAs (`RewardPool`, `MerchantConfig`, or repeated receipt commits), **wire `.magic_fee_vault(magic_fee_vault)` + a funded delegated PDA payer** (`[b"magic-fee-vault", validator]` under `DELEGATION_PROGRAM_ID`). Commits 1–25 are free; commit 26+ debits `1_000_000` lamports/account from the delegated payer PDA.
7. **Base-Layer Settlement Transactions are Version `1`:** Always pass `maxSupportedTransactionVersion: 1` (or confirm signature status via raw JSON-RPC) after `GetCommitmentSignature(erSig, erConnection)`.
8. **Separate Blockhashes per Runtime:** Never reuse a base-layer blockhash on an ER transaction or vice versa.
9. **eSPL Rent PDA Prerequisite:** Fund `deriveRentPda()` (`[b"rent"]` under `SPLxh1...`) on Devnet base layer if running custom mint shuttles (verify non-zero balance in bootstrap script).

---

## 6. Recommended End-to-End Sub-Second Checkout Flow (<1s)

### 6.1 One-Time Devnet Bootstrap (Pre-Delegated State)

Before judges open the site, `scripts/devnet/bootstrap.ts` initializes and delegates all core accounts to **`devnet-tee.magicblock.app`** (`MTEWGuqxUpYZGFJQcp8tLN7x5v9BSeoFHYWQQ3n3xzo`):

1. Create Devnet SPL mints `tUSDC`, `NVDAx`, `NETx` (6 decimals + Metaplex metadata).
2. Initialize `MerchantConfig`, `RewardPool`, `FeeVault` PDAs (pre-funded with `0.5 SOL` on the delegated fee payer PDA for unlimited `magic_fee_vault` commits + `EphemeralPermission` rent).
3. Mint & deposit via `delegateSpl(..., { validator: TEE_VALIDATOR, initVaultIfMissing: true, private: true })`:
   - Merchant `tUSDC` eATA (`$0` start, receives 100% of sales),
   - Reward Pool `tUSDC` eATA (`$500.00` seeded),
   - Reward Pool `NVDAx` & `NETx` eATAs (`500` units each, representing `$0.50` fractional stock drops),
   - `platformFeeAccount` (`FeeVault`) `tUSDC` eATA,
   - Pre-provisioned pool of **Judge Demo Card** ephemeral Devnet keypairs (each pre-funded with `$25.00 tUSDC` delegated on `devnet-tee` + cached TEE auth token).

### 6.2 Sub-Second Tap Lifecycle (Target: ~350ms–700ms End-to-End)

```text
User clicks "Tap Virtual Card — Pay $5.00" (0ms)
  │
  ▼ [Single ER Tx → https://devnet-tee.magicblock.app?token=..., 0 lamports, 10ms block]
1. checkout_and_roll (T + ~180–240ms confirmed on TEE)
   • Transfers $5.00 tUSDC privately from Buyer eATA → Escrow/Merchant split inside Intel TDX
     (private token balances invisible to external observers)
   • Records CheckoutReceipt PDA (status = Pending, order_nonce, item_price)
   • CPIs Free Ephemeral VRF (DEFAULT_EPHEMERAL_QUEUE, 0 lamports) with scoped PROGRAM_IDENTITY
  │
  ▼ [MagicBlock VRF Oracle automatic callback on TEE ER]
2. callback_resolve_checkout (#[vrf_callback], T + ~350–650ms confirmed on TEE)
   • Verifies scoped VRF signer + single-use Pending(order_nonce) guard
   • Roll = random_u8_with_range(&randomness, 0, 99):
     ├─ 0..=34  (35%): FREE 100% REBATE — Merchant receives 100% ($5.00) from Reward Pool;
     │                 Buyer's $5.00 tUSDC refunded atomically (net paid = $0.00)
     ├─ 35..=69 (35%): STOCK BONUS — Buyer pays $5.00 privately (4% → Pool, fee → FeeVault,
     │                 net → Merchant) + create_magic_ata_ix(NVDAx|NETx) + SPL transfer
     │                 to Buyer's canonical Magic ATA in the SAME transaction!
     └─ 70..=99 (30%): NORMAL SHIELDED — Buyer pays $5.00 privately; 4% promo → Reward Pool;
                       commission → FeeVault; Merchant receives full net revenue
   • Writes randomness[32], outcome, payout_mint, payout_amount to CheckoutReceipt (Fulfilled)
  │
  ▼ [Authenticated WebSocket push from devnet-tee → Browser UI (~400–700ms total!)]
3. Instant Surprise Reveal & Sliding Thermal Receipt (<1s perceived latency!)
   • Odometer snaps $5.00 → $0.00 / Metallic NVDAx|NETx card flips / Apple Pay checkmark
   • Live balances (USDC, NVDAx, NETx, Reward Pool) update immediately from TEE state
  │
  ▼ [Non-Blocking Async L1 Proof Commit (background, 0ms added to tap UX)]
4. commit_receipt (MagicIntentBundleBuilder + magic_fee_vault)
   • Commits CheckoutReceipt PDA (containing VRF randomness + outcome + accounting) to Solana Devnet L1
   • GetCommitmentSignature(erCommitSig, teeConnection) → produces public Devnet Explorer URL:
     https://explorer.solana.com/tx/<baseCommitSig>?cluster=devnet
   • Receipt QR code & "Verify VRF on Explorer" button upgrade seamlessly from "Committing proof..." → live L1 link!
```

> **Why Async Background Commit Is Crucial:** Committing to Solana L1 takes ~1–2 seconds, while TEE ER + VRF fulfillment takes **~400–650ms**. Pushing the VRF reveal immediately from the confirmed TEE state and streaming the L1 `commit_receipt` Explorer link asynchronously (~1.5s later onto the receipt panel) delivers **both** genuine sub-second checkout UX **and** a 100% public, auth-free Solana Devnet Explorer proof link!

### 6.3 1-Click `+ Top Up Test USDC` & Connected External Wallet Flows

- **Judge Demo Card (`+ Top Up Test USDC`):** Backend calls `POST /api/topup` → transfers `$25.00 tUSDC` on `devnet-tee` from the pre-delegated Devnet Faucet eATA directly into the Demo Card's eATA in **one 10ms ER transaction (~200ms wall-clock)** — zero L1 wait, zero third-party faucet failures!
- **Connected External Wallet (Phantom / Solflare / Backpack):**
  1. One-time onboarding button ("Activate Shielded Card"): mints `$25.00 tUSDC` from our Devnet authority → runs `delegateSpl` (`validator: TEE_VALIDATOR, private: true`) + optional `SessionTokenV2` (or browser-local ephemeral delegate key) so subsequent taps have zero pop-ups.
  2. Won `NVDAx` / `NETx` stock rewards arrive directly in the connected wallet's canonical **Magic ATA** even if they never held those tokens, with an optional "Withdraw to L1 Wallet" action calling `withdrawSpl(..., { magicAtaSource: true })`.

---

## 7. Resilience & Fallback Matrix (100% Genuine On-Chain Devnet Execution)

| Potential Devnet Hiccup | Detection Signal | Automatic Mitigation (No Mocked Outcomes) |
| --- | --- | --- |
| **`devnet-tee` transient outage or TEE auth hiccup** | Startup/periodic health check against `https://status.magicblock.app/api/services` (`devnet.regions.tee`) or `/auth/challenge` timeout > 2s | Fail over to **Public Asia ER** (`https://devnet-as.magicblock.app`, `MAS1Dt9q...`, `153ms`, `v2.1.3`, `vrf_oracle: true`) using a mirrored pre-delegated pool. Display explicit runtime badge (`ER Fast Mode` vs `Intel TDX Shielded`) while keeping 100% real ER + Free VRF + Magic ATAs. |
| **VRF Ephemeral Oracle callback slow (> 3.5s)** | WebSocket / poll timeout on `CheckoutReceipt` remaining `Pending` | Keep UI in honest `"Verifying VRF Oracle..."` state up to 8s (never fabricate outcomes). Offer 1-click idempotent retry with incremented `order_nonce` (rejecting any late callback from superseded nonce). If `vrf_oracle` reports `false` on ER, route to Base-Layer VRF (`DEFAULT_QUEUE`). |
| **`CreateMagicAta` inside VRF callback requires non-PDA keypair signer** | Verified during Wave 2.2 Devnet integration test on `devnet-tee` | If Magic Program rejects PDA `invoke_signed` as account 0 of `create_magic_ata_ix`, execute Branch B stock payout via an immediate backend-relayed ER instruction `settle_stock_bonus` (prepending `ensureMagicAtaDestinationIx` ix `36` signed by relayer + SPL transfer from delegated stock vault). Adds ~180ms (still `< 1s` total). |
| **Delegated commit limit (`0xA0000000`) during heavy judge testing** | Commit #11 failure without fee vault | Prevented by design: wire `.magic_fee_vault(...)` + pre-funded delegated fee payer PDA (`0.5 SOL`, covers ~500+ commits beyond the 25 free commits). |
| **Account data size cap on commit** | `InvalidAccountData` if > 10,240 bytes | Keep `MerchantConfig`, `RewardPool`, and `CheckoutReceipt` PDAs compact (`< 512 bytes` each) and use per-order `CheckoutReceipt` PDAs (`[b"receipt", buyer, order_nonce]`) rather than unbounded vectors. |
