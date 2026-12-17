use anchor_lang::prelude::*;
use ephemeral_rollups_sdk::anchor::ephemeral;

pub mod constants;
pub mod errors;
pub mod events;
pub mod instructions;
pub mod state;

use instructions::*;
use state::StockTicker;

declare_id!("HgVKBsXiVjnfpFVcGrsEtq2diaGweK8ptg6vVTLzPYKd");

#[ephemeral]
#[program]
pub mod tapmaybe {
    use super::*;

    #[allow(clippy::too_many_arguments)]
    pub fn initialize_merchant(
        ctx: Context<InitializeMerchant>,
        seed_tag: u8,
        promo_bps: u16,
        platform_fee_bps: u16,
        free_threshold: u8,
        stock_threshold: u8,
        stock_bonus_value_micro_usd: u64,
        nvdax_payout_raw: u64,
        netx_payout_raw: u64,
        menu_prices: [u64; 3],
    ) -> Result<()> {
        instructions::initialize_merchant::handler(
            ctx,
            seed_tag,
            promo_bps,
            platform_fee_bps,
            free_threshold,
            stock_threshold,
            stock_bonus_value_micro_usd,
            nvdax_payout_raw,
            netx_payout_raw,
            menu_prices,
        )
    }

    pub fn fund_reward_pool(ctx: Context<FundRewardPool>, amount_usdc: u64) -> Result<()> {
        instructions::fund_reward_pool::handler(ctx, amount_usdc)
    }

    pub fn fund_stock_vault(
        ctx: Context<FundStockVault>,
        ticker: StockTicker,
        amount_raw: u64,
    ) -> Result<()> {
        instructions::fund_stock_vault::handler(ctx, ticker, amount_raw)
    }

    pub fn delegate_pool(
        ctx: Context<DelegatePool>,
        validator: Pubkey,
        delegate_fee_payer: bool,
    ) -> Result<()> {
        instructions::delegate_pool::handler(ctx, validator, delegate_fee_payer)
    }

    pub fn init_session(ctx: Context<InitSession>, session_delegate: Pubkey) -> Result<()> {
        instructions::init_session::handler(ctx, session_delegate)
    }

    pub fn delegate_session(ctx: Context<DelegateSession>, validator: Pubkey) -> Result<()> {
        instructions::delegate_session::handler(ctx, validator)
    }

    pub fn create_checkout(ctx: Context<CreateCheckout>, item_id: u8) -> Result<()> {
        instructions::create_checkout::handler(ctx, item_id)
    }

    pub fn create_custom_checkout(
        ctx: Context<CreateCustomCheckout>,
        amount_usdc: u64,
    ) -> Result<()> {
        instructions::create_custom_checkout::handler(ctx, amount_usdc)
    }

    pub fn update_merchant_config(
        ctx: Context<UpdateMerchantConfig>,
        promo_bps: u16,
        free_threshold: u8,
        stock_threshold: u8,
        menu_prices: [u64; 3],
    ) -> Result<()> {
        instructions::update_merchant_config::handler(
            ctx,
            promo_bps,
            free_threshold,
            stock_threshold,
            menu_prices,
        )
    }

    pub fn request_vrf_roll(ctx: Context<RequestVrfRoll>, client_seed: [u8; 32]) -> Result<()> {
        instructions::request_vrf_roll::handler(ctx, client_seed)
    }

    pub fn vrf_callback(
        ctx: Context<VrfCallback>,
        randomness: [u8; 32],
        expected_nonce: u64,
    ) -> Result<()> {
        instructions::vrf_callback::handler(ctx, randomness, expected_nonce)
    }

    pub fn settle_stock_bonus(ctx: Context<SettleStockBonus>) -> Result<()> {
        instructions::settle_stock_bonus::handler(ctx)
    }

    pub fn commit_receipt(ctx: Context<CommitReceipt>) -> Result<()> {
        instructions::commit_receipt::handler(ctx)
    }

    pub fn cancel_stale_checkout(ctx: Context<CancelStaleCheckout>) -> Result<()> {
        instructions::cancel_stale_checkout::handler(ctx)
    }
}
