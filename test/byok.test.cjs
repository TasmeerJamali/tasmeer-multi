// Bring your own key, any model (Dec 5, 2026). Tasmeer: "can you work end to end on BYOK too, peopel can bring there
// own keys too," then "of any model they want". src/byok.js: the providers, what is checked, where the key is kept, and
// what each CLI is given. Facts it rests on are in docs/superpowers/specs/2026-12-05-byok.md (OpenRouter's own guides
// for Claude Code and Codex; Codex 0.155 speaks only the Responses API to a custom provider).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const byok = require('../src/byok.js');

const KEY = 'sk-test-0123456789abcdef'; // made up
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-byok-'));
test.after(() => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* busy */ } });

test('the providers: Anthropic, OpenAI, OpenRouter (through Claude Code or Codex), and any compatible service', () => {
  const l = byok.providers();
  assert.deepEqual(l.map((p) => p.id), ['openrouter', 'anthropic', 'openai', 'anthropic-compatible', 'openai-compatible']);
  const or = l.find((p) => p.id === 'openrouter');
  assert.deepEqual(or.engines, ['claude', 'codex']);
  assert.match(or.label, /any model/i);
  assert.deepEqual(l.find((p) => p.id === 'anthropic').engines, ['claude']);
  assert.deepEqual(l.find((p) => p.id === 'openai').engines, ['codex']);
  assert.equal(l.find((p) => p.id === 'anthropic-compatible').custom, true);
  assert.equal(l.find((p) => p.id === 'openai-compatible').keyOptional, true);
});

test('a provider with a fixed address gets it, for the agent that runs it', () => {
  assert.deepEqual(byok.normalize({ provider: 'anthropic', model: 'claude-sonnet-5-5' }).ok, { provider: 'anthropic', engine: 'claude', baseUrl: 'https://api.anthropic.com', model: 'claude-sonnet-5-5', name: '' });
  assert.equal(byok.normalize({ provider: 'openai', model: 'gpt-6.2-sol' }).ok.baseUrl, 'https://api.openai.com/v1');
  assert.equal(byok.normalize({ provider: 'openrouter', engine: 'claude', model: 'openai/gpt-5' }).ok.baseUrl, 'https://openrouter.ai/api');
  assert.equal(byok.normalize({ provider: 'openrouter', engine: 'codex', model: 'openai/gpt-5' }).ok.baseUrl, 'https://openrouter.ai/api/v1');
  assert.equal(byok.normalize({ provider: 'openrouter', model: 'openai/gpt-5' }).ok.engine, 'claude', 'its first agent by default');
  assert.match(byok.normalize({ provider: 'anthropic', engine: 'codex', model: 'm' }).error, /Claude Code/);
  assert.match(byok.normalize({ provider: 'nope', model: 'm' }).error, /provider/i);
});

test('a compatible service needs its address: https, or http only on this computer; nothing a shell or TOML could misread', () => {
  const n = (baseUrl) => byok.normalize({ provider: 'anthropic-compatible', baseUrl, model: 'deepseek-chat' });
  assert.equal(n('https://api.deepseek.com/anthropic').ok.baseUrl, 'https://api.deepseek.com/anthropic');
  assert.equal(n('https://api.deepseek.com/anthropic/').ok.baseUrl, 'https://api.deepseek.com/anthropic', 'no trailing slash');
  assert.equal(byok.normalize({ provider: 'openai-compatible', baseUrl: 'http://localhost:11434/v1', model: 'llama3.3' }).ok.baseUrl, 'http://localhost:11434/v1');
  assert.equal(byok.normalize({ provider: 'openai-compatible', baseUrl: 'http://127.0.0.1:8080/v1', model: 'x' }).ok.engine, 'codex');
  for (const bad of ['', 'api.deepseek.com', 'http://api.example.com/v1', 'https://a.example/v1?x=1', 'https://a.example/v 1', 'https://a.example/"v1', 'https://a.example/v1&calc', 'ftp://a.example', 'https://a.example/%41'])
    assert.ok(n(bad).error, 'refused: ' + JSON.stringify(bad));
});

test('a model name is required, and only plain characters: provider/model names pass, quotes and spaces do not', () => {
  const m = (model) => byok.normalize({ provider: 'openrouter', model });
  for (const ok of ['openai/gpt-5', 'meta-llama/llama-3.3-70b-instruct:free', 'claude-sonnet-5-5', 'qwen/qwen3-coder@latest', 'x-ai/grok-4.1+beta']) assert.equal(m(ok).ok.model, ok);
  for (const bad of ['', 'bad model', 'a"b', "a'b", 'a;b', 'a$b', 'x'.repeat(121)]) assert.ok(m(bad).error, 'refused: ' + bad);
});

