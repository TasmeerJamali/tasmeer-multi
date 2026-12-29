// Any chat to Claude's cloud, and back to this PC, at any time (Dec 29, 2026). Tasmeer: "my pc turns into blue screen because of the ram usage,
// i asked you to build me a solution that allows me anytime to switch that onto the cloud". A chat has a place, "pc" or "cloud", set with the
// switch in the message box (src/ui/place.js). In the cloud its programs here are ended; each message goes to a cloud session of the chat's own
// Claude account, which got the chat's words and the exact state of one project; the answers are read into the same chat. Back here, the files
// it changed are written into the project's folder, and Claude (or GPT) here is told what happened there.
//   src/cloudchat.js   the words, the store, what a page of a session means      src/cloudcopy.js   the project's files, there and back
//   src/cloud.js       Claude Code's own cloud commands                          src/projhub.js     the workers of a project have their own switch
// `d` is what the hub gives it (src/hub/index.js startCloudHub). A reply there is a run like any other for the window (entry.cloud): the list, the
// notices and the queue treat it so; but closing the app, an update or keeping the PC awake do not wait for it. Nothing here can end a session:
// Stop asks it to stop. Neither words nor files ever go to the log.
// Rules this file lives by: what you typed is sent, given back, or kept until one of the two (pending); one thing at a time with a session
// (inLine), one start at a time from a folder (inLane); a failed look is a failure, never "nothing new"; nothing is written over newer work.
const fs = require('fs');
const path = require('path');
const K = require('./cloudchat');
const { packScript, readPack, MAX_PARTS, FEW_PARTS } = require('./cloudcopy');

