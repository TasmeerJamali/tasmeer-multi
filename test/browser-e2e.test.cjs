// The whole path, in a real browser (Nov 30, 2026): the app's extension, loaded into Playwright's own Chromium
// (headless: no window shows), links to the app's hub with its profile key, and the chat tools drive a made-up
// page through it: open, read, click, type, keys, scroll, screenshot, close. Also what must never happen: a
// password typed into or read, a stale number clicked, a protected page touched. Runs only with TM_E2E=1.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { serveFixtures, launch } = require('./helpers/browser.cjs');
const { writeCopy, extensionId, kidOf } = require('../src/browsers/setup.js');
const { createHub } = require('../src/browsers/hub.js');
const { runTool } = require('../src/browsers/tools.js');

const SKIP = !process.env.TM_E2E;
const SRC = path.join(__dirname, '..', 'src', 'extension');
const manifest = JSON.parse(fs.readFileSync(path.join(SRC, 'manifest.json'), 'utf8'));
const PORT = 47911; const ID = 'test:Default'; const LABEL = "Chromium 'Test'";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const within = (p, ms, what) => Promise.race([p, new Promise((_r, j) => setTimeout(() => j(new Error('timed out waiting for ' + what)), ms))]);
async function until(fn, ms, what) { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error('timed out waiting for ' + what); await sleep(100); } }

let site; let hub; let ctx; let sw; let key; let helloMsg; let shotsDir;
const run = {};
function makeHub() { return createHub({ ports: [PORT], extensionId: extensionId(manifest.key), pairingFor: (kid) => (kid === kidOf(key) ? { id: ID, key } : null), labelFor: () => LABEL }); }
const rows = () => [{ id: ID, label: LABEL, browser: 'Chromium', profile: 'Test', state: hub.isConnected(ID) ? 'connected' : 'closed', allowed: true, paired: true, update: false }];
const tool = (name, args = {}) => runTool({ hub, rows: rows(), run, shotsDir }, name, args);
const num = (text, name) => { const m = new RegExp(`\\[(\\d+)\\] [a-z ]+ "${name}"`).exec(text); assert.ok(m, `no element "${name}" in:\n${text}`); return Number(m[1]); };
async function openFixture(tag) {
  const r = await tool('browser_open', { url: `${site.url}/browser-page.html?t=${tag}` });
  assert.ok(r.text, JSON.stringify(r));
  const page = await until(() => ctx.pages().find((p) => p.url().includes(`?t=${tag}`)), 5000, 'the opened page');
  return { tab: run.browserTabs.get(ID), page };
}
const inWorker = (fn, arg) => sw.evaluate(fn, arg);

test.before(async () => {
  if (SKIP) return;
  site = await serveFixtures();
  shotsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-e2e-shots-'));
  key = crypto.randomBytes(32).toString('hex');
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-e2e-ext-'));
  writeCopy({ srcDir: SRC, destDir: copy, pairing: { key, label: LABEL, ports: [PORT], idleMs: 1500, cmdMs: 3000 } });
  hub = makeHub(); await hub.start();
  const hello = new Promise((r) => hub.once('hello', r));
  ctx = await launch({ extensionDir: copy });
  helloMsg = await within(hello, 20000, 'the extension to say hello');
  sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
});
test.after(async () => { if (SKIP) return; await ctx.close(); await hub.stop(); await site.close(); });

test('Chrome gives the extension the id the app expects', { skip: SKIP }, () => {
  assert.equal(new URL(sw.url()).host, extensionId(manifest.key));
});

test('the extension connects and says hello with its version', { skip: SKIP }, () => {
  assert.deepEqual(helloMsg, { id: ID, version: '1.0.0' });
  assert.equal(hub.versionOf(ID), '1.0.0');
});

