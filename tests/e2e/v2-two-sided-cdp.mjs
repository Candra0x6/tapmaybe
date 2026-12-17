#!/usr/bin/env node
/**
 * TapMaybe v2 — Two-Sided Live Production E2E & Visual QA (Headless Brave CDP)
 *
 * Strictly isolated:
 * - Creates its own incognito BrowserContext (`disposeOnDetach: true`)
 * - Opens ONLY two isolated targets (Tab 1: Merchant POS 1440x900, Tab 2: Mobile /pay/[orderId] 390x844)
 * - NEVER touches, focuses, navigates, or closes any existing user tabs
 * - Closes ONLY its own targets and BrowserContext in `finally`
 *
 * Usage:
 *   BASE_URL=http://127.0.0.1:3097 CDP_HTTP=http://127.0.0.1:9222 node tests/e2e/v2-two-sided-cdp.mjs
 */
import fs from "node:fs";
import path from "node:path";

const CDP_HTTP = (process.env.CDP_HTTP || "http://127.0.0.1:9222").replace(/\/+$/, "");
const BASE_URL = (process.env.BASE_URL || "http://127.0.0.1:3097").replace(/\/+$/, "");
const OUT_DIR = path.resolve(
  process.env.OUT_DIR || "docs/02-dev/qa-screenshots",
);

fs.mkdirSync(OUT_DIR, { recursive: true });

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseUsd(str) {
  const m = String(str || "").match(/\$([0-9]+(?:\.[0-9]+)?)/);
  return m ? Number(m[1]) : null;
}

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async connect() {
    await new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      ws.addEventListener("open", () => resolve());
      ws.addEventListener("error", (err) => reject(err));
      ws.addEventListener("message", (evt) => {
        const msg = JSON.parse(String(evt.data));
        if (msg.id) {
          const entry = this.pending.get(msg.id);
          if (entry) {
            this.pending.delete(msg.id);
            if (msg.error) {
              entry.reject(
                new Error(`CDP ${entry.method}: ${JSON.stringify(msg.error)}`),
              );
            } else {
              entry.resolve(msg.result);
            }
          }
          return;
        }
        if (msg.method) {
          const set = this.listeners.get(msg.method);
          if (set) {
            for (const fn of set) {
              fn(msg.params, msg.sessionId);
            }
          }
        }
      });
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) {
      this.listeners.set(method, new Set());
    }
    this.listeners.get(method).add(fn);
  }

  send(method, params = {}, sessionId = undefined) {
    const id = this.nextId++;
    const payload = sessionId
      ? { id, method, params, sessionId }
      : { id, method, params };
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method });
      this.ws.send(JSON.stringify(payload));
    });
  }

  close() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.close();
    }
  }
}

