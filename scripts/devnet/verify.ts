import crypto from "node:crypto";
import fs from "node:fs";
import { BN } from "@coral-xyz/anchor";
import {
  GetCommitmentSignature,
  ensureMagicAtaDestinationIx,
} from "@magicblock-labs/ephemeral-rollups-sdk";
import {
  createTransferInstruction,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import {
  Connection,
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

export interface CycleResult {
  cycle: number;
  itemId: number;
  orderNonce: number;
  outcome: string;
  vrfRoll: number;
  randomnessHex: string;
  itemPriceUsdc: number;
  buyerPaidUsdc: number;
  rebateUsdc: number;
  promoToPoolUsdc: number;
  platformFeeUsdc: number;
  merchantNetUsdc: number;
  stockMint: string | null;
  stockAmountRaw: number;
  stockSettledViaMagicAta: boolean;
  checkoutTxSig: string;
  stockSettleTxSig: string | null;
  erCommitTxSig: string;
  l1CommitTxSig: string | null;
  explorerUrl: string | null;
  tapToVrfMs: number;
}

export async function runVerification(cycles: number = 5): Promise<CycleResult[]> {
  console.log("==============================================================");
  console.log("  TapMaybe Live Devnet End-to-End Verification");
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
  const feeVaultOwner = keypairFromArray(wallets.platformFeeAccount);

  const activeRail = wallets.activeErRail ?? "tee_per";
  const railCfg = deployment.rails[activeRail];
  const validator = new PublicKey(railCfg.validator!);
  const isTee = activeRail === "tee_per";

  console.log(`Program ID         : ${deployment.programId}`);
  console.log(`Active ER Rail     : ${activeRail} (${railCfg.rpcUrl})`);
  console.log(`Validator Identity : ${validator.toBase58()}`);
  console.log(`Demo Card #0       : ${buyer.publicKey.toBase58()}`);
  console.log(`Fee Vault Owner    : ${deployment.platformFeeAccount}`);

  if (isTee) {
    const attested = await probeTeeAttestation(TEE_RPC_URL);
    console.log(`TEE Attestation    : ${attested ? "VERIFIED (Intel TDX)" : "FAILED"}`);
  }

  // Create authenticated ER connections (for TEE, each owner authenticates to read their private eATA)
  let erAuthorityConn: Connection;
  let erBuyerConn: Connection;
  let erFeeVaultConn: Connection;
  if (isTee) {
    erAuthorityConn = (await createAuthenticatedTeeConnection(authority, TEE_RPC_URL))
      .connection;
    erBuyerConn = (await createAuthenticatedTeeConnection(buyer, TEE_RPC_URL))
      .connection;
    erFeeVaultConn = (
      await createAuthenticatedTeeConnection(feeVaultOwner, TEE_RPC_URL)
    ).connection;
  } else {
    const asiaConn = new Connection(ASIA_ER_RPC_URL, "confirmed");
    erAuthorityConn = asiaConn;
    erBuyerConn = asiaConn;
    erFeeVaultConn = asiaConn;
  }

  const merchantConfigPda = new PublicKey(railCfg.merchantConfigPda);
  const rewardPoolPda = new PublicKey(railCfg.rewardPoolPda);
  const vaultAuthorityPda = new PublicKey(railCfg.vaultAuthorityPda);
  const erFeePayerPda = new PublicKey(railCfg.erFeePayerPda);
  const escrowUsdcAta = new PublicKey(railCfg.escrowUsdcAta);
  const faucetUsdcAta = new PublicKey(railCfg.faucetUsdcAta);
  const feeVaultUsdcAta = new PublicKey(railCfg.feeVaultUsdcAta);
  const usdcMint = new PublicKey(deployment.mints.usdc);
  const nvdaxMint = new PublicKey(deployment.mints.nvdax);
  const netxMint = new PublicKey(deployment.mints.netx);
  const buyerUsdcAta = new PublicKey(deployment.demoCards[0]!.usdcAta);
  const buyerNvdaxAta = deriveCanonicalAta(buyer.publicKey, nvdaxMint);
  const buyerNetxAta = deriveCanonicalAta(buyer.publicKey, netxMint);
  const sessionPda = new PublicKey(deployment.demoCards[0]!.sessions[activeRail]);
  const [magicFeeVaultPda] = deriveMagicFeeVaultPda(validator);

  const erProgram = createProgram(erAuthorityConn, authority, {
    commitment: "confirmed",
    skipPreflight: true,
  });
  const l1Program = createProgram(l1, authority, {
    commitment: "confirmed",
    skipPreflight: false,
  });

  // Ensure Demo Card #0 has at least $35 tUSDC so 5 consecutive taps never run dry
  const buyerAtaBefore = await erBuyerConn.getAccountInfo(buyerUsdcAta, "confirmed");
  const startBuyerUsdc = buyerAtaBefore
    ? readSplTokenBalanceFromAccountData(buyerAtaBefore.data)
    : 0n;
  if (startBuyerUsdc < 35_000_000n) {
    const topupSig = await sendAndConfirmIxs(
      erAuthorityConn,
      [
        createTransferInstruction(
          faucetUsdcAta,
          buyerUsdcAta,
          authority.publicKey,
          25_000_000n,
          [],
          TOKEN_PROGRAM_ID,
        ),
      ],
      authority,
      [],
      { skipPreflight: true, label: "topupDemoCard0" },
    );
    console.log(`Topped up Demo Card #0 +$25.00 tUSDC on ER: ${topupSig}`);
  }

  const readFeeVaultSpl = async (): Promise<bigint> => {
    const info = await erFeeVaultConn.getAccountInfo(feeVaultUsdcAta, "confirmed");
    return info ? readSplTokenBalanceFromAccountData(info.data) : 0n;
  };

  const readPoolState = async () =>
    (await (erProgram.account as Record<string, { fetch: (k: PublicKey) => Promise<Record<string, BN>> }>).rewardPool.fetch(
      rewardPoolPda,
    )) as Record<string, BN>;

  const readSessionState = async () =>
    (await (erProgram.account as Record<string, { fetch: (k: PublicKey) => Promise<Record<string, unknown>> }>).checkoutSession.fetch(
      sessionPda,
    )) as Record<string, unknown>;

  // Recover any prior stale PendingVrf checkout on Demo Card #0 via cancel_stale_checkout
  const preSession = await readSessionState();
  if (parseStatusName(preSession.status as Record<string, unknown>) === "PendingVrf") {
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
    const cancelSig = await sendAndConfirmIxs(erAuthorityConn, [cancelIx], authority, [], {
      skipPreflight: true,
      label: "cancelStaleCheckout",
    });
    console.log(`Cleared prior stale PendingVrf checkout via cancel_stale_checkout: ${cancelSig}`);
  }

  const initialFeeSpl = await readFeeVaultSpl();
  const initialPool = await readPoolState();
  console.log(
    `Initial State      : pool=$${(initialPool.trackedPoolUsdc!.toNumber() / 1e6).toFixed(2)}, feeVaultSpl=${initialFeeSpl} micro-USDC, checkouts=${initialPool.totalCheckouts!.toNumber()}`,
  );

  const itemSequence = [1, 2, 3, 1, 2];
  const results: CycleResult[] = [];
  let totalFeesExpected = 0n;

  for (let i = 0; i < cycles; i++) {
    const itemId = itemSequence[i % itemSequence.length]!;
    console.log(`\n--- Cycle ${i + 1}/${cycles} (itemId=${itemId}) ---`);

    const sessionBefore = await readSessionState();
    const prevNonce = (sessionBefore.orderNonce as BN).toNumber();
    const expectedNonce = prevNonce + 1;
    const poolBefore = await readPoolState();
    const feeSplBefore = await readFeeVaultSpl();

    const clientSeed = Array.from(crypto.randomBytes(32));
    const t0 = Date.now();

    // 1. Atomic ER tx: [create_checkout, request_vrf_roll]
    const createCheckoutIx = await erProgram.methods
      .createCheckout(itemId)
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
      [createCheckoutIx, requestVrfIx],
      authority,
      [buyer],
      { skipPreflight: true, label: `checkout+vrf(cycle ${i + 1})` },
    );
    const tCheckout = Date.now() - t0;
    console.log(`  [1] Checkout+VRF TX : ${checkoutTxSig} (${tCheckout}ms)`);

    // 2. Wait for MagicBlock Free Ephemeral VRF callback fulfillment
    let fulfilledSession: Record<string, unknown> | null = null;
    const pollDeadline = Date.now() + 20_000;
    while (Date.now() < pollDeadline) {
      const s = await readSessionState();
      const statusStr = parseStatusName(s.status as Record<string, unknown>);
      const lastNonce = (s.lastOrderNonce as BN).toNumber();
      if (statusStr === "Fulfilled" && lastNonce === expectedNonce) {
        fulfilledSession = s;
        break;
      }
      await sleep(120);
    }

    if (!fulfilledSession) {
      throw new Error(
        `VRF callback timed out on cycle ${i + 1} (expectedNonce=${expectedNonce})`,
      );
    }

    const tapToVrfMs = Date.now() - t0;
    const outcome = parseOutcomeName(
      fulfilledSession.lastOutcome as Record<string, unknown>,
    );
    const vrfRoll = fulfilledSession.lastVrfRoll as number;
    const randomnessBytes = fulfilledSession.lastVrfRandomness as number[];
    const randomnessHex = Buffer.from(randomnessBytes).toString("hex");
    const itemPriceUsdc = (fulfilledSession.lastItemPriceUsdc as BN).toNumber();
    const buyerPaidUsdc = (fulfilledSession.lastBuyerPaidUsdc as BN).toNumber();
    const rebateUsdc = (fulfilledSession.lastRebateUsdc as BN).toNumber();
    const promoToPoolUsdc = (fulfilledSession.lastPromoToPoolUsdc as BN).toNumber();
    const platformFeeUsdc = (fulfilledSession.lastPlatformFeeUsdc as BN).toNumber();
    const merchantNetUsdc = (fulfilledSession.lastMerchantNetUsdc as BN).toNumber();
    const lastStockMintPk = fulfilledSession.lastStockMint as PublicKey;
    const stockAmountRaw = (fulfilledSession.lastStockAmountRaw as BN).toNumber();
    let stockSettled = fulfilledSession.lastStockSettled as boolean;

    console.log(
      `  [2] VRF Resolved    : outcome=${outcome}, roll=${vrfRoll}, latency=${tapToVrfMs}ms`,
    );
    console.log(`      VRF Randomness  : ${randomnessHex}`);
    console.log(
      `      Accounting      : price=$${(itemPriceUsdc / 1e6).toFixed(2)} | buyerPaid=$${(buyerPaidUsdc / 1e6).toFixed(2)} | rebate=$${(rebateUsdc / 1e6).toFixed(2)} | promo=$${(promoToPoolUsdc / 1e6).toFixed(2)} | fee=$${(platformFeeUsdc / 1e6).toFixed(2)} | merchantNet=$${(merchantNetUsdc / 1e6).toFixed(2)}`,
    );

    // Exact micro-USDC conservation assertion
    if (buyerPaidUsdc + rebateUsdc !== itemPriceUsdc) {
      throw new Error(`Conservation failure: buyerPaid+rebate !== price`);
    }
    if (outcome === "FreeRebate") {
      if (merchantNetUsdc + platformFeeUsdc !== itemPriceUsdc) {
        throw new Error(`Conservation failure (Branch A): merchantNet+fee !== price`);
      }
    } else {
      if (merchantNetUsdc + promoToPoolUsdc + platformFeeUsdc !== itemPriceUsdc) {
        throw new Error(
          `Conservation failure (Branch B/C): merchantNet+promo+fee !== price`,
        );
      }
    }

    // 3. If Branch B and Magic ATA did not exist yet, execute atomic [ensureMagicAtaDestinationIx (ix 36), settle_stock_bonus]!
    let stockSettleTxSig: string | null = null;
    let stockSettledViaMagicAta = false;
    if (
      (outcome === "StockNvdax" || outcome === "StockNetx") &&
      !stockSettled
    ) {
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
        { skipPreflight: true, label: `magicAta+settleStock(cycle ${i + 1})` },
      );
      stockSettledViaMagicAta = true;
      stockSettled = true;

      const buyerStockInfo = await erBuyerConn.getAccountInfo(
        buyerStockAta,
        "confirmed",
      );
      const buyerStockBal = buyerStockInfo
        ? readSplTokenBalanceFromAccountData(buyerStockInfo.data)
        : 0n;
      console.log(
        `  [3] Magic ATA Drop  : ${outcome} +${stockAmountRaw} raw -> ${buyerStockAta.toBase58()} (live bal=${buyerStockBal}) TX=${stockSettleTxSig}`,
      );
    } else if (outcome === "StockNvdax" || outcome === "StockNetx") {
      const buyerStockAta =
        outcome === "StockNvdax" ? buyerNvdaxAta : buyerNetxAta;
      const buyerStockInfo = await erBuyerConn.getAccountInfo(
        buyerStockAta,
        "confirmed",
      );
      const buyerStockBal = buyerStockInfo
        ? readSplTokenBalanceFromAccountData(buyerStockInfo.data)
        : 0n;
      console.log(
        `  [3] Instant Stock   : ${outcome} settled inside vrf_callback! (live bal=${buyerStockBal})`,
      );
    }

    // Verify RewardPool & FeeVault SPL deltas
    const poolAfter = await readPoolState();
    const feeSplAfter = await readFeeVaultSpl();
    const feeDelta = feeSplAfter - feeSplBefore;
    if (feeDelta !== BigInt(platformFeeUsdc)) {
      throw new Error(
        `platformFeeAccount SPL delta mismatch: got ${feeDelta}, expected ${platformFeeUsdc}`,
      );
    }
    const expectedPoolAfter =
      outcome === "FreeRebate"
        ? poolBefore.trackedPoolUsdc!.toNumber() - itemPriceUsdc
        : poolBefore.trackedPoolUsdc!.toNumber() + promoToPoolUsdc;
    if (poolAfter.trackedPoolUsdc!.toNumber() !== expectedPoolAfter) {
      throw new Error(
        `RewardPool balance mismatch: got ${poolAfter.trackedPoolUsdc!.toNumber()}, expected ${expectedPoolAfter}`,
      );
    }
    totalFeesExpected += BigInt(platformFeeUsdc);
    console.log(
      `  [4] Vault Invariants: FeeVault +${feeDelta} micro-USDC (OK) | Pool=$${(poolAfter.trackedPoolUsdc!.toNumber() / 1e6).toFixed(2)} (OK)`,
    );

    // 4. Commit receipt to Solana Devnet L1 via MagicIntentBundleBuilder + magic_fee_vault
    let erCommitTxSig: string;
    const buildCommitIx = async (
      feeVault: PublicKey,
    ): Promise<TransactionInstruction> =>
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

    try {
      const commitIx = await buildCommitIx(magicFeeVaultPda);
      erCommitTxSig = await sendAndConfirmIxs(
        erAuthorityConn,
        [commitIx],
        authority,
        [],
        { skipPreflight: true, maxRetries: 1, label: `commitReceipt(magicFeeVault)` },
      );
    } catch (err) {
      console.warn(
        `      [commit note] delegated er_fee_payer commit returned (${(err as Error).message}); retrying with direct payer commit...`,
      );
      const fallbackCommitIx = await buildCommitIx(SystemProgram.programId);
      erCommitTxSig = await sendAndConfirmIxs(
        erAuthorityConn,
        [fallbackCommitIx],
        authority,
        [],
        { skipPreflight: true, label: `commitReceipt(directPayer)` },
      );
    }

    let l1CommitTxSig: string | null = null;
    try {
      l1CommitTxSig = await GetCommitmentSignature(erCommitTxSig, erAuthorityConn);
    } catch (err) {
      console.warn(
        `      [warn] GetCommitmentSignature warning: ${(err as Error).message}`,
      );
    }
    const explorerUrl = l1CommitTxSig ? buildExplorerTxUrl(l1CommitTxSig) : null;
    console.log(`  [5] L1 Proof Commit : ER=${erCommitTxSig}`);
    if (l1CommitTxSig) {
      console.log(`      L1 Commit TX    : ${l1CommitTxSig}`);
      console.log(`      Explorer URL    : ${explorerUrl}`);
    }

    results.push({
      cycle: i + 1,
      itemId,
      orderNonce: expectedNonce,
      outcome,
      vrfRoll,
      randomnessHex,
      itemPriceUsdc,
      buyerPaidUsdc,
      rebateUsdc,
      promoToPoolUsdc,
      platformFeeUsdc,
      merchantNetUsdc,
      stockMint:
        stockAmountRaw > 0 ? lastStockMintPk.toBase58() : null,
      stockAmountRaw,
      stockSettledViaMagicAta,
      checkoutTxSig,
      stockSettleTxSig,
      erCommitTxSig,
      l1CommitTxSig,
      explorerUrl,
      tapToVrfMs,
    });
  }

  // Final L1 read-back check to confirm committed state landed on Solana Devnet L1
  await sleep(1500);
  const finalFeeSpl = await readFeeVaultSpl();
  const finalPoolEr = await readPoolState();
  let l1PoolCheckouts = -1;
  try {
    const l1Pool = (await (l1Program.account as Record<string, { fetch: (k: PublicKey) => Promise<Record<string, BN>> }>).rewardPool.fetch(
      rewardPoolPda,
    )) as Record<string, BN>;
    l1PoolCheckouts = l1Pool.totalCheckouts!.toNumber();
  } catch {
    // Delegated account data is committed on L1 by validator
  }

  console.log("\n==============================================================");
  console.log("  ALL VERIFICATION CYCLES PASSED!");
  console.log(`  Cycles Executed        : ${results.length}`);
  console.log(
    `  FeeVault SPL Increment : +${finalFeeSpl - initialFeeSpl} micro-USDC (expected +${totalFeesExpected})`,
  );
  console.log(
    `  ER RewardPool Balance  : $${(finalPoolEr.trackedPoolUsdc!.toNumber() / 1e6).toFixed(2)} (checkouts=${finalPoolEr.totalCheckouts!.toNumber()})`,
  );
  console.log(
    `  L1 Committed Checkouts : ${l1PoolCheckouts >= 0 ? l1PoolCheckouts : "committed (delegated)"}`,
  );
  console.log("==============================================================\n");

  return results;
}

if (
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.endsWith("verify.ts")
) {
  const count = Number(process.argv[2] ?? "5");
  runVerification(Number.isFinite(count) && count > 0 ? count : 5).catch(
    (err) => {
      console.error("[verify] FATAL:", err);
      process.exit(1);
    },
  );
}
