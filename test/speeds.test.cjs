// Levels and speeds come from the CLIs themselves (Dec 31, 2026; Tasmeer: "if we are missing some of the features which the others
// have, we want to have it... whenever an update comes, the system in Multi doesn't have to update itself"). The lists here are
// shaped like the real answers of Claude Code 2.1.358 and Codex's models_cache.json; every account is made up.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.TM_CLAUDE_EXE = `node "${path.resolve(__dirname, 'fixtures', 'fake-claude.cjs')}"`;
process.env.TM_CODEX_EXE = `node "${path.resolve(__dirname, 'fixtures', 'fake-codex.cjs')}"`;
process.env.TM_BG_GRACE_MS = '200';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm speeds ')); // a space in the path, as a real user folder may have
const home = path.join(tmp, 'home'); fs.mkdirSync(path.join(home, '.claude'), { recursive: true }); fs.mkdirSync(path.join(home, '.codex'), { recursive: true });
process.env.HOME = home; process.env.USERPROFILE = home;
const shims = path.join(tmp, 'bin'); fs.mkdirSync(shims);
for (const c of ['claude', 'codex']) { fs.writeFileSync(path.join(shims, c + '.cmd'), '@exit /b 97\r\n'); fs.writeFileSync(path.join(shims, c), '#!/bin/sh\nexit 97\n', { mode: 0o755 }); }
process.env.PATH = shims + path.delimiter + process.env.PATH; // no test can reach a real CLI
const engine = require('../src/engine.js');
const M = require('../src/models.js');
const P = require('../src/ui/picker.js');
const R = require('../src/reuse.js');

const FIVE = ['low', 'medium', 'high', 'xhigh', 'max'];
const OFFICIAL = [
  { value: 'default', resolvedModel: 'claude-opus-5-6', displayName: 'Default (recommended)', supportsEffort: true, supportedEffortLevels: FIVE },
  { value: 'opus', resolvedModel: 'claude-opus-5-6', displayName: 'Opus 5.6', supportsEffort: true, supportedEffortLevels: FIVE },
  { value: 'fable', resolvedModel: 'claude-fable-5-2', displayName: 'Fable 5.2', supportsEffort: true, supportedEffortLevels: [...FIVE, 'deep_think'], supportsFastMode: true },
  { value: 'claude-opus-4-6', resolvedModel: 'claude-opus-4-6', displayName: 'Opus 4.6', supportsEffort: true, supportedEffortLevels: ['low', 'medium', 'high', 'max'], overflow: true },
  { value: 'claude-haiku-4-5', resolvedModel: 'claude-haiku-4-5', displayName: 'Haiku 4.5', overflow: true }, // the real one says nothing about effort
];
const values = (list) => (list || []).map((x) => x.value);
let n = 0;
const claudeAcct = (official = OFFICIAL, settings = {}) => {
  const acct = { id: 'c' + (++n), engine: 'claude', name: '' }; const dir = engine.accountDir(tmp, acct);
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify(settings));
  if (official) M.keep(tmp, acct.id, { models: official, claude_code_version: '2.1.358' });
  return acct;
};
const FAST = [{ id: 'priority', name: 'Fast', description: '2x speed, increased usage' }];
const lv = (...v) => v.map((effort) => ({ effort, description: effort === 'persistent' ? 'Keep working on long-running tasks' : 'About ' + effort }));
const codexAcct = () => {
  const acct = { id: 'x' + (++n), engine: 'codex', name: '' }; const dir = engine.accountDir(tmp, acct); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'models_cache.json'), JSON.stringify({ models: [
    { slug: 'gpt-9-astra', display_name: 'GPT-9 Astra', visibility: 'list', priority: 1, supported_reasoning_levels: lv('low', 'medium', 'high', 'xhigh', 'max', 'ultra', 'persistent'), service_tiers: FAST },
    { slug: 'gpt-9-luna', display_name: 'GPT-9 Luna', visibility: 'list', priority: 2, supported_reasoning_levels: lv('low', 'medium') },
  ] }));
  return acct;
};

