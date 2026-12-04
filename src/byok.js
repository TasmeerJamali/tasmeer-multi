// Bring your own key, any model (Dec 5, 2026; Tasmeer: "can you work end to end on BYOK too, peopel can bring there own
// keys too," then "of any model they want"). A key account is a Claude Code or Codex account that answers with the
// person's own API key: Anthropic's, OpenAI's, OpenRouter's (any of its models, through either agent) or any compatible
// service's. What it rests on (docs/superpowers/specs/2026-12-05-byok.md): OpenRouter's own guides for Claude Code
// (ANTHROPIC_BASE_URL https://openrouter.ai/api, the key as ANTHROPIC_AUTH_TOKEN, ANTHROPIC_API_KEY empty) and for Codex
// (a custom provider, wire_api "responses"); Codex 0.155 no longer speaks "chat" to a custom provider.
//
// The key stays in the account's own folder (file byok-key) on the computer that runs the agent. It reaches the CLI in
// its environment only: never on a command line, never in the window or on a phone, never in an export.
const fs = require('fs');
const path = require('path');

const PROVIDERS = [
  { id: 'openrouter', label: 'OpenRouter (any model)', short: 'OpenRouter', engines: ['claude', 'codex'], base: { claude: 'https://openrouter.ai/api', codex: 'https://openrouter.ai/api/v1' },
    hint: 'One key for hundreds of models: Claude, GPT, Gemini, Grok, DeepSeek, Llama, Qwen and more. Model names look like google/gemini-3-pro.' },
  { id: 'anthropic', label: 'Anthropic API', short: 'Anthropic', engines: ['claude'], base: { claude: 'https://api.anthropic.com' }, hint: 'A key from console.anthropic.com. Claude models.' },
  { id: 'openai', label: 'OpenAI API', short: 'OpenAI', engines: ['codex'], base: { codex: 'https://api.openai.com/v1' }, hint: 'A key from platform.openai.com. GPT models, through Codex.' },
  { id: 'anthropic-compatible', label: 'Another service with an Anthropic-style API', short: 'Anthropic-style', engines: ['claude'], base: {}, custom: true,
    hint: 'Any service that speaks Anthropic\'s Messages API (DeepSeek, Kimi, GLM and others publish one), or your own proxy. Runs through Claude Code.', example: 'https://api.deepseek.com/anthropic' },
  { id: 'openai-compatible', label: 'Another service with an OpenAI-style API', short: 'OpenAI-style', engines: ['codex'], base: {}, custom: true, keyOptional: true,
    hint: 'Any service that speaks OpenAI\'s Responses API, or a model on this computer. Runs through Codex. No key needed for one on this computer.', example: 'http://localhost:11434/v1' },
];
const byId = (id) => PROVIDERS.find((p) => p.id === id) || null;
const AGENT = { claude: 'Claude Code', codex: 'Codex' };

// What the window shows: the list, with no secrets in it (there are none to begin with).
function providers() { return PROVIDERS.map((p) => ({ ...p, base: { ...p.base }, engines: [...p.engines] })); }

// An address the CLIs are given goes through a shell and into a TOML setting: plain characters only, no query, and
// http only on this computer (a key sent in the clear across a network is a key given away).
const URL_OK = /^https?:\/\/[A-Za-z0-9.-]+(:\d{1,5})?(\/[A-Za-z0-9._~\/-]*)?$/;
const LOCAL = new Set(['localhost', '127.0.0.1']);
function checkUrl(u) {
  if (!URL_OK.test(u)) return 'The address must look like https://api.example.com/v1 (no spaces, ? or other symbols).';
  const { protocol, hostname } = new URL(u);
  if (protocol === 'http:' && !LOCAL.has(hostname)) return 'Use https for a service on the internet (http only for one on this computer).';
  return null;
}
const isLocal = (u) => { try { return LOCAL.has(new URL(u).hostname); } catch { return false; } };
// A model name goes onto a shell command line (--model, -m) for every account: plain characters only, starting with a
// letter or digit (never a "-" a CLI would read as a flag), with a Claude-style "[1m]" suffix allowed (review, Dec 5).
const MODEL_OK = /^[A-Za-z0-9][A-Za-z0-9._:\/@+-]{0,119}(\[[A-Za-z0-9]{1,8}\])?$/;
const cleanModel = (m) => { const s = String(m == null ? '' : m).trim(); return MODEL_OK.test(s) ? s : ''; };

// What the person filled in -> { ok: { provider, engine, baseUrl, model, name } } or { error }. The key is checked apart.
function normalize(input = {}) {
  const p = byId(String(input.provider || ''));
  if (!p) return { error: 'Pick a provider.' };
  const engine = input.engine ? String(input.engine) : p.engines[0];
  if (!p.engines.includes(engine)) return { error: `${p.label} runs through ${p.engines.map((e) => AGENT[e]).join(' or ')}.` };
  let baseUrl = p.custom ? String(input.baseUrl || '').trim().replace(/\/+$/, '') : p.base[engine];
  if (p.custom) { if (!baseUrl) return { error: 'Give the service\'s address.' }; const bad = checkUrl(baseUrl); if (bad) return { error: bad }; }
  const model = String(input.model || '').trim();
  if (!model) return { error: 'Give a model name.' };
  if (!MODEL_OK.test(model)) return { error: 'A model name has no spaces or quotes, like openai/gpt-5 or claude-sonnet-5-5.' };
  const name = String(input.name || '').trim().slice(0, 40);
  return { ok: { provider: p.id, engine, baseUrl, model, name } };
}

