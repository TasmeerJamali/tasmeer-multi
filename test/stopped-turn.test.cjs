// A turn that was cut off (Dec 1, 2026). When a turn is stopped part way (Stop, or a new message sent while it
// works), Claude Code writes an assistant entry of its own whose model is "<synthetic>" and whose text is
// "No response requested.". The window showed that as the chat's own answer under the folded steps.
// Now history turns it into a quiet marker, and the window shows "Stopped here ..." as a muted note in the turn.
const test = require('node:test');
const assert = require('node:assert/strict');
const { normalize } = require('../src/history.js');
const { groupItems } = require('../src/group.js');

const entry = (model, text, ts = '2026-12-01T10:00:00.000Z') => ({ type: 'assistant', timestamp: ts, message: { model, stop_reason: 'stop_sequence', content: [{ type: 'text', text }] } });

test('claude code\'s own "No response requested." entry becomes a stopped marker, not assistant words', () => {
  const out = normalize('claude', entry('<synthetic>', 'No response requested.'));
  assert.equal(out.length, 1);
  assert.equal(out[0].role, 'stopped');
  assert.ok(!out.some((i) => i.role === 'assistant'));
});

test('real model words with the same text are still the chat\'s answer', () => {
  const out = normalize('claude', entry('claude-opus-5-5', 'No response requested.'));
  assert.deepEqual(out.map((i) => i.role), ['assistant']);
});

test('a cut-off turn groups as steps, then a stopped part, with no text part', () => {
  const items = [
    { role: 'user', text: 'go', ts: '2026-12-01T09:50:00.000Z' },
    { role: 'tool', name: 'Bash', detail: 'ls', ts: '2026-12-01T09:51:00.000Z' },
    { role: 'tool', name: 'Read', detail: 'a', ts: '2026-12-01T09:52:00.000Z' },
    { role: 'stopped', ts: '2026-12-01T09:55:00.000Z' },
  ];
  const g = groupItems(items);
  assert.deepEqual(g.map((b) => b.kind), ['user', 'assistant']);
  assert.deepEqual(g[1].parts.map((p) => p.kind), ['tools', 'stopped']);
});

test('words written between steps are their own text parts, outside the folded steps', () => {
  const T = (m) => `2026-12-01T10:0${m}:00.000Z`;
  const items = [
    { role: 'user', text: 'go', ts: T(0) },
    { role: 'thinking', text: 'hmm', ts: T(1) },
    { role: 'tool', name: 'Bash', detail: 'a', ts: T(1) },
    { role: 'assistant', text: 'First finding.', ts: T(2) },
    { role: 'tool', name: 'Read', detail: 'b', ts: T(3) },
    { role: 'assistant', text: 'Second finding.', ts: T(4) },
    { role: 'tool', name: 'Edit', detail: 'c', ts: T(5) },
    { role: 'assistant', text: 'Done.', ts: T(6) },
  ];
  const parts = groupItems(items)[1].parts;
  assert.deepEqual(parts.map((p) => p.kind), ['tools', 'text', 'tools', 'text', 'tools', 'text']);
  assert.deepEqual(parts.filter((p) => p.kind === 'text').map((p) => p.text), ['First finding.', 'Second finding.', 'Done.']);
  for (const p of parts.filter((x) => x.kind === 'tools')) assert.ok(p.list.every((i) => i.role === 'tool' || i.thinking), 'no words folded into the steps');
});

test('a stopped marker alone (no steps) still makes a turn with just the note', () => {
  const g = groupItems([{ role: 'user', text: 'go', ts: 1 }, { role: 'stopped', ts: 2 }]);
  assert.deepEqual(g[1].parts.map((p) => p.kind), ['stopped']);
});
