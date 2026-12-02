// The phone's side (Dec 3, 2026): the page the server serves, in a real browser (Playwright's Chromium at a phone's
// size, touch), against a real server with the fake Claude Code: pairing, the list, a chat, sheets, a dropped link,
// another device taking over, a new build. Runs only with TM_E2E=1 (it starts a browser).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startTestServer, sleep, freePort } = require('./helpers/server.cjs');

const E2E = !!process.env.TM_E2E;
const CHAT = 'claude:0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const PHASE1_OUT = ['browsers', 'browserConnect', 'browserAllow', 'browserAskSites', 'browserForgetSite', 'onBrowsers', 'voiceType', 'speakLast', 'stopSpeaking', 'reveal', 'revealFile', 'openFile', 'saveAttachment', 'pathOf'];

let chromium = null; let browser = null;
test.before(async () => { if (!E2E) return; ({ chromium } = require('playwright-core')); browser = await chromium.launch({ channel: 'chromium' }); }); // the installed Chromium build (no separate headless shell)
test.after(async () => { if (browser) await browser.close(); });

async function phone(srv) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(String(e && e.message || e)));
  await page.goto(`http://127.0.0.1:${srv.port}/`);
  return { ctx, page, errors };
}
async function pairIn(page, srv, name = 'Test phone') {
  await page.waitForSelector('.tm-pair .tm-code', { timeout: 10000 });
  await page.fill('.tm-pair .tm-code', srv.pairCode());
  await page.fill('.tm-pair input[name="name"]', name);
  await page.click('.tm-pair button[type="submit"]');
  await page.waitForSelector('.tm-pair', { state: 'detached', timeout: 10000 });
  await page.waitForSelector(`#chats .chat[data-key="${CHAT}"]`, { timeout: 15000 });
}
const openChat = async (page) => { await page.click(`#chats .chat[data-key="${CHAT}"]`); await page.waitForFunction(() => document.documentElement.dataset.screen === 'chat'); };

test('the phone client offers the desktop calls, minus the ones phase 1 leaves out', { skip: !E2E && 'set TM_E2E=1' }, async () => {
  const srv = await startTestServer();
  const { ctx, page } = await phone(srv);
  try {
    const keys = await page.evaluate(() => Object.keys(window.multi));
    const preload = fs.readFileSync(path.join(__dirname, '..', 'src', 'preload.js'), 'utf8');
    const desktop = [...preload.matchAll(/^\s+(\w+): /gm)].map((m) => m[1]);
    assert.ok(desktop.length > 50, 'read the preload');
    assert.deepEqual(desktop.filter((k) => !PHASE1_OUT.includes(k) && !keys.includes(k)), [], 'every desktop call the phone needs');
    assert.deepEqual(PHASE1_OUT.filter((k) => keys.includes(k)), [], 'none of the left-out ones');
    assert.equal(await page.evaluate(() => window.multi.where), 'server');
  } finally { await ctx.close(); await srv.stop(); }
});

test('pairs, shows the list, opens a chat, and a menu sheet closes with back', { skip: !E2E && 'set TM_E2E=1' }, async () => {
  const srv = await startTestServer();
  const { ctx, page, errors } = await phone(srv);
  try {
    await pairIn(page, srv);
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('phone') && document.documentElement.dataset.screen), 'list');
    await openChat(page);
    await page.waitForFunction(() => document.querySelector('#log') && /garden shed/.test(document.querySelector('#log').innerText));
    await page.click('#chat-more');
    await page.waitForSelector('.tm-sheet .tm-item');
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('.tm-sheet .tm-item')].some((b) => /Pin to top/.test(b.textContent))));
    await page.goBack();
    await page.waitForFunction(() => !document.querySelector('.tm-layer:not(.leaving)'));
    assert.equal(await page.evaluate(() => document.documentElement.dataset.screen), 'chat');
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); await srv.stop(); }
});

test('send while offline keeps the draft; the bar goes when the server is back', { skip: !E2E && 'set TM_E2E=1' }, async () => {
  const port = await freePort();
  const srv = await startTestServer({ port });
  let back = null;
  const { ctx, page } = await phone(srv);
  try {
    await pairIn(page, srv);
    await openChat(page);
    await srv.stop();
    await page.waitForSelector('.tm-offline', { timeout: 5000 });
    await page.fill('#input', 'keep me');
    await page.press('#input', 'Enter');
    await sleep(11000);
    assert.equal(await page.inputValue('#input'), 'keep me');
    back = await startTestServer({ reuse: srv, port });
    await page.waitForSelector('.tm-offline', { state: 'detached', timeout: 12000 });
  } finally { await ctx.close(); if (back) await back.stop(); }
});

