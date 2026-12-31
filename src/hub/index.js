// Tasmeer Multi's brain: the chats, runs, accounts, usage and organising, with no Electron in it (Dec 3, 2026).
// The list and the messages are read straight from their history files (nothing copied, nothing remembered).
// The one new thing: pick which account answers next, and the same chat carries on.
// It reaches the person only through its host (createAppHub at the end): events out, menus, questions, folders,
// notifications. The desktop window (src/main.js) and the server (server/) each give their own host.
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const http = require('http');
const engine = require('../engine');
const byok = require('../byok'); // key accounts: the person's own API key, any model (Dec 5, 2026)
const autoswitch = require('../autoswitch'); // a chat moves to another account of its kind near a limit (Dec 6, 2026)
const resets = require('../resets'); // limit resets an account holds, seen and used from here (Dec 8, 2026)
const history = require('../history');
const { createCodexList } = require('../codexlist'); // the chats ChatGPT shows, from Codex itself (Dec 26, 2026)
const { createPacked } = require('../packed'); // chats Codex has packed (.jsonl.zst), Dec 26, 2026
const branchLib = require('../branch'); // Dec 21, 2026, round 2: the branch of a Claude chat that Claude Code continues
const rewindLib = require('../rewind');
const codexRewind = require('../codexrewind'); // Dec 21, 2026, round 2: take a Codex chat back with the app-server (thread/revert) // Dec 21, 2026, round 2: rewind a Claude chat in place
const voice = require('../voice');
const agy = require('../agy');
const modelLists = require('../models'); // the models each login can use, and the default effort (Dec 22, 2026)
const enginecmds = require('../enginecmds'); // Codex's and Gemini's skills and prompts for the "/" menu (Dec 21, 2026, round 2)
const mixed = require('../mixed');
const { decideStart, changedKeys, queueNote, inPlaceNote, inPlaceChange } = require('../reuse');
const { createProcs } = require('../procs');
const P = createProcs(); // each live Claude process: its chat key, settings, background work (src/procs.js)
const { createBrowsers } = require('../browsers/service'); // loads `ws` only when it starts: a missing package never stops the app
const { runBrowserSetup } = require('../browsers/policy');
const { createAskQueue, createAskSlot } = require('../browsers/asks');
const { findProfiles } = require('../browsers/profiles');
const originals = require('../originals'); // changes go to the chats' own homes
const sidechat = require('../sidechat'); // side chats: their keep times and how a chat is copied (Dec 3, 2026)
const fork = require('../fork'); // a chat's copy under a new chat, carried on separately (Dec 10, 2026)
const dots = require('../dots'); // Dot, OpenAI's agent in ChatGPT: each one a chat here (Dec 11, 2026)
const undo = require('../undo'); // the toast's Undo after a chat-list action (Dec 18, 2026)
const stash = require('../stash'); // parked message-box drafts, kept in prefs (Dec 18, 2026)
const context = require('../context'); // how full a chat's context is (Dec 18, 2026)
const { createAwake } = require('../awake'); // keep the PC awake while chats work (Dec 18, 2026)
const cliup = require('../cliup'); // Claude Code and Codex kept up to date (Dec 22, 2026)
const { killTreeSync } = require('../kill-tree');
const { createSearch, redact: redactSecrets } = require('../search'); // search in the full text of every chat (Dec 18, 2026)
const { createWtChats } = require('../wtchat'); // a worktree for each chat (Dec 18, 2026)
const { createTermHub } = require('../termhub'); // a terminal for each chat, pipes not a PTY (Dec 19, 2026)
const { createProjects } = require('../projects'); const { createProjHub } = require('../projhub'); const { createCloud } = require('../cloud'); const changesLib = require('../changes'); const ghLib = require('../gh'); const treesLib = require('../worktrees'); // projects: a lead chat and its workers (Dec 24, 2026)
const { createJams, readWake } = require('../jams'); const { createJamHub } = require('../jamhub'); // several chats on one job, one shared page (Dec 31, 2026)
const { createCloudHub } = require('../cloudhub'); const cloudChat = require('../cloudchat'); const cloudCopy = require('../cloudcopy'); // any chat to Claude's cloud and back (Dec 29, 2026)
const { createReviewHub } = require('../reviewhub'); // the Changes panel, review comments, commit / push / PR, Watch this PR (Dec 18, 2026)
const { createCheckpointHub } = require('../checkpointhub'); // a copy of the folder before each message, rewind to here, undo (Dec 18, 2026)
const { createSchedHub } = require('../schedhub'); // scheduled messages, unattended-run safety, continue at reset (Dec 18, 2026)
const { createMemHub } = require('../memhub'); // shared notes, learn from a chat, chat bundles, recipes (Dec 18, 2026, package I)
const unattendedRules = require('../unattended');
const { localCallOk } = require('../localguard'); // who may call a local server (Dec 18, 2026 audit)
const { createReach } = require('../reach'); // Telegram and push messages when you are away (Dec 18, 2026)
const { createTelegram } = require('../telegram'); // the Telegram bot link: token, code, send (Dec 18, 2026)
const isMixed = (k) => typeof k === 'string' && k.startsWith('mixed:'); const isJam = (k) => typeof k === 'string' && k.startsWith('jam:'); let jamHub = null;
const isDotKey = (k) => typeof k === 'string' && k.startsWith('dot:');
const freeMb = () => Number(process.env.TM_FREE_MB) || os.freemem() / 1048576; // (tests say how much: they must not depend on what else runs on this PC)
const envMs = (name, dflt) => { const n = Number(process.env[name]); return Number.isFinite(n) && n > 0 ? n : dflt; }; // test runs only
const mixedOf = (k) => (isMixed(k) ? mixed.get(k.slice(6)) : null);

// Set by the shell (createAppHub): where the data lives, how to reach the person, and what to run.
let host = null; let rootDir = ''; let hubOpts = { where: 'desktop', browsers: true };
const root = () => rootDir;
const handlers = {}; // the window's calls by channel name: IPC on the desktop, the socket on the server
let projHub = null; // projects (Dec 24, 2026; startProjects below)
let cloudHub = null; let cloudCli = null; // chats in Claude's cloud (Dec 29, 2026; startCloudHub below); Claude Code's own cloud commands, for them and for projects
const handle = (name, fn) => { handlers[name] = fn; };
const atStart = []; // work that waits for start(): the timers and the Antigravity service
const every = (fn, ms) => atStart.push(() => setInterval(fn, ms));
// Claude in Chrome: the desktop's setting. A server has no Chrome of the person's, so its runs go without it.
const chromeOn = () => hubOpts.where !== 'server' && prefs.chrome !== false;
const prefsFile = () => path.join(root(), 'prefs.json');
const newId = () => crypto.randomBytes(6).toString('hex');

// Only settings live here: your accounts, which account each chat uses, window size.
let prefs = { accounts: [], chat: {}, lastAccount: { claude: 'main-claude', codex: 'main-codex' }, draft: null, bounds: null, collapsed: {},
  meta: {}, folders: [], pinOrder: [], theme: 'dark', readAloud: false, chrome: true, sideWidth: 300, sideHidden: false,
  stash: {}, keepAwake: true }; // stash: parked drafts per chat; keepAwake: hold the PC awake while chats work (Dec 18, 2026)
function loadPrefs() {
  try { prefs = { ...prefs, ...JSON.parse(fs.readFileSync(prefsFile(), 'utf8')) }; } catch { /* first run */ }
  for (const eng of ['codex', 'claude']) {
    if (!prefs.accounts.some((a) => a.main && a.engine === eng)) {
      prefs.accounts.unshift({ id: `main-${eng}`, engine: eng, name: eng === 'claude' ? 'Claude' : 'Codex', main: true });
    }
  }
  // Gemini through Antigravity: one account, the Google login inside the Antigravity app.
  if (agy.installed() && !prefs.accounts.some((a) => a.engine === 'antigravity')) prefs.accounts.push({ id: 'main-antigravity', engine: 'antigravity', name: 'Antigravity (Google)', main: true });
  if (!prefs.lastAccount.antigravity) prefs.lastAccount.antigravity = 'main-antigravity';
  if (!prefs.draft) prefs.draft = { accountId: 'main-claude', cwd: os.homedir(), mode: 'full', model: '' };
  if (!prefs.unreadFix1) { prefs.unread = {}; prefs.unreadFix1 = true; } // old marks came from file activity, not real replies
  if (!prefs.bypassDefaulted) { prefs.draft.mode = 'full'; prefs.bypassDefaulted = true; }
  host.setTheme(prefs.theme || 'dark');
  // Accounts whose login folder exists but are missing from the saved list (e.g. the list failed to save): bring them back.
  for (const eng of ['claude', 'codex']) {
    const d = path.join(root(), 'accounts', eng);
    let ids = []; try { ids = fs.readdirSync(d); } catch { /* none */ }
    for (const id of ids) {
      if (prefs.accounts.some((x) => x.id === id)) continue;
      const acct = { id, engine: eng, name: eng === 'claude' ? 'Claude account' : 'Codex account' };
      if (engine.isSignedIn(root(), acct)) prefs.accounts.push(acct);
    }
  }
}
let saveTimer = null;
function writePrefs() {
  try { fs.mkdirSync(root(), { recursive: true }); fs.writeFileSync(prefsFile() + '.tmp', JSON.stringify(prefs, null, 1)); fs.renameSync(prefsFile() + '.tmp', prefsFile()); }
  catch (e) { try { fs.appendFileSync(path.join(root(), 'errors.log'), new Date().toISOString() + ' save failed: ' + (e && e.stack || e) + '\n'); } catch { /* nothing more to do */ } }
}
function savePrefs() { clearTimeout(saveTimer); saveTimer = setTimeout(writePrefs, 250); }
// Right before the app exits (restart, close): a save still waiting its 250 ms would be lost, so write now.
// Restart's "reopen the chat you were in" never reached the file before this (Nov 24, 2026).
function savePrefsNow() { clearTimeout(saveTimer); saveTimer = null; writePrefs(); }
// A worktree for each chat (Dec 18, 2026): the switch, the records, the menu (src/wtchat.js)
const wt = createWtChats({ get: () => prefs, save: () => savePrefs() });

// ---------- reaching you away from the desk (Dec 18, 2026; src/reach.js, src/telegram.js, src/webpush.js) ----------
// notifyAway(event) is the ONE hook: a chat finished, needs an answer or hit a limit while you were not looking, or (package E)
// a scheduled run finished: { kind: 'done'|'ask'|'limit'|'schedule', key, title, detail }. It is also on the hub as hub.notify.
// Telegram is linked from the settings (handlers below); the phone's push goes through the host (a server's host has `push`).
let telegram = null; let reach = null;
function startReach() {
  telegram = createTelegram({ dataDir: root(), onChange: () => send('reach', reachStatus()) });
  reach = createReach({ telegram, mergeMs: envMs('TM_REACH_MERGE_MS', 8000), push: typeof host.push === 'function' ? (m) => host.push(m) : null, log: (s) => { try { fs.appendFileSync(path.join(root(), 'errors.log'), new Date().toISOString() + ' ' + s + '\n'); } catch { /* nowhere to write */ } } });
}
const notifyAway = (e) => { try { if (reach) reach.notify(e); } catch { /* a notice must never stop a run */ } };
const reachStatus = () => ({ telegram: telegram ? telegram.status() : { state: 'off' }, canPush: typeof host.push === 'function' }); // never the token
handle('reach-status', () => reachStatus());
handle('telegram-token', async (_e, token) => { const r = telegram ? await telegram.setToken(token) : { error: 'Not ready yet.' }; return r.error ? { error: r.error } : reachStatus(); });
handle('telegram-link', () => { const r = telegram ? telegram.startLink() : { error: 'Not ready yet.' }; return r.error ? { error: r.error } : reachStatus(); });
handle('telegram-unlink', () => { if (telegram) telegram.unlink(); return reachStatus(); });
handle('telegram-forget', () => { if (telegram) telegram.forget(); return reachStatus(); });
handle('telegram-test', async () => { const r = telegram ? await telegram.send('Test message from Tasmeer Multi. If you can read this, Telegram works.') : { error: 'Not ready yet.' }; return r.error ? { error: r.error } : { ok: true }; });

let sessions = [];          // from history files
const runs = new Map();     // chat key -> { handle, live }
let view = null;            // the open chat: { key, engine, id, file, start, end }

const send = (ch, d) => { if (host) host.emit(ch, d); };
const getAcct = (id) => prefs.accounts.find((a) => a.id === id);
// Accounts are shown by the email their login really uses. A Dot answers as itself (its name).
const label = (a) => (a && a.engine === 'dot' ? a.name || 'Dot' : (a && (engine.accountEmail(root(), a) || a.name || (a.byok ? byok.labelOf(a.byok, '') : ''))) || '');
let seenModels = [];
function refreshModels() { try { seenModels = history.claudeModelsSeen(); } catch { /* ignore */ } }
every(() => { refreshModels(); pushAccounts(); }, 10 * 60 * 1000);
// What the pickers offer for an account (Dec 22, 2026): its models, the effort a chat with no pick runs on (Max for Claude
// plans, src/models.js), and one quiet line when a newer Claude Code or Codex is out.
let cliLatest = {}; // { claude, codex }: the newest published versions, read every 3 hours
const cliState = {}; // kind -> what the updater is doing about it (see "Claude Code and Codex kept up to date" below)
const installedOf = (a) => (a.byok ? '' : cliup.installed(a.engine) || engine.installedVersion(root(), a)); // the copy on this computer, else what a run said
function modelsOf(a) {
  const m = engine.accountModels(root(), a, seenModels); const eff = modelLists.defaultEffort(prefs, a);
  if (eff && m.efforts) m.efforts = { ...m.efforts, default: eff };
  const note = cliLatest[a.engine] ? modelLists.cliNote(a.engine, installedOf(a), cliLatest[a.engine], { ...(cliState[a.engine] || {}), done: ((prefs.cli || {})[a.engine] || {}).done }) : ''; if (note && !a.byok) m.note = note;
  return m;
}
const effortFor = (p, acct) => p.effort || modelLists.defaultEffort(prefs, acct);
const accountsOut = () => prefs.accounts.map((a) => ({ ...a, email: engine.accountEmail(root(), a), label: label(a), signedIn: engine.isSignedIn(root(), a), usage: (prefs.usage || {})[a.id] || null, models: modelsOf(a),
  resets: (prefs.resets || {})[a.id] || null })); // { count (held), usable (this minute), soonest, at }: the account row's "3 resets" (Dec 8, 2026)
function chatPrefs(key, eng) {
  if (key === 'new') return { ...prefs.draft, worktree: wt.draftState(prefs.draft.cwd) }; // worktree: the "Own worktree" switch of the new-chat box (Dec 18, 2026)
  if (isJam(key)) return { accountId: '', mode: 'full', model: '', effort: '', speed: '', browsers: false, jam: true }; // each chat in it has its own (Dec 31, 2026)
  if (eng === 'dot' || isDotKey(key)) return { accountId: '', mode: 'full', model: '', effort: '', speed: '', browsers: false, dot: true }; // the Dot answers itself: nothing to pick
  const p = prefs.chat[key] || {};
  if (isMixed(key)) { // any Claude or Codex account answers a mixed chat
    let a = getAcct(p.accountId);
    if (!a || !mixed.ENGINES.includes(a.engine)) a = getAcct(prefs.lastAccount.claude) || getAcct('main-claude');
    return { accountId: a.id, mode: p.mode || 'full', model: p.model || '', effort: p.effort || '', speed: p.speed || '', browsers: p.browsers !== false };
  }
  let acct = getAcct(p.accountId);
  if (!acct || acct.engine !== eng) acct = getAcct(prefs.lastAccount[eng]) || getAcct(`main-${eng}`);
  return { accountId: acct.id, mode: p.mode || 'full', model: p.model || '', effort: p.effort || '', speed: p.speed || '', browsers: p.browsers !== false };
}
// Two logins reporting the exact same limits at the same moment are almost certainly one account.
function pushAccounts() {
  const list = accountsOut();
  const sig = (u) => u && u.source === 'usage' ? u.windows.map((w) => w.label + w.used + '@' + w.resetsAt).join('|') : null;
  for (const a of list) { const s = sig(a.usage); if (!s) continue; const twin = list.find((b) => b !== a && b.engine === a.engine && sig(b.usage) === s && Math.abs(b.usage.at - a.usage.at) < 15 * 60000); if (twin) a.sameAs = twin.label; }
  send('accounts', { accounts: list });
}
function pushOrg() { send('org', { meta: prefs.meta, folders: prefs.folders, pinOrder: prefs.pinOrder, listOrder: prefs.listOrder || null, theme: prefs.theme, readAloud: !!prefs.readAloud, chrome: chromeOn(), sideWidth: prefs.sideWidth || 300, sideHidden: !!prefs.sideHidden, sideChatWidth: prefs.sideChatWidth || 420,
  compactList: !!prefs.compactList, folderNames: prefs.folderNames !== false, keepAwake: prefs.keepAwake !== false, canKeepAwake: canKeepAwake(), // the settings switch: only where the PC is this app's own (Dec 18, 2026)
  // auto-switch (Dec 7, 2026): for the account switcher's panel: on or off, each account's rule, the sliders' range
  autoSwitch: { on: prefs.autoSwitch !== false, rules: prefs.autoSwitchRules || {}, range: autoswitch.RANGE, defaults: autoswitch.ruleOf({}, '') } }); }
let wasActive = new Set(); let lastPushed = '';
function markRead(key) { if (prefs.unread && prefs.unread[key]) { delete prefs.unread[key]; savePrefs(); pushSessions(); } }
function pushSessions() {
  // "Done" marker: a chat that was working and has now gone quiet, and that you have not opened since.
  if (!prefs.unread) prefs.unread = {};
  const nowActive = new Set(); let changed = false;
  const out = sessions.filter((s) => !isSideKey(s.key)).map((s) => { // side chats show beside their chat, never in the list
    const recent = Date.now() - (s.mtime || s.updated) < 40000; // the file was written lately (cheap check first)
    // Gemini: Antigravity says itself whether a chat is running. Others: a real message in the last 40 s.
    const jam = jamHub ? jamHub.facts(s.key) : {}; const active = runs.has(s.key) || !!(jam.jam && jam.jam.working) || (s.engine === 'mixed' || s.engine === 'dot' || s.engine === 'jam' ? false : s.engine === 'antigravity' ? !!s.agyRunning : (recent && Date.now() - history.lastTalk(s.engine, s.file, s.mtime || s.updated) < 40000));
    if (active) nowActive.add(s.key);
    const askLive = runs.get(s.key) && runs.get(s.key).live && runs.get(s.key).live.ask; const asking = !!askLive || !!(jam.jam && jam.jam.asks); // waiting for your answer
    // "Needs you" (Dec 18, 2026): what it waits for (a question, a permission, a plan) and whether a usage limit stopped it; wt: its own worktree
    const askKind = askLive ? (askLive.kind === 'question' ? 'question' : askLive.kind === 'plan' ? 'plan' : 'permission') : '';
    const limited = !!(prefs.limited && prefs.limited[s.key]) && !runs.has(s.key); const cont = limited ? sched.contView(s.key) : null; const wtree = wt.info(s.cwd); // "Continue at reset": cont (Dec 18, 2026)
    return { key: s.key, engine: s.engine, title: s.title, cwd: s.cwd, updated: s.updated, running: runs.has(s.key), active, asking, askKind, limited, ...(cont ? { cont } : {}), ...(wtree ? { wt: wtree } : {}), done: !!prefs.unread[s.key], ...(cloudHub && cloudHub.away(s.key) ? { cloud: true } : {}), archivedFile: !!s.archivedFile, archived: !!s.archived, starred: !!s.starred, record: !!s.record, agents: P.agentsOf(s.key), ...(projHub ? projHub.facts(s.key) : {}), ...jam, ...(s.engines ? { engines: s.engines } : {}) };
  });
  wasActive = nowActive;
  if (changed) savePrefs();
  const sig = JSON.stringify(out.map((s) => [s.key, s.title, s.running, s.active, s.asking, s.askKind, s.limited, s.cont && [s.cont.on, s.cont.at], s.wt && [s.wt.branch, s.wt.gone, s.wt.note], s.done, s.updated, s.agents, s.archived, s.starred, s.project, s.worker, s.cloud, s.jam, s.seat]));
  if (sig !== lastPushed) { lastPushed = sig; send('sessions', out); }
  const n = out.filter((s) => s.done && !s.worker && !(s.seat && s.seat.made)).length; const q = out.filter((s) => (s.asking && !s.worker) || (s.project && s.project.waits)).length;
  if (host) host.attention({ waiting: q, done: n });
  pushSides(); // whether a side chat is answering (sent only when something changed)
  syncAwake();
}
// ---------- keep the PC awake while chats work (Dec 18, 2026; idea from T3 Code) ----------
// A run or a helper agent working holds the host's "prevent app suspension" (the desktop: powerSaveBlocker); idle lets go.
// The phone server's host has no such method and ignores it. The setting (prefs.keepAwake, on by default) is in the settings menu.
const awake = createAwake(() => host);
const canKeepAwake = () => !!(host && typeof host.keepAwake === 'function' && !(host.caps && host.caps.awake === false)); // the phone server's host has none
const runsHere = () => [...runs.values()].filter((r) => !r.cloud || !r.began); // not a reply that Claude's cloud works on: it goes on without this PC (Dec 29, 2026)
function syncAwake() { awake.sync(runsHere().length > 0 || P.busy(), prefs.keepAwake !== false); }
every(syncAwake, 5000); // a helper that ended or a setting changed with no list push
let agySessions = []; let agyBusy = false; let agyReady = !agy.installed();
// The chat list is YOUR order (Nov 24, 2026: a list sorted by recency kept moving under the pointer):
// activity never moves a chat, only dragging does.
// The first time, it starts from the newest-first order of that moment (once Gemini's list is in too).
// A chat that is not in it yet goes on top if it is new (talked to after the list was set up), or at the
// bottom if it is an old one that only just showed up.
function keepListOrder() {
  if (!prefs.listOrder) {
    if (!agyReady || !sessions.length) return false;
    prefs.listOrder = sessions.filter((s) => !isSideKey(s.key)).map((s) => s.key); prefs.listOrderAt = Date.now(); savePrefs(); return true;
  }
  if (!prefs.listOrderAt) prefs.listOrderAt = Date.now();
  const have = new Set(prefs.listOrder); const top = []; const bottom = [];
  for (const s of sessions) if (!have.has(s.key) && !isSideKey(s.key)) (s.updated > prefs.listOrderAt ? top : bottom).push(s.key);
  if (!top.length && !bottom.length) return false;
  prefs.listOrder = [...top, ...prefs.listOrder, ...bottom].slice(0, 5000); savePrefs(); return true;
}
// Mixed chats: each is one row, in place of the native sessions (one per engine) it holds. A record that
// is lost or deleted simply lets those sessions show up again as ordinary chats.
function withMixed(list) {
  const byKey = new Map(list.map((x) => [x.key, x]));
  const hidden = new Set(Object.keys(prefs.hiddenChats || {})); const rows = [];
  for (const m of mixed.all()) {
    const parts = [];
    for (const [eng, sid] of Object.entries(m.sessions)) { hidden.add(eng + ':' + sid); const x = byKey.get(eng + ':' + sid); if (x) parts.push(x); }
    const lastTurn = m.turns.length ? m.turns[m.turns.length - 1].at : 0;
    const updated = Math.max(m.created || 0, lastTurn, ...parts.map((x) => x.updated || 0));
    rows.push({ key: 'mixed:' + m.id, engine: 'mixed', id: m.id, file: mixed.fileOf(m.id), cwd: m.cwd, title: m.title || 'New chat', updated, mtime: updated,
      engines: [...new Set(m.turns.filter((t) => !t.pending || runs.has('mixed:' + m.id)).map((t) => t.engine))], parts: parts.map((x) => ({ engine: x.engine, file: x.file, key: x.key, id: x.id, ...(x.packed ? { packed: x.packed } : {}) })) });
  }
  return [...list.filter((x) => !hidden.has(x.key)), ...rows].sort((a, b) => b.updated - a.updated);
}
// A mixed chat's items, from each engine's own file, in time order. Every reply knows who wrote it
// (engine, account, model), so the window can say so above it.
const MIXED_READ = 30 * 1024 * 1024; // how much of each engine's file a mixed chat reads at once
function turnAt(m, engine, t) { let best = null; for (const x of m.turns) if (x.engine === engine && x.at <= t + 2000) best = x; return best; }
// a message this app sent: the record has a turn for it that started just before the engine wrote it down
const sentHere = (m, engine, t) => m.turns.some((x) => x.engine === engine && t >= x.at - 2000 && t <= x.at + 20000);
function mixedItems(m, engine, items) {
  let lastT = 0;
  return items.map((it) => {
    const t = Date.parse(it.ts || '') || lastT; lastT = t;
    const out = { ...it, src: engine, _t: t };
    if (it.role === 'user' && !it.midRun && sentHere(m, engine, t)) out.via = 'Tasmeer Multi';
    if (it.role !== 'user' && it.role !== 'note' && it.role !== 'model') {
      const turn = turnAt(m, engine, t);
      out.who = { engine, account: turn ? turn.account : '', model: it.model && it.model !== '<synthetic>' ? it.model : turn ? turn.model : '' };
    }
    return out;
  });
}
const byTime = (items) => items.map((it, i) => [it, i]).sort((a, b) => (a[0]._t - b[0]._t) || (a[1] - b[1])).map(([it]) => { const o = { ...it }; delete o._t; return o; });
function readMixed(s) { // the whole merged chat, and where each file was read up to (for following it)
  const m = mixedOf(s.key); const files = []; const items = [];
  for (const part of s.parts || []) {
    const fl = { engine: part.engine, file: part.file, end: 0 };
    try { const r = history.readTail(part.engine, part.file, MIXED_READ); fl.end = r.end; if (m) items.push(...mixedItems(m, part.engine, r.items)); } catch { /* not written yet */ }
    files.push(fl);
  }
  return { items: byTime(items), files };
}
const titleOf = (t) => String(t || '').split(/\s+Attached files? \(open from these paths\):/)[0].replace(/\s+/g, ' ').trim().slice(0, 90) || 'New chat';
// A new chat from the message box is a mixed chat when a Claude or Codex account starts it (Nov 25, 2026).
function newMixedChat(prompt, cwd, cloud = null) { // cwd: the chat's own worktree (Dec 18, 2026); cloud: it begins in Claude's cloud, on this Claude account (Dec 29, 2026)
  if (prefs.mixedChats === false && !cloud) return null;
  const a = cloud || getAcct(prefs.draft.accountId); if (!a || !mixed.ENGINES.includes(a.engine)) return null; // Gemini: an ordinary Antigravity chat
  const m = mixed.create({ cwd: cwd || prefs.draft.cwd || os.homedir(), title: titleOf(prompt) });
  const mk = 'mixed:' + m.id;
  prefs.chat[mk] = { accountId: a.id, mode: prefs.draft.mode || 'full', model: prefs.draft.model || '', effort: prefs.draft.effort || '', speed: prefs.draft.speed || '' };
  if (a.engine === 'claude') prefs.draft.speed = ''; // its fast mode is paid from credits: only for the chat it was picked for (Dec 31, 2026)
  prefs.lastAccount[a.engine] = a.id; savePrefs();
  refreshSessions();
  return mk;
}
// Changes written to the Claude app's records while it runs: it may write its old copy back over them, so each
// is looked at again now and then and written again if so (originals.js checkPending).
let pendingAt = 0;
async function checkOriginPending() {
  if (!prefs.originPending || !prefs.originPending.length || Date.now() - pendingAt < 20000) return;
  pendingAt = Date.now();
  const r = originals.checkPending(prefs.originPending, { appRunning: await originals.claudeAppRunning() });
  const changed = r.rewritten > 0 || r.keep.length !== prefs.originPending.length;
  prefs.originPending = r.keep;
  if (changed) { savePrefs(); history.forgetAppChats(); }
}
let searchedFor = null; let searchedAt = 0; // the list the search index was last told about, and when
const allRows = (base) => withMixed([...base, ...agySessions, ...dotSessions, ...(jamHub ? jamHub.rows() : [])]);
const cloudTimes = (list) => (cloudHub ? list.map((s) => { const at = cloudHub.at(s.key); return at > (s.updated || 0) ? { ...s, updated: at } : s; }) : list); // a chat in the cloud is as new as what was written there
let cloudWatched = false;
function refreshSessions(quick) { // quick === true: the check every 3 s; anything else: everything is looked at
  let base = [];
  try { base = history.list({ quick: quick === true }); } catch (e) { console.error('list failed', e); }
  sessions = cloudTimes(allRows(base));
  if (!cloudWatched && cloudHub && sessions.length) { cloudWatched = true; cloudHub.started(); } // what still works in the cloud since the app was last open
  if (srch && (base !== searchedFor || Date.now() - searchedAt > 2 * 60 * 1000)) { searchedFor = base; searchedAt = Date.now(); searchSync(); } // Dec 18, 2026: the search index picks up new and changed chat files (Dec 22: when the list is the very same one, only every 2 minutes, for a file it could not read)
  checkOriginPending().catch(() => {});
  if (keepListOrder()) pushOrg();
  pushSessions();
  if (!agyBusy && agy.installed()) {
    agyBusy = true;
    agy.list().then((l) => { if (agyReady && JSON.stringify(l) === JSON.stringify(agySessions)) return; if (!agySessions.length && l.length) usageLog('Gemini list: ' + l.length + ' chats'); agySessions = l; sessions = cloudTimes(allRows(base)); agyReady = true; searchSync(); if (keepListOrder()) pushOrg(); pushSessions(); }).catch((e) => { usageLog('Gemini list FAILED: ' + (e && e.stack || e)); }).finally(() => { agyBusy = false; agyReady = true; });
  }
}
// ---------- Dot (Dec 11, 2026) ----------
// Tasmeer: "i already have dot on my plan, can we access then from here? if yes then please make sure end to end".
// Each Codex account signed in with ChatGPT shows its Dots (OpenAI's agent in ChatGPT) as chats, "dot:<id>", under
// "Dot". Asked with that account's own sign-in (src/dots.js) once a minute: one list, and one call for every room's
// newest message. Opening one reads its room; sending posts to it, and the Dot's messages after it are its answer.
let dotSessions = []; let dotBusy = false; let dotAt = 0;
const DOT_LIST_MS = () => envMs('TM_DOT_LIST_MS', 60000);
const DOT_RETRY_MS = () => envMs('TM_DOT_RETRY_MS', 10000); // an account whose Dots are not shown yet, after a failed ask
const dotHome = (s) => { const a = getAcct(s.acctId); return a ? engine.accountDir(root(), a) : null; };
const dotClient = (s) => { const h = dotHome(s); return h && dots.authOf(h) ? dots.client(h) : null; };
async function refreshDots(force) {
  if (dotBusy || (!force && Date.now() - dotAt < DOT_LIST_MS())) return;
  dotBusy = true; dotAt = Date.now(); let soon = false;
  try {
    const out = []; const seen = new Set();
    for (const a of prefs.accounts.filter((x) => x.engine === 'codex' && !x.byok && engine.isSignedIn(root(), x))) {
      const home = engine.accountDir(root(), a);
      if (!dots.authOf(home)) continue; // an API-key login has no Dots
      const c = dots.client(home);
      const [lr, rr] = await Promise.allSettled([c.list(), c.rooms()]);
      if (lr.status === 'rejected') { // a passing failure keeps this account's Dots in the list as they were
        usageLog(`Dot list for ${label(a)}: ${lr.reason.message}`);
        let kept = 0; for (const s of dotSessions) if (s.acctId === a.id && !seen.has(s.id)) { seen.add(s.id); out.push(s); kept += 1; }
        if (!kept) soon = true; // none of its Dots shown yet (a failure at start-up): ask again soon, not a minute later
        continue;
      }
      // the rooms only add each Dot's newest message: without them the Dots still show (as last seen, else by age)
      if (rr.status === 'rejected') usageLog(`Dot rooms for ${label(a)}: ${rr.reason.message}`);
      const list = lr.value; const rooms = rr.status === 'fulfilled' ? rr.value : new Map(dotSessions.filter((s) => s.acctId === a.id).map((s) => [s.id, s.latest || {}]));
      for (const d of list) {
        if (seen.has(d.id)) continue; seen.add(d.id); // one ChatGPT account signed in twice: its Dots once
        const r = rooms.get(d.id) || {};
        const updated = r.latestAt || d.created || 0;
        out.push({ key: 'dot:' + d.id, engine: 'dot', id: d.id, acctId: a.id, title: d.name, cwd: 'Dot', updated, mtime: updated, dot: { ...d, roomId: d.roomId || r.roomId || '' }, latest: r });
      }
    }
    noteDotNews(out);
    const was = dotSessions.map((s) => s.key + s.updated + s.title).join('|');
    dotSessions = out;
    if (out.map((s) => s.key + s.updated + s.title).join('|') !== was) refreshSessions();
  } finally { dotBusy = false; if (soon) dotAt = Date.now() - DOT_LIST_MS() + DOT_RETRY_MS(); }
}
// A Dot message that came while you were elsewhere: its chat is marked, and you are told once. What was there when the
// app first saw a Dot is not news (marked only when ChatGPT says you have not read it); one you read in ChatGPT is not.
function noteDotNews(list) {
  if (!prefs.dotSeen) prefs.dotSeen = {};
  if (!prefs.unread) prefs.unread = {};
  let changed = false;
  for (const s of list) {
    const r = s.latest || {}; if (!r.latestId || prefs.dotSeen[s.key] === r.latestId) continue;
    const first = !prefs.dotSeen[s.key];
    prefs.dotSeen[s.key] = r.latestId; changed = true;
    if (!r.fromDot || r.latestAt <= r.readAt || runs.has(s.key)) continue; // yours, read already, or a run says it itself
    if (host.isLooking() && view && view.key === s.key) continue;
    prefs.unread[s.key] = Date.now();
    if (!first) host.notify({ title: prefs.meta[s.key]?.title || s.title, body: r.preview || 'A new message.', onClick: () => showChat(s.key) });
  }
  if (changed) { savePrefs(); pushSessions(); }
}
// A Dot's chat, opened: its room's newest page; older ones on "more"; anything new followed while it is open.
const DOT_FOLLOW_MS = () => envMs('TM_DOT_FOLLOW_MS', 10000);
function openDot(s) {
  const key = s.key; const title = () => prefs.meta[key]?.title || s.title;
  const v = { key, engine: 'dot', id: s.id, acctId: s.acctId, room: '', who: null, lastId: '', more: null, busy: true, nextAt: 0, readTo: 0 };
  view = v;
  pushPrefsFor(key, 'dot'); pushLive(key); pushQueue(key);
  const c = dotClient(s);
  if (!c) { v.busy = false; send('view', { key, engine: 'dot', cwd: s.cwd, title: title(), items: [], more: false, error: dots.WORDS.signin }); return; }
  c.open(s.dot).then((o) => {
    if (view !== v) return;
    Object.assign(v, { room: o.room, who: o.who, lastId: o.lastId, more: o.more, busy: false, nextAt: Date.now() + DOT_FOLLOW_MS() });
    send('view', { key, engine: 'dot', cwd: s.cwd, title: title(), items: o.items, more: !!o.more });
    if (o.lastId) { if (!prefs.dotSeen) prefs.dotSeen = {}; prefs.dotSeen[key] = o.lastId; savePrefs(); }
    dotRead(v, c, o.lastAt, o.readAt);
  }, (e) => { if (view !== v) return; v.busy = false; send('view', { key, engine: 'dot', cwd: s.cwd, title: title(), items: [], more: false, error: e.message }); });
}
function followDot(v) {
  if (v.busy || !v.room || Date.now() < v.nextAt) return;
  const s = sessions.find((x) => x.key === v.key); const c = s && dotClient(s); if (!c) return;
  v.busy = true;
  c.after(v.room, v.lastId).then((msgs) => {
    if (view !== v || !msgs.length) return;
    v.lastId = msgs[msgs.length - 1].id;
    const items = dots.itemsOf(msgs, v.who);
    if (items.length) send('append', { key: v.key, items });
    if (!prefs.dotSeen) prefs.dotSeen = {};
    prefs.dotSeen[v.key] = v.lastId; savePrefs();
    dotRead(v, c, Date.parse(msgs[msgs.length - 1].created_at) || 0, 0);
  }, () => { /* a passing failure: the next look tries again */ }).finally(() => { v.busy = false; v.nextAt = Date.now() + (runs.has(v.key) ? Math.min(2500, DOT_FOLLOW_MS()) : DOT_FOLLOW_MS()); });
}
// Read while you look at it, in ChatGPT too (as Codex marks a Dot's room read when you look at it).
function dotRead(v, c, lastAt, readAt) {
  if (!host.isLooking() || !lastAt || lastAt <= readAt || lastAt <= v.readTo) return;
  v.readTo = lastAt;
  c.markRead(v.room, lastAt).catch(() => {});
}
function moreDot(v) {
  if (!v.more || v.paging || !v.room) return;
  const s = sessions.find((x) => x.key === v.key); const c = s && dotClient(s); if (!c) return;
  v.paging = true;
  c.older(v.room, v.more, v.who).then((r) => { if (view !== v) return; v.more = r.more; send('prepend', { key: v.key, items: r.items, more: !!r.more }); }, () => {}).finally(() => { v.paging = false; });
}
// Every message of a Dot's chat, oldest first (export, another chat reading it): its newest pages, up to `pages`.
async function dotItems(s, pages = 25) {
  const c = dotClient(s); if (!c) throw new Error(dots.WORDS.signin);
  const o = await c.open(s.dot); let items = o.items; let more = o.more;
  for (let i = 1; i < pages && more; i += 1) { const r = await c.older(o.room, more, o.who); items = [...r.items, ...items]; more = r.more; }
  return items;
}
// A message to a Dot, from you or another chat: a run that waits for its answer. A newer message while it waits
// takes over the wait (the Dot reads them all). A Dot cannot open files from this PC.
function dotSend(key, text, files) {
  const s = sessions.find((x) => x.key === key); if (!s) return 'refused';
  if (Array.isArray(files) && files.length) { host.message({ type: 'info', message: 'A Dot cannot open files from this PC.', detail: 'Send it words only. To give it a file, share the file with it in ChatGPT.' }); return 'refused'; }
  const prompt = String(text || '').trim(); if (!prompt) return;
  const was = runs.get(key);
  if (was && was.dot && !was.done) { was.replaced = true; was.handle.stop(); }
  const st = startDotRun(key, s, prompt);
  return st.error ? 'refused' : 'sent';
}
function startDotRun(key, s, prompt, opts = {}) {
  const acct = { id: 'dot:' + s.acctId, engine: 'dot', name: prefs.meta[key]?.title || s.title };
  const live = { user: prompt, text: '', thinking: '', phase: 'waiting', prep: '', account: label(acct), engine: 'dot', error: null, suggest: null, startedAt: Date.now(), step: null, running: [], sub: null, steps: 0, subSteps: 0, said: [], from: opts.from ? { key: opts.from.key, title: opts.from.title } : null, moved: null };
  const entry = { live, handle: null, key, acct, p: {}, cwd: '', from: opts.from || null, reportBack: !!opts.reportBack, hop: opts.hop || 0, message: opts.message || '', reply: '', waiters: [], done: false, tried: [], dot: true };
  const c = dotClient(s);
  if (!c) { live.error = dots.WORDS.signin; runs.set(key, entry); pushLive(key); runs.delete(key); return { error: live.error }; }
  let inner = null;
  entry.handle = { stop: () => { if (inner) inner.stop(); else onDotEvent(entry, { kind: 'done', error: 'Stopped.' }); }, alive: () => !entry.done };
  runs.set(key, entry); pushLive(key); pushSessions();
  const known = view && view.key === key && view.room && view.who ? Promise.resolve({ room: view.room, who: view.who }) : c.open(s.dot);
  known.then((o) => {
    if (entry.done) return;
    inner = dots.run({ client: c, room: o.room, who: o.who, prompt, pollMs: envMs('TM_DOT_POLL_MS', 2500), quietMs: envMs('TM_DOT_QUIET_MS', 8000), waitMs: envMs('TM_DOT_WAIT_MS', 5 * 60000) }, (ev) => onDotEvent(entry, ev));
  }, (e) => onDotEvent(entry, { kind: 'done', error: e.message }));
  return { entry };
}
function onDotEvent(entry, ev) {
  if (entry.done) return;
  const key = entry.key; const v = view && view.key === key ? view : null;
  if (ev.kind === 'sent') { if (ev.at) { entry.live.userAt = ev.at; pushLive(key); } if (v) v.nextAt = 0; return; } // the open chat shows it at once (ChatGPT's time: the window matches it)
  if (ev.kind === 'text') { // the answer so far; this run tells you of it, so the list's own check does not again
    entry.reply = entry.reply ? entry.reply + '\n\n' + ev.text : String(ev.text || '');
    if (ev.id) { if (!prefs.dotSeen) prefs.dotSeen = {}; prefs.dotSeen[key] = ev.id; savePrefs(); }
    if (v) v.nextAt = 0; return;
  }
  if (ev.kind !== 'done') return;
  if (v) v.nextAt = 0;
  if (!ev.error && !entry.reply) { endDotQuietly(entry); return; } // no answer yet: it shows when it comes
  if (entry.replaced && ev.error === 'Stopped.') { endDotQuietly(entry); return; } // a newer message waits now
  finishRun(entry, ev);
  dotAt = 0; // the list's time and newest message, now
}
function endDotQuietly(entry) {
  entry.done = true;
  if (runs.get(entry.key) === entry) runs.delete(entry.key);
  lastRunEnd.set(entry.key, Date.now());
  send('live', { key: entry.key, live: null }); pushSessions(); restartIfIdle();
  if (entry.from && entry.reportBack && !entry.replaced) entry.reply = `(${entry.acct.name} has not answered yet. A Dot answers when it decides to; its answer will show in its chat.)`;
  if (!entry.replaced) afterRun(entry, {});
}
every(() => { refreshDots().catch((e) => usageLog('Dot list FAILED: ' + (e && e.stack || e))); }, Math.min(5000, DOT_LIST_MS(), DOT_RETRY_MS()));
function pushPrefsFor(key, eng) { send('chat-prefs', { key, ...chatPrefs(key, eng), place: cloudHub ? cloudHub.state(key) : null }); } // place: this PC or Claude's cloud (the switch in the message box)
// The part of a chat that was answered in Claude's cloud, put where it belongs by time (Dec 29, 2026; src/cloudhub.js). start > 0: older parts of
// the chat are not on the screen yet; until: the part from there on is on it already.
const timeOfItem = (i) => Date.parse((i && i.ts) || '') || 0;
function cloudShape(key, items) { // in a chat that Claude and GPT share, every answer says who wrote it
  if (!isMixed(key)) return items; const a = getAcct(cloudHub.store.rec(key).accountId); return items.map((it) => (it.role === 'user' || it.role === 'note' ? it : { ...it, src: 'claude', who: { engine: 'claude', account: a ? label(a) : '', model: it.model || '' } }));
}
function withCloud(key, items, start = 0, until = 0) {
  const all = cloudHub ? cloudHub.items(key) : []; if (!all.length) return items; const first = start > 0 ? timeOfItem(items.find((i) => i.ts)) : 0;
  const there = cloudShape(key, all).filter((i) => timeOfItem(i) >= first && (!until || timeOfItem(i) < until)); const out = []; let j = 0; let t = 0;
  for (const it of items) { t = timeOfItem(it) || t; while (j < there.length && timeOfItem(there[j]) < t) out.push(there[j++]); out.push(it); } return [...out, ...there.slice(j)];
}
function pushLive(key) { const r = runs.get(key); send('live', { key, live: r ? r.live : null }); }
// Streamed words and thinking change many times a second: they reach the window at most every 80 ms.
const liveTimers = new Map();
function pushLiveSoon(entry) {
  if (liveTimers.has(entry)) return;
  liveTimers.set(entry, setTimeout(() => { liveTimers.delete(entry); if (!entry.done) pushLive(entry.key); }, 80));
}
// Messages waiting for a chat to be free (yours, typed while it worked, or another chat's): shown under
// the chat as "Queued" and sent, in order, the moment it is free.
function queueOf(key) { return (prefs.queue && prefs.queue[key]) || []; }
function pushQueue(key) { send('queue', { key, items: queueOf(key).map((i) => ({ id: i.id, text: i.prompt, by: i.by, from: i.from || null, at: i.at, note: i.note || '', ...(i.jam && !i.jam.direct ? { jam: (jamHub && jamHub.nameOf('jam:' + i.jam.jid)) || 'the jam' } : {}) })) }); } // jam: its own wake-up, not words of yours (Dec 31, 2026)

