use anchor_lang::prelude::*;
use ephemeral_rollups_sdk::anchor::commit;
use ephemeral_rollups_sdk::ephem::{FoldableIntentBuilder, MagicIntentBundleBuilder};

use crate::constants::{ER_FEE_PAYER_SEED, REWARD_POOL_SEED, SESSION_SEED};
use crate::errors::TapMaybeError;
use crate::events::ReceiptCommittedEvent;
use crate::state::{CheckoutSession, MerchantConfig, RewardPool};

#[commit]
#[derive(Accounts)]
pub struct CommitReceipt<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    pub merchant_config: Box<Account<'info, MerchantConfig>>,

    #[account(
        mut,
        seeds = [REWARD_POOL_SEED, merchant_config.key().as_ref()],
        bump = reward_pool.bump,
        constraint = reward_pool.merchant_config == merchant_config.key() @ TapMaybeError::InvalidTokenAccount,
    )]
    pub reward_pool: Box<Account<'info, RewardPool>>,

    #[account(
        mut,
        seeds = [SESSION_SEED, merchant_config.key().as_ref(), checkout_session.buyer.as_ref()],
        bump = checkout_session.bump,
        constraint = checkout_session.merchant_config == merchant_config.key() @ TapMaybeError::InvalidTokenAccount,
    )]
    pub checkout_session: Box<Account<'info, CheckoutSession>>,

    /// CHECK: Pre-funded delegated commit payer PDA (`[b"er_fee_payer", merchant_config]`)
    #[account(
        mut,
        seeds = [ER_FEE_PAYER_SEED, merchant_config.key().as_ref()],
        bump,
    )]
    pub er_fee_payer: UncheckedAccount<'info>,

    /// CHECK: Validator's MagicBlock `magic-fee-vault` PDA (pass SystemProgram if committing without delegated fee payer)
    #[account(mut)]
    pub magic_fee_vault: UncheckedAccount<'info>,
}

pub fn handler(ctx: Context<CommitReceipt>) -> Result<()> {
    let session = &ctx.accounts.checkout_session;
    let merchant_key = ctx.accounts.merchant_config.key();

    let buyer = session.buyer;
    let order_nonce = session.last_order_nonce;
    let outcome = session.last_outcome as u8;
    let vrf_roll = session.last_vrf_roll;
    let vrf_randomness = session.last_vrf_randomness;
    let slot = Clock::get()?.slot;

    let use_delegated_fee_payer = ctx.accounts.er_fee_payer.lamports() > 0
        && ctx.accounts.magic_fee_vault.key() != Pubkey::default()
        && ctx.accounts.magic_fee_vault.key() != anchor_lang::solana_program::system_program::ID;

    if use_delegated_fee_payer {
        let er_fee_payer_bump = [ctx.bumps.er_fee_payer];
        let er_fee_payer_seeds: &[&[u8]] = &[
            ER_FEE_PAYER_SEED,
            merchant_key.as_ref(),
            &er_fee_payer_bump,
        ];
        MagicIntentBundleBuilder::new(
            ctx.accounts.er_fee_payer.to_account_info(),
            ctx.accounts.magic_context.to_account_info(),
            ctx.accounts.magic_program.to_account_info(),
        )
        .magic_fee_vault(ctx.accounts.magic_fee_vault.to_account_info())
        .commit(&[
            ctx.accounts.checkout_session.to_account_info(),
            ctx.accounts.reward_pool.to_account_info(),
        ])
        .build_and_invoke_signed(&[er_fee_payer_seeds])?;
    } else {
        MagicIntentBundleBuilder::new(
            ctx.accounts.payer.to_account_info(),
            ctx.accounts.magic_context.to_account_info(),
            ctx.accounts.magic_program.to_account_info(),
        )
        .commit(&[
            ctx.accounts.checkout_session.to_account_info(),
            ctx.accounts.reward_pool.to_account_info(),
        ])
        .build_and_invoke()?;
    }

    emit!(ReceiptCommittedEvent {
        buyer,
        order_nonce,
        outcome,
        vrf_roll,
        vrf_randomness,
        slot,
    });

    Ok(())
}
