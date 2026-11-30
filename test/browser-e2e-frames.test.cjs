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
  const r = await tool('browser_scroll', { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2), direction: 'down' });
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