// ---------- prompt stash (Dec 18, 2026; idea from T3 Code) ----------
// "Stash" parks the message box (words and attached files) for its chat and empties the box; "Stashed (n)" brings one back
// above anything typed since. Kept in prefs (at most 20 per chat), so it survives a restart; the phone has it too.
// The window picks in two steps (pick, apply, drop) so a phone link that drops in between never loses a draft.
const stashKey = (k) => (typeof k === 'string' && k && k.length <= 200 ? k : null);
function pushStash(key) { send('stash', { key, items: stash.listOf(prefs, key).map((x) => ({ id: x.id, label: stash.label(x), at: x.at })) }); }
function setStash(key, list) { if (!prefs.stash) prefs.stash = {}; if (list.length) prefs.stash[key] = list; else delete prefs.stash[key]; savePrefs(); pushStash(key); }
handle('stash-add', (_e, key, draft) => {
  key = stashKey(key); if (!key) return false;
  const was = stash.listOf(prefs, key); const now = stash.add(was, draft);
  if (now === was) return false; // an empty box is not stashed
  setStash(key, now); return true;
});
handle('stash-pick', (_e, key, id, typed, attached) => {
  key = stashKey(key); const item = key && stash.listOf(prefs, key).find((x) => x.id === id);
  if (!item) return null;
  const c = stash.clean({ files: attached }); // what the box holds now: only well-formed files count
  return stash.mergeBack(item, typeof typed === 'string' ? typed : '', c ? c.files : []);
});
handle('stash-drop', (_e, key, id) => { key = stashKey(key); if (!key) return false; const r = stash.take(stash.listOf(prefs, key), id); if (!r.item) return false; setStash(key, r.list); return true; });

// ---------- context nearly full (Dec 18, 2026; idea from OpenCode and T3 Code) ----------
// How full a chat's context is, from the CLI's own numbers (src/context.js): Claude's usage on its latest reply, Codex's
// token_count events. Read from the chat file's end when the chat is opened and as it grows; a Claude run reports it live.
const ctxByKey = new Map(); const ctxSent = new Map(); const ctxReadAt = new Map();
function contextOut(key) {
  const c = ctxByKey.get(key) || null;
  return { key, engine: c ? c.engine : '', tokens: c ? c.tokens : 0, window: c ? c.window : 0, chip: c && !(cloudHub && cloudHub.away(key)) ? context.chip(c, c.engine, c.engine === 'claude') : null };
}
function setContext(key, c) {
  if (c) ctxByKey.set(key, c); else ctxByKey.delete(key);
  const out = contextOut(key); const sig = JSON.stringify(out);
  if (ctxSent.get(key) !== sig) { ctxSent.set(key, sig); send('context', out); }
}
function readContextFile(key) { // the newest reading in the chat's file(s): a mixed chat looks at the file written last first
  const s = sessions.find((x) => x.key === key); if (!s) return null;
  let model = ''; try { model = chatPrefs(key, s.engine).model || ''; } catch { /* no settings for this kind of chat */ }
  const parts = (s.engine === 'mixed' ? (s.parts || []) : [{ engine: s.engine, file: s.file }]).filter((x) => x.file && (x.engine === 'claude' || x.engine === 'codex'));
  const at = (f) => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } };
  for (const part of parts.sort((a, b) => at(b.file) - at(a.file))) { const r = context.readLast(part.engine, part.file, part.engine === 'claude' ? model : ''); if (r) return { ...r, engine: part.engine }; }
  return null;
}
const ctxLater = new Map();
function refreshContext(key, force) { // at most every 1.5 s per chat (a run writes its file all the time); a read that waits is done once, when the time is up
  const wait = 1500 - (Date.now() - (ctxReadAt.get(key) || 0));
  if (!force && wait > 0) { if (!ctxLater.has(key)) ctxLater.set(key, setTimeout(() => { ctxLater.delete(key); refreshContext(key, true); }, wait)); return; }
  ctxReadAt.set(key, Date.now());
  try { setContext(key, readContextFile(key)); } catch { /* a busy file: the next check */ }
}

// ---------- open / follow a chat ----------
// openChat() also sends the chat's stash list and its context reading (Dec 18, 2026); openChatBase() is the opening itself.
// the entry a Claude chat continues from (null for other engines or an unreadable file)
function claudeLeaf(engineName, file) { if (engineName !== 'claude') return null; try { const v = branchLib.view(file); return v ? v.leaf : null; } catch { return null; } }
function openChat(key) { openChatBase(key); pushStash(key); refreshContext(key, true); if (reviewHub) reviewHub.onOpen(key); if (termHub) termHub.onOpen(key); if (cloudHub) cloudHub.opened(key); } // reviewHub: the Changes panel's comments, watch and badge (Dec 18, 2026)
// ---------- the GPT chats, in step with ChatGPT (Dec 26, 2026; src/codexlist.js, src/packed.js) ----------
let codexList = null; let packedChats = null;
function startCodexSync() {
  codexList = createCodexList({ dir: engine.MAIN.codex, file: path.join(root(), 'codex-list.json'), ask: (steps) => sidechat.appServer(steps), log: usageLog,
    others: () => history.list({ quick: true }).filter((s) => s.engine === 'codex' && s.shown && !s.archivedFile && !s.packed).map((s) => s.id) });
  packedChats = createPacked({ dir: path.join(root(), 'unpacked'), nodeExe: () => process.env.TM_NODE || (process.versions.electron ? 'node' : process.execPath) });
  history.setCodex({ known: codexList.known(), copyOf: packedChats.copyOf }); setTimeout(() => syncCodex(), envMs('TM_CODEX_LIST_MS', 1500)).unref?.();
}
// Ask Codex when its own files changed: at the start, when you come back to the window, and once a minute while it is in sight.
function syncCodex(o) { if (codexList) codexList.look(o).then((is) => { if (!is || stopped) return; history.setCodex({ known: codexList.known() }); refreshSessions(); }).catch((e) => usageLog('Codex chat list FAILED: ' + (e && e.stack || e))); }
every(() => syncCodex({ minMs: !host || !host.isShown || host.isShown() ? 60000 : 5 * 60000 }), 15000);
const packedAway = (x) => !!(x && x.packed && !x.packed.every((z) => packedChats.copyOf(z)));
async function unpackAway(list) { // chats, or parts of a shared one; throws in plain words. -> true when something was unpacked
  const away = list.filter(packedAway); for (const x of away) { const r = await packedChats.openAll(x.packed); if (r.error) throw new Error(r.error); } if (away.length) refreshSessions(); return away.length > 0;
}
const withFiles = async (s) => ((await unpackAway([s, ...(s.parts || [])])) ? sessions.find((x) => x.key === s.key) || s : s); // the chat as it is once every file of it can be read
function openChatBase(key) {
  if (isJam(key)) {
    const j = jamHub.open(key); if (!j) return; view = { key, engine: 'jam' };
    send('view', { key, engine: 'jam', cwd: j.folder, title: titleFor(key), items: jamHub.items(j.id), more: false }); pushPrefsFor(key, 'jam'); pushLive(key); pushQueue(key); return;
  }
  jamHub.shut();
  if (isMixed(key)) {
    const s = sessions.find((x) => x.key === key); const m = mixedOf(key); if (!s || !m) return;
    const show = (x, why) => { const r = readMixed(x); view = { key, engine: 'mixed', files: r.files }; send('view', { key, engine: 'mixed', cwd: m.cwd, title: prefs.meta[key]?.title || x.title, items: withCloud(key, why ? [{ role: 'note', text: why }, ...r.items] : r.items), more: false }); };
    pushPrefsFor(key, 'mixed'); pushLive(key); pushQueue(key); if (!s.parts.some(packedAway)) { show(s); return; }
    view = { key, engine: 'mixed', files: [] }; withFiles(s).then((x) => { if (view?.key === key) show(x); }, (e) => { if (view?.key === key) show(s, 'What GPT wrote in this chat is missing here. ' + e.message); }); // its GPT part was packed by Codex
    return;
  }
  if (key === 'new') {
    const a = getAcct(prefs.draft.accountId) || getAcct('main-claude');
    view = { key: 'new', engine: a.engine };
    send('view', { key: 'new', engine: a.engine, cwd: prefs.draft.cwd, title: 'New chat', items: [], more: false });
    pushPrefsFor('new', a.engine); pushLive('new'); pushQueue('new');
    return;
  }
  const s = sessions.find((x) => x.key === key);
  if (!s) return;
  if (s.engine === 'dot') { openDot(s); return; }
  if (s.engine === 'antigravity') {
    view = { key, engine: s.engine, id: s.id, file: s.file, count: 0 };
    pushPrefsFor(key, s.engine); pushLive(key); pushQueue(key);
    agy.items(s.file).then((r) => {
      if (view?.key !== key) return;
      view.count = r.items.length;
      send('view', { key, engine: s.engine, cwd: s.cwd, title: prefs.meta[key]?.title || s.title, items: r.items, more: false, error: r.error });
    });
    return;
  }
  if (packedAway(s)) { // Codex has packed this older chat: unpack it into a copy of ours first, then open it as any other (Dec 26, 2026)
    view = { key, engine: s.engine, id: s.id }; pushPrefsFor(key, s.engine); pushLive(key); pushQueue(key);
    withFiles(s).then(() => { if (view?.key === key) openChatBase(key); }, (e) => { if (view?.key === key) send('view', { key, engine: s.engine, cwd: s.cwd, title: prefs.meta[key]?.title || s.title, items: [], more: false, error: e.message }); });
    return;
  }
  let r;
  try { r = history.readBefore(s.engine, s.file); } catch (e) { send('view', { key, engine: s.engine, cwd: s.cwd, title: s.title, items: [], more: false, error: e.message }); return; }
  view = { key, engine: s.engine, id: s.id, file: s.file, start: r.start, end: r.size, leaf: claudeLeaf(s.engine, s.file), first: timeOfItem(r.items.find((i) => i.ts)) };
  send('view', { key, engine: s.engine, cwd: s.cwd, title: prefs.meta[key]?.title || s.title, items: withCloud(key, sched.withNotes(key, r.items, r.start), r.start), more: r.start > 0 });
  pushPrefsFor(key, s.engine); pushLive(key); pushQueue(key);
}
// Follow the open file: anything written by this app, Orca, a terminal or the desktop app shows up here.
let agyFollow = false;
every(() => {
  if (view && view.engine === 'jam') return; // its page comes as it is written (src/jamhub.js)
  if (view && view.engine === 'dot') { followDot(view); return; }
  if (view && view.engine === 'antigravity' && view.file && !agyFollow) {
    const v = view; let mt = 0; try { mt = fs.statSync(v.file).mtimeMs; try { mt = Math.max(mt, fs.statSync(v.file + '-wal').mtimeMs); } catch { /* no wal */ } } catch { return; }
    if (v.mtime === mt) return;
    v.mtime = mt; agyFollow = true;
    agy.items(v.file).then((r) => { if (view === v && r.items.length > v.count) { send('append', { key: v.key, items: r.items.slice(v.count) }); v.count = r.items.length; } }).finally(() => { agyFollow = false; });
    return;
  }
  if (view && view.files) { // a mixed chat: every engine's file, and any engine that just joined
    const v = view; const s = sessions.find((x) => x.key === v.key); const m = mixedOf(v.key);
    if (s) for (const part of s.parts || []) if (!v.files.some((x) => x.file === part.file)) v.files.push({ engine: part.engine, file: part.file, end: 0 });
    const out = [];
    // Dec 21, 2026, round 2: a Claude part that was rewound somewhere else (terminal, Rewind here) is read again whole
    for (const fl of v.files) { if (fl.engine !== 'claude') continue; try { const bv = branchLib.view(fl.file); if (bv && fl.leaf && bv.wentAnotherWay(fl.leaf)) { openChatBase(v.key); refreshContext(v.key); return; } if (bv) fl.leaf = bv.leaf; } catch { /* busy */ } }
    for (const fl of v.files) { try { const r = history.readAfter(fl.engine, fl.file, fl.end); if (r.end > fl.end) { fl.end = r.end; if (m) out.push(...mixedItems(m, fl.engine, r.items)); } } catch { /* busy */ } }
    if (out.length && view === v) { send('append', { key: v.key, items: byTime(out) }); refreshContext(v.key); }
    return;
  }
  if (!view || !view.file || view.engine === 'antigravity') return;
  try {
    if (view.engine === 'codex') { const cur = sessions.find((x) => x.key === view.key); if (cur && cur.file && cur.file !== view.file) { openChatBase(view.key); return; } } // Dec 21, 2026, round 2: a Codex chat taken back has a newer file
    // Dec 21, 2026, round 2: the chat was rewound somewhere else (Esc Esc in the terminal, "Rewind" here): what the window showed past that point is gone, so the whole view is read again
    if (view.engine === 'claude' && view.leaf && fs.statSync(view.file).size > view.end) { const bv = (() => { try { return branchLib.view(view.file); } catch { return null; } })(); if (bv && bv.wentAnotherWay(view.leaf)) { openChatBase(view.key); refreshContext(view.key); return; } if (bv) view.leaf = bv.leaf; }
    const r = history.readAfter(view.engine, view.file, view.end);
    if (r.end > view.end) { view.end = r.end; if (r.items.length) send('append', { key: view.key, items: r.items }); refreshContext(view.key); }
  } catch { /* file busy */ }
}, 800);
every(() => refreshSessions(true), 3000);
atStart.push(() => { if (agy.installed()) { agy.init({ dataDir: root() }); agy.refreshModels().then(() => pushAccounts()).catch(() => {}); } }); // init: the saved model list, and a hidden service left idle

// Every login's models, from the provider itself (Dec 22, 2026; src/models.js): Claude Code is asked at start, every hour, once a
// run reports a new version of it, and again a minute later when it could only give its short list (its sign-in had just run out);
// Antigravity when its list is older than 6 hours; Codex keeps its own list fresh. Every 3
// hours the newest published CLI versions are read (npm's public registry, nothing about you is sent), for the updater below.
let listsBusy = false; let latestAt = 0; let latestTried = 0;
const latestOf = (name) => new Promise((resolve) => {
  const req = require('https').get(`https://registry.npmjs.org/${name.replace('/', '%2F')}/latest`, { timeout: 10000 }, (res) => {
    let b = ''; res.on('data', (d) => { b += d; if (b.length > 200000) req.destroy(); }); res.on('end', () => { try { resolve(String(JSON.parse(b).version || '')); } catch { resolve(''); } });
  });
  req.on('error', () => resolve('')); req.on('timeout', () => { req.destroy(); resolve(''); });
});
async function refreshLists(force = false) {
  const fake = !!process.env.TM_CLAUDE_EXE; if (listsBusy || (fake && !process.env.TM_MODELS_EXE)) return; // tests: only with a stand-in for the list too
  listsBusy = true; let changed = false;
  try {
    for (const a of prefs.accounts.filter((x) => x.engine === 'claude' && !x.byok)) {
      if (!engine.isSignedIn(root(), a) || (!force && !modelLists.due(root(), a.id, { version: installedOf(a) }))) continue;
      if (freeMb() < 0.8 * 1024) break; // as the limit checks do: next time
      if (modelLists.keep(root(), a.id, await engine.probeClaudeModels(root(), a).catch(() => null))) changed = true;
    }
    const given = process.env.TM_CLI_LATEST; // tests: the newest versions, with no network
    if ((!fake || given) && Date.now() - latestAt > 3 * 3600 * 1000 && Date.now() - latestTried > 10 * 60 * 1000) { latestTried = Date.now(); // offline: again in 10 minutes
      const { claude, codex } = given ? JSON.parse(given) : Object.fromEntries(await Promise.all(Object.entries(cliup.CLIS).map(async ([k, c]) => [k, await latestOf(c.pkg)])));
      if (claude || codex) { latestAt = Date.now(); cliLatest = { claude, codex }; changed = true; }
    }
  } finally { listsBusy = false; }
  if (changed) pushAccounts();
}
atStart.push(() => setTimeout(() => refreshLists(true), Number(process.env.TM_MODELS_FIRST_MS) || 15000));
every(() => refreshLists(), modelLists.AGAIN_MS); // looks every minute, asks only what is due
every(() => { if (agy.installed()) agy.refreshModels().then(() => pushAccounts()).catch(() => {}); }, 6 * 3600 * 1000);

// ---------- Claude Code and Codex kept up to date (Dec 22, 2026; src/cliup.js does one update, safely) ----------
// Tasmeer: "these type of things should be happening auto updating in our app". On unless switched off in the settings menu; on the
// desktop only (the phone server's copies belong to its installer). Looked at every minute, one update at a time, in the background.
// A version that is no good is tried three times, 3 hours apart, then left until the next one. cli-updates.log says what was done.
let cliBusy = false; const canCliUp = () => hubOpts.where === 'desktop'; const cliRec = (kind) => { prefs.cli = prefs.cli || {}; return (prefs.cli[kind] = prefs.cli[kind] || {}); };
function cliLog(line) { const f = path.join(root(), 'cli-updates.log'); try { const was = fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).slice(-199) : []; fs.writeFileSync(f, [...was, new Date().toISOString() + ' ' + line].join('\n') + '\n'); } catch { /* not writable */ } }
// does the new Claude Code still answer the way this app talks to it? (its model list; no login, no model called)
const cliCheck = async (kind, bin, env) => { if (kind !== 'claude' || process.env.TM_CLI_NO_ASK) return ''; const r = await engine.probeClaudeModels(root(), null, 90000, { command: bin.command, env }); return r && r.models && r.models.length ? '' : 'the new one gave no model list'; };
async function updateClis() {
  if (cliBusy || stopped || !canCliUp()) return; cliBusy = true; const HOUR = 3600 * 1000;
  try {
    for (const kind of Object.keys(cliup.CLIS)) {
      const to = cliLatest[kind]; const has = cliup.installed(kind); const rec = cliRec(kind); const said = JSON.stringify(cliState[kind] || null); const say = (st) => { if (st) cliState[kind] = st; else delete cliState[kind]; if (JSON.stringify(cliState[kind] || null) !== said || (st && st.step)) pushAccounts(); };
      if (!to || !has || prefs.autoCli === false || !prefs.accounts.some((a) => a.engine === kind) || !modelLists.newer(to, has)) { say(null); if (has) cliup.sweep(kind); continue; }
      const t = rec.tries && rec.tries.v === to ? rec.tries : null; if (t && (t.n >= 3 || Date.now() - t.at < 3 * HOUR)) { say({ to, why: t.why }); continue; }
      const r = await cliup.update(kind, to, { check: cliCheck, onStep: (step) => say({ to, step }) }).catch((e) => ({ why: String((e && e.message) || e).slice(0, 140) })); if (stopped || prefs.autoCli === false) { say(null); continue; } // switched off meanwhile
      if (r.wait) { say({ to, wait: true, ready: !!r.ready, why: r.why }); continue; }
      if (!r.ok) { rec.tries = { v: to, n: r.cannot ? 3 : (t ? t.n : 0) + 1, at: Date.now(), why: r.why }; cliLog(`${kind} ${has} stays, ${to} did not go in: ${r.why}`); savePrefs(); say({ to, why: r.why }); continue; }
      delete rec.tries; if (!r.same) { rec.done = { from: r.from, to: r.to, at: Date.now() }; cliLog(`${kind} ${r.from} -> ${r.to}`); } savePrefs(); delete cliState[kind]; pushAccounts();
      // the new version can offer new models: every login's list, now
      if (kind === 'claude') await refreshLists(true); else for (const a of prefs.accounts.filter((x) => x.engine === 'codex' && !x.byok && engine.isSignedIn(root(), x))) await sidechat.appServer([() => ({ method: 'model/list', params: {} })], { env: engine.envFor(root(), a), keepHome: true }).catch(() => null);
      pushAccounts();
    }
  } finally { cliBusy = false; }
}
atStart.push(() => { if (canCliUp()) for (const kind of Object.keys(cliup.CLIS)) if (cliup.repair(kind)) cliLog(kind + ': an update was cut off, the old one went back'); });
every(() => updateClis().catch((e) => cliLog('stopped: ' + ((e && e.message) || e))), envMs('TM_CLI_EVERY_MS', 60 * 1000));

