// The branch of a Claude chat that Claude Code continues (src/branch.js) and the window's readers (src/history.js).
// The files are built in the shape Claude Code 2.1.331 writes (measured Dec 21, 2026): entries with uuid and parentUuid,
// a rewind = the next message is a new child of an older entry, a compaction = boundary with parentUuid null + logicalParentUuid.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const branch = require('../src/branch.js');
const history = require('../src/history.js');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-branch-'));
test.after(() => { fs.rmSync(dir, { recursive: true, force: true }); });
let n = 0;
const id = () => crypto.randomUUID();
const base = { userType: 'external', entrypoint: 'sdk-cli', cwd: 'C:/x', sessionId: 's1', version: '2.1.331' };
const T = (i) => new Date(Date.UTC(2026, 11, 21, 12, 0, i)).toISOString();
const user = (parent, text, extra = {}) => ({ parentUuid: parent, isSidechain: false, type: 'user', message: { role: 'user', content: text }, uuid: id(), timestamp: T(++n), ...base, ...extra });
const asst = (parent, text, extra = {}) => ({ parentUuid: parent, isSidechain: false, message: { role: 'assistant', model: 'm', content: [{ type: 'text', text }] }, type: 'assistant', uuid: id(), timestamp: T(++n), ...base, ...extra });
const toolUse = (parent, tid) => ({ parentUuid: parent, isSidechain: false, message: { role: 'assistant', model: 'm', content: [{ type: 'tool_use', id: tid, name: 'Bash', input: { command: 'ls' } }] }, type: 'assistant', uuid: id(), timestamp: T(++n), ...base });
const toolRes = (parent, tid) => ({ parentUuid: parent, isSidechain: false, type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: tid, content: 'ok' }] }, uuid: id(), timestamp: T(++n), ...base });
const bookkeeping = () => ({ type: 'last-prompt', lastPrompt: 'x', sessionId: 's1' });
function write(name, entries, tail = '') {
  const f = path.join(dir, name + '.jsonl');
  fs.writeFileSync(f, entries.map((e) => JSON.stringify(e)).join('\n') + '\n' + tail);
  branch.forget(f);
  return f;
}
const texts = (items) => items.filter((i) => i.role === 'user' || i.role === 'assistant').map((i) => i.text);
const shown = async (f) => texts(await history.readAll('claude', f));

test('a linear chat shows everything', async () => {
  const u1 = user(null, 'one'); const a1 = asst(u1.uuid, 'A one'); const u2 = user(a1.uuid, 'two'); const a2 = asst(u2.uuid, 'A two');
  const f = write('linear', [u1, a1, bookkeeping(), u2, a2]);
  assert.deepStrictEqual(await shown(f), ['one', 'A one', 'two', 'A two']);
  assert.strictEqual(branch.view(f).leaf, a2.uuid);
});

test('one rewind: the old branch is gone, the new one stays', async () => {
  const u1 = user(null, 'one'); const a1 = asst(u1.uuid, 'A one'); const u2 = user(a1.uuid, 'two OLD'); const a2 = asst(u2.uuid, 'A two OLD');
  const u3 = user(a2.uuid, 'three OLD'); const a3 = asst(u3.uuid, 'A three OLD');
  const u2b = user(a1.uuid, 'two NEW'); const a2b = asst(u2b.uuid, 'A two NEW'); // went back to after "A one"
  const f = write('one-rewind', [u1, a1, u2, a2, u3, a3, u2b, a2b]);
  assert.deepStrictEqual(await shown(f), ['one', 'A one', 'two NEW', 'A two NEW']);
  assert.strictEqual(branch.view(f).keeps(u2), false);
  assert.strictEqual(branch.view(f).keeps(a3), false);
  assert.strictEqual(branch.view(f).keeps(u2b), true);
});

test('two rewinds: only the last branch', async () => {
  const u1 = user(null, 'one'); const a1 = asst(u1.uuid, 'A one'); const u2 = user(a1.uuid, 'two v1'); const a2 = asst(u2.uuid, 'A two v1');
  const u2b = user(a1.uuid, 'two v2'); const a2b = asst(u2b.uuid, 'A two v2'); const u3 = user(a2b.uuid, 'three v2'); const a3 = asst(u3.uuid, 'A three v2');
  const u1c = user(null, 'one again'); const a1c = asst(u1c.uuid, 'A one again'); // back to the very start: a new root
  const f = write('two-rewinds', [u1, a1, u2, a2, u2b, a2b, u3, a3, u1c, a1c]);
  assert.deepStrictEqual(await shown(f), ['one again', 'A one again']);
  const g = write('two-rewinds-b', [u1, a1, u2, a2, u2b, a2b, u3, a3]);
  assert.deepStrictEqual(await shown(g), ['one', 'A one', 'two v2', 'A two v2', 'three v2', 'A three v2']);
});

