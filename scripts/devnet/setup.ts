import fs from "node:fs";
import path from "node:path";
import { BN } from "@coral-xyz/anchor";
import {
  createClosePermissionInstruction,
  delegateEphemeralAtaIx,
  deriveEphemeralAta,
  deriveRentPda,
  deriveVault,
  deriveVaultAta,
  initEphemeralAtaIx,
  initRentPdaIx,
  initVaultAtaIx,
  initVaultIx,
  permissionPdaFromAccount,
  transferToVaultIx,
} from "@magicblock-labs/ephemeral-rollups-sdk";
import {
  createApproveInstruction,
  createAssociatedTokenAccountIdempotentInstruction,
  createMint,
  createMintToInstruction,
  getAssociatedTokenAddressSync,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  type TransactionInstruction,
} from "@solana/web3.js";
import {
  ASIA_ER_VALIDATOR,
  DELEGATION_PROGRAM_ID,
  DEMO_CARD_POOL_SIZE,
  FREE_THRESHOLD,
  INITIAL_DEMO_BALANCE_USDC_MICRO,
  MENU_PRICES_BY_ID,
  PLATFORM_FEE_BPS,
  PROMO_BPS,
  RAIL_SEED_TAG,
  STOCK_BONUS_VALUE_MICRO_USD,
  STOCK_METADATA,
  STOCK_THRESHOLD,
  TAPMAYBE_PROGRAM_ID,
  TEE_VALIDATOR,
  USDC_DECIMALS,
  deriveCanonicalAta,
  deriveCheckoutSessionPda,
  deriveErFeePayerPda,
  deriveMerchantConfigPda,
  deriveRewardPoolPda,
  deriveVaultAuthorityPda,
  deploymentConfigSchema,
  type DemoCardDeploymentEntry,
  type DeploymentConfig,
  type ExecutionRail,
  type RailDeploymentConfig,
  type RailSeedTag,
} from "@tapmaybe/shared";
import {
  ASIA_ER_RPC_URL,
  DEPLOYMENT_FILE,
  L1_RPC_URL,
  ROOT_ENV_LOCAL,
  TEE_RPC_URL,
  WEB_ENV_LOCAL,
  buildCreateMetadataV3Ix,
  createAuthenticatedTeeConnection,
  createProgram,
  getProgramId,
  keypairFromArray,
  loadAuthorityKeypair,
  loadOrCreateDemoCards,
  loadOrCreateSystemWallets,
  probeTeeAttestation,
  resolveValidatorIdentity,
  saveSystemWallets,
  sendAndConfirmIxs,
  sleep,
} from "./lib/common.js";

const DELEGATION_PROG = new PublicKey(DELEGATION_PROGRAM_ID);
const MAX_U64 = (1n << 64n) - 1n;

const INITIAL_POOL_USDC_ER = 500_000_000; // $500.00 tUSDC
const INITIAL_POOL_USDC_L1 = 250_000_000; // $250.00 tUSDC
const INITIAL_FAUCET_USDC_ER = 12_000_000_000n; // $12,000.00 tUSDC ($500 pool + $11,500 faucet)
const INITIAL_STOCK_VAULT_RAW = 5_000_000; // 5.0 NVDAx & 5.0 NETx
const INITIAL_AUTHORITY_STOCK_ER = 6_000_000n; // 6.0 each on ER (5.0 -> vault, 1.0 reserve)
const ER_FEE_PAYER_LAMPORTS = Math.round(0.25 * LAMPORTS_PER_SOL); // 0.25 SOL

async function ensureMintWithMetadata(
  l1: Connection,
  authority: Keypair,
  existingAddr: string | undefined,
  meta: { name: string; symbol: string; uri: string },
): Promise<PublicKey> {
  if (existingAddr) {
    const pk = new PublicKey(existingAddr);
    const info = await l1.getAccountInfo(pk, "confirmed");
    if (info && info.owner.equals(TOKEN_PROGRAM_ID)) {
      console.log(`  [reuse] ${meta.symbol} mint: ${pk.toBase58()}`);
      return pk;
    }
  }
  const mint = await createMint(
    l1,
    authority,
    authority.publicKey,
    null,
    USDC_DECIMALS,
    undefined,
    { commitment: "confirmed" },
    TOKEN_PROGRAM_ID,
  );
  console.log(`  [created] ${meta.symbol} mint: ${mint.toBase58()}`);

  try {
    const metaIx = buildCreateMetadataV3Ix({
      mint,
      mintAuthority: authority.publicKey,
      payer: authority.publicKey,
      updateAuthority: authority.publicKey,
      name: meta.name,
      symbol: meta.symbol,
      uri: meta.uri,
    });
    const sig = await sendAndConfirmIxs(l1, [metaIx], authority, [], {
      label: `metadata(${meta.symbol})`,
    });
    console.log(`    metadata attached: ${sig}`);
  } catch (err) {
    console.warn(
      `    metadata warning for ${meta.symbol} (non-fatal): ${(err as Error).message}`,
    );
  }
  return mint;
}

async function ensureEsplGlobalVault(
  l1: Connection,
  authority: Keypair,
  mint: PublicKey,
  label: string,
): Promise<void> {
  const [vault] = deriveVault(mint);
  const vaultAta = deriveVaultAta(mint, vault, TOKEN_PROGRAM_ID);
  const vaultInfo = await l1.getAccountInfo(vault, "confirmed");
  if (vaultInfo) {
    console.log(`  [reuse] eSPL global vault for ${label}: ${vault.toBase58()}`);
    return;
  }
  const ixs: TransactionInstruction[] = [
    initVaultIx(vault, mint, authority.publicKey, TOKEN_PROGRAM_ID),
    initVaultAtaIx(authority.publicKey, vaultAta, vault, mint, TOKEN_PROGRAM_ID),
  ];
  const sig = await sendAndConfirmIxs(l1, ixs, authority, [], {
    label: `initVault(${label})`,
  });
  console.log(`  [init] eSPL global vault for ${label}: ${sig}`);
}

async function ensureEsplRentPda(
  l1: Connection,
  authority: Keypair,
): Promise<void> {
  const [rentPda] = deriveRentPda();
  const info = await l1.getAccountInfo(rentPda, "confirmed");
  if (info && info.lamports >= 5_000_000) {
    console.log(
      `  [ok] eSPL rent PDA funded: ${rentPda.toBase58()} (${(info.lamports / LAMPORTS_PER_SOL).toFixed(4)} SOL)`,
    );
    return;
  }
  const ixs: TransactionInstruction[] = [];
  if (!info) {
    ixs.push(initRentPdaIx(authority.publicKey, rentPda));
  }
  ixs.push(
    SystemProgram.transfer({
      fromPubkey: authority.publicKey,
      toPubkey: rentPda,
      lamports: 10_000_000,
    }),
  );
  const sig = await sendAndConfirmIxs(l1, ixs, authority, [], {
    label: "initRentPda",
  });
  console.log(`  [init] eSPL rent PDA funded: ${sig}`);
}

/**
 * Mints `amount` on L1 (if > 0) and delegates `(owner, mint)` eATA to `validator`
 * so the SPL token account materializes at `owner`'s canonical ATA on ER/PER.
 *
 * Note on Intel TDX PER (v0.2.0): SPL eATAs are private by default on `devnet-tee`
 * (outsiders receive `null` on `getAccountInfo`; owners authenticate via TEE token).
 * Legacy v1 `createEataPermissionIx` blocks custom Anchor CPIs with HTTP 403, so we
 * omit it and idempotently close any pre-existing v1 permission PDA.
 */