// Slash commands and skills, as Claude Code reports them. Cached, refreshed in the background.
let commands = [];
const commandsFile = () => path.join(root(), 'commands.json');
function refreshCommands() {
  const acct = getAcct('main-claude'); if (!acct) return;
  engine.probeCommands(root(), acct).then((p) => {
    const list = engine.commandList(p);
    if (list.length) { commands = list; try { fs.writeFileSync(commandsFile(), JSON.stringify(list)); } catch { /* ignore */ } send('commands', allCommands()); }
  }).catch(() => {});
}
// Dec 21, 2026, round 2: the same list carries Codex's and Gemini's items (each has an `engine`; Claude's have none), read from their
// folders (read-only) and looked at again every 20 s, so a prompt or skill you add shows up without a restart.
let engineCmds = []; let engineSig = '';
const allCommands = () => [...commands, ...engineCmds];
function refreshEngineCommands() {
  try { const l = enginecmds.all(); const sig = enginecmds.signature(l); if (sig !== engineSig) { engineSig = sig; engineCmds = l; send('commands', allCommands()); } } catch { /* a folder is busy: next time */ }
}
atStart.push(() => refreshEngineCommands());
every(refreshEngineCommands, 20000);
handle('commands', () => allCommands());
// ---------- usage per account ----------
function usageLog(line) {
  try {
    const f = path.join(root(), 'usage.log');
    try { if (fs.statSync(f).size > 200 * 1024) fs.renameSync(f, f + '.old'); } catch { /* new */ }
    fs.appendFileSync(f, new Date().toLocaleString() + '  ' + line + '\n');
  } catch { /* ignore */ }
}
function setUsage(id, u) { if (!u || !u.windows || !u.windows.length) return; if (!prefs.usage) prefs.usage = {}; prefs.usage[id] = u; savePrefs(); pushAccounts(); scheduleResetCheck(); }
// Usage keeps itself current, so the refresh button is never needed (Nov 24, 2026): a check every 3 minutes, when you come back to the window, right after a limit resets, after
// each reply, and live from the limits Claude Code reports while a run goes. A check cannot run every
// second: each one starts a whole Claude Code session (20-30 s on this PC while memory is short).
let usageBusy = false; let lastUsageRun = 0; let resetTimer = null;
function scheduleResetCheck() {
  clearTimeout(resetTimer); let soon = Infinity;
  for (const u of Object.values(prefs.usage || {})) for (const w of (u.windows || [])) if (w.resetsAt && w.resetsAt > Date.now()) soon = Math.min(soon, w.resetsAt);
  if (soon < Infinity) resetTimer = setTimeout(() => refreshUsage(true), Math.min(soon - Date.now() + 20000, 2 ** 31 - 1));
}
let lastLivePush = 0;
function mergeRunUsage(id, live) { // limits reported during a run: no check needed
  const u = prefs.usage && prefs.usage[id]; if (!u || !u.windows || !live || !live.windows) return;
  let changed = false;
  for (const w of live.windows) {
    const have = u.windows.find((x) => x.label === w.label);
    if (have && w.used != null && (have.used !== w.used || (w.resetsAt && have.resetsAt !== w.resetsAt))) { have.used = w.used; if (w.resetsAt) have.resetsAt = w.resetsAt; changed = true; }
  }
  u.at = Date.now(); delete u.failedAt;
  if (changed) { savePrefs(); scheduleResetCheck(); }
  if (changed || Date.now() - lastLivePush > 15000) { lastLivePush = Date.now(); pushAccounts(); }
}
// Gemini: Antigravity's own per-model quotas (5-hour windows), read from its local service in a few
// milliseconds, so they refresh every 30 s. Antigravity is never opened just for this: while it is closed
// the last numbers stay up ("last check: Antigravity is not running") and it looks again in 3 minutes.
let geminiBusy = false; let geminiNextAt = 0;
const usageSig = (u) => (u && u.windows ? u.windows.map((w) => w.label + ':' + w.used + '@' + w.resetsAt).join('|') : '');
async function refreshGemini(force = false) {
  const g = prefs.accounts.find((a) => a.engine === 'antigravity');
  if (!g || geminiBusy || !agy.installed() || (!force && Date.now() < geminiNextAt)) return;
  geminiBusy = true;
  try {
    const q = await agy.quota();
    const have = prefs.usage && prefs.usage[g.id];
    if (q && q.windows) {
      geminiNextAt = 0;
      if (have && usageSig(have) === usageSig(q)) { have.at = q.at; delete have.failedAt; pushAccounts(); } // same numbers: just fresher
      else { setUsage(g.id, q); usageLog(label(g) + ' (' + g.id + '): ' + q.windows.map((w) => w.label + ' ' + w.used + '% used').join('; ')); }
    } else {
      geminiNextAt = Date.now() + 3 * 60000;
      if (have) { have.failedAt = Date.now(); have.failReason = (q && q.error) || 'Antigravity did not answer'; pushAccounts(); }
    }
  } catch { geminiNextAt = Date.now() + 3 * 60000; } finally { geminiBusy = false; }
}
// Codex: its limits straight from Codex every minute (one quiet check of about 1 to 4 s, nothing left running), for
// every Codex account, so a reset or a change on OpenAI's side shows without a GPT chat having to run first
// (Nov 30, 2026). If Codex does not answer, the newest Codex chat file stands in (one Codex account only: the file
// holds the limits of whichever login ran last), and the check backs off for 3 minutes.
let codexBusy = false; let codexNextAt = 0;
async function refreshCodex(force = false) {
  const cx = prefs.accounts.filter((a) => a.engine === 'codex' && !a.byok && engine.isSignedIn(root(), a)); // a key account has no plan limits
  if (!cx.length || codexBusy || (!force && Date.now() < codexNextAt)) return;
  codexBusy = true;
  try {
    for (const a of cx) {
      const q = await engine.codexLimits(root(), a);
      if (q && q.resets) { noteResets(a, q.resets); delete q.resets; } // the account row's reset count, from the same answer (Dec 8, 2026)
      const have = prefs.usage && prefs.usage[a.id];
      if (q && q.windows && q.windows.length) {
        codexNextAt = 0;
        if (have && usageSig(have) === usageSig(q) && have.extra === q.extra && have.status === q.status) { have.at = q.at; have.source = q.source; delete have.failedAt; pushAccounts(); } // same numbers: just fresher
        else { setUsage(a.id, q); usageLog(label(a) + ' (' + a.id + '): ' + q.windows.map((w) => w.label + ' ' + w.used + '% used').join('; ') + (q.extra ? ' [' + q.extra + ']' : '')); }
        continue;
      }
      codexNextAt = Date.now() + 3 * 60000;
      const newest = cx.length === 1 ? sessions.find((s) => s.engine === 'codex' && !s.packed) : null;
      const f = newest ? engine.codexUsage(newest.file) : null;
      if (f && f.windows && f.windows.length && (!have || f.at > (have.at || 0))) setUsage(a.id, f); // only ever newer than what is shown
      else if (have) { have.failedAt = Date.now(); have.failReason = (q && q.error) || 'Codex did not answer'; pushAccounts(); }
    }
  } catch { codexNextAt = Date.now() + 3 * 60000; } finally { codexBusy = false; }
}
async function refreshUsage(force = false) {
  if (force) refreshGemini(true);
  refreshCodex(force);
  if (usageBusy) return; usageBusy = true; lastUsageRun = Date.now();
  try {
    // One check at a time (each starts a full Claude Code process), and none while the PC is short of memory.
    for (const a of prefs.accounts.filter((x) => x.engine === 'claude' && !x.byok)) { // a key account has no plan limits (a check would be a paid call)
      if (!force && prefs.usage && prefs.usage[a.id] && Date.now() - prefs.usage[a.id].at < 60000) continue; // just updated (a reply, a run)
      if (freeMb() < 0.8 * 1024) {
        const why = 'skipped, PC low on memory (' + (freeMb() / 1024).toFixed(1) + ' GB free)';
        usageLog('usage check ' + why);
        for (const b of prefs.accounts) if (b.engine === 'claude' && prefs.usage && prefs.usage[b.id]) { prefs.usage[b.id].failedAt = Date.now(); prefs.usage[b.id].failReason = why; }
        savePrefs(); pushAccounts(); break;
      }
      await (async () => {
      const t0 = Date.now();
      const u = await engine.probeUsage(root(), a);
      if (u && u.windows) { setUsage(a.id, u); usageLog(label(a) + ' (' + a.id + '): ' + u.windows.map((w) => w.label + ' ' + w.used + '% used, resets ' + (w.resetsAt ? new Date(w.resetsAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : w.resetsText || '?')).join('; ') + ' [' + Math.round((Date.now() - t0) / 1000) + ' s]'); resetsAfterCheck(a); }
      else {
        usageLog(label(a) + ' (' + a.id + '): FAILED ' + (u && u.error ? u.error : 'no result'));
        if (prefs.usage && prefs.usage[a.id]) { prefs.usage[a.id].failedAt = Date.now(); prefs.usage[a.id].failReason = (u && u.error) || ''; savePrefs(); pushAccounts(); }
      }
      })();
    }
  } finally { usageBusy = false; send('usage-done', true); }
}
handle('refresh-usage', () => refreshUsage(true));
handle('init', () => {
  lastPushed = '';
  if (!commands.length) { try { commands = JSON.parse(fs.readFileSync(commandsFile(), 'utf8')); } catch { /* first run */ } }
  if (!global.__probed) { global.__probed = true; setTimeout(() => refreshUsage(true), 4000); setInterval(() => refreshUsage(), 3 * 60 * 1000); setInterval(() => refreshGemini(), 30 * 1000); setInterval(() => refreshCodex(), 60 * 1000); refreshCommands(); setInterval(refreshCommands, 30 * 60 * 1000); scheduleResetCheck(); } refreshModels(); pushAccounts(); pushOrg(); send('search-status', searchStatus); refreshSessions(); refreshDots(true).catch(() => {}); pushSides(true); send('collapsed', prefs.collapsed); if (updateReady) send('update', { ready: true, waiting: restartWhenIdle }); return true; });
let firstOpen = true;
handle('open', (_e, key) => {
  // after an update restart, the window's first "New chat" becomes the chat you were in
  if (firstOpen && key === 'new' && prefs.reopen) { const k = prefs.reopen; delete prefs.reopen; savePrefs(); if (sessions.find((s) => s.key === k)) key = k; }
  firstOpen = false;
  openChat(key); markRead(key);
});
// Is a chat's background agent still working? Asked by the window every few seconds while the open chat has an agent
// with no notice yet: is the process this app started for the chat alive, and when did each agent's own log last grow.
handle('agent-liveness', (_e, key, ids) => {
  const s = sessions.find((x) => x.key === key); if (!s) return { procAlive: false, files: {} };
  const part = s.engine === 'mixed' ? (s.parts || []).find((x) => x.engine === 'claude') : s; // a mixed chat keeps its Claude half in a file of its own
  if (!part || part.engine !== 'claude' || !part.file) return { procAlive: false, files: {} };
  const h = procs.get(part.key || key);
  return { procAlive: !!(h && h.alive && h.alive()), files: history.agentLogTimes(part.file, Array.isArray(ids) ? ids.slice(0, 200) : []) };
});
handle('mark-all-read', () => {
  const was = { ...(prefs.unread || {}) };
  prefs.unread = {}; savePrefs(); pushSessions();
  if (Object.keys(was).length) offerUndo({ op: 'mark-all-read', unread: was }, { kind: 'mark-all-read' }, null); // Undo marks them unread again (Dec 18, 2026)
});
handle('more', () => {
  if (view && view.engine === 'dot') { moreDot(view); return; }
  if (!view || !view.file || view.start <= 0 || view.engine === 'antigravity') return;
  const r = history.readBefore(view.engine, view.file, view.start);
  view.start = r.start; const until = view.first; view.first = timeOfItem(r.items.find((i) => i.ts)) || until;
  send('prepend', { key: view.key, items: withCloud(view.key, r.items, r.start, until), more: r.start > 0 });
});
// A model or effort picked for one account means nothing to another engine, or to or from a key account (its service
// has its own model names): switching clears them, so the next run uses the new account's own default (review, Dec 5).
const freshPicks = (was, now) => !was || !now || was.engine !== now.engine || ((!!was.byok || !!now.byok) && was.id !== now.id);
const cleanEffort = (v) => String(v || '').replace(/[^\w-]/g, '').slice(0, 24);
const cleanSpeed = (v) => String(v || '').replace(/[^\w-]/g, '').slice(0, 24); // '' is the normal speed, else the id the CLI gave (Dec 31, 2026)
handle('set-prefs', (_e, key, patch) => {
  if (key === 'new') {
    if ('accountId' in patch && getAcct(patch.accountId)) { if (freshPicks(getAcct(prefs.draft.accountId), getAcct(patch.accountId))) { prefs.draft.model = ''; prefs.draft.effort = ''; prefs.draft.speed = ''; } prefs.draft.accountId = patch.accountId; view = { key: 'new', engine: getAcct(patch.accountId).engine }; }
    if ('mode' in patch) prefs.draft.mode = patch.mode;
    if ('cwd' in patch) prefs.draft.cwd = patch.cwd;
    if ('projectId' in patch) { if (patch.projectId) { prefs.draft.projectId = String(patch.projectId).slice(0, 40); const a = getAcct(prefs.draft.accountId); if (!a || a.engine !== 'claude') { const c = getAcct(prefs.lastAccount.claude) || getAcct('main-claude'); if (c) { prefs.draft.accountId = c.id; prefs.draft.model = ''; prefs.draft.effort = ''; prefs.draft.speed = ''; } } /* only Claude gets the tools a lead needs */ } else delete prefs.draft.projectId; } // the next new chat leads this project (Dec 24, 2026)
    if ('effort' in patch) prefs.draft.effort = cleanEffort(patch.effort);
    if ('speed' in patch) prefs.draft.speed = cleanSpeed(patch.speed);
    if ('model' in patch) prefs.draft.model = byok.cleanModel(patch.model); // it goes on a shell command line: a plain name only
    if ('browsers' in patch) prefs.draft.browsers = !!patch.browsers; // this chat's globe: the browser tools on or off
    if ('worktree' in patch) wt.setDraft(prefs.draft.cwd, patch.worktree); // "Own worktree": remembered for this project (Dec 18, 2026)
    savePrefs(); pushPrefsFor('new'); return true;
  }
  const s = sessions.find((x) => x.key === key); if (!s) return false;
  const cur = chatPrefs(key, s.engine);
  if ('accountId' in patch) {
    const a = getAcct(patch.accountId);
    if (!a || (s.engine === 'mixed' ? !mixed.ENGINES.includes(a.engine) : a.engine !== s.engine)) { pushPrefsFor(key, s.engine); return false; }
    if (freshPicks(getAcct(cur.accountId), a)) { cur.model = ''; cur.effort = ''; cur.speed = ''; }
    cur.accountId = a.id; prefs.lastAccount[a.engine] = a.id;
  }
  if ('mode' in patch) cur.mode = patch.mode;
  if ('browsers' in patch) cur.browsers = !!patch.browsers;
  if ('effort' in patch) cur.effort = cleanEffort(patch.effort);
  if ('speed' in patch) cur.speed = cleanSpeed(patch.speed);
  if ('model' in patch) cur.model = byok.cleanModel(patch.model); // OpenRouter-style names (google/gemini-3-pro) kept whole
  prefs.chat[key] = cur; savePrefs(); pushPrefsFor(key, s.engine);
  return true;
});
handle('set-collapsed', (_e, c) => { prefs.collapsed = c || {}; savePrefs(); });

// ---------- sidebar organising (all kept in prefs; history files are never changed) ----------
const metaOf = (key) => (prefs.meta[key] = prefs.meta[key] || {});
function cleanMeta(key) { const x = prefs.meta[key]; if (x && !Object.values(x).some((v) => v)) delete prefs.meta[key]; }
function setPin(key, on, index) {
  prefs.pinOrder = prefs.pinOrder.filter((k) => k !== key);
  if (on) { prefs.pinOrder.splice(index == null ? prefs.pinOrder.length : Math.max(0, index), 0, key); metaOf(key).folder = null; }
  metaOf(key).pin = !!on; cleanMeta(key);
}
function setFolder(key, folderId, index) {
  for (const f of prefs.folders) f.order = f.order.filter((k) => k !== key);
  const f = prefs.folders.find((x) => x.id === folderId);
  if (f) { f.order.splice(index == null ? f.order.length : Math.max(0, index), 0, key); setPin(key, false); }
  metaOf(key).folder = f ? f.id : null; cleanMeta(key);
}
// A rename, an archive or a star goes to the chat's own home (originals.js), so the Claude app, Claude Code, Codex
// and Antigravity show it too and nothing is kept here as a copy (Dec 2, 2026, Tasmeer: "any change here is
// original ... and also sync with others no copy"). Only what no app keeps stays in this app's list: a mixed chat
// (this app's own), the archive or star of a chat only Claude Code has, a star on a Codex or Gemini chat.
async function noteClaudeWrite(w) { // the Claude app is open: look at this change again later (checkOriginPending)
  if (!w || !(await originals.claudeAppRunning())) return;
  let writtenAt = 0; try { writtenAt = fs.statSync(w.file).mtimeMs; } catch { /* gone */ }
  if (!prefs.originPending) prefs.originPending = [];
  const old = prefs.originPending.find((p) => p.file === w.file);
  // a second change of the same chat: the value to watch for is still the one the Claude app holds (the first before)
  const entry = { file: w.file, dir: w.dir, sessionId: w.sessionId, at: Date.now(), writtenAt, after: { ...(old ? old.after : {}), ...w.after }, before: { ...w.before, ...(old ? old.before : {}) } };
  prefs.originPending = prefs.originPending.filter((p) => p !== old).concat(entry);
}
// Returns true when the change was made, false when it was not (nothing to do, or it failed): Undo is offered only for true.
async function changeChat(op) {
  const s = sessions.find((x) => x.key === op.key); if (!s) return false;
  const mt = metaOf(op.key); let ok = true;
  try {
    if (op.kind === 'rename') {
      const title = String(op.title || '').trim().slice(0, 120); if (!title) return false;
      if (s.engine === 'claude') { history.rename('claude', s.id, s.file, title); await noteClaudeWrite(originals.renameClaudeRecord(s.id, title)); mt.title = null; }
      else if (s.engine === 'codex') { const r = await originals.renameCodex(s.id, title); if (r.error) history.rename('codex', s.id, s.file, title); mt.title = null; }
      else if (s.engine === 'antigravity') { agy.rename(s.id, title); mt.title = null; }
      else mt.title = title;
      mt.appTitle = null;
    } else if (op.kind === 'archive') {
      const on = !!op.on;
      if (s.engine === 'claude') {
        let original = false;
        if (!on && s.archivedFile) { originals.restoreMovedTranscript({ id: s.id, file: s.file, cwd: s.cwd }); original = true; }
        const w = originals.archiveClaudeRecord(s.id, on);
        if (w) { await noteClaudeWrite(w); original = true; }
        mt.archived = original ? false : on; // a chat only Claude Code has: Claude Code keeps no archive, so here
      } else if (s.engine === 'codex') { const r = await originals.archiveCodex(s.id, on); if (r.error) throw new Error(r.error); mt.archived = false; }
      else if (s.engine === 'antigravity') { agy.setArchived(s.id, on); mt.archived = false; }
      else mt.archived = on;
      if (on) { setPin(op.key, false); setFolder(op.key, null); }
    } else if (op.kind === 'star') {
      const w = s.engine === 'claude' ? originals.starClaudeRecord(s.id, !!op.on) : null;
      if (w) { await noteClaudeWrite(w); mt.star = false; } else mt.star = !!op.on;
    }
  } catch (e) { ok = false; host.message({ type: 'error', message: 'Could not change it.', detail: e.message }); }
  cleanMeta(op.key); savePrefs(); history.forgetAppChats();
  refreshSessions(); pushOrg();
  if (op.kind === 'rename' && view?.key === op.key) openChat(op.key);
  return ok;
}
// One place for every sidebar change, from the right-click menu or from drag and drop.
// organise() wraps organiseNow() to offer Undo (below, Dec 18, 2026); organiseNow() is the change itself.
function organiseNow(op) {
  const { key } = op;
  if (isJam(key) && ['rename', 'archive', 'star'].includes(op.kind)) { if (op.kind === 'rename') jamHub.rename(key, op.name !== undefined ? op.name : op.title); else metaOf(key)[op.kind === 'star' ? 'star' : 'archived'] = !!op.on; cleanMeta(key); savePrefs(); pushOrg(); refreshSessions(); return { ok: true }; }
  if (op.kind === 'rename' || op.kind === 'archive' || op.kind === 'star') return changeChat(op);
  if (op.kind === 'pin') setPin(key, op.on, op.index);
  else if (op.kind === 'move') { // drop target: 'pinned', a folder id, or 'project' (back to its folder group)
    if (op.to === 'pinned') setPin(key, true, op.index);
    else if (op.to === 'project') { setPin(key, false); setFolder(key, null); }
    else setFolder(key, op.to, op.index);
  } else if (op.kind === 'place') { // dropped between two chats of the main list: your own order from now on
    setPin(key, false); setFolder(key, null);
    const seen = new Set(); prefs.listOrder = (Array.isArray(op.order) ? op.order : []).map(String).filter((k) => !seen.has(k) && seen.add(k)).slice(0, 5000);
  } else if (op.kind === 'sort') { // a one-time tidy: newest first now, then it stays put again
    if (op.mode === 'recent') { prefs.listOrder = sessions.map((s) => s.key); prefs.listOrderAt = Date.now(); }
  } else if (op.kind === 'new-folder') {
    const f = { id: newId(), name: String(op.name || 'New folder').trim().slice(0, 60) || 'New folder', order: [] };
    prefs.folders.push(f); if (key) setFolder(key, f.id);
    if (Array.isArray(op.keys)) for (const k of op.keys.map(String)) if (sessions.some((x) => x.key === k)) setFolder(k, f.id); // several chats (Dec 20, 2026)
  } else if (op.kind === 'rename-folder') { const f = prefs.folders.find((x) => x.id === op.id); if (f && String(op.name).trim()) f.name = String(op.name).trim().slice(0, 60); }
  else if (op.kind === 'delete-folder') {
    const f = prefs.folders.find((x) => x.id === op.id);
    if (f) { for (const k of f.order) { metaOf(k).folder = null; cleanMeta(k); } prefs.folders = prefs.folders.filter((x) => x !== f); }
  } else if (op.kind === 'move-folder') {
    const i = prefs.folders.findIndex((x) => x.id === op.id); const j = i + op.dir;
    if (i >= 0 && j >= 0 && j < prefs.folders.length) [prefs.folders[i], prefs.folders[j]] = [prefs.folders[j], prefs.folders[i]];
  } else if (op.kind === 'read-aloud') { prefs.readAloud = !!op.on; if (!op.on) voice.stopSpeaking();
  } else if (op.kind === 'chrome') { prefs.chrome = !!op.on;
  } else if (op.kind === 'compact-list') { prefs.compactList = !!op.on; // the clean layout (Dec 21, 2026): one-line chat rows, as before the cards
  } else if (op.kind === 'default-effort') { if (['claude', 'codex'].includes(op.engine)) { prefs.defaultEffort = { ...(prefs.defaultEffort || {}), [op.engine]: cleanEffort(op.effort) }; pushAccounts(); } // "Make High the default" in the picker (Dec 22, 2026)
  } else if (op.kind === 'folder-names') { prefs.folderNames = !!op.on; // round 2 (Dec 21, 2026): the project name on each card, on unless turned off
  } else if (op.kind === 'keep-awake') { prefs.keepAwake = !!op.on; syncAwake(); // the settings switch (Dec 18, 2026)
  } else if (op.kind === 'auto-cli') { prefs.autoCli = !!op.on; if (!op.on) cliup.stop(); // the settings switch; an update at work ends, nothing has changed yet (Dec 22, 2026)
  } else if (op.kind === 'sidechat') { if (op.width) prefs.sideChatWidth = Math.max(320, Math.min(1600, Math.round(op.width))); // the side chat panel (Dec 3, 2026)
  } else if (op.kind === 'side') { if (op.width) prefs.sideWidth = Math.max(200, Math.min(640, Math.round(op.width))); if ('hidden' in op) prefs.sideHidden = !!op.hidden;
  } else if (op.kind === 'theme') { prefs.theme = ['dark', 'light', 'system'].includes(op.theme) ? op.theme : 'dark'; host.setTheme(prefs.theme); }
  savePrefs(); pushOrg();
  if (op.kind === 'rename' && view?.key === key) openChat(key);
}
// ---------- Undo (Dec 18, 2026; idea from T3 Code) ----------
// After archive, unarchive, pin, unpin, star, unstar, a move (to a folder or back to its project), a rename and "mark all
// read" the window shows a toast for 6 s with Undo. One toast at a time: a new action replaces the old one and its Undo.
// Undo goes through the same paths the action took (changeChat: the Claude app's records, Codex's own archive and
// rename, Antigravity) with the old values, then puts the chat's place back (pin position, folder and place in it).
// Not for "Delete permanently" (it asks first) and not for sending.
const UNDO_MS = envMs('TM_UNDO_MS', undo.TOAST_MS);
const undoSlot = undo.createUndo({ ttl: UNDO_MS + 1000 }); // a second more than the toast, so a tap at the last moment still works
function offerUndo(rec, op, before, folderName) {
  const id = undoSlot.set(rec);
  send('undo-toast', { id, text: undo.toastText(op, before, folderName), ms: UNDO_MS });
}
// Did the action really change anything? (An archive of an archived chat, a pin of a pinned one: no toast.)
function didChange(op, before) {
  switch (op.kind) {
    case 'archive': return !!op.on !== before.archived;
    case 'star': return !!op.on !== before.starred;
    case 'pin': return !!op.on !== before.placement.pin;
    case 'rename': return String(op.title || '').trim() !== '' && String(op.title).trim().slice(0, 120) !== before.title;
    case 'move': return JSON.stringify(undo.placementOf(prefs, op.key)) !== JSON.stringify(before.placement);
    default: return false;
  }
}
async function organise(op) {
  const s = undo.undoable(op) ? sessions.find((x) => x.key === op.key) : null;
  if (!s) return organiseNow(op);
  const before = undo.snapshot(prefs, s, op.key);
  const r = await organiseNow(op);
  if (r === false || !didChange(op, before)) return r;
  const folder = op.kind === 'move' ? prefs.folders.find((f) => f.id === op.to) : null;
  offerUndo({ op: op.kind, key: op.key, before }, op.kind === 'move' && op.to === 'pinned' ? { kind: 'pin', on: true } : op, before, folder && folder.name);
  return r;
}
async function doUndo(id) {
  const rec = undoSlot.take(id); if (!rec) return false;
  if (rec.op === 'mark-all-read') { prefs.unread = { ...(rec.unread || {}) }; savePrefs(); lastPushed = ''; pushSessions(); return true; }
  if (rec.op === 'many') { // several chats at once (Dec 20, 2026): each one back, the last change first
    let ok = true;
    for (const one of [...(rec.items || [])].reverse()) ok = (await undoOne(one)) && ok;
    return ok;
  }
  return undoOne(rec);
}
async function undoOne(rec) {
  const s = sessions.find((x) => x.key === rec.key); if (!s) return false; // the chat is gone (deleted since)
  const b = rec.before; const key = rec.key; let ok = true;
  if (rec.op === 'archive') ok = (await changeChat({ kind: 'archive', key, on: b.archived })) !== false;
  else if (rec.op === 'star') ok = (await changeChat({ kind: 'star', key, on: b.starred })) !== false;
  else if (rec.op === 'rename') {
    if (s.engine === 'claude' || s.engine === 'codex' || s.engine === 'antigravity') ok = (await changeChat({ kind: 'rename', key, title: b.title })) !== false; // the chat's own app again
    else { const mt = metaOf(key); mt.title = b.metaTitle; mt.appTitle = b.appTitle; cleanMeta(key); savePrefs(); refreshSessions(); if (view?.key === key) openChat(key); } // this app's own title (a mixed chat)
  }
  if (ok && (rec.op === 'archive' || rec.op === 'pin' || rec.op === 'move')) undo.restorePlacement(prefs, key, b.placement); // an archive had unpinned it and taken it out of its folder
  savePrefs(); pushOrg();
  return ok;
}
handle('undo', (_e, id) => doUndo(String(id || '')));
handle('organise', (_e, op) => organise(op || {}));
// The app's settings (Dec 18, 2026): for now the one switch. A menu, so the desktop and a server's host both draw it.
// The actions the menus and the command palette share (Dec 18, 2026): a menu item and its palette entry click the SAME function
// here (the palette's window call is 'act'), so they cannot drift apart. Each takes (key, arg); `key` is the chat, if it is about one.
const act = {
  // the chat menu
  open: (key) => { openChat(key); send('select', key); },
  side: (key, min) => newSideFrom(key, Number(min) || sidechat.KEEP[1].min), // how long to keep it (the menu has one item for each choice)
  fork: (key) => forkFromMenu(key),
  pin: (key) => organise({ kind: 'pin', key, on: !(prefs.meta[key] || {}).pin }),
  star: (key) => { const s = sessions.find((x) => x.key === key) || {}; const mt = prefs.meta[key] || {}; return organise({ kind: 'star', key, on: !(s.starred || mt.star) }); },
  schedule: (key) => send('ask', { kind: 'schedule-chat', key }),
  rename: (key) => { const s = sessions.find((x) => x.key === key); if (!s) return; const mt = prefs.meta[key] || {}; send('ask', { kind: 'rename-chat', key, name: (s.engine === 'mixed' && mt.title) || s.title }); },
  archive: (key) => { const s = sessions.find((x) => x.key === key) || {}; const mt = prefs.meta[key] || {}; return organise({ kind: 'archive', key, on: !(s.archived || mt.archived) }); },
  export: (key) => exportChat(key),
  place: (key) => { showChat(key); send('place-show', { key }); }, // the panel of the switch: what goes along, and the button (Dec 29, 2026)
  // the settings menu
  'keep-awake': () => organise({ kind: 'keep-awake', on: prefs.keepAwake === false }),
  'auto-cli': () => organise({ kind: 'auto-cli', on: prefs.autoCli === false }), // Claude Code and Codex updated by the app (Dec 22, 2026)
  'compact-list': () => organise({ kind: 'compact-list', on: !prefs.compactList }), // the settings menu's Compact list switch (Dec 21, 2026)
  'folder-names': () => organise({ kind: 'folder-names', on: prefs.folderNames === false }), // the settings menu's Folder names switch (Dec 21, 2026, round 2)
  schedules: () => send('ask', { kind: 'schedules' }),
  unattended: () => send('ask', { kind: 'unattended' }),
  reach: () => send('ask', { kind: 'reach' }),
  terminal: (key) => send('term-show', { key }), // only OPENS the panel; a terminal is started by the window's own term-open call (Dec 19, 2026)
};
const ACT_NEEDS_CHAT = new Set(['place', 'terminal', 'open', 'side', 'fork', 'pin', 'star', 'schedule', 'rename', 'archive', 'export']);
handle('act', (_e, id, key, arg) => {
  id = String(id || ''); key = key == null ? '' : String(key);
  if (!Object.prototype.hasOwnProperty.call(act, id)) return { error: 'No such action.' };
  if (ACT_NEEDS_CHAT.has(id) && !sessions.some((x) => x.key === key)) return { error: 'That chat is not in the list any more.' };
  if (id === 'keep-awake' && !canKeepAwake()) return { error: 'This computer cannot be kept awake from here.' };
  const args = key ? [key] : []; if (arg !== undefined && arg !== null) args.push(arg); // what the menu would pass: the chat, and how long for a side chat
  act[id](...args); return { ok: true };
});
// Keyboard shortcuts (Dec 18, 2026): keybindings.json in the data folder changes them; src/ui/keys.js reads it and says what was wrong.
const keybindingsFile = () => path.join(root(), 'keybindings.json');
handle('keybindings', () => {
  let text = null; try { text = fs.readFileSync(keybindingsFile(), 'utf8'); } catch { /* no file: the built-in shortcuts */ }
  const r = require('../ui/keys.js').parse(text);
  return { bindings: r.bindings, notes: r.notes, file: keybindingsFile(), exists: text != null, canOpen: !!(host.caps && host.caps.files) };
});
// "Open the file" in the shortcuts list: made empty first if it is not there, so there is something to edit
handle('keybindings-open', () => {
  if (!(host.caps && host.caps.files)) return { error: 'Open it on the computer that runs the app: ' + keybindingsFile() };
  try { if (!fs.existsSync(keybindingsFile())) fs.writeFileSync(keybindingsFile(), '{}\n'); } catch (e) { return { error: 'Could not make the file: ' + e.message }; }
  host.openPath(keybindingsFile()); return { ok: true };
});
handle('settings-menu', () => {
  host.menu([
    ...(canKeepAwake() ? [{ label: 'Keep this PC awake while chats work', type: 'checkbox', checked: prefs.keepAwake !== false, click: () => act['keep-awake']() }] : []),
    ...(canCliUp() ? [{ label: 'Update Claude Code and Codex by itself', type: 'checkbox', checked: prefs.autoCli !== false, click: () => act['auto-cli']() }] : []), // src/cliup.js (Dec 22, 2026)
    ...(canKeepAwake() || canCliUp() ? [{ type: 'separator' }] : []),
    { label: 'Compact list', type: 'checkbox', checked: !!prefs.compactList, click: () => act['compact-list']() }, // the chat list as one-line rows (Dec 21, 2026)
    { label: 'Folder names', type: 'checkbox', checked: prefs.folderNames !== false, click: () => act['folder-names']() }, // the project name on each chat card; off hides it (Dec 21, 2026, round 2)
    { type: 'separator' },
    ...(cph ? cph.settingsItems() : []), // how often a copy of the folder is saved (Dec 18, 2026)
    { label: 'Schedules...', icon: 'clock', click: () => act.schedules() }, // Dec 18, 2026
    { label: 'Unattended runs...', icon: 'shield', click: () => act.unattended() },
    { label: 'Messages when you are away...', icon: 'bell', click: () => act.reach() }, // Telegram, and on a server the phone's push (Dec 18, 2026)
    { type: 'separator' },
    { label: 'Notes...', icon: 'note', click: () => send('ask', { kind: 'notes' }) }, // package I, Dec 18, 2026
    { label: 'Recipes...', icon: 'bookmark', click: () => send('ask', { kind: 'recipes' }) },
    { label: 'Import chat bundle...', icon: 'import', click: () => send('ask', { kind: 'import-bundle' }) },
  ]);
});
// A chat's menu. Since Dec 20, 2026 the desktop draws it itself (src/ui/menu.js): each item has an icon, Rename shows its
// key, Archive says when it is only this list's, Select starts picking several chats, the three exports are one submenu,
// and the one item that destroys the chat is red (danger) and last.
handle('chat-menu', (_e, key) => chatMenu(key));
function chatMenu(key) {
  const s = sessions.find((x) => x.key === key); if (!s) return; if (s.engine === 'jam') return jamMenu(key);
  const mt = prefs.meta[key] || {};
  const archived = !!(s.archived || mt.archived); const starred = !!(s.starred || mt.star); // the chat's own app says, or this list
  const folderItems = prefs.folders.map((f) => ({ label: f.name, type: 'radio', checked: mt.folder === f.id, click: () => organise({ kind: 'move', key, to: f.id }) }));
  const exportErr = (r) => { if (r && r.error) host.message({ type: 'error', message: 'Could not export it.', detail: r.error }); };
  host.menu([
    { label: 'Open', icon: 'open', click: () => act.open(key) },
    ...jamItems(s, key), // a jam: put this chat into one, or back to the one it sits in (Dec 31, 2026)
    ...projectItems(s, key), // a project: its tasks, or make this chat the lead of a new one (Dec 24, 2026)
    ...placeItems(key), // to Claude's cloud, or back to this PC (Dec 29, 2026)
    ...(canSide(s) ? [{ label: 'Side chat', icon: 'sidechat', submenu: keepItems((min) => act.side(key, min)) }] : []), // how long to keep it
    ...(canSide(s) ? [{ label: 'Fork', icon: 'fork', click: () => act.fork(key) }] : []), // a copy in the list, carried on separately (Dec 10, 2026)
    ...(s.cwd && termHub && termHub.available() ? [{ label: 'Terminal', icon: 'terminal', click: () => act.terminal(key) }] : []), // opens the panel; the phone has no header room for a button (Dec 19, 2026)
    { type: 'separator' },
    { label: mt.pin ? 'Unpin' : 'Pin to top', icon: 'pin', click: () => act.pin(key) },
    { label: starred ? 'Remove star' : 'Star', icon: 'star', click: () => act.star(key) },
    { label: 'Rename...', icon: 'edit', accel: 'F2', click: () => act.rename(key) },
    { label: 'Move to folder', icon: 'folder', submenu: [
      ...folderItems, ...(folderItems.length ? [{ type: 'separator' }] : []),
      { label: 'New folder...', click: () => send('ask', { kind: 'new-folder', key }) },
      { label: 'Back to its project', enabled: !!(mt.folder || mt.pin), click: () => organise({ kind: 'move', key, to: 'project' }) },
    ] },
    { label: archived ? 'Unarchive' : 'Archive', icon: 'archive', ...(!archived && s.engine === 'claude' && !s.record ? { note: 'Only in this list: Claude Code keeps no archive' } : {}), ...(!archived && s.engine === 'mixed' ? { note: 'Only in this list: neither Claude Code nor Codex sees it' } : {}), // Dec 21, 2026, round 2: a chat shared by Claude and GPT is archived here only
    click: () => act.archive(key) },
    { label: 'Select', icon: 'select', accel: 'Ctrl+Click', click: () => send('select-mode', { key }) }, // several chats at once (Dec 20, 2026)
    { type: 'separator' },
    { label: 'Schedule a message...', icon: 'clock', click: () => act.schedule(key) }, // Dec 18, 2026
    { label: 'Save as recipe...', icon: 'bookmark', click: () => send('ask', { kind: 'recipe-chat', key }) }, // package I, Dec 18, 2026
    ...(s.engine === 'dot' ? [] : [{ label: 'Learn from this chat...', icon: 'spark', click: () => send('ask', { kind: 'learn', key }) }]),
    { type: 'separator' },
    { label: 'Export', icon: 'export', submenu: [
      { label: 'Export as Markdown...', click: () => act.export(key) },
      { label: 'Export as Markdown (secrets hidden)...', click: () => mem.exportSafeMarkdown(key).then(exportErr) }, // package I, Dec 18, 2026
      ...(s.engine === 'claude' || s.engine === 'codex' ? [{ label: 'Export chat bundle...', click: () => mem.exportBundle(key).then(exportErr) }] : []),
    ] },
    { label: 'Copy chat id', icon: 'copy', copy: s.id },
    ...(s.engine === 'dot' ? [] : host.caps.files ? [ // Explorer actions: only where the files are on the screen's own machine
      { label: 'Show history file', icon: 'file', click: () => host.reveal(s.packed ? s.packed[s.packed.length - 1] : s.file) },
      { label: 'Open folder it runs in', icon: 'folder', enabled: !!s.cwd && fs.existsSync(s.cwd), click: () => host.openPath(s.cwd) },
    ] : []),
    ...wt.menuItems(s, { files: !!host.caps.files, onShow: () => host.openPath(s.cwd), onRemove: () => removeWorktree(key) }), // a chat in its own worktree (Dec 18, 2026)
    ...(cph && s.cwd && !['dot', 'antigravity'].includes(s.engine) ? cph.menuItems(key) : []), // Checkpoint now, Delete checkpoints (N) (Dec 18, 2026)
    ...(s.engine === 'dot' ? [] : [{ type: 'separator' }, { label: 'Delete permanently...', icon: 'trash', danger: true, accel: 'Del', click: () => deleteChat(key) }]), // a Dot's messages live in ChatGPT
  ]);
}

// ---------- several chats at once (Dec 20, 2026) ----------
// The window picks chats (Ctrl+click, Shift+click, Select) and asks for their menu, or archives or deletes them from the
// bar under the list. Each acts on the chats still listed, in one go: one question before deleting, one Undo toast after
// archiving, pinning or moving. A chat that is working right now is never deleted; a Dot has nothing on this PC to delete.
const listedOf = (keys) => [...new Set((Array.isArray(keys) ? keys : []).map(String))].map((k) => sessions.find((x) => x.key === k)).filter(Boolean);
const isArchivedChat = (s) => !!(s.archived || (prefs.meta[s.key] || {}).archived);
handle('chats-menu', (_e, keys) => {
  const list = listedOf(keys);
  if (list.length === 1) return chatMenu(list[0].key);
  if (!list.length) return;
  const ks = list.map((s) => s.key); const word = `${list.length} chats`;
  const allPinned = list.every((s) => (prefs.meta[s.key] || {}).pin); const allArchived = list.every(isArchivedChat);
  host.menu([
    { label: word, head: true, marks: list.map((s) => s.engine), enabled: false },
    { label: `${allArchived ? 'Unarchive' : 'Archive'} ${word}`, icon: 'archive', click: () => archiveMany(ks, !allArchived) },
    { label: 'Move to folder', icon: 'folder', submenu: [
      ...prefs.folders.map((f) => ({ label: f.name, click: () => moveMany(ks, f.id) })), ...(prefs.folders.length ? [{ type: 'separator' }] : []),
      { label: 'New folder...', click: () => send('ask', { kind: 'new-folder', keys: ks }) },
      { label: 'Back to their projects', enabled: list.some((s) => { const mt = prefs.meta[s.key] || {}; return !!(mt.folder || mt.pin); }), click: () => moveMany(ks, 'project') },
    ] },
    { label: allPinned ? `Unpin ${word}` : `Pin ${word} to top`, icon: 'pin', click: () => pinMany(ks, !allPinned) },
    ...(list.every((s) => !['jam', 'dot'].includes(s.engine) && !jamHub.facts(s.key).seat && !cloudHub.away(s.key)) ? [{ label: `Start a jam with ${word}...`, icon: 'jam', click: () => { send('select-mode', { clear: true }); send('jam-new', { keys: ks }); } }] : []), // (Dec 31, 2026)
    ...placeManyItems(ks), // several chats to Claude's cloud in one go (Dec 29, 2026)
    { type: 'separator' },
    { label: 'Clear selection', icon: 'close', accel: 'Esc', click: () => send('select-mode', { clear: true }) },
    { type: 'separator' },
    { label: `Delete ${word} permanently...`, icon: 'trash', danger: true, accel: 'Del', click: () => deleteMany(ks) },
  ]);
});
handle('delete-chats', (_e, keys) => deleteMany(keys));
handle('archive-chats', async (_e, keys) => { const list = listedOf(keys); if (!list.length) return { ok: false, changed: 0 }; const changed = await archiveMany(list.map((s) => s.key), !list.every(isArchivedChat)); return { ok: true, changed }; });
// one organise step per chat, then one Undo toast for all of them
async function manyAtOnce(keys, opFor, textFor) {
  const items = [];
  for (const s of listedOf(keys)) {
    const op = opFor(s.key); const before = undo.snapshot(prefs, s, s.key);
    const r = await organiseNow(op);
    if (r !== false && didChange(op, before)) items.push({ op: op.kind, key: s.key, before });
  }
  if (items.length) { const id = undoSlot.set({ op: 'many', items }); send('undo-toast', { id, text: textFor(items.length), ms: UNDO_MS }); }
  return items.length;
}
const chatsWord = (n) => `${n} chat${n === 1 ? '' : 's'}`;
const archiveMany = (keys, on) => manyAtOnce(keys, (key) => ({ kind: 'archive', key, on }), (n) => `${on ? 'Archived' : 'Unarchived'} ${chatsWord(n)}`);
const pinMany = (keys, on) => manyAtOnce(keys, (key) => ({ kind: 'pin', key, on }), (n) => `${on ? 'Pinned' : 'Unpinned'} ${chatsWord(n)}`);
const moveMany = (keys, to) => manyAtOnce(keys, (key) => ({ kind: 'move', key, to }), (n) => (to === 'project' ? `Moved ${chatsWord(n)} back to their projects` : `Moved ${chatsWord(n)} to "${(prefs.folders.find((f) => f.id === to) || {}).name || 'a folder'}"`));
async function deleteMany(keys) {
  const list = listedOf(keys).filter((s) => s.engine !== 'jam'); // a jam is deleted on its own: its question is another one
  const dots = list.filter((s) => s.engine === 'dot'); // nothing of a Dot is on this PC: its messages live in ChatGPT
  const busy = list.filter((s) => s.engine !== 'dot' && runs.has(s.key));
  const go = list.filter((s) => s.engine !== 'dot' && !runs.has(s.key));
  if (!go.length) {
    if (list.length) host.message({ type: 'info', message: busy.length ? 'These chats are working right now.' : 'Nothing here can be deleted.', detail: busy.length ? 'Stop them first, then delete them.' : "A Dot's messages live in ChatGPT, not on this PC." });
    return { deleted: 0, kept: list.length };
  }
  const word = chatsWord(go.length);
  const names = go.slice(0, 8).map((s) => '- ' + (prefs.meta[s.key]?.title || s.title)).join('\n') + (go.length > 8 ? `\n...and ${go.length - 8} more` : '');
  const recent = go.filter((s) => Date.now() - (s.mtime || s.updated) < 2 * 60 * 1000).length;
  const notes = [
    busy.length ? `${busy.length} ${busy.length === 1 ? 'is' : 'are'} working right now and will be kept.` : '',
    dots.length ? `${dots.length === 1 ? '1 is a Dot' : dots.length + ' are Dots'}: their messages live in ChatGPT, so nothing of ${dots.length === 1 ? 'it' : 'them'} is deleted.` : '',
    recent ? `Careful: ${recent === 1 ? '1 was' : recent + ' were'} written to in the last 2 minutes, so ${recent === 1 ? 'it' : 'they'} may be open in another window (Orca, a terminal, the Claude app).` : '',
  ].filter(Boolean);
  const r = process.env.CLAUDE_MULTI_TEST_CONFIRM ? { response: 1 } : await host.message({ // test runs only
    type: 'warning', buttons: ['Cancel', `Delete ${word}`], defaultId: 0, cancelId: 0, noLink: true,
    message: `Delete ${word} permanently?`,
    detail: names + '\n\n' + (notes.length ? notes.join('\n') + '\n\n' : '') + 'This erases their history from your PC. It cannot be undone, and they disappear from the apps they came from too.',
  });
  if (r.response !== 1) return { deleted: 0, kept: list.length };
  const gone = new Set(); const failed = [];
  for (const s of go) {
    const err = await eraseChat(s);
    if (err) failed.push(`${prefs.meta[s.key]?.title || s.title}: ${err}`); else { forgetChat(s.key); gone.add(s.key); }
  }
  const deleted = gone.size;
  savePrefs(); pushOrg(); refreshSessions();
  if (view && gone.has(view.key)) { openChat('new'); send('select', 'new'); }
  if (deleted) send('select-mode', { clear: true });
  if (failed.length) host.message({ type: 'error', message: `Could not delete ${chatsWord(failed.length)}.`, detail: failed.join('\n') });
  return { deleted, kept: list.length - deleted };
}
// "Remove worktree..." (Dec 18, 2026): asks once, saves the changes to a hidden ref, unlinks the links inside, removes the folder.
// The branch stays and so does the chat; it says its folder is gone and how to bring it back.
async function removeWorktree(key) {
  const s = sessions.find((x) => x.key === key); if (!s) return { error: 'That chat is not in the list any more.' };
  const i = wt.info(s.cwd); if (!i) return { error: 'This chat has no worktree of its own.' };
  const say = (message, detail) => host.message({ type: 'info', message, detail });
  if (runs.has(key)) { say('This chat is running right now.', 'Stop it first, then remove its worktree.'); return { error: 'busy' }; }
  const sharing = sessions.filter((x) => x.key !== key && x.cwd === s.cwd).length;
  const r = process.env.CLAUDE_MULTI_TEST_CONFIRM ? { response: 1 } : await host.message({ // test runs only
    type: 'warning', buttons: ['Cancel', 'Remove worktree'], defaultId: 0, cancelId: 0, noLink: true,
    message: "Remove this chat's worktree?",
    detail: `Folder: ${i.path}\n\nChanges you have not committed are saved first, to a hidden copy in the project (refs/tasmeer/removed/${i.slug}). The branch ${i.branch} is kept, and so is the chat. Links inside the folder are unlinked, never followed.${sharing ? `\n\n${sharing} other chat${sharing === 1 ? ' uses' : 's use'} this folder too.` : ''}`,
  });
  if (r.response !== 1) return { cancelled: true };
  const x = await wt.removeFor(s.cwd);
  if (x.error) { say('The worktree was not removed', x.error); return x; }
  usageLog(`worktree removed: ${i.path}; safety copy ${x.ref} (${x.sha.slice(0, 10)}${x.dirty ? ', with changes' : ', no changes'}); branch ${i.branch} kept`);
  pushSessions(); if (view && view.key === key) openChat(key);
  return { ok: true, ref: x.ref };
}
handle('remove-worktree', (_e, key) => removeWorktree(String(key || '')));
// Deletes the chat's history file (and its side folder) from this PC. Asks first, every time.
async function deleteChat(key) {
  const s = sessions.find((x) => x.key === key); if (!s) return;
  if (s.engine === 'dot') return; // nothing of it is on this PC: its messages live in ChatGPT
  if (s.engine === 'jam') return deleteJam(key);
  if (s.engine === 'mixed') return deleteMixed(s);
  const name = prefs.meta[key]?.title || s.title;
  if (runs.has(key)) { host.message({ type: 'info', message: 'This chat is running right now.', detail: 'Stop it first, then delete it.' }); return; }
  const recent = Date.now() - (s.mtime || s.updated) < 2 * 60 * 1000; // any write, even bookkeeping, means it may be open elsewhere
  const appOpen = s.engine === 'claude' && s.record && await originals.claudeAppRunning(); // it would write its copy of the chat back
  const r = process.env.CLAUDE_MULTI_TEST_CONFIRM ? { response: 1 } : await host.message({ // test runs only
    type: 'warning', buttons: ['Cancel', 'Delete permanently'], defaultId: 0, cancelId: 0, noLink: true,
    message: `Delete "${name}" permanently?`,
    detail: (recent ? 'Careful: this chat was written to in the last 2 minutes, so it may be open in another window (Orca, a terminal, the Claude app).\n\n' : '')
      + (appOpen ? 'The Claude app is open: close it first, or it may keep listing this chat.\n\n' : '')
      + `This erases its history from your PC. It cannot be undone, and it disappears from ${s.engine === 'codex' ? 'the Codex app and the terminal' : s.engine === 'antigravity' ? 'Antigravity' : 'Orca, the terminal and the Claude app'} too.\n\nFile: ${s.file}` + cloudStays(key),
  });
  if (r.response !== 1) return;
  const err = await eraseChat(s);
  if (err) { host.message({ type: 'error', message: 'Could not delete it.', detail: err }); return; }
  forgetChat(key);
  savePrefs(); pushOrg(); refreshSessions();
  if (view?.key === key) { openChat('new'); send('select', 'new'); }
}
// A chat's files, gone: its history (Codex deletes its own chat, files and records; the file is removed here only if Codex
// cannot), the Claude app's record of it, Antigravity's journal, the side folder (helpers, tool output), and for a mixed
// chat each engine's file and its record. '' when done, else what went wrong. Shared by one delete and many (Dec 20, 2026).
// Dec 21, 2026, round 2 (SYNC with the CLIs): what Claude Code keeps beside a chat besides its history file: its session-env and
// file-history folders (found on a throwaway chat: session-env/<id> stayed after the chat was deleted here).
async function claudeLeftovers(file, id) {
  if (!/^[0-9a-f-]{36}$/i.test(String(id || ''))) return;
  const base = path.resolve(path.dirname(file), '..', '..'); // <config dir>/projects/<folder>/<id>.jsonl -> <config dir>
  for (const d of ['session-env', 'file-history']) { const p = path.join(base, d, id); try { if (fs.existsSync(p) && !fs.lstatSync(p).isSymbolicLink()) await fs.promises.rm(p, { recursive: true, force: true }); } catch { /* in use: left */ } }
}
async function eraseChat(s) {
  const copies = (x) => { if (x.engine === 'codex' && packedChats) packedChats.forget(x.id); }; // our unpacked copies of a chat Codex had packed
  try {
    if (s.engine === 'mixed') {
      for (const x of s.parts || []) {
        // a GPT part: Codex deletes its own thread (files and its records) first, as for a chat of its own; the file goes here only if it could not
        const cx = x.engine === 'codex' ? await originals.deleteCodex(x.id).catch(() => ({ error: 'failed' })) : null;
        if (!cx || cx.error) for (const f of [...(history.segsOf(x.file) || [x.file]), ...(x.packed || [])]) await fs.promises.rm(f, { force: true });
        copies(x);
        const side = x.engine === 'claude' ? path.join(path.dirname(x.file), x.id) : null;
        if (side && fs.existsSync(side) && !fs.lstatSync(side).isSymbolicLink()) await fs.promises.rm(side, { recursive: true, force: true });
        if (x.engine === 'claude') { originals.deleteClaudeRecords(x.id); await claudeLeftovers(x.file, x.id); }
      }
      mixed.remove(s.id);
      return '';
    }
    const cx = s.engine === 'codex' ? await originals.deleteCodex(s.id) : null;
    // deleted in the background: a multi-GB chat file must not freeze the window; a taken-back Codex chat has more than one file
    if (!cx || cx.error) for (const f of [...(s.segs || [s.file]), ...(s.packed || [])]) await fs.promises.rm(f, { force: true });
    copies(s);
    if (s.engine === 'claude') { originals.deleteClaudeRecords(s.id); await claudeLeftovers(s.file, s.id); } // and the Claude app's record of it
    if (s.engine === 'antigravity') for (const x of ['-wal', '-shm']) await fs.promises.rm(s.file + x, { force: true });
    const side = s.engine === 'claude' ? path.join(path.dirname(s.file), s.id) : null;
    if (side && fs.existsSync(side) && !fs.lstatSync(side).isSymbolicLink()) await fs.promises.rm(side, { recursive: true, force: true });
    return '';
  } catch (e) { return (e && e.message) || String(e); }
}
// what this list kept about a deleted chat: its title, its settings, its pin and its place in a folder
const cloudStays = (key) => (cloudHub && cloudHub.items(key).length ? '\n\nThe part that was answered in Claude\'s cloud is erased here too. Its session stays on claude.ai/code until you delete it there.' : '');
function forgetChat(key) {
  if (jamHub && !isJam(key)) jamHub.chatGone(key);
  if (cloudHub) cloudHub.forget(key);
  delete prefs.meta[key]; delete prefs.chat[key];
  prefs.pinOrder = prefs.pinOrder.filter((k) => k !== key);
  for (const f of prefs.folders) f.order = f.order.filter((k) => k !== key);
}
handle('delete-chat', (_e, key) => deleteChat(key));
async function deleteMixed(s) { // its record and each engine's file for it
  const name = prefs.meta[s.key]?.title || s.title;
  if (runs.has(s.key)) { host.message({ type: 'info', message: 'This chat is running right now.', detail: 'Stop it first, then delete it.' }); return; }
  const r = process.env.CLAUDE_MULTI_TEST_CONFIRM ? { response: 1 } : await host.message({
    type: 'warning', buttons: ['Cancel', 'Delete permanently'], defaultId: 0, cancelId: 0, noLink: true,
    message: `Delete "${name}" permanently?`,
    detail: 'This erases its history from your PC, from every engine that answered it. It cannot be undone.\n\nFiles:\n' + (s.parts || []).map((x) => x.file).join('\n') + cloudStays(s.key),
  });
  if (r.response !== 1) return;
  const err = await eraseChat(s);
  if (err) { host.message({ type: 'error', message: 'Could not delete it.', detail: err }); return; }
  forgetChat(s.key);
  savePrefs(); pushOrg(); refreshSessions();
  if (view?.key === s.key) { openChat('new'); send('select', 'new'); }
}
handle('export-chat', (_e, key) => exportChat(key));
async function exportChat(key) {
  const s = sessions.find((x) => x.key === key); if (!s) return;
  const name = prefs.meta[key]?.title || s.title;
  const safe = name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '').slice(0, 80).trim() || 'chat'; if (s.engine === 'jam') { await host.saveText(safe + '.md', jamHub.pageText(key)); return; }
  let items;
  try { const f = await withFiles(s); items = s.engine === 'dot' ? await dotItems(s) : s.engine === 'mixed' ? withCloud(key, readMixed(f).items) : s.engine === 'antigravity' ? (await agy.items(s.file)).items : withCloud(key, await history.readAll(s.engine, f.file)); }
  catch (e) { host.message({ type: 'error', message: 'Could not export it.', detail: e.message }); return; }
  const lines = [`# ${name}`, '', s.engine === 'dot' ? `Chat with ${name}, a Dot in ChatGPT` : `${s.engine === 'codex' ? 'Codex' : 'Claude Code'} chat in ${s.cwd}`, ''];
  for (const it of items) {
    if (it.role === 'user') lines.push('## You', '', it.text, '');
    else if (it.role === 'assistant') lines.push(it.text, '');
    else if (it.role === 'tool') lines.push(`> ${it.name}: ${it.detail || ''}`, '');
  }
  await host.saveText(safe + '.md', lines.join('\n'));
}
handle('folder-menu', (_e, id) => {
  const f = prefs.folders.find((x) => x.id === id); if (!f) return;
  host.menu([
    { label: 'Rename folder...', icon: 'edit', click: () => send('ask', { kind: 'rename-folder', id, name: f.name }) },
    { label: 'Move up', icon: 'arrowUp', enabled: prefs.folders[0] !== f, click: () => organise({ kind: 'move-folder', id, dir: -1 }) },
    { label: 'Move down', icon: 'arrowDown', enabled: prefs.folders[prefs.folders.length - 1] !== f, click: () => organise({ kind: 'move-folder', id, dir: 1 }) },
    { type: 'separator' },
    { label: 'Delete folder', icon: 'trash', note: 'Its chats go back to their projects', click: () => organise({ kind: 'delete-folder', id }) },
  ]);
});
handle('pick-folder', async () => {
  const picked = await host.pickFolder(prefs.draft.cwd);
  if (picked) { prefs.draft.cwd = picked; savePrefs(); if (view?.key === 'new') openChat('new'); }
});
handle('reveal', (_e, key) => { const s = sessions.find((x) => x.key === key); if (s && s.engine !== 'dot') host.reveal((s.parts && s.parts[0] && s.parts[0].file) || (s.packed ? s.packed[s.packed.length - 1] : s.file)); });

