// Undo for chat-list actions (Dec 18, 2026; idea from T3 Code). The pure parts, kept apart from the hub so the tests can
// load them: what a chat looked like before an action, how its place is put back, what the toast says, and the
// one-slot store that holds the single undo that is on offer (a new action replaces it; it ends with the toast).
//
// The hub (src/hub/index.js, "undo" hook points) takes a snapshot before archive, unarchive, pin, unpin, star, unstar,
// move, rename and "mark all read", offers the toast, and undoes by going through the same paths the action took
// (changeChat writes the Claude app's records, Codex's own archive and rename, Antigravity) with the old values.
const TOAST_MS = 6000;

const UNDOABLE = new Set(['archive', 'pin', 'star', 'move', 'rename']);
const undoable = (op) => !!op && UNDOABLE.has(op.kind);

// Where a chat sits: its place among the pins and its place inside a folder. -1: not there.
function placementOf(prefs, key) {
  const pinIndex = (prefs.pinOrder || []).indexOf(key);
  let folder = null; let folderIndex = -1;
  for (const f of prefs.folders || []) { const i = (f.order || []).indexOf(key); if (i >= 0) { folder = f.id; folderIndex = i; break; } }
  return { pin: pinIndex >= 0, pinIndex, folder, folderIndex };
}

// Put a chat back where `pl` (from placementOf) says. Anything else in its record (star, title) stays as it is.
function restorePlacement(prefs, key, pl) {
  prefs.pinOrder = (prefs.pinOrder || []).filter((k) => k !== key);
  for (const f of prefs.folders || []) f.order = (f.order || []).filter((k) => k !== key);
  const mt = prefs.meta[key] = prefs.meta[key] || {};
  mt.pin = false; mt.folder = null;
  const f = pl.folder ? (prefs.folders || []).find((x) => x.id === pl.folder) : null;
  if (pl.pin) { prefs.pinOrder.splice(Math.max(0, Math.min(pl.pinIndex, prefs.pinOrder.length)), 0, key); mt.pin = true; }
  else if (f) { f.order.splice(Math.max(0, Math.min(pl.folderIndex, f.order.length)), 0, key); mt.folder = f.id; }
  if (!Object.values(mt).some((v) => v)) delete prefs.meta[key]; // an empty record is no record (the hub's cleanMeta)
}

// What the chat looks like now, as the list shows it: `s` is its entry in the hub's list.
function snapshot(prefs, s, key) {
  const mt = (prefs.meta && prefs.meta[key]) || {};
  return {
    key, engine: s.engine, title: s.title,
    metaTitle: mt.title || null, appTitle: mt.appTitle || null,
    archived: !!(s.archived || mt.archived), starred: !!(s.starred || mt.star),
    placement: placementOf(prefs, key),
  };
}

const clip = (t, n = 40) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
// "Archived "Fix the upload path"". `before`: the snapshot (its title is what the person knew the chat by).
function toastText(op, before, folderName) {
  if (op.kind === 'mark-all-read') return 'Marked every chat as read';
  const name = `"${clip(before && before.title)}"`;
  switch (op.kind) {
    case 'archive': return `${op.on ? 'Archived' : 'Unarchived'} ${name}`;
    case 'pin': return `${op.on ? 'Pinned' : 'Unpinned'} ${name}`;
    case 'star': return `${op.on ? 'Starred' : 'Unstarred'} ${name}`;
    case 'rename': return `Renamed ${name} to "${clip(op.title)}"`;
    case 'move':
      if (op.to === 'pinned') return `Pinned ${name}`;
      if (op.to === 'project') return `Moved ${name} back to its project`;
      return `Moved ${name} to "${clip(folderName || 'a folder')}"`;
    default: return '';
  }
}

// The one undo on offer. A new action replaces it (so the old toast's Undo does nothing); it ends after `ttl` ms.
function createUndo({ ttl = TOAST_MS } = {}) {
  let slot = null; let timer = null; let n = 0;
  const drop = () => { clearTimeout(timer); timer = null; slot = null; };
  return {
    set(rec) {
      drop();
      const id = 'u' + (++n) + '-' + Date.now().toString(36);
      slot = { ...rec, id };
      timer = setTimeout(drop, ttl); if (timer.unref) timer.unref();
      return id;
    },
    take(id) { if (!slot || slot.id !== id) return null; const r = slot; drop(); return r; },
    clear: drop,
    size: () => (slot ? 1 : 0),
  };
}

module.exports = { TOAST_MS, undoable, placementOf, restorePlacement, snapshot, toastText, createUndo };
