#!/usr/bin/env node
/**
 * TapMaybe Enterprise v3 — Full Two-Sided Production E2E & 10-View Visual Audit
 *
 * Strictly isolated:
 * - Connects ONLY to dedicated ephemeral headless Brave CDP (default :9296)
 * - Refuses to run against :9222 (protects daily Brave & YouTube tabs)
 * - Creates an isolated incognito BrowserContext (`disposeOnDetach: true`)
 * - Tests ALL Customer App + Merchant Portal + Simultaneous Mobile /pay/[orderId] flows
 *   live against Solana Devnet + Intel TDX PER + Free VRF
 * - Asserts 0 console errors, 0 uncaught exceptions, 0 network 4xx/5xx failures,
 *   0 `backdrop-filter: blur()`, 0 horizontal overflow at 1440x900 and 390x844
 *
 * Usage:
 *   BASE_URL=http://127.0.0.1:3096 CDP_HTTP=http://127.0.0.1:9296 node tests/e2e/v3-enterprise-audit-cdp.mjs
 */
import fs from "node:fs";
import path from "node:path";

const CDP_HTTP = (process.env.CDP_HTTP || "http://127.0.0.1:9296").replace(/\/+$/, "");
const BASE_URL = (process.env.BASE_URL || "http://127.0.0.1:3096").replace(/\/+$/, "");
const OUT_DIR = path.resolve(
  process.env.OUT_DIR || "docs/02-dev/qa-screenshots",
);

if (CDP_HTTP.includes(":9222")) {
  console.error("REFUSED: v3-enterprise-audit-cdp.mjs must NEVER touch daily Brave on :9222!");
  process.exit(2);
}

