// Side chats (Dec 3, 2026): where a chat can be copied from, and the Codex copy through codex app-server.
// The Claude fork point and the Codex steps follow what Claude Code 2.1.331 and Codex 0.155.0 did on this PC that
// day (src/sidechat.js has the details); a made-up app-server (test/fixtures/fake-codex.cjs) stands in for Codex.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { KEEP, claudeForkPoint, codexForkPoint, forkCodex } = require('../src/sidechat.js');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-sidechat-'));
test.after(() => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* still open */ } });
let n = 0;
function chatFile(lines) { const f = path.join(tmp, `chat-${n += 1}.jsonl`); fs.writeFileSync(f, lines.map((l) => JSON.stringify(l)).join('\n') + (lines.length ? '\n' : '')); return f; }
const prompt = (uuid, parentUuid, content = 'a question') => ({ type: 'user', uuid, parentUuid, isSidechain: false, message: { role: 'user', content } });
const entry = (type, uuid, parentUuid, extra = {}) => ({ type, uuid, parentUuid, isSidechain: false, message: { role: type, content: [{ type: 'text', text: 'x' }] }, ...extra });

test('the keep-time choices', () => {
  assert.deepEqual(KEEP, [{ min: 30, label: '30 minutes' }, { min: 120, label: '2 hours' }, { min: 1440, label: '1 day' }, { min: 10080, label: '1 week' }]);
});

test('the fork point of an idle chat is its last chain entry', () => {
  const f = chatFile([prompt('u1', null), entry('assistant', 'a1', 'u1'), entry('attachment', 'x1', 'a1'), entry('system', 's1', 'x1'),
    { type: 'last-prompt', lastPrompt: 'a question' }, entry('assistant', 'side1', 's1', { isSidechain: true })]);
  assert.equal(claudeForkPoint(f, { running: false }), 's1');
});

test('the fork point of a running chat is just before its newest prompt', () => {
  const f = chatFile([prompt('u1', null), entry('assistant', 'a1', 'u1'), entry('system', 's1', 'a1'), prompt('u2', 's1', 'the next question'),
    entry('assistant', 'a2', 'u2'), { type: 'user', uuid: 't1', parentUuid: 'a2', isSidechain: false, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'x', content: 'ok' }] } }]);
  assert.equal(claudeForkPoint(f, { running: true }), 's1');
});

test('a chat whose first reply is still running has no fork point, nor has an empty one', () => {
  assert.equal(claudeForkPoint(chatFile([prompt('u1', null), entry('assistant', 'a1', 'u1')]), { running: true }), null);
  assert.equal(claudeForkPoint(chatFile([]), { running: false }), null);
  assert.equal(claudeForkPoint(path.join(tmp, 'no-such-file.jsonl'), { running: false }), null);
});

test('array prompts count; tool results, meta lines and compact summaries do not', () => {
  const f = chatFile([prompt('u1', null), entry('assistant', 'a1', 'u1'),
    { type: 'user', uuid: 'u2', parentUuid: 'a1', isSidechain: false, message: { role: 'user', content: [{ type: 'text', text: 'blocks' }] } },
    entry('assistant', 'a2', 'u2'),
    { type: 'user', uuid: 'm1', parentUuid: 'a2', isSidechain: false, isMeta: true, message: { role: 'user', content: 'caveat' } },
    { type: 'user', uuid: 'c1', parentUuid: 'm1', isSidechain: false, isCompactSummary: true, message: { role: 'user', content: 'summary' } },
    { type: 'user', uuid: 't1', parentUuid: 'c1', isSidechain: false, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'x', content: 'ok' }] } }]);
  assert.equal(claudeForkPoint(f, { running: true }), 'a1');
});

