use anchor_lang::prelude::*;
use ephemeral_rollups_sdk::vrf::consts::{
    program_identity_pubkey, DEFAULT_EPHEMERAL_QUEUE as SDK_DEFAULT_EPHEMERAL_QUEUE,
    DEFAULT_QUEUE as SDK_DEFAULT_QUEUE,
};

pub const MERCHANT_SEED: &[u8] = b"merchant";
pub const REWARD_POOL_SEED: &[u8] = b"reward_pool";
pub const SESSION_SEED: &[u8] = b"session";
pub const VAULT_AUTH_SEED: &[u8] = b"vault_auth";
pub const ER_FEE_PAYER_SEED: &[u8] = b"er_fee_payer";

pub const BPS_DENOMINATOR: u128 = 10_000;
pub const MAX_TOTAL_BPS: u16 = 2_500;
pub const MAX_UPDATE_PROMO_BPS: u16 = 1_500;
pub const MAX_UPDATE_TOTAL_BPS: u16 = 2_000;
pub const MIN_CUSTOM_BILL_USDC: u64 = 500_000; // $0.50
pub const MAX_CUSTOM_BILL_USDC: u64 = 250_000_000; // $250.00

pub const SPL_TOKEN_ACCOUNT_LEN: usize = 165;
pub const SPL_TOKEN_MINT_OFFSET: usize = 0;
pub const SPL_TOKEN_OWNER_OFFSET: usize = 32;
pub const SPL_TOKEN_AMOUNT_OFFSET: usize = 64;
pub const SPL_TOKEN_STATE_OFFSET: usize = 108;
pub const SPL_TOKEN_STATE_INITIALIZED: u8 = 1;

pub const STALE_CHECKOUT_SLOTS: u64 = 400;
pub const ADMIN_STALE_CHECKOUT_SLOTS: u64 = 20;

/// Compile-time program-scoped VRF identity PDA for `crate::ID`.
pub const PROGRAM_IDENTITY: Pubkey = program_identity_pubkey(&crate::ID);

/// Free (`0` lamports) Ephemeral Rollup VRF Oracle Queue.
pub const DEFAULT_EPHEMERAL_QUEUE: Pubkey = SDK_DEFAULT_EPHEMERAL_QUEUE;

/// Solana Devnet Base-Layer VRF Oracle Queue (Emergency Fallback 2).
pub const DEFAULT_QUEUE: Pubkey = SDK_DEFAULT_QUEUE;
