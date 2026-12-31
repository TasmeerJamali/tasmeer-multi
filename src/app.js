// Tasmeer Multi, the window. Look and motion: DESIGN.md. Data and runs: main.js, through window.multi.
const $ = (s) => document.querySelector(s);
const M = window.multi;
const picked = new Set(); let pickAnchor = null; // several chats at once (Dec 20, 2026): see "several chats at once" below
const T = window.SeatToken;
const { icon, iconEl } = window;
window.paintIcons();
$('#brand-mark').innerHTML = T.brand(20);
$('#model').dataset.heading = 'Model';
$('#effort').dataset.heading = 'Effort';
$('#speed').dataset.heading = 'Speed';
$('#mode').dataset.heading = 'What it may do';

let accounts = [];
let sessions = []; let filter = 'all'; let query = ''; let collapsed = {};
const MS = { res: null, busy: false, seq: 0, timer: 0, at: 0, st: { state: 'starting', done: 0, total: 0 } }; // search in the messages (below, Dec 18, 2026)
let cur = null;          // { key, engine, cwd, title, items, more }
let prefs = null;        // { key, accountId, mode, model, effort, browsers }
let browserState = { rows: [], note: '', codex: true }; // the Browsers panel: { rows, note, codex } from the app
const lives = {};        // key -> live overlay from a run started here
const ranHere = {};      // key -> last time this app was running it
const held = {};         // key -> { text, at }: streamed words kept on screen until their saved copy arrives
const liveTextAt = {};   // key -> when streamed words were last on screen
const stashes = {};      // chat key -> its parked drafts [{ id, label, at }] (the prompt stash, Dec 18, 2026)
const ctxs = {};         // chat key -> its context reading { tokens, window, engine, chip } (shown from 80 %, Dec 18, 2026)

const ENGINE_NAME = { claude: 'Claude', codex: 'Codex', antigravity: 'Gemini', mixed: 'Claude and GPT', dot: 'Dot', jam: 'Jam' };
// the engine answering a chat right now: in a chat Claude and GPT share, whichever account the run is on
const runEngine = (k) => (lives[k] && lives[k].engine) || (cur && cur.key === k ? cur.engine : '');
// an account's name where it can be ambiguous: a shared chat may have the same address on Claude and on Codex
const seatName = (labelText, eng) => (cur && cur.engine === 'mixed' && eng ? `${labelText} (${eng === 'codex' ? 'GPT' : 'Claude'})` : labelText);
const acctById = (id) => accounts.find((a) => a.id === id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
function ago(ms) {
  const s = (Date.now() - ms) / 1000;
  if (s < 60) return 'now'; if (s < 3600) return `${Math.floor(s / 60)}m`; if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
function project(cwd) {
  const c = String(cwd || '');
  const m = c.match(/^(.*?)[\\/]\.(claude|codex|orca)[\\/]worktrees[\\/]([^\\/]+)/i);
  const rootDir = m ? m[1] : c;
  return { root: rootDir, name: rootDir.split(/[\\/]/).filter(Boolean).pop() || rootDir || 'Other', tree: m ? m[3] : '' };
}
// A long path keeps its start and its end (the file name), cut in the middle.
const midClip = (s, max = 96) => { s = String(s || ''); return s.length <= max ? s : s.slice(0, Math.round(max * 0.4)) + '…' + s.slice(-Math.round(max * 0.55)); };

// ---------- motion helpers (DESIGN.md "Motion") ----------
// Loops that are rebuilt on every redraw (working bars, waiting dots, the busy arc) share one clock,
// so a redraw never restarts them mid-swing.
function inPhase(node, period, offset = 0) { if (node) node.style.animationDelay = `${offset - period - (performance.now() % period)}ms`; return node; }
// An entrance plays once per thing, even when that thing is redrawn while it plays.
const firstSeen = new Map();
function enterOnce(node, id, cls = 'enter', ms = 260) {
  const now = performance.now();
  if (!firstSeen.has(id)) { firstSeen.set(id, now); if (firstSeen.size > 400) firstSeen.delete(firstSeen.keys().next().value); }
  const age = now - firstSeen.get(id);
  if (age < ms) { node.classList.add(cls); node.style.animationDelay = `${-age}ms`; }
  return node;
}
// The done dot: springs in and pulses twice when a chat finishes while this window is open, then rests.
const freshDone = {}; // key -> when it finished
function doneDot(key) {
  const d = el('span', 'done-dot'); d.title = 'Finished while you were away. Open it to read it.';
  const age = freshDone[key] ? performance.now() - freshDone[key] : Infinity;
  if (age < 1700) { d.classList.add('fresh'); d.style.animationDelay = `${-age}ms, ${500 - age}ms`; }
  return d;
}
// Seat tokens that stay alive between redraws, so their rings sweep when the numbers change.
const tokens = { side: new Map(), seats: new Map() };
function tokenFor(map, a, size) { let t = map.get(a.id); if (!t) { t = T.make(a, size); map.set(a.id, t); } else T.update(t, a); return t; }

// ---------- sidebar ----------
let org = { meta: {}, folders: [], pinOrder: [], theme: 'dark' };
const metaOf = (k) => org.meta[k] || {};
const titleOf = (s) => metaOf(s.key).title || s.title;
// Archived and starred as the chat's own app keeps them (the Claude app, Codex, Antigravity), or this list for the rest.
const isArchived = (s) => !!(s.archived || s.archivedFile || metaOf(s.key).archived);
const isStarred = (s) => !!(s.starred || metaOf(s.key).star);
let drag = null; // key being dragged
let sideDirty = false; // a list redraw that waited for a drag to end (redrawing mid-drag throws the drag away)
let flatLimit = 0;
// While a chat is dragged, drop targets show at the top of the list: Pin, and New folder.
// (the targets appear right after dragstart, once the browser has taken the drag picture of the row)
function startDrag(key, row) { drag = key; setTimeout(() => { if (drag) { row.classList.add('dragging'); $('#chats').classList.add('dnd'); } }, 0); }
// The main list: newest first, or your own order once you have dragged chats into place (new chats on top).
function orderFlat(arr) {
  if (!org.listOrder || !org.listOrder.length) return arr;
  const pos = new Map(org.listOrder.map((k, i) => [k, i]));
  return [...arr.filter((s) => !pos.has(s.key)), ...arr.filter((s) => pos.has(s.key)).sort((a, b) => pos.get(a.key) - pos.get(b.key))];
}
// The whole main list's new order after dropping chat k above or below `target` (all chats, so a filter
// or a search never loses the places of the chats it hides).
function placeInFlat(k, target, after) {
  const inGroups = new Set([...org.pinOrder, ...org.folders.flatMap((f) => f.order)]);
  const all = orderFlat(sessions.filter((s) => !inGroups.has(s.key))).map((s) => s.key).filter((x) => x !== k);
  let i = all.indexOf(target); if (i < 0) i = all.length; else if (after) i += 1;
  all.splice(i, 0, k); return all;
}
function endDrag() {
  if (!drag && !$('#chats').classList.contains('dnd')) return;
  drag = null; clearDrop(); $('#chats').classList.remove('dnd');
  document.querySelectorAll('.chat.dragging').forEach((x) => x.classList.remove('dragging'));
  if (sideDirty) renderSide();
}
document.addEventListener('dragend', endDrag, true);
document.addEventListener('mousemove', (e) => { if (drag && !e.buttons) endDrag(); }); // a drag that ended without telling us

// Everything one chat row shows, as one string: the row is rebuilt only when this changes (Dec 1, 2026).
function chatFacts(s, where) {
  const mt = metaOf(s.key);
  const working = !!(s.running || s.active);
  const done = !working && !!s.done;
  const draft = hasDraft(s.key); draftShown.set(s.key, draft); // something typed or attached here and not sent
  const p = project(s.cwd);
  const tip = [
    titleOf(s),
    `${ENGINE_NAME[s.engine] || s.engine} chat in ${p.name}${p.tree ? ' (worktree ' + p.tree + ')' : ''}`,
    s.cwd,
    s.agents > 0 ? `${s.agents} helper agent${s.agents === 1 ? '' : 's'} working in the background.` : '',
    working ? 'Working right now.' : done ? 'Finished while you were away.' : 'Last message ' + when(s.updated) + '.',
    draft ? 'Unsent message saved here.' : '',
    s.wt ? (s.wt.gone ? `Its worktree folder was removed. Branch ${s.wt.branch} is kept.` : `Own worktree on branch ${s.wt.branch}.`) : '', // Dec 18, 2026
    s.asking ? 'Waiting for your answer.' : s.limited ? 'Stopped by a usage limit.' : '',
    s.cloud ? "In Claude's cloud: it uses nothing of this PC." : '', // Dec 29, 2026
    s.archivedFile ? 'Archived: its history file was moved out of its project.' : isArchived(s) ? 'Archived in ' + ({ claude: 'the Claude app', codex: 'Codex', antigravity: 'Antigravity' }[s.engine] || 'this app') + '.' : '',
    'Right-click: pin, star, rename, folders, delete. Drag to move.',
  ].filter(Boolean).join('\n');
  const fresh = done && freshDone[s.key] && performance.now() - freshDone[s.key] < 1700 ? freshDone[s.key] : 0; // the done dot's one-time spring
  const sig = JSON.stringify([s.key, titleOf(s), s.engine, !!(cur && s.key === cur.key), working, done, !!s.asking, s.askKind || '', !!s.limited, s.cont ? [s.cont.on, s.cont.at] : 0, s.wt ? s.wt.branch + (s.wt.gone ? '!' : '') : '', isStarred(s), isArchived(s), !!s.archivedFile, draft, ago(s.updated), where, tip, fresh, s.agents || 0, org.folderNames === false, s.project ? [s.project.words, s.project.waits] : 0, !!s.cloud, s.jam ? [s.jam.words, s.jam.asks] : 0, s.seat ? s.seat.jam : '']); // + Folder names off (Dec 21, 2026, round 2)
  return { mt, working, done, draft, tip, sig };
}
function chatRow(s, where, facts = chatFacts(s, where)) {
  const { mt, working, done, draft } = facts;
  const noNames = org.folderNames === false; // Dec 21, 2026, round 2: Settings > Folder names off: no project line; the status or time sits at the right of the title
  const b = el('button', 'chat' + (cur && s.key === cur.key ? ' on' : '') + (working ? ' working' : '') + (done ? ' done' : '') + (noNames ? ' no-names' : ''));
  b.type = 'button'; b.draggable = !isPhone(); b.dataset.key = s.key; b.dataset.where = where;
  // Dec 21, 2026: the clean layout. A card of up to three lines: 1 = project badge, project name and, at the right, the status or the
  // time; 2 = the title and the engine mark; 3 (only when there is something to say) = the worktree branch and the helper agents.
  // "Compact list" (settings) shows the one-line rows from the very same elements: the lines are display: contents there.
  const pj = project(s.cwd);
  const line1 = el('span', 'c1'); const line2 = el('span', 'c2'); const line3 = el('span', 'c3');
  line2.append(el('span', 'emark ' + s.engine), el('span', 'tt', titleOf(s)));
  if (s.wt) { const tg = el('span', 'wt-tag' + (s.wt.gone ? ' gone' : '')); tg.append(window.SideUI.iconEl('branch', 12), el('span', 'wt-name', s.wt.branch)); tg.title = s.wt.gone ? `Its worktree folder was removed. Branch ${s.wt.branch} is kept.` : `Own worktree, branch ${s.wt.branch}`; line3.append(tg); } // a chat in its own worktree: its branch (Dec 18, 2026)
  const right = el('span', 'right');
  if (where === 'needs') right.append(el('span', 'need-why', !s.asking && !s.limited ? 'Task' : s.asking ? ({ question: 'Question', plan: 'Plan', permission: 'Permission' }[s.askKind] || 'Question') : 'Limit')); // what it waits for (Dec 18, 2026)
  if (s.agents > 0) { const ag = el('span', 'ag-mark'); ag.append(el('i', 'ag-pulse'), el('span', null, `${s.agents} agent${s.agents === 1 ? '' : 's'}`)); line3.append(ag); } // helper agents working in the background
  if (s.project) { const pm = el('span', 'pj-mark' + (s.project.waits ? ' waits' : '')); pm.append(iconEl('tasks', 12), el('span', null, s.project.words)); pm.title = `Leads the project "${s.project.name}": ${s.project.words}`; line3.prepend(pm); } // how its project stands (Dec 24, 2026)
  if (s.jam) { const jm = el('span', 'jam-mark' + (s.jam.asks ? ' waits' : '')); jm.append(el('span', null, s.jam.words)); line3.prepend(jm); } else if (s.seat) { const jm = el('span', 'jam-mark'); jm.append(iconEl('jam', 12), el('span', null, s.seat.jam)); jm.title = `Sits in the jam "${s.seat.jam}"`; line3.prepend(jm); } // (Dec 31, 2026)
  if (s.archivedFile) { const a = el('span', 'arch'); a.append(iconEl('archive', 13)); right.append(a); }
  if (s.cloud) { const c = el('span', 'cloud-mark'); c.append(iconEl('cloud', 14)); right.append(c); } // it runs in Claude's cloud (Dec 29, 2026)
  if (isStarred(s)) { const st = el('span', 'star'); st.append(iconEl('starFill', 12)); right.append(st); }
  if (s.asking) { const q = el('span', 'ask-dot', '?'); q.title = 'Waiting for your answer'; right.append(q); }
  else if (working) { const eq = el('span', 'eq'); for (const o of [-200, -500, -800]) eq.append(inPhase(el('i'), 900, o)); right.append(eq); }
  else { if (done) right.append(doneDot(s.key), el('span', 'done-word', 'Done')); right.append(draft ? el('span', 'draft-mark', 'Draft') : el('span', 'when', ago(s.updated))); } // the card says "Done" beside its dot (Dec 21, 2026); the compact list keeps the dot and the time
  // Dec 21, 2026, round 2: with Folder names off the card is the title line (title, status or time, engine logo) and, only when there is one, the branch / helpers line
  if (noNames) { line2.append(right, line2.querySelector('.emark')); b.append(line2); } // DOM order: title, status or time, logo
  else { line1.append(window.TMMonogram.el(pj.name, 16), el('span', 'proj', pj.name), right); b.append(line1, line2); }
  if (line3.children.length) b.append(line3);
  b.title = facts.tip;
  const pk = el('span', 'pick'); pk.append(iconEl('check', 11)); b.prepend(pk); // its box while chats are picked (Dec 20, 2026)
  b.onmousedown = (e) => { if (!isPhone() && (e.shiftKey || e.ctrlKey || e.metaKey)) e.preventDefault(); }; // picking: no text selection, no drag
  b.onclick = (e) => {
    if (!isPhone() && e.shiftKey) { rangePick(s.key); return; }
    if (!isPhone() && (e.ctrlKey || e.metaKey)) { togglePick(s.key); return; }
    if (picked.size) { togglePick(s.key); return; } // while chats are picked a click picks too
    select(s.key);
  };
  b.oncontextmenu = (e) => { e.preventDefault(); if (!isPhone()) rowMenu(s.key); };
  longPress(b, () => rowMenu(s.key)); // the phone: a long press opens the same menu
  b.ondragstart = (e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', s.key); startDrag(s.key, b); };
  b.ondragend = endDrag;
  // Every row takes a drop, in the main list, Pinned and folders: a blue line above or below the row
  // (whichever half the pointer is over) shows exactly where the chat lands.
  b.ondragover = (e) => {
    if (!drag || drag === s.key) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move';
    const r = b.getBoundingClientRect(); const side = e.clientY > r.top + r.height / 2 ? 'drop-after' : 'drop-before';
    if (!b.classList.contains(side)) { clearDrop(); b.classList.add(side); }
  };
  b.ondragleave = (e) => { if (!b.contains(e.relatedTarget)) b.classList.remove('drop-before', 'drop-after'); };
  b.ondrop = (e) => {
    e.preventDefault(); const after = b.classList.contains('drop-after'); const k = drag; clearDrop(); if (!k || k === s.key) return;
    if (where === 'project') { M.organise({ kind: 'place', key: k, order: placeInFlat(k, s.key, after) }); return; }
    const order = where === 'pinned' ? org.pinOrder : (org.folders.find((f) => f.id === where)?.order || []);
    const others = order.filter((x) => x !== k); const i = others.indexOf(s.key);
    M.organise({ kind: 'move', key: k, to: where, index: i < 0 ? undefined : i + (after ? 1 : 0) });
  };
  return b;
}
function clearDrop() { document.querySelectorAll('.drop-before, .drop-after, .drop-into').forEach((x) => x.classList.remove('drop-before', 'drop-after', 'drop-into')); }
function groupHead(id, name, count, opts = {}) {
  const head = el('button', 'group' + (collapsed[id] ? ' shut' : ''));
  head.type = 'button';
  head.append(iconEl('chevronDown', 12, 'chev')); // 12 px, at the right of the count (the clean layout, Dec 21, 2026)
  if (opts.icon) head.append(iconEl(opts.icon, 14));
  head.append(el('span', 'gname', name), el('span', 'count', String(count)));
  head.title = opts.title || name; head.dataset.group = id; // data-group: the palette finds a folder's heading by it
  head.onclick = () => { collapsed[id] = !collapsed[id]; M.setCollapsed(collapsed); renderSide(); };
  if (opts.menu) { head.oncontextmenu = (e) => { e.preventDefault(); if (!isPhone()) opts.menu(); }; longPress(head, opts.menu); }
  if (opts.dropTo) dropTarget(head, (k) => M.organise({ kind: 'move', key: k, to: opts.dropTo }));
  return head;
}
// A drop target for a dragged chat: highlights while a chat is over it, then runs `onDrop(key)`.
function dropTarget(node, onDrop) {
  node.ondragover = (e) => { if (!drag) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; clearDrop(); node.classList.add('drop-into'); };
  node.ondragleave = () => node.classList.remove('drop-into');
  node.ondrop = (e) => { e.preventDefault(); const k = drag; clearDrop(); if (k) onDrop(k); };
  return node;
}
// The New chat button says "Draft" too when the new chat has something unsent (in place of its Ctrl N hint).
function newDraftMark() {
  const b = $('#new'); if (!b) return;
  const on = hasDraft('new'); draftShown.set('new', on); let m = b.querySelector('.draft-mark'); const kb = b.querySelector('kbd');
  // the clean layout (Dec 21, 2026): New chat is an icon button; while the new chat holds unsent words a small dot sits on it (its word "Draft" stays for readers)
  if (on && !m) { m = el('span', 'draft-mark', 'Draft'); b.append(m); } else if (!on && m) m.remove();
  if (kb) kb.hidden = on;
  b.title = on ? 'New chat (Ctrl N): the new chat holds an unsent draft' : 'New chat (Ctrl N)';
}
// The list is kept between updates (Dec 1, 2026). Updates arrive every few seconds while anything works, and
// emptying the list replaced the row under the pointer: its hover flickered, its tooltip reset, and a click whose
// press and release fell either side of the rebuild never fired. Now each row, group head and button is kept with
// a signature of what it shows; an update reuses the element when the signature matches and builds a new one only
// when it changed, and a redraw waits while a pointer button is down inside the list.
const sideCache = new Map(); // id -> { sig, node }
let sideNext = null; // the ids kept by the render in progress
function kept(id, sig, build) {
  let c = sideCache.get(id);
  if (!c || c.sig !== sig) { c = { sig, node: build() }; sideCache.set(id, c); }
  sideNext.add(id); return c.node;
}
let pointerDown = false; // a mouse button is down inside the list
document.addEventListener('pointerdown', (e) => { if (e.target.closest && e.target.closest('#chats')) pointerDown = true; }, true);
const pointerUp = () => { if (!pointerDown) return; pointerDown = false; if (sideDirty && !drag) setTimeout(() => { if (sideDirty && !pointerDown && !drag) renderSide(); }, 0); }; // after the click has fired
document.addEventListener('pointerup', pointerUp, true);
document.addEventListener('pointercancel', pointerUp, true);
window.addEventListener('blur', () => pointerUp()); // the window lost focus with a button down: never leave the list frozen
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') pointerUp(); });
document.addEventListener('mousemove', (e) => { if (pointerDown && !e.buttons) pointerUp(); }); // a release we never heard (outside the window)
// The filter chips (All, Claude, Codex, Gemini, starred, archived): the chats the list may show. Used for titles and for messages.
const inFilter = (s) => (filter === 'all' || filter === 'star' || filter === 'archived' || s.engine === filter || (s.engine === 'mixed' && (s.engines || []).includes(filter)))
  && (filter !== 'star' || isStarred(s))
  && (filter === 'archived' ? isArchived(s) : !isArchived(s));
function renderSide() {
  if (drag || pointerDown) { sideDirty = true; return; }
  sideDirty = false;
  newDraftMark();
  const box = $('#chats'); const keep = box.scrollTop; sideNext = new Set(); const nodes = [];
  const add = (n) => { nodes.push(n); return n; };
  const rowFor = (s, where) => { const f = chatFacts(s, where); return kept('r:' + s.key, f.sig, () => chatRow(s, where, f)); };
  const headFor = (id, name, count, opts) => kept('h:' + id, JSON.stringify([id, name, count, !!collapsed[id], opts.icon || '', opts.title || '', !!opts.menu]), () => groupHead(id, name, count, opts));
  // the drop targets a dragged chat needs, shown only while dragging (stays at the top as the list scrolls)
  add(kept('bar', '', () => {
    const bar = el('div', 'dnd-bar');
    const pinT = el('div', 'dnd-target'); pinT.append(iconEl('pin', 14), el('span', null, 'Pin')); pinT.title = 'Drop a chat here to pin it';
    const folderT = el('div', 'dnd-target'); folderT.append(iconEl('folder', 14), el('span', null, 'New folder')); folderT.title = 'Drop a chat here to start a new folder with it';
    bar.append(dropTarget(pinT, (k) => M.organise({ kind: 'move', key: k, to: 'pinned' })), dropTarget(folderT, (k) => askFolder(k)));
    return bar;
  }));
  const q = query.toLowerCase();
  const match = (s) => (!s.worker || !!q) && !(s.seat && s.seat.made && !q) && inFilter(s) && (!q || /* a project's workers are in its panel; a search finds them */ titleOf(s).toLowerCase().includes(q) || s.cwd.toLowerCase().includes(q));
  const list = sessions.filter(match);
  const byKey = new Map(list.map((s) => [s.key, s]));
  const placed = new Set();

  // Needs you (Dec 18, 2026): chats waiting for an answer (a question, a permission or a plan open) and chats a usage limit
  // stopped, on top with counts. They are listed here and nowhere else until they are answered.
  const waitsOn = (s) => !!(s.asking || (s.project && s.project.waits)); // a question of its own, or a task of its project (Dec 24, 2026)
  const needs = filter === 'archived' ? [] : list.filter((s) => waitsOn(s) || s.limited).sort((a, b) => (waitsOn(b) ? 1 : 0) - (waitsOn(a) ? 1 : 0) || b.updated - a.updated);
  if (needs.length) {
    const nAsk = needs.filter(waitsOn).length; const nLim = needs.length - nAsk;
    const sub = [nAsk ? `${nAsk} waiting for your answer` : '', nLim ? `${nLim} stopped by a usage limit` : ''].filter(Boolean).join(', ');
    add(headFor('__needs', 'Needs you', needs.length, { icon: 'alert', title: sub }));
    if (!collapsed.__needs) { add(kept('needs-sub', sub, () => el('div', 'needs-sub', sub))); for (const s of needs) { add(rowFor(s, 'needs')); const cr = window.schedUI && s.limited && s.cont ? kept('cont:' + s.key, JSON.stringify([s.cont.on, s.cont.at]), () => window.schedUI.contRow(s)) : null; if (cr) add(cr); } } // "Continue at reset" under a limit row (Dec 18, 2026)
    for (const s of needs) placed.add(s.key);
  }
  // Pinned (in your order)
  const pinned = org.pinOrder.map((k) => byKey.get(k)).filter((s) => s && !placed.has(s.key));
  if (pinned.length) {
    add(headFor('__pinned', 'Pinned', pinned.length, { icon: 'pin', dropTo: 'pinned', title: 'Drag chats here to pin them' }));
    if (!collapsed.__pinned) for (const s of pinned) add(rowFor(s, 'pinned'));
    for (const s of pinned) placed.add(s.key);
  }
  // Your folders (in your order)
  for (const f of org.folders) {
    const items = f.order.map((k) => byKey.get(k)).filter(Boolean).filter((s) => !placed.has(s.key));
    add(headFor('__f_' + f.id, f.name, items.length, { icon: 'folder', dropTo: f.id, menu: () => M.folderMenu(f.id), title: 'Your folder. Drag chats in; right-click to rename or delete.' }));
    if (!collapsed['__f_' + f.id]) for (const s of items) add(rowFor(s, f.id));
    for (const s of items) placed.add(s.key);
  }
  // Everything else: one flat list (no project groups), newest first or in your own order.
  const rest = orderFlat(list.filter((s) => !placed.has(s.key)));
  if ((pinned.length || org.folders.length || org.listOrder) && rest.length) {
    add(kept('label', String(!!org.listOrder), () => {
      const lab = el('div', 'list-label'); lab.append(el('span', null, 'Chats'));
      if (org.listOrder) { const b = el('button', 'list-sort', 'Sort by newest'); b.type = 'button'; b.title = 'Put the chats in newest-first order once. After that they stay where they are: nothing moves unless you drag it.'; b.onclick = () => M.organise({ kind: 'sort', mode: 'recent' }); lab.append(b); }
      return lab;
    }));
  }
  const limit = flatLimit || (q || filter === 'star' ? 1e9 : 80);
  for (const s of rest.slice(0, limit)) add(rowFor(s, 'project'));
  if (rest.length > limit) add(kept('more', rest.length + '|' + limit, () => { const m = el('button', 'more-in', `Show ${rest.length - limit} more`); m.type = 'button'; m.onclick = () => { flatLimit = limit + 200; renderSide(); }; return m; }));
  if (!list.length) { const msg = sessions.length ? (filter === 'star' ? 'No starred chats yet. Right-click a chat to star it.' : filter === 'archived' ? 'Nothing archived.' : 'No chats match.') : 'Reading your chats...'; add(kept('empty', msg, () => el('div', 'side-empty', msg))); }
  $('#side').classList.toggle('searching', msgSearchOn()); // Dec 18, 2026: the list gets the room while you search
  if (msgSearchOn()) add(msgSection()); // Dec 18, 2026: "In messages", under the matching titles
  add(kept('newf', '', () => { const nf = el('button', 'more-in newf'); nf.type = 'button'; nf.append(iconEl('plus', 14), document.createTextNode('New folder')); nf.onclick = () => askFolder(); return dropTarget(nf, (k) => askFolder(k)); }));
  for (const id of [...sideCache.keys()]) if (!sideNext.has(id)) sideCache.delete(id); // gone from the list
  // reused rows are placed, not rebuilt; when nothing moved the list is left alone (moving a row restarts its animation)
  // only nodes that are out of place are moved; the rest stay attached (detaching a row restarts its animation and drops focus)
  nodes.forEach((n, i) => { if (box.children[i] !== n) box.insertBefore(n, box.children[i] || null); });
  while (box.children.length > nodes.length) box.lastElementChild.remove();
  box.scrollTop = keep;
  renderPicks(); // picked rows stay marked when the list is drawn again (Dec 20, 2026)
  renderAccounts();
  renderBrowsers();
  window.SideUI.filterDot(filter); // a filter other than All is on: a dot on the filter button (Dec 21, 2026, the clean layout)
}
// Accounts can be tucked away: the heading stays, with one small square per account in its colour.
let acctsDrawn = ''; // what the panel was last built from: the list is drawn every few seconds, the accounts seldom change (Dec 22, 2026)
function renderAccounts() {
  const facts = JSON.stringify([accounts, !!collapsed.__accounts, isPhone(), Math.floor(Date.now() / 60000)]); if (facts === acctsDrawn) return; acctsDrawn = facts; // (its clocks tick by themselves; the minute: a limit whose time came, "ends in 2 days")
  window.SideUI.renderStrip(accounts); // the footer's seat tokens (Dec 21, 2026, the clean layout); the full list is the popover below
  const tucked = !!collapsed.__accounts;
  $('#acct-toggle').classList.toggle('shut', tucked);
  $('#acct-count').textContent = accounts.length ? String(accounts.length) : '';
  const dots = $('#acct-dots'); dots.textContent = ''; dots.hidden = !tucked;
  if (tucked) for (const x of accounts) { const d = el('i', x.signedIn ? '' : 'off'); d.style.background = T.hueOf(x); d.title = x.label + (x.signedIn ? '' : ' (not signed in)'); dots.append(d); }
  const ab = $('#accounts'); ab.hidden = tucked; ab.textContent = '';
  for (const a of accounts) {
    const row = el('div', 'acct');
    // the engine name sits beside the email, so the usage rows get the full width for their reset times
    const nm = el('span', 'n'); const nl = el('span', 'nl');
    nl.append(el('span', 'nn', a.label), el('span', 's' + (a.signedIn ? '' : ' off'), a.byok ? (a.signedIn ? 'API key' : 'no key') : a.signedIn ? (ENGINE_NAME[a.engine] || a.engine) : 'sign in'));
    nm.append(nl);
    // a key account (Dec 5, 2026): no plan limits to show; its model and which agent runs it instead
    if (a.byok) nm.append(el('span', 'ucheck', `${a.name ? a.byok.model + ', ' : ''}through ${ENGINE_NAME[a.engine] || a.engine}, billed to your key`));
    const ub = usageBars(a.usage); if (ub) nm.append(ub);
    if (a.usage && a.usage.windows) {
      const fresh = !a.usage.failedAt || a.usage.failedAt < a.usage.at;
      const at = new Date(a.usage.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
      nm.append(fresh ? freshness('ucheck', a.usage.at, 'checked ') : el('span', 'ucheck stale', 'numbers from ' + at + '; last check ' + (/skipped/.test(a.usage.failReason || '') ? a.usage.failReason : 'failed')));
    }
    // its limit resets (Dec 8, 2026): "3 resets" held, the first to run out named when that is within a week; a click
    // opens them. Dimmed while none can be used this minute (for a moment after a use the others cool down).
    if (a.resets && a.resets.count > 0 && M.resets) {
      const days = a.resets.soonest ? (a.resets.soonest - Date.now()) / 86400e3 : Infinity;
      const usable = Number.isInteger(a.resets.usable) ? a.resets.usable : a.resets.count; // older counts: all usable
      const chip = el('button', 'reset-chip' + (days < 2 ? ' soon' : days < 7 ? ' week' : '') + (usable === 0 ? ' later' : ''));
      chip.type = 'button'; chip.append(iconEl('refresh', 11), el('span', null, `${a.resets.count} reset${a.resets.count === 1 ? '' : 's'}` + (days < 7 ? ', one ends ' + shortWhen(a.resets.soonest) : '')));
      chip.title = usable === 0 ? 'Limit resets this account holds. None can be used right now: open them to see why.'
        : usable < a.resets.count ? `Limit resets this account holds, ${usable} usable right now: see them, or use one` : 'Limit resets this account holds: see them, or use one';
      chip.onclick = (e) => { e.stopPropagation(); openResets(a.id); };
      nm.append(chip);
    }
    if (a.sameAs) { const w = el('span', 'same-warn', 'Same limits as ' + a.sameAs + ': probably the same login. Sign this one in again.'); w.title = 'Both logins report identical usage at the same time, so one of them is really the other account. Right-click > Sign in again.'; nm.append(w); }
    row.append(tokenFor(tokens.side, a, 26), nm);
    row.title = `${a.label}  (${a.engine === 'codex' ? 'Codex' : a.engine === 'antigravity' ? 'Gemini (Antigravity)' : 'Claude Code'}${a.main ? ', your normal login' : a.byok ? ', your API key' : ''})\nRight-click: ${a.byok ? 'change key or model' : 'sign in'}, remove`;
    row.oncontextmenu = (e) => { e.preventDefault(); if (!isPhone()) M.accountMenu(a.id); };
    row.addEventListener('click', () => { if (isPhone()) M.accountMenu(a.id); }); // the phone: a tap opens the account's menu
    row.ondblclick = () => M.accountMenu(a.id);
    ab.append(row);
  }
}
function select(key) { M.open(key); showScreen('chat'); }

// ---------- several chats at once (Dec 20, 2026) ----------
// Ctrl+click picks a chat or takes it out, Shift+click picks every chat from the last one picked (or the open one) to this
// one, and Select in a chat's menu starts it (the phone's way in). While chats are picked a click picks too, every row
// shows its box, and the bar under the list archives or deletes them together; right-click on a picked chat opens the
// menu for all of them. Esc lets go; Delete deletes them (it asks first, once, naming them).
const rowKeys =() => [...new Set([...document.querySelectorAll('#chats .chat')].map((b) => b.dataset.key))]; // list order, each once
function pickedKeys() { const order = rowKeys(); return [...picked].sort((a, b) => order.indexOf(a) - order.indexOf(b)); }
function togglePick(key) { if (picked.has(key)) picked.delete(key); else picked.add(key); pickAnchor = key; renderPicks(); }
function rangePick(key) {
  const order = rowKeys(); const from = order.indexOf(pickAnchor || (cur && cur.key)); const to = order.indexOf(key);
  if (from < 0 || to < 0) { togglePick(key); return; }
  for (const k of order.slice(Math.min(from, to), Math.max(from, to) + 1)) picked.add(k);
  pickAnchor = key; renderPicks();
}
function clearPicks() { if (!picked.size && !pickAnchor) return; picked.clear(); pickAnchor = null; renderPicks(); }
function renderPicks() {
  for (const k of [...picked]) if (!sessions.some((s) => s.key === k)) picked.delete(k); // deleted since
  const on = picked.size > 0; const box = $('#chats');
  box.classList.toggle('selecting', on);
  for (const b of box.querySelectorAll('.chat')) {
    const p = picked.has(b.dataset.key); b.classList.toggle('picked', p);
    if (on) b.setAttribute('aria-pressed', String(p)); else b.removeAttribute('aria-pressed');
    b.draggable = !isPhone() && !on;
  }
  const bar = $('#selbar'); if (bar) { bar.hidden = !on; $('#sb-n').textContent = String(picked.size); }
}
// the menu for a row: all the picked chats when it is one of them, else its own (and the picks are let go)
function rowMenu(key) {
  if (picked.size > 1 && picked.has(key) && M.chatsMenu) { M.chatsMenu(pickedKeys()); return; }
  if (picked.size && !picked.has(key)) clearPicks();
  M.chatMenu(key);
}
function deletePicked() { const keys = pickedKeys(); if (keys.length && M.deleteChats) M.deleteChats(keys).then((r) => { if (r && r.deleted) clearPicks(); }); }
if ($('#selbar')) {
  $('#sb-archive').onclick = () => { const keys = pickedKeys(); if (keys.length && M.archiveChats) M.archiveChats(keys).then((r) => { if (r && r.ok) clearPicks(); }); };
  $('#sb-delete').onclick = deletePicked;
  $('#sb-more').onclick = () => { if (picked.size && M.chatsMenu) M.chatsMenu(pickedKeys()); };
  $('#sb-x').onclick = clearPicks;
}
if (M.onSelectMode) M.onSelectMode((d) => { if (!d || d.clear) { clearPicks(); return; } if (d.key) { picked.add(d.key); pickAnchor = d.key; renderPicks(); } });
document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || (window.TMMenu && window.TMMenu.isOpen())) return;
  const t = e.target; const typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  if (e.key === 'Escape' && picked.size) { e.preventDefault(); clearPicks(); return; }
  if (e.key !== 'Delete' || typing || e.ctrlKey || e.altKey || e.metaKey) return;
  if (picked.size) { e.preventDefault(); deletePicked(); return; }
  const f = document.activeElement; // a chat row with the focus: that chat (it asks first)
  if (f && f.classList && f.classList.contains('chat') && f.dataset.key && M.deleteChat) { e.preventDefault(); M.deleteChat(f.dataset.key); }
});
if (window.TMMenu && M.onMenu) window.TMMenu.attach(M); // our own menu, in place of Windows' plain one (Dec 20, 2026)
$('#search').addEventListener('input', (e) => { query = e.target.value; renderSide(); msgSearchSoon(); });
// Enter opens the first chat shown: a title match, else the first message match
$('#search').addEventListener('keydown', (e) => { if (e.key !== 'Enter' || !query.trim()) return; const first = $('#chats .chat, #chats .msg-hit'); if (first) { e.preventDefault(); first.click(); } });
// ---------- search in the messages (Dec 18, 2026) ----------
// The box still filters titles. From two letters on, the words inside the chats are searched too (the hub's index,
// src/search.js) and the matches show under the titles as "In messages": the chat, who said it, when, and the
// snippet with the match marked. A click or Enter opens that chat. While the first index is built, its progress
// shows under the box.
const MSG_MIN = 2;
const msgSearchOn = () => !!M.searchChats && query.trim().length >= MSG_MIN;
function msgSearchSoon(now) {
  clearTimeout(MS.timer);
  if (!msgSearchOn()) { MS.seq += 1; MS.busy = false; MS.res = null; renderSide(); return; }
  MS.timer = setTimeout(runMsgSearch, now ? 0 : 250);
}
async function runMsgSearch() {
  if (!msgSearchOn()) return;
  const q = query.trim(); const seq = ++MS.seq; MS.busy = true; renderSide();
  let r;
  try { r = await M.searchChats(q); } catch (e) { r = { ok: false, state: 'error', message: 'Search did not answer. Try again in a moment.' }; }
  if (seq !== MS.seq) return; // a newer search is on its way
  MS.busy = false; MS.res = { q, ...(r || { ok: false, state: 'error', message: 'Search did not answer. Try again in a moment.' }) }; renderSide();
}
const nf = (n) => Number(n || 0).toLocaleString('en-US');
function renderSearchNote() { // "Indexing chats: 1,234 of 5,678", under the box, only while the index is being built
  const n = $('#search-note'); const b = MS.st.state === 'building' && MS.st.total > 0;
  n.hidden = !b; if (!b) return;
  n.textContent = `Indexing chats: ${nf(MS.st.done)} of ${nf(MS.st.total)}`;
  n.style.setProperty('--p', Math.min(100, Math.round(100 * MS.st.done / MS.st.total)));
}
if (M.onSearchStatus) M.onSearchStatus((st) => {
  const was = MS.st.state; MS.st = st || MS.st; renderSearchNote();
  if (msgSearchOn() && (was === 'building' || MS.st.state === 'building')) { // the answers change as the index grows: ask again now and then
    if (MS.st.state !== 'building' || Date.now() - MS.at > 4000) { MS.at = Date.now(); msgSearchSoon(true); }
  }
});
const hitWhen = (ts) => { const d = new Date(ts); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }); };
const hitWho = (h) => (h.role === 'user' ? 'You' : h.engine === 'mixed' ? 'Assistant' : ENGINE_NAME[h.engine] || 'Assistant');
function snippetNode(h) { // the snippet with the matched words in <mark>
  const sn = el('span', 'mh-snip'); const t = String(h.snippet || ''); let at = 0;
  for (const [s, e] of (h.hl || []).slice().sort((a, b) => a[0] - b[0])) { if (s < at || e > t.length) continue; if (s > at) sn.append(t.slice(at, s)); sn.append(el('mark', null, t.slice(s, e))); at = e; }
  if (at < t.length) sn.append(t.slice(at));
  return sn;
}
function hitRow(h) {
  const b = el('button', 'msg-hit'); b.type = 'button'; b.dataset.key = h.key;
  const top = el('span', 'mh-top'); top.append(el('span', 'emark ' + h.engine), el('span', 'mh-title', h.title), el('span', 'mh-when', hitWhen(h.ts)));
  const body = el('span', 'mh-body'); body.append(el('b', null, hitWho(h) + ': '), snippetNode(h));
  b.append(top, body);
  b.title = `${h.title}\n${hitWho(h)}, ${new Date(h.ts).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}`;
  b.onclick = () => select(h.key);
  return b;
}
function msgSection() {
  const r = MS.res; const q = query.trim();
  const hits = r && r.ok ? (r.results || []).filter((h) => { const s = sessions.find((x) => x.key === h.key); return !s || inFilter(s); }) : [];
  const sig = JSON.stringify([q, MS.busy, filter, r && { ok: r.ok, q: r.q, state: r.state, message: r.message, building: r.building, full: r.full, progress: r.progress, hits }, MS.st.state, MS.st.done, MS.st.total]);
  return kept('msgs', sig, () => {
    const box = el('div', 'msg-sect' + (MS.busy ? ' busy' : ''));
    const head = el('div', 'list-label'); head.append(el('span', null, 'In messages')); if (hits.length) head.append(el('span', 'msg-count', hits.length + (r.full ? '+' : '')));
    box.append(head);
    const note = (t, cls) => box.append(el('p', 'msg-note' + (cls ? ' ' + cls : ''), t));
    const quoted = '"' + (q.length > 40 ? q.slice(0, 40) + '...' : q) + '"';
    const indexing = r && r.building ? `Still indexing chats (${nf(r.progress && r.progress.done)} of ${nf(r.progress && r.progress.total)}): older chats may be missing.` : '';
    if (!r) note(MS.busy ? 'Searching messages...' : 'Type a little more to search inside the chats.');
    else if (!r.ok) note(r.message || 'Search did not work. Try again in a moment.', r.state === 'unavailable' ? 'off' : 'bad');
    else {
      for (const h of hits) box.append(hitRow(h));
      if (!hits.length && (r.results || []).length) note('The matches are in chats the filter above hides. Choose All to see them.');
      else if (!hits.length) note(r.building ? `Nothing found yet for ${quoted}. ${indexing}` : `No messages match ${quoted}.`);
      else if (indexing) note(indexing);
      if (r.full) note('Showing the first 50. Add a word, or a "quoted phrase", to narrow it.');
    }
    return box;
  });
}
setInterval(() => { if (msgSearchOn() && MS.st.state === 'building') msgSearchSoon(true); }, 5000); // keep the answers fresh while the first index builds
$('#filter').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  filter = b.dataset.f; for (const x of $('#filter').children) x.classList.toggle('on', x === b); renderSide();
});
$('#newf-btn').addEventListener('click', () => askFolder()); // New folder, on the search row (Dec 21, 2026; it was only at the foot of the list)
// chats can be dropped onto the plain list to leave Pinned or a folder
$('#chats').addEventListener('dragover', (e) => { if (drag) e.preventDefault(); });
$('#chats').addEventListener('drop', (e) => { if (!drag || e.defaultPrevented) return; e.preventDefault(); const k = drag; clearDrop(); M.organise({ kind: 'move', key: k, to: 'project' }); });