test('the name is kept, trimmed and short', () => {
  assert.equal(byok.normalize({ provider: 'openrouter', model: 'openai/gpt-5', name: '  My GPT-5  ' }).ok.name, 'My GPT-5');
  assert.equal(byok.normalize({ provider: 'openrouter', model: 'openai/gpt-5', name: 'x'.repeat(80) }).ok.name.length, 40);
});

test('a key: one line of printable characters; required except for a compatible service on this computer', () => {
  assert.equal(byok.checkKey(KEY, { provider: 'openrouter' }), null);
  assert.match(byok.checkKey('', { provider: 'openrouter' }), /key/i);
  assert.match(byok.checkKey('sk-abc def', { provider: 'openrouter' }), /space|line/i);
  assert.match(byok.checkKey('sk-abc\ndef', { provider: 'openrouter' }), /space|line/i);
  assert.match(byok.checkKey('short', { provider: 'openrouter' }), /short/i);
  assert.equal(byok.checkKey('', { provider: 'openai-compatible', baseUrl: 'http://localhost:11434/v1' }), null);
  assert.match(byok.checkKey('', { provider: 'openai-compatible', baseUrl: 'https://api.x.ai/v1' }), /key/i);
});

test('the key is kept in the account\'s own folder, readable by its owner only, and read back trimmed', () => {
  const dir = path.join(tmp, 'acct1');
  byok.saveKey(dir, KEY + '\n');
  assert.equal(byok.readKey(dir), KEY);
  assert.equal(path.basename(byok.keyFile(dir)), 'byok-key');
  if (process.platform !== 'win32') assert.equal(fs.statSync(byok.keyFile(dir)).mode & 0o777, 0o600);
  assert.equal(byok.ready(dir, { provider: 'openrouter' }), true);
  assert.equal(byok.ready(path.join(tmp, 'none'), { provider: 'openrouter' }), false);
  assert.equal(byok.ready(path.join(tmp, 'none'), { provider: 'openai-compatible', baseUrl: 'http://localhost:11434/v1' }), true, 'no key needed on this computer');
  byok.saveKey(dir, '');
  assert.equal(fs.existsSync(byok.keyFile(dir)), false, 'an empty key removes the file');
});

test('Claude Code with an Anthropic key: the key, nothing else changed', () => {
  assert.deepEqual(byok.env({ provider: 'anthropic', engine: 'claude', baseUrl: 'https://api.anthropic.com', model: 'claude-sonnet-5-5' }, KEY), { ANTHROPIC_API_KEY: KEY });
});

test('Claude Code through OpenRouter or another service: its address, the key as a token, and the picked model everywhere', () => {
  const e = byok.env({ provider: 'openrouter', engine: 'claude', baseUrl: 'https://openrouter.ai/api', model: 'google/gemini-3-pro' }, KEY);
  assert.deepEqual(e, {
    ANTHROPIC_BASE_URL: 'https://openrouter.ai/api', ANTHROPIC_AUTH_TOKEN: KEY, ANTHROPIC_API_KEY: '',
    ANTHROPIC_MODEL: 'google/gemini-3-pro', ANTHROPIC_DEFAULT_OPUS_MODEL: 'google/gemini-3-pro', ANTHROPIC_DEFAULT_SONNET_MODEL: 'google/gemini-3-pro',
    ANTHROPIC_DEFAULT_HAIKU_MODEL: 'google/gemini-3-pro', CLAUDE_CODE_SUBAGENT_MODEL: 'google/gemini-3-pro',
  });
  assert.equal(byok.env({ provider: 'anthropic-compatible', engine: 'claude', baseUrl: 'https://api.deepseek.com/anthropic', model: 'deepseek-chat' }, KEY).ANTHROPIC_BASE_URL, 'https://api.deepseek.com/anthropic');
});

