// A jam, the window's side (Dec 31, 2026): several full chats on one job, one shared page. The page IS the open chat (its messages are the
// page's), so the message box, talking, files, drafts and the list work as in any chat. This file adds what a jam has more:
//   #jam-bar  the row under the header: who is in and how each stands (a click opens or closes that chat beside the page), Plan, Stop / Go on
//   the page  one lane per chat at the left edge, in its colour, its logo riding on it; a call to another chat is a line to that lane
//   #jam      the open chats side by side, each live: its messages, its steps, its questions
//   #jam-to   in the message box: whom it is for, everybody unless you pick
//   #jamdlg   a new jam: how many of which, one of your own chats, each with its account, model, effort, speed and mode
// The hub (src/jamhub.js) sends the whole picture as 'jams' and what the open chats do as 'jam-items'; this file draws it and asks.
(function () {
  const M = window.multi; if (!M || !M.jams) return; // an older preload: nothing to draw
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const ic = (name, size = 16, cls = '') => window.iconEl(name, size, cls);
  const button = (cls, text, onclick, title) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = onclick; if (title) { b.title = title; if (!text) b.setAttribute('aria-label', title); } return b; };
  const phone = () => document.documentElement.classList.contains('phone');
  const S = { list: [], shown: {}, to: {}, feeds: new Map(), cols: new Map(), key: null, plan: false, draft: null, sig: '' };
  const hue = (s) => `var(--jam-${(s && s.hue) || 'claude-0'})`;
  const jamOf = (key) => S.list.find((j) => j.key === key) || null;
  const here = () => (typeof cur === 'object' && cur && cur.engine === 'jam' ? jamOf(cur.key) : null);
  const seatOf = (j, id) => j.seats.find((s) => s.id === id) || (j.gone || []).find((s) => s.id === id) || null;
  const nameOf = (j, id) => (id === 'you' ? 'You' : (seatOf(j, id) || { name: 'A chat that left' }).name);
  const liveOf = (s) => { const l = s.key && lives[s.key]; return l && !l.done && !l.error ? l : null; };
  const timeOf = (ts) => new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const PICTURE = /\.(png|jpe?g|gif|webp|bmp|svg)$/i;

  // ---------- the lanes ----------
  // One lane per chat, in the order they sit. A chat that left keeps its lane while its words are on the page.
  function lanes(j) { const said = new Set(((typeof cur === 'object' && cur && cur.items) || []).map((p) => p.by)); const all = [...j.seats, ...(j.gone || []).filter((s) => said.has(s.id))]; const gap = all.length > 8 ? 8 : all.length > 5 ? 11 : 15; const at = new Map(all.map((s, i) => [s.id, 11 + i * gap])); return { all, at, width: 22 + (all.length - 1) * gap }; }
  const SVG = 'http://www.w3.org/2000/svg';
  function rail(j, L, p) { // p: { by, to: [ids] } or null (only the lanes)
    const r = el('div', 'jr'); r.style.width = L.width + 'px'; r.setAttribute('aria-hidden', 'true');
    for (const s of L.all) { const ln = el('i', 'jr-l'); ln.style.left = L.at.get(s.id) - 0.75 + 'px'; ln.style.setProperty('--h', hue(s)); r.append(ln); } if (!p) return r;
    const from = p.by === 'you' ? null : L.at.get(p.by); const to = p.to.map((id) => L.at.get(id)).filter((x) => x !== undefined && x !== from); const own = p.by === 'you' ? 'var(--fg-2)' : hue(seatOf(j, p.by));
    if (to.length) {
      const g = document.createElementNS(SVG, 'svg'); g.setAttribute('class', 'jr-hop'); g.setAttribute('width', L.width); g.setAttribute('height', 46); g.style.setProperty('--h', own); const add = (tag, a) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(a)) n.setAttribute(k, v); g.append(n); };
      if (from === null) { const end = Math.max(...to); add('path', { d: `M ${Math.min(...to)} 13 H ${end}`, pathLength: 1 }); for (const x of to) add('circle', { cx: x, cy: 13, r: 3 }); } // your words: a rung across the lanes they are for
      else for (const x of to) { add('path', { d: `M ${from} 13 C ${from} 31, ${x} 21, ${x} 39`, pathLength: 1 }); add('circle', { cx: x, cy: 39, r: 2.75 }); }
      r.append(g);
    }
    if (from !== null && from !== undefined) { const k = el('span', 'jr-k'); k.style.left = from - 10 + 'px'; k.append(el('span', 'emark ' + seatOf(j, p.by).engine)); r.append(k); }
    return r;
  }

  // ---------- the page ----------
  const fileUrl = (p) => 'file:///' + String(p).replace(/\\/g, '/').split('/').map((s, i) => (i === 0 && /^[A-Za-z]:$/.test(s) ? s : encodeURIComponent(s))).join('/');
  function picture(path, alt) {
    if (M.where === 'server') { const c = el('span', 'jp-file'); c.append(ic('file', 14), el('span', null, alt || path.split(/[\\/]/).pop())); return c; }
    const b = el('button', 'jp-pic'); b.type = 'button'; b.title = 'Open the picture'; const i = el('img'); i.alt = alt || ''; i.loading = 'lazy'; i.src = /^(data|https?):/.test(path) ? path : fileUrl(path); i.onload = () => { if (typeof logStuck !== 'undefined' && logStuck) { const g = $('#log'); g.scrollTop = g.scrollHeight; } }; i.onerror = () => { b.classList.add('missing'); b.textContent = 'This picture is not on this PC any more.'; }; b.append(i); if (alt) b.append(el('span', 'jp-alt', alt)); b.onclick = () => { if (!b.classList.contains('missing') && typeof showPicture === 'function') showPicture(path); }; return b;
  }
  // A message's words, with the pictures it names shown in their place.
  function words(text) {
    const box = el('div', 'body jp-body'); let at = 0; const re = /!\[([^\]\n]*)\]\(\s*<?([^\n>)]+?(?:\([^)\n]*\)[^\n>)]*)?)>?\s*\)/g; const say = (t) => { if (!t.trim()) return; const d = el('div'); d.innerHTML = window.renderMarkdown(t); box.append(...d.childNodes); };
    for (let m; (m = re.exec(text));) { if (!PICTURE.test(m[2]) && !/^data:image/.test(m[2])) continue; say(text.slice(at, m.index)); at = m.index + m[0].length; box.append(picture(m[2], m[1])); } say(text.slice(at)); return box;
  }
  const untitled = (t) => t.replace(/^[\s#*_`]*(PLAN|RESULT)[*_`]*[ \t]*[:.]?[*_`]*[ \t]*\n*/i, ''); // its first word is shown as a label; a list right after it keeps its first point
  const targets = (j, p) => (p.all ? j.seats.map((s) => s.id).filter((id) => id !== p.by) : p.to || []);
  const toText = (j, p) => { const n = (p.to || []).map((id) => nameOf(j, id)); if (p.user) n.push('you'); return p.all ? (p.by === 'you' ? '' : 'to everyone') : n.length ? 'to ' + n.join(', ') : ''; };
  function postNode(b) {
    const p = b.post; const j = here() || { seats: [], gone: [] }; const L = lanes(j); const you = p.by === 'you'; const s = you ? null : seatOf(j, p.by);
    const n = el('article', `jp blk ${p.kind}${you ? ' you' : ''}${p.user ? ' asks' : ''}`); n.dataset.n = p.n; n.style.setProperty('--h', you ? 'var(--fg)' : hue(s));
    if (p.kind === 'note') { n.append(rail(j, L, null), el('div', 'jp-note', p.text)); return n; }
    const main = el('div', 'jp-main'); const h = el('header', 'jp-h'); h.append(el('b', 'jp-who', nameOf(j, p.by))); const to = toText(j, p); if (to) h.append(el('span', 'jp-to', to)); if (p.kind !== 'say') h.append(el('span', 'jp-kind', p.kind === 'plan' ? 'Plan' : 'Result'));
    const t = el('time', 'jp-t', timeOf(p.ts)); t.dateTime = p.ts; t.title = new Date(p.ts).toLocaleString(); const c = button('icon-btn reply-copy jp-copy', null, null, 'Copy this message'); c.append(ic('copy', 14)); c._text = p.text; h.append(c, t); main.append(h);
    const text = p.kind === 'say' ? p.text : untitled(p.text); const body = words(text); main.append(body);
    if (p.files && p.files.length) { const f = el('div', 'jp-files'); for (const x of p.files) f.append(PICTURE.test(x.path) ? picture(x.path, '') : button('jp-file', null, () => M.openFile && M.openFile(x.path), 'Open it')); [...f.children].forEach((e, i) => { if (e.classList.contains('jp-file') && !e.childNodes.length) e.append(ic('file', 14), el('span', null, p.files[i].name)); }); main.append(f); }
    n.append(rail(j, L, { by: p.by, to: targets(j, p) }), main); requestAnimationFrame(() => fold(n, body, p)); return n;
  }
  const openPosts = new Set(); // long ones you opened, by jam and number: they stay open when the page is drawn again
  function fold(n, body, p) { // a long message shows its beginning: four chats write a lot in five hours
    if (!n.isConnected || p.by === 'you' || p.kind !== 'say' || body.scrollHeight < 460) return; const id = S.key + '/' + p.n; if (openPosts.has(id)) return; if (n === [...document.querySelectorAll('#log > .jp:not(.note)')].pop()) return; // the newest is always whole
    body.classList.add('folded'); const b = button('jp-more', 'Show all of it', () => { openPosts.add(id); body.classList.remove('folded'); b.remove(); }); body.after(b);
  }
  // The end of the page: who works right now and at what, one line each, and what the jam as a whole waits for.
  function doing(s) {
    const l = liveOf(s); if (s.asks) return ['needs your answer', s.asks]; if (!l) return s.stand === 'working' ? ['starts', ''] : s.why ? ['will start', s.why] : null;
    if (l.phase === 'resting') return ['rests', l.until ? `and looks again at ${new Date(l.until).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` : ''];
    const run = (l.running || []).filter(Boolean); if (run.length) { const x = toolSay(run[0]); return [x.verb.toLowerCase(), [x.name, x.detail].filter(Boolean).join(' ')]; }
    return [l.phase === 'writing' ? 'writes' : l.phase === 'preparing' ? 'prepares a step' : l.phase === 'starting' ? 'starts' : 'thinks', l.phase === 'writing' ? '' : String(l.thinking || '').replace(/\s+/g, ' ').slice(-120)];
  }
  function tail() {
    const j = here(); if (!j) return []; const L = lanes(j); const out = []; const row = (cls, s, ...kids) => { const n = el('div', 'jt live-part ' + cls); const r = rail(j, L, null); if (s) { const k = el('span', 'jr-k'); k.style.left = L.at.get(s.id) - 10 + 'px'; k.append(el('span', 'emark ' + s.engine)); r.append(k); n.style.setProperty('--h', hue(s)); } const m = el('div', 'jt-m'); m.append(...kids); n.append(r, m); out.push(n); return n; };
    if (!cur.items.length) { row('jt-empty', null, el('h2', null, 'What should they do?'), el('p', null, `Write it below, with pictures and files if you like. All ${j.seats.length} get it at once, agree on who does what, and work until it is done.`), el('p', 'quiet', 'Begin with @ and a name to write to one of them only.')); return out; }
    for (const s of j.seats) { const d = doing(s); if (!d) continue; const l = liveOf(s); const n = row(s.asks ? 'asks' : l || s.stand === 'working' ? 'works' : 'waits', s, el('b', 'jt-who', s.name), el('span', 'jt-verb', d[0]), el('span', 'jt-what', d[1])); n.querySelector('.jt-what').title = d[1]; if (l && l.startedAt) { const t = el('span', 'jt-time act-time', runClock(Date.now() - l.startedAt)); t.dataset.since = String(l.startedAt); n.querySelector('.jt-m').append(t); } n.onclick = () => openSeat(s.id); }
    if (j.state === 'paused' || j.state === 'still') row('jt-state', null, el('b', null, j.state === 'paused' ? 'Stopped' : 'It stands still'), el('span', 'jt-why', j.state === 'paused' ? (j.why || 'Nobody works until you let them go on or write something.') : j.why), button('ghost-btn jt-go', 'Go on', () => M.jamGo(j.id, true)));
    return out;
  }
  // In a chat's own window, and in its column: a message the jam sent it, as one quiet line that opens; your own words under it as usual.
  function wakeNode(text) {
    const m = /^\[Tasmeer Multi jam "([^"\]]*)"(?:, new on the page from: ([^\]]*))?\]\s*/.exec(String(text || '')); if (!m) return null; const mark = '[The user writes to you alone, in your own chat. The others do not see this:]'; const k = text.indexOf(mark);
    const d = el('details', 'jw'); const s = el('summary', 'jw-s'); s.append(ic('jam', 14), el('span', null, m[2] ? `From the page: ${m[2]}` : `From the jam "${m[1]}"`)); const b = el('div', 'body jw-b'); b.innerHTML = window.renderMarkdown(text.slice(m[0].length, k < 0 ? undefined : k).trim()); d.append(s, b); return { node: d, direct: k < 0 ? '' : text.slice(k + mark.length).trim() };
  }

  // ---------- the row under the header ----------
  const STAND = { new: '', working: 'working', due: 'will start', resting: 'resting', waiting: 'waiting', done: 'done', stopped: 'stopped' };
  function mark(s) { // how a chat stands, as one small sign
    const w = el('span', 'js-m ' + (s.asks ? 'asks' : s.stand)); if (s.asks) w.append(el('span', 'ask-dot', '?')); else if (s.stand === 'working') { const l = liveOf(s); if (l && l.phase === 'resting') w.append(ic('moon', 12)); else { const eq = el('span', 'eq'); for (const o of [-200, -500, -800]) { const i = el('i'); inPhase(i, 900, o); eq.append(i); } w.append(eq); } }
    else if (s.stand === 'done') w.append(ic('check', 12)); else if (s.stand === 'waiting') w.append(ic('clock', 12)); else if (s.stand === 'stopped') w.append(ic('alert', 12)); else if (s.stand === 'due') w.append(ic('clock', 12)); return w;
  }
  const standText = (j, s) => (s.asks ? 'needs your answer: ' + s.asks : s.stand === 'waiting' && s.waits.length ? 'waits for ' + s.waits.map((x) => (x === 'you' ? 'you' : nameOf(j, x))).join(', ') : s.stand === 'stopped' && s.note ? 'stopped: ' + s.note : s.stand === 'due' && s.why ? s.why : s.stand === 'new' ? 'has not begun' : STAND[s.stand]);
  const working = (j) => j.seats.filter((s) => s.stand === 'working').length;
  const shownIn = (j) => { const w = S.shown[j.id]; return (w || j.seats.map((s) => s.id)).filter((id) => j.seats.some((s) => s.id === id)); };
  function renderBar() {
    const j = here(); const bar = $('#jam-bar'); bar.hidden = !j; if (!j) return; const open = new Set(phone() ? [] : shownIn(j)); const box = $('#jam-seats'); const keep = box.scrollLeft; box.textContent = '';
    for (const s of j.seats) { const b = button('js' + (open.has(s.id) ? ' on' : ''), null, () => toggleSeat(s.id)); b.dataset.sid = s.id; b.style.setProperty('--h', hue(s)); b.append(el('span', 'emark ' + s.engine), el('span', 'js-n', s.name), mark(s)); b.title = `${s.name}: ${standText(j, s)}\n${s.who}${s.model ? ', ' + s.model : ''}\nClick to ${phone() ? 'open it' : open.has(s.id) ? 'hide it' : 'show it beside the page'}`; b.setAttribute('aria-pressed', String(open.has(s.id))); b.oncontextmenu = (e) => { e.preventDefault(); seatMenu(s, b); }; box.append(b); }
    const add = button('icon-btn js-add', null, () => openNew({ add: j.id }), 'Add a chat to this jam'); add.append(ic('plus', 15)); box.append(add); box.scrollLeft = keep;
    const plan = $('#jam-plan-btn'); plan.hidden = !j.plan; plan.setAttribute('aria-expanded', String(S.plan)); const n = working(j) + (j.state === 'on' ? j.seats.filter((s) => s.stand === 'due').length : 0); /* the ones that only wait to go on are stopped too */ const go = $('#jam-go'); const can = n > 0 || ['paused', 'still'].includes(j.state); go.hidden = !can; go.textContent = n > 0 ? 'Stop all' : 'Go on'; go.title = n > 0 ? 'Every chat stops what it does; "Go on" lets them carry on from there' : 'They carry on where they stopped'; go.onclick = () => M.jamGo(j.id, !(n > 0));
    $('#jam-auto').setAttribute('aria-checked', String(j.untilDone)); renderPlan(j);
  }
  function renderPlan(j) { const box = $('#jam-plan'); const p = S.plan && cur.items.find((x) => x.n === j.plan); box.hidden = !p; if (!p) return; box.textContent = ''; const h = el('div', 'jl-h'); h.append(el('b', null, 'The plan'), el('span', null, `${nameOf(j, p.by)}, ${timeOf(p.ts)}`)); const x = button('icon-btn', null, () => { S.plan = false; renderBar(); }, 'Close the plan'); x.append(ic('close', 14)); h.append(x); box.append(h, words(untitled(p.text))); }

  // ---------- the chats beside the page ----------
  function toggleSeat(id) { const j = here(); if (!j) return; if (phone()) { S.shown[j.id] = [id]; watch(j); renderCols(); if (typeof showScreen === 'function') showScreen('jam'); return; } const w = shownIn(j); S.shown[j.id] = w.includes(id) ? w.filter((x) => x !== id) : j.seats.map((s) => s.id).filter((x) => w.includes(x) || x === id); try { localStorage.setItem('tm-jam-' + j.id, JSON.stringify(S.shown[j.id])); } catch { /* storage off */ } watch(j); draw(); }
  function openSeat(id) { const j = here(); if (!j) return; if (phone() || !shownIn(j).includes(id)) toggleSeat(id); const c = S.cols.get(id); if (c) { c.root.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); c.root.classList.remove('called'); void c.root.offsetWidth; c.root.classList.add('called'); } }
  const watch = (j) => { M.jamWatch(j.id, phone() && document.documentElement.dataset.screen !== 'jam' && !S.shown[j.id] ? [] : shownIn(j)); };
  function column(j, s) {
    const c = { sid: s.id, items: [], done: 0, frame: 0 }; const r = el('section', 'jc'); r.dataset.sid = s.id; r.setAttribute('aria-label', s.name); const h = el('header', 'jc-h'); c.logo = el('span', 'emark'); c.name = button('jc-name', '', () => { const x = here() && seatOf(here(), s.id); if (x && x.key && sessions.some((q) => q.key === x.key)) M.open(x.key); }, 'Open this chat on its own'); c.state = el('span', 'jc-state');
    const back = button('icon-btn jc-back phone-only', null, () => history.back(), 'Back to the page'); back.append(ic('chevronLeft', 22)); const more = button('icon-btn', null, () => { const x = here() && seatOf(here(), s.id); if (x) seatMenu(x, more); }, 'This chat: its settings, take it out'); more.append(ic('more', 16)); const shut = button('icon-btn jc-x', null, () => toggleSeat(s.id), 'Hide it (it goes on working)'); shut.append(ic('close', 14)); h.append(back, c.logo, c.name, more, shut);
    c.who = button('jc-who', '', () => seatPicker(s.id, c.who), 'Account, model, effort, speed and mode of this chat'); c.log = el('div', 'jc-log'); c.hist = el('div', 'jc-hist'); c.live = el('div', 'jc-live'); c.log.append(c.hist, c.live); c.log.onclick = (e) => { const k = e.target.closest('.reply-copy'); if (k && k._text) navigator.clipboard.writeText(k._text).catch(() => {}); }; c.note = el('div', 'jc-note'); const line = el('div', 'jc-2'); line.append(c.who, c.state); r.append(h, line, c.log, c.note); c.root = r; return c;
  }
  const near = (log) => log.scrollHeight - log.scrollTop - log.clientHeight < 140;
  function drawHist(c) { // only the last block and what came after it is drawn again
    const stick = near(c.log) || !c.done; const blocks = groupItems(c.items); const keep = Math.max(0, Math.min(c.done, blocks.length) - 1); while (c.hist.children.length > keep) c.hist.lastChild.remove(); for (const b of blocks.slice(keep)) c.hist.append(blockNode(b, false)); c.done = blocks.length; if (stick) c.log.scrollTop = c.log.scrollHeight;
  }
  function drawLive(c, j, s) {
    const stick = near(c.log); const live = s.key ? lives[s.key] : null; c.live.textContent = '';
    if (live) {
      const busy = !live.done && !live.error; const asking = busy && !!live.ask; const t0 = (live.startedAt || 0) - 2000;
      if (busy && live.user && !c.items.some((i) => i.role === 'user' && (tsOf(i) || 0) >= t0)) { const w = el('div', 'user-wrap live-part'); w.append(...userNodes(live.user, 'msg user pending')); c.live.append(w); }
      const box = el('div', 'msg assistant live live-part'); if (live.text) { const d = el('div', 'body'); d.innerHTML = window.renderMarkdown(live.text); box.append(d); } if (asking) box.append(askCard(s.key, live)); else if (busy) box.append(...activityNodes(live, s.key)); if (live.error) box.append(el('div', 'error', live.error)); if (box.childNodes.length) c.live.append(box);
    }
    if (s.key) c.live.append(...queueNodes(s.key)); if (!c.items.length && !c.live.childNodes.length) c.live.append(el('div', 'jc-empty', s.key ? 'Reading it...' : 'It begins when you write on the page.')); if (stick) c.log.scrollTop = c.log.scrollHeight;
  }
  const modelName = (a, s) => { const o = a && a.models; const id = s.model || (o && o.default) || ''; const hit = o && (o.options || []).find((x) => x.value === id); return hit ? hit.label : id ? niceModel(id) : (o && o.defaultLabel) || (a ? 'Default model' : ''); };
  const effortName = (a, s) => { const l = effortsOf(a, s.model); const v = s.effort || l.default || ''; const o = l.options.find((x) => x.value === v); return o ? o.label : ''; };
  function drawHead(c, j, s) {
    const a = acctById(s.accountId); const st = s.asks ? 'needs you' : s.stand === 'new' ? '' : s.stand === 'waiting' && s.waits.length ? 'waits for ' + s.waits.map((x) => (x === 'you' ? 'you' : nameOf(j, x))).join(', ') : STAND[s.stand];
    c.root.style.setProperty('--h', hue(s)); c.logo.className = 'emark ' + s.engine; if (c.name.textContent !== s.name) c.name.textContent = s.name; c.state.className = 'jc-state ' + (s.asks ? 'asks' : s.stand); c.state.textContent = st; c.state.title = standText(j, s);
    const sp = speedsOf(a, s.model).find((x) => x.value === s.speed); const words2 = [modelName(a, s), effortName(a, s)].filter(Boolean).join(' \u00b7 '); const sig = words2 + '|' + (sp ? 1 : 0) + '|' + s.mode; if (c.who._sig !== sig) { c.who._sig = sig; c.who.textContent = ''; c.who.append(el('span', null, words2 || 'Pick who answers')); if (sp) c.who.append(ic('bolt', 12)); if (s.mode === 'ask' || s.mode === 'edit') c.who.append(el('span', 'jc-mode', s.mode === 'ask' ? 'Ask only' : 'Edit files')); c.who.append(ic('chevronDown', 12)); }
    const note = s.stand === 'stopped' ? s.note : s.stand === 'due' ? s.why : ''; c.note.textContent = note; c.note.hidden = !note;
  }
  function renderCols() {
    const j = here(); const p = $('#jam'); const want = j && (j.count || phone()) ? shownIn(j) : []; /* before the first message there is only the page */ const on = !!j && (phone() ? document.documentElement.dataset.screen === 'jam' : want.length > 0); p.hidden = !on && !(phone() && j); $('#jam-resizer').hidden = !on || phone(); $('#shell').classList.toggle('jam-on', on && !phone()); if (!j) { p.querySelector('.jam-cols').textContent = ''; S.cols.clear(); S.feeds.clear(); return; }
    if (on) for (const [api, other] of [['TMChanges', 'ch'], ['TMProjects', 'tk'], ['TMTerm', 'tm']]) if (window[api] && window[api].isOpen && window[api].isOpen()) window[api].close(); // one panel at a time
    const box = p.querySelector('.jam-cols'); for (const [sid, c] of [...S.cols]) if (!want.includes(sid)) { c.root.remove(); S.cols.delete(sid); S.feeds.delete(sid); }
    want.forEach((sid, i) => { const s = seatOf(j, sid); let c = S.cols.get(sid); if (!c) { c = column(j, s); S.cols.set(sid, c); const f = S.feeds.get(sid); if (f) { c.items = f.items; drawHist(c); } } if (box.children[i] !== c.root) box.insertBefore(c.root, box.children[i] || null); drawHead(c, j, s); drawLive(c, j, s); }); p.style.setProperty('--n', String(Math.max(1, want.length)));
  }
  let frame = 0; const dirty = new Set(); // the live parts, at most once a frame
  function soon(sid) { dirty.add(sid); if (frame) return; frame = requestAnimationFrame(() => { frame = 0; const j = here(); if (j) for (const id of dirty) { const c = S.cols.get(id); const s = seatOf(j, id); if (c && s) { drawHead(c, j, s); drawLive(c, j, s); } } dirty.clear(); renderTailOnly(); }); }
  function renderTailOnly() { const log = $('#log'); if (!here() || log.hidden) return; const stick = log.scrollHeight - log.scrollTop - log.clientHeight < 160; log.querySelectorAll(':scope > .jt.live-part').forEach((n) => n.remove()); for (const n of tail()) log.append(n); if (stick) log.scrollTop = log.scrollHeight; }

  // ---------- who answers: account, model, effort, speed, mode, for a chat that sits in or is about to ----------
  const effortsOf = (a, model) => { const m = (a && a.models) || {}; const o = (m.options || []).find((x) => x.value === (model || m.default)); return { default: (m.efforts && m.efforts.default) || '', options: (o && o.efforts && o.efforts.length ? o.efforts : (m.efforts && m.efforts.options) || []) }; };
  const speedsOf = (a, model) => { const m = (a && a.models) || {}; const o = (m.options || []).find((x) => x.value === (model || m.default)); return (o && o.speeds) || []; };
  const leftOf = (a) => { const l = T.left(a); return l && l.frac != null ? Math.round(l.frac * 100) : null; };
  // value: { engine, accountId, model, effort, speed, mode }; change(patch) is called with what was picked. engines: whose accounts to offer.
  function pickers(value, change, engines) {
    const box = el('div', 'jk'); const a = acctById(value.accountId); const one = (cls, title, options, now) => { const l = el('label', 'select ' + cls); l.title = title; const s = el('select'); s.setAttribute('aria-label', title); for (const o of options) { const x = el('option', null, o.label); x.value = o.value; if (o.meta) x.dataset.meta = o.meta; if (o.desc) x.title = o.desc; if (o.off) x.disabled = true; s.append(x); } s.value = now; if (s.selectedIndex < 0) s.selectedIndex = 0; l.append(s); box.append(l); return s; };
    const accts = accounts.filter((x) => (engines || [value.engine]).includes(x.engine)); const ac = one('jk-a', 'Account', accts.map((x) => { const p = leftOf(x); return { value: x.id, label: x.label, meta: x.signedIn === false ? 'not signed in' : p == null ? '' : p + '% left' }; }), value.accountId); ac.onchange = () => { const b = acctById(ac.value); change({ accountId: ac.value, ...(b && a && b.engine !== a.engine ? { model: '', effort: '', speed: '' } : {}) }); };
    const m = (a && a.models) || {}; const mo = one('jk-m', 'Model', [{ value: '', label: m.defaultLabel || 'Default model' }, ...(m.options || []).filter((o) => o.value !== m.default).map((o) => ({ value: o.value, label: o.label, desc: o.desc, meta: o.meta, off: o.disabled }))], value.model && value.model !== m.default ? value.model : ''); mo.onchange = () => { const ef = effortsOf(a, mo.value).options.some((o) => o.value === value.effort); const sp = speedsOf(a, mo.value).some((o) => o.value === value.speed); change({ model: mo.value, ...(ef ? {} : { effort: '' }), ...(sp ? {} : { speed: '' }) }); };
    const E = effortsOf(a, value.model); if (E.options.length) { const d = E.options.find((o) => o.value === E.default); const e = one('jk-e', 'Effort: how hard it thinks', [{ value: '', label: d ? d.label : 'Default effort', desc: d && d.desc }, ...E.options.filter((o) => o !== d).map((o) => ({ value: o.value, label: o.value === 'persistent' ? '\u221e ' + o.label : o.label, desc: o.desc }))], value.effort === E.default ? '' : value.effort || ''); e.onchange = () => change({ effort: e.value }); }
    const P = speedsOf(a, value.model); if (P.length) { const s = one('jk-s', 'Speed', [{ value: '', label: 'Standard' }, ...P.map((o) => ({ value: o.value, label: o.label, desc: o.desc, meta: o.desc }))], value.speed || ''); s.onchange = () => change({ speed: s.value }); }
    const md = one('jk-d', 'What it may do', [{ value: 'full', label: 'Bypass (auto)' }, { value: 'edit', label: 'Edit files' }, { value: 'ask', label: 'Ask only' }], value.mode || 'full'); md.onchange = () => change({ mode: md.value }); return box;
  }
  let pop = null; function shutPop() { if (pop) { pop.remove(); pop = null; document.removeEventListener('pointerdown', outside, true); } } const outside = (e) => { if (pop && !pop.contains(e.target) && !e.target.closest('.dd-pop')) shutPop(); };
  function popAt(node, cls) { shutPop(); pop = el('div', 'pop jam-pop ' + cls); document.body.append(pop); pop._by = node; const place = () => { const r = node.getBoundingClientRect(); const w = pop.offsetWidth; const h = pop.offsetHeight; pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left)) + 'px'; pop.style.top = (r.bottom + 6 + h > innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px'; }; setTimeout(() => document.addEventListener('pointerdown', outside, true), 0); return place; }
  function seatPicker(sid, node) {
    const place = popAt(node, 'jam-who'); const fill = () => { const j = here(); const s = j && seatOf(j, sid); if (!s || !pop) return; const chat = s.key && sessions.find((x) => x.key === s.key); pop.textContent = ''; pop.append(el('div', 'jk-t', s.name), pickers(s, (patch) => { (s.key ? M.setPrefs(s.key, patch) : M.jamSeatSet(j.id, sid, patch)); setTimeout(fill, 160); }, chat && chat.engine === 'mixed' ? ['claude', 'codex'] : [s.engine]), el('p', 'jk-n', liveOf(s) ? 'It works right now: this counts from its next turn.' : 'Counts from its next turn.')); if (window.syncDropdowns) window.syncDropdowns(); place(); }; fill(); setTimeout(fill, 80); // (its settings may still be on their way)
  }
  function seatMenu(s, node) {
    const j = here(); const place = popAt(node, 'jam-menu'); const row = (icon, text, fn, cls = '') => { const b = button('jm ' + cls, null, () => { shutPop(); fn(); }); b.append(ic(icon, 15), el('span', null, text)); pop.append(b); };
    row('sidechat', 'Write to it only', () => { S.to[j.id] = [s.id]; renderTo(); $('#input').focus(); }); if (s.key && sessions.some((x) => x.key === s.key)) row('open', 'Open it on its own', () => M.open(s.key)); row('spark', 'Account, model, effort...', () => seatPicker(s.id, node)); if (liveOf(s)) row('stop', 'Stop it', () => M.stop(s.key)); row('edit', 'Rename...', () => ask({ title: 'Rename this chat in the jam', help: 'The others call it by this name.', value: s.name, ok: 'Rename' }, (v) => M.jamSeatSet(j.id, s.id, { name: v }))); if (j.seats.length > 1) row('close', 'Take it out of the jam', () => M.jamSeatRemove(j.id, s.id), 'danger'); place();
  }

  // ---------- the message box: whom it is for ----------
  const toOf = (key) => { const j = key ? jamOf(key) : here(); if (!j) return undefined; const t = (S.to[j.id] || []).filter((id) => j.seats.some((s) => s.id === id)); return t.length && t.length < j.seats.length ? t : undefined; };
  function renderTo() {
    const j = here(); const b = $('#jam-to'); b.hidden = !j; $('#composer').classList.toggle('jam-chat', !!j); if (!j) return; const t = toOf(); b.textContent = ''; const names = t ? t.map((id) => nameOf(j, id)) : []; b.append(el('span', null, t ? 'To ' + (names.length > 2 ? names.length + ' of them' : names.join(', ')) : 'To everyone'), ic('chevronDown', 12)); b.classList.toggle('some', !!t); b.title = t ? 'Only for ' + names.join(', ') + '. The others can read it on the page.' : 'Everybody in the jam gets it. Click to pick.';
    const ph = idle(); const i = $('#input'); i.dataset.idle = ph; if (!/^Switched account/.test(i.placeholder)) i.placeholder = ph;
  }
  const idle = () => { const j = here(); if (!j) return ''; const t = toOf(); return t ? `Write to ${t.length > 2 ? t.length + ' of them' : t.map((id) => nameOf(j, id)).join(' and ')}` : 'Write to everyone in the jam'; };
  function pickTo() {
    const j = here(); if (!j) return; const place = popAt($('#jam-to'), 'jam-menu'); const fill = () => { const t = new Set(toOf() || []); pop.textContent = ''; const all = button('jm', null, () => { S.to[j.id] = []; renderTo(); shutPop(); $('#input').focus(); }); all.append(ic(t.size ? 'jam' : 'check', 15), el('span', null, 'Everyone')); pop.append(all); for (const s of j.seats) { const b = button('jm', null, () => { if (t.has(s.id)) t.delete(s.id); else t.add(s.id); S.to[j.id] = [...t]; renderTo(); fill(); }); b.style.setProperty('--h', hue(s)); b.append(t.has(s.id) ? ic('check', 15) : el('span', 'emark ' + s.engine), el('span', null, s.name)); b.setAttribute('aria-pressed', String(t.has(s.id))); pop.append(b); } place(); }; fill();
  }

  // ---------- a new jam, or one more chat in it ----------
  const KINDS = [['claude', 'Claude'], ['codex', 'GPT'], ['antigravity', 'Gemini']]; let uid = 0;
  const usable = (e) => accounts.filter((a) => a.engine === e && a.signedIn !== false);
  function fresh(engine) { const list = usable(engine).slice().sort((a, b) => (leftOf(b) == null ? 50 : leftOf(b)) - (leftOf(a) == null ? 50 : leftOf(a))); const n = S.draft.seats.filter((s) => s.engine === engine && !s.key).length; const a = list[n % Math.max(1, list.length)]; return a ? { uid: uid += 1, engine, accountId: a.id, model: '', effort: '', speed: '', mode: 'full', name: '' } : null; } // the next account of its kind: several chats do not eat one plan's limit
  const free = (s) => !['jam', 'dot'].includes(s.engine) && !s.seat && !s.cloud && !isArchived(s) && !S.draft.seats.some((x) => x.key === s.key);
  function openNew(pre = {}) {
    const keys = (pre.keys || []).filter((k) => sessions.some((s) => s.key === k)); const first = keys.length && sessions.find((s) => s.key === keys[0]); const add = pre.add ? S.list.find((j) => j.id === pre.add) : null; S.draft = { add, seats: [], untilDone: true, own: null, repo: false };
    for (const k of keys) S.draft.seats.push({ uid: uid += 1, key: k }); if (!add && !keys.length) for (const [e] of KINDS) { const s = usable(e).length ? fresh(e) : null; if (s) S.draft.seats.push(s); } if (!add && S.draft.seats.length === 1) { const s = fresh(usable('claude').length ? 'claude' : (usable('codex').length ? 'codex' : 'antigravity')); if (s) S.draft.seats.push(s); }
    $('#jd-title').textContent = add ? `Add to "${add.name}"` : 'New jam'; $('#jd-help').textContent = add ? 'It reads the page from its start, then joins in.' : 'Several chats do one job together, as equals. They talk on one page that you read and write on too.'; for (const x of document.querySelectorAll('#jamdlg .jd-only')) x.hidden = !!add; $('#jd-ok').textContent = add ? 'Add' : 'Start'; $('#jd-name').value = ''; $('#jd-msg').hidden = true; $('#jd-find').value = ''; $('#jd-found').hidden = true;
    const folders = [...new Set([first && first.cwd, typeof prefs === 'object' && prefs && prefs.cwd, ...sessions.map((s) => s.cwd)].filter((f) => f && /[\\/]/.test(f) && !/[\\/]\.(worktrees|claude)[\\/]/.test(f)))].slice(0, 40); $('#jd-folder').value = (first && first.cwd) || (typeof prefs === 'object' && prefs && prefs.key === 'new' && prefs.cwd) || folders[0] || ''; const dl = $('#jd-folders'); dl.textContent = ''; for (const f of folders) { const o = el('option'); o.value = f; dl.append(o); }
    $('#jamdlg').hidden = false; drawDraft(); checkFolder(); setTimeout(() => ($('#jd-ok').disabled ? $('#jd-find') : $('#jd-ok')).focus({ preventScroll: true }), 30);
  }
  async function checkFolder() { const f = $('#jd-folder').value.trim(); const d = S.draft; if (!d || d.add || !M.jamFolder) return; const r = await M.jamFolder(f); if (S.draft !== d) return; d.repo = !!(r && r.repo); if (d.own === null) d.own = true; d.freeMb = r && r.freeMb; drawSwitches(); }
  function drawSwitches() { const d = S.draft; $('#jd-until').setAttribute('aria-checked', String(d.untilDone)); $('#jd-until-h').textContent = d.untilDone ? 'They wake each other and work on by themselves, until all of them say it is done. You can stop them at any time.' : 'Each one answers what you write, once. Then they wait for you.'; $('#jd-own-row').hidden = !!d.add || !d.repo || !d.seats.some((s) => !s.key); $('#jd-own').setAttribute('aria-checked', String(!!d.own)); $('#jd-own-h').textContent = d.own ? 'So nobody changes a file under another one. They join the branches at the end.' : 'All of them work in the same folder and agree on who changes which file.'; const n = d.seats.length; const need = d.seats.reduce((x, s) => x + ({ claude: 1, codex: 0.7, antigravity: 0.4 }[s.engine || 'claude'] || 1), 0); const low = d.freeMb && !d.add && d.freeMb / 1000 < need; const m = $('#jd-mem'); m.hidden = !low; m.textContent = low ? `This PC has ${(d.freeMb / 1000).toFixed(1)} GB of memory free. Not all ${n} fit at once, so some wait for their turn.` : ''; }
  function drawDraft() {
    const d = S.draft; const st = $('#jd-steps'); st.textContent = ''; for (const [e, label] of KINDS) { const can = usable(e).length > 0; const n = d.seats.filter((s) => s.engine === e && !s.key).length; const b = el('div', 'jd-step' + (can ? '' : ' off')); b.append(el('span', 'emark ' + e), el('span', 'jd-sl', label)); const less = button('icon-btn', null, () => { const i = d.seats.map((s) => s.engine === e && !s.key).lastIndexOf(true); if (i >= 0) d.seats.splice(i, 1); drawDraft(); }, `One ${label} less`); less.append(el('span', 'jd-pm', '\u2212')); less.disabled = !n; const more = button('icon-btn', null, () => { const s = fresh(e); if (s) d.seats.push(s); drawDraft(); }, `One ${label} more`); more.append(ic('plus', 14)); more.disabled = !can; b.append(less, el('b', 'jd-n', String(n)), more); if (!can) b.title = `No ${label} account is signed in`; st.append(b); }
    const box = $('#jd-seats'); box.textContent = ''; const taken = []; const count = {};
    for (const s of d.seats) {
      const r = el('div', 'jd-seat'); const rm = button('icon-btn', null, () => { d.seats = d.seats.filter((x) => x !== s); drawDraft(); }, 'Take it out'); rm.append(ic('close', 14));
      if (s.key) { const c = sessions.find((x) => x.key === s.key) || { engine: 'claude', title: s.key }; r.append(el('span', 'emark ' + c.engine), el('span', 'jd-old', titleOf(c)), el('span', 'jd-oldn', 'your chat, with its own settings'), rm); }
      else { count[s.engine] = (count[s.engine] || 0) + 1; const i = el('input', 'jd-in'); i.value = s.name; i.placeholder = `${{ claude: 'Claude', codex: 'GPT', antigravity: 'Gemini' }[s.engine]} ${count[s.engine]}`; i.setAttribute('aria-label', 'Its name in the jam'); i.title = 'Its name in the jam: the others call it by this'; i.maxLength = 32; i.oninput = () => { s.name = i.value; }; taken.push(i.value); r.append(el('span', 'emark ' + s.engine), i, pickers(s, (patch) => { Object.assign(s, patch); const a = acctById(s.accountId); if (a) s.engine = a.engine; drawDraft(); }), rm); }
      box.append(r);
    }
    $('#jd-ok').disabled = d.add ? !d.seats.length : d.seats.length < 2; drawSwitches(); if (window.syncDropdowns) window.syncDropdowns();
  }
  function find() { const q = $('#jd-find').value.trim().toLowerCase(); const box = $('#jd-found'); const hits = sessions.filter((s) => free(s) && (!q || titleOf(s).toLowerCase().includes(q))).slice(0, 7); box.hidden = !hits.length; box.textContent = ''; for (const s of hits) { const b = button('jm', null, () => { S.draft.seats.push({ uid: uid += 1, key: s.key }); $('#jd-find').value = ''; box.hidden = true; drawDraft(); }); b.append(el('span', 'emark ' + s.engine), el('span', null, titleOf(s)), el('span', 'jd-ago', ago(s.updated))); box.append(b); } }
  const shutDlg = () => { $('#jamdlg').hidden = true; S.draft = null; };
  async function start(e) {
    e.preventDefault(); const d = S.draft; if (!d) return; const say = (t) => { $('#jd-msg').textContent = t; $('#jd-msg').hidden = !t; }; say(''); $('#jd-ok').disabled = true; const seats = d.seats.map((s) => (s.key ? { key: s.key } : { accountId: s.accountId, model: s.model, effort: s.effort, speed: s.speed, mode: s.mode, name: s.name.trim() }));
    try {
      if (d.add) { for (const s of seats) { const r = await M.jamSeatAdd(d.add.id, s); if (r && r.error) { say(r.error); $('#jd-ok').disabled = false; return; } } shutDlg(); return; }
      const r = await M.jamCreate({ name: $('#jd-name').value.trim(), folder: $('#jd-folder').value.trim(), seats, untilDone: d.untilDone, own: !!(d.own && d.repo) }); if (!r || r.error) { say((r && r.error) || 'It could not be made.'); $('#jd-ok').disabled = false; return; } shutDlg(); M.open(r.key); if (typeof showScreen === 'function') showScreen('chat'); setTimeout(() => $('#input').focus(), 200);
    } catch (x) { say(String((x && x.message) || x)); $('#jd-ok').disabled = false; }
  }

  // ---------- together ----------
  function renderBack() { const b = $('#jam-back'); const s = typeof cur === 'object' && cur && cur.key !== 'new' && cur.engine !== 'jam' ? sessions.find((x) => x.key === cur.key) : null; const j = s && s.seat && S.list.find((x) => x.id === s.seat.jid); b.hidden = !j; if (!j) return; b.lastElementChild.textContent = j.name; b.title = `This chat sits in the jam "${j.name}": back to its page`; b.onclick = () => M.open(j.key); }
  function draw() { renderBar(); renderTo(); renderCols(); renderBack(); }
  function onView(v) { const was = S.key; S.key = v && v.engine === 'jam' ? v.key : null; if (was !== S.key) { S.cols.clear(); S.feeds.clear(); $('#jam .jam-cols').textContent = ''; S.plan = false; shutPop(); } if (S.key) { const id = S.key.slice(4); if (!S.shown[id]) { try { const x = JSON.parse(localStorage.getItem('tm-jam-' + id)); if (Array.isArray(x)) S.shown[id] = x; } catch { /* none kept */ } } const j = jamOf(S.key); if (j) watch(j); } draw(); }
  M.onJams((list) => { S.list = Array.isArray(list) ? list : []; const j = here(); if (j && S.watched !== j.id + shownIn(j).join()) { S.watched = j.id + shownIn(j).join(); watch(j); } draw(); if (j) renderTailOnly(); if (typeof renderSend === 'function' && j) renderSend(); });
  M.onJamItems((d) => { const j = here(); if (!j || j.id !== d.jid) return; let f = S.feeds.get(d.sid); if (!f || d.reset) { f = { key: d.key, items: [] }; S.feeds.set(d.sid, f); } f.items.push(...(d.items || [])); if (f.items.length > 400) f.items.splice(0, f.items.length - 300); const c = S.cols.get(d.sid); if (!c) return; c.items = f.items; if (d.reset) { c.hist.textContent = ''; c.done = 0; } drawHist(c); soon(d.sid); });
  M.onJamNew((o) => openNew(o || {})); M.onSessions(() => setTimeout(renderBack, 0));
  const seatByKey = (k) => { const j = here(); return j ? j.seats.find((s) => s.key === k) : null; };
  M.onLive((d) => { const s = seatByKey(d.key); if (s) soon(s.id); }); M.onQueue((d) => { const s = seatByKey(d.key); if (s) soon(s.id); }); M.jams().then((l) => { if (Array.isArray(l) && !S.list.length) { S.list = l; draw(); } }).catch(() => {});
  document.addEventListener('DOMContentLoaded', () => {
    window.addEventListener('tm-back', () => { if (phone() && document.documentElement.dataset.screen === 'jam') setTimeout(() => { document.documentElement.dataset.screen = 'chat'; renderCols(); }, 0); }); // back on the phone: from one of its chats to the page
    M.onView(onView); $('#jam-to').onclick = pickTo; $('#jam-plan-btn').onclick = () => { S.plan = !S.plan; renderBar(); }; $('#jam-auto').onclick = () => { const j = here(); if (j) M.jamSet(j.id, { untilDone: !j.untilDone }); }; if ($('#wl-jam')) $('#wl-jam').onclick = () => openNew({});
    $('#jd-form').addEventListener('submit', start); $('#jd-cancel').onclick = shutDlg; $('#jamdlg').addEventListener('pointerdown', (e) => { if (e.target === $('#jamdlg')) shutDlg(); }); $('#jamdlg').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); if (!$('#jd-found').hidden) $('#jd-found').hidden = true; else shutDlg(); } }); $('#jd-find').oninput = find; $('#jd-find').onfocus = find; $('#jd-find').onblur = () => setTimeout(() => { $('#jd-found').hidden = true; }, 180); $('#jd-found').onpointerdown = (e) => e.preventDefault();
    let t = 0; $('#jd-folder').oninput = () => { clearTimeout(t); t = setTimeout(checkFolder, 350); }; $('#jd-until').onclick = () => { S.draft.untilDone = !S.draft.untilDone; drawSwitches(); }; $('#jd-own').onclick = () => { S.draft.own = !S.draft.own; drawSwitches(); };
    const rz = $('#jam-resizer'); const set = (w) => document.documentElement.style.setProperty('--jam-w', w + 'px'); try { const w = Number(localStorage.getItem('tm-jam-w')); if (w > 0) set(w); } catch { /* storage off */ }
    rz.addEventListener('mousedown', (e) => { e.preventDefault(); const x0 = e.clientX; const w0 = $('#jam').getBoundingClientRect().width; let w = w0; document.body.classList.add('resizing'); rz.classList.add('on'); const move = (ev) => { w = Math.max(300, Math.min(innerWidth - 640, w0 - (ev.clientX - x0))); set(w); }; const up = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up); document.body.classList.remove('resizing'); rz.classList.remove('on'); try { localStorage.setItem('tm-jam-w', String(Math.round(w))); } catch { /* storage off */ } }; document.addEventListener('mousemove', move); document.addEventListener('mouseup', up); });
    rz.addEventListener('dblclick', () => { document.documentElement.style.removeProperty('--jam-w'); try { localStorage.removeItem('tm-jam-w'); } catch { /* storage off */ } });
    setInterval(() => { if (document.hidden || !here()) return; const now = Date.now(); document.querySelectorAll('#jam .act-time[data-since]').forEach((m) => { m.textContent = (m.dataset.pre || '') + runClock((Number(m.dataset.until || 0) || now) - Number(m.dataset.since)); }); }, 1000);
  });
  window.TMJam = { postNode, tail, idle, wakeNode, openNew, to: toOf, working: () => { const j = here(); return j ? working(j) : 0; }, here, list: () => S.list, isOpen: () => !$('#jam').hidden && $('#shell').classList.contains('jam-on'), draw, sent: (key) => { const j = jamOf(key); if (j) { S.to[j.id] = []; renderTo(); } }, close: () => { const j = here(); if (j) { S.shown[j.id] = []; watch(j); draw(); } } };
})();
