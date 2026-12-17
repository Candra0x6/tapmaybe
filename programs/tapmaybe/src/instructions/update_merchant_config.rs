use anchor_lang::prelude::*;

use crate::constants::{
    MAX_CUSTOM_BILL_USDC, MAX_UPDATE_PROMO_BPS, MAX_UPDATE_TOTAL_BPS, MERCHANT_SEED,
    MIN_CUSTOM_BILL_USDC,
};
use crate::errors::TapMaybeError;
use crate::events::MerchantConfigUpdatedEvent;
use crate::state::MerchantConfig;

#[derive(Accounts)]
pub struct UpdateMerchantConfig<'info> {
    pub authority: Signer<'info>,

    #[account(
        mut,
        seeds = [MERCHANT_SEED, merchant_config.authority.as_ref(), &[merchant_config.seed_tag]],
        bump = merchant_config.bump,
    )]
    pub merchant_config: Box<Account<'info, MerchantConfig>>,
}

pub fn handler(
    ctx: Context<UpdateMerchantConfig>,
    promo_bps: u16,
    free_threshold: u8,
    stock_threshold: u8,
    menu_prices: [u64; 3],
) -> Result<()> {
    let cfg = &mut ctx.accounts.merchant_config;
    let signer_key = ctx.accounts.authority.key();

    require!(
        signer_key == cfg.authority || signer_key == cfg.merchant_wallet,
        TapMaybeError::UnauthorizedSigner
    );

    require!(
        promo_bps <= MAX_UPDATE_PROMO_BPS,
        TapMaybeError::InvalidBpsConfig
    );
    let total_bps = promo_bps
        .checked_add(cfg.platform_fee_bps)
        .ok_or(TapMaybeError::InvalidBpsConfig)?;
    require!(
        total_bps <= MAX_UPDATE_TOTAL_BPS,
        TapMaybeError::InvalidBpsConfig
    );

    require!(
        free_threshold <= stock_threshold && stock_threshold <= 100,
        TapMaybeError::InvalidVrfThresholds
    );

    require!(
        menu_prices
            .iter()
            .all(|&p| (MIN_CUSTOM_BILL_USDC..=MAX_CUSTOM_BILL_USDC).contains(&p)),
        TapMaybeError::InvalidBillAmount
    );

    cfg.promo_bps = promo_bps;
    cfg.free_threshold = free_threshold;
    cfg.stock_threshold = stock_threshold;
    cfg.menu_prices = menu_prices;

    let slot = Clock::get()?.slot;
    emit!(MerchantConfigUpdatedEvent {
        merchant_config: cfg.key(),
        updated_by: signer_key,
        promo_bps,
        free_threshold,
        stock_threshold,
        menu_prices,
        slot,
    });

    Ok(())
}
