// The per-process bookkeeping for a chat's live Claude process (Dec 2, 2026, fix round 1).
const test = require('node:test');
const assert = require('node:assert/strict');
const { createProcs } = require('../src/procs.js');

const handle = (o = {}) => ({ alive: () => true, canTake: () => true, next: () => true, ...o });
const agents = (n) => Array.from({ length: n }, (_, i) => ({ id: 'a' + i, type: 'local_agent', description: 'x' }));

test('a new chat keeps its temporary key until adopted; then agentsOf finds it by the real key', () => {
  const P = createProcs(); const h = handle();
  const rec = P.add({ key: 'new', handle: h });
  P.setBg(rec, agents(2));
  assert.equal(P.agentsOf('claude:ID'), 0);
  P.adopt('new', 'claude:ID');
  assert.equal(P.agentsOf('claude:ID'), 2);
  assert.equal(P.agentsOf('new'), 0);
  assert.equal(P.forKey('claude:ID')[0], rec);
});

test('a block set under the temporary key follows the adoption, and an exit clears both keys', () => {
  const P = createProcs(); const h = handle();
  const rec = P.add({ key: 'new', handle: h });
  P.block('new'); P.adopt('new', 'claude:ID');
  assert.equal(P.isBlocked('claude:ID'), true);
  P.block('new'); // a stale block under the old name
  P.exit(rec);
  assert.equal(P.isBlocked('claude:ID'), false);
  assert.equal(P.isBlocked('new'), false);
});

test('a blocked key whose process no longer exists is not blocked', () => {
  const P = createProcs(); let up = true;
  P.add({ key: 'claude:X', handle: handle({ alive: () => up }) });
  P.block('claude:X');
  assert.equal(P.isBlocked('claude:X'), true);
  up = false;
  assert.equal(P.isBlocked('claude:X'), false);
  P.block('claude:GONE');
  assert.equal(P.isBlocked('claude:GONE'), false);
});

test('busy() is true only while a live process lists background work', () => {
  const P = createProcs(); const rec = P.add({ key: 'claude:X', handle: handle() });
  assert.equal(P.busy(), false);
  P.setBg(rec, agents(1)); assert.equal(P.busy(), true);
  P.setBg(rec, []); assert.equal(P.busy(), false);
});

test('tryNext: true when the process takes it; false (not a throw) when it refuses, throws or cannot', () => {
  const P = createProcs(); const got = [];
  assert.equal(P.tryNext(handle({ next: (t, l) => { got.push(t); return true; } }), 'hi', () => {}), true);
  assert.deepEqual(got, ['hi']);
  assert.equal(P.tryNext(handle({ next: () => false }), 'hi', () => {}), false);
  assert.equal(P.tryNext(handle({ next: () => { throw new Error('EPIPE'); } }), 'hi', () => {}), false);
  assert.equal(P.tryNext({ alive: () => true }, 'hi', () => {}), false);
  assert.equal(P.tryNext(null, 'hi', () => {}), false);
});

test('task activity is merged per task and dropped when the task leaves the list', () => {
  const P = createProcs(); const rec = P.add({ key: 'claude:X', handle: handle() });
  P.setBg(rec, agents(1));
  P.setTask(rec, { kind: 'task', id: 'a0', description: 'Running Sleep', toolUses: 1 });
  P.setTask(rec, { kind: 'task', id: 'a0', toolUses: 2 });
  assert.deepEqual(rec.tasks.get('a0'), { id: 'a0', description: 'Running Sleep', toolUses: 2 });
  P.setBg(rec, []);
  assert.equal(rec.tasks.size, 0);
});

test('liveOf(key) lists the tasks of every record of that chat, so one record ending does not blank the other', () => {
  const P = createProcs(); const a = P.add({ key: 'claude:X', handle: handle() }); const b = P.add({ key: 'claude:X', handle: handle() });
  P.setBg(a, agents(1)); P.setTask(a, { kind: 'task', id: 'a0', description: 'old' });
  P.setBg(b, agents(1)); P.setTask(b, { kind: 'task', id: 'a0', description: 'new' });
  P.exit(a);
  assert.deepEqual(P.liveOf('claude:X').map((t) => t.description), ['new']);
});
