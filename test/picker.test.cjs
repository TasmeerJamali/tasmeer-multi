// The who-answers pill of the clean layout (Dec 21, 2026): the pure parts of src/ui/picker.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../src/ui/picker.js');

const opt = (value, text, extra = {}) => ({ value, textContent: text, dataset: extra.dataset || {}, disabled: !!extra.disabled, title: extra.title || '' });
const sel = (options, value, groups) => ({ value, options, children: groups || options, disabled: false });

test('the pill says the model and the effort word, without "(default)"', () => {
  assert.deepEqual(P.pillText({ model: 'Opus 5.5', effort: 'High' }), { model: 'Opus 5.5', effort: 'High' });
  assert.deepEqual(P.pillText({ model: 'Opus 5.5 (default)', effort: 'Extra high (default)' }), { model: 'Opus 5.5', effort: 'Extra high' });
  assert.deepEqual(P.pillText({ model: '', effort: '' }), { model: 'Model', effort: '' });
});

test('the mode chip shows only when the mode is not the usual Bypass (auto)', () => {
  assert.equal(P.modeChip('full'), null);
  assert.equal(P.modeChip(''), null);
  assert.deepEqual(P.modeChip('edit'), { label: 'Edit files', icon: 'edit' });
  assert.deepEqual(P.modeChip('ask'), { label: 'Ask only', icon: 'shield' });
});

test('how much is left: the tightest window, a window that has reset counts as full', () => {
  const now = 1000000;
  assert.equal(P.minLeft(null, now), null);
  assert.equal(P.minLeft({ windows: [] }, now), null);
  assert.equal(P.minLeft({ windows: [{ label: '5-hour', used: 15 }, { label: 'Weekly', used: 78 }] }, now), 22);
  assert.equal(P.minLeft({ windows: [{ used: 95, resetsAt: now - 1 }, { used: 40 }] }, now), 60);
  assert.equal(P.minLeft({ windows: [{ used: null }] }, now), null);
  assert.equal(P.minLeft({ windows: [{ used: 120 }] }, now), 0);
});

test('which limit is the tight one: it is named, and a window that has reset counts as full', () => {
  const now = 1000000; const u = (...w) => ({ windows: w });
  assert.deepEqual(P.tightest(u({ label: '5-hour', used: 8 }, { label: 'Weekly', used: 75 }), now), { name: 'Weekly', left: 25 });
  assert.deepEqual(P.tightest(u({ label: '5-hour', used: 93 }, { label: 'Weekly', used: 10 }), now), { name: '5-hour', left: 7 });
  assert.deepEqual(P.tightest(u({ label: '5-hour', used: 93, resetsAt: now - 1 }, { label: 'Weekly', used: 10 }), now), { name: 'Weekly', left: 90 });
  assert.deepEqual(P.tightest(u({ group: 'Gemini models', label: 'Weekly', used: 95 }), now), { name: 'Gemini models Weekly', left: 5 });
  assert.equal(P.tightest(null, now), null); assert.equal(P.tightest(u({ label: '5-hour', used: null }), now), null);
});

test('the chip is only for a limit that is nearly out, and says which one', () => { // Dec 22, 2026: "25% left" did not say of what; both limits are under the box again
  assert.equal(P.lowChip(null), null);
  assert.equal(P.lowChip({ name: 'Weekly', left: 25 }), null, 'the line under the box says it');
  assert.deepEqual(P.lowChip({ name: 'Weekly', left: 10 }), { text: 'Weekly 10% left', level: 'low' });
  assert.deepEqual(P.lowChip({ name: '5-hour', left: 0 }), { text: '5-hour 0% left', level: 'low' });
});

test('an account row says both limits by name, each with its own colour', () => {
  const now = 1000000; const u = (...w) => ({ windows: w });
  assert.deepEqual(P.limitWords(u({ label: '5-hour', used: 15 }, { label: 'Weekly', used: 78 }), now), [{ text: '5h 85%', level: '' }, { text: 'week 22%', level: 'low' }]);
  assert.deepEqual(P.limitWords(u({ label: '5-hour', used: 93 }, { label: 'Weekly', used: 10 }), now), [{ text: '5h 7%', level: 'crit' }, { text: 'week 90%', level: '' }]);
  assert.deepEqual(P.limitWords(u({ group: 'Gemini models', label: '5-hour', used: 62 }, { group: 'Claude and GPT models', label: '5-hour', used: 0 }), now), [{ text: '5h 38%', level: '' }], 'an account with several groups: its tightest window');
  assert.deepEqual(P.limitWords(null, now), []);
});