// ---------- new chat: pick who answers ----------
function renderSeats() {
  const box = $('#seats'); if ($('#welcome').hidden) return;
  box.textContent = '';
  for (const a of accounts) {
    const c = el('button', 'seat-card' + (prefs && prefs.accountId === a.id ? ' on' : '')); c.type = 'button';
    const l = T.left(a);
    const name = el('span', 'sc-name'); name.append(el('span', 'emark ' + a.engine), el('span', 'sc-nm', a.label));
    c.append(tokenFor(tokens.seats, a, 44), name);
    // the 5-hour and weekly windows: what is left and how long until each resets
    const ws = (a.usage && a.usage.windows) || [];
    const pick = [ws.find((w) => /^5-hour$/i.test(w.label)), ws.find((w) => /^weekly$/i.test(w.label))].filter(Boolean);
    const shown = pick.length ? pick : ws.slice(0, 2);
    if (!a.signedIn) c.append(el('span', 'sc-sub off', a.byok ? 'no key saved' : 'not signed in'));
    else if (a.byok) c.append(el('span', 'sc-sub', `Your API key, through ${ENGINE_NAME[a.engine] || a.engine}`));
    else if (!shown.length) c.append(el('span', 'sc-sub', ENGINE_NAME[a.engine] || a.engine));
    else {
      const g = el('span', 'sc-usage');
      for (const w of shown) { const left = leftOf(w); const r = el('span', 'sc-row' + levelOf(left)); r.append(el('span', 'sc-lab', w.short || w.label), el('span', 'sc-val', left == null ? '?' : left + '%'), resetCell(w, 'sc-reset')); g.append(r); }
      c.append(g);
    }
    c.title = `${a.label}, ${ENGINE_NAME[a.engine]}` + shown.map((w) => `\n${w.label}: ${leftOf(w) == null ? 'unknown' : leftOf(w) + '% left'}, resets ${resetWhen(w)}`).join('') + (l && l.stale ? '\n(the last check failed, so these numbers may be old)' : '');
    c.onclick = async () => { await M.setPrefs('new', { accountId: a.id }); $('#input').focus(); };
    box.append(c);
  }
}

// ---------- the chat ----------
const fmtDur = (ms) => { const s = Math.round(ms / 1000); if (s < 60) return s + 's'; const m = Math.round(s / 60); return m < 60 ? m + 'm' : `${Math.floor(m / 60)}h ${m % 60}m`; };
// Tool names as people read them: the app's own chat tools by what they do, other MCP tools by name
// and server ("navigate (Chrome)"), Claude Code's own tools as they are (Bash, Read, Edit).
const TM_TOOL = { send_message: 'Message a chat', start_chat: 'Start a chat', list_chats: 'List chats', search_chats: 'Search chats', read_chat: 'Read a chat', send_user_file: 'Show files', run_agent: 'Ask another agent',
  browser_list: 'List browsers', browser_open: 'Open page', browser_read: 'Read page', browser_screenshot: 'Screenshot', browser_click: 'Click', browser_type: 'Type', browser_keys: 'Press keys', browser_scroll: 'Scroll', browser_close: 'Close tab', browser_wait: 'Wait for page', browser_find: 'Find on page', browser_hover: 'Hover', browser_drag: 'Drag', browser_select: 'Choose option', browser_upload: 'Upload file', browser_nav: 'Back, forward, reload', browser_dialog: 'Answer dialog', browser_console: 'Console messages', browser_network: 'Network requests', browser_js: 'Run JavaScript', browser_batch: 'Several steps' };
function niceTool(name) {
  const n = String(name || 'step');
  const dotted = /^tasmeer_multi\.(\w+)$/.exec(n); // how some Codex versions name an MCP tool
  if (dotted) return TM_TOOL[dotted[1]] || dotted[1].replace(/_/g, ' ');
  const parts = n.split('__');
  if (parts[0] !== 'mcp' || parts.length < 3) return n;
  const server = parts[1]; const tool = parts.slice(2).join('__');
  if (server === 'tasmeer_multi') return TM_TOOL[tool] || tool.replace(/_/g, ' ');
  return tool.replace(/_/g, ' ') + ' (' + (/chrome/i.test(server) ? 'Chrome' : server.replace(/[_-]+/g, ' ')) + ')';
}
// "Worked for 15m" (when the chat file has times), else "6 steps"; the list itself is built on first open.
// Thinking folds in with its steps; a stretch of only thinking reads "Thought for 8s".
function renderTools(p) {
  const list = p.list; const tools = list.filter((x) => !x.thinking);
  const d = el('details', 'steps'); const s = el('summary');
  s.append(iconEl('chevronRight', 14));
  const dur = p.start && p.end && p.end > p.start ? p.end - p.start : 0;
  if (!tools.length) {
    s.append(el('span', 'sum-text', dur >= 1000 ? 'Thought for ' + fmtDur(dur) : 'Thought'));
    s.title = 'What it thought before answering (click to read)';
  } else if (tools.length === 1) {
    s.append(el('span', 'sum-name', niceTool(tools[0].name)));
    if (tools[0].detail) s.append(el('span', 'sum-text sum-tool', midClip(tools[0].detail, 80)));
    s.title = `${niceTool(tools[0].name)} ${tools[0].detail || ''}`.trim();
  } else {
    s.append(el('span', 'sum-text', dur >= 1000 ? 'Worked for ' + fmtDur(dur) : `${tools.length} steps`));
    if (dur >= 1000) s.append(el('span', 'sum-count', `${tools.length} steps`));
    s.title = [...new Set(tools.map((x) => niceTool(x.name)))].join(', ');
  }
  d.append(s);
  d.addEventListener('toggle', () => {
    if (!d.open || d.querySelector('.tool-list')) return;
    const box = el('div', 'tool-list');
    for (const x of list) {
      if (x.thinking) { box.append(thoughtNode(x.text)); continue; }
      const r = el('div', 'tool'); const sp = el('span', null, midClip(x.detail)); sp.title = x.detail || ''; r.append(el('b', null, niceTool(x.name)), sp); box.append(r);
    }
    d.append(box);
  });
  return d;
}
// One stretch of thinking: plain words, muted; a long one shows its first lines until you ask for all.
function thoughtNode(text) {
  const t = String(text || '').trim(); const n = el('div', 'thought'); n.append(el('div', 'thought-text', t));
  if (t.length > 420 || (t.match(/\n/g) || []).length > 4) {
    n.classList.add('clamped');
    const more = el('button', 'thought-more', 'Show all'); more.type = 'button';
    more.onclick = () => { const c = n.classList.toggle('clamped'); more.textContent = c ? 'Show all' : 'Show less'; };
    n.append(more);
  }
  return n;
}
// ---------- chats talking to each other ----------
// A message from another chat starts with the app's header line; it reads as "From <that chat>".
const RELAY_RE = /^\[Tasmeer Multi: (message|reply) from the chat "([^"\n]*)" \(([^)\n]*)\)([^\]\n]*)\]\s*/;
const SCHED_RE = /^\[Tasmeer Multi: Scheduled: ([^\]\n]*)\]\s*/; // a message a schedule sent (Dec 18, 2026)
function relayOf(text) {
  const sc = SCHED_RE.exec(String(text || '')); if (sc) return { kind: 'scheduled', title: sc[1], key: '', body: String(text).slice(sc[0].length) };
  const m = RELAY_RE.exec(String(text || '')); return m ? { kind: m[1], title: m[2], key: m[3], body: String(text).slice(m[0].length) } : null;
}
const chatByRef = (ref) => { const r = String(ref || '').trim(); if (!r) return null; const low = r.toLowerCase(); return sessions.find((s) => s.key === r) || sessions.find((s) => titleOf(s).toLowerCase() === low) || null; };
function relayFrom(rel) { // the label over a message another chat sent
  if (rel.kind === 'scheduled') { const l = el('span', 'relay-from sched-from'); l.append(iconEl('clock', 13), el('span', null, 'Scheduled: ' + rel.title)); l.title = 'Sent by a schedule, not typed by you'; return l; }
  const b = el('button', 'relay-from'); b.type = 'button';
  b.append(iconEl('incoming', 13), el('span', null, (rel.kind === 'reply' ? 'Reply from ' : 'From ') + rel.title));
  const s = chatByRef(rel.key);
  if (s) { b.title = 'Open that chat'; b.onclick = () => M.open(s.key); } else { b.disabled = true; b.title = 'That chat is not in the list'; }
  return b;
}
function renderRelay(p) { // a message this chat sent another chat, or a chat it started
  const r = p.relay; const box = el('div', 'relay-out');
  const target = r.kind === 'send' ? chatByRef(r.to) : (r.to ? chatByRef(r.to) : null);
  const head = el(target ? 'button' : 'div', 'relay-head');
  if (target) { head.type = 'button'; head.title = 'Open that chat'; head.onclick = () => M.open(target.key); }
  head.append(iconEl('forward', 13), el('span', 'relay-label', r.kind === 'start' ? 'Started a new chat' + (r.to ? `: ${r.to}` : '') : 'Sent to ' + (target ? titleOf(target) : r.to || 'another chat')));
  if (r.reportBack) head.append(el('span', 'relay-meta', 'its reply comes back here'));
  box.append(head);
  if (r.text) box.append(el('div', 'relay-text', r.text));
  return box;
}
// ---------- files a run showed you, questions it asked, plans it proposed (from the chat file) ----------
const IMG = /\.(png|jpe?g|gif|webp|bmp|svg)$/i;
const fileUrl = (p) => 'file:///' + String(p).replace(/\\/g, '/').split('/').map((s, i) => (i === 0 && /^[A-Za-z]:$/.test(s) ? s : encodeURIComponent(s))).join('/');
// Files you attached (Nov 25, 2026): the app sends their paths after your words ("Attached file(s) (open
// from these paths):" and a "- path" line each), so Claude, Codex or Gemini can open them. In the chat they
// show as the files themselves, as the Claude app shows them: pictures whole above your words, other files
// as small cards; a click opens one.
const ATTACHED = /\n*Attached files? \(open from these paths\):\n((?:- [^\n]+\n?)+)\s*$/;
function splitAttached(text) {
  const t = String(text || ''); const m = ATTACHED.exec(t);
  if (!m) return { text: t, files: [] };
  const files = m[1].split('\n').map((l) => l.replace(/^- /, '').trim()).filter(Boolean);
  let rest = t.slice(0, m.index).trim();
  if (/^Look at the attached files?\.$/.test(rest)) rest = ''; // the app's own words when you sent only files
  return { text: rest, files };
}
function attachedNode(files) {
  const row = el('div', 'sent-files');
  for (const f of files) {
    const name = f.split(/[\\/]/).pop().replace(/^\d{10,}-[0-9a-f]{6,}-/, ''); // a pasted picture's saved name starts with a time and an id
    const ext = (name.includes('.') ? name.split('.').pop() : '').toUpperCase().slice(0, 5) || 'FILE';
    const card = (missing) => {
      const c = el('button', 'sent-file' + (missing ? ' missing' : '')); c.type = 'button';
      c.title = f + (missing ? '\n(not on this PC any more)' : '\nClick to open');
      c.append(el('span', 'file-ext', ext), el('span', 'file-name', name)); c.onclick = () => { if (!M.openFile) return; if (IMG.test(f)) showPicture(f); else M.openFile(f); };
      return c;
    };
    if (IMG.test(f)) {
      const im = document.createElement('img'); im.className = 'sent-img'; im.alt = name; im.title = name + '\nClick to see it bigger';
      im.loading = 'lazy'; im.src = fileUrl(f); im.onclick = () => showPicture(f); im.onerror = () => im.replaceWith(card(true));
      row.append(im);
    } else row.append(card(false));
  }
  return row;
}
// A message of yours as the chat shows it: what you attached, then your words (cls: its bubble's classes)
function userNodes(text, cls) {
  { const jw = window.TMJam && window.TMJam.wakeNode(text); if (jw) return jw.direct ? [jw.node, ...userNodes(jw.direct, cls)] : [jw.node]; }
  const a = splitAttached(text); const out = [];
  if (a.files.length) out.push(attachedNode(a.files));
  if (a.text || !a.files.length) { const m = el('div', cls, a.text.length > 6000 ? a.text.slice(0, 6000) + '\n...' : a.text); m.dataset.fit = ''; out.push(m); }
  return out;
}
function renderFiles(p) {
  const box = el('div', 'files');
  if (p.caption) box.append(el('div', 'files-cap', p.caption));
  const row = el('div', 'files-row');
  for (const f of p.files) {
    const name = f.split(/[\\/]/).pop(); const ext = (name.includes('.') ? name.split('.').pop() : '').toUpperCase().slice(0, 5) || 'FILE';
    const isImg = IMG.test(f); const card = el('div', 'fcard' + (isImg ? ' img' : '')); card.title = f;
    if (isImg) {
      const im = document.createElement('img'); im.className = 'fthumb'; im.alt = name; im.loading = 'lazy'; im.src = fileUrl(f);
      im.onerror = () => { card.classList.remove('img'); card.classList.add('missing'); im.replaceWith(el('span', 'file-ext', ext)); };
      im.onclick = () => { if (M.openFile) showPicture(f); }; card.append(im);
    } else card.append(el('span', 'file-ext', ext));
    const info = el('div', 'finfo'); info.append(el('span', 'file-name', name), el('span', 'file-meta', f.split(/[\\/]/).slice(0, -1).join('\\')));
    const acts = el('div', 'facts');
    const open = el('button', 'ghost-btn', 'Open'); open.type = 'button'; open.onclick = () => (isImg ? showPicture(f) : M.openFile(f));
    const show = el('button', 'ghost-btn', 'Show in folder'); show.type = 'button'; show.onclick = () => M.revealFile(f);
    open.hidden = !M.openFile; show.hidden = !M.revealFile; // the phone: the file is on the server
    acts.append(open, show); info.append(acts); card.append(info); row.append(card);
  }
  box.append(row); return box;
}
// ---------- a picture, inside the app ----------
// A click on a picture opens it here, over the chat, instead of in the Windows Photos app (Nov 26, 2026).
// Fitted to the window and never blown up past its own size; a click on it shows it at actual size, another
// fits it again. Esc, Close or a click outside the picture closes it. Other files still open outside.
let viewerPath = '';
function showPicture(p) {
  const v = $('#viewer'); const im = $('#viewer-img'); const miss = $('#viewer-missing');
  viewerPath = String(p || '');
  v.classList.remove('actual'); miss.hidden = true; im.hidden = false;
  im.onerror = () => { im.hidden = true; im.removeAttribute('src'); miss.hidden = false; };
  im.src = fileUrl(viewerPath);
  $('#viewer-name').textContent = viewerPath.split(/[\\/]/).pop().replace(/^\d{10,}-[0-9a-f]{6,}-/, ''); // a pasted picture's saved name starts with a time and an id
  v.hidden = false; $('#viewer-close').focus();
}
function closePicture() {
  const v = $('#viewer'); if (v.hidden) return;
  v.hidden = true; $('#viewer-img').removeAttribute('src'); viewerPath = ''; input.focus();
}
$('#viewer-close').addEventListener('click', closePicture);
$('#viewer-folder').addEventListener('click', () => { if (viewerPath) M.revealFile(viewerPath); });
$('#viewer').addEventListener('click', (e) => {
  if (e.target === $('#viewer-img')) { $('#viewer').classList.toggle('actual'); return; }
  if (!e.target.closest('.viewer-bar')) closePicture();
});
// first in line for Esc (capture), so a menu or the message box does not take it while a picture is open
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#viewer').hidden) { e.preventDefault(); e.stopImmediatePropagation(); closePicture(); } }, true);
function renderAsked(p) { // what Claude asked you and what you chose
  const pending = cur && lives[cur.key] && lives[cur.key].ask;
  if (!p.answered && pending) return null; // it is on screen as a live card right now
  const pairs = new Map((p.answered && p.answered.pairs) || []);
  const qs = p.questions.length ? p.questions : [...pairs.keys()].map((q) => ({ question: q }));
  const box = el('div', 'asked');
  for (const q of qs) {
    const row = el('div', 'asked-row'); row.append(el('span', 'asked-mark', '?'));
    const qa = el('div', 'asked-qa'); qa.append(el('div', 'asked-q', q.question));
    const a = pairs.get(q.question);
    qa.append(el('div', 'asked-a' + (a ? '' : ' none'), a || (p.answered ? (p.answered.skipped ? 'You skipped this question' : 'Answered') : 'Not answered')));
    row.append(qa); box.append(row);
  }
  return box;
}
function renderPlan(p) {
  const d = el('details', 'steps'); const s = el('summary'); s.append(iconEl('chevronRight', 14), el('span', 'sum-text', 'Proposed a plan')); d.append(s);
  d.addEventListener('toggle', () => { if (!d.open || d.querySelector('.plan-body')) return; const b = el('div', 'body plan-body'); b.innerHTML = window.renderMarkdown(p.text); d.append(b); });
  return d;
}

