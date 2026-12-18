// The window's side of scheduled messages, unattended runs and "Continue at reset" (Dec 18, 2026). Loaded after app.js, so it
// shares its helpers (el, $, M, isPhone, sessions, cur). The desktop and the phone use this same code. Opened from the chat
// menu ("Schedule a message..."), the settings menu / phone settings sheet (Schedules, Unattended runs); the hub's logic is
// in src/schedhub.js.
(function () {
  const M = window.multi;
  if (!M || !M.schedules) return;
  const state = { items: [], options: null, view: 'list', editing: null, confirm: null };
  let dlg = null; let un = null; let busy = false;

  const when = (ms, opts) => new Date(ms).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', ...(opts || {}) });
  const clock = (ms) => { const d = new Date(ms); const t = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? t : when(ms); };
  const inWords = (ms) => { const m = Math.round((ms - Date.now()) / 60000); if (m < 1) return 'in under a minute'; if (m < 60) return `in ${m} min`; const h = m / 60; if (h < 48) return `in ${Math.round(h)} h`; return `in ${Math.round(h / 24)} days`; };
  const btn = (cls, text, fn, title) => { const b = el('button', cls, text); b.type = 'button'; if (title) b.title = title; b.onclick = fn; return b; };
  const field = (label, control, hint) => { const f = el('label', 'k-field sc-field'); f.append(el('span', null, label), control); if (hint) f.append(el('span', 'sc-hint', hint)); return f; };
  const toLocalInput = (ms) => { const d = new Date(ms); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
  const KINDS = [['once', 'Once, at a date and time'], ['daily', 'Every day at a time'], ['weekdays', 'On weekdays at a time'], ['every', 'Every few hours'], ['reset', "After the next limit reset of the chat's account"], ['cron', 'Advanced: a cron line']];

  // ---------- the Schedules screen ----------
  function make() {
    const root = el('div'); root.id = 'schedlg'; root.hidden = true;
    const box = el('div', 'dialog sc-dialog'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'sc-title'); box.dataset.fit = '';
    root.append(box); document.body.append(root);
    root.addEventListener('mousedown', (e) => { if (e.target === root) close(); });
    return root;
  }
  const body = () => dlg.firstChild;
  async function open(opts = {}) {
    if (!dlg) dlg = make();
    dlg.hidden = false; state.view = 'list'; state.confirm = null; state.msg = '';
    try { const r = await M.schedules(); state.items = r.items || []; state.options = r.options || null; } catch (e) { state.msg = 'Could not read the schedules: ' + String((e && e.message) || e); }
    if (opts.chat) edit(null, { chat: opts.chat }); else draw();
  }
  function close() { if (dlg) dlg.hidden = true; state.editing = null; }
  const isOpen = () => !!dlg && !dlg.hidden;

  function draw() {
    if (!isOpen()) return;
    const b = body(); b.textContent = '';
    if (state.view === 'edit') { drawEdit(b); return; }
    b.append(Object.assign(el('h2', null, 'Schedules'), { id: 'sc-title' }));
    b.append(el('p', 'sc-lead', 'Messages sent for you at a time you choose. A schedule sends like a message you typed, and the chat shows it as "Scheduled: <name>". Times show in your local time.'));
    if (state.msg) b.append(el('p', 'sc-msg err', state.msg));
    const list = el('div', 'sc-list'); list.setAttribute('role', 'list');
    if (!state.items.length) list.append(el('p', 'sc-empty', 'No schedules yet. Add one to send a message at a set time, every morning, or right after a usage limit resets.'));
    for (const s of state.items) list.append(row(s));
    b.append(list);
    const foot = el('div', 'row end sc-foot');
    foot.append(btn('ghost-btn sc-unat', 'Unattended runs...', () => openUnattended(), 'What runs that nobody watches may and may not do'), btn('ghost-btn', 'Close', close), btn('primary', 'New schedule', () => edit(null, {})));
    b.append(foot);
  }
  function row(s) {
    const r = el('div', 'sc-item' + (!s.on || s.done ? ' off' : '')); r.setAttribute('role', 'listitem');
    const top = el('div', 'sc-top'); top.append(el('b', 'sc-name', s.name), el('span', 'sc-state' + (s.done ? ' done' : s.on ? ' on' : ''), s.done ? 'Done' : s.on ? 'On' : 'Paused'));
    r.append(top, el('div', 'sc-when', s.whenText), el('div', 'sc-target', 'Goes to: ' + s.targetText));
    const next = el('div', 'sc-next');
    if (s.done) next.textContent = 'Finished.'; else if (!s.on) next.textContent = 'Paused: it will not run.';
    else if (s.next) next.textContent = `Next run: ${when(s.next)} (${inWords(s.next)})`;
    else next.textContent = s.when.kind === 'reset' ? "Next run: when the account's next limit reset is known" : 'Next run: not known yet';
    r.append(next);
    if (s.lastRun) r.append(el('div', 'sc-last', 'Last sent: ' + when(s.lastRun)));
    if (s.lastNote) r.append(el('div', 'sc-note' + (/Skipped|Could not/.test(s.lastNote) ? ' bad' : ''), s.lastNote));
    const act = el('div', 'sc-act');
    if (state.confirm === s.id) {
      act.append(el('span', 'sc-sure', 'Delete it?'), btn('ghost-btn', 'Keep', () => { state.confirm = null; draw(); }), btn('primary', 'Delete', async () => { const x = await M.scheduleDelete(s.id); state.items = x.items || state.items.filter((i) => i.id !== s.id); state.confirm = null; draw(); }));
    } else {
      if (!s.done) act.append(btn('ghost-btn', s.on ? 'Pause' : 'Resume', async () => { const x = await M.schedulePause(s.id, !s.on); if (x.items) state.items = x.items; draw(); }));
      act.append(btn('ghost-btn', 'Edit', () => edit(s, {})), btn('ghost-btn', 'Delete', () => { state.confirm = s.id; draw(); }));
    }
    r.append(act); return r;
  }

  // ---------- the editor ----------
  function edit(s, pre) { state.view = 'edit'; state.editing = s ? s.id : null; state.draft = s ? JSON.parse(JSON.stringify(s)) : newDraft(pre); state.msg = ''; draw(); }
  function newDraft(pre) {
    const o = state.options || { chats: [], accounts: [], folders: [] };
    const chat = pre.chat && o.chats.find((c) => c.key === pre.chat) || null; // only the chat menu picks a chat for you
    const when = new Date(Date.now() + 3600e3); when.setMinutes(0, 0, 0);
    return { name: chat ? 'Message to ' + String(chat.title).slice(0, 36) : '', text: '', on: true, when: { kind: 'daily', time: '09:00', at: when.getTime(), hours: 6, line: '0 9 * * 1-5' }, target: chat ? { kind: 'chat', key: chat.key } : { kind: 'chat', key: '' } };
  }
  function drawEdit(b) {
    const o = state.options || { chats: [], accounts: [], folders: [], tz: '' }; const d = state.draft; const w = d.when;
    b.append(Object.assign(el('h2', null, state.editing ? 'Edit schedule' : 'New schedule'), { id: 'sc-title' }));
    const name = el('input'); name.value = d.name || ''; name.maxLength = 60; name.placeholder = 'For example: Morning check'; name.spellcheck = false; name.oninput = () => { d.name = name.value; };
    b.append(field('Name', name));
    // when
    const kind = el('select'); for (const [v, l] of KINDS) { const op = el('option', null, l); op.value = v; kind.append(op); } kind.value = w.kind;
    const detail = el('div', 'sc-detail');
    const drawDetail = () => {
      detail.textContent = ''; const k = kind.value; w.kind = k;
      if (k === 'once') { const i = el('input'); i.type = 'datetime-local'; i.value = toLocalInput(w.at || Date.now() + 3600e3); i.oninput = () => { w.at = new Date(i.value).getTime(); }; w.at = w.at || new Date(i.value).getTime(); detail.append(field('Date and time', i)); }
      else if (k === 'daily' || k === 'weekdays') { const i = el('input'); i.type = 'time'; i.value = w.time || '09:00'; i.oninput = () => { w.time = i.value; }; detail.append(field('Time', i, `This follows the clock of the PC that runs the app${o.tz ? ' (' + o.tz + ')' : ''}.`)); }
      else if (k === 'every') { const i = el('input'); i.type = 'number'; i.min = 1; i.max = 720; i.step = 1; i.value = w.hours || 6; i.oninput = () => { w.hours = Number(i.value); }; detail.append(field('Every how many hours', i, 'The first run is that many hours from now.')); }
      else if (k === 'reset') detail.append(el('p', 'sc-hint', "It goes a minute after the next time the chat's account has its usage limit back. For a new chat, that is the account you pick below."));
      else { const i = el('input'); i.value = w.line || ''; i.spellcheck = false; i.placeholder = '0 9 * * 1-5'; i.oninput = () => { w.line = i.value; }; detail.append(field('Cron line', i, 'Five parts: minute, hour, day of the month, month, weekday. 0 9 * * 1-5 is 9:00 on weekdays.')); }
    };
    kind.onchange = drawDetail; drawDetail();
    b.append(field('When', kind), detail);
    // target
    const tk = el('select'); for (const [v, l] of [['chat', 'An existing chat'], ['new', 'A new chat each time']]) { const op = el('option', null, l); op.value = v; tk.append(op); } tk.value = d.target.kind;
    const tdet = el('div', 'sc-detail');
    const drawTarget = () => {
      tdet.textContent = ''; const t = d.target = d.target.kind === tk.value ? d.target : (tk.value === 'chat' ? { kind: 'chat', key: '' } : { kind: 'new', folder: o.folders[0] || '', accountId: '' });
      if (t.kind === 'chat') {
        const sel = el('select'); const none = el('option', null, 'Choose a chat'); none.value = ''; sel.append(none);
        const chats = o.chats.slice(); if (t.key && !chats.some((c) => c.key === t.key)) chats.unshift({ key: t.key, title: t.text || t.key });
        for (const c of chats) { const op = el('option', null, String(c.title).slice(0, 80)); op.value = c.key; sel.append(op); }
        sel.value = t.key || ''; sel.onchange = () => { t.key = sel.value; }; tdet.append(field('Chat', sel));
      } else {
        const f = el('input'); f.value = t.folder || ''; f.spellcheck = false; f.placeholder = 'C:\\code\\project'; f.setAttribute('list', 'sc-folders'); f.oninput = () => { t.folder = f.value; };
        const dl = el('datalist'); dl.id = 'sc-folders'; for (const x of o.folders) { const op = el('option'); op.value = x; dl.append(op); }
        const ac = el('select'); const dflt = el('option', null, 'The usual Claude account'); dflt.value = ''; ac.append(dflt);
        for (const a of o.accounts) { const op = el('option', null, `${a.label || a.id} (${a.engine === 'codex' ? 'Codex' : 'Claude'})`); op.value = a.id; ac.append(op); }
        ac.value = t.accountId || ''; ac.onchange = () => { t.accountId = ac.value; };
        tdet.append(field('Folder', f), dl, field('Account', ac));
      }
    };
    tk.onchange = drawTarget; drawTarget();
    b.append(field('Send to', tk), tdet);
    const text = el('textarea'); text.value = d.text || ''; text.rows = 4; text.maxLength = 8000; text.placeholder = 'The message to send'; text.oninput = () => { d.text = text.value; };
    b.append(field('Message', text));
    const err = el('p', 'sc-msg err'); err.hidden = true; err.setAttribute('role', 'alert'); b.append(err);
    const foot = el('div', 'row end sc-foot');
    foot.append(btn('ghost-btn', 'Cancel', () => { state.view = 'list'; draw(); }), btn('primary', 'Save', async (ev) => {
      if (busy) return; busy = true; ev.target.disabled = true;
      const input = { name: d.name, text: d.text, when: d.when.kind === 'once' ? { kind: 'once', at: d.when.at } : d.when.kind === 'every' ? { kind: 'every', hours: d.when.hours } : d.when.kind === 'cron' ? { kind: 'cron', line: d.when.line } : d.when.kind === 'reset' ? { kind: 'reset' } : { kind: d.when.kind, time: d.when.time }, target: d.target, on: d.on !== false };
      let r; try { r = await M.scheduleSave(state.editing, input); } catch (e) { r = { error: String((e && e.message) || e) }; }
      busy = false; ev.target.disabled = false;
      if (r && r.error) { err.textContent = r.error; err.hidden = false; return; }
      if (r && r.items) state.items = r.items; state.view = 'list'; draw();
    }));
    b.append(foot); setTimeout(() => name.focus(), 30);
  }

  // ---------- Unattended runs ----------
  function makeUnattended() {
    const root = el('div'); root.id = 'unatdlg'; root.hidden = true;
    const box = el('div', 'dialog sc-dialog'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'un-title'); box.dataset.fit = '';
    root.append(box); document.body.append(root);
    root.addEventListener('mousedown', (e) => { if (e.target === root) closeUnattended(); });
    return root;
  }
  async function openUnattended() {
    if (!un) un = makeUnattended();
    un.hidden = false; un.firstChild.textContent = '';
    let v; try { v = await M.unattended(); } catch (e) { v = null; }
    drawUnattended(v, v ? '' : 'Could not read the settings.');
  }
  function closeUnattended() { if (un) un.hidden = true; }
  function drawUnattended(v, msg, ok) {
    if (!un || !v) { if (un && msg) { un.firstChild.textContent = ''; un.firstChild.append(el('p', 'sc-msg err', msg)); } return; }
    const b = un.firstChild; b.textContent = '';
    b.append(Object.assign(el('h2', null, 'Unattended runs'), { id: 'un-title' }));
    b.append(el('p', 'sc-lead', 'A run that a schedule, another chat or "Continue at reset" starts has nobody at the screen. These settings keep such runs safe.'));
    const mins = el('input'); mins.type = 'number'; mins.min = 1; mins.max = 1440; mins.step = 1; mins.value = v.askTimeoutMin;
    const save = async (patch) => { const r = await M.unattendedSet(patch); if (r && r.error) drawUnattended(v, r.error); else drawUnattended(r, 'Saved.', true); };
    mins.onchange = () => save({ askTimeoutMin: Number(mins.value) });
    b.append(field('Say no to a question after (minutes)', mins, 'A permission or question that nobody answers for this long is answered No, with a note in the chat.'));
    const sw = el('button', 'switch'); sw.type = 'button'; sw.setAttribute('role', 'switch'); sw.setAttribute('aria-checked', String(!!v.continueAtReset)); sw.setAttribute('aria-label', 'Offer Continue at reset by default');
    const flip = () => save({ continueAtReset: sw.getAttribute('aria-checked') !== 'true' }); sw.onclick = flip;
    const cl = el('div', 'sc-check'); cl.append(sw, el('span', null, 'Offer "Continue at reset" by default for chats a usage limit stops from now on (off unless you turn it on; you can still choose it per chat)')); cl.lastChild.onclick = flip;
    b.append(cl);
    b.append(el('h3', 'sc-sub', 'Never allowed in these runs'));
    b.append(el('p', 'sc-lead', 'Claude Code refuses these commands in an unattended run, even on Full access. They match the text of the command, so they catch the usual spellings, not every way to write one. Codex runs on Full access are kept inside their folder instead.'));
    const list = el('div', 'un-rules'); list.setAttribute('role', 'list');
    if (!v.neverAllow.length) list.append(el('p', 'sc-empty', 'The list is empty: nothing is blocked beyond what each chat already asks.'));
    for (const r of v.neverAllow) {
      const it = el('div', 'un-rule'); it.setAttribute('role', 'listitem');
      const t = el('div', 'un-text'); t.append(el('code', null, r.rule), el('span', 'un-why', r.why)); it.append(t);
      it.append(btn('ghost-btn', 'Remove', () => save({ neverAllow: v.neverAllow.filter((x) => x.rule !== r.rule).map((x) => x.rule) }), 'Remove ' + r.rule));
      list.append(it);
    }
    b.append(list);
    const add = el('input'); add.spellcheck = false; add.placeholder = 'Bash(git push *)'; add.setAttribute('aria-label', 'A new rule');
    const addRow = el('div', 'un-add'); addRow.append(add, btn('ghost-btn', 'Add', () => { if (add.value.trim()) save({ neverAllow: [...v.neverAllow.map((x) => x.rule), add.value.trim()] }); }));
    b.append(addRow, el('p', 'sc-hint', 'A rule is a tool name, or Bash with a command pattern in brackets: Bash(rm -rf *). A * matches anything. No commas or quotes.'));
    if (msg) b.append(el('p', 'sc-msg' + (ok ? ' ok' : ' err'), msg));
    const foot = el('div', 'row end sc-foot');
    if (v.custom) foot.append(btn('ghost-btn', 'Back to the defaults', () => save({ neverAllow: null })));
    foot.append(btn('primary', 'Close', closeUnattended)); b.append(foot);
  }

  // ---------- Continue at reset: on the chat's row, and above the message box ----------
  const setCont = async (key, on) => { try { const r = await M.continueAtReset(key, on); if (r && r.error && window.tmUI) window.tmUI.toast(r.error); } catch { /* the list refreshes by itself */ } };
  function contLine(s) { // the words and the one button; null when it is not offered
    const c = s.limited && s.cont; if (!c) return null;
    const label = c.on ? (c.at ? `Continues at ${clock(c.at)}` : 'Continues at the limit reset') : '';
    const b = c.on ? btn('cont-btn', 'Cancel', () => setCont(s.key, false), 'It will not continue by itself') : btn('cont-btn primaryish', 'Continue at reset', () => setCont(s.key, true), 'When the account has its usage limit back, send "continue" (or the message that was stopped) in this chat. It never sends if you wrote here yourself.');
    return { label, b };
  }
  function contRow(s) { // under the chat's row in "Needs you"
    const l = contLine(s); if (!l) return null;
    const r = el('div', 'cont-row'); if (l.label) r.append(el('span', 'cont-at', l.label)); r.append(l.b); return r;
  }
  let bar = null;
  function updateBar() {
    const k = typeof cur !== 'undefined' && cur ? cur.key : null; const s = k && typeof sessions !== 'undefined' ? sessions.find((x) => x.key === k) : null;
    const l = s ? contLine(s) : null;
    if (!l) { if (bar) bar.hidden = true; return; }
    if (!bar) { bar = el('div', 'limitbar'); bar.id = 'limitbar'; bar.setAttribute('role', 'status'); const dock = $('#dock'); dock.insertBefore(bar, dock.firstChild); }
    bar.hidden = false; bar.textContent = ''; bar.append(el('span', 'lb-text', 'Stopped by a usage limit, and no other account has room.' + (l.label ? ' ' + l.label + '.' : '')), l.b);
  }
  M.onSessions(() => setTimeout(updateBar)); if (M.onView) M.onView(() => setTimeout(updateBar)); if (M.onSelect) M.onSelect(() => setTimeout(updateBar));
  if (M.onSchedules) M.onSchedules((d) => { state.items = d.items || []; if (isOpen() && state.view === 'list') draw(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (un && !un.hidden) { e.preventDefault(); e.stopPropagation(); closeUnattended(); } else if (isOpen()) { e.preventDefault(); e.stopPropagation(); if (state.view === 'edit') { state.view = 'list'; draw(); } else close(); }
  }, true);
  window.schedUI = { open, close, openUnattended, contRow, updateBar, isOpen };
  // app.js drew the list before this file loaded: draw it once more, now that the Continue lines can be drawn
  setTimeout(() => { try { if (typeof renderSide === 'function') renderSide(); updateBar(); } catch { /* the first real event draws it */ } }, 0);
})();
