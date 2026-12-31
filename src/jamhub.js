// A jam, the hub's side (Dec 31, 2026): starts its chats, wakes the ones that are called, puts what they say on the page, and notices when
// it is over or stands still. The rules and the store are in src/jams.js, the window's side in src/ui/jam.js. Words used in the code:
//   jam    a room of chats with one shared page; in the list it is a row like any chat, with the key "jam:<id>"
//   seat   one chat in it: a full chat of its own, made for the jam or there before. A turn the jam starts carries entry.jam
//          { jid, sid }; a message you write to that chat in its own window carries { ..., direct: true } and its answer stays there
// Nothing here merges, publishes or deletes anything of the user's. `d` is what the hub gives it (src/hub/index.js startJams); the
// tests give it a made-up world.
const fs = require('fs');
const path = require('path');
const rules = require('./jams');

const NEED_MB = { claude: 1000, codex: 700, antigravity: 400 }; // what one more working chat takes on this PC; under this it waits its turn
const HOLD_MS = 60 * 1000; // a chat that just started has not taken its memory yet: it is counted for this long
const AGAIN_MS = 30 * 1000; // after an error, once
const LONG_AGO = 2 * 3600 * 1000; // a jam left longer than this does not start by itself with the app
const CUT = 'A message of the user cut your last turn for the jam, and you have answered it. Look at what is done already, then go on where you stopped.'; const LIMIT = 'Its account reached the usage limit. It goes on by itself when there is room again.'; const STOPPED = 'You stopped it.'; const CLOSED = 'The app was closed while you worked. Look at what is there, then go on where you stopped.';
const RESULT = 'Everybody says that the job is done. Write the last message, for the user: begin it with the word RESULT, then in plain words what was made (with links and files), what was checked and by whom, what is still open, and what the user has to do or decide, if anything. At most 15 lines. If you see that something is not finished after all, say that instead and call who has to do it.';
const clip = (t, n) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n).trimEnd() + '...' : s; };
const bare = (t) => String(t || '').replace(/^[\s#*_`]*RESULT[\s*_`:.-]*/i, '').replace(/[*_`#>|]+/g, '');

function createJamHub(d) {
  const { store } = d; const NAMES = rules.NAME;
  const at = (j, s) => j.id + '/' + s.id;
  const going = new Map(); // what works now, by jam/seat: { entry, direct, before, steps, sent: [{ text, read }] }
  const starting = new Set(); const why = new Map(); const fails = new Map(); const idle = new Map(); const retry = new Map(); const asking = new Map(); const holds = [];
  const more = new Map(); // words of the app for a chat's next turn
  const lined = new Map(); // a turn that waits in its chat's own queue (helpers with other settings still work there): what to give back when it is taken away
  const limits = new Map(); let looked = 0; // the ones their account's limit stopped, and since when
  const unnamed = new Map(); // a new chat whose name (its history file) is not there yet: { entry, until }. Its next turn waits for it, or it would begin another chat without any memory
  let copies = Promise.resolve(); let watch = null; let feeds = new Map(); let feeding = false; let stopped = false;
  // The script that lets one heavy run go at a time (src/heavy.cjs), where every chat's own Node can read it. '' when it cannot be put there.
  let heavyAt = null; const heavy = () => { if (heavyAt === null) { heavyAt = ''; try { const to = path.join(store.home(), 'heavy.cjs'); const code = fs.readFileSync(path.join(__dirname, 'heavy.cjs'), 'utf8'); let has = ''; try { has = fs.readFileSync(to, 'utf8'); } catch { /* the first time */ } if (has !== code) { fs.mkdirSync(store.home(), { recursive: true }); fs.writeFileSync(to, code); } heavyAt = to; } catch { /* then they are asked to say it on the page */ } } return heavyAt; };
  const J = (id) => store.get(String(id || '').replace(/^jam:/, '')); const keyOf = (j) => 'jam:' + j.id;
  const engineOf = (s) => { const p = s.key ? d.prefsOf(s.key) : s; const a = d.account(p && p.accountId); return a ? a.engine : s.engine; };
  const folderOf = (j, s) => { const c = s.key && d.chat(s.key); return (c && c.cwd) || (s.copy && s.copy.path) || j.folder; };

  // ---------- to the window ----------
  let timer = null; let last = '';
  function push() { if (timer || stopped) return; timer = setTimeout(() => { timer = null; const v = view(); const sig = JSON.stringify(v); if (sig !== last) { last = sig; d.send('jams', v); } d.changed(); }, 40); }
  function seatView(j, s) {
    const k = at(j, s); const r = going.get(k); const p = (s.key && d.prefsOf(s.key)) || s; const a = d.account(p.accountId); const ask = r && r.entry && r.entry.live && r.entry.live.ask;
    return { id: s.id, name: s.name, hue: s.hue, engine: a ? a.engine : s.engine, key: s.key || (r && r.entry && r.entry.key) || '', accountId: p.accountId || '', who: a ? d.label(a) : '', model: p.model || '', effort: p.effort || '', speed: p.speed || '', mode: p.mode || 'full', made: !!s.made, folder: folderOf(j, s),
      copy: s.copy ? { branch: s.copy.branch, path: s.copy.path } : null, stand: r || starting.has(k) ? 'working' : s.stand === 'working' && j.state === 'on' ? 'due' : s.stand, waits: s.waits || [], note: s.note || '', why: why.get(k) || '', asks: ask ? questionOf(ask) : '', at: s.at };
  }
  function view() {
    return store.list().map((j) => { const find = (kind) => { const x = j.posts.filter((p) => p.kind === kind).pop(); return x ? x.n : 0; }; const said = j.posts.filter((p) => p.by === 'you').pop();
      return { id: j.id, key: keyOf(j), name: j.name, folder: j.folder, repo: d.isRepo(j.folder), createdAt: j.createdAt, state: j.state, why: j.why || '', untilDone: j.untilDone, own: !!j.own, page: store.pageFile(j.id), count: j.posts.length, plan: find('plan'), result: find('result'), words: rules.words(j, live(j)), asked: j.posts.some((p) => p.user && (!said || p.n > said.n)), seats: j.seats.map((s) => seatView(j, s)), gone: j.gone }; });
  }
  const live = (j) => { const w = j.seats.filter((s) => going.has(at(j, s)) || starting.has(at(j, s))); return { working: w.length, asks: w.filter((s) => { const r = going.get(at(j, s)); return r && r.entry.live && r.entry.live.ask; }).length }; };
  // What the chat list needs to know about a chat: that it is a jam (how it stands), or that it sits in one (made: only the jam shows it).
  function facts(key) {
    if (/^jam:/.test(key)) { const j = J(key); if (!j) return {}; const l = live(j); return { jam: { id: j.id, words: rules.words(j, l), working: l.working, asks: l.asks, state: j.state, engines: [...new Set(j.seats.map(engineOf))], seats: j.seats.length } }; }
    const w = store.byChat(key); return w ? { seat: { jid: w.jam.id, sid: w.seat.id, jam: w.jam.name, made: !!w.seat.made } } : {};
  }
  const rows = () => store.list().map((j) => ({ key: keyOf(j), engine: 'jam', id: j.id, file: store.pageFile(j.id), cwd: j.folder, title: j.name, updated: j.updated || j.createdAt, mtime: j.updated || j.createdAt }));
  const item = (p) => ({ role: 'post', n: p.n, by: p.by, to: p.to || [], all: !!p.all, user: !!p.user, kind: p.kind, text: p.text, files: p.files || [], ts: new Date(p.at).toISOString() });
  const items = (id) => { const j = J(id); return j ? j.posts.map(item) : []; };
  const tell = (j, body) => { if (d.looking(keyOf(j))) return; d.mark(keyOf(j)); d.notify({ key: keyOf(j), title: j.name, body: clip(body, 220) }); };
  const questionOf = (a) => { const q = a.input && Array.isArray(a.input.questions) && a.input.questions[0]; return clip(a.kind === 'question' && q ? q.question : a.kind === 'plan' ? 'It has a plan and asks for your yes.' : a.kind === 'site' ? `May it open ${a.site}?` : `May it use ${a.tool}${a.detail ? ': ' + a.detail : '?'}`, 300); };

  // ---------- the page ----------
  function put(j, x) {
    if (store.touched(j.id)) absorb(j); const p = store.post(j.id, x); if (!p) return null; if (d.viewing(keyOf(j))) d.send('append', { key: keyOf(j), items: [item(p)] });
    if (p.user) { const s = rules.whoOf(j, p.by); tell(j, `${s ? s.name : 'A chat'} asks you: ${bare(p.text).replace(/@(user|you)\b[\s:,-]*/i, '')}`); } spread(j, p); push(); return p;
  }
  // Somebody wrote into the page file itself, though only the app should: the words are taken onto the page before the file is written again. by: the
  // chat they name first, else the one that works right now (one that cannot use a tool rather than Claude), else nobody in particular.
  function absorb(j, by) { const now = j.seats.filter((s) => going.has(at(j, s))); const who = by || (now.find((s) => engineOf(s) !== 'claude') || now[0] || {}).id; for (const p of store.takeForeign(j.id, who)) { if (d.viewing(keyOf(j))) d.send('append', { key: keyOf(j), items: [item(p)] }); spread(j, p); push(); } }
  // Words that call a chat which works right now join its running turn, where its engine can take them; else they wait for its end.
  function spread(j, p) {
    if (p.kind === 'note') return;
    for (const s of j.seats) {
      const r = going.get(at(j, s)); if (!r || r.direct || p.by === s.id || !(p.all || p.to.includes(s.id)) || (!j.untilDone && p.by !== 'you')) continue;
      const text = rules.wakeText(j, s.id, { page: store.pageFile(j.id), ...speaks(j, s) }); if (!d.sayInto(r.entry, text)) continue; r.sent.push({ text: text.trim(), read: s.read }); store.read(j.id, s.id, p.n);
    }
  }
  // Said by a chat in the middle of its work, through the app's own tool. -> { text } or { error }
  function said(entry, text) {
    const x = entry && entry.jam; const j = x && J(x.jid); const s = j && j.seats.find((o) => o.id === x.sid); if (!s) return { error: 'Only the chats that sit in the jam write on its page.' };
    const p = put(j, { by: s.id, text: rules.readEnd(text).text, mid: true }); if (!p) return { error: 'The message is empty.' }; { const r = going.get(at(j, s)); if (r) r.spoke = true; } pump(); const who = p.all ? 'everyone' : p.to.map((id) => rules.nameOf(j, id)).join(', '); return { text: `It is on the page.${who ? ` ${who[0].toUpperCase() + who.slice(1)} ${p.all || p.to.length > 1 ? 'are' : 'is'} told.` : ' Nobody was called with an @, so the others see it with their next message.'}` };
  }
  // The other engines speak by putting a file into their folder (src/jams.js, the introduction). quiet: only files nobody writes to any more.
  // One that put its file into the folder above its own (the first real GPT did) is heard all the same: by a name in the file's name, else it is
  // the one that works right now and speaks this way.
  function stray(j) {
    const up = path.dirname(store.sayFolder(j.id, 'x')); let names; try { names = fs.readdirSync(up, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name); } catch { return; } const squash = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '');
    const by = j.seats.filter((s) => engineOf(s) !== 'claude'); for (const f of names) { const s = by.find((x) => squash(f).includes(squash(x.name))) || by.find((x) => going.has(at(j, x))) || by[0]; if (!s) continue; try { const st = fs.statSync(path.join(up, f)); if (Date.now() - st.mtimeMs < 400) continue; const to = store.sayFolder(j.id, s.id); fs.mkdirSync(to, { recursive: true }); fs.renameSync(path.join(up, f), path.join(to, f)); } catch { /* still being written */ } }
  }
  function hear(j, s, quiet) {
    if (engineOf(s) !== 'claude') stray(j); const dir = store.sayFolder(j.id, s.id); let names; try { names = fs.readdirSync(dir); } catch { return 0; } let n = 0;
    const list = names.map((f) => { const file = path.join(dir, f); try { const st = fs.statSync(file); return st.isFile() ? { file, at: st.mtimeMs, size: st.size } : null; } catch { return null; } }).filter((x) => x && x.size < 200000 && !rules.PICTURE.test(x.file) && (!quiet || Date.now() - x.at > 400)).sort((a, b) => a.at - b.at);
    for (const x of list) { let text; try { text = fs.readFileSync(x.file, 'utf8'); fs.unlinkSync(x.file); } catch { continue; } if (put(j, { by: s.id, text: rules.readEnd(text.replace(/^\uFEFF/, '')).text, mid: true })) { n += 1; const r = going.get(at(j, s)); if (r) r.spoke = true; } }
    return n;
  }
  // The user writes on the page. to: seat ids, none for everybody.
  function userSays(key, text, files, to) {
    const j = J(key); if (!j) return 'refused'; const name = j.name; for (const s of j.seats) { fails.delete(at(j, s)); idle.delete(at(j, s)); }
    if (j.state !== 'on') store.set(j.id, { state: 'on', why: '' }); const p = put(j, { by: 'you', text, files, to }); if (!p) return 'refused'; store.set(j.id, { asked: 0 }); if (j.name !== name) d.changed(); pump(); return 'sent';
  }

  // ---------- starting ----------
  const held = () => { const t = d.now(); while (holds.length && t - holds[0].at > HOLD_MS) holds.shift(); return holds.reduce((n, h) => n + h.mb, 0); };
  function pump() { // starts whoever has a reason to and can
    if (stopped) return; const free = () => d.freeMb() - held();
    for (const j of store.list()) {
      if (j.state !== 'on') { for (const s of j.seats) why.delete(at(j, s)); continue; }
      if ((j.turns || 0) >= rules.MANY(j)) { if (!live(j).working) still(j, `They have worked for ${j.turns} turns since you last wrote. Look at the page, then let them go on.`); continue; }
      if (rules.onlyTalk(j)) { if (!live(j).working) still(j, `They only talked for ${j.talk} turns in a row and did nothing else.`); continue; }
      for (const s of new Set([...rules.due(j), ...j.seats.filter((x) => more.has(at(j, x)))])) {
        const k = at(j, s); if (going.has(k) || starting.has(k) || (retry.get(k) || 0) > d.now()) continue; let wait = ''; const un = unnamed.get(k); if (un && un.until && d.now() > un.until) unnamed.delete(k);
        if (!s.key && unnamed.has(k)) wait = 'Its chat is being saved.'; else if (s.key && (d.runOf(s.key) || d.queued(s.key))) wait = 'It answers you in its own chat first.'; else if (s.key && d.blocked && d.blocked(s.key)) wait = 'Its helpers still work with the settings it had before.'; else if (s.key && d.busyElsewhere(s.key)) wait = 'Its chat is open in another app right now.';
        else { const need = NEED_MB[engineOf(s)] || 1000; const f = free(); if (f < need && anyWorks()) wait = `Waits for memory: ${(Math.max(0, f) / 1000).toFixed(1)} GB is free on this PC.`; else holds.push({ at: d.now(), mb: need }); }
        if (wait) { if (why.get(k) !== wait) { why.set(k, wait); push(); } continue; } why.delete(k); begin(j, s);
      }
      settle(j);
    }
  }
  // The copy a chat gets: named after the chat, then the jam, so that the branch says whose it is. The name is known before the copy is there:
  // the first chat writes the plan while the copies of the others are still being made (Dec 31, 2026).
  const needsCopy = (j, s) => !!(j.own && s.made && !s.key && !s.copy && d.isRepo(j.folder)); const copyName = (j, s) => [`${s.name} ${j.name}`, j.id.slice(0, 6)];
  const branches = (j) => Object.fromEntries(j.seats.filter((s) => needsCopy(j, s) && d.branchOf).map((s) => [s.id, d.branchOf(...copyName(j, s))]));
  const anyWorks = () => going.size + starting.size > 0; // with nothing else at work one always goes, however little is free
  function begin(j, s) {
    const k = at(j, s); starting.add(k); push();
    const go = () => { starting.delete(k); if (stopped || !J(j.id) || j.state !== 'on' || !store.seat(j.id, s.id)) { push(); return; } launch(j, s); };
    if (!needsCopy(j, s)) { go(); return; }
    copies = copies.catch(() => {}).then(() => d.prepareCopy(j.folder, ...copyName(j, s))).then((r) => { if (r && r.path) store.setSeat(j.id, s.id, { copy: { path: r.path, branch: r.branch }, folder: r.path }); else { starting.delete(k); halt(j, s, 'Its copy of the project could not be made: ' + ((r && r.error) || 'no reason given')); return; } go(); }).catch((e) => { starting.delete(k); halt(j, s, 'Its copy of the project could not be made: ' + ((e && e.message) || e)); });
  }
  function launch(j, s) {
    const k = at(j, s); const acct = d.account(((s.key && d.prefsOf(s.key)) || s).accountId); const tool = acct && acct.engine === 'claude' ? keyOf(j) : ''; const say = tool ? '' : store.sayFolder(j.id, s.id); if (say) { try { fs.mkdirSync(say, { recursive: true }); } catch { /* then it speaks with its last message */ } }
    if (!acct) { halt(j, s, 'It has no account to answer with. Pick one for it.'); return; }
    if (s.key && !d.chat(s.key)) { halt(j, s, 'Its chat is gone.'); return; }
    const first = !s.told || !s.key; if (first) store.read(j.id, s.id, 0); const was = s.read; /* no chat yet, or one that never got its name: it knows nothing */ const text = rules.wakeText(j, s.id, { page: store.pageFile(j.id), say, tool, heavy: heavy(), branches: first ? branches(j) : {}, first, more: [more.get(k), s.owes ? rules.OWES : ''].filter(Boolean).join('\n\n') });
    store.read(j.id, s.id, j.posts.length ? j.posts[j.posts.length - 1].n : 0); const opts = { jam: { jid: j.id, sid: s.id, read: was }, stay: false };
    const st = s.key ? d.startRun(s.key, text, opts) : d.startRun('new:jam' + Math.random().toString(36).slice(2, 10), text, { ...opts, newChat: { accountId: acct.id, cwd: folderOf(j, s), mode: s.mode, model: s.model, effort: s.effort, speed: s.speed, title: `${s.name} (${j.name})` } });
    if (st.error === 'busy') { store.read(j.id, s.id, was); return; } // it works in its own window: the next look starts it
    if (st.error) { store.read(j.id, s.id, was); halt(j, s, st.error); return; }
    more.delete(k); store.setSeat(j.id, s.id, { told: true, note: '' }); if (st.queued) { store.stand(j.id, s.id, 'working'); lined.set(k, { read: was }); push(); return; }
    if (!s.key) unnamed.set(k, { entry: st.entry, until: 0 }); push();
  }
  // The hub found the chat that a run of ours began (its history file is there), or gave up looking (''). However late: a slow PC took more
  // than half a minute for it in the first real jam.
  function named(entry, key) { const w = place(entry); if (!w) return; const u = unnamed.get(w.k); if (!u || u.entry !== entry) return; unnamed.delete(w.k); if (key && !w.s.key) store.setSeat(w.j.id, w.s.id, { key }); push(); d.changed(); setTimeout(pump, 0); }
  // A turn that waits in its chat's queue is taken away again: its words are given with the next one.
  function unline(j, s) { const k = at(j, s); const l = lined.get(k); lined.delete(k); const had = !!(s.key && d.dropQueued(s.key, j.id)); if (l && had) { store.read(j.id, s.id, l.read); store.stand(j.id, s.id, 'stopped', [], STOPPED); } return had; }
  // You took it out of the queue yourself: it is not given now, and comes again when something calls the chat.
  function unlined(key, x) { const s = store.seat(x.jid, x.sid); const j = J(x.jid); if (!s || !j) return; lined.delete(at(j, s)); store.read(j.id, s.id, x.read || 0); store.stand(j.id, s.id, 'stopped', [], STOPPED); push(); }
  // It cannot work now: it says why, and whoever waits for it hears so.
  function halt(j, s, note) { // failedAt, and no words of the app left over: it is not started again for what is there already, or one that cannot start would try without end
    more.delete(at(j, s)); store.setSeat(j.id, s.id, { failedAt: j.posts.length ? j.posts[j.posts.length - 1].n : 0 }); store.stand(j.id, s.id, 'stopped', [], note); put(j, { by: 'app', text: `${s.name} stopped: ${note}` });
    if (note !== STOPPED) for (const o of j.seats) if (o.id !== s.id && o.stand === 'waiting' && o.waits.includes(s.id) && !going.has(at(j, o))) more.set(at(j, o), `${s.name} stopped: ${note} Decide together how to go on without it.`);
    push(); setTimeout(pump, 0);
  }

  // ---------- a chat works, asks and stops ----------
  // A message the user writes to a chat of a jam in its own window (hub: startRun): what goes in front of it, or null for any other chat.
  // typed: you wrote it. One from another chat or a schedule goes as it is; its answer stays in the chat all the same.
  const speaks = (j, s) => { const tool = engineOf(s) === 'claude' ? keyOf(j) : ''; return { tool, say: tool ? '' : store.sayFolder(j.id, s.id) }; };
  function before(key, prompt, { typed = true } = {}) {
    const w = store.byChat(key); if (!w) return null; const { jam: j, seat: s } = w; const jam = { jid: j.id, sid: s.id, direct: true }; if (!typed) return { prompt, jam };
    const first = !s.told && j.posts.length > 0; const text = rules.directText(j, s.id, prompt, { page: store.pageFile(j.id), ...speaks(j, s), heavy: heavy(), first }); if (text === prompt) return { prompt, jam };
    const call = j.posts.find((p) => p.n > s.read && rules.forIt(p, s.id) && p.kind !== 'note'); // from its first open call on the page is new to it still: that comes as a turn of its own
    return { prompt: text, jam: { ...jam, first, readTo: call ? call.n - 1 : j.posts.length ? j.posts[j.posts.length - 1].n : 0 } };
  }
  // 1: you write to it alone while it works for the jam. What goes into its turn; the rest is kept until the turn has really read it.
  function privately(entry, prompt) { const w = place(entry); const r = w && going.get(w.k); if (!r || r.direct) return prompt; const text = rules.midText(w.j, prompt, speaks(w.j, w.s)); r.sent.push({ text: text.trim(), own: prompt, read: w.s.read }); return text; }
  const same = (t) => String(t).replace(/\r\n/g, '\n').trim();
  function onSaid(entry, text) { const w = place(entry); const r = w && going.get(w.k); const m = r && r.sent.find((x) => !x.taken && x.text === same(text)); if (!m) return; m.taken = true; if (m.own !== undefined) { r.alone = true; r.spoke = false; store.setSeat(w.j.id, w.s.id, { owes: true }); } }
  const place = (entry) => { const x = entry && entry.jam; const j = x && J(x.jid); const s = j && store.seat(j.id, x.sid); return s ? { j, s, k: at(j, s) } : null; };
  function onRunStart(entry) {
    const w = place(entry); if (!w) return; const was = going.get(w.k); going.set(w.k, { entry, direct: !!entry.jam.direct, before: was ? was.before : { stand: w.s.stand, waits: w.s.waits, note: w.s.note }, steps: 0, sent: [], ...(!entry.jam.direct && w.s.owes ? { alone: true, spoke: !!(was && was.spoke) } : {}) }); // (owes: your words to it alone came into a turn that was cut, by you, an error, a limit or the end of the app: this one answers them, and stays with you)
    const x = entry.jam; if (x.direct) { if (x.readTo > w.s.read) store.read(w.j.id, w.s.id, x.readTo); if (x.first) store.setSeat(w.j.id, w.s.id, { told: true }); } else { lined.delete(w.k); if (w.s.stand !== 'working') store.stand(w.j.id, w.s.id, 'working'); } why.delete(w.k); asking.delete(w.k); push();
  }
  const OWN = /^(mcp__tasmeer_multi__(send_message|read_chat|list_chats)|ToolSearch|TodoWrite)$/;
  function onStep(entry, step) { const w = place(entry); const r = w && going.get(w.k); if (r && !OWN.test(step.name || '') && !String(step.detail || '').replace(/[\\/]+/g, '/').includes('jams/' + w.j.id + '/')) r.steps += 1; }
  function onAsk(entry) {
    const w = place(entry); if (!w || !going.has(w.k)) return; if (entry.jam.direct) { push(); return; } /* the hub tells you itself */ const a = entry.live && entry.live.ask; const q = a ? questionOf(a) : '';
    if (q && asking.get(w.k) !== q) { asking.set(w.k, q); if (!d.looking(keyOf(w.j)) && !(w.s.key && d.looking(w.s.key))) d.notify({ key: keyOf(w.j), kind: 'ask', title: w.j.name, body: `${w.s.name} asks: ${q}` }); } if (!q) asking.delete(w.k); push();
  }
  // Messages that joined a turn and were never read: the jam's own are given again later, the user's go back to the user's queue.
  function takeBack(entry, texts) {
    const w = place(entry); const r = w && going.get(w.k); if (!r) return texts; const out = [];
    for (const t of texts) { const i = r.sent.findIndex((x) => !x.taken && x.text === same(t)); if (i < 0) { out.push(t); continue; } const [m] = r.sent.splice(i, 1); if (m.own !== undefined) out.push(m.own); else if (m.read < w.s.read) store.read(w.j.id, w.s.id, m.read); } return out;
  }
  function onRunEnd(entry, ev = {}) {
    if (stopped) return; /* the app closes: it stands as it stood, "working", and goes on when the app is open again (started) */ const w = place(entry); const r = w && going.get(w.k); if (!r || r.entry !== entry) return; const { j, s, k } = w; going.delete(k); asking.delete(k); { const u = unnamed.get(k); if (u && u.entry === entry) { if (ev.error && !entry.sid) unnamed.delete(k); else u.until = d.now() + 60 * 1000; } } /* (it failed before it had a chat; or its name comes within the minute) */ hear(j, s); if (store.touched(j.id)) absorb(j, s.id);
    if (ev.error) {
      if (r.direct && ev.error !== 'Stopped.' && !ev.limit) { push(); setTimeout(pump, 0); return; } // you see it in the chat itself: nothing of the jam's
      if (!r.direct && ev.error === 'Stopped.' && entry.cut) { store.stand(j.id, s.id, 'resting'); more.set(k, CUT); push(); setTimeout(pump, 0); return; } // 4: your "Send now" to a chat that cannot be joined
      if (r.direct && ev.error === 'Stopped.') { /* it stands as it stood */ }
      else if (ev.error === 'Stopped.') store.stand(j.id, s.id, 'stopped', [], STOPPED);
      else if (ev.limit) { limits.set(k, d.now()); halt(j, s, LIMIT); }
      else if (!fails.get(k)) { fails.set(k, 1); retry.set(k, d.now() + AGAIN_MS); more.set(k, 'Your last turn stopped with an error. Look at what is done already, then go on where you stopped.'); store.stand(j.id, s.id, 'working'); }
      else { fails.delete(k); halt(j, s, 'It stopped with an error: ' + clip(ev.error, 200)); }
      push(); setTimeout(pump, 0); return;
    }
    fails.delete(k); retry.delete(k); if (!(r.turns && !String(entry.reply || '').trim())) endTurn(j, s, k, r, entry.reply); push(); pump();
  }
  // One run can hold several finished answers: words that joined it late are answered in a turn of their own (Claude Code). Each one
  // goes on the page by itself, as soon as it is there.
  function onTurn(entry) { const w = place(entry); const r = w && going.get(w.k); if (!r || r.entry !== entry || !String(entry.reply || '').trim()) return; r.turns = (r.turns || 0) + 1; endTurn(w.j, w.s, w.k, r, entry.reply); r.steps = 0; push(); setTimeout(pump, 0); }
  function endTurn(j, s, k, r, reply) {
    const end = rules.readEnd(reply); if (s.owes) store.setSeat(j.id, s.id, { owes: false });
    let stands = end.state; const waits = stands === 'waiting' ? rules.namesIn(end.rest, j.seats, s.id) : [];
    if (stands === 'working' && !r.steps) { idle.set(k, (idle.get(k) || 0) + 1); if (idle.get(k) >= 2) stands = 'resting'; } else idle.delete(k); // it says it goes on, and does nothing
    if (stands || !r.direct) store.stand(j.id, s.id, stands || 'resting', waits); if (r.direct) return; // (without a JAM line a private answer changes nothing)
    store.turnEnded(j.id, s.id, { steps: r.steps }); if (!r.alone) { if (!rules.saysNothing(end.text)) put(j, { by: s.id, text: end.text }); return; }
    r.alone = false; if (!r.spoke) more.set(k, rules.REPORT); // 1: its last message answers you alone too, so it is asked for what the others must know
  }

  // An account has room again (its limit was reset): whoever it stopped goes on by itself, as you would let it with "Go on". Only with numbers
  // read after the stop, and not more often than every ten minutes, so that a wrong number cannot start it over and over.
  function lostRuns() { for (const [k, r] of [...going]) { if (!r.entry.done || (r.entry.key && (d.runOf(r.entry.key) || d.queued(r.entry.key)))) { r.lost = 0; continue; } if (!r.lost) { r.lost = d.now(); continue; } if (d.now() - r.lost < 2 * 60 * 1000) continue; going.delete(k); const w = place(r.entry); if (w && !r.direct) halt(w.j, w.s, 'It ended without a word.'); push(); } }
  function roomAgain() {
    if (d.now() - looked < 30 * 1000) return; looked = d.now();
    for (const j of store.list()) for (const s of j.seats) {
      const k = at(j, s); if (s.stand !== 'stopped' || s.note !== LIMIT || !['on', 'still'].includes(j.state) || going.has(k)) continue; if (!limits.has(k)) limits.set(k, s.at || 0); if (d.now() - limits.get(k) < 10 * 60 * 1000) continue;
      const p = (s.key && d.prefsOf(s.key)) || s; if (!d.room(p.accountId, limits.get(k))) continue; limits.set(k, d.now()); store.stand(j.id, s.id, 'resting'); more.set(k, 'Your account had reached its usage limit and has room again. Read what is new on the page, then go on where you stopped.');
      if (j.state === 'still') store.set(j.id, { state: 'on', why: '', nudged: 0 }); put(j, { by: 'app', text: `${s.name} goes on: its account has room again.` }); push(); setTimeout(pump, 0);
    }
  }

  // ---------- when nobody works ----------
  function still(j, words) { store.set(j.id, { state: 'still', why: words }); put(j, { by: 'app', text: 'The jam stands still. ' + words }); tell(j, 'It stands still: ' + words); push(); }
  function settle(j) {
    if (live(j).working || j.state !== 'on' || !j.posts.length) return; if (rules.due(j).length || j.seats.some((s) => more.has(at(j, s)))) return; // somebody only waits for its turn
    const said = j.posts.filter((p) => p.by === 'you').pop(); if (!said) return; const since = j.posts.filter((p) => p.n > said.n && p.by !== 'app');
    if (!j.untilDone) { if (j.asked !== said.n) { store.set(j.id, { asked: said.n }); tell(j, `${since.length ? new Set(since.map((p) => p.by)).size : j.seats.length} chats answered.`); } return; }
    const st = rules.standing(j);
    if (st.is === 'over') {
      const result = since.filter((p) => p.kind === 'result').pop(); const first = rules.opener(j);
      if (!result && j.asked !== said.n && since.length > 1) { store.set(j.id, { asked: said.n }); more.set(at(j, first), RESULT); setTimeout(pump, 0); return; } // one clear answer for the user at the end of a long page
      const lastSaid = result || since.pop(); store.set(j.id, { state: 'over', why: '' }); put(j, { by: 'app', text: 'The jam is finished.' }); tell(j, 'Finished. ' + (lastSaid ? bare(lastSaid.text) : '')); push(); return;
    }
    if (st.is === 'still') {
      const ask = j.seats.filter((s) => st.open.includes(s.id) && s.stand !== 'stopped' && s.stand !== 'new' && !(s.waits || []).includes('you'));
      if ((j.nudged || 0) < 2 && ask.length) { store.set(j.id, { nudged: (j.nudged || 0) + 1 }); for (const s of ask) more.set(at(j, s), `Nobody is working now, and the job is not finished: ${st.why} If you can go on, do. If you wait for something that does not come, say what you need and from whom, or decide it yourself. If your part is finished, end with JAM: done.`); setTimeout(pump, 0); return; }
      still(j, st.why);
    }
  }

  // ---------- what the open chats do, for the window ----------
  async function look() { // called often: only the chats that are open in the jam's view are read
    if (!watch || feeding) return; feeding = true;
    try {
      const j = J(watch.id); if (!j) { watch = null; return; }
      for (const sid of watch.sids) {
        const s = store.seat(j.id, sid); const key = s && s.key; if (!key) continue; const f = feeds.get(sid);
        if (!f || f.key !== key) { const r = await d.feed.start(key); if (r && watch && watch.id === j.id) { feeds.set(sid, { key, pos: r.pos }); d.send('jam-items', { jid: j.id, sid, key, items: r.items, reset: true }); } continue; }
        const r = await d.feed.more(key, f.pos); if (!r) continue; if (r.again) { feeds.delete(sid); continue; } f.pos = r.pos; if (r.items.length) d.send('jam-items', { jid: j.id, sid, key, items: r.items });
      }
    } catch (e) { d.log('jam feed: ' + ((e && e.message) || e)); } finally { feeding = false; }
  }
  function open(key) { const j = J(key); if (!j) return null; if (!watch || watch.id !== j.id) watch = { id: j.id, sids: j.seats.map((s) => s.id) }; feeds = new Map(); push(); /* always from the start: the window may be a new one */ setTimeout(look, 0); return j; }
  const shut = () => { watch = null; feeds = new Map(); };

  // ---------- the window's calls ----------
  function seatFrom(input) { // a new chat { accountId, model, effort, speed, mode, name } or one that is there { key }
    const i = input || {}; if (i.key) { const c = d.chat(String(i.key)); if (!c || c.engine === 'jam' || c.engine === 'dot') return { error: 'That chat cannot sit in a jam.' }; const p = d.prefsOf(c.key) || {}; const a = d.account(p.accountId); return { seat: { ...i, key: c.key, engine: a ? a.engine : c.engine, name: i.name || d.titleOf(c.key), accountId: p.accountId, folder: c.cwd } }; }
    const a = d.account(i.accountId); return a ? { seat: { ...i, engine: a.engine, accountId: a.id } } : { error: 'Pick an account for every chat.' };
  }
  d.handle('jams', () => view());
  d.handle('jam-create', (_e, input) => {
    const i = input || {}; const seats = []; for (const s of Array.isArray(i.seats) ? i.seats : []) { const r = seatFrom(s); if (r.error) return r; seats.push(r.seat); }
    const r = store.create({ ...i, seats }); if (r.error) return r; push(); d.changed(); return { id: r.jam.id, key: keyOf(r.jam) };
  });
  d.handle('jam-folder', (_e, f) => { const folder = String(f || '').trim(); let there = false; try { there = fs.statSync(folder).isDirectory(); } catch { /* not there */ } return { there, repo: there && d.isRepo(folder), freeMb: Math.round(d.freeMb()) }; });
  d.handle('jam-set', (_e, id, x) => { const j = J(id); if (!j) return false; const p = {}; if (x && 'name' in x) p.name = x.name; if (x && 'untilDone' in x) p.untilDone = !!x.untilDone; store.set(j.id, p); push(); d.changed(); pump(); return true; });
  d.handle('jam-go', (_e, id, on) => {
    const j = J(id); if (!j) return false;
    if (!on) { store.set(j.id, { state: 'paused', why: '' }); for (const s of j.seats) { more.delete(at(j, s)); unline(j, s); const r = going.get(at(j, s)); if (r && !r.direct) d.stopEntry(r.entry); } push(); return true; }
    store.set(j.id, { state: 'on', why: '', talk: 0, turns: 0, nudged: 0 }); const open = j.seats.filter((s) => s.stand !== 'done');
    for (const s of open.length ? open : j.seats) if (s.stand !== 'new') more.set(at(j, s), s.stand === 'stopped' && s.note === STOPPED ? 'The user stopped you and now lets you go on. Go on where you stopped.' : 'The user says: go on. Look at the page, then do what is still open.');
    push(); pump(); return true;
  });
  d.handle('jam-seat-add', (_e, id, input) => { const j = J(id); if (!j) return { error: 'That jam is gone.' }; const r = seatFrom(input); if (r.error) return r; const a = store.addSeat(j.id, r.seat); if (a.error) return a; put(j, { by: 'app', text: `${a.seat.name} joined.` }); push(); d.changed(); pump(); return { sid: a.seat.id }; });
  d.handle('jam-seat-set', (_e, id, sid, x) => { const j = J(id); if (!j || !x) return false; const p = {}; if ('name' in x) p.name = x.name; const s = store.seat(j.id, sid); if (s && !s.key) { for (const k of ['model', 'effort', 'speed', 'mode']) if (k in x) p[k] = String(x[k] || ''); if (x.accountId && d.account(x.accountId)) { p.accountId = x.accountId; p.engine = d.account(x.accountId).engine; } } store.setSeat(j.id, sid, p); push(); d.changed(); return true; });
  d.handle('jam-seat-remove', (_e, id, sid) => { const j = J(id); const s = j && store.seat(j.id, sid); if (!s) return false; if (j.seats.length < 2) return { error: 'It is the last chat in the jam. Delete the jam instead.' }; const r = going.get(at(j, s)); const e = r && !r.direct ? r.entry : null; unline(j, s); going.delete(at(j, s)); more.delete(at(j, s)); store.removeSeat(j.id, sid); if (e) d.stopEntry(e); put(j, { by: 'app', text: `${s.name} left.` }); push(); d.changed(); pump(); return true; });
  d.handle('jam-watch', (_e, id, sids) => { const j = J(id); if (!j) { shut(); return false; } const want = (Array.isArray(sids) ? sids : []).filter((x) => store.seat(j.id, x)); if (!watch || watch.id !== j.id) feeds = new Map(); for (const sid of [...feeds.keys()]) if (!want.includes(sid)) feeds.delete(sid); watch = { id: j.id, sids: want }; return look().then(() => true); });
  async function remove(id) { const j = J(id); if (!j) return false; const runs = j.seats.map((s) => going.get(at(j, s))).filter((r) => r && !r.direct).map((r) => r.entry); for (const s of j.seats) { unline(j, s); going.delete(at(j, s)); more.delete(at(j, s)); } if (watch && watch.id === j.id) shut(); store.remove(j.id); for (const e of runs) d.stopEntry(e); push(); d.changed(); return true; }
  // A chat of a jam was deleted, or got another key: the jam follows.
  function chatGone(key) { const w = store.byChat(key); if (!w || w.seat.key !== key) return; const k = at(w.jam, w.seat); going.delete(k); more.delete(k); store.removeSeat(w.jam.id, w.seat.id); put(w.jam, { by: 'app', text: `${w.seat.name} left: its chat was deleted.` }); push(); setTimeout(pump, 0); }
  function started() { // the app just started: whoever was at work carries on, unless that was long ago
    for (const j of store.list()) {
      if (j.state !== 'on') continue; const cut = j.seats.filter((s) => s.stand === 'working'); if (!cut.length && !rules.due(j).length) continue;
      if (d.now() - (j.updated || 0) > LONG_AGO) { store.set(j.id, { state: 'paused', why: 'The app was closed.' }); for (const s of cut) store.stand(j.id, s.id, 'stopped', [], STOPPED); continue; }
      for (const s of cut) more.set(at(j, s), CLOSED);
    }
    push(); pump();
  }
  d.every(() => { for (const [, r] of going) { const w = place(r.entry); if (w) hear(w.j, w.s, true); } lostRuns(); roomAgain(); pump(); }, 1500);
  d.every(look, 800);
  function stop() { stopped = true; clearTimeout(timer); store.saveAll(); } // the app closes. Called before its runs are stopped, and once more after it: words that never got into a turn are given again next time
  return { view, facts, rows, items, item, userSays, said, privately, onSaid, unlined, before, takeBack, onRunStart, onStep, onAsk, onTurn, onRunEnd, named, open, shut, remove, chatGone, started, pump, stop, jam: J, nameOf: (key) => { const j = J(key); return j ? j.name : ''; }, rename: (key, name) => { const j = J(key); if (j) { store.set(j.id, { name }); push(); } }, folderOf: (id) => store.folder(id), pageText: (key) => { const j = J(key); return j ? rules.pageText(j) : ''; }, engines: NAMES };
}

module.exports = { createJamHub, NEED_MB };