async function mintAndDelegateEsplAccount(params: {
  l1: Connection;
  authority: Keypair;
  owner: Keypair;
  mint: PublicKey;
  amount: bigint;
  validator: PublicKey;
  isPrivate: boolean;
  label: string;
}): Promise<boolean> {
  const { l1, authority, owner, mint, amount, validator, label } = params;
  const [ephemeralAta] = deriveEphemeralAta(owner.publicKey, mint);
  const permPda = permissionPdaFromAccount(ephemeralAta);
  const [eataInfo, permInfo] = await l1.getMultipleAccountsInfo(
    [ephemeralAta, permPda],
    "confirmed",
  );

  // Close any legacy v1 permission PDA so custom Anchor program CPIs run cleanly in TEE
  if (permInfo) {
    const extraSigners = owner.publicKey.equals(authority.publicKey)
      ? []
      : [owner];
    const closeSig = await sendAndConfirmIxs(
      l1,
      [
        createClosePermissionInstruction({
          payer: authority.publicKey,
          authority: [owner.publicKey, true],
          permissionedAccount: [ephemeralAta, false],
        }),
      ],
      authority,
      extraSigners,
      { label: `closeLegacyPerm(${label})` },
    );
    console.log(`  [cleaned] closed v1 permission PDA for ${label}: ${closeSig}`);
  }

  if (eataInfo && eataInfo.owner.equals(DELEGATION_PROG)) {
    console.log(`  [reuse] eATA already delegated: ${label}`);
    return false;
  }

  const [vault] = deriveVault(mint);
  const vaultAta = deriveVaultAta(mint, vault, TOKEN_PROGRAM_ID);
  const ownerAta = getAssociatedTokenAddressSync(
    mint,
    owner.publicKey,
    false,
    TOKEN_PROGRAM_ID,
  );

  // Ensure L1 ATA + mint balance first (if amount > 0)
  const ixs: TransactionInstruction[] = [];
  if (amount > 0n) {
    ixs.push(
      createAssociatedTokenAccountIdempotentInstruction(
        authority.publicKey,
        ownerAta,
        owner.publicKey,
        mint,
        TOKEN_PROGRAM_ID,
      ),
      createMintToInstruction(
        mint,
        ownerAta,
        authority.publicKey,
        amount,
        [],
        TOKEN_PROGRAM_ID,
      ),
    );
  }

  if (!eataInfo) {
    ixs.push(
      initEphemeralAtaIx(ephemeralAta, owner.publicKey, mint, authority.publicKey),
    );
  }

  if (amount > 0n) {
    ixs.push(
      transferToVaultIx(
        ephemeralAta,
        vault,
        mint,
        ownerAta,
        vaultAta,
        owner.publicKey,
        amount,
        TOKEN_PROGRAM_ID,
      ),
    );
  }

  ixs.push(delegateEphemeralAtaIx(authority.publicKey, ephemeralAta, validator));

  const extraSigners = owner.publicKey.equals(authority.publicKey)
    ? []
    : [owner];
  const sig = await sendAndConfirmIxs(l1, ixs, authority, extraSigners, {
    label: `delegateEspl(${label})`,
  });
  console.log(`  [delegated] eATA ${label} (amount=${amount}): ${sig}`);
  return true;
}

async function ensureMerchantInitialized(params: {
  l1: Connection;
  authority: Keypair;
  seedTag: RailSeedTag;
  usdcMint: PublicKey;
  nvdaxMint: PublicKey;
  netxMint: PublicKey;
  merchantWallet: PublicKey;
  platformFeeAccount: PublicKey;
  escrowUsdcAta: PublicKey;
  rewardPoolUsdcAta: PublicKey;
  merchantUsdcAta: PublicKey;
  feeVaultUsdcAta: PublicKey;
  nvdaxVaultAta: PublicKey;
  netxVaultAta: PublicKey;
  label: string;
}): Promise<{
  merchantConfigPda: PublicKey;
  rewardPoolPda: PublicKey;
  vaultAuthorityPda: PublicKey;
  erFeePayerPda: PublicKey;
}> {
  const programId = getProgramId();
  const [merchantConfigPda] = deriveMerchantConfigPda(
    params.authority.publicKey,
    params.seedTag,
    programId,
  );
  const [rewardPoolPda] = deriveRewardPoolPda(merchantConfigPda, programId);
  const [vaultAuthorityPda] = deriveVaultAuthorityPda(
    merchantConfigPda,
    programId,
  );
  const [erFeePayerPda] = deriveErFeePayerPda(merchantConfigPda, programId);

  const existing = await params.l1.getAccountInfo(merchantConfigPda, "confirmed");
  if (existing) {
    console.log(
      `  [reuse] MerchantConfig (${params.label}): ${merchantConfigPda.toBase58()}`,
    );
    return {
      merchantConfigPda,
      rewardPoolPda,
      vaultAuthorityPda,
      erFeePayerPda,
    };
  }

  const program = createProgram(params.l1, params.authority, {
    commitment: "confirmed",
    skipPreflight: false,
  });
  const ix = await program.methods
    .initializeMerchant(
      params.seedTag,
      PROMO_BPS,
      PLATFORM_FEE_BPS,
      FREE_THRESHOLD,
      STOCK_THRESHOLD,
      new BN(STOCK_BONUS_VALUE_MICRO_USD),
      new BN(STOCK_METADATA.NVDAx.payoutRaw),
      new BN(STOCK_METADATA.NETx.payoutRaw),
      MENU_PRICES_BY_ID.map((p) => new BN(p)),
    )
    .accounts({
      authority: params.authority.publicKey,
      merchantConfig: merchantConfigPda,
      rewardPool: rewardPoolPda,
      vaultAuthority: vaultAuthorityPda,
      usdcMint: params.usdcMint,
      nvdaxMint: params.nvdaxMint,
      netxMint: params.netxMint,
      merchantWallet: params.merchantWallet,
      platformFeeAccount: params.platformFeeAccount,
      escrowUsdcAta: params.escrowUsdcAta,
      rewardPoolUsdcAta: params.rewardPoolUsdcAta,
      merchantUsdcAta: params.merchantUsdcAta,
      feeVaultUsdcAta: params.feeVaultUsdcAta,
      nvdaxVaultAta: params.nvdaxVaultAta,
      netxVaultAta: params.netxVaultAta,
      systemProgram: SystemProgram.programId,
    })
    .instruction();

  const sig = await sendAndConfirmIxs(params.l1, [ix], params.authority, [], {
    label: `initializeMerchant(${params.label})`,
  });
  console.log(
    `  [init] MerchantConfig (${params.label}): ${merchantConfigPda.toBase58()} (${sig})`,
  );
  return {
    merchantConfigPda,
    rewardPoolPda,
    vaultAuthorityPda,
    erFeePayerPda,
  };
}

