// Key accounts in the engine (Dec 5, 2026; Tasmeer: "peopel can bring there own keys too," "of any model they want").
// The fake CLIs write how they were started (arguments, and the variables a key account sets) to TM_FAKE_ARGV_FILE.
// The same settings were run with the real Claude Code 2.1.331 and Codex 0.155 against a local stand-in service on
// Dec 5 (see test/byok-live.test.cjs): both sent the key as a bearer token and the picked model.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.TM_CLAUDE_EXE = `node "${path.resolve(__dirname, 'fixtures', 'fake-claude.cjs')}"`;
process.env.TM_CODEX_EXE = `node "${path.resolve(__dirname, 'fixtures', 'fake-codex.cjs')}"`;
process.env.TM_BG_GRACE_MS = '200';
const KEY = 'sk-test-0123456789abcdef'; // made up
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-engbyok-'));
// A home of its own, set before the engine loads: an extra account links the home's ~/.claude and ~/.codex folders into
// its own folder (shared history), and those must never be the real ones in a test.
const home = path.join(tmp, 'home'); fs.mkdirSync(path.join(home, '.claude'), { recursive: true }); fs.mkdirSync(path.join(home, '.codex'), { recursive: true });
process.env.HOME = home; process.env.USERPROFILE = home;
const engine = require('../src/engine.js');
const byok = require('../src/byok.js');
assert.equal(require('node:os').homedir(), home, 'the engine sees the test home');
// A guard: a plain `claude` or `codex` found on PATH from here is a stand-in that ends at once (exit 97), so nothing in
// these tests can ever reach the real CLIs and the person's real accounts.
const shims = path.join(tmp, 'bin'); fs.mkdirSync(shims);
for (const c of ['claude', 'codex']) { fs.writeFileSync(path.join(shims, c + '.cmd'), '@exit /b 97\r\n'); fs.writeFileSync(path.join(shims, c), '#!/bin/sh\nexit 97\n', { mode: 0o755 }); }
process.env.PATH = shims + path.delimiter + process.env.PATH;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 8000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out: ' + f); await sleep(20); } };
let n = 0;
function account(b, { withKey = true } = {}) {
  const acct = { id: 'key-' + (++n), engine: b.engine, name: '', byok: b };
  if (withKey) byok.saveKey(engine.accountDir(tmp, acct), KEY);
  return acct;
}
async function runOnce(acct, chat = {}) {
  const argvFile = path.join(tmp, 'argv-' + (++n) + '.jsonl'); process.env.TM_FAKE_ARGV_FILE = argvFile;
  const events = [];
  const h = engine.run(tmp, { acct, chat: { cwd: tmp, mode: 'edit', ephemeral: true, bridge: { file: path.join(tmp, 'mcp.json') }, ...chat }, prompt: 'hi there' }, (e) => events.push(e));
  await until(() => events.some((e) => e.kind === 'done'));
  try { h.stop(); } catch { /* done */ }
  const seen = fs.readFileSync(argvFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l))[0];
  return { events, seen, done: events.find((e) => e.kind === 'done') };
}
// cleanup: every link an account folder holds is removed first (never followed), then the folder
function unlinkAll(d, depth = 0) { let names = []; try { names = fs.readdirSync(d); } catch { return; }
  for (const n of names) { const p = path.join(d, n); let st; try { st = fs.lstatSync(p); } catch { continue; }
    if (st.isSymbolicLink()) { try { fs.rmdirSync(p); } catch { try { fs.unlinkSync(p); } catch { /* gone */ } } } else if (st.isDirectory() && depth < 6) unlinkAll(p, depth + 1); } }
test.after(async () => { await sleep(300); unlinkAll(path.join(tmp, 'accounts')); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* busy */ } });

