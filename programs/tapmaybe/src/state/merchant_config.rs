use anchor_lang::prelude::*;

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
