// Codex's and Gemini's own skills and prompts for the message box's "/" menu (Dec 21, 2026, round 2).
// Read-only: it only lists files. Each item is { name, desc, kind: 'skill' | 'prompt', engine: 'codex' | 'antigravity' }.
//   Codex skills:   ~/.codex/skills/*/SKILL.md and ~/.agents/skills/*/SKILL.md, used as $name (verified with codex-cli 0.155.0:
//                   `codex exec` answers a message with $name anywhere in it).
//   Codex prompts:  ~/.codex/prompts/*.md (deprecated by OpenAI but still in its TUI), /prompts:name args. `codex exec` does not
//                   expand slash commands (a "/skills" message reached the model as plain text), so the window expands them.
//   Gemini skills:  ~/.gemini/config/skills/*/SKILL.md and the installed plugins' skills (Antigravity 2.x global folder).
// The hub puts these in the same list as Claude's commands (the `commands` channel): an item without `engine` is Claude's.
const fs = require('fs');
const os = require('os');
const path = require('path');

const NAME = /^[\w][\w:.-]*$/;
const BODY_MAX = 20000;
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };
// (a skill folder may be a link to another folder, as Codex itself allows: stat follows it)
const isDir = (f) => { try { return fs.statSync(f).isDirectory(); } catch { return false; } };
const dirs = (d) => { try { return fs.readdirSync(d).filter((n) => !n.startsWith('.') && isDir(path.join(d, n))); } catch { return []; } };

// The front matter's fields (flat key: value, with "key: >-" folded text) and what follows it.
function frontMatter(text) {
  const m = String(text || '').replace(/^﻿/, '').match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { fields: {}, body: String(text || '') };
  const fields = {}; const lines = m[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const k = lines[i].match(/^([\w-]+):\s*(.*)$/); if (!k) continue;
    let v = k[2].trim();
    if (/^[>|][+-]?$/.test(v) || !v) { const parts = []; while (i + 1 < lines.length && /^\s+\S/.test(lines[i + 1])) { i += 1; parts.push(lines[i].trim()); } v = parts.join(' '); }
    fields[k[1]] = v.replace(/^["']|["']$/g, '').replace(/\s+/g, ' ');
  }
  return { fields, body: m[2] };
}

function skillsIn(dir, engine) {
  const out = [];
  for (const d of dirs(dir)) {
    const t = read(path.join(dir, d, 'SKILL.md')); if (t === null) continue;
    const { fields } = frontMatter(t); const name = fields.name || d;
    if (NAME.test(name)) out.push({ name, desc: (fields.description || '').slice(0, 160), kind: 'skill', engine });
  }
  return out;
}
const dedupe = (list) => { const seen = new Set(); return list.filter((c) => { const k = c.kind + ':' + c.name; if (seen.has(k)) return false; seen.add(k); return true; }); };

function codex(home = os.homedir()) {
  const out = [...skillsIn(path.join(home, '.codex', 'skills'), 'codex'), ...skillsIn(path.join(home, '.agents', 'skills'), 'codex')];
  const pd = path.join(home, '.codex', 'prompts'); let files = [];
  try { files = fs.readdirSync(pd, { withFileTypes: true }).filter((e) => e.isFile() && /\.md$/i.test(e.name)).map((e) => e.name); } catch { /* none */ }
  for (const f of files) {
    const name = f.replace(/\.md$/i, ''); if (!NAME.test(name)) continue;
    const t = read(path.join(pd, f)); if (t === null) continue;
    const { fields, body } = frontMatter(t);
    out.push({ name, desc: (fields.description || '').slice(0, 160), hint: (fields['argument-hint'] || '').slice(0, 80), kind: 'prompt', engine: 'codex', body: body.slice(0, BODY_MAX) });
  }
  return dedupe(out).sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'skill' ? -1 : 1));
}

function gemini(home = os.homedir()) {
  const base = path.join(home, '.gemini', 'config');
  const out = skillsIn(path.join(base, 'skills'), 'antigravity');
  for (const p of dirs(path.join(base, 'plugins'))) out.push(...skillsIn(path.join(base, 'plugins', p, 'skills'), 'antigravity'));
  return dedupe(out).sort((a, b) => a.name.localeCompare(b.name));
}

const all = (home) => [...codex(home), ...gemini(home)];
const signature = (list) => JSON.stringify(list.map((c) => [c.engine, c.kind, c.name, c.desc, c.body ? c.body.length : 0]));

module.exports = { codex, gemini, all, signature, frontMatter };