async function run() {
  const versionRes = await fetch(`${CDP_HTTP}/json/version`);
  if (!versionRes.ok) {
    throw new Error(
      `Brave CDP unreachable at ${CDP_HTTP}/json/version (${versionRes.status})`,
    );
  }
  const versionInfo = await versionRes.json();
  const cdp = new CdpClient(versionInfo.webSocketDebuggerUrl);
  await cdp.connect();

  let browserContextId = null;
  const createdTargets = [];
  const sessionLabels = new Map();

  const consoleErrors = [];
  const consoleWarnings = [];
  const pageExceptions = [];
  const networkFailures = [];

  const report = {
    baseUrl: BASE_URL,
    cdpHttp: CDP_HTTP,
    startedAtIso: new Date().toISOString(),
    tab1MerchantInitial: null,
    orderCreated: null,
    tab2MobileIdle: null,
    tab2MobilePaid: null,
    tab1MerchantPaid: null,
    syncLatencyMs: null,
    economicsToggle: {
      realCafeTx: null,
      restoreDemoTx: null,
      finalBadge: null,
    },
    customerWithdraw: null,
    screenshots: [],
    consoleErrors,
    consoleWarnings,
    pageExceptions,
    networkFailures,
    passed: false,
  };

  async function evalJs(sessionId, expression) {
    const res = await cdp.send(
      "Runtime.evaluate",
      {
        expression: `(async () => { ${expression} })()`,
        awaitPromise: true,
        returnByValue: true,
      },
      sessionId,
    );
    if (res.exceptionDetails) {
      throw new Error(
        `Runtime.evaluate exception (${sessionLabels.get(sessionId) || sessionId}): ${JSON.stringify(res.exceptionDetails)}`,
      );
    }
    return res.result?.value;
  }

  async function waitFor(sessionId, predicateJs, timeoutMs = 25000, pollMs = 200) {
    const deadline = Date.now() + timeoutMs;
    let lastVal = null;
    while (Date.now() < deadline) {
      lastVal = await evalJs(sessionId, predicateJs);
      if (lastVal) return lastVal;
      await sleep(pollMs);
    }
    throw new Error(
      `Timed out after ${timeoutMs}ms on ${sessionLabels.get(sessionId) || sessionId} (last=${JSON.stringify(lastVal)})`,
    );
  }

  async function setViewport(
    sessionId,
    width,
    height,
    mobile = false,
    deviceScaleFactor = 1,
  ) {
    await cdp.send(
      "Emulation.setDeviceMetricsOverride",
      {
        width,
        height,
        deviceScaleFactor,
        mobile,
        screenWidth: width,
        screenHeight: height,
      },
      sessionId,
    );
    await sleep(300);
  }

  async function snap(sessionId, filename, options = {}) {
    const params = {
      format: "png",
      fromSurface: true,
    };
    if (options.fullPage) {
      params.captureBeyondViewport = true;
    }
    const { data } = await cdp.send("Page.captureScreenshot", params, sessionId);
    const fullPath = path.join(OUT_DIR, filename);
    fs.writeFileSync(fullPath, Buffer.from(data, "base64"));
    report.screenshots.push(fullPath);
    console.log(`[snap] Saved ${fullPath}`);
    return fullPath;
  }

  async function createIsolatedTab(label, width, height, mobile = false, dpr = 1) {
    const target = await cdp.send("Target.createTarget", {
      url: "about:blank",
      browserContextId,
    });
    createdTargets.push(target.targetId);
    const attached = await cdp.send("Target.attachToTarget", {
      targetId: target.targetId,
      flatten: true,
    });
    const sid = attached.sessionId;
    sessionLabels.set(sid, label);

    await cdp.send("Page.enable", {}, sid);
    await cdp.send("Runtime.enable", {}, sid);
    await cdp.send("Network.enable", {}, sid);
    await cdp.send("Log.enable", {}, sid);
    await setViewport(sid, width, height, mobile, dpr);
    return { targetId: target.targetId, sessionId: sid };
  }

  // Listen to errors across BOTH isolated tabs
  cdp.on("Runtime.consoleAPICalled", (params, sid) => {
    const tab = sessionLabels.get(sid);
    if (!tab) return;
    const text = (params.args || [])
      .map((a) => a.value ?? a.description ?? a.type)
      .join(" ");
    if (params.type === "error") {
      consoleErrors.push({ tab, type: "console.error", text });
    } else if (
      params.type === "warning" &&
      /hydrat|mismatch|did not match/i.test(text)
    ) {
      consoleWarnings.push({ tab, type: "hydration.warning", text });
    }
  });

  cdp.on("Runtime.exceptionThrown", (params, sid) => {
    const tab = sessionLabels.get(sid);
    if (!tab) return;
    pageExceptions.push({
      tab,
      text: params.exceptionDetails?.text || "exception",
      description: params.exceptionDetails?.exception?.description || "",
    });
  });

  cdp.on("Log.entryAdded", (params, sid) => {
    const tab = sessionLabels.get(sid);
    if (!tab) return;
    if (params.entry?.level === "error") {
      consoleErrors.push({
        tab,
        type: `log.${params.entry.source}`,
        text: params.entry.text,
        url: params.entry.url,
      });
    }
  });

  cdp.on("Network.responseReceived", (params, sid) => {
    const tab = sessionLabels.get(sid);
    if (!tab) return;
    if (params.response?.status >= 400) {
      networkFailures.push({
        tab,
        url: params.response.url,
        status: params.response.status,
        statusText: params.response.statusText,
      });
    }
  });

  try {
    // One isolated incognito context for our two test tabs (shared session cookie between desktop & mobile check)
    const ctx = await cdp.send("Target.createBrowserContext", {
      disposeOnDetach: true,
    });
    browserContextId = ctx.browserContextId;

    // =========================================================================
    // STEP B: Tab 1 (Desktop 1440x900) — Load / -> verify TopNav -> Merchant POS
    // =========================================================================
    const tab1 = await createIsolatedTab("merchant-desktop", 1440, 900, false, 1);
    const s1 = tab1.sessionId;

    console.log(`[tab1] Navigating to ${BASE_URL}/ ...`);
    await cdp.send("Page.navigate", { url: `${BASE_URL}/` }, s1);

    await waitFor(
      s1,
      `
      await document.fonts.ready;
      const tabs = Array.from(document.querySelectorAll('nav[aria-label="TapMaybe POS Navigation"] [role="tab"]'));
      const texts = tabs.map(t => t.innerText.trim());
      return texts.some(t => t.includes('Customer Pay')) && texts.some(t => t.includes('Merchant POS'));
      `,
      25000,
    );

    // Wait for initial Customer Pay state hydration so session cookie is set before switching
    await waitFor(
      s1,
      `return document.body.innerText.includes('Shielded Checkout Ready') || document.body.innerText.includes('JUDGE DEMO CARD');`,
      20000,
    );

    // Click Merchant POS tab
    await evalJs(
      s1,
      `
      const tab = Array.from(document.querySelectorAll('nav[aria-label="TapMaybe POS Navigation"] [role="tab"]'))
        .find(t => t.innerText.includes('Merchant POS'));
      if (!tab) throw new Error('Merchant POS tab not found');
      tab.click();
      `,
    );

    // Wait for Merchant POS dashboard hydration
    await waitFor(
      s1,
      `
      const rev = document.querySelector('section[aria-label="Merchant Revenue Vault"]');
      const pool = document.querySelector('section[aria-label="Reward Pool and On-Chain Economics"]');
      return Boolean(rev && pool && rev.innerText.includes('tUSDC') && pool.innerText.includes('tUSDC'));
      `,
      25000,
    );
    await sleep(500);

    const merchantInitial = await evalJs(
      s1,
      `
      const doc = document.documentElement;
      const revText = document.querySelector('section[aria-label="Merchant Revenue Vault"]')?.innerText || '';
      const poolText = document.querySelector('section[aria-label="Reward Pool and On-Chain Economics"]')?.innerText || '';
      const blurEls = Array.from(document.querySelectorAll('*')).filter(el => {
        const cs = getComputedStyle(el);
        return cs.backdropFilter && cs.backdropFilter !== 'none';
      }).length;
      const revenueMatch = revText.match(/\\$([0-9,]+\\.[0-9]{2})\\s*tUSDC/);
      const poolMatch = poolText.match(/\\$([0-9,]+\\.[0-9]{2})\\s*tUSDC/);
      const ordersMatch = revText.match(/([0-9]+)\\s+settled orders/);
      return {
        innerWidth: window.innerWidth,
        scrollWidth: doc.scrollWidth,
        scrollHeight: doc.scrollHeight,
        overflowX: doc.scrollWidth > window.innerWidth,
        blurEls,
        revenueStr: revenueMatch ? revenueMatch[0] : null,
        revenueNum: revenueMatch ? Number(revenueMatch[1].replace(/,/g, '')) : null,
        settledOrders: ordersMatch ? Number(ordersMatch[1]) : null,
        poolStr: poolMatch ? poolMatch[0] : null,
        poolNum: poolMatch ? Number(poolMatch[1].replace(/,/g, '')) : null,
        hasIdleQuickBill: Boolean(Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('$7.50') && b.innerText.includes('Custom Coffee'))),
      };
      `,
    );
    report.tab1MerchantInitial = merchantInitial;
    console.log(`[tab1] Merchant initial:`, JSON.stringify(merchantInitial));

    if (merchantInitial.overflowX) {
      throw new Error(
        `Merchant POS horizontal overflow: scrollWidth=${merchantInitial.scrollWidth} > ${merchantInitial.innerWidth}`,
      );
    }
    if (!merchantInitial.revenueNum || merchantInitial.revenueNum <= 0) {
      throw new Error(
        `Expected live Merchant Revenue > $0.00 on Intel TDX PER, got ${merchantInitial.revenueStr}`,
      );
    }
    if (!merchantInitial.poolNum || merchantInitial.poolNum < 400) {
      throw new Error(
        `Expected healthy live Reward Pool >= $400 on Intel TDX PER, got ${merchantInitial.poolStr}`,
      );
    }

    // Ensure Hackathon Demo (35% / 35% / 30%, 4%) is active and Reward Pool >= $515 before test checkout
    const preCheck = await evalJs(
      s1,
      `
      const econSection = document.querySelector('section[aria-label="Reward Pool and On-Chain Economics"]');
      const text = econSection?.innerText || '';
      const poolMatch = text.match(/\\$([0-9,]+\\.[0-9]{2})\\s*tUSDC/);
      return {
        isDemo: text.includes('35% / 35% / 30%'),
        poolNum: poolMatch ? Number(poolMatch[1].replace(/,/g, '')) : 0,
      };
      `,
    );
    if (!preCheck.isDemo) {
      console.log(`[tab1] Pre-check: restoring Hackathon Demo (35%/35%/30%, 4%) before checkout...`);
      await evalJs(
        s1,
        `
        const econSection = document.querySelector('section[aria-label="Reward Pool and On-Chain Economics"]');
        Array.from(econSection.querySelectorAll('button')).find(b => b.innerText.includes('Hackathon Demo'))?.click();
        Array.from(econSection.querySelectorAll('button')).find(b => b.innerText.trim() === '4%')?.click();
        `,
      );
      await sleep(200);
      await evalJs(
        s1,
        `
        const econSection = document.querySelector('section[aria-label="Reward Pool and On-Chain Economics"]');
        Array.from(econSection.querySelectorAll('button')).find(b => b.innerText.includes('Save On-Chain'))?.click();
        `,
      );
      await waitFor(
        s1,
        `
        const text = document.querySelector('section[aria-label="Reward Pool and On-Chain Economics"]')?.innerText || '';
        return text.includes('35% / 35% / 30%') && !text.includes('Updating Devnet L1');
        `,
        35000,
      );
    }
    if (preCheck.poolNum < 515) {
      console.log(`[tab1] Pre-check: Reward Pool is $${preCheck.poolNum.toFixed(2)} (<$515), clicking Deposit $50...`);
      await evalJs(
        s1,
        `
        const econSection = document.querySelector('section[aria-label="Reward Pool and On-Chain Economics"]');
        Array.from(econSection.querySelectorAll('button')).find(b => b.innerText.includes('Deposit $50'))?.click();
        `,
      );
      await waitFor(
        s1,
        `
        const text = document.querySelector('section[aria-label="Reward Pool and On-Chain Economics"]')?.innerText || '';
        const m = text.match(/\\$([0-9,]+\\.[0-9]{2})\\s*tUSDC/);
        return Boolean(m && Number(m[1].replace(/,/g, '')) >= ${preCheck.poolNum + 45});
        `,
        35000,
      );
      await sleep(300);
    }

    // Dismiss any leftover pending QR from a prior run so we generate a fresh $7.50 order
    await evalJs(
      s1,
      `
      const dismissBtn = Array.from(document.querySelectorAll('button')).find(
        b => b.innerText.includes('Dismiss QR')
      );
      if (dismissBtn) dismissBtn.click();
      `,
    );
    await sleep(250);

    // Create a fresh $7.50 live order
    const hasQuickBillNow = await evalJs(
      s1,
      `return Boolean(Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('$7.50') && b.innerText.includes('Custom Coffee')));`,
    );
    if (hasQuickBillNow) {
      console.log(`[tab1] Clicking 1-click $7.50 Custom Coffee quick-bill...`);
      await evalJs(
        s1,
        `
        const btn = Array.from(document.querySelectorAll('button')).find(
          b => b.innerText.includes('$7.50') && b.innerText.includes('Custom Coffee')
        );
        if (!btn) throw new Error('Quick bill $7.50 button missing');
        btn.click();
        `,
      );
    } else {
      console.log(`[tab1] Using Custom Keypad ($) to ring up fresh $7.50 order...`);
      await evalJs(
        s1,
        `
        const keypadTab = Array.from(document.querySelectorAll('[role="tab"]')).find(
          t => t.innerText.includes('Custom Keypad')
        );
        if (!keypadTab) throw new Error('Custom Keypad tab missing');
        keypadTab.click();
        `,
      );
      await sleep(250);
      await evalJs(
        s1,
        `
        const preset = Array.from(document.querySelectorAll('button')).find(
          b => b.innerText.trim() === '$7.50'
        );
        if (preset) preset.click();
        `,
      );
      await sleep(200);
      await evalJs(
        s1,
        `
        const chargeBtn = Array.from(document.querySelectorAll('button')).find(
          b => b.innerText.includes('Charge & Generate QR') && b.innerText.includes('$7.50')
        );
        if (!chargeBtn || chargeBtn.disabled) throw new Error('Charge & Generate QR $7.50 button unavailable');
        chargeBtn.click();
        `,
      );
    }

    // Wait for live QR SVG + Waiting for Customer Tap... + /pay/<orderId> URL
    const orderInfo = await waitFor(
      s1,
      `
      const stage = document.querySelector('section[aria-label="Live Counter QR Payment Stage"]');
      if (!stage) return null;
      const text = stage.innerText || '';
      if (!text.includes('Waiting for Customer Tap...')) return null;
      const svg = stage.querySelector('svg[role="img"], div.rounded-\\\\[22px\\\\] svg, svg');
      const qrSvgs = Array.from(stage.querySelectorAll('svg')).filter(s => {
        const r = s.getBoundingClientRect();
        return r.width >= 160 && r.height >= 160;
      });
      if (qrSvgs.length === 0) return null;
      const payAnchor = Array.from(stage.querySelectorAll('a')).find(a => a.getAttribute('href')?.includes('/pay/'));
      if (!payAnchor) return null;
      const href = payAnchor.getAttribute('href');
      const m = href.match(/\\/pay\\/([A-Za-z0-9_-]+)/);
      if (!m) return null;
      const qrRect = qrSvgs[0].getBoundingClientRect();
      return {
        orderId: m[1],
        payHref: href,
        qrWidth: Math.round(qrRect.width),
        qrHeight: Math.round(qrRect.height),
        stageHasAmount: text.includes('$7.50'),
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      };
      `,
      20000,
    );
    await sleep(450);

    report.orderCreated = orderInfo;
    console.log(`[tab1] Live $7.50 order created:`, JSON.stringify(orderInfo));
    const payUrl = orderInfo.payHref.startsWith("http")
      ? orderInfo.payHref
      : `${BASE_URL}${orderInfo.payHref}`;

    await snap(s1, "v2-merchant-qr-1440.png");

    // =========================================================================
    // STEP C: Tab 2 (Mobile 390x844) — Real Phone Scan Simulation /pay/[orderId]
    // =========================================================================
    const tab2 = await createIsolatedTab("mobile-pay", 390, 844, true, 2);
    const s2 = tab2.sessionId;

    console.log(`[tab2] Opening mobile checkout ${payUrl} at 390x844...`);
    await cdp.send("Page.navigate", { url: payUrl }, s2);

    await waitFor(
      s2,
      `
      await document.fonts.ready;
      const btn = Array.from(document.querySelectorAll('button')).find(
        b => b.innerText.includes('Tap Virtual Card') && b.innerText.includes('$7.50')
      );
      return Boolean(btn && !btn.disabled && document.body.innerText.includes('OPEN BILL'));
      `,
      25000,
    );
    await sleep(450);

    const mobileIdle = await evalJs(
      s2,
      `
      const doc = document.documentElement;
      const bodyText = document.body.innerText || '';
      const h1 = document.querySelector('h1');
      const payBtn = Array.from(document.querySelectorAll('button')).find(
        b => b.innerText.includes('Tap Virtual Card') && b.innerText.includes('$7.50')
      );
      const blurEls = Array.from(document.querySelectorAll('*')).filter(el => {
        const cs = getComputedStyle(el);
        return cs.backdropFilter && cs.backdropFilter !== 'none';
      }).length;
      const balMatch = bodyText.match(/\\$([0-9]+\\.[0-9]{2})\\s*tUSDC/g);
      return {
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        scrollWidth: doc.scrollWidth,
        scrollHeight: doc.scrollHeight,
        overflowX: doc.scrollWidth > window.innerWidth,
        blurEls,
        shopName: h1 ? h1.innerText.trim() : null,
        hasBillAmount: bodyText.includes('$7.50'),
        hasDemoCard: bodyText.includes('JUDGE DEMO CARD'),
        balanceMatches: balMatch || [],
        payBtnText: payBtn ? payBtn.innerText.trim() : null,
        payBtnRect: payBtn ? payBtn.getBoundingClientRect().toJSON() : null,
      };
      `,
    );
    report.tab2MobileIdle = mobileIdle;
    console.log(`[tab2] Mobile idle:`, JSON.stringify(mobileIdle));

    if (mobileIdle.overflowX) {
      throw new Error(
        `Mobile /pay/[orderId] horizontal overflow: scrollWidth=${mobileIdle.scrollWidth} > ${mobileIdle.innerWidth}`,
      );
    }

    await snap(s2, "v2-mobile-pay-idle-390.png", { fullPage: true });

    // Click "Tap Virtual Card — Pay $7.50" on Tab 2 and measure real-time Tab 1 sync!
    console.log(`[tab2] Clicking "Tap Virtual Card — Pay $7.50"...`);
    const tTapStart = Date.now();
    await evalJs(
      s2,
      `
      const btn = Array.from(document.querySelectorAll('button')).find(
        b => b.innerText.includes('Tap Virtual Card') && b.innerText.includes('$7.50')
      );
      if (!btn || btn.disabled) throw new Error('Mobile Tap CTA not clickable');
      btn.click();
      `,
    );

    // Concurrently watch Tab 2 for paid receipt AND Tab 1 for real-time PAID celebration (NO reload!)
    let tMobilePaid = null;
    let tMerchantPaid = null;
    let mobilePaidInfo = null;
    let merchantPaidInfo = null;

    const deadline = Date.now() + 45000;
    while (Date.now() < deadline && (!mobilePaidInfo || !merchantPaidInfo)) {
      if (!mobilePaidInfo) {
        const res2 = await evalJs(
          s2,
          `
          const receiptSection = document.querySelector('section[aria-label="Mobile Thermal Receipt"]');
          const bodyText = document.body.innerText || '';
          if (!receiptSection || !bodyText.includes('PAID ✓')) return null;
          const explorerLink = receiptSection.querySelector('a[href*="explorer.solana.com"]');
          const vrfMatch = bodyText.match(/VRF #(\\d+)\\/100/);
          let outcome = 'unknown';
          if (bodyText.includes('100% FREE REBATE')) outcome = 'free_rebate';
          else if (bodyText.includes('NVDAx BONUS WON')) outcome = 'stock_nvdax';
          else if (bodyText.includes('NETx BONUS WON')) outcome = 'stock_netx';
          else if (bodyText.includes('Paid Privately')) outcome = 'normal_paid';
          return {
            outcome,
            vrfRoll: vrfMatch ? Number(vrfMatch[1]) : null,
            explorerUrl: explorerLink ? explorerLink.getAttribute('href') : null,
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
            scrollHeight: document.documentElement.scrollHeight,
          };
          `,
        );
        if (res2) {
          tMobilePaid = Date.now();
          mobilePaidInfo = res2;
          console.log(
            `[tab2] Paid & VRF revealed in ${tMobilePaid - tTapStart}ms:`,
            JSON.stringify(res2),
          );
        }
      }

      if (!merchantPaidInfo) {
        const res1 = await evalJs(
          s1,
          `
          const stage = document.querySelector('section[aria-label="Live Counter QR Payment Stage"]');
          if (!stage) return null;
          const text = (stage.innerText || '').replace(/\\s+/g, ' ');
          if (!text.includes('PAID — $7.50 SETTLED ON-CHAIN')) return null;
          const explorerLink = stage.querySelector('a[href*="explorer.solana.com"]');
          return {
            stageHeadingDetected: true,
            explorerUrl: explorerLink ? explorerLink.getAttribute('href') : null,
          };
          `,
        );
        if (res1) {
          tMerchantPaid = Date.now();
          merchantPaidInfo = res1;
          console.log(
            `[tab1] Auto-detected PAID celebration at +${tMerchantPaid - tTapStart}ms!`,
          );
        }
      }

      if (!mobilePaidInfo || !merchantPaidInfo) {
        await sleep(120);
      }
    }

    if (!mobilePaidInfo) {
      throw new Error("Timed out waiting for Mobile /pay/[orderId] VRF reveal & Thermal Receipt");
    }
    if (!merchantPaidInfo) {
      throw new Error("Timed out waiting for Merchant POS real-time PAID sync (no reload)");
    }

    const syncLatencyMs = Math.max(0, tMerchantPaid - tMobilePaid);
    report.syncLatencyMs = syncLatencyMs;
    console.log(`[sync] Tab 2 paid -> Tab 1 real-time PAID celebration latency: ${syncLatencyMs}ms`);

    // Wait briefly for thermal receipt slide animation & L1 proof anchor (up to 6s)
    const proofWaitDeadline = Date.now() + 6000;
    while (Date.now() < proofWaitDeadline) {
      const settled = await evalJs(
        s2,
        `
        const text = document.querySelector('section[aria-label="Mobile Thermal Receipt"]')?.innerText || '';
        return text.includes('L1 Proof Anchored') || text.includes('ER Verified');
        `,
      );
      if (settled) break;
      await sleep(350);
    }
    await sleep(500);

    // Re-read mobile paid state (in case explorer status upgraded from committing -> committed)
    const mobilePaidFinal = await evalJs(
      s2,
      `
      const receiptSection = document.querySelector('section[aria-label="Mobile Thermal Receipt"]');
      const bodyText = document.body.innerText || '';
      const explorerLink = receiptSection?.querySelector('a[href*="explorer.solana.com"]');
      const hasL1Anchored = bodyText.includes('L1 Proof Anchored');
      const hasErVerified = bodyText.includes('ER Verified');
      const blurEls = Array.from(document.querySelectorAll('*')).filter(el => {
        const cs = getComputedStyle(el);
        return cs.backdropFilter && cs.backdropFilter !== 'none';
      }).length;
      return {
        explorerUrl: explorerLink ? explorerLink.getAttribute('href') : null,
        proofBadge: hasL1Anchored ? 'L1 Proof Anchored' : hasErVerified ? 'ER Verified' : 'Anchoring',
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
        scrollHeight: document.documentElement.scrollHeight,
        blurEls,
      };
      `,
    );
    report.tab2MobilePaid = {
      ...mobilePaidInfo,
      ...mobilePaidFinal,
      tapDurationMs: tMobilePaid - tTapStart,
    };

    if (mobilePaidFinal.overflowX) {
      throw new Error(
        `Mobile paid horizontal overflow: scrollWidth=${mobilePaidFinal.scrollWidth} > ${mobilePaidFinal.innerWidth}`,
      );
    }

    await snap(s2, "v2-mobile-pay-paid-390.png", { fullPage: true });

    // =========================================================================
    // STEP D: Verify Tab 1 Merchant Revenue & Live Orders Ledger updated (NO reload!)
    // =========================================================================
    const merchantPaidDetails = await waitFor(
      s1,
      `
      const revText = document.querySelector('section[aria-label="Merchant Revenue Vault"]')?.innerText || '';
      const ledgerText = document.querySelector('section[aria-label="Live Orders and Payout Ledger"]')?.innerText || '';
      const stageText = document.querySelector('section[aria-label="Live Counter QR Payment Stage"]')?.innerText || '';
      const revenueMatch = revText.match(/\\$([0-9,]+\\.[0-9]{2})\\s*tUSDC/);
      const ordersMatch = revText.match(/([0-9]+)\\s+settled orders/);
      const settledOrders = ordersMatch ? Number(ordersMatch[1]) : null;
      const revenueNum = revenueMatch ? Number(revenueMatch[1].replace(/,/g, '')) : null;
      const ledgerHasPaid = ledgerText.includes('$7.50') && /PAID/i.test(ledgerText);
      const revUpdated = revenueNum !== null && revenueNum >= ${Number(merchantInitial.revenueNum || 0)};
      if (!ledgerHasPaid) return null;
      return {
        revenueStr: revenueMatch ? revenueMatch[0] : null,
        revenueNum,
        settledOrders,
        ledgerHasPaid,
        revUpdated,
        stageHasMerchantProtected: stageText.includes('Merchant Revenue Credited'),
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
      };
      `,
      12000,
    );

    report.tab1MerchantPaid = {
      ...merchantPaidInfo,
      ...merchantPaidDetails,
      syncLatencyMs,
    };
    console.log(`[tab1] Merchant paid details:`, JSON.stringify(report.tab1MerchantPaid));

    if (syncLatencyMs > 3000) {
      throw new Error(
        `Merchant real-time sync exceeded 3000ms SLA: ${syncLatencyMs}ms`,
      );
    }

    await snap(s1, "v2-merchant-paid-1440.png");

    // =========================================================================
    // STEP E: On-Chain Merchant Economics Toggle (Real Cafe -> Save -> Demo -> Save)
    // =========================================================================
    console.log(`[tab1] Toggling On-Chain Economics: Real Cafe -> Save On-Chain...`);
    await evalJs(
      s1,
      `
      const econSection = document.querySelector('section[aria-label="Reward Pool and On-Chain Economics"]');
      const cafeBtn = Array.from(econSection.querySelectorAll('button')).find(b => b.innerText.includes('Real Cafe'));
      if (!cafeBtn) throw new Error('Real Cafe preset button not found');
      cafeBtn.click();
      `,
    );
    await sleep(200);
    await evalJs(
      s1,
      `
      const econSection = document.querySelector('section[aria-label="Reward Pool and On-Chain Economics"]');
      const saveBtn = Array.from(econSection.querySelectorAll('button')).find(b => b.innerText.includes('Save On-Chain'));
      if (!saveBtn || saveBtn.disabled) throw new Error('Save On-Chain button unavailable');
      saveBtn.click();
      `,
    );

    const realCafeResult = await waitFor(
      s1,
      `
      const econSection = document.querySelector('section[aria-label="Reward Pool and On-Chain Economics"]');
      const text = econSection?.innerText || '';
      const txLink = Array.from(econSection.querySelectorAll('a[href*="explorer.solana.com"]'))
        .find(a => a.closest('div')?.innerText?.includes('Synced live to Intel TDX PER'));
      if (!txLink || text.includes('Updating Devnet L1')) return null;
      if (!text.includes('2% / 8% / 90%')) return null;
      return {
        explorerUrl: txLink.getAttribute('href'),
        badgeText: '2% / 8% / 90%',
      };
      `,
      35000,
    );
    report.economicsToggle.realCafeTx = realCafeResult.explorerUrl;
    console.log(`[tab1] Real Cafe saved on-chain:`, JSON.stringify(realCafeResult));

    // Restore Hackathon Demo (35% / 35% / 30%, 4%)
    console.log(`[tab1] Restoring Hackathon Demo (35%/35%/30%, 4%) -> Save On-Chain...`);
    await evalJs(
      s1,
      `
      const econSection = document.querySelector('section[aria-label="Reward Pool and On-Chain Economics"]');
      const demoBtn = Array.from(econSection.querySelectorAll('button')).find(b => b.innerText.includes('Hackathon Demo'));
      if (!demoBtn) throw new Error('Hackathon Demo preset button not found');
      demoBtn.click();
      const promo4Btn = Array.from(econSection.querySelectorAll('button')).find(b => b.innerText.trim() === '4%');
      if (promo4Btn) promo4Btn.click();
      `,
    );
    await sleep(200);
    await evalJs(
      s1,
      `
      const econSection = document.querySelector('section[aria-label="Reward Pool and On-Chain Economics"]');
      const saveBtn = Array.from(econSection.querySelectorAll('button')).find(b => b.innerText.includes('Save On-Chain'));
      if (!saveBtn || saveBtn.disabled) throw new Error('Save On-Chain restore button unavailable');
      saveBtn.click();
      `,
    );

    const prevRealCafeUrl = realCafeResult.explorerUrl;
    const restoreDemoResult = await waitFor(
      s1,
      `
      const econSection = document.querySelector('section[aria-label="Reward Pool and On-Chain Economics"]');
      const text = econSection?.innerText || '';
      const txLink = Array.from(econSection.querySelectorAll('a[href*="explorer.solana.com"]'))
        .find(a => a.closest('div')?.innerText?.includes('Synced live to Intel TDX PER'));
      if (!txLink || text.includes('Updating Devnet L1')) return null;
      const href = txLink.getAttribute('href');
      if (href === ${JSON.stringify(prevRealCafeUrl)}) return null;
      if (!text.includes('35% / 35% / 30%')) return null;
      return {
        explorerUrl: href,
        badgeText: '35% / 35% / 30%',
      };
      `,
      35000,
    );
    report.economicsToggle.restoreDemoTx = restoreDemoResult.explorerUrl;
    report.economicsToggle.finalBadge = restoreDemoResult.badgeText;
    console.log(`[tab1] Hackathon Demo restored on-chain:`, JSON.stringify(restoreDemoResult));

    // =========================================================================
    // STEP F: Customer Portfolio & Real L1 Withdraw Modal (Customer Pay 1440x900)
    // =========================================================================
    console.log(`[tab1] Switching back to Customer Pay...`);
    await evalJs(
      s1,
      `
      const tab = Array.from(document.querySelectorAll('nav[aria-label="TapMaybe POS Navigation"] [role="tab"]'))
        .find(t => t.innerText.includes('Customer Pay'));
      if (!tab) throw new Error('Customer Pay tab not found');
      tab.click();
      `,
    );

    await waitFor(
      s1,
      `
      const btn = Array.from(document.querySelectorAll('button')).find(
        b => b.innerText.includes('Assets & L1 Withdraw')
      );
      return Boolean(btn);
      `,
      20000,
    );
    await sleep(600);

    // Open Portfolio & L1 Withdraw modal
    await evalJs(
      s1,
      `
      const btn = Array.from(document.querySelectorAll('button')).find(
        b => b.innerText.includes('Assets & L1 Withdraw')
      );
      if (!btn) throw new Error('Assets & L1 Withdraw button missing');
      btn.click();
      `,
    );

    await waitFor(
      s1,
      `
      const dlg = document.querySelector('[role="dialog"][aria-labelledby="portfolio-withdraw-title"]');
      return Boolean(dlg && dlg.innerText.includes('Use My Card L1 Address'));
      `,
      10000,
    );
    await sleep(300);

    // Click "Use My Card L1 Address"
    await evalJs(
      s1,
      `
      const dlg = document.querySelector('[role="dialog"][aria-labelledby="portfolio-withdraw-title"]');
      const btn = Array.from(dlg.querySelectorAll('button')).find(
        b => b.innerText.includes('Use My Card L1 Address')
      );
      if (!btn) throw new Error('Use My Card L1 Address button not found');
      btn.click();
      `,
    );
    await sleep(250);

    // Choose NVDAx if won (> 0 and enabled), else NETx if won, else withdraw $1.00 tUSDC
    const withdrawChoice = await evalJs(
      s1,
      `
      const dlg = document.querySelector('[role="dialog"][aria-labelledby="portfolio-withdraw-title"]');
      const withdrawBtns = Array.from(dlg.querySelectorAll('button')).filter(
        b => b.innerText.trim().includes('Withdraw to L1')
      );
      // Order in modal: 0 = tUSDC, 1 = NVDAx, 2 = NETx
      const usdcBtn = withdrawBtns[0];
      const nvdaxBtn = withdrawBtns[1];
      const netxBtn = withdrawBtns[2];

      if (nvdaxBtn && !nvdaxBtn.disabled) {
        nvdaxBtn.click();
        return { asset: 'NVDAx', mode: 'stock_bonus' };
      }
      if (netxBtn && !netxBtn.disabled) {
        netxBtn.click();
        return { asset: 'NETx', mode: 'stock_bonus' };
      }
      // Otherwise set a clean $1.00 custom amount in tUSDC input so Demo Card keeps plenty of balance
      const amtInput = dlg.querySelector('input[aria-label="Custom tUSDC withdrawal amount in USD"]');
      if (amtInput) {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(amtInput, '1.00');
        amtInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      return { asset: 'USDC', mode: 'custom_1_usd' };
      `,
    );

    if (withdrawChoice.asset === "USDC") {
      await sleep(150);
      await evalJs(
        s1,
        `
        const dlg = document.querySelector('[role="dialog"][aria-labelledby="portfolio-withdraw-title"]');
        const withdrawBtns = Array.from(dlg.querySelectorAll('button')).filter(
          b => b.innerText.trim().includes('Withdraw to L1')
        );
        if (!withdrawBtns[0] || withdrawBtns[0].disabled) {
          throw new Error('tUSDC Withdraw to L1 button disabled');
        }
        withdrawBtns[0].click();
        `,
      );
    }

    console.log(`[tab1] Executing real L1 withdrawal:`, JSON.stringify(withdrawChoice));

    const withdrawResult = await waitFor(
      s1,
      `
      const dlg = document.querySelector('[role="dialog"][aria-labelledby="portfolio-withdraw-title"]');
      if (!dlg) return null;
      const explorerLink = Array.from(dlg.querySelectorAll('a[href*="explorer.solana.com"]'))
        .find(a => a.innerText.includes('View L1 TX on Solana Explorer'));
      if (!explorerLink) {
        // Check if an error banner appeared so we fail fast with message
        const err = dlg.querySelector('div.bg-\\\\[\\\\#FFF2EB\\\\]');
        if (err && !dlg.innerText.includes('Shuttling')) {
          throw new Error('L1 Withdraw UI error: ' + err.innerText.trim());
        }
        return null;
      }
      const rect = dlg.getBoundingClientRect();
      return {
        asset: ${JSON.stringify(withdrawChoice.asset)},
        explorerUrl: explorerLink.getAttribute('href'),
        linkText: explorerLink.innerText.trim(),
        bannerText: explorerLink.closest('div.rounded-\\\\[20px\\\\]')?.innerText?.replace(/\\s+/g, ' ').trim() || null,
        modalOverflowX: dlg.scrollWidth > dlg.clientWidth + 1,
        viewportOverflowX: document.documentElement.scrollWidth > window.innerWidth,
        modalRect: rect.toJSON(),
      };
      `,
      45000,
    );
    await sleep(450);

    report.customerWithdraw = withdrawResult;
    console.log(`[tab1] L1 Withdrawal verified:`, JSON.stringify(withdrawResult));

    await snap(s1, "v2-portfolio-modal-1440.png");

    // Final health check on console/page/network errors
    if (
      consoleErrors.length > 0 ||
      pageExceptions.length > 0 ||
      networkFailures.length > 0
    ) {
      throw new Error(
        `Runtime errors detected! consoleErrors=${consoleErrors.length}, pageExceptions=${pageExceptions.length}, networkFailures=${networkFailures.length}`,
      );
    }

    report.passed = true;
    report.finishedAtIso = new Date().toISOString();
    const reportPath = path.join(OUT_DIR, "v2-two-sided-report.json");
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log(`\n[PASS] TapMaybe v2 Two-Sided E2E PASSED! Report: ${reportPath}`);
  } finally {
    // Clean up ONLY our own created targets + isolated incognito browserContext!
    for (const tid of createdTargets) {
      try {
        await cdp.send("Target.closeTarget", { targetId: tid });
      } catch {
        // Ignore already-closed target
      }
    }
    if (browserContextId) {
      try {
        await cdp.send("Target.disposeBrowserContext", { browserContextId });
      } catch {
        // Ignore
      }
    }
    cdp.close();
  }
}

run().catch((err) => {
  console.error("\n[FAIL] TapMaybe v2 Two-Sided E2E FAILED:", err);
  process.exit(1);
});