test('a call lost mid-flight is not sent twice', { skip: !E2E && 'set TM_E2E=1' }, async () => {
  const argvFile = path.join(os.tmpdir(), 'tm-net-argv-' + Date.now() + '.jsonl');
  const srv = await startTestServer({ env: { TM_FAKE_ARGV_FILE: argvFile } });
  const { ctx, page } = await phone(srv);
  try {
    let sendId = null; let dropped = false;
    await page.routeWebSocket(/\/ws$/, (ws) => {
      const server = ws.connectToServer();
      ws.onMessage((msg) => { const m = JSON.parse(String(msg)); if (!dropped && m.t === 'call' && m.m === 'send') sendId = m.id; server.send(msg); });
      server.onMessage((msg) => {
        const m = JSON.parse(String(msg));
        if (!dropped && sendId != null && m.t === 'ret' && m.id === sendId) { dropped = true; ws.close(); return; } // the answer never arrives
        ws.send(msg);
      });
    });
    await page.reload();
    await pairIn(page, srv);
    await page.click('#new'); await page.waitForFunction(() => document.documentElement.dataset.screen === 'chat');
    await page.fill('#input', 'only once');
    await page.press('#input', 'Enter');
    await page.waitForFunction(() => [...document.querySelectorAll('.tm-toast')].some((t) => /dropped while sending/.test(t.textContent)), null, { timeout: 8000 });
    assert.equal(await page.inputValue('#input'), '', 'not put back: it may have arrived');
    await sleep(4000);
    const starts = fs.existsSync(argvFile) ? fs.readFileSync(argvFile, 'utf8').trim().split('\n').filter(Boolean).length : 0;
    assert.equal(starts, 1, 'one run, not two');
  } finally { await ctx.close(); await srv.stop(); }
});

test('the snapshot paints the list before the socket is ready', { skip: !E2E && 'set TM_E2E=1' }, async () => {
  const srv = await startTestServer();
  const { ctx, page } = await phone(srv);
  try {
    await pairIn(page, srv);
    await sleep(1500); // the snapshot is written a second after the last change
    await page.routeWebSocket(/\/ws$/, (ws) => {
      const server = ws.connectToServer();
      ws.onMessage((msg) => server.send(msg));
      server.onMessage((msg) => { if (/"t":"hello"/.test(String(msg))) setTimeout(() => ws.send(msg), 2000); else ws.send(msg); });
    });
    await page.reload();
    await page.waitForSelector(`#chats .chat[data-key="${CHAT}"]`, { timeout: 1500 });
    const at = await page.evaluate(() => { const e = performance.getEntriesByName('tm-first-list')[0]; return e ? e.startTime : null; });
    assert.ok(at != null && at < 500, `the list painted at ${at} ms`);
  } finally { await ctx.close(); await srv.stop(); }
});

test('a stale sheet closes when another device takes over, and Use here takes it back', { skip: !E2E && 'set TM_E2E=1' }, async () => {
  const srv = await startTestServer();
  const { ctx, page } = await phone(srv);
  try {
    await pairIn(page, srv);
    await openChat(page);
    await page.click('#chat-more'); await page.waitForSelector('.tm-sheet .tm-item');
    const other = await srv.client({ device: await srv.pair('laptop') });
    await other.waitFor((m) => m.t === 'ready' && m.active, 8000, 'the laptop in charge');
    await page.waitForSelector('.tm-away', { timeout: 8000 });
    assert.equal(await page.evaluate(() => !!document.querySelector('.tm-layer:not(.leaving) .tm-sheet')), false, 'the sheet is gone');
    await page.click('.tm-away .tm-act.primary');
    await other.waitFor((m) => m.t === 'inactive', 8000, 'the laptop told');
    await page.waitForSelector('.tm-away', { state: 'detached', timeout: 5000 });
  } finally { await ctx.close(); await srv.stop(); }
});

test('a new build offers a reload', { skip: !E2E && 'set TM_E2E=1' }, async () => {
  const srv = await startTestServer();
  const { ctx, page } = await phone(srv);
  try {
    await pairIn(page, srv);
    await page.routeWebSocket(/\/ws$/, (ws) => {
      const server = ws.connectToServer();
      ws.onMessage((msg) => server.send(msg));
      server.onMessage((msg) => { const m = JSON.parse(String(msg)); if (m.t === 'hello') m.build = 'a-newer-build'; ws.send(JSON.stringify(m)); });
    });
    await page.reload();
    await page.waitForFunction(() => [...document.querySelectorAll('.tm-toast')].some((t) => /updated/.test(t.textContent) && /Reload/.test(t.textContent)), null, { timeout: 8000 });
  } finally { await ctx.close(); await srv.stop(); }
});
