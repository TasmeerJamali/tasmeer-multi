// The models each login can use, from the provider itself (Dec 22, 2026; Tasmeer: "make sure that every model launch is
// already fetched correctly on all providers"). Until then Claude's list was made of the models that had answered one of
// your chats, so a new one (Opus 5.6, Dec 21) showed only after it was used, and one that needs a newer Claude Code was
// dropped without a word.
//   Claude: Claude Code's own list, per login: the answer to the `initialize` request of its stream-json mode
//           (src/engine.js probeClaudeModels; under a second, no model is called). Each entry has the name to run
//           ("opus"), the exact model behind it, its name, and `overflow` for the older ones. Kept in claude-models.json
//           in the app's data folder: the models and the CLI version only, nothing about the account.
//           It answers at once even when it cannot reach its online list (a sign-in that just ran out, no network): then with a
//           SHORT list built into it, "Opus" for Opus 5.6 and none of the older ones. Its account part looks the same either way,
//           so the names tell. Such an answer never replaces a full list, and it is asked again by itself a minute later, then at
//           growing distances (Dec 22, 2026: one account said "Opus 5.6" and the other just "Opus", and would have for 6 hours).
//   Codex:  Codex keeps its own list fresh (models_cache.json); the app reads it (src/engine.js accountModels).
//   Gemini: Antigravity's own list (src/agy.js), asked again when it is older than 6 hours.
// Levels and speeds are the CLI's own too (Dec 31, 2026; Tasmeer: "whenever an update comes, the system in Multi doesn't have to
// update itself"): each Claude model says its effort levels (supportedEffortLevels) and whether it has fast mode (supportsFastMode).
// Nothing here starts a process or installs anything: src/hub/index.js asks, this file keeps and shapes the answers.
const fs = require('fs');
const path = require('path');

const FRESH_MS = 3600 * 1000; // a full list is asked again after an hour: a launch shows up the same hour
const AGAIN_MS = Number(process.env.TM_MODELS_AGAIN_MS) || 60 * 1000; // after a short answer or none: 1 minute, 2, 4... up to an hour
const NAME = { claude: 'Claude Code', codex: 'Codex' };

// "Opus 5.5" from claude-opus-5-5, "Opus 5.5 (1M context)" from claude-opus-5-5[1m]; '' for anything else
function niceId(id) {
  const m = String(id || '').match(/^claude-([a-z]+)-(\d{1,2}(?:-\d{1,2})*)(?:-\d{8})?(\[1m\])?$/);
  return m ? `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2].split('-').join('.')}${m[3] ? ' (1M context)' : ''}` : '';
}
// The name to show for an entry of Claude Code's list, always with its version: the short list says only "Opus", so the exact model
// behind it gives the rest. An entry with a name of its own ("Opus Plan Mode") keeps it.
const BIG = / \(1M context\)$/i;
function nameOf(m) {
  const own = String(m.displayName || ''); const exact = niceId(m.resolvedModel) || niceId(m.value); if (!exact) return own || m.value;
  if (own && own.replace(BIG, '').toLowerCase() !== exact.split(' ')[0].toLowerCase()) return own;
  return exact.replace(BIG, '') + (BIG.test(own) || BIG.test(exact) ? ' (1M context)' : '');
}
// its one line of help: without the name again, and without a price per token (these logins are plans)
const helpOf = (m, name) => String(m.description || '').split(' \u00b7 ').filter((s) => s !== name && !/^\$.*per Mtok/i.test(s)).join(' \u00b7 ') || m.value;
const isShort = (models) => !(models || []).some((m) => m && m.value !== 'default' && /\d/.test(String(m.displayName || '')));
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

// The effort levels to offer for a model. LEVELS only when Claude Code did not say (a list kept before Dec 31, 2026).
const LEVELS = ['low', 'medium', 'high', 'xhigh', 'max'];
// a level this app has never heard of reads as words by itself
const levelLabel = (v) => (v === 'xhigh' ? 'Extra high' : String(v).charAt(0).toUpperCase() + String(v).slice(1).replace(/[-_]+/g, ' '));
const claudeEfforts = (m) => (m && m.supportsEffort === false ? [] : (m && m.supportedEffortLevels && m.supportedEffortLevels.length ? m.supportedEffortLevels : LEVELS).map((v) => ({ value: v, label: levelLabel(v) })));
// Fast mode may be billed on top of the plan, so its row always says so (Claude Code's own words: "Fast mode draws from usage
// credits, even if your plan has usage left").
const FAST_NOTE = 'Quicker answers. Fast mode draws from usage credits, even if your plan has usage left.';
const claudeSpeeds = (m) => (m && m.supportsFastMode ? [{ value: 'fast', label: 'Fast', desc: FAST_NOTE }] : []);
// The entry of Claude Code's list that a model name runs, or null.
function findModel(official, want) {
  const list = (official || []).filter((m) => m.value !== 'default'); const base = String(want || '').replace(/\[1m\]$/, '');
  return list.find((m) => m.value === want) || list.find((m) => m.value === base) || list.find((m) => m.resolvedModel === base) || null;
}

