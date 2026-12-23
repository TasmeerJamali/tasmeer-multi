// Projects, the window's side (Dec 24, 2026): the Tasks panel beside a lead chat, the dialog that makes a project, and the button in the
// header. The hub (src/projhub.js) sends the whole picture as 'projects'; this file draws it and asks. It keeps only what you see: the
// open tab, the open task, words you typed but did not send.
//   header:  #proj-btn   on a lead chat: how many tasks, an amber dot when one waits for you; on a worker's chat: back to its project
//   panel:   #tasks      "Tasks" (by state; a click opens one: note, question, steps, outputs, a box to write to its worker) and "Context"
//   dialog:  #projdlg    a new project, from the new-chat screen, a chat's menu or the command palette
(function () {
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const ic = (name, size = 16, cls = '') => window.iconEl(name, size, cls);
  const button = (cls, text, onclick, title) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = onclick; if (title) { b.title = title; if (!text) b.setAttribute('aria-label', title); } return b; };
  const M = window.multi; if (!M || !M.projects) return; // an older preload: nothing to draw
  const phone = () => document.documentElement.classList.contains('phone');
  const GROUPS = [['waiting', 'Waiting on you'], ['review', 'Ready for review'], ['working', 'Working'], ['queued', 'Queued'], ['done', 'Done']];
  const GLYPH = { waiting: 'stWaiting', review: 'stReview', queued: 'stQueued', done: 'stDone' };
  const S = { list: [], key: null, open: false, tab: 'tasks', tid: '', done: false, steps: {}, last: {}, drafts: {}, busy: false, drawn: '', dirty: false };

  // ---------- what is open ----------
  const lead = () => S.list.find((p) => S.key && p.leadKey === S.key && !p.archived) || null;
  const workerOf = () => { for (const p of S.list) { const t = S.key && p.tasks.find((x) => x.key === S.key); if (t) return { p, t }; } return null; };
  const order = (p) => GROUPS.flatMap(([g]) => p.tasks.filter((t) => t.state === g).sort((a, b) => (g === 'queued' ? a.createdAt - b.createdAt : b.stateAt - a.stateAt)));
  const task = () => { const p = lead(); return (p && p.tasks.find((t) => t.id === S.tid)) || null; };
  const ago = (ms) => { const m = Math.max(0, Math.round((Date.now() - ms) / 60000)); return m < 1 ? 'now' : m < 60 ? m + 'm' : m < 1440 ? Math.round(m / 60) + 'h' : Math.round(m / 1440) + 'd'; };
  const bars = () => { const e = el('span', 'eq'); for (const d of [-200, -500, -800]) { const i = el('i'); i.style.animationDelay = d + 'ms'; e.append(i); } return e; };
  const glyph = (state, size = 16) => { const g = el('span', 'tk-gl ' + state); g.append(state === 'working' ? bars() : ic(GLYPH[state], size)); return g; };
  const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

  function renderHeader() {
    const b = $('#proj-btn'); if (!b) return; const p = lead(); const w = p ? null : workerOf(); b.hidden = !p && !w; if (b.hidden) { if (S.open) close(); return; }
    b.classList.toggle('on', S.open); b.classList.toggle('waits', !!(p && p.counts.waiting)); b.setAttribute('aria-expanded', String(S.open));
    $('#proj-long').textContent = p ? (p.tasks.length ? plural(p.counts.open || p.tasks.length, 'task') : 'Tasks') : w.p.name; $('#proj-short').textContent = p && p.counts.open ? String(p.counts.open) : '';
    b.title = p ? `The project "${p.name}": ${p.words}. Open its tasks.` : `This chat works on "${w.t.title}" for the project "${w.p.name}". Back to its lead chat.`; b.setAttribute('aria-label', b.title);
  }

  // ---------- opening and closing ----------
  function open(tid) {
    if (!lead()) return; if (window.closeSidePanel && $('#sidechat:not([hidden])')) window.closeSidePanel(true); if (window.TMChanges && window.TMChanges.isOpen()) window.TMChanges.close(); if (window.TMTerm && window.TMTerm.isOpen()) window.TMTerm.close(); // one panel at a time, in the same place
    if (tid !== undefined) { S.tid = tid || ''; S.tab = 'tasks'; } S.open = true; $('#tasks').hidden = false; $('#shell').classList.add('tk-on'); if (phone()) window.showScreen('tasks');
    M.projectWatch(lead().id).catch(() => {}); render(true); renderHeader();
  }
  function close() {
    if (!S.open) return; keepDraft(); S.open = false; $('#tasks').hidden = true; $('#shell').classList.remove('tk-on'); M.projectWatch('').catch(() => {});
    if (phone() && document.documentElement.dataset.screen === 'tasks') document.documentElement.dataset.screen = 'chat'; renderHeader();
  }
  const onScreen = () => document.documentElement.dataset.screen === 'tasks';
  $('#proj-btn').addEventListener('click', () => { const w = lead() ? null : workerOf(); if (w) { show(w.p.leadKey, w.t.id); return; } if (S.open && !(phone() && !onScreen())) close(); else open(); });
  function show(key, tid) { if (S.key === key) { open(tid); return; } S.want = { key, tid }; M.open(key); }
  $('#tk-close').addEventListener('click', () => { if (phone() && onScreen()) history.back(); else close(); });
  window.addEventListener('tm-back', () => { if (phone() && onScreen()) setTimeout(() => { if (S.tid) { window.showScreen('tasks'); go(''); } else close(); }, 0); }); // back on the phone: from a task to the list, then to the chat
  function go(tid) { keepDraft(); S.tid = tid; render(true); $('#tk-body').scrollTop = 0; }
  $('#tasks').addEventListener('keydown', (e) => { if (e.key !== 'Escape' || e.defaultPrevented) return; e.stopPropagation(); if (S.tid) go(''); else close(); });
  for (const t of ['tasks', 'context']) $('#tk-tab-' + t).addEventListener('click', () => { if (S.tab === t && !S.tid) return; S.tab = t; go(''); });

  // ---------- the panel ----------
  function render(force) {
    if (!S.open) return; const p = lead(); if (!p) { close(); return; } const t = task(); if (S.tid && !t) S.tid = '';
    const sig = JSON.stringify([p, S.tab, S.tid, S.done, S.steps, S.last, Math.floor(Date.now() / 60000), t && t.asking && askId(t)]); if (!force && sig === S.drawn) return;
    const body = $('#tk-body'); const a = document.activeElement; if (!force && a && body.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) { S.dirty = true; return; } // you are typing in it: drawn when you leave
    S.drawn = sig; S.dirty = false; const top = body.scrollTop;
    $('#tk-name').textContent = p.name; $('#tk-name').title = p.name; $('#tk-sub').textContent = p.words;
    $('#tk-count').textContent = p.counts.open ? String(p.counts.open) : ''; for (const x of ['tasks', 'context']) { const b = $('#tk-tab-' + x); b.classList.toggle('on', S.tab === x); b.setAttribute('aria-selected', String(S.tab === x)); }
    body.textContent = ''; body.append(...(S.tab === 'context' ? contextView(p) : t ? taskView(p, t) : listView(p))); body.scrollTop = force ? body.scrollTop : top; renderBox(p, S.tab === 'tasks' ? t : null);
  }
  $('#tk-body').addEventListener('focusout', () => setTimeout(() => { if (S.dirty) render(); }, 0));
  setInterval(() => { if (S.open && !document.hidden) render(); }, 30000); // the times

  // ----- the list -----
  function listView(p) {
    const odd = p.leadEngine && p.leadEngine !== 'claude' ? [el('p', 'tk-odd', 'This chat is answered by ' + ({ codex: 'GPT', antigravity: 'Gemini' }[p.leadEngine] || 'another engine') + ' now. Only Claude can start workers and hear from them: pick a Claude account in the message box.')] : [];
    if (!p.tasks.length) { const c = el('div', 'tk-empty'); c.append(...odd, ic('tasks', 22), el('b', null, 'No tasks yet'), el('p', null, 'Tell this chat what you want done. It splits the work into tasks and gives each one to a worker: a chat of its own, on this PC or in Claude\'s cloud. They show up here, and you can write to each of them.')); return [c]; }
    const out = odd; for (const [g, name] of GROUPS) {
      const list = order(p).filter((t) => t.state === g); if (!list.length) continue; const shut = g === 'done' && !S.done;
      const h = g === 'done' ? button('tk-group', '', () => { S.done = !S.done; render(true); }) : el('div', 'tk-group'); h.append(el('span', null, name), el('span', 'tk-n', String(list.length))); if (g === 'done') { h.append(ic(shut ? 'chevronRight' : 'chevronDown', 13)); h.setAttribute('aria-expanded', String(!shut)); } out.push(h);
      if (!shut) for (const t of list) out.push(row(t));
    }
    return out;
  }
  const firstLine = (t) => (t.state === 'waiting' && t.question) || (t.state === 'queued' && t.why) || (t.state === 'working' && t.step) || t.note || (t.after.length ? `After "${t.after[0]}"` : '');
  const placeIcon = (t, size = 13) => { const s = el('span', 'tk-where'); s.append(ic(t.where === 'cloud' ? 'cloud' : 'pc', size)); s.title = t.where === 'cloud' ? "In Claude's cloud" : 'On this PC'; return s; };
  const prWord = (o) => ({ merged: 'Merged', closed: 'Closed' }[o.state] || (o.draft ? 'Draft' : o.checks === 'fail' ? 'Checks fail' : o.checks === 'pending' ? 'Checks run' : o.checks === 'pass' ? 'Checks pass' : 'Open'));
  function row(t) {
    const b = button('tk-row ' + t.state, '', () => go(t.id)); b.dataset.fit = ''; const main = el('span', 'tk-main'); const top = el('span', 'tk-top'); top.append(el('span', 'tk-title', t.title), placeIcon(t), el('span', 'tk-when', ago(t.stateAt)));
    main.append(top); const line = firstLine(t); if (line) main.append(el('span', 'tk-line' + (t.state === 'working' && t.step ? ' live' : ''), line.replace(/[*_`#]+/g, '').replace(/\s+/g, ' ')));
    const done = t.steps.filter((s) => s.done).length; const prs = t.outputs.filter((o) => o.kind === 'pr'); const going = t.steps.length > 0 && done < t.steps.length && t.state !== 'done'; if (going || prs.length) { const m = el('span', 'tk-meta'); if (going) { const bar = el('i', 'tk-bar'); bar.style.setProperty('--p', String(done / t.steps.length)); m.append(bar, el('span', null, `${done} of ${t.steps.length}`)); } for (const o of prs.slice(0, 2)) { const c = el('span', 'tk-pr ' + (o.checks === 'fail' ? 'bad' : o.draft ? 'draft' : o.state || '')); c.append(ic('pr', 12), el('span', null, o.label)); c.title = prWord(o); m.append(c); } main.append(m); }
    b.append(glyph(t.state), main); return b;
  }

  // ----- one task -----
  const askId = (t) => { const l = typeof lives === 'object' && lives[t.key]; return l && l.ask ? l.ask.id : ''; }; // app.js keeps every chat's live run: a worker's question card is the very same one its chat shows
  function taskView(p, t) {
    const out = []; const all = order(p); const i = all.findIndex((x) => x.id === t.id); const nav = el('div', 'tk-nav'); const back = button('tk-back', '', () => go(''), 'All tasks'); back.append(ic('chevronLeft', 14), el('span', null, 'Tasks')); nav.append(back, el('span', 'tk-crumb', t.title));
    const up = button('icon-btn', '', () => go(all[i - 1].id), 'The task above'); up.append(ic('chevronUp', 15)); up.disabled = i <= 0; const down = button('icon-btn', '', () => go(all[i + 1].id), 'The task below'); down.append(ic('chevronDown', 15)); down.disabled = i >= all.length - 1; const more = button('icon-btn', '', () => menu(p, t, more), 'More'); more.append(ic('more', 16)); nav.append(up, down, more); out.push(nav);
    const head = el('div', 'tk-head'); head.dataset.fit = ''; head.append(el('h2', null, t.title)); const pill = el('span', 'tk-pill ' + t.state); pill.append(glyph(t.state, 14), el('span', null, GROUPS.find((g) => g[0] === t.state)[1])); head.append(pill); out.push(head);
    if (t.state === 'queued') out.push(el('p', 'tk-why', t.why || 'It starts by itself when a place is free.')); if (t.state === 'working' && t.step) out.push(el('p', 'tk-now', t.step));
    if (t.note) { const n = el('div', 'tk-note body'); n.innerHTML = window.renderMarkdown(t.note); out.push(n); }
    if (t.unsent) { const u = el('div', 'tk-ask tk-unsent'); u.append(el('b', null, t.state === 'queued' ? 'Your message waits for its turn' : 'Your message was not sent'), el('p', null, t.unsent)); out.push(u); }
    if (t.state === 'waiting') { const l = typeof lives === 'object' && lives[t.key]; if (t.asking && l && l.ask && typeof askCard === 'function') out.push(askCard(t.key, l)); else if (t.question) { const q = el('div', 'tk-ask'); q.append(el('b', null, 'It asks'), el('p', null, t.question), button('primary', 'Reply', () => $('#tk-in').focus())); out.push(q); } }
    if (t.steps.length) out.push(stepsView(t)); if (t.outputs.length) out.push(outputsView(t));
    if (t.last && t.last.trim() !== t.note.trim()) out.push(fold(t, 'last', 'Its last message', () => { const m = el('div', 'tk-last body'); m.innerHTML = window.renderMarkdown(t.last); return m; })); out.push(fold(t, 'brief', 'What it was asked to do', () => { const m = el('div', 'tk-last body'); m.innerHTML = window.renderMarkdown(t.brief); return m; }));
    return out;
  }
  function fold(t, what, name, make) { const k = t.id + ':' + what; const isOpen = !!S.last[k]; const w = el('div', 'tk-fold'); const b = button('tk-foldb', '', () => { S.last[k] = !isOpen; render(true); }); b.append(ic(isOpen ? 'chevronDown' : 'chevronRight', 13), el('span', null, name)); b.setAttribute('aria-expanded', String(isOpen)); w.append(b); if (isOpen) w.append(make()); return w; }
  function stepsView(t) { // as in the picture this follows: what is done folds away, the last one done and what comes next stay in sight
    const box = el('div', 'tk-steps'); const done = t.steps.filter((s) => s.done).length; const all = S.steps[t.id] || done < 4; const line = (s, now) => { const r = el('div', 'tk-step' + (s.done ? ' done' : now ? ' now' : '')); r.append(s.done ? ic('stDone', 15) : ic(now ? 'stReview' : 'stQueued', 15), el('span', null, s.text)); return r; };
    if (!all) { const b = button('tk-more', '', () => { S.steps[t.id] = true; render(true); }); b.append(ic('chevronRight', 13), el('span', null, plural(done - 1, 'step') + ' done')); box.append(b); } let hide = all ? 0 : done - 1; const next = t.steps.findIndex((s) => !s.done);
    t.steps.forEach((s, i) => { if (s.done && hide > 0) { hide -= 1; return; } box.append(line(s, i === next && t.state === 'working')); }); return box;
  }
  function outputsView(t) {
    const c = el('div', 'tk-outs'); c.append(el('div', 'tk-outh', t.outputs.length === 1 ? 'Output' : `Outputs ${t.outputs.length}`));
    for (const o of t.outputs) { const b = button('tk-out', '', () => { if (o.kind === 'file') { if (M.openFile) Promise.resolve(M.openFile(o.file)).then((r) => { if (r === 'not found') msg('That file is not there any more: ' + o.file, true); }); } else M.openExternal(o.url); }, o.url || o.file); b.append(ic(o.kind === 'pr' ? 'pr' : o.kind === 'file' ? 'file' : 'globe', 15, o.kind === 'pr' ? 'pr-' + (o.checks === 'fail' ? 'bad' : o.draft ? 'draft' : o.state || 'open') : ''), el('span', 'tk-outn', o.label)); if (o.kind === 'pr') b.append(el('span', 'tk-outs-w', prWord(o))); if (o.kind === 'file' && !M.openFile) b.disabled = true; c.append(b); }
    return c;
  }
  function menu(p, t, at) {
    const items = [t.key && { label: 'Open its whole chat', icon: 'open', click: () => M.open(t.key) }, t.url && { label: 'Open it on claude.ai', icon: 'globe', click: () => M.openExternal(t.url) }, t.copy && t.where === 'pc' && { label: 'Copy the branch name', icon: 'copy', click: () => navigator.clipboard.writeText(t.copy.branch).catch(() => {}) }, { type: 'separator' },
      t.state !== 'working' && { label: t.where === 'cloud' ? 'Bring it to this PC' : "Go on in Claude's cloud", icon: t.where === 'cloud' ? 'pc' : 'cloud', click: () => act('move', t.where === 'cloud' ? 'pc' : 'cloud') }, t.state === 'done' ? { label: 'Open it again', icon: 'refresh', click: () => act('reopen') } : (t.state !== 'working' || t.where === 'cloud') && { label: 'Mark as done', icon: 'check', click: () => act('done') }, { type: 'separator' }, { label: 'Remove from the list', icon: 'trash', danger: true, enabled: t.state !== 'working', click: () => act('remove') }].filter(Boolean);
    if (window.TMMenu) { let n = 0; const run = {}; window.TMMenu.open({ items: items.map((x) => (x.type ? x : { ...x, id: (run[n += 1] = x.click, n) })), forEl: at, onPick: (id) => run[id] && run[id]() }); }
  }

  // ----- the box at the foot: write to the worker, and what fits its state -----
  const draftKey = () => S.tid || ''; function keepDraft() { const i = $('#tk-in'); if (S.tid) S.drafts[draftKey()] = i.value; }
  function renderBox(p, t) {
    const f = $('#tk-box'); f.hidden = !t; if (!t) return; const i = $('#tk-in'); if (i.dataset.tid !== t.id) { i.dataset.tid = t.id; i.value = S.drafts[t.id] || ''; msg(''); grow(); }
    i.placeholder = t.state === 'queued' ? 'Add something to its brief...' : t.state === 'waiting' && t.question ? 'Your answer...' : 'Write to this worker...';
    const acts = $('#tk-acts'); acts.textContent = ''; const add = (text, what, arg, title, cls = 'ghost-btn') => { const b = button(cls + ' tk-act', text, () => act(what, arg), title); b.disabled = S.busy; acts.append(b); };
    if (t.state === 'waiting' && !t.question) { if (t.unsent) add('Send it', 'go-on', '', 'It gets your message and goes on', 'primary'); else add('Go on', 'go-on', '', 'It carries on from where it stopped', 'primary'); } if (t.state === 'review') { add('Verify', 'verify', '', 'It checks its own work end to end: runs it, tries to break it, fixes what it finds, and reports again'); add('Done', 'done', '', 'Nothing is left to do on it'); }
    if (t.state === 'working' || (t.state === 'waiting' && t.asking)) { if (t.where === 'pc') add('Stop', 'stop', '', 'Stop this worker. What it has done stays.'); else add('Stop watching', 'stop', '', 'The app stops looking at it. Its session goes on until you stop it on its own page.'); } if (t.url && t.where === 'cloud') { const b = button('ghost-btn tk-act', 'Open on claude.ai', () => M.openExternal(t.url)); acts.append(b); }
    const w = $('#tk-who'); w.textContent = ''; const a = typeof accounts === 'object' && accounts.find((x) => x.id === t.accountId); if (a) w.append(window.SeatToken.make(a, 18)); const name = [t.model ? (typeof niceModel === 'function' ? niceModel(t.model) : t.model) : '', t.effort ? t.effort[0].toUpperCase() + t.effort.slice(1) : ''].filter(Boolean).join(' '); if (name) w.append(el('span', 'tk-model', name));
    const mv = button('tk-move', '', () => act('move', t.where === 'cloud' ? 'pc' : 'cloud'), t.where === 'cloud' ? "It works in Claude's cloud, also when this PC is off. Click to bring it here." : "It works on this PC, with your files, browsers and logins. Click to go on in Claude's cloud."); mv.append(ic(t.where === 'cloud' ? 'cloud' : 'pc', 14), el('span', null, t.where === 'cloud' ? "Claude's cloud" : 'This PC')); mv.disabled = S.busy || t.state === 'working' || (t.where === 'pc' && !p.repo); w.append(mv); sendState();
  }
  const input = $('#tk-in'); function grow() { input.style.height = 'auto'; input.style.height = Math.min(160, input.scrollHeight) + 'px'; } const sendState = () => { $('#tk-go').disabled = S.busy || !input.value.trim(); };
  input.addEventListener('input', () => { grow(); sendState(); }); input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !phone()) { e.preventDefault(); $('#tk-box').requestSubmit(); } });
  $('#tk-box').addEventListener('submit', async (e) => { e.preventDefault(); const words = input.value.trim(); if (!words || S.busy) return; const tid = S.tid; const r = await act('reply', words); if (!r || !r.ok) return; if (S.tid !== tid) { if ((S.drafts[tid] || '').trim() === words) S.drafts[tid] = ''; return; } if (input.value.trim() === words) { input.value = ''; S.drafts[tid] = ''; grow(); } sendState(); }); // a slow send: what you typed meanwhile, or in another task, stays
  function msg(text, bad) { const m = $('#tk-msg'); m.hidden = !text; m.textContent = text || ''; m.classList.toggle('bad', !!bad); }
  async function act(what, arg) {
    const p = lead(); const t = task(); if (!p || !t || S.busy) return null; S.busy = true; msg(what === 'move' ? (arg === 'cloud' ? "Moving it to Claude's cloud..." : 'Bringing it to this PC...') : what === 'reply' && t.where === 'cloud' ? 'Sending it to the cloud...' : ''); renderBox(p, t); let r;
    try { r = await M.projectTask(p.id, t.id, what, arg); } catch (e) { r = { error: 'That did not work: ' + String((e && e.message) || e) }; }
    S.busy = false; if (r && r.url) M.openExternal(r.url); msg(r && r.error ? r.error : '', true); if (what === 'remove' && r && r.ok) S.tid = ''; render(true); return r;
  }

  // ----- the project itself: its goal, what it remembers, how it runs -----
  function contextView(p) {
    const save = async (x) => { const r = await M.projectUpdate(p.id, x).catch((e) => ({ error: String(e && e.message || e) })); if (r && r.error) note.textContent = r.error; }; const note = el('p', 'tk-msg bad'); const field = (name, node, help) => { const f = el('label', 'tk-field'); f.append(el('span', null, name), node); if (help) f.append(el('small', null, help)); return f; };
    const goal = el('textarea'); goal.rows = 3; goal.value = p.goal; goal.placeholder = 'What this project is for, in a sentence or two'; goal.maxLength = 2000; goal.onchange = () => save({ goal: goal.value }); const name = el('input'); name.value = p.name; name.maxLength = 80; name.onchange = () => save({ name: name.value });
    const mem = el('div', 'tk-mem'); if (!p.memory.length) mem.append(el('p', 'tk-hint', 'Nothing yet. The lead saves a rule or a decision here when you state one, like "always target main".')); for (const m of p.memory) { const r = el('div', 'tk-memr'); const x = button('icon-btn', '', () => M.projectForget(p.id, m.id), 'Forget this line'); x.append(ic('close', 13)); r.append(el('span', null, m.text), x); mem.append(r); }
    const add = el('form', 'tk-memadd'); const line = el('input'); line.placeholder = 'Add a rule every worker should know'; line.maxLength = 400; const ok = el('button', 'ghost-btn', 'Add'); ok.type = 'submit'; add.append(line, ok); add.onsubmit = async (e) => { e.preventDefault(); if (!line.value.trim()) return; const v = line.value; line.value = ''; line.blur(); await M.projectRemember(p.id, v); };
    const seg = (value, list, pick) => { const s = el('div', 'tk-seg'); s.setAttribute('role', 'group'); for (const [v, text, icon] of list) { const b = button(v === value ? 'on' : '', '', () => pick(v)); if (icon) b.append(ic(icon, 14)); b.append(el('span', null, text)); b.setAttribute('aria-pressed', String(v === value)); s.append(b); } return s; };
    const rm = button('ghost-btn tk-rm', 'Remove this project...', async () => { if (rm.dataset.sure) { const r = await M.projectRemove(p.id); if (r && r.error) note.textContent = r.error; return; } rm.dataset.sure = '1'; rm.textContent = 'Remove it? Its chats, copies and branches stay'; setTimeout(() => { if (rm.isConnected) { delete rm.dataset.sure; rm.textContent = 'Remove this project...'; } }, 5000); });
    const folder = button('tk-folder', '', () => { if (M.reveal && p.leadKey) M.openFile ? M.openFile(p.folder) : null; }, p.folder); folder.append(ic('folder', 14), el('span', null, p.folder)); folder.disabled = !M.openFile;
    return [field('Name', name), field('Goal', goal), el('h3', 'tk-h3', 'What it remembers'), mem, add, el('h3', 'tk-h3', 'How it runs'), field('Workers start', seg(p.where, [['pc', 'On this PC', 'pc'], ['cloud', "In Claude's cloud", 'cloud']], (v) => save({ where: v })), p.repo ? 'The lead can pick the other place for a task, and you can move one at any time.' : 'This folder is not in git, so its workers run on this PC, in the folder itself.'),
      field('At once on this PC', seg(p.pc, [[1, '1'], [2, '2'], [3, '3']], (v) => save({ pc: v })), 'Each one needs about 1.5 GB of memory. The others wait their turn.'), field("At once in Claude's cloud", seg(p.cloud, [[1, '1'], [2, '2'], [4, '4'], [6, '6'], [8, '8']], (v) => save({ cloud: v }))), field('Folder', folder), note, rm];
  }

  // ---------- a new project ----------
  function openNew(pre = {}) {
    const d = $('#projdlg'); const folders = [...new Set([pre.folder, ...(typeof sessions === 'object' ? sessions.map((s) => s.cwd) : [])].filter((f) => f && !/[\\/]\.(worktrees|claude)[\\/]/.test(f)))].slice(0, 14); const list = $('#pj-folders'); list.textContent = ''; for (const f of folders) { const o = el('option'); o.value = f; list.append(o); }
    $('#pj-name').value = pre.name || ''; $('#pj-goal').value = ''; $('#pj-folder').value = pre.folder || folders[0] || ''; $('#pj-msg').hidden = true; d.dataset.lead = pre.leadKey || ''; d.dataset.where = 'pc'; seg2(); $('#pj-help').textContent = pre.leadKey ? 'This chat becomes the lead: you talk to it, and it gives the work to other chats, its workers.' : 'You talk to one lead chat. It splits the work into tasks and gives each one to a worker: a chat of its own, on this PC or in Claude\'s cloud.';
    d.hidden = false; setTimeout(() => $('#pj-name').focus(), 30);
  }
  function seg2() { for (const b of document.querySelectorAll('#pj-where button')) { const on = b.dataset.v === $('#projdlg').dataset.where; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } }
  const shut = () => { $('#projdlg').hidden = true; }; for (const b of document.querySelectorAll('#pj-where button')) b.addEventListener('click', () => { $('#projdlg').dataset.where = b.dataset.v; seg2(); });
  $('#pj-cancel').addEventListener('click', shut); $('#projdlg').addEventListener('pointerdown', (e) => { if (e.target === $('#projdlg')) shut(); }); $('#projdlg').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); shut(); } });
  $('#pj-form').addEventListener('submit', async (e) => {
    e.preventDefault(); const d = $('#projdlg'); const folder = $('#pj-folder').value.trim(); const say = (t) => { $('#pj-msg').textContent = t; $('#pj-msg').hidden = !t; }; say(''); $('#pj-ok').disabled = true; let r;
    try { r = await M.projectCreate({ name: $('#pj-name').value, goal: $('#pj-goal').value, folder, where: d.dataset.where, leadKey: d.dataset.lead }); } catch (x) { r = { error: String(x && x.message || x) }; } $('#pj-ok').disabled = false;
    if (r.error) { say(r.error); return; } shut(); if (d.dataset.lead) { S.list = await M.projects(); show(d.dataset.lead, ''); return; } await M.setPrefs('new', { cwd: folder, projectId: r.id }); M.open('new');
  });
  // The new-chat screen says when the next chat leads a project, and lets you change your mind.
  function renderNew(prefs) {
    const n = $('#wl-proj'); if (!n) return; const p = prefs && prefs.projectId && S.list.find((x) => x.id === prefs.projectId); n.hidden = !p; $('#wl-start').hidden = !!p; if (!p) return; n.textContent = ''; const t = el('span', null, 'This chat will lead '); t.append(el('b', null, p.name), document.createTextNode('. Tell it what you want done; it starts the workers.')); const x = button('icon-btn', '', () => { M.setPrefs('new', { projectId: '' }); M.projectRemove(p.id); }, 'Not a project after all'); x.append(ic('close', 13)); n.append(ic('tasks', 16), t, x);
  }
  if ($('#wl-start')) $('#wl-start').addEventListener('click', () => openNew({ folder: (typeof prefs === 'object' && prefs && prefs.cwd) || '' }));

  // ---------- from the hub ----------
  let newPrefs = null; const all = (list) => { S.list = Array.isArray(list) ? list : []; renderHeader(); render(); renderNew(newPrefs); };
  M.onProjects(all); M.projects().then(all).catch(() => {});
  M.onView((v) => { const was = S.key; S.key = v.key; if (was !== v.key) { keepDraft(); if (!(S.want && S.want.key === v.key)) { S.tid = ''; S.tab = 'tasks'; } } renderHeader(); if (S.want && S.want.key === v.key) { const w = S.want; S.want = null; setTimeout(() => open(w.tid), 0); } else if (S.open) { if (lead()) render(true); else close(); } });
  if (M.onPrefs) M.onPrefs((x) => { if (x && x.key === 'new') { newPrefs = x.prefs || x; renderNew(newPrefs); } });
  if (M.onLive) M.onLive((d) => { const t = S.open && task(); if (t && d && d.key === t.key && t.asking) setTimeout(() => render(), 0); });
  if (M.onProjectShow) M.onProjectShow((x) => { if (!x) return; if (x.create) { openNew(x.create); return; } const p = S.list.find((q) => q.id === x.pid); if (p && p.leadKey) show(p.leadKey, x.tid || ''); });
  window.TMProjects = { open, close, isOpen: () => S.open, openNew, show, list: () => S.list, _go: go, _state: S };
})();