// ---------- what a run asks you right now: a question, a permission, a plan ----------
// The card is kept between redraws (the live box redraws often), so a half-typed answer survives.
const askCards = new Map(); // ask id -> card
function askCard(key, live) {
  const a = live.ask; let card = askCards.get(a.id); if (card) return card;
  card = el('div', 'ask-card'); card.dataset.fit = '';
  const err = el('div', 'ask-err'); err.hidden = true;
  const reply = async (r, lock = true) => {
    if (lock) { card.classList.add('sent'); card.querySelectorAll('button, input').forEach((x) => { x.disabled = true; }); }
    const ok = await M.answer(key, a.id, r);
    if (!ok) { card.classList.remove('sent'); card.querySelectorAll('button, input').forEach((x) => { x.disabled = false; }); err.textContent = 'Could not send your answer: this run may have ended.'; err.hidden = false; }
  };
  if (a.kind === 'question') buildQuestions(card, a, reply);
  else if (a.kind === 'plan') buildChoice(card, a, reply, 'Plan ready for your OK', 'Keep planning', 'Approve plan');
  else if (a.kind === 'site') buildSite(card, a, reply);
  else buildChoice(card, a, reply, `Wants to use ${a.tool}`, 'Deny', 'Allow');
  card.append(err);
  askCards.set(a.id, card); if (askCards.size > 30) askCards.delete(askCards.keys().next().value);
  return card;
}
function buildQuestions(card, a, reply) {
  const qs = (a.input && a.input.questions) || [];
  const picks = qs.map(() => new Set()); const other = qs.map(() => '');
  const submit = el('button', 'primary', qs.length > 1 ? 'Send answers' : 'Send answer'); submit.type = 'button'; submit.disabled = true;
  const ready = () => qs.length > 0 && qs.every((q, i) => picks[i].size || other[i].trim());
  const send = () => {
    if (!ready()) return;
    const answers = {};
    qs.forEach((q, i) => { const chosen = [...picks[i]]; if (other[i].trim()) chosen.push(other[i].trim()); answers[q.question] = chosen.join(', '); });
    reply({ decision: 'allow', answers });
  };
  qs.forEach((q, i) => {
    const box = el('div', 'ask-q');
    if (q.header) box.append(el('div', 'ask-head', q.header));
    box.append(el('div', 'ask-text', q.question));
    const opts = el('div', 'ask-opts' + (q.multiSelect ? ' multi' : ''));
    const inp = el('input', 'ask-other'); inp.placeholder = q.multiSelect ? 'Add your own answer' : 'Or type your own answer'; inp.spellcheck = true;
    (q.options || []).forEach((o) => {
      const b = el('button', 'ask-opt'); b.type = 'button';
      b.append(el('span', 'ask-mark'), el('span', 'ask-label', o.label)); if (o.description) b.append(el('span', 'ask-desc', o.description));
      b.onclick = () => {
        if (q.multiSelect) { if (picks[i].has(o.label)) picks[i].delete(o.label); else picks[i].add(o.label); b.classList.toggle('on', picks[i].has(o.label)); }
        else {
          picks[i].clear(); picks[i].add(o.label); other[i] = ''; inp.value = '';
          opts.querySelectorAll('.ask-opt').forEach((x) => x.classList.toggle('on', x === b));
          if (qs.length === 1) { send(); return; } // one question, one choice: answered with one click
        }
        submit.disabled = !ready();
      };
      opts.append(b);
    });
    inp.oninput = () => { other[i] = inp.value; if (!q.multiSelect && inp.value.trim()) { picks[i].clear(); opts.querySelectorAll('.ask-opt').forEach((x) => x.classList.remove('on')); } submit.disabled = !ready(); };
    inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } };
    box.append(opts, inp); card.append(box);
  });
  const row = el('div', 'ask-actions');
  const skip = el('button', 'ghost-btn', 'Skip'); skip.type = 'button'; skip.title = 'Let it carry on without your answer';
  skip.onclick = () => reply({ decision: 'deny' });
  submit.onclick = send;
  row.append(skip, submit); card.append(row);
}
function buildSite(card, a, reply) { // the app asks: may this chat use a site it has not used yet (Dec 2, 2026)
  const box = el('div', 'ask-q'); box.append(el('div', 'ask-text', `${a.who || 'Claude'} wants to use ${a.site} in ${a.label}`));
  const row = el('div', 'ask-actions');
  const no = el('button', 'ghost-btn', "Don't allow"); no.type = 'button'; no.onclick = () => reply({ decision: 'deny' });
  const chat = el('button', 'ghost-btn', 'Allow for this chat'); chat.type = 'button'; chat.title = 'This chat may use the site until Tasmeer Multi restarts.'; chat.onclick = () => reply({ decision: 'allow', answer: 'chat' });
  const always = el('button', 'primary', 'Always allow'); always.type = 'button'; always.title = `Every chat may use ${a.site} in ${a.label}. Remove it later in the Browsers panel.`; always.onclick = () => reply({ decision: 'allow', answer: 'always' });
  row.append(no, chat, always); card.append(box, row);
}
function buildChoice(card, a, reply, title, noLabel, yesLabel) { // a permission prompt or a plan approval
  const box = el('div', 'ask-q'); box.append(el('div', 'ask-text', title));
  if (a.kind === 'plan') { const b = el('div', 'body ask-plan'); b.innerHTML = window.renderMarkdown(String(a.input.plan || '')); box.append(b); }
  else if (a.detail || a.input) { const d = el('div', 'ask-detail', a.detail || JSON.stringify(a.input, null, 2).slice(0, 1500)); box.append(d); }
  const why = el('input', 'ask-other'); why.placeholder = a.kind === 'plan' ? 'What to change (optional)' : 'Why not, or what to do instead (optional)';
  const row = el('div', 'ask-actions');
  const no = el('button', 'ghost-btn', noLabel); no.type = 'button'; no.onclick = () => reply({ decision: 'deny', message: why.value });
  const yes = el('button', 'primary', yesLabel); yes.type = 'button'; yes.onclick = () => reply({ decision: 'allow' });
  row.append(no, yes); card.append(box, why, row);
}

