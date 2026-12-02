// Changes made in Tasmeer Multi go to the chats' own homes (Dec 2, 2026, Tasmeer: "rename doesn't stay permanent,
// that was one of the rules of this app, any change here is original, that is delete rename or anything and also
// sync with others no copy" + "i cant see my archive chats of either claude codex or some").
// The record shapes below copy the Claude desktop app's own (Claude 6.28899, read Dec 2, 2026): compact JSON with
// no line break at the end, titleSource "user" for a name you gave, previousTitles newest first, isArchived, and
// archived-sessions.idx = {"v":1,"archived":[sorted record ids]} beside the records.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const o = require('../src/originals.js');

function home() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-orig-'));
  const r = { claudeData: path.join(base, 'Claude-Data'), claude: path.join(base, '.claude') };
  const dir = path.join(r.claudeData, 'claude_pkg', 'claude-code-sessions', 'acct', 'org');
  fs.mkdirSync(dir, { recursive: true });
  const rec = (name, fields) => { const f = path.join(dir, name + '.json'); fs.writeFileSync(f, JSON.stringify(fields)); return f; };
  return { base, r, dir, rec };
}
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

test("a rename goes into the Claude app's record as a name you gave, the old name kept first", () => {
  const h = home();
  const f = h.rec('local_aaa', { sessionId: 'local_aaa', cliSessionId: 'cli-1', cwd: 'C:\\x', title: 'Tasks Fix', titleSource: 'auto', previousTitles: ['First name'], isArchived: false, lastActivityAt: 5, model: 'm' });
  const w = o.renameClaudeRecord('cli-1', 'Wayfinder check', h.r);
  assert.equal(w.file, f);
  const rec = read(f);
  assert.deepEqual([rec.title, rec.titleSource, rec.previousTitles], ['Wayfinder check', 'user', ['Tasks Fix', 'First name']]);
  assert.equal(rec.model, 'm', 'every other field stays');
  const text = fs.readFileSync(f, 'utf8');
  assert.ok(!text.endsWith('\n') && !text.includes('\n  '), 'compact JSON with no line break at the end, as the Claude app writes');
  assert.deepEqual(w.before, { title: 'Tasks Fix', titleSource: 'auto', previousTitles: ['First name'] });
});

test('a chat the Claude app does not list: nothing is written there', () => {
  const h = home();
  assert.equal(o.renameClaudeRecord('nobody', 'x', h.r), null);
  assert.equal(o.archiveClaudeRecord('nobody', true, h.r), null);
  assert.equal(o.starClaudeRecord('nobody', true, h.r), null);
});

test("archive and unarchive: the record's isArchived and the Claude app's archive list", () => {
  const h = home();
  h.rec('local_old', { sessionId: 'local_old', cliSessionId: 'cli-0', isArchived: true });
  const f = h.rec('local_bbb', { sessionId: 'local_bbb', cliSessionId: 'cli-2', isArchived: false, title: 't' });
  o.archiveClaudeRecord('cli-2', true, h.r);
  assert.equal(read(f).isArchived, true);
  assert.deepEqual(read(path.join(h.dir, 'archived-sessions.idx')), { v: 1, archived: ['local_bbb', 'local_old'] }, 'started from the records already archived');
  o.archiveClaudeRecord('cli-2', false, h.r);
  assert.equal(read(f).isArchived, false);
  assert.deepEqual(read(path.join(h.dir, 'archived-sessions.idx')).archived, ['local_old']);
});

test("a star is the Claude app's own star", () => {
  const h = home();
  const f = h.rec('local_ccc', { sessionId: 'local_ccc', cliSessionId: 'cli-3', isStarred: false });
  o.starClaudeRecord('cli-3', true, h.r);
  assert.equal(read(f).isStarred, true);
});

test("deleting a chat removes the Claude app's record of it and its archive mark", () => {
  const h = home();
  const f = h.rec('local_ddd', { sessionId: 'local_ddd', cliSessionId: 'cli-4', isArchived: true });
  fs.writeFileSync(path.join(h.dir, 'archived-sessions.idx'), JSON.stringify({ v: 1, archived: ['local_ddd'] }));
  assert.equal(o.deleteClaudeRecords('cli-4', h.r), 1);
  assert.ok(!fs.existsSync(f));
  assert.deepEqual(read(path.join(h.dir, 'archived-sessions.idx')).archived, []);
});

