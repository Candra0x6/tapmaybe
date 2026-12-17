use anchor_lang::prelude::*;
use anchor_spl::associated_token::get_associated_token_address;
use anchor_spl::token::Mint;

use crate::constants::{MAX_TOTAL_BPS, MERCHANT_SEED, REWARD_POOL_SEED, VAULT_AUTH_SEED};
use crate::errors::TapMaybeError;
use crate::state::{MerchantConfig, RewardPool};

#[derive(Accounts)]
#[instruction(seed_tag: u8)]
pub struct InitializeMerchant<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        init,
        payer = authority,
        space = 8 + MerchantConfig::INIT_SPACE,
        seeds = [MERCHANT_SEED, authority.key().as_ref(), &[seed_tag]],
        bump,
    )]
    pub merchant_config: Box<Account<'info, MerchantConfig>>,

    #[account(
        init,
        payer = authority,
        space = 8 + RewardPool::INIT_SPACE,
        seeds = [REWARD_POOL_SEED, merchant_config.key().as_ref()],
        bump,
    )]
    pub reward_pool: Box<Account<'info, RewardPool>>,

    /// CHECK: Empty signer PDA used as SPL delegate for vault token accounts
    #[account(
        seeds = [VAULT_AUTH_SEED, merchant_config.key().as_ref()],
        bump,
    )]
    pub vault_authority: UncheckedAccount<'info>,

    pub usdc_mint: Box<Account<'info, Mint>>,
    pub nvdax_mint: Box<Account<'info, Mint>>,
    pub netx_mint: Box<Account<'info, Mint>>,

    /// CHECK: Merchant coffee shop revenue recipient wallet
    pub merchant_wallet: UncheckedAccount<'info>,
    /// CHECK: Distinct platformFeeAccount (Fee Vault owner registered in Blitz PoW)
    pub platform_fee_account: UncheckedAccount<'info>,

    /// CHECK: Pre-VRF escrow tUSDC ATA (validated non-default)
    pub escrow_usdc_ata: UncheckedAccount<'info>,
    /// CHECK: Reward Pool tUSDC ATA (validated non-default)
    pub reward_pool_usdc_ata: UncheckedAccount<'info>,
    /// CHECK: Merchant revenue tUSDC ATA (validated canonical ATA)
    pub merchant_usdc_ata: UncheckedAccount<'info>,
    /// CHECK: platformFeeAccount tUSDC ATA (validated canonical ATA)
    pub fee_vault_usdc_ata: UncheckedAccount<'info>,
    /// CHECK: Stock bonus NVDAx vault ATA (validated non-default)
    pub nvdax_vault_ata: UncheckedAccount<'info>,
    /// CHECK: Stock bonus NETx vault ATA (validated non-default)
    pub netx_vault_ata: UncheckedAccount<'info>,

    pub system_program: Program<'info, System>,
}