// The message list is built once per chat. New messages only redraw the last block, and the
// "is working" box redraws alone, so a long chat does not get rebuilt on every update.
// Who wrote a reply in a mixed chat: the engine's mark, the model, the account.
function whoLine(w) {
  const d = el('div', 'turn-who');
  // a GPT model by Codex's own name for it, as the model picker shows it ("GPT-6-Sol")
  const listed = w.engine === 'codex' && w.model ? (accounts.flatMap((a) => (a.engine === 'codex' && a.models && a.models.options) || []).find((o) => o.value === w.model) || {}).label : '';
  const model = w.model ? listed || niceModel(w.model) : '';
  const name = w.engine === 'codex' ? (model ? model + ' (Codex)' : 'GPT (Codex)') : 'Claude' + (model ? ' ' + model.replace(/^Claude /, '') : '');
  d.append(el('span', 'emark ' + w.engine), el('span', 'tw-name', name));
  if (w.account) d.append(el('span', 'tw-acct', w.account));
  return d;
}
function partNode(p) { // one piece of a reply: steps, files, a question, a plan, a message to a chat, or words
  if (p.kind === 'tools') return renderTools(p);
  if (p.kind === 'files') return renderFiles(p);
  if (p.kind === 'ask') return renderAsked(p);
  if (p.kind === 'plan') return renderPlan(p);
  if (p.kind === 'relay') return renderRelay(p);
  if (p.kind === 'stopped') return el('div', 'stopped-note', 'Stopped here (a new message or Stop ended this turn)'); // Claude Code's "No response requested.", said quietly
  const d = el('div', 'body'); d.innerHTML = window.renderMarkdown(p.text); return d;
}
function blockNode(b, mixedChat = !!(cur && cur.engine === 'mixed')) { // mixedChat: a side chat passes true (it is one)
  if (b.kind === 'post') return window.TMJam ? window.TMJam.postNode(b) : el('div', 'note-row blk', b.post.text); // a message on a jam's page (Dec 31, 2026)
  if (b.kind === 'note') {
    if (b.voice) { // a line the Antigravity voice assistant spoke
      const n = el('div', 'voice-line blk'); n.append(iconEl('speaker', 15));
      const t = el('span', 'vl-text', String(b.text).replace(/^Voice replied:\s*"?/, '').replace(/"$/, ''));
      if (b.ts) t.append(el('span', 'vl-who', 'voice, ' + when(b.ts)));
      n.append(t); return n;
    }
    const n = el('div', 'note-row blk'); const s = el('span', 'note', b.text);
    if (b.ts) s.append(document.createTextNode(', ' + when(b.ts)));
    n.append(s); return n;
  }
  if (b.kind === 'user') {
    const jw = window.TMJam && window.TMJam.wakeNode(b.text); if (jw && !jw.direct) { const w = el('div', 'user-wrap blk jam-in'); w.append(jw.node); return w; } // the jam woke this chat: one quiet line (Dec 31, 2026)
    const rel = relayOf(b.text); const text = jw ? jw.direct : rel ? rel.body : b.text;
    const w = el('div', 'user-wrap blk' + (rel ? ' relay-in' : '')); if (jw) w.append(jw.node);
    if (rel) w.append(relayFrom(rel));
    w.append(...userNodes(text, 'msg user'));
    const via = rel || b.midRun ? '' : b.via; // a message from another chat says so above it, not "sent from headless"
    const told = b.caughtUp ? 'with what the other agent did since' : ''; // a mixed chat: the app passed the other engine's turns along
    { // Dec 21, 2026 (the clean layout): the time and Copy under your message, shown on hover (always on the phone)
      const words = [b.ts ? when(b.ts) : '', b.midRun ? 'sent while it worked' : via ? 'sent from ' + via : '', told].filter(Boolean).join(', ');
      const st = el('div', 'stamp'); if (words) st.append(el('span', 'stamp-text', words));
      if (told) st.title = 'Tasmeer Multi put a short account of the turns this agent did not see in front of your message';
      if (String(text || '').trim()) { const c = el('button', 'icon-btn reply-copy user-copy'); c.type = 'button'; c.title = 'Copy your message'; c.setAttribute('aria-label', 'Copy your message'); c.append(iconEl('copy', 14)); c._text = String(text); st.append(c); }
      if (st.childNodes.length) w.append(st);
    }
    if (window.cpUI && !b.midRun && arguments.length < 2) window.cpUI.mark(w, b.ts); // (a side chat passes 2 arguments: it has no copies of its own) // "Rewind to here" on a message that has a saved copy (checkpoints, Dec 18, 2026)
    return w;
  }
  const box = el('div', 'msg assistant blk'); box.dataset.fit = '';
  if (b.who && mixedChat) box.append(whoLine(b.who)); // a chat Claude and GPT share: who wrote this reply
  for (const p of b.parts) { const n = partNode(p); if (n) box.append(n); }
  const texts = b.parts.filter((p) => p.kind === 'text' && p.text).map((p) => p.text);
  if (b.ts || texts.length) {
    const meta = el('div', 'reply-meta');
    if (b.ts) { const t = el('time', null, when(b.ts)); t.title = new Date(b.ts).toLocaleString(); meta.append(t); }
    if (texts.length) { const c = el('button', 'icon-btn reply-copy'); c.type = 'button'; c.title = 'Copy this reply'; c.append(iconEl('copy', 14)); c._text = texts.join('\n\n'); meta.append(c); }
    box.append(meta);
  }
  return box;
}
let landed = null; // the last message sent from here that already landed on screen
const pend = {}; // key -> { user, appended }: how much of the chat had arrived when your message was sent
const queues = {}; // key -> messages waiting for that chat to be free: [{ id, text, by, from, at }]
// ---------- the run going on in the open chat ----------
// A run is one unit at the bottom of the chat (Nov 24, 2026). Before, every step that reached the chat
// file was drawn above the "is working" line as if the reply were finished, while the line showed that
// same step again, or nothing once Claude had written a word, so the line sat between its own steps.
// Now everything the run did stays under its line,
// in order, and the last line always says what it is doing right now.
// Where the run's own items start in the chat: just after its message, or at its first newer item when
// its message is not in the file (yet). null when no run is going here.
function liveTurnStart(k) {
  const live = lives[k]; if (!live || live.done || live.error || !cur || cur.key !== k) return null;
  // one clock (this PC) for the run's start and the file's times; a queued message starts 0.3 s after the
  // last reply ended, so only a hair of slack, or that reply would jump into the new run's box
  // a Dot's message carries ChatGPT's own time (userAt): its clock may differ from this PC's by a second or two
  const items = cur.items; const t0 = Math.min(live.startedAt || 0, live.userAt || Infinity) - 250;
  let lastU = -1; for (let i = items.length - 1; i >= 0; i -= 1) if (items[i].role === 'user') { lastU = i; break; }
  // its time decides when it has one ("continue" sent twice must not match the older one); else its words
  if (lastU >= 0) { const u = items[lastU]; const t = tsOf(u); if (t ? t >= t0 : !!live.user && u.text.trim() === live.user.trim()) return lastU + 1; }
  for (let i = lastU + 1; i < items.length; i += 1) { const t = tsOf(items[i]); if (t && t >= t0) return i; }
  return null;
}
const histItems = () => { const s = cur ? liveTurnStart(cur.key) : null; return s == null ? cur.items : cur.items.slice(0, s); };
// The run's steps and words so far, kept between redraws (they only change when the chat file grows),
// with any fold you opened still open.
let turnCache = null; // { key, sig, node }
function turnNode(k, items, running) {
  const sig = k + '|' + items.length + '|' + running.join(',') + '|' + (items.length ? items[items.length - 1].ts || '' : '');
  if (turnCache && turnCache.key === k && turnCache.sig === sig) return turnCache.node;
  const open = turnCache && turnCache.key === k ? [...turnCache.node.querySelectorAll('details')].map((x) => x.open) : [];
  const node = el('div', 'turn'); const skip = new Set(running);
  const shown = items.filter((it) => !(it.role === 'tool' && it.id && skip.has(it.id))); // a step still running is the activity line
  for (const b of groupItems(shown)) {
    if (b.kind === 'assistant') for (const p of b.parts) { const n = partNode(p); if (n) node.append(n); }
    else if (b.kind === 'note') node.append(blockNode(b));
  }
  [...node.querySelectorAll('details')].forEach((x, i) => { if (open[i]) x.open = true; });
  turnCache = { key: k, sig, node };
  return node;
}
// "23s", "4m 05s", "1h 02m": a run's clock, ticking every second.
const runClock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); if (s < 60) return s + 's'; const m = Math.floor(s / 60); if (m < 60) return `${m}m ${String(s % 60).padStart(2, '0')}s`; return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`; };
const runMeta = (live) => (live.steps ? `${live.steps} step${live.steps === 1 ? '' : 's'}` : '');
const lastWords = (t, n) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? '…' + s.slice(-n) : s; };
// What it is doing right now, always shown while it works.
function activityNodes(live, k = cur && cur.key) { // k: the chat it is for (the side panel passes its own)
  const a = el('div', 'activity'); const out = [a];
  a.append(liveMark(live.engine || (cur && cur.engine)));
  const run = (live.running || []).filter(Boolean); const ph = live.phase || 'starting';
  const hs = (live.helpers || []).filter(Boolean); const hsLive = hs.filter((h) => !h.done); // run_agent's helpers: one line each, below
  const bg = k ? agentView(k).running.length : 0; // helper agents working in the background
  if (ph === 'tool' && run.length) {
    const st = run[0]; const say = toolSay(st);
    if (hsLive.length) a.append(el('span', 'act-verb', 'Waiting for'), el('span', 'act-name', `${hsLive.length} agent${hsLive.length === 1 ? '' : 's'}`));
    else { a.append(el('span', 'act-verb', say.verb)); if (say.name) a.append(el('span', 'act-name', say.name)); }
    const det = hsLive.length ? '' : say.detail;
    if (det) { const d = el('span', 'act-detail', midClip(det, 90)); d.title = st.detail || det; a.append(d); }
    if (run.length > 1) a.append(el('span', 'act-more', `+${run.length - 1} more`));
    for (const h of hs) { // a helper from run_agent: who, its task, and the step it is on (or done)
      const s = el('div', 'activity sub helper' + (h.done ? ' done' : ''));
      s.append(el('span', 'act-hook', '↳'), el('span', 'act-name', h.who));
      const t = el('span', 'act-task', h.task); t.title = h.task; s.append(t);
      const now = h.done ? (h.error ? 'stopped' : `done, ${h.steps} step${h.steps === 1 ? '' : 's'}`) : h.step ? niceTool(h.step) : 'starting';
      s.append(el('span', 'act-more', now));
      if (!h.done && h.detail) { const d = el('span', 'act-detail', midClip(h.detail, 56)); d.title = h.detail; s.append(d); }
      out.push(s);
    }
    if (!hs.length && live.sub && !live.sub.done) { // a helper agent's own step, under its Agent step
      const s = el('div', 'activity sub'); s.append(el('span', 'act-hook', '↳'), el('span', 'act-name', niceTool(live.sub.name)));
      if (live.sub.detail) { const d = el('span', 'act-detail', midClip(live.sub.detail, 80)); d.title = live.sub.detail; s.append(d); }
      if (live.subSteps > 1) s.append(el('span', 'act-more', `${live.subSteps} steps inside`));
      out.push(s);
    }
  } else if (ph === 'resting') { a.classList.add('words', 'rest'); a.append(el('span', 'act-verb', restWords(live.until))); } // GPT asleep inside its turn (Dec 31, 2026): calm, no motion
  else if (!run.length && bg && ph !== 'thinking' && ph !== 'writing' && ph !== 'preparing') a.append(el('span', 'act-verb', 'Waiting for'), el('span', 'act-name', `${bg} agent${bg === 1 ? '' : 's'}`));
  else if (ph === 'setup') { a.classList.add('words'); a.append(el('span', 'act-verb', live.setup || 'Setting up the worktree...')); } // a new chat in its own worktree, before its first message (Dec 18, 2026)
  else if (ph === 'preparing') { a.append(el('span', 'act-verb', 'Writing a step')); if (live.prep) a.append(el('span', 'act-name', niceTool(live.prep))); }
  else if (ph === 'writing') a.append(el('span', 'act-verb', 'Writing'));
  else if (ph === 'waiting') a.append(el('span', 'act-verb', 'Waiting for'), el('span', 'act-name', live.account || 'the Dot')); // a Dot answers when it decides to
  else if (ph === 'thinking') { // its newest words: up to two lines, cut at the start, never at the end
    a.append(el('span', 'act-verb', 'Thinking'));
    if (live.thinking) { a.classList.add('think'); const t = el('span', 'act-think', lastWords(live.thinking, 180)); t.title = 'What it is thinking (the last words so far)'; a.append(t); }
  }
  else a.append(el('span', 'act-verb', 'Starting'));
  // the turn's own clock at the right edge: a fixed-width slot, so the words never move as it ticks
  if (live.startedAt) { const tm = el('span', 'act-time', runClock(Date.now() - live.startedAt)); tm.dataset.since = String(live.startedAt); tm.title = 'How long this reply has been going'; a.append(tm); }
  // a change of words fades in; the same words on the next redraw stay put
  const sayKey = [...a.querySelectorAll('.act-verb, .act-name, .act-detail')].map((c) => c.textContent).join('|'); const ck = k;
  if (actSaid[ck] !== sayKey) { actSaid[ck] = sayKey; for (const c of a.querySelectorAll('.act-verb, .act-name, .act-detail')) c.classList.add('swap'); }
  for (const k of Object.keys(actSaid)) if (k !== ck && !(lives[k] && !lives[k].done)) delete actSaid[k]; // only chats still working keep their last words
  return out;
}
const actSaid = {}; // chat key -> the words last shown on its activity line
const restWords = (until) => `Resting${until ? ', looks again at ' + new Date(until).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : ''}. Write to it and it wakes.`;
// Who reads what you type while a reply runs: 'Claude' or 'GPT' when it can join that reply, '' when it must wait (Gemini, an older Codex).
const joinsReply = (k) => { const e = runEngine(k); return e === 'claude' ? 'Claude' : e === 'codex' && !(lives[k] && lives[k].joins === false) ? 'GPT' : ''; };
const baseName = (p) => String(p || '').split(/[\\/]/).filter(Boolean).pop() || String(p || '');
// What a running step is, in plain words: "Reading app.js", "Running Bash: npm test", "Searching the web".
function toolSay(st) {
  const n = String(st.name || ''); const d = st.detail || '';
  if (n === 'Read') return { verb: 'Reading', name: '', detail: baseName(d) };
  if (n === 'Edit' || n === 'MultiEdit' || n === 'NotebookEdit') return { verb: 'Editing', name: '', detail: baseName(d) };
  if (n === 'Write') return { verb: 'Writing', name: '', detail: baseName(d) };
  if (n === 'Grep' || n === 'Glob') return { verb: 'Searching', name: '', detail: d };
  if (n === 'WebSearch' || n === 'WebFetch') return { verb: 'Searching the web', name: '', detail: d };
  if (n === 'Agent' || n === 'Task') return { verb: 'Running', name: 'a helper agent', detail: d };
  return { verb: 'Running', name: niceTool(n), detail: d };
}
// The animated mark of a working chat: the engine's own colour, breathing, with a ring that spreads and
// fades. One signature, every timing a number (core 1600 ms, ring 1600 ms); still when motion is reduced.
function liveMark(engine) {
  const m = el('span', 'live-mark ' + (engine === 'codex' || engine === 'antigravity' || engine === 'dot' ? engine : 'claude'));
  m.append(inPhase(el('i', 'lm-ring'), 1600), inPhase(el('i', 'lm-core'), 1600));
  return m;
}
// The agents strip (Dec 1, 2026): "3 agents working", one line each. Drawn after the live box, so it is there
// during the run and after it (background agents outlive the turn). A finished line fades out in its last 6 s.
// What the main process saw of each agent (is the chat's process alive, when each agent's own log last grew), per chat.
// Asked every 5 s while the open chat has an agent with no notice yet, and only while the window is visible.
const agentLive = {}; let agentPolling = false;
const agentTasks = {}; // what the chat's own process says each background helper is doing now (main.js, at most once a second)
const EMPTY_VIEW = { running: [], quiet: [], finished: [] };
function agentView(k) { // the chat's agents now; the scan is cached per items array, so this is cheap in a chat with none
  if (!window.Agents || !cur || cur.key !== k) return EMPTY_VIEW;
  const recs = Agents.scan(cur.items); if (!recs.length) return EMPTY_VIEW;
  const lv = agentLive[k]; return Agents.classify(recs, Date.now(), { liveness: lv && Date.now() - lv.at < 30000 ? lv : null });
}
const agentsSig = (k) => { const r = agentView(k); return [...r.running, ...r.quiet, ...r.finished].map((a) => a.id + ':' + a.state).join(','); };
const agentOpen = (k) => { const r = agentView(k); return [...r.running, ...r.quiet].filter((a) => a.agentId); }; // no notice yet: its log is worth asking about
async function pollAgents() {
  if (agentPolling || document.hidden || !cur || !M.agentLiveness) return;
  const k = cur.key; const open = agentOpen(k); if (!open.length) return;
  agentPolling = true;
  try { const r = await M.agentLiveness(k, open.map((a) => a.agentId)); if (r) { const first = !agentLive[k]; agentLive[k] = { procAlive: !!r.procAlive, files: r.files || {}, at: Date.now() }; if (cur && cur.key === k && (first || agentSig !== agentsSig(k) || agentView(k).quiet.length)) renderLive(); } } // a quiet line says since when, so it is redrawn with each answer
  catch { /* the next poll tries again */ } finally { agentPolling = false; }
}
setInterval(pollAgents, 5000);
if (M.onAgentLive) M.onAgentLive((d) => { if (!d || !d.key) return; if (d.tasks && d.tasks.length) agentTasks[d.key] = d.tasks; else delete agentTasks[d.key]; if (cur && cur.key === d.key) renderLive(); });
const plural1 = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
// The live step of one running agent (null when the process told nothing about it)
function stepOf(k, a) {
  const t = (agentTasks[k] || []).find((x) => (a.agentId && x.id === a.agentId) || (x.toolUseId && x.toolUseId === a.id));
  if (!t || (t.status && t.status !== 'running')) return null;
  const words = [t.description || (t.lastTool ? 'Using ' + t.lastTool : '')].filter(Boolean);
  if (t.toolUses) words.push(plural1(t.toolUses, 'tool use'));
  return words.length ? words.join(', ') : null;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) pollAgents(); });
let agentSig = '';
function agentsNodes(k) {
  agentSig = agentsSig(k); if (!agentSig) return [];
  if (!agentLive[k]) setTimeout(pollAgents, 0); // first sight of this chat's agents: ask at once
  const now = Date.now(); const { running, quiet, finished } = agentView(k);
  const box = el('div', 'agents live-part'); box.setAttribute('role', 'status');
  const head = el('div', 'ag-head');
  const plural = (n) => `${n} agent${n === 1 ? '' : 's'}`;
  const txt = running.length ? `${plural(running.length)} working` : finished.length ? `${plural(finished.length)} finished` : `${plural(quiet.length)} quiet`;
  head.append(running.length ? liveMark(cur.engine) : finished.length ? iconEl('check', 13) : el('span', 'ag-qdot'), el('span', 'ag-count', txt));
  if (running.length && quiet.length) head.append(el('span', 'ag-sub', `${quiet.length} quiet`));
  if (!running.length && finished.length && quiet.length) head.append(el('span', 'ag-sub', `${quiet.length} quiet`));
  const n = (st) => finished.filter((x) => x.state === st).length;
  if (running.length && n('done')) head.append(el('span', 'ag-sub', `${n('done')} finished`));
  if (n('failed')) head.append(el('span', 'ag-sub bad', `${n('failed')} failed`));
  if (n('stopped')) head.append(el('span', 'ag-sub bad', `${n('stopped')} stopped`));
  box.append(head);
  for (const a of [...running, ...quiet, ...finished]) {
    const row = el('div', 'ag-line ' + a.state);
    const ic = el('span', 'ag-ic');
    if (a.state === 'running') ic.append(inPhase(el('i', 'ag-spin'), 900)); else if (a.state === 'quiet') ic.append(el('i', 'ag-still')); else if (a.state === 'done') ic.append(iconEl('check', 12)); else ic.append(el('b', null, a.state === 'failed' ? '!' : '-'));
    const d = el('span', 'ag-desc', a.desc); d.title = a.desc;
    row.append(ic, d);
    if (a.state === 'failed' || a.state === 'stopped') row.append(el('span', 'ag-state', a.state));
    const t = el('span', 'ag-time');
    if (a.state === 'quiet') { t.dataset.pre = 'no word for '; t.dataset.since = String(a.quietSince || now); t.title = 'Its log has not grown for a while and nothing says it is still going'; }
    else if (a.startedAt) { t.dataset.since = String(a.startedAt); if (a.endedAt) t.dataset.until = String(a.endedAt); }
    t.textContent = (t.dataset.pre || '') + runClock(a.state === 'quiet' ? now - (a.quietSince || now) : (a.endedAt || now) - (a.startedAt || now)); row.append(t);
    if (a.endedAt) row.style.animation = `ag-out 6000ms linear ${Agents.KEEP_MS - 6000 - (now - a.endedAt)}ms both`;
    if (!a.endedAt) enterOnce(row, 'ag:' + k + ':' + a.id, 'enter', 260);
    box.append(row);
    const step = a.state === 'running' ? stepOf(k, a) : null;
    if (step) { const st = el('div', 'ag-step', step); st.title = step; box.append(st); }
  }
  return [box];
}
function queueNodes(k) { // your messages (and other chats') waiting for this chat to be free
  const out = [];
  for (const q of queues[k] || []) {
    const rel = relayOf(q.text); const jw = window.TMJam && window.TMJam.wakeNode(q.text); // (a chat of a jam, Dec 31, 2026)
    const w = el('div', 'user-wrap live-part queued');
    const row = el('div', 'q-label');
    row.append(el('span', null, q.jam ? `The jam "${q.jam}" wakes it. ${q.note || 'Goes when this chat is free'}` : q.note ? q.note : rel && rel.kind === 'scheduled' ? 'Scheduled: ' + rel.title + '. Goes when this chat is free.' : q.by === 'you' ? 'Queued, goes when this reply finishes' : `Waiting, from ${(q.from && q.from.title) || 'another chat'}`));
    const x = el('button', 'icon-btn q-drop'); x.type = 'button'; x.append(iconEl('close', 12));
    x.title = q.jam ? 'Not now: this chat stops there until something calls it again' : q.by === 'you' ? 'Take it back: it goes back in the message box' : 'Remove it: that chat is not told';
    x.onclick = async () => { x.disabled = true; const t = await M.unqueue(k, q.id); if (t && cur && cur.key === k && !input.value.trim()) { input.value = t; grow(); saveDraft(); input.focus(); } };
    if (M.queueSendNow) { // or send it now, into the reply that is running
      const now = el('button', 'q-now', 'Send now'); now.type = 'button';
      now.title = q.note ? 'Stop the helpers and send it now' : runEngine(k) === 'claude' ? 'Send it into the reply that is running: Claude stops the step it is on and reads it now' : joinsReply(k) ? 'Send it into the reply that is running: GPT reads it after the step it is on, at once if it rests' : 'Stop this reply and send it now';
      now.onclick = async () => { now.disabled = true; x.disabled = true; await M.queueSendNow(k, q.id); };
      row.append(now);
    }
    row.append(x);
    w.append(row); if (jw) w.append(jw.node); if (!jw || jw.direct) w.append(...userNodes(jw ? jw.direct : rel ? rel.body : q.text, 'msg user pending'));
    out.push(w);
  }
  return out;
}
// Messages sent into the running reply, shown until the chat file has them: first "sent", then "Claude has it" once
// Claude Code takes it (it echoes each message it takes). Since Dec 3, 2026 (Tasmeer: "new mesg and a force msg claude
// ona curent task it should and must read that") Enter sends there too: Claude reads it after the step it is on; Send
// now makes Claude Code stop that step so Claude reads it now. Until Claude has it: "Read it now" and "Take back".
function saidNodes(k) {
  const live = lives[k]; if (!live || live.done || live.error || !live.said || !live.said.length || !cur) return [];
  const landed = (m) => cur.items.some((it) => it.role === 'user' && it.text.trim() === m.text.trim() && (tsOf(it) || 0) >= m.at - 2000);
  const firstWaiting = live.said.find((m) => !m.taken && !m.now); // "Read it now" once: it stops the step for all of them
  const gpt = live.engine === 'codex'; const who = gpt ? 'GPT' : 'Claude'; // (GPT has no "Read it now" or "Take back": it reads at its next step, at once when it rests)
  return live.said.filter((m) => !landed(m)).map((m) => {
    const w = el('div', 'user-wrap live-part said');
    const row = el('div', 'stamp said-row');
    row.append(el('span', 'said-words', m.taken ? who + ' has it' : live.reading ? 'Stopping the step it is on: Claude reads it now' : m.now && !gpt ? 'Sent now: Claude stops the step it is on and reads it' : `Sent${m.now ? ' now' : ''}: ${who} reads it after the step it is on`));
    const acts = el('span', 'said-acts'); // the two buttons stay together when the row wraps
    if (!m.taken && m.id && !gpt) {
      if (m === firstWaiting && !live.reading && M.readNow) {
        const rd = el('button', 'q-now said-read', 'Read it now'); rd.type = 'button';
        rd.title = 'Stops the step Claude is on (its command, or a helper it waits for) so Claude reads your message now';
        rd.onclick = () => { rd.disabled = true; M.readNow(k); };
        acts.append(rd);
      }
      if (M.takeBack) {
        const back = el('button', 'icon-btn q-drop said-back'); back.type = 'button'; back.append(iconEl('close', 12));
        back.title = 'Take it back: Claude does not get it, and it goes back in the message box';
        back.onclick = async () => {
          back.disabled = true;
          const t = await M.takeBack(k, m.id);
          if (!t) { back.disabled = false; if (window.tmUI) window.tmUI.toast('Claude already has it.'); return; }
          if (cur && cur.key === k && !input.value.trim()) { input.value = t; grow(); saveDraft(); input.focus(); }
        };
        acts.append(back);
      }
    }
    if (acts.childNodes.length) row.append(acts);
    w.append(...userNodes(m.show || m.text, 'msg user pending'), row); // (show: your own words, when the app put something around them)
    enterOnce(w, 's:' + k + ':' + m.at, 'arrive', 500);
    return w;
  });
}
function liveNodes() {
  if (cur && cur.engine === 'jam') return window.TMJam ? window.TMJam.tail() : []; // who works at what, at the end of the page (Dec 31, 2026)
  const k = cur && cur.key; const live = k ? lives[k] : null; const out = [];
  const h = k && held[k] && Date.now() - held[k].at < 6000 ? held[k] : null;
  if (!live) { // finished: keep its last words up until the chat file has them
    if (h) { const box = el('div', 'msg assistant live-part'); const d = el('div', 'body'); d.innerHTML = window.renderMarkdown(h.text); box.append(d); out.push(box); }
    return out;
  }
  const busy = !live.done && !live.error; // the run is still going
  const asking = busy && !!live.ask;       // ...and waiting for you
  const working = busy && !asking;
  const start = busy ? liveTurnStart(k) : null;
  if (live.user && busy) {
    // Your message shows as "just sent" only until the chat file has it (or anything newer than the run).
    const p = pend[k] && pend[k].user === live.user ? pend[k] : (pend[k] = { user: live.user, appended: cur.appended || 0 });
    const noTimes = !cur.items.some((i) => i.ts);
    const saved = start != null || (noTimes && (cur.appended || 0) > p.appended);
    if (!saved) {
      const rel = relayOf(live.user); const jw = window.TMJam && window.TMJam.wakeNode(live.user); // woken by its jam: one quiet line, not the page's news as your words (Dec 31, 2026)
      const w = el('div', 'user-wrap live-part' + (rel ? ' relay-in' : '') + (jw && !jw.direct ? ' jam-in' : ''));
      if (rel) w.append(relayFrom(rel)); if (jw) w.append(jw.node);
      if (!jw || jw.direct) w.append(...userNodes(jw ? jw.direct : rel ? rel.body : live.user, 'msg user pending'));
      enterOnce(w, 'u:' + k + ':' + live.user, 'arrive', 500); landed = live.user.trim();
      out.push(w);
    }
  }
  const box = el('div', 'msg assistant live live-part');
  const acc = accounts.find((x) => x.label === live.account && (!live.engine || x.engine === live.engine)) || accounts.find((x) => x.label === live.account) || { id: 'live:' + live.account, label: live.account || '?', engine: live.engine || cur.engine };
  const who = el('div', 'who');
  const tok = T.make(acc, 16, { busy: working }); inPhase(tok.querySelector('.seat-busy'), 1100);
  const seat = seatName(live.account || '', live.engine);
  who.append(tok, el('span', 'who-text' + (asking ? ' asking' : ''), asking ? `${seat} ${live.ask.kind === 'question' ? 'is asking you' : 'needs your OK'}` : working ? `${seat} is working${live.cloud ? " in Claude's cloud" : ''}` : seat));
  // how long it has been going and how many steps it took, so a long run reads as alive, not stuck
  if (busy && live.startedAt && live.steps) {
    const m = el('span', 'who-meta', runMeta(live));
    m.title = 'Running since ' + new Date(live.startedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    who.append(m);
  }
  if (!(working && live.engine === 'dot')) box.append(who); // a Dot's wait is said once, by the activity line
  if (live.moved && !live.error) box.append(movedNote(live.moved)); // auto-switch (Dec 6, 2026): the account it moved off, and why
  if (start != null) {
    // from its own message, so the first fold times itself from it ("Worked for 5m", as it will read once done)
    const from = start > 0 && cur.items[start - 1].role === 'user' ? start - 1 : start;
    const n = turnNode(k, cur.items.slice(from), (live.running || []).map((x) => x.id).filter(Boolean)); if (n.childNodes.length) box.append(n);
  }
  const text = live.text || (h ? h.text : '');
  if (text) { const d = el('div', 'body'); d.innerHTML = window.renderMarkdown(text); box.append(d); liveTextAt[k] = Date.now(); }
  if (asking) box.append(askCard(k, live));
  else if (working) box.append(...activityNodes(live));
  if (live.error) { const er = el('div', 'error', live.error); if (live.errorDetail) er.title = live.errorDetail; box.append(er); }
  if (live.moved && live.error) box.append(movedNote(live.moved)); // after a limit: the error first, then where the chat went
  if (live.suggest) { // only switches the account; never sends anything by itself
    const s = el('div', 'suggest'); s.append(el('span', null, 'This account looks out of usage.'));
    const btn = el('button', 'primary', 'Switch to ' + live.suggest.name); btn.type = 'button';
    btn.onclick = async () => { const kk = cur.key; const ok = await M.setPrefs(kk, { accountId: live.suggest.accountId }); if (ok) { delete lives[kk]; renderLive(); input.placeholder = 'Switched account. Type your next message to carry on...'; input.focus(); } };
    s.append(btn); box.append(s);
  }
  enterOnce(box, 'a:' + k + ':' + (live.user || ''), 'enter', 260);
  out.push(box);
  return out;
}
// Auto-switch (Dec 6, 2026): the chat moved to another account of its kind because its own was near or at a limit
// (src/autoswitch.js). Nothing to press: the chat is already on the new account, and the line says which and why.
function movedNote(m) {
  const n = el('div', 'moved'); n.append(iconEl('forward', 12));
  const limit = m.window === 'Weekly' ? 'weekly limit' : (m.window || '5-hour') + ' limit';
  const back = m.resetsAt ? `, which ${resetText(m.resetsAt)}` : '';
  n.append(el('span', null, m.why === 'low' ? `Moved here from ${m.from}: it has ${m.left}% left of its ${limit}${back}.`
    : m.resent && m.carry ? `${m.from} ran out partway, so this chat moved to ${m.to} and carried on from where it stopped.`
      : m.resent ? `${m.from} hit its limit, so this chat moved to ${m.to} and sent your message again.`
        : `${m.from} hit its limit, so this chat moved to ${m.to}. Send your next message to carry on there.`));
  return n;
}
const atBottom = (log) => log.scrollHeight - log.scrollTop - log.clientHeight < 160;
function finishLog(log, stick) {
  log.querySelectorAll(':scope > .live-part, :scope > .empty-note').forEach((n) => n.remove());
  const ln = cur ? [...liveNodes(), ...agentsNodes(cur.key), ...saidNodes(cur.key), ...queueNodes(cur.key)] : []; for (const n of ln) log.append(n);
  if (cur && !cur.items.length && !ln.length && cur.key !== 'new') log.append(el('div', 'empty-note', cur.error ? 'Could not read this chat: ' + cur.error : 'No messages to show in this chat.'));
  if (stick || (cur && cur.justOpened)) { log.scrollTop = log.scrollHeight; if (cur) cur.justOpened = false; }
}
let shownBlocks = 0; // blocks of this chat already on screen; only blocks after these animate in
function renderLog() { // full rebuild: opening a chat, loading earlier messages
  const log = $('#log'); const stick = atBottom(log);
  log.textContent = ''; shownBlocks = 0;
  if (!cur) return;
  if (cur.more) { const b = el('button', 'load-more', 'Load earlier messages'); b.type = 'button'; b.onclick = () => { b.disabled = true; b.textContent = 'Loading...'; M.more(); }; log.append(b); }
  const blocks = groupItems(histItems()); const frag = document.createDocumentFragment();
  blocks.forEach((b, i) => { const n = blockNode(b); if (i < blocks.length - CV_LIVE && blocks.length > CV_FROM) n.classList.add('cv'); frag.append(n); }); // far-off finished turns skip layout (below)
  log.append(frag); shownBlocks = blocks.length;
  finishLog(log, stick);
  lastAnchor = stick ? null : anchorOf(log);
}
// Long chats stay fast (Dec 18, 2026). A chat with many turns marks every finished assistant turn except the last CV_LIVE with "cv": the
// stylesheet lets the browser skip laying out and painting the ones off the screen (content-visibility: auto). They stay in the page, so
// find and copy still work. Short chats are left as they were. Then the place you are reading is kept still (anchorOf / restoreAnchor)
// while earlier messages load, while a reply streams, and when the window is resized.
const CV_FROM = 40; const CV_LIVE = 6;
let lastAnchor = null; // { node, off }: the first block on screen and how far below the top edge it starts
function anchorOf(log) {
  const nodes = [...log.querySelectorAll(':scope > .blk')]; if (!nodes.length) return null;
  const top = log.getBoundingClientRect().top; let lo = 0; let hi = nodes.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (nodes[mid].getBoundingClientRect().bottom > top + 1) hi = mid; else lo = mid + 1; }
  return { node: nodes[lo], off: nodes[lo].getBoundingClientRect().top - top, fromEnd: nodes.length - lo };
}
function restoreAnchor(log, a) { // put that block back at the same distance from the top edge
  if (!a || !a.node || !a.node.isConnected) return 0;
  const drift = a.node.getBoundingClientRect().top - log.getBoundingClientRect().top - a.off;
  if (Math.abs(drift) >= 1) log.scrollTop += drift;
  return drift;
}
// a rebuild made new nodes: find the block that sat `fromEnd` from the end, and settle for a few frames while estimated heights turn real
function settleAnchor(log, a) {
  if (!a) return; const nodes = log.querySelectorAll(':scope > .blk'); const n = nodes[nodes.length - a.fromEnd]; if (!n) return;
  const want = { node: n, off: a.off };
  restoreAnchor(log, want); let frames = 0; const from = performance.now();
  const again = () => { if (++frames > 6 || userScrolledAt > from) return; restoreAnchor(log, want); requestAnimationFrame(again); }; // not if the person has scrolled since
  requestAnimationFrame(again);
}
let userScrolledAt = 0; // the last wheel, touch, click or key in the chat: settling never fights a person who has taken over
for (const ev of ['wheel', 'touchstart', 'pointerdown', 'keydown']) document.addEventListener(ev, (e) => { if (e.target && e.target.closest && e.target.closest('#log')) userScrolledAt = performance.now(); }, { passive: true, capture: true });
function renderTail() { // new messages arrived: redraw only the last block and anything after it
  const log = $('#log'); if (!cur) return; const stick = atBottom(log);
  const blocks = groupItems(histItems());
  const nodes = [...log.querySelectorAll(':scope > .blk')];
  const keep = Math.max(0, Math.min(nodes.length, blocks.length) - 1);
  for (const n of nodes.slice(keep)) n.remove();
  log.querySelectorAll(':scope > .live-part, :scope > .empty-note').forEach((n) => n.remove());
  const quiet = Date.now() - (liveTextAt[cur.key] || 0) < 5000; // its words were already on screen while they streamed
  blocks.slice(keep).forEach((b, i) => {
    const n = blockNode(b);
    const mine = b.kind === 'user' && landed && b.text.trim() === landed; // your own message already landed
    if (keep + i >= shownBlocks && !quiet && !mine) n.classList.add('enter');
    log.append(n);
  });
  shownBlocks = blocks.length;
  finishLog(log, stick);
}
let liveAt = 0; // when the running reply's box was last built whole
function renderLive() { const log = $('#log'); if (!cur) return; liveAt = performance.now(); finishLog(log, atBottom(log)); }
// The words of the running reply, put into the box that is there. Built whole again once a second all the same (its minutes, its agents).
function renderWords() {
  const log = $('#log'); const live = cur && lives[cur.key]; if (!live) { renderLive(); return; }
  const box = log.querySelector(':scope > .msg.assistant.live.live-part'); const body = box && box.querySelector(':scope > .body'); const think = box && box.querySelector(':scope > .activity .act-think');
  const showsThinking = !live.ask && !(live.running || []).length && live.phase === 'thinking' && !!live.thinking;
  if (!box || performance.now() - liveAt > 1000 || !!live.text !== !!body || showsThinking !== !!think) { renderLive(); return; }
  const stick = atBottom(log);
  if (body && live.text) { body.innerHTML = window.renderMarkdown(live.text); liveTextAt[cur.key] = Date.now(); }
  if (think) think.textContent = lastWords(live.thinking, 180);
  if (stick) log.scrollTop = log.scrollHeight;
}
// One redraw per frame, doing the most any update asked for (a new message in the file redraws the tail;
// a live update only the run's box). Before, a live update in the same frame cancelled a tail redraw.
const need = { tail: false, live: false, words: false }; let needFrame = 0;
function redraw(what) {
  need[what] = true;
  if (needFrame) return;
  needFrame = requestAnimationFrame(() => {
    needFrame = 0; const t = need.tail; const l = need.live; need.tail = false; need.live = false; need.words = false;
    if (!t && !l) { renderWords(); return; }
    renderHead(); if (t) renderTail(); else renderLive(); renderPicker();
  });
}
// The run's clock and each step's clock tick every second without redrawing anything else.
setInterval(() => {
  if (document.hidden) return; // nobody is looking: no clocks to move
  const now = Date.now();
  document.querySelectorAll('#log .act-time[data-since], #log .ag-time[data-since], #sc-log .act-time[data-since]').forEach((m) => { const s = Number(m.dataset.since); const e = Number(m.dataset.until || 0); m.textContent = (m.dataset.pre || '') + runClock((e || now) - s); });
  if (cur && (agentSig || (window.Agents && Agents.scan(cur.items).length)) && agentSig !== agentsSig(cur.key)) renderLive(); // an agent finished or went quiet, or its minute is up
}, 1000);
// Keep the newest message in view when the message box grows (attachments, a long draft, a notice).
let logStuck = true;
let anchorFrame = 0;
$('#log').addEventListener('scroll', () => {
  logStuck = atBottom($('#log'));
  if (anchorFrame) return; // remember the block you are reading, once a frame, for the resize below
  anchorFrame = requestAnimationFrame(() => { anchorFrame = 0; lastAnchor = logStuck ? null : anchorOf($('#log')); });
}, { passive: true });
new ResizeObserver(() => { const log = $('#log'); if (logStuck) log.scrollTop = log.scrollHeight; }).observe($('#dock'));
let logWidth = 0; // a new width re-flows every turn: keep the block you were reading where it was (or the bottom, if you were there)
new ResizeObserver(() => { const log = $('#log'); const w = log.clientWidth; if (!logWidth) { logWidth = w; return; } if (w === logWidth) return; logWidth = w; if (logStuck) log.scrollTop = log.scrollHeight; else restoreAnchor(log, lastAnchor); }).observe($('#log'));
// "Opus 5.5" from claude-opus-5-5; other ids shown as they are.
function niceModel(id) {
  const m = String(id || '').match(/^claude-([a-z]+)-([0-9][0-9-]*)/);
  if (m) return m[1][0].toUpperCase() + m[1].slice(1) + ' ' + m[2].replace(/-$/, '').split('-').join('.');
  return String(id || '').replace(/^gemini-/, 'Gemini ').replace(/^gpt-/, 'GPT-');
}
const isNewChat = () => !cur || cur.key === 'new';
function renderCrumbMark() {
  const eng = isNewChat() ? (acctById(prefs && prefs.accountId)?.engine || cur?.engine || 'claude') : cur.engine;
  const m = $('#crumb-mark'); m.className = 'emark ' + eng; m.title = (ENGINE_NAME[eng] || eng) + ' chat';
}
function renderHead() {
  // The model that really wrote the last reply, read from the chat file itself.
  // in a mixed chat, the model of whichever engine wrote last (a Codex reply carries it in its "who")
  const lastModel = cur ? [...cur.items].reverse().map((i) => (cur.engine === 'mixed' && i.who ? (i.who.model ? { model: i.who.model } : null) : i.model && i.model !== '<synthetic>' ? i : null)).find(Boolean) : null;
  const ran = $('#ran'); ran.hidden = false; // Dec 21, 2026 (the clean layout): #ran is a quiet line in the details card; with no reply yet it says so
  if (cur && cur.engine === 'antigravity') { renderModels(acctById(prefs && prefs.accountId)); if (window.syncDropdowns) window.syncDropdowns(); } // its locked picker names the model of the last reply
  if (lastModel) { ran.textContent = 'last reply: ' + niceModel(lastModel.model) + (lastModel.effort ? ', ' + lastModel.effort : ''); ran.title = 'Read from the chat file: ' + lastModel.model + (lastModel.effort ? ', effort ' + lastModel.effort : ''); }
  else { ran.textContent = 'No reply yet'; ran.title = 'The model that wrote the last reply shows here once there is one'; }
  const isNew = isNewChat();
  document.documentElement.dataset.chat = isNew ? 'new' : 'old'; // the phone shows the folder button for a new chat only
  const welcome = isNew && !lives.new;
  $('#welcome').hidden = !welcome;
  $('#log').hidden = welcome;
  const p = project(cur?.cwd);
  $('#crumb-proj').textContent = p.name; $('#crumb-proj').title = cur?.cwd || '';
  { const cm = $('#crumb-mono'); if (cm.dataset.name !== p.name) { cm.dataset.name = p.name; cm.replaceChildren(window.TMMonogram ? window.TMMonogram.el(p.name, 16) : ''); } } // the project's badge, the same as in the list (Dec 21, 2026)
  $('#title').textContent = cur ? cur.title : 'New chat'; $('#title').title = cur ? cur.title : '';
  renderCrumbMark();
  $('#folder-path').textContent = shortPath(cur?.cwd);
  $('#folder').title = isNew ? `New chat runs in ${cur?.cwd} (click to change)` : cur?.engine === 'dot' ? 'A Dot lives in ChatGPT: it runs in no folder on this PC' : `Runs in ${cur?.cwd}`;
  $('#folder').disabled = !isNew; $('#folder').hidden = !isNew && cur?.engine === 'dot';
  $('#reveal').hidden = isNew || cur?.engine === 'dot'; // a Dot's messages live in ChatGPT: no history file here
  if (welcome) renderSeats();
  pushDetails(isNew);
}
// What the details card shows (Dec 21, 2026; src/ui/details.js): the chat's worktree and the helpers at work now (run_agent's helpers, and the background agents)
function pushDetails(isNew) {
  if (!window.TMDetails) return;
  const k = cur && cur.key; const s = k && sessions.find((x) => x.key === k);
  const helpers = k && window.TMDetailsCore ? window.TMDetailsCore.helpersAtWork(lives[k] && !lives[k].done ? lives[k] : null, agentView(k), Date.now()) : [];
  window.TMDetails.set({ key: k || null, isNew: !!isNew, dot: cur?.engine === 'dot', noReveal: !!(isNew || cur?.engine === 'dot'), wt: s && s.wt ? s.wt : null, helpers });
}
function shortPath(p) { if (!p) return 'folder'; const parts = p.split(/[\\/]/).filter(Boolean); return parts.length > 2 ? `...\\${parts.slice(-2).join('\\')}` : p; }

// ---------- composer ----------
let pickTok = null; // the seat token in the message box: springs when the account changes
let pickerUI = null; // the who-answers pill and its popover (src/ui/picker.js, Dec 21, 2026: the clean layout)
// Dec 21, 2026, round 2: the box's empty text, with ", / for ..." only for what the answering engine really has.
function idleText(acct, isNew) {
  if (inJam()) return (window.TMJam && window.TMJam.idle()) || 'Write to everyone in the jam'; // (Dec 31, 2026)
  const slashOk = window.TMSlashCore.hint(acct?.engine, typeof commands === 'undefined' ? [] : commands);
  if (window.TMPlace && window.TMPlace.there && window.TMPlace.there()) return isNew ? "Ask Claude anything, in its cloud" : `Reply as ${seatName(acct?.label || '', 'claude')}, in Claude's cloud`; // Dec 29, 2026
  return isNew ? `Ask ${ENGINE_NAME[acct?.engine] || 'Claude'} anything${slashOk}` : `Reply as ${seatName(acct?.label || '', acct?.engine)}${slashOk}`;
}
// The lists arrive after the first draw: say it again (not while a working text is showing, and not for a Dot, which has its own).
function applyIdleHint() {
  const box = $('#input'); if (!cur || cur.engine === 'dot') return;
  const old = box.dataset.idle; const nu = idleText(acctById($('#acct').value), isNewChat()); box.dataset.idle = nu; if (box.placeholder === old) box.placeholder = nu;
}
function renderPicker() {
  const dotChat = !!(cur && cur.key !== 'new' && cur.engine === 'dot');
  $('#composer').classList.toggle('dot-chat', dotChat);
  if (dotChat) { renderDotBox(); return; }
  if (inJam()) { $('#usage-line').hidden = true; $('#notice').hidden = true; $('#wt-row').hidden = true; renderCrumbMark(); renderSend(); return; } // each of its chats has its own account and model (Dec 31, 2026)
  const sel = $('#acct'); sel.textContent = '';
  const isNew = isNewChat();
  // an existing chat continues on accounts of its own kind; a mixed chat on any Claude or Codex account
  const engs = isNew ? ['claude', 'codex', 'antigravity'] : cur.engine === 'mixed' ? ['claude', 'codex'] : [cur.engine];
  for (const eng of engs) {
    const g = document.createElement('optgroup');
    g.label = { claude: 'Claude Code accounts', codex: 'Codex accounts', antigravity: 'Gemini (Antigravity)' }[eng];
    for (const a of accounts.filter((x) => x.engine === eng)) {
      const l = T.left(a); const pct = l ? Math.round(l.frac * 100) : null;
      const o = el('option', null, a.label); o.value = a.id; o.dataset.short = a.label; o.dataset.swatch = T.hueOf(a);
      o.dataset.meta = !a.signedIn ? 'not signed in' : pct == null ? '' : `${pct}% left`;
      o.dataset.level = !a.signedIn ? 'low' : pct == null ? '' : pct <= 10 ? 'crit' : pct <= 30 ? 'low' : '';
      g.append(o);
    }
    sel.append(g);
  }
  if (prefs) sel.value = prefs.accountId;
  const acct = acctById(sel.value);
  if (!pickTok) { pickTok = T.make(acct, 16); $('#acct-seat').append(pickTok); } else T.update(pickTok, acct); // 16 px, in the who-answers pill (Dec 21, 2026: the clean layout)
  if (prefs) $('#mode').value = prefs.mode || 'full';
  renderModels(acct); renderEfforts(acct); applyChrome(); renderUsageLine(acct); renderCrumbMark();
  if (window.syncDropdowns) window.syncDropdowns();
  $('#input').dataset.idle = idleText(acct, isNew); // Dec 21, 2026, round 2: the box says what works for the engine that answers (Codex and Gemini too)
  $('#input').placeholder = $('#input').dataset.idle;
  renderSend();
  // A chat that something else is writing to right now (Orca, a terminal, the desktop app).
  const s = cur && sessions.find((x) => x.key === cur.key);
  const busyElsewhere = s && !s.running && Date.now() - s.updated < 45000 && !(Date.now() - (ranHere[s.key] || 0) < 90000);
  const arch = s && (s.archivedFile || isArchived(s));
  const wtNote = s && s.wt ? (s.wt.gone ? `This chat's worktree folder was removed. Its branch ${s.wt.branch} is kept${s.wt.ref ? ', and so are your last changes (saved at ' + s.wt.ref + ')' : ''}. To bring the folder back, run: ${s.wt.back}` : s.wt.note) : ''; // Dec 18, 2026
  $('#notice').hidden = !busyElsewhere && !arch && !wtNote;
  $('#notice').textContent = wtNote ? wtNote : arch ? (s.archivedFile ? 'This chat is archived: its history file was moved out of its project, so a reply will fail. Right-click it and choose Unarchive to bring it back.' : 'This chat is archived in ' + ({ claude: 'the Claude app', codex: 'Codex', antigravity: 'Antigravity' }[s.engine] || 'this app') + '. Right-click it and choose Unarchive to bring it back.') : busyElsewhere ? 'This chat was written to in the last minute, maybe from another window. Sending here runs next to it.' : '';
  renderWtSwitch();
  if (pickerUI) pickerUI.refresh(); // the pill, the mode chip and the amber chip (Dec 21, 2026: the clean layout)
  if (!$('#welcome').hidden) renderSeats();
}
// The "Own worktree" switch of a new chat (Dec 18, 2026): shown when the folder is in a git repository; off by default and remembered per project.
function renderWtSwitch() {
  const w = prefs && prefs.worktree; const row = $('#wt-row'); if (!row) return;
  const show = isNewChat() && !!(w && w.repo);
  row.hidden = !show; if (!show) return;
  const sw = $('#wt-switch'); sw.setAttribute('aria-checked', String(!!w.on));
  $('#wt-hint').textContent = w.on ? 'This chat gets its own folder and branch before it starts.' : 'Off: the chat works in the project folder itself.';
}
$('#wt-switch').addEventListener('click', () => { const w = prefs && prefs.worktree; if (w && w.repo) M.setPrefs('new', { worktree: !w.on }); });
// A Dot's chat (Dec 11, 2026): the Dot answers as itself, so there is no account, model, effort, mode, browser or
// file to pick (it cannot open files on this PC). The box says who you write to; a message goes at once, every time.
function renderDotBox() {
  const name = (cur && cur.title) || 'your Dot';
  const who = $('#dot-who'); who.textContent = ''; who.hidden = false;
  who.append(el('span', 'emark dot'), el('span', 'dw-name', name), el('span', 'dw-where', 'Dot in ChatGPT'));
  who.title = `${name} is a Dot in ChatGPT. It answers when it decides to, here and in ChatGPT.`;
  $('#input').dataset.idle = `Message ${name}`;
  $('#input').placeholder = $('#input').dataset.idle;
  $('#usage-line').hidden = true;
  renderCrumbMark(); renderSend();
  const s = sessions.find((x) => x.key === cur.key); const arch = s && isArchived(s);
  $('#notice').hidden = !arch;
  $('#notice').textContent = arch ? 'This chat is archived in this app. Right-click it and choose Unarchive to bring it back.' : '';
  if (window.syncDropdowns) window.syncDropdowns();
}
// While a reply is being written, the button stops it; once you type, it queues your message instead
// (it goes the moment the reply finishes, like the Claude app's queue).
const inJam = () => !!(cur && cur.engine === 'jam');
const isRunning = () => (inJam() ? !!(window.TMJam && window.TMJam.working()) : isRunningHere()); const isRunningHere = () => !!(cur && lives[cur.key] && !lives[cur.key].done && !lives[cur.key].error);
// Helper agents still working in this chat's process with no reply running: the button stops them (Dec 2, 2026).
const idleAgents = () => { if (!cur || cur.key === 'new' || isRunning()) return 0; const s = sessions.find((x) => x.key === cur.key); return s && s.agents > 0 ? s.agents : 0; };
function renderSend() {
  const running = isRunning(); const typed = !!($('#input').value.trim() || attachments.length || reviewCount());
  const helpers = idleAgents(); const stop = (running || helpers > 0) && !typed;
  const go = $('#go'); const want = stop ? 'stop' : 'send';
  go.classList.toggle('stop', stop);
  if (inJam()) { go.title = stop ? 'Stop all its chats' : 'Send (Enter): it is on the page at once'; if (go._icon !== want) { go._icon = want; go.innerHTML = icon(want, stop ? 14 : 16); } go.disabled = !running && !typed; if ($('#go-now')) $('#go-now').hidden = true; if (!/^Switched account/.test(input.placeholder) && input.dataset.idle) input.placeholder = input.dataset.idle; renderStash(); renderCtx(); return; } // (Dec 31, 2026)
  // While Claude or GPT works, Enter puts the message into its reply (read after the step it is on); Gemini queues it
  const joins = running && cur ? joinsReply(cur.key) : '';
  const dotRun = !!(running && cur && runEngine(cur.key) === 'dot'); // a Dot takes a message at once, every time
  go.title = stop ? (running ? (dotRun ? 'Stop waiting for the answer (it still shows when it comes)' : 'Stop') : `Stop the ${helpers} helper agent${helpers === 1 ? '' : 's'}`) : joins ? `Send: ${joins} reads it after the step it is on (Enter). Ctrl+Enter: ${joins} reads it now.` : dotRun ? 'Send (Enter): it goes now, and the Dot reads it with the rest' : running ? 'Queue: it goes when this reply finishes (Enter). Ctrl+Enter sends it now.' : 'Send (Enter)'; go.setAttribute('aria-label', stop ? (running ? 'Stop' : 'Stop the helper agents') : running && !joins && !dotRun ? 'Queue' : 'Send');
  // Send now, next to it while a reply runs: into that reply (Claude stops the step it is on and reads it; GPT reads it
  // after its step, and wakes at once when it rests), or stop the reply and send (Gemini, an older Codex)
  const now = $('#go-now');
  if (now) {
    now.hidden = !(running && typed && cur && cur.key !== 'new' && M.sendNow && !dotRun);
    now.textContent = joins ? 'Send now' : 'Stop and send';
    now.title = joins === 'Claude' ? 'Claude stops the step it is on and reads it now (Ctrl+Enter)' : joins ? 'Goes into this reply: GPT reads it after the step it is on, at once if it rests (Ctrl+Enter)' : 'Stops this reply and sends yours right away (Ctrl+Enter)';
  }
  if (go._icon !== want) { go._icon = want; go.innerHTML = icon(want, stop ? 14 : 16); }
  go.disabled = !running && !typed && !helpers;
  const ph = joins ? `Working. ${joins} reads your message after this step...` : dotRun ? input.dataset.idle : running ? 'Working. Enter queues your message, Ctrl+Enter sends it now...' : input.dataset.idle;
  if (ph && input.placeholder !== ph && !/^Switched account/.test(input.placeholder)) input.placeholder = ph;
  renderStash(); renderCtx(); // the stash buttons follow what is typed; Compact waits while a reply runs (Dec 18, 2026)
}
const key = () => (cur ? cur.key : 'new');
const reviewCount = () => (window.TMChanges ? window.TMChanges.count(key()) : 0); // review comments waiting for this chat (src/ui/changes.js, Dec 18, 2026)
$('#acct').addEventListener('change', async (e) => { applyChrome(); await M.setPrefs(key(), { accountId: e.target.value }); $('#input').focus(); });

