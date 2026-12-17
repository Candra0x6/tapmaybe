import { PublicKey } from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID_STR,
  DELEGATION_PROGRAM_ID,
  PDA_SEEDS,
  TAPMAYBE_PROGRAM_ID,
  TOKEN_PROGRAM_ID_STR,
} from "./constants";
import type { RailSeedTag } from "./types";

const encoder = new TextEncoder();

function seedBytes(label: string): Uint8Array {
  return encoder.encode(label);
}

const DEFAULT_PROGRAM_PUBKEY = new PublicKey(TAPMAYBE_PROGRAM_ID);
const DELEGATION_PROGRAM_PUBKEY = new PublicKey(DELEGATION_PROGRAM_ID);
const TOKEN_PROGRAM_PUBKEY = new PublicKey(TOKEN_PROGRAM_ID_STR);
const ASSOCIATED_TOKEN_PROGRAM_PUBKEY = new PublicKey(
  ASSOCIATED_TOKEN_PROGRAM_ID_STR,
);

/**
 * MerchantConfig PDA: `[b"merchant", authority.key().as_ref(), &[seed_tag]]`
 */
export function deriveMerchantConfigPda(
  authority: PublicKey,
  seedTag: RailSeedTag,
  programId: PublicKey = DEFAULT_PROGRAM_PUBKEY,
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [
      seedBytes(PDA_SEEDS.MERCHANT),
      authority.toBuffer(),
      Uint8Array.of(seedTag),
    ],
    programId,
  );
}

/**
 * RewardPool PDA: `[b"reward_pool", merchant_config.key().as_ref()]`
 */
export function deriveRewardPoolPda(
  merchantConfig: PublicKey,
  programId: PublicKey = DEFAULT_PROGRAM_PUBKEY,
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [seedBytes(PDA_SEEDS.REWARD_POOL), merchantConfig.toBuffer()],
    programId,
  );
}

/**
 * CheckoutSession PDA: `[b"session", merchant_config.key().as_ref(), buyer.key().as_ref()]`
 */
export function deriveCheckoutSessionPda(
  merchantConfig: PublicKey,
  buyer: PublicKey,
  programId: PublicKey = DEFAULT_PROGRAM_PUBKEY,
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [
      seedBytes(PDA_SEEDS.SESSION),
      merchantConfig.toBuffer(),
      buyer.toBuffer(),
    ],
    programId,
  );
}

/**
 * vault_authority Signer PDA: `[b"vault_auth", merchant_config.key().as_ref()]`
 */
export function deriveVaultAuthorityPda(
  merchantConfig: PublicKey,
  programId: PublicKey = DEFAULT_PROGRAM_PUBKEY,
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [seedBytes(PDA_SEEDS.VAULT_AUTH), merchantConfig.toBuffer()],
    programId,
  );
}

/**
 * er_fee_payer Commit Payer PDA: `[b"er_fee_payer", merchant_config.key().as_ref()]`
 */
export function deriveErFeePayerPda(
  merchantConfig: PublicKey,
  programId: PublicKey = DEFAULT_PROGRAM_PUBKEY,
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [seedBytes(PDA_SEEDS.ER_FEE_PAYER), merchantConfig.toBuffer()],
    programId,
  );
}

/**
 * MagicBlock `magic-fee-vault` PDA: `[b"magic-fee-vault", validator.key().as_ref()]`
 * Owned by DELEGATION_PROGRAM_ID.
 */
export function deriveMagicFeeVaultPda(
  validator: PublicKey,
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [seedBytes(PDA_SEEDS.MAGIC_FEE_VAULT), validator.toBuffer()],
    DELEGATION_PROGRAM_PUBKEY,
  );
}

/**
 * Canonical SPL Associated Token Account PDA (pure @solana/web3.js, browser-safe).
 */
export function deriveCanonicalAta(
  owner: PublicKey,
  mint: PublicKey,
  tokenProgramId: PublicKey = TOKEN_PROGRAM_PUBKEY,
): PublicKey {
  const [ata] = PublicKey.findProgramAddressSync(
    [owner.toBuffer(), tokenProgramId.toBuffer(), mint.toBuffer()],
    ASSOCIATED_TOKEN_PROGRAM_PUBKEY,
  );
  return ata;
}
