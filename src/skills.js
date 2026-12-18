// "Learn from this chat" (Dec 18, 2026; idea from Hermes Agent's skill learning). A cheap helper run reads a chat and proposes ONE
// reusable skill; the person edits, approves or discards it; an approved one is written to ~/.claude/skills/<name>/SKILL.md,
// which Claude Code reads. This file holds what needs nothing else of the app: the question the helper is asked, reading its
// answer, the file's text, the difference against an existing skill, the write with its .bak, and the undo.
const fs = require('fs');
const path = require('path');
const { redact } = require('./search');

const NAME_MAX = 64; const DESC_MAX = 400; const BODY_MAX = 12000;

const PROMPT = (chatText) => `Below is a chat between a person and an AI assistant that worked on a task. Read it and write ONE reusable skill: instructions that would help the assistant do this kind of task faster and better next time, in any folder. Only what was learned in this chat: the steps that worked, the pitfalls, the facts about how this person likes it done. Leave out anything specific to one file, and never include passwords, keys or tokens.

Answer with a single JSON object and nothing else, in a code block:
{"name": "short-name-with-dashes", "description": "One sentence: what the skill does and when to use it.", "body": "The skill's instructions in Markdown, under 150 lines."}

The chat:
----
${chatText}
----`;

// Letters, digits and single dashes, at most 64 characters
function cleanName(n) { return String(n || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, NAME_MAX).replace(/-+$/, ''); }
const oneLine = (t) => String(t || '').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim();

