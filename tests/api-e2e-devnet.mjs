#!/usr/bin/env node
/**
 * Live End-to-End HTTP Integration Test against Solana Devnet + MagicBlock Intel TDX PER.
 * Usage:
 *   BASE_URL=http://127.0.0.1:3099 node tests/api-e2e-devnet.mjs
 */
import crypto from "node:crypto";

const BASE_URL = (process.env.BASE_URL || "http://127.0.0.1:3099").replace(/\/+$/, "");
const EXPECTED_PROGRAM_ID = "HgVKBsXiVjnfpFVcGrsEtq2diaGweK8ptg6vVTLzPYKd";

function assert(cond, msg) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

class CookieJar {
  constructor() {
    this.cookies = new Map();
  }

  capture(res) {
    const raw =
      typeof res.headers.getSetCookie === "function"
        ? res.headers.getSetCookie()
        : res.headers.get("set-cookie")
          ? [res.headers.get("set-cookie")]
          : [];
    for (const header of raw) {
      if (!header) continue;
      const first = header.split(";")[0];
      const eq = first.indexOf("=");
      if (eq > 0) {
        const k = first.slice(0, eq).trim();
        const v = first.slice(eq + 1).trim();
        this.cookies.set(k, v);
      }
    }
    return raw;
  }

  header() {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");
  }
}

