// Working in the background (Dec 2, 2026, spec 5.11): a chat's tabs never take the screen, and a tab in a covered, minimized
// or background position keeps drawing while the chat works in it. Playwright's own session keeps every page drawing, so
// the focus and minimized-window tests use a plainly launched Chromium (test/helpers/raw-chromium.cjs). Runs only with TM_E2E=1.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startE2E } = require('./helpers/e2e.cjs');
const { launchPlain } = require('./helpers/raw-chromium.cjs');

const SKIP = !process.env.TM_E2E;
let e2e; let plain; let plainRun;
test.before(async () => { if (SKIP) return; e2e = await startE2E({ port: 47919, cmdMs: 8000 }); });
test.after(async () => { if (SKIP) return; await e2e.stop(); if (plainRun) await plainRun.stop(); if (plain) await plain.close(); });
const tool = (name, args) => e2e.tool(name, args);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms, what) { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error('timed out waiting for ' + what); await sleep(100); } }
const activeTab = () => e2e.sw.evaluate(async () => { const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); return t.id; });
const tabIsActive = (id) => e2e.sw.evaluate(async (i) => (await chrome.tabs.get(i)).active, id);
// the tab the person is on: a page of its own, brought to the front
async function personFront(tag, file = 'browser-page.html') {
  const front = await e2e.ctx.newPage();
  await front.goto(`${e2e.site.url}/${file}?t=${tag}`);
  await front.bringToFront();
  const id = await until(async () => { const id = await activeTab(); return (await e2e.sw.evaluate(async (i) => (await chrome.tabs.get(i)).url, id)).includes(`t=${tag}`) ? id : 0; }, 5000, 'the front tab');
  return { front, id };
}

test('browser_open leaves the tab the person is on in front', { skip: SKIP }, async () => {
  const { front, id: before } = await personFront('open-front');
  const r = await tool('browser_open', { url: `${e2e.site.url}/browser-actions.html?t=open-bg` });
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /opened tab \d+ in the background: /);
  const tab = Number(/opened tab (\d+)/.exec(r.text)[1]);
  assert.equal(await activeTab(), before);
  assert.equal(await tabIsActive(tab), false);
  await tool('browser_close', { tab });
  await front.close();
});

test('a screenshot of a background tab works and does not bring it forward', { skip: SKIP }, async () => {
  const { front, id: before } = await personFront('shot-front');
  const r = await tool('browser_open', { url: `${e2e.site.url}/browser-page.html?t=shot-bg` });
  const tab = Number(/opened tab (\d+)/.exec(r.text)[1]);
  const s = await tool('browser_screenshot', { tab });
  assert.ok(s.image, JSON.stringify(s));
  assert.equal(await activeTab(), before);
  assert.equal(await tabIsActive(tab), false);
  await tool('browser_close', { tab });
  await front.close();
});

test('clicks and typing work in a background tab', { skip: SKIP }, async () => {
  const { front, id: before } = await personFront('act-front');
  const { tab, page } = await e2e.openFixture('browser-page.html', 'act-bg');
  const c = await tool('browser_click', { tab, name: 'Clicked 0' });
  assert.ok(c.text, JSON.stringify(c));
  await until(async () => /Clicked 1/.test(await page.textContent('#count')), 3000, 'the click to land');
  assert.equal(await activeTab(), before);
  assert.equal(await tabIsActive(tab), false);
  await tool('browser_close', { tab });
  await front.close();
});

test('the keep-alive runs while a chat works and stops when the debugger lets go', { skip: SKIP }, async () => {
  const { tab } = await e2e.openFixture('browser-page.html', 'keepalive');
  await tool('browser_click', { tab, name: 'Clicked 0' }); // the pointer's glide paints the page: frames arrive
  const st = () => e2e.sw.evaluate((i) => (typeof keepAlives !== 'undefined' && keepAlives.has(i) ? { frames: keepAlives.get(i).frames } : null), tab);
  const running = await until(async () => { const s = await st(); return s && s.frames > 0 ? s : null; }, 5000, 'the keep-alive to deliver frames');
  assert.ok(running.frames > 0);
  await until(async () => !(await st()), 8000, 'the idle let-go to stop the keep-alive'); // idleMs 1500
  await tool('browser_close', { tab });
});

