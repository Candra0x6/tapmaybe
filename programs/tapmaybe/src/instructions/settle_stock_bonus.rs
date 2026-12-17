use anchor_lang::prelude::*;
use anchor_spl::associated_token::get_associated_token_address;
use anchor_spl::token::Token;

use crate::constants::{REWARD_POOL_SEED, SESSION_SEED, VAULT_AUTH_SEED};
use crate::errors::TapMaybeError;
use crate::events::StockSettledEvent;
use crate::instructions::token_utils::{is_initialized_spl_ata, transfer_spl_signed};
use crate::state::{CheckoutSession, CheckoutStatus, MerchantConfig, OutcomeType, RewardPool};

#[derive(Accounts)]
pub struct SettleStockBonus<'info> {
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

    /// CHECK: Vault authority PDA signer for stock vault transfers
    #[account(
        seeds = [VAULT_AUTH_SEED, merchant_config.key().as_ref()],
        bump = merchant_config.vault_authority_bump,
    )]
    pub vault_authority: UncheckedAccount<'info>,

    /// CHECK: Stock vault ATA (verified against merchant_config & last_outcome)
    #[account(mut)]
    pub stock_vault_ata: UncheckedAccount<'info>,

    /// CHECK: Buyer canonical stock ATA (materialized via eSPL ix 36 in same ER tx)
    #[account(mut)]
    pub buyer_stock_ata: UncheckedAccount<'info>,

    pub token_program: Program<'info, Token>,
}

pub fn handler(ctx: Context<SettleStockBonus>) -> Result<()> {
    let cfg = &ctx.accounts.merchant_config;
    let pool = &mut ctx.accounts.reward_pool;
    let session = &mut ctx.accounts.checkout_session;

    require!(
        session.status == CheckoutStatus::Fulfilled,
        TapMaybeError::NoPendingStockBonus
    );
    require!(
        !session.last_stock_settled,
        TapMaybeError::NoPendingStockBonus
    );
    require!(
        session.last_stock_amount_raw > 0,
        TapMaybeError::NoPendingStockBonus
    );

    let (expected_mint, expected_vault) = match session.last_outcome {
        OutcomeType::StockNvdax => (cfg.nvdax_mint, cfg.nvdax_vault_ata),
        OutcomeType::StockNetx => (cfg.netx_mint, cfg.netx_vault_ata),
        _ => return Err(error!(TapMaybeError::NoPendingStockBonus)),
    };

    require_keys_eq!(
        session.last_stock_mint,
        expected_mint,
        TapMaybeError::InvalidTokenAccount
    );
    require_keys_eq!(
        ctx.accounts.stock_vault_ata.key(),
        expected_vault,
        TapMaybeError::InvalidTokenAccount
    );

    let expected_buyer_ata = get_associated_token_address(&session.buyer, &expected_mint);
    require_keys_eq!(
        ctx.accounts.buyer_stock_ata.key(),
        expected_buyer_ata,
        TapMaybeError::InvalidTokenAccount
    );

    let buyer_ata_info = ctx.accounts.buyer_stock_ata.to_account_info();
    require!(
        is_initialized_spl_ata(&buyer_ata_info, &expected_mint, &session.buyer)?,
        TapMaybeError::InvalidTokenAccount
    );

    let amount = session.last_stock_amount_raw;
    let merchant_key = cfg.key();
    let vault_bump = [cfg.vault_authority_bump];
    let vault_seeds: &[&[u8]] = &[VAULT_AUTH_SEED, merchant_key.as_ref(), &vault_bump];
    let signer_seeds: &[&[&[u8]]] = &[vault_seeds];

    transfer_spl_signed(
        ctx.accounts.token_program.key(),
        ctx.accounts.stock_vault_ata.to_account_info(),
        buyer_ata_info,
        ctx.accounts.vault_authority.to_account_info(),
        amount,
        signer_seeds,
    )?;

    session.last_stock_settled = true;
    match session.last_outcome {
        OutcomeType::StockNvdax => {
            session.total_nvdax_won_raw = session
                .total_nvdax_won_raw
                .checked_add(amount)
                .ok_or(TapMaybeError::MathOverflow)?;
            pool.tracked_nvdax_vault_raw = pool.tracked_nvdax_vault_raw.saturating_sub(amount);
        }
        OutcomeType::StockNetx => {
            session.total_netx_won_raw = session
                .total_netx_won_raw
                .checked_add(amount)
                .ok_or(TapMaybeError::MathOverflow)?;
            pool.tracked_netx_vault_raw = pool.tracked_netx_vault_raw.saturating_sub(amount);
        }
        _ => {}
    }

    let slot = Clock::get()?.slot;
    pool.last_updated_slot = slot;

    emit!(StockSettledEvent {
        buyer: session.buyer,
        order_nonce: session.last_order_nonce,
        stock_mint: expected_mint,
        stock_amount_raw: amount,
        destination_ata: expected_buyer_ata,
        slot,
    });

    Ok(())
}