// ---------- auto-switch, inside the account switcher (Dec 7, 2026) ----------
// Tasmeer: "a slider asking us when to swithc and whcih whcih account to ... tucked isnide theAccount switcher". Under the
// account list, one quiet line: Auto-switch, on or off for every chat, and the picked account's rule in a few words. It
// opens to that account's own rule: how much of its 5-hour and of its week may be left before its chats move, and to
// which account (src/autoswitch.js does the moving; the hub keeps the rules, handler "auto-switch").
let asOpen = false; // open or shut, kept between openings of the list
// what is left of an account's tighter window, 5-hour or week (the room the app ranks targets by), or null
const roomPct = (a) => {
  const ws = ((a && a.usage && a.usage.windows) || []).filter((w) => (w.label === '5-hour' || w.label === 'Weekly') && typeof w.used === 'number');
  return ws.length ? Math.max(0, Math.min(...ws.map((w) => (w.resetsAt && w.resetsAt <= Date.now() ? 100 : 100 - w.used)))) : null;
};
function autoSwitchPanel({ place }) {
  if (!M.autoSwitch) return null;
  const A = org.autoSwitch || { on: true, rules: {}, range: { fiveHour: [0, 50], weekly: [0, 25] }, defaults: { fiveHour: 2, weekly: 2, to: 'any' } };
  const acct = acctById($('#acct').value);
  const plan = !!(acct && !acct.byok && (acct.engine === 'claude' || acct.engine === 'codex'));
  const targets = plan ? accounts.filter((x) => x.engine === acct.engine && x.id !== acct.id && !x.byok) : [];
  const rule = { ...A.defaults, ...((plan && A.rules && A.rules[acct.id]) || {}) };
  if (rule.to !== 'any' && !targets.some((t) => t.id === rule.to)) rule.to = 'any';
  let on = A.on !== false;
  const nameOf = (id) => (targets.find((t) => t.id === id) || {}).label || 'the one with the most room';
  const summary = () => (!on ? 'Off for every chat' : !acct ? '' : acct.byok ? 'Not for an API-key account' : !plan ? 'Only between Claude or Codex plans'
    : `at ${rule.fiveHour}% of 5-hour or ${rule.weekly}% of week, to ${rule.to === 'any' ? 'most room' : nameOf(rule.to)}`);

  const box = el('div', 'as'); box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Auto-switch');
  const head = el('div', 'as-head');
  const openBtn = el('button', 'as-open'); openBtn.type = 'button'; openBtn.disabled = !plan;
  const title = el('span', 'as-title'); title.append(iconEl('forward', 12), el('span', null, 'Auto-switch'));
  const sum = el('span', 'as-sum', summary()); sum.title = sum.textContent;
  const chev = el('span', 'as-chev'); chev.append(iconEl('chevronDown', 14));
  openBtn.append(title, sum, chev);
  const sw = el('button', 'switch'); sw.type = 'button'; sw.setAttribute('role', 'switch'); sw.setAttribute('aria-label', 'Auto-switch, for every chat');
  sw.title = 'Auto-switch for every chat: a chat moves to another account of its kind when this one runs low';
  head.append(openBtn, sw); box.append(head);

  const body = el('div', 'as-body');
  const note = el('div', 'as-note', 'Never to an account on your own API key. At 0% it waits until the account is out.');
  const save = async (patch) => {
    try {
      const r = await M.autoSwitch(patch);
      note.classList.toggle('err', !!(r && r.error));
      note.textContent = r && r.error ? r.error : 'Saved. Never to an account on your own API key. At 0% it waits until the account is out.';
    } catch (e) { note.classList.add('err'); note.textContent = 'Could not save: ' + String((e && e.message) || e); }
  };
  const show = () => { sum.textContent = summary(); sum.title = sum.textContent; sw.setAttribute('aria-checked', String(on)); body.classList.toggle('off', !on); };
  const toggle = (want) => { asOpen = want; body.hidden = !asOpen; openBtn.setAttribute('aria-expanded', String(asOpen)); place(); if (asOpen) body.scrollIntoView({ block: 'nearest' }); };
  sw.onclick = () => { on = !on; show(); save({ on }); };
  openBtn.onclick = () => toggle(!asOpen);

  if (plan) {
    const q = el('div', 'as-q'); q.append(document.createTextNode('When '), el('b', null, acct.label), document.createTextNode(' has this much left:'));
    q.querySelector('b').title = acct.label;
    body.append(q);
    for (const [k, lab, word] of [['fiveHour', '5-hour', 'its 5-hour limit'], ['weekly', 'Weekly', 'its weekly limit']]) {
      const row = el('label', 'as-row');
      const range = document.createElement('input'); range.type = 'range'; range.min = String(A.range[k][0]); range.max = String(A.range[k][1]); range.step = '1'; range.value = String(rule[k]);
      range.setAttribute('aria-label', `Switch when ${word} has this much left`);
      const val = el('output', 'as-val', rule[k] + '% left');
      const paint = () => { rule[k] = Number(range.value); val.textContent = rule[k] + '% left'; range.setAttribute('aria-valuetext', val.textContent); range.style.setProperty('--fill', ((rule[k] - A.range[k][0]) / (A.range[k][1] - A.range[k][0])) * 100 + '%'); show(); };
      range.oninput = paint; range.onchange = () => save({ account: acct.id, rule: { [k]: rule[k] } });
      paint(); row.append(el('span', 'as-lab', lab), range, val); body.append(row);
    }
    body.append(el('div', 'as-q', 'and move its chats to:'));
    const group = el('div', 'as-to'); group.setAttribute('role', 'radiogroup'); group.setAttribute('aria-label', 'Move its chats to');
    const opts = [];
    const option = (id, text, meta, level, disabled) => {
      const b = el('button', 'dd-item as-opt'); b.type = 'button'; b.setAttribute('role', 'radio'); b.disabled = !!disabled;
      if (id !== 'any') { const a = targets.find((t) => t.id === id); const s = el('i', 'dd-swatch'); s.style.background = T.hueOf(a); b.append(s); }
      const t = el('span', 'dd-text', text); t.title = text; b.append(t);
      if (meta) b.append(el('span', 'dd-meta' + (level ? ' ' + level : ''), meta));
      const mark = () => { const yes = rule.to === id; b.classList.toggle('on', yes); b.setAttribute('aria-checked', String(yes)); };
      b.onclick = () => { rule.to = id; for (const o of opts) o(); show(); save({ account: acct.id, rule: { to: id } }); };
      opts.push(mark); mark(); group.append(b);
    };
    option('any', 'The one with the most room');
    for (const t of targets) {
      const r = roomPct(t);
      option(t.id, t.label, !t.signedIn ? 'not signed in' : r == null ? '' : window.TMPicker ? TMPicker.limitWords(t.usage).map((x) => x.text).join(', ') : r + '% left', // both limits, by name (Dec 22, 2026)
        !t.signedIn || (r != null && r <= 10) ? 'crit' : r != null && r <= 30 ? 'low' : '', !t.signedIn);
    }
    if (!targets.length) group.append(el('div', 'as-none', `No other ${ENGINE_NAME[acct.engine]} account yet: add one under Accounts.`));
    body.append(group, note);
  }
  body.hidden = !(asOpen && plan); openBtn.setAttribute('aria-expanded', String(asOpen && plan));
  box.append(body); show();
  return box;
}
$('#acct').ddFooter = autoSwitchPanel; // drawn under the account list of the who-answers popover (Dec 21, 2026: the clean layout)
// The who-answers pill and its one popover (Dec 21, 2026: the clean layout): its rows drive the real selects above.
if (window.TMPicker) {
  pickerUI = TMPicker.mount({ T, acctById, iconEl, onOpen: () => { closeStashed(); $('#slash').hidden = true; if (window.TMPlace.close) window.TMPlace.close(); },
    setDefaultEffort: (effort) => { const a = acctById($('#acct').value); if (a) M.organise({ kind: 'default-effort', engine: a.engine, effort }); } }); // "Make High the default" (Dec 22, 2026)
  for (const id of ['#acct', '#model', '#effort', '#speed', '#mode']) $(id).addEventListener('change', () => pickerUI.refresh());
  pickerUI.refresh();
}
$('#mode').addEventListener('change', (e) => M.setPrefs(key(), { mode: e.target.value }));
$('#model').addEventListener('change', (e) => M.setPrefs(key(), { model: e.target.value }));
// The model list comes from the picked account itself, so it is always that login's current models.
function renderModels(acct) {
  const sel = $('#model'); sel.textContent = ''; sel.disabled = false;
  const info = acct?.models || { default: '', options: [] };
  // A Gemini chat keeps the model it started with: Antigravity takes a model only when a chat starts. Show the
  // model that wrote its last reply (read from the chat file), and lock the picker.
  if (acct?.engine === 'antigravity' && !isNewChat()) {
    const last = cur && [...(cur.items || [])].reverse().find((i) => i.role === 'assistant' && i.model);
    const name = last ? last.model : 'Model it started with';
    const o = el('option', null, name); o.value = prefs?.model || ''; o.dataset.short = name; sel.append(o);
    sel.value = o.value; sel.disabled = true;
    sel.closest('label').title = 'A Gemini chat keeps the model it started with: Antigravity takes a model only when a chat starts. Start a new chat for another model.';
    return;
  }
  const def = info.options.find((o) => o.value === info.default);
  const defName = info.defaultLabel || (def ? def.label : niceModel(info.default));
  const named = info.default || (acct?.engine === 'claude' && info.defaultLabel); // Claude Code says what its own default runs too (Dec 22, 2026)
  const d = el('option', null, named ? `${defName} (default)` : 'Default model'); d.value = ''; d.dataset.short = named ? defName : 'Model'; sel.append(d);
  let older = null; // Dec 22, 2026: the list is Claude Code's own (src/models.js); its older versions go in a group of their own, one that needs an update is shown but cannot be picked
  for (const o of info.options) {
    const x = el('option', null, o.label); x.value = o.value; x.title = o.desc || ''; if (o.meta) x.dataset.meta = o.meta; x.disabled = !!o.disabled;
    if (!o.old) { sel.append(x); continue; }
    if (!older) { older = document.createElement('optgroup'); older.label = 'Older versions'; } older.append(x);
  }
  if (older) sel.append(older);
  const want = prefs?.model || '';
  if (want && !info.options.some((o) => o.value === want)) { const x = el('option', null, `${want} (not in this account's list)`); x.value = want; x.dataset.short = want; sel.append(x); }
  sel.value = want;
  sel.closest('label').title = (info.options.find((o) => o.value === want) || def || {}).desc || 'Model for this chat';
}
const input = $('#input');
function grow() { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, window.innerHeight * 0.4) + 'px'; renderSend(); }
input.addEventListener('input', grow);
input.addEventListener('input', () => saveDraft());
input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit({ now: e.ctrlKey || e.metaKey }); } });
$('#go-now').addEventListener('click', () => { submit({ now: true }); input.focus(); });
$('#composer').addEventListener('submit', (e) => {
  e.preventDefault();
  if ((isRunning() || idleAgents()) && !input.value.trim() && !attachments.length) M.stop(cur.key); else submit();
});
function submit(opts = {}) { // opts.now: while a reply runs, send into it instead of queueing
  if (talkUI.on()) { const said = key(); talkUI.finish().then((ok) => { if (!ok) return; if (key() === said) submit(opts); else sendDraftOf(said); }); return; } // still talking: the last words first; if they did not come, nothing is sent (Dec 30, 2026)
  const text = input.value.trim(); if (!text && !attachments.length && !reviewCount()) return; // review comments alone are a message too (Dec 18, 2026)
  // Dec 21, 2026, round 2: a Codex /prompts:name line goes out as its full text (codex exec does not expand it); the box showed that text above it. One that needs a value it did not get is not sent.
  const out = slash.outgoing(text); if (out.error) { if (window.tmUI) window.tmUI.toast(out.error); return; }
  const running = isRunning();
  if (running && key() === 'new') return; // a brand-new chat takes its next message once it has its name
  if (!running) delete lives[key()];
  const k = key(); talkUI.sent(k, text); // a word corrected before sending teaches the ear
  input.value = ''; grow(); saveDraft();
  if (k === 'new') sentFromNew = Date.now();
  const sent = attachments; const files = sent.map((x) => x.path);
  if (!running) { lastSent[k] = text; lastFiles[k] = sent; } // to give them back if the send is refused before it starts
  attachments = []; renderAttach(); saveFiles(k, []);
  const go = running && opts.now && M.sendNow ? M.sendNow : M.send; const to = inJam() && window.TMJam ? window.TMJam.to() : undefined; const jam = inJam() ? window.TMJam : null; // to: in a jam, the ones it is for
  const giveBack = () => { if (cur && cur.key === k && !input.value.trim()) { input.value = text; grow(); saveDraft(); } filesBack(k, sent); };
  go(k, out.text, files, ...(to ? [to] : [])).then((r) => { if (r === 'refused') giveBack(); else if (jam) jam.sent(k); }, (e) => {
    // the phone's link (the desktop never fails here): never sent -> the words come back (wordsBack); sent but the
    // link dropped before the answer -> it may have arrived, so it is not sent again and the box stays empty
    if (e && e.code === 'lost') { if (window.tmUI) window.tmUI.toast('The connection dropped while sending. Check the chat before you send it again.'); return; }
    if (lastSent[k] === text) { delete lastSent[k]; delete lastFiles[k]; } // given back here, never a second time
    filesBack(k, sent);
    const where = wordsBack(k, text) === 'box' ? 'Your message is back in the box.' : 'Your message is saved as a draft in its chat.';
    if (window.tmUI) window.tmUI.toast(e && e.code === 'offline' ? 'Not connected. ' + where : 'Could not send: ' + String(e && e.message || e) + '. ' + where);
  });
}
// Enter while talking, and another chat was opened before the last words were in: the message goes to the chat it was said in, out of its draft,
// never the draft of the chat that is open now (Dec 30, 2026). A new chat has no name yet: there it stays a draft.
function sendDraftOf(k) {
  if (k === 'new') return; let text = ''; try { text = (localStorage.getItem(draftKey(k)) || '').trim(); } catch { /* storage off */ } const files = loadFiles(k); if (!text && !files.length) return;
  const out = slash.outgoing(text); if (out.error) return; try { localStorage.removeItem(draftKey(k)); } catch { /* storage off */ } saveFiles(k, []); talkUI.sent(k, text);
  const back = () => { wordsBack(k, text); filesBack(k, files); }; const to = window.TMJam && window.TMJam.to(k); M.send(k, out.text, files.map((x) => x.path), ...(to ? [to] : [])).then((r) => { if (r === 'refused') back(); else if (window.TMJam) window.TMJam.sent(k); }, back);
}
// Words that did not go: back in the box when their chat is open (above anything typed since), else kept as that
// chat's draft (above its draft). Never dropped. Returns 'box' or 'draft'.
function wordsBack(k, text) {
  const join = (have) => (have && have.trim() ? text + '\n\n' + have : text);
  if (cur && cur.key === k) { input.value = join(input.value); grow(); saveDraft(); return 'box'; }
  try { localStorage.setItem(draftKey(k), join(localStorage.getItem(draftKey(k)))); } catch { /* storage off */ }
  markDraft(k); return 'draft';
}
// A send refused before it started gives your files back to the chat they were for, open or not, in front of
// anything you attached since (never twice: both ways back can fire for one send).
function filesBack(k, list) {
  if (!list || !list.length) return;
  const merged = (have) => [...list, ...have.filter((x) => !list.some((y) => y.path === x.path))];
  if (cur && cur.key === k) { attachments = merged(attachments); renderAttach(); renderSend(); saveFiles(k); }
  else saveFiles(k, merged(loadFiles(k)));
}

