use anchor_lang::prelude::*;

#[event]
pub struct CheckoutCreatedEvent {
    pub merchant_config: Pubkey,
    pub buyer: Pubkey,
    pub order_nonce: u64,
    pub item_id: u8,
    pub price_usdc: u64,
    pub slot: u64,
}

#[event]
pub struct CheckoutResolvedEvent {
    pub merchant_config: Pubkey,
    pub buyer: Pubkey,
    pub order_nonce: u64,
    pub item_id: u8,
    pub outcome: u8,
    pub vrf_roll: u8,
    pub vrf_randomness: [u8; 32],
    pub item_price_usdc: u64,
    pub buyer_paid_usdc: u64,
    pub rebate_usdc: u64,
    pub promo_to_pool_usdc: u64,
    pub platform_fee_usdc: u64,
    pub merchant_net_usdc: u64,
    pub stock_mint: Pubkey,
    pub stock_amount_raw: u64,
    pub stock_settled: bool,
    pub pool_balance_after: u64,
    pub slot: u64,
}

#[event]
pub struct StockSettledEvent {
    pub buyer: Pubkey,
    pub order_nonce: u64,
    pub stock_mint: Pubkey,
    pub stock_amount_raw: u64,
    pub destination_ata: Pubkey,
    pub slot: u64,
}

#[event]
pub struct ReceiptCommittedEvent {
    pub buyer: Pubkey,
    pub order_nonce: u64,
    pub outcome: u8,
    pub vrf_roll: u8,
    pub vrf_randomness: [u8; 32],
    pub slot: u64,
}

#[event]
pub struct MerchantConfigUpdatedEvent {
    pub merchant_config: Pubkey,
    pub updated_by: Pubkey,
    pub promo_bps: u16,
    pub free_threshold: u8,
    pub stock_threshold: u8,
    pub menu_prices: [u64; 3],
    pub slot: u64,
}
