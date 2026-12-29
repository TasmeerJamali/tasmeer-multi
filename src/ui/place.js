// The place of a chat (Dec 29, 2026): "This PC" or "Claude's cloud", a switch at the left of the message box with one panel, and the line that
// speaks up when this PC runs out of memory. Tasmeer: "i asked you to build me a solution that allows me anytime to switch that onto the
// cloud, i dont see it here": so it stands in the message box of every chat, with its words, not in a menu. The hub does the work
// (src/cloudhub.js); this file draws what it says and asks.
//   #place-btn   where the open chat runs; hidden for a chat that cannot go there at all (GPT's own, Gemini, a Dot, a project's worker)
//   #place-pop   what goes along and what stays, the project (guessed from the chat's own steps, yours to change), one button; when the chat is
//                there: since when, how to bring it back, its page on claude.ai
//   #lowmem      little memory is free: one click to the panel for the open chat, or for all that work here
// Pure parts (test/place.test.cjs): gb, freeText, fileWords, projectWords, staysWords, lackText, sinceText, lowText.
(function (root) {
  const gb = (mb) => { const g = Math.max(0, Number(mb) || 0) / 1024; return g >= 10 ? String(Math.round(g)) : (Math.round(g * 10) / 10).toFixed(1).replace(/\.0$/, ''); };
  const freeText = (free, total) => `${gb(free)} of ${gb(total)} GB`;
  const fileWords = (n) => (n ? `${n} changed file${n === 1 ? '' : 's'}` : 'no unsaved changes');
  const projectWords = (p) => (p.tooBig ? `too big to go along: ${p.mb} MB` : [p.branch, fileWords(p.changed - (p.many || 0))].filter(Boolean).join(', '));
  const staysWords = (p) => `Your browsers and logins, files with keys (.env, token.txt), files git ignores, your own skills, and other folders.${p && p.big ? ` Of ${p.name} also ${p.big} large ${p.big === 1 ? 'picture, video or the like' : 'pictures, videos and the like'} (${p.bigMb} MB): the cloud takes only so much.` : ''}${p && p.many ? ` Git does not know ${p.many.toLocaleString('en-US')} files of ${p.name} yet: only those this chat worked on go along.` : ''}`;
  const lackText = (i, picked) => { // what it lately used here: a chat that needs it gets nowhere there (Dec 29, 2026)
    const l = i ? [...(i.uses || []), ...(i.projects || []).filter((p) => p.top !== picked && p.share >= 0.2).map((p) => `the project ${p.name}`)] : []; if (!l.length) return ''; const one = l.length === 1;
    return `This chat lately used ${one ? l[0] : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`}. It will not have ${one ? 'it' : 'them'} there: if its next step needs ${one ? 'it' : 'one'}, keep it on this PC.`;
  };
  const sinceText = (at, now = Date.now()) => { if (!at) return ''; const d = new Date(at); const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); return new Date(now).toDateString() === d.toDateString() ? `since ${time}` : `since ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${time}`; };
  const lowText = (x) => `Only ${freeText(x.freeMb, x.totalMb)} of this PC's memory is free.`;
  const api = { gb, freeText, fileWords, projectWords, staysWords, lackText, sinceText, lowText }; if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; } root.TMPlace = api;

  const M = root.multi; const $ = (s) => document.querySelector(s); if (!M || !M.placeInfo || !$('#place-btn')) return; // an older preload: nothing to draw
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }; const ic = (name, size = 16, cls = '') => root.iconEl(name, size, cls); const phone = () => document.documentElement.classList.contains('phone');
  const button = (cls, text, onclick) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = onclick; return b; };
  const S = { key: 'new', place: null, info: null, picked: undefined, login: '', change: false, busy: '', msg: '', skip: false, low: null, hideUntil: 0, wait: '', want: '' }; let asked = 0; const btn = $('#place-btn'); const pop = $('#place-pop'); const scrim = $('#place-scrim'); const isOpen = () => !pop.hidden; const there = () => !!(S.place && S.place.place === 'cloud'); const fresh = () => S.key === 'new';

  // ---------- the switch ----------
  function render() {
    const p = S.place; const show = !!(p && (p.can || p.why)); btn.hidden = !show; if (!show) { if (isOpen()) close(); return; }
    const back = p.busy === 'back'; const words = back ? 'Coming back...' : there() ? "Claude's cloud" : 'This PC'; if (btn.dataset.words !== words) { btn.dataset.words = words; btn.textContent = ''; btn.append(ic(there() ? 'cloud' : 'pc', 15), el('span', 'pl-word', words), ic('chevronDown', 12, 'pl-chev')); }
    btn.classList.toggle('there', there()); btn.classList.toggle('open', isOpen()); btn.setAttribute('aria-expanded', String(isOpen()));
    const say = p.why && !p.can ? p.why : there() ? "This chat runs in Claude's cloud, also when this PC is off. Click to bring it back, or to open its page." : "This chat runs on this PC. Click to move it to Claude's cloud: it then works there instead of in this PC's memory."; btn.title = say; btn.setAttribute('aria-label', `Where this chat runs: ${words}. ${say}`);
  }

  // ---------- the panel ----------
  const line = (icon, title, text) => { const r = el('div', 'pl-line'); const t = el('div', 'pl-text'); t.append(el('b', null, title)); if (text) t.append(el('span', null, text)); r.append(ic(icon, 15), t); return r; };
  function projects() {
    const box = el('div', 'pl-projects'); box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', 'The project that goes along'); const i = S.info;
    const row = (value, name, words, off, icon) => { const on = S.picked === value; const b = button('pl-row' + (on ? ' on' : ''), '', () => { S.picked = value; S.msg = ''; draw(); }); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(on)); b.disabled = !!off; b.dataset.value = value; const t = el('span', 'pl-name', name); b.append(ic(icon, 14), t, el('span', 'pl-meta', words)); b.title = value || name; return b; };
    for (const p of i.projects) box.append(row(p.top, p.name, projectWords(p), p.tooBig, 'folder')); box.append(row('', 'No project', 'only the conversation', false, 'close'));
    if (M.pickFolder) { const o = button('pl-row pl-other', '', async () => { const f = await M.pickFolder(); if (!f) return; await load(f); }); o.append(ic('open', 14), el('span', 'pl-name', 'Another folder...')); box.append(o); } return box;
  }
  // Who can see it there: on claude.ai everyone who signs in with the login it goes with. So first, once, you name the one nobody else uses.
  function logins(i) {
    const box = el('div', 'pl-projects'); box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', 'The login that only you use'); const now = S.login || (i.own ? i.own.id : '');
    for (const l of i.logins || []) { const on = now === l.id; const b = button('pl-row pl-who' + (on ? ' on' : ''), '', () => { S.login = l.id; S.msg = ''; draw(); }); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(on)); b.disabled = !l.in; b.dataset.value = 'login:' + l.id; b.append(ic('key', 14), el('span', 'pl-name', l.label), el('span', 'pl-meta', l.in ? (on ? 'only you use it' : '') : 'not signed in')); b.title = l.label; box.append(b); }
    return [el('div', 'pl-label', 'The login that nobody else uses'), box];
  }
  async function nameLogin() { // named: from now on every chat goes with it
    const id = S.login || (S.info.own ? S.info.own.id : ''); if (S.busy || !id) return; S.busy = 'login'; draw(); let r; try { r = await M.placeLogin(id); } catch (e) { r = { error: String((e && e.message) || e) }; } S.busy = ''; if (r && r.error) { S.msg = r.error; draw(); return; } S.change = false; S.login = ''; S.info = null; draw(); await load();
  }
  const withWhom = () => { const i = S.info; if (!i || !i.own || S.change) return null; const p = el('span', 'pl-acct', `With ${i.own.label}, which only you use`); const c = button('pl-link', 'Change', () => { S.change = true; draw(); }); const r = el('div', 'pl-with'); r.append(p, c); return r; };
  function draw() {
    if (!isOpen()) return; const keep = pop.scrollTop; const at = document.activeElement; const was = at && pop.contains(at) ? at.dataset.value : undefined; const body = []; const p = S.place || {}; const i = S.info; const head = (icon, title, text) => { const h = el('div', 'pl-head'); const t = el('div'); t.append(el('h3', null, title), el('p', null, text)); h.append(ic(icon, 18), t); return h; }; const acts = el('div', 'pl-acts');
    const primary = (text, onclick) => { const b = button('primary', text, onclick); b.id = 'pl-go'; b.disabled = !!S.busy; acts.append(b); return b; }; const second = (text, onclick) => { const b = button('ghost-btn', text, onclick); b.disabled = !!S.busy; acts.append(b); return b; };
    if (p.why && !p.can) body.push(head('pc', 'This chat stays on this PC', p.why));
    else if (i && !there() && i.logins && (!i.own || S.change)) {
      body.push(head('shield', 'Who can see it there?', 'Everyone who signs in with the same login sees a moved chat on claude.ai, with all its words. So the app uses one login for this, the one only you use, and never another.'), ...logins(i));
      const b = primary('Only I use this one', nameLogin); b.disabled = !!S.busy || !(S.login || i.own); second(i.own ? 'Back' : 'Keep it on this PC', () => { if (i.own) { S.change = false; S.login = ''; draw(); } else close(true); });
    }
    else if (there()) {
      const w = i && i.working === 'cloud'; const facts = i && (i.since || i.steps) ? [sinceText(i.since), i.steps ? `${i.steps} step${i.steps === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ') : '';
      if (fresh()) { body.push(head('cloud', "The next chat starts in Claude's cloud", "It works there instead of in this PC's memory, and goes on when this PC is off."), el('div', 'pl-label', 'Goes along'), i ? projects() : waiting(), every()); primary('Done', async () => { await M.placeCloud('new', { project: S.picked }); close(true); }); second('Start on this PC instead', () => back()); }
      else if (i && i.still) {
        const st = i.still; if (st.gone) body.push(head('cloud', 'Its session was deleted', 'It is no longer on claude.ai. Bring the chat back to this PC: its words are all here.')); else body.push(head('cloud', "It stands still in Claude's cloud", `${st.asks ? `It waits for an OK that only its page on claude.ai can give (${st.tool})` : 'Nothing new has come from it'}, ${sinceText(st.since)}. Before that it made ${st.steps} step${st.steps === 1 ? '' : 's'}.`));
        body.push(line('folder', 'When it comes back', `${i.safeAt ? `The copy of its files from ${sinceText(i.safeAt).slice(6)} comes along.` : 'If it changed files there, they stay there: it cannot hand them over now.'} A message it never read waits beside the box.`)); primary('Bring back to this PC', () => back({ stop: true, files: false })); if (p.url && !st.gone) second('Open on claude.ai', () => { M.openExternal(p.url); close(true); });
      } else {
        body.push(head('cloud', `In Claude's cloud${facts ? ' ' + facts : ''}`, 'It goes on there when this app is closed or this PC is off. Write to it here as always.')); body.push(line('folder', 'When it comes back', 'What it changed in the project is written into the folder on this PC, and Claude here is told what happened there.' + (i && i.safeAt ? ` A copy of its files is here already (${sinceText(i.safeAt).slice(6)}).` : ''))); if (i && i.login) body.push(line('shield', i.login.own ? 'Only you see it' : 'Others can see it', i.login.own ? `It is on claude.ai under ${i.login.label}, the login only you use.` : `It is on claude.ai for everyone who signs in with ${i.login.label}. Bring it back, then delete it on its page there.`));
        if (w || S.skip) body.push(el('p', 'pl-note', S.skip ? (S.safeAt ? `You can also take the copy of its files from ${sinceText(S.safeAt).slice(6)}. What it changed after that is then missing.` : 'You can also bring back only the conversation. Its files then stay in its cloud session.') : 'It is working right now: it is stopped first.')); primary(w ? 'Stop it and bring it back' : S.skip ? 'Try again' : 'Bring back to this PC', () => back({ stop: w })); if (S.skip) second(S.safeAt ? 'Take that copy' : 'Without its files', () => back({ files: false })); if (p.url) second('Open on claude.ai', () => { M.openExternal(p.url); close(true); });
      }
    } else {
      const w = i && i.working === 'pc'; body.push(head('cloud', fresh() ? "Start this chat in Claude's cloud" : "Move this chat to Claude's cloud", `It works there instead of in this PC's memory${i ? ` (${freeText(i.freeMb, i.totalMb)} free now)` : ''}, and goes on when this PC is off.`));
      body.push(el('div', 'pl-label', 'Goes along')); if (!fresh()) body.push(line('note', 'This conversation')); body.push(i ? projects() : waiting()); body.push(el('div', 'pl-label', 'Stays on this PC'), el('p', 'pl-stays', staysWords(i && i.projects.find((x) => x.top === S.picked)))); const lack = fresh() ? '' : lackText(i, S.picked); if (lack) { const n = el('div', 'pl-lack'); n.append(ic('alert', 15), el('p', null, lack)); body.push(n); } const c = i ? i.commands || 0 : 0; if (w || c) body.push(el('p', 'pl-note', [w ? 'It is working right now: it stops here and carries on there.' : '', c ? `${c === 1 ? 'A command' : c + ' commands'} it left running here (a server, a watcher) ${c === 1 ? 'ends' : 'end'}.` : ''].filter(Boolean).join(' ')));
      if (i && i.mode === 'edit') body.push(el('p', 'pl-note', 'There it runs commands without asking you first, on a machine of its own, not on this PC.'));
      const b = primary(S.busy === 'go' ? 'Moving...' : fresh() ? "Start in Claude's cloud" : "Move to Claude's cloud", go); b.disabled = !!S.busy || !i; const who = withWhom(); if (who) acts.append(who);
    }
    if (S.msg) { const m = el('p', 'pl-msg', S.msg); m.setAttribute('role', 'alert'); body.push(m); } if (acts.childNodes.length) body.push(acts); pop.textContent = ''; pop.append(...body); pop.scrollTop = keep; if (was !== undefined) { const n = [...pop.querySelectorAll('.pl-row')].find((x) => x.dataset.value === was); if (n) n.focus({ preventScroll: true }); }
  }
  function every() { const on = !!(S.place && S.place.always); const r = el('div', 'pl-every'); const s = button('switch' + (on ? ' on' : ''), '', async () => { const r = await M.placeCloud('new', { project: S.picked, always: !on }); if (r && r.error) { S.msg = r.error; draw(); } }); s.setAttribute('role', 'switch'); s.setAttribute('aria-checked', String(on)); s.id = 'pl-every'; const t = el('label', null, 'Start every new chat there'); t.htmlFor = 'pl-every'; r.append(s, t); return r; }
  const waiting = () => { const w = el('div', 'pl-wait'); w.append(el('i'), el('i')); w.title = 'Looking which projects this chat works on'; return w; };
  async function load(folder) {
    const n = asked += 1; const key = S.key; let r; try { r = await M.placeInfo(key, folder ? { folder } : {}); } catch (e) { r = { error: String((e && e.message) || e) }; } if (n !== asked || key !== S.key) return; if (r.error) { S.msg = r.error; S.info = S.info || { projects: [], project: '', freeMb: 0, totalMb: 0 }; } else { S.info = r; if (r.note) S.msg = r.note; if (S.picked === undefined || folder) S.picked = folder && r.picked !== undefined ? r.picked : r.project; } draw(); const a = document.activeElement; if (isOpen() && (a === pop || a === document.body || pop.contains(a)) && !(a.classList && a.classList.contains('pl-row'))) { const f = pop.querySelector('.pl-row.on'); if (f) f.focus({ preventScroll: true }); } // the list is there now: the arrows work on it
  }
  function open() { if (isOpen() || btn.hidden) return; if (root.TMPlace.onOpen) root.TMPlace.onOpen(); S.info = null; S.picked = undefined; S.login = ''; S.change = false; if (!S.skip) S.msg = ''; pop.hidden = false; scrim.hidden = false; render(); draw(); if (S.place && S.place.can) load(); setTimeout(() => { document.addEventListener('mousedown', outside, true); const f = pop.querySelector('.pl-row.on') || pop.querySelector('button:not(:disabled)'); (f || pop).focus({ preventScroll: true }); }, 0); }
  function close(focus) { if (!isOpen()) return; pop.hidden = true; scrim.hidden = true; S.skip = false; S.msg = ''; asked += 1; document.removeEventListener('mousedown', outside, true); render(); if (focus) { const i = $('#input'); if (i && !phone()) i.focus(); else btn.focus(); } }
  const outside = (e) => { if (!pop.contains(e.target) && !btn.contains(e.target) && !e.target.closest('#lowmem')) close(); };
  btn.addEventListener('click', () => (isOpen() ? close(true) : open())); scrim.addEventListener('click', () => close()); pop.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); return; } if (!['ArrowDown', 'ArrowUp'].includes(e.key) || !e.target.classList.contains('pl-row')) return; const l = [...pop.querySelectorAll('.pl-row:not(:disabled)')]; const n = l[(l.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length]; if (n) { e.preventDefault(); n.focus(); if (n.dataset.value !== undefined) n.click(); }
  });

  // ---------- there, and back ----------
  async function go() {
    if (S.busy || !S.info) return; const key = S.key; S.busy = 'go'; S.msg = ''; draw(); let r; try { r = await M.placeCloud(key, { project: S.picked }); } catch (e) { r = { error: String((e && e.message) || e) }; } S.busy = ''; if (key !== S.key) { draw(); return; }
    if (r && r.error) { S.msg = r.error; draw(); return; } close(true);
  }
  async function back(o = {}) { // it can take a minute: the chat itself says what is being done; only a failure brings the panel up again
    if (S.busy) return; const key = S.key; if (fresh()) { await M.placePc('new', {}); close(true); return; } close(true); let r; try { r = await M.placePc(key, o); } catch (e) { r = { error: String((e && e.message) || e) }; } if (!r || r.ok || key !== S.key) return; S.msg = r.working ? '' : r.error; S.skip = !!r.canSkip; S.safeAt = r.safeAt || 0; const keep = [S.msg, S.skip]; open(); [S.msg, S.skip] = keep; draw();
  }

  // ---------- little memory left ----------
  const bar = $('#lowmem');
  function low() {
    const x = S.low; const mine = x && x.chats.find((c) => c.key === S.key); const show = !!(x && x.low && x.chats.length && Date.now() > S.hideUntil); bar.hidden = !show; if (!show) return; $('#lm-text').textContent = lowText(x); const n = x.chats.filter((c) => c.working).length; const all = x.chats; const g = $('#lm-go');
    g.textContent = mine ? 'Move this chat to the cloud' : `Move ${all.length === 1 ? `"${all[0].title.length > 34 ? all[0].title.slice(0, 33) + '…' : all[0].title}"` : `${all.length} chats`} to the cloud`; g.title = mine ? 'Its programs here end, and it goes on in Claude\'s cloud' : `${n || all.length} ${n ? 'working' : 'open'} on this PC: ${all.map((c) => c.title).join(', ')}`; g.onclick = () => { if (mine) open(); else M.placeAsk(all.map((c) => c.key)); };
  }
  $('#lm-x').addEventListener('click', () => { S.hideUntil = Date.now() + 30 * 60000; low(); });

  // ---------- from the hub ----------
  M.onView((v) => { if (v.key === S.key) return; S.key = v.key; S.place = null; if (isOpen()) close(); render(); low(); });
  M.onPrefs((p) => { if (!p || (p.key || 'new') !== S.key) return; const was = there(); S.place = p.place || null; render(); if (isOpen() && was !== there() && !S.busy) { S.info = null; load(); } draw(); if (S.want === S.key) { S.want = ''; open(); } if (root.applyIdleHint) root.applyIdleHint(); });
  if (M.onPlaceShow) M.onPlaceShow((x) => { if (!x || !x.key) return; if (x.key === S.key && S.place) { close(); open(); } else S.want = x.key; }); if (M.onMemory) { M.onMemory((x) => { S.low = x; low(); }); if (M.memoryNow) M.memoryNow().catch(() => {}); }
  Object.assign(api, { open, close, isOpen, there, state: S, place: () => (S.place ? S.place.place : 'pc'), can: () => !!(S.place && S.place.can) });
})(typeof window !== 'undefined' ? window : globalThis);