// ---------- header / misc ----------
$('#folder').addEventListener('click', () => { if (isNewChat()) M.pickFolder(); });
$('#reveal').addEventListener('click', () => cur && M.reveal(cur.key));
$('#new').addEventListener('click', () => { M.open('new'); showScreen('chat'); });
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey && (e.key === 'n' || e.key === 'N')) { e.preventDefault(); M.open('new'); }
  if (e.ctrlKey && (e.key === 'k' || e.key === 'K' || e.key === 'f' || e.key === 'F')) { e.preventDefault(); $('#search').focus(); $('#search').select(); }
  if (e.key === 'Escape' && !$('#modal').hidden) closeAsk();
});
// The command palette and the shortcuts (Dec 18, 2026, src/ui/palette.js): what the window knows, handed over once.
if (window.TMPalette) window.TMPalette.init({
  isPhone, curKey: () => (cur ? cur.key : null), session: (k) => sessions.find((s) => s.key === k) || null, meta: metaOf, titleOf,
  sessions: () => sessions, isSide: (k) => /^side:/.test(String(k)), canKeepAwake: () => !!M.settingsMenu && !isPhone(),
  keeps: () => [{ min: 30, label: '30 minutes' }, { min: 120, label: '2 hours' }, { min: 1440, label: '1 day' }, { min: 10080, label: '1 week' }], // as the menu's (src/sidechat.js KEEP)
  changesAvailable: () => { const b = $('#changes-btn'); return !!b && !b.hidden; },
  terminalAvailable: () => { const b = $('#term-btn'); return !!b && !b.hidden; }, // the terminal's header button (Dec 19, 2026)
  where: (s) => { const p = String(s.cwd || '').split(/[\\/]/).filter(Boolean); return p.length ? p[p.length - 1] : ''; },
  folders: () => org.folders.map((f) => ({ id: f.id, name: f.name, count: f.order.length })),
  focusSearch: () => { if (isPhone()) showScreen('list'); $('#search').focus(); $('#search').select(); },
  openChat: (k) => { select(k); },
  openFolder: (id) => { // show the list, open the folder, and bring its heading into view
    if (isPhone()) showScreen('list'); else if (org.sideHidden) toggleSide();
    if (collapsed['__f_' + id]) { collapsed['__f_' + id] = false; M.setCollapsed(collapsed); }
    if (query) { $('#search').value = ''; $('#search').dispatchEvent(new Event('input')); } // the list is not narrowed to a search any more
    if (filter !== 'all') { const all = document.querySelector('#filter [data-f="all"]'); if (all) all.click(); }
    renderSide();
    const h = document.querySelector('#chats .group[data-group="__f_' + id + '"]'); if (h) { h.scrollIntoView({ block: 'center' }); h.focus(); }
  },
});
for (const box of ['#log', '#tasks']) $(box).addEventListener('click', (e) => { // links and Copy, in the chat and in a project's tasks
  const a = e.target.closest('a[data-ext]'); if (a) { e.preventDefault(); M.openExternal(a.getAttribute('href')); return; }
  const c = e.target.closest('.copy');
  if (c) { const code = c.closest('.code').querySelector('code').textContent; navigator.clipboard.writeText(code).then(() => { c.textContent = 'Copied'; setTimeout(() => { c.textContent = 'Copy'; }, 1200); }).catch(() => {}); return; }
  const r = e.target.closest('.reply-copy');
  if (r) navigator.clipboard.writeText(r._text || '').then(() => { r.innerHTML = icon('check', 14); r.title = 'Copied'; setTimeout(() => { r.innerHTML = icon('copy', 14); r.title = r.classList.contains('user-copy') ? 'Copy your message' : 'Copy this reply'; }, 1200); }).catch(() => {});
});

// ---------- dialog ----------
let onOk = null;
function ask({ title, help, value = '', placeholder = '', ok = 'OK', engine = false }, fn) {
  $('#m-title').textContent = title; $('#m-help').textContent = help || ''; $('#m-help').hidden = !help; $('#m-engine').hidden = !engine;
  $('#m-key').hidden = !engine || !M.addKeyAccount; // adding an account: or one with your own API key
  $('#m-input').value = value; $('#m-input').placeholder = placeholder; $('#m-ok').textContent = ok;
  onOk = fn; $('#modal').hidden = false; setTimeout(() => $('#m-input').focus(), 30);
}
function closeAsk() { $('#modal').hidden = true; onOk = null; }
$('#m-form').addEventListener('submit', async (e) => { e.preventDefault(); const eng = document.querySelector('input[name=eng]:checked').value; if (onOk) await onOk($('#m-input').value, eng); closeAsk(); });
$('#m-cancel').addEventListener('click', closeAsk);
$('#add-acct').addEventListener('click', () => ask({
  title: 'Add an account',
  help: 'A window opens where you sign in to that account (your browser handles the password). It shares the same chats as all your other accounts.',
  placeholder: 'A name for now; it shows the email once signed in', ok: 'Add and sign in', engine: true,
}, (name, eng) => M.addAccount({ engine: eng, name })));
$('#m-key').addEventListener('click', () => { closeAsk(); openKeyDialog(); });
// ---------- an account with your own API key, any model (Dec 5, 2026; Tasmeer: "peopel can bring there own keys too,"
// "of any model they want") ----------
// The key goes to the hub once, on Add or Save, and is never shown again: the field is a password field, emptied on close;
// changing an account leaves it empty, which keeps the saved key.
let keyProv = null; let keyEdit = null; let keyListed = [];
const keyCur = () => (keyProv || []).find((p) => p.id === $('#k-provider').value) || null;
function keyMsg(text, bad) { const m = $('#k-msg'); m.textContent = text || ''; m.classList.toggle('bad', !!bad); }
function keyFill(list) { const dl = $('#k-models'); dl.textContent = ''; for (const id of (list || []).slice(0, 2000)) { const o = document.createElement('option'); o.value = id; dl.append(o); } }
function keyRender() {
  const p = keyCur(); if (!p) return;
  $('#k-help').textContent = p.hint || '';
  $('#k-engine').hidden = p.engines.length < 2 || !!keyEdit;
  $('#k-base-row').hidden = !p.custom;
  $('#k-base').placeholder = p.example || '';
  $('#k-key').placeholder = keyEdit ? 'Leave empty to keep the saved key' : p.keyOptional ? 'Not needed for a model on this computer' : 'Paste your key';
  $('#k-model').placeholder = { openrouter: 'Like google/gemini-3-pro', anthropic: 'Like claude-sonnet-5-5', openai: 'Like gpt-6.2-sol' }[p.id] || 'The model\'s name';
}
function keyInput() {
  const p = keyCur(); const two = p && p.engines.length > 1;
  return { provider: p ? p.id : '', engine: two ? document.querySelector('input[name=keng]:checked').value : p ? p.engines[0] : '', baseUrl: $('#k-base').value.trim(),
    key: $('#k-key').value, model: $('#k-model').value.trim(), name: $('#k-name').value.trim(), models: keyListed, ...(keyEdit ? { id: keyEdit.id } : {}) };
}
async function openKeyDialog(edit = null) {
  if (!M.keyProviders) return;
  if (!keyProv) keyProv = await M.keyProviders();
  if (!keyProv || !keyProv.length) return;
  keyEdit = edit; keyListed = (edit && edit.byok.models) || [];
  const sel = $('#k-provider'); sel.textContent = '';
  for (const p of keyProv) { const o = document.createElement('option'); o.value = p.id; o.textContent = p.label; sel.append(o); }
  sel.value = edit ? edit.byok.provider : keyProv[0].id; sel.disabled = !!edit;
  const eng = document.querySelector(`input[name=keng][value=${edit ? edit.byok.engine : 'claude'}]`); if (eng) eng.checked = true;
  $('#k-base').value = edit ? edit.byok.baseUrl || '' : ''; $('#k-base').disabled = !!edit;
  $('#k-key').value = ''; $('#k-model').value = edit ? edit.byok.model : ''; $('#k-name').value = edit ? edit.name || '' : '';
  keyFill(keyListed);
  $('#k-title').textContent = edit ? 'Change key or model' : 'Add an API key account';
  $('#k-ok').textContent = edit ? 'Save' : 'Add';
  keyMsg(''); keyRender();
  $('#keydlg').hidden = false; setTimeout(() => (edit ? $('#k-model') : $('#k-key')).focus(), 30);
}
function closeKeyDialog() { $('#keydlg').hidden = true; keyEdit = null; $('#k-key').value = ''; keyMsg(''); }
$('#k-provider').addEventListener('change', () => { keyListed = []; keyFill([]); keyMsg(''); keyRender(); });
$('#k-cancel').addEventListener('click', closeKeyDialog);
$('#k-list').addEventListener('click', async () => {
  const b = $('#k-list'); b.disabled = true; keyMsg('Asking the service for its models...');
  try {
    const r = await M.keyModels(keyInput());
    if (r && Array.isArray(r.models)) {
      keyListed = r.models; keyFill(r.models);
      keyMsg(`The key works: ${r.models.length} model${r.models.length === 1 ? '' : 's'}. Pick one or type its name.`);
      if (!$('#k-model').value) $('#k-model').focus();
    } else keyMsg((r && r.error) || 'The service did not answer.', true);
  } catch (e) { keyMsg('Could not ask: ' + String(e && e.message || e), true); } finally { b.disabled = false; }
});
$('#k-form').addEventListener('submit', async (e) => {
  e.preventDefault(); const ok = $('#k-ok'); ok.disabled = true;
  try {
    const r = keyEdit ? await M.editKeyAccount(keyInput()) : await M.addKeyAccount(keyInput());
    if (r && r.error) { keyMsg(r.error, true); return; }
    closeKeyDialog();
  } catch (err) { keyMsg('Could not save: ' + String(err && err.message || err), true); } finally { ok.disabled = false; }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#keydlg').hidden) { e.preventDefault(); e.stopPropagation(); closeKeyDialog(); } }, true);
function askFolder(k) { ask({ title: 'New folder', placeholder: 'Folder name', ok: 'Create' }, (v) => M.organise({ kind: 'new-folder', name: v, ...(Array.isArray(k) ? { keys: k } : { key: k }) })); } // k: a chat, or several (Dec 20, 2026)
// ---------- limit resets (Dec 8, 2026) ----------
// Tasmeer: "I want to see and when I want to activate it, I want to activate it from over here, whether that's the
// five-hour one or weekly one, whether that's for Codex or for Claude". Each reset with what it clears, how many are
// left and when it ends; Use asks once more right there, and nothing is ever used without that second click.
function shortWhen(ms) { return new Date(ms).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } // hoisted: account rows draw before this line runs
function untilWords(ms) { const h = (ms - Date.now()) / 3600e3; return h < 1 ? 'within the hour' : h < 48 ? `in ${Math.round(h)} h` : `in ${Math.round(h / 24)} days`; }
let rsAcct = null; let rsBusy = false;
async function openResets(id) {
  if (!M.resets) return;
  const a = acctById(id); rsAcct = id; rsBusy = false;
  $('#rs-title').textContent = 'Resets'; $('#rs-lead').textContent = a ? `${a.label}, ${ENGINE_NAME[a.engine] || a.engine}` : '';
  const list = $('#rs-list'); list.textContent = ''; list.append(el('p', 'rs-wait', 'Checking with ' + (ENGINE_NAME[a && a.engine] || 'the service') + '...'));
  rsMsg(''); $('#resetdlg').hidden = false; $('#rs-close').focus();
  let r; try { r = await M.resets(id); } catch (e) { r = { items: [], error: String((e && e.message) || e) }; }
  if (rsAcct === id && !$('#resetdlg').hidden) renderResets(id, r || {});
}
function rsMsg(text, cls = '') { const m = $('#rs-msg'); m.textContent = text; m.className = cls; }
function renderResets(id, r) {
  const list = $('#rs-list'); list.textContent = '';
  if (r.error) rsMsg(r.error, 'err');
  const items = Array.isArray(r.items) ? r.items : [];
  if (!items.length) { list.append(el('p', 'rs-wait', r.note || (r.error ? '' : 'No resets on this account right now.'))); return; }
  if (r.note) list.append(el('p', 'rs-wait', r.note));
  for (const it of items) {
    const row = el('div', 'rs-item'); row.setAttribute('role', 'listitem');
    const top = el('div', 'rs-top'); top.append(el('b', 'rs-name', it.title), el('span', 'rs-left', it.total > 1 || it.left > 1 ? `${it.left} of ${it.total} left` : '1 left'));
    row.append(top, el('div', 'rs-clears', it.clears));
    if (it.detail) row.append(el('div', 'rs-detail', it.detail));
    const foot = el('div', 'rs-foot');
    if (it.expiresAt) { const h = (it.expiresAt - Date.now()) / 3600e3; foot.append(el('span', 'rs-ends' + (h < 48 ? ' soon' : h < 168 ? ' week' : ''), `Use by ${shortWhen(it.expiresAt)} (${untilWords(it.expiresAt)})`)); }
    else foot.append(el('span', 'rs-ends', it.usableNow ? 'No end date' : ''));
    const act = el('span', 'rs-act');
    if (!it.usableNow) act.append(el('span', 'rs-why', 'Not now: ' + (it.why || 'not available') + (it.nextAt > Date.now() ? `. The next one comes ${shortWhen(it.nextAt)}` : '')));
    else {
      const use = el('button', 'primary rs-use', 'Use'); use.type = 'button';
      use.onclick = () => { // the second click, right there: it cannot be undone
        act.textContent = ''; act.append(el('span', 'rs-sure', 'Use it now?'));
        const no = el('button', 'ghost-btn', 'Cancel'); no.type = 'button'; no.onclick = () => renderResets(id, r);
        const yes = el('button', 'primary', 'Use reset'); yes.type = 'button';
        yes.onclick = async () => {
          if (rsBusy) return; rsBusy = true; yes.disabled = no.disabled = true; yes.textContent = 'Using...';
          let out; try { out = await M.useReset(id, it.id); } catch (e) { out = { ok: false, error: String((e && e.message) || e) }; }
          rsBusy = false;
          if (rsAcct !== id) return;
          renderResets(id, { items: out.items || items, note: out.note || '' });
          rsMsg(out.text || out.error || '', out.ok ? 'ok' : 'err');
        };
        act.append(no, yes); yes.focus();
      };
      act.append(use);
    }
    foot.append(act); row.append(foot); list.append(row);
  }
}
function closeResets() { $('#resetdlg').hidden = true; rsAcct = null; }
$('#rs-close').addEventListener('click', closeResets);
$('#resetdlg').addEventListener('mousedown', (e) => { if (e.target.id === 'resetdlg') closeResets(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#resetdlg').hidden) { e.preventDefault(); e.stopPropagation(); closeResets(); } }, true);
M.onAsk(({ kind, id, name, key: k, keys, byok: kb }) => {
  if (kind === 'schedules' && window.schedUI) window.schedUI.open(); // the settings menu (Dec 18, 2026)
  if (kind === 'schedule-chat' && window.schedUI) window.schedUI.open({ chat: k }); // the chat menu: "Schedule a message..."
  if (kind === 'unattended' && window.schedUI) window.schedUI.openUnattended();
  if (window.memUI) { // notes, recipes, import, learn from a chat (Dec 18, 2026, package I)
    if (kind === 'notes') window.memUI.openNotes();
    if (kind === 'recipes') window.memUI.openRecipes();
    if (kind === 'import-bundle') window.memUI.openImport();
    if (kind === 'learn') { const s = sessions.find((x) => x.key === k); window.memUI.openLearn(k, { title: s ? titleOf(s) : '' }); }
    if (kind === 'recipe-chat') window.memUI.saveAsRecipe(k);
  }
  if (kind === 'reach' && window.openReach) window.openReach(); // settings menu: Telegram and phone messages (Dec 18, 2026)
  if (kind === 'resets' && id) openResets(id); // an account's menu: its limit resets
  if (kind === 'edit-key' && kb) openKeyDialog({ id, name, byok: kb }); // a key account's menu: change its key or model
  if (kind === 'rename') ask({ title: 'Rename account', value: name, ok: 'Save' }, (v) => M.renameAccount(id, v));
  if (kind === 'rename-chat') ask({ title: 'Rename chat', help: 'Only changes the name shown here. The chat itself is untouched.', value: name, ok: 'Save' }, (v) => M.organise({ kind: 'rename', key: k, title: v }));
  if (kind === 'new-folder') askFolder(Array.isArray(keys) && keys.length ? keys : k);
  if (kind === 'rename-folder') ask({ title: 'Rename folder', value: name, ok: 'Save' }, (v) => M.organise({ kind: 'rename-folder', id, name: v }));
});
M.onOrg((o) => {
  org = o; applyTheme(); applySide(); applyChrome(); applySpeaker(); applySettingsBtn();
  if (document.documentElement.classList.contains('still')) requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.remove('still')));
  if (cur && cur.key !== 'new') { const s = sessions.find((x) => x.key === cur.key); if (s && titleOf(s) !== cur.title) { cur.title = titleOf(s); renderHead(); } }
  renderSide();
});
// ---------- theme ----------
const THEMES = ['dark', 'light', 'system'];
function applyTheme() {
  const t = org.theme || 'dark';
  document.documentElement.dataset.theme = t;
  const b = $('#theme'); if (!b) return;
  b.innerHTML = icon(t === 'dark' ? 'moon' : t === 'light' ? 'sun' : 'system', 16);
  b.title = `Theme: ${t} (click to change)`;
}
$('#theme').addEventListener('click', () => { const t = THEMES[(THEMES.indexOf(org.theme || 'dark') + 1) % THEMES.length]; org.theme = t; applyTheme(); M.organise({ kind: 'theme', theme: t }); });

// ---------- wire up ----------
M.onAccounts((d) => { accounts = d.accounts; renderSide(); renderPicker(); });
let lastSessions = ''; let seenSessions = false; let wasDone = new Set();
M.onSessions((list) => {
  const doneNow = new Set(list.filter((s) => s.done && !(s.running || s.active)).map((s) => s.key));
  if (seenSessions) for (const k of doneNow) if (!wasDone.has(k)) freshDone[k] = performance.now();
  wasDone = doneNow; seenSessions = true;
  const sig = JSON.stringify(list.map((s) => [s.key, s.title, s.running, s.active, s.done, s.agents || 0, Math.floor((Date.now() - s.updated) / 60000), !!s.limited, s.cont ? [s.cont.on, s.cont.at] : 0, s.project ? [s.project.words, s.project.waits] : 0, !!s.worker])); // a project's counts, and a chat that became a worker (Dec 24, 2026); limited and cont: "Continue at reset" changes the row (Dec 18, 2026)
  if (sig === lastSessions) { sessions = list; return; }
  lastSessions = sig; sessions = list;
  if (cur && cur.key !== 'new') { const s = list.find((x) => x.key === cur.key); if (s && titleOf(s) !== cur.title) { cur.title = titleOf(s); renderHead(); } }
  renderSide(); renderPicker(); renderSend();
  if (!window.__tmFirstList && document.querySelector('#chats .chat')) { window.__tmFirstList = true; performance.mark('tm-first-list'); } // the phone's open time (tools/phone-perf.cjs)
});
M.onCollapsed((c) => { collapsed = c || {}; renderSide(); });
// Drafts are kept per chat, and survive a restart: switching chats never loses what you typed, nor the files
// you attached (Nov 26, 2026: a screenshot pasted in one chat used to follow you into every chat). A chat with
// something unsent says "Draft" in the list.
const draftKey = (k) => 'tm-draft:' + k;
const filesKey = (k) => 'tm-files:' + k;
function loadFiles(k) {
  try { const a = JSON.parse(localStorage.getItem(filesKey(k)) || '[]'); return Array.isArray(a) ? a.filter((f) => f && typeof f.path === 'string') : []; } catch { return []; }
}
function saveFiles(k = key(), list = attachments) {
  try { if (list.length) localStorage.setItem(filesKey(k), JSON.stringify(list)); else localStorage.removeItem(filesKey(k)); } catch { /* storage full or off: the files stay in the message box, just not kept */ }
  markDraft(k);
}
function hasDraft(k) { try { return !!(localStorage.getItem('tm-draft:' + k) || localStorage.getItem('tm-files:' + k)); } catch { return false; } } // no consts: the list can draw before they exist
const draftShown = new Map(); // chat key -> whether the list, as last drawn, shows it as a draft (set by the drawing itself)
function markDraft(k) { const on = hasDraft(k); if (draftShown.get(k) === on) return; draftShown.set(k, on); renderSide(); }
function saveDraft() { const k = key(); try { if (input.value) localStorage.setItem(draftKey(k), input.value); else localStorage.removeItem(draftKey(k)); } catch { /* storage off */ } markDraft(k); }
let sentFromNew = 0; // a new chat just sent: its follow-up draft moves with it when it gets its own key
M.onView((v) => {
  const moving = cur && cur.key === 'new' && v.key !== 'new' && Date.now() - sentFromNew < 120000; if (moving) talkUI.moved(v.key); else if (cur && cur.key !== v.key) talkUI.leave();
  const carry = moving ? input.value : ''; const carryFiles = moving ? attachments.slice() : [];
  cur = { ...v, justOpened: true }; prefs = null;
  try { if (carry) { localStorage.setItem(draftKey(v.key), carry); localStorage.removeItem(draftKey('new')); } input.value = localStorage.getItem(draftKey(v.key)) || ''; } catch { input.value = carry; }
  if (carryFiles.length) { saveFiles(v.key, carryFiles); saveFiles('new', []); }
  attachments = carryFiles.length ? carryFiles : loadFiles(v.key); renderAttach();
  grow(); renderHead(); renderLog(); renderSide(); renderPicker(); input.focus();
});
M.onAppend((d) => { if (!cur || d.key !== cur.key) return; delete held[d.key]; cur.items.push(...d.items); cur.appended = (cur.appended || 0) + d.items.length; redraw('tail'); });
M.onPrepend((d) => {
  if (!cur || d.key !== cur.key) return;
  const log = $('#log'); const fromBottom = log.scrollHeight - log.scrollTop; const a = anchorOf(log); // what you were reading
  cur.items = [...d.items, ...cur.items]; cur.more = d.more; renderLog();
  log.scrollTop = log.scrollHeight - fromBottom; // first guess, as before; then the block you were reading goes back to where it was (heights of far turns are estimates)
  if (a) { settleAnchor(log, a); lastAnchor = anchorOf(log); }
});
// Streamed words that the run just let go of (a step started, or the reply finished) stay up until
// the chat file has them, so they never blink out and back in.
function savedAlready(k, text) {
  if (!cur || cur.key !== k) return false;
  const want = text.trim().slice(0, 160);
  for (let i = cur.items.length - 1; i >= 0; i -= 1) { const it = cur.items[i]; if (it.role === 'user') break; if (it.role === 'assistant' && it.text && it.text.trim().slice(0, 160) === want) return true; }
  return false;
}
// A send refused before it started (Codex: the chat is open in the Codex app) gives your message back.
const lastSent = {}; const lastFiles = {};
function giveBack(k) {
  const files = lastFiles[k]; delete lastFiles[k]; filesBack(k, files);
  const text = lastSent[k]; delete lastSent[k]; if (!text) return;
  if (cur && cur.key === k) { if (!input.value.trim()) { input.value = text; grow(); saveDraft(); input.focus(); } }
  else { try { if (!localStorage.getItem(draftKey(k))) localStorage.setItem(draftKey(k), text); } catch { /* storage off */ } markDraft(k); }
}
M.onLive((d) => {
  ranHere[d.key] = Date.now();
  if (d.live && d.live.error && /nothing was sent/.test(d.live.error)) giveBack(d.key);
  const before = lives[d.key];
  const going = (l) => !!(l && !l.done && !l.error);
  if (before && before.text && !(d.live && d.live.text) && !savedAlready(d.key, before.text)) { held[d.key] = { text: before.text, at: Date.now() }; setTimeout(() => { if (cur && cur.key === d.key) renderLive(); }, 6100); }
  if (d.live) lives[d.key] = d.live; else delete lives[d.key];
  if (d.live && d.live.text) delete held[d.key];
  // A reply that streams sends its words 12 times a second. When nothing but the words changed, only they are drawn (Dec 22, 2026): the
  // list, the accounts, the header and the picker show nothing of them, and were built again each time (a third of a CPU core).
  if (going(before) && going(d.live) && justWords(before, d.live)) { if (cur && d.key === cur.key) redraw('words'); return; }
  if (cur && (d.key === cur.key || (cur.key === 'new' && d.key === 'new'))) {
    // a run starting or ending moves its steps between its own box and the chat: redraw the tail, quietly
    if (going(before) !== going(d.live)) { liveTextAt[d.key] = Date.now(); redraw('tail'); } else redraw('live');
  }
  renderSide();
});
// Everything the hub tells about a run, but for its words (and a text that starts or is over: the box then changes its shape)
const besidesWords = (l) => JSON.stringify({ ...l, text: !!l.text, thinking: !!l.thinking });
function justWords(a, b) { return besidesWords(a) === besidesWords(b); }
// Messages waiting for a chat to be free, as main.js keeps them.
M.onQueue((d) => {
  if (d.items && d.items.length) queues[d.key] = d.items; else delete queues[d.key];
  if (cur && cur.key === d.key) { redraw('live'); renderSend(); }
});
M.onPrefs((p) => { if ((cur ? cur.key : 'new') === p.key) { prefs = p; renderPicker(); renderCtx(); } });
// An update to the app landed: offer a restart that waits until no chat is running.
if (M.onUpdate) M.onUpdate((u) => {
  let row = $('#update'); if (!row) { row = el('div', 'update-row'); row.id = 'update'; $('.side-top').after(row); }
  row.textContent = '';
  row.append(iconEl('refresh', 14), el('span', 'grow', u.waiting ? 'Restarts when running chats finish' : 'Update ready'));
  const b = el('button', 'ghost-btn', u.waiting ? 'Now' : 'Restart'); b.type = 'button';
  b.title = u.waiting ? 'Restart right away: running chats stop' : 'Restart to load the update (waits for running chats to finish)';
  b.onclick = () => M.restart(!u.waiting);
  row.append(b);
});
M.onSelect((k) => M.open(k));

// ---------- sidebar width (drag the edge) and hiding it (Ctrl+B): a spring, 0.35 s, no bounce ----------
const rootStyle = document.documentElement.style;
let sideMotion = null;
const sideTarget = () => (org.sideHidden ? 0 : (org.sideWidth || 300));
function applySide(animate = false) {
  document.documentElement.classList.toggle('compact-list', !!org.compactList); // Settings > Compact list: one-line chat rows (Dec 21, 2026)
  if (org.sideHidden) window.SideUI.close(); // a popover never stays open over a hidden sidebar
  rootStyle.setProperty('--side-w', (org.sideWidth || 300) + 'px');
  const shell = $('#shell'); const target = sideTarget();
  if (!sideMotion) {
    sideMotion = new window.Motion({ col: target }, (v) => {
      rootStyle.setProperty('--side-col', Math.max(0, v.col).toFixed(2) + 'px');
      if (org.sideHidden && v.col <= 0.5) shell.classList.add('noside');
    });
    sideMotion.eps = { col: 0.5 };
    sideMotion.set({ col: target });
  }
  if (!org.sideHidden) shell.classList.remove('noside');
  if (animate) sideMotion.to({ col: target }, { duration: 0.35, bounce: 0 });
  else if (sideMotion.springs.col.target !== target) sideMotion.set({ col: target }); // never cut a slide short
}
(() => {
  const rz = $('#resizer'); let startX = 0; let startW = 0;
  rz.addEventListener('mousedown', (e) => {
    e.preventDefault(); startX = e.clientX; startW = $('#side').getBoundingClientRect().width;
    document.body.classList.add('resizing'); rz.classList.add('on');
    const move = (ev) => { const w = Math.max(200, Math.min(640, startW + ev.clientX - startX)); org.sideWidth = w; rootStyle.setProperty('--side-w', w + 'px'); sideMotion.set({ col: w }); };
    const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); document.body.classList.remove('resizing'); rz.classList.remove('on'); M.organise({ kind: 'side', width: org.sideWidth }); };
    document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
  });
  rz.addEventListener('dblclick', () => { org.sideWidth = 300; applySide(); M.organise({ kind: 'side', width: 300 }); });
})();
function toggleSide() { org.sideHidden = !org.sideHidden; applySide(true); M.organise({ kind: 'side', hidden: org.sideHidden }); }
$('#side-toggle').addEventListener('click', toggleSide);
$('#side-close').addEventListener('click', toggleSide);
document.addEventListener('keydown', (e) => { if (e.ctrlKey && (e.key === 'b' || e.key === 'B')) { e.preventDefault(); toggleSide(); } });
// ---------- the globe: browser tools for this chat, else Claude in Chrome ----------
// Once one of your own browsers is plugged in and switched on (the Browsers panel), the globe is this chat's
// switch for the browser tools, in Claude and GPT chats alike, and Claude in Chrome stays off (Nov 30, 2026).
// Before that it is the old switch for Claude in Chrome, for every Claude chat.
// (when the browsers could not start, browserState.note says why, and chats keep Claude in Chrome)
const browsersInUse = () => !browserState.note && (browserState.rows || []).some((r) => r.paired && r.allowed);
const chatBrowsersOn = () => !prefs || prefs.browsers !== false;
function applyChrome() {
  const b = $('#chrome');
  const eng = acctById($('#acct').value)?.engine;
  const modeBox = $('#mode').closest('label'); if (modeBox) modeBox.hidden = eng === 'antigravity'; // Antigravity uses its own permission settings
  if (browsersInUse()) {
    const on = chatBrowsersOn();
    b.classList.toggle('on', on);
    b.hidden = !(eng === 'claude' || (eng === 'codex' && browserState.codex));
    const live = browserState.rows.filter((r) => r.state === 'connected' && r.allowed).map((r) => r.label);
    b.title = on ? `Browser tools are ON for this chat: it can use ${live.length ? live.join(', ') : 'your plugged-in browsers'}. Click to turn them off for this chat.` : 'Browser tools are OFF for this chat. Click to turn them on.';
    b.setAttribute('aria-label', 'Browser tools for this chat');
    b.setAttribute('aria-checked', String(on)); if (pickerUI) pickerUI.refresh();
    return;
  }
  const on = org.chrome !== false;
  b.classList.toggle('on', on);
  b.title = on ? 'Claude in Chrome is ON: Claude can use your Chrome through the extension. Click to turn off.' : 'Claude in Chrome is OFF. Click to turn on.';
  b.hidden = eng !== 'claude'; // only Claude Code links to the Claude in Chrome extension
  b.setAttribute('aria-label', 'Claude in Chrome');
  b.setAttribute('aria-checked', String(on)); if (pickerUI) pickerUI.refresh();
}
$('#chrome').addEventListener('click', () => {
  if (browsersInUse()) { const on = chatBrowsersOn(); if (prefs) prefs.browsers = !on; applyChrome(); M.setPrefs(key(), { browsers: !on }); return; }
  org.chrome = !(org.chrome !== false); applyChrome(); M.organise({ kind: 'chrome', on: org.chrome });
});

// ---------- Browsers: the profiles chats may use (Nov 30, 2026) ----------
// One row per Chrome, Edge or Brave profile on this PC. Connect plugs a profile in once (the app's own
// extension, loaded unpacked); after that the row's switch says whether chats may use it.
const BROWSER_WORDS = { new: 'not set up', connected: 'connected', closed: 'closed', paused: 'disconnected in the browser' };
function renderBrowsers() {
  const rows = browserState.rows || [];
  const panel = $('#browsers-panel'); panel.hidden = !rows.length && !browserState.note;
  const tucked = !!collapsed.__browsers;
  $('#brow-toggle').classList.toggle('shut', tucked);
  const paired = rows.filter((r) => r.paired).length;
  $('#brow-count').textContent = paired ? String(paired) : '';
  const dots = $('#brow-dots'); dots.textContent = ''; dots.hidden = !tucked;
  if (tucked) for (const r of rows) { const d = el('i', r.state === 'connected' ? 'on' : ''); d.title = `${r.label}: ${BROWSER_WORDS[r.state] || r.state}`; dots.append(d); }
  window.SideUI.browsersBtn(!panel.hidden, paired); // the footer's browsers button opens this panel as a popover (Dec 21, 2026)
  const noteText = browserState.note || (!browserState.codex && rows.some((r) => r.paired) ? 'GPT chats cannot use browsers yet: Codex refused the tools.' : '');
  const note = $('#brow-note'); note.textContent = noteText; note.hidden = !noteText || tucked;
  const box = $('#browsers'); box.hidden = tucked; box.textContent = '';
  if (!tucked) for (const r of rows) box.append(browserRow(r));
}
function browserRow(r) {
  const row = el('div', 'brow'); row.dataset.id = r.id;
  const mark = el('span', 'bmark', (r.browser || '?').slice(0, 1)); mark.setAttribute('aria-hidden', 'true');
  const n = el('span', 'bn');
  const st = el('span', 'bstate' + (r.update ? ' warn' : ''), r.update ? 'update: click Reload on the extensions page' : `${r.browser}, ${BROWSER_WORDS[r.state] || r.state}`);
  if (r.update) st.title = `${r.label} runs an older Tasmeer Multi extension. Open its extensions page and click Reload on Tasmeer Multi.`;
  n.append(el('span', 'bname', r.profile), st);
  row.append(mark, n);
  if (r.state === 'new') {
    const b = el('button', 'ghost-btn bconnect', 'Connect'); b.type = 'button';
    b.title = `Plug ${r.label} into Tasmeer Multi: it opens that profile's extensions page and walks you through three steps, once.`;
    b.onclick = () => connectBrowser(r);
    row.append(b);
    row.title = r.label;
  } else {
    const sw = el('button', 'switch'); sw.type = 'button'; sw.setAttribute('role', 'switch');
    sw.setAttribute('aria-checked', String(!!r.allowed)); sw.setAttribute('aria-label', `Chats may use ${r.label}`);
    sw.title = r.allowed ? `Chats may use ${r.label}. Click to stop them.` : `Chats may not use ${r.label}. Click to let them.`;
    sw.onclick = () => { r.allowed = !r.allowed; sw.setAttribute('aria-checked', String(r.allowed)); M.browserAllow(r.id, r.allowed); applyChrome(); };
    row.append(sw);
    row.title = `${r.label}\nDouble-click to see the setup steps again.`;
    row.ondblclick = (e) => { if (!e.target.closest('.switch, .bsites')) connectBrowser(r); };
    row.append(sitesBox(r));
  }
  return row;
}
// Under a plugged-in browser: the switch "Ask before new sites" and the sites always allowed in it (a chip each, with a remove button)
function sitesBox(r) {
  const box = el('div', 'bsites');
  const line = el('div', 'bsites-line'); line.append(el('span', 'bsites-label', 'Ask before new sites'));
  const sw = el('button', 'switch'); sw.type = 'button'; sw.setAttribute('role', 'switch');
  const on = r.askSites === true; // off unless turned on (Dec 4, 2026)
  sw.setAttribute('aria-checked', String(on)); sw.setAttribute('aria-label', `Ask before a chat uses a new site in ${r.label}`);
  sw.title = on ? 'A chat asks you before it reads or acts on a site it has not used yet. Click to stop asking.' : 'Chats use any site here without asking. Click to ask first.';
  sw.onclick = () => { r.askSites = !(r.askSites === true); sw.setAttribute('aria-checked', String(r.askSites)); M.browserAskSites(r.id, r.askSites); };
  line.append(sw); box.append(line);
  const chips = el('div', 'bchips');
  for (const site of r.sites || []) {
    const chip = el('span', 'bchip'); chip.dataset.site = site; chip.title = `Chats may always use ${site} in ${r.label}`;
    const x = el('button', 'bchip-x', '\u00d7'); x.type = 'button'; x.setAttribute('aria-label', `Remove ${site}`); x.title = `Ask again before a chat uses ${site}`;
    x.onclick = () => { chip.remove(); M.browserForgetSite(r.id, site); r.sites = (r.sites || []).filter((s) => s !== site); chips.hidden = !chips.children.length; };
    chip.append(el('span', 'bchip-name', site), x); chips.append(chip);
  }
  chips.hidden = !chips.children.length;
  box.append(chips);
  return box;
}
let setupFor = null; let setupTimer = null;
async function connectBrowser(r) {
  let res; try { res = await M.browserConnect(r.id); } catch (e) { res = { error: String(e && e.message || e) }; }
  clearTimeout(setupTimer);
  setupFor = r.id;
  $('#bs-title').textContent = `Plug in ${r.label}`;
  if (!res || res.error) {
    $('#bs-lead').textContent = (res && res.error) || 'That did not work. Try again.';
    $('#bs-body').hidden = true;
  } else {
    $('#bs-lead').textContent = res.opened ? `${res.browser} is opening its extensions page in that profile. Do this once:` : `Open ${r.label} and go to ${res.extensionsUrl}. Then:`;
    $('#bs-step1').textContent = res.browser === 'Edge' ? 'Turn on Developer mode (left side, under Extensions).' : 'Turn on Developer mode (top right).';
    $('#bs-path').textContent = res.path;
    const st = $('#bs-status'); st.textContent = 'Waiting for the extension to connect...'; st.classList.remove('done');
    $('#bs-body').hidden = false;
  }
  $('#bsetup').hidden = false;
  setTimeout(() => $('#bs-close').focus(), 30);
}
function closeSetup() { $('#bsetup').hidden = true; setupFor = null; clearTimeout(setupTimer); }
function setupCheck() { // the extension said hello: say so, then get out of the way
  if (!setupFor || $('#bsetup').hidden) return;
  const r = (browserState.rows || []).find((x) => x.id === setupFor);
  const st = $('#bs-status');
  if (!r || r.state !== 'connected' || st.classList.contains('done') || $('#bs-body').hidden) return;
  st.textContent = 'Connected.'; st.classList.add('done');
  setupTimer = setTimeout(closeSetup, 1200);
}
$('#bs-close').addEventListener('click', closeSetup);
$('#bsetup').addEventListener('mousedown', (e) => { if (e.target === $('#bsetup')) closeSetup(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#bsetup').hidden) { e.preventDefault(); e.stopPropagation(); closeSetup(); } }, true);
$('#bs-copy').addEventListener('click', async () => {
  const b = $('#bs-copy'); const text = $('#bs-path').textContent;
  try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; }
  catch { const range = document.createRange(); range.selectNodeContents($('#bs-path')); const s = getSelection(); s.removeAllRanges(); s.addRange(range); b.textContent = 'Selected: press Ctrl+C'; }
  setTimeout(() => { b.textContent = 'Copy'; }, 1500);
});
$('#brow-toggle').addEventListener('click', () => { collapsed.__browsers = !collapsed.__browsers; M.setCollapsed(collapsed); renderBrowsers(); });
function takeBrowsers(s) { if (!s || !Array.isArray(s.rows)) return; browserState = s; renderBrowsers(); applyChrome(); setupCheck(); }
if (M.onBrowsers) M.onBrowsers(takeBrowsers);
if (M.browsers) M.browsers().then(takeBrowsers, () => {});

// Delete key on a chat in the list (or the open chat when the list has focus) deletes it, after the confirm box.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Delete') return;
  const row = document.activeElement?.closest?.('.chat');
  const k = row ? row.dataset.key : (document.activeElement === document.body && cur && cur.key !== 'new' ? cur.key : null);
  if (k) { e.preventDefault(); M.deleteChat(k); }
});

// ---------- voice ----------
// Double-click the message box (or press Talk): what you say is written down on this PC, at the cursor, until you are done (Dec 30, 2026; src/ui/talk.js).
const talkUI = window.TMTalk.mount({ input, key, grow, save: saveDraft, about: () => (cur && cur.items ? cur.items.slice(-60).map((i) => i.text || '').join('\n').slice(-40000) : ''), toDraft: (k, text) => { try { if (text) localStorage.setItem(draftKey(k), text); else localStorage.removeItem(draftKey(k)); } catch { /* storage off */ } markDraft(k); } });
// Speaker: on = read every finished reply aloud. Right-click reads the last reply now (or stops the voice).
function applySpeaker() {
  const b = $('#speaker'); b.classList.toggle('on', !!org.readAloud);
  b.innerHTML = icon(org.readAloud ? 'speaker' : 'speakerOff', 16); b.setAttribute('aria-checked', String(!!org.readAloud)); // a switch in the who-answers popover (Dec 21, 2026)
  b.title = org.readAloud ? 'Reading replies aloud (click to turn off). Right-click: read the last reply now.' : 'Read replies aloud is off (click to turn on). Right-click: read the last reply now.';
}
$('#speaker').addEventListener('click', () => { org.readAloud = !org.readAloud; applySpeaker(); M.organise({ kind: 'read-aloud', on: org.readAloud }); });
$('#speaker').addEventListener('contextmenu', (e) => { e.preventDefault(); if (cur && cur.key !== 'new') M.speakLast(cur.key); });

// ---------- quick wins (Dec 18, 2026): the undo toast, the prompt stash, the context chip, the settings button ----------
// Undo: the hub says what it did ('undo-toast': text, id, ms) and holds the old state; Undo asks it to put it back.
// The desktop draws its own small toast; the phone uses the phone's (net/ui.js). One at a time: a new one replaces the old.
let undoTimer = null;
function hideUndo(now) {
  clearTimeout(undoTimer); undoTimer = null;
  const t = $('#undo-toast'); if (!t) return;
  t.removeAttribute('id');
  if (now) t.remove(); else { t.classList.add('leaving'); setTimeout(() => t.remove(), 180); }
}
function showUndo(d) {
  if (M.where === 'server' && window.tmUI) { window.tmUI.toast(d.text, { action: 'Undo', ms: d.ms || 6000, onAction: () => M.undo(d.id) }); return; }
  hideUndo(true);
  const t = el('div', 'undo-toast'); t.id = 'undo-toast'; t.setAttribute('role', 'status');
  const b = el('button', 'ut-act', 'Undo'); b.type = 'button';
  b.onclick = () => { hideUndo(); M.undo(d.id); };
  t.append(el('span', 'ut-text', d.text), b); document.body.append(t);
  undoTimer = setTimeout(() => hideUndo(), d.ms || 6000);
}
if (M.onUndoToast) M.onUndoToast(showUndo);

// Prompt stash: park the message box (words and attached files) for this chat; "Stashed (n)" lists them.
function renderStash() {
  const bar = $('#stashbar'); if (!bar) return;
  if (!M.stashAdd) { bar.hidden = true; return; }
  const n = (stashes[key()] || []).length; const typed = !!(input.value.trim() || attachments.length);
  $('#stash-btn').hidden = !typed; $('#stashed-btn').hidden = !n; $('#stashed-btn').textContent = `Stashed (${n})`;
  bar.hidden = !typed && !n;
  if (!n) closeStashed();
}
let stashBusy = false;
async function stashNow() {
  if (stashBusy || !M.stashAdd) return;
  const text = input.value; if (!text.trim() && !attachments.length) return;
  const k = key(); stashBusy = true;
  try {
    const ok = await M.stashAdd(k, { text, files: attachments.map((f) => ({ ...f })) });
    if (ok && key() === k && input.value === text) { input.value = ''; attachments = []; renderAttach(); grow(); saveDraft(); saveFiles(k, []); input.focus(); }
  } catch (e) { if (window.tmUI) window.tmUI.toast('Could not stash it: ' + String((e && e.message) || e) + '. It is still in the box.'); } finally { stashBusy = false; }
}
function closeStashed() { const b = $('#stashed'); if (b) b.hidden = true; const t = $('#stashed-btn'); if (t) t.setAttribute('aria-expanded', 'false'); }
function openStashed() {
  const list = stashes[key()] || []; const box = $('#stashed'); if (!list.length) return;
  box.textContent = '';
  for (const it of list) {
    const b = el('button', 'stashed-item'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.title = 'Bring it back above what is in the box';
    b.append(el('span', 'si-label', it.label), el('span', 'si-when', ago(it.at)));
    b.onclick = () => pickStash(it.id);
    box.append(b);
  }
  box.hidden = false; $('#stashed-btn').setAttribute('aria-expanded', 'true');
}
async function pickStash(id) {
  const k = key(); closeStashed();
  let r;
  try { r = await M.stashPick(k, id, input.value, attachments); } catch (e) { if (window.tmUI) window.tmUI.toast('Could not bring it back: ' + String((e && e.message) || e)); return; }
  if (!r || key() !== k) return; // another chat is open now: nothing changed, it stays stashed
  input.value = r.text; attachments = r.files || []; renderAttach(); grow(); saveDraft(); saveFiles(k); input.focus();
  M.stashDrop(k, id).catch(() => {}); // removed only now that the box has it
}
$('#stash-btn').addEventListener('click', stashNow);
$('#stashed-btn').addEventListener('click', () => { if ($('#stashed').hidden) openStashed(); else closeStashed(); });
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 's' || e.key === 'S')) { e.preventDefault(); stashNow(); }
  else if (e.key === 'Escape' && !$('#stashed').hidden) closeStashed();
});
document.addEventListener('pointerdown', (e) => { if (!$('#stashed').hidden && !e.target.closest('#stashed, #stashed-btn')) closeStashed(); });
if (M.onStash) M.onStash((d) => { if (d.items && d.items.length) stashes[d.key] = d.items; else delete stashes[d.key]; if (key() === d.key) renderStash(); });

