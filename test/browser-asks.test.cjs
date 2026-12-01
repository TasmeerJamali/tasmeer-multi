// The queue of the app's own asks to the user (Dec 2, 2026): one shown at a time, the same site shares one answer,
// no answer in 10 minutes is a no, and a run that ends says no to what still waits.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createAskQueue } = require('../src/browsers/asks.js');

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
