// The whole path in a real browser, set up once per test file (Dec 2, 2026): the app's extension loaded into
// Playwright's Chromium (headless), linked to a hub on its own port, and the chat tools driving made-up pages
// through it. Lifted from test/browser-e2e.test.cjs, which keeps its own copy. Runs only with TM_E2E=1.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { serveFixtures, launch } = require('./browser.cjs');
const { writeCopy, extensionId, kidOf } = require('../../src/browsers/setup.js');
const { createHub } = require('../../src/browsers/hub.js');
const { runTool } = require('../../src/browsers/tools.js');

const SRC = path.join(__dirname, '..', '..', 'src', 'extension');
const ID = 'test:Default'; const LABEL = "Chromium 'Test'";
const WHO = { name: 'Claude', color: '#d97757' }; // the chat acting, as the app passes it
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const within = (p, ms, what) => Promise.race([p, new Promise((_r, j) => setTimeout(() => j(new Error('timed out waiting for ' + what)), ms))]);
async function until(fn, ms, what) { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error('timed out waiting for ' + what); await sleep(100); } }

// launcher: ({ extensionDir }) => a context-like { close }; given, it replaces Playwright's launch (a plainly launched browser).
async function startE2E({ port, idleMs = 1500, cmdMs = 3000, launcher }) {
  const manifest = JSON.parse(fs.readFileSync(path.join(SRC, 'manifest.json'), 'utf8'));
  const site = await serveFixtures();
  const shotsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-e2e-shots-'));
  const key = crypto.randomBytes(32).toString('hex');
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-e2e-ext-'));
  writeCopy({ srcDir: SRC, destDir: copy, pairing: { key, label: LABEL, ports: [port], idleMs, cmdMs } });
  const hub = createHub({ ports: [port], extensionId: extensionId(manifest.key), pairingFor: (kid) => (kid === kidOf(key) ? { id: ID, key } : null), labelFor: () => LABEL });
  await hub.start();
  const hello = new Promise((r) => hub.once('hello', r));
  const ctx = launcher ? await launcher({ extensionDir: copy }) : await launch({ extensionDir: copy });
  await within(hello, 20000, 'the extension to say hello');
  const sw = launcher ? null : (ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker'));
  const run = {};
  const rows = () => [{ id: ID, label: LABEL, browser: 'Chromium', profile: 'Test', state: hub.isConnected(ID) ? 'connected' : 'closed', allowed: true, paired: true, update: false }];
  const extra = {}; // more of what the app passes a run (a test sets extra.ask to answer the app's asks)
  const tool = (name, args = {}) => runTool({ hub, rows: rows(), run, shotsDir, who: WHO, ...extra }, name, args);
  async function openFixture(file, tag) {
    const r = await tool('browser_open', { url: `${site.url}/${file}?t=${tag}` });
    assert.ok(r.text, JSON.stringify(r));
    const page = await until(() => ctx.pages().find((p) => p.url().includes(`?t=${tag}`)), 5000, 'the opened page');
    return { tab: run.browserTabs.get(ID), page };
  }
  async function stop() { await ctx.close(); await hub.stop(); await site.close(); }
  return { tool, openFixture, ctx, hub, sw, site, run, extra, LABEL, stop };
}

module.exports = { startE2E };
