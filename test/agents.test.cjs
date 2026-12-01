// Which helper agents a chat has working (Dec 1, 2026): pairing each Agent call with its result and with the task
// notification that ends it, from the chat file's own entries; and telling a running agent from a quiet one.
const test = require('node:test');
const assert = require('node:assert/strict');
const { trackAgents } = require('../src/agents.js');
const { toolItem } = require('../src/history.js');

const T0 = Date.parse('2026-12-01T10:00:00Z'); const at = (s) => new Date(T0 + s * 1000).toISOString();
// an Agent call as Claude Code 2.1 writes it: usually no run_in_background at all
const call = (id, desc, s, extra) => toolItem({ name: 'Agent', id, input: { description: desc, subagent_type: 'general-purpose', prompt: 'x', ...(extra || {}) } }, at(s));
const result = (id, status, agentId, s, error) => ({ role: 'model', agentResult: { toolUseId: id, status, agentId, error: !!error }, ts: at(s) });
const launched = (id, agentId, s) => result(id, 'async_launched', agentId, s);
const note = (taskId, toolUseId, status, s) => ({ role: 'note', task: true, taskId, toolUseId, status, text: 'Agent finished', ts: at(s) });
const send = (id, to, s) => toolItem({ name: 'SendMessage', id, input: { to, message: 'go on' } }, at(s));

test('history tags every Agent and Task call, with or without run_in_background, and SendMessage as a send', () => {
  const a = call('toolu_1', 'Review Task 9', 0);
  assert.equal(a.id, 'toolu_1'); assert.equal(a.agent.desc, 'Review Task 9'); assert.equal(a.agent.bg, false);
  assert.equal(call('toolu_2', 'Quick look', 0, { run_in_background: true }).agent.bg, true);
  assert.ok(toolItem({ name: 'Task', id: 't3', input: { description: 'Old name' } }, at(0)).agent);
  assert.equal(send('m1', 'reviewer', 0).agent.send, true);
});

test('an agent with no run_in_background flag whose result says async_launched is running', () => {
  const r = trackAgents([call('a', 'One', 0), launched('a', 'ag1', 1)], T0 + 30e3);
  assert.deepEqual(r.running.map((x) => x.desc), ['One']); assert.equal(r.running[0].agentId, 'ag1');
});

test('a call with no result yet counts as running', () => {
  assert.equal(trackAgents([call('a', 'One', 0)], T0 + 5e3).running.length, 1);
});

test('a foreground agent is done as soon as its result arrives', () => {
  const r = trackAgents([call('a', 'One', 0), result('a', 'completed', 'ag1', 20)], T0 + 30e3);
  assert.equal(r.running.length, 0); assert.deepEqual(r.finished.map((x) => [x.desc, x.state]), [['One', 'done']]);
});

test('a launch that failed (is_error) is failed, not running', () => {
  const r = trackAgents([call('a', 'One', 0), result('a', '', '', 2, true)], T0 + 10e3);
  assert.equal(r.running.length, 0); assert.deepEqual(r.finished.map((x) => x.state), ['failed']);
});

test('a notice ends the agent it names, by tool-use-id or by agent id, whatever its status', () => {
  const items = [call('a', 'One', 0), launched('a', 'ag1', 1), call('b', 'Two', 2), launched('b', 'ag2', 3), call('c', 'Three', 4), launched('c', 'ag3', 5),
    note('ag1', 'toolu_zzz', 'completed', 20), note('x', 'c', 'failed', 25)];
  const r = trackAgents(items, T0 + 30e3);
  assert.deepEqual(r.running.map((x) => x.desc), ['Two']);
  assert.deepEqual(r.finished.map((x) => [x.desc, x.state]), [['One', 'done'], ['Three', 'failed']]);
  assert.equal(trackAgents([call('a', 'One', 0), launched('a', 'ag1', 1), note('ag1', 'a', 'stopped', 5)], T0 + 6e3).finished[0].state, 'stopped');
});

