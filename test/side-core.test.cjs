// The sidebar's pure parts (Dec 21, 2026): the footer strip's tokens and where a popover opens.
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/ui/side-core.js');
const acc = (n) => Array.from({ length: n }, (_, i) => ({ id: 'a' + i }));

test('strip: up to six tokens, then +n; nine accounts leave three out', () => {
  assert.deepEqual(C.stripSplit(acc(0)), { shown: [], more: 0 });
  assert.equal(C.stripSplit(acc(3)).shown.length, 3); assert.equal(C.stripSplit(acc(3)).more, 0);
  assert.equal(C.stripSplit(acc(6)).more, 0);
  const s = C.stripSplit(acc(9)); assert.equal(s.shown.length, 6); assert.equal(s.more, 3);
  assert.equal(C.stripSplit(acc(7)).more, 1);
});
test('strip: a narrow footer shows fewer tokens, at least one, and says how many are left', () => {
  const s = C.stripSplit(acc(7), 100); assert.ok(s.shown.length <= 3 && s.shown.length >= 1, JSON.stringify(s.shown.length)); assert.equal(s.shown.length + s.more, 7);
  assert.equal(C.stripSplit(acc(4), 10).shown.length, 1);
  assert.equal(C.stripSplit(acc(3), 400).more, 0);
});
test('place: above a footer button it grows upward, at most 70% of the window tall, inside the window', () => {
  const p = C.place({ anchor: { left: 200, top: 800, right: 240, bottom: 840 }, size: { w: 340, h: 900 }, win: { w: 1280, h: 860 } });
  assert.equal(p.bottom, 860 - 800 + C.GAP); assert.ok(p.maxHeight <= Math.floor(860 * 0.7)); assert.ok(p.left >= C.MARGIN && p.left + p.width <= 1280 - C.MARGIN);
});
test('place: below a search-row button, right-aligned, and kept inside a small window', () => {
  const p = C.place({ anchor: { left: 190, top: 60, right: 218, bottom: 88 }, size: { w: 220, h: 200 }, win: { w: 360, h: 500 }, where: 'below', align: 'right' });
  assert.equal(p.top, 88 + C.GAP); assert.equal(p.left, 218 - 220 < C.MARGIN ? C.MARGIN : 218 - 220); assert.ok(p.left + p.width <= 360 - C.MARGIN);
  const phone = C.place({ anchor: { left: 0, top: 0, right: 10, bottom: 10 }, size: { w: 500, h: 100 }, win: { w: 360, h: 640 }, where: 'below' });
  assert.equal(phone.width, 360 - 2 * C.MARGIN);
});
test('filterOn: only a filter other than All', () => { assert.equal(C.filterOn('all'), false); assert.equal(C.filterOn('claude'), true); assert.equal(C.filterOn('star'), true); });
