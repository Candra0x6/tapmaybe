use anchor_lang::prelude::*;
use anchor_spl::associated_token::get_associated_token_address;
use anchor_spl::token::Token;

use crate::constants::{MAX_CUSTOM_BILL_USDC, MIN_CUSTOM_BILL_USDC, SESSION_SEED};
use crate::errors::TapMaybeError;
use crate::events::CheckoutCreatedEvent;
use crate::instructions::token_utils::{assert_valid_spl_account, transfer_spl};
use crate::state::{CheckoutSession, CheckoutStatus, MerchantConfig};

#[derive(Accounts)]
pub struct CreateCustomCheckout<'info> {
    pub authority: Signer<'info>,

    pub merchant_config: Box<Account<'info, MerchantConfig>>,

    #[account(
        mut,
        seeds = [SESSION_SEED, merchant_config.key().as_ref(), checkout_session.buyer.as_ref()],
        bump = checkout_session.bump,
        constraint = checkout_session.merchant_config == merchant_config.key() @ TapMaybeError::InvalidTokenAccount,
    )]
    pub checkout_session: Box<Account<'info, CheckoutSession>>,

    /// CHECK: Buyer's canonical tUSDC ATA (validated in handler)
    #[account(mut)]
    pub buyer_usdc_ata: UncheckedAccount<'info>,

    /// CHECK: Pre-VRF Escrow tUSDC ATA
    #[account(
        mut,
        address = merchant_config.escrow_usdc_ata @ TapMaybeError::InvalidTokenAccount,
    )]
    pub escrow_usdc_ata: UncheckedAccount<'info>,

    pub token_program: Program<'info, Token>,
}

pub fn handler(ctx: Context<CreateCustomCheckout>, amount_usdc: u64) -> Result<()> {
    require!(
        (MIN_CUSTOM_BILL_USDC..=MAX_CUSTOM_BILL_USDC).contains(&amount_usdc),
        TapMaybeError::InvalidBillAmount
    );

    let cfg = &ctx.accounts.merchant_config;
    let session = &mut ctx.accounts.checkout_session;

    let signer_key = ctx.accounts.authority.key();
    let is_buyer = signer_key == session.buyer;
    let is_delegate =
        session.session_delegate != Pubkey::default() && signer_key == session.session_delegate;
    require!(is_buyer || is_delegate, TapMaybeError::UnauthorizedSigner);

    require!(
        session.status != CheckoutStatus::PendingVrf,
        TapMaybeError::CheckoutAlreadyPending
    );

    let expected_buyer_ata = get_associated_token_address(&session.buyer, &cfg.usdc_mint);
    require_keys_eq!(
        ctx.accounts.buyer_usdc_ata.key(),
        expected_buyer_ata,
        TapMaybeError::InvalidTokenAccount
    );

    assert_valid_spl_account(
        &ctx.accounts.buyer_usdc_ata.to_account_info(),
        &cfg.usdc_mint,
    )?;
    assert_valid_spl_account(
        &ctx.accounts.escrow_usdc_ata.to_account_info(),
        &cfg.usdc_mint,
    )?;

    transfer_spl(
        ctx.accounts.token_program.key(),
        ctx.accounts.buyer_usdc_ata.to_account_info(),
        ctx.accounts.escrow_usdc_ata.to_account_info(),
        ctx.accounts.authority.to_account_info(),
        amount_usdc,
    )?;

    let slot = Clock::get()?.slot;
    let next_nonce = session
        .order_nonce
        .checked_add(1)
        .ok_or(TapMaybeError::MathOverflow)?;

    session.order_nonce = next_nonce;
    session.status = CheckoutStatus::PendingVrf;
    session.vrf_requested = false;
    session.pending_item_id = 0; // 0 denotes custom Merchant POS bill
    session.pending_price_usdc = amount_usdc;
    session.pending_created_slot = slot;

    emit!(CheckoutCreatedEvent {
        merchant_config: cfg.key(),
        buyer: session.buyer,
        order_nonce: next_nonce,
        item_id: 0,
        price_usdc: amount_usdc,
        slot,
    });

    Ok(())
}