// ---------- side chats (Dec 3, 2026) ----------
// A temporary copy of the open chat, shown beside it, that you talk to while the chat keeps working, deleted when
// the time picked for it is up (Tasmeer: "side chat opens same thread on same page like beside"). It is a mixed
// record with `side`; its engines' sessions are copies of the chat's (src/sidechat.js has how), never the chat's own.
const SIDE_CHECK_MS = Number(process.env.TM_SIDE_CHECK_MS) || 30000;
const NOTHING_YET = 'Wait for its first reply to finish, then open a side chat.';
const sideOf = (k) => { const m = mixedOf(k); return m && m.side ? m : null; };
function isSideKey(k) { return !!sideOf(k); }
let sideView = null; // the side chat open beside the chat: { key, files, own }
let lastSides = '';
function pushSides(force) {
  const list = mixed.all().filter((m) => m.side && !m.side.deleting).map((m) => ({ key: 'mixed:' + m.id, parent: m.side.parent, parentTitle: m.side.parentTitle, title: m.title, created: m.side.created, expiresAt: m.side.expiresAt, running: runs.has('mixed:' + m.id) }));
  const sig = JSON.stringify(list); if (!force && sig === lastSides) return; lastSides = sig; send('sides', list);
}
// A chat the person should see: a side chat shows beside its main chat.
function showChat(key) {
  const m = sideOf(key);
  if (m && sessions.some((x) => x.key === m.side.parent)) { openChat(m.side.parent); send('select', m.side.parent); openSide(key); return; }
  openChat(key); send('select', key);
}
async function createSide(parentKey, minutes) {
  const min = Number(minutes);
  if (!(min > 0) || min > 60 * 24 * 31) return { error: 'Pick how long to keep it.' };
  if (!parentKey || parentKey === 'new' || parentKey.startsWith('new:')) return { error: 'Send the first message, then open a side chat.' };
  if (isSideKey(parentKey)) return { error: 'A side chat cannot have side chats of its own.' };
  const s = sessions.find((x) => x.key === parentKey);
  if (!s) return { error: 'That chat is not in the list any more.' };
  if (!['claude', 'codex', 'mixed'].includes(s.engine)) return { error: 'Side chats work in Claude and GPT chats.' };
  const pm = s.engine === 'mixed' ? mixedOf(parentKey) : null;
  if (s.engine === 'mixed' && !pm) return { error: 'That chat is not in the list any more.' };
  const run = runs.get(parentKey); const runningOn = run && !run.done ? run.acct.engine : null;
  const forkOf = {}; const own = {};
  for (const [eng, sid] of pm ? Object.entries(pm.sessions) : [[s.engine, s.id]]) {
    if (eng === 'claude') {
      const file = pm ? ((s.parts || []).find((x) => x.engine === 'claude') || {}).file || history.findFile('claude', sid) : s.file;
      const at = file ? sidechat.claudeForkPoint(file, { running: runningOn === 'claude' }) : null;
      if (at) forkOf.claude = { from: sid, at, file };
    } else if (eng === 'codex') {
      const r = await sidechat.forkCodex(sid);
      if (r.id) own.codex = r.id;
      else if (!pm) return { error: r.error === 'Nothing finished in that chat yet' ? NOTHING_YET : 'Could not copy this GPT chat: ' + r.error };
    }
  }
  if (!forkOf.claude && !own.codex) return { error: NOTHING_YET };
  const title = (prefs.meta[parentKey] && prefs.meta[parentKey].title) || s.title || 'chat';
  const now = Date.now();
  const m = mixed.create({ cwd: (pm ? pm.cwd : s.cwd) || os.homedir(), title: 'Side chat: ' + title, side: { parent: parentKey, parentTitle: title, created: now, expiresAt: now + min * 60000 },
    forkOf, turns: pm ? pm.turns.filter((t) => !t.pending).map((t) => ({ ...t })) : [] });
  for (const [eng, sid] of Object.entries(own)) mixed.setSession(m, eng, sid);
  const key = 'mixed:' + m.id; const pp = chatPrefs(parentKey, s.engine);
  prefs.chat[key] = { accountId: pp.accountId, mode: pp.mode, model: pp.model || '', effort: pp.effort || '', speed: pp.speed || '', browsers: pp.browsers !== false }; // the mode too (Tasmeer, Dec 31: "always asks alot of allows, make sure its running on the same default bypass modes as main chat"; from Dec 3 on it was always Ask)
  cloudHub.copyPart(parentKey, key); // and what the chat did in Claude's cloud (Dec 29, 2026)
  savePrefs(); refreshSessions(); pushSides();
  return { key };
}
// What the side panel shows: its engines' own sessions, and for an engine that has no copy of its own yet (or whose
// copy is not in the list yet) the main chat's history up to the copy point.
function readSide(m) {
  const key = 'mixed:' + m.id; const s = sessions.find((x) => x.key === key);
  const files = []; const items = [];
  for (const eng of mixed.ENGINES) {
    const part = m.sessions[eng] && s && (s.parts || []).find((x) => x.engine === eng);
    if (part) {
      const fl = { engine: eng, file: part.file, end: 0 };
      try { const r = history.readTail(eng, part.file, MIXED_READ); fl.end = r.end; items.push(...mixedItems(m, eng, r.items)); } catch { /* not written yet */ }
      files.push(fl); continue;
    }
    const f = m.forkOf && m.forkOf[eng];
    if (f && f.from) {
      const file = f.file && fs.existsSync(f.file) ? f.file : history.findFile(eng, f.from);
      if (file) { try { items.push(...mixedItems(m, eng, history.itemsUpTo(eng, file, f.at))); } catch { /* moved */ } }
    }
  }
  return { items: withCloud(key, byTime(items)), files };
}
// again: sent again to a device that came back (the phone does not leave its list for it)
function openSide(key, { again = false, tried = false } = {}) {
  const m = key ? sideOf(key) : null;
  if (!m || m.side.deleting) { const was = sideView; sideView = null; if (key || was) send('side-view', null); return; }
  const from = m.forkOf && m.forkOf.codex && m.forkOf.codex.from; const need = sessions.flatMap((x) => [...(x.key === key ? [] : [x]), ...(x.parts || [])].filter((p) => p.packed && (x.key === key || p.id === from))); // it, or the chat it was copied from, was packed by Codex
  if (!tried && need.some(packedAway)) { sideView = { key, files: [], waits: true }; unpackAway(need).catch((e) => usageLog('side chat: ' + e.message)).then(() => { if (sideView && sideView.key === key) openSide(key, { again, tried: true }); }); return; }
  const r = readSide(m);
  sideView = { key, files: r.files, own: Object.keys(m.sessions).sort().join(',') };
  send('side-view', { key, parent: m.side.parent, parentTitle: m.side.parentTitle, engine: 'mixed', cwd: m.cwd, title: m.title, items: r.items, expiresAt: m.side.expiresAt, ...(again ? { again: true } : {}) });
  pushPrefsFor(key, 'mixed'); pushLive(key); pushQueue(key);
}
// Followed like a mixed chat. When it gets a session of its own (its first message), or that session's file joins
// the list, the whole view goes again: that file starts with the copied history.
every(() => {
  const v = sideView; if (!v || v.waits) return; // waits: its files are being unpacked
  const m = sideOf(v.key); if (!m) { sideView = null; return; }
  if (Object.keys(m.sessions).sort().join(',') !== v.own) { openSide(v.key); return; }
  const s = sessions.find((x) => x.key === v.key);
  if (s && (s.parts || []).some((p) => !v.files.some((x) => x.file === p.file))) { openSide(v.key); return; }
  const out = [];
  for (const fl of v.files) { try { const r = history.readAfter(fl.engine, fl.file, fl.end); if (r.end > fl.end) { fl.end = r.end; out.push(...mixedItems(m, fl.engine, r.items)); } } catch { /* busy */ } }
  if (out.length && sideView === v) send('side-append', { key: v.key, items: byTime(out) });
}, 800);
function setSide(key, o) {
  const m = sideOf(key); if (!m) return false;
  if (o && o.keep) { // a normal chat from now on: it joins the list
    delete m.side; mixed.save(m);
    if (sideView && sideView.key === key) sideView = null;
    refreshSessions(); pushSides(); send('side-gone', { key, why: 'kept' });
    return true;
  }
  const min = Number(o && o.minutes);
  if (!(min > 0) || min > 60 * 24 * 31) return false;
  m.side.expiresAt = Date.now() + min * 60000; mixed.save(m); pushSides();
  return true;
}
// Deletes a side chat: its own sessions (never one it was copied from), its record and settings.
async function deleteSide(key, why) {
  const m = sideOf(key); if (!m) return { error: 'That side chat is gone.' };
  if (runs.has(key)) return { error: 'It is still answering. Stop it first, then delete it.' };
  for (const rec of P.forKey(key)) stopProc(rec); // helpers a finished turn left working
  const s = sessions.find((x) => x.key === key);
  const copiedFrom = new Set(Object.values(m.forkOf || {}).map((f) => f && f.from).filter(Boolean));
  let left = 0; // its own files still there (Windows may still hold one a moment after its process stopped)
  for (const [eng, sid] of Object.entries(m.sessions)) {
    if (copiedFrom.has(sid)) continue; // cannot happen (a copy gets a new id); never delete what it was copied from
    for (const rec of P.forKey(eng + ':' + sid)) stopProc(rec);
    if (eng === 'claude') {
      const file = ((s && s.parts) || []).find((x) => x.engine === 'claude')?.file || history.findFile('claude', sid);
      if (file && path.basename(file, '.jsonl') === sid) {
        try {
          await fs.promises.rm(file, { force: true });
          const sideDir = path.join(path.dirname(file), sid);
          if (fs.existsSync(sideDir) && !fs.lstatSync(sideDir).isSymbolicLink()) await fs.promises.rm(sideDir, { recursive: true, force: true });
        } catch (e) { console.error('side chat delete', e && e.code || e); }
        if (fs.existsSync(file)) left += 1;
      }
      try { originals.deleteClaudeRecords(sid); } catch { /* the Claude app's record: best effort */ }
    } else if (eng === 'codex') {
      const r = await originals.deleteCodex(sid);
      if (r && r.error && !/not found|no thread|does not exist|unknown thread/i.test(r.error)) left += 1;
    }
  }
  if (left) { // out of sight now; its record stays (so nothing shows its copy) until a later sweep gets the rest
    const first = !m.side.deleting; m.side.deleting = (m.side.deleting || 0) + 1; mixed.save(m);
    if (sideView && sideView.key === key) sideView = null;
    if (first) { pushSides(); send('side-gone', { key, why }); }
    return { ok: true, pending: true };
  }
  const told = !!m.side.deleting;
  mixed.remove(m.id); cloudHub.forget('mixed:' + m.id);
  delete prefs.chat[key]; delete prefs.meta[key];
  if (prefs.queue) delete prefs.queue[key]; if (prefs.unread) delete prefs.unread[key];
  savePrefs();
  if (sideView && sideView.key === key) sideView = null;
  refreshSessions(); pushSides(); if (!told) send('side-gone', { key, why }); // told already when it went out of sight
  return { ok: true };
}
// Time up: deleted once no reply runs in it (a closed app catches up at its next start).
let sweeping = false;
async function sweepSides() {
  if (sweeping) return; sweeping = true;
  try { for (const m of mixed.all()) if (m.side && (m.side.deleting || m.side.expiresAt <= Date.now()) && !runs.has('mixed:' + m.id)) await deleteSide('mixed:' + m.id, 'expired'); } // (a delete that could not finish is tried again)
  catch (e) { console.error('side chat sweep', e); } finally { sweeping = false; }
}
every(sweepSides, SIDE_CHECK_MS);
atStart.push(() => setTimeout(sweepSides, 1000));
const keepItems = (fn) => sidechat.KEEP.map((c) => ({ label: c.label, click: () => fn(c.min) }));
function newSideFrom(parentKey, min) { // made from a menu: its chat comes up with it beside
  createSide(parentKey, min).then((r) => { if (r.key) showChat(r.key); else host.message({ type: 'info', message: 'No side chat', detail: r.error }); },
    (e) => host.message({ type: 'error', message: 'No side chat', detail: String(e && e.message || e) }));
}
const canSide = (s) => s && ['claude', 'codex', 'mixed'].includes(s.engine) && !isSideKey(s.key);
handle('side-new', async (_e, parentKey, minutes) => { const r = await createSide(String(parentKey || ''), minutes); if (r.key) openSide(r.key); return r; });
// ---------- fork a chat (Dec 10, 2026) ----------
// Tasmeer: "add option to fork the chats end to end please". A fork is a copy of the chat so far, as a new chat in the
// list named "<name> (fork)", carried on separately; the original is never touched. Claude: its history file is copied
// beside the original (src/fork.js), so it runs in the same folder; Codex: Codex copies its own thread and the copy
// gets its name in Codex's own list; a mixed chat: each part so, in a new record with its finished turns. A reply still
// being written is not part of the copy. The fork keeps the chat's account, model and folder, and opens at once.
const NOTHING_TO_FORK = 'Nothing in this chat to copy yet. Wait for its first reply to finish, then fork it.';
async function forkChat(key, { upTo = null, turnAt = 0 } = {}) { // "Rewind to here" (Dec 18, 2026): upTo = copy the Claude history through this entry only; turnAt = a shared chat keeps only the turns before it
  if (!key || key === 'new' || key.startsWith('new:')) return { error: 'Send the first message, then fork the chat.' };
  const s = sessions.find((x) => x.key === key);
  if (!s) return { error: 'That chat is not in the list any more.' };
  if (!canSide(s)) return { error: 'Forking works in Claude and GPT chats.' };
  const pm = s.engine === 'mixed' ? mixedOf(key) : null;
  if (s.engine === 'mixed' && !pm) return { error: 'That chat is not in the list any more.' };
  const name = fork.title((prefs.meta[key] && prefs.meta[key].title) || (pm && pm.title) || s.title);
  const run = runs.get(key); const runningOn = run && !run.done ? run.acct.engine : null;
  const copyClaude = async (file) => { // the new chat's id, or null when nothing in it has finished yet
    const at = upTo || (!turnAt && file ? sidechat.claudeForkPoint(file, { running: runningOn === 'claude' }) : null); // rewinding with no place (turnAt, no upTo): this chat had no Claude history yet
    if (!at) return null;
    const id = crypto.randomUUID();
    await fork.copyClaude(file, { id, title: name, upTo: at });
    return id;
  };
  let newKey;
  try {
    if (s.engine === 'claude') {
      const id = await copyClaude(s.file); if (!id) return { error: NOTHING_TO_FORK };
      newKey = 'claude:' + id;
    } else if (s.engine === 'codex') {
      const r = await sidechat.forkCodex(s.id);
      if (!r.id) return { error: r.error === 'Nothing finished in that chat yet' ? NOTHING_TO_FORK : 'Could not copy this GPT chat: ' + r.error };
      history.rename('codex', r.id, null, name);
      newKey = 'codex:' + r.id;
    } else {
      const own = {};
      for (const [eng, sid] of Object.entries(pm.sessions)) {
        if (eng === 'claude') { const id = await copyClaude(((s.parts || []).find((x) => x.engine === 'claude') || {}).file || history.findFile('claude', sid)); if (id) own.claude = id; }
        else if (eng === 'codex') { const r = await sidechat.forkCodex(sid); if (r.id) own.codex = r.id; }
      }
      const forkOf = {}; // a part the chat itself still copies on its first message there: the fork does the same
      for (const [eng, f] of Object.entries(pm.forkOf || {})) if (!own[eng] && f && f.from) forkOf[eng] = { ...f };
      if (!Object.keys(own).length && !Object.keys(forkOf).length) return { error: NOTHING_TO_FORK };
      const m = mixed.create({ cwd: pm.cwd || s.cwd || os.homedir(), title: name, turns: pm.turns.filter((t) => !t.pending && (!turnAt || t.at < turnAt)).map((t) => ({ ...t })), ...(Object.keys(forkOf).length ? { forkOf } : {}) });
      for (const [eng, sid] of Object.entries(own)) mixed.setSession(m, eng, sid);
      newKey = 'mixed:' + m.id;
    }
  } catch (e) { return { error: 'Could not fork this chat: ' + String((e && e.message) || e) }; }
  prefs.chat[newKey] = { ...chatPrefs(key, s.engine) }; // the same account, model and settings
  { let until = turnAt || Infinity; const cf = s.engine === 'claude' ? s.file : ((s.parts || []).find((x) => x.engine === 'claude') || {}).file; if (upTo && !turnAt && cf) { try { until = timeOfItem(history.itemsUpTo('claude', cf, upTo).filter((i) => i.ts).pop()) || Infinity; } catch { /* all of it */ } } cloudHub.copyPart(key, newKey, until); } // what it did in Claude's cloud up to there (Dec 29, 2026)
  const folder = prefs.meta[key] && prefs.meta[key].folder; // and the same folder, just after the original
  if (folder) { const f = prefs.folders.find((x) => x.id === folder); setFolder(newKey, folder, f && f.order.includes(key) ? f.order.indexOf(key) + 1 : undefined); }
  savePrefs(); pushOrg();
  for (let i = 0; i < 20 && !sessions.some((x) => x.key === newKey); i += 1) { refreshSessions(); if (!sessions.some((x) => x.key === newKey)) await new Promise((r) => setTimeout(r, 150)); }
  if (sessions.some((x) => x.key === newKey)) { openChat(newKey); send('select', newKey); }
  return { key: newKey, title: name };
}
function forkFromMenu(key) {
  forkChat(key).then((r) => { if (r && r.error) host.message({ type: 'info', message: 'Not forked', detail: r.error }); }, (e) => host.message({ type: 'info', message: 'Not forked', detail: String((e && e.message) || e) }));
}
handle('fork-chat', (_e, key) => forkChat(String(key || '')));
handle('side-open', (_e, key) => openSide(key ? String(key) : null));
handle('side-set', (_e, key, o) => setSide(String(key || ''), o || {}));
handle('side-delete', (_e, key) => deleteSide(String(key || ''), 'deleted'));
handle('side-menu', (_e, key) => {
  key = String(key || '');
  if (isSideKey(key)) {
    host.menu([
      { label: 'Keep as a normal chat', icon: 'check', click: () => setSide(key, { keep: true }) },
      { label: 'Change time', icon: 'clock', submenu: keepItems((min) => setSide(key, { minutes: min })) },
      { type: 'separator' },
      { label: 'Delete now', icon: 'trash', danger: true, click: () => { deleteSide(key, 'deleted').then((r) => { if (r.error) host.message({ type: 'info', message: 'Not deleted', detail: r.error }); }); } },
    ]);
    return;
  }
  if (!canSide(sessions.find((x) => x.key === key))) return;
  host.menu([{ label: 'Keep this side chat for', head: true, enabled: false }, ...keepItems((min) => newSideFrom(key, min))]);
});

