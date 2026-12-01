// Where Stop (Task 12) meets dialogs (Task 7) and browser_js (Task 11), in a real browser (Dec 2, 2026).
// Runs only with TM_E2E=1.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startE2E } = require('./helpers/e2e.cjs');

const SKIP = !process.env.TM_E2E;
const REASON = 'The user pressed Stop on the page.';
let e2e; let asked;
test.before(async () => {
  if (SKIP) return;
  e2e = await startE2E({ port: 47921, cmdMs: 12000 });
  asked = [];
  e2e.extra.ask = async (req) => { asked.push(req); return 'allow'; };
});
test.after(async () => { if (SKIP) return; await e2e.stop(); });
const tool = (name, args) => e2e.tool(name, args);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms, what) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error('timed out waiting for ' + what); await sleep(100); } };
const pillShown = (page) => page.evaluate(() => { const h = document.querySelector('tm-pointer'); const r = h && h.shadowRoot; const p = r && r.querySelector('.pill'); return !!p && !p.hidden; });
const stopButton = (page) => page.evaluate(() => { const b = document.querySelector('tm-pointer').shadowRoot.querySelector('.stop').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });

test('Stop while a dialog is open: it works, and the dialog no longer keeps the debugger held', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-dialogs.html', 'stop-dialog');
  const dialogs = []; page.on('dialog', (d) => { dialogs.push(d); });
  const r = await tool('browser_click', { name: 'Ask to confirm' });
  assert.match(r.text, /a confirm opened/);
  assert.equal(await e2e.sw.evaluate((t) => !!openDialog(t) && attached.has(t), tab), true, 'before Stop the open dialog holds the debugger');
  await e2e.sw.evaluate((t) => userStop(t), tab); // what the Stop button does (the page is frozen by the dialog, so it cannot be clicked)
  assert.equal(await e2e.sw.evaluate((t) => attached.has(t), tab), false, 'Stop let the debugger go');
  assert.equal(await e2e.sw.evaluate((t) => !!openDialog(t), tab), false, 'and forgot the dialog');
  await sleep(1500); // past where the idle timer would have kept it, had it been re-armed by the dialog
  assert.equal(await e2e.sw.evaluate((t) => attached.has(t), tab), false, 'still let go');
  for (const d of dialogs) await d.dismiss().catch(() => {});
  const after = await tool('browser_read'); // the tab works for the next command
  assert.ok(after.text, JSON.stringify(after));
  await tool('browser_close', { tab });
});

test('Stop during a browser_js run: its result never lands, and the debugger is let go', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-stop.html', 'stop-js');
  await tool('browser_read'); // the pill is up
  assert.equal(await pillShown(page), true);
  const n = asked.length;
  const running = tool('browser_js', { code: "await new Promise((r) => setTimeout(r, 4000)); 'finished'" });
  await until(() => asked.length > n, 5000, 'the js ask'); // the js ask card and the Stop pill coexist: the ask was answered while the pill showed
  assert.equal(asked.at(-1).kind, 'js');
  await sleep(700);
  assert.equal(await pillShown(page), true, 'the pill is still up during the run');
  const b = await stopButton(page);
  await page.mouse.click(b.x, b.y);
  const r = await running;
  assert.equal(r.error, REASON, JSON.stringify(r));
  await sleep(4500); // past the moment the code would have finished
  assert.equal(await e2e.sw.evaluate((t) => attached.has(t), tab), false, 'the run did not hold or re-attach the debugger');
  const next = await tool('browser_js', { code: '1 + 1' });
  assert.match(next.text, /the code returned: 2$/);
  await tool('browser_close', { tab });
});

test('every debugger and page call of devtools.js, logs.js and jsrun.js goes through the halt check', { skip: SKIP }, async () => {
  const { tab } = await e2e.openFixture('browser-stop.html', 'halt-cover');
  await tool('browser_read');
  // a stopped command of the worker's own that, after Stop, tries a console read, a dialog answer, a js evaluate and a page call
  await e2e.sw.evaluate((t) => {
    globalThis.__late = [];
    globalThis.__slow = enqueue(t, () => withLimit(t, 'click', async () => {
      await new Promise((r) => setTimeout(r, 800));
      for (const [name, fn] of [['cdp', () => cdp(t, 'Runtime.evaluate', { expression: '1' })], ['attach', () => attach(t)], ['inPage', () => inPage(t, 'viewport')], ['dialog', () => dialog(t, { accept: true })], ['js', () => jsCmd(t, { code: '1' })], ['console', () => consoleCmd(t, {})]]) {
        try { await fn(); globalThis.__late.push(name + ': ran'); } catch (e) { globalThis.__late.push(name + ': ' + (e && e.message)); }
      }
      return 'done';
    })).then((v) => String(v), (e) => String(e && e.message || e));
  }, tab);
  await sleep(200);
  await e2e.sw.evaluate((t) => userStop(t), tab);
  assert.equal(await e2e.sw.evaluate(() => globalThis.__slow), REASON);
  await sleep(1500);
  const late = await e2e.sw.evaluate(() => globalThis.__late);
  assert.equal(late.length, 6, JSON.stringify(late));
  for (const l of late) assert.ok(l.endsWith(': ' + REASON), 'halted: ' + l);
  await tool('browser_close', { tab });
});
