// The right-click menu's pure parts (Dec 20, 2026): where it opens, where a submenu opens, how the keys move, and
// what typing in an open menu finds. No window: src/ui/menu-core.js is the same file the window loads.
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/ui/menu-core.js');

const VIEW = { vw: 1280, vh: 860 };
const items = [
  { id: '0', label: 'Open' },
  { type: 'separator' },
  { id: '2', label: 'Pin to top' },
  { id: '3', label: 'Rename...', enabled: false },
  { id: '4', label: 'Move to folder', sub: [
    { id: '4.0', label: 'Work', type: 'radio', checked: true },
    { id: '4.1', label: 'Personal', type: 'radio', checked: false },
    { type: 'separator' },
    { id: '4.3', label: 'Back to its project', enabled: false },
  ] },
  { id: '5', label: 'Export', sub: [
    { id: '5.0', label: 'Export as Markdown...' },
    { id: '5.1', label: 'Export as Markdown (secrets hidden)...' },
  ] },
  { type: 'separator' },
  { id: '7', label: 'Delete permanently...', danger: true },
];

test('the keys move over what can be picked: separators and greyed-out items are skipped, and the ends wrap', () => {
  assert.equal(C.step(items, -1, 1), 0, 'Down from nothing: the first item');
  assert.equal(C.step(items, -1, -1), 7, 'Up from nothing: the last item');
  assert.equal(C.step(items, 0, 1), 2, 'over the separator');
  assert.equal(C.step(items, 2, 1), 4, 'over the greyed-out Rename');
  assert.equal(C.step(items, 7, 1), 0, 'past the end: back to the top');
  assert.equal(C.step(items, 0, -1), 7, 'before the start: the bottom');
  assert.equal(C.step([{ type: 'separator' }, { id: '1', label: 'x', enabled: false }], -1, 1), -1, 'nothing to pick');
  assert.equal(C.edge(items), 0); assert.equal(C.edge(items, true), 7);
  assert.equal(C.pickable(items[3]), false); assert.equal(C.pickable(items[1]), false); assert.equal(C.pickable(items[4]), true, 'a submenu opens');
});

test('it opens at the pointer, and flips left or up where it would run off the window; a menu taller than the window scrolls', () => {
  const size = { w: 240, h: 400 };
  assert.deepEqual(C.place({ x: 100, y: 120 }, size, VIEW), { left: 100, top: 120, maxH: 0, origin: 'left top' });
  const br = C.place({ x: 1200, y: 700 }, size, VIEW);
  assert.equal(br.left, 960, 'to the left of the pointer'); assert.equal(br.top, 300, 'above the pointer'); assert.equal(br.origin, 'right bottom');
  const tight = C.place({ x: 4, y: 20 }, { w: 240, h: 1000 }, VIEW);
  assert.equal(tight.left, 8, 'kept 8 px inside'); assert.equal(tight.top, 8); assert.equal(tight.maxH, 844, 'scrolls within the window');
  const mid = C.place({ x: 600, y: 600 }, size, VIEW); // 400 tall does not fit below 600 (860 - 8), nor above (600 - 8 = 592)? it does above
  assert.equal(mid.top, 200);
  const neither = C.place({ x: 600, y: 430 }, { w: 240, h: 500 }, VIEW); // 422 below, 422 above: pushed up to fit
  assert.equal(neither.top, 352); assert.equal(neither.maxH, 0);
});

test('under a button it opens below and lines up with the button, or above when there is no room below', () => {
  const btn = { left: 40, top: 800, right: 72, bottom: 830 };
  const p = C.place({ anchor: btn }, { w: 260, h: 300 }, VIEW);
  assert.equal(p.top, 800 - 4 - 300, 'above the button'); assert.equal(p.left, 40); assert.equal(p.origin, 'left bottom');
  const q = C.place({ anchor: { left: 1250, top: 10, right: 1270, bottom: 40 } }, { w: 260, h: 300 }, VIEW);
  assert.equal(q.top, 44); assert.equal(q.left, 1270 - 260, 'its right edge on the button\'s right edge'); assert.equal(q.origin, 'right top');
});

test('a submenu opens beside its item, on the right unless that runs off the window, and stays inside top to bottom', () => {
  const panel = { left: 100, top: 100, right: 340, bottom: 500 };
  const item = { left: 105, top: 300, right: 335, bottom: 330 };
  assert.deepEqual(C.placeSub(panel, item, { w: 200, h: 120 }, VIEW), { left: 336, top: 295, side: 'right' });
  const nearRight = C.placeSub({ left: 1000, top: 100, right: 1240, bottom: 500 }, item, { w: 200, h: 120 }, VIEW);
  assert.equal(nearRight.side, 'left'); assert.equal(nearRight.left, 1000 - 200 + 4);
  const low = C.placeSub(panel, { left: 105, top: 820, right: 335, bottom: 850 }, { w: 200, h: 300 }, VIEW);
  assert.equal(low.top, 860 - 8 - 300, 'pushed up to fit');
});

test('typing in an open menu finds items in its submenus too, best first, with where each one lives', () => {
  const leaves = C.flatten(items);
  assert.deepEqual(leaves.map((l) => l.id), ['0', '2', '4.0', '4.1', '5.0', '5.1', '7'], 'greyed-out and separators are left out');
  assert.equal(leaves.find((l) => l.id === '4.0').path, 'Move to folder');
  const ex = C.filter(items, 'markd');
  assert.deepEqual(ex.map((x) => x.id), ['5.0', '5.1']); assert.equal(ex[0].path, 'Export');
  assert.deepEqual(C.filter(items, 'work').map((x) => x.id), ['4.0'], 'a folder by its name');
  assert.deepEqual(C.filter(items, 'del').map((x) => x.id), ['7']);
  assert.equal(C.filter(items, 'zzzz').length, 0);
  assert.equal(C.filter(items, '   ').length, 0, 'nothing typed: nothing to show');
  assert.equal(C.filter(items, 'pin')[0].id, '2');
});