// ---------- sending ----------
// Pasted or dropped files: saved under the app's attachments folder; the agent is told their paths.
handle('save-attachment', (_e, name, bytes) => {
  const dirA = path.join(root(), 'attachments'); fs.mkdirSync(dirA, { recursive: true });
  const safe = String(name || 'pasted.png').replace(/[^\w.\- ]/g, '_').slice(-60);
  const p = path.join(dirA, Date.now() + '-' + newId() + '-' + safe);
  fs.writeFileSync(p, Buffer.from(bytes));
  return p;
});
const procs = new Map(); // chat key -> the last process started for it (may outlive its reply)
// What goes with a live Claude process while it outlives its turns (Dec 2, 2026): its chat key, the latest run
// that holds its bridge key, the settings it started with, and what its background helpers are doing.
// Stop a live process (the user pressed Stop, or the app is closing): its bridge key stops working at once.
function stopProc(rec) { if (rec.entry) rec.entry.keepToken = false; try { rec.handle.stop(); } catch { /* gone */ } }
function stopAllProcs() { for (const rec of P.all()) stopProc(rec); }
// The app is going away: the polite stop's 4 s kill timer would die with it, so end every live process tree now.
function killProcsNow() {
  for (const rec of P.all()) { const pid = rec.handle && rec.handle.pid; if (!pid) continue; killTreeSync(pid); }
}
// You typed a message: it goes now, or, while the chat is still working, it waits its turn (the Claude
// app's queue) and goes the moment the chat is free.
function promptOf(text, files) { // your words, plus the paths of anything you attached
  const paths = (Array.isArray(files) ? files : []).filter((f) => typeof f === 'string' && fs.existsSync(f)).slice(0, 20);
  let prompt = String(text || '').trim();
  if (paths.length) prompt = (prompt || 'Look at the attached file' + (paths.length > 1 ? 's' : '') + '.') + '\n\nAttached file' + (paths.length > 1 ? 's' : '') + ' (open from these paths):\n' + paths.map((f) => '- ' + f).join('\n');
  return prompt;
}
handle('send', (_e, key, text, files, to) => {
  if (isJam(key)) return jamHub.userSays(key, text, files, to); // on its page, to everybody or to the ones picked
  if (isDotKey(key)) return dotSend(key, text, files); // a Dot: it goes at once, every time
  const there = key === 'new' ? cloudHub.state('new').place === 'cloud' && !prefs.draft.projectId && !runs.has('new') && cloudHub.state('new').can : cloudHub.away(key); if (there && refusedThere(files)) return 'refused';
  const prompt = there ? promptThere(text, files) : promptOf(text, files);
  if (!prompt) return;
  if (key === 'new' && there) { // a new chat that begins in Claude's cloud (Dec 29, 2026); the next new one is on this PC again, unless you say so
    const acct = cloudHub.login(); const o = { project: prefs.draft.cloudProject, from: prefs.draft.accountId }; const mk = newMixedChat(prompt, undefined, acct); if (!mk) return 'refused'; cloudHub.adopt(mk, o); delete prefs.draft.place; delete prefs.draft.cloudProject; savePrefs();
    const st = startRun(mk, prompt, { fromDraft: true }); openChat(mk); send('select', mk); return st.error ? 'refused' : 'sent'; // (should it fail, the words wait in the new chat's box: giveBack)
  }
  if (key === 'new' && !runs.has('new') && !prefs.draft.projectId && wt.wantsOwn(prefs.draft.cwd)) return sendInOwnWorktree(prompt); // (a project's lead stays in the project's own folder: its workers get the copies) // "Own worktree" is on: a worktree first (Dec 18, 2026)
  if (key === 'new' && !runs.has('new')) { const pid = prefs.draft.projectId; const mk = newMixedChat(prompt); if (mk) { if (pid) { projHub.adopt(pid, mk); delete prefs.draft.projectId; savePrefs(); } startRun(mk, prompt, { fromDraft: true }); openChat(mk); send('select', mk); return 'sent'; } }
  if (runs.has(key) || queueOf(key).length) {
    if (key === 'new') return;
    // Claude or GPT is working (Dec 3, 2026, Tasmeer: "new mesg and a force msg claude ona curent task it should and must read
    // that"): the message goes into that reply at once and it is read after the step it is on, as Claude Code and
    // Codex themselves take a message typed while they work (GPT too since Dec 31, 2026). It waits for the reply to end only behind messages already waiting,
    // when the chat's settings changed since the reply started (it then runs with the new ones), or for Gemini.
    const r = runs.get(key);
    if (r && !queueOf(key).length && runMatchesChat(key, r) && sayInto(key, r, prompt, false)) return 'sent-in';
    const q = enqueue(key, { prompt, by: 'you', hop: 0 });
    return q.error ? 'refused' : 'queued';
  }
  const st = startRun(key, prompt, there ? { waits: true } : {}); if (st.entry && st.entry.cloud) return st.entry.work.then((r) => (r && r.error ? 'refused' : 'sent')); // the box keeps the words until the cloud has them
  return st.error ? 'refused' : st.queued ? 'queued' : 'sent';
});
// A chat in Claude's cloud cannot open files of this PC (Dec 29, 2026): the text of small text files goes along in the message, for anything
// else the message is given back with the reason.
const THERE_MAX = 60 * 1024; const textFile = (f) => { try { const st = fs.statSync(f); if (!st.isFile() || st.size > THERE_MAX) return null; const b = fs.readFileSync(f); return b.includes(0) ? null : b.toString('utf8'); } catch { return null; } };
const filesOf = (files) => (Array.isArray(files) ? files : []).filter((f) => typeof f === 'string').slice(0, 20);
function refusedThere(files) {
  const no = filesOf(files).filter((f) => textFile(f) === null).map((f) => path.basename(f).replace(/^\d{13}-[0-9a-f]{12}-/, '')); if (!no.length) return false;
  host.message({ type: 'info', message: `Claude's cloud cannot open ${no.length === 1 ? 'this file' : 'these files'} of your PC: ${no.join(', ')}`, detail: 'Small text files go along with the message; pictures and other files do not. Add them on the page of the chat on claude.ai, or bring the chat back to this PC first (the switch in the message box).' }); return true;
}
const promptThere = (text, files) => [String(text || '').trim() || (filesOf(files).length ? 'Look at the attached text.' : ''), ...filesOf(files).map((f) => `Attached file ${path.basename(f).replace(/^\d{13}-[0-9a-f]{12}-/, '')}:\n\n${textFile(f)}`)].filter(Boolean).join('\n\n');
const claudePlan = () => [getAcct(prefs.lastAccount.claude), getAcct('main-claude'), ...prefs.accounts].find((a) => a && a.engine === 'claude' && !a.byok && engine.isSignedIn(root(), a)) || null;
// A new chat with "Own worktree" on (Dec 18, 2026): before the first message runs, the worktree and its branch are made and the
// project's setup script runs in it (src/wtchat.js). The chat shows "Setting up the worktree..." meanwhile. A failure stops the
// send ('refused': the words go back to the box) and says why. Then the chat is made with the worktree as its folder.
// the project's setup script runs only after a yes to that exact script (src/wtchat.js allowedSetup)
const confirmSetup = async ({ project, script, preview }) => (process.env.CLAUDE_MULTI_TEST_CONFIRM ? { response: 1 } : await host.message({ // test runs only
  type: 'warning', buttons: ['Cancel', 'Run the setup script'], defaultId: 0, cancelId: 0, noLink: true,
  message: `Run ${project}'s setup script (.tasmeer/${script}) in the new worktree?`,
  detail: 'It is code from the project and runs on this PC with your permissions. Run it only if you trust this project. You are asked again whenever the script changes.\n\nIt starts with:\n' + (preview || '(empty)'),
})).response === 1;
async function sendInOwnWorktree(prompt) {
  const acct0 = getAcct(prefs.draft.accountId) || {};
  const live = { user: prompt, text: '', thinking: '', phase: 'setup', setup: 'Setting up the worktree...', prep: '', account: label(acct0), engine: acct0.engine || 'claude', error: null, suggest: null, startedAt: Date.now(), step: null, running: [], sub: null, steps: 0, subSteps: 0, said: [], from: null, moved: null };
  runs.set('new', { live, handle: null, key: 'new', preparing: true }); pushLive('new'); pushSessions();
  let made;
  try { made = await wt.prepare(prefs.draft.cwd, prompt, { confirm: confirmSetup }); } catch (e) { made = { error: 'The worktree could not be made: ' + (e && e.message || e) }; }
  runs.delete('new');
  if (made.error) { // the setup line is replaced by the reason; the message goes back to the box ('refused')
    live.error = made.error; live.errorDetail = made.output ? String(made.output).slice(0, 2000) : ''; live.setup = ''; live.phase = 'starting';
    runs.set('new', { live, handle: null, key: 'new' }); pushLive('new'); runs.delete('new'); pushSessions();
    usageLog('worktree: not made (' + made.error.slice(0, 160) + ')');
    return 'refused';
  }
  pushLive('new'); // the setup line goes away
  usageLog(`worktree: ${made.path} on ${made.branch}, ports from ${made.port}`);
  const mk = newMixedChat(prompt, made.path);
  if (mk) { startRun(mk, prompt, { fromDraft: true }); openChat(mk); send('select', mk); return 'sent'; }
  const st = startRun('new', prompt, { cwd: made.path });
  return st.error ? 'refused' : 'sent';
}
// The settings a run of this chat would start with now (startRun), or null: to tell whether the reply that runs was
// started with them.
function chatSettingsNow(key) {
  let p; let cwd;
  if (isMixed(key)) { const mx = mixedOf(key); if (!mx) return null; p = chatPrefs(key, 'mixed'); cwd = mx.cwd; }
  else { const s = sessions.find((x) => x.key === key); if (!s) return null; p = chatPrefs(key, s.engine); cwd = s.cwd; }
  const acct = getAcct(p.accountId); if (!acct) return null;
  const bset = runBrowserSetup({ engine: acct.engine, inUse: !!(browsers && browsers.inUse()), chatOn: p.browsers !== false, chromePref: chromeOn() });
  return { accountId: acct.id, mode: p.mode || 'edit', model: p.model || '', effort: effortFor(p, acct), speed: engine.offeredSpeed(root(), acct, p.model, p.speed), chrome: bset.chrome, browserTools: bset.tools, cwd: runCwd(cwd) };
}
// The folder a Claude run really works in: the chat's, or the home folder when that one is gone (engine runOnce). A chat
// whose folder was moved is then recorded under the home folder, and must not read as "you changed the folder".
function runCwd(c) { return c && fs.existsSync(c) ? c : os.homedir(); }
function runMatchesChat(key, entry) {
  if (entry.cloud) return !!entry.began && chatAccountOf(key) === entry.acct.id; // its session takes a message at any time (Dec 29, 2026)
  const held = entry.proc ? entry.proc.settings : entry.settings; const want = chatSettingsNow(key); // (a GPT run has no process that outlives it: its own, Dec 31, 2026)
  return !!(held && want && !changedKeys(held, want).length);
}
// A message into the reply that runs (Claude and GPT): without `now` it is read after the step it is on. With `now`
// (Send now) Claude Code cuts that step if it has not ended 5 s later, and Claude reads it at once; a resting GPT turn
// wakes at once either way. Returns its id, or null when this reply cannot take one (Gemini, a reply that just ended,
// a Codex too old to be joined).
function sayInto(key, entry, prompt, now, ofJam = false) {
  if (!(entry.handle && entry.handle.say && !entry.done)) return null;
  const words = entry.jam && !entry.jam.direct && !ofJam ? jamHub.privately(entry, prompt) : prompt; // it works for a jam: you write to it alone, and the page must not get it (Dec 31, 2026)
  const id = entry.handle.say(words, { now });
  if (!id) { if (words !== prompt) jamHub.takeBack(entry, [words]); return null; }
  if (entry.turn) entry.turn.user = (entry.turn.user + '\n\n(sent while it worked) ' + prompt).slice(0, 8000);
  entry.live.said = [...(entry.live.said || []), { id, text: words, ...(words !== prompt ? { show: prompt } : {}), at: Date.now(), taken: false, now: !!now }].slice(-10);
  pushLive(key); return id;
}
// "Send now": the message goes into the reply that is running (sayInto with `now`). A reply that cannot take one
// (Gemini, an older Codex) stops, and this message goes first.
function sayNow(key, entry, prompt) {
  if (sayInto(key, entry, prompt, true)) return 'sent-now';
  if (entry.cloud) return enqueue(key, { prompt, by: 'you', hop: 0 }).error ? 'refused' : 'queued'; // it is just being moved: the words go as soon as it is there
  if (!prefs.queue) prefs.queue = {};
  (prefs.queue[key] = prefs.queue[key] || []).unshift({ id: newId(), at: Date.now(), by: 'you', prompt, from: null, hop: 0, reportBack: false, message: '' });
  savePrefs(); pushQueue(key);
  if (entry.jam && !entry.jam.direct) entry.cut = true; // it goes on with its jam after it has answered you
  if (!entry.done) entry.handle?.stop();
  return 'stopping';
}
handle('send-now', (_e, key, text, files, to) => {
  if (isJam(key)) return jamHub.userSays(key, text, files, to);
  if (isDotKey(key)) return dotSend(key, text, files);
  if (cloudHub.away(key) && refusedThere(files)) return 'refused'; const prompt = cloudHub.away(key) ? promptThere(text, files) : promptOf(text, files); if (!prompt) return;
  const r = runs.get(key);
  if (!r) { if (queueOf(key).length) { const q = enqueue(key, { prompt, by: 'you', hop: 0 }); return q.error ? 'refused' : 'queued'; } startRun(key, prompt, { force: true }); return 'sent'; }
  return sayNow(key, r, prompt);
});
handle('queue-send-now', (_e, key, id) => { // a waiting message goes now
  const q = queueOf(key); const i = q.findIndex((x) => x.id === id); if (i < 0) return null;
  const [it] = q.splice(i, 1); if (!q.length && prefs.queue) delete prefs.queue[key];
  savePrefs(); pushQueue(key);
  const r = runs.get(key);
  if (!r) { const st = startRun(key, it.prompt, { ...it, force: true }); return st.error ? 'refused' : 'sent'; }
  if (it.jam) { (prefs.queue[key] = prefs.queue[key] || []).unshift(it); savePrefs(); pushQueue(key); if (!r.done) r.handle?.stop(); return 'stopping'; } // a jam's wake-up is a turn of its own: never words inside another one
  return sayNow(key, r, it.prompt);
});
// "Read it now": a message sent into the reply waits for the step Claude is on (his Dec 2 message waited 9.5 minutes
// behind a watch command). Claude Code's own send-now interrupt stops that step, and Claude reads the message at once.
handle('read-now', (_e, key) => {
  const r = runs.get(key); if (!r || r.done || !r.handle || !r.handle.readNow) return false;
  const ok = r.handle.readNow(); if (ok) { r.live.reading = true; pushLive(key); }
  return ok;
});
// "Take back" for a message sent into the reply that Claude has not read: Claude Code drops it, and its words come
// back (for the message box). Null when Claude already has it.
handle('take-back', async (_e, key, id) => {
  const r = runs.get(key); if (!r || r.done || !r.handle || !r.handle.takeBack) return null;
  const m = (r.live.said || []).find((x) => x.id === id && !x.taken); if (!m) return null;
  if (!(await r.handle.takeBack(id))) return null;
  r.live.said = (r.live.said || []).filter((x) => x.id !== id);
  if (r.turn) r.turn.user = r.turn.user.replace('\n\n(sent while it worked) ' + (m.show || m.text), '');
  pushLive(key); if (r.jam && !r.jam.direct) { const own = jamHub.takeBack(r, [m.text]); return own[0] || ''; } return m.text;
});
handle('unqueue', (_e, key, id) => { // take back a message that is still waiting
  const q = queueOf(key); const i = q.findIndex((x) => x.id === id); if (i < 0) return null;
  const [it] = q.splice(i, 1); if (!q.length && prefs.queue) delete prefs.queue[key];
  savePrefs(); pushQueue(key); if (it.jam && !it.jam.direct) { jamHub.unlined(key, it.jam); return ''; } return it.by !== 'you' ? '' : (it.jam && (readWake(it.prompt) || {}).direct) || it.prompt; // (direct: your words, without the page's news around them)
});
handle('stop', (_e, key) => { if (isJam(key)) { handlers['jam-go'](null, key, false); return; } runs.get(key)?.handle?.stop(); for (const rec of P.forKey(renamed.get(key) || key)) stopProc(rec); }); // the reply that runs, and helpers working between turns

// ---------- runs ----------
// One run = one message answered in one chat: one you typed, one from the queue, or one another chat
// sent (send_message / start_chat). Returns { entry } or { error }.
const renamed = new Map(); // a new chat's temporary key -> its real key, once Claude Code / Codex named it
// ---------- auto-switch near a limit (Dec 6, 2026) ----------
// Tasmeer: "when 5 hour limit is at 2 percent, and weekly, it swtiches to other plan, (native obv, claude for claude codex
// for codex)". Before a message goes, a chat whose account has 2% or less left of its 5-hour or weekly limit moves to the
// account of the same kind (Claude to Claude, Codex to Codex) with the most room, never to a key account (src/autoswitch.js).
// A reply that fails on a limit moves the chat too, and goes again there when it had done nothing yet. On unless switched
// off in an account's menu.
// Dec 7, 2026: each account may have its own rule, set in the account switcher (its 5-hour and weekly lines, and the
// account its chats move to; handler "auto-switch" below). Without one: 2% and 2%, to the account with the most room.
const autoSwitchOn = () => prefs.autoSwitch !== false;
const ruleFor = (acct) => autoswitch.ruleOf(prefs.autoSwitchRules, acct && acct.id);
const roomiest = (from, exclude) => autoswitch.pickAccount({ from, accounts: prefs.accounts, usage: prefs.usage || {}, now: Date.now(), signedIn: (a) => engine.isSignedIn(root(), a),
  exclude: exclude || [], rules: prefs.autoSwitchRules || {}, prefer: ruleFor(from).to });
