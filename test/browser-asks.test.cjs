// The queue of the app's own asks to the user (Dec 2, 2026): one shown at a time, the same site shares one answer,
// no answer in 10 minutes is a no, and a run that ends says no to what still waits.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createAskQueue, createAskSlot } = require('../src/browsers/asks.js');

function queue(extra = {}) {
  const shown = []; const cleared = [];
  const q = createAskQueue({ show: (a) => shown.push(a), clear: (a) => cleared.push(a), ...extra });
  return { q, shown, cleared };
}

test('asks show one at a time', async () => {
  const { q, shown, cleared } = queue();
  const a = q.ask({ kind: 'site', site: 'a.example' });
  const b = q.ask({ kind: 'site', site: 'b.example' });
  assert.equal(shown.length, 1);
  assert.equal(shown[0].site, 'a.example');
  assert.equal(q.settle(shown[0].id, 'chat'), true);
  assert.equal(await a, 'chat');
  assert.equal(cleared.length, 1);
  assert.equal(shown.length, 2);
  assert.equal(shown[1].site, 'b.example');
  q.settle(shown[1].id, 'deny');
  assert.equal(await b, 'deny');
  assert.equal(q.settle('nope', 'chat'), false);
});

test('asks for the same site share one answer', async () => {
  const { q, shown } = queue();
  const a = q.ask({ kind: 'site', site: 'a.example' });
  const b = q.ask({ kind: 'site', site: 'a.example' });
  const c = q.ask({ kind: 'site', site: 'other.example' });
  assert.equal(shown.length, 1);
  q.settle(shown[0].id, 'always');
  assert.deepEqual(await Promise.all([a, b]), ['always', 'always']);
  assert.equal(shown.length, 2, 'the sharing ask never showed on its own');
  assert.equal(shown[1].site, 'other.example');
  q.settle(shown[1].id, 'deny'); await c;
});

test('no answer in 10 minutes is a no', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { q, shown, cleared } = queue();
  const a = q.ask({ kind: 'site', site: 'a.example' });
  const b = q.ask({ kind: 'site', site: 'b.example' });
  t.mock.timers.tick(599999);
  assert.equal(shown.length, 1);
  t.mock.timers.tick(1);
  assert.deepEqual(await a, { answer: 'deny', reason: 'no answer' });
  assert.equal(cleared.length, 1);
  assert.equal(shown.length, 2, 'the next one shows, with its own 10 minutes');
  t.mock.timers.tick(599999);
  q.settle(shown[1].id, 'chat');
  assert.equal(await b, 'chat');
});

test('a run that ends answers its waiting asks no', async () => {
  const { q, shown, cleared } = queue();
  const a = q.ask({ kind: 'site', site: 'a.example' });
  const b = q.ask({ kind: 'js', code: '1+1' });
  q.cancelAll('deny');
  assert.equal(await a, 'deny');
  assert.equal(await b, 'deny');
  assert.equal(cleared.length, 1);
  assert.equal(shown.length, 1, 'the waiting one never showed');
});

// the run's one ask slot: a Claude ask and the app's own ask never bury each other
function slotWithQueue(extra = {}) {
  const shown = [];
  const slot = createAskSlot({ render: (a) => shown.push(a && a.id) });
  const q = createAskQueue({ show: (a) => slot.appShow(a), clear: (a) => slot.appClear(a), ...extra });
  return { slot, q, shown };
}
const CLAUDE = { id: 'toolu_1', kind: 'permission' };

test('a Claude ask over a site ask shows first; answered, the site ask comes back', async () => {
  const { slot, q, shown } = slotWithQueue();
  const a = q.ask({ kind: 'site', site: 'a.example' });
  const id = shown[0];
  slot.claude(CLAUDE);
  assert.equal(slot.current().id, 'toolu_1');
  slot.claudeDone('toolu_1');
  assert.equal(slot.current().id, id, 'the site ask is back');
  q.settle(id, 'chat'); assert.equal(await a, 'chat');
  assert.equal(slot.current(), null);
});

test('ask-cancel of the Claude ask brings the site ask back too', async () => {
  const { slot, q, shown } = slotWithQueue();
  const a = q.ask({ kind: 'site', site: 'a.example' }); const id = shown[0];
  slot.claude(CLAUDE); slot.claudeDone(CLAUDE.id);
  assert.equal(slot.current().id, id);
  q.cancelAll('deny'); assert.equal(await a, 'deny');
});

test('a site ask that times out while a Claude ask shows never comes back', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { slot, q } = slotWithQueue();
  const a = q.ask({ kind: 'site', site: 'a.example' });
  slot.claude(CLAUDE);
  t.mock.timers.tick(600000);
  assert.equal((await a).reason, 'no answer');
  slot.claudeDone('toolu_1');
  assert.equal(slot.current(), null, 'nothing dead is shown');
});

test('an app ask that arrives while a Claude ask shows waits under it', async () => {
  const { slot, q, shown } = slotWithQueue();
  slot.claude(CLAUDE);
  const a = q.ask({ kind: 'site', site: 'a.example' });
  assert.equal(slot.current().id, 'toolu_1');
  slot.claudeDone('toolu_1');
  const id = slot.current().id; assert.match(id, /^ask-/);
  q.settle(id, 'deny'); assert.equal(await a, 'deny');
  assert.equal(slot.current(), null);
});

test('parallel JavaScript asks on one site get their own card and their own answer', async () => {
  const { q, shown } = queue();
  const a = q.ask({ kind: 'js', site: 'a.example', rowId: 'chrome:Default', code: 'document.title' });
  const b = q.ask({ kind: 'js', site: 'a.example', rowId: 'chrome:Default', code: 'fetch("/api/secrets")' });
  assert.equal(shown.length, 1);
  assert.equal(shown[0].code, 'document.title');
  q.settle(shown[0].id, { answer: 'allow' });
  assert.deepEqual(await a, { answer: 'allow' });
  assert.equal(shown.length, 2, 'the second code gets its own card');
  assert.equal(shown[1].code, 'fetch("/api/secrets")');
  q.settle(shown[1].id, { answer: 'deny' });
  assert.deepEqual(await b, { answer: 'deny' });
});

test('the same site on two browsers gets two cards', async () => {
  const { q, shown } = queue();
  const a = q.ask({ kind: 'site', site: 'a.example', rowId: 'chrome:Default' });
  const b = q.ask({ kind: 'site', site: 'a.example', rowId: 'edge:Default' });
  const c = q.ask({ kind: 'site', site: 'a.example', rowId: 'chrome:Default' });
  q.settle(shown[0].id, 'always');
  assert.deepEqual(await Promise.all([a, c]), ['always', 'always'], 'same browser still shares');
  assert.equal(shown.length, 2);
  assert.equal(shown[1].rowId, 'edge:Default');
  q.settle(shown[1].id, 'deny');
  assert.equal(await b, 'deny');
});
