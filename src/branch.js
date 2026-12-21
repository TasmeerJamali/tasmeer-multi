// The branch of a Claude chat that Claude Code itself continues (Dec 21, 2026, round 2, SYNC with the CLIs).
// A Claude Code history file is a tree, not a list: every entry has a `uuid` and a `parentUuid`. Going back in the terminal
// (Esc Esc, /rewind) or resuming with --resume-session-at does not delete anything: the next message is written as a
// new child of an older entry, so the file holds the old branch AND the new one. `claude --resume` follows the NEW branch
// only. Measured on Claude Code 2.1.331, Dec 21, 2026, on throwaway chats:
//   - `claude -p --resume <id> --resume-session-at <uuid> "..."` (no --fork-session) writes its first entry with
//     parentUuid = <uuid> in the SAME file; the old messages stay in the file.
//   - a later plain `claude -p --resume <id>` answered from the new branch only (the old branch's words were gone).
//   - the entry it continues from is the last user or assistant entry written to the file: a `system` entry or an attachment
//     appended after a chosen entry did not move it.
//   - after a compaction the boundary entry has parentUuid null and `logicalParentUuid` = the entry before it; this
//     file follows that link too, so the history before a compaction stays on the branch (the window shows it today).
// This module reads the chain once per file (uuid -> parent, whether it is one of your own messages), keeps that index
// and extends it when the file grows, and tells the readers in history.js which entries sit on an abandoned branch.
// Nothing here writes a file.
const fs = require('fs');

const MAX_BYTES = 600 * 1024 * 1024; // a bigger file is shown as before (not filtered): its index would be too large for memory
const BIG_LINE = 4 * 1024 * 1024; // a line this long is not parsed; its uuid and parent are read with a pattern
const KEEP_FILES = 6;
const NOTICE = /^\s*<(task-notification|local-command-stdout|local-command-stderr|command-name)\b/;
const MESSAGE_TYPES = new Set(['user', 'assistant']);

// One of your own messages (what a rewind removes). A tool's answer, a notice and the summary after a compaction are not.
// A rewind in place (src/rewind.js) runs `/context tm-rewind`: its lines are a caveat (a deliberate turn back), the command (hidden here) and its output.
const TM_ARGS = 'tm-rewind';
const contentStr = (e) => (e.message && typeof e.message.content === 'string' ? e.message.content : '');
const isRewindCommand = (e) => e.type === 'user' && /<command-name>\/context<\/command-name>[\s\S]*<command-args>tm-rewind<\/command-args>/.test(contentStr(e));
const isCaveat = (e) => e.type === 'user' && e.isMeta === true && /^\s*<local-command-caveat>/.test(contentStr(e));
function isPromptEntry(e) {
  if (e.type === 'attachment') return !!(e.attachment && e.attachment.type === 'queued_command'); // typed while a reply was running
  if (e.type !== 'user' || e.isMeta || e.isCompactSummary || e.isVisibleInTranscriptOnly || !e.message) return false;
  const c = e.message.content;
  if (typeof c === 'string') return !NOTICE.test(c);
  return Array.isArray(c) && c.some((b) => b && b.type === 'text' && !NOTICE.test(String(b.text || ''))) && !c.some((b) => b && b.type === 'tool_result');
}

function newIndex() { return { off: 0, nodes: new Map(), leaf: null, version: 0, size: 0, mtime: 0 }; }
const indexes = new Map(); // file -> index (least recently used last)