// Where a run on `acct` should go instead before it starts: { to, low } or null.
function moveBeforeRun(acct, exclude) {
  if (!autoSwitchOn() || !acct || acct.byok || !mixed.ENGINES.includes(acct.engine)) return null;
  const low = autoswitch.lowWindow((prefs.usage || {})[acct.id], Date.now(), ruleFor(acct));
  const pick = low ? roomiest(acct, exclude) : null;
  return pick ? { to: pick.account, low } : null;
}
// The chat answers on `to` from now on (its model and effort stay: same engine, both plans), and so does the default for
// new chats and helpers, as when you pick an account yourself. The new-chat picker moves only when this message came from
// it (`draft`): a chat started by a tool never changes it (review, Dec 6).
function moveChatTo(key, p, from, to, { draft = false } = {}) {
  p.accountId = to.id;
  if (key !== 'new' && !key.startsWith('new:')) {
    const eng = isMixed(key) ? 'mixed' : (sessions.find((x) => x.key === key) || {}).engine;
    if (eng) { prefs.chat[key] = { ...chatPrefs(key, eng), accountId: to.id }; pushPrefsFor(key, eng); }
  }
  if (prefs.draft && (key === 'new' || draft) && prefs.draft.accountId === from.id) { prefs.draft.accountId = to.id; pushPrefsFor('new'); }
  prefs.lastAccount[to.engine] = to.id;
  savePrefs();
}
// The account the chat is set to answer on now (null for one not named yet): one picked while a reply ran wins.
function chatAccountOf(key) {
  if (!key || key === 'new' || key.startsWith('new:')) return null;
  if (isMixed(key)) return chatPrefs(key, 'mixed').accountId;
  const s = sessions.find((x) => x.key === key); return s ? chatPrefs(key, s.engine).accountId : null;
}
// A message that waits for the helpers of the chat's live process, which run on the account it just moved off.
// A message that waits for the agents of the chat's live process, which run on the account it just moved off (used up: they
// cannot reach the model any more, so the wait is short).
const movedQueueNote = (m) => `Goes to ${m.to} as soon as the agents still working on ${m.from} end (${m.left > 0 ? `it has ${m.left}% left` : 'it is out of usage, so they cannot reach the model'}). Send now stops them.`;
// What the chat is told when its account ran out partway through a reply: carry on, not start over (what was done stays done).
const carryNote = (m) => `[Tasmeer Multi: ${m.from} ran out of usage partway through the last message, so this chat moved to ${m.to}. Carry on from where you stopped. Background agents that were still working on ${m.from} could not reach the model once it ran out: check what they finished and start again any that did not.]`;
// A reply that failed because its plan is used up (Dec 6, 2026; Tasmeer: "at 2% is swaps like butter no stoppage needed"):
// the chat moves to the account of its kind with the most room that this message has not tried yet, and goes on by itself
// there. A reply that had done nothing yet (no step, no words) is sent again; one that did some work is told to carry on
// from where it stopped. Agents still working in the old process are never stopped ("dont want it to ... stop all its
// agents mid way"): the message then waits for that process to end, which is soon, as its account is out.
// -> { moved, resent, queued } or null (switched off, or nowhere with room).
function moveAfterLimit(entry) {
  const acct = entry.acct; const key = entry.key; const live = entry.live;
  if (!autoSwitchOn() || acct.byok || key === 'new' || key.startsWith('new:')) return null;
  const tried = [...new Set([...(entry.tried || []), acct.id])];
  const pick = roomiest(acct, tried); if (!pick) return null;
  const to = pick.account;
  moveChatTo(key, { ...(entry.p || {}) }, acct, to, { draft: !!entry.fromDraft });
  const untouched = !live.steps && !live.subSteps && !String(entry.reply || '').trim() && !String(live.text || '').trim()
    && !(live.said || []).some((m) => m.taken) && !!String(live.user || '').trim();
  const moved = { from: label(acct), to: label(to), why: 'limit', window: '', left: 0, resetsAt: 0, resent: true, carry: !untouched };
  const prompt = untouched ? (entry.jam && entry.asked) || live.user : carryNote(moved); // (a chat of a jam: with the page's news that went along)
  const opts = { ...(entry.jam ? { jam: entry.jam } : {}), from: entry.from, hop: entry.hop, reportBack: entry.reportBack, message: entry.message, tried, moved, fromDraft: !!entry.fromDraft, schedule: entry.schedule, unattended: entry.unattended };
  const busy = P.helpersOf(key);
  usageLog(`auto-switch: ${label(acct)} (${acct.id}) hit its limit; chat ${key} moves to ${label(to)} (${to.id}), ${untouched ? 'message sent again' : 'carries on'}${busy ? ' once its agents end' : ''}`);
  if (busy) {
    P.block(key);
    const q = enqueue(key, { prompt, by: 'you', ...opts, note: `Goes to ${moved.to} as soon as the agents still working on ${moved.from} end (that account is out of usage). Send now stops them.` });
    if (!q.error) return { moved, resent: true, queued: true };
  } else {
    const st = startRun(key, prompt, opts);
    if (!st.error) return { moved, resent: true, queued: !!st.queued };
  }
  return { moved: { ...moved, resent: false, carry: false }, resent: false };
}
function startRun(key, prompt, opts = {}) {
  prompt = String(prompt || '').trim();
  if (!prompt) return { error: 'Nothing to send.' };
  if (runs.has(key)) return { error: 'busy' };
  if (prefs.limited && prefs.limited[key]) { delete prefs.limited[key]; savePrefs(); } // a new message ends "stopped by a limit" (Dec 18, 2026)
  let s = null; let p; let mx = null;
  const fresh = key === 'new' || key.startsWith('new:');
  if (key === 'new') p = { ...prefs.draft };
  else if (fresh) p = { ...(opts.newChat || {}) };
  if (opts.cwd && key === 'new') p = { ...p, cwd: opts.cwd }; // a new chat in its own worktree (Dec 18, 2026)
  if (fresh) { /* p is set above: a new chat has no chat in the list yet (round 1 had cut this chain in two, so start_chat and every new: chat said "not in the list"; fixed Dec 18, 2026) */ }
  else if (isMixed(key)) { mx = mixedOf(key); if (!mx) return { error: 'That chat is not in the list any more.' }; p = chatPrefs(key, 'mixed'); }
  else { s = sessions.find((x) => x.key === key); if (!s) return { error: 'That chat is not in the list any more.' }; if (s.engine === 'dot') return startDotRun(key, s, prompt, opts); p = chatPrefs(key, s.engine); }
  if (!fresh && cloudHub.away(key)) return cloudHub.start(key, prompt, opts); // the chat is in Claude's cloud (Dec 29, 2026)
  const typed = prompt; let jam = opts.jam || null; if (!jam && !fresh) { const b = jamHub.before(key, prompt, { typed: !opts.from && !opts.schedule && !opts.contRan && !opts.contAgain }); if (b) { jam = b.jam; prompt = b.prompt; } } // a chat of a jam: what is new on the page goes along with what you write to it (Dec 31, 2026)
  let acct = getAcct(p.accountId); if (!acct) return { error: 'No account is set for this chat.' };
  // Near a limit (Dec 6, 2026): the chat moves to the account of its kind with the most room before this message goes.
  // Not while the chat's live process can take the message (its agents still work between turns): it goes into that run
  // at once, nothing waits and no agent is stopped (Tasmeer: "i dont want it to hold and stop ... its agents mid way");
  // the move comes with the first message after that process ends, or when its account runs out (moveAfterLimit).
  // An account a tool named on purpose (start_chat) is kept.
  // Dec 7, 2026 (live: a chat at 99% kept going in its live process for 10 minutes, then stopped): only agents really at
  // work keep a message in the old run, and only while that account is not used up. A process that is just idling
  // after its turn has nothing to lose: the message starts on the new account at once, and the idle process ends.
  let moved = opts.moved || null; let forceNew = false;
  const sidNow = mx ? mx.sessions[acct.engine] : null;
  const liveNow = procs.get(mx && sidNow && acct.engine === 'claude' ? 'claude:' + sidNow : key);
  const takesNow = !!(liveNow && P.of(liveNow) && liveNow.canTake && liveNow.canTake());
  const agentsNow = takesNow ? P.helpersOf(key) : 0;
  const mv = opts.stay ? null : moveBeforeRun(acct, opts.tried);
  if (mv && agentsNow > 0 && mv.low.left > 0) usageLog(`auto-switch: ${label(acct)} (${acct.id}) has ${mv.low.left}% left, but chat ${key} still has agents working in its live run: the message goes into it, the move waits`);
  else if (mv) {
    moved = { from: label(acct), to: label(mv.to), why: 'low', window: mv.low.label, left: mv.low.left, resetsAt: mv.low.resetsAt || 0, resent: false };
    usageLog(`auto-switch: ${label(acct)} (${acct.id}) has ${mv.low.left}% left of its ${mv.low.label} limit; chat ${key} moves to ${label(mv.to)} (${mv.to.id})`);
    moveChatTo(key, p, acct, mv.to, { draft: !!opts.fromDraft }); acct = mv.to;
    if (takesNow && !agentsNow) forceNew = true; // only idling: nothing in it to wait for
  }
  // phase / step / running / steps let the window say what a long run is doing right now
  // ("Running Bash: node ...", "Thinking", 31m, 112 steps), `from` who sent it when it was another chat, and `moved`
  // which account the chat just moved off and why.
  const live = { user: typed, text: '', thinking: '', phase: 'starting', prep: '', account: label(acct), engine: acct.engine, error: null, suggest: null, startedAt: Date.now(), step: null, running: [], sub: null, steps: 0, subSteps: 0, said: [], from: opts.from ? { key: opts.from.key, title: opts.from.title } : null, moved };
  const fail = (msg) => { live.error = msg; runs.set(key, { live, handle: null, key }); pushLive(key); runs.delete(key); return { error: msg }; };
  if (s && s.legacyPb) return fail('This older Antigravity chat can only be continued in Antigravity itself.');
  if (!engine.isSignedIn(root(), acct)) return fail(`${label(acct)} is not signed in yet. Right-click it under Accounts and choose "Sign in".`);
  if (mx && !mixed.ENGINES.includes(acct.engine)) return fail(`${label(acct)} cannot answer a chat that Claude and GPT share yet: pick a Claude or Codex account.`);
  // a side chat's first message on an engine it has no session of its own for: a copy of the main chat's (Claude, Dec 3, 2026)
  const chat = mx ? { cwd: mx.cwd, mode: p.mode, model: p.model, sessionId: mx.sessions[acct.engine] || null, fork: (!mx.sessions[acct.engine] && mx.forkOf && mx.forkOf[acct.engine]) || null }
    : fresh ? { cwd: p.cwd, mode: p.mode, model: p.model, sessionId: null } : { cwd: s.cwd, mode: p.mode, model: p.model, sessionId: s.id };
  // a side chat whose first message would copy a chat that is gone (deleted, or archived out of its folder)
  if (chat.fork && chat.fork.file && !fs.existsSync(chat.fork.file)) return fail('The chat this side chat was copied from is gone, so it cannot answer. Delete it from its menu.');
  // In a mixed chat the engine that answers is first told what the other engines did since it last spoke.
  let sendPrompt = prompt;
  if (mx) { const head = mixed.catchUp(mx, acct.engine, usDate); if (head) sendPrompt = head + '\n\n' + prompt; }
  const news = cloudHub.newsFor(key, acct.engine); if (news) sendPrompt = news + '\n\n' + sendPrompt; // what happened in this chat in Claude's cloud since this one last spoke (Dec 29, 2026)
  // Browsers (Nov 30, 2026): once one of the user's own browsers is plugged in, Claude runs drop Claude in Chrome
  // and every Claude or GPT chat follows its own globe switch (src/browsers/policy.js).
  const bset = runBrowserSetup({ engine: acct.engine, inUse: !!(browsers && browsers.inUse()), chatOn: p.browsers !== false, chromePref: chromeOn() });
  chat.chrome = bset.chrome; chat.browserTools = bset.tools; chat.effort = effortFor(p, acct); // no pick: the app's default (Dec 22, 2026)
  chat.speed = engine.offeredSpeed(root(), acct, p.model, p.speed); // one the model does not offer runs at the normal speed (Dec 31, 2026)
  // A chat in its own worktree (Dec 18, 2026): its ports go to every run (TM_PORT_BASE); a removed folder is said, not guessed around
  const wtr = wt.recordFor(chat.cwd);
  if (wtr && !fs.existsSync(wtr.path)) return fail(wt.goneNote(wt.info(chat.cwd)));
  chat.env = wt.envFor(chat.cwd) || undefined;
  // A live Claude process of this chat (it outlives its turn while helpers work): the message goes into it when
  // it was started with these same settings; with other settings it waits for the process to end (the helpers
  // keep going); "send now" forces a restart (src/reuse.js).
  const prevKey = mx && chat.sessionId && acct.engine === 'claude' ? acct.engine + ':' + chat.sessionId : key;
  const prev = procs.get(prevKey); const pinfo = prev ? P.of(prev) : null;
  // A run nobody started at the screen (a schedule, another chat, a continue at a reset; Dec 18, 2026): the never-allow list goes
  // to it, and a question left unanswered is denied after a while. It is one of the settings a live process was started with.
  const unattended = !!(opts.unattended || opts.from || opts.schedule);
  chat.unattended = unattended; if (unattended) chat.never = unattendedRules.neverList(prefs);
  chat.notes = mem.textForRun(); // the shared notes (Settings > Notes) go to every run (Dec 18, 2026)
  const part = projHub ? projHub.partOf(key, { fresh, projectId: p.projectId, task: opts.task }) : null; // its part in a project: the lead, or a worker (Dec 24, 2026)
  if (part && part.role === 'lead' && acct.engine === 'claude') chat.project = projHub.leadNote(part.pid);
  if (fresh && p.teleport) chat.teleport = p.teleport;
  const settings = { accountId: acct.id, mode: p.mode || 'edit', model: p.model || '', effort: chat.effort, speed: chat.speed, chrome: chat.chrome, browserTools: chat.browserTools, cwd: runCwd(chat.cwd), ...(unattended ? { unattended: true } : {}), ...(part ? { project: part.role + ':' + part.pid } : {}), ...(jam && (p.mode || 'edit') !== 'full' ? { jam: true } : {}) }; // only when true: a run you watch has the same settings as the chat
  let decision = decideStart({ canTake: !!(pinfo && prev.canTake && prev.canTake()), held: pinfo && pinfo.settings, want: settings, force: !!opts.force || forceNew });
  if (decision === 'queue') {
    P.block(key);
    // Dec 3, 2026: a changed model, effort or mode is made in the live process itself (src/reuse.js inPlaceChange): the
    // message waits only until Claude Code has taken the change, then goes into that process (pumpQueue) while its
    // helpers keep working. A change Claude Code refuses leaves it waiting for the helpers, as before, and says so.
    const changed = changedKeys(pinfo.settings, settings);
    const inPlace = inPlaceChange(pinfo.settings, settings);
    if (inPlace && prev.setLive && !pinfo.switching) {
      const want = { ...settings }; const soon = inPlaceNote(changed);
      pinfo.switching = Promise.resolve(prev.setLive(inPlace)).catch(() => false).then((ok) => {
        pinfo.switching = null;
        if (ok && procs.get(prevKey) === prev) { pinfo.settings = want; P.unblock(key); setTimeout(pumpQueue, 0); return; }
        for (const it of queueOf(key)) if (it.note === soon) it.note = queueNote(changed);
        savePrefs(); pushQueue(key);
      });
    }
    if (opts.id) return { error: 'busy' }; // a message already waiting: it stays where it is
    const note = moved && moved.why === 'low' && changed.includes('accountId') ? movedQueueNote(moved) : inPlace && pinfo.switching ? inPlaceNote(changed) : queueNote(changed);
    const mine = jam && jam.direct && !opts.jam; const q = enqueue(key, { prompt: mine ? typed : prompt, ...(jam && !mine ? { jam } : {}), by: opts.from ? 'chat' : 'you', from: opts.from || null, hop: opts.hop || 0, reportBack: !!opts.reportBack, message: opts.message || '', note, tried: opts.tried, moved: opts.moved, fromDraft: opts.fromDraft });
    return q.error ? { error: q.error } : { queued: true };
  }
  P.unblock(key);
  if (fresh) browserTabs.delete(key); // a new chat starts without another new chat's last tab
  const entry = { live, handle: null, key, settings, acct, p, cwd: chat.cwd, from: opts.from || null, reportBack: !!opts.reportBack, hop: opts.hop || 0, message: opts.message || '', reply: '', waiters: [], done: false, tried: opts.tried || [], fromDraft: !!opts.fromDraft,
    ...(part ? (part.role === 'lead' ? { project: part } : { task: { pid: part.pid, tid: part.tid } }) : {}),
    ...(jam ? { jam, asked: prompt } : {}), ...(news ? { news: acct.engine } : {}), unattended, schedule: opts.schedule || null, contAgain: !!opts.contAgain, contN: opts.contN || 0, contText: opts.contText || '', contRan: !!opts.contRan };
  if (mx) { // the turn is logged now (so its replies know who wrote them) and completed when the run ends
    entry.mixed = { id: mx.id, engine: acct.engine, sid: chat.sessionId };
    entry.turn = { at: live.startedAt, engine: acct.engine, accountId: acct.id, account: label(acct), model: p.model || (acct.engine === 'codex' ? engine.codexDefaultModel(root(), acct) : ''), sid: chat.sessionId, user: prompt.slice(0, 6000), reply: '', steps: [], stepCount: 0, pending: true };
    mixed.addTurn(mx, entry.turn);
  }
  const giveToken = () => {
    if (acct.engine === 'claude' && bridge.port) { // this run may use the chat tools: its own key to the app's bridge
      entry.token = crypto.randomBytes(18).toString('hex');
      entry.mcpFile = path.join(root(), 'runs', 'mcp-' + entry.token.slice(0, 12) + '.json');
      chat.bridge = { port: bridge.port, token: entry.token, file: entry.mcpFile, browsers: bset.tools, project: part ? part.role : '' };
      runTokens.set(entry.token, entry);
    } else if (acct.engine === 'codex' && bset.tools && bridge.port) { // a GPT run gets the browser tools only (its key opens nothing else)
      entry.token = crypto.randomBytes(18).toString('hex');
      entry.toolset = 'browsers';
      chat.bridge = { port: bridge.port, token: entry.token };
      runTokens.set(entry.token, entry);
    }
  };
  if (decision === 'reuse') { // same process, same key to the app's bridge and the same MCP file: its helpers may still call the tools
    entry.token = pinfo.token; entry.mcpFile = pinfo.mcpFile; entry.helpers = pinfo.entry.helpers; entry.proc = pinfo;
    if (entry.token) runTokens.set(entry.token, entry);
  } else giveToken();
  if (cph) { // a copy of the folder, saved beside the start (Dec 18, 2026); with where the chat's Claude history stood just before this message
    const cf = s && s.engine === 'claude' ? s.file : mx ? (((sessions.find((x) => x.key === key) || {}).parts || []).find((x) => x.engine === 'claude') || {}).file : null;
    cph.beforeSend({ key, entry, cwd: chat.cwd, prompt, claudeFile: cf || null, turnAt: entry.turn ? entry.turn.at : 0 });
  }
  if (jam && acct.engine === 'claude') chat.jam = true; // the two tools it speaks and reads with need no card
  if (jam && acct.engine === 'codex') chat.addDirs = [jamHub.folderOf(jam.jid)]; // GPT speaks by putting a file there, also in Edit mode
  runs.set(key, entry); if (part) projHub.onRunStart(entry); if (jam) jamHub.onRunStart(entry); pushLive(key); pushSessions();
  if (key === 'new' && prefs.draft.projectId) { delete prefs.draft.projectId; savePrefs(); }
  if (decision === 'reuse') {
    const was = pinfo.entry; entry.handle = prev; pinfo.entry = entry;
    if (P.tryNext(prev, sendPrompt, (ev) => onRunEvent(entry, ev))) return { entry };
    // The process closed just now and cannot take it: the message still goes, in a new process of its own.
    pinfo.entry = was; entry.proc = null; entry.handle = null; entry.helpers = undefined;
    runTokens.delete(entry.token); entry.token = null; entry.mcpFile = null;
    decision = 'new'; giveToken();
  }
  if (prev && prev.alive && prev.alive()) { try { prev.stop(); } catch { /* gone */ } }
  try { entry.handle = engine.run(root(), { acct, chat, prompt: sendPrompt }, (ev) => onRunEvent(entry, ev)); }
  catch (e) { finishRun(entry, { error: 'Could not start: ' + (e && e.message || e) }); return { error: String(e && e.message || e) }; }
  if (acct.engine === 'claude') entry.proc = P.add({ key, entry, handle: entry.handle, token: entry.token, mcpFile: entry.mcpFile, settings });
  return { entry };
}
function onRunEvent(entry, ev) {
  if (ev.kind === 'wake') { wakeRun(entry); return; }
  if (ev.kind === 'bg' || ev.kind === 'task' || ev.kind === 'exit') { procEvent(entry, ev); return; }
  if (entry.done && ev.kind !== 'session') return;
  const live = entry.live; const acct = entry.acct; if (entry.news && ['text', 'tool', 'tool-start', 'thinking'].includes(ev.kind)) { cloudHub.told(entry.key, entry.news); entry.news = ''; } // it has read them
  if (ev.kind === 'session') {
    // A side chat's copy that came back under the id of the chat it was copied from: that is the main chat itself.
    // Never kept as the side chat's own (its next messages would write into the main chat), never registered as
    // that chat's process; the run stops and says so.
    const fm = entry.mixed && !entry.mixed.sid ? mixed.get(entry.mixed.id) : null;
    const src = fm && fm.forkOf && fm.forkOf[acct.engine] && fm.forkOf[acct.engine].from;
    if (src && ev.id === src) { entry.forkLost = true; try { if (entry.handle) entry.handle.stop(); } catch { /* gone */ } return; }
    procs.set(acct.engine + ':' + ev.id, entry.handle);
    if (entry.mixed) {
      if (!entry.mixed.sid) { entry.mixed.sid = ev.id; const m = mixed.get(entry.mixed.id); if (m) { mixed.setSession(m, acct.engine, ev.id); if (entry.turn) { entry.turn.sid = ev.id; mixed.save(m); } } setTimeout(refreshSessions, 1200); }
      return;
    }
    if (entry.key === 'new' || entry.key.startsWith('new:')) { entry.sid = ev.id; adoptNewChat(entry, ev.id); }
    return;
  }
  if (ev.kind === 'retired') { if (!prefs.hiddenChats) prefs.hiddenChats = {}; prefs.hiddenChats[ev.engine + ':' + ev.id] = Date.now(); savePrefs(); return; } // a refused attempt's empty thread
  if (ev.kind === 'context') { setContext(entry.key, ev.reset ? null : { tokens: ev.tokens, window: ev.window, model: ev.model, engine: acct.engine }); return; } // the reply's own numbers (Dec 18, 2026)
  if (ev.kind === 'model') { if (entry.turn) { entry.turn.model = ev.model; const m = mixed.get(entry.mixed.id); if (m) mixed.save(m); } return; }
  if (ev.kind === 'usage') { mergeRunUsage(acct.id, ev.usage); return; } // the limits this run reports, folded in live
  if (ev.kind === 'ask') { // Claude Code asks you something (a question, a permission, a plan): show it, ping you if you are elsewhere
    askSlot(entry).claude({ id: ev.id, tool: ev.tool, input: ev.input, detail: ev.detail, kind: ev.tool === 'AskUserQuestion' ? 'question' : ev.tool === 'ExitPlanMode' ? 'plan' : 'permission' });
    if (!entry.task && !(entry.jam && !entry.jam.direct)) askNotify(entry.key, live); if (!entry.task && !entry.project) sched.watchAsk(entry, ev.id, ev.tool === 'AskUserQuestion' ? 'a question' : ev.tool); return; // unattended: denied after a while (Dec 18, 2026)
  }
  if (ev.kind === 'ask-cancel') { askSlot(entry).claudeDone(ev.id); sched.clearAsk(entry, ev.id); return; }
  if (ev.kind === 'done') {
    // A limit in the very first moment (Dec 24, 2026): only a chat with a name can move to another account, and a chat that another chat started gets
    // its name when its file is there, half a second later. Its end waits for that; if no name comes, it ends as it is.
    if (entry.naming && ev.error && engine.looksLikeLimit(ev.error)) { entry.waiters.push(() => finishRun(entry, entry.halted ? { ...ev, error: 'Stopped.' } : ev)); return; }
    finishRun(entry, ev); return;
  }
  if (ev.kind === 'rest') { live.phase = ev.until ? 'resting' : 'thinking'; live.until = ev.until || 0; if (ev.until) { live.text = ''; live.thinking = ''; } pushLive(entry.key); return; } // GPT asleep inside its turn, until then or until written to (Dec 31, 2026)
  if (ev.kind === 'joins') { live.joins = ev.on; pushLive(entry.key); return; } // false: an older Codex, this reply cannot be joined
  if (ev.kind === 'handback') { // never taken (the engine withdrew them, or the turn refused them): they go after this reply
    let back = (ev.untaken || []).filter((t) => typeof t === 'string' && t.trim()); live.said = (live.said || []).filter((m) => m.taken || !back.includes(m.text)); if (entry.jam && back.length) back = jamHub.takeBack(entry, back);
    if (entry.turn) for (const t of back) entry.turn.user = entry.turn.user.replace('\n\n(sent while it worked) ' + t, '');
    if (back.length) requeueUnread(entry.key, back);
    pushLive(entry.key); return;
  }
  if (ev.kind === 'said') { // Claude or GPT took a message sent into this reply: that very message (the engine matched its echo)
    const said = live.said || []; const same = (t) => String(t || '').replace(/\r\n/g, '\n').trim() === String(ev.text || '').trim();
    const m = said.find((x) => !x.taken && same(x.text)) || said.find((x) => !x.taken); if (m) m.taken = true; if (entry.jam) jamHub.onSaid(entry, m ? m.text : ev.text);
    if (!said.some((x) => !x.taken)) live.reading = false; // "Read it now" is done: Claude has them all
    pushLive(entry.key); return;
  }
  if (ev.kind === 'turn-end') { live.phase = 'thinking'; if (entry.jam) { jamHub.onTurn(entry); entry.reply = ''; } pushLive(entry.key); return; } // it answered; a message sent late comes next
  if (ev.kind === 'thinking') { live.phase = 'thinking'; live.thinking = String(ev.text || ''); pushLiveSoon(entry); return; }
  if (ev.kind === 'text') {
    if (ev.partial) { live.text = ev.text; live.phase = 'writing'; pushLiveSoon(entry); return; }
    live.text = ''; live.thinking = ''; live.phase = live.running.length ? 'tool' : 'thinking';
    entry.reply = entry.reply ? entry.reply + '\n\n' + ev.text : String(ev.text || ''); // what it said after its last step: its report
  } else if (ev.kind === 'tool-start') { // writing a step (a long file edit streams for a while before it runs)
    live.text = ''; live.thinking = ''; if (!live.running.length) { live.phase = 'preparing'; live.prep = ev.name || ''; }
  } else if (ev.kind === 'tool') {
    const step = { name: ev.name || 'step', detail: String(ev.detail || '').slice(0, 200), id: ev.id || '', at: Date.now() };
    live.text = ''; live.thinking = '';
    if (ev.sub) { live.sub = step; live.subSteps += 1; } // a helper agent's step, shown under its Agent step
    else {
      live.step = step; live.steps += 1; entry.reply = ''; if (entry.task) projHub.onStep(entry); if (entry.jam) jamHub.onStep(entry, step);
      if (cph) cph.onStep(entry, step); // a risky command saves a copy first, when the setting says so (Dec 18, 2026)
      if (entry.turn) { entry.turn.stepCount += 1; if (entry.turn.steps.length < 40) entry.turn.steps.push((step.name + ' ' + step.detail.slice(0, 80)).trim()); }
      if (!ev.done) { live.running = [...live.running.filter((x) => !step.id || x.id !== step.id), step].slice(-8); live.phase = 'tool'; }
    }
  } else if (ev.kind === 'tool-done') {
    if (ev.sub) { if (live.sub && live.sub.id === ev.id) live.sub = { ...live.sub, done: true }; }
    else { live.running = live.running.filter((x) => x.id !== ev.id); if (!live.running.length) { live.phase = 'thinking'; live.sub = null; } }
  }
  pushLive(entry.key);
}
// A new chat got its id: find its history file, then show it like any other chat.
function adoptNewChat(entry, id) {
  const eng = entry.acct.engine; const temp = entry.key; const want = `${eng}:${id}`; const p = entry.p;
  prefs.chat[want] = { accountId: entry.acct.id, mode: p.mode, model: p.model, effort: p.effort || '', speed: p.speed || '' };
  if (temp === 'new') { prefs.lastAccount[eng] = entry.acct.id; if (eng === 'claude') prefs.draft.speed = ''; }
  if (p.title) { metaOf(want).title = String(p.title).slice(0, 120); pushOrg(); }
  savePrefs();
  let tries = 0; entry.naming = true;
  const find = setInterval(() => {
    tries += 1;
    refreshSessions();
    const found = sessions.find((x) => x.key === want);
    if (!found && tries <= 40) return;
    clearInterval(find); entry.naming = false;
    if (!found) { if (entry.jam) jamHub.named(entry, ''); for (const w of entry.waiters.splice(0)) w(null); return; }
    renamed.set(temp, found.key); if (lastRunEnd.has(temp)) lastRunEnd.set(found.key, lastRunEnd.get(temp)); // its first answer was over before it had its name: what was just written there is ours, not another app's (Dec 31, 2026: its next message waited 40 s)
    if (cph && entry.cpTag) cph.adopt(entry.cpTag, found.key); // the first message's checkpoint belongs to the chat now
    if (runs.get(temp) === entry) runs.delete(temp);
    entry.key = found.key; if (entry.project) projHub.adopt(entry.project.pid, found.key); if (entry.task) projHub.named(entry, found.key); if (entry.jam) jamHub.named(entry, found.key);
    if (!entry.done) runs.set(found.key, entry);
    P.adopt(temp, found.key); send('agent-live', { key: temp, tasks: [] }); // the window forgets what it kept under the temporary key
    const woke = entry.proc && entry.proc.entry; // a turn the process started by itself before the chat had its name
    if (woke && woke !== entry && woke.key === temp) { woke.key = found.key; if (runs.get(temp) === woke) runs.delete(temp); if (!woke.done) runs.set(found.key, woke); }
    send('live', { key: temp, live: null });
    if (view?.key === temp) openChat(found.key);
    if (!entry.done) pushLive(found.key);
    pushSessions();
    for (const w of entry.waiters.splice(0)) w(found.key);
  }, 500);
}
function releaseRun(entry) {
  if (entry.token) { runTokens.delete(entry.token); try { fs.unlinkSync(entry.mcpFile); } catch { /* gone */ } }
  for (const h of entry.helpers || []) { try { h.stop(); } catch { /* gone */ } } // its helpers stop with it
}
// A turn Claude starts by itself (a helper finished and reported): a run of its own for the chat, on the same
// process, so its reply, notification, unread mark and queue drain all work as for any run.
function wakeRun(old) {
  const info = old.proc; const h = old.handle;
  const key = renamed.get(old.key) || old.key;
  if (!info || !h || !h.rebind || info.handle !== h || runs.has(key)) return;
  const o = old.live;
  const live = { user: '', text: '', thinking: '', phase: 'thinking', prep: '', account: o.account, engine: o.engine, error: null, suggest: null, startedAt: Date.now(), step: null, running: [], sub: null, steps: 0, subSteps: 0, said: (o.said || []).filter((x) => !x.taken), /* a message still waiting carries over */ from: null };
  const entry = { live, handle: h, key, acct: old.acct, p: old.p, cwd: old.cwd, from: null, reportBack: false, hop: 0, message: '', reply: '', waiters: [], done: false, proc: info, helpers: old.helpers, token: old.token, mcpFile: old.mcpFile, woke: true, ...(old.task ? { task: old.task } : {}), ...(old.project ? { project: old.project } : {}), ...(old.jam ? { jam: old.jam } : {}) };
  if (old.mixed) {
    const mx = mixed.get(old.mixed.id);
    if (mx) {
      entry.mixed = { ...old.mixed };
      entry.turn = { at: live.startedAt, engine: old.acct.engine, accountId: old.acct.id, account: o.account, model: old.turn ? old.turn.model : '', sid: old.mixed.sid, user: '(helpers finished)', reply: '', steps: [], stepCount: 0, pending: true };
      mixed.addTurn(mx, entry.turn);
    }
  }
  if (entry.token) runTokens.set(entry.token, entry);
  info.entry = entry;
  h.rebind((ev) => onRunEvent(entry, ev));
  runs.set(entry.key, entry); if (entry.task || entry.project) projHub.onRunStart(entry); if (entry.jam) jamHub.onRunStart(entry); pushLive(entry.key); pushSessions();
}
// What the process says about its background work, and its end.
function procEvent(entry, ev) {
  const info = entry.proc; if (!info) return;
  if (ev.kind === 'bg') {
    P.setBg(info, ev.tasks);
    pushSessions(); pushAgentLive(info);
    if (!info.bg.length) restartIfIdle(); // the last helper ended: an update waiting for quiet can go now
  } else if (ev.kind === 'task') {
    P.setTask(info, ev); pushAgentLiveSoon(info);
  } else if (ev.kind === 'exit') {
    P.exit(info); pushAgentLive(info);
    if (info.entry) releaseRun(info.entry);
    if (info.token) { runTokens.delete(info.token); try { fs.unlinkSync(info.mcpFile); } catch { /* gone */ } }
    pushSessions(); restartIfIdle();
    setTimeout(pumpQueue, 300);
  }
}
function restartIfIdle() { if (restartWhenIdle && !runsHere().length && !P.busy()) setTimeout(() => { if (!runsHere().length && !P.busy()) restartApp(); }, 3000); } // the update you asked for
// What each background helper is doing, for the window's agents strip (at most once a second per chat).
const agentLiveTimers = new Map();
function agentLiveOf(info) { return P.liveOf(info.key).map((t) => ({ id: t.id, toolUseId: t.toolUseId || '', type: t.type || '', description: t.description || '', lastTool: t.lastTool || '', toolUses: t.toolUses || 0, tokens: t.tokens || 0, ms: t.ms || 0, status: t.status || '' })); }
function pushAgentLive(info) { clearTimeout(agentLiveTimers.get(info)); agentLiveTimers.delete(info); send('agent-live', { key: info.key, tasks: agentLiveOf(info) }); }
function pushAgentLiveSoon(info) { if (agentLiveTimers.has(info)) return; agentLiveTimers.set(info, setTimeout(() => pushAgentLive(info), 1000)); }
// Messages sent into a reply that Claude never read (Dec 3, 2026): back to the front of the chat's queue, in their order,
// to go next, as when they waited there. Saved at once: quitting stops every reply right before the app goes away.
function requeueUnread(key, texts) {
  const to = renamed.get(key) || key;
  if (!prefs.queue) prefs.queue = {};
  (prefs.queue[to] = prefs.queue[to] || []).unshift(...texts.map((t) => ({ id: newId(), at: Date.now(), by: 'you', prompt: t, from: null, hop: 0, reportBack: false, message: '' })));
  savePrefsNow(); pushQueue(to);
}
const newsOf = (entry) => String(entry.reply).replace(/[*_`#|]+|\]\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160) || 'There is news in this project.'; // what a project's lead tells you after its workers (Dec 24, 2026)
function finishRun(entry, ev) {
  if (entry.done) return;
  entry.done = true; if (reviewHub) reviewHub.onRunEnd(entry.key);
  if (entry.forkLost) ev = { ...ev, error: 'Claude did not make a copy of the chat, so this side chat stopped. Delete it from its menu and open a new one.' };
  // Messages sent into this reply that Claude never read (it was stopped, it failed, its process ended): the engine had
  // Claude Code drop its copy; they go back to the front of the queue and are sent next (Dec 3, 2026).
  let untaken = Array.isArray(ev.untaken) ? ev.untaken.filter((t) => typeof t === 'string' && t.trim()) : []; if (entry.jam && untaken.length) untaken = jamHub.takeBack(entry, untaken);
  if (entry.turn) {
    for (const t of untaken) entry.turn.user = entry.turn.user.replace('\n\n(sent while it worked) ' + t, ''); // each goes as a turn of its own
    Object.assign(entry.turn, { reply: String(entry.reply || '').slice(0, 8000), error: ev.error === 'Stopped.' ? 'stopped by the user' : ev.error ? String(ev.error).slice(0, 500) : '', pending: false, ended: Date.now() });
    const m = mixed.get(entry.mixed.id); if (m) mixed.save(m);
  }
  const live = entry.live; const acct = entry.acct; const key = entry.key;
  sched.clearAsk(entry); // the timers of questions nobody answered (Dec 18, 2026)
  let limitHit = false; // stopped by a usage limit and not moved on (Telegram and push say so, Dec 18, 2026)
  if (entry.asks) entry.asks.cancelAll('deny'); // what still waits for an answer is a no
  if (entry.slot) entry.slot.clearAll();
  live.ask = null;
  if (runs.get(key) === entry) runs.delete(key);
  if (untaken.length) requeueUnread(key, untaken);
  // The process stays alive between turns while it may still have helpers (or takes a follow-up): its bridge key,
  // MCP file and helpers stay until it exits (procEvent). Otherwise they end with the run, as before.
  if (entry.proc && entry.handle && entry.handle.canTake && entry.handle.canTake()) entry.keepToken = true;
  else releaseRun(entry);
  lastRunEnd.set(key, Date.now());
  mem.onRunDone(entry, ev); // the quiet "Make a skill from this chat?" offer (off unless switched on; Dec 18, 2026)
  restartIfIdle();
  if (acct.engine === 'codex') refreshCodex(true); // after a GPT reply: the limits as Codex now has them
  if (acct.engine === 'antigravity') setTimeout(() => refreshGemini(true), 1500); // what that reply cost
  if (ev.error && ev.error !== 'Stopped.') {
    live.error = ev.error; live.errorDetail = ev.detail && ev.detail !== ev.error ? String(ev.detail).slice(0, 2000) : '';
    if (engine.looksLikeLimit(ev.error)) {
      // auto-switch (Dec 6, 2026): on a used-up plan the chat moves by itself and goes on there (moveAfterLimit). A passing
      // rate limit (a 429) moves nothing, and neither does anything when you picked another account while this reply ran.
      const mine = chatAccountOf(key); const pickedOther = !!(mine && mine !== acct.id);
      const after = !pickedOther && !entry.cloud && autoswitch.planLimit(ev.error) ? moveAfterLimit(entry) : null; // (a chat in the cloud stays: what it changed is in a session of this account)
      if (after && after.resent) { // it carries on in this chat: no error, no "done" mark, nothing reported back yet
        if (!runs.has(key)) send('live', { key, live: null }); // it waits for the old process's agents: its queue row says so
        if (acct.engine === 'claude') setTimeout(() => engine.probeUsage(root(), acct).then((u) => { if (u && u.windows) setUsage(acct.id, u); }), 1500);
        return;
      }
      if (!prefs.limited) prefs.limited = {};
      prefs.limited[key] = sched.limitedRecord(entry, { noRoom: !after && !pickedOther }); savePrefs(); limitHit = true; // "Needs you": stopped by a usage limit; Telegram and push say so (Dec 18, 2026)
      if (after) live.moved = after.moved;
      else if (!pickedOther && !entry.cloud) { // nowhere with room (or switched off): the old button, for an account this message has not tried
        const tried = [...(entry.tried || []), acct.id];
        const next = prefs.accounts.find((a) => a.engine === acct.engine && !tried.includes(a.id) && engine.isSignedIn(root(), a));
        if (next) live.suggest = { accountId: next.id, name: label(next) };
      }
    }
    send('live', { key, live: { ...live, user: null, text: '', thinking: '', running: [], done: true } });
  } else send('live', { key, live: null });
  refreshSessions();
  if (!live.error && prefs.readAloud && !(entry.jam && !entry.jam.direct)) { if (entry.dot || entry.cloud) voice.speak(entry.reply); else readLastReply(key); } // a Dot's answer is the run's own words
  const looking = host.isLooking() && (view?.key === key || sideView?.key === key); // a side chat is read in its panel
  // "done" mark: only for a run started here (by you or by another chat), and only if you were not looking at it
  const quietJam = !!(entry.jam && !entry.jam.direct); // the jam says when something needs you, not each of its turns
  if (!looking && !entry.task && !entry.movedThere && !quietJam) { if (!prefs.unread) prefs.unread = {}; prefs.unread[key] = Date.now(); savePrefs(); pushSessions(); } // (a project's worker: the panel says how it ended, src/projhub.js)
  if (acct.engine === 'claude') setTimeout(() => engine.probeUsage(root(), acct).then((u) => { if (u && u.windows) { setUsage(acct.id, u); usageLog(label(acct) + ' after a reply: ' + u.windows.map((w) => w.label + ' ' + w.used + '%').join('; ')); } }), 1500);
  if (entry.task) projHub.onRunEnd(entry, { ...ev, limit: limitHit }); if (entry.jam) jamHub.onRunEnd(entry, { ...ev, limit: limitHit });
  if (!looking && !entry.task && !entry.movedThere && !quietJam) { // (movedThere: it goes on in Claude's cloud, Dec 29, 2026)
    const title = titleFor(key);
    // Telegram and push (Dec 18, 2026): the same moment as the desktop notice, with the chat's name in the words
    if (limitHit) notifyAway({ kind: 'limit', key, title, detail: `${label(acct) || 'The account'} reached its usage limit.` });
    else notifyAway({ kind: 'done', key, title, ...(live.error ? { failed: true, detail: String(live.error).slice(0, 100) } : entry.dot ? { detail: String(entry.reply).replace(/\s+/g, ' ').trim().slice(0, 140) } : entry.project && entry.from ? { detail: newsOf(entry) } : entry.from ? { detail: `it did what "${entry.from.title}" asked.` } : {}) });
    host.notify({ title, body: live.error ? `${label(acct)}: ${live.error.slice(0, 120)}` : entry.dot ? String(entry.reply).replace(/\s+/g, ' ').trim().slice(0, 140) : entry.project && entry.from ? newsOf(entry) : entry.from ? `${label(acct)} finished what "${entry.from.title}" asked.` : `${label(acct)} finished.`, onClick: () => showChat(entry.key) });
  }
  afterRun(entry, ev);
}

// ---------- browsers (Nov 30, 2026) ----------
// The user's own Chrome, Edge and Brave profiles, plugged in once with the app's extension (src/extension) and
// listed in the Browsers panel. Chats reach them through the bridge below (browser_* tools); the service owns
// the rest (src/browsers/service.js). Started after the window's bridge; it never stops the app.
let browsers = null;
const browserTabs = new Map(); // chat key -> { browserTabs: Map of browser -> the tab that chat used last }
function startBrowsers() {
  try {
    browsers = createBrowsers({
      userData: root(), srcExtDir: path.join(__dirname, '..', 'extension'),
      findProfiles: () => findProfiles({ localAppData: process.env.LOCALAPPDATA, programFiles: process.env.ProgramFiles, programFilesX86: process.env['ProgramFiles(x86)'] }),
      clipboard: host.clipboard,
      // the browser itself, on that profile's extensions page (a browser window is meant to show; no console)
      launch: (exe, args) => require('child_process').spawn(exe, args, { detached: true, stdio: 'ignore' }).unref(),
      onChange: (s) => send('browsers', s),
      onStop: (ck) => runs.get(ck)?.handle?.stop(), // the Stop button on a page: stops that chat's run, as the window's Stop does
      log: usageLog,
    });
    browsers.start().catch((e) => usageLog('browsers: ' + e.message));
  } catch (e) { browsers = null; usageLog('browsers failed: ' + (e && e.stack || e)); }
}
handle('browsers', () => (browsers ? browsers.state() : { rows: [], note: 'The browsers did not start; see errors.log.', codex: false }));
handle('browser-connect', async (_e, id) => { if (!browsers) return { error: 'The browsers did not start.' }; try { return await browsers.connect(String(id)); } catch (e) { return { error: String(e && e.message || e) }; } });
handle('browser-allow', (_e, id, on) => { if (browsers) browsers.allow(String(id), !!on); });
handle('browser-ask-sites', (_e, id, on) => { if (browsers) browsers.setAskSites(String(id), !!on); });
handle('browser-forget-site', (_e, id, site) => { if (browsers) browsers.forgetSite(String(id), String(site)); });
// The app's own asks to the user (a new site): one queue per run, shown in that chat's ask slot (live.ask, kind 'site').
// JavaScript asked before every run until Dec 4, 2026; it now follows the site rule of every other browser tool.
// The slot shows a Claude ask over an app ask and brings the app ask back when the Claude ask is gone (asks.js).
function askSlot(entry) {
  if (!entry.slot) entry.slot = createAskSlot({ render: (a) => { entry.live.ask = a; if (entry.task) projHub.onAsk(entry); if (entry.jam) jamHub.onAsk(entry); pushLive(entry.key); pushSessions(); } });
  return entry.slot;
}
function askInRun(entry, req) {
  if (entry.done) return Promise.resolve('deny');
  if (!entry.asks) {
    entry.asks = createAskQueue({
      show: (a) => {
        askSlot(entry).appShow({ id: a.id, kind: a.kind, tool: 'Site', input: {}, detail: '', site: a.site || '', label: a.label || '', who: a.who || 'Claude' });
        if (!(entry.jam && !entry.jam.direct)) askNotify(entry.key, entry.live); // (the jam says it itself)
      },
      clear: (a) => askSlot(entry).appClear(a),
    });
  }
  return entry.asks.ask(req);
}

// ---------- chats talking to each other ----------
// What the Claude app gives its sessions (SendMessage, start_session, a report when a session it
// started finishes), done here for every chat in this window (Nov 24, 2026). A Claude run reaches it through
// its MCP tools (src/mcp/tm-tools.cjs) and this local bridge: 127.0.0.1 only, and each run has its own
// key, which stops working the moment the run ends.
const bridge = { port: 0 };
const runTokens = new Map(); // a run's key -> its entry
const MAX_HOPS = 6;          // chats messaging each other in a row before it is treated as a loop
const relays = [];           // when chat-to-chat messages went out (at most 40 in 10 minutes)
const ENGINE_LABEL = { claude: 'Claude', codex: 'Codex', antigravity: 'Gemini', mixed: 'Claude and GPT (mixed)', dot: 'Dot (ChatGPT)' };
function startBridge() {
  try { // keys of runs from before a restart are dead: remove their files
    const d = path.join(root(), 'runs');
    for (const f of fs.readdirSync(d)) if (/^mcp-[0-9a-f]{12}\.json$/.test(f)) { try { fs.unlinkSync(path.join(d, f)); } catch { /* in use */ } }
  } catch { /* none yet */ }
  const srv = http.createServer((req, res) => {
    const reply = (code, obj) => { if (res.headersSent) return; res.writeHead(code, { 'Content-Type': 'application/json', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
    // Only the run's own MCP helper (plain Node, no Origin) calls this, on 127.0.0.1. A web page in your browser can reach 127.0.0.1 too,
    // and a page on a rebinding name arrives with another Host: both are refused whatever key they hold (Dec 18, 2026 audit).
    if (!localCallOk(req)) { reply(403, { error: 'not allowed' }); return; }
    if (req.method !== 'POST' || req.url !== '/tool') { reply(404, { error: 'not found' }); return; }
    let body = '';
    req.on('data', (d) => { body += d; if (body.length > 512 * 1024) { reply(413, { error: 'too big' }); req.destroy(); } });
    req.on('end', async () => {
      let m; try { m = JSON.parse(body); } catch { reply(400, { error: 'bad request' }); return; }
      const entry = runTokens.get(String(m.token || ''));
      if (!entry || (entry.done && !entry.keepToken)) { reply(403, { error: 'This run is no longer running in Tasmeer Multi.' }); return; }
      try { reply(200, await bridgeTool(entry, String(m.tool || ''), m.args || {})); }
      catch (e) { reply(200, { error: String(e && e.message || e) }); }
    });
  });
  srv.on('error', (e) => usageLog('chat bridge failed: ' + e.message));
  srv.listen(0, '127.0.0.1', () => { bridge.port = srv.address().port; });
}
async function bridgeTool(entry, tool, args) {
  if (tool.startsWith('browser_')) { // the user's own browsers; the tab each chat used last is kept per chat
    if (!browsers) return { error: 'The browsers are not ready yet; try again in a moment.' };
    const ck = renamed.get(entry.key) || entry.key;
    if (!browserTabs.has(ck)) browserTabs.set(ck, {});
    const who = entry.acct && entry.acct.engine === 'codex' ? { name: 'GPT', color: '#a8a4f8' } : { name: 'Claude', color: '#d97757' }; // the pointer's tag
    return browsers.tool(browserTabs.get(ck), tool, args, who, { ask: (req) => askInRun(entry, req), chatKey: ck });
  }
  if (entry.toolset === 'browsers') return { error: 'Only the browser tools are open to this run.' };
  if (tool === 'list_chats') return { text: listChatsText(entry, args) };
  if (tool === 'read_chat') return { text: await readChatText(args) };
  if (tool === 'search_chats') return { text: await searchChatsText(args) };
  if (tool === 'send_message') return sendMessageTool(entry, args);
  if (tool === 'start_chat') return startChatTool(entry, args);
  if (tool.startsWith('project_')) return projHub.leadTool(entry, tool, args); // a lead chat's tools, and a worker's report (Dec 24, 2026)
  if (tool === 'task_report') return projHub.workerTool(entry, args);
  if (tool === 'run_agent') return runAgentTool(entry, args);
  if (tool === 'schedule_message') return sched.toolText(entry, args); // Dec 18, 2026
  if (tool === 'remember') return mem.toolText(entry, args); // a note that waits for the user's Keep (Dec 18, 2026)
  return { error: 'Unknown tool: ' + tool };
}
const titleFor = (key) => { const real = renamed.get(key) || key; const s = sessions.find((x) => x.key === real); return (prefs.meta[real] && prefs.meta[real].title) || (s && s.title) || (real.startsWith('new') ? 'a new chat' : real); };
const headTitle = (t) => String(t || '').replace(/["\]\n\r]/g, "'").replace(/\s+/g, ' ').trim().slice(0, 120); // safe inside the header line
const clipText = (t, n) => { t = String(t || '').trim(); return t.length > n ? t.slice(0, n) + '\n[... cut, ' + (t.length - n) + ' more characters]' : t; };
const usDate = (ms) => (ms ? new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'unknown');
const lastRunEnd = new Map(); // chat key -> when a run of ours there ended (its own last writes are not "someone else")
function busyElsewhere(s) { // written to lately by something other than this app (the Claude app, a terminal, Antigravity)
  if (!s || runs.has(s.key) || s.engine === 'mixed' || s.engine === 'dot' || s.engine === 'jam') return false;
  if (s.engine === 'antigravity') return !!s.agyRunning;
  let mt = s.mtime || s.updated; try { mt = fs.statSync(s.file).mtimeMs; } catch { /* gone */ }
  const ours = lastRunEnd.get(s.key); if (ours && mt <= ours + 5000) return false;
  return Date.now() - mt < 40000 && Date.now() - history.lastTalk(s.engine, s.file, mt) < 40000;
}
function chatState(s) {
  const r = runs.get(s.key);
  if (r) return r.live && r.live.ask ? 'waiting for the user to answer it' : r.cloud ? "working (in Claude's cloud)" : 'working (in Tasmeer Multi)';
  if (cloudHub.away(s.key)) return "idle (in Claude's cloud)";
  if (busyElsewhere(s)) return 'working (in another app)';
  return 'idle';
}
function resolveChat(ref) {
  const r = String(ref || '').trim();
  if (!r) return { error: 'Say which chat: its key (like claude:1b2c...) or its title. list_chats shows both.' };
  const real = renamed.get(r) || r;
  const byKey = sessions.find((x) => x.key === real) || sessions.find((x) => x.id === real);
  if (byKey) return { s: byKey };
  const low = r.toLowerCase().replace(/^"|"$/g, '');
  const exact = sessions.filter((x) => titleFor(x.key).toLowerCase() === low);
  const some = exact.length ? exact : sessions.filter((x) => titleFor(x.key).toLowerCase().includes(low));
  if (some.length === 1) return { s: some[0] };
  if (!some.length) return { error: `No chat matches "${r}". Use list_chats to see the chats and their keys.` };
  return { error: `${some.length} chats match "${r}": ${some.slice(0, 6).map((x) => `${x.key} "${titleFor(x.key)}"`).join('; ')}. Pass the key of the one you mean.` };
}
function listChatsText(entry, args) {
  const q = String(args.query || '').toLowerCase().trim();
  const limit = Math.max(1, Math.min(100, Number(args.limit) || 25));
  let list = sessions.filter((s) => !s.archivedFile && !s.archived && !(prefs.meta[s.key] && prefs.meta[s.key].archived));
  if (q) list = list.filter((s) => (titleFor(s.key) + ' ' + s.cwd + ' ' + s.key).toLowerCase().includes(q));
  const me = renamed.get(entry.key) || entry.key;
  const lines = list.slice(0, limit).map((s) => `- "${titleFor(s.key)}" | key ${s.key} | ${ENGINE_LABEL[s.engine] || s.engine} | ${chatState(s)}${queueOf(s.key).length ? ` (${queueOf(s.key).length} waiting)` : ''} | last message ${usDate(s.updated)} | folder ${s.cwd || 'unknown'}${s.key === me ? ' | THIS CHAT' : ''}`);
  return `${list.length} chat${list.length === 1 ? '' : 's'}${q ? ` matching "${q}"` : ''} in Tasmeer Multi, newest first${list.length > limit ? ` (first ${limit})` : ''}:\n` + (lines.join('\n') || '(none)');
}
async function readChatText(args) {
  const r = resolveChat(args.chat); if (r.error) throw new Error(r.error);
  if (r.s.engine === 'jam') return clipText(jamHub.pageText(r.s.key), 60000);
  const s = await withFiles(r.s); const n = Math.max(1, Math.min(60, Number(args.last) || 12));
  const part = s.engine === 'claude' || s.engine === 'codex' ? history.readBefore(s.engine, s.file) : null;
  const items = s.engine === 'dot' ? await dotItems(s, 3) : s.engine === 'mixed' ? withCloud(s.key, readMixed(s).items) : part ? withCloud(s.key, part.items, part.start) : (await agy.items(s.file)).items;
  const blocks = []; let steps = [];
  const flush = () => { if (steps.length) { blocks.push({ text: `[${steps.length} step${steps.length === 1 ? '' : 's'}: ${[...new Set(steps)].slice(0, 8).join(', ')}]` }); steps = []; } };
  for (const it of items) {
    if (it.role === 'tool') { steps.push(it.name); continue; }
    if (it.role === 'user') { flush(); blocks.push({ msg: true, text: `USER (${usDate(Date.parse(it.ts || '') || 0)}): ${clipText(it.text, 4000)}` }); }
    else if (it.role === 'assistant') { flush(); blocks.push({ msg: true, text: `${(ENGINE_LABEL[s.engine] || 'AI').toUpperCase()}: ${clipText(it.text, 4000)}` }); }
    else if (it.role === 'files') { flush(); blocks.push({ text: `[showed files: ${it.files.join(', ')}]` }); }
    else if (it.role === 'note') { flush(); blocks.push({ text: `[${it.text}]` }); }
  }
  flush();
  let count = 0; let from = blocks.length;
  while (from > 0 && count < n) { from -= 1; if (blocks[from].msg) count += 1; }
  const out = clipText(blocks.slice(from).map((b) => b.text).join('\n\n'), 24000);
  return `Chat "${titleFor(s.key)}" (key ${s.key}), ${ENGINE_LABEL[s.engine] || s.engine}, folder ${s.cwd || 'unknown'}, ${chatState(s)}. Its last ${count} messages, oldest first:\n\n${out || '(no messages)'}`;
}
function relayCheck(entry) {
  if ((entry.p && entry.p.mode) === 'ask') return 'This chat is in "Ask only" mode, so it may not set other chats to work. Tell the user what you wanted to send instead.';
  if (entry.hop >= MAX_HOPS) return `Stopped: ${MAX_HOPS} chats in a row have messaged each other, which looks like a loop. Tell the user what you wanted to send instead.`;
  while (relays.length && Date.now() - relays[0] > 10 * 60000) relays.shift();
  if (relays.length >= 40) return 'Too many chat-to-chat messages in the last 10 minutes. Wait, or tell the user what you wanted to send.';
  return '';
}
function sendMessageTool(entry, args) {
  const msg = String(args.message || '').trim(); if (!msg) return { error: 'The message is empty.' };
  if (isJam(String(args.to || '').trim())) return entry.jam && String(args.to).trim() === 'jam:' + entry.jam.jid ? jamHub.said(entry, msg) : { error: 'Only the chats that sit in that jam write on its page.' };
  const r = resolveChat(args.to); if (r.error) return { error: r.error };
  const s = r.s; const me = renamed.get(entry.key) || entry.key;
  if (s.key === me) return { error: 'That is this chat itself.' };
  const why = relayCheck(entry); if (why) return { error: why };
  const reportBack = !!args.report_back; const fromTitle = titleFor(me); const t = titleFor(s.key);
  const head = `[Tasmeer Multi: message from the chat "${headTitle(fromTitle)}" (${me}). ${reportBack ? 'Your final reply goes back to it automatically when you finish.' : `To answer it, use send_message to "${me}".`}]`;
  const item = { prompt: head + '\n\n' + msg, by: 'chat', from: { key: me, title: fromTitle }, hop: entry.hop + 1, reportBack, message: msg.slice(0, 300) };
  relays.push(Date.now());
  if (!runs.has(s.key) && !queueOf(s.key).length && !busyElsewhere(s)) {
    const st = startRun(s.key, item.prompt, item);
    if (st.error) return { error: `Could not start it in "${t}": ${st.error}` };
    if (st.queued) return { text: `Queued. "${t}" (${s.key}) still has background helpers working with other settings; it gets your message when they are done.${reportBack ? ' Its final reply comes back to this chat when it finishes.' : ''}` };
    return { text: `Sent. "${t}" (${s.key}) is working on it now in Tasmeer Multi.${reportBack ? ' Its final reply comes back to this chat as a new message after it finishes (after this turn ends).' : ''}` };
  }
  const q = enqueue(s.key, item); if (q.error) return { error: q.error };
  return { text: `Queued. "${t}" (${s.key}) is ${chatState(s)}; it gets your message as soon as it is free (${q.queued} waiting).${reportBack ? ' Its final reply comes back to this chat when it finishes.' : ''}` };
}
function findAccount(ref) {
  const r = String(ref || '').trim().toLowerCase(); if (!r) return null;
  const byEngine = { claude: 'claude', codex: 'codex', gemini: 'antigravity', antigravity: 'antigravity' }[r];
  if (byEngine) return getAcct(prefs.lastAccount[byEngine]) || prefs.accounts.find((a) => a.engine === byEngine) || null;
  return prefs.accounts.find((a) => a.id.toLowerCase() === r || label(a).toLowerCase() === r || String(a.name || '').toLowerCase() === r) || null;
}
async function startChatTool(entry, args) {
  const prompt = String(args.prompt || '').trim(); if (!prompt) return { error: 'Say what the new chat should do (prompt).' };
  const why = relayCheck(entry); if (why) return { error: why };
  let acct = entry.acct;
  if (args.account) { acct = findAccount(args.account); if (!acct) return { error: `No account "${args.account}". The accounts are: ${prefs.accounts.map((a) => `${label(a)} (${ENGINE_LABEL[a.engine] || a.engine})`).join(', ')}; or say claude, codex or gemini.` }; }
  if (!engine.isSignedIn(root(), acct)) return { error: `${label(acct)} is not signed in.` };
  const cwd = String(args.folder || entry.cwd || os.homedir());
  if (!fs.existsSync(cwd)) return { error: 'That folder does not exist: ' + cwd };
  const same = acct.engine === entry.acct.engine;
  const me = renamed.get(entry.key) || entry.key; const fromTitle = titleFor(me);
  const reportBack = args.report_back !== false;
  const newChat = { accountId: acct.id, cwd, mode: (entry.p && entry.p.mode) || 'edit', model: same ? (entry.p && entry.p.model) || '' : '', effort: same ? (entry.p && entry.p.effort) || '' : '', speed: same ? (entry.p && entry.p.speed) || '' : '', title: String(args.title || '').trim() };
  const head = `[Tasmeer Multi: message from the chat "${headTitle(fromTitle)}" (${me}), which started this chat for this task.${reportBack ? ' Your final reply goes back to it automatically when you finish.' : ''}]`;
  relays.push(Date.now());
  const st = startRun('new:' + newId(), head + '\n\n' + prompt, { newChat, from: { key: me, title: fromTitle }, hop: entry.hop + 1, reportBack, message: prompt.slice(0, 300), stay: !!args.account }); // a named account is kept
  if (st.error) return { error: st.error };
  const key = await new Promise((res) => { st.entry.waiters.push(res); setTimeout(() => res(null), 25000); });
  const name = newChat.title || 'a new chat';
  return { text: `Started ${key ? `"${name}" (${key})` : name} in ${cwd}, answered by ${label(st.entry ? st.entry.acct : acct)}. It is working now${reportBack ? '; its final reply comes back to this chat as a new message after it finishes (after this turn ends)' : ''}.` };
}
// ---------- helpers: another engine as a sub-agent (run_agent) ----------
// Claude orchestrates, and hands a self-contained task to GPT (Codex) or to Claude on another account; the
// helper works in the same folder, never with more than this chat may do, and its answer comes back as
// the tool's result. Its steps show live under the run's own line ("↳ GPT ...: Shell npm test"). A
// helper gets no chat tools itself (no key to the bridge), so helpers cannot spawn helpers. At most three
// run at once (each is a whole CLI process; this PC is short of memory). Its chat is not saved: one task.
const helpers = new Set();
const fmtSecs = (ms) => { const sec = Math.round(ms / 1000); return sec < 60 ? sec + 's' : Math.floor(sec / 60) + 'm ' + String(sec % 60).padStart(2, '0') + 's'; };
// One helper task, checked before anything starts: { task, eng, acct, mode, chat, name } or { error }.
function planHelper(entry, args) {
  const task = String(args.task || args.prompt || args.message || '').trim(); // a model sometimes names it prompt
  if (!task) return { error: 'Say what the helper should do (task): the whole task, standing on its own.' };
  // GPT unless Claude is asked for by name; a named account brings its own engine ("codex" starts with c too)
  const named = args.account ? findAccount(args.account) : null; const want = String(args.engine || '').toLowerCase();
  const eng = /claude|anthropic/.test(want) ? 'claude' : /codex|gpt|openai/.test(want) ? 'codex' : named ? named.engine : 'codex';
  if (eng !== 'codex' && eng !== 'claude') return { error: 'A helper can be GPT (Codex) or Claude.' };
  let acct = args.account ? named : getAcct(prefs.lastAccount[eng]) || prefs.accounts.find((a) => a.engine === eng);
  if (!acct || acct.engine !== eng) return { error: `No ${eng === 'codex' ? 'Codex (GPT)' : 'Claude'} account${args.account ? ' "' + args.account + '"' : ''}. The accounts are: ${prefs.accounts.map((a) => label(a) + ' (' + (ENGINE_LABEL[a.engine] || a.engine) + ')').join(', ')}.` };
  if (!args.account) { const mv = moveBeforeRun(acct); if (mv) acct = mv.to; } // none named: near a limit, the one of its kind with room (Dec 6, 2026)
  if (!engine.isSignedIn(root(), acct)) return { error: `${label(acct)} is not signed in.` };
  const parentMode = (entry.p && entry.p.mode) || 'edit';
  const mode = args.read_only || parentMode === 'ask' ? 'ask' : parentMode; // never more than this chat may do
  const chat = { cwd: entry.cwd, mode, model: byok.cleanModel(args.model), sessionId: null, chrome: false, effort: '', ephemeral: true };
  return { task, eng, acct, mode, chat, name: eng === 'codex' ? 'GPT' : 'Claude' };
}
// Runs one planned helper; resolves { text } or { error }, never rejects. tag = { i, n } when it is one of several;
// slot = its line in the live run (entry.live.helpers), kept current as it works.
function runHelper(entry, p, tag, slot) {
  const t0 = Date.now(); const steps = []; let reply = ''; let model = p.chat.model;
  const who = p.name + (tag ? ` ${tag.i + 1}/${tag.n}` : ''); // "GPT 2/3" on the live line while several work
  return new Promise((resolve) => {
    let h = null;
    const done = (out) => {
      helpers.delete(h); if (entry.helpers) entry.helpers.delete(h);
      if (slot) { slot.done = true; slot.error = !!out.error; slot.steps = steps.length; slot.step = ''; slot.detail = ''; }
      if (!entry.done) pushLiveSoon(entry);
      resolve(out);
    };
    try {
      h = engine.run(root(), { acct: p.acct, chat: p.chat, prompt: p.task }, (ev) => {
        if (ev.kind === 'model') model = ev.model;
        else if (ev.kind === 'tool' && !ev.sub) {
          steps.push((ev.name + ' ' + String(ev.detail || '').slice(0, 80)).trim()); reply = '';
          if (slot) { slot.step = ev.name; slot.detail = String(ev.detail || '').slice(0, 160); slot.steps = steps.length; }
          if (!entry.done) pushLiveSoon(entry);
        } else if (ev.kind === 'text' && !ev.partial) reply = reply ? reply + '\n\n' + ev.text : String(ev.text || '');
        else if (ev.kind === 'done') {
          const head = `[Tasmeer Multi helper${tag ? ' ' + (tag.i + 1) + ' of ' + tag.n : ''}: ${p.name}${model ? ' (' + model + ')' : ''} on ${label(p.acct)}, ${steps.length} step${steps.length === 1 ? '' : 's'}, ${fmtSecs(Date.now() - t0)}${p.mode === 'ask' ? ', read-only' : ''}]`;
          const list = steps.length ? '\n\nSteps it ran: ' + steps.slice(0, 30).join('; ') + (steps.length > 30 ? '; ...' : '') : '';
          if (ev.error && !reply) done({ error: `${head} It stopped: ${ev.error}` });
          else done({ text: `${head}\n\n${reply.trim() || '(It wrote no answer.)'}${ev.error ? '\n\n(It stopped early: ' + ev.error + ')' : ''}${list}` });
        }
      });
    } catch (e) { done({ error: `[${who}] Could not start the helper: ` + ((e && e.message) || e) }); return; }
    helpers.add(h); (entry.helpers || (entry.helpers = new Set())).add(h);
  });
}
// run_agent: one task, or up to three in `tasks` that run at the same time (the answer holds every result).
async function runAgentTool(entry, args) {
  const many = Array.isArray(args.tasks) && args.tasks.length > 0;
  if (many && args.tasks.length > 3) return { error: 'At most three helpers at once. Send three now and the rest in a later call.' };
  const shared = { engine: args.engine, account: args.account, model: args.model, read_only: args.read_only }; // defaults for every task
  const list = many ? args.tasks.map((t) => ({ ...shared, ...(typeof t === 'string' ? { task: t } : t || {}) })) : [args];
  const plans = list.map((a) => planHelper(entry, a));
  const bad = plans.findIndex((p) => p.error);
  if (bad >= 0) return { error: (plans.length > 1 ? `Task ${bad + 1}: ` : '') + plans[bad].error + (plans.length > 1 ? ' Nothing was started.' : '') };
  if (helpers.size + plans.length > 3) return { error: helpers.size ? `${helpers.size} helper${helpers.size === 1 ? ' is' : 's are'} already working, and at most three run at once. Wait for one to finish, or send fewer.` : 'At most three helpers at once.' };
  // their lines in the live run, in order, from the start ("GPT 2/3 · its task · the step it is on")
  const slots = plans.map((p, i) => ({ who: p.name + (plans.length > 1 ? ` ${i + 1}/${plans.length}` : ''), task: p.task.replace(/\s+/g, ' ').slice(0, 300), step: '', detail: '', steps: 0, done: false, error: false }));
  if (!entry.done) { entry.live.helpers = slots; pushLive(entry.key); }
  const outs = await Promise.all(plans.map((p, i) => runHelper(entry, p, plans.length > 1 ? { i, n: plans.length } : null, slots[i])));
  if (entry.live.helpers === slots) { entry.live.helpers = null; if (!entry.done) pushLive(entry.key); } // Claude reads their answers now
  if (outs.length === 1) return outs[0];
  const text = outs.map((o) => o.text || o.error).join('\n\n----------\n\n');
  return outs.every((o) => o.error) ? { error: text } : { text };
}

// A message that waits for its chat. prefs.queue keeps them through a restart.
function enqueue(key, item) {
  if (!prefs.queue) prefs.queue = {};
  const q = prefs.queue[key] || (prefs.queue[key] = []);
  if (q.length >= 20) return { error: 'That chat already has 20 messages waiting.' };
  const it = { id: newId(), at: Date.now(), by: item.by || 'chat', prompt: item.prompt, from: item.from || null, hop: item.hop || 0, reportBack: !!item.reportBack, message: item.message || '', note: item.note || '',
    // auto-switch (Dec 6, 2026): the accounts this message already ran out on, the note for the window, the new-chat picker
    ...(Array.isArray(item.tried) && item.tried.length ? { tried: item.tried.slice(0, 20) } : {}), ...(item.moved ? { moved: item.moved } : {}), ...(item.fromDraft ? { fromDraft: true } : {}),
    // a message a schedule sends, and runs that go without you (Dec 18, 2026)
    ...(item.schedule ? { schedule: item.schedule } : {}), ...(item.unattended ? { unattended: true } : {}), ...(item.project ? { project: item.project } : {}), ...(item.jam ? { jam: item.jam } : {}) }; // project: news from its workers, one message for all (Dec 24, 2026)
  q.push(it); savePrefs(); pushQueue(key); pushSessions(); setTimeout(pumpQueue, 50);
  return { queued: q.length, item: it };
}
function pumpQueue() {
  if (!prefs.queue || !sessions.length) return; // the chat list must be in before anything is judged gone
  for (const key of Object.keys(prefs.queue)) {
    const q = prefs.queue[key];
    if (!q || !q.length) { delete prefs.queue[key]; continue; }
    const real = renamed.get(key);
    if (real && real !== key) { prefs.queue[real] = [...queueOf(real), ...q]; delete prefs.queue[key]; savePrefs(); continue; }
    if (key.startsWith('new')) { if (Date.now() - q[0].at > 10 * 60000) { delete prefs.queue[key]; savePrefs(); } continue; } // waits for its chat to get its key
    if (runs.has(key)) continue;
    if (P.isBlocked(key)) continue; // its live process still has helpers and was started with other settings: goes when it exits
    const s = sessions.find((x) => x.key === key);
    if (!s) { // its chat vanished (deleted): tell whoever sent it, then drop it
      if (Date.now() - q[0].at > 5 * 60000) { const it = q.shift(); savePrefs(); undelivered(it, key, 'the chat is gone'); pushQueue(key); }
      continue;
    }
    if (busyElsewhere(s)) continue; // the Claude app or a terminal is writing to it: wait until it is quiet
    const it = q.shift(); if (!q.length) delete prefs.queue[key];
    savePrefs(); pushQueue(key);
    const st = startRun(key, it.prompt, it);
    if (st.error === 'busy') { (prefs.queue[key] = prefs.queue[key] || []).unshift(it); savePrefs(); pushQueue(key); continue; }
    if (st.error) undelivered(it, key, st.error);
  }
}
every(pumpQueue, 3000);
function undelivered(it, key, why) {
  usageLog(`queued message for ${key} not delivered: ${why}`);
  if (!it || it.by !== 'chat' || !it.from || !it.reportBack) return;
  enqueue(it.from.key, { prompt: `[Tasmeer Multi: reply from the chat "${headTitle(titleFor(key))}" (${key}) to your message "${headTitle(it.message.slice(0, 100))}"]\n\nIt could not be delivered: ${why}.`, by: 'chat', from: { key, title: titleFor(key) }, hop: it.hop + 1, reportBack: false });
}
// When a run another chat asked for finishes, its final reply goes back to that chat (the Claude app's
// "a note reaches you when it ends a turn"), then the next message waiting for this chat goes out.
function afterRun(entry, ev) {
  if (entry.from && entry.reportBack && !entry.movedThere) {
    const to = renamed.get(entry.from.key) || entry.from.key; const t = titleFor(entry.key);
    const reply = ev.error === 'Stopped.' ? 'It was stopped before it finished.' : ev.error ? 'It stopped with an error: ' + ev.error : entry.reply.trim() || '(It finished without writing a reply.)';
    const head = `[Tasmeer Multi: reply from the chat "${headTitle(t)}" (${entry.key}) to your message "${headTitle(entry.message.slice(0, 100))}"]`;
    enqueue(to, { prompt: head + '\n\n' + clipText(reply, 6000), by: 'chat', from: { key: entry.key, title: t }, hop: entry.hop + 1, reportBack: false, message: '' });
  }
  setTimeout(pumpQueue, 300);
}
// ---------- the app updating itself ----------
// When a fix lands in the app's own files, the window offers a restart that waits until no chat is
// running, so nobody has to close the app from outside in the middle of a run (Nov 24, 2026).
const SRC_DIR = path.join(__dirname, '..'); // __dirname is src/hub
const SRC_DIRS = [SRC_DIR, __dirname, path.join(SRC_DIR, 'ui'), path.join(SRC_DIR, 'mcp'), path.join(SRC_DIR, 'browsers'), path.join(SRC_DIR, 'extension'), path.join(SRC_DIR, 'net')];
function srcStamp() {
  let m = 0;
  for (const d of SRC_DIRS) { let names = []; try { names = fs.readdirSync(d); } catch { continue; } for (const f of names) if (/\.(js|cjs|css|html|txt)$/.test(f)) { try { m = Math.max(m, fs.statSync(path.join(d, f)).mtimeMs); } catch { /* gone */ } } }
  return m;
}
const bootStamp = srcStamp(); let updateReady = false; let restartWhenIdle = false;
every(() => { if (!updateReady && srcStamp() > bootStamp + 1000) { updateReady = true; send('update', { ready: true }); } }, 20000);
function restartApp() {
  try { if (view && view.key && view.key !== 'new') prefs.reopen = view.key; savePrefsNow(); } catch { /* best effort */ } // come back to the same chat
  try { history.saveCache(path.join(root(), 'index-cache.json')); } catch { /* best effort */ }
  host.restart();
}
handle('restart', (_e, whenIdle) => {
  if ((runsHere().length || P.busy()) && whenIdle !== false) { restartWhenIdle = true; send('update', { ready: true, waiting: true }); return 'waiting'; }
  noteRuns(); jamHub.stop(); for (const r of runsHere()) r.handle?.stop(); // (the jam first: what ends now goes on after the restart, you did not stop it)
  stopAllProcs(); killProcsNow(); jamHub.stop();
  restartApp(); return 'now';
});
// Your answer to what a run asked. The reply sent to Claude Code is built here from the stored request,
// so the window only says what you chose: { decision: 'allow' | 'deny', answers?, message? }.
handle('answer', (_e, key, id, reply = {}) => {
  let k = key; let r = runs.get(key);
  if (!r || !r.live.ask || r.live.ask.id !== id) for (const [kk, rr] of runs) if (rr.live && rr.live.ask && rr.live.ask.id === id) { k = kk; r = rr; }
  if (r && r.live.ask && r.live.ask.id === id && r.live.ask.kind === 'site') { // the app's own ask: { decision, answer? }
    const answer = reply.decision !== 'allow' ? 'deny' : reply.answer === 'always' ? 'always' : 'chat';
    return !!(r.asks && r.asks.settle(id, answer));
  }
  if (!r || !r.live.ask || r.live.ask.id !== id || !r.handle || !r.handle.answer) return false;
  const a = r.live.ask; const why = String(reply.message || '').trim().slice(0, 2000); let response;
  if (reply.decision === 'allow') {
    if (a.kind === 'question') {
      const answers = {}; for (const [q, v] of Object.entries(reply.answers || {})) answers[String(q)] = String(v).slice(0, 2000);
      response = { behavior: 'allow', updatedInput: { ...a.input, answers } };
    } else response = { behavior: 'allow', updatedInput: a.input };
  } else {
    response = { behavior: 'deny', message: reply.auto ? why : a.kind === 'question' ? 'The user skipped this question' + (why ? ': ' + why : '. Go on with your best judgment and say what you assumed.') : a.kind === 'plan' ? 'The user wants to keep planning' + (why ? ': ' + why : '.') : 'The user said no to this' + (why ? ': ' + why : '.') };
  }
  const ok = r.handle.answer(id, response);
  if (ok) askSlot(r).claudeDone(id);
  return !!ok;
});
function askNotify(key, live) {
  if (host.isLooking() && view?.key === key) return;
  const a = live.ask; const q = a.kind === 'site' ? `${a.who} wants to use ${a.site} in ${a.label}` : a.kind === 'question' ? (a.input.questions?.[0]?.question || 'A question for you') : a.kind === 'plan' ? 'A plan is waiting for your OK' : `${a.tool} is waiting for your OK`;
  notifyAway({ kind: 'ask', key, title: prefs.meta[key]?.title || sessions.find((x) => x.key === key)?.title || 'Chat', detail: q }); // Telegram and push (Dec 18, 2026)
  host.notify({ title: sessions.find((x) => x.key === key)?.title || 'Chat', body: `${live.account} asks: ${q}`.slice(0, 220), onClick: () => showChat(key) });
}
// Files a run showed you (send_user_file): open with their app, or show in their folder. Programs and
// scripts never open from here, only show in their folder.
const RISKY = /\.(exe|bat|cmd|com|msi|msix|ps1|psm1|vbs|vbe|js|jse|wsf|wsh|wsc|sct|scr|scf|lnk|reg|hta|cpl|msc|jar|appx|appref-ms|application|url|sh|bash|py|pyw|pyz|rb|pl|ahk|xll)$/i; // opening one of these runs it: it is shown in its folder instead
handle('open-file', (_e, p) => { if (typeof p !== 'string' || !path.isAbsolute(p) || !fs.existsSync(p)) return 'not found'; if (RISKY.test(p)) { host.reveal(p); return 'shown'; } return host.openPath(p); });
handle('reveal-file', (_e, p) => { if (typeof p === 'string' && path.isAbsolute(p) && fs.existsSync(p)) host.reveal(p); });

// ---------- voice ----------
function readLastReply(key) {
  const s = sessions.find((x) => x.key === key); if (!s) return;
  try {
    const items = history.readBefore(s.engine, s.file).items;
    const lastUser = items.map((i) => i.role).lastIndexOf('user');
    const text = items.slice(lastUser + 1).filter((i) => i.role === 'assistant').map((i) => i.text).join('\n\n');
    if (text) voice.speak(text);
  } catch { /* file busy */ }
}

// ---------- accounts ----------
handle('add-account', (_e, { engine: eng, name }) => {
  const a = { id: newId(), engine: eng === 'codex' ? 'codex' : 'claude', name: String(name || '').trim().slice(0, 40) || 'Account' };
  prefs.accounts.push(a); savePrefs();
  host.signIn(a); watchSignIn(a); pushAccounts();
  return a.id;
});
function watchSignIn(a) {
  let n = 0;
  const t = setInterval(() => { n += 1; if (engine.isSignedIn(root(), a) || n > 600 || !getAcct(a.id)) { clearInterval(t); pushAccounts(); } }, 2000);
}
// ---------- key accounts: the person's own API key, any model (Dec 5, 2026; src/byok.js) ----------
// The key arrives once, from the window or the phone, and goes into the account's own folder; nothing sent back to any
// window or phone ever holds it (accounts carry the provider, address and model only).
handle('key-providers', () => byok.providers());
// The service's model list, asked with the key: it also shows the key works. In the change dialog an empty key field
// means the saved key.
handle('key-models', async (_e, input = {}) => {
  // A saved account: its own stored service, whatever the call names (review, Dec 5: a saved key must never be sent to
  // an address a caller picks).
  const had = input.id ? getAcct(input.id) : null;
  const n = had && had.byok ? { ok: { ...had.byok } } : byok.normalize({ ...input, model: 'listing' }); // no model is picked yet
  if (n.error) return { error: n.error };
  const key = String(input.key || '').trim() || (had && had.byok ? byok.readKey(engine.accountDir(root(), had)) : '');
  const bad = byok.checkKey(key, n.ok); if (bad) return { error: bad };
  return fetchModels(byok.modelsRequest(n.ok, key));
});
const LIST_CAP = 8 * 1024 * 1024;
async function fetchModels(req) {
  if (!req) return { error: 'This provider has no model list; type the model name.' };
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 12000);
  try {
    // never followed: a redirect would carry the key (x-api-key is not dropped across hosts) to wherever it points
    const r = await fetch(req.url, { headers: req.headers, signal: ctl.signal, redirect: 'manual' });
    if (r.status >= 300 && r.status < 400) return { error: 'The service sent the request somewhere else (a redirect), so the key was not sent on. Check the address.' };
    if (r.status === 401 || r.status === 403) return { error: `The service refused the key (${r.status}). Check it and paste it again.` };
    if (!r.ok) return { error: `The service answered ${r.status} for its model list. Type the model name yourself.` };
    if (Number(r.headers.get('content-length')) > LIST_CAP) return { error: 'The model list was too big to read. Type the model name yourself.' };
    let text = '';
    if (r.body && r.body.getReader) { // read with a cap, so a service cannot stream without end
      const reader = r.body.getReader(); const parts = []; let size = 0;
      for (;;) {
        const { done, value } = await reader.read(); if (done) break;
        size += value.byteLength; if (size > LIST_CAP) { try { await reader.cancel(); } catch { /* gone */ } return { error: 'The model list was too big to read. Type the model name yourself.' }; }
        parts.push(Buffer.from(value));
      }
      text = Buffer.concat(parts).toString('utf8');
    } else text = await r.text();
    let body; try { body = JSON.parse(text); } catch { return { error: 'The service\'s model list was not readable. Type the model name yourself.' }; }
    const models = byok.parseModels(body).slice(0, 2000);
    return models.length ? { models } : { error: 'The service listed no models. Type the model name yourself.' };
  } catch (e) {
    const c = e && e.cause; const code = c && (c.code || (Array.isArray(c.errors) && c.errors[0] && c.errors[0].code));
    const why = ctl.signal.aborted ? 'no answer in 12 s' : String(code || (e && e.message) || e).slice(0, 80);
    return { error: `Could not reach the service (${why}).` };
  } finally { clearTimeout(t); }
}
const modelList = (list) => (Array.isArray(list) ? byok.parseModels({ data: list.slice(0, 2000).map((id) => ({ id })) }).slice(0, 500) : []);
handle('add-key-account', async (_e, input = {}) => {
  const n = byok.normalize(input); if (n.error) return { error: n.error };
  const key = String(input.key || '').trim();
  const bad = byok.checkKey(key, n.ok); if (bad) return { error: bad };
  const models = modelList(input.models);
  const a = { id: newId(), engine: n.ok.engine, name: n.ok.name, byok: { provider: n.ok.provider, engine: n.ok.engine, baseUrl: n.ok.baseUrl, model: n.ok.model, ...(models.length ? { models } : {}) } };
  try { engine.prepare(root(), a); byok.saveKey(engine.accountDir(root(), a), key); }
  catch (e) { return { error: 'Could not save the key: ' + String(e && e.message || e).slice(0, 120) }; }
  prefs.accounts.push(a); savePrefs(); pushAccounts();
  return { id: a.id };
});
// Change a key account: another model (from its list, or typed), a new key (empty keeps the saved one), its name.
handle('edit-key-account', async (_e, input = {}) => {
  const a = getAcct(input.id); if (!a || !a.byok) return { error: 'That key account is not here any more.' };
  const next = { ...a.byok };
  if (input.model !== undefined && String(input.model).trim()) {
    const n = byok.normalize({ provider: next.provider, engine: next.engine, baseUrl: next.baseUrl, model: input.model });
    if (n.error) return { error: n.error };
    next.model = n.ok.model;
  }
  const models = modelList(input.models); if (models.length) next.models = models;
  const key = String(input.key || '').trim();
  if (key) { const bad = byok.checkKey(key, next); if (bad) return { error: bad }; }
  if (key) { try { byok.saveKey(engine.accountDir(root(), a), key); } catch (e) { return { error: 'Could not save the key: ' + String(e && e.message || e).slice(0, 120) }; } }
  if (input.name !== undefined) a.name = String(input.name).trim().slice(0, 40);
  a.byok = next; savePrefs(); pushAccounts();
  return { ok: true };
});
handle('account-menu', (_e, id) => {
  const a = getAcct(id); if (!a) return;
  if (a.byok) { // a key account: no sign-in; its key or model can change
    host.menu([
      { label: label(a), head: true, enabled: false }, // the account heads its menu
      { type: 'separator' },
      { label: 'Change key or model...', icon: 'key', click: () => send('ask', { kind: 'edit-key', id: a.id, name: a.name || '', byok: { ...a.byok } }) },
      ...(host.caps.files ? [{ label: 'Open its folder', icon: 'folder', click: () => host.openPath(engine.accountDir(root(), a)) }] : []),
      { type: 'separator' },
      { label: 'Remove...', icon: 'trash', danger: true, click: () => removeAccount(a) },
    ]);
    return;
  }
  host.menu([
    { label: label(a), head: true, enabled: false }, // the account heads its menu
    { type: 'separator' },
    { label: a.main ? 'Sign in again' : 'Sign in...', icon: 'key', ...(a.main ? { note: 'Your normal login' } : {}), click: () => { host.signIn(a); watchSignIn(a); } },
    ...(host.caps.files ? [{ label: 'Open its folder', icon: 'folder', enabled: !a.main, click: () => host.openPath(engine.accountDir(root(), a)) }] : []),
    // one setting for every Claude and Codex plan (Dec 6, 2026): a chat moves to another account of its kind near a limit
    ...(mixed.ENGINES.includes(a.engine) ? [{ type: 'separator' }, { label: 'Auto-switch near a limit (set when in the account picker)', type: 'checkbox', checked: autoSwitchOn(),
      click: () => { prefs.autoSwitch = !autoSwitchOn(); savePrefs(); pushOrg(); usageLog('auto-switch ' + (prefs.autoSwitch ? 'on' : 'off')); } },
      { label: 'Resets...', icon: 'refresh', click: () => send('ask', { kind: 'resets', id: a.id }) }] : []), // the limit resets it holds (Dec 8, 2026)
    { type: 'separator' },
    { label: 'Remove...', icon: 'trash', danger: true, enabled: !a.main, click: () => removeAccount(a) },
  ]);
});
// The account switcher's auto-switch panel (Dec 7, 2026; Tasmeer: "a slider asking us when to swithc and whcih whcih account
// to ... tucked isnide theAccount switcher"): on or off for every chat, and one account's rule: its 5-hour and weekly lines
// (kept in the sliders' range) and the account its chats move to (another plan account of its own kind, or any).
handle('auto-switch', (_e, patch) => {
  const p = patch && typeof patch === 'object' ? patch : {};
  if (p.account != null) {
    const a = getAcct(String(p.account));
    if (!a || a.byok || !mixed.ENGINES.includes(a.engine)) return { error: 'Auto-switch is for Claude Code and Codex plan accounts.' };
    const want = { ...((prefs.autoSwitchRules || {})[a.id] || {}), ...(p.rule && typeof p.rule === 'object' ? p.rule : {}) };
    const r = autoswitch.ruleOf({ x: want }, 'x');
    const t = r.to === 'any' ? null : getAcct(r.to);
    if (r.to !== 'any' && (!t || t.id === a.id || t.engine !== a.engine || t.byok)) return { error: 'A chat can only move to another plan account of the same kind.' };
    if (!prefs.autoSwitchRules) prefs.autoSwitchRules = {};
    prefs.autoSwitchRules[a.id] = r;
    usageLog(`auto-switch rule for ${label(a)} (${a.id}): ${r.fiveHour}% of 5-hour, ${r.weekly}% of week, to ${t ? label(t) : 'most room'}`);
  }
  if ('on' in p) { prefs.autoSwitch = !!p.on; usageLog('auto-switch ' + (prefs.autoSwitch ? 'on' : 'off')); }
  savePrefs(); pushOrg();
  return { ok: true, on: autoSwitchOn(), rules: prefs.autoSwitchRules || {} };
});
// ---------- limit resets (Dec 8, 2026) ----------
// Tasmeer: "I want to see and when I want to activate it, I want to activate it from over here, whether that's the
// five-hour one or weekly one, whether that's for Codex or for Claude". The window lists an account's resets and uses
// one only on a click (use-reset). The account rows' counts are only ever read: Claude's every 15 minutes, Codex's with
// its usage check each minute (the same answer). Codex goes through Codex itself; Claude through its account service
// with the account's own sign-in (src/engine.js).
function noteResets(a, s) {
  if (!s || s.error) return;
  if (!prefs.resets) prefs.resets = {};
  const was = prefs.resets[a.id]; const now = { count: resets.heldOf(s.items), usable: resets.countOf(s.items), soonest: resets.soonest(s.items), at: Date.now() };
  prefs.resets[a.id] = now;
  if (!was || was.count !== now.count || was.usable !== now.usable || was.soonest !== now.soonest) { savePrefs(); pushAccounts(); } // Codex's comes every minute: saved only when it changed
}
async function readResets(a, { renew = true } = {}) {
  let s = a.engine === 'codex' ? await engine.codexResets(root(), a) : await engine.claudeResets(root(), a);
  if (s && s.stale && renew) { // the sign-in needs renewing: Claude Code renews it on its own usage check, then once more
    const u = await engine.probeUsage(root(), a); if (u && u.windows) setUsage(a.id, u);
    s = await engine.claudeResets(root(), a);
  }
  return s || { items: [], note: '', error: 'No answer.' };
}
const noResets = (a) => (!a ? { error: 'That account is not here any more.' }
  : a.byok ? { engine: a.engine, items: [], note: 'An account on your own API key has no plan limits, so it has no resets.' }
    : !mixed.ENGINES.includes(a.engine) ? { engine: a.engine, items: [], note: 'Gemini (Antigravity) has no resets to use.' } : null);
handle('resets', async (_e, id) => {
  const a = getAcct(String(id || '')); const none = noResets(a); if (none) return none;
  if (!engine.isSignedIn(root(), a)) return { engine: a.engine, items: [], note: '', error: label(a) + ' is not signed in.' };
  const s = await readResets(a); noteResets(a, s);
  return { engine: a.engine, account: label(a), items: s.items || [], note: s.note || '', error: s.error || '' };
});
const resetBusy = new Set(); // one reset at a time per account: a double click never uses two
handle('use-reset', async (_e, id, itemId) => {
  const a = getAcct(String(id || '')); const none = noResets(a); if (none) return { ok: false, ...none, error: none.error || none.note };
  if (resetBusy.has(a.id)) return { ok: false, error: 'A reset for this account is already on its way.' };
  resetBusy.add(a.id);
  try {
    const before = await readResets(a); // the list as it is now: a reset used elsewhere is not tried again
    if (before.error) return { ok: false, error: before.error, items: before.items || [] };
    const item = (before.items || []).find((i) => i.id === String(itemId == null ? '' : itemId));
    if (!item || !item.usableNow) return { ok: false, error: 'That reset is not available any more.', items: before.items || [] };
    const r = (a.engine === 'codex' ? await engine.codexUseReset(root(), a, item.id) : await engine.claudeUseReset(root(), a, item)) || {};
    const ok = resets.succeeded(a.engine, r);
    const text = r.error && !r.result && !r.outcome ? 'Could not use the reset: ' + r.error : resets.outcomeText(a.engine, r);
    usageLog(`reset ${ok ? 'USED' : 'not used'}: ${label(a)} (${a.id}) "${item.title}" -> ${r.outcome || r.result || r.error || 'no answer'}`);
    if (a.engine === 'codex') refreshCodex(true); // the limits as they are now
    else engine.probeUsage(root(), a).then((u) => { if (u && u.windows) setUsage(a.id, u); }).catch(() => {});
    const after = await readResets(a, { renew: false }); noteResets(a, after);
    // right after a use Claude reports the others cooling down for a moment: read again with the next usage check
    if (ok && prefs.resets && prefs.resets[a.id]) prefs.resets[a.id].at = 0;
    return { ok, text, items: after.items || [], note: after.note || '' };
  } finally { resetBusy.delete(a.id); }
});
// Right after Claude Code ran as an account (its usage check) the account's sign-in is fresh: the moment to read its
// resets when the count is missing or 15 minutes old. Without it, a sign-in that ran out overnight kept the row empty
// until the next 15-minute round (Dec 8, 2026: the first read came 20 s after the start, the renewal 13 s later).
function resetsAfterCheck(a) {
  const r = prefs.resets && prefs.resets[a.id];
  if (r && Date.now() - (r.at || 0) < 15 * 60000) return;
  readResets(a, { renew: false }).then((s) => noteResets(a, s), () => {});
}
let resetsRefreshing = false;
async function refreshResets() { // the Claude rows' counts: read only, an expired sign-in is left for Claude Code to renew
  if (resetsRefreshing) return; resetsRefreshing = true;
  try {
    for (const a of prefs.accounts) { // Codex's come with its usage check every minute (refreshCodex): no second start
      if (a.byok || a.engine !== 'claude' || !engine.isSignedIn(root(), a)) continue;
      try { noteResets(a, await readResets(a, { renew: false })); } catch { /* the next round */ }
    }
  } finally { resetsRefreshing = false; }
}
atStart.push(() => { setTimeout(refreshResets, 20000); setInterval(refreshResets, 15 * 60 * 1000); });
handle('rename-account', (_e, id, name) => { const a = getAcct(id); if (a && String(name).trim()) { a.name = String(name).trim().slice(0, 40); savePrefs(); pushAccounts(); } });
async function removeAccount(a) {
  const r = await host.message({
    type: 'warning', buttons: ['Cancel', 'Remove'], defaultId: 0, cancelId: 0, message: `Remove "${label(a)}"?`,
    detail: a.byok ? 'This deletes its key from this computer. Your chats are not touched.' : 'This deletes its sign-in from this PC. Your chats are not touched.',
  });
  if (r.response !== 1) return;
  const dir = engine.accountDir(root(), a);
  try {
    // Unlink the shared-history links first, so deleting the folder can never reach the history behind them.
    for (const n of fs.readdirSync(dir)) { const p = path.join(dir, n); if (fs.lstatSync(p).isSymbolicLink()) fs.unlinkSync(p); }
    for (const n of fs.readdirSync(dir)) if (fs.lstatSync(path.join(dir, n)).isSymbolicLink()) throw new Error('link still present');
    fs.rmSync(dir, { recursive: true, force: true });
  } catch (e) { console.error('remove failed', e); }
  prefs.accounts = prefs.accounts.filter((x) => x.id !== a.id);
  if (prefs.resets) delete prefs.resets[a.id]; // its resets count goes with it
  const rules = prefs.autoSwitchRules || {}; delete rules[a.id]; // its auto-switch rule goes; rules that sent chats to it send them anywhere
  for (const r of Object.values(rules)) if (r && r.to === a.id) r.to = 'any';
  if (prefs.draft.accountId === a.id) prefs.draft.accountId = `main-${a.engine}`;
  savePrefs(); pushAccounts(); if (view) pushPrefsFor(view.key, view.engine);
}
handle('open-external', (_e, url) => { if (/^https?:\/\//.test(url)) host.openExternal(url); });

// ---------- search in every chat's text (Dec 18, 2026) ----------
// The index lives in search.db in the data folder and is kept by a child process under system Node (src/search.js).
// Here: hand it the chat files after each list refresh, show its progress, and answer the window's and Claude's questions.
let srch = null; let searchStatus = { state: 'starting', done: 0, total: 0, first: false };
const searchPublic = (st) => ({ state: st.state, done: st.done || 0, total: st.total || 0, first: !!st.first, message: st.message || '' });
function searchStart() {
  if (srch || process.env.TM_NO_SEARCH === '1') return;
  srch = createSearch({ dbFile: path.join(root(), 'search.db'), onStatus: (st) => { searchStatus = searchPublic(st); send('search-status', searchStatus); }, log: (t) => usageLog('search: ' + t) });
}
function searchFiles() { // the chat files the index reads: the chat's key as the list shows it, the engine's own file
  const out = [];
  for (const s of sessions) {
    if (isSideKey(s.key) || !s.file) continue;
    const there = cloudHub ? cloudHub.fileOf(s.key) : ''; if (there && fs.existsSync(there)) out.push({ key: s.key, engine: 'claude', file: there }); // its part in Claude's cloud (Dec 29, 2026)
    const packed = (x) => { for (const z of x.packed) out.push({ key: s.key, engine: x.engine, file: z.slice(0, -4), packed: z }); }; // by their own names, whether we have a copy or not
    if (s.packed) packed(s);
    else if (s.engine === 'claude' || s.engine === 'codex') out.push({ key: s.key, engine: s.engine, file: s.file });
    else if (s.engine === 'antigravity' && !s.legacyPb && /\.db$/.test(s.file)) out.push({ key: s.key, engine: 'antigravity', file: s.file });
    else if (s.engine === 'mixed') for (const p of s.parts || []) if (p.packed) packed(p); else if (p.file && (p.engine === 'claude' || p.engine === 'codex')) out.push({ key: s.key, engine: p.engine, file: p.file }); // a mixed chat, through its parts
  }
  return out;
}
function searchSync() { if (srch) srch.sync(searchFiles()); }
async function searchChats(q, limit) {
  q = String(q || '').trim(); limit = Math.max(1, Math.min(50, Number(limit) || 50));
  if (!srch) return { ok: false, state: 'unavailable', message: 'Search is switched off.' };
  const r = await srch.query(q, limit + 25);
  if (!r.ok) return { ok: false, state: r.state || searchStatus.state, message: r.message || 'Search is not ready yet.' };
  const known = new Map(sessions.map((s) => [s.key, s])); const results = [];
  for (const x of r.results) { // a chat that is gone from the list (deleted) is not shown
    const s = known.get(x.key); if (!s || isSideKey(x.key)) continue;
    results.push({ key: x.key, title: redactSecrets(titleFor(x.key)).replace(/[\u0000-\u001f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ''), role: x.role, ts: x.ts, snippet: x.snippet, hl: x.hl, engine: s.engine });
    if (results.length >= limit) break;
  }
  return { ok: true, results, hits: r.hits, building: r.building, progress: r.progress, full: results.length >= limit };
}
handle('search-chats', (_e, q) => searchChats(q, 50));
// a tap on a push opens that chat (a side chat opens beside its parent); an unknown key does nothing (Dec 18, 2026)
handle('show-chat', (_e, key) => { if (typeof key !== 'string' || !(sessions.some((x) => x.key === key) || sideOf(key))) return false; showChat(key); return true; });
async function searchChatsText(args) { // the chat tool search_chats
  const q = String(args.query || '').trim(); if (!q) throw new Error('Say what to look for in "query".');
  const limit = Math.max(1, Math.min(50, Number(args.limit) || 10));
  const r = await searchChats(q, limit);
  if (!r.ok) throw new Error(r.message || 'Search is not available.');
  const lines = r.results.map((x) => `- "${x.title}" | key ${x.key} | ${x.role === 'user' ? 'the user' : ENGINE_LABEL[x.engine] || 'the assistant'} said, ${usDate(x.ts)}: ${x.snippet}`);
  const note = r.building ? `\n(Still indexing the chats: ${r.progress.done} of ${r.progress.total} done, so older chats may be missing. Ask again later.)` : '';
  return `${r.results.length} message${r.results.length === 1 ? '' : 's'} matching "${q}" across the user's chats, best first${r.full ? ` (showing the first ${limit})` : ''}. Use read_chat with a key to read the whole chat:\n${lines.join('\n') || '(nothing found)'}${note}`;
}

// ---------- scheduled messages, unattended runs, continue at reset (Dec 18, 2026; src/schedhub.js) ----------
const sched = createSchedHub({
  prefs: () => prefs, save: () => savePrefs(), send: (c, x) => send(c, x), handle: (n, f) => handle(n, f), every: (f, ms) => every(f, ms), root: () => root(), log: (l) => usageLog(l),
  getAcct: (id) => getAcct(id), chatPrefs: (k, e) => chatPrefs(k, e), sessions: () => sessions, runs, renamed, queueOf: (k) => queueOf(k), enqueue: (k, i) => enqueue(k, i),
  busyElsewhere: (s) => busyElsewhere(s), startRun: (k, p, o) => startRun(k, p, o), newId: () => newId(), titleFor: (k) => titleFor(k), accounts: () => accountsOut(),
  isSideKey: (k) => isSideKey(k), recentFolders: () => [...new Set(sessions.slice().sort((a, b) => (b.updated || 0) - (a.updated || 0)).map((s) => s.cwd).filter(Boolean))],
  usDate: (ms) => usDate(ms), resolveChat: (r) => resolveChat(r), findAccount: (r) => findAccount(r), answer: (k, id, reply) => handlers.answer(null, k, id, reply),
  viewKey: () => (view ? view.key : null), lastTalk: (s) => { let mt = s.mtime || s.updated; try { mt = fs.statSync(s.file).mtimeMs; } catch { /* gone */ } return history.lastTalk(s.engine, s.file, mt); },
  pushSessions: () => pushSessions(),
});

// ---------- memory and learning (Dec 18, 2026, package I; src/memhub.js) ----------
const mem = createMemHub({
  prefs: () => prefs, save: () => savePrefs(), send: (c, x) => send(c, x), handle: (n, f) => handle(n, f), root: () => root(), log: (l) => usageLog(l),
  sessions: () => sessions, renamed, titleFor: (k) => titleFor(k), getAcct: (id) => getAcct(id), label: (a) => label(a), accounts: () => accountsOut(), chatPrefs: (k, e) => chatPrefs(k, e),
  recentFolders: () => [...new Set(sessions.slice().sort((a, b) => (b.updated || 0) - (a.updated || 0)).map((s) => s.cwd).filter(Boolean))],
  schedCtl: () => sched.ctl, host: { saveText: (n, t) => host.saveText(n, t), message: (o) => host.message(o) }, history,
  claudeDir: () => engine.MAIN.claude, codexDir: () => engine.MAIN.codex, refreshSessions: () => refreshSessions(),
  showChat: (k) => showChat(k), openNew: () => { openChat('new'); send('select', 'new'); }, startRun: (k, p, o) => startRun(k, p, o), newId: () => newId(),
  readChatText: (a) => readChatText(a), oneOff: (k, p, o) => oneOffReply(k, p, o),
  withFiles: (s) => withFiles(s),
  itemsAll: async (c) => { const s = await withFiles(c); return s.engine === 'dot' ? dotItems(s) : s.engine === 'mixed' ? readMixed(s).items : s.engine === 'antigravity' ? (await agy.items(s.file)).items : history.readAll(s.engine, s.file); },
});

// ---------- the hub: what each shell (the desktop window, the server) starts and calls ----------
let created = false; let started = false; let stopped = false;
function start() { // what the desktop did once Electron was ready, before its window opened
  started = true;
  searchStart();
  loadPrefs(); for (const [k, at] of Object.entries(prefs.ranAtClose || {})) if (Number(at)) lastRunEnd.set(k, at); if (prefs.ranAtClose) { delete prefs.ranAtClose; savePrefs(); }
  history.loadCache(path.join(root(), 'index-cache.json')); startCodexSync();
  mixed.init(root());
  if (!prefs.sideAsMain) { for (const m of mixed.all()) if (m.side && prefs.chat['mixed:' + m.id]) prefs.chat['mixed:' + m.id].mode = (prefs.chat[m.side.parent] || {}).mode || 'full'; prefs.sideAsMain = true; savePrefs(); } // once: the side chats made before Dec 31, 2026 could only Ask or Edit
  for (const m of mixed.all()) for (const t of m.turns) if (t.pending) { t.pending = false; if (!t.error) t.error = 'cut off when the app closed'; } // a run the app never saw end
  for (const a of prefs.accounts) if (!a.main) { try { engine.prepare(root(), a); } catch (e) { console.error(e); } }
  startBridge();
  sched.start(); // the schedules and the timer that sends them (Dec 18, 2026)
  startReach(); // Telegram and push
  if (hubOpts.browsers) startBrowsers();
  for (const f of atStart.splice(0)) f();
}
function focused() { if (view) { markRead(view.key); cloudHub.opened(view.key); } if (Date.now() - lastUsageRun > 90000) refreshUsage(); refreshGemini(true); syncCodex({ minMs: 15000 }); } // back at the window: fresh numbers, and ChatGPT's chats as they are now
// The window is closing: stop the runs politely and save. Only after start(): before it the settings were never
// read, and saving them would write the defaults over the real ones.
const noteRuns = () => { prefs.ranAtClose = Object.fromEntries(runsHere().map((r) => [r.key, Date.now()])); }; // the chats that worked when the app closed: what was written there last is ours, not another app's (Dec 31, 2026: after a restart their next message waited 40 s)
function closing() { if (!started) return; noteRuns(); jamHub.stop(); cloudHub.closing(); awake.release(); stopOneOffs(); if (termHub) termHub.killAll(); for (const r of runsHere()) r.handle?.stop(); stopAllProcs(); history.saveCache(path.join(root(), 'index-cache.json')); savePrefsNow(); }
// The app is quitting: end every process tree now, and the browsers and Antigravity services.
function shutdown() { if (stopped) return; stopped = true; if (projHub) projHub.stop(); if (jamHub) jamHub.stop(); if (reviewHub) reviewHub.stopCounting(); history.unfollow(); cliup.stop(); awake.release(); if (termHub) termHub.killAll(); if (telegram) telegram.stop(); if (reach) reach.close(); stopOneOffs(); stopAllProcs(); killProcsNow(); if (srch) srch.close(); if (browsers) browsers.stop(); try { agy.quit(); } catch { /* best effort */ } }
// A phone (re)connected or took over: everything it shows, fresh, then the chat it had open.
function resync(key) {
  pushAccounts(); pushOrg(); send('collapsed', prefs.collapsed || {}); send('commands', allCommands());
  lastPushed = ''; pushSessions(); sched.push(); mem.pushWaiting(); send('search-status', searchStatus); // after the list: the first events keep their order
  if (updateReady) send('update', { ready: true, waiting: restartWhenIdle });
  for (const k of Object.keys(prefs.queue || {})) if (queueOf(k).length) pushQueue(k);
  for (const k of runs.keys()) pushLive(k);
  if (key === 'new' || (key && sessions.some((s) => s.key === key))) openChat(key);
  pushSides(true); projHub.again(); cloudHub.again();
  if (sideView) { // the side panel comes back only to a device on its own chat
    const sm = sideOf(sideView.key);
    if (sm && sm.side.parent === key) openSide(sideView.key, { again: true }); else sideView = null;
  }
}
// ---------- the review loop (Dec 18, 2026): the Changes panel, review comments, commit / push / PR, Watch this PR (src/reviewhub.js) ----------
// One quick helper run on a chat's own account, for "Write it for me" in the panel: it only reads (ask mode), its chat is not saved.
const oneOffs = new Set();
function stopOneOffs() { for (const h of oneOffs) { try { h.stop(); } catch { /* gone */ } } oneOffs.clear(); }
function oneOffReply(key, prompt, { ms = 180000 } = {}) {
  const s = sessions.find((x) => x.key === key); const acct = getAcct(chatAccountOf(key));
  if (!s || !s.cwd || !acct) return Promise.resolve({ error: 'This chat has no account to ask.' });
  if (acct.engine !== 'claude' && acct.engine !== 'codex') return Promise.resolve({ error: '"Write it for me" works with Claude and GPT accounts. Write the text yourself, or switch this chat to one of them.' });
  if (!engine.isSignedIn(root(), acct)) return Promise.resolve({ error: `${label(acct)} is not signed in.` });
  const p = chatPrefs(key, s.engine);
  const chat = { cwd: s.cwd, mode: 'ask', model: byok.cleanModel(p.model), sessionId: null, chrome: false, effort: '', ephemeral: true };
  return new Promise((resolve) => {
    let reply = ''; let h = null; let over = false;
    const done = (o) => { if (over) return; over = true; clearTimeout(timer); if (h) oneOffs.delete(h); resolve(o); };
    const timer = setTimeout(() => { try { if (h) h.stop(); } catch { /* gone */ } done({ error: 'The helper took too long. Try again, or write it yourself.' }); }, ms);
    try {
      h = engine.run(root(), { acct, chat, prompt }, (ev) => {
        if (ev.kind === 'text' && !ev.partial) reply = reply ? reply + '\n\n' + String(ev.text || '') : String(ev.text || '');
        else if (ev.kind === 'done') { if (ev.error && !reply.trim()) done({ error: `The helper stopped: ${ev.error}` }); else done({ text: reply.trim() }); }
      });
      if (!over) oneOffs.add(h);
    } catch (e) { done({ error: 'Could not start the helper: ' + ((e && e.message) || e) }); }
  });
}
let reviewHub = null;
function startReviewHub() {
  reviewHub = createReviewHub({ visible: () => !host || !host.isShown || host.isShown(), prefs: () => prefs, save: savePrefs, send, handle, every, sessions: () => sessions, itemsOf: (s) => (s.engine === 'mixed' ? readMixed(s).items : history.readBefore(s.engine, s.file).items), enqueue, usageLog, oneOff: oneOffReply,
    viewKey: () => (view && view.key !== 'new' ? view.key : null), worktreeRecord: (cwd) => wt.recordFor(cwd),
    exactLast: (key, cwd, ts) => (cph ? cph.exactLast(key, cwd, ts) : null), // the exact "Last reply": the copy saved before the last message (Dec 18, 2026)
    notify: (n) => host.notify({ title: n.title, body: n.body, onClick: () => showChat(n.key) }) });
  handlers.send = reviewHub.wrapSend(handlers.send); // review comments go in front of the next message (src/review.js)
  handlers['send-now'] = reviewHub.wrapSend(handlers['send-now']);
}
startReviewHub();
// ---------- projects: a lead chat and its workers, here and in Claude's cloud (Dec 24, 2026; src/projhub.js, src/projects.js, src/cloud.js) ----------
startProjects();
// ---------- a jam: several chats on one job, talking on one shared page (Dec 31, 2026; src/jamhub.js, src/jams.js) ----------
startJams();
function startJams() {
  const repos = new Map(); const chatOf = (key) => sessions.find((s) => s.key === key) || null;
  const tail = (key) => { const s = chatOf(key); if (!s) return null; if (s.engine === 'mixed') { const r = readMixed(s); return { items: r.items, pos: { files: r.files, parts: (s.parts || []).length } }; } if (s.engine === 'antigravity') return agy.items(s.file).then((r) => ({ items: r.items, pos: { n: r.items.length } })); if (packedAway(s)) return null; const r = history.readTail(s.engine, s.file, 3 * 1024 * 1024); return { items: r.items, pos: { file: s.file, end: r.end } }; };
  const feed = { // what a chat of the open jam shows: its newest part, then whatever is added
    start: async (key) => { const r = await tail(key); return r && { ...r, items: r.items.slice(-120) }; },
    more: async (key, pos) => {
      const s = chatOf(key); if (!s) return null; if (s.engine === 'antigravity') { if (!runs.has(key) && !s.agyRunning) return null; const r = await agy.items(s.file); return r.items.length > pos.n ? { items: r.items.slice(pos.n), pos: { n: r.items.length } } : null; }
      if (s.engine === 'mixed') { if ((s.parts || []).length !== pos.parts) return { again: true }; const m = mixedOf(key); const out = []; let grew = false; for (const fl of pos.files) { const r = history.readAfter(fl.engine, fl.file, fl.end); if (r.end > fl.end) { fl.end = r.end; grew = true; if (m) out.push(...mixedItems(m, fl.engine, r.items)); } } return grew ? { items: byTime(out), pos } : null; }
      if (s.file !== pos.file) return { again: true }; const r = history.readAfter(s.engine, s.file, pos.end); return r.end > pos.end ? { items: r.items, pos: { file: s.file, end: r.end } } : null;
    } };
  jamHub = createJamHub({ store: createJams({ dir: root }), send, handle, every, now: Date.now, log: usageLog, changed: () => { if (started) refreshSessions(true); }, feed,
    startRun, runOf: (k) => runs.get(k) || null, busyElsewhere: (k) => busyElsewhere(chatOf(k)), blocked: (k) => P.isBlocked(k), stopEntry: (e) => { if (e && e.handle) e.handle.stop(); }, sayInto: (e, text) => sayInto(e.key, e, text, false, true), queued: (k) => queueOf(k).length,
    dropQueued: (key, jid) => { const q = queueOf(key); const keep = q.filter((x) => !(x.jam && x.jam.jid === jid && !x.jam.direct)); if (keep.length === q.length) return false; if (keep.length) prefs.queue[key] = keep; else delete prefs.queue[key]; savePrefs(); pushQueue(key); return true; },
    account: getAcct, label, prefsOf: (key) => { const s = chatOf(key); return chatPrefs(key, isMixed(key) ? 'mixed' : s ? s.engine : key.split(':')[0]); }, chat: chatOf, titleOf: titleFor, freeMb,
    room: (id, since) => { const u = (prefs.usage || {})[id]; const left = u && u.at > since ? autoswitch.roomOf(u) : null; return left != null && left > 3; }, // numbers read after that moment, with room in them
    isRepo: (f) => { const r = repos.get(f); if (r && Date.now() - r.at < 60000) return r.is; const is = wt.canCopy(f); repos.set(f, { is, at: Date.now() }); return is; }, prepareCopy: (folder, title, id) => wt.prepare(folder, title, { id, confirm: confirmSetup }), branchOf: wt.branchOf,
    viewing: (key) => !!(view && view.key === key), looking: (key) => !!(host && host.isLooking() && view && view.key === key), show: showChat, mark: (key) => { if (!prefs.unread) prefs.unread = {}; prefs.unread[key] = Date.now(); savePrefs(); },
    notify: (n) => { notifyAway({ kind: n.kind || 'done', key: n.key, title: n.title, detail: n.body }); host.notify({ title: n.title, body: n.body, onClick: () => showChat(n.key) }); } });
  atStart.push(() => { refreshSessions(); jamHub.started(); });
}
function jamItems(s, key) { // in a chat's menu: put it into a jam, or back to the one it sits in
  if (s.engine === 'dot' || isSideKey(key) || cloudHub.away(key)) return []; const f = jamHub.facts(key).seat; if (f) return [{ label: `Back to the jam "${f.jam}"`, icon: 'jam', click: () => showChat('jam:' + f.jid) }, { label: 'Take it out of the jam', click: () => handlers['jam-seat-remove'](null, f.jid, f.sid) }];
  const open = jamHub.view(); return [{ label: 'Jam', icon: 'jam', submenu: [{ label: 'New jam with this chat...', click: () => send('jam-new', { keys: [key] }) }, ...open.slice(0, 12).map((j) => ({ label: `Add it to "${j.name}"`, click: async () => { const r = await handlers['jam-seat-add'](null, j.id, { key }); if (r.error) host.message({ type: 'info', message: 'It could not be added.', detail: r.error }); else showChat(j.key); } }))] }];
}
function jamMenu(key) {
  const j = jamHub.jam(key); if (!j) return; const mt = prefs.meta[key] || {}; const on = j.state === 'on';
  const folderItems = prefs.folders.map((f) => ({ label: f.name, type: 'radio', checked: mt.folder === f.id, click: () => organise({ kind: 'move', key, to: f.id }) }));
  host.menu([{ label: 'Open', icon: 'open', click: () => act.open(key) }, { label: 'Add a chat...', icon: 'plus', click: () => { showChat(key); send('jam-new', { add: j.id }); } }, { label: on ? 'Stop all its chats' : 'Go on', icon: on ? 'stop' : 'play', click: () => handlers['jam-go'](null, j.id, !on) }, { label: 'They keep going until it is done', type: 'checkbox', checked: j.untilDone, click: () => handlers['jam-set'](null, j.id, { untilDone: !j.untilDone }) }, { type: 'separator' },
    { label: mt.pin ? 'Unpin' : 'Pin to top', icon: 'pin', click: () => act.pin(key) }, { label: mt.star ? 'Remove star' : 'Star', icon: 'star', click: () => act.star(key) }, { label: 'Rename...', icon: 'edit', accel: 'F2', click: () => act.rename(key) },
    { label: 'Move to folder', icon: 'folder', submenu: [...folderItems, ...(folderItems.length ? [{ type: 'separator' }] : []), { label: 'New folder...', click: () => send('ask', { kind: 'new-folder', key }) }, { label: 'Back to the list', enabled: !!(mt.folder || mt.pin), click: () => organise({ kind: 'move', key, to: 'project' }) }] },
    { label: mt.archived ? 'Unarchive' : 'Archive', icon: 'archive', click: () => act.archive(key) }, { type: 'separator' }, { label: 'Save the page as Markdown...', icon: 'export', click: () => act.export(key) },
    ...(host.caps.files ? [{ label: 'Show the page file', icon: 'file', click: () => host.reveal(jamHub.view().find((x) => x.id === j.id).page) }, { label: 'Open its folder', icon: 'folder', enabled: fs.existsSync(j.folder), click: () => host.openPath(j.folder) }] : []),
    { type: 'separator' }, { label: 'Delete the jam...', icon: 'trash', danger: true, accel: 'Del', click: () => deleteJam(key) }]);
}
async function deleteJam(key) {
  const j = jamHub.jam(key); if (!j) return false; const made = j.seats.filter((s) => s.made && s.key).length; const r = process.env.CLAUDE_MULTI_TEST_CONFIRM ? { response: 1 } : await host.message({ type: 'warning', buttons: ['Cancel', 'Delete the jam'], defaultId: 0, cancelId: 0, noLink: true, message: `Delete the jam "${j.name}"?`,
    detail: `Its page and the pictures on it are deleted from this PC. It cannot be undone.\n\nIts chats stay${made ? `: ${made === 1 ? 'the one that was made for it comes' : `the ${made} that were made for it come`} into your list` : ' in your list'}. What they changed in your files stays too.` });
  if (r.response !== 1) return false; await jamHub.remove(j.id); forgetChat(key); savePrefs(); pushOrg(); refreshSessions(); if (view && view.key === key) { openChat('new'); send('select', 'new'); } return true;
}
function projectItems(s, key) {
  if (s.engine === 'antigravity' || s.engine === 'dot' || s.engine === 'codex' || s.engine === 'jam') return []; const f = projHub.facts(key); // the lead is a Claude chat: it needs the project tools
  if (f.project) return [{ label: 'Tasks of its project', icon: 'tasks', click: () => { showChat(key); send('project-show', { pid: f.project.id }); } }];
  if (f.worker) { const p = projHub.view().find((x) => x.id === f.worker.pid); return p && p.leadKey ? [{ label: 'Back to its project', icon: 'tasks', click: () => { showChat(p.leadKey); send('project-show', f.worker); } }] : []; }
  const lost = projHub.view().filter((x) => !sessions.some((y) => y.key === x.leadKey)); // its lead chat was deleted: this one can take over
  if (cloudHub.away(key)) return []; // its workers would need it on this PC
  return [...lost.map((x) => ({ label: `Lead "${x.name}" with it`, icon: 'tasks', click: () => { handlers['project-lead'](null, x.id, key); showChat(key); send('project-show', { pid: x.id }); } })), { label: 'Lead a project with it...', icon: 'tasks', click: () => { showChat(key); send('project-show', { create: { leadKey: key, folder: s.cwd, name: titleFor(key) } }); } }];
}
function startProjects() {
  const claudeExe = () => { const c = cliup.locate('claude'); const name = process.platform === 'win32' ? 'claude.exe' : 'claude'; if (process.env.TM_CLOUD_EXE) return JSON.parse(process.env.TM_CLOUD_EXE); // (tests: a stand-in)
    const dirs = [...(c ? [path.join(c.live, 'bin')] : []), ...String(process.env.PATH || '').split(path.delimiter), path.join(os.homedir(), '.local', 'bin')]; return dirs.filter((x) => path.isAbsolute(x)).map((x) => path.join(x, name)).find((x) => fs.existsSync(x)) || path.join(os.homedir(), '.local', 'bin', name); }; // always a full path: a bare name would first be looked for in the project's own folder
  const repos = new Map(); const seen = (key) => !!(host && host.isLooking() && (view?.key === key || sideView?.key === key));
  cloudCli = createCloud({ exe: claudeExe, log: usageLog });
  projHub = createProjHub({ cloudLogin: () => (cloudHub ? cloudHub.login() : null), store: createProjects({ dir: root }), cloud: cloudCli, send, handle, every, now: Date.now, log: usageLog, onChange: () => pushSessions(),
    startRun, tellChat: enqueue, waiting: queueOf, touchQueue: (k) => { savePrefs(); pushQueue(k); },
    takeQueue: (k, which) => { const q = queueOf(k); const out = q.filter(which); if (out.length) { prefs.queue[k] = q.filter((x) => !which(x)); savePrefs(); pushQueue(k); pushSessions(); } return out; },
    busy: (k) => !!k && (runs.has(k) || P.agentsOf(k) > 0), /* its own helper agents count: it is not finished while they work (a server it left running does not) */ stopEntry: (e) => { if (e && e.handle) { e.halted = true; e.handle.stop(); } }, runOf: (k) => runs.get(k),
    stopRun: (k) => { const r = runs.get(k); if (r && r.handle) r.handle.stop(); else { const h = procs.get(k); if (h && h.alive && h.alive()) h.stop(); } }, leadHere: (k) => !!k && sessions.some((s) => s.key === k),
    // your words in the panel while a question card is open there: they are the answer (a card with one question; every other card has its buttons)
    answerAsk: (k, text) => { const r = runs.get(k); const a = r && r.live && r.live.ask; const qs = a && a.kind === 'question' && a.input && Array.isArray(a.input.questions) ? a.input.questions : []; return qs.length === 1 && handlers.answer(null, k, a.id, { decision: 'allow', answers: { [qs[0].question]: text } }) !== false; },
    say: (k, text) => handlers.send(null, k, text),
    keyOf: (entry) => (/^new(:|$)/.test(entry.key) ? new Promise((ok) => { entry.waiters.push(ok); setTimeout(() => ok(null), 25000); }) : Promise.resolve(entry.key)),
    lead: (key) => { const s = key && sessions.find((x) => x.key === key); if (!s) return null; const p = chatPrefs(key, s.engine); const acct = getAcct(p.accountId); return acct ? { acct, mode: p.mode, model: p.model, effort: effortFor(p, acct), speed: p.speed || '' } : null; },
    account: (ref) => getAcct(ref) || findAccount(ref), label, envFor: (acct) => engine.envFor(root(), acct),
    // the account of the same kind with the most of its plan left (the one asked for when nothing is known, or switching is off)
    roomy: (from) => { if (!autoSwitchOn() || !from || from.byok) return from; const room = (a) => autoswitch.roomOf((prefs.usage || {})[a.id]); let best = from; for (const a of prefs.accounts) if (a.engine === from.engine && !a.byok && engine.isSignedIn(root(), a) && room(a) != null && (room(best) == null || room(a) > room(best))) best = a; return best; },
    isRepo: (f) => { const r = repos.get(f); if (r && Date.now() - r.at < 30000) return r.is; const is = !!wt.draftState(f).repo; repos.set(f, { is, at: Date.now() }); return is; },
    onGitHub: (f) => { try { const top = treesLib.gitTop(f); return !!top && /github\.com[:/]/.test(fs.readFileSync(path.join(treesLib.mainOf(top), '.git', 'config'), 'utf8')); } catch { return false; } },
    nameChat: (key, name) => { const m = metaOf(key); if (!m.title) { m.title = name; savePrefs(); pushOrg(); } },
    prepareCopy: (folder, title) => wt.prepare(folder, title, { confirm: confirmSetup }),
    changed: async (cwd) => { const c = await changesLib.countChanges(cwd); const r = wt.recordFor(cwd); const g = r && r.base ? await changesLib.git(['rev-list', '--count', r.base + '..HEAD'], { cwd, ms: 15000 }) : null; return ((c && c.files) || 0) + ((g && Number(g.out)) || 0); }, // files not committed, and commits since its branch began
    pushBranch: async (cwd, message) => { const c = await changesLib.countChanges(cwd); if (c && c.files) { const r = await changesLib.commit(cwd, { message }); if (r.error) return r; } return changesLib.push(cwd); },
    pr: (url, cwd) => ghLib.prAt(url, cwd), dialog: async (o) => (process.env.CLAUDE_MULTI_TEST_CONFIRM ? 1 : (await host.message(o)).response), looking: seen, freeMb: () => Number(process.env.TM_FREE_MB) || os.freemem() / 1048576, /* (tests say how much) */
    notify: (n) => { notifyAway({ kind: 'done', key: '', title: n.title, detail: n.body }); host.notify(n); }, show: (key, task) => { showChat(key); send('project-show', task); } });
  atStart.push(() => projHub.started());
}
// ---------- any chat to Claude's cloud, and back (Dec 29, 2026; src/cloudhub.js, src/cloudchat.js, src/cloudcopy.js) ----------
startCloudHub();
function placeItems(key) { const p = cloudHub.state(key); if (!p.can || isJam(key) || jamHub.facts(key).seat) return []; /* its jam could not wake it there */ return [p.place === 'cloud' ? { label: 'Bring back to this PC...', icon: 'pc', click: () => act.place(key) } : { label: "Move to Claude's cloud...", icon: 'cloud', click: () => act.place(key) }]; }
const canGo = (keys) => keys.filter((k) => { const p = cloudHub.state(k); return p.can && p.place === 'pc'; }); const placeManyItems = (keys) => { const go = canGo(keys); return go.length ? [{ label: `Move ${chatsWord(go.length)} to Claude's cloud...`, icon: 'cloud', click: () => askMany(go) }] : []; };
async function askMany(keys) { // from the list's menu, and from the line that says that memory runs low
    const go = canGo(keys); if (!go.length) return { moved: 0 }; if (!cloudHub.login()) { act.place(go[0]); return { moved: 0 }; } /* first the login that only you use is named, in the panel of one of them */ const word = go.length === 1 ? `"${titleFor(go[0])}"` : chatsWord(go.length); const r = process.env.CLAUDE_MULTI_TEST_CONFIRM ? { response: 1 } : await host.message({ type: 'question', buttons: ['Cancel', 'Move them'], defaultId: 1, cancelId: 0, noLink: true, message: `Move ${word} to Claude's cloud?`, detail: 'Each goes with its conversation and the project it works on, as it is on this PC now, and goes on there without using this PC. A chat that is working is stopped here and carries on there. You can bring each one back at any time.' });
    if (r.response !== 1) return { moved: 0 }; const x = await cloudHub.many(go); if (x.errors.length) host.message({ type: 'info', message: `${x.errors.length === 1 ? 'One chat stays' : x.errors.length + ' chats stay'} on this PC.`, detail: x.errors.map((e) => `${titleFor(e.key)}: ${e.error}`).join('\n') }); return x;
}
function startCloudHub() {
  const engineOf = (key) => (isMixed(key) ? 'mixed' : (sessions.find((x) => x.key === key) || {}).engine); const put = (key, items) => { if (view && view.key === key && items.length) send('append', { key, items: cloudShape(key, items) }); };
  const store = cloudChat.createStore({ dir: root }); const partFiles = (s) => (s.engine === 'mixed' ? (s.parts || []).map((x) => x.file) : [s.file]).filter(Boolean);
  cloudHub = createCloudHub({ store, cloud: cloudCli, copy: cloudCopy, runs, send, handle, every, now: Date.now, log: usageLog, root, lookMs: Number(process.env.TM_CLOUD_LOOK_MS) || 0, skip: () => (process.env.TM_COPY_SKIP === 'none' ? [] : [os.tmpdir(), root()]), // (tests work in the temp folder)
    account: getAcct, claude: claudePlan, label, signedIn: (a) => engine.isSignedIn(root(), a), envFor: (a) => engine.envFor(root(), a), prefsOf: (key) => (key === 'new' ? prefs.draft : chatPrefs(key, engineOf(key))), setAccount: (key, id) => handlers['set-prefs'](null, key, { accountId: id }), draft: () => prefs.draft, setDraft: (x) => { Object.assign(prefs.draft, x); savePrefs(); pushPrefsFor('new'); },
    own: (id) => { if (id) { prefs.cloudWith = id; savePrefs(); } return prefs.cloudWith || ''; }, logins: () => prefs.accounts.filter((a) => a.engine === 'claude' && !a.byok), always: (on) => { if (on !== undefined) { if (on) prefs.cloudNew = true; else delete prefs.cloudNew; savePrefs(); } return !!prefs.cloudNew; }, side: isSideKey, helpers: (key) => P.agentsOf(key), commands: (key) => P.helpersOf(key) - P.agentsOf(key), elsewhere: (key) => busyElsewhere(sessions.find((x) => x.key === key)),
    session: (key) => sessions.find((x) => x.key === key), part: (key) => { const p = projHub.partOf(key, {}); return p ? p.role : jamHub.facts(key).seat ? 'jam' : ''; }, filesOf: (key) => { const s = sessions.find((x) => x.key === key); return s ? partFiles(s) : []; }, folderOf: (key) => (sessions.find((x) => x.key === key) || {}).cwd || '', titleOf: (key) => titleFor(key),
    modelOf: (p, a) => (a && a.engine === 'claude' && !a.byok ? byok.cleanModel(p.model) : ''), effortOf: (p, a) => effortFor(p, a) || '', isLimit: (t) => engine.looksLikeLimit(t), date: usDate, redact: redactSecrets, askMany,
    rulesOf: (a) => { const read = (f) => { try { return fs.readFileSync(f, 'utf8').trim(); } catch { return ''; } }; return [read(path.join(engine.accountDir(root(), a), 'CLAUDE.md')) || read(path.join(os.homedir(), '.claude', 'CLAUDE.md')), mem.textForRun()].filter(Boolean).join('\n\n'); }, // what Claude Code and this app tell every chat on this PC
    // what goes along of the talk: everything since Claude Code last summarized the chat, and that summary
    talkOf: (key) => { const s = sessions.find((x) => x.key === key); if (!s) return { items: [], summary: '' }; const file = s.engine === 'mixed' ? ((s.parts || []).find((x) => x.engine === 'claude') || {}).file : s.file; const sum = file ? cloudChat.summaryOf(file) : null; let items = []; try { items = s.engine === 'mixed' ? readMixed(s).items : history.readTail(s.engine, s.file).items; } catch { /* not written yet */ } items = withCloud(key, items); return { items: sum ? items.filter((i) => timeOfItem(i) > sum.at) : items, summary: sum ? sum.text : '' }; },
    note: (key, text) => put(key, [store.note(key, text)]), append: put, finishRun, pump: () => setTimeout(pumpQueue, 50), pushLive, pushSessions, pushPrefs: (key) => pushPrefsFor(key, engineOf(key)),
    takeQueue: (key) => { const q = queueOf(key); const mine = q.filter((x) => x.by === 'you' && !x.schedule); if (mine.length) { prefs.queue[key] = q.filter((x) => !mine.includes(x)); if (!prefs.queue[key].length) delete prefs.queue[key]; savePrefs(); pushQueue(key); } return mine; },
    giveBack: (key, text) => { const own = String(text || '').trim(); if (own) setStash(key, stash.add(stash.listOf(prefs, key), { text: own })); }, // words that could not be sent wait beside the box ("Stashed")
    endHere: (key) => { for (const rec of P.forKey(renamed.get(key) || key)) stopProc(rec); }, liveHere: () => [...new Set([...P.all().filter((x) => x.entry).map((x) => x.key), ...[...runs.values()].filter((r) => !r.cloud && !r.dot).map((r) => r.key)])].filter((k) => sessions.some((s) => s.key === k)).map((k) => ({ key: k, title: titleFor(k), working: runs.has(k) })),
    open: (key) => !!(view && view.key === key) && (!host.isShown || host.isShown()), shown: () => !host.isShown || host.isShown(), notify: (key, words) => { notifyAway({ kind: 'ask', key, title: titleFor(key), detail: words }); if (!(host.isLooking() && view && view.key === key)) host.notify({ title: titleFor(key), body: words, onClick: () => showChat(key) }); },
    news: (key) => { if (host.isLooking() && view && view.key === key) return; if (!prefs.unread) prefs.unread = {}; prefs.unread[key] = Date.now(); savePrefs(); pushSessions(); }, checkpoint: async (key, top, some) => { try { if (cph && prefs.checkpoints !== 'off') await cph.cp().take(key, top, { text: 'before the files from Claude\'s cloud', kind: 'manual', some }); } catch { /* the files are written all the same */ } },
    safeMs: Number(process.env.TM_CLOUD_SAFE_MS) || 0,
    outFolder: (key) => { const docs = path.join(os.homedir(), 'Documents'); const base = path.join(fs.existsSync(docs) ? docs : os.homedir(), 'Tasmeer Multi', titleFor(key).replace(/[<>:"/\\|?*\x00-\x1f]/g, '').slice(0, 60).replace(/^[. ]+|[. ]+$/g, '') || 'chat'); for (let i = 1; ; i += 1) { const f = i === 1 ? base : `${base} (${i})`; if (!fs.existsSync(f)) return f; } }, // a new folder every time: nothing in it is yours yet
    freeMb, totalMb: () => os.totalmem() / 1048576 });
}
// ---------- the terminal (Dec 19, 2026): src/termhub.js. Started only by the window's own calls; never by a chat's tool or a schedule ----------
let termHub = null;
termHub = createTermHub({ handle, send, sessions: () => sessions, where: () => hubOpts.where, dataDir: () => root(), envFor: (cwd) => wt.envFor(cwd),
  pref: (k) => prefs[k], setPref: (k, v) => { prefs[k] = v; savePrefs(); } });
for (const n of ['project-create', 'project-lead']) { const was = handlers[n]; handlers[n] = (e, a, b) => (cloudHub.away(n === 'project-lead' ? String(b || '') : String((a && a.leadKey) || '')) ? { error: "This chat is in Claude's cloud. Bring it back to this PC first: the lead of a project works here." } : was(e, a, b)); }
{ const del = handlers['delete-chat']; handlers['delete-chat'] = async (...a) => { const r = await del(...a); const k = String(a[1] || ''); if (k && !sessions.some((x) => x.key === k)) termHub.closeChat(k); return r; }; } // a deleted chat's terminals end with it
// ---------- checkpoints and rewind (Dec 18, 2026; src/checkpointhub.js, src/checkpoints.js) ----------
let cph = null;
cph = createCheckpointHub({ root, prefs: () => prefs, save: savePrefs, send, handle, every, atStart: (fn) => atStart.push(fn), sessions: () => sessions, runs: () => runs, forkChat, host: () => host,
  viewKey: () => (view && view.key !== 'new' ? view.key : null), log: usageLog, reopen: (k) => { if (view && view.key === k) openChatBase(k); }, isLive: (k) => { const s = sessions.find((x) => x.key === k); return [k, ...((s && s.parts) || []).map((x) => x.key)].some((kk) => { const h = procs.get(kk); return !!(h && h.canTake && h.canTake()); }); }, rewindCodex: (key, s, rec) => codexRewind.rewindCodex({ file: s.file, segs: history.segsOf(s.file), threadId: s.id, rec, appServer: (steps) => sidechat.appServer(steps) }),
    rewindChat: (key, s, at) => { // a Claude chat, or the Claude part of a chat Claude and GPT share
      const mx = isMixed(key) ? mixedOf(key) : null; const part = mx ? (s.parts || []).find((x) => x.engine === 'claude') : null;
      const file = mx ? part && part.file : s.file; const sid = mx ? part && part.id : s.id;
      if (!file || !sid) return Promise.resolve({ error: 'This chat has no Claude history to take back.' });
      let acct = getAcct(chatPrefs(key, mx ? 'mixed' : 'claude').accountId); if (!acct || acct.engine !== 'claude') acct = getAcct(prefs.lastAccount.claude) || getAcct('main-claude');
      return rewindLib.rewindChat(file, at, (target) => engine.rewindClaude(root(), acct, { cwd: s.cwd, sessionId: sid, at: target }));
    },
    mixedCut: (key, turnAt) => { const m = mixedOf(key); if (m && turnAt) { m.turns = m.turns.filter((t) => t.at < turnAt); mixed.save(m); } }, mixedChat: (k) => (isMixed(k) ? mixedOf(k) : null) });
function createAppHub({ root: dir, host: h, opts = {} }) {
  if (created) throw new Error('one hub per process');
  created = true; rootDir = dir; host = h; hubOpts = { ...hubOpts, ...opts };
  return {
    talkNames: () => (srch ? srch.names() : Promise.resolve([])), // the names this person uses, for talk to type (Dec 30, 2026; src/main.js)
    handlers, actions: act, start, focused, closing, shutdown, resync, readLastReply, notify: notifyAway, // notify(event): the hook for scheduled runs (package E, Dec 18, 2026)
    recentFolders: () => [...new Set(sessions.slice().sort((a, b) => (b.updated || 0) - (a.updated || 0)).map((s) => s.cwd).filter(Boolean))], // the folders the chats ran in, newest first
    windowBounds: { get: () => prefs.bounds, set: (b) => { prefs.bounds = b; savePrefs(); } }, // the desktop window's size and place
  };
}
module.exports = { createAppHub };