test('the effort levels of a Claude model are the ones Claude Code names for it, a new one included', () => {
  const m = engine.accountModels(tmp, claudeAcct());
  const of = (v) => m.options.find((o) => o.value === v);
  assert.deepEqual(values(of('fable').efforts), [...FIVE, 'deep_think']);
  assert.deepEqual(of('fable').efforts.map((e) => e.label).slice(3), ['Extra high', 'Max', 'Deep think'], 'a new level reads as words by itself');
  assert.deepEqual(values(of('claude-opus-4-6').efforts), ['low', 'medium', 'high', 'max']);
  assert.deepEqual(of('claude-haiku-4-5').efforts, [], 'Claude Code leaves the field out for a model with no effort: no Effort row');
  assert.deepEqual(values(m.efforts.options), FIVE, 'the default model\'s');
});

test('a list kept before this change, or with no levels, falls back to the five known ones', () => {
  const old = claudeAcct([{ value: 'opus', resolvedModel: 'claude-opus-5-6', displayName: 'Opus 5.6' }, { value: 'sonnet', resolvedModel: 'claude-sonnet-5-6', displayName: 'Sonnet 5.6', supportsEffort: false }]);
  const m = engine.accountModels(tmp, old);
  assert.deepEqual(values(m.options[0].efforts), FIVE); assert.deepEqual(m.options[1].efforts, [], 'supportsEffort false: none');
  assert.deepEqual(values(engine.accountModels(tmp, claudeAcct(null)).efforts.options), FIVE, 'no list at all');
});

test('speeds: only the models the CLI says have one, with words about the cost', () => {
  const m = engine.accountModels(tmp, claudeAcct(OFFICIAL, { model: 'fable' }));
  const fable = m.options.find((o) => o.value === 'fable');
  assert.deepEqual(values(fable.speeds), ['fast']); assert.equal(fable.speeds[0].label, 'Fast'); assert.match(fable.speeds[0].desc, /usage credits, even if your plan has usage left/);
  assert.deepEqual(values(m.speeds), ['fast'], 'the default model is Fable here');
  assert.deepEqual(m.options.find((o) => o.value === 'opus').speeds, []);
  assert.deepEqual(engine.accountModels(tmp, claudeAcct()).speeds, [], 'no model set: Opus, which has none here');
  const g = engine.accountModels(tmp, codexAcct());
  assert.deepEqual(g.options[0].speeds, [{ value: 'priority', label: 'Fast', desc: '2x speed, increased usage' }]); assert.deepEqual(g.options[1].speeds, []);
  assert.deepEqual(values(g.speeds), ['priority']);
  assert.deepEqual(values(g.options[0].efforts), ['low', 'medium', 'high', 'xhigh', 'max', 'ultra', 'persistent']);
  assert.equal(g.options[0].efforts[3].label, 'Extra high'); assert.equal(g.options[0].efforts[6].desc, 'Keep working on long-running tasks');
});

test('a speed the model does not offer runs at the normal one', () => {
  const c = claudeAcct(); const x = codexAcct();
  assert.equal(engine.offeredSpeed(tmp, c, 'fable', 'fast'), 'fast');
  assert.equal(engine.offeredSpeed(tmp, c, 'opus', 'fast'), ''); assert.equal(engine.offeredSpeed(tmp, c, '', 'fast'), '', 'the default is Opus');
  assert.equal(engine.offeredSpeed(tmp, x, '', 'priority'), 'priority'); assert.equal(engine.offeredSpeed(tmp, x, 'gpt-9-luna', 'priority'), '');
  assert.equal(engine.offeredSpeed(tmp, x, 'gpt-9-astra', 'fast'), '', 'only the id the CLI gave');
  assert.equal(engine.offeredSpeed(tmp, c, 'fable', ''), ''); assert.equal(engine.offeredSpeed(tmp, c, 'fable', undefined), '');
  assert.equal(engine.offeredSpeed(tmp, { id: 'k', engine: 'claude', byok: { provider: 'anthropic', model: 'claude-fable-5-2' } }, '', 'fast'), '', 'a key account');
});