async function ensurePoolDelegated(params: {
  l1: Connection;
  authority: Keypair;
  merchantConfigPda: PublicKey;
  rewardPoolPda: PublicKey;
  erFeePayerPda: PublicKey;
  validator: PublicKey;
  label: string;
}): Promise<void> {
  const {
    l1,
    authority,
    merchantConfigPda,
    rewardPoolPda,
    erFeePayerPda,
    validator,
    label,
  } = params;

  const [poolInfo, feePayerInfo] = await l1.getMultipleAccountsInfo(
    [rewardPoolPda, erFeePayerPda],
    "confirmed",
  );

  // Fund er_fee_payer PDA on L1 before delegating it so it carries SOL onto ER
  if (!feePayerInfo || !feePayerInfo.owner.equals(DELEGATION_PROG)) {
    const currentLamports = feePayerInfo?.lamports ?? 0;
    if (currentLamports < ER_FEE_PAYER_LAMPORTS) {
      const topUp = ER_FEE_PAYER_LAMPORTS - currentLamports;
      const fundSig = await sendAndConfirmIxs(
        l1,
        [
          SystemProgram.transfer({
            fromPubkey: authority.publicKey,
            toPubkey: erFeePayerPda,
            lamports: topUp,
          }),
        ],
        authority,
        [],
        { label: `fundErFeePayer(${label})` },
      );
      console.log(
        `  [funded] er_fee_payer (${label}) +${(topUp / LAMPORTS_PER_SOL).toFixed(3)} SOL: ${fundSig}`,
      );
    }
  }

  const poolAlreadyDelegated = Boolean(
    poolInfo && poolInfo.owner.equals(DELEGATION_PROG),
  );
  const feePayerAlreadyDelegated = Boolean(
    feePayerInfo && feePayerInfo.owner.equals(DELEGATION_PROG),
  );
  if (poolAlreadyDelegated && feePayerAlreadyDelegated) {
    console.log(`  [reuse] RewardPool & er_fee_payer already delegated (${label})`);
    return;
  }

  const program = createProgram(l1, authority, {
    commitment: "confirmed",
    skipPreflight: false,
  });
  const ix = await program.methods
    .delegatePool(validator, true)
    .accounts({
      authority: authority.publicKey,
      merchantConfig: merchantConfigPda,
      rewardPool: rewardPoolPda,
      erFeePayer: erFeePayerPda,
    })
    .instruction();

  const sig = await sendAndConfirmIxs(l1, [ix], authority, [], {
    label: `delegatePool(${label})`,
  });
  console.log(`  [delegated] RewardPool & er_fee_payer (${label}): ${sig}`);
}

async function ensureDemoSessionInitializedAndDelegated(params: {
  l1: Connection;
  authority: Keypair;
  buyer: Keypair;
  merchantConfigPda: PublicKey;
  validator: PublicKey | null;
  label: string;
}): Promise<PublicKey> {
  const programId = getProgramId();
  const [sessionPda] = deriveCheckoutSessionPda(
    params.merchantConfigPda,
    params.buyer.publicKey,
    programId,
  );
  const info = await params.l1.getAccountInfo(sessionPda, "confirmed");
  if (params.validator && info && info.owner.equals(DELEGATION_PROG)) {
    return sessionPda;
  }

  const program = createProgram(params.l1, params.authority, {
    commitment: "confirmed",
    skipPreflight: false,
  });
  const ixs: TransactionInstruction[] = [];
  const extraSigners: Keypair[] = [];

  if (!info) {
    const initIx = await program.methods
      .initSession(params.authority.publicKey)
      .accounts({
        payer: params.authority.publicKey,
        buyer: params.buyer.publicKey,
        merchantConfig: params.merchantConfigPda,
        checkoutSession: sessionPda,
        systemProgram: SystemProgram.programId,
      })
      .instruction();
    ixs.push(initIx);
    extraSigners.push(params.buyer);
  }

  if (params.validator) {
    const delIx = await program.methods
      .delegateSession(params.validator)
      .accounts({
        payer: params.authority.publicKey,
        merchantConfig: params.merchantConfigPda,
        buyer: params.buyer.publicKey,
        checkoutSession: sessionPda,
      })
      .instruction();
    ixs.push(delIx);
  }

  if (ixs.length > 0) {
    await sendAndConfirmIxs(params.l1, ixs, params.authority, extraSigners, {
      label: `session(${params.label})`,
    });
  }
  return sessionPda;
}

async function waitForErAccount(
  erConn: Connection,
  pubkey: PublicKey,
  label: string,
  timeoutMs: number = 15_000,
): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const info = await erConn.getAccountInfo(pubkey, "confirmed");
      if (info && info.data.length > 0) {
        return true;
      }
    } catch {
      // retry until timeout
    }
    await sleep(600);
  }
  console.warn(`  [warn] Timed out waiting for ${label} on ER (${pubkey.toBase58()})`);
  return false;
}

