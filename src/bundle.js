// Export and import a chat (Dec 18, 2026; idea from OpenCode's export / import). A bundle is one JSON file: the chat's own history
// file, word for word, with its engine, folder and title. Importing writes that history under a NEW chat id into the place its
// engine reads (Claude: <claude dir>/projects/<the folder's encoded name>/<id>.jsonl; Codex: <codex dir>/sessions/YYYY/MM/DD/
// rollout-<time>-<id>.jsonl) and never overwrites anything. Also the Markdown export with secrets hidden.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { redact } = require('./search');

const KIND = 'tasmeer-multi-chat'; const VERSION = 1;
const MAX_BYTES = 100 * 1024 * 1024; // a bundle or a chat file past this is refused (it would not fit in a message to the window)
const NOT_A_BUNDLE = 'This file is not a Tasmeer Multi chat bundle. Pick a file made by "Export chat bundle...".';
const encodeDir = (cwd) => String(cwd || '').replace(/[^A-Za-z0-9]/g, '-'); // how Claude Code names a project's folder

// The bundle's text for one chat: { text } or { error }
function exportBundle({ engine, file, cwd, title, id }) {
  if (engine !== 'claude' && engine !== 'codex') return { error: 'Only Claude Code and Codex chats can be exported as a bundle.' };
  let st; try { st = fs.statSync(file); } catch { return { error: 'The chat\'s history file is not on this PC any more.' }; }
  if (st.size > MAX_BYTES) return { error: `This chat's history is ${Math.round(st.size / 1048576)} MB, which is too big for a bundle (the most is ${MAX_BYTES / 1048576} MB).` };
  let content; try { content = fs.readFileSync(file, 'utf8'); } catch (e) { return { error: 'Could not read the chat: ' + e.message }; }
  return { text: JSON.stringify({ kind: KIND, version: VERSION, engine, folder: String(cwd || ''), title: String(title || ''), originalId: String(id || ''), exportedAt: new Date().toISOString(), file: { name: path.basename(file), content } }) };
}
// Reads a bundle's text: { bundle } or { error } in plain words
function parseBundle(text) {
  if (typeof text !== 'string' || !text.trim()) return { error: 'The file is empty.' };
  if (text.length > MAX_BYTES * 1.4) return { error: 'This file is too big to be a chat bundle.' };
  let b; try { b = JSON.parse(text); } catch { return { error: NOT_A_BUNDLE } }
  if (!b || typeof b !== 'object' || b.kind !== KIND) return { error: NOT_A_BUNDLE };
  if (b.version !== VERSION) return { error: `This bundle is version ${b.version}, which this app does not know. Update Tasmeer Multi and try again.` };
  if (b.engine !== 'claude' && b.engine !== 'codex') return { error: 'This bundle is for an engine this app cannot import.' };
  if (!b.file || typeof b.file.content !== 'string' || !b.file.content.trim()) return { error: 'This bundle holds no chat history.' };
  if (!b.file.content.split('\n').some((l) => l.charCodeAt(0) === 123)) return { error: 'This bundle\'s history does not look like a chat.' };
  return { bundle: b };
}
const mapLines = (content, fn) => content.split('\n').map((l) => { if (!l || l.charCodeAt(0) !== 123) return l; try { const o = JSON.parse(l); fn(o); return JSON.stringify(o); } catch { return l; } }).join('\n');

// Writes the bundle's chat as a new one. dirs: { claude, codex } (the engines' own folders, ~/.claude and ~/.codex).
// { key, id, file, engine, cwd, title } or { error }.
function importBundle(text, dirs, { now = new Date() } = {}) {
  const r = parseBundle(text); if (r.error) return r;
  const b = r.bundle; const id = crypto.randomUUID(); const cwd = String(b.folder || '');
  let f; let content;
  if (b.engine === 'claude') {
    if (!cwd) return { error: 'This bundle does not say which folder the chat ran in.' };
    f = path.join(dirs.claude, 'projects', encodeDir(cwd), id + '.jsonl');
    content = mapLines(b.file.content, (o) => { if (o.sessionId !== undefined) o.sessionId = id; });
  } else {
    const p = (n) => String(n).padStart(2, '0'); const t = now;
    const stamp = `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}T${p(t.getHours())}-${p(t.getMinutes())}-${p(t.getSeconds())}`;
    f = path.join(dirs.codex, 'sessions', String(t.getFullYear()), p(t.getMonth() + 1), p(t.getDate()), `rollout-${stamp}-${id}.jsonl`);
    let found = false;
    content = mapLines(b.file.content, (o) => { if (!found && o.type === 'session_meta' && o.payload) { o.payload.id = id; found = true; } });
    if (!found) return { error: 'This Codex bundle has no chat header, so it cannot be imported.' };
  }
  if (!content.endsWith('\n')) content += '\n';
  try {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, content, { flag: 'wx' }); // wx: it never replaces a file
  } catch (e) { return { error: e && e.code === 'EEXIST' ? 'A chat with that id already exists, so nothing was written. Try again.' : 'Could not write the chat: ' + ((e && e.message) || e) }; }
  return { key: `${b.engine}:${id}`, id, file: f, engine: b.engine, cwd, title: String(b.title || '') };
}

// Markdown with secrets hidden (the search package's redact()). items: what the hub's history readers return.
function markdown({ title, engine, cwd }, items) {
  const lines = [`# ${redact(String(title || 'Chat'))}`, '', engine === 'dot' ? `Chat with ${redact(String(title || ''))}, a Dot in ChatGPT` : `${engine === 'codex' ? 'Codex' : 'Claude Code'} chat in ${redact(String(cwd || ''))}`, '', '_Secrets such as keys, tokens and passwords are hidden in this copy._', ''];
  for (const it of items) {
    if (it.role === 'user') lines.push('## You', '', redact(String(it.text || '')), '');
    else if (it.role === 'assistant') lines.push(redact(String(it.text || '')), '');
    else if (it.role === 'tool') lines.push(`> ${redact(String(it.name || ''))}: ${redact(String(it.detail || ''))}`, '');
  }
  return lines.join('\n');
}
module.exports = { KIND, VERSION, MAX_BYTES, exportBundle, parseBundle, importBundle, markdown, encodeDir, NOT_A_BUNDLE };