const OR_CLAUDE = { provider: 'openrouter', engine: 'claude', baseUrl: 'https://openrouter.ai/api', model: 'google/gemini-3-pro' };
const OR_CODEX = { provider: 'openrouter', engine: 'codex', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-5' };

test('Claude Code through OpenRouter: the service, the key as a token and the picked model in its environment; the key never on its command line', async () => {
  const acct = account(OR_CLAUDE);
  const { seen, done, events } = await runOnce(acct);
  assert.ok(!done.error, done.error);
  assert.ok(events.some((e) => e.kind === 'text' && /ANSWER hi there/.test(e.text)));
  assert.equal(seen.env.ANTHROPIC_BASE_URL, 'https://openrouter.ai/api');
  assert.equal(seen.env.ANTHROPIC_AUTH_TOKEN, KEY);
  assert.equal(seen.env.ANTHROPIC_API_KEY, '');
  assert.equal(seen.env.ANTHROPIC_DEFAULT_HAIKU_MODEL, 'google/gemini-3-pro');
  assert.equal(seen.env.CLAUDE_CONFIG_DIR, engine.accountDir(tmp, acct));
  assert.equal(seen.argv[seen.argv.indexOf('--model') + 1], 'google/gemini-3-pro');
  assert.ok(!seen.argv.join(' ').includes(KEY), 'not on the command line');
  assert.ok(!seen.argv.includes('--effort'), 'no effort level for a model that is not Claude');
});

test('Claude Code with an Anthropic key: the key only; the picked Claude model unless the chat picked another', async () => {
  const acct = account({ provider: 'anthropic', engine: 'claude', baseUrl: 'https://api.anthropic.com', model: 'claude-sonnet-5-5' });
  const a = await runOnce(acct);
  assert.equal(a.seen.env.ANTHROPIC_API_KEY, KEY);
  assert.equal(a.seen.env.ANTHROPIC_BASE_URL, undefined);
  assert.equal(a.seen.argv[a.seen.argv.indexOf('--model') + 1], 'claude-sonnet-5-5');
  const b = await runOnce(acct, { model: 'claude-opus-5-5' });
  assert.equal(b.seen.argv[b.seen.argv.indexOf('--model') + 1], 'claude-opus-5-5');
});

test('what launched the app never mixes into a key account (an inherited ANTHROPIC_* is dropped first)', async () => {
  const keep = process.env.ANTHROPIC_BASE_URL; process.env.ANTHROPIC_BASE_URL = 'https://elsewhere.example';
  try {
    const { seen } = await runOnce(account(OR_CLAUDE));
    assert.equal(seen.env.ANTHROPIC_BASE_URL, 'https://openrouter.ai/api');
    const plain = await runOnce(account({ provider: 'anthropic', engine: 'claude', baseUrl: 'https://api.anthropic.com', model: 'claude-sonnet-5-5' }));
    assert.equal(plain.seen.env.ANTHROPIC_BASE_URL, undefined);
  } finally { if (keep === undefined) delete process.env.ANTHROPIC_BASE_URL; else process.env.ANTHROPIC_BASE_URL = keep; }
});

test('Codex through OpenRouter: codex exec with the provider settings and the model; the key only in TM_BYOK_KEY', async () => {
  const acct = account(OR_CODEX);
  const { seen, done, events } = await runOnce(acct);
  assert.ok(!done.error, done.error);
  assert.ok(events.some((e) => e.kind === 'text' && /ANSWER hi there/.test(e.text)));
  assert.equal(seen.argv[0], 'exec');
  assert.equal(seen.argv[seen.argv.indexOf('-m') + 1], 'openai/gpt-5');
  for (const s of byok.codexConfig(OR_CODEX)) assert.ok(seen.argv.includes(s.replace(/"/g, '')) || seen.argv.includes(s), 'has ' + s);
  assert.equal(seen.env.TM_BYOK_KEY, KEY);
  assert.equal(seen.env.CODEX_HOME, engine.accountDir(tmp, acct));
  assert.ok(!seen.argv.join(' ').includes(KEY), 'not on the command line');
  assert.ok(!seen.argv.some((x) => /model_reasoning_effort/.test(x)), 'no effort level for a model that is not OpenAI\'s');
});

test('a key account is signed in once its key is saved; a service on this computer needs none', () => {
  const a = account(OR_CLAUDE, { withKey: false });
  assert.equal(engine.isSignedIn(tmp, a), false);
  byok.saveKey(engine.accountDir(tmp, a), KEY);
  assert.equal(engine.isSignedIn(tmp, a), true);
  assert.equal(engine.isSignedIn(tmp, account({ provider: 'openai-compatible', engine: 'codex', baseUrl: 'http://localhost:11434/v1', model: 'llama3.3' }, { withKey: false })), true);
});

test('its model list: the picked model first, then the ones the provider listed; no effort levels for other makers\' models', () => {
  const a = account({ ...OR_CLAUDE, models: ['openai/gpt-5', 'google/gemini-3-pro', 'x-ai/grok-4'] });
  const m = engine.accountModels(tmp, a);
  assert.equal(m.default, 'google/gemini-3-pro');
  assert.deepEqual(m.options.map((o) => o.value), ['google/gemini-3-pro', 'openai/gpt-5', 'x-ai/grok-4']);
  assert.deepEqual(m.efforts.options, []);
  const anth = engine.accountModels(tmp, account({ provider: 'anthropic', engine: 'claude', baseUrl: 'https://api.anthropic.com', model: 'claude-sonnet-5-5' }));
  assert.ok(anth.efforts.options.length > 0, 'Claude models keep their effort levels');
});

test('no plan-limit check for a key account: each would be a paid call to the person\'s provider', async () => {
  const argvFile = path.join(tmp, 'argv-probe.jsonl'); process.env.TM_FAKE_ARGV_FILE = argvFile;
  assert.equal(await engine.probeUsage(tmp, account(OR_CLAUDE)), null);
  assert.equal(await engine.codexLimits(tmp, account(OR_CODEX)), null);
  await sleep(200);
  assert.equal(fs.existsSync(argvFile), false, 'no CLI was started');
});

test('a key account has no sign-in email; it reads as its provider and model', () => {
  assert.equal(engine.accountEmail(tmp, account(OR_CLAUDE)), '');
});

// ---------- review fixes (Dec 5, 2026) ----------
test('a model that is not a plain name never reaches the command line, for any account (the default is used instead)', async () => {
  const acct = account(OR_CLAUDE);
  const a = await runOnce(acct, { model: 'x & calc' });
  assert.equal(a.seen.argv[a.seen.argv.indexOf('--model') + 1], 'google/gemini-3-pro');
  assert.ok(!a.seen.argv.join(' ').includes('calc'));
  const b = await runOnce(account(OR_CODEX), { model: '--dangerously-bypass-approvals-and-sandbox' });
  assert.equal(b.seen.argv[b.seen.argv.indexOf('-m') + 1], 'openai/gpt-5');
});

// Claude Code puts settings.json's "env" above the environment it is started with (tested Dec 5, 2026, Claude Code 2.1.331:
// a request meant for service A went to the B named in settings.json). The main login's settings.json was shared into
// every extra account, so a service, model or key helper set there would have taken over a key account.
test('a Claude key account gets the main settings without what picks the service, key or model; the main file is untouched', async () => {
  const mainFile = path.join(home, '.claude', 'settings.json');
  const main = { model: 'opus', apiKeyHelper: 'print-my-key', hooks: { Stop: [] }, permissions: { allow: ['Read'] }, env: { ANTHROPIC_BASE_URL: 'https://elsewhere.example', ANTHROPIC_MODEL: 'x', CLAUDE_CODE_USE_BEDROCK: '1', MY_VAR: 'kept' } };
  fs.writeFileSync(mainFile, JSON.stringify(main));
  try {
    const acct = account(OR_CLAUDE);
    await runOnce(acct);
    const f = path.join(engine.accountDir(tmp, acct), 'settings.json');
    const s = JSON.parse(fs.readFileSync(f, 'utf8'));
    assert.deepEqual(s, { hooks: { Stop: [] }, permissions: { allow: ['Read'] }, env: { MY_VAR: 'kept' } });
    assert.notEqual(fs.statSync(f).ino, fs.statSync(mainFile).ino, 'its own file, not a link to the main one');
    assert.deepEqual(JSON.parse(fs.readFileSync(mainFile, 'utf8')), main, 'the main settings are untouched');
  } finally { fs.unlinkSync(mainFile); }
});

test('a Codex key account does not retry another model when its service refuses one (each try would be paid)', async () => {
  process.env.FAKE_CODEX_EXEC_REFUSE = '1';
  try {
    const acct = account(OR_CODEX);
    const argvFile = path.join(tmp, 'argv-refuse.jsonl'); process.env.TM_FAKE_ARGV_FILE = argvFile;
    const events = [];
    engine.run(tmp, { acct, chat: { cwd: tmp, mode: 'edit', ephemeral: true }, prompt: 'hi' }, (e) => events.push(e));
    await until(() => events.some((e) => e.kind === 'done'));
    await sleep(400);
    assert.equal(fs.readFileSync(argvFile, 'utf8').trim().split('\n').length, 1, 'one try');
    assert.match(String(events.find((e) => e.kind === 'done').error), /model/i);
  } finally { delete process.env.FAKE_CODEX_EXEC_REFUSE; }
});