test('Codex gets the tier for a new run and a resumed one', () => {
  const x = codexAcct(); const tier = 'service_tier="priority"';
  const a = engine.codexArgs(tmp, x, { model: 'gpt-9-astra', speed: 'priority' });
  assert.equal(a[a.indexOf(tier) - 1], '-c'); assert.equal(a[a.length - 1], '-');
  assert.ok(engine.codexArgs(tmp, x, { model: '', speed: 'priority', sessionId: 'abc' }).includes(tier), 'exec resume takes no --service-tier');
  for (const chat of [{ model: 'gpt-9-astra' }, { model: 'gpt-9-astra', speed: '' }, { model: 'gpt-9-luna', speed: 'priority' }]) assert.ok(!engine.codexArgs(tmp, x, chat).some((s) => /service_tier/.test(s)), JSON.stringify(chat));
});

async function argvOf(acct, chat) {
  const file = path.join(tmp, 'argv-' + (++n) + '.jsonl'); process.env.TM_FAKE_ARGV_FILE = file;
  const events = [];
  const h = engine.run(tmp, { acct, chat: { cwd: tmp, mode: 'edit', ephemeral: true, bridge: { file: path.join(tmp, 'mcp.json') }, ...chat }, prompt: 'hi there' }, (e) => events.push(e));
  const t0 = Date.now(); while (!events.some((e) => e.kind === 'done')) { if (Date.now() - t0 > 15000) throw new Error('no reply'); await new Promise((r) => setTimeout(r, 20)); }
  try { h.stop(); } catch { /* done */ }
  return JSON.parse(fs.readFileSync(file, 'utf8').trim().split('\n')[0]).argv;
}

test('Claude Code is opted in to fast mode only for a chat that picked it, on a model that has it', async () => {
  const c = claudeAcct();
  const on = await argvOf(c, { model: 'fable', speed: 'fast' });
  const file = on[on.indexOf('--settings') + 1];
  assert.ok(on.includes('--settings'), on.join(' ')); assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { fastMode: true });
  for (const chat of [{ model: 'fable' }, { model: 'fable', speed: '' }, { model: 'opus', speed: 'fast' }]) assert.ok(!(await argvOf(c, chat)).includes('--settings'), JSON.stringify(chat));
});

test('a live Claude process is switched to fast in place; back to normal needs a new one', () => {
  const S = { accountId: 'a', mode: 'edit', model: 'fable', effort: '', speed: '', chrome: false, browserTools: true, cwd: 'C:/x' };
  assert.deepEqual(R.inPlaceChange(S, { ...S, speed: 'fast' }), { speed: 'fast' });
  assert.equal(R.inPlaceChange({ ...S, speed: 'fast' }, S), null);
  assert.equal(R.queueNote(['speed']), 'Waits for the helpers to finish (you changed the speed). Send now stops them.');
});

test('the picker: Persistent has its infinity sign, and a long model list folds to four plus the picked one', () => {
  assert.equal(P.levelText('persistent', 'Persistent'), '\u221e Persistent'); assert.equal(P.levelText('high', 'High'), 'High');
  assert.deepEqual(P.pillText({ model: 'GPT-9 Astra', effort: 'Persistent', level: 'persistent' }), { model: 'GPT-9 Astra', effort: '\u221e Persistent' });
  assert.equal(P.pillLabel({ account: 'a@x.com', model: 'GPT-9', effort: 'High', speed: 'Fast' }), 'Who answers: a@x.com, GPT-9, High, Fast. Open the choices.');
  const rows = (k, on) => Array.from({ length: k }, (_, i) => ({ value: 'm' + i, on: i === on }));
  const ids = (s) => [values(s.shown), values(s.rest)];
  assert.deepEqual(ids(P.splitModels(rows(5, 0))), [['m0', 'm1', 'm2', 'm3', 'm4'], []]);
  assert.deepEqual(ids(P.splitModels(rows(7, 1))), [['m0', 'm1', 'm2', 'm3'], ['m4', 'm5', 'm6']]);
  assert.deepEqual(ids(P.splitModels(rows(7, 5))), [['m0', 'm1', 'm2', 'm3', 'm5'], ['m4', 'm6']]);
});
