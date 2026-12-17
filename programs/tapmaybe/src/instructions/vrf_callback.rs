use anchor_lang::prelude::*;
use anchor_spl::associated_token::get_associated_token_address;
use anchor_spl::token::Token;
use ephemeral_rollups_sdk::anchor::vrf_callback;
use ephemeral_rollups_sdk::vrf::rnd::random_u8_with_range;

use crate::constants::{BPS_DENOMINATOR, REWARD_POOL_SEED, SESSION_SEED, VAULT_AUTH_SEED};
use crate::errors::TapMaybeError;
use crate::events::CheckoutResolvedEvent;
use crate::instructions::token_utils::{read_spl_amount, transfer_spl_signed};
use crate::state::{CheckoutSession, CheckoutStatus, MerchantConfig, OutcomeType, RewardPool};

#[vrf_callback]
#[derive(Accounts)]
pub struct VrfCallback<'info> {
    // Index 0 (`vrf_program_identity: Signer<'info>`) is auto-injected by `#[vrf_callback]`
    // with compile-time `scoped_vrf_identity_const(&crate::ID)`.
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

    /// CHECK: Vault authority PDA signer for delegated SPL vaults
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

    /// CHECK: Merchant revenue tUSDC ATA
    #[account(
        mut,
        address = merchant_config.merchant_usdc_ata @ TapMaybeError::InvalidTokenAccount,
    )]
    pub merchant_usdc_ata: UncheckedAccount<'info>,

    /// CHECK: Merchant Reward Pool tUSDC ATA
    #[account(
        mut,
        address = merchant_config.reward_pool_usdc_ata @ TapMaybeError::InvalidTokenAccount,
    )]
    pub reward_pool_usdc_ata: UncheckedAccount<'info>,

    /// CHECK: platformFeeAccount (Fee Vault) tUSDC ATA
    #[account(
        mut,
        address = merchant_config.fee_vault_usdc_ata @ TapMaybeError::InvalidTokenAccount,
    )]
    pub fee_vault_usdc_ata: UncheckedAccount<'info>,

    /// CHECK: NVDAx Stock Bonus Vault ATA (readonly solvency check; transfer occurs in settle_stock_bonus)
    #[account(
        address = merchant_config.nvdax_vault_ata @ TapMaybeError::InvalidTokenAccount,
    )]
    pub nvdax_vault_ata: UncheckedAccount<'info>,

    /// CHECK: NETx Stock Bonus Vault ATA (readonly solvency check; transfer occurs in settle_stock_bonus)
    #[account(
        address = merchant_config.netx_vault_ata @ TapMaybeError::InvalidTokenAccount,
    )]
    pub netx_vault_ata: UncheckedAccount<'info>,

    /// CHECK: Buyer canonical NVDAx ATA (readonly here so uninitialized Magic ATAs never trigger ER InvalidWritableAccount)
    pub buyer_nvdax_ata: UncheckedAccount<'info>,

    /// CHECK: Buyer canonical NETx ATA (readonly here so uninitialized Magic ATAs never trigger ER InvalidWritableAccount)
    pub buyer_netx_ata: UncheckedAccount<'info>,

    pub token_program: Program<'info, Token>,
}

