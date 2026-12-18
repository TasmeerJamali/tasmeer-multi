// The window's side of memory and learning (Dec 18, 2026, package I): Settings > Notes, the cards for a note Claude wants to remember
// and for the quiet "Make a skill from this chat?" offer, "Learn from this chat...", Import chat bundle, and Recipes (a list, an
// editor, and the row in the new-chat area). Loaded after app.js; the desktop and the phone use this same code. The hub's side is
// src/memhub.js. Plain words: every state says what it is and what it costs.
(function () {
  const M = window.multi;
  if (!M || !M.notes) return;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (cls, text, fn, title) => { const b = el('button', cls, text); b.type = 'button'; if (title) b.title = title; if (fn) b.onclick = fn; return b; };
  const field = (label, control, hint) => { const f = el('label', 'k-field mm-field'); f.append(el('span', null, label), control); if (hint) f.append(el('span', 'mm-hint', hint)); return f; };
  const n0 = (n) => Number(n).toLocaleString('en-US');
  const ERR = (e) => String((e && e.message) || e || 'Something went wrong.');

  let dlg = null; let st = { view: 'notes' }; let busy = false;
  const MODES = [['ask', 'Ask only'], ['edit', 'Edit'], ['full', 'Full access']];
  const EFFORTS = [['', 'Default'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['xhigh', 'Extra high'], ['max', 'Max']];
  const WHEN = [['none', 'No schedule'], ['daily', 'Every day at a time'], ['weekdays', 'On weekdays at a time'], ['every', 'Every few hours']];

  function make() {
    const root = el('div'); root.id = 'memdlg'; root.hidden = true;
    const box = el('div', 'dialog mm-dialog'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'mm-title'); box.dataset.fit = '';
    root.append(box); document.body.append(root);
    root.addEventListener('mousedown', (e) => { if (e.target === root) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !root.hidden) { e.preventDefault(); e.stopPropagation(); close(); } }, true);
    return root;
  }
  const isOpen = () => !!dlg && !dlg.hidden;
  const box = () => dlg.firstChild;
  function show(view, extra) { if (!dlg) dlg = make(); dlg.hidden = false; st = { view, msg: '', bad: false, ...(extra || {}) }; draw(); }
  function close() { if (dlg) dlg.hidden = true; busy = false; }
  const title = (t) => Object.assign(el('h2', null, t), { id: 'mm-title' });
  const say = (text, bad) => { st.msg = text || ''; st.bad = !!bad; draw(); };

  function draw() {
    if (!isOpen()) return;
    const b = box(); b.textContent = '';
    ({ notes: drawNotes, recipes: drawRecipes, 'recipe-edit': drawRecipeEdit, learn: drawLearn, import: drawImport }[st.view] || drawNotes)(b);
  }
  const msgLine = (b) => { if (st.msg) { const m = el('p', 'mm-msg ' + (st.bad ? 'err' : 'ok'), st.msg); m.setAttribute('role', st.bad ? 'alert' : 'status'); b.append(m); } };

  // ---------- Notes ----------
  async function openNotes() {
    show('notes', { text: '', max: 2000, loading: true });
    try { const r = await M.notes(); st.text = r.text || ''; st.max = r.max || 2000; } catch (e) { st.msg = 'Could not read the notes: ' + ERR(e); st.bad = true; }
    st.loading = false; st.saved = st.text; draw();
  }
  function drawNotes(b) {
    b.append(title('Notes for every chat'));
    b.append(el('p', 'mm-lead', 'Short notes that every Claude and GPT chat is given, in every folder: how you like answers, names, rules that always hold. Claude can suggest a note, but one is added only when you press Keep.'));
    const ta = el('textarea', 'mm-notes'); ta.value = st.text; ta.rows = 9; ta.spellcheck = true; ta.disabled = !!st.loading; ta.placeholder = 'For example: Call me Tas. Answer in plain words. Dates in US format.'; ta.setAttribute('aria-label', 'Notes');
    const count = el('div', 'mm-count'); const save = btn('primary', 'Save', null);
    const sync = () => { st.text = ta.value; const n = ta.value.replace(/\r\n/g, '\n').trim().length; count.textContent = `${n0(n)} of ${n0(st.max)} characters`; count.classList.toggle('over', n > st.max); save.disabled = busy || st.loading || n > st.max || ta.value.trim() === (st.saved || '').trim(); };
    ta.oninput = sync;
    save.onclick = async () => { busy = true; sync(); let r; try { r = await M.notesSet(ta.value); } catch (e) { r = { error: ERR(e) }; } busy = false; if (r.error) { st.msg = r.error; st.bad = true; } else { st.text = r.text; st.saved = r.text; st.msg = 'Saved. Your next message in any chat uses these notes.'; st.bad = false; } draw(); };
    b.append(ta, count); msgLine(b); sync();
    b.append(el('p', 'mm-fine', 'A run that nobody is watching, such as a schedule, can read the notes but cannot add to them.'));
    b.append(el('div', 'row end mm-foot')); b.lastChild.append(btn('ghost-btn', 'Close', close), save);
  }

  // ---------- Import ----------
  const importDlg = () => show('import');
  function drawImport(b) {
    b.append(title('Import chat bundle'));
    b.append(el('p', 'mm-lead', 'Pick a file made with "Export chat bundle...". It becomes a new chat under a new id, in the folder it ran in, and opens. Nothing you have is overwritten.'));
    const file = el('input'); file.type = 'file'; file.accept = '.json,application/json'; file.hidden = true;
    file.onchange = async () => {
      const f = file.files && file.files[0]; if (!f) return;
      if (f.size > 100 * 1024 * 1024) { say('That file is over 100 MB, which is too big for a chat bundle.', true); return; }
      busy = true; say('Reading ' + f.name + '...', false);
      let r; try { r = await M.chatImportBundle(await f.text()); } catch (e) { r = { error: ERR(e) }; }
      busy = false;
      if (r.error) { say(r.error, true); return; }
      say('Imported. The chat is open now.' + (r.listed === false ? ' It shows in the list in a moment.' : '') + (r.folderMissing ? ` The folder it ran in is not on this PC (${r.cwd}), so pick another folder before you send a message.` : ''), false);
    };
    const pick = btn('primary', busy ? 'Working...' : 'Choose a file...', () => file.click()); pick.disabled = busy;
    msgLine(b); b.append(file);
    b.append(el('div', 'row end mm-foot')); b.lastChild.append(btn('ghost-btn', 'Close', close), pick);
  }

  // ---------- Learn from this chat ----------
  async function openLearn(key, opts = {}) {
    show('learn', { key, phase: 'intro', chatTitle: opts.title || '', auto: false });
    try { const s = await M.learnSettings(); st.auto = !!s.auto; } catch { /* the switch stays off */ }
    if (opts.go) run(); else draw();
  }
  async function run() {
    st.phase = 'working'; st.msg = ''; draw();
    let r; try { r = await M.learnRun(st.key); } catch (e) { r = { error: ERR(e) }; }
    if (!isOpen() || st.view !== 'learn') return;
    if (r.error) { st.phase = 'error'; st.msg = r.error; st.bad = true; draw(); return; }
    st.skill = r.skill; st.preview = r.preview; st.chatTitle = r.chat || st.chatTitle; st.phase = 'proposal'; st.msg = ''; draw();
  }
  let pvTimer = null;
  function refreshPreview() { clearTimeout(pvTimer); pvTimer = setTimeout(async () => { try { const r = await M.learnPreview(st.skill); if (!r.error && st.phase === 'proposal') { st.preview = r.preview; drawDiff(); } } catch { /* the old preview stays */ } }, 300); }
  let diffBox = null; let pathLine = null; let saveBtn = null;
  function drawDiff() {
    if (!diffBox) return; const p = st.preview || {}; diffBox.textContent = '';
    pathLine.textContent = 'Saved to ' + (p.path || '');
    saveBtn.textContent = p.exists ? 'Replace skill' : 'Save skill';
    if (p.exists) {
      diffBox.hidden = false;
      diffBox.append(el('p', 'mm-warn', p.same ? 'A skill with this name is saved already, and it is the same.' : 'A skill with this name is saved already. Saving keeps the old one as SKILL.md.bak. What changes:'));
      if (!p.same) { const pre = el('div', 'mm-diff'); pre.setAttribute('role', 'group'); pre.setAttribute('aria-label', 'Changes'); for (const l of (p.diff || []).slice(0, 400)) { const r = el('div', 'mm-dl ' + (l.t === '+' ? 'add' : l.t === '-' ? 'del' : 'same')); r.append(el('span', 'mm-dm', l.t === ' ' ? '' : l.t), el('span', 'mm-dt', l.line || ' ')); pre.append(r); } diffBox.append(pre); }
    } else diffBox.hidden = true;
  }
  function drawLearn(b) {
    b.append(title('Learn from this chat'));
    const name = st.chatTitle ? `"${st.chatTitle}"` : 'this chat';
    if (st.phase === 'intro') {
      b.append(el('p', 'mm-lead', `A helper reads ${name} and suggests ONE reusable skill: a name, a description and the instructions. You edit it and approve it; nothing is saved without you. It is written to your Claude skills folder, which Claude Code reads.`));
      b.append(el('p', 'mm-cost', 'Each suggestion costs one helper run on this chat\'s account.'));
      const sw = el('label', 'mm-check'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!st.auto; cb.onchange = async () => { try { const s = await M.learnAuto(cb.checked); st.auto = !!s.auto; } catch { cb.checked = !cb.checked; } };
      sw.append(cb, el('span', null, 'After a chat with 15 or more steps goes quiet, offer to make a skill from it (it never saves without you).'));
      b.append(sw);
      b.append(el('div', 'row end mm-foot')); b.lastChild.append(btn('ghost-btn', 'Close', close), btn('primary', 'Make a skill', run));
      return;
    }
    if (st.phase === 'working') {
      b.append(el('p', 'mm-lead', `Reading ${name} and writing a skill. This takes about a minute.`));
      const bar = el('div', 'mm-bar'); bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-label', 'Working'); bar.append(el('span')); b.append(bar);
      b.append(el('div', 'row end mm-foot')); b.lastChild.append(btn('ghost-btn', 'Close', close));
      return;
    }
    if (st.phase === 'error') {
      msgLine(b);
      b.append(el('div', 'row end mm-foot')); b.lastChild.append(btn('ghost-btn', 'Close', close), btn('primary', 'Try again (one more helper run)', run));
      return;
    }
    if (st.phase === 'saved') {
      b.append(el('p', 'mm-lead', 'Saved to ' + st.saved.path + '.' + (st.saved.replaced ? ' The old version is kept as SKILL.md.bak.' : '') + ' Claude Code reads it in new chats.'));
      msgLine(b);
      b.append(el('div', 'row end mm-foot')); b.lastChild.append(btn('ghost-btn', 'Close', close), st.undone ? '' : btn('primary', 'Undo', async () => { let r; try { r = await M.learnUndo(st.saved.undoId); } catch (e) { r = { error: ERR(e) }; } if (r.error) { st.msg = r.error; st.bad = true; } else { st.undone = true; st.msg = r.note || 'Undone.'; st.bad = false; } draw(); }));
      return;
    }
    // the proposal: everything is editable
    const s = st.skill;
    b.append(el('p', 'mm-lead', `From ${name}. Change anything you like, then save it or throw it away.`));
    if (s.hidden) b.append(el('p', 'mm-fine', 'Secrets that were in the chat (keys, tokens, passwords) are hidden in this suggestion.'));
    const nm = el('input'); nm.value = s.name; nm.maxLength = 64; nm.spellcheck = false; nm.oninput = () => { s.name = nm.value; refreshPreview(); };
    const ds = el('input'); ds.value = s.description; ds.maxLength = 400; ds.oninput = () => { s.description = ds.value; refreshPreview(); };
    const bd = el('textarea', 'mm-body'); bd.value = s.body; bd.rows = 10; bd.spellcheck = false; bd.oninput = () => { s.body = bd.value; refreshPreview(); }; bd.setAttribute('aria-label', 'Instructions');
    b.append(field('Name', nm, 'Letters, digits and dashes. It is also the folder name.'), field('Description', ds, 'One sentence: what it does and when Claude should use it.'), field('Instructions', bd));
    pathLine = el('div', 'mm-path'); diffBox = el('div', 'mm-diffbox'); diffBox.hidden = true; saveBtn = btn('primary', 'Save skill', async () => {
      if (busy) return; busy = true; saveBtn.disabled = true; let r; try { r = await M.learnSave(s); } catch (e) { r = { error: ERR(e) }; } busy = false;
      if (r.error) { st.msg = r.error; st.bad = true; draw(); return; }
      st.saved = r; st.phase = 'saved'; st.msg = ''; draw();
    });
    b.append(pathLine, diffBox); drawDiff(); msgLine(b);
    b.append(el('div', 'row end mm-foot')); b.lastChild.append(btn('ghost-btn mm-redo', 'Suggest another (one more helper run)', run), btn('ghost-btn', 'Discard', close), saveBtn);
  }

  // ---------- Recipes ----------
  async function openRecipes() {
    show('recipes', { items: [], options: null, loading: true });
    try { const r = await M.recipes(); st.items = r.items || []; st.options = r.options || null; } catch (e) { st.msg = 'Could not read the recipes: ' + ERR(e); st.bad = true; }
    st.loading = false; draw();
  }
  const accName = (o, id) => { const a = o && o.accounts.find((x) => x.id === id); return a ? a.label : ''; };
  const modeName = (m) => (MODES.find((x) => x[0] === m) || [])[1] || m;
  function drawRecipes(b) {
    b.append(title('Recipes'));
    b.append(el('p', 'mm-lead', 'A recipe is a saved way to start a chat: the folder, the account, the model, how hard it thinks, the mode and a first message. Start one from here, or from the new-chat screen.'));
    msgLine(b);
    const list = el('div', 'mm-list'); list.setAttribute('role', 'list');
    if (!st.items.length && !st.loading) list.append(el('p', 'mm-empty', 'No recipes yet. Add one, or open a chat\'s menu and choose "Save as recipe...".'));
    for (const r of st.items) list.append(recipeRow(r));
    b.append(list);
    b.append(el('div', 'row end mm-foot')); b.lastChild.append(btn('ghost-btn', 'Close', close), btn('primary', 'New recipe', () => editRecipe(null)));
  }
  function recipeRow(r) {
    const row = el('div', 'mm-item'); row.setAttribute('role', 'listitem');
    row.append(el('b', 'mm-name', r.name));
    const bits = [r.folder, r.accountText || accName(st.options, r.accountId), r.model, r.effort, modeName(r.mode)].filter(Boolean);
    row.append(el('div', 'mm-meta', bits.join('  |  ')));
    row.append(el('div', 'mm-first', r.text ? r.text : 'No first message: it only sets up the new-chat screen.'));
    if (r.folderMissing) row.append(el('div', 'mm-note bad', 'This folder is not on this PC any more.'));
    if (r.schedule) row.append(el('div', 'mm-note', 'Starts by itself: ' + r.schedule.text + (r.schedule.on ? '' : ' (paused)')));
    else if (r.scheduleGone) row.append(el('div', 'mm-note bad', 'Its schedule was deleted.'));
    const act = el('div', 'mm-act');
    if (st.confirm === r.id) {
      act.append(el('span', 'mm-sure', 'Delete it?'), btn('ghost-btn', 'Keep', () => { st.confirm = null; draw(); }), btn('primary', 'Delete', async () => { let x; try { x = await M.recipeDelete(r.id); } catch (e) { x = { error: ERR(e) }; } st.confirm = null; if (x.items) { st.items = x.items; st.msg = x.scheduleKept ? 'Deleted. Its schedule is still there; delete it under Schedules if you do not want it.' : 'Deleted.'; st.bad = false; refreshWelcome(); } else if (x.error) { st.msg = x.error; st.bad = true; } draw(); }));
    } else act.append(btn('ghost-btn', 'Delete', () => { st.confirm = r.id; draw(); }), btn('ghost-btn', 'Edit', () => editRecipe(r)), btn('primary', 'New chat from it', () => startRecipe(r.id)));
    row.append(act); return row;
  }
  async function startRecipe(id) {
    if (busy) return; busy = true; let r; try { r = await M.recipeStart(id); } catch (e) { r = { error: ERR(e) }; } busy = false;
    if (r.error) { if (isOpen() && st.view === 'recipes') say(r.error, true); else flash(r.error); return; }
    close();
  }
  async function editRecipe(r, pre) {
    if (!st.options) { try { const x = await M.recipes(); st.options = x.options; } catch { st.options = { accounts: [], folders: [] }; } }
    const d = r ? { ...r } : { name: '', folder: (st.options.folders || [])[0] || '', accountId: ((st.options.accounts || [])[0] || {}).id || '', model: '', effort: '', mode: 'edit', text: '', ...(pre || {}) };
    show('recipe-edit', { draft: d, items: st.items || [], options: st.options, editing: r ? r.id : null, hadSchedule: !!(r && r.schedule), when: { kind: r && r.schedule ? 'keep' : 'none', time: '09:00', hours: 6 }, from: st.view === 'recipes' || !pre ? 'list' : 'chat' });
  }
  function drawRecipeEdit(b) {
    const d = st.draft; const o = st.options || { accounts: [], folders: [] }; const w = st.when;
    b.append(title(st.editing ? 'Edit recipe' : 'New recipe'));
    const name = el('input'); name.value = d.name; name.maxLength = 60; name.placeholder = 'For example: Weekly review'; name.oninput = () => { d.name = name.value; };
    const folder = el('input'); folder.value = d.folder; folder.spellcheck = false; folder.placeholder = 'C:\\code\\project'; folder.setAttribute('list', 'mm-folders'); folder.oninput = () => { d.folder = folder.value; };
    const dl = el('datalist'); dl.id = 'mm-folders'; for (const f of o.folders || []) { const op = el('option'); op.value = f; dl.append(op); }
    const acct = el('select'); for (const a of o.accounts || []) { const op = el('option', null, a.label); op.value = a.id; acct.append(op); } acct.value = d.accountId; if (acct.value !== d.accountId && acct.options.length) d.accountId = acct.value; acct.onchange = () => { d.accountId = acct.value; };
    const model = el('input'); model.value = d.model; model.spellcheck = false; model.placeholder = 'Leave empty for the default'; model.oninput = () => { d.model = model.value; };
    const eff = el('select'); for (const [v, l] of EFFORTS) { const op = el('option', null, l); op.value = v; eff.append(op); } eff.value = d.effort || ''; eff.onchange = () => { d.effort = eff.value; };
    const mode = el('select'); for (const [v, l] of MODES) { const op = el('option', null, l); op.value = v; mode.append(op); } mode.value = d.mode; mode.onchange = () => { d.mode = mode.value; };
    const text = el('textarea', 'mm-first-in'); text.value = d.text; text.rows = 4; text.placeholder = 'The first message. Leave it empty to only set up the new-chat screen.'; text.oninput = () => { d.text = text.value; };
    b.append(field('Name', name), field('Folder', folder), dl, field('Account', acct), el('div', 'mm-two'), field('First message', text));
    b.querySelector('.mm-two').append(field('Model', model), field('Effort', eff)); b.append(field('Mode', mode));
    // a schedule: made through the Schedules code, so it shows there too
    const kind = el('select'); const kinds = (st.hadSchedule ? [['keep', 'Keep its schedule']] : []).concat(st.hadSchedule ? [['none', 'No schedule (delete it)']] : [['none', 'No schedule']], WHEN.slice(1));
    for (const [v, l] of kinds) { const op = el('option', null, l); op.value = v; kind.append(op); } kind.value = w.kind;
    const det = el('div', 'mm-detail');
    const drawDet = () => { det.textContent = ''; w.kind = kind.value;
      if (w.kind === 'daily' || w.kind === 'weekdays') { const i = el('input'); i.type = 'time'; i.value = w.time; i.oninput = () => { w.time = i.value; }; det.append(field('Time', i, 'The clock of the PC that runs the app. Each run starts a new chat from this recipe and needs a first message.')); }
      else if (w.kind === 'every') { const i = el('input'); i.type = 'number'; i.min = 1; i.max = 720; i.value = w.hours; i.oninput = () => { w.hours = Number(i.value); }; det.append(field('Every how many hours', i, 'Each run starts a new chat from this recipe and needs a first message.')); }
      else if (w.kind === 'keep') det.append(el('p', 'mm-hint', 'Change or pause it under Schedules.'));
      else if (st.editing === null || !st.hadSchedule) det.append(el('p', 'mm-hint', 'A scheduled run uses the folder, account and first message. It does not carry the model, effort or mode.')); };
    kind.onchange = drawDet; drawDet();
    b.append(field('Schedule (optional)', kind), det); msgLine(b);
    const save = btn('primary', 'Save', async () => {
      if (busy) return; busy = true; save.disabled = true;
      const input = { ...d }; delete input.schedule; delete input.schedulePart;
      if (w.kind === 'none') input.schedule = null; else if (w.kind !== 'keep') input.schedule = { when: w.kind === 'every' ? { kind: 'every', hours: w.hours } : { kind: w.kind, time: w.time } };
      let r; try { r = await M.recipeSave(st.editing, input); } catch (e) { r = { error: ERR(e) }; } busy = false;
      if (r.error) { st.msg = r.error; st.bad = true; draw(); return; }
      refreshWelcome(); if (st.from === 'chat') { close(); return; }
      st.items = r.items; st.options = r.options || st.options; st.view = 'recipes'; st.msg = 'Saved.'; st.bad = false; draw();
    });
    b.append(el('div', 'row end mm-foot')); b.lastChild.append(btn('ghost-btn', 'Cancel', () => { if (st.from === 'chat') close(); else { st.view = 'recipes'; st.msg = ''; draw(); } }), save);
  }
  async function saveAsRecipe(key) { // from a chat's menu or the new-chat screen
    let r; try { r = await M.recipeDefaults(key || 'new'); } catch (e) { r = null; }
    if (!r) return;
    st.options = r.options; st.items = [];
    const { options, items, ...pre } = r; editRecipe(null, pre);
  }

  // ---------- the cards: a note Claude wants to remember, and the quiet skill offer ----------
  let cards = null; let waiting = []; let offers = [];
  function renderCards() {
    if (!cards) { cards = el('div', 'mm-cards'); cards.id = 'mm-cards'; cards.setAttribute('aria-live', 'polite'); document.body.append(cards); }
    cards.textContent = '';
    for (const w of waiting.slice(0, 3)) {
      const c = el('div', 'mm-card'); c.dataset.kind = 'remember';
      c.append(el('div', 'mm-ct', 'Claude wants to remember:'), el('div', 'mm-cq', w.text));
      if (w.title) c.append(el('div', 'mm-cs', 'From the chat "' + w.title + '"'));
      const row = el('div', 'mm-crow');
      row.append(btn('ghost-btn', 'Discard', async () => { try { await M.rememberAnswer(w.id, false); } catch { /* it stays */ } }), btn('primary', 'Keep', async (e) => { e.target.disabled = true; let r; try { r = await M.rememberAnswer(w.id, true); } catch (x) { r = { error: ERR(x) }; } if (r && r.error && !r.ok) { c.querySelector('.mm-cs, .mm-cq').after(Object.assign(el('div', 'mm-ce', r.error), { role: 'alert' })); e.target.disabled = false; } }));
      c.append(row); cards.append(c);
    }
    if (waiting.length > 3) cards.append(el('div', 'mm-more', `${waiting.length - 3} more notes waiting`));
    for (const o of offers.slice(0, 1)) {
      if (o.flash) { const f = el('div', 'mm-card quiet'); f.dataset.kind = 'flash'; f.setAttribute('role', 'alert'); f.append(el('div', 'mm-cq', o.text)); cards.append(f); continue; }
      const c = el('div', 'mm-card quiet'); c.dataset.kind = 'learn';
      c.append(el('div', 'mm-ct', 'Make a skill from this chat?'), el('div', 'mm-cq', '"' + o.title + '" ran ' + o.steps + ' steps. A helper can turn what worked into a skill you approve first. It costs one helper run.'));
      const row = el('div', 'mm-crow');
      row.append(btn('ghost-btn', 'Not now', () => { offers = offers.filter((x) => x !== o); renderCards(); }), btn('primary', 'Make a skill', () => { offers = offers.filter((x) => x !== o); renderCards(); openLearn(o.key, { go: true }); }));
      c.append(row); cards.append(c);
    }
    cards.hidden = !cards.children.length;
  }
  if (M.onRemember) M.onRemember((d) => { waiting = (d && d.items) || []; renderCards(); });
  if (M.onLearnOffer) M.onLearnOffer((o) => { if (o && o.key) { offers = offers.filter((x) => x.key !== o.key).concat(o); renderCards(); } });
  if (M.rememberList) M.rememberList().then((d) => { waiting = (d && d.items) || []; renderCards(); }).catch(() => {});

  // a short line for something that went wrong where no dialog is open
  function flash(text) {
    offers = offers.filter((o) => !o.flash); offers.push({ flash: true, text }); renderCards();
    setTimeout(() => { offers = offers.filter((o) => !o.flash); renderCards(); }, 7000);
  }

  // ---------- the recipes row on the new-chat screen ----------
  let wrow = null; let wItems = []; let wBusy = false;
  async function refreshWelcome() {
    const w = document.getElementById('welcome'); if (!w || !M.recipes) return;
    if (!wrow) { wrow = el('div', 'mm-welcome'); wrow.id = 'mm-welcome'; w.append(wrow); new MutationObserver(() => { if (!w.hidden) refreshWelcome(); }).observe(w, { attributes: true, attributeFilter: ['hidden'] }); }
    if (w.hidden) return;
    try { wItems = (await M.recipes()).items || []; } catch { /* the row keeps what it had */ }
    wrow.textContent = '';
    const top = el('div', 'mm-wtop'); top.append(el('span', 'mm-wlab', 'Recipes'));
    if (wItems.length) top.append(btn('mm-link', 'All recipes...', openRecipes));
    top.append(btn('mm-link', 'Save these settings as a recipe...', () => saveAsRecipe('new')));
    wrow.append(top);
    if (wItems.length) { const l = el('div', 'mm-wlist'); for (const r of wItems.slice(0, 6)) { const bt = btn('mm-chip', r.name, async () => { if (wBusy) return; wBusy = true; let x; try { x = await M.recipeStart(r.id); } catch (e) { x = { error: ERR(e) }; } wBusy = false; if (x.error) flash(x.error); }, r.text ? 'Start a new chat now: ' + r.text.slice(0, 120) : 'Set up the new-chat screen'); l.append(bt); } wrow.append(l); }
  }
  if (document.readyState === 'complete') setTimeout(refreshWelcome, 600); else window.addEventListener('load', () => setTimeout(refreshWelcome, 600));

  window.memUI = { openNotes, openRecipes, openImport: importDlg, openLearn, saveAsRecipe, refreshWelcome, isOpen, close };
})();