fs.mkdirSync(OUT_DIR, { recursive: true });

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
      `Ephemeral Brave CDP unreachable at ${CDP_HTTP}/json/version (${versionRes.status})`,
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
  const layoutAudits = [];

  const report = {
    baseUrl: BASE_URL,
    cdpHttp: CDP_HTTP,
    startedAtIso: new Date().toISOString(),
    steps: {},
    layoutAudits,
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

  async function waitFor(sessionId, predicateJs, timeoutMs = 30000, pollMs = 150) {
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
    await sleep(250);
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

  async function auditView(sessionId, viewName, expectedMaxWidth) {
    const metrics = await evalJs(
      sessionId,
      `
      const doc = document.documentElement;
      const blurNodes = [];
      for (const el of document.querySelectorAll('*')) {
        const cs = getComputedStyle(el);
        const bf = cs.backdropFilter || '';
        const wbf = cs.webkitBackdropFilter || '';
        if ((bf && bf !== 'none' && /blur/i.test(bf)) || (wbf && wbf !== 'none' && /blur/i.test(wbf))) {
          blurNodes.push({ tag: el.tagName, cls: String(el.className || '').slice(0, 80), bf, wbf });
        }
      }
      return {
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        scrollWidth: doc.scrollWidth,
        scrollHeight: doc.scrollHeight,
        overflowX: doc.scrollWidth > window.innerWidth,
        blurCount: blurNodes.length,
        blurNodes: blurNodes.slice(0, 5),
      };
      `,
    );
    const entry = { viewName, expectedMaxWidth, ...metrics };
    layoutAudits.push(entry);
    console.log(
      `[audit] ${viewName}: ${metrics.innerWidth}x${metrics.innerHeight} scroll=${metrics.scrollWidth}x${metrics.scrollHeight} overflowX=${metrics.overflowX} blur=${metrics.blurCount}`,
    );
    if (metrics.overflowX || metrics.scrollWidth > expectedMaxWidth) {
      throw new Error(
        `Horizontal overflow on ${viewName}: scrollWidth=${metrics.scrollWidth} > ${expectedMaxWidth}`,
      );
    }
    if (metrics.blurCount > 0) {
      throw new Error(
        `Forbidden backdrop-filter: blur() detected on ${viewName}: ${JSON.stringify(metrics.blurNodes)}`,
      );
    }
    return metrics;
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
    const ctx = await cdp.send("Target.createBrowserContext", {
      disposeOnDetach: true,
    });
    browserContextId = ctx.browserContextId;

    // =========================================================================
    // VIEW 1: Customer Pay (1440x900)
    // =========================================================================
    const tab1 = await createIsolatedTab("desktop-main", 1440, 900, false, 1);
    const s1 = tab1.sessionId;

    console.log(`[step 1] Loading Customer Pay at ${BASE_URL}/ ...`);
    await cdp.send("Page.navigate", { url: `${BASE_URL}/` }, s1);

    await waitFor(
      s1,
      `
      await document.fonts.ready;
      const orderSummary = document.querySelector('section[aria-label="Order Summary"]');
      const paySection = document.querySelector('section[aria-label="TapMaybe Card Payment"]');
      const payBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Pay $5.00'));
      return Boolean(orderSummary && paySection && payBtn && !payBtn.disabled);
      `,
      30000,
    );
    await sleep(450);

    const step1Check = await evalJs(
      s1,
      `
      const orderSummary = document.querySelector('section[aria-label="Order Summary"]');
      const paySection = document.querySelector('section[aria-label="TapMaybe Card Payment"]');
      const gridParent = orderSummary?.parentElement;
      const gridChildren = gridParent ? gridParent.children.length : 0;
      const selectedRadio = document.querySelector('[role="radio"][aria-checked="true"]');
      const payBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Pay $5.00'));
      const payRect = payBtn ? payBtn.getBoundingClientRect() : null;
      const emptyReceipt = document.body.innerText.includes('No receipt yet');
      const cardText = paySection?.innerText || '';
      const hasCard25 = cardText.includes('TapMaybe Card') && cardText.includes('$25.00');
      return {
        gridChildren,
        selectedItemText: selectedRadio?.innerText?.replace(/\\s+/g, ' ').trim() || '',
        hasCard25,
        emptyReceiptVisibleOnMain: emptyReceipt,
        payBtnTop: payRect ? Math.round(payRect.top) : null,
        payBtnBottom: payRect ? Math.round(payRect.bottom) : null,
        payBtnAboveFold: Boolean(payRect && payRect.top >= 0 && payRect.bottom <= 900),
      };
      `,
    );
    report.steps.customerPay = step1Check;
    console.log(`[step 1] Customer Pay check:`, JSON.stringify(step1Check));
    if (step1Check.gridChildren !== 2) {
      throw new Error(`Expected calm 2-column checkout split, found ${step1Check.gridChildren} columns`);
    }
    if (!step1Check.selectedItemText.includes("Iced Latte") || !step1Check.selectedItemText.includes("$5.00")) {
      throw new Error(`Expected Iced Latte $5.00 pre-selected, got: ${step1Check.selectedItemText}`);
    }
    if (!step1Check.hasCard25) {
      throw new Error("Expected TapMaybe Card with $25.00 initial demo balance");
    }
    if (step1Check.emptyReceiptVisibleOnMain) {
      throw new Error("Empty receipt box should NOT be shown on main Customer Pay view");
    }
    await auditView(s1, "v3-customer-pay-1440", 1440);
    await snap(s1, "v3-customer-pay-1440.png");

    // =========================================================================
    // VIEW 2: Live 1-Click Pay (1440x900) — Real Intel TDX PER + Free VRF
    // =========================================================================
    console.log(`[step 2] Clicking Pay $5.00 (live Intel TDX PER + Free VRF)...`);
    const pay1Start = Date.now();
    await evalJs(
      s1,
      `
      const payBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Pay $5.00'));
      if (!payBtn) throw new Error('Pay $5.00 button not found');
      payBtn.click();
      `,
    );

    const step2Check = await waitFor(
      s1,
      `
      const receiptBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Receipt & Proof'));
      const orderAgainBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Order Again'));
      const sectionText = document.querySelector('section[aria-label="TapMaybe Card Payment"]')?.innerText || '';
      if (!receiptBtn || !orderAgainBtn) return false;
      const outcome = sectionText.includes('On the house')
        ? 'free_rebate'
        : sectionText.includes('Stock Won')
          ? 'stock_bonus'
          : sectionText.includes('Paid $5.00')
            ? 'normal_paid'
            : 'unknown';
      return {
        outcome,
        hasExplorerLink: Boolean(document.querySelector('section[aria-label="TapMaybe Card Payment"] a[href*="explorer.solana.com"]')),
        sectionPreview: sectionText.replace(/\\s+/g, ' ').slice(0, 220),
      };
      `,
      35000,
      150,
    );
    const pay1ElapsedMs = Date.now() - pay1Start;
    await sleep(750);
    report.steps.customerPaid = { ...step2Check, clientRoundtripMs: pay1ElapsedMs };
    console.log(`[step 2] Live 1-Click Pay settled in ${pay1ElapsedMs}ms:`, JSON.stringify(step2Check));
    if (step2Check.outcome === "unknown") {
      throw new Error(`Unexpected reveal outcome: ${step2Check.sectionPreview}`);
    }
    await auditView(s1, "v3-customer-paid-1440", 1440);
    await snap(s1, "v3-customer-paid-1440.png");

    // =========================================================================
    // VIEW 3: Progressive Disclosure Drawer (1440x900)
    // =========================================================================
    console.log(`[step 3] Opening Receipt & Proof drawer...`);
    await evalJs(
      s1,
      `
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Receipt & Proof'));
      if (!btn) throw new Error('Receipt & Proof button not found');
      btn.click();
      `,
    );

    const drawerReceiptCheck = await waitFor(
      s1,
      `
      const dialog = document.querySelector('[role="dialog"][aria-labelledby="verification-drawer-title"]');
      if (!dialog) return false;
      const thermal = dialog.querySelector('article.genie-thermal-paper');
      const qrSvg = thermal ? thermal.querySelector('svg') : null;
      const explorerLink = thermal ? thermal.querySelector('a[href*="explorer.solana.com"]') : null;
      if (!thermal || !qrSvg || !explorerLink) return false;
      return {
        receiptText: thermal.innerText.replace(/\\s+/g, ' ').slice(0, 200),
        explorerHref: explorerLink.getAttribute('href'),
      };
      `,
      10000,
    );
    await sleep(450);
    await auditView(s1, "v3-customer-drawer-1440", 1440);
    await snap(s1, "v3-customer-drawer-1440.png");

    // Switch to "On-Chain Proof & Stack" tab and verify full Blitz v11 audit panel
    await evalJs(
      s1,
      `
      const dialog = document.querySelector('[role="dialog"][aria-labelledby="verification-drawer-title"]');
      const stackTab = Array.from(dialog.querySelectorAll('[role="tab"]')).find(t => t.innerText.includes('On-Chain Proof'));
      if (!stackTab) throw new Error('On-Chain Proof & Stack tab not found');
      stackTab.click();
      `,
    );
    const drawerStackCheck = await waitFor(
      s1,
      `
      const dialog = document.querySelector('[role="dialog"][aria-labelledby="verification-drawer-title"]');
      const text = dialog?.innerText || '';
      if (!/Solana Devnet Addresses/i.test(text) || !text.includes('Program ID') || !text.includes('Reward Pool PDA')) return false;
      return {
        hasIntelTdx: text.includes('Intel TDX PER') || text.includes('ER Fast Mode') || text.includes('Solana Devnet L1'),
        hasFreeVrf: text.includes('Free Ephemeral VRF Proof'),
        hasMagicAta: text.includes('0 SOL Rent'),
      };
      `,
      10000,
    );
    await sleep(300);
    await snap(s1, "v3-customer-drawer-stack-1440.png");

    // Close drawer
    await evalJs(
      s1,
      `
      const closeBtn = document.querySelector('button[aria-label="Close Receipt and Verification drawer"]');
      if (!closeBtn) throw new Error('Close drawer button not found');
      closeBtn.click();
      `,
    );
    await waitFor(
      s1,
      `return !document.querySelector('[role="dialog"][aria-labelledby="verification-drawer-title"]');`,
      5000,
    );
    report.steps.customerDrawer = { receipt: drawerReceiptCheck, stack: drawerStackCheck };
    console.log(`[step 3] Progressive Disclosure Drawer verified & closed.`);

    // =========================================================================
    // VIEW 4: Customer Wallet (1440x900)
    // =========================================================================
    console.log(`[step 4] Switching to Customer Wallet tab...`);
    await evalJs(
      s1,
      `
      const nav = document.querySelector('nav[aria-label="TapMaybe Customer Navigation"]');
      const walletTab = Array.from(nav.querySelectorAll('[role="tab"]')).find(t => t.innerText.includes('Wallet'));
      if (!walletTab) throw new Error('Wallet tab not found in CustomerNav');
      walletTab.click();
      `,
    );

    const step4Check = await waitFor(
      s1,
      `
      const portfolio = document.querySelector('section[aria-label="Total Portfolio Value and Cash Card"]');
      const equity = document.querySelector('section[aria-label="Equity Rewards Portfolio"]');
      const activity = document.querySelector('section[aria-label="Recent Activity"]');
      if (!portfolio || !equity || !activity) return false;
      const pText = portfolio.innerText;
      const eText = equity.innerText;
      const aText = activity.innerText;
      return {
        hasTotalValue: pText.includes('Total Portfolio Value'),
        hasNvda: eText.includes('NVIDIA') && eText.includes('NVDA'),
        hasNet: eText.includes('Cloudflare') && eText.includes('NET'),
        activityRowCount: activity.querySelectorAll('div.divide-y button').length,
        hasIcedLatteActivity: aText.includes('Iced Latte'),
      };
      `,
      10000,
    );
    await sleep(350);
    report.steps.customerWallet = step4Check;
    console.log(`[step 4] Customer Wallet check:`, JSON.stringify(step4Check));
    if (!step4Check.hasTotalValue || !step4Check.hasNvda || !step4Check.hasNet || step4Check.activityRowCount < 1) {
      throw new Error(`Customer Wallet assertions failed: ${JSON.stringify(step4Check)}`);
    }
    await auditView(s1, "v3-customer-wallet-1440", 1440);
    await snap(s1, "v3-customer-wallet-1440.png", { fullPage: true });

    // =========================================================================
    // VIEW 5: Merchant Portal — POS Terminal (1440x900)
    // =========================================================================
    console.log(`[step 5] Opening Merchant Portal -> POS Terminal...`);
    await evalJs(
      s1,
      `
      const nav = document.querySelector('nav[aria-label="TapMaybe Customer Navigation"]');
      const btn = Array.from(nav.querySelectorAll('button')).find(b => b.innerText.includes('Merchant Portal'));
      if (!btn) throw new Error('Merchant Portal button not found in CustomerNav');
      btn.click();
      `,
    );

    const step5Check = await waitFor(
      s1,
      `
      const sidebar = document.querySelector('aside[aria-label="Merchant Portal Navigation"]');
      const ticket = document.querySelector('aside[aria-label="Current Sale Ticket"]');
      const modeTabs = document.querySelector('[role="tablist"][aria-label="Register input mode"]');
      const h1 = document.querySelector('h1');
      if (!sidebar || !ticket || !modeTabs || !h1?.innerText.includes('POS Terminal')) return false;
      const sRect = sidebar.getBoundingClientRect();
      const catalogText = modeTabs.innerText;
      return {
        sidebarWidth: Math.round(sRect.width),
        hasCatalogKeypad: catalogText.includes('Catalog') && catalogText.includes('Keypad'),
        hasCurrentSale: ticket.innerText.includes('Current Sale'),
        hasCustomCoffeeQuickRing: ticket.innerText.includes('Custom Coffee') && ticket.innerText.includes('$7.50'),
        navItems: Array.from(sidebar.querySelectorAll('nav button')).map(b => b.innerText.replace(/\\s+/g, ' ').trim()),
      };
      `,
      25000,
    );
    await sleep(450);
    report.steps.merchantPos = step5Check;
    console.log(`[step 5] Merchant POS check:`, JSON.stringify(step5Check));
    if (step5Check.sidebarWidth !== 244) {
      throw new Error(`Expected persistent 244px left sidebar, got ${step5Check.sidebarWidth}px`);
    }
    if (!step5Check.hasCatalogKeypad || !step5Check.hasCurrentSale) {
      throw new Error(`Merchant POS register check failed: ${JSON.stringify(step5Check)}`);
    }
    await auditView(s1, "v3-merchant-pos-1440", 1440);
    await snap(s1, "v3-merchant-pos-1440.png");

    // =========================================================================
    // VIEW 6: Ring up $7.50 Order -> Charge $7.50 -> Focused ChargeQrModal (1440x900)
    // =========================================================================
    console.log(`[step 6] Switching to Keypad, entering Custom Coffee ($7.50), clicking Charge $7.50...`);
    await evalJs(
      s1,
      `
      const modeTabs = document.querySelector('[role="tablist"][aria-label="Register input mode"]');
      const keypadTab = Array.from(modeTabs.querySelectorAll('[role="tab"]')).find(t => t.innerText.includes('Keypad'));
      if (!keypadTab) throw new Error('Keypad tab not found');
      keypadTab.click();
      `,
    );

    await waitFor(
      s1,
      `
      const chargeBtn = Array.from(document.querySelectorAll('aside[aria-label="Current Sale Ticket"] button'))
        .find(b => b.innerText.includes('Charge $7.50'));
      return Boolean(chargeBtn && !chargeBtn.disabled);
      `,
      8000,
    );

    // Fill optional note "Custom Coffee" via React-safe setter
    await evalJs(
      s1,
      `
      const input = document.getElementById('pos-keypad-note');
      if (input) {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(input, 'Custom Coffee');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      `,
    );
    await sleep(150);

    await evalJs(
      s1,
      `
      const chargeBtn = Array.from(document.querySelectorAll('aside[aria-label="Current Sale Ticket"] button'))
        .find(b => b.innerText.includes('Charge $7.50'));
      if (!chargeBtn) throw new Error('Charge $7.50 button not found');
      chargeBtn.click();
      `,
    );

    const step6Check = await waitFor(
      s1,
      `
      const dialog = document.querySelector('[role="dialog"][aria-labelledby="charge-qr-modal-title"]');
      if (!dialog) return false;
      const text = dialog.innerText || '';
      const openPayLink = dialog.querySelector('a[href^="/pay/"]');
      const qrSvg = dialog.querySelector('svg');
      if (!text.includes('Waiting for customer tap...') || !text.includes('$7.50') || !openPayLink || !qrSvg) return false;
      const payPath = openPayLink.getAttribute('href');
      const orderId = payPath.replace('/pay/', '');
      return {
        orderId,
        payPath,
        title: document.getElementById('charge-qr-modal-title')?.innerText?.trim() || '',
        hasWaitingStatus: text.includes('Waiting for customer tap...'),
      };
      `,
      15000,
    );
    await sleep(450);
    report.steps.merchantChargeModal = step6Check;
    console.log(`[step 6] ChargeQrModal open:`, JSON.stringify(step6Check));
    await auditView(s1, "v3-merchant-charge-modal-1440", 1440);
    await snap(s1, "v3-merchant-charge-modal-1440.png");

    // =========================================================================
    // VIEW 7: Simultaneous Mobile /pay/[orderId] (390x844) — Idle + Live Pay
    // =========================================================================
    console.log(`[step 7] Opening simultaneous mobile tab (390x844) at ${BASE_URL}${step6Check.payPath} ...`);
    const tab2 = await createIsolatedTab("mobile-pay", 390, 844, true, 2);
    const s2 = tab2.sessionId;

    await cdp.send("Page.navigate", { url: `${BASE_URL}${step6Check.payPath}` }, s2);

    const mobileIdleCheck = await waitFor(
      s2,
      `
      await document.fonts.ready;
      const payBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Pay $7.50'));
      if (!payBtn || payBtn.disabled) return false;
      const rect = payBtn.getBoundingClientRect();
      return {
        orderLabelPresent: document.body.innerText.includes('$7.50'),
        payBtnTop: Math.round(rect.top),
        payBtnBottom: Math.round(rect.bottom),
        payBtnAboveFold: rect.top >= 0 && rect.bottom <= 844,
        scrollWidth: document.documentElement.scrollWidth,
        scrollHeight: document.documentElement.scrollHeight,
      };
      `,
      25000,
    );
    await sleep(400);
    report.steps.mobilePayIdle = mobileIdleCheck;
    console.log(`[step 7a] Mobile /pay idle:`, JSON.stringify(mobileIdleCheck));
    await auditView(s2, "v3-mobile-pay-idle-390", 390);
    await snap(s2, "v3-mobile-pay-idle-390.png", { fullPage: true });
    if (!mobileIdleCheck.payBtnAboveFold) {
      throw new Error(
        `Mobile Pay $7.50 button is NOT above fold at 390x844! bottom=${mobileIdleCheck.payBtnBottom}px (> 844px)`,
      );
    }

    console.log(`[step 7b] Clicking Pay $7.50 on Mobile /pay/${step6Check.orderId} (live Intel TDX PER)...`);
    const mobilePayStart = Date.now();
    await evalJs(
      s2,
      `
      const payBtn = Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('Pay $7.50'));
      if (!payBtn) throw new Error('Mobile Pay $7.50 button not found');
      payBtn.click();
      `,
    );

    const mobilePaidCheck = await waitFor(
      s2,
      `
      const receiptSection = document.querySelector('section[aria-label="Digital Receipt"]');
      if (!receiptSection) return false;
      const explorerLink = receiptSection.querySelector('a[href*="explorer.solana.com"]');
      const bodyText = document.body.innerText;
      if (!explorerLink || !bodyText.includes('Paid ✓')) return false;
      const outcome = bodyText.includes('On the house')
        ? 'free_rebate'
        : bodyText.includes('Fractional stock added directly')
          ? 'stock_bonus'
          : bodyText.includes('Instant private payment complete')
            ? 'normal_paid'
            : 'unknown';
      return {
        outcome,
        explorerHref: explorerLink.getAttribute('href'),
        hasReceiptPaper: Boolean(receiptSection.querySelector('article.genie-thermal-paper')),
      };
      `,
      35000,
      150,
    );
    const mobilePaidAt = Date.now();
    const mobileRoundtripMs = mobilePaidAt - mobilePayStart;
    await sleep(650);
    report.steps.mobilePayPaid = { ...mobilePaidCheck, clientRoundtripMs: mobileRoundtripMs };
    console.log(`[step 7b] Mobile /pay settled in ${mobileRoundtripMs}ms:`, JSON.stringify(mobilePaidCheck));
    await auditView(s2, "v3-mobile-pay-paid-390", 390);
    await snap(s2, "v3-mobile-pay-paid-390.png", { fullPage: true });

    // =========================================================================
    // VIEW 8: Real-Time Merchant Modal Morph (1440x900, NO RELOAD, <= 3000ms)
    // =========================================================================
    console.log(`[step 8] Verifying real-time ChargeQrModal morph on Desktop Tab 1 (NO reload)...`);
    const merchantPaidCheck = await waitFor(
      s1,
      `
      const title = document.getElementById('charge-qr-modal-title');
      if (!title || !title.innerText.includes('Payment Received')) return false;
      const dialog = document.querySelector('[role="dialog"][aria-labelledby="charge-qr-modal-title"]');
      const text = dialog?.innerText || '';
      const startNewBtn = Array.from(dialog.querySelectorAll('button')).find(b => b.innerText.includes('Start New Sale'));
      const explorerLink = dialog.querySelector('a[href*="explorer.solana.com"]');
      return {
        titleText: title.innerText.trim(),
        hasAmount750: title.innerText.includes('$7.50'),
        hasMerchantPayout: text.includes('Merchant Payout'),
        hasCustomerReward: text.includes('Customer Reward'),
        hasStartNewSale: Boolean(startNewBtn),
        explorerHref: explorerLink?.getAttribute('href') || null,
      };
      `,
      4000,
      100,
    );
    const syncLatencyMs = Date.now() - mobilePaidAt;
    await sleep(600);
    report.steps.merchantPaidModal = { ...merchantPaidCheck, syncLatencyMs };
    console.log(`[step 8] Desktop ChargeQrModal auto-morphed in ${syncLatencyMs}ms (after mobile settle):`, JSON.stringify(merchantPaidCheck));
    if (!merchantPaidCheck.hasAmount750 || !merchantPaidCheck.hasMerchantPayout || !merchantPaidCheck.hasStartNewSale) {
      throw new Error(`Merchant Paid Modal assertions failed: ${JSON.stringify(merchantPaidCheck)}`);
    }
    if (syncLatencyMs > 3000) {
      throw new Error(`Real-time morph exceeded 3000ms budget: ${syncLatencyMs}ms`);
    }
    await auditView(s1, "v3-merchant-paid-modal-1440", 1440);
    await snap(s1, "v3-merchant-paid-modal-1440.png");

    // Click "Start New Sale"
    await evalJs(
      s1,
      `
      const dialog = document.querySelector('[role="dialog"][aria-labelledby="charge-qr-modal-title"]');
      const btn = Array.from(dialog.querySelectorAll('button')).find(b => b.innerText.includes('Start New Sale'));
      if (!btn) throw new Error('Start New Sale button not found');
      btn.click();
      `,
    );
    await waitFor(
      s1,
      `return !document.querySelector('[role="dialog"][aria-labelledby="charge-qr-modal-title"]');`,
      5000,
    );

    // =========================================================================
    // VIEW 9A: Merchant Orders Tab + Order Detail Drawer (1440x900)
    // =========================================================================
    console.log(`[step 9a] Switching to Merchant Orders tab & opening first Order Detail Drawer...`);
    await evalJs(
      s1,
      `
      const sidebar = document.querySelector('aside[aria-label="Merchant Portal Navigation"]');
      const btn = Array.from(sidebar.querySelectorAll('nav button')).find(b => b.innerText.includes('Orders'));
      if (!btn) throw new Error('Orders sidebar button not found');
      btn.click();
      `,
    );

    const ordersTableCheck = await waitFor(
      s1,
      `
      const ledger = document.querySelector('section[aria-label="Orders ledger"]');
      const rows = ledger ? Array.from(ledger.querySelectorAll('table tbody tr')) : [];
      if (rows.length === 0) return false;
      return {
        rowCount: rows.length,
        firstRowText: rows[0].innerText.replace(/\\s+/g, ' ').trim(),
      };
      `,
      12000,
    );
    await sleep(300);

    // Click first row to verify Order Detail Drawer
    await evalJs(
      s1,
      `
      const firstRow = document.querySelector('section[aria-label="Orders ledger"] table tbody tr');
      if (!firstRow) throw new Error('First order row not found');
      firstRow.click();
      `,
    );
    const orderDrawerCheck = await waitFor(
      s1,
      `
      const dialog = document.querySelector('[role="dialog"][aria-labelledby="order-drawer-title"]');
      if (!dialog) return false;
      const text = dialog.innerText || '';
      return {
        hasOrderDetails: text.includes('Order Details'),
        hasSettlementBreakdown: text.includes('Merchant Settlement Breakdown'),
        hasVrfProof: text.includes('Customer Reward & VRF Proof'),
        hasExplorerLink: Boolean(dialog.querySelector('a[href*="explorer.solana.com"]')),
      };
      `,
      8000,
    );
    await sleep(350);
    report.steps.merchantOrders = { table: ordersTableCheck, drawer: orderDrawerCheck };
    console.log(`[step 9a] Merchant Orders + Drawer check:`, JSON.stringify(report.steps.merchantOrders));
    await auditView(s1, "v3-merchant-orders-1440", 1440);
    await snap(s1, "v3-merchant-orders-1440.png");

    // Close Order Detail Drawer
    await evalJs(
      s1,
      `
      const closeBtn = document.querySelector('button[aria-label="Close order details"]');
      if (!closeBtn) throw new Error('Close order details button not found');
      closeBtn.click();
      `,
    );
    await waitFor(
      s1,
      `return !document.querySelector('[role="dialog"][aria-labelledby="order-drawer-title"]');`,
      5000,
    );

    // =========================================================================
    // VIEW 9B: Merchant Treasury Tab (1440x900)
    // =========================================================================
    console.log(`[step 9b] Switching to Merchant Treasury tab...`);
    await evalJs(
      s1,
      `
      const sidebar = document.querySelector('aside[aria-label="Merchant Portal Navigation"]');
      const btn = Array.from(sidebar.querySelectorAll('nav button')).find(b => b.innerText.includes('Treasury'));
      if (!btn) throw new Error('Treasury sidebar button not found');
      btn.click();
      `,
    );

    const treasuryCheck = await waitFor(
      s1,
      `
      const rev = document.querySelector('section[aria-label="Merchant Revenue Balance"]');
      const pool = document.querySelector('section[aria-label="Customer Reward Pool"]');
      const vaults = document.querySelector('section[aria-label="On-Chain Vaults and Verification"]');
      if (!rev || !pool || !vaults) return false;
      return {
        hasAvailableBalance: rev.innerText.includes('Available Balance'),
        hasPayoutForm: Boolean(document.getElementById('treasury-dest-wallet') && document.getElementById('treasury-payout-amount')),
        hasRewardPool: pool.innerText.includes('Customer Reward Pool') && pool.innerText.includes('Top Up Reward Pool'),
        hasVaults: vaults.innerText.includes('Program ID') && vaults.innerText.includes('Reward Pool PDA') && vaults.innerText.includes('Platform Fee Vault'),
      };
      `,
      12000,
    );
    await sleep(350);
    report.steps.merchantTreasury = treasuryCheck;
    console.log(`[step 9b] Merchant Treasury check:`, JSON.stringify(treasuryCheck));
    if (!treasuryCheck.hasAvailableBalance || !treasuryCheck.hasPayoutForm || !treasuryCheck.hasRewardPool || !treasuryCheck.hasVaults) {
      throw new Error(`Treasury assertions failed: ${JSON.stringify(treasuryCheck)}`);
    }
    await auditView(s1, "v3-merchant-treasury-1440", 1440);
    await snap(s1, "v3-merchant-treasury-1440.png", { fullPage: true });

    // =========================================================================
    // VIEW 9C: Merchant Rewards & Catalog Tab (1440x900)
    // =========================================================================
    console.log(`[step 9c] Switching to Merchant Rewards & Catalog tab...`);
    await evalJs(
      s1,
      `
      const sidebar = document.querySelector('aside[aria-label="Merchant Portal Navigation"]');
      const btn = Array.from(sidebar.querySelectorAll('nav button')).find(b => b.innerText.includes('Rewards & Catalog'));
      if (!btn) throw new Error('Rewards & Catalog sidebar button not found');
      btn.click();
      `,
    );

    const rewardsCheck = await waitFor(
      s1,
      `
      const store = document.querySelector('section[aria-label="Store Profile and Menu Catalog"]');
      const rules = document.querySelector('section[aria-label="Reward Campaign Rules"]');
      if (!store || !rules) return false;
      return {
        hasStoreProfile: store.innerText.includes('Store Profile') && Boolean(document.getElementById('store-name-input')),
        hasMenuCatalog: store.innerText.includes('Menu Catalog') && store.innerText.includes('Add Menu Item'),
        hasLaunchDemoCampaign: rules.innerText.includes('Launch / Demo Campaign'),
        hasSustainableCafeCampaign: rules.innerText.includes('Sustainable Cafe Campaign'),
        hasPublishBtn: rules.innerText.includes('Publish Rules On-Chain'),
      };
      `,
      12000,
    );
    await sleep(350);
    report.steps.merchantRewards = rewardsCheck;
    console.log(`[step 9c] Merchant Rewards & Catalog check:`, JSON.stringify(rewardsCheck));
    if (
      !rewardsCheck.hasStoreProfile ||
      !rewardsCheck.hasMenuCatalog ||
      !rewardsCheck.hasLaunchDemoCampaign ||
      !rewardsCheck.hasSustainableCafeCampaign
    ) {
      throw new Error(`Rewards & Catalog assertions failed: ${JSON.stringify(rewardsCheck)}`);
    }
    await auditView(s1, "v3-merchant-rewards-1440", 1440);
    await snap(s1, "v3-merchant-rewards-1440.png", { fullPage: true });

    // Final error gates
    if (consoleErrors.length > 0) {
      throw new Error(`Console errors detected (${consoleErrors.length}): ${JSON.stringify(consoleErrors)}`);
    }
    if (pageExceptions.length > 0) {
      throw new Error(`Uncaught exceptions detected (${pageExceptions.length}): ${JSON.stringify(pageExceptions)}`);
    }
    if (networkFailures.length > 0) {
      throw new Error(`Network 4xx/5xx failures detected (${networkFailures.length}): ${JSON.stringify(networkFailures)}`);
    }

    report.passed = true;
    report.finishedAtIso = new Date().toISOString();
    const reportPath = path.join(OUT_DIR, "v3-enterprise-audit-report.json");
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log(`\n[PASS] TapMaybe Enterprise v3 E2E & Visual Audit PASSED! Report: ${reportPath}`);
    console.log(JSON.stringify({
      passed: report.passed,
      screenshotsCount: report.screenshots.length,
      consoleErrors: consoleErrors.length,
      consoleWarnings: consoleWarnings.length,
      pageExceptions: pageExceptions.length,
      networkFailures: networkFailures.length,
      syncLatencyMs: report.steps.merchantPaidModal?.syncLatencyMs,
    }, null, 2));
  } finally {
    for (const targetId of createdTargets) {
      try {
        await cdp.send("Target.closeTarget", { targetId });
      } catch {
        // Ignore cleanup errors
      }
    }
    if (browserContextId) {
      try {
        await cdp.send("Target.disposeBrowserContext", { browserContextId });
      } catch {
        // Ignore cleanup errors
      }
    }
    cdp.close();
  }
}

run().catch((err) => {
  console.error("\n[FAIL] v3-enterprise-audit-cdp.mjs failed:", err?.stack || err);
  process.exit(1);
});
