use anchor_lang::prelude::*;
use anchor_spl::token::Token;

use crate::constants::REWARD_POOL_SEED;
use crate::errors::TapMaybeError;
use crate::instructions::token_utils::{assert_valid_spl_account, transfer_spl};
use crate::state::{MerchantConfig, RewardPool, StockTicker};

#[derive(Accounts)]
pub struct FundStockVault<'info> {
    #[account(mut)]
    pub funder: Signer<'info>,

    pub merchant_config: Box<Account<'info, MerchantConfig>>,

    #[account(
        mut,
        seeds = [REWARD_POOL_SEED, merchant_config.key().as_ref()],
        bump = reward_pool.bump,
        constraint = reward_pool.merchant_config == merchant_config.key() @ TapMaybeError::InvalidTokenAccount,
    )]
    pub reward_pool: Box<Account<'info, RewardPool>>,

    /// CHECK: Funder's stock token account (validated against chosen ticker mint)
    #[account(mut)]
    pub funder_stock_ata: UncheckedAccount<'info>,

    /// CHECK: Stock bonus vault ATA (validated against merchant_config)
    #[account(mut)]
    pub stock_vault_ata: UncheckedAccount<'info>,

    pub token_program: Program<'info, Token>,
}

pub fn handler(ctx: Context<FundStockVault>, ticker: StockTicker, amount_raw: u64) -> Result<()> {
    require!(amount_raw > 0, TapMaybeError::ZeroAmount);

    let cfg = &ctx.accounts.merchant_config;
    let (expected_mint, expected_vault) = match ticker {
        StockTicker::Nvdax => (cfg.nvdax_mint, cfg.nvdax_vault_ata),
        StockTicker::Netx => (cfg.netx_mint, cfg.netx_vault_ata),
    };

    require_keys_eq!(
        ctx.accounts.stock_vault_ata.key(),
        expected_vault,
        TapMaybeError::InvalidTokenAccount
    );
    assert_valid_spl_account(
        &ctx.accounts.funder_stock_ata.to_account_info(),
        &expected_mint,
    )?;
    assert_valid_spl_account(
        &ctx.accounts.stock_vault_ata.to_account_info(),
        &expected_mint,
    )?;

    transfer_spl(
        ctx.accounts.token_program.key(),
        ctx.accounts.funder_stock_ata.to_account_info(),
        ctx.accounts.stock_vault_ata.to_account_info(),
        ctx.accounts.funder.to_account_info(),
        amount_raw,
    )?;

    let pool = &mut ctx.accounts.reward_pool;
    match ticker {
        StockTicker::Nvdax => {
            pool.tracked_nvdax_vault_raw = pool
                .tracked_nvdax_vault_raw
                .checked_add(amount_raw)
                .ok_or(TapMaybeError::MathOverflow)?;
        }
        StockTicker::Netx => {
            pool.tracked_netx_vault_raw = pool
                .tracked_netx_vault_raw
                .checked_add(amount_raw)
                .ok_or(TapMaybeError::MathOverflow)?;
        }
    }
    pool.last_updated_slot = Clock::get()?.slot;

    Ok(())
}