// The rows of the Claude model picker, or null when Claude Code gave no list (the caller then does what it did before).
// Order: what Claude Code offers up front, then what needs an update, then the older ones (`old`), your own past models last.
function claudeOptions({ official = [], seen = [], cache = [], installed = '' } = {}) {
  const list = (official || []).filter((m) => m && m.value && m.value !== 'default');
  if (!list.length) return null;
  const row = (m) => { const name = nameOf(m); return { value: m.value, label: name, desc: helpOf(m, name), efforts: claudeEfforts(m), speeds: claudeSpeeds(m), ...(m.overflow ? { old: true } : {}) }; };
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
  if (!base) { const d = list.find((m) => m.value === 'default'); return d ? niceId(d.resolvedModel) || String(d.description || '').split(' \u00b7 ')[0].trim() || d.displayName || '' : ''; }
  const hit = list.find((m) => m.value === base) || list.find((m) => m.resolvedModel === base);
  return hit ? nameOf(hit).replace(BIG, '') + (big || BIG.test(nameOf(hit)) ? ' (1M context)' : '') : niceId(want) || want;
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

// One quiet line under the models about the CLI behind them: a newer one is out, and what the app is doing about it (it updates
// them by itself, src/cliup.js). st: { to, step } an update at work, { wait, ready, why } it waits, { why } it did not work,
// { done: { from, to, at } } it went in (said for a day).
const STEP = { download: 'Getting', test: 'Testing', switch: 'Switching to' };
function cliNote(engine, installed, latest, st = {}, now = Date.now()) {
  const n = NAME[engine]; if (!n) return '';
  if (STEP[st.step]) return `${STEP[st.step]} ${n} ${st.to}...`;
  if (!newer(latest, installed)) return st.done && st.done.to === installed && now - st.done.at < 24 * 3600 * 1000 ? `${n} was updated to ${st.done.to} by itself (before: ${st.done.from}).` : '';
  if (st.wait && st.ready) return `${n} ${latest} is ready and goes in by itself later: ${st.why}.`;
  return `${n} ${latest} is out, this computer has ${installed}. ` + (st.wait ? `It goes in by itself later: ${st.why}.` : st.why ? `It could not be installed: ${st.why}.` : 'New models can need it.');
}

// ---------- the lists on disk, one per login ----------
let mem = null; // { root, data }
const file = (root) => path.join(root, 'claude-models.json');
function all(root) {
  if (!mem || mem.root !== root) { let data = null; try { data = JSON.parse(fs.readFileSync(file(root), 'utf8')); } catch { /* none yet */ } mem = { root, data: data && typeof data === 'object' ? data : {} }; }
  return mem.data;
}
const asked = new Map(); // login -> { at, tries }: its last answer was the short list or none, since this start of the app
const forget = () => { mem = null; asked.clear(); };
function official(root, id) { const r = all(root)[id]; return r && Array.isArray(r.models) && r.models.length ? r : null; }
// Keep an answer (null: there was none): true when the window has something new to show.
function keep(root, id, answer, now = Date.now()) {
  // Claude Code leaves supportsEffort out for a model without it (Haiku 4.5), so beside models that say true, silence means no
  const says = ((answer && answer.models) || []).some((m) => m && m.supportsEffort === true);
  const effortFlag = (m) => (m.supportsEffort === true ? { supportsEffort: true } : m.supportsEffort === false || says ? { supportsEffort: false } : {});
  const models = ((answer && answer.models) || []).filter((m) => m && m.value).map((m) => ({ value: String(m.value), resolvedModel: String(m.resolvedModel || ''), displayName: String(m.displayName || ''), description: String(m.description || ''), ...(m.overflow ? { overflow: true } : {}),
    ...(Array.isArray(m.supportedEffortLevels) ? { supportedEffortLevels: m.supportedEffortLevels.map((v) => String(v).replace(/[^\w-]/g, '')).filter(Boolean) } : {}), ...(m.supportsFastMode ? { supportsFastMode: true } : {}), ...effortFlag(m) }));
  const short = isShort(models); if (short) asked.set(id, { at: now, tries: ((asked.get(id) || {}).tries || 0) + 1 }); else asked.delete(id);
  const version = String((answer && answer.claude_code_version) || ''); const data = all(root); const was = data[id];
  if (!models.length || (short && was && !isShort(was.models))) return false; // what is there is better
  const changed = !was || was.version !== version || JSON.stringify(was.models) !== JSON.stringify(models);
  data[id] = { at: now, version, models };
  try { fs.mkdirSync(root, { recursive: true }); fs.writeFileSync(file(root) + '.tmp', JSON.stringify(data)); fs.renameSync(file(root) + '.tmp', file(root)); } catch { /* not writable: kept in memory */ }
  return changed;
}
function due(root, id, { now = Date.now(), version = '' } = {}) {
  const r = official(root, id); const again = asked.get(id);
  if (again) return now - again.at >= Math.min(AGAIN_MS * 2 ** (again.tries - 1), FRESH_MS);
  return !r || isShort(r.models) || now - r.at > FRESH_MS || !!(version && r.version && version !== r.version && now - r.at > 10 * 60 * 1000); // (10 minutes: a CLI that says another version than its folder is not asked every minute)
}

module.exports = { LEVELS, levelLabel, claudeEfforts, claudeSpeeds, findModel, niceId, newer, needUpdate, claudeOptions, defaultLabel, defaultEffort, cliNote, official, keep, due, forget, FRESH_MS, AGAIN_MS };
