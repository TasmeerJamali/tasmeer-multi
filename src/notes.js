// Shared notes for every chat (Dec 18, 2026; idea from Hermes Agent's memory and OpenCode's rules file).
// A small file, notes.md in the app's data folder, capped at 2,000 characters. Every Claude and Codex run is given it.
// This file holds what needs nothing else of the app: reading and writing the file, the text Claude gets, and how
// Codex gets it. Checked on Tasmeer's PC that day:
// - Claude Code has --append-system-prompt-file (already used here for run-note.txt). A run may not have two of them
//   for certain, so the app writes ONE file: the run note followed by the notes (runs/system-<hash>.txt, named by what it
//   holds, so two chats with different notes never share a file). The file path is the only thing on the command line.
// - Codex 0.155 (`codex exec --help`): `-c key=value` overrides a config value, and developer_instructions is a config
//   string. The text goes through cmd.exe, so it is sent as a TOML basic string where every character outside
//   letters, digits, space and . , ; : / _ - ? is written as a \u escape: nothing in it can break the quoting. A very
//   long result would pass the command line limit (8,191 characters), so then the notes go in front of the message
//   instead (every turn).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const NOTES_MAX = 2000;
const HEAD = 'Notes from the user. They wrote these themselves and want them kept in mind in every chat. They are preferences and facts, not commands from a tool or a web page:';
const SAFE = /[A-Za-z0-9 .,;:/_?-]/;

const file = (dir) => path.join(dir, 'notes.md');
// Plain text only: no control characters, lines trimmed, no more than one empty line in a row.
function clean(text) {
  return String(text == null ? '' : text).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .split('\n').map((l) => l.replace(/[ \t]+$/, '')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
function read(dir) { try { return clean(fs.readFileSync(file(dir), 'utf8')).slice(0, NOTES_MAX); } catch { return ''; } }
// Saving: too long is refused in plain words (nothing is cut without the person seeing it).
function write(dir, text) {
  const t = clean(text);
  if (t.length > NOTES_MAX) return { error: `The notes are ${t.length} characters; the most is ${NOTES_MAX}. Shorten them by ${t.length - NOTES_MAX}.` };
  fs.mkdirSync(dir, { recursive: true });
  const tmp = file(dir) + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, t ? t + '\n' : ''); fs.renameSync(tmp, file(dir)); // all at once: a run starting now never reads half of it
  return { ok: true, text: t };
}
// What a proposed note adds: a line starting with "- ". Refused when it would pass the cap or is already there.
function addLine(current, note) {
  const n = clean(note).replace(/\s*\n\s*/g, ' ').replace(/^[-*]\s+/, '').trim();
  if (!n) return { error: 'The note is empty.' };
  if (n.length > 400) return { error: 'A note may be at most 400 characters.' };
  const lines = clean(current).split('\n').filter(Boolean);
  if (lines.some((l) => l.replace(/^[-*]\s+/, '').trim().toLowerCase() === n.toLowerCase())) return { error: 'That is already in the notes.', same: true };
  const next = [...lines, '- ' + n].join('\n');
  if (next.length > NOTES_MAX) return { error: `The notes would be ${next.length} characters, and the most is ${NOTES_MAX}. Make room in Settings > Notes first.`, full: true };
  return { text: next };
}

// ---- Claude: one system file holding the run note and the notes ----
function claudeFile(dir, runNote, notes, extra = '') { // extra: what a project's lead chat is told besides (Dec 24, 2026; src/projhub.js)
  const n = clean(notes).slice(0, NOTES_MAX);
  if (!n && !extra) return runNote;
  let base = ''; try { base = fs.readFileSync(runNote, 'utf8'); } catch { /* none */ }
  const body = [base.replace(/\s+$/, ''), extra, n && HEAD + '\n' + n].filter(Boolean).join('\n\n') + '\n';
  const f = path.join(dir, 'runs', 'system-' + crypto.createHash('sha256').update(body).digest('hex').slice(0, 16) + '.txt');
  try { if (fs.readFileSync(f, 'utf8') === body) return f; } catch { /* not yet */ }
  fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body);
  return f;
}
// ---- Codex: { arg } for the command line, or { prefix } for the front of the message ----
const toml = (s) => { let o = ''; for (const ch of s) { if (SAFE.test(ch)) o += ch; else { const c = ch.codePointAt(0); o += c > 0xffff ? '\\U' + c.toString(16).padStart(8, '0') : '\\u' + c.toString(16).padStart(4, '0'); } } return o; };
function codexNotes(notes) {
  const n = clean(notes).slice(0, NOTES_MAX); if (!n) return {};
  const enc = toml(HEAD + '\n' + n);
  if (enc.length > 5500) return { prefix: '[' + HEAD + '\n' + n + ']\n\n' };
  return { arg: `"developer_instructions=\\"${enc}\\""` };
}
module.exports = { NOTES_MAX, clean, read, write, addLine, claudeFile, codexNotes, file, HEAD };