test('a chat with a step still open is copied up to before its newest message, even when this app did not start that reply', () => {
  // answered in a terminal or the Claude app right now: the last step has no result yet
  const f = chatFile([prompt('u1', null), entry('assistant', 'a1', 'u1'), prompt('u2', 'a1', 'run the tests'),
    { type: 'assistant', uuid: 'a2', parentUuid: 'u2', isSidechain: false, message: { role: 'assistant', content: [{ type: 'tool_use', id: 'toolu_1', name: 'Bash', input: {} }] } }]);
  assert.equal(claudeForkPoint(f, { running: false }), 'a1');
  // the same chat once the step answered is idle: its last entry
  const g = chatFile([prompt('u1', null), entry('assistant', 'a1', 'u1'), prompt('u2', 'a1', 'run the tests'),
    { type: 'assistant', uuid: 'a2', parentUuid: 'u2', isSidechain: false, message: { role: 'assistant', content: [{ type: 'tool_use', id: 'toolu_1', name: 'Bash', input: {} }] } },
    { type: 'user', uuid: 't1', parentUuid: 'a2', isSidechain: false, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_1', content: 'ok' }] } },
    entry('assistant', 'a3', 't1')]);
  assert.equal(claudeForkPoint(g, { running: false }), 'a3');
});

test('a background helper\'s notice in a running reply is not taken for a new message', () => {
  const f = chatFile([prompt('u1', null), entry('assistant', 'a1', 'u1'), prompt('u2', 'a1', 'the next question'), entry('assistant', 'a2', 'u2'),
    prompt('n1', 'a2', '<task-notification>\n<task-id>x</task-id>\n<status>completed</status>\n</task-notification>'), entry('assistant', 'a3', 'n1')]);
  assert.equal(claudeForkPoint(f, { running: true }), 'a1');
});

test('the Codex fork point is the newest completed turn, whatever the order', () => {
  assert.equal(codexForkPoint([{ id: 't3', status: 'inProgress', startedAt: 3 }, { id: 't1', status: 'completed', startedAt: 1 }, { id: 't2', status: 'completed', startedAt: 2 }]), 't2');
  assert.equal(codexForkPoint([{ id: 't1', status: 'inProgress', startedAt: 1 }]), null);
  assert.equal(codexForkPoint([]), null);
});

const FAKE = path.join(__dirname, 'fixtures', 'fake-codex.cjs');
const TURNS = JSON.stringify([{ id: 't3', status: 'inProgress', startedAt: 3 }, { id: 't2', status: 'completed', startedAt: 2 }, { id: 't1', status: 'completed', startedAt: 1 }]);
const codexEnv = (extra) => ({ ...process.env, TM_CODEX_EXE: `node "${FAKE}"`, FAKE_CODEX_TURNS: TURNS, ...extra });
const log = (f) => fs.readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l));

test('forkCodex forks through the newest completed turn and lets the thread go', async () => {
  const argv = path.join(tmp, 'codex-1.jsonl');
  const r = await forkCodex('main-thread', { env: codexEnv({ TM_FAKE_ARGV_FILE: argv, FAKE_CODEX_FORK_ID: 'fork-1' }) });
  assert.deepEqual(r, { id: 'fork-1' });
  const req = log(argv);
  assert.deepEqual(req.map((x) => x.method), ['initialize', 'initialized', 'thread/turns/list', 'thread/fork', 'thread/unsubscribe']);
  assert.equal(req[2].params.threadId, 'main-thread');
  assert.deepEqual({ ...req[3].params }, { threadId: 'main-thread', lastTurnId: 't2', excludeTurns: true });
  assert.equal(req[4].params.threadId, 'fork-1');
});

test('the app\'s other Codex calls go to the codex TM_CODEX_EXE names (so tests never reach the real one)', async () => {
  const argv = path.join(tmp, 'codex-2.jsonl');
  const { codexThread } = require('../src/originals.js');
  const r = await codexThread('thread/delete', { threadId: 'tm-test-no-such-thread' }, { env: codexEnv({ TM_FAKE_ARGV_FILE: argv }) });
  assert.ok(!r.error, JSON.stringify(r));
  assert.ok(fs.existsSync(argv) && log(argv).some((x) => x.method === 'thread/delete' && x.params.threadId === 'tm-test-no-such-thread'));
});

test('forkCodex reports a refused fork, and a thread with nothing finished', async () => {
  const a = await forkCodex('main-thread', { env: codexEnv({ FAKE_CODEX_FORK_ERROR: 'nope, refused' }) });
  assert.ok(a.error && /nope, refused/.test(a.error), JSON.stringify(a));
  const b = await forkCodex('main-thread', { env: codexEnv({ FAKE_CODEX_TURNS: JSON.stringify([{ id: 't1', status: 'inProgress', startedAt: 1 }]) }) });
  assert.deepEqual(b, { error: 'Nothing finished in that chat yet' });
});
