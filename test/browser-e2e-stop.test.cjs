// The Stop pill and the glow in a real browser (Dec 2, 2026): while a chat works in a tab the page shows
// "<Claude|GPT> is working here" with a Stop button at the bottom centre and a thin glow in the chat's colour. Both
// hide for screenshots and never show up in reads; Stop counts only for a real click, and never while the
// extension sends its own input. Runs only with TM_E2E=1.
const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const { startE2E } = require('./helpers/e2e.cjs');
const { pixelsOfRow } = require('./helpers/image.cjs');

const SKIP = !process.env.TM_E2E;
const REASON = 'The user pressed Stop on the page.';
let e2e; const stops = [];
test.before(async () => { if (SKIP) return; e2e = await startE2E({ port: 47917 }); e2e.hub.on('stop', (s) => stops.push(s)); });
test.after(async () => { if (SKIP) return; await e2e.stop(); });
test.beforeEach(() => { stops.length = 0; });
const tool = (name, args) => e2e.tool(name, args);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const orange = ([r, , b]) => r - b > 40; // tinted with the Claude colour (#d97757) on a white page, even blended by the glow
// the pill, as the page sees it (it lives in the pointer's open shadow root)
const pill = (page) => page.evaluate(() => {
  const h = document.querySelector('tm-pointer'); const r = h && h.shadowRoot;
  if (!r) return null;
  const p = r.querySelector('.pill'); const g = r.querySelector('.glow'); const b = p.getBoundingClientRect();
  return { text: p.textContent, shown: !p.hidden, glow: !g.hidden, x: b.left, y: b.top, w: b.width, h: b.height, none: getComputedStyle(p).pointerEvents };
});
const stopButton = (page) => page.evaluate(() => { const b = document.querySelector('tm-pointer').shadowRoot.querySelector('.stop').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
const until = async (fn, ms, what) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error('timed out waiting for ' + what); await sleep(100); } };

test('a chat at work shows the pill with its name', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-stop.html', 'pill');
  await tool('browser_read');
  const p = await pill(page);
  assert.ok(p && p.shown && p.glow, JSON.stringify(p));
  assert.match(p.text, /Claude is working here/);
  assert.match(p.text, /Stop/);
  const vw = page.viewportSize();
  assert.ok(Math.abs(p.x + p.w / 2 - vw.width / 2) <= 2, 'bottom centre: ' + JSON.stringify(p));
  assert.ok(p.y + p.h <= vw.height && p.y > vw.height - 80, 'at the bottom: ' + JSON.stringify(p));
  await tool('browser_close', { tab });
});

test('the pill and the glow never show in screenshots or reads', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-stop.html', 'shots');
  const read = (await tool('browser_read')).text;
  assert.doesNotMatch(read, /working here/);
  assert.doesNotMatch(read, /button "Stop"/);
  const vw = page.viewportSize();
  // positive control: the browser's own picture of the page does show the pill and the glow
  const own = path.join(os.tmpdir(), 'tm-stop-own.png');
  await page.screenshot({ path: own });
  const rowY = Math.round((await pill(page)).y + 12);
  assert.ok((await pixelsOfRow(e2e.ctx, own, 0, rowY, vw.width)).some(orange), 'the pill is in the page\'s own picture');
  assert.ok(orange((await pixelsOfRow(e2e.ctx, own, 0, 360, 1))[0]), 'and so is the glow at the edge');
  const shot = await tool('browser_screenshot');
  assert.ok(shot.image, JSON.stringify(shot));
  const w = Number(/\((\d+)x(\d+)\)/.exec(shot.text)[1]); const k = w / vw.width;
  const row = await pixelsOfRow(e2e.ctx, shot.image, 0, Math.round(rowY * k), w);
  assert.ok(!row.some(orange), 'no pill in the screenshot');
  assert.ok(!orange((await pixelsOfRow(e2e.ctx, shot.image, 0, Math.round(360 * k), 1))[0]), 'no glow in the screenshot');
  assert.equal((await pill(page)).shown, true, 'and they are back after it');
  await tool('browser_close', { tab });
});

test('the pill and the glow go 6 s after the last command', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-stop.html', 'idle');
  await tool('browser_read');
  await sleep(5000);
  assert.equal((await pill(page)).shown, true, 'still there after 5 s');
  await until(async () => !(await pill(page)).shown, 3000, 'the pill to go');
  assert.equal((await pill(page)).glow, false);
  await tool('browser_close', { tab });
});

test('pressing Stop on the page stops the chat\'s commands there', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-stop.html', 'stop');
  await tool('browser_read');
  const running = tool('browser_wait', { text: 'a text that never appears', seconds: 20 });
  const queued = tool('browser_read');
  await sleep(1200);
  const b = await stopButton(page);
  await page.mouse.click(b.x, b.y);
  const [r1, r2] = await Promise.all([running, queued]);
  assert.equal(r1.error, REASON);
  assert.equal(r2.error, REASON);
  await until(() => stops.length, 3000, 'the stop event');
  assert.deepEqual(stops, [{ id: 'test:Default', tabId: tab }]);
  await until(async () => !(await pill(page)).shown, 3000, 'the pill to go');
  const after = await tool('browser_read'); // the browser stays switched on
  assert.ok(after.text, JSON.stringify(after));
  await tool('browser_close', { tab });
});

