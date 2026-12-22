// The models each login can use, from the provider itself (Dec 22, 2026; src/models.js). The fixtures are shaped like the
// real answers of Claude Code 2.1.354 (the stream-json `initialize` request) and like the list it caches for a login.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const M = require('../src/models.js');

const OFFICIAL = [
  { value: 'default', resolvedModel: 'claude-opus-5-6', displayName: 'Default (recommended)', description: 'Opus 5.6 \u00b7 For complex work and everyday tasks' },
  { value: 'opus', resolvedModel: 'claude-opus-5-6', displayName: 'Opus 5.6', description: 'For complex work and everyday tasks' },
  { value: 'claude-opus-5-5', resolvedModel: 'claude-opus-5-5', displayName: 'Opus 5.5', description: 'For complex work and everyday tasks' },
  { value: 'fable', resolvedModel: 'claude-fable-5-2', displayName: 'Fable 5.2', description: 'For your toughest challenges' },
  { value: 'sonnet', resolvedModel: 'claude-sonnet-5-6', displayName: 'Sonnet 5.6', description: 'Most efficient for simpler tasks' },
  { value: 'haiku', resolvedModel: 'claude-haiku-5-5', displayName: 'Haiku 5.5', description: 'Fastest for quick answers' },
  { value: 'claude-sonnet-4-6', resolvedModel: 'claude-sonnet-4-6', displayName: 'Sonnet 4.6', description: 'Most efficient for simpler tasks', overflow: true },
];
// What Claude Code 2.1.354 answers when it cannot reach its online list at that moment (a sign-in that just ran out, no
// network): the short list built into it. Copied from the real answer of one login of three, asked 15 s after a start (Dec 22, 2026).
const SHORT = [
  { value: 'default', resolvedModel: 'claude-opus-5-6', displayName: 'Default (recommended)', description: 'Use the default model (currently Opus 5.6) \u00b7 $4/$20 per Mtok' },
  { value: 'opus', resolvedModel: 'claude-opus-5-6', displayName: 'Opus', description: 'Opus 5.6 \u00b7 For complex work and everyday tasks \u00b7 $4/$20 per Mtok' },
  { value: 'fable', resolvedModel: 'claude-fable-5-2', displayName: 'Fable', description: 'Fable 5.2 \u00b7 For your toughest challenges \u00b7 $8/$40 per Mtok' },
  { value: 'sonnet', resolvedModel: 'claude-sonnet-5-6', displayName: 'Sonnet', description: 'Sonnet 5.6 \u00b7 Most efficient for simpler tasks \u00b7 $2/$10 per Mtok' },
  { value: 'haiku', resolvedModel: 'claude-haiku-5-5', displayName: 'Haiku', description: 'Haiku 5.5 \u00b7 Fastest for quick answers \u00b7 $0.10/$0.50 per Mtok ($0.50/$2.50 for prompts over 100k)' },
];
const NEEDS = [
  { value: 'cc-update-required-1', label: 'Opus 5.6 (disabled)', description: 'Update to 2.1.354+ to use Opus 5.6' },
  { value: 'cc-update-required-2', label: 'Sonnet 5.6 (disabled)', description: 'Update to 2.1.354+ to use Sonnet 5.6' },
];

test('a new model shows as soon as Claude Code offers it, not only after a chat used it', () => {
  const o = M.claudeOptions({ official: OFFICIAL, seen: ['claude-opus-5-5'] });
  assert.deepEqual(o.filter((x) => !x.old).map((x) => [x.value, x.label]), [['opus', 'Opus 5.6'], ['claude-opus-5-5', 'Opus 5.5'], ['fable', 'Fable 5.2'], ['sonnet', 'Sonnet 5.6'], ['haiku', 'Haiku 5.5']]);
  assert.deepEqual(o.filter((x) => x.old).map((x) => x.label), ['Sonnet 4.6'], 'what Claude Code keeps behind "more" is marked older');
  assert.ok(!o.some((x) => x.value === 'default'), 'the picker has its own default row');
});

