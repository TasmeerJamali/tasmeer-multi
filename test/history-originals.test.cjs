// The chat list shows what each chat's own app keeps (Dec 2, 2026): the Claude app's name, archive and star for the
// chats it lists; Codex's archived chats (their files moved into ~/.codex/archived_sessions); a Claude transcript
// moved into ~/.claude/archived-sessions/<date>/ as archived, without its helpers' logs.
// A made-up home: the folders must be set before the app's modules read them.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-hist-'));
process.env.USERPROFILE = path.join(base, 'home'); process.env.HOME = process.env.USERPROFILE;
process.env.LOCALAPPDATA = path.join(base, 'local');
const test = require('node:test');
const assert = require('node:assert/strict');

const H = process.env.USERPROFILE;
const put = (f, lines) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, lines.map((l) => JSON.stringify(l)).join('\n') + '\n'); };
const claudeChat = (f, id, text) => put(f, [{ type: 'user', message: { role: 'user', content: text }, cwd: 'C:\\x', sessionId: id, timestamp: '2026-12-01T10:00:00.000Z' }]);
claudeChat(path.join(H, '.claude', 'projects', 'C--x', 'cli-a.jsonl'), 'cli-a', 'first chat');
claudeChat(path.join(H, '.claude', 'projects', 'C--x', 'cli-b.jsonl'), 'cli-b', 'second chat');
claudeChat(path.join(H, '.claude', 'projects', 'C--x', 'cli-c.jsonl'), 'cli-c', 'a chat only Claude Code has');
claudeChat(path.join(H, '.claude', 'archived-sessions', '2026-11-20', 'cli-d.jsonl'), 'cli-d', 'moved out of its project');
claudeChat(path.join(H, '.claude', 'archived-sessions', '2026-11-20', 'cli-d', 'subagents', 'agent-1.jsonl'), 'agent-1', 'a helper log');
const codexChat = (f, id, text) => put(f, [{ type: 'session_meta', payload: { id, cwd: 'C:\\x' } }, { type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] } }]);
codexChat(path.join(H, '.codex', 'sessions', '2026', '12', '01', 'rollout-cx1.jsonl'), 'cx-1', 'an open codex chat');
codexChat(path.join(H, '.codex', 'archived_sessions', 'rollout-cx2.jsonl'), 'cx-2', 'an archived codex chat');
fs.writeFileSync(path.join(H, '.codex', 'session_index.jsonl'), JSON.stringify({ id: 'cx-2', thread_name: 'Archived in Codex', updated_at: '2026-12-01T00:00:00Z' }) + '\n');
const recDir = path.join(process.env.LOCALAPPDATA, 'Claude-Data', 'claude_pkg', 'claude-code-sessions', 'acct', 'org');
fs.mkdirSync(recDir, { recursive: true });
fs.writeFileSync(path.join(recDir, 'local_a.json'), JSON.stringify({ sessionId: 'local_a', cliSessionId: 'cli-a', title: 'Named in the Claude app', titleSource: 'user', isArchived: false, isStarred: true, lastActivityAt: 2 }));
fs.writeFileSync(path.join(recDir, 'local_b.json'), JSON.stringify({ sessionId: 'local_b', cliSessionId: 'cli-b', title: 'Archived there', isArchived: true, lastActivityAt: 1 }));

const history = require('../src/history.js');

test("the list reads names, archives and stars from the chats' own apps", () => {
  const byKey = Object.fromEntries(history.list().map((s) => [s.key, s]));
  const a = byKey['claude:cli-a'];
  assert.deepEqual([a.title, a.starred, a.archived], ['Named in the Claude app', true, false]);
  assert.ok(a.record.endsWith('local_a.json'));
  assert.equal(byKey['claude:cli-b'].archived, true, 'archived in the Claude app');
  assert.deepEqual([byKey['claude:cli-c'].archived, byKey['claude:cli-c'].record], [undefined, undefined], 'a chat only Claude Code has');
  assert.deepEqual([byKey['claude:cli-d'].archived, byKey['claude:cli-d'].archivedFile], [true, true], 'moved out of its project');
  assert.ok(!byKey['claude:agent-1'], "a helper's log is not a chat");
  assert.ok(byKey['codex:cx-1'] && !byKey['codex:cx-1'].archived);
  assert.deepEqual([byKey['codex:cx-2'].archived, byKey['codex:cx-2'].title], [true, 'Archived in Codex'], "Codex's archived chat, with its name");
});

test("Antigravity's archive mark: written and read outside the chat's name", () => {
  const agy = require('../src/agy.js');
  const dir = path.join(H, '.gemini', 'antigravity', 'annotations');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'g1.pbtxt'), 'title:"a chat called archived:true" last_user_view_time:{seconds:1 nanos:2}');
  assert.equal(agy.annotationArchived('g1'), false, 'the words in a name are not the mark');
  const when = Date.UTC(2026, 11, 2, 12, 0, 0, 250);
  agy.setArchived('g1', true, when);
  const t = fs.readFileSync(path.join(dir, 'g1.pbtxt'), 'utf8');
  assert.equal(agy.annotationArchived('g1'), true);
  assert.equal(t, `title:"a chat called archived:true" archived:true archival_status_timestamp:{seconds:${Math.floor(when / 1000)} nanos:250000000} last_user_view_time:{seconds:1 nanos:2}`);
  agy.setArchived('g1', false);
  assert.equal(agy.annotationArchived('g1'), false);
  assert.match(fs.readFileSync(path.join(dir, 'g1.pbtxt'), 'utf8'), /^title:"a chat called archived:true" archival_status_timestamp:\{seconds:\d+ nanos:\d+\} last_user_view_time:\{seconds:1 nanos:2\}$/);
});
