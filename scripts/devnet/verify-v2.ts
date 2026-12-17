import crypto from "node:crypto";
import fs from "node:fs";
import { BN } from "@coral-xyz/anchor";
import {
  GetCommitmentSignature,
  ensureMagicAtaDestinationIx,
  isMagicAtaTokenAccount,
  withdrawSpl,
} from "@magicblock-labs/ephemeral-rollups-sdk";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferInstruction,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  type TransactionInstruction,
} from "@solana/web3.js";
import {
  DEFAULT_EPHEMERAL_QUEUE,
  buildExplorerTxUrl,
  deriveCanonicalAta,
  deriveMagicFeeVaultPda,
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
  keypairFromArray,
  loadAuthorityKeypair,
  loadOrCreateDemoCards,
  loadOrCreateSystemWallets,
  probeTeeAttestation,
  readSplTokenBalanceFromAccountData,
  sendAndConfirmIxs,
  sleep,
} from "./lib/common.js";

function parseOutcomeName(outcomeObj: Record<string, unknown>): string {
  if ("freeRebate" in outcomeObj) return "FreeRebate";
  if ("stockNvdax" in outcomeObj) return "StockNvdax";
  if ("stockNetx" in outcomeObj) return "StockNetx";
  if ("normalPaid" in outcomeObj) return "NormalPaid";
  return "None";
}

function parseStatusName(statusObj: Record<string, unknown>): string {
  if ("idle" in statusObj) return "Idle";
  if ("pendingVrf" in statusObj) return "PendingVrf";
  if ("fulfilled" in statusObj) return "Fulfilled";
  return "Unknown";
}

interface ParsedMerchantConfig {
  promoBps: number;
  platformFeeBps: number;
  freeThreshold: number;
  stockThreshold: number;
  menuPrices: number[];
}

function formatMerchantConfig(cfg: Record<string, unknown>): ParsedMerchantConfig {
  return {
    promoBps: Number(cfg.promoBps),
    platformFeeBps: Number(cfg.platformFeeBps),
    freeThreshold: Number(cfg.freeThreshold),
    stockThreshold: Number(cfg.stockThreshold),
    menuPrices: (cfg.menuPrices as BN[]).map((p) => p.toNumber()),
  };
}

async function readSplBalance(conn: Connection, ata: PublicKey): Promise<bigint> {
  const info = await conn.getAccountInfo(ata, "confirmed");
  return info ? readSplTokenBalanceFromAccountData(info.data) : 0n;
}

async function waitForL1SplIncrease(
  l1: Connection,
  ata: PublicKey,
  before: bigint,
  expectedDelta: bigint,
  timeoutMs: number = 45_000,
): Promise<{ arrived: boolean; after: bigint; elapsedMs: number }> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const cur = await readSplBalance(l1, ata);
    if (cur >= before + expectedDelta) {
      return { arrived: true, after: cur, elapsedMs: Date.now() - start };
    }
    await sleep(1_000);
  }
  const cur = await readSplBalance(l1, ata);
  return { arrived: false, after: cur, elapsedMs: Date.now() - start };
}