test('a rewind and then a compaction: the history before the compaction stays on the branch', async () => {
  const u1 = user(null, 'one'); const a1 = asst(u1.uuid, 'A one'); const u2 = user(a1.uuid, 'two OLD'); const a2 = asst(u2.uuid, 'A two OLD');
  const u2b = user(a1.uuid, 'two NEW'); const a2b = asst(u2b.uuid, 'A two NEW');
  const boundary = { parentUuid: null, logicalParentUuid: a2b.uuid, isSidechain: false, type: 'system', subtype: 'compact_boundary', content: 'Conversation compacted', level: 'info', uuid: id(), timestamp: T(++n), ...base };
  const summary = user(boundary.uuid, 'This session is being continued...', { isCompactSummary: true, isVisibleInTranscriptOnly: true });
  const u4 = user(summary.uuid, 'four'); const a4 = asst(u4.uuid, 'A four');
  const f = write('compact', [u1, a1, u2, a2, u2b, a2b, boundary, summary, u4, a4]);
  const items = await history.readAll('claude', f);
  assert.deepStrictEqual(texts(items).filter((t) => !/continued/.test(t)), ['one', 'A one', 'two NEW', 'A two NEW', 'four', 'A four']);
  assert.ok(items.some((i) => i.role === 'note' && /summarized/.test(i.text)), 'the compaction note stays');
});

test('sidechain entries stay out as before and never decide the branch', async () => {
  const u1 = user(null, 'one'); const a1 = asst(u1.uuid, 'A one'); const side = asst(a1.uuid, 'helper words', { isSidechain: true }); const u2 = user(a1.uuid, 'two'); const a2 = asst(u2.uuid, 'A two');
  const sideLast = asst(a2.uuid, 'helper late', { isSidechain: true });
  const f = write('side', [u1, a1, side, u2, a2, sideLast]);
  assert.deepStrictEqual(await shown(f), ['one', 'A one', 'two', 'A two']);
  assert.strictEqual(branch.view(f).leaf, a2.uuid);
});

test('parallel tool calls: a dead-end tool result is not a rewound branch', async () => {
  const u1 = user(null, 'run two things'); const c1 = toolUse(u1.uuid, 't1'); const c2 = toolUse(c1.uuid, 't2');
  const r1 = toolRes(c1.uuid, 't1'); // a dead end: its parent has two children
  const r2 = toolRes(c2.uuid, 't2'); const a = asst(r2.uuid, 'both done');
  const f = write('parallel', [u1, c1, c2, r1, r2, a]);
  const v = branch.view(f);
  assert.strictEqual(v.keeps(r1), true);
  assert.strictEqual(v.keeps(c2), true);
  assert.deepStrictEqual(await shown(f), ['run two things', 'both done']);
});

test('a file still being written: a half last line is ignored, then read once it is whole', async () => {
  const u1 = user(null, 'one'); const a1 = asst(u1.uuid, 'A one'); const u2 = user(a1.uuid, 'two'); const half = JSON.stringify(asst(u2.uuid, 'A two'));
  const f = write('half', [u1, a1, u2], half.slice(0, 60));
  assert.strictEqual(branch.view(f).leaf, u2.uuid);
  assert.deepStrictEqual(await shown(f), ['one', 'A one', 'two']);
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').slice(0, -60) + half + '\n');
  assert.strictEqual(branch.view(f).leaf, JSON.parse(half).uuid);
});

test('the index grows with the file and a new rewind appears without a rebuild', () => {
  const u1 = user(null, 'one'); const a1 = asst(u1.uuid, 'A one'); const u2 = user(a1.uuid, 'two'); const a2 = asst(u2.uuid, 'A two');
  const f = write('grow', [u1, a1, u2, a2]);
  assert.strictEqual(branch.view(f).keeps(u2), true);
  const u2b = user(a1.uuid, 'two NEW');
  fs.appendFileSync(f, JSON.stringify(u2b) + '\n');
  const v = branch.view(f);
  assert.strictEqual(v.leaf, u2b.uuid);
  assert.strictEqual(v.keeps(u2), false);
  assert.strictEqual(v.keeps(a2), false);
});

