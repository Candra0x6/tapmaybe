use anchor_lang::prelude::*;
use anchor_spl::associated_token::get_associated_token_address;
use anchor_spl::token::Token;

use crate::constants::{
    ADMIN_STALE_CHECKOUT_SLOTS, SESSION_SEED, STALE_CHECKOUT_SLOTS, VAULT_AUTH_SEED,
};
use crate::errors::TapMaybeError;
use crate::instructions::token_utils::{assert_valid_spl_account, transfer_spl_signed};
use crate::state::{CheckoutSession, CheckoutStatus, MerchantConfig};

#[derive(Accounts)]
pub struct CancelStaleCheckout<'info> {
    pub authority: Signer<'info>,

    pub merchant_config: Box<Account<'info, MerchantConfig>>,

    #[account(
        mut,
        seeds = [SESSION_SEED, merchant_config.key().as_ref(), checkout_session.buyer.as_ref()],
        bump = checkout_session.bump,
        constraint = checkout_session.merchant_config == merchant_config.key() @ TapMaybeError::InvalidTokenAccount,
    )]
    pub checkout_session: Box<Account<'info, CheckoutSession>>,

    /// CHECK: Vault authority PDA signer for escrow refund
    #[account(
        seeds = [VAULT_AUTH_SEED, merchant_config.key().as_ref()],
        bump = merchant_config.vault_authority_bump,
    )]
    pub vault_authority: UncheckedAccount<'info>,

    /// CHECK: Pre-VRF Escrow tUSDC ATA
    #[account(
        mut,
        address = merchant_config.escrow_usdc_ata @ TapMaybeError::InvalidTokenAccount,
    )]
    pub escrow_usdc_ata: UncheckedAccount<'info>,

    /// CHECK: Buyer canonical tUSDC ATA (verified in handler)
    #[account(mut)]
    pub buyer_usdc_ata: UncheckedAccount<'info>,

    pub token_program: Program<'info, Token>,
}

pub fn handler(ctx: Context<CancelStaleCheckout>) -> Result<()> {
    let cfg = &ctx.accounts.merchant_config;
    let session = &mut ctx.accounts.checkout_session;

    require!(
        session.status == CheckoutStatus::PendingVrf,
        TapMaybeError::CheckoutNotPending
    );

    let signer_key = ctx.accounts.authority.key();
    let is_admin = signer_key == cfg.authority;
    let is_buyer = signer_key == session.buyer;
    let is_delegate =
        session.session_delegate != Pubkey::default() && signer_key == session.session_delegate;
    require!(
        is_admin || is_buyer || is_delegate,
        TapMaybeError::UnauthorizedSigner
    );

    let current_slot = Clock::get()?.slot;
    let min_wait_slots = if is_admin {
        ADMIN_STALE_CHECKOUT_SLOTS
    } else {
        STALE_CHECKOUT_SLOTS
    };
    require!(
        current_slot >= session.pending_created_slot.saturating_add(min_wait_slots),
        TapMaybeError::CheckoutNotStale
    );

    let expected_buyer_ata = get_associated_token_address(&session.buyer, &cfg.usdc_mint);
    require_keys_eq!(
        ctx.accounts.buyer_usdc_ata.key(),
        expected_buyer_ata,
        TapMaybeError::InvalidTokenAccount
    );
    assert_valid_spl_account(
        &ctx.accounts.escrow_usdc_ata.to_account_info(),
        &cfg.usdc_mint,
    )?;
    assert_valid_spl_account(
        &ctx.accounts.buyer_usdc_ata.to_account_info(),
        &cfg.usdc_mint,
    )?;

    let refund_amount = session.pending_price_usdc;
    let merchant_key = cfg.key();
    let vault_bump = [cfg.vault_authority_bump];
    let vault_seeds: &[&[u8]] = &[VAULT_AUTH_SEED, merchant_key.as_ref(), &vault_bump];
    let signer_seeds: &[&[&[u8]]] = &[vault_seeds];

    transfer_spl_signed(
        ctx.accounts.token_program.key(),
        ctx.accounts.escrow_usdc_ata.to_account_info(),
        ctx.accounts.buyer_usdc_ata.to_account_info(),
        ctx.accounts.vault_authority.to_account_info(),
        refund_amount,
        signer_seeds,
    )?;

    session.status = CheckoutStatus::Idle;
    session.vrf_requested = false;
    session.pending_item_id = 0;
    session.pending_price_usdc = 0;
    session.pending_created_slot = 0;

    Ok(())
}