test('the options of a select become rows, with their group, meta and the picked one marked', () => {
  const g1 = { tagName: 'OPTGROUP', label: 'Claude Code accounts', children: [opt('a', 'main@x.com', { dataset: { meta: '73% left', level: '', swatch: 'red' } }), opt('b', 'work@x.com', { dataset: { meta: 'not signed in', level: 'low' }, disabled: false })] };
  const g2 = { tagName: 'OPTGROUP', label: 'Codex accounts', children: [opt('c', 'ops@x.com')] };
  const s = { value: 'b', children: [g1, g2], options: [...g1.children, ...g2.children] };
  const rows = P.optionRows(s);
  assert.deepEqual(rows.map((r) => [r.group, r.value, r.label, r.meta, r.level, r.on]), [
    ['Claude Code accounts', 'a', 'main@x.com', '73% left', '', false],
    ['Claude Code accounts', 'b', 'work@x.com', 'not signed in', 'low', true],
    ['Codex accounts', 'c', 'ops@x.com', '', '', false],
  ]);
  const flat = P.optionRows(sel([opt('', 'Opus 5.5 (default)'), opt('m', 'Sonnet 5.5', { title: 'Best for everyday' })], 'm'));
  assert.deepEqual(flat.map((r) => [r.group, r.value, r.on, r.title]), [['', '', false, ''], ['', 'm', true, 'Best for everyday']]);
  assert.equal(flat[0].label, 'Opus 5.5 (default)');
});

test('arrow keys move through the rows and wrap; Home and End jump', () => {
  assert.equal(P.step(0, 4, 'ArrowDown'), 1);
  assert.equal(P.step(3, 4, 'ArrowDown'), 0);
  assert.equal(P.step(0, 4, 'ArrowUp'), 3);
  assert.equal(P.step(2, 4, 'Home'), 0);
  assert.equal(P.step(1, 4, 'End'), 3);
  assert.equal(P.step(-1, 4, 'ArrowDown'), 0);
  assert.equal(P.step(-1, 4, 'ArrowUp'), 3);
  assert.equal(P.step(0, 0, 'ArrowDown'), -1);
  assert.equal(P.step(1, 4, 'x'), 1);
});

test('the pill tells a screen reader who answers and how to open it', () => {
  assert.equal(P.pillLabel({ account: 'main@x.com', model: 'Opus 5.5', effort: 'High' }), 'Who answers: main@x.com, Opus 5.5, High. Open the choices.');
  assert.equal(P.pillLabel({ account: '', model: 'Model', effort: '' }), 'Who answers: Model. Open the choices.');
});

test('"Opus 5.5 (default)" and "Opus 5.5" become one row that is on for both, and picking it keeps the default', () => {
  const s = sel([opt('', 'Opus 5.5 (default)', { dataset: { short: 'Opus 5.5' } }), opt('claude-opus-5-5', 'Opus 5.5'), opt('s', 'Sonnet 5.5')], '');
  const rows = P.optionRows(s, { merge: true });
  assert.deepEqual(rows.map((r) => [r.value, r.on, !!r.twin, r.meta]), [['claude-opus-5-5', true, true, 'default'], ['s', false, false, '']]);
  const picked = P.optionRows(sel([opt('', 'Opus 5.5 (default)'), opt('claude-opus-5-5', 'Opus 5.5'), opt('s', 'Sonnet 5.5')], 's'), { merge: true });
  assert.deepEqual(picked.map((r) => r.on), [false, true]);
  // no twin: the default row stays
  const lone = P.optionRows(sel([opt('', 'Default (default)'), opt('x', 'Other')], ''), { merge: true });
  assert.equal(lone.length, 2);
});
