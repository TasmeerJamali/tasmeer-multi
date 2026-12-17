// The pure parts of "Undo" for chat-list actions (Dec 18, 2026): what a chat looked like before, how that is put back,
// what the toast says, and the one-slot store (a new action replaces the old one; the time runs out).
const test = require('node:test');
const assert = require('node:assert/strict');
const undo = require('../src/undo.js');

const mkPrefs = () => ({
  meta: { a: { pin: true }, b: { folder: 'f1' }, c: { star: true, title: 'Mine' } },
  pinOrder: ['x', 'a', 'y'],
  folders: [{ id: 'f1', name: 'Garden', order: ['p', 'b', 'q'] }, { id: 'f2', name: 'Shop', order: [] }],
  unread: { a: true, b: true },
});

test('placementOf: the pin position and the folder with the place in it', () => {
  const p = mkPrefs();
  assert.deepEqual(undo.placementOf(p, 'a'), { pin: true, pinIndex: 1, folder: null, folderIndex: -1 });
  assert.deepEqual(undo.placementOf(p, 'b'), { pin: false, pinIndex: -1, folder: 'f1', folderIndex: 1 });
  assert.deepEqual(undo.placementOf(p, 'zzz'), { pin: false, pinIndex: -1, folder: null, folderIndex: -1 });
});

test('restorePlacement: a pinned chat goes back to its exact spot after being unpinned', () => {
  const p = mkPrefs(); const before = undo.placementOf(p, 'a');
  p.pinOrder = ['x', 'y']; p.meta.a = {}; // unpinned
  undo.restorePlacement(p, 'a', before);
  assert.deepEqual(p.pinOrder, ['x', 'a', 'y']); assert.equal(p.meta.a.pin, true);
});

test('restorePlacement: a chat in a folder goes back to the same place in it, after being moved to another folder', () => {
  const p = mkPrefs(); const before = undo.placementOf(p, 'b');
  p.folders[0].order = ['p', 'q']; p.folders[1].order = ['b']; p.meta.b = { folder: 'f2' };
  undo.restorePlacement(p, 'b', before);
  assert.deepEqual(p.folders[0].order, ['p', 'b', 'q']); assert.deepEqual(p.folders[1].order, []); assert.equal(p.meta.b.folder, 'f1');
});

test('restorePlacement: a chat that was in its project goes back there (out of the pins and every folder)', () => {
  const p = mkPrefs(); const before = undo.placementOf(p, 'm');
  p.pinOrder.push('m'); p.meta.m = { pin: true };
  undo.restorePlacement(p, 'm', before);
  assert.ok(!p.pinOrder.includes('m')); assert.equal(p.meta.m, undefined, 'an empty record is dropped');
});

test('restorePlacement: a folder that no longer exists leaves the chat in its project, not lost', () => {
  const p = mkPrefs(); const before = undo.placementOf(p, 'b');
  p.folders = p.folders.filter((f) => f.id !== 'f1'); p.meta.b = {};
  undo.restorePlacement(p, 'b', before);
  assert.equal((p.meta.b || {}).folder || null, null);
});

test('restorePlacement keeps other meta (star, title) and clamps a place past the end', () => {
  const p = mkPrefs(); const pl = { pin: true, pinIndex: 99, folder: null, folderIndex: -1 };
  undo.restorePlacement(p, 'c', pl);
  assert.equal(p.pinOrder[p.pinOrder.length - 1], 'c'); assert.equal(p.meta.c.star, true); assert.equal(p.meta.c.title, 'Mine');
});

test('snapshot: title, archive, star, own title and place of a chat', () => {
  const p = mkPrefs();
  const s = { key: 'c', engine: 'claude', title: 'Fix the upload path', archived: false, starred: false };
  const b = undo.snapshot(p, s, 'c');
  assert.equal(b.title, 'Fix the upload path'); assert.equal(b.archived, false); assert.equal(b.starred, true, 'this list stars it too');
  assert.equal(b.metaTitle, 'Mine'); assert.equal(b.engine, 'claude');
  assert.deepEqual(b.placement, undo.placementOf(p, 'c'));
  assert.equal(undo.snapshot(p, { ...s, archived: true }, 'c').archived, true);
});

test('toastText: the words for every action, with the chat name quoted and clipped', () => {
  const T = (op, extra) => undo.toastText(op, { title: 'Fix the upload path' }, extra);
  assert.equal(T({ kind: 'archive', on: true }), 'Archived "Fix the upload path"');
  assert.equal(T({ kind: 'archive', on: false }), 'Unarchived "Fix the upload path"');
  assert.equal(T({ kind: 'pin', on: true }), 'Pinned "Fix the upload path"');
  assert.equal(T({ kind: 'pin', on: false }), 'Unpinned "Fix the upload path"');
  assert.equal(T({ kind: 'star', on: true }), 'Starred "Fix the upload path"');
  assert.equal(T({ kind: 'star', on: false }), 'Unstarred "Fix the upload path"');
  assert.equal(T({ kind: 'move', to: 'f1' }, 'Garden'), 'Moved "Fix the upload path" to "Garden"');
  assert.equal(T({ kind: 'move', to: 'project' }), 'Moved "Fix the upload path" back to its project');
  assert.equal(T({ kind: 'move', to: 'pinned' }), 'Pinned "Fix the upload path"');
  assert.equal(T({ kind: 'rename', title: 'New words' }), 'Renamed "Fix the upload path" to "New words"');
  assert.equal(undo.toastText({ kind: 'mark-all-read' }, null), 'Marked every chat as read');
  assert.match(undo.toastText({ kind: 'archive', on: true }, { title: 'x'.repeat(80) }), /^Archived "x{39}…"$/);
});

test('which actions can be undone: the ones in the brief, and nothing else', () => {
  for (const k of ['archive', 'pin', 'star', 'move', 'rename']) assert.equal(undo.undoable({ kind: k }), true, k);
  for (const k of ['place', 'sort', 'new-folder', 'delete-folder', 'theme', 'chrome', 'side']) assert.equal(undo.undoable({ kind: k }), false, k);
});

test('createUndo: one slot. A new record replaces the old one, which can then not be used', () => {
  const u = undo.createUndo({ ttl: 6000 });
  const a = u.set({ op: 'archive' }); const b = u.set({ op: 'pin' });
  assert.notEqual(a, b);
  assert.equal(u.take(a), null, 'the replaced one is gone');
  assert.deepEqual(u.take(b), { op: 'pin', id: b }); assert.equal(u.take(b), null, 'one use only');
});

test('createUndo: the record is dropped when its time is up', async () => {
  const u = undo.createUndo({ ttl: 30 });
  const a = u.set({ op: 'archive' });
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(u.take(a), null); assert.equal(u.size(), 0);
});

test('createUndo: clear() forgets it, and its timer does not keep the process alive', () => {
  const u = undo.createUndo({ ttl: 60000 });
  u.set({ op: 'x' }); u.clear(); assert.equal(u.size(), 0);
});