test('a finished agent leaves the list a minute after its notice', () => {
  const items = [call('a', 'One', 0), launched('a', 'ag1', 1), note('ag1', 'a', 'completed', 10)];
  assert.equal(trackAgents(items, T0 + 69e3).finished.length, 1);
  assert.equal(trackAgents(items, T0 + 71e3).finished.length, 0);
});

test('a notice for a command or an unknown call changes nothing', () => {
  const r = trackAgents([call('a', 'One', 0), launched('a', 'ag1', 1), note('bpin6nhno', 'toolu_other', 'stopped', 3), { role: 'note', text: 'plain', ts: at(4) }], T0 + 10e3);
  assert.equal(r.running.length, 1); assert.equal(r.finished.length, 0);
});

test('a SendMessage to a known agent flips it back to running until its next notice, and is no row of its own', () => {
  const done = [call('a', 'One', 0), launched('a', 'ag1', 1), note('ag1', 'a', 'completed', 30)];
  const woken = trackAgents([...done, send('m1', 'ag1', 40), result('m1', '', '', 41)], T0 + 50e3);
  assert.deepEqual(woken.running.map((x) => x.id), ['a']); assert.equal(woken.finished.length, 0);
  const again = trackAgents([...done, send('m1', 'ag1', 40), note('ag1', 'toolu_old', 'completed', 55)], T0 + 60e3);
  assert.equal(again.running.length, 0); assert.deepEqual(again.finished.map((x) => x.id), ['a']);
  assert.equal(trackAgents([...done, send('m2', 'nobody', 40)], T0 + 50e3).running.length, 0, 'a message to something that is not a known agent starts no row');
});

test('a SendMessage that failed to start changes nothing', () => {
  const items = [call('a', 'One', 0), launched('a', 'ag1', 1), note('ag1', 'a', 'completed', 30), send('m1', 'ag1', 40), result('m1', '', '', 41, true)];
  assert.equal(trackAgents(items, T0 + 50e3).running.length, 0);
});

test('an agent can be woken by the name it was given', () => {
  const named = toolItem({ name: 'Agent', id: 'a', input: { description: 'One', name: 'reviewer' } }, at(0));
  const r = trackAgents([named, launched('a', 'ag1', 1), note('ag1', 'a', 'completed', 10), send('m1', 'reviewer', 20)], T0 + 25e3);
  assert.deepEqual(r.running.map((x) => x.id), ['a']);
});

// quiet: no notice, not alive. main.js says whether this app's process is alive and when each agent's own log last grew.
const listing = [call('a', 'One', 0), launched('a', 'ag1', 1), call('b', 'Two', 2), launched('b', 'ag2', 3)];
const MIN = 60e3;
test('quiet: no notice, the process gone and the log 25 minutes old is quiet, not running', () => {
  const now = T0 + 40 * MIN;
  const r = trackAgents(listing, now, { liveness: { procAlive: false, files: { ag1: now - 25 * MIN, ag2: now - 2e3 } } });
  assert.deepEqual(r.running.map((x) => x.desc), ['Two']); assert.deepEqual(r.quiet.map((x) => x.desc), ['One']);
  assert.equal(r.quiet[0].state, 'quiet'); assert.equal(now - r.quiet[0].quietSince, 25 * MIN);
});
test('quiet: a live process keeps every agent running, and a log written in the last 20 minutes does too', () => {
  const now = T0 + 40 * MIN;
  assert.equal(trackAgents(listing, now, { liveness: { procAlive: true, files: { ag1: null, ag2: null } } }).running.length, 2);
  assert.equal(trackAgents(listing, now, { liveness: { procAlive: false, files: { ag1: now - 19 * MIN, ag2: now - 21 * MIN } } }).running.length, 1);
});
test('quiet: no log at all and no process is quiet once the call is more than a minute old', () => {
  const now = T0 + 10 * MIN;
  const r = trackAgents(listing, now, { liveness: { procAlive: false, files: {} } });
  assert.equal(r.quiet.length, 2); assert.equal(r.running.length, 0);
  assert.equal(trackAgents(listing, T0 + 30e3, { liveness: { procAlive: false, files: {} } }).running.length, 2, 'a call this young may not have written its log yet');
});
test('quiet: without liveness the call time is the last sign, so an old call reads quiet, never running for hours', () => {
  assert.equal(trackAgents(listing, T0 + 10 * MIN).running.length, 2);
  const old = trackAgents(listing, T0 + 4 * 3600e3); assert.equal(old.running.length, 0); assert.equal(old.quiet.length, 2);
  assert.equal(trackAgents(listing, T0 + 20 * 3600e3).quiet.length, 0, 'long forgotten: not shown at all');
});

