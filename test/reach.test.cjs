// Reaching the person (Dec 18, 2026): the words of each message, merging a burst into one, the per-minute limit and
// Telegram's "slow down". Telegram and push are small stand-ins here; the real wires are tested in their own files.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createReach, compose } = require('../src/reach');

function rig(over = {}) {
  const sent = []; const pushed = []; let clock = 1_000_000; let tgReply = { ok: true };
  const telegram = { linked: () => over.unlinked !== true, send: async (t) => { sent.push(t); return typeof tgReply === 'function' ? tgReply() : tgReply; } };
  const r = createReach({ telegram, push: over.noPush ? null : async (m) => { pushed.push(m); return { ok: true }; }, now: () => clock, mergeMs: 1e9, ...over.opts });
  return { r, sent, pushed, tick: (ms) => { clock += ms; }, tg: (v) => { tgReply = v; } };
}

test('each message names the chat and says what happened, in plain words', () => {
  assert.equal(compose([{ kind: 'done', title: 'Garden shed', detail: 'Claude finished.' }]).text, '"Garden shed" finished: Claude finished.');
  assert.equal(compose([{ kind: 'done', title: 'Garden shed' }]).text, '"Garden shed" finished.');
  assert.equal(compose([{ kind: 'ask', title: 'Tax', detail: 'Which year?' }]).text, '"Tax" needs your answer: Which year?');
  assert.equal(compose([{ kind: 'ask', title: 'Tax' }]).text, '"Tax" needs your answer.');
  assert.equal(compose([{ kind: 'limit', title: 'Tax', detail: 'Claude (a@b.c) reached its usage limit.' }]).text, '"Tax" stopped: Claude (a@b.c) reached its usage limit.');
  assert.equal(compose([{ kind: 'schedule', title: 'Nightly tests', detail: 'finished: 12 passed.' }]).text, 'Scheduled run "Nightly tests" finished: 12 passed.');
  const p = compose([{ kind: 'ask', title: 'Tax', detail: 'Which year?', key: 'claude:1' }]);
  assert.deepEqual([p.title, p.body, p.key], ['Tax', 'Needs your answer: Which year?', 'claude:1']);
});

test('a long or messy title and detail are cut to one short line', () => {
  const t = compose([{ kind: 'ask', title: 'x\n'.repeat(100), detail: 'y '.repeat(500) }]).text;
  assert.ok(!t.includes('\n') && t.length < 260, t.length);
  assert.match(compose([{ kind: 'done' }]).text, /^"A chat" finished\.$/);
});

test('a burst becomes one message, the same chat twice is one line, and only the newest is kept', async () => {
  const { r, sent, pushed } = rig();
  r.notify({ kind: 'done', key: 'a', title: 'Alpha' }); r.notify({ kind: 'done', key: 'b', title: 'Beta' });
  r.notify({ kind: 'ask', key: 'c', title: 'Gamma', detail: 'Which?' }); r.notify({ kind: 'done', key: 'a', title: 'Alpha', detail: 'second time' });
  await r.flush();
  assert.equal(sent.length, 1);
  assert.equal(sent[0], '3 chats need you:\n- "Beta" finished.\n- "Gamma" needs your answer: Which?\n- "Alpha" finished: second time');
  assert.equal(pushed.length, 1); assert.equal(pushed[0].key, null, 'a push about several chats opens the list');
});

test('one event alone is sent as itself, and a push about one chat opens that chat', async () => {
  const { r, sent, pushed } = rig();
  r.notify({ kind: 'limit', key: 'k', title: 'Tax', detail: 'Claude hit its limit.' }); await r.flush();
  assert.deepEqual(sent, ['"Tax" stopped: Claude hit its limit.']); assert.equal(pushed[0].key, 'k');
});

test('many chats show the first eight and count the rest', async () => {
  const { r, sent } = rig();
  for (let i = 0; i < 12; i++) r.notify({ kind: 'done', key: 'k' + i, title: 'Chat ' + i });
  await r.flush(); const lines = sent[0].split('\n');
  assert.equal(lines[0], '12 chats need you:'); assert.equal(lines.length, 1 + 8 + 1); assert.equal(lines.at(-1), 'and 4 more.');
});

test('at most six messages a minute; the rest waits and joins the next one', async () => {
  const { r, sent, tick } = rig();
  for (let i = 0; i < 6; i++) { r.notify({ kind: 'done', key: 'a' + i, title: 'A' + i }); await r.flush(); tick(1000); }
  assert.equal(sent.length, 6);
  r.notify({ kind: 'done', key: 'x', title: 'X' }); await r.flush(); r.notify({ kind: 'done', key: 'y', title: 'Y' }); await r.flush();
  assert.equal(sent.length, 6, 'the seventh waits'); assert.equal(r.pending().length, 2);
  tick(60e3); await r.flush();
  assert.equal(sent.length, 7); assert.match(sent[6], /^2 chats need you:/);
});

test('Telegram saying slow down keeps the message for later and sends it whole', async () => {
  const { r, sent, tick, tg } = rig({ noPush: true });
  tg({ error: 'slow', code: 'rate', retryAfter: 30 });
  r.notify({ kind: 'done', key: 'a', title: 'Alpha' }); await r.flush();
  assert.equal(r.pending().length, 1, 'kept, not lost');
  tg({ ok: true }); await r.flush(); assert.equal(sent.length, 1, 'still waiting out the 30 s');
  tick(31e3); await r.flush(); assert.equal(sent.length, 2); assert.equal(r.pending().length, 0);
});

test('with Telegram not linked only the push goes, and a push that throws does not stop anything', async () => {
  const { r, sent, pushed } = rig({ unlinked: true });
  r.notify({ kind: 'done', key: 'a', title: 'Alpha' }); await r.flush();
  assert.equal(sent.length, 0); assert.equal(pushed.length, 1);
  const bad = createReach({ telegram: { linked: () => true, send: async () => ({ ok: true }) }, push: async () => { throw new Error('boom'); }, mergeMs: 1e9 });
  bad.notify({ kind: 'done', key: 'a', title: 'A' }); assert.deepEqual((await bad.flush()).push, { error: 'failed' });
});

test('the merge window really waits, then sends by itself', async () => {
  const sent = []; const r = createReach({ telegram: { linked: () => true, send: async (t) => { sent.push(t); return { ok: true }; } }, mergeMs: 60 });
  r.notify({ kind: 'done', key: 'a', title: 'A' }); r.notify({ kind: 'done', key: 'b', title: 'B' });
  assert.equal(sent.length, 0); await new Promise((x) => setTimeout(x, 200));
  assert.equal(sent.length, 1); assert.match(sent[0], /^2 chats need you/); r.close();
});

test('an event that is not one of the four kinds is ignored', () => {
  const { r } = rig(); assert.equal(r.notify({ kind: 'nonsense', title: 'x' }), false); assert.equal(r.notify(null), false); assert.equal(r.pending().length, 0);
});
