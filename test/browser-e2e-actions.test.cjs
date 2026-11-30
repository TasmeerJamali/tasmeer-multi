// The mouse in a real browser (Dec 2, 2026): right, double and ctrl clicks, hover, drag (a mouse drag and HTML
// drag and drop) and sideways scroll. Runs only with TM_E2E=1.
const test = require('node:test');
const assert = require('node:assert/strict');
const { startE2E } = require('./helpers/e2e.cjs');

const SKIP = !process.env.TM_E2E;
let e2e;
test.before(async () => { if (SKIP) return; e2e = await startE2E({ port: 47914 }); });
test.after(async () => { if (SKIP) return; await e2e.stop(); });
const tool = (name, args) => e2e.tool(name, args);

test('a right click opens the page\'s own menu', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'rightmenu');
  const r = await tool('browser_click', { name: 'Right-click me', button: 'right' });
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /right-clicked/);
  assert.equal(await page.textContent('#menu'), 'Page menu');
  assert.doesNotMatch(r.text, /no menu of its own here/);
  await tool('browser_close', { tab });
});

test('a right click where the page has no menu says so', { skip: SKIP }, async () => {
  const { tab } = await e2e.openFixture('browser-actions.html', 'nomenu');
  const r = await tool('browser_click', { name: 'No menu here', button: 'right' });
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /no menu of its own here/);
  await tool('browser_close', { tab });
});

test('a double click counts as one double click', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'dbl');
  const r = await tool('browser_click', { name: 'Double-click me', count: 2 });
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /double-clicked/);
  assert.equal(await page.textContent('#dblout'), 'dblclick 1');
  await tool('browser_close', { tab });
});

test('ctrl+click reaches the page with ctrl held', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'ctrl');
  const r = await tool('browser_click', { name: 'Modifier probe', modifiers: 'ctrl' });
  assert.ok(r.text, JSON.stringify(r));
  assert.equal(await page.textContent('#modout'), 'ctrl');
  await tool('browser_close', { tab });
});

test('hover shows a menu', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'hover');
  assert.equal(await page.isVisible('text=Hover menu item'), false);
  const r = await tool('browser_hover', { name: 'Hover me' });
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /pointer over/);
  assert.equal(await page.isVisible('text=Hover menu item'), true);
  await tool('browser_close', { tab });
});

test('dragging a card into a column drops it (drag and drop)', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'dnd');
  const r = await tool('browser_drag', { from: { name: 'Card A' }, to: { name: 'Done column' } });
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /drag and drop/);
  assert.equal(await page.evaluate(() => !!document.querySelector('#done #cardA')), true, 'Card A is inside the Done column');
  await tool('browser_close', { tab });
});

test('dragging a slider moves it (mouse drag)', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'slider');
  assert.equal(await page.inputValue('#vol'), '10');
  const r = await tool('browser_drag', { from: { name: 'Volume' }, to: { name: 'Done column' } });
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /mouse drag/);
  assert.notEqual(await page.inputValue('#vol'), '10');
  await tool('browser_close', { tab });
});

test('scrolling right moves a wide board sideways', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'sideways');
  const r = await tool('browser_scroll', { direction: 'right', name: 'Board', amount: 200 });
  assert.ok(r.text, JSON.stringify(r));
  assert.match(r.text, /scrolled right inside the "Board" pane/);
  assert.ok(await page.evaluate(() => document.querySelector('#board').scrollLeft) > 0);
  await tool('browser_close', { tab });
});

const watchMouse = (page) => page.evaluate(() => { window.__ev = []; for (const t of ['mousedown', 'mouseup', 'click']) addEventListener(t, (e) => window.__ev.push(e.type), true); });

test('a drag whose end names nothing leaves no button pressed', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'dragnone');
  await watchMouse(page);
  const r = await tool('browser_drag', { from: { name: 'Card A' }, to: { name: 'Nonesuch' } });
  assert.match(r.error || '', /Nothing called "Nonesuch" on this page/);
  assert.deepEqual(await page.evaluate(() => window.__ev), [], 'the page saw no mouse button at all');
  const c = await tool('browser_click', { name: 'No menu here' });
  assert.ok(c.text, JSON.stringify(c));
  assert.deepEqual(await page.evaluate(() => window.__ev), ['mousedown', 'mouseup', 'click'], 'a later click is a normal click');
  await tool('browser_close', { tab });
});

test('a drag that fails after the press still lets the button go', { skip: SKIP }, async () => {
  const { tab, page } = await e2e.openFixture('browser-actions.html', 'dragfail');
  await tool('browser_hover', { name: 'Hover me' }); // the debugger is attached now
  await watchMouse(page);
  const err = await e2e.sw.evaluate(async (tabId) => { try { await drag(tabId, { x: 60, y: 120 }, { x: 'bad', y: 'bad' }); return null; } catch (e) { return String(e && e.message || e); } }, tab);
  assert.ok(err, 'the broken move was refused');
  assert.deepEqual(await page.evaluate(() => window.__ev), ['mousedown', 'mouseup', 'click'], 'the press was released');
  await tool('browser_close', { tab });
});