test('the scan is kept per items array: the same array is not read again, a grown one is', () => {
  const items = [call('a', 'One', 0)]; const s1 = require('../src/agents.js').scan(items);
  assert.equal(require('../src/agents.js').scan(items), s1);
  items.push(launched('a', 'ag1', 1)); assert.notEqual(require('../src/agents.js').scan(items), s1);
});

test('a real chat file: Agent calls without the flag, their results and notices pair up through the reader', async () => {
  const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
  const { readAll } = require('../src/history.js');
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'agents-')), 'chat.jsonl');
  const useA = (id, d, s) => ({ type: 'assistant', timestamp: at(s), message: { model: 'm', content: [{ type: 'tool_use', id, name: 'Agent', input: { description: d, prompt: 'p' } }] } });
  const res = (id, aid, s) => ({ type: 'user', timestamp: at(s), toolUseResult: { isAsync: true, status: 'async_launched', agentId: aid }, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: [{ type: 'text', text: `Async agent launched successfully.\nagentId: ${aid} (internal ID)` }] }] } });
  const lines = [useA('toolu_A', 'Review Task 9', 0), res('toolu_A', 'aa11', 1), useA('toolu_B', 'Review Task 10', 2), res('toolu_B', 'bb22', 3),
    { type: 'user', timestamp: at(20), promptSource: 'system', origin: { kind: 'task-notification' }, message: { role: 'user', content: '<task-notification><task-id>aa11</task-id><tool-use-id>toolu_A</tool-use-id><status>completed</status><summary>Agent "Review Task 9" finished</summary></task-notification>' } },
    useA('toolu_C', 'Doomed', 21), { type: 'user', timestamp: at(22), toolUseResult: 'Error: nope', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_C', is_error: true, content: 'Error: nope' }] } }];
  fs.writeFileSync(f, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
  const items = await readAll('claude', f);
  const r = trackAgents(items, T0 + 30e3);
  assert.deepEqual(r.running.map((x) => x.desc), ['Review Task 10']);
  assert.deepEqual(r.finished.map((x) => [x.desc, x.state]), [['Review Task 9', 'done'], ['Doomed', 'failed']]);
  assert.ok(items.filter((i) => i.role === 'model').every((i) => i.agentResult), 'result items carry nothing the message list would draw');
  fs.rmSync(path.dirname(f), { recursive: true, force: true });
});

test('an agent\'s own log time comes from <chat folder>/<session id>/subagents/agent-<id>.jsonl, null when there is none', () => {
  const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
  const { agentLogTimes } = require('../src/history.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agentlog-')); const file = path.join(dir, 'sess1.jsonl'); fs.writeFileSync(file, '');
  fs.mkdirSync(path.join(dir, 'sess1', 'subagents'), { recursive: true }); fs.writeFileSync(path.join(dir, 'sess1', 'subagents', 'agent-aa11.jsonl'), '{}\n');
  const r = agentLogTimes(file, ['aa11', 'zz99', '../evil']);
  assert.ok(Math.abs(Date.now() - r.aa11) < 10000); assert.equal(r.zz99, null); assert.equal('../evil' in r, false, 'only plain ids are looked up');
  fs.rmSync(dir, { recursive: true, force: true });
});
