use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct RewardPool {
    pub merchant_config: Pubkey,      // 32
    pub tracked_pool_usdc: u64,       // 8  — Live public mirror of Merchant Reward Pool tUSDC
    pub tracked_fee_vault_usdc: u64,  // 8  — Cumulative platformFeeAccount fees collected
    pub tracked_merchant_usdc: u64,   // 8  — Cumulative merchant net revenue settled
    pub tracked_nvdax_vault_raw: u64, // 8  — Remaining NVDAx vault base units
    pub tracked_netx_vault_raw: u64,  // 8  — Remaining NETx vault base units
    pub total_checkouts: u64,         // 8
    pub total_free_wins: u64,         // 8
    pub total_stock_nvdax_wins: u64,  // 8
    pub total_stock_netx_wins: u64,   // 8
    pub total_normal_paids: u64,      // 8
    pub total_rebates_paid_usdc: u64, // 8
    pub total_promo_inflow_usdc: u64, // 8
    pub total_volume_usdc: u64,       // 8
    pub last_updated_slot: u64,       // 8
    pub bump: u8,                     // 1  (total = 8 + 145 = 153)
}
