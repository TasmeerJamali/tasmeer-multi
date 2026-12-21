// Rewind to here and the redo strip (checkpoints, Dec 18, 2026; ideas from T3 Code, Conductor, opcode and OpenCode). The hub saves a copy of
// the chat's folder just before each message (src/checkpointhub.js); this file draws what that allows, for the desktop and the phone alike:
//   - on each of your messages that has a copy: a small "Rewind to here" button (always on the phone, on hover or focus on the desktop)
//   - its dialog: Files | Chat | Both | Fork from here | Fork and files, each with its reason when it cannot be done, and the note about what commands did outside the folder
//   - the strip under the header: "Rewound to 3:41 PM. Redo" (until your next message makes it final)
// It keeps nothing the hub does not: the list of copies and the redo come from the hub's `checkpoints` event.
(function () {
  const M = window.multi;
  if (!M || !M.checkpoints) return; // an older preload: nothing to draw
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const clock = (ms) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const state = {}; let key = null; let dlg = null;
  const OUTSIDE = 'Only the files in this folder come back. What commands did outside it (databases, installs, pushes, other folders) is not undone.';
  // Dec 21, 2026, round 2 (SYNC with the CLIs): Chat and Both now take THIS chat back, as the terminal's rewind does (the later
  // messages are gone here and in `claude --resume`). The old behaviour, a new chat with the original left as it is, is Fork.
  const CHOICES = [
    ['files', 'Files', 'Put the folder back as it was just before this message. The folder as it is now is saved first, so you can undo this.'],
    ['chat', 'Chat', 'Take this chat back to just before this message. The later messages are gone here and in the terminal (claude --resume, codex resume). The files are not touched.'],
    ['both', 'Both', 'Take this chat back to just before this message and put the files back.'],
    ['fork', 'Fork from here', 'A new chat without the later messages. The original stays as it is, here and in the terminal. The files are not touched.'],
    ['forkboth', 'Fork and files', 'A new chat without the later messages, and the files put back. The original chat stays as it is.'],
  ];

  // which copy belongs to a message: the one saved closest before it (its time is a moment after the copy's)
  function copyFor(k, ts) {
    const t = typeof ts === 'number' ? ts : Date.parse(ts); const st = state[k]; if (!t || !st) return null;
    let best = null; let gap = Infinity;
    for (const c of st.items) { const g = t - c.at; if (g >= -3000 && g <= 120000 && Math.abs(g) < gap) { best = c; gap = Math.abs(g); } }
    return best;
  }
  // strict: the node is on the page, so a message outside the main chat's log (a side chat's) gets nothing. A node being built is not on the page yet.
  function decorate(w, strict) {
    const old = w.querySelector(':scope > .cp-row'); const k = key; const c = k && (!strict || w.closest('#log')) ? copyFor(k, w.dataset.cpTs) : null;
    if (!c) { if (old) old.remove(); return; }
    if (old && old.dataset.n === String(c.n)) return;
    if (old) old.remove();
    const row = el('div', 'cp-row'); row.dataset.n = String(c.n);
    const b = el('button', 'cp-btn', 'Rewind to here'); b.type = 'button'; b.title = 'Put this chat back as it was before this message: its files, the chat, or both';
    b.onclick = () => openDialog(k, c);
    row.append(b); w.append(row);
  }
  function mark(w, ts) { if (!ts) return; w.dataset.cpTs = ts; decorate(w); }
  const refresh = () => document.querySelectorAll('#log .user-wrap[data-cp-ts]').forEach((w) => decorate(w, true));

  // ---------- the dialog ----------
  function closeDialog() { const r = $('#cpdlg'); if (r) r.hidden = true; dlg = null; }
  async function openDialog(k, c) {
    const root = $('#cpdlg'); if (!root) return;
    dlg = { key: k, n: c.n, busy: false }; root.hidden = false;
    root.querySelector('.cp-what').textContent = `Your message at ${clock(c.at)}${c.text ? ': “' + c.text + '”' : ''}`;
    root.querySelector('.cp-note').textContent = OUTSIDE;
    const box = root.querySelector('.cp-choices'); box.replaceChildren(el('p', 'cp-loading', 'Checking what can be done here...'));
    say('');
    let info; try { info = await M.checkpointInfo(k, c.n); } catch (e) { info = { error: 'Could not check: ' + String((e && e.message) || e) }; }
    if (!dlg || dlg.n !== c.n) return;
    draw(info);
  }
  function draw(info) {
    const root = $('#cpdlg'); const box = root.querySelector('.cp-choices'); box.replaceChildren();
    if (info.error) { box.append(el('p', 'cp-why', info.error)); return; }
    for (const [what, name, help] of CHOICES) {
      const forkWhy = (info.fork || info.chat).why; // an older hub has only the fork, as chat
      const why = what === 'files' ? info.files.why : what === 'chat' ? info.chat.why : what === 'fork' ? forkWhy
        : what === 'both' ? (info.files.why ? 'Not possible while Files is refused (see its reason above).' : info.chat.why ? 'Not possible while Chat is refused (see its reason above).' : null)
        : (info.files.why ? 'Not possible while Files is refused (see its reason above).' : forkWhy ? 'Not possible while Fork from here is refused (see its reason above).' : null);
      const b = el('button', 'cp-choice'); b.type = 'button'; b.dataset.what = what; b.disabled = !!why || dlg.busy;
      b.append(el('span', 'cp-name', name), el('span', 'cp-help', help));
      if (why) b.append(el('span', 'cp-why', why));
      b.onclick = () => go(what);
      box.append(b);
    }
  }
  function say(text, bad) { const m = $('#cpdlg .cp-msg'); if (!m) return; m.textContent = text || ''; m.hidden = !text; m.classList.toggle('bad', !!bad); }
  async function go(what) {
    if (!dlg || dlg.busy) return; dlg.busy = true; document.querySelectorAll('#cpdlg .cp-choice').forEach((b) => { b.disabled = true; });
    say(what === 'fork' ? 'Forking the chat...' : what === 'chat' ? 'Taking the chat back...' : what === 'forkboth' ? 'Forking the chat and putting the files back...' : what === 'both' ? 'Taking the chat back and putting the files back...' : 'Putting the files back...');
    let r; try { r = await M.rewind(dlg.key, dlg.n, what); } catch (e) { r = { error: 'It did not work: ' + String((e && e.message) || e) }; }
    if (!dlg) return;
    if (r && r.error) { dlg.busy = false; say(r.error, true); try { draw(await M.checkpointInfo(dlg.key, dlg.n)); } catch { /* the message stays */ } return; }
    closeDialog();
    if (window.tmUI && window.tmUI.toast) window.tmUI.toast(r.forkKey && r.changed ? 'Forked the chat and put the files back.' : r.forkKey ? 'Forked the chat from before that message.' : r.rewound && r.changed ? 'Took the chat back and put the files back. Redo is under the header.' : r.rewound ? 'Took the chat back to before that message.' : 'Put the files back. Redo is under the header.');
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && dlg) { e.stopPropagation(); closeDialog(); } });
  const root0 = $('#cpdlg');
  if (root0) {
    root0.querySelector('.cp-cancel').addEventListener('click', closeDialog);
    root0.addEventListener('pointerdown', (e) => { if (e.target === root0) closeDialog(); });
  }

  // ---------- the strip ----------
  let stripMsg = null; // { text } a redo that did not work, until OK
  function renderStrip() {
    const bar = $('#cpstrip'); if (!bar) return; const st = key && state[key]; const rd = st && st.redo;
    bar.hidden = !(rd || stripMsg);
    if (bar.hidden) return;
    bar.classList.toggle('err', !!stripMsg);
    if (stripMsg) { $('#cps-text').textContent = stripMsg.text; $('#cps-act').textContent = 'OK'; $('#cps-act').title = 'Dismiss this'; return; }
    $('#cps-text').textContent = `Rewound to ${clock(rd.toAt)}. The files are as they were before that message.`;
    $('#cps-text').title = 'Your next message makes this final. Until then Redo puts back what the folder held before the rewind.';
    $('#cps-act').textContent = 'Redo'; $('#cps-act').title = 'Put back the state from before the rewind';
  }
  const act = $('#cps-act');
  if (act) act.addEventListener('click', async () => {
    if (stripMsg) { stripMsg = null; renderStrip(); return; }
    const k = key; if (!k) return; act.disabled = true;
    let r; try { r = await M.rewindRedo(k); } catch (e) { r = { error: 'It did not work: ' + String((e && e.message) || e) }; }
    act.disabled = false;
    if (r && r.error) { stripMsg = { text: r.error }; if (r.stale && state[k]) state[k].redo = null; renderStrip(); return; }
    if (window.tmUI && window.tmUI.toast) window.tmUI.toast('Put back the state from before the rewind.');
  });

  // ---------- state from the hub ----------
  function take(k, st) { state[k] = st; if (k === key) { refresh(); renderStrip(); if (dlg && !st.items.some((c) => c.n === dlg.n)) closeDialog(); } }
  async function load(k) { try { const st = await M.checkpoints(k); if (st && st.items) take(k, st); } catch { /* the next event */ } }
  M.onView((v) => { key = v && v.key && v.key !== 'new' ? v.key : null; stripMsg = null; closeDialog(); renderStrip(); if (key) load(key); });
  M.onCheckpoints((d) => { if (d && d.key) take(d.key, d); });
  // settings spec for the phone sheet: the current setting and a way to change it
  const MODES = [['each', 'Before each message'], ['risky', 'Also before risky commands'], ['manual', 'Only when I press "Checkpoint now"'], ['off', 'Off']];
  async function settingsSpec() { let mode = 'each'; try { const st = key ? await M.checkpoints(key) : null; if (st && st.mode) mode = st.mode; } catch { /* the default */ } return { mode, modes: MODES, set: (m) => M.checkpointMode(m) }; }
  window.cpUI = { mark, refresh, copyFor, settingsSpec, state: () => state, open: (k, n) => { const c = (state[k] || { items: [] }).items.find((x) => x.n === n); if (c) return openDialog(k, c); }, CHOICES };
})();
