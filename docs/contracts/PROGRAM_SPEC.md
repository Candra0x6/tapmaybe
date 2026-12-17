# TapMaybe — Frozen On-Chain Program Specification (`programs/tapmaybe`)

> **Program Crate:** `tapmaybe` (`programs/tapmaybe`)  
> **Toolchain Pin (Mandatory — Verified on Local `anchor-cli 1.0.1` + `rustc 1.89.0`):**
> - `anchor-lang = { version = "=1.0.3", features = ["init-if-needed"] }`
> - `anchor-spl = { version = "=1.0.3", features = ["token", "associated_token"] }`
> - `ephemeral-rollups-sdk = { version = "=0.18.2", features = ["anchor", "access-control", "vrf"] }`
> **Target Network:** Solana Devnet + MagicBlock Intel TDX PER (`devnet-tee.magicblock.app`) with hot-standby Asia ER (`devnet-as.magicblock.app`) & Base L1 VRF fallback  
> **Owner:** `solana-eng` (implementation) · `architect` (frozen spec)

---

## 1. External Program IDs & Constants (Verified Live on Devnet)

| Constant | Address | Role |
| --- | --- | --- |
| `DELEGATION_PROGRAM_ID` | `DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh` | MagicBlock L1 Delegation & `magic-fee-vault` PDA owner |
| `PERMISSION_PROGRAM_ID` | `ACLseoPoyC3cBqoUtkbjZ4aDrkurZW86v19pXz2XQnp1` | MagicBlock PER Ephemeral Permission Program |
| `ESPL_PROGRAM_ID` | `SPLxh1LVZzEkX99H6rqYizhytLWPZVV296zyYDPagv2` | Ephemeral SPL Token & Magic ATA (`ix 36`) |
| `VRF_PROGRAM_ID` | `Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz` | MagicBlock VRF Program |
| `DEFAULT_EPHEMERAL_QUEUE` | `5hBR571xnXppuCPveTrctfTU7tJLSN94nq7kv7FRK5Tc` | **FREE (`0` lamports)** ER/PER VRF Oracle Queue |
| `DEFAULT_QUEUE` | `Cuj97ggrhhidhbu39TijNVqE74xvKJ69gDervRUXAxGh` | Base-Layer Solana Devnet VRF Queue (Emergency Fallback 2) |
| `TEE_VALIDATOR` | `MTEWGuqxUpYZGFJQcp8tLN7x5v9BSeoFHYWQQ3n3xzo` | Primary Intel TDX PER Validator (`devnet-tee.magicblock.app`) |
| `ASIA_ER_VALIDATOR` | `MAS1Dt9qreoRMQ14YQuhg8UTZMMzDdKhmkZMECCzk57` | Fallback 1 Asia ER Validator (`devnet-as.magicblock.app`) |
| `TOKEN_PROGRAM_ID` | `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA` | Standard SPL Token Program (used for `tUSDC`, `NVDAx`, `NETx`) |
| `PROGRAM_IDENTITY` | `program_identity_pubkey(&crate::ID)` | Compile-time scoped VRF identity (`ephemeral-rollups-sdk =0.18.2`) |

