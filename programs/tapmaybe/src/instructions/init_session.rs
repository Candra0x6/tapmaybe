use anchor_lang::prelude::*;

use crate::constants::SESSION_SEED;
use crate::errors::TapMaybeError;
use crate::state::{CheckoutSession, CheckoutStatus, MerchantConfig, OutcomeType};

#[derive(Accounts)]
pub struct InitSession<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    pub buyer: Signer<'info>,

    pub merchant_config: Box<Account<'info, MerchantConfig>>,

    #[account(
        init_if_needed,
        payer = payer,
        space = 8 + CheckoutSession::INIT_SPACE,
        seeds = [SESSION_SEED, merchant_config.key().as_ref(), buyer.key().as_ref()],
        bump,
    )]
    pub checkout_session: Box<Account<'info, CheckoutSession>>,

    pub system_program: Program<'info, System>,
}

pub fn handler(ctx: Context<InitSession>, session_delegate: Pubkey) -> Result<()> {
    let session = &mut ctx.accounts.checkout_session;

    if session.merchant_config == Pubkey::default() {
        session.merchant_config = ctx.accounts.merchant_config.key();
        session.buyer = ctx.accounts.buyer.key();
        session.session_delegate = session_delegate;
        session.order_nonce = 0;
        session.status = CheckoutStatus::Idle;
        session.vrf_requested = false;
        session.pending_item_id = 0;
        session.pending_price_usdc = 0;
        session.pending_created_slot = 0;
        session.last_order_nonce = 0;
        session.last_item_id = 0;
        session.last_item_price_usdc = 0;
        session.last_buyer_paid_usdc = 0;
        session.last_rebate_usdc = 0;
        session.last_promo_to_pool_usdc = 0;
        session.last_platform_fee_usdc = 0;
        session.last_merchant_net_usdc = 0;
        session.last_outcome = OutcomeType::None;
        session.last_vrf_roll = 0;
        session.last_vrf_randomness = [0u8; 32];
        session.last_stock_mint = Pubkey::default();
        session.last_stock_amount_raw = 0;
        session.last_stock_value_micro_usd = 0;
        session.last_stock_settled = true;
        session.last_settled_slot = 0;
        session.last_settled_at = 0;
        session.total_taps = 0;
        session.total_free_wins = 0;
        session.total_stock_wins = 0;
        session.total_nvdax_won_raw = 0;
        session.total_netx_won_raw = 0;
        session.bump = ctx.bumps.checkout_session;
    } else {
        require_keys_eq!(
            session.merchant_config,
            ctx.accounts.merchant_config.key(),
            TapMaybeError::InvalidTokenAccount
        );
        require_keys_eq!(
            session.buyer,
            ctx.accounts.buyer.key(),
            TapMaybeError::UnauthorizedSigner
        );
        require!(
            session.status != CheckoutStatus::PendingVrf,
            TapMaybeError::CheckoutAlreadyPending
        );
        session.session_delegate = session_delegate;
    }

    Ok(())
}
