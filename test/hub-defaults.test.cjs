// Max by default, and each Claude login's models from Claude Code itself, through a real hub (Dec 22, 2026; Tasmeer: "update
// asap and make it default on max"). Claude Code never keeps "max" as a default (its docs: "Claude Code applies max to the
// current session only"), so the app does. Each case runs the hub in a child Node with a made-up home, the fake Claude, and
// stand-in `claude` / `codex` first on PATH: nothing here reaches a real CLI, a real account or the network.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src');
const FIX = path.join(__dirname, 'fixtures');

function inChild(body, { prefs = {}, env: extra = {} } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-hubdef-'));
  const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data'); const shims = path.join(tmp, 'bin'); const argvFile = path.join(tmp, 'argv.jsonl');
  fs.cpSync(path.join(FIX, 'home'), home, { recursive: true }); fs.mkdirSync(shims); fs.mkdirSync(data); fs.mkdirSync(path.join(home, '.codex'), { recursive: true });
  for (const c of ['claude', 'codex']) { fs.writeFileSync(path.join(shims, c + '.cmd'), '@exit /b 97\r\n'); fs.writeFileSync(path.join(shims, c), '#!/bin/sh\nexit 97\n', { mode: 0o755 }); }
  fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}'); fs.writeFileSync(path.join(home, '.codex', 'auth.json'), '{}');
  fs.writeFileSync(path.join(home, '.claude', 'settings.json'), JSON.stringify({ model: 'opus', effortLevel: 'xhigh' })); // the login's own setting, as on his computer
  fs.writeFileSync(path.join(home, '.codex', 'config.toml'), 'model = "gpt-6-sol"\nmodel_reasoning_effort = "xhigh"\n');
  fs.writeFileSync(path.join(home, '.codex', 'models_cache.json'), JSON.stringify({ models: [ // made up, shaped like Codex's own (Dec 31, 2026)
    { slug: 'gpt-6-sol', visibility: 'list', priority: 1, supported_reasoning_levels: [{ effort: 'low' }, { effort: 'xhigh' }] },
    { slug: 'gpt-9-astra', visibility: 'list', priority: 2, service_tiers: [{ id: 'priority', name: 'Fast', description: '2x speed, increased usage' }], supported_reasoning_levels: [{ effort: 'low' }] },
    { slug: 'gpt-9-luna', visibility: 'list', priority: 3, supported_reasoning_levels: [{ effort: 'low' }] }] }));
  fs.writeFileSync(path.join(data, 'prefs.json'), JSON.stringify({ unreadFix1: true, bypassDefaulted: true, ...prefs }));
  const script = `
    const fs = require('fs'); const path = require('path');
    const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))});
    const rec = [];
    const host = { emit: (ch, d) => rec.push([ch, d === undefined ? null : JSON.parse(JSON.stringify(d))]), menu() {}, message: async () => ({ response: 0 }), saveText: async () => {}, pickFolder: async () => null,
      openExternal() {}, openPath() {}, reveal() {}, notify() {}, attention() {}, setTheme() {}, isLooking: () => true, signIn() {}, restart() {}, clipboard: null, caps: { files: false } };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (f, ms = 15000, what = 'it') => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await wait(25); } };
    const ev = (ch) => rec.filter(([c]) => c === ch).map(([, d]) => d);
    const ARGV = ${JSON.stringify(argvFile)}; const DATA = ${JSON.stringify(data)};
    const argvs = () => { try { return fs.readFileSync(ARGV, 'utf8').trim().split('\\n').filter(Boolean).map((l) => JSON.parse(l)).filter((l) => l.argv); } catch { return []; } }; // the runs (a GPT turn logs its other calls too)
    const effortOf = (x) => { const i = x.argv.indexOf('--effort'); return i < 0 ? '' : x.argv[i + 1]; };
    const acct = (id) => ((ev('accounts').pop() || {}).accounts || []).find((a) => a.id === id);
    const say = async (text, patch) => { const n = argvs().length; if (patch) await hub.handlers['set-prefs'](null, 'new', patch); await hub.handlers.send(null, 'new', text); await until(() => argvs().length > n, 15000, 'a run'); return effortOf(argvs().pop()); };
    const hub = createAppHub({ root: DATA, host, opts: { where: 'desktop', browsers: false } });
    hub.start();
    (async () => { await hub.handlers.init(); await wait(300); ${body} })().then((v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v)); setTimeout(() => process.exit(0), 200); },
      (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'), PATH: shims + path.delimiter + process.env.PATH,
    TM_CLAUDE_EXE: `node "${path.join(FIX, 'fake-claude.cjs')}"`, TM_CODEX_EXE: `node "${path.join(FIX, 'fake-codex.cjs')}"`, TM_FAKE_ARGV_FILE: argvFile, TM_BG_GRACE_MS: '300', ...extra };
  for (const k of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC)/.test(k)) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE; delete env.CODEX_HOME;
  try {
    const out = JSON.parse(execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 60000 }));
    if (out && out.threw) throw new Error(out.threw);
    return out;
  } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* a fake still closing */ } }
}

test('a new Claude chat runs on Max unless you pick something else, whatever the login\'s own setting says', () => {
  const got = inChild(`
    const plain = await say('hello'); const shown = acct('main-claude').models.efforts.default;
    const picked = await say('hello again', { effort: 'high' }); const back = await say('and again', { effort: '' });
    return { plain, shown, picked, back, codex: acct('main-codex').models.efforts.default };`);
  assert.equal(got.plain, 'max'); assert.equal(got.shown, 'max', 'the picker shows what a chat with no pick runs on');
  assert.equal(got.picked, 'high', 'a pick wins'); assert.equal(got.back, 'max');
  assert.equal(got.codex, 'xhigh', 'Codex keeps its own default (config.toml)');
});

test('"Make High the default" changes it for chats with no pick, is kept, and Codex is not touched', () => {
  const got = inChild(`
    await hub.handlers.organise(null, { kind: 'default-effort', engine: 'claude', effort: 'high' });
    const run = await say('hello'); const shown = acct('main-claude').models.efforts.default; await wait(500);
    const kept = JSON.parse(fs.readFileSync(path.join(DATA, 'prefs.json'), 'utf8')).defaultEffort;
    await hub.handlers.organise(null, { kind: 'default-effort', engine: 'claude', effort: 'high; rm' }); const odd = acct('main-claude').models.efforts.default;
    await hub.handlers.organise(null, { kind: 'default-effort', engine: 'nobody', effort: 'low' });
    return { run, shown, kept, odd, codex: acct('main-codex').models.efforts.default };`);
  assert.equal(got.run, 'high'); assert.equal(got.shown, 'high'); assert.deepEqual(got.kept, { claude: 'high' });
  assert.match(got.odd, /^[a-z]*$/, 'it goes on a command line: letters only'); assert.equal(got.codex, 'xhigh');
});

test('the picker lists what Claude Code offers this login, new models included, and the default says its real name', () => {
  const got = inChild(`
    const before = ev('accounts')[0].accounts.find((a) => a.id === 'main-claude').models; // the first list the window got
    await until(() => acct('main-claude').models.options.some((o) => o.label === 'Opus 5.6'), 15000, 'the list');
    const m = acct('main-claude').models; const file = fs.readFileSync(path.join(DATA, 'claude-models.json'), 'utf8');
    return { before: before.options.some((o) => o.label === 'Opus 5.6'), label: m.defaultLabel, def: m.default, rows: m.options.map((o) => [o.value, o.label, !!o.old]), leaks: /example\\.com/.test(file) };`,
  { env: { TM_MODELS_EXE: `node "${path.join(FIX, 'fake-claude-models.cjs')}"`, TM_MODELS_FIRST_MS: '200' } });
  assert.equal(got.before, false, 'nobody had used it yet');
  assert.equal(got.label, 'Opus 5.6'); assert.equal(got.def, 'opus');
  assert.deepEqual(got.rows.slice(0, 3), [['opus', 'Opus 5.6', false], ['claude-opus-5-5', 'Opus 5.5', false], ['sonnet', 'Sonnet 5.6', false]]);
  assert.ok(got.rows.some((r) => r[0] === 'claude-sonnet-4-6' && r[2]), 'the older ones stay, marked'); assert.equal(got.leaks, false);
});

test('an account whose first list came short says its versions at once, and gets the full list by itself', () => {
  const asked = path.join(os.tmpdir(), 'tm-asked-' + process.pid + '.txt'); fs.rmSync(asked, { force: true });
  try {
    const got = inChild(`
      await until(() => acct('main-claude').models.options.some((o) => o.value === 'sonnet'), 15000, 'the short list'); const first = acct('main-claude').models;
      await until(() => acct('main-claude').models.options.some((o) => o.label === 'Sonnet 4.6'), 15000, 'the full list'); const then = acct('main-claude').models;
      return { first: first.options.filter((o) => !o.old).map((o) => o.label), firstDefault: first.defaultLabel, then: then.options.map((o) => o.label), thenDefault: then.defaultLabel };`,
    { env: { TM_MODELS_EXE: `node "${path.join(FIX, 'fake-claude-models.cjs')}"`, TM_MODELS_FIRST_MS: '200', TM_MODELS_AGAIN_MS: '1500', TM_FAKE_MODELS: 'short-first', TM_FAKE_MODELS_ASKED: asked } });
    assert.deepEqual(got.first, ['Opus 5.6', 'Sonnet 5.6']); assert.equal(got.firstDefault, 'Opus 5.6');
    assert.ok(got.then.includes('Opus 5.5') && got.then.includes('Sonnet 4.6'), 'the full list came with no restart'); assert.equal(got.thenDefault, 'Opus 5.6');
  } finally { fs.rmSync(asked, { force: true }); }
});

test('a Claude Code that gives no list leaves the picker as it was', () => {
  const got = inChild(`await wait(2500); const m = acct('main-claude').models; return { n: m.options.length, file: fs.existsSync(path.join(DATA, 'claude-models.json')), eff: m.efforts.default };`,
    { env: { TM_MODELS_EXE: `node "${path.join(FIX, 'fake-claude-models.cjs')}"`, TM_FAKE_MODELS: 'none', TM_MODELS_FIRST_MS: '200' } });
  assert.ok(got.n >= 1); assert.equal(got.file, false); assert.equal(got.eff, 'max');
});

test('Claude\'s fast mode is paid from credits: it stays with the chat it was picked for, the next new chat is at the normal speed again', () => {
  const got = inChild(`
    const kept = () => JSON.parse(fs.readFileSync(path.join(DATA, 'prefs.json'), 'utf8')); await say('hello', { accountId: 'main-claude', speed: 'fast' }); await wait(700); const p = kept(); return { draft: p.draft.speed, chats: Object.values(p.chat).map((c) => c.speed || '') };`);
  assert.equal(got.draft, ''); assert.ok(got.chats.includes('fast'), JSON.stringify(got));
});
test('a picked speed is kept with the chat like the effort, reaches a model that has it, and goes with the account\'s model lists', () => {
  const got = inChild(`
    const pk = acct('main-codex').id; const kept = () => JSON.parse(fs.readFileSync(path.join(DATA, 'prefs.json'), 'utf8')).draft;
    const tier = async () => { const x = argvs().filter((l) => l.method === 'turn/start').pop(); return [x.params.serviceTier || 'normal', ...x.argv.filter((s) => /service_tier/.test(s))]; }; // (a GPT turn goes through Codex's app server since Dec 31, 2026)
    await say('hello', { accountId: pk, model: 'gpt-9-astra', speed: 'priority' }); const fast = await tier(); await wait(400); const draft = kept().speed;
    await say('hello', { model: 'gpt-9-luna' }); const slow = await tier();
    await hub.handlers['set-prefs'](null, 'new', { speed: 'pri"ority & x' }); await wait(400); const odd = kept().speed;
    await hub.handlers['set-prefs'](null, 'new', { speed: 'priority' }); await hub.handlers['set-prefs'](null, 'new', { accountId: 'main-claude' }); await wait(400);
    return { fast, slow, draft, odd, other: kept().speed, rows: acct(pk).models.speeds };`);
  assert.equal(got.fast[0], 'priority'); assert.equal(got.draft, 'priority');
  assert.deepEqual(got.slow, ['normal'], 'a model without that speed runs at the normal one');
  assert.match(got.odd, /^[\w-]*$/, 'it goes on a command line'); assert.equal(got.other, '', 'another engine: cleared');
  assert.deepEqual(got.rows, [], 'the account\'s own are its default model\'s: none here');
});
