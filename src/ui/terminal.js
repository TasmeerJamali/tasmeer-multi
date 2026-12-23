// The terminal panel (Dec 19, 2026; ideas from Paradev and T3 Code): a panel beside the chat on the desktop (the Changes panel's place), a
// screen of its own on the phone. Up to 4 terminals per chat as tabs, an input line with history, coloured output that streams in,
// Stop (Ctrl+C), and "Send to chat": select lines and they go into the message box as a fenced block.
// The hub keeps everything (src/termhub.js, src/term.js): this file draws and asks. The pure parts are in src/ui/term-core.js.
//   header: #term-btn (a dot while something runs)    panel: #term    phone screen: data-screen="terminal"
// It is a pipe-based terminal, not a full one: no vim, top, less or ssh password prompts. The panel says so.
(function () {
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const M = window.multi; const Core = window.TMTermCore;
  if (!M || !M.termOpen || !Core) return; // an older preload: nothing to draw
  const phone = () => M.where === 'server' && matchMedia('(max-width: 600px)').matches;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
  const NOTE = 'Commands run with your rights, in this chat\'s folder. Full-screen programs (vim, top, less, an ssh password prompt) do not work here: it is not a full terminal. Terminals are kept only while the app runs.';

  const S = { key: null, cwd: '', open: false, by: {}, sel: new Set(), selecting: false, anchor: null, confirm: null, msg: '', msgTimer: 0 };
  const status = {}; // chat key -> { count, running }
  const chat = (k) => (S.by[k] ||= { terms: [], active: null, bufs: {}, history: [], idx: 0, draft: '', loaded: false, error: '', off: false, shell: '', shells: [] });
  const repoKey = () => (S.key && S.key !== 'new' && S.cwd && !/^side:/.test(S.key) ? S.key : null);
  const cur = () => { const k = repoKey(); return k ? chat(k) : null; };
  const activeTerm = () => { const c = cur(); return c ? c.terms.find((t) => t.id === c.active) || null : null; };
  let domBase = 0; let shownFor = ''; // the line elements now in #tm-lines start at this absolute line number; which terminal they belong to

  // ---------- header button ----------
  function renderButton() {
    const k = repoKey(); const b = $('#term-btn'); if (!b) return;
    b.hidden = !k; if (!k) { if (S.open) close(); return; }
    const run = (status[k] && status[k].running) || 0;
    b.classList.toggle('on', S.open); b.classList.toggle('running', run > 0); b.setAttribute('aria-expanded', String(S.open));
    b.title = run ? `Terminal: ${plural(run, 'command')} running here` : 'Terminal: run commands in this chat\'s folder';
    b.setAttribute('aria-label', b.title);
    const d = $('#term-dot'); if (d) d.hidden = !run;
  }

  // ---------- opening and closing ----------
  function openPanel() {
    const k = repoKey(); if (!k) return;
    if (window.TMChanges && window.TMChanges.isOpen()) window.TMChanges.close(); // the same place: one panel at a time
    if (window.TMProjects && window.TMProjects.isOpen()) window.TMProjects.close();
    if (window.closeSidePanel && document.querySelector('#sidechat:not([hidden])')) window.closeSidePanel(true);
    S.open = true; $('#term').hidden = false; $('#shell').classList.add('tm-on');
    if (phone()) window.showScreen('terminal');
    renderButton(); loadChat(true);
  }
  // Hiding the panel does not stop anything: a dev server keeps running and the header button shows it. A terminal's own x stops its command (after asking).
  function close() {
    if (!S.open) return;
    S.open = false; $('#term').hidden = true; $('#shell').classList.remove('tm-on'); S.confirm = null;
    if (phone() && document.documentElement.dataset.screen === 'terminal') document.documentElement.dataset.screen = 'chat';
    renderButton();
  }
  $('#term-btn') && $('#term-btn').addEventListener('click', () => { if (S.open) { if (phone() && document.documentElement.dataset.screen !== 'terminal') { window.showScreen('terminal'); return; } close(); } else openPanel(); });
  $('#tm-close') && $('#tm-close').addEventListener('click', () => { if (phone() && document.documentElement.dataset.screen === 'terminal') history.back(); else close(); });
  window.addEventListener('tm-back', () => { if (phone() && document.documentElement.dataset.screen === 'terminal') setTimeout(close, 0); });

  // ---------- loading ----------
  async function loadChat(create) {
    const k = repoKey(); if (!k || !S.open) return;
    const c = chat(k); let r;
    try { r = await M.termOpen(k, { create: create !== false }); } catch (e) { r = { error: 'Could not reach the app: ' + String((e && e.message) || e) }; }
    if (k !== repoKey()) return;
    if (!r || r.error) { c.error = (r && r.error) || 'The terminal did not open.'; c.off = !!(r && r.off); c.terms = []; c.loaded = true; render(); return; }
    c.error = ''; c.off = false; c.loaded = true; c.shell = r.shell; c.shells = r.shells || []; c.history = r.history || [];
    c.terms = r.terms || []; if (!c.terms.some((t) => t.id === c.active)) c.active = c.terms.length ? c.terms[0].id : null;
    for (const id of Object.keys(c.bufs)) if (!c.terms.some((t) => t.id === id)) delete c.bufs[id];
    render(); await loadBuffer(k, c.active);
  }
  async function loadBuffer(k, id) {
    if (!id) return;
    const c = chat(k); let r; try { r = await M.termBuffer(k, id); } catch { r = null; }
    if (!r || r.error) { if (r && r.error && k === repoKey()) { c.terms = c.terms.filter((t) => t.id !== id); if (c.active === id) c.active = c.terms[0] ? c.terms[0].id : null; render(); } return; }
    c.bufs[id] = { base: r.dropped, lines: r.lines, dropped: r.dropped, total: r.total }; patchMeta(c, id, r);
    if (k === repoKey() && c.active === id) { renderOut(true); renderBox(); renderTabs(); }
  }
  function patchMeta(c, id, d) { const t = c.terms.find((x) => x.id === id); if (!t) return; if ('running' in d) t.running = d.running; if (d.cwd) t.cwd = d.cwd; if ('exit' in d) t.exit = d.exit; if (d.last !== undefined) t.last = d.last; }

  // ---------- drawing ----------
  function render() { renderButton(); renderHead(); renderTabs(); renderOut(true); renderBox(); renderConfirm(); renderMsg(); }
  function renderHead() {
    const t = activeTerm(); const c = cur();
    $('#tm-sub').textContent = t ? `${t.cwd}${c && c.shell ? '  -  ' + shellLabel(c.shell) : ''}` : (c && c.off ? 'Off' : '');
    $('#tm-sub').title = $('#tm-sub').textContent;
    const note = $('#tm-note'); note.textContent = NOTE; note.title = 'Click to show or hide the rest';
  }
  const shellLabel = (id) => ({ powershell: 'PowerShell', cmd: 'Command Prompt', bash: 'bash', sh: 'sh' }[id] || id);
  function renderTabs() {
    const c = cur(); const bar = $('#tm-tabs'); bar.textContent = ''; if (!c || c.error) { bar.hidden = true; return; }
    bar.hidden = false; const strip = el('div', 'tm-tabs-in'); bar.append(strip);
    for (const t of c.terms) {
      const tab = el('div', 'tm-tab' + (t.id === c.active ? ' on' : '')); tab.setAttribute('role', 'tab'); tab.setAttribute('aria-selected', String(t.id === c.active));
      const pick = el('button', 'tm-tab-b'); pick.type = 'button'; pick.title = t.running ? `${t.title}: running ${t.last ? '"' + t.last.split('\n')[0].slice(0, 60) + '"' : ''}` : t.title;
      if (t.running) pick.append(el('span', 'tm-run', ''));
      pick.append(el('span', 'tm-tab-t', t.title + (t.running ? ' - running' : '')));
      pick.onclick = () => activate(t.id);
      const x = el('button', 'tm-tab-x'); x.type = 'button'; x.title = `Close ${t.title}`; x.setAttribute('aria-label', `Close ${t.title}`); x.append(window.iconEl('close', 12)); x.onclick = () => closeTab(t.id, false);
      tab.append(pick, x); strip.append(tab);
    }
    const add = el('button', 'tm-add'); add.type = 'button'; add.append(window.iconEl('plus', 14)); const full = c.terms.length >= 4;
    add.disabled = full; add.title = full ? 'A chat can have 4 terminals at most' : 'Open another terminal'; add.setAttribute('aria-label', add.title); add.onclick = newTab;
    strip.append(add);
    if (c.shells.length > 1) {
      const sel = el('select', 'tm-shell'); sel.setAttribute('aria-label', 'The shell new terminals use'); sel.title = 'The shell new terminals use';
      for (const s of c.shells) { const o = el('option', null, s.name); o.value = s.id; if (s.id === c.shell) o.selected = true; sel.append(o); }
      sel.onchange = async () => { const r = await M.termShell(sel.value).catch(() => null); if (r && r.ok) c.shell = r.shell; else flash('Could not change the shell.'); renderHead(); };
      bar.append(sel);
    }
  }
  async function activate(id) { const k = repoKey(); const c = k && chat(k); if (!c || c.active === id) return; c.active = id; S.sel.clear(); S.anchor = null; render(); if (!c.bufs[id]) await loadBuffer(k, id); }
  async function newTab() {
    const k = repoKey(); if (!k) return; const r = await M.termNew(k).catch((e) => ({ error: String((e && e.message) || e) }));
    if (r && r.error) { flash(r.error); return; }
    await loadChat(false); const c = chat(k); if (r.term) { c.active = r.term.id; S.sel.clear(); render(); await loadBuffer(k, r.term.id); focusInput(); }
  }
  async function closeTab(id, force) {
    const k = repoKey(); const c = k && chat(k); if (!c) return;
    const r = await M.termClose(k, id, { force }).catch((e) => ({ error: String((e && e.message) || e) }));
    if (r && r.needsConfirm) { S.confirm = { id, message: r.message }; renderConfirm(); return; }
    if (r && r.error) { flash(r.error); return; }
    S.confirm = null; c.terms = c.terms.filter((t) => t.id !== id); delete c.bufs[id];
    if (c.active === id) { c.active = c.terms[0] ? c.terms[0].id : null; S.sel.clear(); }
    if (!c.terms.length) await loadChat(true); else { render(); if (c.active && !c.bufs[c.active]) await loadBuffer(k, c.active); }
  }
  function renderConfirm() {
    const box = $('#tm-confirm'); const q = S.confirm; box.textContent = ''; box.hidden = !q; if (!q) return;
    box.append(el('p', null, q.message));
    const row = el('div', 'tm-confirm-row');
    const stop = el('button', 'ghost-btn tm-danger', 'Stop it and close'); stop.type = 'button'; stop.onclick = () => closeTab(q.id, true);
    const keep = el('button', 'ghost-btn', 'Keep it running'); keep.type = 'button'; keep.onclick = () => { S.confirm = null; renderConfirm(); };
    row.append(stop, keep); box.append(row);
  }

  // ---------- the output ----------
  const spanNode = (s) => {
    const n = el('span', null, s.t); const cl = [];
    if (typeof s.fg === 'number') cl.push('tf' + s.fg); else if (s.fg) n.style.color = s.fg;
    if (typeof s.bg === 'number') cl.push('tg' + s.bg); else if (s.bg) n.style.backgroundColor = s.bg;
    if (s.b) cl.push('tb'); if (s.d) cl.push('td'); if (s.i) cl.push('ti'); if (s.u) cl.push('tu'); if (s.v) cl.push('tv');
    if (cl.length) n.className = cl.join(' '); return n;
  };
  function lineNode(spans, n) {
    const d = el('div', 'tm-ln' + (S.sel.has(n) ? ' sel' : '')); d.dataset.n = String(n);
    if (!spans.length) d.append(el('span', 'tm-empty', ' ')); else for (const s of spans) d.append(spanNode(s));
    return d;
  }
  function renderOut(full) {
    const out = $('#tm-out'); const c = cur(); const t = activeTerm(); const st = t && c.bufs[t.id];
    const box = $('#tm-lines'); const head = $('#tm-top'); const empty = $('#tm-empty');
    if (full || shownFor !== (t ? t.id : '')) { box.textContent = ''; domBase = st ? st.base : 0; shownFor = t ? t.id : ''; }
    out.classList.toggle('err', !!(c && c.error));
    if (!c || c.error) { head.hidden = true; empty.hidden = false; empty.textContent = ''; const card = el('div', 'tm-card'); card.append(el('div', 'tm-card-t', c && c.off ? 'Terminals are off on this server' : 'No terminal'), el('p', null, c ? (c.off ? c.error.replace(/^Terminals are off on this server\.\s*/, '') : c.error || '') : 'Open a chat that has a folder.')); empty.append(card); box.textContent = ''; return; }
    if (!c.loaded) { head.hidden = true; empty.hidden = false; empty.textContent = 'Opening the terminal...'; return; }
    if (!st) { head.hidden = true; empty.hidden = false; empty.textContent = c.terms.length ? 'Reading the output...' : ''; return; }
    const stick = full || out.scrollHeight - out.scrollTop - out.clientHeight < 48;
    syncDom(st, full ? st.base : (st.pendingFrom == null ? st.base : st.pendingFrom)); st.pendingFrom = null;
    head.hidden = !(st.dropped > 0); if (st.dropped > 0) head.textContent = `Older lines were dropped: ${st.dropped.toLocaleString('en-US')} so far. Only the last 5,000 lines are kept.`;
    const none = !st.lines.length; empty.hidden = !none; if (none) empty.textContent = 'Nothing here yet. Type a command below, for example: git status';
    if (stick) out.scrollTop = out.scrollHeight; else $('#tm-jump').hidden = false;
    if (stick) $('#tm-jump').hidden = true;
    renderSelBar();
  }
  // Bring the line elements in step with the buffer, from absolute line `from` on.
  function syncDom(st, from) {
    const box = $('#tm-lines');
    while (domBase < st.base && box.firstChild) { box.removeChild(box.firstChild); domBase += 1; }
    if (!box.firstChild) domBase = st.base;
    const at = Math.max(from, st.base, domBase) - domBase;
    while (box.children.length > at) box.removeChild(box.lastChild);
    const frag = document.createDocumentFragment();
    for (let n = domBase + at; n < st.base + st.lines.length; n += 1) frag.append(lineNode(st.lines[n - st.base], n));
    box.append(frag);
  }
  $('#tm-out') && $('#tm-out').addEventListener('scroll', () => { const o = $('#tm-out'); if (o.scrollHeight - o.scrollTop - o.clientHeight < 48) $('#tm-jump').hidden = true; });
  $('#tm-jump') && $('#tm-jump').addEventListener('click', () => { const o = $('#tm-out'); o.scrollTop = o.scrollHeight; $('#tm-jump').hidden = true; });

  // ---------- the input line ----------
  function renderBox() {
    const t = activeTerm(); const run = !!(t && t.running); const inp = $('#tm-in'); const c = cur();
    const usable = !!(t && c && !c.error);
    inp.disabled = !usable; $('#tm-go').disabled = !usable || !inp.value.trim() && !run;
    inp.placeholder = !usable ? '' : run ? 'The command is running. Type a reply for it, or press Stop (Ctrl+C)' : 'Type a command, press Enter to run it';
    $('#tm-stop').hidden = !run; $('#tm-go').setAttribute('aria-label', run ? 'Send this line to the command' : 'Run');
    $('#tm-go').title = run ? 'Send this line to the running command' : 'Run (Enter)';
    $('#tm-prompt').textContent = run ? '>' : '$'; $('#tm-box').classList.toggle('running', run);
    const tools = $('#tm-tools'); tools.hidden = !usable;
    $('#tm-selmode').setAttribute('aria-pressed', String(S.selecting)); $('#tm-selmode').classList.toggle('on', S.selecting);
    $('#tm-clear').disabled = !usable;
  }
  const grow = () => { const i = $('#tm-in'); i.style.height = 'auto'; i.style.height = Math.min(i.scrollHeight, Math.round(innerHeight * 0.3)) + 'px'; };
  const focusInput = () => { if (!phone()) { const i = $('#tm-in'); if (i && !i.disabled) i.focus(); } };
  async function submit() {
    const k = repoKey(); const c = k && chat(k); const t = activeTerm(); const inp = $('#tm-in'); if (!c || !t) return;
    const text = inp.value;
    if (t.running) { const r = await M.termInput(k, t.id, text).catch((e) => ({ error: String((e && e.message) || e) })); if (r && r.error) flash(r.error); else { inp.value = ''; grow(); renderBox(); } return; }
    if (!text.trim()) return;
    const r = await M.termRun(k, t.id, text).catch((e) => ({ error: String((e && e.message) || e) }));
    if (r && r.error) { flash(r.error); return; }
    c.history = (r && r.history) || Core.pushHistory(c.history, text); c.idx = c.history.length; c.draft = ''; inp.value = ''; grow(); S.sel.clear(); S.anchor = null; t.last = text; renderBox(); // running comes from the hub's own events (a fast command may already be over)
    const o = $('#tm-out'); o.scrollTop = o.scrollHeight;
  }
  async function stop() { const k = repoKey(); const t = activeTerm(); if (!k || !t || !t.running) return; await M.termStop(k, t.id).catch(() => {}); }
  $('#tm-box') && $('#tm-box').addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  $('#tm-stop') && $('#tm-stop').addEventListener('click', stop);
  $('#tm-in') && $('#tm-in').addEventListener('input', () => { grow(); renderBox(); const c = cur(); if (c) { c.idx = c.history.length; c.draft = $('#tm-in').value; } });
  $('#tm-in') && $('#tm-in').addEventListener('keydown', (e) => {
    const inp = e.target; const c = cur(); const t = activeTerm(); if (!c) return;
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); return; }
    if ((e.ctrlKey || e.metaKey) && (e.key === 'c' || e.key === 'C') && t && t.running && inp.selectionStart === inp.selectionEnd) { e.preventDefault(); stop(); return; } // Ctrl+C with nothing selected = stop
    if (e.ctrlKey && (e.key === 'd' || e.key === 'D') && t && t.running && !inp.value) { e.preventDefault(); const k = repoKey(); M.termEof(k, t.id).catch(() => {}); return; }
    if (e.ctrlKey && (e.key === 'l' || e.key === 'L')) { e.preventDefault(); clearOut(); return; }
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !e.shiftKey && !e.altKey && !e.ctrlKey) {
      const before = inp.value.slice(0, inp.selectionStart); const after = inp.value.slice(inp.selectionEnd);
      if (e.key === 'ArrowUp' && before.includes('\n')) return; if (e.key === 'ArrowDown' && after.includes('\n')) return; // a multi-line command: the arrows move inside it
      const draft = c.idx >= c.history.length ? inp.value : c.draft;
      const r = Core.stepHistory(c.history, c.idx, e.key === 'ArrowUp' ? -1 : 1, draft);
      if (r.moved) { e.preventDefault(); if (c.idx >= c.history.length) c.draft = inp.value; c.idx = r.idx; inp.value = r.text; grow(); inp.setSelectionRange(inp.value.length, inp.value.length); renderBox(); }
    }
  });
  async function clearOut() { const k = repoKey(); const t = activeTerm(); if (!k || !t) return; await M.termClear(k, t.id).catch(() => {}); const c = chat(k); c.bufs[t.id] = { base: 0, lines: [], dropped: 0, total: 0 }; S.sel.clear(); S.anchor = null; renderOut(true); }
  $('#tm-clear') && $('#tm-clear').addEventListener('click', clearOut);

  // ---------- selecting lines, Copy, Send to chat ----------
  const lineNo = (node) => { const l = node && node.closest ? node.closest('.tm-ln') : null; return l ? Number(l.dataset.n) : null; };
  function setSel(n, on) { if (on) S.sel.add(n); else S.sel.delete(n); const e = document.querySelector(`#tm-lines .tm-ln[data-n="${n}"]`); if (e) e.classList.toggle('sel', on); }
  function repaintSel() { for (const e of document.querySelectorAll('#tm-lines .tm-ln')) e.classList.toggle('sel', S.sel.has(Number(e.dataset.n))); renderSelBar(); }
  $('#tm-lines') && $('#tm-lines').addEventListener('click', (e) => {
    if (!S.selecting) return; const n = lineNo(e.target); if (n == null) return;
    if (e.shiftKey && S.anchor != null) { const [a, b] = n < S.anchor ? [n, S.anchor] : [S.anchor, n]; for (let i = a; i <= b; i += 1) S.sel.add(i); repaintSel(); return; }
    setSel(n, !S.sel.has(n)); S.anchor = n; renderSelBar();
  });
  $('#tm-selmode') && $('#tm-selmode').addEventListener('click', () => { S.selecting = !S.selecting; if (!S.selecting) { S.sel.clear(); S.anchor = null; repaintSel(); } renderBox(); renderSelBar(); $('#term').classList.toggle('tm-selecting', S.selecting); });
  const bufOf = () => { const c = cur(); const t = activeTerm(); return c && t ? c.bufs[t.id] : null; };
  // the plain text of what is picked: the picked lines, or (nothing picked) the lines of a text selection made with the mouse
  function pickedText() {
    const st = bufOf(); if (!st) return { text: '', count: 0 };
    let nums = [...S.sel].filter((n) => n >= st.base && n < st.base + st.lines.length).sort((a, b) => a - b);
    if (!nums.length) { const sel = getSelection(); if (sel && !sel.isCollapsed && $('#tm-lines').contains(sel.anchorNode) && $('#tm-lines').contains(sel.focusNode)) { const a = lineNo(sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentNode : sel.anchorNode); const b = lineNo(sel.focusNode.nodeType === 3 ? sel.focusNode.parentNode : sel.focusNode); if (a != null && b != null) { const lo = Math.min(a, b); const hi = Math.max(a, b); nums = []; for (let i = lo; i <= hi; i += 1) nums.push(i); } } }
    const text = nums.map((n) => Core.plainOf(st.lines[n - st.base])).join('\n');
    return { text, count: nums.length, nums };
  }
  function lastCommand() { // the lines of the last command: from its "$ ..." line to the end
    const st = bufOf(); if (!st) return; let from = -1;
    for (let i = st.lines.length - 1; i >= 0; i -= 1) { const f = st.lines[i][0]; if (f && f.t === '$' && f.fg === 6 && f.b) { from = i; break; } }
    S.sel.clear(); for (let i = Math.max(from, 0); i < st.lines.length; i += 1) S.sel.add(st.base + i); repaintSel();
  }
  function renderSelBar() {
    const bar = $('#tm-selbar'); bar.textContent = ''; bar.hidden = !S.selecting; if (!S.selecting) return;
    const n = S.sel.size;
    bar.append(el('span', 'tm-sel-n', n ? plural(n, 'line') + ' picked' : 'Tap the lines you want'));
    const mk = (label, fn, title) => { const b = el('button', 'ghost-btn tm-sel-b', label); b.type = 'button'; if (title) b.title = title; b.onclick = fn; bar.append(b); return b; };
    mk('Last command', lastCommand, 'Pick the last command and its output');
    mk('All', () => { const st = bufOf(); if (!st) return; S.sel.clear(); for (let i = 0; i < st.lines.length; i += 1) S.sel.add(st.base + i); repaintSel(); }, 'Pick every line');
    mk('None', () => { S.sel.clear(); S.anchor = null; repaintSel(); }, 'Pick nothing');
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* fall back */ }
    try { const ta = el('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0'; document.body.append(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok; } catch { return false; }
  }
  $('#tm-copy') && $('#tm-copy').addEventListener('click', async () => {
    const p = pickedText(); if (!p.count) { flash('Pick some lines first (Select lines), or select text with the mouse.'); return; }
    flash(await copyText(p.text) ? `Copied ${plural(p.count, 'line')}.` : 'Could not copy.');
  });
  $('#tm-send') && $('#tm-send').addEventListener('click', () => {
    const p = pickedText(); if (!p.count) { flash('Pick some lines first (Select lines), or select text with the mouse.'); return; }
    const t = activeTerm(); const box = $('#input'); if (!box) return;
    box.value = Core.addToDraft(box.value, Core.fence(p.text, { cmd: t && t.last ? t.last.split('\n')[0] : '' }));
    box.dispatchEvent(new Event('input', { bubbles: true }));
    S.sel.clear(); S.anchor = null; repaintSel();
    if (phone()) { history.back(); setTimeout(() => { box.focus(); window.tmUI && window.tmUI.toast && window.tmUI.toast(`Added ${plural(p.count, 'line')} to your message.`); }, 380); }
    else { box.focus(); box.setSelectionRange(box.value.length, box.value.length); flash(`Added ${plural(p.count, 'line')} to your message box.`); }
  });

  function flash(text) { S.msg = text; renderMsg(); clearTimeout(S.msgTimer); S.msgTimer = setTimeout(() => { S.msg = ''; renderMsg(); }, 5000); }
  function renderMsg() { const m = $('#tm-msg'); if (!m) return; m.hidden = !S.msg; m.textContent = S.msg; }
  $('#tm-note') && $('#tm-note').addEventListener('click', () => $('#tm-note').classList.toggle('open'));

  // ---------- events from the hub ----------
  M.onTerm && M.onTerm((d) => {
    const c = S.by[d.key]; if (!c) return;
    patchMeta(c, d.id, d);
    const st = c.bufs[d.id];
    if (st) { const before = st.base; Core.applyDelta(st, d); st.pendingFrom = st.pendingFrom == null ? d.from : Math.min(st.pendingFrom, d.from); if (st.base !== before && S.sel.size) for (const n of [...S.sel]) if (n < st.base) S.sel.delete(n); }
    if (d.key !== repoKey() || !S.open) return;
    const t = activeTerm();
    if (t && t.id === d.id && st) { renderOut(false); renderBox(); }
    renderTabs(); renderHead();
  });
  M.onTermStatus && M.onTermStatus((s) => {
    status[s.key] = s; if (s.key === repoKey()) renderButton();
    const c = S.by[s.key]; if (c && c.loaded && s.key === repoKey() && S.open && !c.error && s.count !== c.terms.length) loadChat(false); // another device opened or closed one
  });
  M.onTermShow && M.onTermShow((d) => { if (d.key === repoKey() && !S.open) openPanel(); });
  M.onView && M.onView((v) => {
    const was = S.key; S.key = v.key; S.cwd = v.cwd || '';
    if (was !== v.key) { S.sel.clear(); S.anchor = null; S.confirm = null; S.msg = ''; if (S.open) { if (repoKey()) { render(); loadChat(false); } else close(); } }
    renderButton();
  });
  window.addEventListener('resize', () => { if (S.open) { grow(); } });

  window.TMTerm = { open: openPanel, close, isOpen: () => S.open, running: (k) => (status[k] ? status[k].running : 0) };
  renderBox();
})();