test('show: true brings the tab to the front', { skip: SKIP }, async () => {
  const { front, id: before } = await personFront('show-front');
  const r = await tool('browser_open', { url: `${e2e.site.url}/browser-page.html?t=show-me`, show: true });
  assert.match(r.text, /opened and showed tab \d+: /);
  const tab = Number(/showed tab (\d+)/.exec(r.text)[1]);
  assert.notEqual(before, tab);
  await until(async () => (await activeTab()) === tab, 3000, 'the tab to come to the front');
  await tool('browser_close', { tab });
  await front.close();
});

test('a link that opens a new tab, clicked in a background tab, leaves the persons tab in front and is reported', { skip: SKIP }, async () => {
  const { front, id: before } = await personFront('blank-front');
  const { tab } = await e2e.openFixture('browser-actions.html', 'blank-bg');
  const r = await tool('browser_click', { tab, name: 'Open in new tab' });
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /it opened tab \d+: "/);
  const id = Number(/it opened tab (\d+)/.exec(r.text)[1]);
  await sleep(500);
  assert.equal(await activeTab(), before, 'the persons tab is still in front');
  assert.equal(await tabIsActive(id), false);
  await tool('browser_close', { tab: id });
  await tool('browser_close', { tab });
  await front.close();
});

test('a tab the person opens in the same window during a chat action is neither reported nor moved', { skip: SKIP }, async () => {
  const { front } = await personFront('mine-front', 'browser-actions.html');
  const { tab } = await e2e.openFixture('browser-page.html', 'mine-bg');
  const known = new Set((await e2e.sw.evaluate(async () => (await chrome.tabs.query({})).map((t) => t.id))));
  const waiting = tool('browser_wait', { tab, text: 'never on this page', seconds: 2 }); // the chat's action, no input
  await sleep(500);
  await front.click('a[target=_blank]'); // the person's own click: a new tab, in front
  const mine = await until(async () => (await e2e.sw.evaluate(async () => (await chrome.tabs.query({})).filter((t) => t.url.includes('/second')).map((t) => t.id)))[0], 5000, 'the persons new tab');
  assert.ok(!known.has(mine));
  const w = await waiting;
  assert.ok(!/opened tab/.test(w.text || ''), JSON.stringify(w));
  await sleep(500);
  assert.equal(await activeTab(), mine, 'the persons new tab stays in front');
  const c = await tool('browser_click', { tab, name: 'Clicked 0' }); // a later action in the chat's tab does not claim it either
  assert.ok(!/opened tab/.test(c.text || ''), JSON.stringify(c));
  await tool('browser_close', { tab: mine });
  await tool('browser_close', { tab });
  await front.close();
});

// ---------- a plainly launched Chromium ----------
async function plainStart() {
  if (plainRun) return plainRun;
  plainRun = await startE2E({ port: 47920, cmdMs: 15000, idleMs: 60000, launcher: async ({ extensionDir }) => (plain = await launchPlain({ extensionDir })) });
  return plainRun;
}
const urlOf = (r) => /\d+(?: in the background)?: "[^"]*" (\S+)/.exec(r.text)[1];
const targetFor = async (url) => (await until(async () => (await plain.pages()).find((t) => t.url === url), 5000, 'the page in the browser')).id;

test('a page the chat works in thinks it has the focus', { skip: SKIP }, async () => {
  const run = await plainStart();
  const a = await run.tool('browser_open', { url: `${run.site.url}/browser-page.html?t=focus-a` });
  assert.ok(a.text, JSON.stringify(a));
  const b = await run.tool('browser_open', { url: `${run.site.url}/browser-page.html?t=focus-b` }); // a second tab, also in the background
  const tabB = Number(/opened tab (\d+)/.exec(b.text)[1]);
  const id = await targetFor(urlOf(b));
  const { windowId } = await plain.call(id, 'Browser.getWindowForTarget'); // the window is covered like the person's work Chrome was: minimized here
  await plain.browserCall('Browser.setWindowBounds', { windowId, bounds: { windowState: 'minimized' } });
  await sleep(1000);
  const sh = await run.tool('browser_screenshot', { tab: tabB }); assert.ok(sh.image, JSON.stringify(sh)); // a command that works through the debugger (no input: a click would focus the page by itself)
  const focus = await plain.call(id, 'Runtime.evaluate', { expression: 'document.hasFocus()', returnByValue: true });
  assert.equal(focus.result.value, true);
});

