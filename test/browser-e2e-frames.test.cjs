// Frames in a real browser (Dec 2, 2026): reads, numbers, names and actions reach into frames from the same site
// and from another site (127.0.0.1 and localhost are different sites, so Chromium runs the second out of process).
// Runs only with TM_E2E=1.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startE2E } = require('./helpers/e2e.cjs');

const SKIP = !process.env.TM_E2E;
let e2e;
test.before(async () => { if (SKIP) return; e2e = await startE2E({ port: 47913 }); });
test.after(async () => { if (SKIP) return; await e2e.stop(); });
const tool = (name, args) => e2e.tool(name, args);
const num = (text, name) => { const m = new RegExp(`\\[(\\d+)\\] [a-z ]+ "${name.replace(/[()]/g, '\\$&')}"`).exec(text); assert.ok(m, `no element "${name}" in:\n${text}`); return Number(m[1]); };
const frameOf = (page, who) => page.frames().find((f) => f.url().includes(`who=${who}`));

test('a button in a same-site frame is clicked by its number', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-frames.html', 'same');
  const text = (await tool('browser_read')).text;
  const r = await tool('browser_click', { element: num(text, 'Frame button (same)') });
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /clicked button "Frame button \(same\)"/);
  assert.equal(await frameOf(page, 'same').textContent('#btn'), 'Frame button (same) clicked');
  await tool('browser_close', { tab });
});

test('a button in another site\'s frame is clicked by name, even scrolled out of view', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-frames.html', 'otherbtn');
  assert.equal(await page.evaluate(() => scrollY), 0, 'the other frame starts below the fold');
  const r = await tool('browser_click', { name: 'Frame button (other)' });
  assert.ok(r.text, JSON.stringify(r));
  assert.equal(await frameOf(page, 'other').textContent('#btn'), 'Frame button (other) clicked');
  assert.equal(await frameOf(page, 'same').textContent('#btn'), 'Frame button (same)', 'the same-site frame is untouched');
  assert.ok(await page.evaluate(() => scrollY) > 0, 'the page scrolled to the frame');
  await tool('browser_close', { tab });
});

test('a name that fits buttons in two frames is "several things match"', { skip: SKIP }, async () => {
  const { tab } = await e2e.openFixture('browser-frames.html', 'several');
  const r = await tool('browser_click', { name: 'Frame button' });
  assert.match(r.error || '', /Several things match "Frame button": \[\d+\] button "Frame button \(same\)", \[\d+\] button "Frame button \(other\)"\. Say which with "element"\./);
  await tool('browser_close', { tab });
});

test('typing into a box in another site\'s frame lands there', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-frames.html', 'typeother');
  const text = (await tool('browser_read')).text;
  const r = await tool('browser_type', { element: num(text, 'Frame box (other)'), text: 'Ann' });
  assert.ok(r.text, JSON.stringify(r));
  assert.equal(await frameOf(page, 'other').inputValue('#box'), 'Ann');
  assert.equal(await frameOf(page, 'same').inputValue('#box'), '', 'the other box is empty');
  await tool('browser_close', { tab });
});

test('a pane inside a frame scrolls and says so', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-frames.html', 'pane');
  await page.evaluate(() => document.getElementById('other').scrollIntoView({ block: 'center' }));
  const b = await frameOf(page, 'other').locator('#log').boundingBox();
  const k = Number(/\((\d+)x\d+\)/.exec((await tool('browser_screenshot')).text)[1]) / (await page.evaluate(() => innerWidth)); // a point is measured on the last screenshot
  const r = await tool('browser_scroll', { x: Math.round((b.x + b.width / 2) * k), y: Math.round((b.y + b.height / 2) * k), direction: 'down' });
  assert.match(r.text || '', /scrolled down inside the "Frame log \(other\)" pane/, JSON.stringify(r));
  assert.ok(await frameOf(page, 'other').evaluate(() => document.getElementById('log').scrollTop) > 0);
  await tool('browser_close', { tab });
});

test('frame text shows in the read under the frame\'s site', { skip: SKIP }, async () => {
  const { tab } = await e2e.openFixture('browser-frames.html', 'readtext');
  const text = (await tool('browser_read')).text;
  assert.match(text, /Frame \(localhost\):[\s\S]*Inside the frame \(other\)/);
  assert.match(text, /Frame \(127\.0\.0\.1\):[\s\S]*Inside the frame \(same\)/);
  const found = (await tool('browser_find', { text: 'Frame box' })).text;
  assert.match(found, /text box "Frame box \(same\)"/);
  assert.match(found, /text box "Frame box \(other\)"/);
  await tool('browser_close', { tab });
});