// The key: one line of printable characters. Only a compatible service on this computer may go without one.
function checkKey(key, byok) {
  const k = String(key || '');
  const p = byId(byok && byok.provider);
  if (!k) return p && p.keyOptional && isLocal(byok.baseUrl) ? null : 'Paste your API key.';
  if (/\s/.test(k.trim()) || /[\r\n]/.test(k.trim())) return 'A key is one line with no spaces.';
  if (!/^[\x21-\x7e]+$/.test(k.trim())) return 'That does not look like a key: plain characters only.';
  if (k.trim().length < 8) return 'That key is too short.';
  return null;
}

const keyFile = (dir) => path.join(dir, 'byok-key');
function saveKey(dir, key) {
  const k = String(key || '').trim(); const f = keyFile(dir);
  if (!k) { try { fs.unlinkSync(f); } catch { /* none */ } return; }
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(f + '.tmp', k, { mode: 0o600 });
  try { fs.chmodSync(f + '.tmp', 0o600); } catch { /* Windows: the folder's own permissions */ }
  fs.renameSync(f + '.tmp', f);
}
function readKey(dir) { try { return fs.readFileSync(keyFile(dir), 'utf8').trim(); } catch { return ''; } }
function ready(dir, byok) { const p = byId(byok && byok.provider); return !!readKey(dir) || !!(p && p.keyOptional && isLocal(byok.baseUrl)); }

// What the CLI is given in its environment (on top of the app's clean one).
function env(byok, key) {
  if (byok.engine === 'codex') return { TM_BYOK_KEY: key || 'none' };
  if (byok.provider === 'anthropic') return { ANTHROPIC_API_KEY: key };
  // Another service: its address and the key as a bearer token; and every model name Claude Code might ask for (the
  // main one, the opus/sonnet/haiku defaults, helpers) is the one picked, so it never asks for a Claude-only model there.
  const m = byok.model;
  return { ANTHROPIC_BASE_URL: byok.baseUrl, ANTHROPIC_AUTH_TOKEN: key, ANTHROPIC_API_KEY: '', ANTHROPIC_MODEL: m, ANTHROPIC_DEFAULT_OPUS_MODEL: m,
    ANTHROPIC_DEFAULT_SONNET_MODEL: m, ANTHROPIC_DEFAULT_HAIKU_MODEL: m, CLAUDE_CODE_SUBAGENT_MODEL: m };
}

// Codex: the provider as -c settings (config.toml is the main login's, shared). Values are checked plain text.
function codexConfig(byok) {
  const p = byId(byok.provider);
  const set = (k, v) => ['-c', `model_providers.tm_byok.${k}=${v}`];
  return ['-c', 'model_provider="tm_byok"', ...set('name', `"${p ? p.short : 'Provider'}"`), ...set('base_url', `"${byok.baseUrl}"`),
    ...set('env_key', '"TM_BYOK_KEY"'), ...set('wire_api', '"responses"'), ...set('supports_websockets', 'false')];
}

// Where its model list is, with the key in a header (never in the address).
function modelsRequest(byok, key) {
  const bearer = key ? { authorization: 'Bearer ' + key } : {};
  if (byok.provider === 'anthropic') return { url: 'https://api.anthropic.com/v1/models?limit=1000', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' } };
  if (byok.provider === 'openai') return { url: 'https://api.openai.com/v1/models', headers: bearer };
  if (byok.provider === 'openrouter') return { url: 'https://openrouter.ai/api/v1/models', headers: bearer };
  if (byok.provider === 'anthropic-compatible') return { url: byok.baseUrl + '/v1/models', headers: { 'x-api-key': key, ...bearer, 'anthropic-version': '2023-06-01' } };
  if (byok.provider === 'openai-compatible') return { url: byok.baseUrl + '/models', headers: bearer };
  return null;
}
// { data: [{ id }] } (OpenAI, Anthropic, OpenRouter) or { models: [{ name }] } (Ollama); sorted, unique, usable names.
function parseModels(body) {
  const list = body && typeof body === 'object' ? (Array.isArray(body.data) ? body.data.map((x) => x && x.id) : Array.isArray(body.models) ? body.models.map((x) => x && (x.name || x.id)) : []) : [];
  return [...new Set(list.filter((x) => typeof x === 'string' && MODEL_OK.test(x)))].sort();
}

function labelOf(byok, name) {
  if (name) return name;
  const p = byId(byok.provider);
  return `${p ? p.short : 'API key'}, ${byok.model}`;
}

module.exports = { providers, normalize, cleanModel, checkKey, keyFile, saveKey, readKey, ready, env, codexConfig, modelsRequest, parseModels, labelOf, byId };