test('a chat\'s own click under the pill does not press Stop', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-stop.html', 'under');
  await tool('browser_read');
  const p = await pill(page);
  const b = await page.evaluate(() => { const r = document.getElementById('under').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  assert.ok(b.x >= p.x && b.x <= p.x + p.w && b.y >= p.y && b.y <= p.y + p.h, 'the button really is under the pill');
  const r = await tool('browser_click', { name: 'Under the pill' });
  assert.ok(r.text, JSON.stringify(r));
  assert.equal(await page.textContent('#out'), 'clicked under');
  await sleep(500);
  assert.deepEqual(stops, [], 'no Stop');
  assert.notEqual((await pill(page)).none, 'none', 'and the pill takes the mouse again afterwards');
  await tool('browser_close', { tab });
});

test('a script on the page cannot press Stop', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-stop.html', 'script');
  await tool('browser_read');
  await page.evaluate(() => document.querySelector('tm-pointer').shadowRoot.querySelector('.stop').click());
  await page.evaluate(() => document.querySelector('tm-pointer').shadowRoot.querySelector('.stop').dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true })));
  await sleep(800);
  assert.deepEqual(stops, []);
  assert.equal((await pill(page)).shown, true, 'the pill is still there');
  await tool('browser_close', { tab });
});

test('keys never press Stop: Tab to the end of the page, then Enter and Space', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-stop.html', 'keys');
  await tool('browser_read');
  for (let i = 0; i < 8; i += 1) await tool('browser_keys', { keys: 'Tab' });
  await tool('browser_keys', { keys: 'Enter' });
  await tool('browser_keys', { keys: 'space' });
  // and with the focus put on the Stop button itself
  await page.evaluate(() => document.querySelector('tm-pointer').shadowRoot.querySelector('.stop').focus());
  await tool('browser_keys', { keys: 'Enter' });
  await tool('browser_keys', { keys: 'space' });
  await sleep(500);
  assert.deepEqual(stops, [], 'no Stop from the keyboard');
  assert.equal((await pill(page)).shown, true, 'the pill is still there');
  assert.equal(await page.evaluate(() => document.querySelector('tm-pointer').shadowRoot.querySelector('.stop').tabIndex), -1, 'out of the tab order');
  await tool('browser_close', { tab });
});

test('nothing a stopped command does lands after Stop', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-stop.html', 'midway');
  await tool('browser_click', { name: 'Slow box' });
  const running = tool('browser_keys', { keys: 'x', repeat: 50 }); // about 50 x (40 ms + the extension's own steps)
  await until(() => page.evaluate(() => (window.__keys || 0) >= 3), 5000, 'the keys to start');
  const b = await stopButton(page);
  await page.mouse.click(b.x, b.y);
  assert.equal((await running).error, REASON);
  const at = await page.evaluate(() => window.__keys);
  assert.ok(at < 50, 'stopped midway: ' + at);
  await sleep(1500);
  assert.equal(await page.evaluate(() => window.__keys), at, 'not one key more after Stop');
  assert.equal(await page.evaluate(() => document.getElementById('box').value.length), at, 'and the box holds what was typed before it');
  const next = await tool('browser_keys', { keys: 'y' }); // a new command works afterwards
  assert.ok(next.text, JSON.stringify(next));
  await tool('browser_close', { tab });
});

test('a command that would attach again after Stop cannot act', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-stop.html', 'reattach');
  await tool('browser_read');
  // a slow command of the worker's own: it waits, then attaches the debugger and acts (what a multi-step action does)
  await e2e.sw.evaluate((t) => {
    globalThis.__slow = enqueue(t, () => withLimit(t, 'click', async () => {
      await new Promise((r) => setTimeout(r, 1500));
      await attach(t);
      await cdp(t, 'Runtime.evaluate', { expression: 'window.__late = 1' });
      return 'acted';
    })).then((v) => String(v), (e) => String(e && e.message || e));
  }, tab);
  await sleep(300);
  const b = await stopButton(page);
  await page.mouse.click(b.x, b.y);
  assert.equal(await e2e.sw.evaluate(() => globalThis.__slow), REASON, 'the caller was told it was stopped');
  await sleep(2500); // well past the moment the old work would have attached and acted
  assert.equal(await page.evaluate(() => window.__late), undefined, 'it did not act after Stop');
  const next = await tool('browser_keys', { keys: 'Tab' }); // and the tab works for the next command
  assert.ok(next.text, JSON.stringify(next));
  await tool('browser_close', { tab });
});

test('a stopped command cannot scroll the page afterwards (locate and box scroll an element into view)', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-stop.html', 'scroll');
  const n = Number(/\[(\d+)\] button "Far down"/.exec((await tool('browser_read')).text)[1]);
  // a slow command of the worker's own, like a click whose pointer glides and then follows its element: it waits, then
  // finds the element again (which scrolls it into view), by number, in a frame's document, and for a zoomed picture
  await e2e.sw.evaluate(({ t, n }) => {
    globalThis.__slow = enqueue(t, () => withLimit(t, 'click', async () => {
      await new Promise((r) => setTimeout(r, 1500));
      await locateGlobal(t, n, false);
      await inElement(t, n, 'box');
      return 'scrolled';
    })).then((v) => String(v), (e) => String(e && e.message || e));
  }, { t: tab, n });
  await sleep(300);
  const b = await stopButton(page);
  await page.mouse.click(b.x, b.y);
  assert.equal(await e2e.sw.evaluate(() => globalThis.__slow), REASON);
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(2500); // well past the moment the old work would have scrolled it
  assert.equal(await page.evaluate(() => window.scrollY), 0, 'the page was not scrolled after Stop');
  await tool('browser_close', { tab });
});