// The helper's reply: a JSON object, usually inside a code fence. { skill } or { error } in plain words.
function parseProposal(reply) {
  let t = String(reply || '').trim();
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(t); if (fence) t = fence[1].trim();
  const a = t.indexOf('{'); const z = t.lastIndexOf('}');
  if (a < 0 || z <= a) return { error: 'The helper did not give a skill this time. Try again.' };
  let o; try { o = JSON.parse(t.slice(a, z + 1)); } catch { return { error: 'The helper gave a skill that could not be read. Try again.' }; }
  const name = cleanName(o.name); const description = oneLine(o.description).slice(0, DESC_MAX); const body = String(o.body == null ? '' : o.body).replace(/\r\n?/g, '\n').trim();
  if (!name) return { error: 'The helper gave no name for the skill. Try again.' };
  if (!body) return { error: 'The helper gave a skill with nothing in it. Try again.' };
  return { skill: check({ name, description, body }) };
}
// Secrets hidden in what was proposed (it came from a chat that may hold pasted keys); `hidden` says so
function check(s) {
  const body = redact(s.body); const description = redact(s.description);
  return { name: s.name, description, body: body.slice(0, BODY_MAX), hidden: body !== s.body || description !== s.description };
}
// The file's text. The description is written in quotes when plain text would confuse the header.
function render(s) {
  const d = oneLine(s.description);
  const desc = /^[A-Za-z0-9][^:#"'\[\]{}&*!|>%@`,]*$/.test(d) && !/:\s|\s#/.test(d) ? d : JSON.stringify(d);
  return `---\nname: ${cleanName(s.name)}\ndescription: ${desc}\n---\n\n${String(s.body || '').replace(/\r\n?/g, '\n').trim()}\n`;
}
const skillsDir = (claudeDir) => path.join(claudeDir, 'skills');
const fileOf = (claudeDir, name) => path.join(skillsDir(claudeDir), cleanName(name), 'SKILL.md');
const lf = (t) => String(t).replace(/\r\n/g, '\n');

// Lines that differ: [{ t: ' ' | '+' | '-', line }]; a plain longest-common-lines walk (a skill is a few dozen lines)
function diff(oldText, newText) {
  const a = lf(oldText).split('\n'); const b = lf(newText).split('\n');
  if (a.length * b.length > 4e6) return [{ t: '-', line: `(${a.length} lines before)` }, { t: '+', line: `(${b.length} lines now)` }];
  const n = a.length; const m = b.length; const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) for (let j = m - 1; j >= 0; j -= 1) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; let i = 0; let j = 0;
  while (i < n && j < m) { if (a[i] === b[j]) { out.push({ t: ' ', line: a[i] }); i += 1; j += 1; } else if (L[i + 1][j] >= L[i][j + 1]) { out.push({ t: '-', line: a[i] }); i += 1; } else { out.push({ t: '+', line: b[j] }); j += 1; } }
  while (i < n) { out.push({ t: '-', line: a[i] }); i += 1; }
  while (j < m) { out.push({ t: '+', line: b[j] }); j += 1; }
  return out;
}
// What saving would do, without doing it
function preview(claudeDir, s) {
  const f = fileOf(claudeDir, s.name); const text = render(s);
  let old = null; try { old = fs.readFileSync(f, 'utf8'); } catch { /* new */ }
  return { path: f, exists: old !== null, text, diff: old === null ? null : diff(old, text), same: old !== null && lf(old) === lf(text) };
}
// Writes it. An existing SKILL.md is kept as SKILL.md.bak first (the earlier .bak, if any, is replaced). Never follows a link.
function save(claudeDir, s) {
  const name = cleanName(s.name); if (!name) return { error: 'Give the skill a name (letters, digits and dashes).' };
  if (!String(s.body || '').trim()) return { error: 'The skill has nothing in it.' };
  const dir = path.join(skillsDir(claudeDir), name); const f = path.join(dir, 'SKILL.md'); const bak = f + '.bak';
  const text = render({ ...s, name });
  try {
    for (const p of [skillsDir(claudeDir), dir]) { try { if (fs.lstatSync(p).isSymbolicLink()) return { error: 'That skill folder is a link, so it is left alone: ' + p }; } catch { /* not there yet */ } }
    let old = null; try { old = fs.readFileSync(f, 'utf8'); } catch { /* new */ }
    let madeDir = false; if (!fs.existsSync(dir)) { fs.mkdirSync(dir, { recursive: true }); madeDir = true; }
    let hadBak = null; try { hadBak = fs.readFileSync(bak, 'utf8'); } catch { /* none */ }
    if (old !== null) fs.writeFileSync(bak, old);
    fs.writeFileSync(f, text);
    return { ok: true, path: f, name, replaced: old !== null, bak: old !== null ? bak : null, undo: { path: f, dir, name, text, made: old === null, madeDir, hadBak: old !== null ? hadBak : null, wasBak: old !== null } };
  } catch (e) { return { error: 'Could not write the skill: ' + ((e && e.message) || e) }; }
}
// Takes back what save() wrote: a new skill is removed (its folder too, when this made it and nothing else is in it); a replaced one
// is put back from the .bak (and an older .bak that was there comes back). Refused if the file was changed since.
function undo(u) {
  try {
    let now = null; try { now = fs.readFileSync(u.path, 'utf8'); } catch { /* gone */ }
    if (now === null) return { ok: true, note: 'The skill file was already gone.' };
    if (now !== u.text) return { error: 'The skill file was changed after it was saved, so it is left as it is.' };
    const bak = u.path + '.bak';
    if (u.made) { fs.rmSync(u.path, { force: true }); if (u.madeDir) { try { fs.rmdirSync(u.dir); } catch { /* something else is in it */ } } return { ok: true, note: 'Removed ' + u.path }; }
    let old = null; try { old = fs.readFileSync(bak, 'utf8'); } catch { /* the .bak was removed */ }
    if (old === null) return { error: 'The old version (SKILL.md.bak) is gone, so it cannot be put back.' };
    fs.writeFileSync(u.path, old);
    if (u.hadBak !== null) fs.writeFileSync(bak, u.hadBak); else fs.rmSync(bak, { force: true });
    return { ok: true, note: 'Put the old version back.' };
  } catch (e) { return { error: 'Could not undo: ' + ((e && e.message) || e) }; }
}
module.exports = { PROMPT, parseProposal, check, render, preview, save, undo, diff, cleanName, skillsDir, fileOf, NAME_MAX, DESC_MAX, BODY_MAX };