async function main(): Promise<void> {
  console.log("==============================================================");
  console.log("  TapMaybe v2 Live Devnet + Intel TDX PER Verification");
  console.log("==============================================================");

  if (!fs.existsSync(DEPLOYMENT_FILE)) {
    throw new Error(`Missing ${DEPLOYMENT_FILE} — run setup.ts first.`);
  }
  const deployment: DeploymentConfig = deploymentConfigSchema.parse(
    JSON.parse(fs.readFileSync(DEPLOYMENT_FILE, "utf8")),
  );

  const l1 = new Connection(L1_RPC_URL, "confirmed");
  const authority = loadAuthorityKeypair();
  const wallets = loadOrCreateSystemWallets();
  const demoCards = loadOrCreateDemoCards();
  const buyer = keypairFromArray(demoCards[0]!.secretKey);
  const merchantWallet = keypairFromArray(wallets.merchantWallet);
  const feeVaultOwner = keypairFromArray(wallets.platformFeeAccount);

  const activeRail = wallets.activeErRail ?? "tee_per";
  const railCfg = deployment.rails[activeRail];
  const validator = new PublicKey(railCfg.validator!);
  const isTee = activeRail === "tee_per";

  console.log(`Program ID         : ${deployment.programId}`);
  console.log(`Active ER Rail     : ${activeRail} (${railCfg.rpcUrl})`);
  console.log(`Validator Identity : ${validator.toBase58()}`);
  console.log(`Demo Card #0       : ${buyer.publicKey.toBase58()}`);
  console.log(`Merchant Wallet    : ${merchantWallet.publicKey.toBase58()}`);
  console.log(`Fee Vault Owner    : ${deployment.platformFeeAccount}`);

  if (isTee) {
    const attested = await probeTeeAttestation(TEE_RPC_URL);
    console.log(
      `TEE Attestation    : ${attested ? "VERIFIED (Intel TDX)" : "FAILED"}`,
    );
  }

  let erAuthorityConn: Connection;
  let erBuyerConn: Connection;
  let erMerchantConn: Connection;
  let erFeeVaultConn: Connection;
  if (isTee) {
    erAuthorityConn = (
      await createAuthenticatedTeeConnection(authority, TEE_RPC_URL)
    ).connection;
    erBuyerConn = (await createAuthenticatedTeeConnection(buyer, TEE_RPC_URL))
      .connection;
    erMerchantConn = (
      await createAuthenticatedTeeConnection(merchantWallet, TEE_RPC_URL)
    ).connection;
    erFeeVaultConn = (
      await createAuthenticatedTeeConnection(feeVaultOwner, TEE_RPC_URL)
    ).connection;
  } else {
    const asiaConn = new Connection(ASIA_ER_RPC_URL, "confirmed");
    erAuthorityConn = asiaConn;
    erBuyerConn = asiaConn;
    erMerchantConn = asiaConn;
    erFeeVaultConn = asiaConn;
  }

  const merchantConfigPda = new PublicKey(railCfg.merchantConfigPda);
  const rewardPoolPda = new PublicKey(railCfg.rewardPoolPda);
  const vaultAuthorityPda = new PublicKey(railCfg.vaultAuthorityPda);
  const erFeePayerPda = new PublicKey(railCfg.erFeePayerPda);
  const escrowUsdcAta = new PublicKey(railCfg.escrowUsdcAta);
  const rewardPoolUsdcAta = new PublicKey(railCfg.rewardPoolUsdcAta);
  const merchantUsdcAta = new PublicKey(railCfg.merchantUsdcAta);
  const faucetUsdcAta = new PublicKey(railCfg.faucetUsdcAta);
  const feeVaultUsdcAta = new PublicKey(railCfg.feeVaultUsdcAta);
  const usdcMint = new PublicKey(deployment.mints.usdc);
  const nvdaxMint = new PublicKey(deployment.mints.nvdax);
  const netxMint = new PublicKey(deployment.mints.netx);
  const buyerUsdcAta = new PublicKey(deployment.demoCards[0]!.usdcAta);
  const buyerNvdaxAta = deriveCanonicalAta(buyer.publicKey, nvdaxMint);
  const buyerNetxAta = deriveCanonicalAta(buyer.publicKey, netxMint);
  const sessionPda = new PublicKey(
    deployment.demoCards[0]!.sessions[activeRail],
  );
  const [magicFeeVaultPda] = deriveMagicFeeVaultPda(validator);

  const erProgram = createProgram(erAuthorityConn, authority, {
    commitment: "confirmed",
    skipPreflight: true,
  });
  const l1Program = createProgram(l1, authority, {
    commitment: "confirmed",
    skipPreflight: false,
  });

  const readPoolState = async () =>
    (await (
      erProgram.account as Record<
        string,
        { fetch: (k: PublicKey) => Promise<Record<string, BN>> }
      >
    ).rewardPool.fetch(rewardPoolPda)) as Record<string, BN>;

  const readSessionState = async () =>
    (await (
      erProgram.account as Record<
        string,
        { fetch: (k: PublicKey) => Promise<Record<string, unknown>> }
      >
    ).checkoutSession.fetch(sessionPda)) as Record<string, unknown>;

  const readMerchantConfigL1 = async () =>
    formatMerchantConfig(
      (await (
        l1Program.account as Record<
          string,
          { fetch: (k: PublicKey) => Promise<Record<string, unknown>> }
        >
      ).merchantConfig.fetch(merchantConfigPda)) as Record<string, unknown>,
    );

  const readMerchantConfigEr = async () =>
    formatMerchantConfig(
      (await (
        erProgram.account as Record<
          string,
          { fetch: (k: PublicKey) => Promise<Record<string, unknown>> }
        >
      ).merchantConfig.fetch(merchantConfigPda)) as Record<string, unknown>,
    );

  // Ensure Demo Card #0 has >= $30 tUSDC on ER
  const startBuyerUsdc = await readSplBalance(erBuyerConn, buyerUsdcAta);
  if (startBuyerUsdc < 30_000_000n) {
    const topupSig = await sendAndConfirmIxs(
      erAuthorityConn,
      [
        createTransferInstruction(
          faucetUsdcAta,
          buyerUsdcAta,
          authority.publicKey,
          30_000_000n,
          [],
          TOKEN_PROGRAM_ID,
        ),
      ],
      authority,
      [],
      { skipPreflight: true, label: "topupDemoCard0" },
    );
    console.log(`Topped up Demo Card #0 +$30.00 tUSDC on ER: ${topupSig}`);
  }

  // Clear stale PendingVrf if any
  const preSession = await readSessionState();
  if (
    parseStatusName(preSession.status as Record<string, unknown>) ===
    "PendingVrf"
  ) {
    const cancelIx = await erProgram.methods
      .cancelStaleCheckout()
      .accounts({
        authority: authority.publicKey,
        merchantConfig: merchantConfigPda,
        checkoutSession: sessionPda,
        vaultAuthority: vaultAuthorityPda,
        escrowUsdcAta,
        buyerUsdcAta,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .instruction();
    const cancelSig = await sendAndConfirmIxs(
      erAuthorityConn,
      [cancelIx],
      authority,
      [],
      { skipPreflight: true, label: "cancelStaleCheckout" },
    );
    console.log(`Cleared stale PendingVrf: ${cancelSig}`);
  }

  async function executeCustomCheckoutAndCommit(
    amountUsdc: number,
    label: string,
  ): Promise<{
    outcome: string;
    vrfRoll: number;
    itemId: number;
    itemPriceUsdc: number;
    buyerPaidUsdc: number;
    rebateUsdc: number;
    promoToPoolUsdc: number;
    platformFeeUsdc: number;
    merchantNetUsdc: number;
    stockMint: PublicKey | null;
    stockAmountRaw: number;
    checkoutTxSig: string;
    stockSettleTxSig: string | null;
    erCommitTxSig: string;
    l1CommitTxSig: string | null;
    tapToVrfMs: number;
  }> {
    const sessionBefore = await readSessionState();
    const expectedNonce = (sessionBefore.orderNonce as BN).toNumber() + 1;
    const poolBefore = await readPoolState();
    const feeSplBefore = await readSplBalance(erFeeVaultConn, feeVaultUsdcAta);

    const clientSeed = Array.from(crypto.randomBytes(32));
    const t0 = Date.now();

    const createCustomIx = await erProgram.methods
      .createCustomCheckout(new BN(amountUsdc))
      .accounts({
        authority: buyer.publicKey,
        merchantConfig: merchantConfigPda,
        checkoutSession: sessionPda,
        buyerUsdcAta,
        escrowUsdcAta,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .instruction();

    const requestVrfIx = await erProgram.methods
      .requestVrfRoll(clientSeed)
      .accounts({
        payer: authority.publicKey,
        merchantConfig: merchantConfigPda,
        rewardPool: rewardPoolPda,
        checkoutSession: sessionPda,
        oracleQueue: new PublicKey(DEFAULT_EPHEMERAL_QUEUE),
      })
      .instruction();

    const checkoutTxSig = await sendAndConfirmIxs(
      erAuthorityConn,
      [createCustomIx, requestVrfIx],
      authority,
      [buyer],
      { skipPreflight: true, label: `customCheckout+vrf(${label})` },
    );

    let fulfilled: Record<string, unknown> | null = null;
    const deadline = Date.now() + 20_000;
    while (Date.now() < deadline) {
      const s = await readSessionState();
      if (
        parseStatusName(s.status as Record<string, unknown>) === "Fulfilled" &&
        (s.lastOrderNonce as BN).toNumber() === expectedNonce
      ) {
        fulfilled = s;
        break;
      }
      await sleep(120);
    }
    if (!fulfilled) {
      throw new Error(`VRF callback timed out (${label}, nonce=${expectedNonce})`);
    }
    const tapToVrfMs = Date.now() - t0;

    const outcome = parseOutcomeName(
      fulfilled.lastOutcome as Record<string, unknown>,
    );
    const vrfRoll = Number(fulfilled.lastVrfRoll);
    const itemId = Number(fulfilled.lastItemId);
    const itemPriceUsdc = (fulfilled.lastItemPriceUsdc as BN).toNumber();
    const buyerPaidUsdc = (fulfilled.lastBuyerPaidUsdc as BN).toNumber();
    const rebateUsdc = (fulfilled.lastRebateUsdc as BN).toNumber();
    const promoToPoolUsdc = (fulfilled.lastPromoToPoolUsdc as BN).toNumber();
    const platformFeeUsdc = (fulfilled.lastPlatformFeeUsdc as BN).toNumber();
    const merchantNetUsdc = (fulfilled.lastMerchantNetUsdc as BN).toNumber();
    const stockMintPk = fulfilled.lastStockMint as PublicKey;
    const stockAmountRaw = (fulfilled.lastStockAmountRaw as BN).toNumber();
    const stockSettled = Boolean(fulfilled.lastStockSettled);

    if (itemId !== 0) {
      throw new Error(`Expected custom checkout lastItemId=0, got ${itemId}`);
    }
    if (itemPriceUsdc !== amountUsdc) {
      throw new Error(
        `Expected lastItemPriceUsdc=${amountUsdc}, got ${itemPriceUsdc}`,
      );
    }
    if (buyerPaidUsdc + rebateUsdc !== itemPriceUsdc) {
      throw new Error(`Conservation failure: buyerPaid + rebate !== price`);
    }
    if (outcome === "FreeRebate") {
      if (merchantNetUsdc + platformFeeUsdc !== itemPriceUsdc) {
        throw new Error(`Conservation failure (Branch A)`);
      }
    } else if (merchantNetUsdc + promoToPoolUsdc + platformFeeUsdc !== itemPriceUsdc) {
      throw new Error(`Conservation failure (Branch B/C)`);
    }

    let stockSettleTxSig: string | null = null;
    if ((outcome === "StockNvdax" || outcome === "StockNetx") && !stockSettled) {
      const stockMint = outcome === "StockNvdax" ? nvdaxMint : netxMint;
      const stockVaultAta = new PublicKey(
        outcome === "StockNvdax" ? railCfg.nvdaxVaultAta : railCfg.netxVaultAta,
      );
      const buyerStockAta =
        outcome === "StockNvdax" ? buyerNvdaxAta : buyerNetxAta;

      const ensureIx = ensureMagicAtaDestinationIx(
        authority.publicKey,
        buyer.publicKey,
        stockMint,
        TOKEN_PROGRAM_ID,
      );
      const settleIx = await erProgram.methods
        .settleStockBonus()
        .accounts({
          payer: authority.publicKey,
          merchantConfig: merchantConfigPda,
          rewardPool: rewardPoolPda,
          checkoutSession: sessionPda,
          vaultAuthority: vaultAuthorityPda,
          stockVaultAta,
          buyerStockAta,
          tokenProgram: TOKEN_PROGRAM_ID,
        })
        .instruction();

      stockSettleTxSig = await sendAndConfirmIxs(
        erAuthorityConn,
        [ensureIx, settleIx],
        authority,
        [],
        { skipPreflight: true, label: `magicAta+settleStock(${label})` },
      );
    }

    const poolAfter = await readPoolState();
    const feeSplAfter = await readSplBalance(erFeeVaultConn, feeVaultUsdcAta);
    if (feeSplAfter - feeSplBefore !== BigInt(platformFeeUsdc)) {
      throw new Error(
        `FeeVault delta mismatch: got ${feeSplAfter - feeSplBefore}, expected ${platformFeeUsdc}`,
      );
    }
    const expectedPool =
      outcome === "FreeRebate"
        ? poolBefore.trackedPoolUsdc!.toNumber() - itemPriceUsdc
        : poolBefore.trackedPoolUsdc!.toNumber() + promoToPoolUsdc;
    if (poolAfter.trackedPoolUsdc!.toNumber() !== expectedPool) {
      throw new Error(
        `RewardPool delta mismatch: got ${poolAfter.trackedPoolUsdc!.toNumber()}, expected ${expectedPool}`,
      );
    }

    const buildCommitIx = (feeVault: PublicKey): Promise<TransactionInstruction> =>
      erProgram.methods
        .commitReceipt()
        .accounts({
          payer: authority.publicKey,
          merchantConfig: merchantConfigPda,
          rewardPool: rewardPoolPda,
          checkoutSession: sessionPda,
          erFeePayer: erFeePayerPda,
          magicFeeVault: feeVault,
        })
        .instruction();

    let erCommitTxSig: string;
    try {
      erCommitTxSig = await sendAndConfirmIxs(
        erAuthorityConn,
        [await buildCommitIx(magicFeeVaultPda)],
        authority,
        [],
        { skipPreflight: true, maxRetries: 1, label: `commitReceipt(${label})` },
      );
    } catch {
      erCommitTxSig = await sendAndConfirmIxs(
        erAuthorityConn,
        [await buildCommitIx(SystemProgram.programId)],
        authority,
        [],
        { skipPreflight: true, label: `commitReceiptFallback(${label})` },
      );
    }

    let l1CommitTxSig: string | null = null;
    try {
      l1CommitTxSig = await GetCommitmentSignature(erCommitTxSig, erAuthorityConn);
    } catch (err) {
      console.warn(`  [warn] GetCommitmentSignature: ${(err as Error).message}`);
    }

    return {
      outcome,
      vrfRoll,
      itemId,
      itemPriceUsdc,
      buyerPaidUsdc,
      rebateUsdc,
      promoToPoolUsdc,
      platformFeeUsdc,
      merchantNetUsdc,
      stockMint: stockAmountRaw > 0 ? stockMintPk : null,
      stockAmountRaw,
      checkoutTxSig,
      stockSettleTxSig,
      erCommitTxSig,
      l1CommitTxSig,
      tapToVrfMs,
    };
  }

  // =========================================================================
  // TEST A: Custom Bill Checkout ($7.50 = 7_500_000)
  // =========================================================================
  console.log("\n==============================================================");
  console.log("  TEST A — Custom Bill Checkout ($7.50 = 7_500_000)");
  console.log("==============================================================");
  const testA = await executeCustomCheckoutAndCommit(7_500_000, "TestA-$7.50");
  console.log(`  Checkout+VRF ER TX : ${testA.checkoutTxSig}`);
  console.log(
    `  Outcome            : ${testA.outcome} (roll=${testA.vrfRoll}, itemId=${testA.itemId}, latency=${testA.tapToVrfMs}ms)`,
  );
  console.log(
    `  Micro-USDC Split   : price=${testA.itemPriceUsdc} | paid=${testA.buyerPaidUsdc} | rebate=${testA.rebateUsdc} | promo=${testA.promoToPoolUsdc} | fee=${testA.platformFeeUsdc} | merchantNet=${testA.merchantNetUsdc}`,
  );
  if (testA.stockSettleTxSig) {
    console.log(`  Magic ATA Settle   : ${testA.stockSettleTxSig}`);
  }
  console.log(`  ER Commit TX       : ${testA.erCommitTxSig}`);
  console.log(
    `  L1 Commit Proof    : ${testA.l1CommitTxSig} (${testA.l1CommitTxSig ? buildExplorerTxUrl(testA.l1CommitTxSig) : "n/a"})`,
  );

  // =========================================================================
  // TEST B: Live On-Chain Economics Update (update_merchant_config) + TEE visibility
  // =========================================================================
  console.log("\n==============================================================");
  console.log("  TEST B — Live update_merchant_config & devnet-tee Visibility");
  console.log("==============================================================");
  const beforeL1 = await readMerchantConfigL1();
  const beforeEr = await readMerchantConfigEr();
  console.log(`  Before (L1)        : ${JSON.stringify(beforeL1)}`);
  console.log(`  Before (devnet-tee): ${JSON.stringify(beforeEr)}`);

  // Update Demo (400, 35, 70) -> Real Cafe (300, 2, 10) signed by authority
  const updateCafeIx = await l1Program.methods
    .updateMerchantConfig(300, 2, 10, [
      new BN(5_000_000),
      new BN(6_000_000),
      new BN(4_000_000),
    ])
    .accounts({
      authority: authority.publicKey,
      merchantConfig: merchantConfigPda,
    })
    .instruction();
  const updateCafeSig = await sendAndConfirmIxs(
    l1,
    [updateCafeIx],
    authority,
    [],
    { label: "updateMerchantConfig(RealCafe)" },
  );
  console.log(
    `  Updated -> Cafe TX : ${updateCafeSig} (${buildExplorerTxUrl(updateCafeSig)})`,
  );

  const afterCafeL1 = await readMerchantConfigL1();
  console.log(`  After t=0s (L1)    : ${JSON.stringify(afterCafeL1)}`);
  if (
    afterCafeL1.promoBps !== 300 ||
    afterCafeL1.freeThreshold !== 2 ||
    afterCafeL1.stockThreshold !== 10
  ) {
    throw new Error(`L1 MerchantConfig did not update to 300/2/10!`);
  }

  // Probe devnet-tee immediately and after short waits
  const afterCafeEr0 = await readMerchantConfigEr();
  console.log(`  After t=0s (TEE)   : ${JSON.stringify(afterCafeEr0)}`);
  await sleep(2_500);
  const afterCafeEr2 = await readMerchantConfigEr();
  console.log(`  After t=2.5s (TEE) : ${JSON.stringify(afterCafeEr2)}`);
  await sleep(3_000);
  const afterCafeEr5 = await readMerchantConfigEr();
  console.log(`  After t=5.5s (TEE) : ${JSON.stringify(afterCafeEr5)}`);

  // Empirical proof: execute a live $1.00 checkout on devnet-tee while L1 says promoBps=300!
  const probeCheckout = await executeCustomCheckoutAndCommit(
    1_000_000,
    "TestB-PromoProbe-$1.00",
  );
  console.log(
    `  Live TEE Probe TX  : outcome=${probeCheckout.outcome}, roll=${probeCheckout.vrfRoll}, promoToPool=${probeCheckout.promoToPoolUsdc} (30000 => TEE saw 300bps; 40000 => TEE cached 400bps)`,
  );

  // Restore Demo (400, 35, 70) using merchantWallet signer (proves merchant_wallet auth too!)
  const restoreDemoIx = await l1Program.methods
    .updateMerchantConfig(400, 35, 70, [
      new BN(5_000_000),
      new BN(6_000_000),
      new BN(4_000_000),
    ])
    .accounts({
      authority: merchantWallet.publicKey,
      merchantConfig: merchantConfigPda,
    })
    .instruction();
  const restoreDemoSig = await sendAndConfirmIxs(
    l1,
    [restoreDemoIx],
    authority,
    [merchantWallet],
    { label: "updateMerchantConfig(RestoreDemoByMerchant)" },
  );
  console.log(
    `  Restored Demo TX   : ${restoreDemoSig} (signed by merchantWallet!) (${buildExplorerTxUrl(restoreDemoSig)})`,
  );

  const restoredL1 = await readMerchantConfigL1();
  const restoredEr = await readMerchantConfigEr();
  console.log(`  Restored (L1)      : ${JSON.stringify(restoredL1)}`);
  console.log(`  Restored (TEE)     : ${JSON.stringify(restoredEr)}`);
  if (
    restoredL1.promoBps !== 400 ||
    restoredL1.freeThreshold !== 35 ||
    restoredL1.stockThreshold !== 70
  ) {
    throw new Error(`Failed to restore L1 MerchantConfig to Demo 400/35/70!`);
  }

  // =========================================================================
  // TEST C: Real Customer L1 Withdraw (Magic ATA Stock + Delegated eATA tUSDC)
  // =========================================================================
  console.log("\n==============================================================");
  console.log("  TEST C — Customer L1 Withdraw (Magic ATA Stock & eATA tUSDC)");
  console.log("==============================================================");

  // Ensure Demo Card #0 has at least 1 stock win (NVDAx or NETx) in a Magic ATA on devnet-tee
  let buyerNvdaxBal = await readSplBalance(erBuyerConn, buyerNvdaxAta);
  let buyerNetxBal = await readSplBalance(erBuyerConn, buyerNetxAta);
  let stockAttempts = 0;
  while (buyerNvdaxBal === 0n && buyerNetxBal === 0n && stockAttempts < 10) {
    stockAttempts += 1;
    console.log(
      `  Demo Card #0 has 0 stock on ER; running $1.00 custom tap #${stockAttempts} to earn Magic ATA stock...`,
    );
    await executeCustomCheckoutAndCommit(1_000_000, `EarnStock#${stockAttempts}`);
    buyerNvdaxBal = await readSplBalance(erBuyerConn, buyerNvdaxAta);
    buyerNetxBal = await readSplBalance(erBuyerConn, buyerNetxAta);
  }

  const chosenStockSymbol = buyerNvdaxBal > 0n ? "NVDAx" : "NETx";
  const chosenStockMint = buyerNvdaxBal > 0n ? nvdaxMint : netxMint;
  const chosenBuyerStockAta =
    buyerNvdaxBal > 0n ? buyerNvdaxAta : buyerNetxAta;
  const chosenStockErBefore =
    buyerNvdaxBal > 0n ? buyerNvdaxBal : buyerNetxBal;
  if (chosenStockErBefore === 0n) {
    throw new Error("Could not obtain stock balance on Demo Card #0 for Test C");
  }

  const buyerStockInfoEr = await erBuyerConn.getAccountInfo(
    chosenBuyerStockAta,
    "confirmed",
  );
  const isMagicAta = buyerStockInfoEr
    ? isMagicAtaTokenAccount(buyerStockInfoEr.data)
    : false;
  console.log(
    `  Customer Stock     : ${chosenStockSymbol} ER balance=${chosenStockErBefore} raw (isMagicAta=${isMagicAta})`,
  );

  // Fresh destination Devnet L1 wallet for customer withdrawals
  const destCustomerWallet = Keypair.generate();
  const destCustomerStockAta = deriveCanonicalAta(
    destCustomerWallet.publicKey,
    chosenStockMint,
  );
  const destCustomerUsdcAta = deriveCanonicalAta(
    destCustomerWallet.publicKey,
    usdcMint,
  );
  console.log(
    `  Fresh L1 Dest      : ${destCustomerWallet.publicKey.toBase58()}`,
  );

  // C1: Withdraw half of customer's Magic ATA stock to L1 via withdrawSpl({ magicAtaSource: true })
  const stockWithdrawRaw =
    chosenStockErBefore > 1_000n ? 1_000n : chosenStockErBefore;
  const buyerStockL1Before = await readSplBalance(l1, chosenBuyerStockAta);

  const stockWithdrawIxs = await withdrawSpl(
    buyer.publicKey,
    chosenStockMint,
    stockWithdrawRaw,
    {
      payer: authority.publicKey,
      validator,
      magicAtaSource: true,
      initAtasIfMissing: true,
    },
  );
  const stockWithdrawShuttleSig = await sendAndConfirmIxs(
    l1,
    stockWithdrawIxs,
    authority,
    [buyer],
    { label: `withdrawSpl(${chosenStockSymbol}, magicAtaSource:true)` },
  );
  console.log(
    `  [C1] Stock Shuttle : ${stockWithdrawShuttleSig} (${buildExplorerTxUrl(stockWithdrawShuttleSig)})`,
  );

  const stockWait = await waitForL1SplIncrease(
    l1,
    chosenBuyerStockAta,
    buyerStockL1Before,
    stockWithdrawRaw,
    45_000,
  );
  console.log(
    `  [C1] L1 Arrival    : arrived=${stockWait.arrived} in ${stockWait.elapsedMs}ms (L1 ATA bal=${stockWait.after})`,
  );
  if (!stockWait.arrived) {
    throw new Error(
      `Timed out waiting for ${chosenStockSymbol} Magic ATA withdrawal to settle on L1`,
    );
  }

  // Transfer from buyer's L1 ATA -> fresh destination Devnet L1 wallet ATA
  const stockForwardSig = await sendAndConfirmIxs(
    l1,
    [
      createAssociatedTokenAccountIdempotentInstruction(
        authority.publicKey,
        destCustomerStockAta,
        destCustomerWallet.publicKey,
        chosenStockMint,
        TOKEN_PROGRAM_ID,
      ),
      createTransferInstruction(
        chosenBuyerStockAta,
        destCustomerStockAta,
        buyer.publicKey,
        stockWithdrawRaw,
        [],
        TOKEN_PROGRAM_ID,
      ),
    ],
    authority,
    [buyer],
    { label: `forwardL1(${chosenStockSymbol})` },
  );
  const destStockBal = await readSplBalance(l1, destCustomerStockAta);
  const buyerStockErAfter = await readSplBalance(
    erBuyerConn,
    chosenBuyerStockAta,
  );
  console.log(
    `  [C1] L1 Transfer   : ${stockForwardSig} (${buildExplorerTxUrl(stockForwardSig)})`,
  );
  console.log(
    `  [C1] Verified      : dest L1 ${chosenStockSymbol}=${destStockBal} raw | buyer ER ${chosenStockSymbol}=${buyerStockErAfter} raw (delta=-${chosenStockErBefore - buyerStockErAfter})`,
  );

  // C2: Withdraw $1.00 (1_000_000) tUSDC from Demo Card #0's already-delegated eATA to L1
  const buyerUsdcErBefore = await readSplBalance(erBuyerConn, buyerUsdcAta);
  const buyerUsdcL1Before = await readSplBalance(l1, buyerUsdcAta);
  const usdcWithdrawAmount = 1_000_000n;

  // Test default withdrawSpl (initIfMissing:false) vs magicAtaSource:true on already-delegated eATA!
  let usdcWithdrawMethod = "default (initIfMissing:false)";
  let usdcWithdrawShuttleSig: string;
  try {
    const defaultIxs = await withdrawSpl(
      buyer.publicKey,
      usdcMint,
      usdcWithdrawAmount,
      {
        payer: authority.publicKey,
        validator,
        initIfMissing: false,
        initAtasIfMissing: true,
      },
    );
    usdcWithdrawShuttleSig = await sendAndConfirmIxs(
      l1,
      defaultIxs,
      authority,
      [buyer],
      { maxRetries: 1, label: "withdrawSpl(tUSDC, default)" },
    );
    console.log(
      `  [C2] tUSDC Default : SUCCEEDED! TX=${usdcWithdrawShuttleSig}`,
    );
  } catch (err) {
    console.log(
      `  [C2] tUSDC Default : rejected as expected on already-delegated eATA (${(err as Error).message.slice(0, 140)})`,
    );
    usdcWithdrawMethod = "magicAtaSource:true (skips init+delegate eATA)";
    const shuttleOnlyIxs = await withdrawSpl(
      buyer.publicKey,
      usdcMint,
      usdcWithdrawAmount,
      {
        payer: authority.publicKey,
        validator,
        magicAtaSource: true,
        initAtasIfMissing: true,
      },
    );
    usdcWithdrawShuttleSig = await sendAndConfirmIxs(
      l1,
      shuttleOnlyIxs,
      authority,
      [buyer],
      { label: "withdrawSpl(tUSDC, magicAtaSource:true)" },
    );
    console.log(
      `  [C2] tUSDC Shuttle : SUCCEEDED via magicAtaSource:true! TX=${usdcWithdrawShuttleSig} (${buildExplorerTxUrl(usdcWithdrawShuttleSig)})`,
    );
  }

  const usdcWait = await waitForL1SplIncrease(
    l1,
    buyerUsdcAta,
    buyerUsdcL1Before,
    usdcWithdrawAmount,
    45_000,
  );
  console.log(
    `  [C2] L1 Arrival    : arrived=${usdcWait.arrived} in ${usdcWait.elapsedMs}ms (L1 ATA bal=${usdcWait.after}, method=${usdcWithdrawMethod})`,
  );
  if (!usdcWait.arrived) {
    throw new Error("Timed out waiting for customer tUSDC withdrawal on L1");
  }

  const usdcForwardSig = await sendAndConfirmIxs(
    l1,
    [
      createAssociatedTokenAccountIdempotentInstruction(
        authority.publicKey,
        destCustomerUsdcAta,
        destCustomerWallet.publicKey,
        usdcMint,
        TOKEN_PROGRAM_ID,
      ),
      createTransferInstruction(
        buyerUsdcAta,
        destCustomerUsdcAta,
        buyer.publicKey,
        usdcWithdrawAmount,
        [],
        TOKEN_PROGRAM_ID,
      ),
    ],
    authority,
    [buyer],
    { label: "forwardL1(customer tUSDC)" },
  );
  const destUsdcBal = await readSplBalance(l1, destCustomerUsdcAta);
  const buyerUsdcErAfter = await readSplBalance(erBuyerConn, buyerUsdcAta);
  console.log(
    `  [C2] L1 Transfer   : ${usdcForwardSig} (${buildExplorerTxUrl(usdcForwardSig)})`,
  );
  console.log(
    `  [C2] Verified      : dest L1 tUSDC=${destUsdcBal} | buyer ER tUSDC=${buyerUsdcErAfter} (delta=-${buyerUsdcErBefore - buyerUsdcErAfter})`,
  );

  // =========================================================================
  // TEST D: Real Merchant Revenue L1 Withdraw & Reward Pool Top-Up
  // =========================================================================
  console.log("\n==============================================================");
  console.log("  TEST D — Merchant Revenue L1 Withdraw & Reward Pool Top-Up");
  console.log("==============================================================");

  // D1: Reward Pool Top-Up (+$10.00 = 10_000_000) live on ER
  const poolBeforeTopup = await readPoolState();
  const topupAmount = 10_000_000;
  const fundPoolIx = await erProgram.methods
    .fundRewardPool(new BN(topupAmount))
    .accounts({
      funder: authority.publicKey,
      merchantConfig: merchantConfigPda,
      rewardPool: rewardPoolPda,
      funderUsdcAta: faucetUsdcAta,
      rewardPoolUsdcAta,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
  const fundPoolErSig = await sendAndConfirmIxs(
    erAuthorityConn,
    [fundPoolIx],
    authority,
    [],
    { skipPreflight: true, label: "fundRewardPool(+$10.00)" },
  );
  const poolAfterTopup = await readPoolState();
  const poolDelta =
    poolAfterTopup.trackedPoolUsdc!.toNumber() -
    poolBeforeTopup.trackedPoolUsdc!.toNumber();
  if (poolDelta !== topupAmount) {
    throw new Error(
      `RewardPool topup mismatch: delta=${poolDelta}, expected=${topupAmount}`,
    );
  }
  console.log(
    `  [D1] Pool Top-Up   : +$${(topupAmount / 1e6).toFixed(2)} ER TX=${fundPoolErSig} (new pool=$${(poolAfterTopup.trackedPoolUsdc!.toNumber() / 1e6).toFixed(2)})`,
  );

  // D2: Real Merchant Revenue L1 Withdraw ($2.00 = 2_000_000 from merchantUsdcAta -> fresh L1 wallet)
  const merchantErBefore = await readSplBalance(erMerchantConn, merchantUsdcAta);
  const merchantL1Before = await readSplBalance(l1, merchantUsdcAta);
  const merchantWithdrawAmount = 2_000_000n;
  console.log(
    `  [D2] Merchant ER   : balance before=${merchantErBefore} micro-USDC ($${(Number(merchantErBefore) / 1e6).toFixed(2)})`,
  );
  if (merchantErBefore < merchantWithdrawAmount) {
    throw new Error(
      `Merchant ER balance ${merchantErBefore} < ${merchantWithdrawAmount}`,
    );
  }

  const merchantWithdrawIxs = await withdrawSpl(
    merchantWallet.publicKey,
    usdcMint,
    merchantWithdrawAmount,
    {
      payer: authority.publicKey,
      validator,
      magicAtaSource: true,
      initAtasIfMissing: true,
    },
  );
  const merchantShuttleSig = await sendAndConfirmIxs(
    l1,
    merchantWithdrawIxs,
    authority,
    [merchantWallet],
    { label: "withdrawSpl(merchantUsdcAta, magicAtaSource:true)" },
  );
  console.log(
    `  [D2] Merchant L1   : Shuttle TX=${merchantShuttleSig} (${buildExplorerTxUrl(merchantShuttleSig)})`,
  );

  const merchantWait = await waitForL1SplIncrease(
    l1,
    merchantUsdcAta,
    merchantL1Before,
    merchantWithdrawAmount,
    45_000,
  );
  console.log(
    `  [D2] L1 Arrival    : arrived=${merchantWait.arrived} in ${merchantWait.elapsedMs}ms (L1 ATA bal=${merchantWait.after})`,
  );
  if (!merchantWait.arrived) {
    throw new Error("Timed out waiting for merchant revenue withdrawal on L1");
  }

  const destMerchantWallet = Keypair.generate();
  const destMerchantUsdcAta = deriveCanonicalAta(
    destMerchantWallet.publicKey,
    usdcMint,
  );
  const merchantForwardSig = await sendAndConfirmIxs(
    l1,
    [
      createAssociatedTokenAccountIdempotentInstruction(
        authority.publicKey,
        destMerchantUsdcAta,
        destMerchantWallet.publicKey,
        usdcMint,
        TOKEN_PROGRAM_ID,
      ),
      createTransferInstruction(
        merchantUsdcAta,
        destMerchantUsdcAta,
        merchantWallet.publicKey,
        merchantWithdrawAmount,
        [],
        TOKEN_PROGRAM_ID,
      ),
    ],
    authority,
    [merchantWallet],
    { label: "forwardL1(merchantRevenue)" },
  );
  const destMerchantBal = await readSplBalance(l1, destMerchantUsdcAta);
  const merchantErAfter = await readSplBalance(erMerchantConn, merchantUsdcAta);
  console.log(
    `  [D2] L1 Payout TX  : ${merchantForwardSig} (${buildExplorerTxUrl(merchantForwardSig)})`,
  );
  console.log(
    `  [D2] Verified      : dest L1=${destMerchantBal} ($${(Number(destMerchantBal) / 1e6).toFixed(2)}) | merchant ER=${merchantErAfter} (delta=-${merchantErBefore - merchantErAfter})`,
  );

  console.log("\n==============================================================");
  console.log("  ALL TAPMAYBE V2 VERIFICATION TESTS (A, B, C, D) PASSED!");
  console.log("==============================================================\n");
}

main().catch((err) => {
  console.error("[verify-v2] FATAL:", err);
  process.exit(1);
});
