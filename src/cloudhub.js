// Any chat to Claude's cloud, and back to this PC, at any time (Dec 29, 2026). Tasmeer: "my pc turns into blue screen because of the ram usage,
// i asked you to build me a solution that allows me anytime to switch that onto the cloud". A chat has a place, "pc" or "cloud", set with the
// switch in the message box (src/ui/place.js). In the cloud its programs here are ended; each message goes to a cloud session of the chat's own
// Claude account, which got the chat's words and the exact state of one project; the answers are read into the same chat. Back here, the files
// it changed are written into the project's folder, and Claude (or GPT) here is told what happened there.
//   src/cloudchat.js   the words, the store, what a page of a session means      src/cloudcopy.js   the project's files, there and back
//   src/cloud.js       Claude Code's own cloud commands                          src/projhub.js     the workers of a project have their own switch
// `d` is what the hub gives it (src/hub/index.js startCloud). A reply there is a run like any other for the window (entry.cloud): the list, the
// notices and the queue treat it so; but closing the app, an update or keeping the PC awake do not wait for it. Nothing here can end a session:
// Stop asks it to stop. Neither words nor files ever go to the log.
const fs = require('fs');
const os = require('os');
const path = require('path');
const K = require('./cloudchat');
const { packScript, readPack } = require('./cloudcopy');

const FRESH = 45000; const FIRST = 7000; const SOON = 3500; const OPEN = 12000; const SHOWN = 40000; const AWAY = 90000; // how often a working chat is read: soon after a message, open in the window, else, and with the window away (each reading is a run of 3 seconds)
const CALM = 25000; // ... and when several looks in a row brought nothing new
const IDLE = [60000, 2 * 60000, 5 * 60000, 10 * 60000]; const IDLE_OPEN = 40; const IDLE_AWAY = 3; // a session can go on by itself (its own helper ends), and you can write to it on your phone: some looks after a reply, more while its chat is open
const MISSES = 12; const NUDGE = 60000; const STOP_MS = 120000; const PACK_MS = 6 * 60000; const TEXT_MAX = 100 * 1024;
const PLACES = { pc: 1, cloud: 1 }; const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