test('a model your chats used stays pickable when the list no longer names it, once and as an older one', () => {
  const o = M.claudeOptions({ official: OFFICIAL, seen: ['claude-fable-5-2', 'claude-opus-5-5[1m]', 'claude-opus-4-1', 'not-a-model'] });
  assert.deepEqual(o.filter((x) => x.old).map((x) => [x.value, x.label]), [['claude-sonnet-4-6', 'Sonnet 4.6'], ['claude-opus-5-5[1m]', 'Opus 5.5 (1M context)'], ['claude-opus-4-1', 'Opus 4.1']]);
  assert.equal(o.filter((x) => x.label === 'Fable 5.2').length, 1, 'fable already runs it');
});

test('a model that needs a newer Claude Code is shown, disabled, with the version it needs', () => {
  const before = OFFICIAL.filter((m) => !/5\.6/.test(m.displayName) && m.value !== 'default');
  const o = M.claudeOptions({ official: before, cache: NEEDS, installed: '2.1.331' });
  assert.deepEqual(o.filter((x) => x.disabled).map((x) => [x.label, x.meta]), [['Opus 5.6', 'needs Claude Code 2.1.354'], ['Sonnet 5.6', 'needs Claude Code 2.1.354']]);
  assert.equal(o.findIndex((x) => x.disabled) > 0 && o.findIndex((x) => x.old) > o.findIndex((x) => x.disabled), true, 'after the ones you can use, before the older ones');
  assert.ok(!M.claudeOptions({ official: OFFICIAL, cache: NEEDS, installed: '2.1.354' }).some((x) => x.disabled), 'updated: the old notice is stale');
  assert.ok(!M.claudeOptions({ official: OFFICIAL, cache: NEEDS, installed: '' }).some((x) => x.disabled), 'the list offers it already');
});

test('no list from Claude Code: null, so the picker falls back to what it did before', () => {
  assert.equal(M.claudeOptions({ official: [], seen: ['claude-opus-5-5'] }), null);
  assert.equal(M.claudeOptions({}), null);
});

test('every account says the version, also when Claude Code only gave its short list', () => {
  const o = M.claudeOptions({ official: SHORT, seen: ['claude-opus-5-6', 'claude-opus-5-5'] });
  assert.deepEqual(o.map((x) => [x.value, x.label, !!x.old]), [['opus', 'Opus 5.6', false], ['fable', 'Fable 5.2', false], ['sonnet', 'Sonnet 5.6', false], ['haiku', 'Haiku 5.5', false], ['claude-opus-5-5', 'Opus 5.5', true]]);
  assert.equal(o[0].desc, 'For complex work and everyday tasks', 'no price per token beside a plan, and the name once');
  assert.equal(M.defaultLabel(SHORT, ''), 'Opus 5.6'); assert.equal(M.defaultLabel(SHORT, 'opus'), 'Opus 5.6'); assert.equal(M.defaultLabel(SHORT, 'opus[1m]'), 'Opus 5.6 (1M context)');
});

test('a model with a name of its own keeps it', () => {
  const o = M.claudeOptions({ official: [{ value: 'opusplan', resolvedModel: 'claude-sonnet-5-6', displayName: 'Opus Plan Mode', description: 'Opus to plan, Sonnet to write' }, { value: 'sonnet[1m]', resolvedModel: 'claude-sonnet-5-6[1m]', displayName: 'Sonnet (1M context)', description: '' }, { value: 'house-model', resolvedModel: 'house-model', displayName: 'House model', description: '' }] });
  assert.deepEqual(o.map((x) => x.label), ['Opus Plan Mode', 'Sonnet 5.6 (1M context)', 'House model']);
});

test('the default says the model it really runs', () => {
  assert.equal(M.defaultLabel(OFFICIAL, 'opus'), 'Opus 5.6');
  assert.equal(M.defaultLabel(OFFICIAL, 'claude-opus-5-5'), 'Opus 5.5');
  assert.equal(M.defaultLabel(OFFICIAL, ''), 'Opus 5.6', 'no model set: Claude Code\'s own default');
  assert.equal(M.defaultLabel(OFFICIAL, 'opus[1m]'), 'Opus 5.6 (1M context)');
  assert.equal(M.defaultLabel(OFFICIAL, 'claude-opus-4-1'), 'Opus 4.1');
  assert.equal(M.defaultLabel([], 'opus'), '');
});

