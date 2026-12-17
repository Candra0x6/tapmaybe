use anchor_lang::prelude::*;

#[error_code]
pub enum TapMaybeError {
    #[msg("Invalid menu item ID (expected 1, 2, or 3)")]
    InvalidMenuItem,
    #[msg("Invalid basis points configuration")]
    InvalidBpsConfig,
    #[msg("Invalid VRF probability thresholds")]
    InvalidVrfThresholds,
    #[msg("Checkout session already has a pending VRF request")]
    CheckoutAlreadyPending,
    #[msg("Checkout session is not awaiting a VRF roll")]
    CheckoutNotPending,
    #[msg("VRF request already dispatched for current order nonce")]
    VrfAlreadyRequested,
    #[msg("VRF callback nonce does not match active checkout order")]
    StaleVrfNonce,
    #[msg("Unsupported VRF oracle queue")]
    InvalidOracleQueue,
    #[msg("Unauthorized checkout signer")]
    UnauthorizedSigner,
    #[msg("Invalid vault or token account address")]
    InvalidTokenAccount,
    #[msg("No unsettled stock bonus available for this session")]
    NoPendingStockBonus,
    #[msg("Checkout is not stale yet; wait before cancelling")]
    CheckoutNotStale,
    #[msg("Arithmetic overflow or underflow")]
    MathOverflow,
    #[msg("Funding amount must be greater than zero")]
    ZeroAmount,
    #[msg("Bill or menu price out of allowed range ($0.50 to $250.00)")]
    InvalidBillAmount,
}
