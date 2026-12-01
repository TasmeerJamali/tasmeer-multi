// A display at 125% scaling (Dec 2, 2026): the whole browser runs at device scale 1.25 (--force-device-scale-factor),
// so the extension's own debugger session draws at 1.25 too. A point read off a JPEG screenshot must land on the spot
// it shows. Runs only with TM_E2E=1.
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
const PORT = 47918; const ID = 'scale:Default'; const LABEL = "Chromium 'Scale'";
const within = (p, ms, what) => Promise.race([p, new Promise((_r, j) => setTimeout(() => j(new Error('timed out waiting for ' + what)), ms))]);
let site; let hub; let ctx; let shotsDir;
const run = {};
const rows = () => [{ id: ID, label: LABEL, browser: 'Chromium', profile: 'Scale', state: hub.isConnected(ID) ? 'connected' : 'closed', allowed: true, paired: true, update: false }];
const tool = (name, args = {}) => runTool({ hub, rows: rows(), run, shotsDir, who: { name: 'Claude', color: '#d97757' } }, name, args);

test.before(async () => {
  if (SKIP) return;
  site = await serveFixtures();
  shotsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-scale-shots-'));
  const key = crypto.randomBytes(32).toString('hex');
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-scale-ext-'));
  writeCopy({ srcDir: SRC, destDir: copy, pairing: { key, label: LABEL, ports: [PORT], idleMs: 1500, cmdMs: 3000 } });
  hub = createHub({ ports: [PORT], extensionId: extensionId(manifest.key), pairingFor: (kid) => (kid === kidOf(key) ? { id: ID, key } : null), labelFor: () => LABEL });
  await hub.start();
  const hello = new Promise((r) => hub.once('hello', r));
  ctx = await launch({ extensionDir: copy, args: ['--force-device-scale-factor=1.25'], viewport: null });
  await within(hello, 20000, 'the extension to say hello');
});
test.after(async () => { if (SKIP) return; await ctx.close(); await hub.stop(); await site.close(); });

test('a point from a screenshot lands on its spot at 125% scaling', { skip: SKIP }, async () => {
  const r0 = await tool('browser_open', { url: `${site.url}/browser-page.html?t=scale` });
  assert.ok(r0.text, JSON.stringify(r0));
  const page = ctx.pages().find((p) => p.url().includes('?t=scale'));
  assert.equal(await page.evaluate(() => devicePixelRatio), 1.25, 'the whole browser runs at 125%');
  const shot = await tool('browser_screenshot');
  assert.ok(shot.image, JSON.stringify(shot));
  const bytes = fs.readFileSync(shot.image);
  const [w, h] = (/\((\d+)x(\d+)\)/.exec(shot.text) || []).slice(1).map(Number);
  const real = await page.evaluate(async (b64) => { const i = new Image(); i.src = 'data:image/jpeg;base64,' + b64; await i.decode(); return [i.naturalWidth, i.naturalHeight]; }, bytes.toString('base64'));
  assert.deepEqual(real, [w, h], 'the size in the answer is the JPEG header\'s');
  assert.ok(Math.max(w, h) <= 1568, shot.text);
  const css = await page.evaluate(() => innerWidth);
  const k = w / css;
  const b = await page.evaluate(() => { const r = document.querySelector('#count').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const r = await tool('browser_click', { x: Math.round(b.x * k), y: Math.round(b.y * k) });
  assert.ok(r.text, JSON.stringify(r));
  assert.equal(await page.textContent('#count'), 'Clicked 1');
  console.log(`# 125%: viewport ${css} CSS px, picture ${w}x${h}, ${(k).toFixed(4)} picture px per CSS px`);
  await tool('browser_close', { tab: run.browserTabs.get(ID) });
});

// A worker restart forgets the picture scale held in memory (Dec 2, 2026): a point from an earlier picture must still land
// where the picture shows it, and with no known scale at all the click is refused, never guessed at 1.
test('a point from an earlier screenshot still lands after the worker forgot its memory', { skip: SKIP }, async () => {
  await tool('browser_open', { url: `${site.url}/browser-page.html?t=scale-restart` });
  const page = ctx.pages().find((p) => p.url().includes('?t=scale-restart'));
  const shot = await tool('browser_screenshot');
  assert.ok(shot.image, JSON.stringify(shot));
  const w = Number((/\((\d+)x(\d+)\)/.exec(shot.text) || [])[1]);
  const css = await page.evaluate(() => innerWidth);
  const k = w / css;
  assert.ok(Math.abs(k - 1) > 0.05, `the picture is not at 1:1 (${k})`);
  const sw = ctx.serviceWorkers()[0];
  await sw.evaluate(() => scales.clear()); // what a restart does to the worker's memory
  const b = await page.evaluate(() => { const r = document.querySelector('#count').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const r = await tool('browser_click', { x: Math.round(b.x * k), y: Math.round(b.y * k) });
  assert.ok(r.text, JSON.stringify(r));
  assert.equal(await page.textContent('#count'), 'Clicked 1');
  await tool('browser_close', { tab: run.browserTabs.get(ID) });
});

test('a point with no known picture scale is refused with a plain sentence', { skip: SKIP }, async () => {
  await tool('browser_open', { url: `${site.url}/browser-page.html?t=scale-none` });
  const page = ctx.pages().find((p) => p.url().includes('?t=scale-none'));
  const r = await tool('browser_click', { x: 40, y: 40 });
  assert.match(r.error || '', /Take a screenshot/, JSON.stringify(r));
  assert.equal(await page.textContent('#count'), 'Clicked 0');
  await tool('browser_close', { tab: run.browserTabs.get(ID) });
});
