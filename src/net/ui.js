// The phone's own screens (Dec 3, 2026): what the desktop draws natively (menus, dialogs) and what only the
// server needs (pairing, sign-in, folders, the link's state), in the app's own look (DESIGN.md, "The phone").
// window.tmUI adds nothing to the page until it is called; the desktop app never calls it.
// Each sheet or dialog takes one step of the browser's history, so Android's back button and the iPhone's
// swipe close it first; with nothing open, back sends a 'tm-back' event (app.js: chat screen -> list).
(function () {
  const doc = document;
  const M = () => window.multi || {};
  const el = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const ic = (name, size) => (window.iconEl ? window.iconEl(name, size || 16) : el('span'));
  const btn = (cls, text, onClick, type = 'button') => { const b = el('button', cls, text); b.type = type; if (onClick) b.onclick = onClick; return b; };
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- layers and back ----------
  const layers = []; // open sheets and dialogs, newest last
  let skipPops = 0;  // history.back() calls of our own, whose popstate must be ignored
  window.addEventListener('popstate', () => {
    if (skipPops) { skipPops -= 1; return; }
    const top = layers[layers.length - 1];
    if (top) top.close(undefined, true);
    else window.dispatchEvent(new Event('tm-back'));
  });
  // host: a question the server asked (a menu, a dialog, the folder picker); a dropped link or another device
  // taking over closes those only (the server already took them as Cancel)
  function openLayer(root, onClose, { history: takesStep = true, host = false } = {}) {
    const layer = { root, done: false, host };
    if (takesStep) history.pushState({ tmLayer: true }, '');
    layer.close = (value, fromBack) => {
      if (layer.done) return; layer.done = true;
      const i = layers.indexOf(layer); if (i >= 0) layers.splice(i, 1);
      if (takesStep && !fromBack) { skipPops += 1; history.back(); }
      root.classList.add('leaving');
      setTimeout(() => root.remove(), reduced() ? 0 : 200);
      onClose(value);
    };
    layers.push(layer);
    doc.body.append(root);
    return layer;
  }
  function closeAll({ hostOnly = false } = {}) { for (const l of layers.slice().reverse()) if (!hostOnly || l.host) l.close(undefined); }

  // a sheet: rises from the bottom on a phone, a small floating panel on a wide screen
  function sheetLayer(onClose, { label = '', host = false } = {}) {
    const root = el('div', 'tm-layer');
    const scrim = el('div', 'tm-scrim');
    const box = el('div', 'tm-sheet'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); if (label) box.setAttribute('aria-label', label);
    root.append(scrim, box);
    const layer = openLayer(root, onClose, { host });
    scrim.onclick = () => layer.close(undefined);
    root.addEventListener('keydown', (e) => { if (e.key === 'Escape') layer.close(undefined); });
    return { layer, box };
  }
  const head = (title, { back, onBack } = {}) => {
    const h = el('div', 'tm-head');
    if (back) { const b = btn('icon-btn tm-back', null, onBack); b.setAttribute('aria-label', 'Back'); b.append(ic('chevronLeft', 20)); h.append(b); }
    h.append(el('h2', 'tm-title', title || ''));
    return h;
  };

  // ---------- a menu (the desktop's native menu) ----------
  // items: { id, label, type: 'separator'|'radio'|'checkbox', checked, enabled, copy, sub }; resolves the tapped id
  function sheet(items, { title, host = false } = {}) {
    return new Promise((resolve) => {
      const { layer, box } = sheetLayer((v) => resolve(v === undefined ? null : v), { label: title || 'Menu', host });
      const show = (list, heading, back) => {
        box.replaceChildren(el('div', 'tm-grip'));
        if (heading) box.append(head(heading, { back, onBack: () => show(items, title, false) }));
        const body = el('div', 'tm-body'); body.setAttribute('role', 'menu');
        const gutter = (list || []).some((x) => x.icon); // the same look as the desktop's own menu (Dec 20, 2026): an icon, a quieter line, red for what destroys
        for (const it of list || []) {
          if (it.type === 'separator') { body.append(el('div', 'tm-sep')); continue; }
          if (it.head) { body.append(el('div', 'tm-headrow', it.label || '')); continue; } // whose menu it is: an account, "3 chats"
          const ticks = it.type === 'radio' || it.type === 'checkbox'; // a checkbox (Dec 6, 2026): the auto-switch in an account's menu
          const b = btn('tm-item' + (ticks && it.checked ? ' on' : '') + (it.danger ? ' danger' : ''), null);
          b.setAttribute('role', it.type === 'radio' ? 'menuitemradio' : it.type === 'checkbox' ? 'menuitemcheckbox' : 'menuitem');
          if (ticks) b.setAttribute('aria-checked', String(!!it.checked));
          if (gutter) { const g = el('span', 'tm-ic'); if (it.icon) g.append(ic(it.icon, 18)); b.append(g); }
          if (it.note) { const t = el('span', 'tm-label'); t.append(el('span', null, it.label || ''), el('span', 'tm-note', it.note)); b.append(t); }
          else b.append(el('span', 'tm-label', it.label || ''));
          if (ticks && it.checked) b.append(ic('check', 18));
          else if (it.sub) b.append(ic('chevronRight', 18));
          if (it.enabled === false) b.disabled = true;
          b.onclick = () => {
            if (it.sub) { show(it.sub, it.label, true); return; }
            if (it.copy !== undefined) { // copies inside the tap: a phone only lets a tap write the clipboard
              try { navigator.clipboard.writeText(String(it.copy)).then(() => toast('Copied'), () => toast('Could not copy')); } catch { toast('Could not copy'); }
              layer.close(null); return;
            }
            layer.close(it.id);
          };
          body.append(b);
        }
        box.append(body);
        const first = body.querySelector('button:not([disabled])'); if (first && matchMedia('(hover: hover)').matches) first.focus();
      };
      show(items, title, false);
    });
  }

  // ---------- a question (the desktop's message box) ----------
  function dialog({ type = 'info', message = '', detail = '', buttons = ['OK'], defaultId, cancelId } = {}, { host = false } = {}) {
    return new Promise((resolve) => {
      const cancel = cancelId != null ? cancelId : 0;
      const root = el('div', 'tm-layer tm-center');
      const scrim = el('div', 'tm-scrim');
      const card = el('div', 'tm-dialog' + (type === 'error' ? ' error' : '')); card.setAttribute('role', 'alertdialog'); card.setAttribute('aria-modal', 'true');
      card.append(el('h2', 'tm-title', message));
      if (detail) card.append(el('p', 'tm-detail', detail));
      const row = el('div', 'tm-actions' + (buttons.length > 2 ? ' stack' : ''));
      const layer = openLayer(root, (v) => resolve(v === undefined ? cancel : v), { host });
      buttons.forEach((label, i) => {
        const danger = /^(Delete|Remove|Delete permanently)/i.test(label) && i !== cancel;
        const primary = i === (defaultId != null ? defaultId : buttons.length - 1) && i !== cancel;
        const b = btn('tm-act' + (danger ? ' danger' : primary ? ' primary' : ''), label, () => layer.close(i));
        row.append(b);
      });
      card.append(row);
      root.append(scrim, card);
      scrim.onclick = () => layer.close(cancel);
      root.addEventListener('keydown', (e) => { if (e.key === 'Escape') layer.close(cancel); });
    });
  }

  // ---------- a sheet around one of the app's own panels (the accounts list) ----------
  function panel(node, { title } = {}) {
    return new Promise((resolve) => {
      const home = node.parentNode; const mark = doc.createComment('tm-panel');
      if (home) home.insertBefore(mark, node);
      const { box } = sheetLayer(() => { if (mark.parentNode) mark.parentNode.replaceChild(node, mark); resolve(); }, { label: title });
      box.classList.add('tm-panel');
      box.append(el('div', 'tm-grip'));
      if (title) box.append(head(title));
      const body = el('div', 'tm-body'); body.append(node); box.append(body);
    });
  }

  // ---------- pairing: the whole app until this device has a key ----------
  let pair = null;
  function pairScreen({ code = '' } = {}) {
    return new Promise((resolve) => {
      if (!pair) {
        const root = el('div', 'tm-layer tm-pair');
        const card = el('form', 'tm-pair-card'); card.autocomplete = 'off';
        const mark = el('span', 'brand-mark tm-pair-mark');
        try { if (window.SeatToken && window.SeatToken.brand) mark.innerHTML = window.SeatToken.brand(40); } catch { /* the brand mark is decoration */ }
        const codeIn = el('input', 'tm-code'); codeIn.name = 'code'; codeIn.inputMode = 'text'; codeIn.maxLength = 9; codeIn.placeholder = 'XXXX-XXXX'; codeIn.setAttribute('autocapitalize', 'characters'); codeIn.spellcheck = false;
        const nameIn = el('input', 'tm-field'); nameIn.name = 'name'; nameIn.maxLength = 40; nameIn.value = defaultName();
        const err = el('p', 'tm-error'); err.hidden = true; err.setAttribute('role', 'alert');
        const go = btn('tm-act primary wide', 'Pair this device', null, 'submit');
        const l1 = el('label', 'tm-flabel', 'Pairing code'); const l2 = el('label', 'tm-flabel', 'Name for this device');
        card.append(mark, el('h1', 'tm-pair-title', 'Pair this device'),
          el('p', 'tm-detail', 'On the server, run tasmeer-multi-server pair and type the code it shows. It works once and for 10 minutes.'),
          l1, codeIn, l2, nameIn, err, go);
        codeIn.oninput = () => { const raw = codeIn.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); codeIn.value = raw.length > 4 ? raw.slice(0, 4) + '-' + raw.slice(4) : raw; err.hidden = true; };
        root.append(card); doc.body.append(root);
        pair = { root, card, codeIn, nameIn, err, go, waiting: null };
        card.onsubmit = (e) => {
          e.preventDefault();
          const c = pair.codeIn.value.replace(/[^A-Z0-9]/g, '');
          if (c.length !== 8) { pairError('The code has 8 letters and digits.'); return; }
          pair.go.disabled = true; pair.go.textContent = 'Pairing...';
          const w = pair.waiting; pair.waiting = null; if (w) w({ code: c, name: pair.nameIn.value.trim() || defaultName() });
        };
      }
      if (code) { pair.codeIn.value = code; pair.codeIn.oninput(); }
      pair.go.disabled = false; pair.go.textContent = 'Pair this device';
      pair.waiting = resolve;
      setTimeout(() => (pair.codeIn.value ? pair.nameIn : pair.codeIn).focus(), 50);
    });
  }
  // The check code (Dec 18, 2026): after the code is accepted, six digits to compare with the server's terminal before the phone
  // is trusted. It stays until the person confirms there (the page keeps asking), or the person cancels here.
  let check = null;
  function pairCheck(digits, { onCancel } = {}) {
    if (check) { check.digits.textContent = digits; return; }
    const root = el('div', 'tm-layer tm-pair'); const card = el('div', 'tm-pair-card'); card.setAttribute('role', 'alertdialog'); card.setAttribute('aria-live', 'polite');
    const d = el('div', 'tm-check', digits); d.setAttribute('aria-label', 'Check code ' + digits.replace(' ', ' '));
    const cancel = btn('tm-act quiet wide', 'Cancel', () => { pairCheckClose(); if (onCancel) onCancel(); });
    card.append(el('h1', 'tm-pair-title', 'Check the code'),
      el('p', 'tm-detail', 'The server shows the same six digits where you ran tasmeer-multi-server pair. If they match, answer y there. If they do not, answer n: someone else may be pairing.'),
      d, el('p', 'tm-detail', 'Waiting for you to confirm on the server. This phone is not trusted until you do.'), cancel);
    root.append(card); doc.body.append(root); check = { root, digits: d };
  }
  function pairCheckClose() { if (!check) return; const r = check.root; check = null; r.classList.add('leaving'); setTimeout(() => r.remove(), reduced() ? 0 : 200); }
  function pairError(text) { if (!pair) return; pair.err.textContent = text; pair.err.hidden = false; pair.go.disabled = false; pair.go.textContent = 'Pair this device'; }
  function pairClose() { if (!pair) return; const r = pair.root; pair = null; r.classList.add('leaving'); setTimeout(() => r.remove(), reduced() ? 0 : 200); }
  function defaultName() {
    const ua = navigator.userAgent || '';
    if (/iPhone/.test(ua)) return 'iPhone'; if (/iPad/.test(ua)) return 'iPad';
    if (/Android/.test(ua)) return (ua.match(/Android [^;]*;\s*([^;)]+?)(?: Build|\))/) || [])[1] || 'Android phone';
    return 'Browser';
  }

  // ---------- signing an account in: the link and code from the server's own CLI ----------
  let si = null; // { flow, layer, box }
  function signin(s) {
    // told again because this device came back (s.replay): an ending shows only on a sheet still open for it, and
    // the step already on screen is not drawn again (a code half typed into it stays)
    const open = si && si.flow === s.flow && !si.layer.done;
    const sig = JSON.stringify([s.step, s.url, s.code, s.paste, s.message]);
    if (s.replay && (s.step === 'done' || s.step === 'error') && !open) return;
    if (s.replay && open && si.sig === sig) return;
    if (s.replay && !open && si && !si.layer.done) return; // another sign-in's sheet is open: replacing it would cancel it
    if (!open) {
      if (si && !si.layer.done) si.layer.close(undefined);
      // closed by the person (Cancel, back, a tap outside): the server stops that sign-in; a dropped link leaves it open
      const { layer, box } = sheetLayer(() => { if (si && si.layer === layer) { if (!si.finished && M().signinCancel) Promise.resolve(M().signinCancel(s.flow)).catch(() => {}); si = null; } }, { label: 'Sign in' });
      si = { flow: s.flow, layer, box, finished: false };
    }
    si.sig = sig;
    const { box } = si;
    box.replaceChildren(el('div', 'tm-grip'), head('Sign in'));
    const body = el('div', 'tm-body tm-steps');
    if (s.label) body.append(el('p', 'tm-who', s.label));
    if (s.step === 'done') {
      si.finished = true;
      const ok = el('p', 'tm-ok'); ok.append(ic('check', 18), el('span', null, s.message || 'Signed in.')); body.append(ok);
      const l = si.layer; setTimeout(() => l.close(undefined), 1400);
    } else if (s.step === 'error') {
      si.finished = true;
      body.append(el('p', 'tm-error', s.message || 'The sign-in stopped.'), btn('tm-act wide', 'Close', () => si && si.layer.close(undefined)));
    } else {
      if (s.url) {
        const a = el('a', 'tm-act primary wide', 'Open the sign-in page'); a.href = s.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
        body.append(el('p', 'tm-detail', '1. Sign in there with the account you want here.'), a);
      }
      if (s.code) {
        const c = el('div', 'tm-bigcode'); c.append(el('code', null, s.code));
        const cp = btn('ghost-btn', 'Copy', () => { try { navigator.clipboard.writeText(s.code).then(() => toast('Copied')); } catch { /* the code stays on screen */ } });
        c.append(cp);
        body.append(el('p', 'tm-detail', '2. Enter this code on that page:'), c);
      }
      if (s.paste || s.step === 'paste') {
        const f = el('form', 'tm-paste'); const inp = el('input', 'tm-field'); inp.placeholder = 'Paste the code it shows you'; inp.spellcheck = false; inp.autocomplete = 'off'; inp.setAttribute('autocapitalize', 'off');
        const go = btn('tm-act primary', 'Send', null, 'submit');
        f.append(inp, go);
        f.onsubmit = (e) => {
          e.preventDefault(); const v = inp.value.trim(); if (!v || !M().signinCode) return; go.disabled = true;
          Promise.resolve(M().signinCode(s.flow, v)).catch(() => { go.disabled = false; toast('Not connected. Send the code again in a moment.'); });
        };
        body.append(el('p', 'tm-detail', '2. It shows a code when you are done. Paste it here:'), f);
      }
      if (s.step === 'wait' || (!s.paste && s.code)) body.append(el('p', 'tm-wait', 'Waiting for the sign-in to finish...'));
      if (s.message) body.append(el('p', 'tm-error', s.message));
      body.append(btn('tm-act wide subtle', 'Cancel', () => si && si.layer.close(undefined)));
    }
    box.append(body);
  }

  // ---------- folders on the server: where a new chat runs ----------
  let fold = null; // the open folders sheet
  function folders(data, { host = false } = {}) {
    return new Promise((resolve) => {
      const { layer, box } = sheetLayer((v) => { fold = null; resolve(v === undefined ? null : v); }, { label: 'Folders', host });
      fold = { layer, box, log: null };
      const draw = (d) => {
        box.replaceChildren(el('div', 'tm-grip'), head('Folder for this chat'));
        const body = el('div', 'tm-body');
        const row = (f) => {
          const b = btn('tm-item tm-folder', null, () => layer.close(f.path));
          b.append(ic('folder', 18));
          const t = el('span', 'tm-label'); t.append(el('span', 'tm-name', f.name || f.path));
          const meta = f.repo ? [f.repo.remote, f.repo.branch].filter(Boolean).join('  ') : f.path;
          if (meta) t.append(el('span', 'tm-meta', meta));
          b.append(t);
          return b;
        };
        if (d.recent && d.recent.length) { body.append(el('div', 'tm-group', 'Recent')); for (const p of d.recent) body.append(row({ name: p.split(/[\\/]/).filter(Boolean).pop() || p, path: p })); }
        body.append(el('div', 'tm-group', d.base ? 'In ' + d.base : 'Folders'));
        if (!(d.items || []).length) body.append(el('p', 'tm-detail', 'No folders yet. Clone a repo or make a new folder below.'));
        for (const f of d.items || []) body.append(row(f));
        // new folder, clone
        const mk = el('form', 'tm-paste'); const name = el('input', 'tm-field'); name.placeholder = 'New folder name'; name.spellcheck = false; name.setAttribute('autocapitalize', 'off');
        mk.append(name, btn('tm-act', 'Create', null, 'submit'));
        mk.onsubmit = async (e) => { e.preventDefault(); const n = name.value.trim(); if (!n || !M().folderCreate) return; try { const p = await M().folderCreate(n); if (p && p.error) toast(p.error); else layer.close(p); } catch (err) { toast(String(err && err.message || err)); } };
        const cl = el('form', 'tm-paste'); const url = el('input', 'tm-field'); url.placeholder = 'owner/repo or https://... to clone'; url.spellcheck = false; url.setAttribute('autocapitalize', 'off'); url.inputMode = 'url';
        cl.append(url, btn('tm-act', 'Clone', null, 'submit'));
        const log = el('pre', 'tm-log'); log.hidden = true; fold.log = log;
        cl.onsubmit = async (e) => {
          e.preventDefault(); const u = url.value.trim(); if (!u || !M().folderClone) return;
          log.hidden = false; log.textContent = '';
          try { const p = await M().folderClone(u); if (p && p.error) { log.textContent += '\n' + p.error; } else if (p) layer.close(p); } catch (err) { log.textContent += '\n' + String(err && err.message || err); }
        };
        body.append(el('div', 'tm-group', 'Add'), mk, cl, log);
        if (d.gh) body.append(ghRow(d.gh));
        box.append(body);
      };
      fold.draw = draw;
      draw(data || {});
    });
  }
  function folderProgress(line) { if (fold && fold.log) { fold.log.hidden = false; fold.log.textContent = (fold.log.textContent + '\n' + line).trim().split('\n').slice(-6).join('\n'); } }
  function ghRow(gh) {
    const r = el('div', 'tm-gh');
    r.append(el('span', 'tm-label', gh.signedIn ? 'GitHub: signed in as ' + (gh.user || 'you') : gh.installed === false ? 'GitHub CLI is not installed on the server' : 'GitHub: not signed in'));
    if (!gh.signedIn && gh.installed !== false) r.append(btn('tm-act', 'Sign in', () => { if (M().ghSignIn) M().ghSignIn(); }));
    return r;
  }

  // ---------- settings: the server, this link, devices ----------
  function settings(d) {
    const { layer, box } = sheetLayer(() => {}, { label: 'Settings' });
    box.append(el('div', 'tm-grip'), head('Settings'));
    const body = el('div', 'tm-body');
    if (d.onPalette) body.append(btn('tm-act wide', 'Search and actions...', d.onPalette)); // the command palette, from the phone's menu (Dec 18, 2026)
    const kv = (k, v) => { const r = el('div', 'tm-kv'); r.append(el('span', 'tm-k', k), el('span', 'tm-v', v)); return r; };
    body.append(kv('Server', d.server || location.host), kv('Link', d.rttMs != null ? Math.round(d.rttMs) + ' ms' : 'checking'), kv('Version', d.build || ''));
    const seg = el('div', 'tm-seg'); seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', 'Theme');
    for (const [v, label] of [['dark', 'Dark'], ['light', 'Light'], ['system', 'Like the phone']]) {
      const b = btn('tm-segb' + ((d.theme || 'dark') === v ? ' on' : ''), label, () => { if (M().organise) M().organise({ kind: 'theme', theme: v }); for (const x of seg.children) x.classList.toggle('on', x === b); });
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String((d.theme || 'dark') === v)); seg.append(b);
    }
    body.append(el('div', 'tm-group', 'Theme'), seg);
    if (d.folderNames) { // the project name on each chat card (round 2, Dec 21, 2026): the phone's settings are this sheet, not the desktop's menu
      body.append(el('div', 'tm-group', 'Chat list'));
      const segF = el('div', 'tm-seg'); segF.setAttribute('role', 'radiogroup'); segF.setAttribute('aria-label', 'Folder names on the chat cards');
      for (const [v, label] of [[true, 'Show folder names'], [false, 'Hide folder names']]) {
        const b = btn('tm-segb' + (d.folderNames.on === v ? ' on' : ''), label, () => { d.folderNames.set(v); for (const x of segF.children) { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); } });
        b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(d.folderNames.on === v)); segF.append(b);
      }
      body.append(segF);
    }
    if (d.schedules || d.unattended) { // scheduled messages and unattended runs (Dec 18, 2026)
      body.append(el('div', 'tm-group', 'Automation'));
      for (const [label, fn] of [['Schedules', d.schedules], ['Unattended runs', d.unattended]]) if (fn) { const r = el('div', 'tm-device'); r.append(el('span', 'tm-label', label), btn('tm-act', 'Open', () => fn())); body.append(r); }
    }
    if (d.checkpoints) { // how often a copy of the chat's folder is saved (checkpoints, Dec 18, 2026)
      body.append(el('div', 'tm-group', 'Checkpoints'));
      const seg2 = el('div', 'tm-radios'); seg2.setAttribute('role', 'radiogroup'); seg2.setAttribute('aria-label', 'How often a copy of the folder is saved');
      for (const [v, label] of d.checkpoints.modes) {
        const b = btn('tm-radio' + (d.checkpoints.mode === v ? ' on' : ''), label, () => { d.checkpoints.set(v); for (const x of seg2.children) { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); } });
        b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(d.checkpoints.mode === v)); seg2.append(b);
      }
      body.append(seg2);
    }
    if (d.memory) { // notes, recipes, import a chat (Dec 18, 2026)
      body.append(el('div', 'tm-group', 'Memory'));
      for (const [label, fn] of d.memory) { const r = el('div', 'tm-device'); r.append(el('span', 'tm-label', label), btn('tm-act', 'Open', () => fn())); body.append(r); }
    }
    body.append(el('div', 'tm-group', 'Devices'));
    for (const dv of d.devices || []) {
      const r = el('div', 'tm-device'); const t = el('span', 'tm-label');
      const when = (ms) => new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
      t.append(el('span', 'tm-name', dv.name + (dv.current ? ' (this one)' : '')), el('span', 'tm-meta', dv.lastSeen ? 'Last used ' + when(dv.lastSeen) : 'Paired ' + when(dv.pairedAt || Date.now())));
      r.append(t);
      r.append(btn('tm-act quiet', 'Remove', async () => {
        const ok = await dialog({ type: 'warning', message: `Remove "${dv.name}"?`, detail: dv.current ? 'This device will need a new pairing code to come back.' : 'It will need a new pairing code to come back.', buttons: ['Cancel', 'Remove'], cancelId: 0 });
        if (ok === 1 && M().deviceRemove) { await M().deviceRemove(dv.id); r.remove(); }
      }));
      body.append(r);
    }
    if (d.onReach) body.append(el('div', 'tm-group', 'Messages'), btn('tm-act quiet wide', 'Messages when you are away...', d.onReach));
    if (d.gh) body.append(el('div', 'tm-sep'), ghRow(d.gh));
    box.append(body);
    return layer;
  }

  // ---------- the link's state ----------
  let bar = null;
  function offline(on) {
    if (on && !bar) { bar = el('div', 'tm-offline'); bar.setAttribute('role', 'status'); bar.append(el('i', 'tm-dot'), el('span', null, 'Reconnecting...')); doc.body.append(bar); }
    else if (!on && bar) { const b = bar; bar = null; b.classList.add('leaving'); setTimeout(() => b.remove(), reduced() ? 0 : 200); }
    doc.documentElement.classList.toggle('tm-offline-on', !!on); // the app moves down under the strip
  }
  let away = null;
  function inactive(on) {
    if (!on) { if (away) { const a = away; away = null; a.root.classList.add('leaving'); setTimeout(() => a.root.remove(), reduced() ? 0 : 200); } return Promise.resolve(); }
    if (away) return away.promise;
    closeAll({ hostOnly: true }); // the rest waits under the card for "Use here"
    const root = el('div', 'tm-layer tm-center tm-away');
    const card = el('div', 'tm-dialog'); card.setAttribute('role', 'alertdialog');
    card.append(el('h2', 'tm-title', 'Open on another device'), el('p', 'tm-detail', 'Tasmeer Multi is in use on another of your devices. Use it here instead?'));
    let done; const promise = new Promise((r) => { done = r; });
    const row = el('div', 'tm-actions'); row.append(btn('tm-act primary wide', 'Use here', () => { inactive(false); done(); })); card.append(row);
    root.append(el('div', 'tm-scrim solid'), card); doc.body.append(root);
    away = { root, promise };
    return promise;
  }
  function toast(text, { action, onAction, ms } = {}) {
    const t = el('div', 'tm-toast'); t.setAttribute('role', 'status'); t.append(el('span', 'tm-label', text));
    const gone = () => { t.classList.add('leaving'); setTimeout(() => t.remove(), reduced() ? 0 : 200); };
    if (action) t.append(btn('tm-act primary', action, () => { gone(); if (onAction) onAction(); }));
    for (const old of doc.querySelectorAll('.tm-toast:not(.leaving)')) old.remove();
    doc.body.append(t);
    setTimeout(gone, ms || (action ? 8000 : 3500));
    return t;
  }

  window.tmUI = { sheet, dialog, panel, pairScreen, pairError, pairClose, pairCheck, pairCheckClose, signin, folders, folderProgress, settings, offline, inactive, closeAll, toast, layers: () => layers.length };
})();
