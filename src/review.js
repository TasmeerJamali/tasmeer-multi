// Review comments (Dec 18, 2026; the idea is from Conductor and T3 Code): a comment written on a line of the Changes panel is kept
// for its chat and goes into the next message as a list. Plain functions over prefs.review[chat key] (at most 100 per chat).
const crypto = require('crypto');

const MAX = 100;
const clip = (s, n) => String(s == null ? '' : s).slice(0, n);

// One comment as the window sent it; null when it is not well formed.
function clean(c) {
  if (!c || typeof c !== 'object') return null;
  const file = clip(c.file, 500).trim(); const comment = clip(c.comment, 4000).trim();
  const line = Math.round(Number(c.line));
  if (!file || !comment || !Number.isFinite(line) || line < 1) return null;
  return { file, line, side: c.side === 'old' ? 'old' : 'new', text: clip(c.text, 400).replace(/[\r\n]+/g, ' '), comment };
}
function listOf(prefs, key) {
  const raw = prefs && prefs.review && prefs.review[key];
  return Array.isArray(raw) ? raw.filter((x) => x && typeof x.id === 'string' && typeof x.comment === 'string').slice(0, MAX) : [];
}
// A new list with the comment added; the same list when the comment is not good or the chat has MAX.
function add(list, c, at = Date.now()) {
  const x = clean(c); if (!x || list.length >= MAX) return list;
  return [...list, { id: crypto.randomBytes(5).toString('hex'), ...x, at }];
}
const remove = (list, id) => list.filter((x) => x.id !== id);
// The words that go in front of what you typed.
function compose(items, typed) {
  const t = String(typed || '').trim();
  if (!items.length) return t;
  const rows = items.map((c, i) => `${i + 1}. ${c.file}:${c.line}${c.side === 'old' ? ' (a removed line)' : ''}\n   line: ${c.text || '(empty line)'}\n   comment: ${c.comment.replace(/\n/g, '\n   ')}`);
  return `Review comments on the changes (${items.length}). Each is a line of a changed file, then what I want about it:\n\n${rows.join('\n\n')}` + (t ? `\n\n---\n\n${t}` : '');
}
const label = (n) => `${n} review comment${n === 1 ? '' : 's'}`;
module.exports = { clean, listOf, add, remove, compose, label, MAX };