test('rewound in place, nothing written yet: the chat ends at that entry', async () => {
  const u1 = user(null, 'one'); const a1 = asst(u1.uuid, 'A one'); const u2 = user(a1.uuid, 'two'); const a2 = asst(u2.uuid, 'A two');
  const f = write('cut', [u1, a1, u2, a2]);
  const v = branch.view(f, { at: a1.uuid });
  assert.strictEqual(v.leaf, a1.uuid);
  assert.strictEqual(v.keeps(u2), false);
  assert.strictEqual(v.keeps(a2), false);
  assert.strictEqual(v.keeps(a1), true);
  assert.strictEqual(branch.view(f).keeps(u2), true); // without the cut everything is as before
});

test('a chat with a broken start (a parent that is not in the file) keeps what it showed before', async () => {
  const u1 = user('00000000-0000-4000-8000-000000000000', 'one'); const a1 = asst(u1.uuid, 'A one'); const u2 = user(a1.uuid, 'two');
  const f = write('broken', [u1, a1, u2]);
  assert.deepStrictEqual(await shown(f), ['one', 'A one', 'two']);
});

test('readBefore and readAfter follow the branch too', () => {
  const u1 = user(null, 'one'); const a1 = asst(u1.uuid, 'A one'); const u2 = user(a1.uuid, 'two OLD'); const a2 = asst(u2.uuid, 'A two OLD');
  const f = write('paging', [u1, a1, u2, a2]);
  const r = history.readBefore('claude', f, null);
  assert.deepStrictEqual(texts(r.items), ['one', 'A one', 'two OLD', 'A two OLD']);
  const u2b = user(a1.uuid, 'two NEW'); const a2b = asst(u2b.uuid, 'A two NEW');
  fs.appendFileSync(f, JSON.stringify(u2b) + '\n' + JSON.stringify(a2b) + '\n');
  const after = history.readAfter('claude', f, r.size);
  assert.deepStrictEqual(texts(after.items), ['two NEW', 'A two NEW']);
  assert.deepStrictEqual(texts(history.readBefore('claude', f, null).items), ['one', 'A one', 'two NEW', 'A two NEW']);
});

test('a chat with thousands of items stays fast and a growing file is read only from where it ended', () => {
  const es = []; let p = null;
  for (let i = 0; i < 6000; i += 1) { const u = user(p, 'q' + i); const a = asst(u.uuid, 'a' + i); es.push(u, a); p = a.uuid; }
  const f = write('big', es);
  let t = Date.now(); const v = branch.view(f); const first = Date.now() - t;
  assert.strictEqual(v.leaf, p);
  t = Date.now(); for (let i = 0; i < 50; i += 1) branch.view(f).keeps(es[5000]); const again = Date.now() - t;
  assert.ok(first < 3000, 'first index ' + first + ' ms');
  assert.ok(again < 500, '50 more views ' + again + ' ms');
});