test('versions compare by number, not by letter', () => {
  assert.equal(M.newer('2.1.354', '2.1.331'), true); assert.equal(M.newer('2.1.99', '2.1.331'), false);
  assert.equal(M.newer('0.179.0', '0.155.0'), true); assert.equal(M.newer('2.1.354', '2.1.354'), false);
  assert.equal(M.newer('', '2.1.1'), false); assert.equal(M.newer('2.1.1', ''), false); assert.equal(M.newer('2.2.0-beta.1', '2.1.9'), false, 'a preview is not an update');
});

test('one quiet line when a newer CLI is out, nothing otherwise', () => {
  assert.equal(M.cliNote('claude', '2.1.354', '2.1.360'), 'Claude Code 2.1.360 is out, this computer has 2.1.354. New models can need it.');
  assert.equal(M.cliNote('codex', '0.155.0', '0.179.0'), 'Codex 0.179.0 is out, this computer has 0.155.0. New models can need it.');
  assert.equal(M.cliNote('claude', '2.1.354', '2.1.354'), ''); assert.equal(M.cliNote('claude', '', '2.1.354'), ''); assert.equal(M.cliNote('antigravity', '1.0.0', '2.0.0'), '');
});

test('the quiet line says what the app is doing about it', () => {
  const now = 1e12; const say = (installed, st) => M.cliNote('claude', installed, '2.1.360', st, now); const out = 'Claude Code 2.1.360 is out, this computer has 2.1.354. ';
  assert.equal(say('2.1.354', { to: '2.1.360', step: 'download' }), 'Getting Claude Code 2.1.360...'); assert.equal(say('2.1.354', { to: '2.1.360', step: 'test' }), 'Testing Claude Code 2.1.360...'); assert.equal(say('2.1.354', { to: '2.1.360', step: 'switch' }), 'Switching to Claude Code 2.1.360...');
  assert.equal(say('2.1.354', { wait: true, why: 'the computer is short of memory' }), out + 'It goes in by itself later: the computer is short of memory.');
  assert.equal(M.cliNote('codex', '0.179.0', '0.180.0', { wait: true, ready: true, why: 'Codex is running' }, now), 'Codex 0.180.0 is ready and goes in by itself later: Codex is running.');
  assert.equal(say('2.1.354', { why: 'the new one does not start' }), out + 'It could not be installed: the new one does not start.'); assert.equal(say('2.1.354', {}), out + 'New models can need it.');
  const done = { from: '2.1.354', to: '2.1.360', at: now - 3600e3 }; assert.equal(say('2.1.360', { done }), 'Claude Code was updated to 2.1.360 by itself (before: 2.1.354).');
  assert.equal(say('2.1.360', { done: { ...done, at: now - 25 * 3600e3 } }), '', 'said for a day'); assert.equal(say('2.1.360', {}), '');
});

test('the list is kept per login, with no account details, and asked again after an hour or a new CLI version', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-models-'));
  try {
    const t = 1e12; const answer = { models: OFFICIAL.map((m) => ({ ...m, supportsEffort: true })), claude_code_version: '2.1.354', account: { email: 'someone@example.com' }, pid: 7 };
    assert.equal(M.due(root, 'a', { now: t }), true, 'never asked');
    assert.equal(M.keep(root, 'a', answer, t), true); assert.equal(M.keep(root, 'a', answer, t + 1000), false, 'the same list: nothing new to show');
    M.forget(); // a new start reads it from the disk
    const r = M.official(root, 'a'); assert.equal(r.version, '2.1.354'); assert.equal(r.models.length, OFFICIAL.length);
    assert.ok(!/example\.com|supportsEffort|"pid"/.test(fs.readFileSync(path.join(root, 'claude-models.json'), 'utf8')), 'only the models and the version are kept');
    assert.equal(M.official(root, 'b'), null);
    assert.equal(M.due(root, 'a', { now: t + 1800e3 }), false); assert.equal(M.due(root, 'a', { now: t + 3700e3 }), true);
    assert.equal(M.due(root, 'a', { now: t + 1800e3, version: '2.1.360' }), true, 'Claude Code was updated');
    assert.equal(M.keep(root, 'a', { models: [] }, t), false, 'an empty answer never replaces a list'); assert.equal(M.official(root, 'a').models.length, OFFICIAL.length);
  } finally { M.forget(); fs.rmSync(root, { recursive: true, force: true }); }
});