async function httpJson(jar, path, opts = {}) {
  const start = performance.now();
  const headers = {
    Accept: "application/json",
    ...(opts.body ? { "Content-Type": "application/json" } : {}),
    ...(jar.header() ? { Cookie: jar.header() } : {}),
    ...(opts.headers || {}),
  };
  const res = await fetch(`${BASE_URL}${path}`, {
    method: opts.method || "GET",
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const setCookies = jar.capture(res);
  const text = await res.text();
  const httpMs = Math.round(performance.now() - start);
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Non-JSON response from ${path} (HTTP ${res.status}): ${text.slice(0, 300)}`);
  }
  return { status: res.status, json, setCookies, httpMs };
}

async function pollReceiptCommit(jar, receiptId, maxWaitMs = 25_000) {
  const start = performance.now();
  const deadline = Date.now() + maxWaitMs;
  let last = null;
  while (Date.now() < deadline) {
    const { status, json } = await httpJson(jar, `/api/receipt/${encodeURIComponent(receiptId)}`);
    assert(status === 200 && json.ok === true, `GET /api/receipt/${receiptId} failed: ${JSON.stringify(json)}`);
    last = json.data.receipt;
    if (last.proof.explorerStatus !== "committing") {
      return { receipt: last, pollMs: Math.round(performance.now() - start) };
    }
    await sleep(500);
  }
  return { receipt: last, pollMs: Math.round(performance.now() - start) };
}

async function main() {
  const jar = new CookieJar();
  console.log("====================================================================");
  console.log(`  TapMaybe Live HTTP E2E Integration Verification (${BASE_URL})`);
  console.log("====================================================================");

  // ------------------------------------------------------------------
  // 1. GET /api/health
  // ------------------------------------------------------------------
  console.log("\n[1/5] GET /api/health");
  const healthRes = await httpJson(jar, "/api/health");
  assert(healthRes.status === 200 && healthRes.json.ok === true, `health failed: ${JSON.stringify(healthRes.json)}`);
  const health = healthRes.json.data;
  console.log(
    `  status=${health.status} | activeRail=${health.activeRail} | tdxVerified=${health.rails.tee_per.teeAttestationVerified} | teeRpcMs=${health.rails.tee_per.rpcLatencyMs}ms | httpMs=${healthRes.httpMs}ms`,
  );
  console.log(
    `  vaults: relayerSol=${health.vaultSolvent.relayerSol} | pool=$${(health.vaultSolvent.rewardPoolUsdcMicro / 1e6).toFixed(2)} | faucet=$${(health.vaultSolvent.faucetUsdcMicro / 1e6).toFixed(2)} | NVDAx=${health.vaultSolvent.nvdaxVaultRaw} | NETx=${health.vaultSolvent.netxVaultRaw}`,
  );
  assert(health.activeRail === "tee_per", `Expected activeRail=tee_per, got ${health.activeRail}`);
  assert(health.rails.tee_per.healthy === true, "Expected rails.tee_per.healthy=true");
  assert(health.rails.tee_per.teeAttestationVerified === true, "Expected tdxVerified=true");
  assert(health.vaultSolvent.relayerSol > 0.05, "Expected relayerSol > 0.05");
  assert(health.vaultSolvent.rewardPoolUsdcMicro >= 5_000_000, "Expected solvent RewardPool");
  assert(health.vaultSolvent.faucetUsdcMicro >= 25_000_000, "Expected solvent Faucet");
  assert(health.vaultSolvent.nvdaxVaultRaw > 0 && health.vaultSolvent.netxVaultRaw > 0, "Expected funded stock vaults");
  assert(health.proofOfWork.programId === EXPECTED_PROGRAM_ID, "Program ID mismatch");

  // ------------------------------------------------------------------
  // 2. GET /api/state (Cookie issuance + Demo Card hydration)
  // ------------------------------------------------------------------
  console.log("\n[2/5] GET /api/state");
  const stateRes = await httpJson(jar, "/api/state");
  assert(stateRes.status === 200 && stateRes.json.ok === true, `state failed: ${JSON.stringify(stateRes.json)}`);
  const hasCookie = stateRes.setCookies.some((c) => c.startsWith("tapmaybe_sid="));
  assert(hasCookie, `Expected Set-Cookie tapmaybe_sid=..., got: ${JSON.stringify(stateRes.setCookies)}`);
  let state = stateRes.json.data;
  console.log(
    `  session=${state.session.sessionId} | mode=${state.session.mode} | card=${state.session.walletAddress} | usdc=$${(state.balances.usdcMicro / 1e6).toFixed(2)} | pool=$${(state.pool.balanceUsdcMicro / 1e6).toFixed(2)} | httpMs=${stateRes.httpMs}ms`,
  );
  assert(state.session.mode === "demo", "Expected session.mode=demo");
  assert(state.session.isShieldedReady === true, "Expected isShieldedReady=true");
  assert(state.session.needsWalletActivation === false, "Expected needsWalletActivation=false");
  assert(state.menu.length === 3, "Expected 3 menu items");
  assert(
    state.menu.map((m) => m.slug).join(",") === "iced-latte,matcha,croissant",
    "Unexpected menu slugs",
  );
  assert(state.proofOfWork.programId === EXPECTED_PROGRAM_ID, "State proofOfWork programId mismatch");
  assert(state.proofOfWork.platformFeeAccount.length >= 32, "Missing platformFeeAccount");
  assert(state.proofOfWork.mints.usdc && state.proofOfWork.mints.nvdax && state.proofOfWork.mints.netx, "Missing mints");

  // Ensure card starts cleanly at $25.00 tUSDC (in case demo card #0 was used by earlier verify.ts)
  if (state.balances.usdcMicro !== 25_000_000) {
    console.log(
      `  [note] Assigned card currently at $${(state.balances.usdcMicro / 1e6).toFixed(2)} (prior verify run); calling reset_demo to normalize to $25.00...`,
    );
    const normRes = await httpJson(jar, "/api/session", {
      method: "POST",
      body: { action: "reset_demo" },
    });
    assert(normRes.status === 200 && normRes.json.ok === true, `reset_demo normalize failed: ${JSON.stringify(normRes.json)}`);
    state = normRes.json.data;
  }
  assert(state.balances.usdcMicro === 25_000_000, `Expected $25.00 tUSDC, got ${state.balances.usdcMicro}`);

  // ------------------------------------------------------------------
  // 3. POST /api/checkout across iced-latte, matcha, croissant
  //    Witness ALL 3 outcome families: free_rebate, stock_bonus, normal_paid
  // ------------------------------------------------------------------
  console.log("\n[3/5] POST /api/checkout (real Intel TDX PER + Free Ephemeral VRF + Magic ATA)");
  const slugs = ["iced-latte", "matcha", "croissant"];
  const seen = { free_rebate: 0, stock_bonus: 0, stock_nvdax: 0, stock_netx: 0, normal_paid: 0 };
  const checkoutLog = [];

  let prevUsdc = state.balances.usdcMicro;
  let prevNvdax = state.balances.holdings.nvdax.amountRaw;
  let prevNetx = state.balances.holdings.netx.amountRaw;
  let prevPool = state.pool.balanceUsdcMicro;
  let prevFees = state.pool.stats.totalFeesCollectedUsdcMicro;
  let lastIdemKey = null;
  let lastReceiptId = null;

  const MAX_TAPS = 18;
  const MIN_TAPS = 5;

  for (let i = 0; i < MAX_TAPS; i++) {
    const haveAll =
      seen.free_rebate > 0 && seen.stock_bonus > 0 && seen.normal_paid > 0;
    if (i >= MIN_TAPS && haveAll) {
      break;
    }

    // Ensure enough balance for matcha ($6)
    if (prevUsdc < 6_000_000) {
      const refill = await httpJson(jar, "/api/topup", {
        method: "POST",
        body: { walletAddress: null },
      });
      assert(refill.status === 200 && refill.json.ok === true, `mid-run topup failed: ${JSON.stringify(refill.json)}`);
      prevUsdc = refill.json.data.newBalanceUsdcMicro;
      console.log(`  [mid-run topup] +$25.00 -> $${(prevUsdc / 1e6).toFixed(2)}`);
    }

    const itemSlug = slugs[i % slugs.length];
    const idempotencyKey = `e2e_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
    const res = await httpJson(jar, "/api/checkout", {
      method: "POST",
      body: { itemSlug, idempotencyKey },
    });
    assert(
      res.status === 200 && res.json.ok === true,
      `checkout #${i + 1} (${itemSlug}) failed HTTP ${res.status}: ${JSON.stringify(res.json)}`,
    );

    const { receipt, balances, pool } = res.json.data;
    const acc = receipt.accounting;
    const tel = receipt.telemetry;

    assert(tel.executionRail === "tee_per", `Expected tee_per, got ${tel.executionRail}`);
    assert(tel.isShieldedTee === true, "Expected isShieldedTee=true");
    assert(acc.buyerPaidUsdcMicro + acc.rebateUsdcMicro === acc.itemPriceUsdcMicro, "Buyer+rebate != price");

    const usdcDelta = balances.usdcMicro - prevUsdc;
    const poolDelta = pool.balanceUsdcMicro - prevPool;
    const feeDelta = pool.stats.totalFeesCollectedUsdcMicro - prevFees;
    const nvdaxDelta = balances.holdings.nvdax.amountRaw - prevNvdax;
    const netxDelta = balances.holdings.netx.amountRaw - prevNetx;

    assert(feeDelta === acc.platformFeeUsdcMicro, `Fee delta mismatch: got ${feeDelta}, expected ${acc.platformFeeUsdcMicro}`);
    assert(poolDelta === acc.poolDeltaUsdcMicro, `Pool delta mismatch: got ${poolDelta}, expected ${acc.poolDeltaUsdcMicro}`);

    if (receipt.outcome === "free_rebate") {
      seen.free_rebate += 1;
      assert(acc.buyerPaidUsdcMicro === 0, "free_rebate must charge $0");
      assert(usdcDelta === 0, `free_rebate must leave buyer balance untouched, delta=${usdcDelta}`);
      assert(poolDelta === -acc.itemPriceUsdcMicro, "free_rebate pool delta mismatch");
    } else if (receipt.outcome === "stock_nvdax" || receipt.outcome === "stock_netx") {
      seen.stock_bonus += 1;
      seen[receipt.outcome] += 1;
      assert(acc.buyerPaidUsdcMicro === acc.itemPriceUsdcMicro, "stock_bonus must charge full item price");
      assert(usdcDelta === -acc.itemPriceUsdcMicro, `stock_bonus buyer debit mismatch: ${usdcDelta}`);
      assert(receipt.stockReward !== null, "Missing stockReward on stock outcome");
      assert(receipt.stockReward.viaMagicAta === true, "Expected viaMagicAta=true on ER");
      assert(Boolean(receipt.stockReward.magicAtaTxSignature), "Expected magicAtaTxSignature on every stock win");
      if (receipt.outcome === "stock_nvdax") {
        assert(
          nvdaxDelta === receipt.stockReward.amountRaw,
          `NVDAx balance delta mismatch: got ${nvdaxDelta}, expected ${receipt.stockReward.amountRaw}`,
        );
      } else {
        assert(
          netxDelta === receipt.stockReward.amountRaw,
          `NETx balance delta mismatch: got ${netxDelta}, expected ${receipt.stockReward.amountRaw}`,
        );
      }
    } else if (receipt.outcome === "normal_paid") {
      seen.normal_paid += 1;
      assert(acc.buyerPaidUsdcMicro === acc.itemPriceUsdcMicro, "normal_paid must charge full item price");
      assert(usdcDelta === -acc.itemPriceUsdcMicro, `normal_paid buyer debit mismatch: ${usdcDelta}`);
      assert(poolDelta === acc.promoToPoolUsdcMicro, "normal_paid pool delta mismatch");
    } else {
      throw new Error(`Unexpected outcome: ${receipt.outcome}`);
    }

    console.log(
      `  Tap #${i + 1} [${itemSlug}] -> outcome=${receipt.outcome} (roll=${receipt.vrf.roll}) | httpMs=${res.httpMs}ms | srvTotal=${tel.totalLatencyMs}ms (tx=${tel.checkoutTxMs}ms, vrf=${tel.vrfFulfillMs}ms, stock=${tel.stockSettleMs}ms, sync=${tel.stateSyncMs}ms) | buyerUsdc=$${(balances.usdcMicro / 1e6).toFixed(2)} | pool=$${(pool.balanceUsdcMicro / 1e6).toFixed(2)}${receipt.stockReward ? ` | +${receipt.stockReward.amountRaw} ${receipt.stockReward.symbol} (createdNow=${receipt.stockReward.magicAtaCreatedNow})` : ""}`,
    );

    checkoutLog.push({
      tap: i + 1,
      itemSlug,
      receiptId: receipt.id,
      receiptNumber: receipt.receiptNumber,
      outcome: receipt.outcome,
      vrfRoll: receipt.vrf.roll,
      httpMs: res.httpMs,
      telemetry: tel,
      erCheckoutTxSignature: receipt.proof.erCheckoutTxSignature,
      magicAtaTxSignature: receipt.stockReward?.magicAtaTxSignature ?? null,
    });

    prevUsdc = balances.usdcMicro;
    prevNvdax = balances.holdings.nvdax.amountRaw;
    prevNetx = balances.holdings.netx.amountRaw;
    prevPool = pool.balanceUsdcMicro;
    prevFees = pool.stats.totalFeesCollectedUsdcMicro;
    lastIdemKey = idempotencyKey;
    lastReceiptId = receipt.id;
  }

  // Test idempotency replay
  console.log("\n  Testing idempotency replay...");
  const replay = await httpJson(jar, "/api/checkout", {
    method: "POST",
    body: { itemSlug: slugs[(checkoutLog.length - 1) % slugs.length], idempotencyKey: lastIdemKey },
  });
  assert(replay.status === 200 && replay.json.ok === true, "Idempotency replay failed");
  assert(replay.json.data.receipt.id === lastReceiptId, "Idempotency replay did not return cached receipt");
  console.log(`  Idempotency OK (returned cached ${lastReceiptId}, no double charge)`);

  // Verify L1 proof commit on recent receipts via GET /api/receipt/:id
  console.log("\n  Polling GET /api/receipt/:id for Solana Devnet L1 commit signatures...");
  let committedCount = 0;
  const distinctL1Commits = new Set();
  for (const entry of checkoutLog) {
    const { receipt: polled, pollMs } = await pollReceiptCommit(jar, entry.receiptId, 20_000);
    entry.explorerStatus = polled.proof.explorerStatus;
    entry.l1CommitSignature = polled.proof.l1CommitSignature;
    entry.explorerUrl = polled.proof.explorerUrl;
    if (polled.proof.explorerStatus === "committed") {
      committedCount += 1;
      if (polled.proof.l1CommitSignature) {
        distinctL1Commits.add(polled.proof.l1CommitSignature);
      }
      assert(
        polled.proof.explorerUrl.startsWith("https://explorer.solana.com/tx/") &&
          polled.proof.explorerUrl.endsWith("?cluster=devnet"),
        `Unexpected Explorer TX URL: ${polled.proof.explorerUrl}`,
      );
    }
    console.log(
      `    ${entry.receiptNumber} (${entry.outcome}) -> status=${polled.proof.explorerStatus} (${pollMs}ms) | ${polled.proof.explorerUrl}`,
    );
  }
  assert(committedCount === checkoutLog.length, `Expected all ${checkoutLog.length} receipts committed to L1, got ${committedCount}`);
  assert(distinctL1Commits.size === checkoutLog.length, `Expected ${checkoutLog.length} distinct L1 commit signatures, got ${distinctL1Commits.size}`);

  // Independently verify one of the L1 commit signatures directly against Solana Devnet RPC
  const sampleCommitSig = checkoutLog[checkoutLog.length - 1].l1CommitSignature;
  const rpcRes = await fetch("https://rpc.magicblock.app/devnet", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "getSignatureStatuses",
      params: [[sampleCommitSig], { searchTransactionHistory: true }],
    }),
  }).then((r) => r.json());
  const sigStatus = rpcRes?.result?.value?.[0];
  console.log(
    `  Devnet L1 RPC check (${sampleCommitSig.slice(0, 12)}...): confirmationStatus=${sigStatus?.confirmationStatus ?? "null"}, err=${JSON.stringify(sigStatus?.err ?? null)}`,
  );
  assert(sigStatus && sigStatus.err === null, `L1 commit signature not confirmed cleanly on Solana Devnet: ${JSON.stringify(sigStatus)}`);

  // ------------------------------------------------------------------
  // 4. POST /api/topup
  // ------------------------------------------------------------------
  console.log("\n[4/5] POST /api/topup");
  const topupRes = await httpJson(jar, "/api/topup", {
    method: "POST",
    body: { walletAddress: null },
  });
  assert(topupRes.status === 200 && topupRes.json.ok === true, `topup failed: ${JSON.stringify(topupRes.json)}`);
  const topup = topupRes.json.data;
  console.log(
    `  credited=+$${(topup.creditedUsdcMicro / 1e6).toFixed(2)} | newBal=$${(topup.newBalanceUsdcMicro / 1e6).toFixed(2)} | rail=${topup.executionRail} | latency=${topup.latencyMs}ms (http=${topupRes.httpMs}ms) | tx=${topup.txSignature}`,
  );
  assert(topup.creditedUsdcMicro === 25_000_000, `Expected +$25.00 topup, got ${topup.creditedUsdcMicro}`);
  assert(topup.newBalanceUsdcMicro === prevUsdc + 25_000_000, "Topup newBalance mismatch");
  assert(topup.executionRail === "tee_per", `Expected topup on tee_per, got ${topup.executionRail}`);

  // Confirm live state reflects topup on ER
  const afterTopupState = await httpJson(jar, "/api/state");
  assert(
    afterTopupState.json.data.balances.usdcMicro === topup.newBalanceUsdcMicro,
    `GET /api/state after topup mismatch: ${afterTopupState.json.data.balances.usdcMicro} !== ${topup.newBalanceUsdcMicro}`,
  );

  // ------------------------------------------------------------------
  // 5. POST /api/session { action: "reset_demo" }
  // ------------------------------------------------------------------
  console.log("\n[5/5] POST /api/session { action: 'reset_demo' }");
  const resetRes = await httpJson(jar, "/api/session", {
    method: "POST",
    body: { action: "reset_demo" },
  });
  assert(resetRes.status === 200 && resetRes.json.ok === true, `reset_demo failed: ${JSON.stringify(resetRes.json)}`);
  const resetData = resetRes.json.data;
  console.log(
    `  reset_demo balance=$${(resetData.balances.usdcMicro / 1e6).toFixed(2)} tUSDC (httpMs=${resetRes.httpMs}ms)`,
  );
  assert(resetData.balances.usdcMicro === 25_000_000, `Expected $25.00 after reset_demo, got ${resetData.balances.usdcMicro}`);

  const finalState = await httpJson(jar, "/api/state");
  assert(finalState.json.data.balances.usdcMicro === 25_000_000, "Final state after reset_demo not $25.00");

  // Summary
  const httpLatencies = checkoutLog.map((c) => c.httpMs);
  const srvLatencies = checkoutLog.map((c) => c.telemetry.totalLatencyMs);
  const minHttp = Math.min(...httpLatencies);
  const maxHttp = Math.max(...httpLatencies);
  const avgHttp = Math.round(httpLatencies.reduce((a, b) => a + b, 0) / httpLatencies.length);
  const avgSrv = Math.round(srvLatencies.reduce((a, b) => a + b, 0) / srvLatencies.length);

  console.log("\n====================================================================");
  console.log("  LIVE HTTP E2E VERIFICATION SUMMARY");
  console.log(`  Checkouts Executed : ${checkoutLog.length}`);
  console.log(
    `  Outcomes Observed  : free_rebate=${seen.free_rebate}, stock_nvdax=${seen.stock_nvdax}, stock_netx=${seen.stock_netx}, normal_paid=${seen.normal_paid}`,
  );
  console.log(
    `  HTTP Latency (ms)  : min=${minHttp}ms | avg=${avgHttp}ms | max=${maxHttp}ms (server avg=${avgSrv}ms)`,
  );
  console.log(`  L1 Proof Commits   : ${committedCount}/${checkoutLog.length} committed`);
  console.log("====================================================================");

  assert(
    seen.free_rebate > 0 && seen.stock_bonus > 0 && seen.normal_paid > 0,
    `Did not observe all 3 outcome families within ${MAX_TAPS} taps: ${JSON.stringify(seen)}`,
  );
}

main().catch((err) => {
  console.error("\n[E2E FATAL]", err);
  process.exit(1);
});