test('numbers are refused after the extension forgets them', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-frames.html', 'forget');
  const text = (await tool('browser_read')).text;
  const n = num(text, 'Frame button (other)');
  await e2e.sw.evaluate(() => globalThis.__tmNumbers.clear()); // the worker restarted and lost its table
  const r = await tool('browser_click', { element: n });
  assert.match(r.error || '', /read it again/);
  assert.equal(await frameOf(page, 'other').textContent('#btn'), 'Frame button (other)', 'nothing was clicked');
  const again = (await tool('browser_read')).text; // a new read numbers things afresh, and those work
  assert.ok((await tool('browser_click', { element: num(again, 'Frame button (other)') })).text);
  await tool('browser_close', { tab });
});

test('after a worker restart every new number is above every old one, and an old number is refused', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-frames.html', 'restart');
  const first = (await tool('browser_read')).text;
  const olds = [...first.matchAll(/^\[(\d+)\] /gm)].map((m) => Number(m[1]));
  const oldN = num(first, 'Frame button (other)');
  // the worker's start-up path: an empty table and counter in memory, then the restore from session storage
  await e2e.sw.evaluate(async () => { globalThis.__tmNumbers.clear(); globalThis.__tmCounter.next = 1; await restoreNumbers(); });
  const second = (await tool('browser_read')).text;
  const news = [...second.matchAll(/^\[(\d+)\] /gm)].map((m) => Number(m[1]));
  assert.ok(olds.length && news.length);
  assert.ok(Math.min(...news) > Math.max(...olds), `new ${news} above old ${olds}`);
  const r = await tool('browser_click', { element: oldN });
  assert.match(r.error || '', /read it again/);
  assert.equal(await frameOf(page, 'other').textContent('#btn'), 'Frame button (other)', 'nothing was clicked');
  assert.ok((await tool('browser_click', { element: num(second, 'Frame button (other)') })).text, 'a new number works');
  await tool('browser_close', { tab });
});

test('a page method that throws surfaces as an error naming the method', { skip: SKIP }, async () => {
  const { tab } = await e2e.openFixture('browser-frames.html', 'throws');
  const msg = await e2e.sw.evaluate(async (tabId) => {
    try { await inPage(tabId, 'noSuchMethod', []); return 'no error'; } catch (e) { return e.message; }
  }, tab);
  assert.match(msg, /The page could not do "noSuchMethod": /);
  const all = await e2e.sw.evaluate(async (tabId) => {
    try { await inFrames(tabId, 'noSuchMethod', []); return 'no error'; } catch (e) { return e.message; }
  }, tab);
  assert.match(all, /The page could not do "noSuchMethod" \(frame \d+\): /);
  await tool('browser_close', { tab });
});

test('a frame that never answers the offset message is read, but its things carry no number', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-frames.html', 'hiddenframe');
  const text = (await tool('browser_read')).text;
  assert.match(text, /Inside the frame \(hidden\)/, 'its text is read');
  const line = text.split('\n').find((l) => /^[-[].*Frame button \(hidden\)/.test(l));
  assert.ok(line && line.startsWith('- button "Frame button (hidden)"'), `no number on: ${line}`);
  assert.match(line, /not clickable by number; use a screenshot point/);
  assert.match(text, /^\[\d+\] button "Frame button \(same\)"/m, 'the others keep their numbers');
  const found = (await tool('browser_find', { text: 'Frame box (hidden)' })).text;
  assert.match(found, /^- text box "Frame box \(hidden\)".*not clickable by number; use a screenshot point/m);
  const byName = await tool('browser_click', { name: 'Frame button (hidden)' });
  assert.match(byName.error || '', /not clickable by number; use a screenshot point/);
  assert.equal(await frameOf(page, 'hidden').textContent('#btn'), 'Frame button (hidden)', 'nothing was clicked');
  await tool('browser_close', { tab });
});

test('a real page error on a numbered element is reported as it is; a vanished document is "read it again"', { skip: SKIP }, async () => {
  const { tab } = await e2e.openFixture('browser-frames.html', 'numbered');
  const text = (await tool('browser_read')).text;
  const n = num(text, 'Frame button (other)');
  const out = await e2e.sw.evaluate(async ({ tabId, n }) => {
    const res = {};
    try { await inElement(tabId, n, 'noSuchMethod'); } catch (e) { res.real = e.message; }
    const entry = globalThis.__tmNumbers.get(tabId).byGlobal.get(n);
    const saved = entry.documentId; entry.documentId = 'ABCDEF0123456789ABCDEF0123456789';
    try { await inElement(tabId, n, 'locate'); } catch (e) { res.gone = e.message; }
    try { await offsetOf(tabId, entry.documentId); } catch (e) { res.offGone = e.message; }
    entry.documentId = saved;
    return res;
  }, { tabId: tab, n });
  assert.match(out.real, /^The page could not do "noSuchMethod": /);
  assert.match(out.gone, /read it again/);
  assert.match(out.offGone, /read it again/);
  await tool('browser_close', { tab });
});