// ---------- rewinding in place (src/rewind.js) ----------
// What Claude Code 2.1.331 writes for `claude -p --resume <id> --resume-session-at <X> "/context tm-rewind"` (seen Dec 21, 2026): three lines, children of X.
const rewind = require('../src/rewind.js');
function cliRewindLines(f, x) {
  const cav = user(x, '<local-command-caveat>The command below was run directly in Claude Code, not sent to you as a request.</local-command-caveat>', { isMeta: true });
  const cmd = user(cav.uuid, '<command-name>/context</command-name>\n <command-message>context</command-message>\n <command-args>tm-rewind</command-args>');
  const out = { parentUuid: cmd.uuid, isSidechain: false, type: 'system', subtype: 'local_command', content: '', uuid: id(), timestamp: T(++n), ...base };
  fs.appendFileSync(f, [cav, cmd, out].map((e) => JSON.stringify(e)).join('\n') + '\n');
  return out;
}
test('rewind in place: the chat ends at that message here, the command line is hidden, and the next message continues from there', async () => {
  const u1 = user(null, 'one'); const a1 = asst(u1.uuid, 'A one'); const u2 = user(a1.uuid, 'two'); const a2 = asst(u2.uuid, 'A two');
  const f = write('inplace', [u1, a1, u2, a2]);
  const r = await rewind.rewindChat(f, a1.uuid, async (target) => { assert.strictEqual(target, a1.uuid); cliRewindLines(f, target); return { ok: true }; });
  assert.ok(r.ok, JSON.stringify(r));
  assert.deepStrictEqual(await shown(f), ['one', 'A one']);
  const lines = fs.readFileSync(f, 'utf8').trim().split('\n').map(JSON.parse);
  const u3 = user(lines[lines.length - 1].uuid, 'three'); const a3 = asst(u3.uuid, 'A three');
  fs.appendFileSync(f, JSON.stringify(u3) + '\n' + JSON.stringify(a3) + '\n');
  assert.deepStrictEqual(await shown(f), ['one', 'A one', 'three', 'A three']);
});
test('rewind in place twice, and to the first message', async () => {
  const u1 = user(null, 'one'); const a1 = asst(u1.uuid, 'A one'); const u2 = user(a1.uuid, 'two'); const a2 = asst(u2.uuid, 'A two'); const u3 = user(a2.uuid, 'three'); const a3 = asst(u3.uuid, 'A three');
  const f = write('inplace2', [u1, a1, u2, a2, u3, a3]);
  const run = async (t) => { cliRewindLines(f, t); return { ok: true }; };
  assert.ok((await rewind.rewindChat(f, a2.uuid, run)).ok);
  assert.deepStrictEqual(await shown(f), ['one', 'A one', 'two', 'A two']);
  assert.ok((await rewind.rewindChat(f, a1.uuid, run)).ok);
  assert.deepStrictEqual(await shown(f), ['one', 'A one']);
  assert.ok((await rewind.rewindChat(f, u1.uuid, run)).ok);
  assert.deepStrictEqual(await shown(f), ['one']);
});
test('rewind in place: a point that is a dead-end line after the last answer counts as that answer', async () => {
  const u1 = user(null, 'one'); const a1 = asst(u1.uuid, 'A one'); const att = { parentUuid: a1.uuid, isSidechain: false, type: 'attachment', attachment: { type: 'x' }, uuid: id(), timestamp: T(++n), ...base };
  const u2 = user(a1.uuid, 'two'); const a2 = asst(u2.uuid, 'A two'); // the next message hung off the answer, the attachment is a dead end
  const f = write('inplace-dead', [u1, a1, att, u2, a2]);
  const r = await rewind.rewindChat(f, att.uuid, async (t) => { assert.strictEqual(t, a1.uuid); cliRewindLines(f, t); return { ok: true }; });
  assert.ok(r.ok, JSON.stringify(r));
  assert.deepStrictEqual(await shown(f), ['one', 'A one']);
});
test('rewind in place refuses a point that is unknown or already rewound away, and says so when Claude Code did not move the chat', async () => {
  const u1 = user(null, 'one'); const a1 = asst(u1.uuid, 'A one'); const u2 = user(a1.uuid, 'two'); const a2 = asst(u2.uuid, 'A two');
  const f = write('inplace3', [u1, a1, u2, a2]);
  const noRun = async () => { throw new Error('must not run'); };
  assert.match((await rewind.rewindChat(f, crypto.randomUUID(), noRun)).error, /not in the history/);
  assert.match((await rewind.rewindChat(f, 'nope', noRun)).error, /not known/);
  assert.match((await rewind.rewindChat(f, a1.uuid, async () => ({ ok: true }))).error, /did not move back/);
  assert.match((await rewind.rewindChat(f, a1.uuid, async () => ({ error: 'boom' }))).error, /did not take the chat back: boom/);
  assert.deepStrictEqual(await shown(f), ['one', 'A one', 'two', 'A two'], 'a failed rewind changes nothing');
  assert.ok((await rewind.rewindChat(f, a1.uuid, async (t) => { cliRewindLines(f, t); return { ok: true }; })).ok);
  assert.match((await rewind.rewindChat(f, a2.uuid, noRun)).error, /already rewound/);
});

test('the window can tell that the chat went another way from where it ended before (a rewind made elsewhere), and not mistake a broken line for one', () => {
  const u1 = user(null, 'one'); const a1 = asst(u1.uuid, 'A one'); const u2 = user(a1.uuid, 'two'); const a2 = asst(u2.uuid, 'A two');
  const f = write('another-way', [u1, a1, u2, a2]);
  assert.strictEqual(branch.view(f).wentAnotherWay(a2.uuid), false, 'it is still the end');
  fs.appendFileSync(f, JSON.stringify(user(a1.uuid, 'two NEW')) + '\n');
  assert.strictEqual(branch.view(f).wentAnotherWay(a2.uuid), true);
  fs.appendFileSync(f, JSON.stringify(asst('00000000-0000-4000-8000-000000000001', 'orphan')) + '\n'); // a line whose parent is not in the file
  assert.strictEqual(branch.view(f).wentAnotherWay(a2.uuid), false, 'no common point: not called a rewind');
});
