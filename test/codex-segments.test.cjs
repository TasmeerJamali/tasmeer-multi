// A Codex chat that was taken back (thread/revert) lives in two rollout files; the window must show what `codex exec resume` knows
// (src/codexsegs.js, src/history.js). The files are made in the shape Codex 0.155.0 wrote on Dec 21, 2026 (a throwaway chat):
// the second file's session_meta says history_base { thread_id, end_ordinal_exclusive, end_byte_offset }; every line has an `ordinal`.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-cxseg-'));
process.env.HOME = home; process.env.USERPROFILE = home;
const history = require('../src/history.js');
const codexsegs = require('../src/codexsegs.js');
test.after(() => { fs.rmSync(home, { recursive: true, force: true }); });

const ID = '01a299d0-9af4-7a00-a2ed-d021cbe2ad6b';
const dir = path.join(home, '.codex', 'sessions', '2026', '12', '21'); fs.mkdirSync(dir, { recursive: true });
let ord = 0; let clock = Date.parse('2026-12-21T18:00:00Z');
const stamp = () => new Date((clock += 1000)).toISOString();
const meta = (id, base, first) => ({ timestamp: stamp(), ordinal: first, type: 'session_meta', payload: { session_id: id, id, timestamp: stamp(), cwd: 'C:\\x', originator: 'codex_exec', history_mode: 'paginated', ...(base ? { history_base: { thread_id: id, end_ordinal_exclusive: base, end_byte_offset: 1 } } : {}) } });
const turn = (n, word, tid) => [
  { timestamp: stamp(), ordinal: ord++, type: 'event_msg', payload: { type: 'task_started', turn_id: tid } },
  { timestamp: stamp(), ordinal: ord++, type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: `Remember the word ${word}.` }] } },
  { timestamp: stamp(), ordinal: ord++, type: 'response_item', payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: `ok ${word}` }] } },
  { timestamp: stamp(), ordinal: ord++, type: 'event_msg', payload: { type: 'task_complete', turn_id: tid } },
];
const put = (name, lines) => { const f = path.join(dir, name); fs.writeFileSync(f, lines.map((l) => JSON.stringify(l)).join('\n') + '\n'); return f; };
const said = (items) => items.filter((i) => i.role === 'user' || i.role === 'assistant').map((i) => i.text.replace('Remember the word ', ''));

test('one file: shown as it is', () => {
  ord = 1; const base = put(`rollout-2026-12-21T18-00-00-${ID}.jsonl`, [meta(ID, null, 0), ...turn(1, 'ALPHA', 't1'), ...turn(2, 'BRAVO', 't2'), ...turn(3, 'CHARLIE', 't3')]);
  const l = history.list().filter((s) => s.id === ID);
  assert.equal(l.length, 1); assert.equal(l[0].segs, undefined);
  assert.deepEqual(said(history.readBefore('codex', base).items), ['ALPHA.', 'ok ALPHA', 'BRAVO.', 'ok BRAVO', 'CHARLIE.', 'ok CHARLIE']);
});
test('taken back before the 2nd turn: one chat in the list, its newest file, and only what Codex still knows', async () => {
  const baseFile = path.join(dir, `rollout-2026-12-21T18-00-00-${ID}.jsonl`);
  ord = 5; // the 2nd turn began at ordinal 5 (1 + the 4 lines of the first turn)
  const seg = put(`rollout-2026-12-21T18-30-00-${ID}_01a299d1-755b-7ca3-a5c3-1b9c10ec793b.jsonl`, [meta(ID, 5, 5), ...turn(4, 'DELTA', 't4')]);
  const l = history.list().filter((s) => s.id === ID);
  assert.equal(l.length, 1, 'the older file does not show as a second chat');
  assert.equal(l[0].file, seg); assert.deepEqual(l[0].segs, [baseFile, seg]);
  assert.deepEqual(said(history.readBefore('codex', seg).items), ['ALPHA.', 'ok ALPHA', 'DELTA.', 'ok DELTA']);
  assert.deepEqual(said(await history.readAll('codex', seg)), ['ALPHA.', 'ok ALPHA', 'DELTA.', 'ok DELTA']);
  assert.equal(history.findFile('codex', ID), seg);
  assert.equal(history.readBefore('codex', seg).start, 0, 'nothing older to page in');
  assert.equal(history.readTail('codex', seg).end, fs.statSync(seg).size, 'following goes on in the newest file');
});
test('taken back twice: the second file is cut again by the third', () => {
  ord = 7; // in the second file the new turn began at ordinal 5; going back to before it (5) leaves only the first turn
  const seg2 = put(`rollout-2026-12-21T19-00-00-${ID}_01a299d2-0000-7000-8000-000000000002.jsonl`, [meta(ID, 5, 5), ...turn(5, 'ECHO', 't5')]);
  const l = history.list().filter((s) => s.id === ID);
  assert.equal(l.length, 1); assert.equal(l[0].segs.length, 3);
  assert.deepEqual(said(history.readBefore('codex', seg2).items), ['ALPHA.', 'ok ALPHA', 'ECHO.', 'ok ECHO']);
});
test('groups(): only threads with more than one file, oldest first', () => {
  const files = fs.readdirSync(dir).map((f) => path.join(dir, f));
  const g = codexsegs.groups(files);
  assert.deepEqual([...g.keys()], [ID]); assert.equal(g.get(ID).length, 3);
  assert.ok(g.get(ID)[0].meta.ts <= g.get(ID)[1].meta.ts);
  assert.equal(codexsegs.metaOf(path.join(dir, 'nope.jsonl')), null);
});

test('taken back and nothing sent yet: the new file holds no message, and the chat already shows the shorter history', () => {
  const ID2 = '01a299d9-7c17-7441-b86c-2884e6c2df45';
  ord = 1;
  const b = put(`rollout-2026-12-21T20-00-00-${ID2}.jsonl`, [meta(ID2, null, 0), ...turn(1, 'ONE', 'a1'), ...turn(2, 'TWO', 'a2')]);
  const seg = put(`rollout-2026-12-21T20-10-00-${ID2}_01a299d9-e7d7-7e33-915d-49ad5779134c.jsonl`, [meta(ID2, 5, 5), { timestamp: stamp(), ordinal: 6, type: 'event_msg', payload: { type: 'thread_settings_applied' } }]);
  const l = history.list().filter((s) => s.id === ID2);
  assert.equal(l.length, 1, 'one chat'); assert.equal(l[0].file, seg); assert.deepEqual(l[0].segs, [b, seg]);
  assert.deepEqual(said(history.readBefore('codex', seg).items), ['ONE.', 'ok ONE']);
});
