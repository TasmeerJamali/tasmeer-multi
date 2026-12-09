// Forking a chat (Dec 10, 2026; Tasmeer: "add option to fork the chats end to end please"): a copy of a Claude chat's
// history file under a new chat id, named "<name> (fork)", that Claude Code resumes like any chat. The original is
// never touched.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const fork = require('../src/fork');

const SRC_ID = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'; const NEW_ID = '9f9f9f9f-1111-4222-8333-444444444444';
const line = (o) => JSON.stringify(o);
const entry = (type, uuid, parentUuid, extra = {}) => ({ type, uuid, parentUuid, sessionId: SRC_ID, timestamp: '2026-12-10T10:00:00.000Z', cwd: '/tmp/demo', isSidechain: false, ...extra });
function chatFile(lines, { tail = '' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-fork-')); const file = path.join(dir, SRC_ID + '.jsonl');
  fs.writeFileSync(file, lines.map(line).join('\n') + '\n' + tail);
  return file;
}
const read = (file) => fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const LINES = [
  { type: 'custom-title', customTitle: 'Plan the shed', sessionId: SRC_ID },
  entry('user', 'u1', null, { message: { role: 'user', content: 'Plan the garden shed build' } }),
  entry('assistant', 'a1', 'u1', { message: { role: 'assistant', content: [{ type: 'text', text: 'Base, frame, roof, door.' }] } }),
  { type: 'mode', mode: 'normal', sessionId: SRC_ID },
  entry('user', 'u2', 'a1', { message: { role: 'user', content: 'And the cost?' } }),
  entry('assistant', 'a2', 'u2', { message: { role: 'assistant', content: [{ type: 'text', text: 'About $900.' }] } }),
  { type: 'summary', summary: 'Shed plan', leafUuid: 'a2' },
];

test('the name: "<name> (fork)", and a chat with no name gets one', () => {
  assert.equal(fork.title('NEO 1'), 'NEO 1 (fork)');
  assert.equal(fork.title('  '), 'Chat (fork)');
  assert.equal(fork.title('x'.repeat(300)).length <= 200, true);
});

test('a Claude chat copies under a new id: every line names the new chat, the fork name comes first and last, nothing else changes', async () => {
  const src = chatFile(LINES); const before = fs.readFileSync(src);
  const r = await fork.copyClaude(src, { id: NEW_ID, title: 'Plan the shed (fork)' });
  assert.equal(r.file, path.join(path.dirname(src), NEW_ID + '.jsonl'));
  assert.deepEqual(fs.readFileSync(src), before, 'the original is byte for byte the same');
  const out = read(r.file);
  assert.deepEqual(out[0], { type: 'custom-title', customTitle: 'Plan the shed (fork)', sessionId: NEW_ID });
  assert.deepEqual(out[out.length - 1], out[0], 'the last name line wins in Claude Code, so the fork name is last too');
  const body = out.slice(1, -1);
  assert.equal(body.some((o) => o.type === 'custom-title'), false, "the original's own name lines stay behind");
  const want = LINES.filter((o) => o.type !== 'custom-title').map((o) => ('sessionId' in o ? { ...o, sessionId: NEW_ID } : o));
  assert.deepEqual(body, want);
  assert.deepEqual(fs.readdirSync(path.dirname(src)).sort(), [NEW_ID + '.jsonl', SRC_ID + '.jsonl'].sort(), 'no half-written file left beside it');
});

test('copied up to a point: a reply still running is left out', async () => {
  const src = chatFile(LINES);
  const r = await fork.copyClaude(src, { id: NEW_ID, title: 'T (fork)', upTo: 'a1' });
  assert.deepEqual(read(r.file).slice(1, -1).map((o) => o.uuid || o.type), ['u1', 'a1']);
});

test('a line still being written at the end is left out; an unknown point copies nothing and says so', async () => {
  const src = chatFile(LINES, { tail: '{"type":"assistant","uuid":"a3","mess' });
  const r = await fork.copyClaude(src, { id: NEW_ID, title: 'T (fork)' });
  assert.equal(read(r.file).some((o) => o.uuid === 'a3'), false);
  const src2 = chatFile(LINES);
  await assert.rejects(fork.copyClaude(src2, { id: NEW_ID, title: 'T (fork)', upTo: 'nope' }), /not in that chat/);
  assert.equal(fs.existsSync(path.join(path.dirname(src2), NEW_ID + '.jsonl')), false);
});

// CI on Linux, Dec 10, 2026: a copy that stopped early (an unknown point) destroyed its output while the file was still
// opening, which raised "Cannot call write after a stream was destroyed" with nothing listening, and could leave the
// half file behind once it opened. Many early stops in a row: none may leave a file or a stray error.
test('a copy that stops early leaves nothing behind and no stray error', async () => {
  const stray = []; const onStray = (e) => stray.push(String((e && e.code) || e));
  process.on('unhandledRejection', onStray); process.on('uncaughtException', onStray);
  try {
    for (let i = 0; i < 40; i += 1) {
      const src = chatFile(LINES); const id = `9f9f9f9f-1111-4222-8333-${String(i).padStart(12, '0')}`;
      await assert.rejects(fork.copyClaude(src, { id, title: 'T (fork)', upTo: 'nope' }), /not in that chat/);
      await new Promise((r) => setTimeout(r, 20));
      assert.deepEqual(fs.readdirSync(path.dirname(src)), [SRC_ID + '.jsonl'], 'nothing left beside the chat');
    }
    await new Promise((r) => setTimeout(r, 100));
    assert.deepEqual(stray, []);
  } finally { process.off('unhandledRejection', onStray); process.off('uncaughtException', onStray); }
});

test('it never writes over a chat that is already there, and an id that is not a chat id is refused', async () => {
  const src = chatFile(LINES); const there = path.join(path.dirname(src), NEW_ID + '.jsonl');
  fs.writeFileSync(there, 'keep me');
  await assert.rejects(fork.copyClaude(src, { id: NEW_ID, title: 'T (fork)' }), /already/);
  assert.equal(fs.readFileSync(there, 'utf8'), 'keep me');
  await assert.rejects(fork.copyClaude(src, { id: '../../x', title: 'T (fork)' }), /chat id/);
});

test('a long chat streams through (a few MB) without changing the original', async () => {
  const many = [LINES[0]]; let parent = null;
  for (let i = 0; i < 4000; i += 1) { const u = 'm' + i; many.push(entry(i % 2 ? 'assistant' : 'user', u, parent, { message: { role: 'x', content: 'y'.repeat(800) } })); parent = u; }
  const src = chatFile(many); const before = fs.statSync(src).size;
  const r = await fork.copyClaude(src, { id: NEW_ID, title: 'Long (fork)' });
  assert.equal(fs.statSync(src).size, before);
  const out = read(r.file);
  assert.equal(out.length, 4000 + 2); assert.equal(out[4000].uuid, 'm3999'); assert.equal(out.every((o) => o.sessionId === NEW_ID), true);
});