#[allow(clippy::too_many_arguments)]
pub fn handler(
    ctx: Context<InitializeMerchant>,
    seed_tag: u8,
    promo_bps: u16,
    platform_fee_bps: u16,
    free_threshold: u8,
    stock_threshold: u8,
    stock_bonus_value_micro_usd: u64,
    nvdax_payout_raw: u64,
    netx_payout_raw: u64,
    menu_prices: [u64; 3],
) -> Result<()> {
    let total_bps = promo_bps
        .checked_add(platform_fee_bps)
        .ok_or(TapMaybeError::InvalidBpsConfig)?;
    require!(total_bps <= MAX_TOTAL_BPS, TapMaybeError::InvalidBpsConfig);

    require!(
        free_threshold <= stock_threshold && stock_threshold <= 100,
        TapMaybeError::InvalidVrfThresholds
    );

    require!(
        menu_prices.iter().all(|&p| p > 0) && nvdax_payout_raw > 0 && netx_payout_raw > 0,
        TapMaybeError::ZeroAmount
    );

    let usdc_mint_key = ctx.accounts.usdc_mint.key();
    let expected_merchant_ata =
        get_associated_token_address(&ctx.accounts.merchant_wallet.key(), &usdc_mint_key);
    let expected_fee_vault_ata =
        get_associated_token_address(&ctx.accounts.platform_fee_account.key(), &usdc_mint_key);

    require_keys_eq!(
        ctx.accounts.merchant_usdc_ata.key(),
        expected_merchant_ata,
        TapMaybeError::InvalidTokenAccount
    );
    require_keys_eq!(
        ctx.accounts.fee_vault_usdc_ata.key(),
        expected_fee_vault_ata,
        TapMaybeError::InvalidTokenAccount
    );
    require_keys_neq!(
        ctx.accounts.merchant_wallet.key(),
        ctx.accounts.platform_fee_account.key(),
        TapMaybeError::InvalidTokenAccount
    );
    require_keys_neq!(
        ctx.accounts.escrow_usdc_ata.key(),
        ctx.accounts.reward_pool_usdc_ata.key(),
        TapMaybeError::InvalidTokenAccount
    );
    require_keys_neq!(
        ctx.accounts.escrow_usdc_ata.key(),
        Pubkey::default(),
        TapMaybeError::InvalidTokenAccount
    );
    require_keys_neq!(
        ctx.accounts.reward_pool_usdc_ata.key(),
        Pubkey::default(),
        TapMaybeError::InvalidTokenAccount
    );
    require_keys_neq!(
        ctx.accounts.nvdax_vault_ata.key(),
        Pubkey::default(),
        TapMaybeError::InvalidTokenAccount
    );
    require_keys_neq!(
        ctx.accounts.netx_vault_ata.key(),
        Pubkey::default(),
        TapMaybeError::InvalidTokenAccount
    );

    let cfg = &mut ctx.accounts.merchant_config;
    cfg.authority = ctx.accounts.authority.key();
    cfg.seed_tag = seed_tag;
    cfg.usdc_mint = usdc_mint_key;
    cfg.nvdax_mint = ctx.accounts.nvdax_mint.key();
    cfg.netx_mint = ctx.accounts.netx_mint.key();
    cfg.merchant_wallet = ctx.accounts.merchant_wallet.key();
    cfg.platform_fee_account = ctx.accounts.platform_fee_account.key();
    cfg.escrow_usdc_ata = ctx.accounts.escrow_usdc_ata.key();
    cfg.reward_pool_usdc_ata = ctx.accounts.reward_pool_usdc_ata.key();
    cfg.merchant_usdc_ata = ctx.accounts.merchant_usdc_ata.key();
    cfg.fee_vault_usdc_ata = ctx.accounts.fee_vault_usdc_ata.key();
    cfg.nvdax_vault_ata = ctx.accounts.nvdax_vault_ata.key();
    cfg.netx_vault_ata = ctx.accounts.netx_vault_ata.key();
    cfg.promo_bps = promo_bps;
    cfg.platform_fee_bps = platform_fee_bps;
    cfg.free_threshold = free_threshold;
    cfg.stock_threshold = stock_threshold;
    cfg.stock_bonus_value_micro_usd = stock_bonus_value_micro_usd;
    cfg.nvdax_payout_raw = nvdax_payout_raw;
    cfg.netx_payout_raw = netx_payout_raw;
    cfg.menu_prices = menu_prices;
    cfg.vault_authority_bump = ctx.bumps.vault_authority;
    cfg.bump = ctx.bumps.merchant_config;
    cfg.reserved = [0u8; 31];

    let pool = &mut ctx.accounts.reward_pool;
    pool.merchant_config = cfg.key();
    pool.tracked_pool_usdc = 0;
    pool.tracked_fee_vault_usdc = 0;
    pool.tracked_merchant_usdc = 0;
    pool.tracked_nvdax_vault_raw = 0;
    pool.tracked_netx_vault_raw = 0;
    pool.total_checkouts = 0;
    pool.total_free_wins = 0;
    pool.total_stock_nvdax_wins = 0;
    pool.total_stock_netx_wins = 0;
    pool.total_normal_paids = 0;
    pool.total_rebates_paid_usdc = 0;
    pool.total_promo_inflow_usdc = 0;
    pool.total_volume_usdc = 0;
    pool.last_updated_slot = Clock::get()?.slot;
    pool.bump = ctx.bumps.reward_pool;

    Ok(())
}