test('a screenshot works while the window is minimized', { skip: SKIP }, async () => {
  const run = await plainStart();
  const o = await run.tool('browser_open', { url: `${run.site.url}/browser-page.html?t=minimized` });
  const tab = Number(/opened tab (\d+)/.exec(o.text)[1]);
  const id = await targetFor(urlOf(o));
  const { windowId } = await plain.call(id, 'Browser.getWindowForTarget');
  await plain.browserCall('Browser.setWindowBounds', { windowId, bounds: { windowState: 'minimized' } });
  await sleep(1500);
  const t0 = Date.now();
  const s = await run.tool('browser_screenshot', { tab });
  assert.ok(s.image, JSON.stringify(s));
  assert.ok(Date.now() - t0 < 10000, `took ${Date.now() - t0} ms`);
});

// ---------- meeting points with the Stop pill (Dec 2, 2026) ----------
const os = require('node:os');
const path = require('node:path');
const { pixelsOfRow } = require('./helpers/image.cjs');
const pillOf = (page) => page.evaluate(() => {
  const h = document.querySelector('tm-pointer'); const r = h && h.shadowRoot;
  if (!r) return null;
  const p = r.querySelector('.pill'); const g = r.querySelector('.glow'); const b = p.getBoundingClientRect();
  return { text: p.textContent, shown: !p.hidden, glow: !g.hidden, y: b.top };
});
const stopAt = (page) => page.evaluate(() => { const b = document.querySelector('tm-pointer').shadowRoot.querySelector('.stop').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
const debuggerOn = (id) => e2e.sw.evaluate((i) => attached.has(i), id); // the extension's own record (getTargets also counts the test driver's session)

test('a background tab shows the pill while a chat works in it', { skip: SKIP }, async () => {
  const { front, id: before } = await personFront('pill-front');
  const { tab, page } = await e2e.openFixture('browser-stop.html', 'pill-bg');
  await tool('browser_read', { tab });
  const p = await until(async () => { const v = await pillOf(page); return v && v.shown ? v : null; }, 3000, 'the pill in the background tab');
  assert.match(p.text, /Claude is working here/);
  assert.ok(p.glow);
  assert.equal(await activeTab(), before);
  assert.equal(await tabIsActive(tab), false);
  await tool('browser_close', { tab });
  await front.close();
});

test('Stop pressed while the keep-alive runs stops the screencast and the debugger stays let go', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-stop.html', 'stop-ka');
  await tool('browser_read', { tab });
  await tool('browser_click', { tab, name: 'Far down' }).catch(() => {}); // any debugger action starts the keep-alive
  const ka = () => e2e.sw.evaluate((i) => keepAlives.has(i), tab);
  await until(ka, 5000, 'the keep-alive to start');
  const running = tool('browser_wait', { tab, text: 'a text that never appears', seconds: 20 });
  await sleep(800);
  const b = await stopAt(page);
  await page.mouse.click(b.x, b.y);
  assert.equal((await running).error, 'The user pressed Stop on the page.');
  await until(async () => !(await ka()), 3000, 'the keep-alive to stop');
  await sleep(1500); // nothing may restart it
  assert.equal(await ka(), false);
  assert.equal(await debuggerOn(tab), false, 'the debugger stays let go');
  await tool('browser_close', { tab });
});

test('a screenshot of a background tab hides the pointer, the pill and the glow', { skip: SKIP }, async () => {
  const { front } = await personFront('hide-front');
  const { tab, page } = await e2e.openFixture('browser-stop.html', 'hide-bg');
  await tool('browser_read', { tab });
  const vw = page.viewportSize();
  const orange = ([r, , b]) => r - b > 40;
  const p = await until(async () => { const v = await pillOf(page); return v && v.shown ? v : null; }, 3000, 'the pill');
  const own = path.join(os.tmpdir(), 'tm-bg-own.png');
  await page.screenshot({ path: own });
  assert.ok((await pixelsOfRow(e2e.ctx, own, 0, Math.round(p.y + 12), vw.width)).some(orange), 'the pill is in the page\'s own picture');
  const shot = await tool('browser_screenshot', { tab });
  assert.ok(shot.image, JSON.stringify(shot));
  const w = Number(/\((\d+)x(\d+)\)/.exec(shot.text)[1]); const k = w / vw.width;
  assert.ok(!(await pixelsOfRow(e2e.ctx, shot.image, 0, Math.round((p.y + 12) * k), w)).some(orange), 'no pill in the screenshot');
  assert.ok(!orange((await pixelsOfRow(e2e.ctx, shot.image, 0, Math.round(360 * k), 1))[0]), 'no glow in the screenshot');
  assert.equal((await pillOf(page)).shown, true, 'and they are back after it');
  assert.equal(await tabIsActive(tab), false);
  await tool('browser_close', { tab });
  await front.close();
});
