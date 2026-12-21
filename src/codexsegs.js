// Codex chats that were taken back (Dec 21, 2026, round 2, SYNC with the CLIs). Measured on Codex 0.155.0, Dec 21, 2026,
// on a throwaway chat: `thread/resume` then `thread/revert { threadId, beforeTurnId }` (app-server) does not touch the chat's
// rollout file. It starts a SECOND file for the same thread, named rollout-<time>-<thread id>_<segment id>.jsonl, whose
// first line (session_meta) says what part of the older history still counts:
//   payload.history_base = { thread_id, end_ordinal_exclusive: 19, end_byte_offset: 138324 }
// Every line of every rollout file has an `ordinal`. So the chat is: the older file(s) up to that ordinal, then the new
// file; the turns of the older file from that ordinal on are gone (`codex exec resume` answered from the shorter history:
// asked "what were my messages", it knew the first one only). Without this the window listed only the new file (it lost
// the first turn) or the old one (it kept the turns that were taken back). Nothing here writes a file.
const fs = require('fs');

const HEAD = 256 * 1024;
// session_meta of a rollout file: when it began and what part of an older file it continues from. null: not a rollout.
function metaOf(file) {
  let fd; try { fd = fs.openSync(file, 'r'); } catch { return null; }
  try {
    const buf = Buffer.alloc(HEAD); const n = fs.readSync(fd, buf, 0, HEAD, 0);
    const nl = buf.subarray(0, n).indexOf(10); const line = buf.subarray(0, nl < 0 ? n : nl).toString('utf8');
    // the first line carries the model's long instructions: it can be longer than the head read; its start is enough
    let e = null; try { e = JSON.parse(line); } catch { return nl < 0 && n === HEAD ? headFields(line) : null; }
    if (!e || e.type !== 'session_meta' || !e.payload) return null;
    const p = e.payload; const hb = p.history_base && typeof p.history_base === 'object' ? p.history_base : null;
    return { id: p.id || '', ts: Date.parse(p.timestamp || e.timestamp || '') || 0, ordinal: Number(e.ordinal) || 0, base: hb ? { ordinal: Number(hb.end_ordinal_exclusive), offset: Number(hb.end_byte_offset) } : null };
  } finally { fs.closeSync(fd); }
}
// a cut first line: pick the few fields out with patterns
function headFields(line) {
  const id = /"id":"([0-9a-f-]{36})"/.exec(line); const ts = /"timestamp":"([^"]+)"/.exec(line); const o = /"end_ordinal_exclusive":(\d+)/.exec(line); const b = /"end_byte_offset":(\d+)/.exec(line);
  return id ? { id: id[1], ts: Date.parse(ts ? ts[1] : '') || 0, ordinal: 0, base: o ? { ordinal: Number(o[1]), offset: b ? Number(b[1]) : 0 } : null } : null;
}
const parse = (text) => { const out = []; for (const l of text.split('\n')) { if (!l || l.charCodeAt(0) !== 123) continue; try { out.push(JSON.parse(l)); } catch { /* a line being written */ } } return out; };
// Group rollout files by thread: { id -> [{ file, meta }] oldest first }. Only threads with more than one file matter.
function groups(files) {
  const by = new Map();
  for (const f of files) { const m = metaOf(f); if (!m || !m.id) continue; if (!by.has(m.id)) by.set(m.id, []); by.get(m.id).push({ file: f, meta: m }); }
  for (const [id, g] of by) { if (g.length < 2) by.delete(id); else g.sort((a, b) => (a.meta.ts - b.meta.ts) || (a.meta.base ? 1 : 0) - (b.meta.base ? 1 : 0)); }
  return by;
}
// The lines of the chat as it stands: each file's lines, minus the ones a later file took back (ordinal >= its base ordinal).
function compose(g) {
  let lines = [];
  for (const { file, meta } of g) {
    if (meta.base && Number.isFinite(meta.base.ordinal)) lines = lines.filter((e) => !(Number(e.ordinal) >= meta.base.ordinal));
    let text = ''; try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
    lines.push(...parse(text));
  }
  return lines;
}
module.exports = { metaOf, groups, compose };
