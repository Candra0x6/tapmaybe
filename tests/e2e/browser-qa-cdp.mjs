#!/usr/bin/env node
/**
 * TapMaybe Wave 2.4 — Cold-Start Headless Brave CDP E2E & Visual Diff Capture
 *
 * Uses an isolated incognito BrowserContext on Brave CDP (:9222) so zero existing
 * tabs (especially media/YouTube tabs) are ever touched or closed.
 *
 * Usage:
 *   BASE_URL=http://127.0.0.1:3098 node tests/e2e/browser-qa-cdp.mjs
 */
import fs from "node:fs";
import path from "node:path";

const CDP_HTTP = (process.env.CDP_HTTP || "http://127.0.0.1:9222").replace(/\/+$/, "");
const BASE_URL = (process.env.BASE_URL || "http://127.0.0.1:3098").replace(/\/+$/, "");
const OUT_DIR = path.resolve(
  process.env.OUT_DIR || "docs/02-dev/qa-screenshots",
);
const MAX_TAPS = Number(process.env.MAX_TAPS || 10);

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
              entry.reject(new Error(`CDP ${entry.method}: ${JSON.stringify(msg.error)}`));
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
    const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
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
    throw new Error(`Brave CDP unreachable at ${CDP_HTTP}/json/version (${versionRes.status})`);
  }
  const versionInfo = await versionRes.json();
  const cdp = new CdpClient(versionInfo.webSocketDebuggerUrl);
  await cdp.connect();

  let browserContextId = null;
  let targetId = null;
  let sessionId = null;

  const consoleErrors = [];
  const consoleWarnings = [];
  const pageExceptions = [];
  const networkFailures = [];
  const report = {
    baseUrl: BASE_URL,
    startedAtIso: new Date().toISOString(),
    viewports: {},
    fontsLoaded: [],
    initialState: {},
    reducedMotionCheck: {},
    taps: [],
    outcomesObserved: {
      free_rebate: false,
      stock_bonus: false,
      normal_paid: false,
    },
    menuSwitchChecks: {},
    topUpCheck: {},
    proofDrawerCheck: {},
    l1AnchorCheck: {},
    walletModalCheck: {},
    screenshots: [],
    consoleErrors,
    consoleWarnings,
    pageExceptions,
    networkFailures,
  };

  async function evalJs(expression) {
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
        `Runtime.evaluate exception: ${JSON.stringify(res.exceptionDetails)}`,
      );
    }
    return res.result?.value;
  }

  async function setViewport(width, height, mobile = false, deviceScaleFactor = 1) {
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
    await sleep(350);
  }

  async function snap(filename) {
    const { data } = await cdp.send(
      "Page.captureScreenshot",
      {
        format: "png",
        fromSurface: true,
      },
      sessionId,
    );
    const fullPath = path.join(OUT_DIR, filename);
    fs.writeFileSync(fullPath, Buffer.from(data, "base64"));
    report.screenshots.push(fullPath);
    console.log(`[snap] Saved ${fullPath}`);
    return fullPath;
  }

  async function waitFor(predicateJs, timeoutMs = 20000, pollMs = 200) {
    const deadline = Date.now() + timeoutMs;
    let lastVal = null;
    while (Date.now() < deadline) {
      lastVal = await evalJs(predicateJs);
      if (lastVal) return lastVal;
      await sleep(pollMs);
    }
    throw new Error(`Timed out after ${timeoutMs}ms waiting for predicate (last=${JSON.stringify(lastVal)})`);
  }

  try {
    // Isolated incognito browser context — never touches existing user tabs
    const ctx = await cdp.send("Target.createBrowserContext", {
      disposeOnDetach: true,
    });
    browserContextId = ctx.browserContextId;

    const target = await cdp.send("Target.createTarget", {
      url: "about:blank",
      browserContextId,
      width: 1440,
      height: 900,
    });
    targetId = target.targetId;

    const attached = await cdp.send("Target.attachToTarget", {
      targetId,
      flatten: true,
    });
    sessionId = attached.sessionId;

    await cdp.send("Page.enable", {}, sessionId);
    await cdp.send("Runtime.enable", {}, sessionId);
    await cdp.send("Network.enable", {}, sessionId);
    await cdp.send("Log.enable", {}, sessionId);

    cdp.on("Runtime.consoleAPICalled", (params, sid) => {
      if (sid !== sessionId) return;
      const text = (params.args || [])
        .map((a) => a.value ?? a.description ?? a.type)
        .join(" ");
      if (params.type === "error") {
        consoleErrors.push({ type: "console.error", text });
      } else if (
        params.type === "warning" &&
        /hydrat|mismatch|did not match/i.test(text)
      ) {
        consoleWarnings.push({ type: "hydration.warning", text });
      }
    });

    cdp.on("Runtime.exceptionThrown", (params, sid) => {
      if (sid !== sessionId) return;
      pageExceptions.push({
        text: params.exceptionDetails?.text || "exception",
        description: params.exceptionDetails?.exception?.description || "",
      });
    });

    cdp.on("Log.entryAdded", (params, sid) => {
      if (sid !== sessionId) return;
      if (params.entry?.level === "error") {
        consoleErrors.push({
          type: `log.${params.entry.source}`,
          text: params.entry.text,
          url: params.entry.url,
        });
      }
    });

    cdp.on("Network.responseReceived", (params, sid) => {
      if (sid !== sessionId) return;
      if (params.response?.status >= 400) {
        networkFailures.push({
          url: params.response.url,
          status: params.response.status,
          statusText: params.response.statusText,
        });
      }
    });

    // ------------------------------------------------------------------------
    // 1. Navigate to cold-start POS at 1440x900
    // ------------------------------------------------------------------------
    await setViewport(1440, 900, false, 1);
    console.log(`[nav] Loading ${BASE_URL} in isolated incognito context...`);
    await cdp.send("Page.navigate", { url: BASE_URL }, sessionId);

    // Wait for fonts + /api/state hydration + Tap Virtual Card button enabled
    await waitFor(
      `
      await document.fonts.ready;
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('Tap Virtual Card'));
      return Boolean(btn && !btn.disabled && document.body.innerText.includes('Shielded Checkout Ready'));
      `,
      20000,
      250,
    );
    await sleep(600);

    // Inspect fonts & initial state
    report.fontsLoaded = await evalJs(`
      await document.fonts.ready;
      return Array.from(new Set(
        Array.from(document.fonts)
          .filter(f => f.status === 'loaded')
          .map(f => f.family.replace(/^["']|["']$/g, ''))
      ));
    `);

    const inspectViewport = async (label) => {
      const m = await evalJs(`
        const doc = document.documentElement;
        const bodyText = document.body.innerText;
        const tapBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('Tap Virtual Card'));
        const cardEl = document.querySelector('[role="button"][aria-label*="Tap Virtual Card"]');
        const navEl = document.querySelector('nav[aria-label="TapMaybe POS Navigation"]');
        const poolSection = document.querySelector('section[aria-label="Merchant Reward Pool"]');
        const radios = Array.from(document.querySelectorAll('[role="radio"]')).map(r => ({
          text: r.textContent.trim().replace(/\\s+/g, ' '),
          checked: r.getAttribute('aria-checked'),
          rect: r.getBoundingClientRect().toJSON(),
        }));
        const blurEls = Array.from(document.querySelectorAll('*')).filter(el => {
          const cs = getComputedStyle(el);
          return cs.backdropFilter && cs.backdropFilter !== 'none';
        }).length;
        return {
          innerWidth: window.innerWidth,
          innerHeight: window.innerHeight,
          scrollWidth: doc.scrollWidth,
          scrollHeight: doc.scrollHeight,
          overflowX: doc.scrollWidth > window.innerWidth,
          fitsOneViewportHeight: doc.scrollHeight <= window.innerHeight + 2,
          blurEls,
          navRect: navEl ? navEl.getBoundingClientRect().toJSON() : null,
          cardRect: cardEl ? cardEl.getBoundingClientRect().toJSON() : null,
          tapBtnRect: tapBtn ? tapBtn.getBoundingClientRect().toJSON() : null,
          tapBtnText: tapBtn ? tapBtn.textContent.trim() : null,
          poolText: poolSection ? poolSection.innerText.replace(/\\s+/g, ' ').slice(0, 220) : null,
          radios,
          hasNetflixText: /netflix/i.test(bodyText),
          hasShieldedReady: bodyText.includes('Shielded Checkout Ready'),
        };
      `);
      report.viewports[label] = m;
      console.log(
        `[viewport:${label}] ${m.innerWidth}x${m.innerHeight} | scroll=${m.scrollWidth}x${m.scrollHeight} | overflowX=${m.overflowX} | blurEls=${m.blurEls} | tapBtnBottom=${m.tapBtnRect ? Math.round(m.tapBtnRect.bottom) : 'n/a'}`,
      );
      return m;
    };

    const m1440 = await inspectViewport("1440x900");
    report.initialState = await evalJs(`
      const cardEl = document.querySelector('[role="button"][aria-label*="Tap Virtual Card"]');
      const poolEl = document.querySelector('section[aria-label="Merchant Reward Pool"]');
      const h1 = document.querySelector('h1');
      const bodyCs = getComputedStyle(document.body);
      const h1Cs = h1 ? getComputedStyle(h1) : null;
      return {
        cardText: cardEl ? cardEl.innerText.replace(/\\s+/g, ' ') : null,
        poolText: poolEl ? poolEl.innerText.replace(/\\s+/g, ' ') : null,
        bodyFont: bodyCs.fontFamily,
        bodyBg: bodyCs.backgroundColor,
        h1Font: h1Cs ? h1Cs.fontFamily : null,
        h1Weight: h1Cs ? h1Cs.fontWeight : null,
      };
    `);
    await snap("pos-idle-1440.png");

    // ------------------------------------------------------------------------
    // 2. 1280x800 idle screenshot & overflow check
    // ------------------------------------------------------------------------
    await setViewport(1280, 800, false, 1);
    await inspectViewport("1280x800");
    await snap("pos-idle-1280.png");

    // ------------------------------------------------------------------------
    // 3. 390x844 mobile idle screenshot & above-the-fold CTA check
    // ------------------------------------------------------------------------
    await setViewport(390, 844, true, 2);
    await inspectViewport("390x844");
    await snap("pos-idle-mobile-390.png");

    // ------------------------------------------------------------------------
    // 4. prefers-reduced-motion: reduce check
    // ------------------------------------------------------------------------
    await setViewport(1440, 900, false, 1);
    await cdp.send(
      "Emulation.setEmulatedMedia",
      {
        features: [{ name: "prefers-reduced-motion", value: "reduce" }],
      },
      sessionId,
    );
    await sleep(150);
    report.reducedMotionCheck = await evalJs(`
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const ping = document.querySelector('.animate-ping');
      const pingCs = ping ? getComputedStyle(ping) : null;
      return {
        mediaMatches: mq,
        pingAnimationDuration: pingCs ? pingCs.animationDuration : null,
      };
    `);
    await cdp.send("Emulation.setEmulatedMedia", { features: [] }, sessionId);

    // ------------------------------------------------------------------------
    // 5. LIVE 1-CLICK JUDGE TAP + MULTI-TAP LOOP FOR ALL 3 VRF OUTCOMES
    // ------------------------------------------------------------------------
    async function readCardUsdcBalance() {
      const txt = await evalJs(`
        const cardEl = document.querySelector('[role="button"][aria-label*="Tap Virtual Card"], [role="button"][aria-label*="Balance too low"]');
        return cardEl ? cardEl.innerText : '';
      `);
      return parseUsd(txt);
    }

    async function doTopUp() {
      const before = await readCardUsdcBalance();
      const t0 = performance.now();
      const clicked = await evalJs(`
        const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('Top Up Test USDC'));
        if (!btn) return false;
        btn.click();
        return true;
      `);
      if (!clicked) {
        throw new Error("Could not find + Top Up Test USDC button");
      }
      await waitFor(
        `
        const cardEl = document.querySelector('[role="button"][aria-label*="Tap Virtual Card"], [role="button"][aria-label*="Balance too low"]');
        const m = (cardEl ? cardEl.innerText : '').match(/\\$([0-9]+\\.[0-9]+)/);
        const cur = m ? Number(m[1]) : 0;
        return cur >= ${((before ?? 0) + 24.99).toFixed(2)};
        `,
        15000,
        150,
      );
      const elapsedMs = Math.round(performance.now() - t0);
      const after = await readCardUsdcBalance();
      console.log(`[topup] $${before?.toFixed(2)} -> $${after?.toFixed(2)} in ${elapsedMs}ms`);
      return { before, after, delta: Number(((after ?? 0) - (before ?? 0)).toFixed(2)), elapsedMs };
    }

    async function selectMenuItem(displayName) {
      const ok = await evalJs(`
        const btn = Array.from(document.querySelectorAll('[role="radio"]')).find(b => b.textContent && b.textContent.includes(${JSON.stringify(displayName)}));
        if (!btn) return false;
        btn.click();
        return true;
      `);
      if (!ok) throw new Error(`Menu item not found: ${displayName}`);
      await sleep(200);
      return await evalJs(`
        const tapBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('Tap Virtual Card'));
        if (tapBtn) return tapBtn.textContent.trim();
        const fallbackBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('Top Up Test USDC (+$25.00)'));
        return fallbackBtn ? fallbackBtn.textContent.trim() : null;
      `);
    }

    async function clickTapAndInspect(tapIndex) {
      const prevReceiptLabel = await evalJs(`
        const art = document.querySelector('article[aria-label^="Receipt "]');
        return art ? art.getAttribute('aria-label') : null;
      `);

      const t0 = performance.now();
      const clicked = await evalJs(`
        const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('Tap Virtual Card'));
        if (!btn || btn.disabled) return false;
        btn.click();
        return true;
      `);
      if (!clicked) {
        throw new Error(`Tap Virtual Card button not clickable on tap #${tapIndex}`);
      }

      // Wait for reveal button "Order Again / Tap Again" AND new receipt
      await waitFor(
        `
        const againBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('Order Again / Tap Again'));
        const art = document.querySelector('article[aria-label^="Receipt "]');
        const label = art ? art.getAttribute('aria-label') : null;
        return Boolean(againBtn && art && label !== ${JSON.stringify(prevReceiptLabel)});
        `,
        25000,
        150,
      );
      const wallMs = Math.round(performance.now() - t0);
      await sleep(650); // Let receipt slide-in & reveal animations complete cleanly

      const info = await evalJs(`
        const stage = document.querySelector('section[aria-label="Shielded Checkout Stage"]');
        const stageText = stage ? stage.innerText : '';
        const art = document.querySelector('article[aria-label^="Receipt "]');
        const receiptText = art ? art.innerText : '';
        const qrLink = art ? art.querySelector('a[aria-label="Open Solana Devnet Explorer proof from QR code"]') : null;
        const qrSvg = qrLink ? qrLink.querySelector('svg') : null;
        const verifyLink = art ? Array.from(art.querySelectorAll('a')).find(a => a.textContent && a.textContent.includes('Verify VRF on Explorer')) : null;
        const cardEl = document.querySelector('[role="button"][aria-label*="Tap Virtual Card"], [role="button"][aria-label*="Balance too low"]');
        const poolEl = document.querySelector('section[aria-label="Merchant Reward Pool"]');

        let outcome = 'unknown';
        if (stageText.includes('100% FREE')) outcome = 'free_rebate';
        else if (stageText.includes('BONUS ADDED!')) outcome = 'stock_bonus';
        else if (stageText.includes('Paid Privately')) outcome = 'normal_paid';

        let stockTicker = null;
        if (stageText.includes('NVDAx BONUS ADDED!')) stockTicker = 'NVDAx';
        else if (stageText.includes('NETx BONUS ADDED!')) stockTicker = 'NETx';

        const latencyMatch = receiptText.match(/([0-9]+(?:\\.[0-9]+)?\\s*(?:ms|s))\\b/);
        const rollMatch = receiptText.match(/Roll #([0-9]+)\\/100/);

        return {
          outcome,
          stockTicker,
          receiptLabel: art ? art.getAttribute('aria-label') : null,
          hasQrSvg: Boolean(qrSvg && qrSvg.querySelectorAll('path').length > 0),
          explorerHref: verifyLink ? verifyLink.getAttribute('href') : null,
          latencyText: latencyMatch ? latencyMatch[1] : null,
          vrfRoll: rollMatch ? Number(rollMatch[1]) : null,
          stageSnippet: stageText.replace(/\\s+/g, ' ').slice(0, 260),
          receiptSnippet: receiptText.replace(/\\s+/g, ' ').slice(0, 320),
          cardBalanceText: cardEl ? cardEl.innerText.replace(/\\s+/g, ' ').slice(0, 160) : null,
          poolText: poolEl ? poolEl.innerText.replace(/\\s+/g, ' ').slice(0, 140) : null,
        };
      `);

      const record = { tapIndex, wallMs, ...info };
      report.taps.push(record);
      console.log(
        `[tap #${tapIndex}] outcome=${info.outcome}${info.stockTicker ? `(${info.stockTicker})` : ''} | roll=${info.vrfRoll} | uiLatency=${info.latencyText} | wall=${wallMs}ms | qr=${info.hasQrSvg} | link=${info.explorerHref}`,
      );

      if (info.outcome === "free_rebate" && !report.outcomesObserved.free_rebate) {
        report.outcomesObserved.free_rebate = true;
        await snap("pos-outcome-free-1440.png");
      } else if (info.outcome === "stock_bonus" && !report.outcomesObserved.stock_bonus) {
        report.outcomesObserved.stock_bonus = true;
        await snap("pos-outcome-stock-1440.png");
      } else if (info.outcome === "normal_paid" && !report.outcomesObserved.normal_paid) {
        report.outcomesObserved.normal_paid = true;
        await snap("pos-outcome-normal-1440.png");
      }

      return record;
    }

    // Tap #1: 1-Click Judge Test directly on default Iced Latte ($5.00)!
    await clickTapAndInspect(1);

    // Click "Order Again / Tap Again" to verify 1-second repeat loop
    await evalJs(`
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('Order Again / Tap Again'));
      if (btn) btn.click();
    `);
    await sleep(250);

    // Switch to Matcha Latte ($6.00)
    const matchaCta = await selectMenuItem("Matcha Latte");
    report.menuSwitchChecks.matcha = matchaCta;
    console.log(`[menu] Matcha Latte CTA: ${matchaCta}`);
    await clickTapAndInspect(2);

    // Directly click Butter Croissant ($4.00) WHILE reveal is showing to test active reveal reset!
    const croissantCta = await selectMenuItem("Butter Croissant");
    report.menuSwitchChecks.croissantFromReveal = croissantCta;
    console.log(`[menu] Butter Croissant CTA (reset from reveal): ${croissantCta}`);
    await clickTapAndInspect(3);

    // Switch back to Iced Latte ($5.00) and loop until all 3 outcomes observed (max MAX_TAPS)
    const latteCta = await selectMenuItem("Iced Latte");
    report.menuSwitchChecks.icedLatte = latteCta;

    let tapCount = 3;
    while (
      tapCount < MAX_TAPS &&
      !(
        report.outcomesObserved.free_rebate &&
        report.outcomesObserved.stock_bonus &&
        report.outcomesObserved.normal_paid
      )
    ) {
      // Check balance before next tap; top up if <= $6.00
      const bal = await readCardUsdcBalance();
      if (bal !== null && bal <= 6.0) {
        const topupRes = await doTopUp();
        if (!report.topUpCheck.elapsedMs) {
          report.topUpCheck = topupRes;
        }
      }
      // Make sure we are in Ready state
      const isReady = await evalJs(`
        return Boolean(Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('Tap Virtual Card')));
      `);
      if (!isReady) {
        await evalJs(`
          const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('Order Again / Tap Again'));
          if (btn) btn.click();
        `);
        await sleep(200);
      }
      // Alternate menu items slightly for coverage
      const cycleItems = ["Iced Latte", "Matcha Latte", "Butter Croissant"];
      await selectMenuItem(cycleItems[tapCount % cycleItems.length]);
      tapCount += 1;
      await clickTapAndInspect(tapCount);
    }

    // ------------------------------------------------------------------------
    // 6. Wait for L1 Proof Anchored on the latest receipt
    // ------------------------------------------------------------------------
    console.log("[l1] Polling DOM for 'L1 Proof Anchored' badge on latest receipt...");
    const l1Start = performance.now();
    try {
      await waitFor(
        `
        const aside = document.querySelector('aside[aria-label="Digital Thermal Receipt and On-Chain Proof"]');
        return Boolean(aside && aside.innerText.includes('L1 Proof Anchored'));
        `,
        22000,
        350,
      );
      const l1Info = await evalJs(`
        const art = document.querySelector('article[aria-label^="Receipt "]');
        const verifyLink = art ? Array.from(art.querySelectorAll('a')).find(a => a.textContent && a.textContent.includes('Verify VRF on Explorer')) : null;
        return {
          anchored: true,
          explorerUrl: verifyLink ? verifyLink.getAttribute('href') : null,
          receiptLabel: art ? art.getAttribute('aria-label') : null,
        };
      `);
      report.l1AnchorCheck = {
        ...l1Info,
        waitedMs: Math.round(performance.now() - l1Start),
      };
      console.log(`[l1] Anchored in ${report.l1AnchorCheck.waitedMs}ms -> ${l1Info.explorerUrl}`);
    } catch (err) {
      report.l1AnchorCheck = {
        anchored: false,
        error: String(err),
      };
      console.warn(`[l1] Did not see L1 Proof Anchored within timeout: ${err}`);
    }

    // ------------------------------------------------------------------------
    // 7. Explicit + Top Up Test USDC verification (verify stopPropagation & +$25)
    // ------------------------------------------------------------------------
    if (!report.topUpCheck.elapsedMs) {
      // Reset to Ready first so accidental tap would be immediately obvious
      await evalJs(`
        const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('Order Again / Tap Again'));
        if (btn) btn.click();
      `);
      await sleep(250);
      const receiptCountBefore = await evalJs(`
        return document.querySelectorAll('aside button').length;
      `);
      const topupRes = await doTopUp();
      await sleep(400);
      const stillReady = await evalJs(`
        return Boolean(Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('Tap Virtual Card')));
      `);
      const receiptCountAfter = await evalJs(`
        return document.querySelectorAll('aside button').length;
      `);
      report.topUpCheck = {
        ...topupRes,
        triggeredAccidentalTap: !stillReady || receiptCountAfter !== receiptCountBefore,
      };
    }

    // ------------------------------------------------------------------------
    // 8. Expand "On-Chain Proof & Stack" Drawer & Capture Screenshot
    // ------------------------------------------------------------------------
    await evalJs(`
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('On-Chain Proof & Stack'));
      if (btn && btn.getAttribute('aria-expanded') !== 'true') btn.click();
    `);
    await sleep(350);
    report.proofDrawerCheck = await evalJs(`
      const aside = document.querySelector('aside[aria-label="Digital Thermal Receipt and On-Chain Proof"]');
      const txt = aside ? aside.innerText : '';
      const links = aside ? Array.from(aside.querySelectorAll('a[href*="explorer.solana.com"]')).map(a => a.getAttribute('href')) : [];
      return {
        expanded: txt.includes('Program ID') && txt.includes('platformFeeAccount Vault'),
        hasProgramId: txt.includes('Program ID'),
        hasRelayer: txt.includes('Relayer Wallet'),
        hasFeeVault: txt.includes('platformFeeAccount Vault'),
        hasRewardPool: txt.includes('Reward Pool PDA'),
        hasNvdaxNvidia: txt.includes('NVDAx Mint (NVIDIA)'),
        hasNetxCloudflare: txt.includes('NETx Mint (Cloudflare)'),
        explorerLinkCount: links.length,
      };
    `);
    await evalJs(`window.scrollTo(0, document.documentElement.scrollHeight);`);
    await sleep(250);
    await snap("pos-proof-drawer-1440.png");
    await evalJs(`window.scrollTo(0, 0);`);
    await sleep(200);

    // ------------------------------------------------------------------------
    // 9. Open Connect Wallet Modal (Verify Pure-White Light Mode, NOT dark purple)
    // ------------------------------------------------------------------------
    await evalJs(`
      const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent && b.textContent.includes('Connect Wallet'));
      if (btn) btn.click();
    `);
    await waitFor(
      `return Boolean(document.querySelector('.wallet-adapter-modal-wrapper'));`,
      5000,
      100,
    );
    await sleep(350);
    report.walletModalCheck = await evalJs(`
      const wrap = document.querySelector('.wallet-adapter-modal-wrapper');
      const modal = document.querySelector('.wallet-adapter-modal');
      const title = document.querySelector('.wallet-adapter-modal-title');
      const wrapCs = wrap ? getComputedStyle(wrap) : null;
      const modalCs = modal ? getComputedStyle(modal) : null;
      const titleCs = title ? getComputedStyle(title) : null;
      return {
        visible: Boolean(wrap),
        wrapperBg: wrapCs ? wrapCs.backgroundColor : null,
        wrapperBorderRadius: wrapCs ? wrapCs.borderRadius : null,
        titleColor: titleCs ? titleCs.color : null,
        backdropBg: modalCs ? modalCs.backgroundColor : null,
        isLightModeWhite: wrapCs ? wrapCs.backgroundColor === 'rgb(255, 255, 255)' : false,
      };
    `);
    console.log(
      `[wallet-modal] visible=${report.walletModalCheck.visible} | bg=${report.walletModalCheck.wrapperBg} | radius=${report.walletModalCheck.wrapperBorderRadius} | isLightWhite=${report.walletModalCheck.isLightModeWhite}`,
    );
    await snap("pos-wallet-modal-1440.png");

    // Close modal cleanly
    await evalJs(`
      const closeBtn = document.querySelector('.wallet-adapter-modal-button-close');
      if (closeBtn) closeBtn.click();
    `);
    await sleep(250);

    report.finishedAtIso = new Date().toISOString();
    const resultsPath = path.join(OUT_DIR, "e2e-results.json");
    fs.writeFileSync(resultsPath, JSON.stringify(report, null, 2));
    console.log(`\n[done] Wrote E2E report to ${resultsPath}`);
    console.log(
      `[summary] taps=${report.taps.length} | free=${report.outcomesObserved.free_rebate} | stock=${report.outcomesObserved.stock_bonus} | normal=${report.outcomesObserved.normal_paid} | consoleErrors=${consoleErrors.length} | pageExceptions=${pageExceptions.length} | networkFailures=${networkFailures.length}`,
    );

    if (consoleErrors.length > 0 || pageExceptions.length > 0 || networkFailures.length > 0) {
      console.error("[FAIL] Runtime/Network errors detected:", {
        consoleErrors,
        pageExceptions,
        networkFailures,
      });
      process.exitCode = 1;
    }
  } finally {
    if (targetId) {
      try {
        await cdp.send("Target.closeTarget", { targetId });
      } catch {}
    }
    if (browserContextId) {
      try {
        await cdp.send("Target.disposeBrowserContext", { browserContextId });
      } catch {}
    }
    cdp.close();
  }
}

run().catch((err) => {
  console.error("[browser-qa-cdp] FATAL:", err);
  process.exit(1);
});
