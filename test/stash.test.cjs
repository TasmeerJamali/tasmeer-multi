// The prompt stash's store (Dec 18, 2026): a chat's parked drafts, at most 20, newest first, kept in prefs.
const test = require('node:test');
const assert = require('node:assert/strict');
const stash = require('../src/stash.js');

const file = (n) => ({ path: 'C:\\tmp\\' + n, name: n, ext: 'PNG', size: 10 });

test('clean: keeps words and files, drops anything else, nothing empty is kept', () => {
  assert.equal(stash.clean({ text: '   ', files: [] }), null);
  assert.equal(stash.clean(null), null);
  assert.equal(stash.clean({ text: 42 }), null);
  const c = stash.clean({ text: 'hello', files: [file('a.png'), { path: 5 }, null, { path: 'x', name: 'x', secret: 'no' }] });
  assert.equal(c.text, 'hello'); assert.equal(c.files.length, 2);
  assert.deepEqual(Object.keys(c.files[1]).sort(), ['ext', 'name', 'path', 'size'].filter((k) => k in c.files[1]).sort());
  assert.ok(!('secret' in c.files[1]));
  assert.equal(stash.clean({ text: '', files: [file('a.png')] }).files.length, 1, 'files alone are a draft too');
});

test('clean: a huge picture preview is not kept (prefs stay small); words and files are capped', () => {
  const big = { ...file('b.png'), thumb: 'data:image/jpeg;base64,' + 'A'.repeat(200000), dims: '10x10' };
  const small = { ...file('s.png'), thumb: 'data:image/jpeg;base64,AAAA', dims: '2x2' };
  const c = stash.clean({ text: 'x'.repeat(300000), files: [big, small, ...Array.from({ length: 40 }, (_, i) => file('f' + i))] });
  assert.equal(c.files[0].thumb, undefined); assert.equal(c.files[1].thumb, small.thumb);
  assert.equal(c.files.length, 20); assert.equal(c.text.length, 100000);
});

test('add: newest first, with an id and a time; at most 20 per chat (the oldest goes)', () => {
  let list = [];
  for (let i = 0; i < 23; i++) list = stash.add(list, { text: 'draft ' + i }, 1000 + i);
  assert.equal(list.length, 20); assert.equal(list[0].text, 'draft 22'); assert.equal(list[19].text, 'draft 3');
  assert.equal(new Set(list.map((x) => x.id)).size, 20); assert.equal(list[0].at, 1022);
});

test('add: an empty draft is not stashed, and the list is not changed', () => {
  const list = [{ id: 'a', text: 'x', files: [], at: 1 }];
  assert.equal(stash.add(list, { text: '  ' }), list);
});

test('take: the picked one comes out and leaves the list; an unknown id changes nothing', () => {
  const list = stash.add(stash.add([], { text: 'one' }, 1), { text: 'two' }, 2);
  const r = stash.take(list, list[1].id);
  assert.equal(r.item.text, 'one'); assert.deepEqual(r.list.map((x) => x.text), ['two']);
  const none = stash.take(list, 'nope'); assert.equal(none.item, null); assert.equal(none.list, list);
});

test('mergeBack: the stashed words go ABOVE what is already typed; its files go first, no file twice', () => {
  const item = { text: 'stashed words', files: [file('a.png'), file('b.png')] };
  const m = stash.mergeBack(item, 'typed since', [file('b.png'), file('c.png')]);
  assert.equal(m.text, 'stashed words\n\ntyped since');
  assert.deepEqual(m.files.map((f) => f.name), ['a.png', 'b.png', 'c.png']);
  assert.equal(stash.mergeBack(item, '', []).text, 'stashed words');
  assert.equal(stash.mergeBack({ text: '', files: [] }, 'only typed', []).text, 'only typed');
  assert.equal(stash.mergeBack(item, '   \n', []).text, 'stashed words', 'blank typing is not kept under it');
});

test('label: the first line, clipped, and the number of files', () => {
  assert.equal(stash.label({ text: 'Fix the upload path\nand then more', files: [] }), 'Fix the upload path');
  assert.equal(stash.label({ text: 'x'.repeat(100), files: [] }), 'x'.repeat(59) + '…');
  assert.equal(stash.label({ text: 'hi', files: [file('a'), file('b')] }), 'hi (2 files)');
  assert.equal(stash.label({ text: '', files: [file('a')] }), '1 file');
});

test('forPrefs: reads what prefs hold, and ignores anything broken or too long', () => {
  const prefs = { stash: { a: [{ id: '1', text: 'ok', files: [], at: 5 }, { nope: 1 }], b: 'bad' } };
  assert.equal(stash.listOf(prefs, 'a').length, 1);
  assert.deepEqual(stash.listOf(prefs, 'b'), []); assert.deepEqual(stash.listOf({}, 'a'), []);
  const long = { stash: { a: Array.from({ length: 30 }, (_, i) => ({ id: 'i' + i, text: 't', files: [], at: i })) } };
  assert.equal(stash.listOf(long, 'a').length, 20);
});
