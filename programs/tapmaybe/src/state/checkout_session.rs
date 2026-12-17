use anchor_lang::prelude::*;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
#[repr(u8)]
pub enum CheckoutStatus {
    Idle,
    PendingVrf,
    Fulfilled,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
#[repr(u8)]
pub enum OutcomeType {
    None,
    FreeRebate, // Branch A (0..=34): 100% Free Rebate from Reward Pool
    StockNvdax, // Branch B1 (35..=69, even byte): +$0.50 NVDAx via Magic ATA
    StockNetx,  // Branch B2 (35..=69, odd byte): +$0.50 NETx via Magic ATA
    NormalPaid, // Branch C (70..=99): Shielded Paid + 4% promo to Pool
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq)]
#[repr(u8)]
pub enum StockTicker {
    Nvdax,
    Netx,
}

#[account]
#[derive(InitSpace)]
pub struct CheckoutSession {
    pub merchant_config: Pubkey,         // 32
    pub buyer: Pubkey,                   // 32 — Buyer wallet (Demo Card or Connected Wallet)
    pub session_delegate: Pubkey,        // 32 — Optional delegated signer for popup-free taps
    pub order_nonce: u64,                // 8  — Strictly monotonic order ID (1, 2, 3...)
    pub status: CheckoutStatus,          // 1  — Idle | PendingVrf | Fulfilled
    pub vrf_requested: bool,             // 1  — Prevents duplicate VRF CPI for same nonce
    pub pending_item_id: u8,             // 1  — 1=Iced Latte, 2=Matcha, 3=Croissant
    pub pending_price_usdc: u64,         // 8  — Locked escrow amount
    pub pending_created_slot: u64,       // 8  — Slot guard for cancel_stale_checkout
    pub last_order_nonce: u64,           // 8  — Nonce of latest fulfilled checkout
    pub last_item_id: u8,                // 1
    pub last_item_price_usdc: u64,       // 8
    pub last_buyer_paid_usdc: u64,       // 8  — 0 on FreeRebate, price on Stock/Normal
    pub last_rebate_usdc: u64,           // 8  — price on FreeRebate, 0 otherwise
    pub last_promo_to_pool_usdc: u64,    // 8  — 0 on FreeRebate, 4% on Stock/Normal
    pub last_platform_fee_usdc: u64,     // 8  — 1% on all branches
    pub last_merchant_net_usdc: u64,     // 8  — 99% on FreeRebate, 95% on Stock/Normal
    pub last_outcome: OutcomeType,       // 1
    pub last_vrf_roll: u8,               // 1  — Deterministic roll 0..=99
    pub last_vrf_randomness: [u8; 32],   // 32 — Raw 32-byte MagicBlock VRF proof
    pub last_stock_mint: Pubkey,         // 32 — Pubkey::default() if not Stock outcome
    pub last_stock_amount_raw: u64,      // 8
    pub last_stock_value_micro_usd: u64, // 8
    pub last_stock_settled: bool,        // 1  — true if transferred in callback or settle_stock_bonus
    pub last_settled_slot: u64,          // 8
    pub last_settled_at: i64,            // 8
    pub total_taps: u32,                 // 4
    pub total_free_wins: u32,            // 4
    pub total_stock_wins: u32,           // 4
    pub total_nvdax_won_raw: u64,        // 8
    pub total_netx_won_raw: u64,         // 8
    pub bump: u8,                        // 1  (total = 8 + 308 = 316)
}
