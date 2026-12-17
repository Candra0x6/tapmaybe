import fs from "node:fs";
import { BN } from "@coral-xyz/anchor";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import {
  Connection,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
} from "@solana/web3.js";
import {
  deriveCanonicalAta,
  deploymentConfigSchema,
  type DeploymentConfig,
} from "@tapmaybe/shared";
import {
  ASIA_ER_RPC_URL,
  DEPLOYMENT_FILE,
  L1_RPC_URL,
  TEE_RPC_URL,
  createAuthenticatedTeeConnection,
  createProgram,
  loadAuthorityKeypair,
  loadOrCreateSystemWallets,
  sendAndConfirmIxs,
} from "./lib/common.js";

const TARGET_POOL_USDC = 500_000_000; // $500.00
const TARGET_STOCK_RAW = 5_000_000; // 5.0 NVDAx & 5.0 NETx

async function main(): Promise<void> {
  if (!fs.existsSync(DEPLOYMENT_FILE)) {
    throw new Error(`Missing ${DEPLOYMENT_FILE} — run setup.ts first.`);
  }
  const deployment: DeploymentConfig = deploymentConfigSchema.parse(
    JSON.parse(fs.readFileSync(DEPLOYMENT_FILE, "utf8")),
  );
  const authority = loadAuthorityKeypair();
  const wallets = loadOrCreateSystemWallets();
  const activeRail = wallets.activeErRail ?? "tee_per";
  const railCfg = deployment.rails[activeRail];
  const isTee = activeRail === "tee_per";

  const l1 = new Connection(L1_RPC_URL, "confirmed");
  const erConn = isTee
    ? (await createAuthenticatedTeeConnection(authority, TEE_RPC_URL)).connection
    : new Connection(ASIA_ER_RPC_URL, "confirmed");

  const erProgram = createProgram(erConn, authority, {
    commitment: "confirmed",
    skipPreflight: true,
  });

  const merchantConfigPda = new PublicKey(railCfg.merchantConfigPda);
  const rewardPoolPda = new PublicKey(railCfg.rewardPoolPda);
  const erFeePayerPda = new PublicKey(railCfg.erFeePayerPda);
  const rewardPoolUsdcAta = new PublicKey(railCfg.rewardPoolUsdcAta);
  const nvdaxVaultAta = new PublicKey(railCfg.nvdaxVaultAta);
  const netxVaultAta = new PublicKey(railCfg.netxVaultAta);
  const faucetUsdcAta = new PublicKey(railCfg.faucetUsdcAta);
  const authorityNvdaxAta = deriveCanonicalAta(
    authority.publicKey,
    new PublicKey(deployment.mints.nvdax),
  );
  const authorityNetxAta = deriveCanonicalAta(
    authority.publicKey,
    new PublicKey(deployment.mints.netx),
  );

  const pool = (await (erProgram.account as Record<string, { fetch: (k: PublicKey) => Promise<Record<string, BN>> }>).rewardPool.fetch(
    rewardPoolPda,
  )) as Record<string, BN>;

  const curPool = pool.trackedPoolUsdc!.toNumber();
  if (curPool < TARGET_POOL_USDC) {
    const delta = TARGET_POOL_USDC - curPool;
    const ix = await erProgram.methods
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
    const sig = await sendAndConfirmIxs(erConn, [ix], authority, [], {
      skipPreflight: true,
      label: "topupRewardPool",
    });
    console.log(
      `[topup] RewardPool +$${(delta / 1e6).toFixed(2)} tUSDC -> $${(TARGET_POOL_USDC / 1e6).toFixed(2)} (${sig})`,
    );
  } else {
    console.log(`[topup] RewardPool healthy ($${(curPool / 1e6).toFixed(2)})`);
  }

  const curNvdax = pool.trackedNvdaxVaultRaw!.toNumber();
  if (curNvdax < TARGET_STOCK_RAW) {
    const delta = TARGET_STOCK_RAW - curNvdax;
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
      label: "topupNvdax",
    });
    console.log(`[topup] NVDAx vault +${delta} raw (${sig})`);
  } else {
    console.log(`[topup] NVDAx vault healthy (${curNvdax} raw)`);
  }

  const curNetx = pool.trackedNetxVaultRaw!.toNumber();
  if (curNetx < TARGET_STOCK_RAW) {
    const delta = TARGET_STOCK_RAW - curNetx;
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
      label: "topupNetx",
    });
    console.log(`[topup] NETx vault +${delta} raw (${sig})`);
  } else {
    console.log(`[topup] NETx vault healthy (${curNetx} raw)`);
  }

  const feePayerLamports = await erConn.getBalance(erFeePayerPda, "confirmed");
  console.log(
    `[topup] er_fee_payer ER balance: ${(feePayerLamports / LAMPORTS_PER_SOL).toFixed(4)} SOL`,
  );
  if (feePayerLamports < 0.05 * LAMPORTS_PER_SOL) {
    const topupSig = await sendAndConfirmIxs(
      l1,
      [
        SystemProgram.transfer({
          fromPubkey: authority.publicKey,
          toPubkey: erFeePayerPda,
          lamports: Math.round(0.2 * LAMPORTS_PER_SOL),
        }),
      ],
      authority,
      [],
      { label: "topupErFeePayerL1" },
    );
    console.log(`[topup] Added +0.2 SOL to er_fee_payer on L1: ${topupSig}`);
  }
}

main().catch((err) => {
  console.error("[topup-vaults] FATAL:", err);
  process.exit(1);
});