pub fn handler(
    ctx: Context<VrfCallback>,
    randomness: [u8; 32],
    expected_nonce: u64,
) -> Result<()> {
    let cfg = &ctx.accounts.merchant_config;
    let pool = &mut ctx.accounts.reward_pool;
    let session = &mut ctx.accounts.checkout_session;

    require!(
        session.status == CheckoutStatus::PendingVrf,
        TapMaybeError::CheckoutNotPending
    );
    require!(
        session.order_nonce == expected_nonce,
        TapMaybeError::StaleVrfNonce
    );

    let buyer_key = session.buyer;
    require_keys_eq!(
        ctx.accounts.buyer_usdc_ata.key(),
        get_associated_token_address(&buyer_key, &cfg.usdc_mint),
        TapMaybeError::InvalidTokenAccount
    );
    require_keys_eq!(
        ctx.accounts.buyer_nvdax_ata.key(),
        get_associated_token_address(&buyer_key, &cfg.nvdax_mint),
        TapMaybeError::InvalidTokenAccount
    );
    require_keys_eq!(
        ctx.accounts.buyer_netx_ata.key(),
        get_associated_token_address(&buyer_key, &cfg.netx_mint),
        TapMaybeError::InvalidTokenAccount
    );

    let item_id = session.pending_item_id;
    let price = session.pending_price_usdc;
    require!(price > 0, TapMaybeError::ZeroAmount);

    let platform_fee = ((price as u128)
        .checked_mul(cfg.platform_fee_bps as u128)
        .ok_or(TapMaybeError::MathOverflow)?
        / BPS_DENOMINATOR) as u64;
    let promo_cut = ((price as u128)
        .checked_mul(cfg.promo_bps as u128)
        .ok_or(TapMaybeError::MathOverflow)?
        / BPS_DENOMINATOR) as u64;

    let roll = random_u8_with_range(&randomness, 0, 99);

    // Live solvency checks (zero-underflow guards)
    let live_pool_usdc = read_spl_amount(
        &ctx.accounts.reward_pool_usdc_ata.to_account_info(),
        &cfg.usdc_mint,
    )?;
    let pool_solvent = live_pool_usdc >= price && pool.tracked_pool_usdc >= price;

    let live_nvdax = read_spl_amount(
        &ctx.accounts.nvdax_vault_ata.to_account_info(),
        &cfg.nvdax_mint,
    )?;
    let nvdax_funded =
        live_nvdax >= cfg.nvdax_payout_raw && pool.tracked_nvdax_vault_raw >= cfg.nvdax_payout_raw;

    let live_netx = read_spl_amount(
        &ctx.accounts.netx_vault_ata.to_account_info(),
        &cfg.netx_mint,
    )?;
    let netx_funded =
        live_netx >= cfg.netx_payout_raw && pool.tracked_netx_vault_raw >= cfg.netx_payout_raw;

    // Resolve outcome with automatic solvent degradation: A -> B -> C
    let outcome = if roll < cfg.free_threshold && pool_solvent {
        OutcomeType::FreeRebate
    } else if roll < cfg.stock_threshold {
        let prefer_nvdax = (randomness[1] & 1) == 0;
        if prefer_nvdax {
            if nvdax_funded {
                OutcomeType::StockNvdax
            } else if netx_funded {
                OutcomeType::StockNetx
            } else {
                OutcomeType::NormalPaid
            }
        } else if netx_funded {
            OutcomeType::StockNetx
        } else if nvdax_funded {
            OutcomeType::StockNvdax
        } else {
            OutcomeType::NormalPaid
        }
    } else {
        OutcomeType::NormalPaid
    };

    let merchant_key = cfg.key();
    let vault_bump = [cfg.vault_authority_bump];
    let vault_seeds: &[&[u8]] = &[VAULT_AUTH_SEED, merchant_key.as_ref(), &vault_bump];
    let signer_seeds: &[&[&[u8]]] = &[vault_seeds];
    let token_program_key = ctx.accounts.token_program.key();
    let vault_auth_info = ctx.accounts.vault_authority.to_account_info();

    let buyer_paid_usdc: u64;
    let rebate_usdc: u64;
    let promo_to_pool_usdc: u64;
    let merchant_net_usdc: u64;
    let mut stock_mint = Pubkey::default();
    let mut stock_amount_raw: u64 = 0;
    let mut stock_value_micro_usd: u64 = 0;
    let mut stock_settled = true;

    match outcome {
        OutcomeType::FreeRebate => {
            // Branch A: Buyer gets 100% escrow refunded; RewardPool pays 99% Merchant + 1% FeeVault.
            merchant_net_usdc = price
                .checked_sub(platform_fee)
                .ok_or(TapMaybeError::MathOverflow)?;
            buyer_paid_usdc = 0;
            rebate_usdc = price;
            promo_to_pool_usdc = 0;

            transfer_spl_signed(
                token_program_key,
                ctx.accounts.escrow_usdc_ata.to_account_info(),
                ctx.accounts.buyer_usdc_ata.to_account_info(),
                vault_auth_info.clone(),
                price,
                signer_seeds,
            )?;
            transfer_spl_signed(
                token_program_key,
                ctx.accounts.reward_pool_usdc_ata.to_account_info(),
                ctx.accounts.merchant_usdc_ata.to_account_info(),
                vault_auth_info.clone(),
                merchant_net_usdc,
                signer_seeds,
            )?;
            transfer_spl_signed(
                token_program_key,
                ctx.accounts.reward_pool_usdc_ata.to_account_info(),
                ctx.accounts.fee_vault_usdc_ata.to_account_info(),
                vault_auth_info.clone(),
                platform_fee,
                signer_seeds,
            )?;

            pool.tracked_pool_usdc = pool
                .tracked_pool_usdc
                .checked_sub(price)
                .ok_or(TapMaybeError::MathOverflow)?;
            pool.tracked_fee_vault_usdc = pool
                .tracked_fee_vault_usdc
                .checked_add(platform_fee)
                .ok_or(TapMaybeError::MathOverflow)?;
            pool.tracked_merchant_usdc = pool
                .tracked_merchant_usdc
                .checked_add(merchant_net_usdc)
                .ok_or(TapMaybeError::MathOverflow)?;
            pool.total_free_wins = pool
                .total_free_wins
                .checked_add(1)
                .ok_or(TapMaybeError::MathOverflow)?;
            pool.total_rebates_paid_usdc = pool
                .total_rebates_paid_usdc
                .checked_add(price)
                .ok_or(TapMaybeError::MathOverflow)?;

            session.total_free_wins = session
                .total_free_wins
                .checked_add(1)
                .ok_or(TapMaybeError::MathOverflow)?;
        }
        OutcomeType::StockNvdax | OutcomeType::StockNetx => {
            // Branch B: Escrow splits 4% Pool + 1% FeeVault + 95% Merchant, plus +$0.50 Stock bonus.
            merchant_net_usdc = price
                .checked_sub(promo_cut)
                .ok_or(TapMaybeError::MathOverflow)?
                .checked_sub(platform_fee)
                .ok_or(TapMaybeError::MathOverflow)?;
            buyer_paid_usdc = price;
            rebate_usdc = 0;
            promo_to_pool_usdc = promo_cut;

            transfer_spl_signed(
                token_program_key,
                ctx.accounts.escrow_usdc_ata.to_account_info(),
                ctx.accounts.reward_pool_usdc_ata.to_account_info(),
                vault_auth_info.clone(),
                promo_cut,
                signer_seeds,
            )?;
            transfer_spl_signed(
                token_program_key,
                ctx.accounts.escrow_usdc_ata.to_account_info(),
                ctx.accounts.fee_vault_usdc_ata.to_account_info(),
                vault_auth_info.clone(),
                platform_fee,
                signer_seeds,
            )?;
            transfer_spl_signed(
                token_program_key,
                ctx.accounts.escrow_usdc_ata.to_account_info(),
                ctx.accounts.merchant_usdc_ata.to_account_info(),
                vault_auth_info.clone(),
                merchant_net_usdc,
                signer_seeds,
            )?;

            pool.tracked_pool_usdc = pool
                .tracked_pool_usdc
                .checked_add(promo_cut)
                .ok_or(TapMaybeError::MathOverflow)?;
            pool.tracked_fee_vault_usdc = pool
                .tracked_fee_vault_usdc
                .checked_add(platform_fee)
                .ok_or(TapMaybeError::MathOverflow)?;
            pool.tracked_merchant_usdc = pool
                .tracked_merchant_usdc
                .checked_add(merchant_net_usdc)
                .ok_or(TapMaybeError::MathOverflow)?;
            pool.total_promo_inflow_usdc = pool
                .total_promo_inflow_usdc
                .checked_add(promo_cut)
                .ok_or(TapMaybeError::MathOverflow)?;

            stock_value_micro_usd = cfg.stock_bonus_value_micro_usd;
            session.total_stock_wins = session
                .total_stock_wins
                .checked_add(1)
                .ok_or(TapMaybeError::MathOverflow)?;

            if outcome == OutcomeType::StockNvdax {
                stock_mint = cfg.nvdax_mint;
                stock_amount_raw = cfg.nvdax_payout_raw;
                pool.total_stock_nvdax_wins = pool
                    .total_stock_nvdax_wins
                    .checked_add(1)
                    .ok_or(TapMaybeError::MathOverflow)?;
                // Always settled via atomic `[ensureMagicAtaDestinationIx (ix 36), settle_stock_bonus]`
                // so uninitialized buyer stock ATAs never trigger ER InvalidWritableAccount in VRF callbacks.
                stock_settled = false;
            } else {
                stock_mint = cfg.netx_mint;
                stock_amount_raw = cfg.netx_payout_raw;
                pool.total_stock_netx_wins = pool
                    .total_stock_netx_wins
                    .checked_add(1)
                    .ok_or(TapMaybeError::MathOverflow)?;
                stock_settled = false;
            }
        }
        OutcomeType::NormalPaid | OutcomeType::None => {
            // Branch C: Escrow splits 4% Pool + 1% FeeVault + 95% Merchant.
            merchant_net_usdc = price
                .checked_sub(promo_cut)
                .ok_or(TapMaybeError::MathOverflow)?
                .checked_sub(platform_fee)
                .ok_or(TapMaybeError::MathOverflow)?;
            buyer_paid_usdc = price;
            rebate_usdc = 0;
            promo_to_pool_usdc = promo_cut;

            transfer_spl_signed(
                token_program_key,
                ctx.accounts.escrow_usdc_ata.to_account_info(),
                ctx.accounts.reward_pool_usdc_ata.to_account_info(),
                vault_auth_info.clone(),
                promo_cut,
                signer_seeds,
            )?;
            transfer_spl_signed(
                token_program_key,
                ctx.accounts.escrow_usdc_ata.to_account_info(),
                ctx.accounts.fee_vault_usdc_ata.to_account_info(),
                vault_auth_info.clone(),
                platform_fee,
                signer_seeds,
            )?;
            transfer_spl_signed(
                token_program_key,
                ctx.accounts.escrow_usdc_ata.to_account_info(),
                ctx.accounts.merchant_usdc_ata.to_account_info(),
                vault_auth_info,
                merchant_net_usdc,
                signer_seeds,
            )?;

            pool.tracked_pool_usdc = pool
                .tracked_pool_usdc
                .checked_add(promo_cut)
                .ok_or(TapMaybeError::MathOverflow)?;
            pool.tracked_fee_vault_usdc = pool
                .tracked_fee_vault_usdc
                .checked_add(platform_fee)
                .ok_or(TapMaybeError::MathOverflow)?;
            pool.tracked_merchant_usdc = pool
                .tracked_merchant_usdc
                .checked_add(merchant_net_usdc)
                .ok_or(TapMaybeError::MathOverflow)?;
            pool.total_normal_paids = pool
                .total_normal_paids
                .checked_add(1)
                .ok_or(TapMaybeError::MathOverflow)?;
            pool.total_promo_inflow_usdc = pool
                .total_promo_inflow_usdc
                .checked_add(promo_cut)
                .ok_or(TapMaybeError::MathOverflow)?;
        }
    }

    let clock = Clock::get()?;

    pool.total_checkouts = pool
        .total_checkouts
        .checked_add(1)
        .ok_or(TapMaybeError::MathOverflow)?;
    pool.total_volume_usdc = pool
        .total_volume_usdc
        .checked_add(price)
        .ok_or(TapMaybeError::MathOverflow)?;
    pool.last_updated_slot = clock.slot;

    session.status = CheckoutStatus::Fulfilled;
    session.vrf_requested = false;
    session.pending_item_id = 0;
    session.pending_price_usdc = 0;
    session.pending_created_slot = 0;
    session.last_order_nonce = expected_nonce;
    session.last_item_id = item_id;
    session.last_item_price_usdc = price;
    session.last_buyer_paid_usdc = buyer_paid_usdc;
    session.last_rebate_usdc = rebate_usdc;
    session.last_promo_to_pool_usdc = promo_to_pool_usdc;
    session.last_platform_fee_usdc = platform_fee;
    session.last_merchant_net_usdc = merchant_net_usdc;
    session.last_outcome = outcome;
    session.last_vrf_roll = roll;
    session.last_vrf_randomness = randomness;
    session.last_stock_mint = stock_mint;
    session.last_stock_amount_raw = stock_amount_raw;
    session.last_stock_value_micro_usd = stock_value_micro_usd;
    session.last_stock_settled = stock_settled;
    session.last_settled_slot = clock.slot;
    session.last_settled_at = clock.unix_timestamp;
    session.total_taps = session
        .total_taps
        .checked_add(1)
        .ok_or(TapMaybeError::MathOverflow)?;

    emit!(CheckoutResolvedEvent {
        merchant_config: merchant_key,
        buyer: buyer_key,
        order_nonce: expected_nonce,
        item_id,
        outcome: outcome as u8,
        vrf_roll: roll,
        vrf_randomness: randomness,
        item_price_usdc: price,
        buyer_paid_usdc,
        rebate_usdc,
        promo_to_pool_usdc,
        platform_fee_usdc: platform_fee,
        merchant_net_usdc,
        stock_mint,
        stock_amount_raw,
        stock_settled,
        pool_balance_after: pool.tracked_pool_usdc,
        slot: clock.slot,
    });

    Ok(())
}
