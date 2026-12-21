// The models each login can use, from the provider itself (Dec 22, 2026; Tasmeer: "make sure that every model launch is
// already fetched correctly on all providers"). Until then Claude's list was made of the models that had answered one of
// your chats, so a new one (Opus 5.6, Dec 21) showed only after it was used, and one that needs a newer Claude Code was
// dropped without a word.
//   Claude: Claude Code's own list, per login: the answer to the `initialize` request of its stream-json mode
//           (src/engine.js probeClaudeModels; under a second, no model is called). Each entry has the name to run
//           ("opus"), the exact model behind it, its name, and `overflow` for the older ones. Kept in claude-models.json
//           in the app's data folder: the models and the CLI version only, nothing about the account.
//   Codex:  Codex keeps its own list fresh (models_cache.json); the app reads it (src/engine.js accountModels).
//   Gemini: Antigravity's own list (src/agy.js), asked again when it is older than 6 hours.
// Nothing here starts a process or installs anything: src/hub/index.js asks, this file keeps and shapes the answers.
const fs = require('fs');
const path = require('path');

const FRESH_MS = 6 * 3600 * 1000;
const NAME = { claude: 'Claude Code', codex: 'Codex' };

// "Opus 5.5" from claude-opus-5-5, "Opus 5.5 (1M context)" from claude-opus-5-5[1m]; '' for anything else
function niceId(id) {
  const m = String(id || '').match(/^claude-([a-z]+)-(\d{1,2}(?:-\d{1,2})*)(?:-\d{8})?(\[1m\])?$/);
  return m ? `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2].split('-').join('.')}${m[3] ? ' (1M context)' : ''}` : '';
}
const parts = (v) => { const m = String(v || '').match(/^(\d+)\.(\d+)\.(\d+)$/); return m ? m.slice(1).map(Number) : null; };
// is version a newer than b? (false when either is unknown or a preview)
function newer(a, b) {
  const x = parts(a); const y = parts(b); if (!x || !y) return false;
  for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

// Models the login may use once Claude Code is newer: Claude Code caches them for the login as "cc-update-required-N",
// "Opus 5.6 (disabled)", "Update to 2.1.354+ to use Opus 5.6".
function needUpdate(cache, installed) {
  const out = [];
  for (const o of cache || []) {
    if (!o || !/^cc-update-required/.test(String(o.value || ''))) continue;
    const label = String(o.label || o.displayName || '').replace(/\s*\(disabled\)\s*$/i, '').trim(); if (!label) continue;
    const needs = (String(o.description || '').match(/\d+\.\d+\.\d+/) || [''])[0];
    if (needs && installed && !newer(needs, installed)) continue; // updated since: Claude Code just has not cleared its note yet
    out.push({ value: String(o.value), label, desc: String(o.description || ''), meta: needs ? `needs Claude Code ${needs}` : 'needs a newer Claude Code', disabled: true });
  }
  return out;
}

// The rows of the Claude model picker, or null when Claude Code gave no list (the caller then does what it did before).
// Order: what Claude Code offers up front, then what needs an update, then the older ones (`old`), your own past models last.
function claudeOptions({ official = [], seen = [], cache = [], installed = '' } = {}) {
  const list = (official || []).filter((m) => m && m.value && m.value !== 'default');
  if (!list.length) return null;
  const row = (m) => ({ value: m.value, label: m.displayName || niceId(m.value) || m.value, desc: m.description || m.value, ...(m.overflow ? { old: true } : {}) });
  const now = list.filter((m) => !m.overflow).map(row); const old = list.filter((m) => m.overflow).map(row);
  const labels = new Set([...now, ...old].map((o) => o.label)); const ids = new Set(list.flatMap((m) => [m.value, m.resolvedModel]));
  const needs = needUpdate(cache, installed).filter((o) => !labels.has(o.label));
  for (const id of seen || []) {
    const label = niceId(id); if (!label || ids.has(id) || labels.has(label)) continue;
    labels.add(label); old.push({ value: id, label, desc: id, old: true });
  }
  return [...now, ...needs, ...old];
}

// What "default" runs, by name. `setting` is the login's own model setting ("opus", an exact id, or none).
function defaultLabel(official, setting) {
  const list = official || []; if (!list.length) return '';
  const want = String(setting || ''); const big = /\[1m\]$/.test(want); const base = want.replace(/\[1m\]$/, '');
  if (!base) { const d = list.find((m) => m.value === 'default'); return d ? String(d.description || '').split(' \u00b7 ')[0].trim() || d.displayName || '' : ''; }
  const hit = list.find((m) => m.value === base) || list.find((m) => m.resolvedModel === base);
  return hit ? hit.displayName + (big ? ' (1M context)' : '') : niceId(want) || want;
}

// The effort of a chat where you picked none (Dec 22, 2026: "make it default on max"). Claude Code never keeps "max" as a
// default ("Claude Code applies max to the current session only"), and from Opus 5.5 on it ignores an effortLevel in the
// login's settings, so the app holds the default: Max for Claude plans until you make another level the default in the
// picker. Codex keeps its own (config.toml), and a key account (each reply is a paid call) is left alone.
const DEFAULT_EFFORT = { claude: 'max' };
function defaultEffort(prefs, acct) {
  if (!acct || acct.byok) return '';
  const own = prefs && prefs.defaultEffort;
  return own && typeof own[acct.engine] === 'string' ? own[acct.engine] : DEFAULT_EFFORT[acct.engine] || '';
}

// One quiet line under the models when a newer CLI is out (they are never updated by the app).
function cliNote(engine, installed, latest) {
  if (!NAME[engine] || !newer(latest, installed)) return '';
  return `${NAME[engine]} ${latest} is out, this computer has ${installed}. New models can need it.`;
}

// ---------- the lists on disk, one per login ----------
let mem = null; // { root, data }
const file = (root) => path.join(root, 'claude-models.json');
function all(root) {
  if (!mem || mem.root !== root) { let data = null; try { data = JSON.parse(fs.readFileSync(file(root), 'utf8')); } catch { /* none yet */ } mem = { root, data: data && typeof data === 'object' ? data : {} }; }
  return mem.data;
}
const forget = () => { mem = null; };
function official(root, id) { const r = all(root)[id]; return r && Array.isArray(r.models) && r.models.length ? r : null; }
// Keep an answer: true when the window has something new to show.
function keep(root, id, answer, now = Date.now()) {
  const models = ((answer && answer.models) || []).filter((m) => m && m.value).map((m) => ({ value: String(m.value), resolvedModel: String(m.resolvedModel || ''), displayName: String(m.displayName || ''), description: String(m.description || ''), ...(m.overflow ? { overflow: true } : {}) }));
  if (!models.length) return false;
  const version = String((answer && answer.claude_code_version) || ''); const data = all(root); const was = data[id];
  const changed = !was || was.version !== version || JSON.stringify(was.models) !== JSON.stringify(models);
  data[id] = { at: now, version, models };
  try { fs.mkdirSync(root, { recursive: true }); fs.writeFileSync(file(root) + '.tmp', JSON.stringify(data)); fs.renameSync(file(root) + '.tmp', file(root)); } catch { /* not writable: kept in memory */ }
  return changed;
}
function due(root, id, { now = Date.now(), version = '' } = {}) {
  const r = official(root, id);
  return !r || now - r.at > FRESH_MS || !!(version && r.version && version !== r.version);
}

module.exports = { niceId, newer, needUpdate, claudeOptions, defaultLabel, defaultEffort, cliNote, official, keep, due, forget, FRESH_MS };
