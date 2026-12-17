use anchor_lang::prelude::*;
use ephemeral_rollups_sdk::anchor::delegate;
use ephemeral_rollups_sdk::cpi::DelegateConfig;

use crate::constants::{ER_FEE_PAYER_SEED, REWARD_POOL_SEED};
use crate::errors::TapMaybeError;
use crate::state::MerchantConfig;

#[delegate]
#[derive(Accounts)]
pub struct DelegatePool<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        has_one = authority @ TapMaybeError::UnauthorizedSigner,
    )]
    pub merchant_config: Box<Account<'info, MerchantConfig>>,

    /// CHECK: RewardPool PDA delegated to MagicBlock ER/PER validator
    #[account(
        mut,
        del,
        seeds = [REWARD_POOL_SEED, merchant_config.key().as_ref()],
        bump,
    )]
    pub reward_pool: UncheckedAccount<'info>,

    /// CHECK: Optional er_fee_payer PDA delegated for unlimited magic_fee_vault commits
    #[account(
        mut,
        del,
        seeds = [ER_FEE_PAYER_SEED, merchant_config.key().as_ref()],
        bump,
    )]
    pub er_fee_payer: UncheckedAccount<'info>,
}

pub fn handler(
    ctx: Context<DelegatePool>,
    validator: Pubkey,
    delegate_fee_payer: bool,
) -> Result<()> {
    let merchant_key = ctx.accounts.merchant_config.key();

    if *ctx.accounts.reward_pool.owner == crate::ID {
        ctx.accounts.delegate_reward_pool(
            &ctx.accounts.authority,
            &[REWARD_POOL_SEED, merchant_key.as_ref()],
            DelegateConfig {
                commit_frequency_ms: 0,
                validator: Some(validator),
            },
        )?;
    }

    if delegate_fee_payer && *ctx.accounts.er_fee_payer.owner != ephemeral_rollups_sdk::id() {
        ctx.accounts.delegate_er_fee_payer(
            &ctx.accounts.authority,
            &[ER_FEE_PAYER_SEED, merchant_key.as_ref()],
            DelegateConfig {
                commit_frequency_ms: 0,
                validator: Some(validator),
            },
        )?;
    }

    Ok(())
}
