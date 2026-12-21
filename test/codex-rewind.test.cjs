// Taking a Codex chat back (src/codexrewind.js): the turn is found from the checkpoint's words and time, the app-server gets
// resume, revert before that turn, unsubscribe, and an error from it is said. The live check is in the report (real Codex 0.155.0).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { rewindCodex, findTurn } = require('../src/codexrewind.js');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-cxrw-')); test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const T0 = Date.parse('2026-12-21T18:00:00Z');
const lines = [];
const turn = (i, text) => lines.push(
  { timestamp: new Date(T0 + i * 60000).toISOString(), ordinal: i * 10, type: 'event_msg', payload: { type: 'task_started', turn_id: 'turn-' + i } },
  { timestamp: new Date(T0 + i * 60000 + 100).toISOString(), ordinal: i * 10 + 1, type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: '<environment_context>cwd</environment_context>' }] } },
  { timestamp: new Date(T0 + i * 60000 + 200).toISOString(), ordinal: i * 10 + 2, type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] } });
turn(1, 'Fix the upload test'); turn(2, 'Now the avatar test, same way'); turn(3, 'Run everything again');
const file = path.join(dir, 'rollout.jsonl'); fs.writeFileSync(file, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
const rec = (i, text) => ({ at: T0 + i * 60000 - 800, text });

test('the turn is the first one at or after the checkpoint time whose words match', () => {
  assert.equal(findTurn(lines, rec(2, 'Now the avatar test, same way')).id, 'turn-2');
  assert.equal(findTurn(lines, rec(1, 'Fix the upload test')).id, 'turn-1');
  assert.equal(findTurn(lines, rec(3, 'Something else entirely')), null, 'other words: not guessed');
});
test('the app-server is asked: resume, revert before that turn, unsubscribe', async () => {
  const seen = [];
  const appServer = async (steps) => { for (const s of steps) seen.push(s([])); return {}; };
  const r = await rewindCodex({ file, segs: null, threadId: 'th-1', rec: rec(2, 'Now the avatar test, same way'), appServer });
  assert.equal(r.ok, true); assert.equal(r.turn, 'turn-2');
  assert.deepEqual(seen.map((s) => s.method), ['thread/resume', 'thread/revert', 'thread/unsubscribe']);
  assert.deepEqual(seen[1].params, { threadId: 'th-1', beforeTurnId: 'turn-2' });
});
test('an error from Codex, or a message that is not in the chat, is said and nothing is asked', async () => {
  const e = await rewindCodex({ file, segs: null, threadId: 'th-1', rec: rec(2, 'Now the avatar test, same way'), appServer: async () => ({ error: 'thread not found' }) });
  assert.match(e.error, /Codex did not take the chat back: thread not found/);
  let asked = false;
  const n = await rewindCodex({ file, segs: null, threadId: 'th-1', rec: rec(3, 'Not in this chat'), appServer: async () => { asked = true; return {}; } });
  assert.match(n.error, /Could not find that message/); assert.equal(asked, false);
});