### Mandatory Anchor `1.0.3` + SDK `0.18.2` Compile Rules
1. Place `#[ephemeral]` directly above `#[program]`.
2. In Anchor `1.0.x`, `CpiContext::new` and `CpiContext::new_with_signer` take **`Pubkey`** as the first argument (`ctx.accounts.token_program.key()`), **NOT** `AccountInfo`.
3. Every field marked `#[account(mut, del, ...)]` inside a `#[delegate]` context MUST have type `UncheckedAccount<'info>` (using `Account<'info, T>` fails to compile).
4. Decorate the VRF fulfillment context with **`#[vrf_callback]`** and **NEVER** manually add a `vrf_program_identity` field or hardcode legacy `9irBy75QS2BN81FUgXuHcjqceJJRuc9oDkAe8TKVvvAw`.
5. Use `create_request_randomness_ix_const(params, PROGRAM_IDENTITY)` (NOT deprecated `create_request_randomness_ix`).
6. Use `MagicIntentBundleBuilder` + `.magic_fee_vault(...)` in `commit_receipt` (NEVER deprecated `commit_accounts`, which hits error `0xA0000000` on commit #11).
7. Omit `"spl"` from `ephemeral-rollups-sdk` Cargo features to avoid `spl-associated-token-account-interface` version conflicts.

---

## 2. PDA Seeds & Account Schemas

### 2.1 PDA Derivation Table

| Account / Signer | Seeds | Owner | Delegated to ER? | Size (Bytes) |
| --- | --- | --- | --- | --- |
| **`MerchantConfig`** | `[b"merchant", authority.key().as_ref(), &[seed_tag]]` | `tapmaybe` | **No** (read-only on L1; ER auto-clones read-only accounts) | `480` (`8 + 472`) |
| **`RewardPool`** | `[b"reward_pool", merchant_config.key().as_ref()]` | `tapmaybe` | **Yes** (`seed_tag 0 -> TEE`, `1 -> Asia ER`, `2 -> L1`) | `153` (`8 + 145`) |
| **`CheckoutSession`** | `[b"session", merchant_config.key().as_ref(), buyer.key().as_ref()]` | `tapmaybe` | **Yes** (same validator as its `MerchantConfig` rail) | `316` (`8 + 308`) |
| **`vault_authority`** *(Signer PDA)* | `[b"vault_auth", merchant_config.key().as_ref()]` | System | **No** (empty signer PDA; SPL delegate for vaults on ER) | `0` |
| **`er_fee_payer`** *(Commit Payer PDA)* | `[b"er_fee_payer", merchant_config.key().as_ref()]` | System / Delegated | **Yes** (pre-funded with `0.5 SOL` for unlimited `magic_fee_vault` commits) | `0` |

> **Why `seed_tag: u8`?** A single deployed Program ID cleanly hosts three non-colliding operational rails:
> - `seed_tag = 0` → Primary **Intel TDX PER** (`devnet-tee.magicblock.app`)
> - `seed_tag = 1` → Hot-Standby **Asia ER** (`devnet-as.magicblock.app`)
> - `seed_tag = 2` → Emergency **Base Devnet L1 VRF** (`rpc.magicblock.app/devnet`)

---

### 2.2 Account Struct Definitions (Exact Rust Layouts)

#### A. `MerchantConfig` (`480` bytes total, including 8-byte Anchor discriminator)

```rust
#[account]
#[derive(InitSpace)]
pub struct MerchantConfig {
    pub authority: Pubkey,                // 32 — Admin / relayer bootstrap authority
    pub seed_tag: u8,                     // 1  — 0=tee_per, 1=er_asia, 2=devnet_l1
    pub usdc_mint: Pubkey,                // 32 — Devnet tUSDC mint (6 decimals)
    pub nvdax_mint: Pubkey,               // 32 — Devnet NVDAx mint (NVIDIA Corp., 6 decimals)
    pub netx_mint: Pubkey,                // 32 — Devnet NETx mint (Cloudflare, Inc., 6 decimals)
    pub merchant_wallet: Pubkey,          // 32 — Coffee shop owner pubkey
    pub platform_fee_account: Pubkey,     // 32 — Fee Vault owner pubkey (registered in Blitz PoW)
    pub escrow_usdc_ata: Pubkey,          // 32 — Pre-VRF escrow tUSDC eATA (delegate = vault_authority)
    pub reward_pool_usdc_ata: Pubkey,     // 32 — Merchant Reward Pool tUSDC eATA (delegate = vault_authority)
    pub merchant_usdc_ata: Pubkey,        // 32 — Merchant revenue tUSDC eATA
    pub fee_vault_usdc_ata: Pubkey,       // 32 — platformFeeAccount tUSDC eATA
    pub nvdax_vault_ata: Pubkey,          // 32 — Stock bonus NVDAx eATA (delegate = vault_authority)
    pub netx_vault_ata: Pubkey,           // 32 — Stock bonus NETx eATA (delegate = vault_authority)
    pub promo_bps: u16,                   // 2  — 400 (4.00% promo split -> RewardPool)
    pub platform_fee_bps: u16,            // 2  — 100 (1.00% protocol fee -> platformFeeAccount)
    pub free_threshold: u8,               // 1  — 35 (rolls 0..=34 => 35% 100% Free Rebate)
    pub stock_threshold: u8,              // 1  — 70 (rolls 35..=69 => 35% Stock; 70..=99 => 30% Normal)
    pub stock_bonus_value_micro_usd: u64, // 8  — 500_000 ($0.50 USD display value)
    pub nvdax_payout_raw: u64,            // 8  — 3_571 (0.003571 NVDAx @ $140.00/sh)
    pub netx_payout_raw: u64,             // 8  — 4_347 (0.004347 NETx @ $115.00/sh)
    pub menu_prices: [u64; 3],            // 24 — [5_000_000, 6_000_000, 4_000_000]
    pub vault_authority_bump: u8,         // 1
    pub bump: u8,                         // 1
    pub reserved: [u8; 31],               // 31 — Future upgrade padding (total = 8 + 472 = 480)
}
```

#### B. `RewardPool` (`153` bytes total — Delegated to ER, Committed on L1)

```rust
#[account]
#[derive(InitSpace)]
pub struct RewardPool {
    pub merchant_config: Pubkey,          // 32
    pub tracked_pool_usdc: u64,           // 8  — Live public mirror of Merchant Reward Pool tUSDC
    pub tracked_fee_vault_usdc: u64,      // 8  — Cumulative platformFeeAccount fees collected
    pub tracked_merchant_usdc: u64,       // 8  — Cumulative merchant net revenue settled
    pub tracked_nvdax_vault_raw: u64,     // 8  — Remaining NVDAx vault base units
    pub tracked_netx_vault_raw: u64,      // 8  — Remaining NETx vault base units
    pub total_checkouts: u64,             // 8
    pub total_free_wins: u64,             // 8
    pub total_stock_nvdax_wins: u64,      // 8
    pub total_stock_netx_wins: u64,       // 8
    pub total_normal_paids: u64,          // 8
    pub total_rebates_paid_usdc: u64,     // 8
    pub total_promo_inflow_usdc: u64,     // 8
    pub total_volume_usdc: u64,           // 8
    pub last_updated_slot: u64,           // 8
    pub bump: u8,                         // 1  (total = 8 + 145 = 153)
}
```

#### C. `CheckoutSession` (`316` bytes total — Delegated Per Buyer, Committed Per Tap)

```rust
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
#[repr(u8)]
pub enum CheckoutStatus {
    Idle = 0,
    PendingVrf = 1,
    Fulfilled = 2,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
#[repr(u8)]
pub enum OutcomeType {
    None = 0,
    FreeRebate = 1,   // Branch A (0..=34): 100% Free Rebate from Reward Pool
    StockNvdax = 2,   // Branch B1 (35..=69, even byte): +$0.50 NVDAx via Magic ATA
    StockNetx = 3,    // Branch B2 (35..=69, odd byte): +$0.50 NETx via Magic ATA
    NormalPaid = 4,   // Branch C (70..=99): Shielded Paid + 4% promo to Pool
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq)]
#[repr(u8)]
pub enum StockTicker {
    Nvdax = 0,
    Netx = 1,
}

#[account]
#[derive(InitSpace)]
pub struct CheckoutSession {
    pub merchant_config: Pubkey,          // 32
    pub buyer: Pubkey,                    // 32 — Buyer wallet (Demo Card or Connected Wallet)
    pub session_delegate: Pubkey,         // 32 — Optional delegated signer for popup-free taps
    pub order_nonce: u64,                 // 8  — Strictly monotonic order ID (1, 2, 3...)
    pub status: CheckoutStatus,           // 1  — Idle | PendingVrf | Fulfilled
    pub vrf_requested: bool,              // 1  — Prevents duplicate VRF CPI for same nonce
    pub pending_item_id: u8,              // 1  — 1=Iced Latte, 2=Matcha, 3=Croissant
    pub pending_price_usdc: u64,          // 8  — Locked escrow amount
    pub pending_created_slot: u64,        // 8  — Slot guard for cancel_stale_checkout
    pub last_order_nonce: u64,            // 8  — Nonce of latest fulfilled checkout
    pub last_item_id: u8,                 // 1
    pub last_item_price_usdc: u64,        // 8
    pub last_buyer_paid_usdc: u64,        // 8  — 0 on FreeRebate, price on Stock/Normal
    pub last_rebate_usdc: u64,            // 8  — price on FreeRebate, 0 otherwise
    pub last_promo_to_pool_usdc: u64,     // 8  — 0 on FreeRebate, 4% on Stock/Normal
    pub last_platform_fee_usdc: u64,      // 8  — 1% on all branches
    pub last_merchant_net_usdc: u64,      // 8  — 99% on FreeRebate, 95% on Stock/Normal
    pub last_outcome: OutcomeType,        // 1
    pub last_vrf_roll: u8,                // 1  — Deterministic roll 0..=99
    pub last_vrf_randomness: [u8; 32],    // 32 — Raw 32-byte MagicBlock VRF proof
    pub last_stock_mint: Pubkey,          // 32 — Pubkey::default() if not Stock outcome
    pub last_stock_amount_raw: u64,       // 8
    pub last_stock_value_micro_usd: u64,  // 8
    pub last_stock_settled: bool,         // 1  — true if transferred in callback or settle_stock_bonus
    pub last_settled_slot: u64,           // 8
    pub last_settled_at: i64,             // 8
    pub total_taps: u32,                  // 4
    pub total_free_wins: u32,             // 4
    pub total_stock_wins: u32,            // 4
    pub total_nvdax_won_raw: u64,         // 8
    pub total_netx_won_raw: u64,          // 8
    pub bump: u8,                         // 1  (total = 8 + 308 = 316)
}
```

---

## 3. Exact Accounting Invariants (Zero-Drift Arithmetic)

All math uses checked integer arithmetic (`u128` intermediates where multiplying, `.checked_add` / `.checked_sub` everywhere).

Given `price = menu_prices[(item_id - 1) as usize]` (`5_000_000`, `6_000_000`, or `4_000_000`):
- `platform_fee = (price as u128 * platform_fee_bps as u128 / 10_000) as u64` (`1.00%`: `$0.05` / `$0.06` / `$0.04`)
- `promo_cut = (price as u128 * promo_bps as u128 / 10_000) as u64` (`4.00%`: `$0.20` / `$0.24` / `$0.16`)

### Branch A — `100% Free Rebate` (`roll < free_threshold` AND `pool_balance >= price`)
1. `Escrow -> Buyer`: **`price`** (Buyer net paid = **`0`**, `rebate = price`).
2. `RewardPool -> Merchant`: **`price - platform_fee`** (`99%` net; gross sale `100%` covered).
3. `RewardPool -> FeeVault (platformFeeAccount)`: **`platform_fee`** (`1%`).
4. **Conservation Check:**
   - Escrow delta = `-price`; Buyer delta = `0` (net across checkout + callback); RewardPool delta = `-price`; Merchant delta = `+(price - platform_fee)`; FeeVault delta = `+platform_fee`.
   - Sum of all deltas = **`0`**.
5. **Solvent Pool Fallback Guard:** Read live SPL amount at bytes `[64..72]` of `reward_pool_usdc_ata` and verify `live_pool_amount >= price && reward_pool.tracked_pool_usdc >= price`. If false, degrade gracefully into Branch B (if stock vault funded) or Branch C — **never panic or underflow**.

### Branch B — `Fractional Stock Bonus` (`free_threshold <= roll < stock_threshold`, or degraded from Branch A)
1. Ticker selection: `if randomness[1] & 1 == 0 { NVDAx } else { NETx }`.
   - Check live SPL amount of chosen stock vault (`>= payout_raw`). If chosen vault empty, try alternate ticker; if both empty, degrade cleanly to Branch C.
2. `Escrow -> RewardPool`: **`promo_cut`** (`4%`).
3. `Escrow -> FeeVault (platformFeeAccount)`: **`platform_fee`** (`1%`).
4. `Escrow -> Merchant`: **`price - promo_cut - platform_fee`** (`95%`).
5. **Conservation Check (USDC):** `merchant_net + promo_cut + platform_fee == price`. Exact to `10^-6 USDC`.
6. **Stock Delivery (Zero-Failure Magic ATA Rule):**
   - Verify `buyer_stock_ata` equals the canonical ATA for `(checkout_session.buyer, stock_mint)` via PDA derivation.
   - If `buyer_stock_ata.data_len() == 165 && *buyer_stock_ata.owner == TOKEN_PROGRAM_ID`:
     - Transfer `payout_raw` immediately from `stock_vault_ata -> buyer_stock_ata` signed by `vault_authority` PDA.
     - Set `last_stock_settled = true`; decrement `tracked_{nvdax|netx}_vault_raw`; increment `session.total_{nvdax|netx}_won_raw`.
   - Else (buyer's first-ever win of this ticker; Magic ATA not materialized yet):
     - Set `last_stock_settled = false`, store `last_stock_mint`, `last_stock_amount_raw = payout_raw`, `last_stock_value_micro_usd = 500_000`.
     - Backend relayer immediately executes atomic ER tx `[ensureMagicAtaDestinationIx (ix 36), settle_stock_bonus]`.

### Branch C — `Normal Shielded Paid` (`roll >= stock_threshold`, or degraded from B)
1. `Escrow -> RewardPool`: **`promo_cut`** (`4%`).
2. `Escrow -> FeeVault (platformFeeAccount)`: **`platform_fee`** (`1%`).
3. `Escrow -> Merchant`: **`price - promo_cut - platform_fee`** (`95%`).
4. **Conservation Check:** `merchant_net + promo_cut + platform_fee == price`.

---

## 4. Instruction Specification (All 12 Program Instructions)

| # | Instruction | Runtime | Signers | Summary |
| --- | --- | --- | --- | --- |
| 1 | `initialize_merchant` | L1 Base | `authority` | Creates `MerchantConfig` + `RewardPool` PDAs, validates BPS (`promo_bps + platform_fee_bps <= 2_500`), validates VRF bounds (`free_threshold <= stock_threshold <= 100`), stores mints & vault ATAs. |
| 2 | `fund_reward_pool` | L1 or ER | `funder` | Transfers `amount_usdc > 0` from `funder_usdc_ata -> reward_pool_usdc_ata`; increments `reward_pool.tracked_pool_usdc`. |
| 3 | `fund_stock_vault` | L1 or ER | `funder` | Transfers `amount_raw > 0` of `NVDAx` or `NETx` into its vault ATA; increments `tracked_{nvdax|netx}_vault_raw`. |
| 4 | `delegate_pool` | L1 Base | `authority` | `#[delegate]` instruction: delegates `RewardPool` PDA (and optionally `er_fee_payer` PDA) to `validator: Pubkey` (`TEE_VALIDATOR` or `ASIA_ER_VALIDATOR`) with `commit_frequency_ms: 0` (explicit commits). |
| 5 | `init_session` | L1 Base | `payer`, `buyer` | Initializes `CheckoutSession` PDA (`status = Idle`, `order_nonce = 0`, `session_delegate`). Idempotent via `init_if_needed` (updates `session_delegate` only when `status != PendingVrf`). |
| 6 | `delegate_session` | L1 Base | `payer` | `#[delegate]` instruction: delegates `CheckoutSession` PDA (`UncheckedAccount`, `#[account(mut, del, seeds = [...])]`) to `validator: Pubkey`. |
| 7 | `create_checkout` | ER / PER (or L1) | `authority` (`buyer` or `session_delegate`) | Validates `item_id in 1..=3`, verifies `session.status != PendingVrf`, increments `order_nonce`, transfers `price` from `buyer_usdc_ata -> escrow_usdc_ata`, sets `status = PendingVrf`, `vrf_requested = false`, `pending_created_slot = clock.slot`. Emits `CheckoutCreatedEvent`. |
| 8 | `request_vrf_roll` | ER / PER (or L1) | `payer` | `#[vrf]` instruction bundled atomically right after `create_checkout` in the **same tx**. Verifies `status == PendingVrf && !vrf_requested`, validates `oracle_queue == DEFAULT_EPHEMERAL_QUEUE || DEFAULT_QUEUE`, builds `create_request_randomness_ix_const` with `callback_discriminator = VrfCallback::DISCRIMINATOR`, `callback_args = order_nonce.to_le_bytes()`, and all 14 callback account metas, calls `ctx.accounts.invoke_signed_vrf(&payer, &ix)?`. Sets `vrf_requested = true`. |
| 9 | `vrf_callback` | ER / PER (or L1) | `vrf_program_identity` *(auto-injected by `#[vrf_callback]`)* | Receives `(randomness: [u8; 32], expected_nonce: u64)`. Verifies `session.status == PendingVrf && session.order_nonce == expected_nonce`. Computes `roll = vrf::rnd::random_u8_with_range(&randomness, 0, 99)`. Executes Branch A/B/C accounting & SPL transfers via `vault_authority` PDA. Updates `CheckoutSession` (`Fulfilled`) & `RewardPool`. Emits `CheckoutResolvedEvent`. |
| 10 | `settle_stock_bonus` | ER / PER (or L1) | `payer` | Permissionless once `vrf_callback` recorded a stock win (`status == Fulfilled && !last_stock_settled && last_outcome in [StockNvdax, StockNetx]`). Verifies `buyer_stock_ata` is canonical ATA for `(session.buyer, session.last_stock_mint)` and is initialized (created in ix 0 of same ER tx via eSPL ix `36`!). Transfers `last_stock_amount_raw` via `vault_authority` PDA, sets `last_stock_settled = true`, updates vault/session counters. Emits `StockSettledEvent`. |
| 11 | `commit_receipt` | ER / PER | `payer` | `#[commit]` instruction: calls `MagicIntentBundleBuilder::new(payer, magic_context, magic_program).commit(&[checkout_session, reward_pool]).magic_fee_vault(magic_fee_vault).build_and_invoke()?`. Emits `ReceiptCommittedEvent`. |
| 12 | `cancel_stale_checkout` | ER / PER (or L1) | `authority` (`buyer`, `session_delegate`, or `merchant_config.authority`) | Safety escape hatch if a VRF oracle ever fails to call back. Requires `status == PendingVrf` AND `clock.slot >= pending_created_slot + 400` (~4s on 10ms ER, ~160s on L1, or explicit admin override on L1 after 20 slots). Refunds `pending_price_usdc` from `escrow_usdc_ata -> buyer_usdc_ata`, resets `status = Idle`. |

### Detailed Context Notes for Critical Instructions

#### `request_vrf_roll` Callback Account Metas (Exact Order Must Match `VrfCallback` Struct!)
`VrfCallback` has `#[vrf_callback]` which injects `vrf_program_identity` as **account index 0**. Therefore `accounts_metas` inside `RequestRandomnessParams` passes the **14 remaining accounts** in exact order:
1. `merchant_config` (readonly)
2. `reward_pool` (writable)
3. `checkout_session` (writable)
4. `vault_authority` (readonly)
5. `escrow_usdc_ata` (writable)
6. `buyer_usdc_ata` (writable)
7. `merchant_usdc_ata` (writable)
8. `reward_pool_usdc_ata` (writable)
9. `fee_vault_usdc_ata` (writable)
10. `nvdax_vault_ata` (writable)
11. `netx_vault_ata` (writable)
12. `buyer_nvdax_ata` (writable)
13. `buyer_netx_ata` (writable)
14. `token_program` (readonly)

> **Stack Safety Mandate:** Use `Box<Account<'info, MerchantConfig>>`, `Box<Account<'info, RewardPool>>`, `Box<Account<'info, CheckoutSession>>`, and `UncheckedAccount<'info>` for the token accounts inside `VrfCallback` (validating every token account key against `merchant_config` or canonical ATA derivation + `owner == TOKEN_PROGRAM_ID` in handler logic). This keeps SBF stack usage well below Solana's `4,096`-byte frame cap AND prevents Anchor deserialization crashes when `buyer_nvdax_ata` / `buyer_netx_ata` is uninitialized before the first stock win.

---

## 5. Error Codes (`TapMaybeError`)

```rust
#[error_code]
pub enum TapMaybeError {
    #[msg("Invalid menu item ID (expected 1, 2, or 3)")]
    InvalidMenuItem,
    #[msg("Invalid basis points configuration")]
    InvalidBpsConfig,
    #[msg("Invalid VRF probability thresholds")]
    InvalidVrfThresholds,
    #[msg("Checkout session already has a pending VRF request")]
    CheckoutAlreadyPending,
    #[msg("Checkout session is not awaiting a VRF roll")]
    CheckoutNotPending,
    #[msg("VRF request already dispatched for current order nonce")]
    VrfAlreadyRequested,
    #[msg("VRF callback nonce does not match active checkout order")]
    StaleVrfNonce,
    #[msg("Unsupported VRF oracle queue")]
    InvalidOracleQueue,
    #[msg("Unauthorized checkout signer")]
    UnauthorizedSigner,
    #[msg("Invalid vault or token account address")]
    InvalidTokenAccount,
    #[msg("No unsettled stock bonus available for this session")]
    NoPendingStockBonus,
    #[msg("Checkout is not stale yet; wait before cancelling")]
    CheckoutNotStale,
    #[msg("Arithmetic overflow or underflow")]
    MathOverflow,
    #[msg("Funding amount must be greater than zero")]
    ZeroAmount,
}
```

---

## 6. Anchor Events (Indexed for Explorer & Receipt Proof)

```rust
#[event]
pub struct CheckoutCreatedEvent {
    pub merchant_config: Pubkey,
    pub buyer: Pubkey,
    pub order_nonce: u64,
    pub item_id: u8,
    pub price_usdc: u64,
    pub slot: u64,
}

#[event]
pub struct CheckoutResolvedEvent {
    pub merchant_config: Pubkey,
    pub buyer: Pubkey,
    pub order_nonce: u64,
    pub item_id: u8,
    pub outcome: u8,
    pub vrf_roll: u8,
    pub vrf_randomness: [u8; 32],
    pub item_price_usdc: u64,
    pub buyer_paid_usdc: u64,
    pub rebate_usdc: u64,
    pub promo_to_pool_usdc: u64,
    pub platform_fee_usdc: u64,
    pub merchant_net_usdc: u64,
    pub stock_mint: Pubkey,
    pub stock_amount_raw: u64,
    pub stock_settled: bool,
    pub pool_balance_after: u64,
    pub slot: u64,
}

#[event]
pub struct StockSettledEvent {
    pub buyer: Pubkey,
    pub order_nonce: u64,
    pub stock_mint: Pubkey,
    pub stock_amount_raw: u64,
    pub destination_ata: Pubkey,
    pub slot: u64,
}

#[event]
pub struct ReceiptCommittedEvent {
    pub buyer: Pubkey,
    pub order_nonce: u64,
    pub outcome: u8,
    pub vrf_roll: u8,
    pub vrf_randomness: [u8; 32],
    pub slot: u64,
}
```

---

## 7. Devnet Deployment & Bootstrap Script Specification (`scripts/devnet/bootstrap.ts`)

`solana-eng` owns `scripts/devnet/bootstrap.ts` which must be **idempotent** and produce `scripts/devnet/deployment.json` (public addresses only) plus a local gitignored `.env.local` block containing the generated Devnet Demo Pool keypairs.

### Exact Bootstrap Steps
1. **Verify Relayer Wallet SOL:** Confirm Devnet authority wallet (`>= 3.0 SOL` on `https://rpc.magicblock.app/devnet`). Verify `deriveRentPda()` under `SPLxh1...` is funded on Devnet.
2. **Deploy Program:** `anchor build && anchor deploy --provider.cluster devnet` using local `anchor-cli 1.0.1`. Sync generated IDL to `packages/shared/src/idl/tapmaybe.json`.
3. **Create Standard SPL Mints (6 decimals + Metaplex Metadata):**
   - `tUSDC` — Name `"TapMaybe Test USDC"`, Symbol `"USDC"`
   - `NVDAx` — Name `"NVIDIA xStock (Devnet)"`, Symbol `"NVDAx"`
   - `NETx` — Name `"Cloudflare xStock (Devnet)"`, Symbol `"NETx"`
   - Initialize eSPL global vaults for all three mints via Private Payments API (`POST /v1/spl/initialize-mint`, `cluster: "devnet-private"`) or `@magicblock-labs/ephemeral-rollups-sdk`.
4. **Create Distinct System Keypairs (Clear Proof-of-Work Separation):**
   - `merchant_wallet` (coffee shop recipient)
   - `platform_fee_account` (**Fee Vault** registered on `build.magicblock.app`)
   - `pool_owner` (owns `reward_pool_usdc_ata`, `nvdax_vault_ata`, `netx_vault_ata`)
   - `escrow_owner` (owns `escrow_usdc_ata`)
   - `faucet_owner` (owns `faucet_usdc_ata` seeded with `$10,000.00 tUSDC` for instant ER 1-click top-ups)
5. **Bootstrap All 3 Rails (`seed_tag = 0` TEE PER, `seed_tag = 1` Asia ER, `seed_tag = 2` Base L1):**
   - For `seed_tag = 0` (`TEE_VALIDATOR = MTEWGuqx...`) and `seed_tag = 1` (`ASIA_ER_VALIDATOR = MAS1Dt9q...`):
     1. Call `initialize_merchant(seed_tag, promo_bps = 400, platform_fee_bps = 100, free_threshold = 35, stock_threshold = 70, stock_bonus_value = 500_000, nvdax_payout_raw = 3_571, netx_payout_raw = 4_347, menu_prices = [5_000_000, 6_000_000, 4_000_000])`.
     2. Fund `er_fee_payer` PDA with `0.5 SOL` (covers 500+ commits beyond 25 free commits).
     3. Call `delegate_pool(validator)` to delegate `RewardPool` + `er_fee_payer` to the target validator.
     4. Mint & delegate system vault eATAs via `delegateSpl(..., { validator, initVaultIfMissing: true, private: seed_tag === 0 })`:
        - `faucet_usdc_ata`: `$10,000.00 tUSDC`
        - `reward_pool_usdc_ata`: `$0` initial → funded via `fund_reward_pool($500.00)` on ER so `tracked_pool_usdc === 500_000_000`
        - `nvdax_vault_ata`: `$0` initial → funded via `fund_stock_vault(Nvdax, 5_000_000)` (`5.0 NVDAx` = ~1,400 drops!) on ER
        - `netx_vault_ata`: `$0` initial → funded via `fund_stock_vault(Netx, 5_000_000)` (`5.0 NETx` = ~1,150 drops!) on ER
        - `escrow_usdc_ata`, `merchant_usdc_ata`, `fee_vault_usdc_ata`: `1` micro-unit or initialized & delegated on ER
     5. Execute ER-side `spl_token::approve(..., delegate = vault_authority_pda, amount = u64::MAX)` on `escrow_usdc_ata`, `reward_pool_usdc_ata`, `nvdax_vault_ata`, and `netx_vault_ata`!
   - For `seed_tag = 2` (`devnet_l1`):
     - Same `initialize_merchant`, `fund_reward_pool($250.00)`, `fund_stock_vault`, and L1 `spl_token::approve` (no delegation).
6. **Pre-Provision 16 Judge Demo Card Keypairs:**
   - Generate 16 Devnet keypairs (`demo_card_0`..`demo_card_15`).
   - For each card: call `init_session` + `delegate_session` on both `seed_tag = 0` (TEE) and `seed_tag = 1` (Asia ER), plus `init_session` on `seed_tag = 2` (L1), and seed `$25.00 tUSDC` via `delegateSpl(..., private: true)` on TEE (and `$25.00 tUSDC` on fallback rails).
   - **Important:** Do **NOT** create `NVDAx` or `NETx` ATAs for demo cards ahead of time — leaving them absent proves Magic ATA zero-rent creation live on the very first Branch B win!
7. **Run Smoke Verification (`scripts/devnet/verify-pow.ts`):**
   - Execute 1 real tap on `devnet-tee`, verify VRF callback fulfillment, verify `commit_receipt` L1 Explorer URL, and verify `platformFeeAccount` balance incremented!