const FRESH = 45000; const FIRST = 7000; const SOON = 3500; const OPEN = 12000; const SHOWN = 40000; const AWAY = 90000; // how often a working chat is read: soon after a message or an answer, open in the window, else, and with the window away (each reading is a run of 2 seconds)
const CALM = 25000; // ... and when several looks in a row brought nothing new
const IDLE = [60000, 2 * 60000, 5 * 60000, 10 * 60000]; const IDLE_OPEN = 40; const IDLE_AWAY = 3; // a session can go on by itself (its own helper ends), and you can write to it on your phone: some looks after a reply, more while its chat is open
const SAFE = 4 * 60000; const SAFE_KEEP = 5; // a session's machine is paused when it rests and can be taken away later, with the files that are only there: so a copy of them comes here once it has rested this long
const SAFE_GAP = 5; const SAFE_LARGE = 15; // in rests: 20 minutes between two copies, an hour of rest before a large one (each is a turn of the session, on your plan)
// The pause before the next look at a working chat. One that says nothing is looked at less and less (Dec 29, 2026: ten hours, every 25 seconds, for nothing).
const pauseOf = ({ open, shown, calm, talks, quiet, asks }) => (asks ? 120000 : quiet > 3600000 ? 600000 : quiet > 600000 ? 120000 : talks ? SOON : open ? (calm > 4 ? CALM : OPEN) : shown ? SHOWN : AWAY);
const MISSES = 12; const NUDGE = 60000; const STOP_MS = 120000; const PACK_MS = 6 * 60000;
const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`; const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function createCloudHub(d) {
  const { store, cloud, copy, runs } = d; const LOOK = d.lookMs || 0; const REST = d.safeMs || SAFE; // (tests look all the time)
  // by chat: when to look next, the last look, looks since it rests, looks in a row that brought nothing, looks that failed, when to ask again
  // for its first word; chats on their way back, chats whose files are being copied here, chats that were deleted
  const due = new Map(); const seen = new Map(); const idle = new Map(); const calm = new Map(); const misses = new Map(); const nudge = new Map(); const held = new Set(); const saving = new Set(); const gone = new Set(); let shut = false;
  const chain = (map) => (k, work) => { const p = (map.get(k) || Promise.resolve()).then(work, work); const end = p.catch(() => {}); map.set(k, end); end.then(() => { if (map.get(k) === end) map.delete(k); }); return p; };
  const lines = new Map(); const inLine = chain(lines); const lanes = new Map(); const inLane = chain(lanes);
  const step = (entry, words) => { if (entry.done) return; entry.live.phase = 'setup'; entry.live.setup = words; d.pushLive(entry.key); };
  const soon = (key, ms = FIRST) => due.set(key, d.now() + (LOOK ? Math.min(LOOK, ms) : ms));
  const ended = async (entry, ms) => { const t0 = d.now(); while (!entry.done && d.now() - t0 < ms) await wait(50); return entry.done; };
  const change = (key, x) => { const r = Object.assign(store.rec(key), x); if (!gone.has(key)) store.put(key, r); return r; };
  const env = (id) => { const a = d.account(id); return a && d.signedIn(a) ? d.envFor(a) : null; };
  const nameOf = (id) => { const a = d.account(id); return a ? d.label(a) : 'Its account'; };
  const away = (key) => store.has(key) && store.rec(key).place === 'cloud';
  const askOnly = (p) => (p.mode === 'ask' ? 'ask' : 'work');

  // ---------- which chats, which account ----------
  // A session is on claude.ai for everyone who signs in with its login, with the whole conversation. Tasmeer's work logins are shared: "i wanna keep
  // it secret and to myself ... make sure this doesnt happens that my chat suddenly appears on there" (Dec 29, 2026). So chats go there with ONE login
  // only, the one the user named as used by nobody else. Until one is named nothing goes, and no other is ever taken.
  const plan = (a) => (a && a.engine === 'claude' && !a.byok ? a : null); const ownLogin = () => plan(d.account(d.own()));
  const NAME = 'Pick the login that only you use first (the switch in the message box of a chat): everyone who signs in with a login sees its chats on claude.ai.';
  function name(id) { const a = plan(d.account(id)); if (!a) return { error: "Only a Claude login with a plan can go to Claude's cloud." }; d.own(a.id); return { ok: true }; }
  const open2 = (key, r) => (!r.id || r.accountId === d.own() ? '' : lost.has(key) ? ' It is no longer on claude.ai for anybody.' : ` Everyone who signs in with ${nameOf(r.accountId)} can still open its session on claude.ai. Delete it there (the ⋯ menu, Delete): ${r.url}`); const lost = new Set(); // lost: chats whose session was deleted there
  const accountOf = (key) => ownLogin() || plan(d.account(d.prefsOf(key).accountId)) || d.claude(); // (without a named one only for its name in the window: deliver() and go() let nothing pass)
  function cannot(key) { // '' when it can go there; 'no' when the switch has nothing to say; else why
    if (key === 'new') return plan(d.account(d.draft().accountId)) && !d.draft().projectId ? '' : 'no'; // you picked GPT, Gemini or a key: that one answers; the lead of a project stays here
    const s = d.session(key); if (!s || (s.engine !== 'claude' && s.engine !== 'mixed') || d.side(key)) return 'no'; const part = d.part(key); if (part === 'worker') return 'no';
    if (part === 'lead') return "This chat leads a project: its workers need it on this PC. They can work in Claude's cloud: use the switch at the foot of a task.";
    return accountOf(key) ? '' : "Claude's cloud needs a Claude account with a plan. Add one under Accounts.";
  }
  function state(key) { // what the switch shows; it goes to the window with the chat's other settings
    if (key === 'new') { const x = d.draft(); return { can: !cannot(key), why: '', always: d.always(), place: ownLogin() && (x.place || (d.always() ? 'cloud' : 'pc')) === 'cloud' ? 'cloud' : 'pc', project: x.cloudProject, url: '', busy: '' }; }
    const why = cannot(key); const r = store.rec(key); return { can: !why, why: why === 'no' ? '' : why, place: r.place, project: r.project ? r.project.top : undefined, url: r.place === 'cloud' ? r.url : '', busy: held.has(key) ? 'back' : '' };
  }

  // ---------- the panel ----------
  const sizes = new Map(); const offered = new Set(); // offered: the folders the panel listed; only those can go along
  async function sized(top) { const l = await copy.look(top); if (!l.top) return null; let s = sizes.get(l.top); if (!s || d.now() - s.at > 10 * 60000) { s = { at: d.now(), is: await copy.measure(l.top) }; sizes.set(l.top, s); } offered.add(l.top); return { ...l, ...s.is }; }
  const rank = (key) => { const files = key === 'new' ? [] : d.filesOf(key); const cwd = key === 'new' ? d.draft().cwd : d.folderOf(key); return K.rank({ files, cwd, skip: d.skip() }).slice(0, 5); }; const guesses = (key) => rank(key).map((x) => x.top);
  // A folder full of files git was never told about is mostly the place where several projects lie: one beside it that counts a quarter as much goes first.
  const sorted = (l) => (l.length > 1 && l[0].many && !l[1].many && l[1].n >= l[0].n / 4 ? [l[1], l[0], ...l.slice(2)] : l); const PART = 0.2; // from this share on a second project is said: only one can go along
  async function order(key) { const l = rank(key); if (l.length > 1) { const [a, b] = await Promise.all(l.slice(0, 2).map((x) => copy.look(x.top).catch(() => ({})))); l[0].many = a.many; l[1].many = b.many; } return sorted(l).map((x) => x.top); }
  const stands = (key) => { const r = store.rec(key); if (r.place !== 'cloud' || !r.id) return null; if (lost.has(key)) return { asks: false, tool: '', ms: d.now() - (r.heard || r.at || d.now()), gone: true }; return r.open ? K.quiet(r, d.now()) : null; }; // it works there, and has not said a word for too long
  async function info(key, { folder = '' } = {}) { // folder: one you picked yourself, added to the list
    const why = cannot(key); if (why) return { error: why === 'no' ? 'This chat cannot go to the cloud.' : why };
    const r = key === 'new' ? { project: d.draft().cloudProject === undefined ? null : { top: d.draft().cloudProject } } : store.rec(key); const ranks = rank(key); const nOf = (top) => (ranks.find((x) => path.relative(x.top, top) === '') || { n: 0 }).n; const most = Math.max(1e-9, ...ranks.map((x) => x.n)); const tops = ranks.map((x) => x.top); if (r.project && r.project.top && !tops.includes(r.project.top)) tops.unshift(r.project.top);
    const mine = folder ? await sized(folder).catch(() => null) : null; if (mine && !tops.includes(mine.top)) tops.unshift(mine.top);
    const note = folder && !mine ? 'That folder is not a git project, so its files cannot go along. In a terminal, "git init" and a first commit make it one.' : mine && mine.tooBig ? `${mine.name} is too big to go along, also without its pictures and videos: ${mine.mb} MB, and Claude's cloud takes ${copy.MAX_MB}.` : '';
    const projects = sorted((await Promise.all(tops.map((t) => sized(t).catch(() => null)))).filter(Boolean).map((p) => ({ ...p, n: nOf(p.top), share: nOf(p.top) / most }))); const st = key === 'new' ? null : stands(key); const fits = projects.find((p) => !p.tooBig); const run = runs.get(key); const a = ownLogin();
    return { ...(folder ? { picked: mine && !mine.tooBig ? mine.top : undefined, note } : {}), place: key === 'new' ? state(key).place : r.place, projects, project: r.project ? r.project.top : fits ? fits.top : '', own: a ? { id: a.id, label: d.label(a) } : null, logins: d.logins().map((x) => ({ id: x.id, label: d.label(x), in: !!d.signedIn(x) })), login: r.place === 'cloud' && r.accountId ? { label: nameOf(r.accountId), own: r.accountId === d.own() } : null,
      working: run && !run.done ? (run.cloud ? 'cloud' : 'pc') : d.helpers(key) > 0 ? 'pc' : '', commands: key === 'new' || r.place === 'cloud' ? 0 : d.commands(key), url: r.url || '', since: r.since || 0, steps: r.steps || 0, uses: key === 'new' || r.place === 'cloud' ? [] : K.usesOf({ files: d.filesOf(key) }), still: st && { gone: !!st.gone, asks: st.asks, tool: st.tool, since: d.now() - st.ms, steps: r.steps || 0 }, mode: (key === 'new' ? d.draft().mode : d.prefsOf(key).mode) || 'full', safeAt: r.safe && r.safe.touched === r.touched ? r.safe.at : 0, freeMb: Math.round(d.freeMb()), totalMb: Math.round(d.totalMb()) };
  }

  // ---------- to the cloud ----------
  async function go(key, { project, always, login } = {}) { // login: "only I use this one"
    if (login) { const x = name(String(login)); if (x.error) return x; } if (!ownLogin()) return { error: NAME, login: true };
    if (project && !offered.has(project) && !guesses(key).includes(project)) return { error: 'Pick the project in the list, or add its folder there first.' };
    if (key === 'new') { if (always !== undefined) d.always(!!always); d.setDraft({ place: 'cloud', ...(project !== undefined ? { cloudProject: String(project || '') } : {}) }); return { ok: true }; }
    const why = cannot(key); if (why) return { error: why === 'no' ? 'This chat cannot go to the cloud.' : why }; if (away(key)) return { ok: true };
    if (d.elsewhere(key)) return { error: 'Another app (a terminal or the Claude app) is answering in this chat right now. Wait until it is done there, then move it.' }; if (held.has(key)) return { error: 'It is on its way back to this PC. Wait a moment.' };
    const a = ownLogin(); if (!d.signedIn(a)) return { error: `${d.label(a)} is not signed in. Sign in first (right-click it under Accounts).` };
    const old = store.rec(key); if (old.files && !old.filesTold && old.files.both && old.files.both.length) return { error: `${plural(old.files.both.length, 'file')} changed here and in the cloud and ${old.files.both.length === 1 ? 'is' : 'are'} not merged yet: ${old.files.both.slice(0, 5).join(', ')}. Send a message here first: Claude merges ${old.files.both.length === 1 ? 'it' : 'them'}. Then move the chat.` };
    gone.delete(key); change(key, { place: 'cloud', project: project === undefined ? null : { top: String(project || '') }, from: d.prefsOf(key).accountId || '', since: d.now(), id: '', url: '', last: '', start: null, safe: null, steps: 0, touched: 0, working: 0, packing: false, stillThere: false }); if (d.prefsOf(key).accountId !== a.id) d.setAccount(key, a.id);
    const run = runs.get(key); const replies = !!(run && !run.cloud && !run.done); const busy = replies || d.helpers(key) > 0;
    if (replies) { run.movedThere = true; if (run.handle) run.handle.stop(); await ended(run, 10000); if (!run.done) { run.movedThere = false; change(key, { place: 'pc' }); d.pushPrefs(key); return { error: 'Its reply here could not be stopped. Press Stop, then try again.' }; } }
    d.endHere(key); d.log(`cloud: chat ${key} goes there${busy ? ', in the middle of its work' : ''}`); d.pushPrefs(key); d.pushSessions();
    if (busy && !runs.has(key)) start(key, K.CARRY_TEXT, { own: true, ...(replies ? { from: run.from, reportBack: run.reportBack, hop: run.hop, message: run.message, schedule: run.schedule, unattended: run.unattended } : {}) }); return { ok: true, carries: busy }; // who asked for the reply gets the one from there
  }
  // A message for a chat that is there: a run for the window at once; the session gets the words, or is made first.
  function fresh(key, prompt, acct, opts) {
    const live = { user: opts.own ? '' : prompt, text: '', thinking: '', phase: 'setup', setup: "Sending it to Claude's cloud...", prep: '', account: d.label(acct), engine: 'claude', cloud: true, error: null, suggest: null, startedAt: opts.startedAt || d.now(), step: null, running: [], sub: null, steps: 0, subSteps: 0, said: [], from: opts.from ? { key: opts.from.key, title: opts.from.title } : null, moved: null };
    const entry = { live, key, acct, p: d.prefsOf(key), cwd: '', from: opts.from || null, reportBack: !!opts.reportBack, hop: opts.hop || 0, message: opts.message || '', reply: '', waiters: [], done: false, tried: [], cloud: true, schedule: opts.schedule || null, unattended: !!(opts.unattended || opts.from || opts.schedule) };
    entry.handle = { stop: () => stop(entry), say: (text) => say(entry, text), alive: () => !entry.done }; return entry;
  }
  function start(key, prompt, opts = {}) {
    const acct = accountOf(key); if (!acct) return { error: "Claude's cloud needs a Claude account with a plan." }; const entry = fresh(key, prompt, acct, opts); if (!opts.own) change(key, { pending: prompt }); runs.set(key, entry); d.pushLive(key); d.pushSessions();
    entry.work = inLine(key, () => deliver(entry, prompt, opts)).catch((e) => ({ error: 'It could not be sent: ' + String((e && e.message) || e) })).then((r) => {
      if (shut) return r; if (store.rec(key).pending === prompt) change(key, { pending: '' }); // (the app is closing: the words are given back at the next start)
      if (r && r.error) { if (!opts.own && !opts.waits) d.giveBack(key, prompt); if (!entry.done) d.finishRun(entry, { error: r.error, detail: r.detail || '' }); } return r;
    }); return { entry };
  }
  const STOPPED = { error: 'Stopped.' };
  async function deliver(entry, prompt, opts) {
    const key = entry.key; if (entry.done) return STOPPED; if (!plan(d.account(d.prefsOf(key).accountId))) return { error: "The account you picked answers only on this PC. Bring the chat back first (the switch in the message box), or pick a Claude account with a plan." }; if (!ownLogin()) return { error: NAME }; if (d.prefsOf(key).accountId !== d.own()) return { error: `In Claude's cloud a chat goes only with ${d.label(ownLogin())}, the login only you use. Bring this one back to this PC (the switch in the message box) to go on with ${nameOf(d.prefsOf(key).accountId)}.` }; let r = store.rec(key); const e = env(entry.acct.id); if (!e) return { error: `${d.label(entry.acct)} is not signed in. Sign in, then send it again.` };
    if (r.id && r.accountId !== entry.acct.id) { // another account answers now, and a session belongs to its login: what it changed comes home first, then a new one starts from there
      const b = await fetchFiles(entry); if (b && b.error) return { error: `This chat's session belongs to ${nameOf(r.accountId)}, and what it changed could not be fetched: ${b.error} Pick that account again to go on there.` };
      if (b && b.both.length) { home(key, b); return { error: `The chat is back on this PC: ${plural(b.both.length, 'file')} changed here and in the cloud. Send your message again, and Claude merges ${b.both.length === 1 ? 'it' : 'them'} first.` }; }
      if (b && b.written.length + b.removed.length) d.note(key, `Another account answers now, so a new cloud session takes over. ${plural(b.written.length + b.removed.length, 'file')} the old one changed ${b.written.length + b.removed.length === 1 ? 'is' : 'are'} in ${b.top || b.folder}.${open2(key, r)}`); else if (open2(key, r)) d.note(key, 'A new cloud session takes over.' + open2(key, r)); r = change(key, { id: '', url: '', start: null, safe: null, steps: 0, touched: 0 });
    }
    if (entry.done) return STOPPED; if (!r.id) return begin(entry, prompt, opts, e);
    if (d.now() - (seen.get(key) || 0) > (LOOK || FRESH)) { await readUp(key); r = store.rec(key); } // what it wrote while nobody looked belongs before your new words
    await settle(entry, r, e); if (entry.done) return STOPPED; r = store.rec(key); entry.late = !!r.open; const text = modeLine(r, entry.p) + prompt; expecting(key, text); const s = await cloud.send({ env: e, id: r.id, text });
    if (s.error) { change(key, { sent: store.rec(key).sent.slice(0, -1) }); if (/session not found:|is archived and cannot accept/i.test(s.detail || '')) return { error: 'Its cloud session takes no more messages: it was archived or deleted on claude.ai. Bring the chat back to this PC, then move it there again: a new session takes over.' }; return s; }
    if (gone.has(key)) { await cloud.send({ env: e, id: r.id, text: K.STOP_TEXT }); return STOPPED; } change(key, { mode: askOnly(entry.p) }); await begun(entry, prompt, opts); return { ok: true };
  }
  const expecting = (key, text) => { const r = store.rec(key); K.expect(r, text); store.put(key, r); };
  const modeLine = (r, p) => (askOnly(p) === (r.mode || 'work') ? '' : askOnly(p) === 'ask' ? '[Tasmeer Multi: the user set this chat to "Ask only". From now on read and answer, but change no files.]\n\n' : '[Tasmeer Multi: the user took "Ask only" back: you may change files again.]\n\n');
  async function begin(entry, prompt, opts, e) {
    const key = entry.key; const picked = store.rec(key).project; const talk = d.talkOf(key); const model = d.modelOf(entry.p, entry.acct); const effort = d.effortOf(entry.p, entry.acct); const copies = path.join(d.root(), 'cloud', 'copies'); let failed = null; let made = null;
    const ranks = rank(key); const most = Math.max(1e-9, ...ranks.map((x) => x.n)); const uses = K.usesOf({ files: d.filesOf(key) });
    for (const top of [...(picked ? [picked.top] : await order(key)), ''].filter((t, i, l) => l.indexOf(t) === i)) { // '' is no project; one you picked goes along, or nothing goes
      const dir = path.join(copies, top ? copy.folderFor(top) : 'no-project'); const lane = top || dir; if (lanes.has(lane)) step(entry, 'Waits for another chat that is being moved...');
      const r = await inLane(lane, async () => { // the copy is this chat's until its session is made from it
        if (entry.done) return STOPPED; step(entry, 'Saving the state of the project...'); const m = top ? await copy.make(top, dir, { ref: copy.refFor(key), touched: () => K.touchedIn({ files: [...d.filesOf(key), ...(store.has(key) ? [store.fileOf(key)] : [])], top, text: prompt }) }) : await copy.empty(dir); if (m.error) return { error: m.error, next: true }; if (entry.done) return STOPPED; if (top) m.name = (await copy.look(m.top)).name;
        step(entry, m.upload && m.mb >= 15 ? `Sending ${m.mb} MB to Claude's cloud...` : "Starting in Claude's cloud..."); const h = K.handover({ ...talk, rules: d.rulesOf(entry.acct), prompt, project: m.top ? m : null, uses, others: ranks.filter((x) => x.n >= most * PART && (!m.top || path.relative(x.top, m.top) !== '')).map((x) => ({ name: path.basename(x.top), top: x.top })), mode: entry.p.mode, date: d.date, redact: d.redact });
        const s = await cloud.start({ env: e, cwd: m.dir, text: h.start, name: d.titleOf(key), model, effort, upload: m.upload, ms: 90000 + (m.mb || 0) * 3000, ask: async () => true }); return s.error ? s : { s, m, h }; // (the two questions are about the app's own copy, and the button in the panel was your yes to them)
      });
      if (r.s) { made = r; break; } failed = r; if (!r.next || (picked && top)) break;
    }
    if (!made) return failed.next && picked ? { error: `${failed.error} Click "Claude's cloud" in the message box to send another project, or only the conversation.` } : failed;
    const { s, m, h } = made; if (h.more) { let q = await cloud.send({ env: e, id: s.id, text: h.more }); if (q.error) { await wait(1500); q = await cloud.send({ env: e, id: s.id, text: h.more }); } if (q.error) return q; } // the session counts only once it has the whole chat
    if (gone.has(key)) { await cloud.send({ env: e, id: s.id, text: K.STOP_TEXT }); return STOPPED; }
    const { dir, upload, ...state0 } = m; change(key, { id: s.id, url: s.url, accountId: entry.acct.id, start: state0, last: '', sent: [], own: [], answers: 0, open: true, turn: false, shown: false, lastEnd: '', hush: '', ready: !!h.more, got: false, packing: false, packSeen: false, hold: [], mixed: -1, waits: [], heard: d.now(), steps: 0, touched: 0, safe: null, model, effort, mode: askOnly(entry.p), files: null, filesTold: false, reply: '', asks: '' }); seen.set(key, d.now()); d.pushPrefs(key);
    d.note(key, `${talk.items.length || talk.summary ? 'Moved to' : 'Started in'} Claude's cloud${m.top ? ` with the project ${m.name}${m.branch ? ` (${m.branch})` : ''}${m.changed ? ` and its ${plural(m.changed, 'changed file')}` : ''}` : ', without a project'}.${m.many ? ` Git does not know ${m.many.toLocaleString('en-US')} files of it yet: ${m.went ? `only the ${m.went} this chat worked on went along` : 'this chat worked on none of them, so they stay on this PC'}.` : m.left ? ` ${plural(m.left, 'new file')} ${m.left === 1 ? 'stays' : 'stay'} on this PC: over 25 MB, or a link.` : ''}${m.keys && m.keys.length ? ` ${plural(m.keys.length, 'file')} ${m.keys.length === 1 ? 'stays on this PC, because it seems to hold' : 'stay on this PC, because they seem to hold'} keys or a login: ${K.some(m.keys, 5)}.` : ''}${m.big ? ` ${K.large(m.big.n)} (${m.big.mb} MB) ${m.big.n === 1 ? 'stays' : 'stay'} on this PC, because the cloud takes only so much.` : ''}${opts.own ? ' It carries on there from where it was.' : ''}`);
    await begun(entry, prompt, opts); if (!entry.done) step(entry, 'Its machine in the cloud is starting...'); return { ok: true };
  }
  async function settle(entry, r, e) { // another model or effort was picked for the chat: the session takes them as Claude Code does, by a command
    const model = d.modelOf(entry.p, entry.acct); const effort = d.effortOf(entry.p, entry.acct);
    for (const [name, want] of [['model', model], ['effort', effort]]) if (want && want !== (r[name] || '') && /^[\w.[\]-]+$/.test(want)) { const c = `/${name} ${want}`; const x = store.rec(entry.key); x.own = [...(x.own || []), c].slice(-6); store.put(entry.key, x); const s = await cloud.send({ env: e, id: r.id, text: c }); if (!s.error) change(entry.key, { [name]: want }); }
  }
  function begun(entry, prompt, opts) { // the session has the words: from here on it works, whatever becomes of this app. -> what the next message has to wait for
    const key = entry.key; if (!opts.own) d.append(key, [store.say(key, prompt)]); for (const m of [idle, calm, misses]) m.delete(key); soon(key);
    if (entry.done) { change(key, { working: 0, at: d.now() }); idle.set(key, 0); return stopThere(key); } // you pressed Stop while it was on its way
    change(key, { working: entry.live.startedAt, at: d.now(), heard: d.now(), open: true }); entry.began = true; entry.live.phase = 'thinking'; entry.live.setup = ''; d.pushLive(key); for (const it of d.takeQueue(key)) say(entry, it.prompt, true); return null;
  }
  function say(entry, text, quiet) { // a message while it works: the session reads it after the step it is on
    if (entry.done || !entry.began || store.rec(entry.key).accountId !== d.own()) return null; const key = entry.key; const e = env(store.rec(key).accountId); if (!e) return null; const id = 'c' + d.now() + Math.random().toString(36).slice(2, 6);
    if (quiet) entry.live.said = [...entry.live.said, { id, text, at: d.now(), taken: false }]; const mine = { id, text }; change(key, { saying: [...(store.rec(key).saying || []), mine] }); // (kept until it is sent or given back)
    entry.late = true; inLine(key, () => { const r = store.rec(key); const p = d.prefsOf(key); const words = modeLine(r, p) + text; expecting(key, words); return cloud.send({ env: e, id: r.id, text: words }).then((s) => { if (!s.error) change(key, { mode: askOnly(p), open: true }); return s; }); }).then((s) => {
      if (shut && s.error) return; change(key, { saying: (store.rec(key).saying || []).filter((x) => x.id !== id) }); entry.live.said = entry.live.said.filter((x) => x.id !== id); if (s.error) d.giveBack(key, text); else if (!gone.has(key)) { entry.late = true; d.append(key, [store.say(key, text)]); soon(key); } if (!entry.done) d.pushLive(key);
    }); return id;
  }
  // (in line like every message: what you write after Stop must not get there before it)
  const stopThere = (key) => { const r = store.rec(key); const e = env(r.accountId); return e && r.id ? cloud.send({ env: e, id: r.id, text: K.STOP_TEXT }) : Promise.resolve({ error: 'no session' }); };
  function stop(entry) { // the first time it is asked to stop; the second time the app stops waiting for that
    if (entry.done) return; const key = entry.key; if (!entry.began) { d.finishRun(entry, { error: 'Stopped.' }); return; }
    if (entry.stopped) { giveUp(entry); return; } entry.stopped = true; const sent = inLine(key, () => stopThere(key)); if (stands(key)) { giveUp(entry); return; } // it will not read that
    step(entry, 'Asked it to stop. It stops after the step it is on...'); sent.then((s) => { if (s.error && !entry.done) { entry.stopped = false; step(entry, 'It could not be reached to stop it. Try again, or stop it on claude.ai.'); } soon(key); });
  }

  function giveUp(entry) { const key = entry.key; const q = stands(key); change(key, { working: 0 }); idle.set(key, 0); soon(key, IDLE[0]); d.note(key, q ? 'It stands still in the cloud and does not react, so this chat no longer waits for it. Bring it back to this PC with the cloud in the message box, or open its page on claude.ai.' : 'You stopped watching this reply. If it still works in the cloud, its page on claude.ai can stop it.'); d.finishRun(entry, { error: 'Stopped.' }); }
  const long = (ms) => (ms < 5400000 ? plural(Math.max(1, Math.round(ms / 60000)), 'minute') : plural(Math.round(ms / 3600000), 'hour'));
  function still(entry, q) { // it says nothing: then the chat says that, and not "Thinking"
    const words = q.asks ? `It stands still: ${q.tool} waits for an OK that only its page on claude.ai can give. Click the cloud in the message box to bring the chat back, or to open that page.` : `Nothing new from it for ${long(q.ms)}. It is at something long, or it waits for an OK on its page on claude.ai. Click the cloud in the message box to open that page, or to bring the chat back.`;
    if (entry.live.setup !== words) step(entry, words); if (!entry.asked && (q.asks || q.ms > 1800000)) { entry.asked = true; d.notify(entry.key, q.asks ? 'stands still in the cloud: it waits for an OK' : `stands still in the cloud: nothing new for ${long(q.ms)}`); }
  }

  // ---------- reading ----------
  // What came since the last look goes into the chat. The first look of a session goes back to its beginning.
  // -> { got, more, rows, entry } | { none } (no session) | { again } (someone else looked meanwhile) | { failed, out } (out: not signed in)
  async function look(key) {
    const r0 = store.rec(key); if (!r0.id) return { none: true }; const e = env(r0.accountId); if (!e) return { failed: `${nameOf(r0.accountId)} is not signed in, so the app cannot look at its cloud session.`, out: true };
    let p = await cloud.page({ env: e, id: r0.id, after: r0.last, limit: 60 }); if (!p.error && !r0.last && p.more) { const newest = p.last; const rows = [...p.rows]; let first = p.first; for (let i = 0; i < 30 && p.more && first && !p.error; i += 1) { p = await cloud.page({ env: e, id: r0.id, before: first, limit: 100 }); if (!p.error) { rows.unshift(...p.rows); first = p.first; } } if (!p.error) p = { rows, more: false, last: newest }; }
    if (p.error && /requested resource was not found/i.test(p.detail || '')) lost.add(key); else if (!p.error) lost.delete(key);
    if (p.error) return { gone: lost.has(key), failed: p.error, detail: p.detail || '', out: /not signed in/i.test(p.error) }; let long = null; if (p.rows.some((x) => x.who === 'assistant' && x.cut)) { const q = await cloud.page({ env: e, id: r0.id, limit: 3 }); if (!q.error) long = q.rows.filter((x) => x.who === 'assistant').pop(); } // a long answer in full: a small page shows more of a row
    if (long) for (const x of p.rows) if (x.who === 'assistant' && x.cut && long.text.length > x.text.length && long.text.startsWith(x.text.slice(0, 400))) { x.text = long.text; x.cut = !!long.cut; }
    const now = store.rec(key); if (gone.has(key) || now.id !== r0.id) return { none: true }; if (now.last !== r0.last) return { again: true }; const got = add(key, now, p.rows, p.last); calm.set(key, p.rows.length ? 0 : (calm.get(key) || 0) + 1); seen.set(key, d.now()); misses.delete(key);
    if (got.ready) nudge.set(key, d.now() + NUDGE); else if (p.rows.length) nudge.delete(key); const entry = runs.get(key); return { got, more: p.more, rows: p.rows.length, entry: entry && entry.cloud && !entry.done ? entry : null };
  }
  function add(key, rec, rows, last) { // rows into the chat, and how far it was read: written in one go, so that nothing is shown twice or never
    const got = K.take(rec, rows); if (rows.length) rec.heard = d.now(); if (last) rec.last = last; rec.steps = (rec.steps || 0) + got.steps; if (got.items.length) rec.at = d.now(); store.put(key, rec); if (got.items.length) { store.add(key, got.items, { model: rec.model }); d.append(key, got.items); } return got;
  }
  async function readUp(key) { for (let i = 0; i < 60; i += 1) { const x = await look(key); if (x.again) { await wait(150); continue; } if (x.none || x.failed || !x.more) return x; } return { failed: 'It wrote too much to read at once. Try again in a moment.' }; } // everything it has written until now
  function shown(key, x) { // the running reply, as it stands now
    const { got, entry } = x; if (!entry || !entry.began) return; const live = entry.live; live.steps += got.steps; if (got.items.length) entry.reply = got.reply;
    if (x.more) { d.pushLive(key); return; } if (entry.over) { const was = entry.over; entry.over = null; if (!x.rows) { over(entry, was); return; } } // nothing followed: that end was the end
    if (got.end === 'end' && entry.late && !entry.stopped) { entry.late = false; entry.over = got; soon(key, SOON); d.pushLive(key); return; } // you wrote while it worked: that may get an answer of its own right after this one
    if (got.end === 'end' || got.end === 'failed') { over(entry, got); return; } const q = got.items.length ? null : stands(key); if (entry.stopped) { if (q) giveUp(entry); else d.pushLive(key); return; }
    if (got.asks) { live.phase = 'setup'; live.setup = 'It asks you something, and only its page on claude.ai can take the answer. Click the cloud in the message box to open it.'; if (!entry.asked) { entry.asked = true; d.notify(key, 'asks: ' + got.asks.slice(0, 160)); } d.pushLive(key); return; }
    if (q) { still(entry, q); return; } if (!got.items.length) { d.pushLive(key); return; } entry.asked = false; live.setup = ''; if (got.step) live.step = got.step; const last = got.items[got.items.length - 1]; live.running = last.role === 'tool' ? [{ name: last.name, detail: last.detail, id: last.id || '' }] : []; live.phase = live.running.length ? 'tool' : 'thinking'; d.pushLive(key);
  }
  function over(entry, got) {
    const key = entry.key; change(key, { working: 0, at: d.now() }); idle.set(key, 0); soon(key, IDLE[0]); if (LOOK) due.set(key, d.now() + LOOK * 4); const words = got.reply.trim(); const bad = got.end === 'failed' && !entry.stopped;
    d.finishRun(entry, entry.stopped ? { error: 'Stopped.' } : bad ? { error: d.isLimit(words) ? `${words}\nWhat it changed stays in its cloud session until the limit resets; then go on here, or bring it back.` : words.length && words.length < 400 ? words : 'It was stopped in the cloud, or it failed there. Its page on claude.ai says more.' } : {});
  }
  function missed(key, x) { // a look failed: it still works there, but nobody can see it
    const entry = runs.get(key); const mine = entry && entry.cloud && entry.began && !entry.done ? entry : null; const n = (misses.get(key) || 0) + 1; misses.set(key, n); if (!mine) return; if (x.gone) { misses.delete(key); change(key, { working: 0 }); d.finishRun(mine, { error: 'Its session is gone: it was deleted on claude.ai. Bring this chat back to this PC with the cloud in the message box; its words are all here.' }); return; }
    if (x.out || n >= MISSES) { misses.delete(key); change(key, { working: 0 }); d.finishRun(mine, { error: x.out ? `${nameOf(store.rec(key).accountId)} is not signed in, so the app cannot look at its cloud session. Sign in again; it goes on there meanwhile.` : 'Its cloud session could not be read for a while. Open its page on claude.ai to see how it stands.', detail: x.detail || '' }); } else if (n === 3) step(mine, 'It works in the cloud, but could not be read just now. Its page on claude.ai shows it.');
  }
  let busy = false;
  async function tick() {
    if (busy || shut) return; busy = true;
    try {
      for (const key of store.keys()) {
        const r = store.rec(key); if (r.place !== 'cloud' || !r.id || held.has(key) || saving.has(key) || lines.has(key) || d.now() < (due.get(key) || 0) || !d.session(key)) continue; const open = d.open(key); const e = runs.get(key); const works = !!(e && e.cloud && e.began && !e.done); if (e && !works) continue;
        const n = idle.get(key); if (!works && safeNow(key, r)) continue; if (!works && !(n < (open ? IDLE_OPEN : IDLE_AWAY))) { due.set(key, d.now() + AWAY); continue; } // nothing is expected from it
        const x = await look(key); if (x.none || x.again) continue; if (x.failed) { missed(key, x); due.set(key, d.now() + (LOOK || (works ? OPEN * 2 : AWAY))); continue; } shown(key, x); if (x.more) { due.set(key, 0); continue; }
        if (!works && x.got.items.length) { if (x.got.end) d.news(key); else resume(key); idle.set(key, 0); } // it went on by itself, or you wrote to it elsewhere
        if (works && nudge.has(key) && d.now() >= nudge.get(key)) { nudge.delete(key); const e0 = env(r.accountId); if (e0) await cloud.send({ env: e0, id: r.id, text: K.BEGIN_TEXT }); }
        const still = runs.get(key); if (works && (!still || still.done || still.over)) continue; const last = x.got.items[x.got.items.length - 1]; if (!works) idle.set(key, (idle.get(key) || 0) + 1); // (an answer with no step after it is usually the last word: the end is seen sooner)
        const r1 = store.rec(key); const q = works ? stands(key) : null; due.set(key, d.now() + (LOOK || (works ? pauseOf({ open, shown: d.shown(), calm: calm.get(key) || 0, talks: !!(last && last.role === 'assistant'), quiet: d.now() - (r1.heard || r1.at || d.now()), asks: !!(q && q.asks) }) : IDLE[Math.min(idle.get(key), IDLE.length - 1)])));
      }
    } finally { busy = false; }
  }
  function resume(key) { // it works there: after the app was closed, or because something else set it to work
    const r = store.rec(key); const acct = d.account(r.accountId); if (!acct || runs.has(key)) return; const entry = fresh(key, '', acct, { own: true, startedAt: r.working || d.now() }); entry.began = true; entry.live.phase = 'thinking'; entry.live.setup = ''; entry.reply = r.reply || ''; if (!r.working) change(key, { working: entry.live.startedAt }); runs.set(key, entry); soon(key, 1500); d.pushLive(key); d.pushSessions();
  }

  // ---------- its files ----------
  // Asks the session for everything it changed since it began. Reads to the end of that turn: what the app asked for is not part of the chat, and
  // what comes after it is. -> { base, final, patch } (cloudcopy.js readPack) or { error }
  async function askPack(key, e, alive, { copy: safe = false, parts = MAX_PARTS } = {}) {
    const r = store.rec(key); const s = await cloud.send({ env: e, id: r.id, text: K.packText(packScript(r.start.head), { copy: safe, parts }) }); if (s.error) return { error: s.error }; const rows = []; const t0 = d.now(); let bad = 0; let said = ''; let at = -1; // every row goes the same way as always (take() knows what belongs to the request); here the parts are picked out
    while (at < 0) {
      if (!alive()) return { error: 'You stopped it.' }; if (d.now() - t0 > PACK_MS) return { error: 'It took too long to hand them over. Try again in a moment.' }; await wait(LOOK || 3000); const n0 = store.rec(key); const p = await cloud.page({ env: e, id: r.id, after: n0.last, limit: 8 }); if (p.error) { bad += 1; if (bad > 5) return { error: p.error }; continue; } bad = 0;
      const n = store.rec(key); if (gone.has(key) || n.id !== r.id) return { error: 'Its session was replaced meanwhile.' }; if (n.last !== n0.last) continue; const got = add(key, n, p.rows, p.last); rows.push(...p.rows); if (got.hidden) said = got.hidden; if (got.items.length) d.news(key); if (got.packed) at = got.packedAt; else if (got.end === 'failed') return { error: d.isLimit(got.reply) ? `Its account is out of usage, so it cannot hand them over yet: ${got.reply.slice(0, 200)}` : got.reply.slice(0, 300) || 'Its turn failed.' };
    }
    const pack = readPack(rows, parts); if (pack.tooMuch) return { parts: pack.parts, touched: at, error: `They are too much to come back this way (${pack.tooMuch} KB packed). Ask it to push its branch to GitHub, or open it on claude.ai.`, tooMuch: true };
    if (pack.missing) return { error: d.isLimit(said) ? `Its account is out of usage, so it cannot hand them over yet: ${said.slice(0, 200)}` : 'The cloud did not hand them over. Try again in a moment.' }; return pack.error ? pack : { ...pack, touched: at };
  }
  const keptAt = (key) => path.join(d.root(), 'cloud', 'kept', copy.refFor(key).split('/').pop());
  // A resting session loses its machine some day, and the files that are only there: a copy of them comes here after a few minutes of rest. It
  // is used when the chat comes back, if nothing changed there since: then coming back takes a second.
  function safeNow(key, r) {
    const s = r.safe || {}; if (!r.start || !r.touched || r.open || s.touched === r.touched || (s.tries || 0) >= 3) return false; const large = s.large === r.touched; if (d.now() - r.at < REST * (large ? SAFE_LARGE : 1 + (s.tries || 0) * 3) || (s.at && d.now() - s.at < REST * SAFE_GAP)) return false; saving.add(key);
    inLine(key, async () => { const x = store.rec(key); const e = env(x.accountId); if (shut || x.place !== 'cloud' || !e || runs.has(key)) return; const u = await readUp(key); if (u.none || u.failed || shut || store.rec(key).open) return; const pack = await askPack(key, e, () => !shut, { copy: true, parts: large ? MAX_PARTS : FEW_PARTS }); if (shut) return; if (pack.error) { const now = store.rec(key).safe || {}; change(key, { safe: pack.tooMuch && pack.parts <= MAX_PARTS ? { ...now, large: pack.touched } : { ...now, tries: pack.tooMuch ? 9 : (now.tries || 0) + 1 } }); return; } keep(key, pack); d.log(`cloud: the files chat ${key} changed there were copied here`); }).catch((e) => d.log('cloud: a copy of its files failed: ' + String((e && e.message) || e))).finally(() => { saving.delete(key); soon(key, IDLE[0]); }); return true;
  }
  function keep(key, pack) { const dir = keptAt(key); fs.mkdirSync(dir, { recursive: true }); const file = path.join(dir, `safe-${d.now()}.patch`); fs.writeFileSync(file, pack.patch); change(key, { safe: { at: d.now(), touched: pack.touched, base: pack.base, final: pack.final, file } }); const old = fs.readdirSync(dir).filter((f) => /^safe-\d+\.patch$/.test(f)).sort().slice(0, -SAFE_KEEP); for (const f of old) try { fs.unlinkSync(path.join(dir, f)); } catch { /* in use */ } }
  // any: also a copy from before its last steps
  function kept(r, any = false) { const s = r.safe; if (!s || !s.file || (!any && s.touched !== r.touched)) return null; try { return { base: s.base, final: s.final, patch: fs.readFileSync(s.file) }; } catch { return null; } }
  // The files its session changed, written here. -> null (no project, or it changed nothing), { written, removed, both, keep, top }, or { error }.
  async function fetchFiles(entry) {
    const key = entry.key; const HALT = { error: 'You stopped it.' }; step(entry, 'Reading what it did last...'); let x = await readUp(key); const t0 = d.now(); while (!x.none && !x.failed && store.rec(key).open && !entry.done) { const q = stands(key); if (q) return { error: `It stands still in the cloud since ${d.date(d.now() - q.ms)}${q.asks ? `: ${q.tool} waits for an OK that only its page on claude.ai can give` : ''}, so it cannot hand over what it changed.` }; if (d.now() - t0 > STOP_MS) return { error: 'It is still working in the cloud. Try again in a moment, or stop it on claude.ai.' }; step(entry, 'It is finishing its turn in the cloud...'); await wait(LOOK || SOON); x = await readUp(key); }
    if (x.none) return null; if (x.failed) return { error: `Its session could not be read, so nobody knows what it changed last: ${x.failed}` }; if (entry.done) return HALT; const r = store.rec(key); if (!r.start || !r.touched) return null; let pack = kept(r);
    if (!pack) { const e = env(r.accountId); if (!e) return { error: `${nameOf(r.accountId)} is not signed in.` }; step(entry, 'Asking the cloud for the files it changed...'); pack = await askPack(key, e, () => !entry.done && !shut); if (pack.error) return pack; keep(key, pack); } return entry.done ? HALT : write(entry, r, pack);
  }
  async function write(entry, r, pack) { // from here on Stop is too late: a folder is never left half written
    const key = entry.key; entry.handle.stop = () => {}; step(entry, 'Writing the files here...'); if (!r.start.top) { const none = path.join(d.root(), 'cloud', 'copies', 'no-project'); return inLane(none, async () => { const m = await copy.empty(none); return m.error ? m : copy.unpack(none, pack, d.outFolder(key)); }); }
    if (!fs.existsSync(r.start.top)) return { error: `The project's folder is gone: ${r.start.top}.` }; const beside = path.join(keptAt(key), 'both-' + d.now()); return inLane(r.start.top, async () => { await d.checkpoint(key, r.start.top, await copy.wentWith(r.start.top, r.start)); const b = await copy.bringIn(r.start.top, r.start, pack, { keep: beside }); return b.error ? b : { ...b, keep: beside, top: r.start.top }; }); // one chat at a time in a project's folder
  }

  // ---------- back to this PC ----------
  function wordsFor(f, q) {
    if (q && q.gone && !(f && f.asOf)) return 'Back on this PC. Its session was deleted on claude.ai. If it changed files there, they are not here.'; if (q && !(f && f.asOf)) return `Back on this PC. It stood still in the cloud${q.asks ? ', waiting for an OK that only claude.ai can give' : ''}. If it changed files there, they are not here.`;
    if (!f) return 'Back on this PC.'; if (f.left) return 'Back on this PC. What it changed in the project was left in its cloud session.'; const n = f.written.length + f.removed.length; const names = [...f.written, ...f.removed].slice(0, 6).join(', '); const one = f.both.length === 1;
    const back = f.asOf ? `Back on this PC, with the copy of its files from ${d.date(f.asOf)}: its session could not be reached, so later changes are missing.` : 'Back on this PC.'; if (f.asOf && !n && !f.both.length) return back;
    return (n ? `${back} ${plural(n, 'file')} changed in the cloud ${n === 1 ? 'is' : 'are'} now in ${f.top || f.folder}: ${names}${n > 6 ? `, and ${n - 6} more` : ''}.` : f.both.length ? back : `${back} It changed no files.`) + (f.both.length ? ` ${plural(f.both.length, 'file')} changed here too in the meantime, so ${one ? 'it was' : 'they were'} left as ${one ? 'it is' : 'they are'} here: ${f.both.slice(0, 6).join(', ')}. Claude merges ${one ? 'it' : 'them'} with your next message.` : '');
  }
  function home(key, files, q) { // q: it stood still there: what you wrote after that was never read, and waits beside the box
    const r = store.rec(key); const unread = q ? store.items(key, 0).filter((i) => i.role === 'user' && (r.sent || []).includes(K.keyOf(i.text))).slice(-5) : []; copy.drop(r.start).catch(() => {}); const left = open2(key, r); lost.delete(key); change(key, { place: 'pc', working: 0, id: '', last: '', files: files || null, filesTold: false, start: null, project: null, since: 0, safe: null, steps: 0, touched: 0 }); d.note(key, wordsFor(files, q) + (unread.length ? ` ${unread.length === 1 ? 'Your last message was' : `Your last ${unread.length} messages were`} never read there: ${unread.length === 1 ? 'it waits' : 'they wait'} beside the message box ("Stashed").` : '') + left); for (const i of unread) d.giveBack(key, i.text); if (r.from && r.from !== r.accountId && d.prefsOf(key).accountId === r.accountId && d.account(r.from)) d.setAccount(key, r.from); d.pushPrefs(key); /* here it goes on with the login it had */ d.pushSessions(); d.log(`cloud: chat ${key} came back`); }
  async function back(key, { files = true, stop: end = false } = {}) {
    if (key === 'new') { d.setDraft({ place: 'pc' }); return { ok: true }; } if (!away(key)) return { ok: true }; if (held.has(key)) return { error: 'It is on its way back already.' };
    let q = stands(key); let all = files; const run = runs.get(key); if (run && run.cloud && !run.done) { if (!end) return { working: true, error: 'It is working in the cloud right now.' }; run.handle.stop(); if (!await ended(run, STOP_MS)) return { error: 'It has not stopped yet. Try again in a moment, or stop it on claude.ai.' }; }
    if (runs.has(key)) return { error: 'It is answering a message right now. Try again when that is done.' }; const acct = d.account(store.rec(key).accountId) || accountOf(key); if (!acct) { home(key, { left: true, error: 'They were left in the cloud.' }); return { ok: true }; }
    held.add(key); const entry = fresh(key, '', acct, { own: true }); entry.handle = { stop: () => { entry.done = true; }, say: () => null, alive: () => !entry.done }; entry.live.setup = 'Bringing it back to this PC...'; runs.set(key, entry); d.pushLive(key); d.pushPrefs(key); d.pushSessions(); const url = store.rec(key).url; let got;
    try { got = await inLine(key, async () => { const r = store.rec(key); if (!r.id) return null; if (q && !all) { await readUp(key); if (!stands(key)) { q = null; all = true; } } if (all) return fetchFiles(entry); /* (it may have come back to life just now: then nothing is left behind) */ const old = kept(r, true); const b = old && r.start ? await write(entry, r, old) : null; return b && !b.error ? { ...b, asOf: r.safe.at } : { left: true, error: 'They were left in the cloud.' }; }); } catch (x) { got = { error: String((x && x.message) || x) }; }
    held.delete(key); entry.done = true; if (runs.get(key) === entry) runs.delete(key); const bad = got && got.error && !got.left; if (!bad) home(key, got, got && got.left ? q : null); d.pushLive(key); d.pushPrefs(key); d.pushSessions(); d.pump(); return bad ? { error: got.error, canSkip: true, safeAt: (store.rec(key).safe || {}).at || 0, url } : { ok: true, files: got && !got.left ? { written: got.written.length, removed: got.removed.length, both: got.both.length } : null };
  }

  // ---------- what the other parts of the app ask ----------
  const NEWS = new Set(['user', 'assistant', 'tool', 'ask', 'answered', 'plan']);
  function newsFor(key, engine) { // for the one who answers here next: what happened there since it last spoke
    if (!store.has(key)) return ''; const r = store.rec(key); const items = store.items(key, (r.told || {})[engine] || 0).filter((i) => NEWS.has(i.role)); return items.length ? K.catchUp({ items, files: r.filesTold ? null : r.files, stillThere: !!r.stillThere, date: d.date }) : '';
  }
  function told(key, engine) { if (!store.has(key)) return; const r = store.rec(key); change(key, { told: { ...(r.told || {}), [engine]: r.clock || d.now() }, filesTold: true }); }
  function forget(key) { if (!store.has(key)) return; const r = store.rec(key); gone.add(key); copy.drop(r.start).catch(() => {}); store.remove(key); try { copy.wipe(keptAt(key)); } catch { /* in use: the next deletion */ } for (const m of [due, seen, idle, calm, misses, nudge, lost]) m.delete(key); }
  function copyPart(from, to, until = Infinity) { if (!store.has(from)) return; const r = store.rec(from); store.copy(from, to, until); const x = store.rec(to); x.stillThere = r.place === 'cloud'; x.told = Object.fromEntries(Object.entries(r.told || {}).map(([k, t]) => [k, Math.min(t, until)])); store.put(to, x); } // a fork or a side chat knows what its chat did there

  // ---------- little memory left ----------
  // Windows says how much is free; under a tenth of it (1.5 GB of 16) twice in a row the window offers to move what works here.
  let lowNow = false; let count = 0; let sent = '';
  function memory() {
    const free = d.freeMb(); const total = d.totalMb(); const line = Math.min(2500, Math.max(900, total * 0.095)); count = free < line ? count + 1 : 0; if (count >= 2) lowNow = true; else if (free > line * 1.5) lowNow = false;
    const chats = lowNow ? d.liveHere().filter((c) => !cannot(c.key) && !away(c.key)) : []; const x = { low: lowNow, freeMb: Math.round(free / 100) * 100, totalMb: Math.round(total), chats }; const sig = JSON.stringify([x.low, x.low && x.freeMb, x.chats]); if (sig !== sent) { sent = sig; d.send('memory', x); }
  }

  d.handle('place-info', (_e, key, o) => info(String(key || ''), { folder: String((o && o.folder) || '') })); d.handle('place-cloud', (_e, key, o) => go(String(key || ''), o || {})); d.handle('place-pc', (_e, key, o) => back(String(key || ''), o || {})); d.handle('place-ask', (_e, keys) => d.askMany((Array.isArray(keys) ? keys : []).map(String)));
  d.handle('place-login', (_e, id) => name(String(id || ''))); // "only I use this one"
  d.handle('memory-now', () => { sent = ''; memory(); return true; }); d.every(() => { tick().catch((e) => d.log('cloud: a look failed: ' + String((e && e.message) || e))); }, LOOK || 1500); d.every(memory, LOOK ? 500 : 10000);
  return { login: ownLogin, away, state, start, back, go, info, newsFor, told, forget, copyPart, store, items: (key, after) => (store.has(key) ? store.items(key, after) : []), at: (key) => (store.has(key) ? store.rec(key).at || 0 : 0), fileOf: (key) => (store.has(key) ? store.fileOf(key) : ''),
    async many(keys) { const out = []; for (const key of keys.slice(0, 30)) out.push([key, await go(key, {})]); return { moved: out.filter(([, r]) => r.ok).length, errors: out.filter(([, r]) => r.error).map(([key, r]) => ({ key, error: r.error })) }; },
    // opened: you look at it, so the app does too; adopt: a new chat that begins there; again: a phone that reconnects; closing: what is on its way is kept
    opened(key) { if (!away(key)) return; const next = Math.max(d.now(), (seen.get(key) || 0) + (LOOK || 15000)); if (!store.rec(key).working) idle.set(key, 0); if (!(due.get(key) < next)) due.set(key, next); },
    adopt(key, o) { gone.delete(key); change(key, { place: 'cloud', project: o.project === undefined ? null : { top: o.project }, from: o.from || '', since: d.now() }); }, again() { sent = ''; memory(); }, closing() { shut = true; },
    // The app starts: the cloud went on. Words that were on their way when it was closed wait beside the message box.
    started() {
      copy.prune(path.join(d.root(), 'cloud', 'copies')); for (const key of store.keys()) {
        const r = store.rec(key); const words = [r.pending, ...(r.saying || []).map((x) => x.text)].filter(Boolean); if (words.length) change(key, { pending: '', saying: [] }); if (!d.session(key)) continue;
        if (words.length) { for (const w of words) d.giveBack(key, w); d.note(key, 'The app was closed while your message was on its way to the cloud, so it may not have arrived. It waits beside the message box ("Stashed").'); } if (r.place === 'cloud' && r.id) { if (r.working) resume(key); else if (r.touched && !(r.safe && r.safe.touched === r.touched)) idle.set(key, 0); }
      }
    }, tick };
}
module.exports = { createCloudHub, pauseOf };