// Context nearly full: the chip in the header (quiet from 80 %, amber with Compact from 90 %), from the CLI's own numbers.
function renderCtx() {
  const box = $('#ctx'); if (!box) return;
  const c = cur && cur.key !== 'new' ? ctxs[cur.key] : null; const chip = c && c.chip;
  if (!chip) { box.hidden = true; return; }
  box.hidden = false; box.dataset.level = chip.level; $('#ctx-text').textContent = chip.text;
  const seat = acctById(prefs && prefs.accountId);
  const canCompact = chip.compact && !!seat && seat.engine === 'claude'; // /compact goes to Claude Code: only when Claude answers next
  const who = c.engine === 'codex' ? 'Codex' : 'Claude Code';
  box.title = `${chip.text}: ${c.tokens.toLocaleString('en-US')} of ${c.window.toLocaleString('en-US')} tokens, as ${who} counts them.`
    + (chip.level === 'warn' && !canCompact ? (c.engine === 'codex' ? ' Codex has no compact this app can send. A new chat starts with an empty context.' : ' Claude must be the one answering next to compact.') : '');
  const cb = $('#ctx-compact'); const busy = isRunning();
  cb.hidden = !canCompact; cb.disabled = busy;
  cb.title = busy ? 'Wait until the reply is done' : 'Sends /compact: Claude summarises the chat to make room';
}
$('#ctx-compact').addEventListener('click', () => { if (cur && cur.key !== 'new' && !isRunning()) M.send(cur.key, '/compact'); });
if (M.onContext) M.onContext((d) => { if (d.chip) ctxs[d.key] = d; else delete ctxs[d.key]; if (cur && cur.key === d.key) renderCtx(); });

// Settings: for now the one switch (keep the PC awake while chats work), in a menu; only the desktop has it.
function applySettingsBtn() { const b = $('#settings-btn'); if (b) b.hidden = !M.settingsMenu; } // the menu holds Schedules too now, so it shows on every desktop (Dec 18, 2026)
$('#settings-btn').addEventListener('click', () => { if (M.settingsMenu) M.settingsMenu(); });

