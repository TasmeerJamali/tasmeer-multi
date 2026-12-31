// The who-answers pill of the clean layout (Dec 21, 2026; DESIGN.md "The clean layout", composer): one 28 px pill in the
// message box's bar (the account's seat token, the model, the effort word, a chevron) and ONE popover above the box with
// every choice the old bar had: account (and Auto-switch), model, effort, mode, the browser and read-aloud switches and the
// usage numbers. The idea is T3 Code's one model picker (MIT); the code is our own.
// Every choice drives the REAL control: the selects #acct, #model, #effort and #mode stay in the page (hidden, inside the
// popover's .who-store) and app.js reads them; a pick sets .value and dispatches 'change'. The two switches ARE the buttons
// #chrome and #speaker, shown as switches. The limits (#usage-line) are under the box, not in here (Dec 22, 2026: "its really
// hard to tell which limit we are approaching, weekly or 5h").
// Levels and speeds are whatever the CLI offers (Dec 31, 2026): a Speed row only for a model that has one, with what it costs.
// Pure parts (tested in test/picker.test.cjs and test/speeds.test.cjs): levelText, splitModels, pillText, modeChip, minLeft, tightest, lowChip, limitWords, optionRows, step, pillLabel.
(function (root) {
  const clean = (s) => String(s == null ? '' : s).replace(/\s*\(default\)\s*$/i, '').trim();
  const OLDER = 'Older versions'; // the group app.js puts them in

  // what the pill says: the model and the effort word, never "(default)"
  function pillText({ model, effort, level }) { return { model: clean(model) || 'Model', effort: levelText(level, clean(effort)) }; }
  // Persistent is the level that keeps going: its sign says so at a glance
  function levelText(value, label) { return value === 'persistent' && label ? '\u221e ' + label : label; }
  // more than five models: the first four and the picked one stay, the rest go behind one row, so Effort is on screen (Dec 31, 2026)
  function splitModels(rows) {
    if (rows.length <= 5) return { shown: rows, rest: [] };
    const front = (r, i) => i < 4 || r.on;
    return { shown: rows.filter(front), rest: rows.filter((r, i) => !front(r, i)) };
  }
  // the mode as a small chip, only when it is not the chat's usual Bypass (auto)
  function modeChip(value) {
    if (value === 'edit') return { label: 'Edit files', icon: 'edit' };
    if (value === 'ask') return { label: 'Ask only', icon: 'shield' };
    return null;
  }
  // how much is left of the tightest window; a window whose reset time has passed counts as full again
  function minLeft(usage, now = Date.now()) {
    const ws = ((usage && usage.windows) || []).filter((w) => typeof w.used === 'number');
    if (!ws.length) return null;
    return Math.max(0, Math.min(...ws.map((w) => (w.resetsAt && w.resetsAt <= now ? 100 : 100 - w.used))));
  }
  // the tightest window by name: { name: 'Weekly', left: 25 }
  const leftNow = (w, now) => Math.max(0, w.resetsAt && w.resetsAt <= now ? 100 : 100 - w.used);
  const measured = (usage) => ((usage && usage.windows) || []).filter((w) => typeof w.used === 'number');
  function tightest(usage, now = Date.now()) {
    let best = null;
    for (const w of measured(usage)) { const left = leftNow(w, now); if (!best || left < best.left) best = { name: (w.group ? w.group + ' ' : '') + w.label, left }; }
    return best;
  }
  // the red chip beside the pill: only a limit with 10% or less left, by name (both limits are always in the line under the box)
  function lowChip(limit) {
    if (!limit || limit.left > 10) return null;
    return { text: limit.name + ' ' + limit.left + '% left', level: 'low' };
  }
  // an account's limits in its row: "5h 85%" and "week 22%", each with its own colour; an account with several groups of
  // windows (Gemini) says its tightest one
  function limitWords(usage, now = Date.now()) {
    const ws = measured(usage); if (!ws.length) return [];
    const short = { '5-hour': '5h', Weekly: 'week' };
    const say = (w) => { const left = leftNow(w, now); return { text: (short[w.label] || w.label) + ' ' + left + '%', level: left <= 10 ? 'crit' : left <= 30 ? 'low' : '' }; };
    const two = ['5-hour', 'Weekly'].map((l) => ws.find((w) => w.label === l && !w.group)).filter(Boolean);
    if (two.length) return two.map(say);
    return [say(ws.reduce((a, b) => (leftNow(b, now) < leftNow(a, now) ? b : a)))];
  }
  // the options of a select as rows: { group, value, label, meta, level, swatch, title, disabled, on }
  function optionRows(sel, { merge = false } = {}) {
    const rows = [];
    const add = (o, group) => rows.push({ group, value: o.value, label: o.textContent, short: (o.dataset && o.dataset.short) || o.textContent, meta: (o.dataset && o.dataset.meta) || '', level: (o.dataset && o.dataset.level) || '', swatch: (o.dataset && o.dataset.swatch) || '', title: o.title || '', disabled: !!o.disabled, on: o.value === sel.value, ...(o.dataset && o.dataset.of ? { of: o.dataset.of } : {}) });
    for (const c of Array.from(sel.children || [])) {
      if (c.tagName === 'OPTGROUP') for (const o of Array.from(c.children)) add(o, c.label || '');
      else add(c, '');
    }
    if (!merge) return rows;
    // "Opus 5.5 (default)" (value '') beside "Opus 5.5": one row. It is on for both values, and picking it keeps the default.
    const out = [];
    for (const r of rows) {
      if (r.value === '' && /\(default\)\s*$/i.test(r.label)) {
        const twin = rows.find((x) => x !== r && x.value !== '' && x.label === clean(r.label));
        if (twin) { twin.twin = true; twin.on = twin.on || r.on; twin.meta = twin.meta || 'default'; continue; }
      }
      out.push(r);
    }
    return out;
  }
  // arrow keys through n rows: wraps; Home and End jump; -1 means nothing is focused yet
  function step(i, n, key) {
    if (!n) return -1;
    if (key === 'Home') return 0;
    if (key === 'End') return n - 1;
    if (key === 'ArrowDown') return i < 0 ? 0 : (i + 1) % n;
    if (key === 'ArrowUp') return i < 0 ? n - 1 : (i - 1 + n) % n;
    return i;
  }
  function pillLabel({ account, model, effort, speed }) {
    return 'Who answers: ' + [account, model, effort, speed].filter(Boolean).join(', ') + '. Open the choices.';
  }

  // ---------- the page part ----------
  // ctx: { T (seat token), acctById, iconEl (name, size -> element), onOpen (close other popups) }
  function mount(ctx) {
    const doc = root.document; const $ = (s) => doc.querySelector(s);
    const pill = $('#who-pill'); const pop = $('#who-pop'); const lists = $('#who-lists'); const scrim = $('#who-scrim');
    if (!pill || !pop || !lists) return { refresh() {}, close() {}, open() {}, isOpen: () => false };
    const mk = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const lab = (id) => { const l = $(id).closest('label'); return !l || l.hidden; };
    const isDot = () => $('#composer').classList.contains('dot-chat');
    const isOpen = () => !pop.hidden;
    let olderOpen = false; let moreOpen = false; // the older models and the rest of the current ones, shown or not: kept while the app is open

    function head(box, text) { const h = mk('div', 'who-h', text); box.append(h); }
    function row(rowData, sel, box, kind) {
      const b = mk('button', 'who-item' + (rowData.on ? ' on' : '')); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(rowData.on));
      b.disabled = rowData.disabled || sel.disabled; if (rowData.title) b.title = rowData.title;
      b.dataset.value = rowData.value;
      if (kind === 'acct') { const a = ctx.acctById(rowData.value); const slot = mk('span', 'who-tok'); if (a) slot.append(ctx.T.make(a, 16)); b.append(slot); }
      if (kind === 'mode') { const m = rowData.value === 'edit' ? 'edit' : rowData.value === 'ask' ? 'shield' : 'spark'; const slot = mk('span', 'who-ico'); slot.append(ctx.iconEl(m, 14)); b.append(slot); }
      const t = mk('span', 'who-name', kind === 'effort' ? levelText(rowData.of || rowData.value, rowData.short) : kind === 'mode' || kind === 'speed' ? rowData.short : clean(rowData.label)); t.title = rowData.label; b.append(t);
      const own = kind === 'acct' ? ctx.acctById(rowData.value) : null; const limits = own && own.signedIn !== false ? limitWords(own.usage) : [];
      if (limits.length) { const m = mk('span', 'who-meta who-limits'); for (const l of limits) m.append(mk('span', l.level || null, l.text)); b.append(m); } // which limit, not just "22% left" (Dec 22, 2026)
      else if (rowData.meta && kind !== 'effort' && kind !== 'speed') b.append(mk('span', 'who-meta' + (rowData.level ? ' ' + rowData.level : ''), rowData.meta));
      b.addEventListener('click', () => pick(sel, rowData.twin ? '' : rowData.value));
      box.append(b); return b;
    }
    function pick(sel, value) {
      if (sel.value !== value) { sel.value = value; sel.dispatchEvent(new Event('change', { bubbles: true })); }
      close(); refresh();
    }
    function section(name, id) { const s = mk('div', 'who-sec'); s.dataset.sec = name; s.setAttribute('role', 'radiogroup'); s.setAttribute('aria-label', name); lists.append(s); head(s, name); return s; }

    function render() {
      lists.textContent = '';
      if (isDot()) return; // a Dot answers as itself: only the read-aloud switch is left in the popover
      // Account: every account with its seat token, its name and what is left; Auto-switch stays under the list
      const acct = $('#acct'); const as = section('Account');
      let g = null;
      const rows = optionRows(acct);
      for (const r of rows) {
        if (r.group !== g) { g = r.group; if (g) as.append(mk('div', 'who-grp', g)); }
        row(r, acct, as, 'acct');
      }
      if (typeof acct.ddFooter === 'function') {
        const f = acct.ddFooter({ close, place() {} });
        if (f) { f.classList.add('dd-foot', 'who-foot'); lists.append(f); }
      }
      const model = $('#model'); const ms = section('Model');
      const mrows = optionRows(model, { merge: true }); const older = mrows.filter((r) => r.group === OLDER);
      const fold = (name, rows, open, keep) => { // some models behind one row
        const box = mk('div', 'who-older'); const t = mk('button', 'who-item who-more'); t.type = 'button';
        const show = (want) => { keep(want); box.hidden = !want; t.setAttribute('aria-expanded', String(want)); };
        t.append(mk('span', 'who-name', name), mk('span', 'who-meta', String(rows.length))); t.addEventListener('click', () => show(box.hidden));
        for (const r of rows) row(r, model, box, 'model');
        ms.append(t, box); show(open || rows.some((r) => r.on));
      };
      const { shown, rest } = splitModels(mrows.filter((r) => r.group !== OLDER));
      for (const r of shown) row(r, model, ms, 'model');
      if (rest.length) fold('More models', rest, moreOpen, (v) => { moreOpen = v; });
      // the older versions sit behind one row (Dec 22, 2026: the list is Claude Code's own now, about 15 long)
      if (older.length) fold(OLDER, older, olderOpen, (v) => { olderOpen = v; });
      if (model.disabled) { const n = $('#model').closest('label'); if (n && n.title) ms.append(mk('div', 'who-note', n.title)); }
      const who = ctx.acctById(acct.value); if (who && who.models && who.models.note) ms.append(mk('div', 'who-note', who.models.note)); // a newer CLI is out (src/models.js)
      if (!lab('#effort')) {
        const eff = $('#effort'); const es = section('Effort'); es.classList.add('who-seg');
        const erows = optionRows(eff, { merge: true }); for (const r of erows) row(r, eff, es, 'effort');
        const picked = erows.find((r) => r.on); // a level that is not the default can be made the default for every chat that has not picked its own (Dec 22, 2026)
        if (picked && !picked.twin && picked.value && ctx.setDefaultEffort) {
          const name = clean(picked.label); const b = mk('button', 'who-default', 'Make ' + name + ' the default'); b.type = 'button';
          b.title = 'New chats, and chats where you picked no effort, then run on ' + name; b.addEventListener('click', () => { ctx.setDefaultEffort(picked.value); close(true); });
          es.querySelector('.who-h').append(b);
        }
        if (picked && picked.title) es.append(mk('div', 'who-note who-level', picked.title)); // the CLI's own line about this level (Dec 31, 2026)
      }
      if (!lab('#speed')) {
        const sp = $('#speed'); const ss = section('Speed'); ss.classList.add('who-seg');
        const srows = optionRows(sp); for (const r of srows) row(r, sp, ss, 'speed');
        for (const r of srows) if (r.value && r.title) ss.append(mk('div', 'who-note who-cost', r.label + ': ' + r.title)); // what it costs, before it is picked
      }
      if (!lab('#mode')) {
        const md = $('#mode'); const ss = section('Mode'); ss.classList.add('who-seg');
        for (const r of optionRows(md)) row(r, md, ss, 'mode');
      }
    }

    function setSwitchRows() { // the words of the two switch rows follow what the buttons say
      const c = $('#chrome'); const cl = $('#who-lab-chrome');
      if (c && cl) cl.textContent = /^Claude in Chrome/i.test(c.getAttribute('aria-label') || '') ? 'Claude in Chrome' : 'Browser in this chat';
    }

    function refresh() {
      const dot = isDot();
      const a = ctx.acctById($('#acct').value);
      const msel = $('#model'); const esel = $('#effort');
      const mo = msel.options[msel.selectedIndex]; const eo = esel.options[esel.selectedIndex];
      const txt = pillText({ model: mo ? (mo.dataset.short || mo.textContent) : '', effort: lab('#effort') || !eo ? '' : (eo.dataset.short || eo.textContent), level: eo ? (eo.dataset.of || eo.value) : '' });
      const ssel = $('#speed'); const fast = !dot && !lab('#speed') && ssel.value ? ssel.options[ssel.selectedIndex].textContent : ''; // a speed is on: the bolt (Dec 31, 2026)
      const bolt = $('#who-bolt'); bolt.hidden = !fast; bolt.title = fast ? fast + ' is on' : ''; if (fast && !bolt.firstChild) bolt.append(ctx.iconEl('bolt', 13));
      $('#who-model').textContent = txt.model; const we = $('#who-eff'); we.textContent = txt.effort; we.hidden = !txt.effort;
      pill.setAttribute('aria-label', pillLabel({ account: a ? a.label : '', model: txt.model, effort: txt.effort, speed: fast }));
      pill.title = 'Who answers: account, model, effort and mode for this chat';
      pill.setAttribute('aria-expanded', String(isOpen()));
      const mc = modeChip(lab('#mode') || dot ? 'full' : $('#mode').value); const mb = $('#mode-chip');
      mb.hidden = !mc; if (mc) { mb.textContent = ''; mb.append(ctx.iconEl(mc.icon, 14), mk('span', null, mc.label)); mb.title = mc.label === 'Ask only' ? 'Ask only: it may not change anything. Click to change.' : 'Edit files: it may edit files but not run other things on its own. Click to change.'; }
      const lc = dot ? null : lowChip(a && a.signedIn !== false ? tightest(a.usage) : null); const lb = $('#low-chip');
      lb.hidden = !lc; if (lc) { lb.textContent = lc.text; lb.className = 'low-chip ' + lc.level; lb.title = (a ? a.label : 'This account') + ' is nearly out: ' + lc.text + '. Click to pick another account.'; }
      setSwitchRows();
      if (isOpen()) { // the numbers moved while it is open: draw it again and keep the scroll and the focused row
        const keep = pop.scrollTop; const act = doc.activeElement;
        const was = act && act.closest && act.closest('#who-lists') && act.classList.contains('who-item') ? [act.closest('.who-sec').dataset.sec, act.dataset.value] : null;
        render(); pop.scrollTop = keep;
        if (was) { const sec = [...lists.querySelectorAll('.who-sec')].find((x) => x.dataset.sec === was[0]); const again = sec && [...sec.querySelectorAll('.who-item')].find((x) => x.dataset.value === was[1]); if (again) again.focus({ preventScroll: true }); }
      }
    }

    function open() {
      if (isOpen()) return;
      if (ctx.onOpen) ctx.onOpen();
      render(); setSwitchRows();
      pop.hidden = false; if (scrim) scrim.hidden = false;
      pill.setAttribute('aria-expanded', 'true'); pill.classList.add('open');
      const first = pop.querySelector('.who-item.on') || pop.querySelector('.who-item:not(:disabled)') || [...pop.querySelectorAll('button:not(:disabled)')].find((b) => b.getClientRects().length);
      if (first) { first.focus({ preventScroll: true }); first.scrollIntoView({ block: 'nearest' }); }
      setTimeout(() => doc.addEventListener('mousedown', outside, true), 0);
    }
    function close(back) {
      if (!isOpen()) return;
      pop.hidden = true; if (scrim) scrim.hidden = true;
      pill.setAttribute('aria-expanded', 'false'); pill.classList.remove('open');
      doc.removeEventListener('mousedown', outside, true);
      if (back === true) pill.focus();
    }
    function outside(e) { if (isOpen() && !pop.contains(e.target) && !e.target.closest('#who-pill, #mode-chip, #low-chip')) close(); }
    const toggle = () => (isOpen() ? close(true) : open());
    pill.addEventListener('click', toggle);
    $('#mode-chip').addEventListener('click', toggle);
    $('#low-chip').addEventListener('click', toggle);
    if (scrim) scrim.addEventListener('click', () => close());
    pop.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); return; }
      if (e.target && e.target.tagName === 'INPUT') return; // the Auto-switch sliders keep their arrow keys
      const keys = e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End' || ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && e.target.closest && e.target.closest('.who-seg'));
      if (!keys) return;
      const items = [...pop.querySelectorAll('button:not(:disabled)')].filter((b) => b.getClientRects().length);
      const i = items.indexOf(doc.activeElement);
      const k = e.key === 'ArrowLeft' ? 'ArrowUp' : e.key === 'ArrowRight' ? 'ArrowDown' : e.key;
      const n = step(i, items.length, k); if (n >= 0 && items[n]) { e.preventDefault(); items[n].focus(); }
    });
    // a click on a switch row's words works the switch too
    for (const r of pop.querySelectorAll('.who-sw')) r.addEventListener('click', (e) => { const b = r.querySelector('button'); if (b && e.target !== b && !b.contains(e.target)) b.click(); });
    // the pill is a button: Enter and Space open it; ArrowDown too, as a menu button does
    pill.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(); } });
    return { refresh, close, open, isOpen };
  }

  const api = { levelText, splitModels, pillText, modeChip, minLeft, tightest, lowChip, limitWords, optionRows, step, pillLabel, mount, OLDER };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TMPicker = api;
})(typeof window !== 'undefined' ? window : globalThis);
