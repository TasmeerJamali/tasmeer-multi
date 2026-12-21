// Gemini model names (Dec 2, 2026, Tasmeer: "the model names are not like correct"). The picker offered made-up
// tiers ("Gemini Pro (newest your plan allows)") and raw ids picked out of old chat files ("Gemini 4 Hydrogen
// Tiered High", "Gemini 3.8 Flash"), and several of those ids are not models Antigravity offers now: its agentapi
// then runs the chat on the flash tier instead, without a word. The list now comes from Antigravity itself
// (GetUserStatus: cascadeModelConfigData), with its names, its order and the exact model ids agentapi takes.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const agy = require('../src/agy.js');
const engine = require('../src/engine.js');

// The shape GetUserStatus returned on Dec 2, 2026 (Antigravity 2.35, Pro plan), cut to a few models.
const cfg = (code, id, label, desc) => ({ label, modelOrAlias: { model: code }, modelId: id, supportsImages: true, quotaInfo: { remainingFraction: 1 }, ...(desc ? { tagTitle: 'New', tagDescription: desc } : {}) });
const STATUS = {
  email: 'someone@example.com',
  cascadeModelConfigData: {
    clientModelConfigs: [
      cfg('MODEL_PLACEHOLDER_M427', 'gemini-4-carbon-high', 'Gemini 4 Carbon (High)', 'For your hardest, long-horizon tasks'),
      cfg('MODEL_PLACEHOLDER_M532', 'gemini-4-neon-high', 'Gemini 4 Neon (High)', 'For most deep reasoning and complex problems'),
      cfg('MODEL_PLACEHOLDER_M402', 'claude-opus-5-5-high', 'Claude Opus 5.5 (High)'),
      cfg('MODEL_PLACEHOLDER_M525', 'gemini-4-hydrogen-high', 'Gemini 4 Hydrogen (High)', 'For speed and efficiency in execution tasks'),
    ],
    clientModelSorts: [{ name: 'Recommended', groups: [{ modelLabels: ['Gemini 4 Neon (High)', 'Gemini 4 Carbon (High)', 'Gemini 4 Hydrogen (High)', 'Claude Opus 5.5 (High)'] }] }],
    defaultOverrideModelConfig: { modelOrAlias: { model: 'MODEL_PLACEHOLDER_M532' } },
  },
};

test("Antigravity's own list: its names, its order, and the exact ids its agentapi takes", () => {
  const c = agy.modelsFromStatus(STATUS);
  assert.deepEqual(c.list.map((m) => [m.value, m.label]), [
    ['gemini-4-neon-high', 'Gemini 4 Neon (High)'],
    ['gemini-4-carbon-high', 'Gemini 4 Carbon (High)'],
    ['gemini-4-hydrogen-high', 'Gemini 4 Hydrogen (High)'],
    ['claude-opus-5-5-high', 'Claude Opus 5.5 (High)'],
  ]);
  assert.equal(c.list[1].desc, 'For your hardest, long-horizon tasks');
  assert.deepEqual(c.def, { value: 'gemini-4-neon-high', label: 'Gemini 4 Neon (High)' });
  assert.equal(c.codes.MODEL_PLACEHOLDER_M427, 'Gemini 4 Carbon (High)');
  assert.ok(!JSON.stringify(c).includes('someone@example.com'), 'nothing personal is kept');
});

test('the picker offers exactly that list, and the default is named', () => {
  agy.loadCatalog(agy.modelsFromStatus(STATUS));
  const info = engine.accountModels('', { engine: 'antigravity', id: 'g' });
  assert.deepEqual(info.options.map((o) => o.label), ['Gemini 4 Neon (High)', 'Gemini 4 Carbon (High)', 'Gemini 4 Hydrogen (High)', 'Claude Opus 5.5 (High)']);
  assert.ok(!info.options.some((o) => /newest|tiered|^(pro|flash|flash_lite)$/i.test(o.label + ' ' + o.value)), 'no made-up tiers or raw ids from chat files');
  assert.equal(info.default, 'gemini-4-neon-high');
  assert.equal(info.defaultLabel, 'Gemini 4 Neon (High)');
});

test('the last Gemini reply is named by the model that wrote it', () => {
  agy.loadCatalog(agy.modelsFromStatus(STATUS));
  const items = [{ role: 'user', text: 'hi' }, { role: 'assistant', text: 'one' }, { role: 'tool', name: 'x' }, { role: 'assistant', text: 'two' }, { role: 'note', text: 'n' }];
  const out = agy.nameLastReply(items, 'MODEL_PLACEHOLDER_M427');
  assert.equal(out[3].model, 'Gemini 4 Carbon (High)');
  assert.equal(out[1].model, undefined);
  assert.equal(agy.nameLastReply([{ role: 'assistant', text: 'x' }], 'MODEL_PLACEHOLDER_M9999')[0].model, undefined, 'a model Antigravity no longer lists: no name rather than a wrong one');
});

test('the list is kept on disk, so the picker is right while Antigravity is closed', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-agy-models-'));
  agy.init({ dataDir: dir });
  agy.loadCatalog(agy.modelsFromStatus(STATUS), { save: true });
  agy.loadCatalog({ list: [], def: null, codes: {} }); // forget it in memory
  agy.init({ dataDir: dir }); // a new start reads it back
  assert.equal(agy.models()[0].label, 'Gemini 4 Neon (High)');
  assert.ok(!fs.readFileSync(path.join(dir, 'antigravity-models.json'), 'utf8').includes('example.com'));
});

test('reading the list in the background never opens the Antigravity window', async () => {
  const calls = [];
  const d = {
    find: async () => null, exists: () => true, version: async () => '2.35.0',
    spawn: () => { calls.push('spawn'); return { pid: 4242, unref() {} }; },
    ownKey: () => ({ csrf: 'k', ports: [1002] }), healthz: async () => true, signedIn: async () => false,
    kill: () => calls.push('kill'), saveOwn: () => {}, clearOwn: () => {}, sleep: async () => {},
    openApp: () => calls.push('openApp'),
  };
  const s = await agy.ensureService(null, d, { noApp: true });
  assert.equal(s, null);
  assert.ok(!calls.includes('openApp'));
  assert.ok(calls.includes('kill'), 'the hidden service without a login is stopped');
});

test('a list older than 6 hours is read again even while Antigravity is closed; a fresh one is left alone', async () => { // Dec 22, 2026: his was 20 days old
  const list = [{ value: 'gemini-4-neon-high', label: 'Gemini 4 Neon (High)', desc: '', code: '' }]; const H = 3600e3;
  const ask = async (at, open) => { agy.loadCatalog({ at, list, def: null, codes: {} }); const did = []; await agy.refreshModels({ find: async () => (open ? { port: 1 } : null), ensure: async () => { did.push('started'); return { port: 2 }; }, read: async (s) => { did.push('read ' + s.port); return true; } }); return did; };
  assert.deepEqual(await ask(Date.now() - 20 * 24 * H, false), ['started', 'read 2']);
  assert.deepEqual(await ask(Date.now() - 1 * H, false), [], 'fresh: nothing is started');
  assert.deepEqual(await ask(Date.now() - 1 * H, true), ['read 1'], 'Antigravity runs: its list is read, nothing is started');
  agy.loadCatalog({ at: Date.now() - 20 * 24 * H, list, def: null, codes: {} });
  await agy.refreshModels({ find: async () => null, ensure: async () => { throw new Error('no login'); }, read: async () => { throw new Error('not reached'); } }); assert.equal(agy.models().length, 1, 'no service: the old list stays');
});
