// How fast the phone app opens (Dec 3, 2026): a real server (the fake Claude Code, 300 made-up chats) and
// Playwright's Chromium at a phone's size with its CPU slowed 4x and a slow mobile network. The first open pairs
// and fills the phone's cache; the repeat open must draw the chat list in under 1000 ms (DESIGN.md "The phone").
// usage: node tools/phone-perf.cjs [--url https://<server>]   (with --url it measures a real server you have paired
//        in a Chromium profile of its own; without, it starts a local test server)
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright-core');
const { startTestServer } = require('../test/helpers/server.cjs');

const BUDGET_MS = 1000;
async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-perf-'));
  const home = path.join(tmp, 'home'); const proj = path.join(home, '.claude', 'projects', '-tmp-demo');
  fs.mkdirSync(proj, { recursive: true }); fs.mkdirSync(path.join(tmp, 'data'), { recursive: true });
  fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}');
  const t0 = Date.UTC(2026, 10, 1);
  for (let i = 0; i < 300; i += 1) { // 300 made-up chats with real-looking titles
    const id = `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
    const at = new Date(t0 + i * 3600e3).toISOString();
    fs.writeFileSync(path.join(proj, id + '.jsonl'),
      JSON.stringify({ type: 'user', message: { role: 'user', content: `Made-up chat number ${i}: check the release notes and the build` }, uuid: id, timestamp: at, sessionId: id, cwd: '/tmp/demo', isSidechain: false }) + '\n'
      + JSON.stringify({ type: 'assistant', message: { role: 'assistant', model: 'fake', content: [{ type: 'text', text: 'Done.' }] }, uuid: id.replace(/0$/, '1'), timestamp: at, sessionId: id, cwd: '/tmp/demo', isSidechain: false }) + '\n');
  }
  const srv = await startTestServer({ reuse: { tmp } });
  const browser = await chromium.launch({ channel: 'chromium' });
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await page.goto(`http://127.0.0.1:${srv.port}/`);
    await page.fill('.tm-pair .tm-code', srv.pairCode()); await page.click('.tm-pair button[type="submit"]');
    await page.waitForSelector('#chats .chat', { timeout: 20000 });
    const first = await page.evaluate(() => { const e = performance.getEntriesByName('tm-first-list')[0]; return e ? Math.round(e.startTime) : null; });
    await page.evaluate(() => navigator.serviceWorker && navigator.serviceWorker.ready);
    await page.waitForTimeout(2000); // the worker's cache and the list snapshot are written
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
    const times = [];
    for (let i = 0; i < 3; i += 1) {
      await page.reload();
      await page.waitForSelector('#chats .chat', { timeout: 10000 });
      times.push(await page.evaluate(() => { const e = performance.getEntriesByName('tm-first-list')[0]; return e ? Math.round(e.startTime) : null; }));
    }
    const controlled = await page.evaluate(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller));
    const rows = await page.evaluate(() => document.querySelectorAll('#chats .chat').length);
    const worst = Math.max(...times);
    console.log(`FIRST open (pairing, nothing cached): list at ${first} ms`);
    console.log(`REPEAT opens (CPU 4x slower, 150 ms latency, 1.6 Mbps): list at ${times.join(', ')} ms; worst ${worst} ms (budget ${BUDGET_MS})`);
    console.log(`service worker in control: ${controlled}; rows drawn: ${rows}`);
    const ok = controlled && worst < BUDGET_MS;
    console.log(ok ? 'PASS' : 'FAIL');
    process.exitCode = ok ? 0 : 1;
  } finally { await browser.close(); await srv.stop(); }
}
main().catch((e) => { console.error(e); process.exit(2); });
