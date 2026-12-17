use anchor_lang::prelude::*;
use anchor_lang::Discriminator;
use anchor_spl::associated_token::get_associated_token_address;
use anchor_spl::token;
use ephemeral_rollups_sdk::anchor::vrf;
use ephemeral_rollups_sdk::vrf::instructions::{
    create_request_randomness_ix_const, RequestRandomnessParams,
};
use ephemeral_rollups_sdk::vrf::types::SerializableAccountMeta;

use crate::constants::{
    DEFAULT_EPHEMERAL_QUEUE, DEFAULT_QUEUE, PROGRAM_IDENTITY, REWARD_POOL_SEED, SESSION_SEED,
    VAULT_AUTH_SEED,
};
use crate::errors::TapMaybeError;
use crate::state::{CheckoutSession, CheckoutStatus, MerchantConfig};

#[vrf]
#[derive(Accounts)]
pub struct RequestVrfRoll<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,

    pub merchant_config: Box<Account<'info, MerchantConfig>>,

    /// CHECK: RewardPool PDA verified by canonical seeds
    #[account(
        seeds = [REWARD_POOL_SEED, merchant_config.key().as_ref()],
        bump,
    )]
    pub reward_pool: UncheckedAccount<'info>,

    #[account(
        mut,
        seeds = [SESSION_SEED, merchant_config.key().as_ref(), checkout_session.buyer.as_ref()],
        bump = checkout_session.bump,
        constraint = checkout_session.merchant_config == merchant_config.key() @ TapMaybeError::InvalidTokenAccount,
    )]
    pub checkout_session: Box<Account<'info, CheckoutSession>>,

    /// CHECK: Validated against DEFAULT_EPHEMERAL_QUEUE or DEFAULT_QUEUE in handler
    #[account(mut)]
    pub oracle_queue: UncheckedAccount<'info>,
}

pub fn handler(ctx: Context<RequestVrfRoll>, client_seed: [u8; 32]) -> Result<()> {
    let cfg = &ctx.accounts.merchant_config;
    let session = &mut ctx.accounts.checkout_session;

    let payer_key = ctx.accounts.payer.key();
    let is_authorized = payer_key == session.buyer
        || (session.session_delegate != Pubkey::default() && payer_key == session.session_delegate)
        || payer_key == cfg.authority;
    require!(is_authorized, TapMaybeError::UnauthorizedSigner);

    require!(
        session.status == CheckoutStatus::PendingVrf,
        TapMaybeError::CheckoutNotPending
    );
    require!(!session.vrf_requested, TapMaybeError::VrfAlreadyRequested);

    let queue_key = ctx.accounts.oracle_queue.key();
    require!(
        queue_key == DEFAULT_EPHEMERAL_QUEUE || queue_key == DEFAULT_QUEUE,
        TapMaybeError::InvalidOracleQueue
    );

    let merchant_key = cfg.key();
    let vault_authority = Pubkey::create_program_address(
        &[
            VAULT_AUTH_SEED,
            merchant_key.as_ref(),
            &[cfg.vault_authority_bump],
        ],
        &crate::ID,
    )
    .map_err(|_| error!(TapMaybeError::InvalidTokenAccount))?;

    let buyer_usdc_ata = get_associated_token_address(&session.buyer, &cfg.usdc_mint);
    let buyer_nvdax_ata = get_associated_token_address(&session.buyer, &cfg.nvdax_mint);
    let buyer_netx_ata = get_associated_token_address(&session.buyer, &cfg.netx_mint);

    // Mix order_nonce into caller_seed so every VRF request is guaranteed unique.
    let mut caller_seed = client_seed;
    let nonce_bytes = session.order_nonce.to_le_bytes();
    for (idx, b) in nonce_bytes.iter().enumerate() {
        caller_seed[idx] ^= *b;
    }

    // Exact 14 callback account metas matching `VrfCallback` fields 1..14
    // (account index 0 is `vrf_program_identity`, auto-injected by `#[vrf_callback]`).
    let callback_metas = vec![
        SerializableAccountMeta {
            pubkey: merchant_key,
            is_signer: false,
            is_writable: false,
        },
        SerializableAccountMeta {
            pubkey: ctx.accounts.reward_pool.key(),
            is_signer: false,
            is_writable: true,
        },
        SerializableAccountMeta {
            pubkey: session.key(),
            is_signer: false,
            is_writable: true,
        },
        SerializableAccountMeta {
            pubkey: vault_authority,
            is_signer: false,
            is_writable: false,
        },
        SerializableAccountMeta {
            pubkey: cfg.escrow_usdc_ata,
            is_signer: false,
            is_writable: true,
        },
        SerializableAccountMeta {
            pubkey: buyer_usdc_ata,
            is_signer: false,
            is_writable: true,
        },
        SerializableAccountMeta {
            pubkey: cfg.merchant_usdc_ata,
            is_signer: false,
            is_writable: true,
        },
        SerializableAccountMeta {
            pubkey: cfg.reward_pool_usdc_ata,
            is_signer: false,
            is_writable: true,
        },
        SerializableAccountMeta {
            pubkey: cfg.fee_vault_usdc_ata,
            is_signer: false,
            is_writable: true,
        },
        SerializableAccountMeta {
            pubkey: cfg.nvdax_vault_ata,
            is_signer: false,
            is_writable: false,
        },
        SerializableAccountMeta {
            pubkey: cfg.netx_vault_ata,
            is_signer: false,
            is_writable: false,
        },
        SerializableAccountMeta {
            pubkey: buyer_nvdax_ata,
            is_signer: false,
            is_writable: false,
        },
        SerializableAccountMeta {
            pubkey: buyer_netx_ata,
            is_signer: false,
            is_writable: false,
        },
        SerializableAccountMeta {
            pubkey: token::ID,
            is_signer: false,
            is_writable: false,
        },
    ];

    session.vrf_requested = true;

    let ix = create_request_randomness_ix_const(
        RequestRandomnessParams {
            payer: payer_key,
            oracle_queue: queue_key,
            callback_program_id: crate::ID,
            callback_discriminator: crate::instruction::VrfCallback::DISCRIMINATOR.to_vec(),
            accounts_metas: Some(callback_metas),
            caller_seed,
            callback_args: Some(nonce_bytes.to_vec()),
        },
        PROGRAM_IDENTITY,
    );

    ctx.accounts
        .invoke_signed_vrf(&ctx.accounts.payer.to_account_info(), &ix)?;

    Ok(())
}
