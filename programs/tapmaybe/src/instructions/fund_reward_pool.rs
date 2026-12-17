use anchor_lang::prelude::*;
use anchor_spl::token::Token;

use crate::constants::REWARD_POOL_SEED;
use crate::errors::TapMaybeError;
use crate::instructions::token_utils::{assert_valid_spl_account, transfer_spl};
use crate::state::{MerchantConfig, RewardPool};

#[derive(Accounts)]
pub struct FundRewardPool<'info> {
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

    /// CHECK: Funder's tUSDC token account (validated against usdc_mint)
    #[account(mut)]
    pub funder_usdc_ata: UncheckedAccount<'info>,

    /// CHECK: Merchant Reward Pool tUSDC ATA
    #[account(
        mut,
        address = merchant_config.reward_pool_usdc_ata @ TapMaybeError::InvalidTokenAccount,
    )]
    pub reward_pool_usdc_ata: UncheckedAccount<'info>,

    pub token_program: Program<'info, Token>,
}

pub fn handler(ctx: Context<FundRewardPool>, amount_usdc: u64) -> Result<()> {
    require!(amount_usdc > 0, TapMaybeError::ZeroAmount);

    let usdc_mint = ctx.accounts.merchant_config.usdc_mint;
    assert_valid_spl_account(&ctx.accounts.funder_usdc_ata.to_account_info(), &usdc_mint)?;
    assert_valid_spl_account(
        &ctx.accounts.reward_pool_usdc_ata.to_account_info(),
        &usdc_mint,
    )?;

    transfer_spl(
        ctx.accounts.token_program.key(),
        ctx.accounts.funder_usdc_ata.to_account_info(),
        ctx.accounts.reward_pool_usdc_ata.to_account_info(),
        ctx.accounts.funder.to_account_info(),
        amount_usdc,
    )?;

    let pool = &mut ctx.accounts.reward_pool;
    pool.tracked_pool_usdc = pool
        .tracked_pool_usdc
        .checked_add(amount_usdc)
        .ok_or(TapMaybeError::MathOverflow)?;
    pool.last_updated_slot = Clock::get()?.slot;

    Ok(())
}