test("Claude Code's project folder name for a cwd", () => {
  assert.equal(o.projectDirName('C:\\Users\\ADMIN\\Desktop\\workflow landally'), 'C--Users-ADMIN-Desktop-workflow-landally');
  assert.equal(o.projectDirName('C:\\Users\\ADMIN\\Desktop\\workflow landally\\.claude\\worktrees\\interesting-franklin-99a7c9'), 'C--Users-ADMIN-Desktop-workflow-landally--claude-worktrees-interesting-franklin-99a7c9');
});

test('a transcript moved into archived-sessions goes back to its project, side folder too', () => {
  const h = home();
  const arch = path.join(h.r.claude, 'archived-sessions', '2026-11-20');
  fs.mkdirSync(path.join(arch, 'cli-5', 'subagents'), { recursive: true });
  fs.writeFileSync(path.join(arch, 'cli-5.jsonl'), '{}\n');
  const to = o.restoreMovedTranscript({ id: 'cli-5', file: path.join(arch, 'cli-5.jsonl'), cwd: 'C:\\w x' }, h.r);
  assert.equal(to, path.join(h.r.claude, 'projects', 'C--w-x', 'cli-5.jsonl'));
  assert.ok(fs.existsSync(to) && fs.existsSync(path.join(h.r.claude, 'projects', 'C--w-x', 'cli-5', 'subagents')));
  assert.ok(!fs.existsSync(path.join(arch, 'cli-5.jsonl')));
});

test('while the Claude app runs: a change it put back is written again; one made there since wins', () => {
  const h = home();
  const f = h.rec('local_eee', { sessionId: 'local_eee', cliSessionId: 'cli-6', title: 'Old', titleSource: 'auto', previousTitles: [] });
  const w = o.renameClaudeRecord('cli-6', 'New', h.r);
  const p = { file: w.file, before: w.before, after: w.after, at: Date.now() - 5000, writtenAt: fs.statSync(f).mtimeMs - 1000 };
  // the Claude app writes its old in-memory copy back
  fs.writeFileSync(f, JSON.stringify({ ...read(f), title: 'Old', titleSource: 'auto', previousTitles: [] }));
  let c = o.checkPending([p], { appRunning: true });
  assert.equal(c.rewritten, 1); assert.equal(read(f).title, 'New'); assert.equal(c.keep.length, 1);
  // it holds and the Claude app is closed: done
  c = o.checkPending(c.keep, { appRunning: false });
  assert.equal(c.keep.length, 0);
  // renamed in the Claude app meanwhile: that name stays
  const p2 = { ...p, writtenAt: 0 };
  fs.writeFileSync(f, JSON.stringify({ ...read(f), title: 'Named in the Claude app', titleSource: 'user' }));
  c = o.checkPending([p2], { appRunning: true });
  assert.equal(c.rewritten, 0); assert.equal(c.keep.length, 0); assert.equal(read(f).title, 'Named in the Claude app');
});

test("Codex: its own app server, the call the Codex app makes", async () => {
  const sent = [];
  const fake = () => {
    const { EventEmitter } = require('node:events');
    const child = new EventEmitter(); child.stdout = new EventEmitter(); child.stderr = new EventEmitter(); child.kill = () => {};
    child.stdin = { write: (s) => { const m = JSON.parse(s); sent.push(m); if (m.id === 0) setImmediate(() => child.stdout.emit('data', JSON.stringify({ id: 0, result: {} }) + '\n')); if (m.id === 1) setImmediate(() => child.stdout.emit('data', JSON.stringify({ id: 1, result: {} }) + '\n')); } };
    return child;
  };
  const r = await o.renameCodex('t-1', 'New name', { spawnFn: fake });
  assert.deepEqual(r, { result: {} });
  assert.deepEqual(sent.map((m) => m.method), ['initialize', 'initialized', 'thread/name/set']);
  assert.deepEqual(sent[2].params, { threadId: 't-1', name: 'New name' });
  sent.length = 0; await o.archiveCodex('t-1', false, { spawnFn: fake });
  assert.equal(sent[2].method, 'thread/unarchive');
});