test('open, read, click, type, keys, scroll and close work on a real page', { skip: SKIP }, async () => {
  const { tab, page } = await openFixture('main');
  const group = await inWorker(async (t) => { const x = await chrome.tabs.get(t); return x.groupId >= 0 ? (await chrome.tabGroups.get(x.groupId)).title : null; }, tab);
  assert.equal(group, 'Tasmeer Multi');
  let text = (await tool('browser_read')).text;
  assert.match(text, /Order desk/);
  const r1 = await tool('browser_click', { element: num(text, 'Clicked 0') });
  assert.ok(r1.text, JSON.stringify(r1));
  text = (await tool('browser_read')).text;
  assert.match(text, /"Clicked 1"/);
  const r2 = await tool('browser_type', { element: num(text, 'Search orders'), text: 'hello' });
  assert.ok(r2.text, JSON.stringify(r2));
  assert.match((await tool('browser_read')).text, /text box "Search orders" value "hello"/);
  const r3 = await tool('browser_keys', { keys: 'Enter' });
  assert.ok(r3.text, JSON.stringify(r3));
  assert.equal(await until(() => page.evaluate(() => location.hash), 3000, 'the form to submit'), '#sent');
  const r4 = await tool('browser_scroll', { direction: 'down' });
  assert.match(r4.text, /scrolled down inside the page; the page is (\d+) pixels down of \d+\./);
  assert.ok(Number(/the page is (\d+) pixels down/.exec(r4.text)[1]) > 0, r4.text);
  // a screenshot, then a click by a point in it
  const shot = await tool('browser_screenshot');
  assert.ok(shot.image && fs.existsSync(shot.image), JSON.stringify(shot));
  const png = fs.readFileSync(shot.image);
  assert.deepEqual([...png.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  assert.ok(Math.max(png.readUInt32BE(16), png.readUInt32BE(20)) <= 1568);
  await page.evaluate(() => scrollTo(0, 0));
  const at = await page.evaluate(() => { const b = document.querySelector('#count').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
  const r5 = await tool('browser_click', { x: Math.round(at.x), y: Math.round(at.y) });
  assert.ok(r5.text, JSON.stringify(r5));
  assert.equal(await page.textContent('#count'), 'Clicked 2');
  const r6 = await tool('browser_close', { tab });
  assert.equal(r6.text, `${LABEL}: closed tab ${tab}.`);
  await until(() => inWorker((t) => chrome.tabs.get(t).then(() => false, () => true), tab), 3000, 'the tab to close');
});

test('a password field is refused for typing and keys, and never read', { skip: SKIP }, async () => {
  const { tab } = await openFixture('pw');
  const text = (await tool('browser_read')).text;
  assert.ok(!text.includes('hunter2'));
  assert.match(text, /password box "Password" \(never read\)/);
  const pw = num(text, 'Password');
  assert.match((await tool('browser_type', { element: pw, text: 'x' })).error, /password field/);
  await tool('browser_click', { element: pw }); // clicking into one is fine
  assert.match((await tool('browser_keys', { keys: 'a' })).error, /password field/);
  assert.match((await tool('browser_keys', { keys: 'ctrl+v' })).error, /password field/);
  assert.ok((await tool('browser_keys', { keys: 'Tab' })).text, 'Tab moves out of it');
  await tool('browser_close', { tab });
});

test('a stale number after the page changes is refused', { skip: SKIP }, async () => {
  const { tab, page } = await openFixture('stale');
  const n = num((await tool('browser_read')).text, 'Clicked 0');
  await page.evaluate(() => { document.body.innerHTML = '<button id="x" onclick="document.title=\'deleted\'">Delete everything</button>'; });
  assert.match((await tool('browser_click', { element: n })).error, /read it again/);
  assert.notEqual(await page.title(), 'deleted');
  // and after going to another page
  const m = num((await tool('browser_read')).text, 'Delete everything');
  await page.goto(`${site.url}/help`);
  assert.match((await tool('browser_click', { element: m })).error, /read it again/);
  await tool('browser_close', { tab });
});

test('pages the browser protects are refused with a clear sentence', { skip: SKIP }, async () => {
  const r = await tool('browser_open', { url: 'chrome://version' });
  assert.ok(r.text, JSON.stringify(r));
  assert.match((await tool('browser_read')).error, /^The browser does not let extensions read or act on this page \(chrome:\/\/version\/?\)\.$/);
  assert.match((await tool('browser_click', { x: 10, y: 10 })).error, /does not let extensions read or act/);
  await tool('browser_close', { tab: run.browserTabs.get(ID) });
});

test('two commands on one tab run one after another', { skip: SKIP }, async () => {
  const { tab } = await openFixture('queue');
  const n = num((await tool('browser_read')).text, 'Clicked 0');
  const [click, read] = await Promise.all([tool('browser_click', { element: n }), tool('browser_read')]);
  assert.ok(click.text, JSON.stringify(click));
  assert.match(read.text, /"Clicked 1"/);
  await tool('browser_close', { tab });
});

test('the debugger lets go after the idle time', { skip: SKIP }, async () => {
  const { tab } = await openFixture('idle');
  const n = num((await tool('browser_read')).text, 'Clicked 0');
  await tool('browser_click', { element: n });
  // whether THIS extension's debugger is on the tab (getTargets() says "attached" for any debugger, and the test's
  // own Playwright always is): a command through it works only while it is attached
  const attached = (t) => inWorker(async (id) => { try { await chrome.debugger.sendCommand({ tabId: id }, 'Runtime.evaluate', { expression: '1' }); return true; } catch { return false; } }, t);
  assert.equal(await attached(tab), true, 'attached while acting');
  await sleep(2500); // idleMs is 1500 in this copy
  assert.equal(await attached(tab), false, 'let go after the idle time');
  await tool('browser_close', { tab });
});

test('a password box inside a frame is refused for typing and keys', { skip: SKIP }, async () => {
  const { tab, page } = await openFixture('frame');
  const frame = page.frameLocator('#login');
  await frame.locator('#fpw').focus(); // the top page only sees the frame as focused
  assert.match((await tool('browser_type', { text: 'x' })).error || '', /password field/);
  assert.match((await tool('browser_keys', { keys: 'a' })).error || '', /password field/);
  await frame.locator('#fname').focus(); // a text box in the same frame still takes typing
  const typed = await tool('browser_type', { text: 'Ann' });
  assert.ok(typed.text, JSON.stringify(typed));
  assert.equal(await frame.locator('#fname').inputValue(), 'Ann');
  assert.equal(await frame.locator('#fpw').inputValue(), 'hunter5', 'the password is untouched');
  await tool('browser_close', { tab });
});

test('a debugger session left from before does not block the tab', { skip: SKIP }, async () => {
  const { tab } = await openFixture('linger');
  await inWorker((t) => chrome.debugger.attach({ tabId: t }, '1.3'), tab); // e.g. after the extension's worker restarted
  const n = num((await tool('browser_read')).text, 'Clicked 0');
  const r = await tool('browser_click', { element: n });
  assert.ok(r.text, JSON.stringify(r));
  assert.match((await tool('browser_read')).text, /"Clicked 1"/);
  await tool('browser_close', { tab });
});

test('a stuck page gives up within its time and the tab stays usable', { skip: SKIP }, async () => {
  const { tab } = await openFixture('freeze');
  const n = num((await tool('browser_read')).text, 'Freeze the page');
  await tool('browser_click', { element: n }); // starts an endless loop in the page
  const t0 = Date.now();
  const r = await tool('browser_read');
  assert.match(r.error || '', /did not answer within 3 s/);
  assert.ok(Date.now() - t0 < 15000, 'gave up in its own time, not the app\'s 30 s');
  const closed = await tool('browser_close', { tab }); // the tab's queue moved on
  assert.equal(closed.text, `${LABEL}: closed tab ${tab}.`);
});

test('the popup shows the link, and Disconnect pauses it until Connect', { skip: SKIP }, async () => {
  const popup = await ctx.newPage();
  await popup.goto(`chrome-extension://${extensionId(manifest.key)}/popup.html`);
  await until(async () => (await popup.textContent('#status')) === `Connected to Tasmeer Multi as ${LABEL}`, 3000, 'the popup status');
  assert.equal(await popup.textContent('#toggle'), 'Disconnect');
  const bye = new Promise((r) => hub.once('bye', r));
  await popup.click('#toggle');
  assert.deepEqual(await within(bye, 3000, 'bye'), { id: ID, reason: 'paused' });
  await until(async () => (await popup.textContent('#status')) === 'Disconnected by you', 3000, 'the paused status');
  assert.equal(await popup.textContent('#toggle'), 'Connect');
  assert.equal(await inWorker(() => chrome.action.getBadgeText({})), 'off');
  const hello = new Promise((r) => hub.once('hello', r));
  await popup.click('#toggle');
  await within(hello, 5000, 'hello after Connect');
  await until(async () => (await popup.textContent('#status')) === `Connected to Tasmeer Multi as ${LABEL}`, 3000, 'connected again');
  await popup.close();
});

test('a program that answers on the port first never gets the key and cannot drive the browser', { skip: SKIP }, async () => {
  // Another program (another Windows account, or one that won a race) listens on the first port the extension
  // tries. It plays the app's part but cannot prove it holds the key: it must learn nothing and run nothing.
  const { WebSocketServer } = require('ws');
  const ROGUE = 47913; const REAL = 47914;
  const seen = { urls: [], frames: [], answered: false };
  const rogue = new WebSocketServer({ host: '127.0.0.1', port: ROGUE });
  rogue.on('connection', (ws, req) => {
    seen.urls.push(req.url);
    ws.send(JSON.stringify({ t: 'challenge', nonce: 'ab'.repeat(16) }));
    ws.on('message', (d) => {
      const text = String(d); seen.frames.push(text);
      let m = {}; try { m = JSON.parse(text); } catch { /* not JSON */ }
      if (m.t === 'hello') { ws.send(JSON.stringify({ t: 'welcome', proof: 'f'.repeat(64) })); ws.send(JSON.stringify({ t: 'cmd', id: 1, cmd: 'list', args: {} })); }
      if (m.t === 'res') seen.answered = true;
    });
  });
  const key2 = crypto.randomBytes(32).toString('hex');
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-e2e-ext2-'));
  writeCopy({ srcDir: SRC, destDir: copy, pairing: { key: key2, label: LABEL, ports: [ROGUE, REAL], idleMs: 1500 } });
  const pairing2 = JSON.parse(fs.readFileSync(path.join(copy, 'pairing.json'), 'utf8'));
  const real = createHub({ ports: [REAL], extensionId: extensionId(manifest.key), pairingFor: (kid) => (kid === pairing2.kid ? { id: 'test:Second', key: key2 } : null), labelFor: () => LABEL });
  await real.start();
  const hello = new Promise((r) => real.once('hello', r));
  const ctx2 = await launch({ extensionDir: copy });
  try {
    await within(hello, 20000, 'the extension to reach the real app after the impostor');
    assert.ok(seen.urls.length >= 1, 'the impostor was tried first');
    for (const u of seen.urls) assert.ok(!u.includes(key2), 'the key is never in the address');
    for (const f of seen.frames) assert.ok(!f.includes(key2), 'the key is never sent');
    await sleep(300);
    assert.equal(seen.answered, false, 'the impostor got no answer to its command');
  } finally { await ctx2.close(); await real.stop(); await new Promise((r) => rogue.close(r)); }
});

test('the icon says off when the app is gone, and reconnects when it is back', { skip: SKIP }, async () => {
  assert.equal(await inWorker(() => chrome.action.getBadgeText({})), '');
  assert.equal(await inWorker(() => chrome.action.getTitle({})), 'Tasmeer Multi: connected');
  await hub.stop();
  await until(async () => (await inWorker(() => chrome.action.getBadgeText({}))) === 'off', 3000, 'the off badge');
  assert.equal(await inWorker(() => chrome.action.getTitle({})), 'Tasmeer Multi: not connected');
  hub = makeHub(); await hub.start();
  await within(new Promise((r) => hub.once('hello', r)), 15000, 'hello on the new hub');
  await until(async () => (await inWorker(() => chrome.action.getBadgeText({}))) === '', 3000, 'the badge cleared');
});
