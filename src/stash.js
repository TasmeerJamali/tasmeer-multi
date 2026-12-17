// Prompt stash (Dec 18, 2026; idea from T3 Code): park the message box's words and files to bring back later.
// The store is plain functions over lists kept in prefs.stash[chatKey] (newest first, at most 20 per chat, so it
// survives restarts); the hub (src/hub/index.js, "stash" hook points) holds them and the window draws them.
const crypto = require('crypto');

const MAX_PER_CHAT = 20;
const MAX_TEXT = 100000;
const MAX_FILES = 20;
const MAX_THUMB = 60000; // a picture's small preview is kept only when it is small: prefs.json stays small

const cleanFile = (f) => {
  if (!f || typeof f.path !== 'string' || !f.path) return null;
  const o = { path: f.path.slice(0, 1000), name: String(f.name == null ? f.path.split(/[\\/]/).pop() : f.name).slice(0, 300) };
  if (typeof f.ext === 'string') o.ext = f.ext.slice(0, 8);
  if (Number.isFinite(f.size)) o.size = f.size;
  if (typeof f.dims === 'string') o.dims = f.dims.slice(0, 20);
  if (typeof f.thumb === 'string' && f.thumb.startsWith('data:image/') && f.thumb.length <= MAX_THUMB) o.thumb = f.thumb;
  return o;
};
// What may be kept of a draft: { text, files }, or null when there is nothing in it.
function clean(d) {
  if (!d || typeof d !== 'object') return null;
  const text = typeof d.text === 'string' ? d.text.slice(0, MAX_TEXT) : '';
  const files = (Array.isArray(d.files) ? d.files : []).map(cleanFile).filter(Boolean).slice(0, MAX_FILES);
  if (!text.trim() && !files.length) return null;
  return { text, files };
}
// A chat's list as prefs hold it (never trusted: a broken entry is skipped).
function listOf(prefs, key) {
  const raw = prefs && prefs.stash && prefs.stash[key];
  if (!Array.isArray(raw)) return [];
  return raw.filter((x) => x && typeof x.id === 'string' && typeof x.text === 'string').slice(0, MAX_PER_CHAT);
}
// A new list with the draft on top (the oldest beyond 20 go). An empty draft returns the same list.
function add(list, draft, at = Date.now()) {
  const c = clean(draft); if (!c) return list;
  return [{ id: crypto.randomBytes(5).toString('hex'), ...c, at }, ...list].slice(0, MAX_PER_CHAT);
}
// Takes one out: { item, list }. An unknown id changes nothing.
function take(list, id) {
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) return { item: null, list };
  return { item: list[i], list: list.filter((_, j) => j !== i) };
}
// A stashed draft put back: its words above what is typed now, its files before the ones attached now (none twice).
function mergeBack(item, typed, attached) {
  const have = String(typed || '').trim() ? String(typed) : '';
  const text = item.text.trim() ? (have ? item.text + '\n\n' + have : item.text) : have;
  const files = [...(item.files || []), ...(attached || []).filter((f) => !(item.files || []).some((g) => g.path === f.path))];
  return { text, files };
}
// One line for the list.
function label(item) {
  const first = String(item.text || '').split('\n').map((l) => l.trim()).find(Boolean) || '';
  const clipped = first.length > 60 ? first.slice(0, 59) + '…' : first;
  const n = (item.files || []).length; const files = n ? `${n} file${n === 1 ? '' : 's'}` : '';
  return clipped ? (files ? `${clipped} (${files})` : clipped) : files || 'Empty';
}

module.exports = { MAX_PER_CHAT, clean, listOf, add, take, mergeBack, label };
