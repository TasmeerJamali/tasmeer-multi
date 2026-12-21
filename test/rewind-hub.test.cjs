// "Rewind to here" (src/checkpointhub.js), round 2 SYNC (Dec 21, 2026): Chat takes THIS chat back in place (the hub's rewindChat);
// Fork from here is the old behaviour (a new chat). The words of every refusal. The hub's dependencies are stubs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createCheckpointHub } = require('../src/checkpointhub.js');

function setup({ session, records, runs = new Map(), mixedChat = null, live = false }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-rwh-'));
  fs.writeFileSync(path.join(root, 'checkpoints.json'), JSON.stringify({ v: 1, chats: { [session.key]: { next: records.length + 1, items: records } }, redo: {} }));
  const calls = []; const handlers = {};
  const d = {
    root: () => root, prefs: () => ({}), save() {}, send() {}, handle: (n, f) => { handlers[n] = f; }, every() {}, atStart() {},
    sessions: () => [session], runs: () => runs, host: () => ({ message: async () => ({ response: 1 }) }), viewKey: () => null, log() {},
    mixedChat: () => mixedChat, isLive: () => live,
    forkChat: async (key, o) => { calls.push(['fork', key, o]); return { key: 'claude:forked' }; },
    rewindCodex: async (key, s, rec) => { calls.push(['codex', rec.text]); return { ok: true, turn: 't' }; },
    rewindChat: async (key, s, at) => { calls.push(['rewind', key, at]); return { ok: true, leaf: 'leaf-1' }; },
    mixedCut: (key, turnAt) => calls.push(['cut', key, turnAt]), reopen: (k) => calls.push(['reopen', k]),
  };
  const hub = createCheckpointHub(d);
  return { hub, handlers, calls };
}
const rec = (extra = {}) => ({ n: 1, at: Date.now() - 5000, kind: 'message', text: 'Two', pos: '11111111-1111-4111-8111-111111111111', turnAt: 0, top: 'x', sha: 'y', tree: 'z', ...extra });
const claude = { key: 'claude:abc', engine: 'claude', id: 'abc', file: 'C:/x/abc.jsonl', cwd: '' };

test('Chat takes this chat back in place at the recorded point, and the window reloads it', async () => {
  const { handlers, calls } = setup({ session: claude, records: [rec()] });
  const info = await handlers['checkpoint-info'](null, 'claude:abc', 1);
  assert.equal(info.chat.why, null); assert.equal(info.fork.why, null);
  const r = await handlers.rewind(null, 'claude:abc', 1, 'chat');
  assert.equal(r.ok, true); assert.equal(r.rewound, true); assert.equal(r.forkKey, undefined, 'no new chat');
  assert.deepEqual(calls.filter((c) => c[0] === 'rewind'), [['rewind', 'claude:abc', '11111111-1111-4111-8111-111111111111']]);
  assert.equal(calls.some((c) => c[0] === 'fork'), false);
  assert.ok(calls.some((c) => c[0] === 'reopen'));
});
test('Fork from here is the old behaviour: a new chat, the original stays', async () => {
  const { handlers, calls } = setup({ session: claude, records: [rec()] });
  const r = await handlers.rewind(null, 'claude:abc', 1, 'fork');
  assert.equal(r.ok, true); assert.equal(r.forkKey, 'claude:forked'); assert.equal(r.rewound, undefined);
  assert.equal(calls.some((c) => c[0] === 'rewind'), false, 'the original is not touched');
  assert.deepEqual(calls.find((c) => c[0] === 'fork')[2], { upTo: '11111111-1111-4111-8111-111111111111', turnAt: 0 });
});
test('Chat is refused, with its words, when the chat is working, has helpers running, or the message was the first', async () => {
  let s = setup({ session: claude, records: [rec()], runs: new Map([['claude:abc', { done: false }]]) });
  assert.match((await s.handlers.rewind(null, 'claude:abc', 1, 'chat')).error, /working right now/);
  assert.equal(s.calls.length, 0);
  s = setup({ session: claude, records: [rec()], live: true });
  assert.match((await s.handlers.rewind(null, 'claude:abc', 1, 'chat')).error, /helper agents/);
  s = setup({ session: claude, records: [rec({ pos: null })] });
  assert.match((await s.handlers.rewind(null, 'claude:abc', 1, 'chat')).error, /first one/);
  assert.match((await s.handlers.rewind(null, 'claude:abc', 1, 'fork')).error, /first one/);
});
test('a chat Claude and GPT share: Chat goes back and the record forgets the turns from there; GPT turns after it refuse it, Fork stays open', async () => {
  const mixedSession = { key: 'mixed:m1', engine: 'mixed', id: 'm1', file: 'C:/x/m1.json', cwd: '', parts: [{ engine: 'claude', file: 'C:/x/abc.jsonl', key: 'claude:abc', id: 'abc' }] };
  const at = 5000;
  let s = setup({ session: mixedSession, records: [rec({ turnAt: at })], mixedChat: { turns: [{ engine: 'claude', at: 1000 }, { engine: 'claude', at }] } });
  const r = await s.handlers.rewind(null, 'mixed:m1', 1, 'chat');
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(s.calls.filter((c) => c[0] === 'cut'), [['cut', 'mixed:m1', at]]);
  s = setup({ session: mixedSession, records: [rec({ turnAt: at })], mixedChat: { sessions: { codex: 'x' }, turns: [{ engine: 'claude', at: 1000 }, { engine: 'codex', at: 6000 }] } });
  const info = await s.handlers['checkpoint-info'](null, 'mixed:m1', 1);
  assert.match(info.chat.why, /GPT answered/); assert.match(info.fork.why, /GPT answered/, 'the fork has the same limit as before');
});
test('a Codex chat can be taken back (the app-server does it); a Gemini chat says what works', async () => {
  const codex = { key: 'codex:c1', engine: 'codex', id: 'c1', file: 'C:/x/c1.jsonl', cwd: '' };
  let s = setup({ session: codex, records: [rec({ pos: null })] });
  assert.equal((await s.handlers['checkpoint-info'](null, 'codex:c1', 1)).chat.why, null);
  const r = await s.handlers.rewind(null, 'codex:c1', 1, 'chat');
  assert.equal(r.ok, true, JSON.stringify(r)); assert.deepEqual(s.calls.filter((c) => c[0] === 'codex').map((c) => c[1]), ['Two'], 'Codex gets the checkpoint (its words and time)');
  const agy = { key: 'antigravity:g1', engine: 'antigravity', id: 'g1', file: 'C:/x/g1.db', cwd: '' };
  s = setup({ session: agy, records: [rec()] });
  assert.match((await s.handlers['checkpoint-info'](null, 'antigravity:g1', 1)).chat.why, /Claude and Codex chats/);
});