async function setupActiveErRail(params: {
  l1: Connection;
  erConn: Connection;
  rail: "tee_per" | "er_asia";
  isPrivate: boolean;
  validator: PublicKey;
  authority: Keypair;
  merchantWallet: Keypair;
  platformFeeAccount: Keypair;
  poolOwner: Keypair;
  escrowOwner: Keypair;
  demoCards: Keypair[];
  usdcMint: PublicKey;
  nvdaxMint: PublicKey;
  netxMint: PublicKey;
  merchantConfigPda: PublicKey;
  rewardPoolPda: PublicKey;
  vaultAuthorityPda: PublicKey;
  erFeePayerPda: PublicKey;
}): Promise<void> {
  const {
    l1,
    erConn,
    rail,
    isPrivate,
    validator,
    authority,
    merchantWallet,
    platformFeeAccount,
    poolOwner,
    escrowOwner,
    demoCards,
    usdcMint,
    nvdaxMint,
    netxMint,
    merchantConfigPda,
    rewardPoolPda,
    vaultAuthorityPda,
    erFeePayerPda,
  } = params;

  console.log(`\n=== Bootstrapping Active ER Rail: ${rail} (${validator.toBase58()}) ===`);

  // 1. Delegate RewardPool & er_fee_payer PDAs
  await ensurePoolDelegated({
    l1,
    authority,
    merchantConfigPda,
    rewardPoolPda,
    erFeePayerPda,
    validator,
    label: rail,
  });

  // 2. Delegate system vault & faucet eATAs to the active ER validator
  await mintAndDelegateEsplAccount({
    l1,
    authority,
    owner: authority,
    mint: usdcMint,
    amount: INITIAL_FAUCET_USDC_ER,
    validator,
    isPrivate,
    label: "faucet_usdc_ata",
  });
  await mintAndDelegateEsplAccount({
    l1,
    authority,
    owner: authority,
    mint: nvdaxMint,
    amount: INITIAL_AUTHORITY_STOCK_ER,
    validator,
    isPrivate,
    label: "authority_nvdax_ata",
  });
  await mintAndDelegateEsplAccount({
    l1,
    authority,
    owner: authority,
    mint: netxMint,
    amount: INITIAL_AUTHORITY_STOCK_ER,
    validator,
    isPrivate,
    label: "authority_netx_ata",
  });

  // System recipient/vault ATAs (deposit 1 micro-unit so eSPL materialization is guaranteed immediate)
  await mintAndDelegateEsplAccount({
    l1,
    authority,
    owner: escrowOwner,
    mint: usdcMint,
    amount: 1n,
    validator,
    isPrivate,
    label: "escrow_usdc_ata",
  });
  await mintAndDelegateEsplAccount({
    l1,
    authority,
    owner: poolOwner,
    mint: usdcMint,
    amount: 1n,
    validator,
    isPrivate,
    label: "reward_pool_usdc_ata",
  });
  await mintAndDelegateEsplAccount({
    l1,
    authority,
    owner: merchantWallet,
    mint: usdcMint,
    amount: 1n,
    validator,
    isPrivate,
    label: "merchant_usdc_ata",
  });
  await mintAndDelegateEsplAccount({
    l1,
    authority,
    owner: platformFeeAccount,
    mint: usdcMint,
    amount: 1n,
    validator,
    isPrivate,
    label: "fee_vault_usdc_ata",
  });
  await mintAndDelegateEsplAccount({
    l1,
    authority,
    owner: poolOwner,
    mint: nvdaxMint,
    amount: 1n,
    validator,
    isPrivate,
    label: "nvdax_vault_ata",
  });
  await mintAndDelegateEsplAccount({
    l1,
    authority,
    owner: poolOwner,
    mint: netxMint,
    amount: 1n,
    validator,
    isPrivate,
    label: "netx_vault_ata",
  });

  // 3. Provision 16 Demo Card sessions + $25 tUSDC eATAs (NO stock ATAs created!)
  console.log(`  Provisioning ${demoCards.length} Demo Cards on ${rail}...`);
  for (let i = 0; i < demoCards.length; i++) {
    const card = demoCards[i]!;
    await ensureDemoSessionInitializedAndDelegated({
      l1,
      authority,
      buyer: card,
      merchantConfigPda,
      validator,
      label: `${rail}:card_${i}`,
    });
    await mintAndDelegateEsplAccount({
      l1,
      authority,
      owner: card,
      mint: usdcMint,
      amount: BigInt(INITIAL_DEMO_BALANCE_USDC_MICRO),
      validator,
      isPrivate,
      label: `demo_card_${i}_usdc`,
    });
  }

  // Wait briefly for ER validator to ingest L1 delegation events
  console.log("  Waiting for ER validator to sync delegated state...");
  await waitForErAccount(erConn, rewardPoolPda, "RewardPool");
  await sleep(1500);

  // 4. ER-side SPL delegate approvals (`vault_authority` on vaults; `authority` on demo cards)
  const escrowUsdcAta = deriveCanonicalAta(escrowOwner.publicKey, usdcMint);
  const rewardPoolUsdcAta = deriveCanonicalAta(poolOwner.publicKey, usdcMint);
  const nvdaxVaultAta = deriveCanonicalAta(poolOwner.publicKey, nvdaxMint);
  const netxVaultAta = deriveCanonicalAta(poolOwner.publicKey, netxMint);
  const faucetUsdcAta = deriveCanonicalAta(authority.publicKey, usdcMint);
  const authorityNvdaxAta = deriveCanonicalAta(authority.publicKey, nvdaxMint);
  const authorityNetxAta = deriveCanonicalAta(authority.publicKey, netxMint);

  console.log("  Approving vault_authority PDA delegate on ER SPL vaults...");
  const approveVaultSig = await sendAndConfirmIxs(
    erConn,
    [
      createApproveInstruction(
        escrowUsdcAta,
        vaultAuthorityPda,
        escrowOwner.publicKey,
        MAX_U64,
        [],
        TOKEN_PROGRAM_ID,
      ),
      createApproveInstruction(
        rewardPoolUsdcAta,
        vaultAuthorityPda,
        poolOwner.publicKey,
        MAX_U64,
        [],
        TOKEN_PROGRAM_ID,
      ),
      createApproveInstruction(
        nvdaxVaultAta,
        vaultAuthorityPda,
        poolOwner.publicKey,
        MAX_U64,
        [],
        TOKEN_PROGRAM_ID,
      ),
      createApproveInstruction(
        netxVaultAta,
        vaultAuthorityPda,
        poolOwner.publicKey,
        MAX_U64,
        [],
        TOKEN_PROGRAM_ID,
      ),
    ],
    authority,
    [escrowOwner, poolOwner],
    { skipPreflight: true, label: "erApproveVaults" },
  );
  console.log(`  [approved] ER vault SPL delegates: ${approveVaultSig}`);

  // Approve relayer on demo card USDC ATAs so session_delegate checkouts also work popup-free
  console.log("  Approving relayer delegate on Demo Card USDC eATAs on ER...");
  for (let i = 0; i < demoCards.length; i += 4) {
    const batch = demoCards.slice(i, i + 4);
    const approveIxs = batch.map((card) =>
      createApproveInstruction(
        deriveCanonicalAta(card.publicKey, usdcMint),
        authority.publicKey,
        card.publicKey,
        MAX_U64,
        [],
        TOKEN_PROGRAM_ID,
      ),
    );
    await sendAndConfirmIxs(erConn, approveIxs, authority, batch, {
      skipPreflight: true,
      label: `erApproveDemoCards(${i}-${i + batch.length - 1})`,
    });
  }
  console.log("  [approved] All 16 Demo Card USDC eATAs approved on ER");

  // 5. Fund RewardPool ($500 tUSDC) & Stock Vaults (5.0 NVDAx, 5.0 NETx) on ER
  const erProgram = createProgram(erConn, authority, {
    commitment: "confirmed",
    skipPreflight: true,
  });
  const poolAcct = (await (erProgram.account as Record<string, { fetch: (k: PublicKey) => Promise<Record<string, BN>> }>).rewardPool.fetch(
    rewardPoolPda,
  )) as Record<string, BN>;

  const currentPoolUsdc = poolAcct.trackedPoolUsdc?.toNumber() ?? 0;
  if (currentPoolUsdc < INITIAL_POOL_USDC_ER) {
    const delta = INITIAL_POOL_USDC_ER - currentPoolUsdc;
    const fundPoolIx = await erProgram.methods
      .fundRewardPool(new BN(delta))
      .accounts({
        funder: authority.publicKey,
        merchantConfig: merchantConfigPda,
        rewardPool: rewardPoolPda,
        funderUsdcAta: faucetUsdcAta,
        rewardPoolUsdcAta,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .instruction();
    const sig = await sendAndConfirmIxs(erConn, [fundPoolIx], authority, [], {
      skipPreflight: true,
      label: "erFundRewardPool",
    });
    console.log(
      `  [funded] ER RewardPool +$${(delta / 1_000_000).toFixed(2)} tUSDC: ${sig}`,
    );
  } else {
    console.log(
      `  [reuse] ER RewardPool already funded ($${(currentPoolUsdc / 1_000_000).toFixed(2)})`,
    );
  }

  const currentNvdax = poolAcct.trackedNvdaxVaultRaw?.toNumber() ?? 0;
  if (currentNvdax < INITIAL_STOCK_VAULT_RAW) {
    const delta = INITIAL_STOCK_VAULT_RAW - currentNvdax;
    const ix = await erProgram.methods
      .fundStockVault({ nvdax: {} }, new BN(delta))
      .accounts({
        funder: authority.publicKey,
        merchantConfig: merchantConfigPda,
        rewardPool: rewardPoolPda,
        funderStockAta: authorityNvdaxAta,
        stockVaultAta: nvdaxVaultAta,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .instruction();
    const sig = await sendAndConfirmIxs(erConn, [ix], authority, [], {
      skipPreflight: true,
      label: "erFundNvdaxVault",
    });
    console.log(`  [funded] ER NVDAx vault +${delta} raw: ${sig}`);
  }

  const currentNetx = poolAcct.trackedNetxVaultRaw?.toNumber() ?? 0;
  if (currentNetx < INITIAL_STOCK_VAULT_RAW) {
    const delta = INITIAL_STOCK_VAULT_RAW - currentNetx;
    const ix = await erProgram.methods
      .fundStockVault({ netx: {} }, new BN(delta))
      .accounts({
        funder: authority.publicKey,
        merchantConfig: merchantConfigPda,
        rewardPool: rewardPoolPda,
        funderStockAta: authorityNetxAta,
        stockVaultAta: netxVaultAta,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .instruction();
    const sig = await sendAndConfirmIxs(erConn, [ix], authority, [], {
      skipPreflight: true,
      label: "erFundNetxVault",
    });
    console.log(`  [funded] ER NETx vault +${delta} raw: ${sig}`);
  }
}

async function setupBaseL1Rail(params: {
  l1: Connection;
  authority: Keypair;
  merchantWallet: Keypair;
  platformFeeAccount: Keypair;
  l1PoolOwner: Keypair;
  l1EscrowOwner: Keypair;
  l1FaucetOwner: Keypair;
  demoCards: Keypair[];
  usdcMint: PublicKey;
  nvdaxMint: PublicKey;
  netxMint: PublicKey;
  merchantConfigPda: PublicKey;
  rewardPoolPda: PublicKey;
  vaultAuthorityPda: PublicKey;
}): Promise<void> {
  const {
    l1,
    authority,
    merchantWallet,
    platformFeeAccount,
    l1PoolOwner,
    l1EscrowOwner,
    l1FaucetOwner,
    demoCards,
    usdcMint,
    nvdaxMint,
    netxMint,
    merchantConfigPda,
    rewardPoolPda,
    vaultAuthorityPda,
  } = params;

  console.log("\n=== Bootstrapping Emergency Fallback Rail: devnet_l1 (seed_tag=2) ===");
  const escrowAta = deriveCanonicalAta(l1EscrowOwner.publicKey, usdcMint);
  const poolAta = deriveCanonicalAta(l1PoolOwner.publicKey, usdcMint);
  const merchantAta = deriveCanonicalAta(merchantWallet.publicKey, usdcMint);
  const feeVaultAta = deriveCanonicalAta(platformFeeAccount.publicKey, usdcMint);
  const nvdaxVaultAta = deriveCanonicalAta(l1PoolOwner.publicKey, nvdaxMint);
  const netxVaultAta = deriveCanonicalAta(l1PoolOwner.publicKey, netxMint);
  const faucetAta = deriveCanonicalAta(l1FaucetOwner.publicKey, usdcMint);
  const authUsdcAta = deriveCanonicalAta(authority.publicKey, usdcMint);
  const authNvdaxAta = deriveCanonicalAta(authority.publicKey, nvdaxMint);
  const authNetxAta = deriveCanonicalAta(authority.publicKey, netxMint);

  // Create L1 ATAs & approve vault_authority
  await sendAndConfirmIxs(
    l1,
    [
      createAssociatedTokenAccountIdempotentInstruction(authority.publicKey, escrowAta, l1EscrowOwner.publicKey, usdcMint),
      createAssociatedTokenAccountIdempotentInstruction(authority.publicKey, poolAta, l1PoolOwner.publicKey, usdcMint),
      createAssociatedTokenAccountIdempotentInstruction(authority.publicKey, merchantAta, merchantWallet.publicKey, usdcMint),
      createAssociatedTokenAccountIdempotentInstruction(authority.publicKey, feeVaultAta, platformFeeAccount.publicKey, usdcMint),
      createAssociatedTokenAccountIdempotentInstruction(authority.publicKey, nvdaxVaultAta, l1PoolOwner.publicKey, nvdaxMint),
      createAssociatedTokenAccountIdempotentInstruction(authority.publicKey, netxVaultAta, l1PoolOwner.publicKey, netxMint),
      createAssociatedTokenAccountIdempotentInstruction(authority.publicKey, faucetAta, l1FaucetOwner.publicKey, usdcMint),
    ],
    authority,
    [],
    { label: "l1CreateVaultAtas" },
  );

  await sendAndConfirmIxs(
    l1,
    [
      createApproveInstruction(escrowAta, vaultAuthorityPda, l1EscrowOwner.publicKey, MAX_U64),
      createApproveInstruction(poolAta, vaultAuthorityPda, l1PoolOwner.publicKey, MAX_U64),
      createApproveInstruction(nvdaxVaultAta, vaultAuthorityPda, l1PoolOwner.publicKey, MAX_U64),
      createApproveInstruction(netxVaultAta, vaultAuthorityPda, l1PoolOwner.publicKey, MAX_U64),
      createApproveInstruction(faucetAta, authority.publicKey, l1FaucetOwner.publicKey, MAX_U64),
    ],
    authority,
    [l1EscrowOwner, l1PoolOwner, l1FaucetOwner],
    { label: "l1ApproveVaults" },
  );

  const l1Program = createProgram(l1, authority, {
    commitment: "confirmed",
    skipPreflight: false,
  });
  const poolAcct = (await (l1Program.account as Record<string, { fetch: (k: PublicKey) => Promise<Record<string, BN>> }>).rewardPool.fetch(
    rewardPoolPda,
  )) as Record<string, BN>;

  if ((poolAcct.trackedPoolUsdc?.toNumber() ?? 0) < INITIAL_POOL_USDC_L1) {
    const delta = INITIAL_POOL_USDC_L1 - (poolAcct.trackedPoolUsdc?.toNumber() ?? 0);
    await sendAndConfirmIxs(
      l1,
      [
        createAssociatedTokenAccountIdempotentInstruction(authority.publicKey, authUsdcAta, authority.publicKey, usdcMint),
        createMintToInstruction(usdcMint, authUsdcAta, authority.publicKey, BigInt(delta)),
        await l1Program.methods
          .fundRewardPool(new BN(delta))
          .accounts({
            funder: authority.publicKey,
            merchantConfig: merchantConfigPda,
            rewardPool: rewardPoolPda,
            funderUsdcAta: authUsdcAta,
            rewardPoolUsdcAta: poolAta,
            tokenProgram: TOKEN_PROGRAM_ID,
          })
          .instruction(),
      ],
      authority,
      [],
      { label: "l1FundRewardPool" },
    );
    console.log(`  [funded] L1 RewardPool: $${(INITIAL_POOL_USDC_L1 / 1_000_000).toFixed(2)} tUSDC`);
  }

  if ((poolAcct.trackedNvdaxVaultRaw?.toNumber() ?? 0) < INITIAL_STOCK_VAULT_RAW) {
    await sendAndConfirmIxs(
      l1,
      [
        createAssociatedTokenAccountIdempotentInstruction(authority.publicKey, authNvdaxAta, authority.publicKey, nvdaxMint),
        createMintToInstruction(nvdaxMint, authNvdaxAta, authority.publicKey, BigInt(INITIAL_STOCK_VAULT_RAW)),
        await l1Program.methods
          .fundStockVault({ nvdax: {} }, new BN(INITIAL_STOCK_VAULT_RAW))
          .accounts({
            funder: authority.publicKey,
            merchantConfig: merchantConfigPda,
            rewardPool: rewardPoolPda,
            funderStockAta: authNvdaxAta,
            stockVaultAta: nvdaxVaultAta,
            tokenProgram: TOKEN_PROGRAM_ID,
          })
          .instruction(),
      ],
      authority,
      [],
      { label: "l1FundNvdax" },
    );
  }

  if ((poolAcct.trackedNetxVaultRaw?.toNumber() ?? 0) < INITIAL_STOCK_VAULT_RAW) {
    await sendAndConfirmIxs(
      l1,
      [
        createAssociatedTokenAccountIdempotentInstruction(authority.publicKey, authNetxAta, authority.publicKey, netxMint),
        createMintToInstruction(netxMint, authNetxAta, authority.publicKey, BigInt(INITIAL_STOCK_VAULT_RAW)),
        await l1Program.methods
          .fundStockVault({ netx: {} }, new BN(INITIAL_STOCK_VAULT_RAW))
          .accounts({
            funder: authority.publicKey,
            merchantConfig: merchantConfigPda,
            rewardPool: rewardPoolPda,
            funderStockAta: authNetxAta,
            stockVaultAta: netxVaultAta,
            tokenProgram: TOKEN_PROGRAM_ID,
          })
          .instruction(),
      ],
      authority,
      [],
      { label: "l1FundNetx" },
    );
  }

  // Init L1 sessions for all 16 demo cards
  for (let i = 0; i < demoCards.length; i++) {
    await ensureDemoSessionInitializedAndDelegated({
      l1,
      authority,
      buyer: demoCards[i]!,
      merchantConfigPda,
      validator: null,
      label: `l1:card_${i}`,
    });
  }
  console.log(`  [ready] L1 fallback rail initialized with ${demoCards.length} demo sessions`);
}

function writeEnvFiles(params: {
  authority: Keypair;
  demoCards: Keypair[];
  sessionSecret: string;
}): void {
  const relayerJson = JSON.stringify(Array.from(params.authority.secretKey));
  const demoPoolJson = JSON.stringify(
    params.demoCards.map((kp) => Array.from(kp.secretKey)),
  );

  const rootEnvContent = [
    "# TapMaybe Devnet Runtime Configuration (auto-generated by scripts/devnet/setup.ts)",
    "# NEVER commit this file.",
    "NEXT_PUBLIC_APP_URL=http://localhost:3000",
    `SOLANA_DEVNET_RPC_URL=${L1_RPC_URL}`,
    `MAGICBLOCK_TEE_RPC_URL=${TEE_RPC_URL}`,
    `MAGICBLOCK_ER_FALLBACK_URL=${ASIA_ER_RPC_URL}`,
    "MAGICBLOCK_PAYMENTS_API_URL=https://payments.magicblock.app",
    "TAPMAYBE_DEPLOYMENT_PATH=../../scripts/devnet/deployment.json",
    `TAPMAYBE_RELAYER_KEYPAIR_JSON=${relayerJson}`,
    `TAPMAYBE_DEMO_POOL_KEYPAIRS_JSON=${demoPoolJson}`,
    `TAPMAYBE_SESSION_SECRET=${params.sessionSecret}`,
    "",
  ].join("\n");

  fs.writeFileSync(ROOT_ENV_LOCAL, rootEnvContent, { mode: 0o600 });
  const webDir = path.dirname(WEB_ENV_LOCAL);
  if (fs.existsSync(webDir)) {
    fs.writeFileSync(WEB_ENV_LOCAL, rootEnvContent, { mode: 0o600 });
  }
  console.log("\n[env] Wrote .env.local and apps/web/.env.local (chmod 600, secrets redacted)");
}

export async function runSetup(): Promise<DeploymentConfig> {
  console.log("==============================================================");
  console.log("  TapMaybe Devnet Setup & Seeding (Idempotent)");
  console.log("==============================================================");

  const l1 = new Connection(L1_RPC_URL, "confirmed");
  const authority = loadAuthorityKeypair();
  const programId = getProgramId();

  const solBalance = await l1.getBalance(authority.publicKey, "confirmed");
  console.log(`Authority Wallet : ${authority.publicKey.toBase58()}`);
  console.log(`Devnet Balance   : ${(solBalance / LAMPORTS_PER_SOL).toFixed(4)} SOL`);
  console.log(`Program ID       : ${programId.toBase58()}`);

  const progInfo = await l1.getAccountInfo(programId, "confirmed");
  if (!progInfo || !progInfo.executable) {
    throw new Error(
      `Program ${programId.toBase58()} is NOT deployed/executable on Devnet! Deploy first.`,
    );
  }
  console.log(`Program Status   : EXECUTABLE (${progInfo.data.length} bytes)`);

  // 1. Load or generate persistent system & demo card keypairs
  const storedWallets = loadOrCreateSystemWallets();
  const storedCards = loadOrCreateDemoCards(DEMO_CARD_POOL_SIZE);
  const merchantWallet = keypairFromArray(storedWallets.merchantWallet);
  const platformFeeAccount = keypairFromArray(storedWallets.platformFeeAccount);
  const poolOwner = keypairFromArray(storedWallets.poolOwner);
  const escrowOwner = keypairFromArray(storedWallets.escrowOwner);
  const erAsiaPoolOwner = keypairFromArray(storedWallets.erAsiaPoolOwner);
  const erAsiaEscrowOwner = keypairFromArray(storedWallets.erAsiaEscrowOwner);
  const erAsiaFaucetOwner = keypairFromArray(storedWallets.erAsiaFaucetOwner);
  const l1PoolOwner = keypairFromArray(storedWallets.l1PoolOwner);
  const l1EscrowOwner = keypairFromArray(storedWallets.l1EscrowOwner);
  const l1FaucetOwner = keypairFromArray(storedWallets.l1FaucetOwner);
  const demoCards = storedCards.map((c) => keypairFromArray(c.secretKey));

  console.log(`Merchant Wallet  : ${merchantWallet.publicKey.toBase58()}`);
  console.log(`Fee Vault Owner  : ${platformFeeAccount.publicKey.toBase58()} (distinct platformFeeAccount)`);

  // 2. Ensure 3 SPL mints + Metaplex metadata + eSPL global vaults + rent PDA
  console.log("\n=== Step 1: SPL Mints & eSPL Global Vaults ===");
  const usdcMint = await ensureMintWithMetadata(
    l1,
    authority,
    storedWallets.mints?.usdc,
    { name: "TapMaybe Test USDC", symbol: "USDC", uri: "" },
  );
  const nvdaxMint = await ensureMintWithMetadata(
    l1,
    authority,
    storedWallets.mints?.nvdax,
    { name: "NVIDIA xStock (Devnet)", symbol: "NVDAx", uri: "" },
  );
  const netxMint = await ensureMintWithMetadata(
    l1,
    authority,
    storedWallets.mints?.netx,
    { name: "Cloudflare xStock (Devnet)", symbol: "NETx", uri: "" },
  );

  storedWallets.mints = {
    usdc: usdcMint.toBase58(),
    nvdax: nvdaxMint.toBase58(),
    netx: netxMint.toBase58(),
  };
  saveSystemWallets(storedWallets);

  await ensureEsplRentPda(l1, authority);
  await ensureEsplGlobalVault(l1, authority, usdcMint, "tUSDC");
  await ensureEsplGlobalVault(l1, authority, nvdaxMint, "NVDAx");
  await ensureEsplGlobalVault(l1, authority, netxMint, "NETx");

  // 3. Probe Intel TDX PER vs Asia ER validator identities
  console.log("\n=== Step 2: Probing MagicBlock Validators ===");
  let teeValidator = new PublicKey(TEE_VALIDATOR);
  let asiaValidator = new PublicKey(ASIA_ER_VALIDATOR);
  let teeReady = false;
  let teeConn: Connection | null = null;

  try {
    teeValidator = await resolveValidatorIdentity(TEE_RPC_URL);
    const attested = await probeTeeAttestation(TEE_RPC_URL);
    const auth = await createAuthenticatedTeeConnection(authority, TEE_RPC_URL);
    const slot = await auth.connection.getSlot("confirmed");
    teeConn = auth.connection;
    teeReady = true;
    console.log(
      `  [ok] Intel TDX PER ready: ${teeValidator.toBase58()} (slot=${slot}, attested=${attested})`,
    );
  } catch (err) {
    console.warn(
      `  [warn] Intel TDX PER unavailable (${(err as Error).message}); will use Asia ER fallback`,
    );
  }

  try {
    asiaValidator = await resolveValidatorIdentity(ASIA_ER_RPC_URL);
    console.log(`  [ok] Asia ER validator: ${asiaValidator.toBase58()}`);
  } catch (err) {
    console.warn(`  [warn] Asia ER probe warning: ${(err as Error).message}`);
  }

  const merchantUsdcAta = deriveCanonicalAta(merchantWallet.publicKey, usdcMint);
  const feeVaultUsdcAta = deriveCanonicalAta(platformFeeAccount.publicKey, usdcMint);

  // 4. Initialize MerchantConfig + RewardPool PDAs for all 3 rails (seed_tag 0, 1, 2)
  console.log("\n=== Step 3: Initialize MerchantConfig & RewardPool (3 Rails) ===");
  const teeEscrowAta = deriveCanonicalAta(escrowOwner.publicKey, usdcMint);
  const teePoolAta = deriveCanonicalAta(poolOwner.publicKey, usdcMint);
  const teeNvdaxAta = deriveCanonicalAta(poolOwner.publicKey, nvdaxMint);
  const teeNetxAta = deriveCanonicalAta(poolOwner.publicKey, netxMint);
  const teeFaucetAta = deriveCanonicalAta(authority.publicKey, usdcMint);

  const teePdas = await ensureMerchantInitialized({
    l1,
    authority,
    seedTag: RAIL_SEED_TAG.tee_per,
    usdcMint,
    nvdaxMint,
    netxMint,
    merchantWallet: merchantWallet.publicKey,
    platformFeeAccount: platformFeeAccount.publicKey,
    escrowUsdcAta: teeEscrowAta,
    rewardPoolUsdcAta: teePoolAta,
    merchantUsdcAta,
    feeVaultUsdcAta,
    nvdaxVaultAta: teeNvdaxAta,
    netxVaultAta: teeNetxAta,
    label: "tee_per",
  });

  const asiaEscrowAta = deriveCanonicalAta(erAsiaEscrowOwner.publicKey, usdcMint);
  const asiaPoolAta = deriveCanonicalAta(erAsiaPoolOwner.publicKey, usdcMint);
  const asiaNvdaxAta = deriveCanonicalAta(erAsiaPoolOwner.publicKey, nvdaxMint);
  const asiaNetxAta = deriveCanonicalAta(erAsiaPoolOwner.publicKey, netxMint);
  const asiaFaucetAta = deriveCanonicalAta(erAsiaFaucetOwner.publicKey, usdcMint);

  const asiaPdas = await ensureMerchantInitialized({
    l1,
    authority,
    seedTag: RAIL_SEED_TAG.er_asia,
    usdcMint,
    nvdaxMint,
    netxMint,
    merchantWallet: merchantWallet.publicKey,
    platformFeeAccount: platformFeeAccount.publicKey,
    escrowUsdcAta: asiaEscrowAta,
    rewardPoolUsdcAta: asiaPoolAta,
    merchantUsdcAta,
    feeVaultUsdcAta,
    nvdaxVaultAta: asiaNvdaxAta,
    netxVaultAta: asiaNetxAta,
    label: "er_asia",
  });

  const l1EscrowAta = deriveCanonicalAta(l1EscrowOwner.publicKey, usdcMint);
  const l1PoolAta = deriveCanonicalAta(l1PoolOwner.publicKey, usdcMint);
  const l1NvdaxAta = deriveCanonicalAta(l1PoolOwner.publicKey, nvdaxMint);
  const l1NetxAta = deriveCanonicalAta(l1PoolOwner.publicKey, netxMint);
  const l1FaucetAta = deriveCanonicalAta(l1FaucetOwner.publicKey, usdcMint);

  const l1Pdas = await ensureMerchantInitialized({
    l1,
    authority,
    seedTag: RAIL_SEED_TAG.devnet_l1,
    usdcMint,
    nvdaxMint,
    netxMint,
    merchantWallet: merchantWallet.publicKey,
    platformFeeAccount: platformFeeAccount.publicKey,
    escrowUsdcAta: l1EscrowAta,
    rewardPoolUsdcAta: l1PoolAta,
    merchantUsdcAta,
    feeVaultUsdcAta,
    nvdaxVaultAta: l1NvdaxAta,
    netxVaultAta: l1NetxAta,
    label: "devnet_l1",
  });

  // 5. Bootstrap active ER rail (TEE PER primary; clean fallback to Asia ER if TEE fails)
  let activeErRail: "tee_per" | "er_asia" = "tee_per";
  if (teeReady && teeConn) {
    try {
      await setupActiveErRail({
        l1,
        erConn: teeConn,
        rail: "tee_per",
        isPrivate: true,
        validator: teeValidator,
        authority,
        merchantWallet,
        platformFeeAccount,
        poolOwner,
        escrowOwner,
        demoCards,
        usdcMint,
        nvdaxMint,
        netxMint,
        ...teePdas,
      });
      activeErRail = "tee_per";
    } catch (err) {
      console.error(
        `\n[fallback] Intel TDX PER bootstrap encountered an error: ${(err as Error).message}`,
      );
      console.log("[fallback] Switching active ER rail cleanly to Asia ER...");
      activeErRail = "er_asia";
      const asiaConn = new Connection(ASIA_ER_RPC_URL, "confirmed");
      await setupActiveErRail({
        l1,
        erConn: asiaConn,
        rail: "er_asia",
        isPrivate: false,
        validator: asiaValidator,
        authority,
        merchantWallet,
        platformFeeAccount,
        poolOwner: erAsiaPoolOwner,
        escrowOwner: erAsiaEscrowOwner,
        demoCards,
        usdcMint,
        nvdaxMint,
        netxMint,
        ...asiaPdas,
      });
    }
  } else {
    activeErRail = "er_asia";
    const asiaConn = new Connection(ASIA_ER_RPC_URL, "confirmed");
    await setupActiveErRail({
      l1,
      erConn: asiaConn,
      rail: "er_asia",
      isPrivate: false,
      validator: asiaValidator,
      authority,
      merchantWallet,
      platformFeeAccount,
      poolOwner: erAsiaPoolOwner,
      escrowOwner: erAsiaEscrowOwner,
      demoCards,
      usdcMint,
      nvdaxMint,
      netxMint,
      ...asiaPdas,
    });
  }

  // Also ensure standby ER rail's RewardPool & sessions are delegated cleanly
  if (activeErRail === "tee_per") {
    console.log("\n=== Step 4: Delegating Standby Asia ER Rail PDAs ===");
    await ensurePoolDelegated({
      l1,
      authority,
      merchantConfigPda: asiaPdas.merchantConfigPda,
      rewardPoolPda: asiaPdas.rewardPoolPda,
      erFeePayerPda: asiaPdas.erFeePayerPda,
      validator: asiaValidator,
      label: "er_asia(standby)",
    });
    for (let i = 0; i < demoCards.length; i++) {
      await ensureDemoSessionInitializedAndDelegated({
        l1,
        authority,
        buyer: demoCards[i]!,
        merchantConfigPda: asiaPdas.merchantConfigPda,
        validator: asiaValidator,
        label: `er_asia:card_${i}`,
      });
    }
  }

  // 6. Bootstrap Base Devnet L1 fallback rail
  await setupBaseL1Rail({
    l1,
    authority,
    merchantWallet,
    platformFeeAccount,
    l1PoolOwner,
    l1EscrowOwner,
    l1FaucetOwner,
    demoCards,
    usdcMint,
    nvdaxMint,
    netxMint,
    merchantConfigPda: l1Pdas.merchantConfigPda,
    rewardPoolPda: l1Pdas.rewardPoolPda,
    vaultAuthorityPda: l1Pdas.vaultAuthorityPda,
  });

  storedWallets.activeErRail = activeErRail;
  saveSystemWallets(storedWallets);

  // 7. Build & validate DeploymentConfig matching @tapmaybe/shared schema
  const rails: Record<ExecutionRail, RailDeploymentConfig> = {
    tee_per: {
      seedTag: 0,
      validator: teeValidator.toBase58(),
      rpcUrl: TEE_RPC_URL,
      merchantConfigPda: teePdas.merchantConfigPda.toBase58(),
      rewardPoolPda: teePdas.rewardPoolPda.toBase58(),
      vaultAuthorityPda: teePdas.vaultAuthorityPda.toBase58(),
      erFeePayerPda: teePdas.erFeePayerPda.toBase58(),
      escrowUsdcAta: teeEscrowAta.toBase58(),
      rewardPoolUsdcAta: teePoolAta.toBase58(),
      merchantUsdcAta: merchantUsdcAta.toBase58(),
      feeVaultUsdcAta: feeVaultUsdcAta.toBase58(),
      nvdaxVaultAta: teeNvdaxAta.toBase58(),
      netxVaultAta: teeNetxAta.toBase58(),
      faucetUsdcAta: teeFaucetAta.toBase58(),
    },
    er_asia: {
      seedTag: 1,
      validator: asiaValidator.toBase58(),
      rpcUrl: ASIA_ER_RPC_URL,
      merchantConfigPda: asiaPdas.merchantConfigPda.toBase58(),
      rewardPoolPda: asiaPdas.rewardPoolPda.toBase58(),
      vaultAuthorityPda: asiaPdas.vaultAuthorityPda.toBase58(),
      erFeePayerPda: asiaPdas.erFeePayerPda.toBase58(),
      escrowUsdcAta: asiaEscrowAta.toBase58(),
      rewardPoolUsdcAta: asiaPoolAta.toBase58(),
      merchantUsdcAta: merchantUsdcAta.toBase58(),
      feeVaultUsdcAta: feeVaultUsdcAta.toBase58(),
      nvdaxVaultAta: asiaNvdaxAta.toBase58(),
      netxVaultAta: asiaNetxAta.toBase58(),
      faucetUsdcAta:
        activeErRail === "er_asia"
          ? teeFaucetAta.toBase58()
          : asiaFaucetAta.toBase58(),
    },
    devnet_l1: {
      seedTag: 2,
      validator: null,
      rpcUrl: L1_RPC_URL,
      merchantConfigPda: l1Pdas.merchantConfigPda.toBase58(),
      rewardPoolPda: l1Pdas.rewardPoolPda.toBase58(),
      vaultAuthorityPda: l1Pdas.vaultAuthorityPda.toBase58(),
      erFeePayerPda: l1Pdas.erFeePayerPda.toBase58(),
      escrowUsdcAta: l1EscrowAta.toBase58(),
      rewardPoolUsdcAta: l1PoolAta.toBase58(),
      merchantUsdcAta: merchantUsdcAta.toBase58(),
      feeVaultUsdcAta: feeVaultUsdcAta.toBase58(),
      nvdaxVaultAta: l1NvdaxAta.toBase58(),
      netxVaultAta: l1NetxAta.toBase58(),
      faucetUsdcAta: l1FaucetAta.toBase58(),
    },
  };

  const demoCardEntries: DemoCardDeploymentEntry[] = demoCards.map(
    (card, index) => ({
      index,
      walletAddress: card.publicKey.toBase58(),
      usdcAta: deriveCanonicalAta(card.publicKey, usdcMint).toBase58(),
      sessions: {
        tee_per: deriveCheckoutSessionPda(
          teePdas.merchantConfigPda,
          card.publicKey,
          programId,
        )[0].toBase58(),
        er_asia: deriveCheckoutSessionPda(
          asiaPdas.merchantConfigPda,
          card.publicKey,
          programId,
        )[0].toBase58(),
        devnet_l1: deriveCheckoutSessionPda(
          l1Pdas.merchantConfigPda,
          card.publicKey,
          programId,
        )[0].toBase58(),
      },
    }),
  );

  const deployment: DeploymentConfig = deploymentConfigSchema.parse({
    cluster: "devnet",
    programId: TAPMAYBE_PROGRAM_ID,
    authority: authority.publicKey.toBase58(),
    merchantWallet: merchantWallet.publicKey.toBase58(),
    platformFeeAccount: platformFeeAccount.publicKey.toBase58(),
    poolOwner:
      activeErRail === "tee_per"
        ? poolOwner.publicKey.toBase58()
        : erAsiaPoolOwner.publicKey.toBase58(),
    escrowOwner:
      activeErRail === "tee_per"
        ? escrowOwner.publicKey.toBase58()
        : erAsiaEscrowOwner.publicKey.toBase58(),
    faucetOwner: authority.publicKey.toBase58(),
    mints: {
      usdc: usdcMint.toBase58(),
      nvdax: nvdaxMint.toBase58(),
      netx: netxMint.toBase58(),
    },
    rails,
    demoCards: demoCardEntries,
    deployedAtIso: new Date().toISOString(),
  });

  fs.writeFileSync(DEPLOYMENT_FILE, JSON.stringify(deployment, null, 2) + "\n");
  console.log(`\n[manifest] Validated & wrote ${DEPLOYMENT_FILE}`);

  writeEnvFiles({
    authority,
    demoCards,
    sessionSecret: storedWallets.sessionSecret,
  });

  const endBalance = await l1.getBalance(authority.publicKey, "confirmed");
  console.log("\n==============================================================");
  console.log("  Setup Complete!");
  console.log(`  Active ER Rail     : ${activeErRail}`);
  console.log(`  tUSDC Mint         : ${deployment.mints.usdc}`);
  console.log(`  NVDAx Mint         : ${deployment.mints.nvdax}`);
  console.log(`  NETx Mint          : ${deployment.mints.netx}`);
  console.log(`  platformFeeAccount : ${deployment.platformFeeAccount}`);
  console.log(`  Remaining SOL      : ${(endBalance / LAMPORTS_PER_SOL).toFixed(4)} SOL`);
  console.log("==============================================================\n");

  return deployment;
}

if (
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.endsWith("setup.ts")
) {
  runSetup().catch((err) => {
    console.error("[setup] FATAL:", err);
    process.exit(1);
  });
}