test('Codex: the key in its own variable (a stand-in when a local service needs none)', () => {
  assert.deepEqual(byok.env({ provider: 'openrouter', engine: 'codex', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-5' }, KEY), { TM_BYOK_KEY: KEY });
  assert.deepEqual(byok.env({ provider: 'openai-compatible', engine: 'codex', baseUrl: 'http://localhost:11434/v1', model: 'llama3.3' }, ''), { TM_BYOK_KEY: 'none' });
});

test('Codex gets the provider as -c settings on its command line: Responses API, no websockets, the key by variable name only', () => {
  const args = byok.codexConfig({ provider: 'openrouter', engine: 'codex', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-5' });
  assert.deepEqual(args, ['-c', 'model_provider="tm_byok"', '-c', 'model_providers.tm_byok.name="OpenRouter"', '-c', 'model_providers.tm_byok.base_url="https://openrouter.ai/api/v1"',
    '-c', 'model_providers.tm_byok.env_key="TM_BYOK_KEY"', '-c', 'model_providers.tm_byok.wire_api="responses"', '-c', 'model_providers.tm_byok.supports_websockets=false']);
  assert.ok(!args.join(' ').includes(KEY));
});

test('the model list request for each provider (the key in a header, never in the address)', () => {
  assert.deepEqual(byok.modelsRequest({ provider: 'anthropic', baseUrl: 'https://api.anthropic.com' }, KEY), { url: 'https://api.anthropic.com/v1/models?limit=1000', headers: { 'x-api-key': KEY, 'anthropic-version': '2023-06-01' } });
  assert.deepEqual(byok.modelsRequest({ provider: 'openai', baseUrl: 'https://api.openai.com/v1' }, KEY), { url: 'https://api.openai.com/v1/models', headers: { authorization: 'Bearer ' + KEY } });
  assert.deepEqual(byok.modelsRequest({ provider: 'openrouter', engine: 'claude', baseUrl: 'https://openrouter.ai/api' }, KEY), { url: 'https://openrouter.ai/api/v1/models', headers: { authorization: 'Bearer ' + KEY } });
  assert.deepEqual(byok.modelsRequest({ provider: 'anthropic-compatible', baseUrl: 'https://api.deepseek.com/anthropic' }, KEY), { url: 'https://api.deepseek.com/anthropic/v1/models', headers: { 'x-api-key': KEY, authorization: 'Bearer ' + KEY, 'anthropic-version': '2023-06-01' } });
  assert.deepEqual(byok.modelsRequest({ provider: 'openai-compatible', baseUrl: 'http://localhost:11434/v1' }, ''), { url: 'http://localhost:11434/v1/models', headers: {} });
});

test('model lists in the shapes services answer with', () => {
  assert.deepEqual(byok.parseModels({ data: [{ id: 'b' }, { id: 'a' }, { id: 'a' }] }), ['a', 'b']);
  assert.deepEqual(byok.parseModels({ models: [{ name: 'llama3.3' }] }), ['llama3.3']);
  assert.deepEqual(byok.parseModels({ data: [{ id: 'ok-1' }, { id: 'bad model' }, {}] }), ['ok-1'], 'names a run could not use are left out');
  assert.deepEqual(byok.parseModels('nope'), []);
});

test('how a key account reads in the window: its name, else the provider and model', () => {
  assert.equal(byok.labelOf({ provider: 'openrouter', model: 'google/gemini-3-pro' }, ''), 'OpenRouter, google/gemini-3-pro');
  assert.equal(byok.labelOf({ provider: 'openrouter', model: 'x' }, 'Mine'), 'Mine');
});

// Review, Dec 5: a model name reaches a shell command line (--model, -m), for every account, not only key accounts.
// One rule for all of them: plain characters, starting with a letter or digit (never a "-" a CLI would read as a flag),
// with Claude's "[1m]" kind of suffix allowed.
test('cleanModel: plain model names pass as they are; flags, shell characters and spaces become nothing', () => {
  for (const ok of ['google/gemini-3-pro', 'claude-opus-5-5[1m]', 'opus', 'gpt-6.2-sol', 'qwen/qwen3-coder@latest', 'llama3.3:70b']) assert.equal(byok.cleanModel(ok), ok);
  for (const bad of ['-c', '--dangerously-skip-permissions', 'x & calc', 'x; rm -rf ~', 'x|y', 'a b', '$(id)', '`id`', 'x"y', 'x^y', 'x%y%', 'x!y', '[1m]', 'a[1m]b', 'ｆｕｌｌ']) assert.equal(byok.cleanModel(bad), '', bad);
  assert.equal(byok.cleanModel(undefined), '');
  assert.ok(byok.normalize({ provider: 'openrouter', model: '-c' }).error, 'a key account\'s model too');
});
