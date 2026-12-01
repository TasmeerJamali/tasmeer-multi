// Which helper agents a chat has working (Dec 1, 2026): pairing each background Agent / SendMessage call with the
// task notification that ends it, from the chat file's own entries.
const test = require('node:test');
const assert = require('node:assert/strict');
const { trackAgents } = require('../src/agents.js');
const { toolItem } = require('../src/history.js');

const T0 = Date.parse('2026-12-01T10:00:00Z'); const at = (s) => new Date(T0 + s * 1000).toISOString();
const start = (id, desc, s) => toolItem({ name: 'Agent', id, input: { description: desc, subagent_type: 'general-purpose', run_in_background: true, prompt: 'x' } }, at(s));
const note = (id, status, s, text) => ({ role: 'note', task: true, toolUseId: id, status, text: text || 'Agent finished', ts: at(s) });

test('history keeps the id, description and background flag of an Agent call, and the tool-use-id and status of its notice', () => {
  const a = start('toolu_1', 'Review Task 9', 0);
  assert.equal(a.id, 'toolu_1'); assert.equal(a.agent.desc, 'Review Task 9'); assert.equal(a.agent.bg, true);
  const fg = toolItem({ name: 'Agent', id: 'toolu_2', input: { description: 'Quick look', prompt: 'x' } }, at(0));
  assert.equal(fg.agent, undefined, 'an agent that is not in the background is the live step, not a strip line');
  const s = toolItem({ name: 'SendMessage', id: 'toolu_3', input: { to: 'reviewer', message: 'also check the tests' } }, at(0));
  assert.equal(s.agent.send, true); assert.match(s.agent.desc, /reviewer/);
});

test('three started, none reported: three running, in start order', () => {
  const r = trackAgents([start('a', 'One', 0), start('b', 'Two', 5), start('c', 'Three', 9)], T0 + 30e3);
  assert.deepEqual(r.running.map((x) => x.desc), ['One', 'Two', 'Three']); assert.equal(r.finished.length, 0);
  assert.equal(r.running[0].startedAt, T0);
});

test('a notice ends exactly its own agent, whatever its status', () => {
  const items = [start('a', 'One', 0), start('b', 'Two', 1), start('c', 'Three', 2), note('a', 'completed', 20), note('c', 'failed', 25)];
  const r = trackAgents(items, T0 + 30e3);
  assert.deepEqual(r.running.map((x) => x.desc), ['Two']);
  assert.deepEqual(r.finished.map((x) => [x.desc, x.state]), [['One', 'done'], ['Three', 'failed']]);
  assert.equal(trackAgents([start('a', 'One', 0), note('a', 'stopped', 5)], T0 + 6e3).finished[0].state, 'stopped');
});

test('a finished agent leaves the list a minute after its notice', () => {
  const items = [start('a', 'One', 0), note('a', 'completed', 10)];
  assert.equal(trackAgents(items, T0 + 69e3).finished.length, 1);
  assert.equal(trackAgents(items, T0 + 71e3).finished.length, 0);
});

test('a notice for a command or an unknown call changes nothing', () => {
  const r = trackAgents([start('a', 'One', 0), note('toolu_other', 'completed', 3), { role: 'note', text: 'plain', ts: at(4) }], T0 + 10e3);
  assert.equal(r.running.length, 1); assert.equal(r.finished.length, 0);
});

test('a woken agent runs again under its own call id', () => {
  const wake = toolItem({ name: 'SendMessage', id: 'm1', input: { to: 'reviewer', message: 'go on' } }, at(40));
  const r = trackAgents([start('a', 'One', 0), note('a', 'completed', 30), wake], T0 + 50e3);
  assert.deepEqual(r.running.map((x) => x.id), ['m1']); assert.deepEqual(r.finished.map((x) => x.id), ['a']);
});

test('a start that never got a notice is dropped after three hours', () => {
  const items = [start('a', 'One', 0)];
  assert.equal(trackAgents(items, T0 + 2 * 3600e3).running.length, 1);
  assert.equal(trackAgents(items, T0 + 4 * 3600e3).running.length, 0);
});

test('a real chat file: the Agent call and its task notification pair up through the reader', async () => {
  const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
  const { readAll } = require('../src/history.js');
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'agents-')), 'chat.jsonl');
  const lines = [
    { type: 'assistant', timestamp: at(0), message: { model: 'm', content: [{ type: 'tool_use', id: 'toolu_A', name: 'Agent', input: { description: 'Review Task 9', run_in_background: true, prompt: 'p' } }] } },
    { type: 'assistant', timestamp: at(1), message: { model: 'm', content: [{ type: 'tool_use', id: 'toolu_B', name: 'Agent', input: { description: 'Review Task 10', run_in_background: true, prompt: 'p' } }] } },
    { type: 'user', timestamp: at(20), promptSource: 'system', origin: { kind: 'task-notification' }, message: { role: 'user', content: '<task-notification><task-id>t1</task-id><tool-use-id>toolu_A</tool-use-id><status>completed</status><summary>Agent "Review Task 9" finished</summary></task-notification>' } },
  ];
  fs.writeFileSync(f, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
  const items = await readAll('claude', f);
  const r = trackAgents(items, T0 + 30e3);
  assert.deepEqual(r.running.map((x) => x.desc), ['Review Task 10']);
  assert.deepEqual(r.finished.map((x) => [x.desc, x.state]), [['Review Task 9', 'done']]);
  fs.rmSync(path.dirname(f), { recursive: true, force: true });
});
