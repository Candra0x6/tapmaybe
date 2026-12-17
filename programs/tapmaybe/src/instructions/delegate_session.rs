use anchor_lang::prelude::*;
use ephemeral_rollups_sdk::anchor::delegate;
use ephemeral_rollups_sdk::cpi::DelegateConfig;

use crate::constants::SESSION_SEED;
use crate::errors::TapMaybeError;
use crate::state::{CheckoutSession, MerchantConfig};

#[delegate]
#[derive(Accounts)]
pub struct DelegateSession<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    pub merchant_config: Box<Account<'info, MerchantConfig>>,

    /// CHECK: Buyer wallet pubkey used for CheckoutSession PDA seed derivation
    pub buyer: UncheckedAccount<'info>,

    /// CHECK: CheckoutSession PDA delegated to MagicBlock ER/PER validator
    #[account(
        mut,
        del,
        seeds = [SESSION_SEED, merchant_config.key().as_ref(), buyer.key().as_ref()],
        bump,
    )]
    pub checkout_session: UncheckedAccount<'info>,
}

pub fn handler(ctx: Context<DelegateSession>, validator: Pubkey) -> Result<()> {
    if *ctx.accounts.checkout_session.owner == crate::ID {
        // Verify account is a valid initialized CheckoutSession before delegating.
        {
            let data = ctx.accounts.checkout_session.try_borrow_data()?;
            let mut slice: &[u8] = &data;
            let parsed = CheckoutSession::try_deserialize(&mut slice)
                .map_err(|_| error!(TapMaybeError::InvalidTokenAccount))?;
            require_keys_eq!(
                parsed.merchant_config,
                ctx.accounts.merchant_config.key(),
                TapMaybeError::InvalidTokenAccount
            );
            require_keys_eq!(
                parsed.buyer,
                ctx.accounts.buyer.key(),
                TapMaybeError::InvalidTokenAccount
            );
        }

        let merchant_key = ctx.accounts.merchant_config.key();
        let buyer_key = ctx.accounts.buyer.key();
        ctx.accounts.delegate_checkout_session(
            &ctx.accounts.payer,
            &[SESSION_SEED, merchant_key.as_ref(), buyer_key.as_ref()],
            DelegateConfig {
                commit_frequency_ms: 0,
                validator: Some(validator),
            },
        )?;
    }

    Ok(())
}