function addLine(ix, line) {
  if (!line || line.charCodeAt(0) !== 123) return;
  let e = null;
  if (line.length <= BIG_LINE) { try { e = JSON.parse(line); } catch { return; } }
  else {
    const u = /"uuid":"([0-9a-f-]{36})","timestamp"/.exec(line.slice(-4000)) || /"uuid":"([0-9a-f-]{36})"/.exec(line);
    const p = /^\{"parentUuid":(null|"([0-9a-f-]{36})")/.exec(line);
    if (!u || !p || /"isSidechain":true/.test(line.slice(0, 300))) return;
    ix.nodes.set(u[1], { p: p[2] || null, type: 'user', prompt: false, marker: false, hide: false });
    ix.leaf = u[1]; // a huge line is a tool result or a pasted message: it is a message, so it can be the end
    return;
  }
  if (!e || typeof e.uuid !== 'string' || e.isSidechain === true || !Object.prototype.hasOwnProperty.call(e, 'parentUuid')) return;
  ix.nodes.set(e.uuid, { p: e.parentUuid || e.logicalParentUuid || null, type: e.type, prompt: isPromptEntry(e), marker: isCaveat(e), hide: isRewindCommand(e) });
  if (MESSAGE_TYPES.has(e.type)) ix.leaf = e.uuid;
}

// Bring the index of this file up to date: read only what was added since last time (a rewritten or shorter file starts over).
function indexOf(file) {
  let st; try { st = fs.statSync(file); } catch { return null; }
  if (st.size > MAX_BYTES) return null;
  let ix = indexes.get(file);
  if (ix && st.size < ix.off) ix = null; // the file was replaced
  if (!ix) ix = newIndex();
  indexes.delete(file); indexes.set(file, ix);
  while (indexes.size > KEEP_FILES) indexes.delete(indexes.keys().next().value);
  if (st.size === ix.off) return ix;
  const fd = fs.openSync(file, 'r');
  try {
    const STEP = 8 * 1024 * 1024; let carry = Buffer.alloc(0); let pos = ix.off;
    while (pos < st.size) {
      const len = Math.min(STEP, st.size - pos); const buf = Buffer.alloc(len);
      const n = fs.readSync(fd, buf, 0, len, pos); if (n <= 0) break;
      const all = carry.length ? Buffer.concat([carry, buf.subarray(0, n)]) : buf.subarray(0, n);
      const lastNl = all.lastIndexOf(10);
      if (lastNl < 0) { carry = Buffer.from(all); pos += n; continue; }
      const text = all.subarray(0, lastNl).toString('utf8');
      for (const line of text.split('\n')) addLine(ix, line);
      carry = Buffer.from(all.subarray(lastNl + 1)); pos += n;
      ix.off = pos - carry.length; // only whole lines are counted: a half last line is read again next time
    }
  } finally { fs.closeSync(fd); }
  ix.size = st.size; ix.mtime = st.mtimeMs; ix.version += 1; ix.active = null; ix.memo = null;
  return ix;
}

// The uuids on the way from `from` back to the start of the chat.
function pathFrom(ix, from) {
  const set = new Set(); let u = from; let guard = 0; let prev = null; set.next = new Map(); // next: the entry that follows each one on the path
  while (u && ix.nodes.has(u) && !set.has(u) && guard++ < 5e6) { set.add(u); if (prev) set.next.set(u, prev); prev = u; u = ix.nodes.get(u).p; }
  set.rooted = u === null; // it ends at the real start of the chat (not at a parent that is missing from the file)
  return set;
}

// What the window should show for this file. `at` (optional): the chat was rewound in place to this entry and nothing
// has been written since, so the chat ends there. Returns null when there is nothing to filter (a small or linear chat
// still gets a view; null only means the file is missing or too big).
//   view.leaf      the entry the chat continues from
//   view.keeps(e)  false for an entry on an abandoned branch
function view(file, { at = null } = {}) {
  const ix = indexOf(file); if (!ix) return null;
  const from = at && ix.nodes.has(at) ? at : ix.leaf;
  if (!ix.active || ix.activeFrom !== from) { ix.active = pathFrom(ix, from); ix.activeFrom = from; ix.memo = new Map(); }
  const active = ix.active; const memo = ix.memo;
  // An entry is on an abandoned branch when walking back from it reaches the active path after passing one of your
  // own messages. A tool answer that went nowhere (parallel tool calls) is not: it has none of your messages before the path.
  const abandoned = (uuid) => {
    // memo: 0 = never reaches the active path, 1 = reaches it with none of your messages on the way, 2 = abandoned (past one of your messages, or the path went on with a message or a rewind)
    const trail = []; let u = uuid; let base = 0; let guard = 0;
    while (u && guard++ < 5e6) {
      if (active.has(u)) { // where the active path went on from here: your next message or a rewind marker = a deliberate turn back, so the old way on is abandoned
        const nx = active.next.get(u); const nn = nx && ix.nodes.get(nx); base = trail.length && nn && (nn.prompt || nn.marker) ? 2 : 1; break;
      }
      const m = memo.get(u); if (m !== undefined) { base = m; break; }
      const n = ix.nodes.get(u); if (!n) break;
      trail.push(u); u = n.p;
      if (u === null && active.rooted) { base = 2; break; } // a second start of the chat that is not the active one: going back to the very first message
    }
    let v = base;
    for (let i = trail.length - 1; i >= 0; i -= 1) { if (v === 1 && ix.nodes.get(trail[i]).prompt) v = 2; memo.set(trail[i], v); }
    return uuid && memo.get(uuid) === 2;
  };
  return { leaf: from, size: ix.size, version: ix.version, has: (u) => ix.nodes.has(u), isOn: (u) => active.has(u),
    // was this entry the end of the chat before, and has the chat since gone another way from a point both share? (a rewind elsewhere)
    wentAnotherWay: (u) => { let x = u; let g = 0; if (!u || active.has(u)) return false; while (x && g++ < 1e6) { const n = ix.nodes.get(x); if (!n) return false; if (active.has(x)) return true; x = n.p; } return false; },
    // the nearest entry on the active path at or above this one, when only entries of no message of yours lie between (a dead-end line after the last answer)
    // the nearest user or assistant entry at or above this one that is on the active path (what `--resume-session-at` accepts)
    messageAbove: (u) => { let x = u; let g = 0; while (x && g++ < 1e6) { const n = ix.nodes.get(x); if (!n) return null; if (active.has(x) && (n.type === 'user' || n.type === 'assistant')) return x; x = n.p; } return null; },
    above: (u) => { let x = u; let g = 0; while (x && !active.has(x) && g++ < 1e6) { const n = ix.nodes.get(x); if (!n || n.prompt) return null; x = n.p; } return x && active.has(x) ? x : null; }, keeps: (e) => { if (!e || typeof e.uuid !== 'string' || e.isSidechain === true) return true; const n = ix.nodes.get(e.uuid); if (!n) return true; if (n.hide) return false; return active.has(e.uuid) || !abandoned(e.uuid); } };
}
function forget(file) { if (file) indexes.delete(file); else indexes.clear(); }
// For tests and the rewind: is this uuid on the branch the chat continues from (or was never indexed)?
function isActive(file, uuid) { const v = view(file); return !v || v.keeps({ uuid }); }
module.exports = { view, forget, isActive, isPromptEntry, MAX_BYTES };