test('the short list never replaces a full one, and is asked again by itself until the full one comes', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-models-'));
  try {
    const MIN = 60e3; const t = 1e12; const full = { models: OFFICIAL, claude_code_version: '2.1.354' }; const short = { models: SHORT, claude_code_version: '2.1.354' };
    M.forget(); assert.equal(M.keep(root, 'a', full, t), true);
    assert.equal(M.keep(root, 'a', short, t + 2 * 3600e3), false, 'nothing new to show'); assert.equal(M.official(root, 'a').models.length, OFFICIAL.length, 'the full list stays');
    assert.equal(M.due(root, 'a', { now: t + 2 * 3600e3 + MIN / 2 }), false); assert.equal(M.due(root, 'a', { now: t + 2 * 3600e3 + MIN }), true, 'asked again a minute later');
    // a login with no list yet shows the short one meanwhile, and asks at growing distances, never more than an hour apart
    assert.equal(M.keep(root, 'b', short, t), true); assert.equal(M.official(root, 'b').models.length, SHORT.length);
    let at = t; for (const wait of [1, 2, 4, 8, 16, 32, 60, 60]) { assert.equal(M.due(root, 'b', { now: at + wait * MIN - 1 }), false, 'before ' + wait + ' min'); at += wait * MIN; assert.equal(M.due(root, 'b', { now: at }), true, 'after ' + wait + ' min'); M.keep(root, 'b', short, at); }
    assert.equal(M.keep(root, 'b', full, at), true, 'the full list replaces it'); assert.equal(M.due(root, 'b', { now: at + 30 * MIN }), false);
    // no answer at all (an old Claude Code, a crash) waits the same way instead of starting it every minute
    M.keep(root, 'c', null, t); assert.equal(M.official(root, 'c'), null); assert.equal(M.due(root, 'c', { now: t + MIN / 2 }), false); assert.equal(M.due(root, 'c', { now: t + MIN }), true);
    // a short list an earlier version of the app saved as a good one
    fs.writeFileSync(path.join(root, 'claude-models.json'), JSON.stringify({ d: { at: t, version: '2.1.354', models: SHORT } })); M.forget(); assert.equal(M.due(root, 'd', { now: t + 5000 }), true);
  } finally { M.forget(); fs.rmSync(root, { recursive: true, force: true }); }
});

test('Max is the default for Claude plans; an API key, Codex and Gemini are left alone; your own choice wins', () => {
  assert.equal(M.defaultEffort({}, { engine: 'claude' }), 'max'); assert.equal(M.defaultEffort(null, { engine: 'claude' }), 'max');
  assert.equal(M.defaultEffort({}, { engine: 'claude', byok: { provider: 'anthropic' } }), '', 'each reply is paid for');
  assert.equal(M.defaultEffort({}, { engine: 'codex' }), ''); assert.equal(M.defaultEffort({}, { engine: 'antigravity' }), ''); assert.equal(M.defaultEffort({}, null), '');
  assert.equal(M.defaultEffort({ defaultEffort: { claude: 'high' } }, { engine: 'claude' }), 'high'); assert.equal(M.defaultEffort({ defaultEffort: { codex: 'low' } }, { engine: 'codex' }), 'low');
  assert.equal(M.defaultEffort({ defaultEffort: { claude: '' } }, { engine: 'claude' }), '', 'the login\'s own setting again');
});
