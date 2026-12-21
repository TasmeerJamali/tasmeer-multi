// The details card's pure parts (Dec 21, 2026): the clock, "+12 -3", the helpers at work, which rows show.
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/ui/details-core');

test('clock: seconds, minutes, hours', () => {
  assert.equal(C.clock(0), '0s'); assert.equal(C.clock(19e3), '19s'); assert.equal(C.clock(125e3), '2m 05s');
  assert.equal(C.clock(3600e3 + 4 * 60e3), '1h 04m'); assert.equal(C.clock(-5), '0s'); assert.equal(C.clock('x'), '0s');
});

test('diffWords needs both numbers; an unknown one says nothing', () => {
  assert.equal(C.diffWords(12, 3), '+12 -3'); assert.equal(C.diffWords(0, 0), '+0 -0');
  assert.equal(C.diffWords(undefined, 3), ''); assert.equal(C.diffWords(null, null), ''); assert.equal(C.diffWords('7', '2'), '+7 -2');
});

test('helpers keep their engine from the label', () => {
  assert.equal(C.engineOfHelper('GPT 2/3'), 'codex'); assert.equal(C.engineOfHelper('Gemini 1/2'), 'antigravity'); assert.equal(C.engineOfHelper('Helper'), 'claude');
});

test('helpers at work: run_agent helpers not done, then background agents, quiet ones marked', () => {
  const now = 1_000_000;
  const live = { startedAt: now - 140e3, running: [{ name: 'mcp__tasmeer_multi__run_agent', at: now - 130e3 }], helpers: [{ who: 'GPT 1/3', task: 'a', done: true }, { who: 'GPT 2/3', task: 'b', done: false }, { who: 'GPT 3/3', task: 'c', done: false }] };
  const r = C.helpersAtWork(live, { running: [{ id: 'x1', desc: 'Review it', startedAt: now - 20e3 }], quiet: [{ id: 'x2', desc: 'Old one', quietSince: now - 5e3 }] }, now);
  assert.deepEqual(r.map((h) => [h.name, h.engine, h.state]), [['b', 'codex', 'working'], ['c', 'codex', 'working'], ['Review it', 'claude', 'working'], ['Old one', 'claude', 'quiet']]);
  assert.equal(r[0].since, now - 130e3); assert.equal(r[2].since, now - 20e3);
  assert.deepEqual(C.helpersAtWork(null, null, now), []);
});

test('rows: a new chat has no history or model; a Dot has no folder; what is not there is not shown', () => {
  assert.deepEqual(C.rowsFor({ isNew: true, folder: true, canReveal: true }), { folder: true, history: false, model: false, tree: false, changes: false, terminal: false, side: false, helpers: false });
  assert.equal(C.rowsFor({ dot: true, folder: true, canReveal: true }).folder, false);
  const r = C.rowsFor({ folder: true, canReveal: true, wt: { branch: 'tm/x' }, changes: true, terminal: true, side: true, helpers: 3 });
  assert.deepEqual(Object.values(r), [true, true, true, true, true, true, true, true]);
  assert.equal(C.treeLine({ branch: 'tm/x', gone: true }).aside, 'folder removed'); assert.equal(C.treeLine(null), null);
});
