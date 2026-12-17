use anchor_lang::prelude::*;
use anchor_spl::token::{self, Transfer};

use crate::constants::{
    SPL_TOKEN_ACCOUNT_LEN, SPL_TOKEN_AMOUNT_OFFSET, SPL_TOKEN_MINT_OFFSET, SPL_TOKEN_OWNER_OFFSET,
    SPL_TOKEN_STATE_INITIALIZED, SPL_TOKEN_STATE_OFFSET,
};
use crate::errors::TapMaybeError;

pub fn assert_valid_spl_account(acc: &AccountInfo, expected_mint: &Pubkey) -> Result<()> {
    require_keys_eq!(*acc.owner, token::ID, TapMaybeError::InvalidTokenAccount);
    require!(
        acc.data_len() == SPL_TOKEN_ACCOUNT_LEN,
        TapMaybeError::InvalidTokenAccount
    );
    let data = acc.try_borrow_data()?;
    require!(
        &data[SPL_TOKEN_MINT_OFFSET..SPL_TOKEN_MINT_OFFSET + 32] == expected_mint.as_ref(),
        TapMaybeError::InvalidTokenAccount
    );
    require!(
        data[SPL_TOKEN_STATE_OFFSET] == SPL_TOKEN_STATE_INITIALIZED,
        TapMaybeError::InvalidTokenAccount
    );
    Ok(())
}

pub fn is_initialized_spl_ata(
    acc: &AccountInfo,
    expected_mint: &Pubkey,
    expected_owner: &Pubkey,
) -> Result<bool> {
    if *acc.owner != token::ID || acc.data_len() != SPL_TOKEN_ACCOUNT_LEN {
        return Ok(false);
    }
    let data = acc.try_borrow_data()?;
    Ok(
        &data[SPL_TOKEN_MINT_OFFSET..SPL_TOKEN_MINT_OFFSET + 32] == expected_mint.as_ref()
            && &data[SPL_TOKEN_OWNER_OFFSET..SPL_TOKEN_OWNER_OFFSET + 32]
                == expected_owner.as_ref()
            && data[SPL_TOKEN_STATE_OFFSET] == SPL_TOKEN_STATE_INITIALIZED,
    )
}

pub fn read_spl_amount(acc: &AccountInfo, expected_mint: &Pubkey) -> Result<u64> {
    if *acc.owner != token::ID || acc.data_len() != SPL_TOKEN_ACCOUNT_LEN {
        return Ok(0);
    }
    let data = acc.try_borrow_data()?;
    if &data[SPL_TOKEN_MINT_OFFSET..SPL_TOKEN_MINT_OFFSET + 32] != expected_mint.as_ref()
        || data[SPL_TOKEN_STATE_OFFSET] != SPL_TOKEN_STATE_INITIALIZED
    {
        return Ok(0);
    }
    let amount_bytes: [u8; 8] = data[SPL_TOKEN_AMOUNT_OFFSET..SPL_TOKEN_AMOUNT_OFFSET + 8]
        .try_into()
        .map_err(|_| error!(TapMaybeError::InvalidTokenAccount))?;
    Ok(u64::from_le_bytes(amount_bytes))
}

pub fn transfer_spl<'info>(
    token_program: Pubkey,
    from: AccountInfo<'info>,
    to: AccountInfo<'info>,
    authority: AccountInfo<'info>,
    amount: u64,
) -> Result<()> {
    if amount == 0 {
        return Ok(());
    }
    let cpi_ctx = CpiContext::new(token_program, Transfer { from, to, authority });
    token::transfer(cpi_ctx, amount)
}

pub fn transfer_spl_signed<'info>(
    token_program: Pubkey,
    from: AccountInfo<'info>,
    to: AccountInfo<'info>,
    authority: AccountInfo<'info>,
    amount: u64,
    signer_seeds: &[&[&[u8]]],
) -> Result<()> {
    if amount == 0 {
        return Ok(());
    }
    let cpi_ctx = CpiContext::new_with_signer(
        token_program,
        Transfer { from, to, authority },
        signer_seeds,
    );
    token::transfer(cpi_ctx, amount)
}