function createCloudHub(d) {
  const { store, cloud, copy, runs } = d; const LOOK = d.lookMs || 0; // (tests look all the time)
  const due = new Map(); const seen = new Map(); const idle = new Map(); const calm = new Map(); const misses = new Map(); const nudge = new Map(); const held = new Set(); // by chat: when to look next, the last look, looks since it rests, looks in a row that brought nothing, looks that failed, when to ask again for its first word; chats on their way back
  let shut = false; const step = (entry, words) => { if (entry.done) return; entry.live.phase = 'setup'; entry.live.setup = words; d.pushLive(entry.key); }; const soon = (key, ms = FIRST) => due.set(key, d.now() + (LOOK ? Math.min(LOOK, ms) : ms));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const ended = async (entry, ms) => { const t0 = d.now(); while (!entry.done && d.now() - t0 < ms) await wait(50); return entry.done; };
  const change = (key, x) => { const r = Object.assign(store.rec(key), x); store.put(key, r); return r; }; const env = (id) => { const a = d.account(id); return a && d.signedIn(a) ? d.envFor(a) : null; };
  const where = (key) => (store.has(key) ? store.rec(key).place : 'pc'); const away = (key) => where(key) === 'cloud';

  // ---------- which chats, which account ----------
  const plan = (a) => (a && a.engine === 'claude' && !a.byok ? a : null);
  function accountOf(key) { const p = d.prefsOf(key); return plan(d.account(p.accountId)) || d.claude(); } // GPT or a key account answers it now: in the cloud it is one of your Claude plans
  function cannot(key) { // '' when it can go there; 'no' when the switch has nothing to say; else why
    if (key === 'new') return d.claude() ? '' : 'no'; const s = d.session(key); if (!s || (s.engine !== 'claude' && s.engine !== 'mixed') || d.side(key)) return 'no'; const part = d.part(key); if (part === 'worker') return 'no';
    if (part === 'lead') return "This chat leads a project: its workers need it on this PC. They can work in Claude's cloud: use the switch at the foot of a task."; return accountOf(key) ? '' : "Claude's cloud needs a Claude account with a plan. Add one under Accounts.";
  }
  function state(key) { // what the switch shows; it goes to the window with the chat's other settings
    if (key === 'new') { const x = d.draft(); return { can: !cannot(key), why: '', always: d.always(), place: (x.place || (d.always() ? 'cloud' : 'pc')) === 'cloud' ? 'cloud' : 'pc', project: x.cloudProject, url: '', busy: '' }; }
    const why = cannot(key); const r = store.rec(key); return { can: !why, why: why === 'no' ? '' : why, place: r.place, project: r.project ? r.project.top : undefined, url: r.place === 'cloud' ? r.url : '', busy: held.has(key) ? 'back' : '' };
  }

  // ---------- the panel ----------
  const sizes = new Map(); async function sized(top) { const l = await copy.look(top); if (!l.top) return null; const s = sizes.get(top); if (s && d.now() - s.at < 10 * 60000) l.mb = s.mb; else { l.mb = await copy.size(l.top); sizes.set(top, { mb: l.mb, at: d.now() }); } l.tooBig = l.mb > copy.MAX_MB; return l; }
  const guesses = (key) => { const files = key === 'new' ? [] : d.filesOf(key); const cwd = key === 'new' ? d.draft().cwd : d.folderOf(key); return K.projectsOf({ files, cwd, skip: d.skip() }).slice(0, 5); };
  async function info(key, { folder = '' } = {}) { // folder: one you picked yourself, added to the list
    const why = cannot(key); if (why) return { error: why === 'no' ? 'This chat cannot go to the cloud.' : why }; const r = key === 'new' ? { project: d.draft().cloudProject === undefined ? null : { top: d.draft().cloudProject } } : store.rec(key); const tops = guesses(key); if (r.project && r.project.top && !tops.includes(r.project.top)) tops.unshift(r.project.top);
    let mine = folder ? await sized(folder).catch(() => null) : null; const note = folder && !mine ? 'That folder is not a git project, so its files cannot go along. In a terminal, "git init" and a first commit make it one.' : mine && mine.tooBig ? `${mine.name} is too big to go along: ${mine.mb} MB, and Claude's cloud takes ${copy.MAX_MB}.` : ''; if (mine && !tops.includes(mine.top)) tops.unshift(mine.top);
    const projects = (await Promise.all(tops.map((t) => sized(t).catch(() => null)))).filter(Boolean); const fits = projects.find((p) => !p.tooBig); const run = runs.get(key); const a = accountOf(key);
    return { ...(folder ? { picked: mine && !mine.tooBig ? mine.top : undefined, note } : {}), place: key === 'new' ? state(key).place : r.place, projects, project: r.project ? r.project.top : fits ? fits.top : '', account: a ? { id: a.id, label: d.label(a) } : null, working: run && !run.done ? (run.cloud ? 'cloud' : 'pc') : d.helpers(key) > 0 ? 'pc' : '', url: r.url || '', since: r.since || 0, steps: r.steps || 0, freeMb: Math.round(d.freeMb()), totalMb: Math.round(d.totalMb()) };
  }

  // ---------- to the cloud ----------
  async function go(key, { project, always } = {}) {
    if (key === 'new') { if (always !== undefined) d.always(!!always); d.setDraft({ place: 'cloud', ...(project !== undefined ? { cloudProject: String(project || '') } : {}) }); return { ok: true }; }
    const why = cannot(key); if (why) return { error: why === 'no' ? 'This chat cannot go to the cloud.' : why }; if (d.elsewhere(key)) return { error: 'Another app (a terminal or the Claude app) is answering in this chat right now. Wait until it is done there, then move it.' }; if (held.has(key)) return { error: 'It is on its way back to this PC. Wait a moment.' }; if (away(key)) return { ok: true }; const a = accountOf(key); if (!d.signedIn(a)) return { error: `${d.label(a)} is not signed in. Sign in first (right-click it under Accounts).` };
    change(key, { place: 'cloud', project: project === undefined ? null : { top: String(project || '') }, since: d.now(), id: '', url: '', files: null, steps: 0 }); if (d.prefsOf(key).accountId !== a.id) d.setAccount(key, a.id);
    const run = runs.get(key); const replies = !!(run && !run.cloud && !run.done); const busy = replies || d.helpers(key) > 0; if (replies) { if (run.handle) run.handle.stop(); await ended(run, 10000); if (!run.done) { change(key, { place: 'pc' }); d.pushPrefs(key); return { error: 'Its reply here could not be stopped. Press Stop, then try again.' }; } }
    d.endHere(key); d.log(`cloud: chat ${key} goes there${busy ? ', in the middle of a reply' : ''}`); d.pushPrefs(key); d.pushSessions(); if (busy && !runs.has(key)) start(key, K.CARRY_TEXT, { own: true }); return { ok: true, carries: !!busy };
  }
  // A message for a chat that is there: a run for the window at once; the session gets the words, or is made first.
  const fresh = (key, prompt, acct, opts) => { const live = { user: opts.own ? '' : prompt, text: '', thinking: '', phase: 'setup', setup: "Sending it to Claude's cloud...", prep: '', account: d.label(acct), engine: 'claude', cloud: true, error: null, suggest: null, startedAt: opts.startedAt || d.now(), step: null, running: [], sub: null, steps: 0, subSteps: 0, said: [], from: opts.from ? { key: opts.from.key, title: opts.from.title } : null, moved: null };
    const entry = { live, key, acct, p: d.prefsOf(key), cwd: '', from: opts.from || null, reportBack: !!opts.reportBack, hop: opts.hop || 0, message: opts.message || '', reply: '', waiters: [], done: false, tried: [], cloud: true, schedule: opts.schedule || null, unattended: !!(opts.unattended || opts.from || opts.schedule) }; entry.handle = { stop: () => stop(entry), say: (text) => say(entry, text), alive: () => !entry.done }; return entry; };
  function start(key, prompt, opts = {}) {
    const acct = accountOf(key); const entry = acct ? fresh(key, prompt, acct, opts) : null; if (!entry) return { error: "Claude's cloud needs a Claude account with a plan." };
    runs.set(key, entry); if (!opts.own) change(key, { pending: prompt }); d.pushLive(key); d.pushSessions(); entry.work = deliver(entry, prompt, opts).catch((e) => ({ error: 'It could not be sent: ' + String((e && e.message) || e) })).then((r) => { if (shut) return r; if (store.has(key)) change(key, { pending: '' }); if (r && r.error && !entry.done) { if (!opts.own && !opts.waits) d.giveBack(key, prompt); d.finishRun(entry, { error: r.error, detail: r.detail || '' }); } return r; }); return { entry };
  }
  async function deliver(entry, prompt, opts) {
    const key = entry.key; let r = store.rec(key); const e = env(entry.acct.id); if (!e) return { error: `${d.label(entry.acct)} is not signed in. Sign in, then send it again.` };
    if (r.id && r.accountId !== entry.acct.id) { // another account answers now, and a session belongs to its login: what it changed comes home first, then a new one starts from there
      const b = await fetchFiles(entry); if (b && b.error) return { error: `This chat's session belongs to ${d.label(d.account(r.accountId) || { name: 'another account' })}, and what it changed could not be fetched: ${b.error} Pick that account again to go on there.` }; r = change(key, { id: '', url: '', files: b, steps: 0 });
    }
    if (!r.id) return begin(entry, prompt, opts, e); if (d.now() - (seen.get(key) || 0) > (LOOK || FRESH)) { await look(key); r = store.rec(key); } // what it wrote while nobody looked belongs before your new words
    await settle(entry, r, e); expecting(key, prompt); const s = await cloud.send({ env: e, id: r.id, text: prompt });
    if (s.error) { change(key, { sent: store.rec(key).sent.slice(0, -1) }); if (/archived|not found|expired|deleted/i.test(s.detail || '')) { change(key, { id: '', url: '' }); d.note(key, 'Its cloud session is gone (deleted or archived on claude.ai), so a new one takes over. What it had changed in the project and did not bring back is gone with it.'); return begin(entry, prompt, opts, e); } return s; }
    begun(entry, prompt, opts); return { ok: true };
  }
  const expecting = (key, text) => { const r = store.rec(key); K.expect(r, text); store.put(key, r); };
  async function begin(entry, prompt, opts, e) {
    const key = entry.key; const r = store.rec(key); step(entry, 'Saving the state of the project...'); const picked = r.project; let m = null; let why = '';
    for (const top of picked ? [picked.top].filter(Boolean) : guesses(key)) { const x = await copy.make(top, path.join(d.root(), 'cloud', 'copies', copy.folderFor(top)), { ref: copy.refFor(key) }); if (!x.error) { m = x; break; } why = x.error; if (picked) return { error: `${why} Click "Claude's cloud" in the message box to send another project, or only the conversation.` }; }
    if (m) { const l = await copy.look(m.top); m.name = l.name; } else { m = await copy.empty(path.join(d.root(), 'cloud', 'copies', 'no-project')); if (m.error) return { error: 'The cloud session could not be prepared: ' + m.error }; } if (entry.done) return { error: 'Stopped.' };
    step(entry, "Starting in Claude's cloud..."); const talk = d.talkOf(key); const h = K.handover({ ...talk, rules: d.rulesOf(entry.acct), prompt, project: m.top ? m : null, mode: entry.p.mode, date: d.date, redact: d.redact }); const model = d.modelOf(entry.p, entry.acct); const effort = d.effortOf(entry.p, entry.acct);
    const s = await cloud.start({ env: e, cwd: m.dir, text: h.start, name: d.titleOf(key), model, effort, upload: m.upload, ms: 90000 + (m.mb || 0) * 3000, ask: async () => true }); // (the two questions are about the app's own copy, and the button in the panel was your yes to them)
    if (s.error) return s; const { dir, upload, ...state0 } = m; change(key, { id: s.id, url: s.url, accountId: entry.acct.id, start: state0, last: '', sent: [], ready: !!h.more, got: false, packing: false, steps: 0, model, effort, files: null, reply: '', asks: '' }); d.pushPrefs(key);
    if (h.more) { let q = await cloud.send({ env: e, id: s.id, text: h.more }); if (q.error) { await wait(1500); q = await cloud.send({ env: e, id: s.id, text: h.more }); } if (q.error) { change(key, { id: '', url: '' }); return q; } }
    d.note(key, `${talk.items.length || talk.summary ? 'Moved to' : 'Started in'} Claude's cloud${m.top ? ` with the project ${m.name}${m.branch ? ` (${m.branch})` : ''}${m.changed ? ` and its ${plural(m.changed, 'changed file')}` : ''}` : ', without a project'}.${opts.own ? ' It carries on there from where it was.' : ''}`);
    begun(entry, prompt, opts); if (!entry.done) step(entry, 'Its machine in the cloud is starting...'); return { ok: true };
  }
  async function settle(entry, r, e) { // another model or effort was picked for the chat: the session takes them as Claude Code does, by a command
    const model = d.modelOf(entry.p, entry.acct); const effort = d.effortOf(entry.p, entry.acct); for (const [name, want] of [['model', model], ['effort', effort]]) if (want && want !== (r[name] || '') && /^[\w.[\]-]+$/.test(want)) { const c = `/${name} ${want}`; const x = store.rec(entry.key); x.own = [...(x.own || []), c].slice(-6); store.put(entry.key, x); const s = await cloud.send({ env: e, id: r.id, text: c }); if (!s.error) change(entry.key, { [name]: want }); }
  }
  function begun(entry, prompt, opts) { // the session has the words: from here on it works, whatever becomes of this app
    const key = entry.key; change(key, { working: entry.live.startedAt, at: d.now() }); if (!opts.own) d.append(key, [store.say(key, prompt)]); if (entry.done) { stopThere(key); return; } entry.began = true; entry.live.phase = 'thinking'; entry.live.setup = ''; idle.delete(key); calm.delete(key); misses.delete(key); soon(key); d.pushLive(key);
    for (const it of d.takeQueue(key)) say(entry, it.prompt, true);
  }
  function say(entry, text, quiet) { // a message while it works: the session reads it after the step it is on
    if (entry.done || !entry.began) return null; const key = entry.key; const id = 'c' + d.now() + Math.random().toString(36).slice(2, 6); const e = env(store.rec(key).accountId); if (!e) return null; if (quiet) entry.live.said = [...entry.live.said, { id, text, at: d.now(), taken: false }]; expecting(key, text);
    entry.line = (entry.line || Promise.resolve()).then(() => cloud.send({ env: e, id: store.rec(key).id, text })).then((s) => { const m = entry.live.said.find((x) => x.id === id); if (m) entry.live.said = entry.live.said.filter((x) => x !== m); if (s.error) d.giveBack(key, text); else { d.append(key, [store.say(key, text)]); soon(key); } if (!entry.done) d.pushLive(key); }); return id;
  }
  const stopThere = (key) => { const r = store.rec(key); const e = env(r.accountId); return e && r.id ? cloud.send({ env: e, id: r.id, text: K.STOP_TEXT }) : Promise.resolve({ error: 'no session' }); };
  function stop(entry) { // the first time it is asked to stop; the second time the app stops waiting for that
    if (entry.done) return; const key = entry.key; if (entry.stopped || !entry.began) { if (entry.began) { change(key, { working: 0 }); d.note(key, 'You stopped watching this reply. If it still works in the cloud, its page on claude.ai can stop it.'); } d.finishRun(entry, { error: 'Stopped.' }); return; }
    entry.stopped = true; step(entry, 'Asked it to stop. It stops after the step it is on...'); stopThere(key).then((s) => { if (s.error && !entry.done) { entry.stopped = false; step(entry, 'It could not be reached to stop it. Try again, or stop it on claude.ai.'); } soon(key); });
  }

  // ---------- reading ----------
  // What came since the last look goes into the chat. The first look of a session goes back to its beginning. -> { got, more, entry } or null
  async function look(key) {
    const r0 = store.rec(key); const e = env(r0.accountId); if (!e || !r0.id) return null; let p = await cloud.page({ env: e, id: r0.id, after: r0.last, limit: 60 }); if (!p.error && !r0.last && p.more) { const newest = p; const rows = [...p.rows]; let first = p.first; for (let i = 0; i < 8 && p.more && first && !p.error; i += 1) { p = await cloud.page({ env: e, id: r0.id, before: first, limit: 100 }); if (!p.error) { rows.unshift(...p.rows); first = p.first; } } p = { rows, more: false, last: newest.last }; }
    const r = store.rec(key); if (r.id !== r0.id || r.last !== r0.last) return null; const entry = runs.get(key); const mine = entry && entry.cloud && !entry.done ? entry : null;
    if (p.error) { const n = (misses.get(key) || 0) + 1; misses.set(key, n); if (mine && n === 3) step(mine, 'It works in the cloud, but could not be read just now. Its page on claude.ai shows it.'); if (mine && n >= MISSES) { misses.delete(key); change(key, { working: 0 }); d.finishRun(mine, { error: 'Its cloud session could not be read for a while. Open its page on claude.ai to see how it stands.', detail: p.detail || '' }); } return null; }
    misses.delete(key); let long = null; if (p.rows.some((x) => x.who === 'assistant' && x.cut)) { const q = await cloud.page({ env: e, id: r.id, limit: 3 }); if (!q.error) long = q.rows.filter((x) => x.who === 'assistant').pop(); } // a long answer in full: a small page shows more of a row
    if (long) for (const x of p.rows) if (x.who === 'assistant' && x.cut && long.text.length > x.text.length && long.text.startsWith(x.text.slice(0, 400))) { x.text = long.text; x.cut = !!long.cut; }
    const now = store.rec(key); const got = K.take(now, p.rows); if (p.last) now.last = p.last; now.steps = (now.steps || 0) + got.steps; if (got.items.length) now.at = d.now(); store.put(key, now); if (got.items.length) { store.add(key, got.items, { model: now.model }); d.append(key, got.items); } calm.set(key, p.rows.length ? 0 : (calm.get(key) || 0) + 1); seen.set(key, d.now());
    if (got.end === 'ready') nudge.set(key, d.now() + NUDGE); else if (p.rows.length) nudge.delete(key); return { got, more: p.more, entry: mine };
  }
  function shown(key, x) { // the running reply, as it stands now
    const { got, entry } = x; if (!entry || entry.done) return; const live = entry.live; live.steps += got.steps; entry.reply = got.reply;
    if (got.end === 'end' || got.end === 'failed') { over(entry, got); return; } if (entry.stopped) { d.pushLive(key); return; }
    if (got.asks) { live.phase = 'setup'; live.setup = 'It asks you something, and only its page on claude.ai can take the answer. Click the cloud in the message box to open it.'; if (!entry.asked) { entry.asked = true; d.notify(key, 'asks: ' + got.asks.slice(0, 160)); } d.pushLive(key); return; }
    entry.asked = false; if (!got.items.length) { d.pushLive(key); return; } live.setup = ''; if (got.step) live.step = got.step; const last = got.items[got.items.length - 1]; live.running = last.role === 'tool' ? [{ name: last.name, detail: last.detail, id: last.id || '' }] : []; live.phase = live.running.length ? 'tool' : 'thinking'; d.pushLive(key);
  }
  function over(entry, got) {
    const key = entry.key; change(key, { working: 0, at: d.now() }); idle.set(key, 0); due.set(key, d.now() + (LOOK ? LOOK * 4 : IDLE[0])); const words = got.reply.trim(); const bad = got.end === 'failed' && !entry.stopped;
    d.finishRun(entry, entry.stopped ? { error: 'Stopped.' } : bad ? { error: d.isLimit(words) ? `${words}\nWhat it changed stays in its cloud session until the limit resets; then go on here, or bring it back.` : words.length && words.length < 400 ? words : 'It was stopped in the cloud, or it failed there. Its page on claude.ai says more.' } : {});
  }
  let busy = false;
  async function tick() {
    if (busy) return; busy = true;
    try {
      for (const key of store.keys()) {
        const r = store.rec(key); if (r.place !== 'cloud' || !r.id || held.has(key) || d.now() < (due.get(key) || 0) || !d.session(key)) continue; const open = d.open(key); const e = runs.get(key); const works = !!r.working || !!(e && e.cloud && !e.done);
        if (e && e.cloud && !e.began) continue; const n = idle.get(key); if (!works && !(n < (open ? IDLE_OPEN : IDLE_AWAY))) { due.set(key, d.now() + AWAY); continue; } // nothing is expected from it
        const x = await look(key); if (x) shown(key, x); if (x && x.more) { due.set(key, 0); continue; } if (!works && x && x.got.items.length) { if (x.got.end) d.news(key); else resume(key); idle.set(key, 0); } // it went on by itself, or you wrote to it elsewhere
        if (works && nudge.has(key) && d.now() >= nudge.get(key)) { nudge.delete(key); const env0 = env(r.accountId); if (env0) { await cloud.send({ env: env0, id: r.id, text: K.BEGIN_TEXT }); } }
        if (!works) idle.set(key, n + 1); const spoke = works && x && x.got.items.length && x.got.items[x.got.items.length - 1].role === 'assistant'; due.set(key, d.now() + (LOOK || (spoke ? SOON : works ? (open ? ((calm.get(key) || 0) > 4 ? CALM : OPEN) : d.shown() ? SHOWN : AWAY) : IDLE[Math.min(n + 1, IDLE.length - 1)])));
      }
    } finally { busy = false; }
  }
  function resume(key) { // it works there: after the app was closed, or because something else set it to work
    const r = store.rec(key); const acct = d.account(r.accountId); if (!acct || runs.has(key)) return; const entry = fresh(key, '', acct, { own: true, startedAt: r.working || d.now() }); entry.began = true; entry.live.phase = 'thinking'; entry.live.setup = ''; entry.reply = r.reply || ''; if (!r.working) change(key, { working: entry.live.startedAt }); runs.set(key, entry); soon(key, 1500); d.pushLive(key); d.pushSessions();
  }

  // ---------- back to this PC ----------
  // The files its session changed. -> null (no project, or it did nothing), { written, removed, both, keep }, or { error }.
  async function fetchFiles(entry) {
    const key = entry.key; let r = store.rec(key); if (!r.id || !r.start) return null; const e = env(r.accountId); if (!e) return { error: `${d.label(d.account(r.accountId) || { name: 'Its account' })} is not signed in.` };
    step(entry, 'Asking the cloud for the files it changed...'); await look(key); r = store.rec(key); if (!r.steps) return null; const s = await cloud.send({ env: e, id: r.id, text: K.packText(packScript(r.start.head)) }); if (s.error) return { error: s.error }; change(key, { packing: true }); // (should the app end now, what comes of this is not shown: cloudchat.js take)
    let rows = []; const t0 = d.now(); let last = store.rec(key).last; let pack = { missing: true }; while (d.now() - t0 < PACK_MS && !entry.done) {
      await wait(LOOK || 3000); const p = await cloud.page({ env: e, id: r.id, after: last, limit: 8 }); if (p.error) { if (d.now() - t0 > 60000) { pack = { error: p.error }; break; } continue; } if (p.last) last = p.last; rows = [...rows, ...p.rows]; const n = store.rec(key); n.last = last; store.put(key, n); pack = readPack(rows); if (!pack.missing) break; if (p.more) continue; if (rows.some((y) => y.who === 'end' || y.who === 'failed') && !p.rows.length) break;
    }
    change(key, { packing: false }); if (entry.done) return { error: 'You stopped it.' }; if (pack.tooMuch) return { error: `They are too much to come back this way (${pack.tooMuch} KB packed). Ask it to push its branch to GitHub, or open it on claude.ai.` }; const limit = rows.find((y) => y.who === 'assistant' && d.isLimit(y.text)); if (pack.missing) return { error: limit ? `Its account is out of usage, so it cannot hand them over yet: ${limit.text.trim().slice(0, 200)}` : 'The cloud did not hand them over. Try again in a moment.' }; if (pack.error) return pack;
    step(entry, 'Writing the files here...'); const keep = path.join(d.root(), 'cloud', 'kept', copy.refFor(key).split('/').pop()); if (!r.start.top) { return copy.unpack(path.join(d.root(), 'cloud', 'copies', 'no-project'), pack, d.outFolder(key)); }
    if (!fs.existsSync(r.start.top)) return { error: `The project's folder is gone: ${r.start.top}.` }; await d.checkpoint(key, r.start.top); const b = await copy.bringIn(r.start.top, r.start, pack, { keep }); if (b.error) return b; return { ...b, keep, top: r.start.top };
  }
  const wordsFor = (f) => { if (!f) return 'Back on this PC.'; const n = f.written.length + f.removed.length; const names = [...f.written, ...f.removed].slice(0, 6).join(', '); return (n ? `Back on this PC. ${plural(n, 'file')} changed in the cloud ${n === 1 ? 'is' : 'are'} now in ${f.top || f.folder}: ${names}${n > 6 ? `, and ${n - 6} more` : ''}.` : 'Back on this PC. It changed no files.') + (f.both.length ? ` ${plural(f.both.length, 'file')} changed here too in the meantime, so ${f.both.length === 1 ? 'it was' : 'they were'} left as ${f.both.length === 1 ? 'it is' : 'they are'} here: ${f.both.slice(0, 6).join(', ')}. Claude merges ${f.both.length === 1 ? 'it' : 'them'} with your next message.` : ''); };
  async function back(key, { files = true, stop: end = false } = {}) {
    if (key === 'new') { d.setDraft({ place: 'pc' }); return { ok: true }; } if (!away(key)) return { ok: true }; if (held.has(key)) return { error: 'It is on its way back already.' };
    const run = runs.get(key); if (run && run.cloud && !run.done) { if (!end) return { working: true, error: 'It is working in the cloud right now.' }; run.handle.stop(); if (!await ended(run, STOP_MS)) return { error: 'It has not stopped yet. Try again in a moment, or stop it on claude.ai.' }; }
    const r = store.rec(key); if (!r.id) { change(key, { place: 'pc', working: 0 }); d.pushPrefs(key); d.pushSessions(); return { ok: true }; } if (runs.has(key)) return { error: 'It is answering a message right now. Try again when that is done.' };
    held.add(key); const acct = d.account(r.accountId) || accountOf(key); const entry = fresh(key, '', acct, { own: true }); entry.handle = { stop: () => { entry.done = true; }, say: () => null, alive: () => !entry.done }; entry.live.setup = 'Bringing it back to this PC...'; runs.set(key, entry); d.pushLive(key); d.pushPrefs(key); d.pushSessions(); let got; try { got = files ? await fetchFiles(entry) : { error: 'They were left in the cloud.', left: true }; } catch (x) { got = { error: String((x && x.message) || x) }; }
    held.delete(key); entry.done = true; if (runs.get(key) === entry) runs.delete(key); const bad = got && got.error && !got.left; if (!bad) { copy.drop(r.start).catch(() => {}); change(key, { place: 'pc', working: 0, id: '', files: got, start: null, project: null, since: 0 }); d.note(key, got && got.left ? 'Back on this PC. What it changed in the project was left in its cloud session.' : wordsFor(got)); d.log(`cloud: chat ${key} came back`); }
    d.pushLive(key); d.pushPrefs(key); d.pushSessions(); d.pump(); return bad ? { error: got.error, canSkip: true, url: r.url } : { ok: true, files: got && !got.error ? { written: got.written.length, removed: got.removed.length, both: got.both.length } : null };
  }

  // ---------- what the other parts of the app ask ----------
  const NEWS = new Set(['user', 'assistant', 'tool', 'ask', 'answered', 'plan']);
  function newsFor(key, engine) { // for the one who answers here next: what happened there since it last spoke
    if (!store.has(key)) return ''; const r = store.rec(key); const items = store.items(key, (r.told || {})[engine] || 0).filter((i) => NEWS.has(i.role)); return items.length ? K.catchUp({ items, files: r.files, date: d.date }) : '';
  }
  function told(key, engine) { if (!store.has(key)) return; const r = store.rec(key); r.told = { ...(r.told || {}), [engine]: r.clock || d.now() }; store.put(key, r); }
  function forget(key) { if (!store.has(key)) return; const r = store.rec(key); copy.drop(r.start).catch(() => {}); store.remove(key); for (const m of [due, seen, idle, calm, misses, nudge]) m.delete(key); }

  // ---------- little memory left ----------
  // Windows says how much is free; under a tenth of it (1.5 GB of 16) twice in a row the window offers to move what works here.
  let lowNow = false; let count = 0; let sent = '';
  function memory() {
    const free = d.freeMb(); const total = d.totalMb(); const line = Math.min(2500, Math.max(900, total * 0.095)); count = free < line ? count + 1 : 0; if (count >= 2) lowNow = true; else if (free > line * 1.5) lowNow = false; const chats = lowNow ? d.liveHere().filter((c) => !cannot(c.key) && !away(c.key)) : [];
    const x = { low: lowNow, freeMb: Math.round(free / 100) * 100, totalMb: Math.round(total), chats }; const sig = JSON.stringify([x.low, x.low && x.freeMb, x.chats]); if (sig !== sent) { sent = sig; d.send('memory', x); }
  }

  d.handle('place-info', (_e, key, o) => info(String(key || ''), { folder: String((o && o.folder) || '') })); d.handle('place-ask', (_e, keys) => d.askMany((Array.isArray(keys) ? keys : []).map(String))); d.handle('place-cloud', (_e, key, o) => go(String(key || ''), o || {})); d.handle('place-pc', (_e, key, o) => back(String(key || ''), o || {}));
  d.handle('place-many', async (_e, keys) => { const out = []; for (const key of (Array.isArray(keys) ? keys : []).map(String).slice(0, 30)) out.push([key, await go(key, {})]); return { moved: out.filter(([, r]) => r.ok).length, errors: out.filter(([, r]) => r.error).map(([key, r]) => ({ key, error: r.error })) }; });
  d.handle('memory-now', () => { sent = ''; memory(); return true; }); d.every(() => { tick().catch((e) => d.log('cloud: a look failed: ' + String((e && e.message) || e))); }, LOOK || 1500); d.every(memory, LOOK ? 500 : 10000);
  return { away, state, start, back, go, info, newsFor, told, forget, store, items: (key, after) => (store.has(key) ? store.items(key, after) : []), at: (key) => (store.has(key) ? store.rec(key).at || 0 : 0), fileOf: (key) => (store.has(key) ? store.fileOf(key) : ''),
    // opened: you look at it, so the app does too; adopt: a new chat that begins there
    opened(key) { if (!away(key)) return; const next = Math.max(d.now(), (seen.get(key) || 0) + (LOOK || 15000)); if (!store.rec(key).working) idle.set(key, 0); if (!(due.get(key) < next)) due.set(key, next); }, adopt(key, o) { change(key, { place: 'cloud', project: o.project === undefined ? null : { top: o.project }, since: d.now() }); },
    again() { sent = ''; memory(); }, closing() { shut = true; }, started() { copy.prune(path.join(d.root(), 'cloud', 'copies')); for (const key of store.keys()) { const r = store.rec(key); if (r.pending) { change(key, { pending: '' }); if (d.session(key)) { d.giveBack(key, r.pending); d.note(key, 'The app was closed while your message was on its way to the cloud. It waits beside the message box ("Stashed").'); } } if (r.place === 'cloud' && r.id && r.working && d.session(key)) resume(key); } }, tick };
}
module.exports = { createCloudHub, PLACES };