// ---------- attach, paste and drop files ----------
let attachments = []; // the open chat's files: { path, name, ext, size, thumb, dims }, kept per chat (saveFiles)
const fmtSize = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n >= 1024 ? Math.round(n / 1024) + ' KB' : n + ' B');
// The files waiting in a message box as chips (the main box's #attach, a side chat's #sc-attach, Dec 7, 2026).
function renderChips(box, list, remove) {
  box.textContent = ''; box.hidden = !list.length;
  list.forEach((f, i) => {
    const chip = el('span', 'file-chip' + (f.thumb ? ' pic' : '')); chip.title = f.path;
    // a picture shows whole, 64 px tall, the way the Claude app shows it before you send; a click opens it
    if (f.thumb) { const im = document.createElement('img'); im.src = f.thumb; im.alt = ''; im.title = 'See it bigger'; im.onclick = () => showPicture(f.path); chip.append(im); }
    else chip.append(el('span', 'file-ext', f.ext || 'FILE'));
    const info = el('span', 'file-info'); info.append(el('span', 'file-name', f.name), el('span', 'file-meta', [f.ext, f.dims, f.size != null ? fmtSize(f.size) : ''].filter(Boolean).join(', ')));
    chip.append(info);
    const x = el('button', 'icon-btn'); x.type = 'button'; x.title = 'Remove'; x.setAttribute('aria-label', 'Remove ' + f.name); x.innerHTML = icon('close', 12);
    x.onclick = () => remove(i);
    chip.append(x); box.append(chip);
  });
}
function renderAttach() { renderChips($('#attach'), attachments, (i) => { attachments.splice(i, 1); renderAttach(); renderSend(); saveFiles(); }); }
// A preview (max 256 px, sharp at 64 px tall on a 2x screen) so the chip shows the picture, without keeping the
// full image in memory.
function thumbOf(file) {
  return new Promise((resolve) => {
    if (!/^image\//.test(file.type)) return resolve(null);
    const url = URL.createObjectURL(file); const im = new Image();
    im.onload = () => {
      const k = Math.min(1, 256 / Math.max(im.width, im.height)); const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      resolve({ thumb: c.toDataURL('image/jpeg', 0.8), dims: im.width + '×' + im.height });
    };
    im.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
    im.src = url;
  });
}
// k: the chat the files were added in. Saving a pasted picture takes a moment; if you switch chats meanwhile,
// the files still go to the chat you added them in, not to the one now open.
// Each file as a chip's data: { path, name, ext, size, thumb, dims }. A pasted picture or screenshot has no file on disk
// yet, so it is saved first. Shared by the main box and side chats (Dec 7, 2026).
async function attachRecords(fileList) {
  const add = [];
  for (const f of fileList) {
    let p = M.pathOf(f);
    if (!p) { // pasted image or screenshot: no file on disk yet, so save it
      const ext = (f.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
      p = await M.saveAttachment(f.name && f.name !== 'image.png' ? f.name : 'pasted.' + ext, await f.arrayBuffer());
    }
    if (p && !add.some((x) => x.path === p)) {
      const name = p.split(/[\\/]/).pop().replace(/^\d+-[0-9a-f]+-/, '');
      const t = await thumbOf(f);
      add.push({ path: p, name, ext: (name.includes('.') ? name.split('.').pop() : (f.type.split('/')[1] || '')).toUpperCase().slice(0, 5), size: f.size, thumb: t && t.thumb, dims: t && t.dims });
    }
  }
  return add;
}
async function addFiles(fileList, k = key()) {
  if (!M.saveAttachment) return; // the phone sends files from phase 2 on
  const add = await attachRecords(fileList);
  const open = key() === k; const list = open ? attachments : loadFiles(k);
  for (const a of add) if (!list.some((x) => x.path === a.path)) list.push(a);
  if (open) { renderAttach(); renderSend(); input.focus(); }
  saveFiles(k, list);
}
$('#attach-btn').addEventListener('click', () => $('#file-pick').click());
$('#file-pick').addEventListener('change', (e) => { const files = [...e.target.files]; e.target.value = ''; if (files.length) addFiles(files); });
input.addEventListener('paste', (e) => {
  const files = [...(e.clipboardData?.files || [])];
  if (files.length) { e.preventDefault(); addFiles(files); }
});
// Files dropped ANYWHERE in the window attach to the message. (Only the chat area used to take them; a
// file let go over the sidebar went to Electron, which opens it in place of the app.)
const dropZone = $('#main');
const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
// Over an open side chat they go to the side chat instead (Dec 7, 2026: they used to land in the main chat's box).
const sideDrop = (e) => !!(sideCur && e.target && e.target.closest && e.target.closest('#sidechat'));
document.addEventListener('dragover', (e) => {
  if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
  const side = sideDrop(e); $('#sidechat').classList.toggle('dropping', side); dropZone.classList.toggle('dropping', !side);
});
document.addEventListener('dragleave', (e) => { if (hasFiles(e) && !e.relatedTarget) { dropZone.classList.remove('dropping'); $('#sidechat').classList.remove('dropping'); } });
document.addEventListener('drop', (e) => {
  if (!hasFiles(e)) return; e.preventDefault(); dropZone.classList.remove('dropping'); $('#sidechat').classList.remove('dropping');
  if (sideDrop(e)) addSideFiles([...e.dataTransfer.files]); else addFiles([...e.dataTransfer.files]);
});

$('#acct-toggle').addEventListener('click', () => { collapsed.__accounts = !collapsed.__accounts; M.setCollapsed(collapsed); renderSide(); });
// the clean layout (Dec 21, 2026): the lists are popovers now, so one folded away in the old sidebar opens unfolded; the strip follows the footer's width
window.SideUI.hooks.open.accts = () => { if (collapsed.__accounts) { collapsed.__accounts = false; M.setCollapsed(collapsed); renderAccounts(); } };
window.SideUI.hooks.open.browsers = () => { if (collapsed.__browsers) { collapsed.__browsers = false; M.setCollapsed(collapsed); renderBrowsers(); } };
window.SideUI.hooks.fit = () => window.SideUI.renderStrip(accounts);

// ---------- effort ----------
function renderEfforts(acct) {
  const sel = $('#effort'); const box = sel.closest('label');
  const info = acct?.models || {};
  let e = info.efforts;
  // the picked model's own levels and speeds, as its CLI names them (Dec 31, 2026). A Claude model with no levels has no row.
  const picked = prefs?.model || (acct?.engine === 'codex' ? info.default : '');
  const m = picked ? (info.options || []).find((o) => o.value === picked) : null;
  if (m && m.efforts && (m.efforts.length || acct?.engine === 'claude')) e = { default: info.efforts?.default || '', options: m.efforts };
  renderSpeeds(m ? m.speeds : info.speeds);
  box.hidden = !e || !e.options?.length;
  sel.textContent = '';
  if (box.hidden) return;
  const defLabel = (e.options.find((o) => o.value === e.default) || {}).label || e.default;
  const d = el('option', null, e.default ? `${defLabel} (default)` : 'Default'); d.value = ''; d.dataset.short = e.default ? defLabel : 'Effort'; d.dataset.of = e.default || ''; d.title = (e.options.find((o) => o.value === e.default) || {}).desc || ''; sel.append(d);
  for (const o of e.options) { const x = el('option', null, o.label); x.value = o.value; x.title = o.desc || ''; sel.append(x); }
  const want = prefs?.effort || '';
  sel.value = e.options.some((o) => o.value === want) ? want : '';
}
$('#effort').addEventListener('change', (e) => M.setPrefs(key(), { effort: e.target.value }));
// ---------- speed ----------
// '' is the CLI's normal speed; a pick the model does not offer shows (and runs) as that.
function renderSpeeds(speeds) {
  const sel = $('#speed'); const box = sel.closest('label'); const list = speeds || [];
  box.hidden = !list.length; sel.textContent = '';
  if (box.hidden) return;
  const normal = el('option', null, 'Standard'); normal.value = ''; sel.append(normal);
  for (const s of list) { const x = el('option', null, s.label); x.value = s.value; x.title = s.desc || ''; sel.append(x); }
  sel.value = list.some((s) => s.value === prefs?.speed) ? prefs.speed : '';
}
$('#speed').addEventListener('change', (e) => M.setPrefs(key(), { speed: e.target.value }));

// ---------- slash commands ----------
// Dec 21, 2026, round 2: "/" opens the menu at the start of any word, for the engine that answers (src/ui/slash.js, slash-core.js).
// `commands` holds Claude's list and, with an `engine` field, Codex's and Gemini's (src/enginecmds.js through the same channel).
var commands = []; // (var: the box's empty text may ask for it before this line has run)
const slashEngine = () => acctById($('#acct').value)?.engine;
const slash = window.TMSlash.mount({ input, box: $('#slash'), el, engine: slashEngine, commands: () => commands, loading: () => !commands.length, grow });
M.onCommands((c) => { commands = c || []; if (document.activeElement === input) slash.render(); applyIdleHint(); });
M.commands().then((c) => { commands = c || []; applyIdleHint(); });

// ---------- usage ----------
function resetText(ms, txt) {
  if (!ms) return txt ? 'resets ' + txt : '';
  const d = new Date(ms); const mins = Math.round((ms - Date.now()) / 60000);
  if (mins <= 0) return 'resets now';
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (mins < 60) return `resets in ${mins} min (${time})`;
  if (mins < 24 * 60) return `resets in ${Math.floor(mins / 60)}h ${mins % 60}m (${time})`;
  return `resets ${d.toLocaleDateString(undefined, { weekday: 'short' })} ${time}`;
}
const usageAge = (u) => { const m = Math.round((Date.now() - u.at) / 60000); return m < 2 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago'; };
// How long until a window resets: "4m 32s", "3h 10m", "2d 20h" (seconds in the last hour, ticking).
// The exact date and time are in the tooltip.
function untilText(w) {
  if (!w.resetsAt) return String(w.resetsText || '').replace(/:00(?=\s*[ap]\.?m)/i, ''); // only a weekday and time came back: "Mon 9 AM"
  const s = Math.floor((w.resetsAt - Date.now()) / 1000);
  if (s <= 0) return 'now';
  if (s < 3600) return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
  const m = Math.floor(s / 60);
  if (m < 1440) { const h = Math.floor(m / 60); const r = m % 60; return r ? `${h}h ${r}m` : `${h}h`; }
  const d = Math.floor(m / 1440); const h = Math.floor((m % 1440) / 60); return h ? `${d}d ${h}h` : `${d}d`;
}
const resetWhen = (w) => (w.resetsAt ? new Date(w.resetsAt).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : (w.resetsText || 'at an unknown time'));
function resetCell(w, cls = 'ureset') {
  const c = el('span', cls); const t = untilText(w); if (!t) return c;
  c.append(iconEl('refresh', 10), el('span', null, t)); c.title = `${w.group ? w.group + ', ' : ''}${w.label} resets ${resetWhen(w)}`;
  if (w.resetsAt) c.dataset.resetAt = String(w.resetsAt); // ticks every second (tickUsage)
  return c;
}
// "just now", "12s ago", "4m ago", "2h ago": how fresh the numbers are, ticking
const agoShort = (at) => { const s = Math.max(0, Math.floor((Date.now() - at) / 1000)); return s < 5 ? 'just now' : s < 60 ? `${s}s ago` : s < 3600 ? `${Math.floor(s / 60)}m ago` : `${Math.floor(s / 3600)}h ago`; };
function freshness(cls, at, prefix) { const n = el('span', cls, prefix + agoShort(at)); n.dataset.checkedAt = String(at); n.dataset.prefix = prefix; n.title = 'Checked ' + new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' }) + '. It checks again on its own every 3 minutes.'; return n; }
// Every second: move the countdowns and the "checked ... ago" times in place (no redraw).
function tickUsage() {
  for (const n of document.querySelectorAll('[data-reset-at]')) { const s = n.querySelector('span'); const t = untilText({ resetsAt: Number(n.dataset.resetAt) }); if (s && s.textContent !== t) s.textContent = t; }
  for (const n of document.querySelectorAll('[data-checked-at]')) { const t = n.dataset.prefix + agoShort(Number(n.dataset.checkedAt)); if (n.textContent !== t) n.textContent = t; }
}
setInterval(tickUsage, 1000);
const leftOf = (w) => (w.used == null ? null : Math.max(0, 100 - w.used));
const levelOf = (left) => (left == null ? '' : left <= 10 ? ' low' : left <= 30 ? ' mid' : '');
function usageBars(u) {
  if (!u || !u.windows || !u.windows.length) return null;
  const box = el('span', 'ubars'); let group = null;
  for (const w of u.windows) {
    // Gemini: models share limits in groups ("Gemini models", "Claude and GPT models"): a small heading per group
    if (w.group && w.group !== group) { group = w.group; box.append(el('span', 'ugroup', group)); }
    const left = leftOf(w);
    const r = el('span', 'ubar' + levelOf(left));
    const lab = el('span', 'ulabel', w.short || w.label); lab.title = w.label; r.append(lab); // Gemini: short model names
    const track = el('span', 'utrack'); const fill = el('span', 'ufill');
    fill.style.width = (left == null ? 0 : left) + '%'; // the bar shows what is LEFT
    track.append(fill); r.append(track);
    r.append(el('span', 'uleft', left == null ? '' : left + '% left'), resetCell(w));
    r.title = `${w.group ? w.group + ', ' : ''}${w.label}: ${w.used == null ? 'usage unknown' : w.used + '% used, ' + left + '% left'}. Resets ${resetWhen(w)}. Checked ${usageAge(u)}.${u.extra ? ' (' + u.extra + ')' : ''}`;
    box.append(r);
  }
  return box;
}
// Both limits of the account that answers, right under the box and by name, the tight one in amber or red (back there Dec 22,
// 2026; Tasmeer: "its really hard to tell which limit we are approaching, weekly or 5h, and old app had good way to tell").
function renderUsageLine(acct) {
  const line = $('#usage-line'); const u = acct && acct.usage;
  line.hidden = !u || !u.windows || !u.windows.length; line.textContent = '';
  if (line.hidden) return;
  for (const w of u.windows) {
    const left = w.resetsAt && w.resetsAt <= Date.now() ? 100 : leftOf(w); // its time came: full again until the next check says more
    const it = el('span', 'uitem' + levelOf(left)); const [, when, clock] = resetText(w.resetsAt, w.resetsText).match(/^(.*?)( \(.*\))?$/);
    const bar = el('span', 'ulimit'); bar.setAttribute('aria-hidden', 'true'); const fill = el('i'); fill.style.width = (left == null ? 0 : left) + '%'; bar.append(fill);
    const words = el('span', 'uwords'); if (left != null) words.append(el('span', 'upct', left + '% left'));
    if (when) words.append(el('span', 'ureset', (left == null ? '' : ', ') + when)); if (clock) words.append(el('span', 'uclock', clock)); // the phone leaves out the clock
    it.append(el('b', null, (w.group ? w.group + ' ' : '') + w.label), bar, words); line.append(it);
  }
  line.append(freshness('uage', u.at, 'checked '));
  line.title = `Usage for ${acct.label}${u.failedAt && u.failedAt > u.at ? '. The last check failed, so these numbers may be old.' : ''}`;
}
// the countdowns move every minute even when nothing else redraws
setInterval(() => { renderAccounts(); renderSeats(); const a = acctById($('#acct').value); if (a) renderUsageLine(a); if (pickerUI) pickerUI.refresh(); }, 60000);
$('#usage-refresh').addEventListener('click', () => { const b = $('#usage-refresh'); b.classList.add('spinning'); b.disabled = true; M.refreshUsage(); });
M.onUsageDone(() => { const b = $('#usage-refresh'); b.classList.remove('spinning'); b.disabled = false; });

// "Today 1:16 AM", "Yesterday 9:02 PM", "Nov 20, 3:40 PM"
function when(ts) {
  const d = new Date(ts); if (isNaN(d)) return '';
  const t = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const today = new Date(); const y = new Date(Date.now() - 86400000);
  if (d.toDateString() === today.toDateString()) return 'Today ' + t;
  if (d.toDateString() === y.toDateString()) return 'Yesterday ' + t;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ', ' + t;
}

applyTheme(); applySpeaker(); applySide();

// ---------- the phone (Dec 3, 2026; DESIGN.md, "The phone") ----------
// When the server serves this page to a narrow screen, the chat list is the first screen and a chat the
// second, with back in between: the back button, Android's back, the iPhone's swipe (net/ui.js turns
// history steps into 'tm-back'). The desktop app never gets any of it (M.where is the server's).
const phoneMQ = matchMedia('(max-width: 600px)');
function isPhone() { return M.where === 'server' && phoneMQ.matches; }
function applyPhone() {
  const d = document.documentElement;
  d.classList.toggle('phone', isPhone());
  if (isPhone()) { if (!d.dataset.screen) d.dataset.screen = 'list'; } else delete d.dataset.screen;
  for (const b of document.querySelectorAll('#chats .chat')) b.draggable = !isPhone();
}
function showScreen(name) {
  if (!isPhone()) return;
  const d = document.documentElement.dataset;
  if (d.screen === name) return;
  if (name === 'chat' || name === 'sidechat' || name === 'changes' || name === 'terminal' || name === 'tasks' || name === 'jam') history.pushState({ tmScreen: name }, ''); // back returns from it (the Changes panel is a screen too, Dec 18, 2026)
  d.screen = name;
}
window.addEventListener('tm-show-chat', () => showScreen('chat')); // a notification's Open on the phone
window.addEventListener('tm-back', () => {
  if (!isPhone() || document.documentElement.dataset.screen !== 'chat') return;
  document.documentElement.dataset.screen = 'list'; input.blur();
});
// A long press (500 ms, a touch that stays within 8 px) opens what a right-click opens on the desktop.
function longPress(node, fn) {
  let timer = null; let x = 0; let y = 0;
  const stop = () => { clearTimeout(timer); timer = null; node.classList.remove('pressing'); };
  node.addEventListener('pointerdown', (e) => {
    delete node.dataset.pressed; // a new touch: a long press whose own click never came (the sheet took the finger) must not eat this tap
    if (e.pointerType !== 'touch' || !isPhone()) return;
    x = e.clientX; y = e.clientY; node.classList.add('pressing');
    timer = setTimeout(() => { timer = null; node.classList.remove('pressing'); node.dataset.pressed = '1'; if (navigator.vibrate) navigator.vibrate(8); fn(); }, 500);
  });
  node.addEventListener('pointermove', (e) => { if (timer && Math.hypot(e.clientX - x, e.clientY - y) > 8) stop(); });
  node.addEventListener('pointerup', stop); node.addEventListener('pointercancel', stop); node.addEventListener('pointerleave', stop);
  node.addEventListener('click', (e) => { if (node.dataset.pressed) { delete node.dataset.pressed; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
}
$('#back').addEventListener('click', () => history.back());
$('#chat-more').addEventListener('click', () => { if (cur && cur.key !== 'new') M.chatMenu(cur.key); });
$('#phone-accts').addEventListener('click', () => { if (window.tmUI) window.tmUI.panel($('#acct-panel')); }); // its own header (Accounts 7, refresh, add, theme) is the sheet's title
$('#phone-more').addEventListener('click', async () => {
  if (!window.tmUI) return;
  const ask = async (f) => { try { return typeof M[f] === 'function' ? await M[f]() : null; } catch { return null; } };
  const [info, devices, gh] = await Promise.all([ask('serverInfo'), ask('devices'), ask('ghStatus')]);
  const checkpoints = window.cpUI ? await window.cpUI.settingsSpec().catch(() => null) : null; // how often a copy of the folder is saved (Dec 18, 2026)
  window.tmUI.settings({ server: location.host || (info && info.hostname), rttMs: M.rttMs, build: info && info.build, devices: devices || [], gh, theme: org.theme, checkpoints,
    folderNames: { on: org.folderNames !== false, set: (on) => M.organise({ kind: 'folder-names', on }) }, // Dec 21, 2026, round 2: the Folder names switch on the phone
    // scheduled messages and unattended runs open their own screens above the sheet; so do messages when you are away (Dec 18, 2026)
    schedules: window.schedUI ? () => window.schedUI.open() : null, unattended: window.schedUI ? () => window.schedUI.openUnattended() : null,
    memory: window.memUI ? [['Notes for every chat', () => window.memUI.openNotes()], ['Recipes', () => window.memUI.openRecipes()], ['Import chat bundle', () => window.memUI.openImport()]] : null, // package I, Dec 18, 2026
    onReach: () => { if (window.openReach) window.openReach(); },
    onPalette: window.TMPalette ? () => window.TMPalette.open() : null }); // the command palette (Dec 18, 2026)
});
// The accounts button on the list screen shows the seat token of the account that answers next.
const phoneSeat = new Map();
function renderPhoneSeat() {
  const a = acctById(prefs && prefs.accountId) || accounts[0]; const b = $('#phone-accts');
  if (!a) { b.replaceChildren(); return; }
  b.replaceChildren(tokenFor(phoneSeat, a, 28));
}
M.onAccounts(() => setTimeout(renderPhoneSeat));
M.onPrefs(() => setTimeout(renderPhoneSeat));
// The phone's keyboard: keep the message box above it (Safari on the iPhone does not resize the page for it).
if (window.visualViewport) {
  const vv = window.visualViewport;
  const fit = () => document.documentElement.style.setProperty('--kb', Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) + 'px');
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
}
// What this place has: a control whose call is missing is not here (Explorer, voice, local files; Claude in
// Chrome needs the person's own Chrome, which a server does not have).
for (const [sel, f] of [['#reveal', 'reveal'], ['#mic', 'voiceType'], ['#speaker', 'speakLast'], ['#attach-btn', 'saveAttachment'], ['#sc-attach-btn', 'saveAttachment'], ['#viewer-folder', 'revealFile']]) if (typeof M[f] !== 'function') $(sel).classList.add('not-here');
if (M.where === 'server') $('#chrome').classList.add('not-here');
phoneMQ.addEventListener('change', applyPhone);
applyPhone();

// ---------- side chats (Dec 3, 2026) ----------
// A temporary copy of the open chat in a panel to its right (the phone: a screen of its own): you talk to it while
// the chat keeps working, and it is deleted when the time picked for it is up. The panel reuses the chat's pieces
// (messages, steps, questions, the activity line, queued messages) with a small box of its own.
let sides = [];      // every side chat: { key, parent, parentTitle, title, created, expiresAt, running }
let sideCur = null;  // the one open beside the chat: { key, parent, parentTitle, title, items, expiresAt }
const sidesOf = (parent) => sides.filter((s) => s.parent === parent).sort((a, b) => a.created - b.created);
const scInput = $('#sc-input');
const sideRunning = () => !!(sideCur && lives[sideCur.key] && !lives[sideCur.key].done && !lives[sideCur.key].error);
function sideLeft(exp, running) { // "deletes in 1 h 59 m"
  const ms = (exp || 0) - Date.now();
  if (ms <= 0) return running ? 'deleting after this reply' : 'deleting now';
  const m = Math.floor(ms / 60000); if (m < 1) return 'deletes in under a minute';
  const d = Math.floor(m / 1440); const h = Math.floor((m % 1440) / 60);
  return d ? `deletes in ${d} d ${h} h` : h ? `deletes in ${h} h ${m % 60} m` : `deletes in ${m} m`;
}
function renderSideButton() {
  const b = $('#side-chat'); const k = cur && cur.key;
  const can = !!k && k !== 'new' && cur.engine !== 'antigravity' && cur.engine !== 'dot' && cur.engine !== 'jam' && !sides.some((s) => s.key === k);
  b.hidden = !can;
  const n = can ? sidesOf(k).length : 0; const c = $('#side-count'); c.hidden = !n; c.textContent = String(n);
  b.classList.toggle('on', !!(sideCur && sideCur.parent === k));
}
function renderSideHead() {
  if (!sideCur) return;
  const s = sides.find((x) => x.key === sideCur.key) || sideCur;
  $('#sc-parent').textContent = 'of ' + (s.parentTitle || 'a chat'); $('#sc-parent').title = s.parentTitle || '';
  const left = $('#sc-left'); left.textContent = sideLeft(s.expiresAt, sideRunning()); left.classList.toggle('soon', (s.expiresAt || 0) - Date.now() < 5 * 60000);
  const mine = sidesOf(sideCur.parent); const sw = $('#sc-switch'); sw.hidden = mine.length < 2;
  if (mine.length > 1) {
    sw.textContent = '';
    mine.forEach((x, i) => { const o = el('option', null, `Side chat ${i + 1}`); o.value = x.key; sw.append(o); });
    sw.value = sideCur.key;
  }
}
function renderSideNote() {
  $('#sc-note').textContent = { edit: 'Edit mode: it edits files. Claude asks before other commands.', ask: 'Ask mode: it answers. Claude asks before it changes anything.' }[$('#sc-mode').value] || 'Bypass mode: it edits and runs commands without asking you.';
}
// A side chat's own files (Dec 7, 2026; Tasmeer: "in the Side chat, it doent take the things that main chat does, 1
// screnehsots, 2 docs and stuff"): pasted screenshots, dropped or picked files, as chips in its box like the main one's,
// kept per side chat until sent (saveFiles / loadFiles with its key), given back if a send is refused.
let sideFiles = [];
function renderSideAttach() {
  renderChips($('#sc-attach'), sideFiles, (i) => { sideFiles.splice(i, 1); renderSideAttach(); renderSideSend(); if (sideCur) saveFiles(sideCur.key, sideFiles); });
}
async function addSideFiles(fileList) {
  if (!M.saveAttachment || !sideCur || !fileList.length) return; // the phone sends files from phase 2 on
  const k = sideCur.key;
  const add = await attachRecords(fileList);
  const open = !!(sideCur && sideCur.key === k); const list = open ? sideFiles : loadFiles(k);
  for (const a of add) if (!list.some((x) => x.path === a.path)) list.push(a);
  if (open) { renderSideAttach(); renderSideSend(); scInput.focus(); }
  saveFiles(k, list);
}
function renderSideSend() {
  const go = $('#sc-go'); const typed = !!scInput.value.trim() || sideFiles.length > 0; const stop = sideRunning() && !typed;
  go.classList.toggle('stop', stop);
  const want = stop ? 'stop' : 'send'; if (go._icon !== want) { go._icon = want; go.innerHTML = icon(want, stop ? 14 : 16); }
  go.title = stop ? 'Stop' : sideRunning() ? 'Queue: it goes when this reply finishes (Enter)' : 'Send (Enter)';
  go.setAttribute('aria-label', stop ? 'Stop' : 'Send');
  go.disabled = !stop && !typed;
}
// The run going on in it: your message until the file has it, who is answering and what it is doing, its words
// so far, a question it asks, an error; then messages waiting for it to be free.
function sideLiveNodes() {
  const k = sideCur.key; const live = lives[k]; const out = [];
  if (live) {
    const busy = !live.done && !live.error; const asking = busy && !!live.ask; const working = busy && !asking;
    const t0 = (live.startedAt || 0) - 2000;
    if (busy && live.user && !sideCur.items.some((i) => i.role === 'user' && (tsOf(i) || 0) >= t0)) { const w = el('div', 'user-wrap live-part'); w.append(...userNodes(live.user, 'msg user pending')); out.push(w); }
    const box = el('div', 'msg assistant live live-part');
    const acc = accounts.find((x) => x.label === live.account && (!live.engine || x.engine === live.engine)) || { id: 'live:' + live.account, label: live.account || '?', engine: live.engine || 'claude' };
    const who = el('div', 'who'); const tok = T.make(acc, 16, { busy: working }); inPhase(tok.querySelector('.seat-busy'), 1100);
    who.append(tok, el('span', 'who-text' + (asking ? ' asking' : ''), asking ? `${live.account} ${live.ask.kind === 'question' ? 'is asking you' : 'needs your OK'}` : working ? `${live.account} is working` : live.account || ''));
    box.append(who);
    if (live.text) { const d = el('div', 'body'); d.innerHTML = window.renderMarkdown(live.text); box.append(d); }
    if (asking) box.append(askCard(k, live)); else if (working) box.append(...activityNodes(live, k));
    if (live.error) box.append(el('div', 'error', live.error));
    out.push(box);
  }
  out.push(...queueNodes(k));
  return out;
}
function renderSideHist() {
  const log = $('#sc-log'); const hist = log.querySelector('.sc-hist'); const stick = log.scrollHeight - log.scrollTop - log.clientHeight < 160;
  hist.textContent = '';
  if (sideCur) { const frag = document.createDocumentFragment(); for (const b of groupItems(sideCur.items)) frag.append(blockNode(b, true)); hist.append(frag); }
  renderSideLive(stick);
}
function renderSideLive(stick) {
  const log = $('#sc-log'); const live = log.querySelector('.sc-live');
  if (stick === undefined) stick = log.scrollHeight - log.scrollTop - log.clientHeight < 160;
  live.textContent = '';
  if (sideCur) live.append(...sideLiveNodes());
  if (sideCur && sideCur.justOpened) { sideCur.justOpened = false; stick = true; }
  if (stick) log.scrollTop = log.scrollHeight;
  renderSideHead(); renderSideSend();
}
function showSidePanel({ again = false } = {}) {
  if (window.TMChanges && window.TMChanges.isOpen()) window.TMChanges.close(); // the Changes panel has the same place (Dec 18, 2026)
  if (window.TMProjects && window.TMProjects.isOpen()) window.TMProjects.close(); // and so do a project's tasks (Dec 24, 2026)
  if (window.TMTerm && window.TMTerm.isOpen()) window.TMTerm.close(); // so does the terminal (Dec 19, 2026)
  $('#sidechat').hidden = false; $('#sc-resizer').hidden = false; $('#shell').classList.add('sc-on');
  // the phone shows it as its own screen; one sent again (the phone came back online) does not pull it off its list
  if (isPhone() && !(again && document.documentElement.dataset.screen === 'list')) showScreen('sidechat');
  renderSideButton(); renderSideNote(); renderSideHist();
}
function closeSidePanel(tellApp) {
  const was = sideCur; sideCur = null;
  $('#sidechat').hidden = true; $('#sc-resizer').hidden = true; $('#shell').classList.remove('sc-on');
  if (isPhone() && document.documentElement.dataset.screen === 'sidechat') document.documentElement.dataset.screen = 'chat';
  renderSideButton();
  if (tellApp && was && M.sideOpen) M.sideOpen(null);
}
if (M.onSides) {
  M.onSides((list) => { sides = Array.isArray(list) ? list : []; renderSideButton(); renderSideHead(); });
  M.onSideView((v) => {
    if (!v) { if (sideCur) closeSidePanel(false); return; }
    if (cur && v.parent !== cur.key) return; // a side chat of another chat is not shown beside this one
    const fresh = !sideCur || sideCur.key !== v.key;
    sideCur = { ...v, items: (v.items || []).slice(), justOpened: fresh || (sideCur && sideCur.justOpened) };
    if (fresh) { scInput.value = ''; sideFiles = loadFiles(v.key); renderSideAttach(); } // its own files, kept until sent
    showSidePanel({ again: !!v.again });
  });
  M.onSideAppend((d) => { if (!sideCur || d.key !== sideCur.key) return; sideCur.items.push(...(d.items || [])); renderSideHist(); });
  M.onSideGone((d) => {
    sides = sides.filter((s) => s.key !== d.key);
    if (sideCur && sideCur.key === d.key) closeSidePanel(false);
    renderSideButton();
    const say = { expired: 'Side chat deleted: its time ran out.', deleted: 'Side chat deleted.', kept: 'Kept: it is now in your chat list.' }[d.why];
    if (say && window.tmUI) window.tmUI.toast(say);
  });
  M.onLive((d) => { if (sideCur && d.key === sideCur.key) renderSideLive(); });
  M.onQueue((d) => { if (sideCur && d.key === sideCur.key) renderSideLive(); });
  M.onPrefs((p) => { if (sideCur && p.key === sideCur.key) { $('#sc-mode').value = p.mode === 'edit' || p.mode === 'ask' ? p.mode : 'full'; renderSideNote(); } });
  M.onView((v) => { // another chat: its own side chats, not this one's; this chat again: the app follows its side chat again
    if (sideCur && v.key !== sideCur.parent) closeSidePanel(true); else if (sideCur && M.sideOpen) M.sideOpen(sideCur.key);
    renderSideButton();
  });
}
$('#side-chat').addEventListener('click', () => {
  if (!cur || !M.sideMenu) return;
  const open = !!(sideCur && sideCur.parent === cur.key);
  if (open && isPhone() && document.documentElement.dataset.screen !== 'sidechat') { showScreen('sidechat'); return; } // open but behind the chat
  if (open) { closeSidePanel(true); return; }
  const mine = sidesOf(cur.key);
  if (mine.length) M.sideOpen(mine[mine.length - 1].key); else M.sideMenu(cur.key);
});
// the phone: the side chat is a screen with its own step in history; back (the button, Android's, an iPhone swipe) closes it
$('#sc-close').addEventListener('click', () => { if (isPhone() && document.documentElement.dataset.screen === 'sidechat') history.back(); else closeSidePanel(true); });
window.addEventListener('tm-back', () => { if (isPhone() && document.documentElement.dataset.screen === 'sidechat') closeSidePanel(true); });
$('#sc-more').addEventListener('click', () => { if (sideCur) M.sideMenu(sideCur.key); });
$('#sc-new').addEventListener('click', () => { if (sideCur) M.sideMenu(sideCur.parent); });
$('#sc-switch').addEventListener('change', (e) => { if (e.target.value) M.sideOpen(e.target.value); });
$('#sc-mode').addEventListener('change', (e) => { if (sideCur) M.setPrefs(sideCur.key, { mode: e.target.value }); renderSideNote(); });
function scGrow() { scInput.style.height = 'auto'; scInput.style.height = Math.min(scInput.scrollHeight, window.innerHeight * 0.3) + 'px'; renderSideSend(); }
function scSubmit() {
  if (!sideCur) return; const text = scInput.value.trim(); const sent = sideFiles; if (!text && !sent.length) return;
  const k = sideCur.key; scInput.value = ''; sideFiles = []; renderSideAttach(); saveFiles(k, []); scGrow();
  const back = () => { // never sent: the words and the files come back to this side chat
    const open = !!(sideCur && sideCur.key === k);
    if (open && !scInput.value.trim()) { scInput.value = text; scGrow(); }
    const have = open ? sideFiles : loadFiles(k); const merged = [...sent, ...have.filter((x) => !sent.some((y) => y.path === x.path))];
    if (open) { sideFiles = merged; renderSideAttach(); renderSideSend(); }
    saveFiles(k, merged);
  };
  M.send(k, text, sent.map((f) => f.path)).then((r) => { if (r === 'refused') back(); }, (e) => { back(); if (window.tmUI) window.tmUI.toast('Could not send: ' + String(e && e.message || e)); });
}
scInput.addEventListener('paste', (e) => { const files = [...(e.clipboardData?.files || [])]; if (files.length) { e.preventDefault(); addSideFiles(files); } });
$('#sc-attach-btn').addEventListener('click', () => $('#sc-file-pick').click());
$('#sc-file-pick').addEventListener('change', (e) => { const files = [...e.target.files]; e.target.value = ''; if (files.length) addSideFiles(files); });
scInput.addEventListener('input', scGrow);
scInput.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); scSubmit(); } });
$('#sc-box').addEventListener('submit', (e) => { e.preventDefault(); if (sideRunning() && !scInput.value.trim() && !sideFiles.length) M.stop(sideCur.key); else scSubmit(); });
$('#sc-log').addEventListener('click', (e) => { const c = e.target.closest('.reply-copy'); if (c && c._text) navigator.clipboard.writeText(c._text).catch(() => {}); });
setInterval(() => { if (sideCur && !document.hidden) renderSideHead(); }, 5000); // the time left
// its width: dragged, kept with the app's settings (double-click: back to 420 px)
const applyScWidth = () => document.documentElement.style.setProperty('--sc-w', (org.sideChatWidth || 420) + 'px');
M.onOrg(() => applyScWidth());
(() => {
  const rz = $('#sc-resizer'); let startX = 0; let startW = 0;
  rz.addEventListener('mousedown', (e) => {
    e.preventDefault(); startX = e.clientX; startW = $('#sidechat').getBoundingClientRect().width;
    document.body.classList.add('resizing'); rz.classList.add('on');
    const max = () => Math.max(320, Math.round(window.innerWidth * 0.6));
    const move = (ev) => { const w = Math.max(320, Math.min(max(), startW - (ev.clientX - startX))); org.sideChatWidth = w; applyScWidth(); };
    const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); document.body.classList.remove('resizing'); rz.classList.remove('on'); M.organise({ kind: 'sidechat', width: org.sideChatWidth }); };
    document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
  });
  rz.addEventListener('dblclick', () => { org.sideChatWidth = 420; applyScWidth(); M.organise({ kind: 'sidechat', width: 420 }); });
})();

M.init().then(() => M.open('new'));
