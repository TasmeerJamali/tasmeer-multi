// Projects, the hub's side (Dec 24, 2026): starts the workers, keeps each task's state right, tells the lead chat when a worker stops, and
// talks to Claude's cloud. The store and the rules are in src/projects.js, the cloud's commands in src/cloud.js, the panel in
// src/ui/projects.js. Nothing here merges, publishes or deletes anything of the user's. Words used in the code:
//   lead    the chat the user talks to; it gets the project_* tools and leadNote() in its system prompt
//   worker  a full chat (or a cloud session) that does one task; on this PC a Claude worker has the task_report tool, every other one
//           writes "TASK REPORT {...}" first in its last message
// `d` is what the hub gives it (src/hub/index.js startProjects); the tests give it a made-up world.
const path = require('path');
const rules = require('./projects');

const SAID = { queued: 'queued', working: 'working', waiting: 'waiting on the user', review: 'ready for review', done: 'done' };
const ALONE = 12; const TALK = 24; // tasks a lead may start, and messages it may write to workers, before the user writes again: a lead that keeps going by itself must not eat a week's limit
const QUICK_MS = 6000; // a tool call waits this long for a start, then says "being set up": Claude Code gives a call up after a while, and a setup script or a question to the user can take minutes
const MISSES = 10; // readings of a cloud worker that may fail in a row (half an hour) before the task says so
const NEWS = 20000; // characters of news in one message to the lead; the rest goes in a next one
const READ_OPEN = 60 * 1000; const READ_SHUT = 3 * 60 * 1000; // how often a cloud worker is read: with its project on the screen, and else (each reading is a tiny run)
const PR_EVERY = 3 * 60 * 1000;
const within = (work, ms) => new Promise((ok) => { const timer = setTimeout(() => ok(false), ms); Promise.resolve(work).then(() => { clearTimeout(timer); ok(true); }, () => { clearTimeout(timer); ok(true); }); }); // true: done in time
const GO_ON = 'Carry on from where you stopped.'; const WAITS = 'Waits until its chat is free: another app or its helpers use it.';
const BACK = "[Tasmeer Multi: the user brought you from Claude's cloud to their PC. This is the same conversation, now with their files, tools and logins, in a folder of this task's own.]\n\nSay in one or two sentences where the task stands, then go on with what is left. Report with mcp__tasmeer_multi__task_report from now on instead of the TASK REPORT line.";
const VERIFY = 'Now check this work end to end, as a user would: build and run it, try the changed part, try to break it (odd or huge input, the same thing twice, stopping halfway), and fix what you find. Then report again, and say what you ran and what it showed.';

const clip = (t, n) => { const s = String(t || '').trim(); return s.length > n ? s.slice(0, n).trimEnd() + ' [...]' : s; };
const REMIND = '\n\n(Begin your last message with the TASK REPORT line again, so that the user sees where the task stands.)'; // to workers without the task_report tool: in the first real test one forgot it on its second turn
const plain = (t) => String(t || '').replace(/`{3,}[\s\S]*?(`{3,}|$)/g, ' ').replace(/^\s*[#>|-]+\s*/gm, '').replace(/\n{2,}/g, '\n').trim(); // an answer used as a note: its words, not its code blocks
const PRS = /https:\/\/github\.com\/[^\s/)\]"'<>]+\/[^\s/)\]"'<>]+\/pull\/\d+/g;

function createProjHub(d) {
  const { store } = d; const why = new Map(); const step = new Map(); const said = new Map(); const asking = new Set(); // by task id: why it waits, what it does right now, the state it reported, a question card open
  const QUICK = () => d.quickMs || QUICK_MS; // (tests wait less)
  // The starts that are under way, by task id: { n, entry, key, stopped, waits, box, took, work }. A start takes time (a copy of the project, a setup
  // script, the cloud); Stop, or a newer start of the same task, ends the one before it, whatever it was doing. waits: who gets its answer at
  // once ('you' in the panel, 'lead' in its tool call; '' nobody any more); box: these words are still in the panel's box, { before: the kept ones they were added to }; took: the words that went into its first message.
  const going = new Map(); let turn = 0; const rest = new Map(); // rest: a worker whose turn is over while its own helpers still work: { end, answer }
  function begin(t) { halt(t); const g = { n: turn += 1, entry: null, key: '', stopped: false, waits: '', box: null, took: null, work: null }; going.set(t.id, g); return g; }
  const starting = new Set(); const sending = new Set(); // a cloud session is being made, a message is on its way to one: neither can be called back
  const stops = new Map(); const quiet = new Map(); // how often a task was stopped; since when nothing is at work for one that should be
  function halt(t) { stops.set(t.id, (stops.get(t.id) || 0) + 1); const g = going.get(t.id); if (!g) return false; g.stopped = true; going.delete(t.id); if (g.entry && !g.entry.done) { dropped.add(g.entry); d.stopEntry(g.entry); } return true; }
  const mine = (t, g) => !g.stopped && going.get(t.id) === g;
  const dropped = new WeakSet(); // runs the user stopped here: their end comes a moment later and says nothing new, least of all about a run that has begun since
  const alone = new Map(); const readAt = new Map(); const prAt = new Map(); const misses = new Map(); let watched = ''; let copies = Promise.resolve(); let reading = false;

  // ---------- to the window ----------
  let timer = null; let lastSent = '';
  function push() { if (timer) return; timer = setTimeout(() => { timer = null; const v = view(); const sig = JSON.stringify(v); if (sig !== lastSent) { lastSent = sig; d.send('projects', v); } if (d.onChange) d.onChange(); }, 60); }
  function view() {
    return store.list().map((p) => {
      const c = rules.counts(p); const byId = new Map(p.tasks.map((t) => [t.id, t.title])); const repo = d.isRepo(p.folder); const l = d.lead(p.leadKey);
      return { id: p.id, name: p.name, goal: p.goal, folder: p.folder, repo, leadKey: p.leadKey, leadEngine: l ? l.acct.engine : '', where: p.where, pc: p.pc, cloud: p.cloud, memory: p.memory, archived: !!p.archivedAt, createdAt: p.createdAt, counts: c, words: rules.words(c),
        tasks: p.tasks.map((t) => { const a = t.accountId ? d.account(t.accountId) : null; return { id: t.id, title: t.title, brief: t.brief, state: t.state, where: t.where, key: t.where === 'cloud' ? '' : t.key, url: t.cloudUrl, accountId: t.accountId, who: a ? d.label(a) : '', engine: a ? a.engine : 'claude', model: t.model, effort: t.effort,
          copy: t.copy ? { branch: t.copy.branch, path: t.copy.path } : null, steps: t.steps, note: t.app && t.state === 'queued' ? '' : t.note, question: t.question, last: t.last || '', outputs: t.outputs, why: t.state === 'queued' ? why.get(t.id) || '' : '', step: t.state === 'working' ? step.get(t.id) || '' : '', asking: asking.has(t.id), unsent: t.say && t.say.typed && !sending.has(t.id) && (t.state === 'queued' || t.state === 'waiting') ? t.say.text : '',
          after: (t.after || []).map((id) => byId.get(id)).filter(Boolean), createdAt: t.createdAt, startedAt: t.startedAt, stateAt: t.stateAt }; }) };
    });
  }
  // What the chat list needs to know about a chat: that it leads a project (with its counts), or that it is a worker (then it shows in the panel, not in the list).
  function facts(key) {
    const p = store.byLead(key); if (p) { const c = rules.counts(p); return { project: { id: p.id, name: p.name, words: rules.words(c), waits: c.waiting, working: c.working, review: c.review } }; }
    const w = store.byWorker(key); return w && d.leadHere(w.project.leadKey) ? { worker: { pid: w.project.id, tid: w.task.id, title: w.task.title } } : {}; // (without its lead chat there is no panel to find it in: then it is a chat like any other)
  }
  // card: the question it waits with is an open card in its chat. app: the note is the app's own ("You stopped it."), and is over when it works again.
  const patch = (p, t, x) => { const r = store.patchTask(p.id, t.id, x.state ? { card: false, ...(x.state === 'working' && t.app ? { note: '', app: false } : {}), ...x } : x); push(); return r; };
  function notify(p, t, words) { if (d.looking(p.leadKey) || (t.key && d.looking(t.key))) return; d.notify({ title: p.name, body: `"${t.title}" ${words}`, onClick: () => d.show(p.leadKey, { pid: p.id, tid: t.id }) }); }

  // ---------- the words chats get ----------
  const memoryOf = (p) => (p.memory.length ? 'What the project remembers (decisions and rules from the user):\n' + p.memory.map((m) => '- ' + m.text).join('\n') : '');
  function leadNote(pid) {
    const p = store.get(pid); if (!p) return '';
    return [`You are the lead of the project "${p.name}" in Tasmeer Multi. The user talks only to you; you give the work to workers and keep it together. A worker is a full chat of its own, on this PC or in Claude's cloud. The user sees every task in a panel beside this chat.`,
      p.goal && 'The goal of the project: ' + p.goal, 'Its folder: ' + p.folder, memoryOf(p), 'How to lead:',
      '- Answer quick questions yourself. For anything that takes real work, start a task with mcp__tasmeer_multi__project_start_task instead of doing it in this chat, then end your turn: a message comes to you when a worker stops.',
      '- Write each brief so that it stands on its own, because a worker sees nothing of this chat: what you want, what done looks like, the facts, files and links it needs, and how it can check its own work. Do not prescribe every step.',
      '- Split the work so that no two workers change the same files. Use "after" when a task needs the result of another. A follow-up in the same area goes to the worker that knows it (project_message_task), not to a new one.',
      `- ${p.pc} ${p.pc === 1 ? 'works' : 'work'} on this PC at a time and ${p.cloud} in the cloud. The app queues the rest, so start all the tasks you need at once.`,
      `- Where: "pc" when a task needs this PC (the user's browsers, logins, a local database, files that are not on GitHub); "cloud" when the code is on GitHub and nothing here is needed. This project's usual place is ${p.where === 'cloud' ? 'the cloud' : 'this PC'}.${d.onGitHub(p.folder) ? '' : ' It has no GitHub remote, so what a cloud worker commits cannot reach this PC: for a change in the code use "pc", or have the cloud worker send the text in its answer.'} The user can move a task to the other place at any time, with a click on it.`,
      '- When a worker stops, look at what it made (its pull request, its files) before you believe it. If something is not right, tell the worker. Then tell the user in a few plain sentences what is finished, what they should look at, and the one thing you need from them, if any.',
      '- Bring only real decisions to the user. Never merge a pull request, publish or send anything unless the user said so in this chat.',
      '- When the user states a rule or a decision that should last ("always target main"), save it with project_remember: every later worker gets it.',
      '- Set a task to done with project_update_task once nothing is left to do on it.'].filter(Boolean).join('\n');
  }
  const REPORT_LINE = '- Begin the last message of every turn with one line, before anything else: TASK REPORT {"state":"review","note":"2 to 4 plain sentences for the user","steps":["first step","second step"],"done_steps":2,"outputs":["https://links.to/what-you-made"],"question":""}. The state is "review" (there is something to look at), "done", or "waiting" when only the user can decide (then write the question). After that line, say what you did, what you checked and saw, and what is open.';
  function briefFor(p, t, how, cwd) { // how: 'claude' (has task_report), 'plain' (GPT, Gemini), 'cloud'
    const place = how === 'cloud' ? "You are in Claude's cloud, in a fresh copy of the project." : t.copy ? `You are in ${cwd}, a copy of the project that is yours alone, on the branch ${t.copy.branch}; other workers have their own.` : `You are in ${cwd}.`;
    return [`You are a worker in the project "${p.name}" of Tasmeer Multi. Your task: ${t.title}`, t.brief, p.goal && 'The goal of the whole project: ' + p.goal, memoryOf(p),
      ['How to work:', `- ${place} Work on your own until the task is finished. Commit what you change${how === 'cloud' || t.copy ? '; when the task calls for it, push your branch and open a pull request' : ' only if the task asks for it'}. Never merge one, and publish nothing.`,
        "- Check your own work end to end before you call it finished: run it, look at it, try to break it. If the project has a skill called verify, use it.",
        how === 'claude' ? '- Keep your task up to date for the user with mcp__tasmeer_multi__task_report: your steps when you know them, done_steps after each one, "waiting" with the question when only the user can decide, and at the end "review" (there is something to look at) or "done", with a note of 2 to 4 plain sentences and links to what you made. Your last message goes to the lead of the project: what you did, what you checked and saw, what is open.' : REPORT_LINE].join('\n')].filter(Boolean).join('\n\n');
  }
  // News for the lead: one message for everything that stopped while it was busy, and a next one when that is full.
  function tellLead(p, t, reply) {
    if (!p.leadKey) return;
    const text = [`Task "${t.title}" (${t.id}): ${SAID[t.state]}.`, t.note, t.question && 'It asks: ' + t.question, ...(t.outputs || []).map((o) => `- ${o.label}: ${o.url || o.file}`), reply && reply !== t.note ? 'Its last message:\n' + clip(reply, 3000) : ''].filter(Boolean).join('\n');
    const open = d.waiting(p.leadKey).filter((x) => x.project === p.id).pop();
    if (open && open.prompt.length + text.length < NEWS) { open.prompt += '\n\n' + text; d.touchQueue(p.leadKey); return; }
    d.tellChat(p.leadKey, { prompt: `[Tasmeer Multi: news from the workers of your project "${p.name}". Look at what they made, then go on: tell a worker what to fix, start what comes next, or tell the user.]\n\n${text}`, by: 'chat', from: { key: t.where === 'cloud' ? '' : t.key, title: t.title }, hop: 0, reportBack: false, message: '', project: p.id });
  }

  // ---------- words that wait ----------
  // They stand in the task: say = { text, by: 'you' | 'lead', typed }. What the user typed is never lost: it is sent, or it is kept, shown,
  // and "Go on" sends it. Where the user's and the lead's words meet, it is said which are whose.
  const fromLead = (p, words) => `[Tasmeer Multi: message from the lead of your project "${p.name}"]\n\n${words}`; const USER = '[Tasmeer Multi: the user adds]\n\n';
  function joined(p, old, words, by, typed) {
    if (!old) return { text: words, by, typed: !!typed }; if (old.by === by) return { text: old.text + '\n\n' + words, by, typed: !!(old.typed || typed) };
    return by === 'you' ? { text: fromLead(p, old.text) + '\n\n' + USER + words, by, typed: !!typed } : { text: old.text + '\n\n' + fromLead(p, words), by: 'you', typed: !!old.typed };
  }
  const adds = (p, s) => (s ? '\n\n' + clip(s.by === 'lead' ? fromLead(p, s.text) : s.text.startsWith('[Tasmeer Multi: ') ? s.text : USER + s.text, 12000) : ''); // in the first message at the place a task moves to
  const back = (t) => (t.moving && !starting.has(t.id) ? { where: t.moving, moving: '', teleport: false, handover: '' } : {}); // a move that has not happened yet is taken back

  // ---------- starting ----------
  // Everything that sets a worker to work goes through the queue: a new task, words to one that rests, a move to the other place. So the
  // places and the memory hold for all of them. What a queued task is to do when its turn comes stands in it: say (words for it), teleport
  // (come back from the cloud), handover (go on in the cloud); with none of them it begins with its brief. moving: where it comes from.
  function fail(p, t, text) {
    const g = going.get(t.id); const told = g ? g.waits : ''; if (g) g.error = text; going.delete(t.id); step.delete(t.id); asking.delete(t.id); const from = store.task(p.id, t.id) && t.moving; const s = t.say; const keep = !(s && s.typed) ? null : g && g.box ? g.box.before || null : s; // a move that did not work: it is still where it was
    const note = from ? `It could not be brought ${from === 'cloud' ? 'to this PC' : "to Claude's cloud"}: ${text}` : s ? 'The message could not be sent: ' + text : text;
    const now = patch(p, t, { state: 'waiting', note, app: true, say: keep, first: false, teleport: false, handover: '', moving: '', ...(from ? { where: from } : {}) });
    if (now) { notify(p, now, (from || s ? '' : 'could not start: ') + clip(note, 160)); if (!told && !from && !(s && s.by === 'you')) tellLead(p, now, ''); } setTimeout(pump, 0); return { error: text }; // the lead hears of it when nobody waited for the answer
  }
  function pump() { // starts what may start now, in every project
    let freeMb = d.freeMb(); const jobs = []; const all = store.list().filter((p) => !p.archivedAt); let busyPc = 0; for (const p of all) for (const t of p.tasks) if (t.state === 'working' && t.where !== 'cloud') busyPc += 1; // this PC's places count for all projects together
    for (const p of all) {
      const n = rules.next(p, { freeMb, busyPc });
      for (const t of p.tasks) { const w = n.why[t.id] || ''; if (w !== (why.get(t.id) || '')) { if (w) why.set(t.id, w); else why.delete(t.id); push(); } }
      for (const t of n.start) { if (t.where !== 'cloud') { freeMb -= rules.NEED_MB; busyPc += 1; } patch(p, t, { state: 'working', first: false }); const g = begin(t); g.work = Promise.resolve().then(() => launch(p, t, g)).catch((e) => (mine(t, g) ? fail(p, t, 'It could not start: ' + (e && e.message || e)) : null)); jobs.push(g.work); } // (a moment later, so that whoever asked can say that they wait for the answer)
    }
    return Promise.all(jobs);
  }
  async function launch(p, t, g) {
    if (!mine(t, g)) return { error: 'It was stopped.' }; if (!t.say || t.moving) return t.where === 'cloud' ? launchCloud(p, t, g) : launchHere(p, t, g);
    const s = t.say; const r = await deliver(p, t, s.text, s.by); if (!r.error && t.say === s) patch(p, t, { say: null }); if (!mine(t, g)) return r;
    if (r.error) return fail(p, t, r.error); going.delete(t.id); return r;
  }
  async function launchHere(p, t, g) {
    const lead = d.lead(p.leadKey); if (!lead) return fail(p, t, 'The lead chat of the project is gone, so nothing says how this worker should run. Right-click another Claude chat and choose to lead this project with it.');
    const acct = (t.accountId && d.account(t.accountId)) || d.roomy(lead.acct); let cwd = t.copy ? t.copy.path : p.folder;
    if (!t.copy && t.own && d.isRepo(p.folder)) {
      step.set(t.id, 'Makes a copy of the project of its own'); push(); const made = await (copies = copies.catch(() => {}).then(() => (g.stopped ? { error: 'It was stopped.' } : d.prepareCopy(p.folder, t.title)))); // one after the other: git locks the project meanwhile
      if (!made.error) { patch(p, t, { copy: { path: made.path, branch: made.branch } }); cwd = made.path; } if (!mine(t, g)) return { error: 'It was stopped.' }; if (made.error) return fail(p, t, made.error); // (a copy that came after a stop is kept for when it goes on)
    }
    const same = acct.engine === lead.acct.engine; const now = store.task(p.id, t.id); const home = !!t.teleport; const s = home ? t.say : null;
    const newChat = { accountId: acct.id, cwd, mode: lead.mode || 'edit', model: t.model || (same ? lead.model || '' : ''), effort: t.effort || (same ? lead.effort || '' : ''), speed: same ? lead.speed || '' : '', title: t.title, ...(home ? { teleport: t.cloudId } : {}) };
    step.set(t.id, 'Starting'); const st = d.startRun('new:' + Math.random().toString(36).slice(2, 10), home ? BACK + adds(p, s) : briefFor(p, now, acct.engine === 'claude' ? 'claude' : 'plain', cwd), { newChat, from: { key: p.leadKey, title: p.name }, hop: 0, reportBack: false, message: t.title, task: { pid: p.id, tid: t.id }, stay: !!t.accountId });
    if (st.error) return fail(p, t, st.error); g.entry = st.entry; g.took = s; patch(p, t, { accountId: acct.id }); d.keyOf(st.entry).then((key) => { if (key) named(st.entry, key); }); return { ok: true };
  }
  // The worker's chat got its real name (its history file is there): from now on the task has a chat. It may come late, even after
  // that start was stopped and a newer one took its place: then the newer one keeps the task.
  function named(entry, key) {
    const w = at(entry); if (!w || !key || w.t.key === key || w.t.where !== 'pc') return; const g = going.get(w.t.id);
    if (g ? g.entry !== entry : (dropped.has(entry) && w.t.key) || (w.t.keys || []).includes(key)) return;
    if (g) g.key = key; patch(w.p, w.t, { key, teleport: false, moving: '', ...(g && g.took && g.took === w.t.say ? { say: null } : {}) });
  }
  const cloudAccount = (p, t) => { const own = t.accountId && d.account(t.accountId); const lead = d.lead(p.leadKey); return [own, lead && lead.acct, d.account('claude')].find((a) => a && a.engine === 'claude' && !a.byok) || null; };
  const NO_LOGIN = 'A cloud worker is on claude.ai for everyone who signs in with its login. Name the login that only you use first: the switch "This PC" in the message box of any chat. Until then its workers run on this PC.'; // (Dec 29, 2026: src/cloudhub.js)
  const yes = async (message, detail, ok) => (await d.dialog({ type: 'question', buttons: ['No', ok], defaultId: 0, cancelId: 0, noLink: true, message, detail })) === 1;
  function askUser(kind, x) { // what Claude Code asks before a cloud session: only the user answers it
    const name = path.basename((x && x.folder) || '') || 'this project';
    return kind === 'upload' ? yes(`Upload "${name}" to Claude's cloud?`, "Claude's cloud cannot fetch it from GitHub (it is not there, or Claude's GitHub app has no access to it), so Claude Code would upload it instead: its history, commits that are not pushed, and changes to files git knows. Claude Code remembers a yes for this project.", 'Yes, upload it')
      : yes(`Do you trust the project "${name}"?`, 'Claude Code asks this once for each folder and login, because files in a project can run code without asking. It is the folder ' + ((x && x.folder) || '') + '.', 'Yes, I trust it');
  }
  async function launchCloud(p, t, g) {
    const acct = d.cloudLogin(); if (!acct) return fail(p, t, NO_LOGIN); const lead = d.lead(p.leadKey);
    if (!p.cloudOk && (!lead || lead.mode !== 'full')) { // in the cloud nobody is asked before a command: more than an Ask or Edit chat may do here
      if (!await yes(`Let the workers of "${p.name}" run in Claude's cloud?`, "There a worker runs commands without asking you first: on a machine of Claude's, on a copy of the project, not on this PC. You are asked once for this project, because its lead chat may not do that here.", 'Yes, let them')) return mine(t, g) ? fail(p, t, "You said no to workers in Claude's cloud for this project.") : { error: 'It was stopped.' };
      store.update(p.id, { cloudOk: true }); if (!mine(t, g)) return { error: 'It was stopped.' };
    }
    const cwd = t.copy ? t.copy.path : p.folder; const s = t.say; const more = adds(p, s); const text = clip(t.handover || briefFor(p, t, 'cloud', cwd), 28000 - more.length) + more; step.set(t.id, "Starting in Claude's cloud"); push();
    starting.add(t.id); let r; try { r = await d.cloud.start({ env: d.envFor(acct), cwd, text, ask: (kind, x) => (g.stopped ? false : askUser(kind, x)) }); } finally { starting.delete(t.id); }
    if (r.id) patch(p, t, { cloudId: r.id, cloudUrl: r.url, cloudLast: '', cloudSaid: '', accountId: acct.id, teleport: false, handover: '', moving: '', ...(t.say === s ? { say: null } : {}), ...(!mine(t, g) && t.state === 'waiting' ? { app: true, note: 'Its cloud session had already started when you stopped it, so it is at work there. The app does not watch it: "Go on" takes it up again, and its own page can stop it.' } : {}) });
    if (!mine(t, g)) return { error: 'It was stopped.' }; if (r.error) return fail(p, t, r.error + (r.detail ? '\n\n' + r.detail : ''));
    going.delete(t.id); step.set(t.id, "Working in Claude's cloud"); readAt.set(t.id, d.now() + 45000); push(); return { ok: true };
  }

  // ---------- a worker on this PC works, asks and stops ----------
  function taskOf(key) { const w = store.byWorker(key); return w && w.task.key === key && w.task.where === 'pc' ? { pid: w.project.id, tid: w.task.id } : null; } // not a chat it had before it moved
  const at = (entry) => { const x = entry && entry.task; const p = x && store.get(x.pid); const t = p && store.task(x.pid, x.tid); return t ? { p, t } : null; };
  function onRunStart(entry) {
    const lead = entry.project; if (lead && lead.role === 'lead' && !entry.from && !entry.schedule && !entry.woke) alone.set(lead.pid, { tasks: 0, words: 0 }); // the user wrote to the lead
    const w = at(entry); if (!w || w.t.where !== 'pc') return; said.delete(w.t.id); asking.delete(w.t.id); step.delete(w.t.id); rest.delete(w.t.id); quiet.delete(w.t.id);
    const g = going.get(w.t.id); if (g) g.entry = entry; // (its account ran out and the chat went on with another one: this run is the worker now, and its end counts)
    patch(w.p, w.t, { state: 'working', question: '', ...(entry.acct && entry.acct.id ? { accountId: entry.acct.id } : {}) });
  }
  const questionOf = (a) => { const q = a.input && Array.isArray(a.input.questions) && a.input.questions[0]; return a.kind === 'question' && q ? q.question : a.kind === 'plan' ? 'It has a plan and asks for your yes.' : a.kind === 'site' ? `May it open ${a.site}?` : `May it use ${a.tool}${a.detail ? ': ' + clip(a.detail, 300) : '?'}`; };
  function onAsk(entry) {
    const w = at(entry); if (!w || entry.done) return; const a = entry.live && entry.live.ask;
    if (!a) { if (!asking.delete(w.t.id)) return; patch(w.p, w.t, { state: 'working', question: '' }); return; }
    const q = questionOf(a); const news = !asking.has(w.t.id) || w.t.question !== q; asking.add(w.t.id); patch(w.p, w.t, { state: 'waiting', question: q, card: true }); if (news) notify(w.p, w.t, 'asks: ' + clip(q, 200));
  }
  function onStep(entry) {
    const w = at(entry); const s = entry.live && entry.live.step; if (!w || !s || /^mcp__tasmeer_multi__/.test(s.name)) return; // its own reports are not news
    let what = String(s.detail || '').replace(/^cd\s+("[^"]*"|'[^']*'|\S+)\s*(&&|;)\s*/, ''); const dir = w.t.copy && w.t.copy.path; if (dir) for (const d2 of [dir, dir.replace(/\\/g, '/')]) what = what.split(d2 + '/').join('').split(d2 + '\\').join('').split(d2).join('.'); // not the long path of its copy
    const now = clip(`${s.name.replace(/^mcp__([^_]+(?:_[^_]+)*)__/, '$1: ')} ${what}`.replace(/\s+/g, ' '), 140); if (step.get(w.t.id) !== now) { step.set(w.t.id, now); push(); }
  }
  function workerTool(entry, args) {
    const w = at(entry); if (!w) return { error: 'This chat is not a worker of a project.' }; const r = rules.cleanReport(args); if (r.state) said.set(w.t.id, r.state);
    store.report(w.p.id, w.t.id, { ...r, state: '', question: r.state === 'waiting' ? r.question : '' }); push(); // the state changes when its reply ends: until then it is at work
    return { text: 'Noted; the user sees it in the panel.' + (r.state && r.state !== 'working' ? ' Now end your turn with your last message to the lead.' : '') };
  }
  async function onRunEnd(entry, ev = {}) {
    const w = at(entry); if (!w || w.t.where !== 'pc' || (dropped.has(entry) && ev.error)) return; // (stopped, but your next words went into it and it went on: then its end counts)
    const { p, t } = w; const stopped = ev.error === 'Stopped.'; asking.delete(t.id); const g = going.get(t.id); const first = !!(g && g.entry === entry); if (g && !first) return; // the run a newer start has replaced
    if (first && t.moving && !g.key && ev.error && !stopped) { fail(p, t, ev.error); return; } if (first) { going.delete(t.id); if (g.took && g.took === t.say && !ev.error) patch(p, t, { say: null }); }
    const cwd = t.copy ? t.copy.path : ''; const changed = !cwd || ev.error ? 0 : await Promise.resolve(d.changed(cwd)).catch(() => 0); const now = store.task(p.id, t.id); if (!now || (now.state !== 'working' && !(now.state === 'waiting' && !going.has(t.id) && !stopped))) return; // stopped, done or moved meanwhile
    const end = { reported: said.get(t.id) || '', stopped, limit: !!ev.limit, error: stopped ? '' : ev.error || '', changed };
    if (d.busy(entry.key)) { rest.set(t.id, { end, answer: entry.reply }); return; } // its own helpers still work, or a next message went in: that end counts (tick sees to it if none comes)
    finish(p, t, end, entry.reply);
  }
  // Its turn is over, here or in the cloud: what it reported, where it stands now, who hears of it, and who goes next.
  function finish(p, t, end, answer) {
    rest.delete(t.id); if (!store.task(p.id, t.id)) return; const found = rules.readReport(answer); const reply = found.text;
    if (found.report) store.report(p.id, t.id, { ...found.report, state: '', outputs: found.report.outputs && found.report.outputs.filter((o) => t.where !== 'cloud' || o.kind !== 'file') }); // (a file in the cloud cannot be opened here)
    const known = new Set(t.outputs.map((o) => o.url)); const prs = [...new Set(String(answer || '').match(PRS) || [])].filter((u) => !known.has(u)); if (prs.length) store.report(p.id, t.id, { outputs: rules.cleanReport({ outputs: prs }).outputs.map((o) => ({ ...o, named: true })) }); // only mentioned: worth a look, but merging it does not finish this task
    const now = store.task(p.id, t.id); const own = !!(found.report && found.report.note) || (end.reported && now.note); const r = rules.afterRun(now, { ...end, reported: (found.report && found.report.state) || end.reported });
    const question = r.state === 'waiting' ? (found.report && found.report.question) || (end.reported === 'waiting' ? now.question : '') : '';
    const again = !!now.say && !end.stopped && !end.error; // words that waited for a place while the user wrote in its chat: they go now
    said.delete(t.id); step.delete(t.id); quiet.delete(t.id); const after = patch(p, t, { state: again ? 'queued' : r.state, first: again, app: !!r.note, note: r.note || (own ? now.note : clip(plain(reply), 500) || now.note), steps: rules.settled(now.steps, r.state), question: again ? '' : question, last: clip(reply, 3000) }); if (again) { setTimeout(pump, 0); return; }
    if (r.state === 'waiting' && !end.stopped) notify(p, after, 'waits for you: ' + clip(question || after.note, 180)); // one that is finished is the lead's to tell you
    if (!end.stopped) tellLead(p, after, reply); setTimeout(pump, 0);
  }

  // ---------- in the cloud ----------
  async function readCloud(p, t) {
    const acct = cloudAccount(p, t); const r = acct ? await d.cloud.page({ env: d.envFor(acct), id: t.cloudId, after: t.cloudLast || '', limit: 60 }) : { error: 'no account' }; const now = store.task(p.id, t.id); if (!now || now.state !== 'working' || now.where !== 'cloud') return;
    if (r.error) { const n = (misses.get(t.id) || 0) + 1; misses.set(t.id, n); if (n === 3) { step.set(t.id, 'Works in the cloud, but could not be read just now. Its own page shows it.'); push(); } if (n >= MISSES) { misses.delete(t.id); d.log(`project: a cloud worker could not be read ${n} times`); finish(p, now, { reported: '', error: 'Its cloud session could not be read for half an hour. Open its page to see how it stands.' }, ''); } return; }
    // only what came since the last look (Dec 29, 2026: its own words in full, by event id; the end it had before your message is behind it)
    misses.delete(t.id); let said = t.cloudSaid || ''; let end = ''; let tool = null; for (const x of r.rows) { if (x.who === 'end' || x.who === 'failed') { end = x.who; continue; } if (x.who !== 'result' && x.who !== 'other') end = ''; if (x.who === 'assistant') said = x.text; else if (x.who === 'tool') { tool = x; said = ''; } }
    store.patchTask(p.id, t.id, { cloudLast: r.last || t.cloudLast || '', cloudSaid: end ? '' : clip(said, 20000) }); if (r.more) readAt.set(t.id, 0);
    if (!end) { if (tool) { let i = {}; try { i = JSON.parse(tool.text); } catch { /* a cut row */ } const s = clip(`${tool.name} ${i.command || i.file_path || i.path || i.pattern || i.query || i.url || i.description || ''}`.replace(/\s+/g, ' ').trim(), 140); if (step.get(t.id) !== s) { step.set(t.id, s); push(); } } return; }
    finish(p, now, { reported: '', error: end === 'failed' ? clip(said, 400) || 'It was stopped in the cloud, or it failed there.' : '' }, end === 'failed' ? '' : said);
  }
  async function tick() {
    pump();
    for (const p of store.list()) for (const t of p.tasks) if (t.where === 'pc' && t.state === 'working') { // is something at work for it?
      const g = going.get(t.id); if ((g && !(g.entry && g.entry.done)) || d.busy(t.key)) { quiet.delete(t.id); continue; }
      if (t.key && d.waiting(t.key).length) { quiet.delete(t.id); if (step.get(t.id) !== WAITS) { step.set(t.id, WAITS); push(); } continue; } // a message for it waits in its chat's queue
      const r = rest.get(t.id); if (r) { finish(p, t, r.end, r.answer); continue; }
      const since = quiet.get(t.id) || d.now(); quiet.set(t.id, since); if (d.now() - since < 90000) continue; going.delete(t.id); finish(p, t, { reported: '', error: 'It stopped without a word.' }, '');
    }
    if (reading) return; reading = true;
    try {
      for (const p of store.list()) for (const t of p.tasks) {
        if (t.where === 'cloud' && t.state === 'working' && t.cloudId && !going.has(t.id) && d.now() >= (readAt.get(t.id) || 0)) { readAt.set(t.id, d.now() + (watched === p.id ? READ_OPEN : READ_SHUT)); await readCloud(p, t); }
        if (t.state === 'done' || p.archivedAt) continue; let news = false;
        for (const o of t.outputs) if (o.kind === 'pr' && o.state !== 'merged' && d.now() - (prAt.get(o.url) || 0) >= PR_EVERY) {
          prAt.set(o.url, d.now()); const x = await Promise.resolve(d.pr(o.url, p.folder)).catch(() => null); if (!x) continue;
          const state = String(x.state || '').toLowerCase() || 'open'; if (o.state !== state || o.checks !== (x.checks || '') || !!o.draft !== !!x.draft) { o.state = state; o.checks = x.checks || ''; o.draft = !!x.draft; news = true; }
        }
        const prs = t.outputs.filter((o) => o.kind === 'pr' && !o.named); if (news) { store.save(); push(); if (t.state === 'review' && prs.length && prs.every((o) => o.state === 'merged')) { patch(p, t, { state: 'done' }); setTimeout(pump, 0); } } // you merged what it made: nothing is left to look at
      }
    } finally { reading = false; }
  }
  d.every(tick, 15000);

  // ---------- what the user, or the lead for them, does with a task ----------
  async function deliver(p, t, words, by) { // the words go to the worker now
    if (t.where === 'cloud') {
      const acct = cloudAccount(p, t); if (!acct) return { error: 'A cloud worker needs a Claude account with a plan.' }; if (!d.cloudLogin() || d.cloudLogin().id !== acct.id) return { error: NO_LOGIN }; const n = stops.get(t.id); let r;
      sending.add(t.id); try { r = await d.cloud.send({ env: d.envFor(acct), id: t.cloudId, text: (by === 'lead' ? fromLead(p, words) : words) + REMIND }); } finally { sending.delete(t.id); push(); } if (r.error) return r;
      if (stops.get(t.id) !== n) return { ok: true }; // stopped meanwhile: its session has the words, but the app does not watch it
      step.set(t.id, "Working in Claude's cloud"); readAt.set(t.id, d.now() + 30000); patch(p, t, { state: 'working', question: '' }); return { ok: true };
    }
    const acct = t.accountId && d.account(t.accountId); const more = acct && acct.engine !== 'claude' ? REMIND : '';
    if (by === 'lead') { const r = d.tellChat(t.key, { prompt: fromLead(p, words) + more, by: 'chat', from: { key: p.leadKey, title: p.name }, hop: 0, reportBack: false, message: '' }); return r && r.error ? r : { ok: true }; }
    return d.say(t.key, words + more) === 'refused' ? { error: 'Its chat did not take the message. Open it to see why.' } : { ok: true };
  }
  async function soon(t, by, box = null) { // in the queue; when its turn came at once and it failed at once, that is the answer
    pump(); const g = going.get(t.id); if (!g) return { ok: true }; g.waits = by; g.box = box; if (!await within(g.work, QUICK())) { g.waits = ''; g.box = null; } return g.error ? { error: g.error } : { ok: true };
  }
  async function write(p, t, text, by, typed) { // by: 'you' | 'lead'; typed: the user wrote it (not a button)
    const words = String(text || '').trim(); if (!words) return { error: 'Write what it should know.' };
    if (asking.has(t.id)) { // a card is open in its chat: only the user answers it
      if (by === 'lead') return { error: `"${t.title}" waits for the user's answer to this, and only the user can give it, in the panel: ${t.question}` };
      return d.answerAsk(t.key, words) ? { ok: true } : { error: 'Answer it with the buttons above, please.' };
    }
    if (sending.has(t.id)) return { error: 'The last message is still on its way to the cloud. Try again in a moment.' };
    const id = t.where === 'cloud' ? t.cloudId : t.key; if (starting.has(t.id) || (going.has(t.id) && (t.moving || !id))) return { error: 'It is still starting. Try again in a moment.' };
    if (t.state === 'working') return deliver(p, t, words, by); // straight into what it does
    if (!id && !t.moving) { patch(p, t, { brief: t.brief + `\n\nAdded ${by === 'lead' ? 'by the lead' : 'by the user'}: ${words}`, ...(t.state === 'queued' ? {} : { state: 'queued', note: '' }) }); await within(pump(), QUICK()); return { ok: true }; } // it never began: the words go into its brief
    const waits = t.state === 'queued'; const before = t.say; patch(p, t, { say: joined(p, t.say, words, by, typed), ...(waits ? {} : { first: true, state: 'queued', question: '' }) }); return waits ? { ok: true } : soon(t, by, typed ? { before } : null);
  }
  async function move(p, t, to) {
    if (to === t.where) return { ok: true }; const works = () => t.state === 'working' || going.has(t.id) || starting.has(t.id) || sending.has(t.id) || (!!t.key && t.where === 'pc' && d.busy(t.key));
    if (t.state === 'queued' && t.moving) { patch(p, t, { ...back(t), state: t.say ? 'queued' : t.was || 'waiting', first: !!t.say }); await within(pump(), QUICK()); return { ok: true }; } // it still waited to go there: it stays where it was
    if (t.state === 'queued' && !t.say && !t.key && !t.cloudId) { patch(p, t, { where: to }); await within(pump(), QUICK()); return { ok: true }; }
    if (works()) return { error: t.where === 'cloud' ? 'It is working in the cloud right now. Wait until its turn is over, then bring it here.' : 'It is working right now. Stop it first, or wait until it is done.' };
    if (to === 'cloud') {
      if (!t.copy || !d.isRepo(p.folder)) return { error: 'It has no copy of its own with a branch, so there is nothing the cloud could go on from. Ask the lead to start a new task in the cloud.' }; if (!d.cloudLogin()) return { error: NO_LOGIN }; if (!cloudAccount(p, t)) return { error: 'A cloud worker needs a Claude account with a plan.' };
      const ok = await d.dialog({ type: 'question', buttons: ['Cancel', 'Push and move it'], defaultId: 1, cancelId: 0, noLink: true, message: `Go on with "${t.title}" in Claude's cloud?`, detail: `What it has done so far is committed on its branch ${t.copy.branch} and pushed to GitHub, and a new cloud session goes on from there. The chat on this PC stays as it is.` });
      if (ok !== 1) return { cancelled: true }; if (works()) return { error: 'It began to work again meanwhile. Stop it first, or wait until it is done.' }; const pushed = await d.pushBranch(t.copy.path, 'Work so far: ' + t.title); if (pushed.error) return { error: 'The branch could not be pushed: ' + pushed.error };
      if (works()) return { error: 'It began to work again while its branch was pushed, so it stays on this PC. Stop it first, or wait until it is done.' };
      const handover = [`You take over a task that was begun on the user's PC. Its work so far is on the branch ${pushed.branch || t.copy.branch}, which is checked out here.`, briefFor(p, t, 'cloud', ''), t.steps.length ? 'Its steps so far:\n' + t.steps.map((s) => `- [${s.done ? 'x' : ' '}] ${s.text}`).join('\n') : '', t.last ? 'The last message of the worker before you:\n' + clip(t.last, 3000) : '', 'Look at what is there (git log, git diff against the main branch), then go on with what is left.'].filter(Boolean).join('\n\n');
      patch(p, t, { where: 'cloud', handover, moving: 'pc', was: t.state === 'queued' ? '' : t.state, first: true, state: 'queued', question: '' });
    } else patch(p, t, { where: 'pc', key: '', teleport: true, moving: 'cloud', was: t.state === 'queued' ? '' : t.state, first: true, state: 'queued', question: '' });
    return soon(t, 'you');
  }
  async function act(pid, tid, what, arg) {
    const p = store.get(pid); const t = p && store.task(pid, tid); if (!t) return { error: 'That task is gone.' }; const works = t.state === 'working' || going.has(t.id) || starting.has(t.id) || sending.has(t.id) || (t.where === 'pc' && !!t.key && d.busy(t.key));
    if (what === 'reply') return write(p, t, arg, 'you', true); if (what === 'verify') return write(p, t, VERIFY, 'you'); if (what === 'move') return move(p, t, arg === 'cloud' ? 'cloud' : 'pc');
    if (what === 'go-on') { if (!t.say || t.state !== 'waiting' || starting.has(t.id) || sending.has(t.id)) return write(p, t, GO_ON, 'you'); patch(p, t, { first: true, state: 'queued', question: '' }); return soon(t, 'you'); } // with words that were not sent yet, it goes on with them
    if (what === 'stop') {
      const cloud = t.where === 'cloud'; const begun = going.has(t.id); let say = t.say && t.say.typed ? t.say : null;
      if (!cloud && t.key) for (const x of d.takeQueue(t.key, (m) => !m.schedule && (m.by === 'you' || (m.from && m.from.key === p.leadKey)))) if (x.by === 'you' && !x.moved) say = joined(p, say, x.prompt, 'you', true); // what still waits in its chat would start it again
      patch(p, t, { state: 'waiting', say, first: false, app: true, note: cloud && t.cloudId ? 'The app does not watch it any more. Its session may still be at work: its own page can stop it.' : 'You stopped it.', question: '', ...(begun ? {} : back(t)) }); const inTime = halt(t); rest.delete(t.id); step.delete(t.id); asking.delete(t.id);
      if (!inTime && !cloud && t.key && d.busy(t.key)) { const e = d.runOf(t.key); if (e) dropped.add(e); d.stopRun(t.key); } // (never twice: to the engine a second stop means kill)
      setTimeout(pump, 0); return { ok: true, ...(cloud && t.cloudUrl && !begun ? { url: t.cloudUrl } : {}) };
    }
    if (what === 'done' || what === 'reopen') { if (works && t.where === 'pc') return { error: 'It is still working. Stop it first.' }; halt(t); step.delete(t.id); patch(p, t, { state: what === 'done' ? 'done' : 'review', question: '', say: null, first: false, ...back(t) }); await within(pump(), QUICK()); return { ok: true }; }
    if (what === 'remove') { if (works) return { error: 'It is still working. Stop it first.' }; store.removeTask(pid, tid); push(); await within(pump(), QUICK()); return { ok: true }; } // its chat, copy and branch stay
    return { error: 'Unknown: ' + what };
  }

  // ---------- the lead's tools ----------
  const find = (p, ref) => { const r = String(ref || '').trim().toLowerCase(); const named = p.tasks.filter((t) => t.title.toLowerCase() === r); return p.tasks.find((t) => t.id === r) || (named.length === 1 ? named[0] : null); };
  const lineOf = (t) => [`- "${t.title}" (${t.id}): ${SAID[t.state]}${t.where === 'cloud' ? ', in the cloud' : ''}`, t.state === 'queued' ? why.get(t.id) : step.get(t.id), t.question && 'asks: ' + t.question, t.note && clip(t.note, 300), ...t.outputs.map((o) => o.url || o.file)].filter(Boolean).join('. ').replace(/\.\. /g, '. ');
  async function leadTool(entry, name, args = {}) {
    const p = entry.project && store.get(entry.project.pid); if (!p) return { error: 'This chat does not lead a project.' };
    if (!p.leadKey) { const key = await d.keyOf(entry); if (key && !p.leadKey) store.setLead(p.id, key); } // its very first reply: the chat gets its name now
    if (name === 'project_tasks') return { text: p.tasks.length ? p.tasks.map(lineOf).join('\n') : 'No tasks yet.' };
    if (name === 'project_remember') { const r = store.remember(p.id, args.line); push(); return r.error ? r : { text: 'The project remembers it, and every later worker gets it.' }; }
    if ((entry.p && entry.p.mode) === 'ask') return { error: 'This chat is in "Ask only" mode, so it may not set workers to work. Tell the user what you wanted to start instead.' };
    const n = alone.get(p.id) || { tasks: 0, words: 0 }; alone.set(p.id, n);
    if (name === 'project_start_task') {
      if (n.tasks >= ALONE) return { error: `You started ${ALONE} tasks since the user last wrote. Tell the user where things stand, and go on when they answer.` };
      const where = args.where === 'cloud' || args.where === 'pc' ? args.where : p.where; if (where === 'cloud' && !d.isRepo(p.folder)) return { error: 'A cloud worker needs a project that is in git, and this folder is not. Start it with where "pc".' };
      const acct = args.account ? d.account(args.account) : null; if (args.account && !acct) return { error: `No account "${args.account}".` }; if (acct && acct.engine !== 'claude' && acct.engine !== 'codex') return { error: 'Gemini cannot be told which folder to work in, so it cannot be a worker. Use a Claude or a Codex account.' };
      const wanted = Array.isArray(args.after) ? args.after : []; const lost = wanted.find((x) => !find(p, x)); if (lost !== undefined) return { error: `No task "${lost}" to wait for. The tasks are:\n${p.tasks.map(lineOf).join('\n') || 'none'}` };
      const r = store.addTask(p.id, { title: args.title, brief: args.brief, steps: args.steps, where, accountId: acct ? acct.id : '', model: args.model, effort: args.effort, own: args.own_copy !== false, after: wanted.map((x) => find(p, x).id) }); if (r.error) return r;
      n.tasks += 1; push(); pump(); const g = going.get(r.task.id); let quick = true; if (g) { g.waits = 'lead'; quick = await within(g.work, QUICK()); if (!quick) g.waits = ''; } const t = store.task(p.id, r.task.id);
      if (t.state === 'queued') return { text: `"${t.title}" (${t.id}) is queued. ${why.get(t.id) || ''}` }; if (t.state === 'waiting' && quick) return { error: `"${t.title}" (${t.id}) could not start: ${t.note}` };
      if (!quick) return { text: `"${t.title}" (${t.id}) is being set up; that can take some minutes. A message comes to you when it stops, or when it cannot start. Do not start it again.` };
      return { text: `Started "${t.title}" (${t.id}) ${t.where === 'cloud' ? "in Claude's cloud" : 'on this PC'}${t.copy ? `, in a copy of its own on the branch ${t.copy.branch}` : ''}. A message comes to you when it stops, so end your turn when nothing else is left to start.` };
    }
    const t = find(p, args.task); if (!t) return { error: `No task "${args.task}". The tasks are:\n${p.tasks.map(lineOf).join('\n') || 'none'}` };
    if (name === 'project_message_task') { if (n.words >= TALK) return { error: `You wrote ${TALK} messages to workers since the user last wrote. Tell the user where things stand, and go on when they answer.` }; const r = await write(p, t, args.message, 'lead'); if (!r.error) n.words += 1; return r.error ? r : { text: `Sent to the worker of "${t.title}". A message comes to you when it stops.` }; }
    if (name === 'project_update_task') {
      const r = rules.cleanReport({ state: args.state, note: args.note, steps: args.steps }); if (args.state && !['done', 'review', 'waiting'].includes(r.state)) return { error: 'The state can be done, review or waiting.' };
      if (r.state && (t.state === 'working' || going.has(t.id) || (t.where === 'pc' && t.key && d.busy(t.key)))) return { error: 'It is still working. A message comes to you when it stops.' };
      if (r.state && t.say && t.say.typed) return { error: `The user wrote to the worker of "${t.title}", and that message was not sent yet. Leave its state as it is.` }; if (r.state && t.moving) return { error: `The user is moving "${t.title}" to the other place. Leave its state as it is.` };
      if (r.state) patch(p, t, { say: null, first: false, card: false }); store.report(p.id, t.id, { ...r, question: '' }); if (args.title) store.patchTask(p.id, t.id, { title: clip(String(args.title).replace(/\s+/g, ' '), 120) }); push(); await pump(); return { text: 'Updated.' };
    }
    return { error: 'Unknown tool: ' + name };
  }

  // ---------- the window's calls ----------
  d.handle('projects', () => view());
  d.handle('project-create', (_e, x) => { const r = store.create(x); if (r.error) return r; if (x.leadKey) { const l = store.setLead(r.project.id, x.leadKey); if (l.error) { store.remove(r.project.id); return l; } } push(); return { id: r.project.id }; });
  d.handle('project-update', (_e, pid, x) => { const r = store.update(pid, x); push(); pump(); return r.error ? r : { ok: true }; });
  d.handle('project-remove', (_e, pid) => { const p = store.get(pid); if (p && p.tasks.some((t) => t.state === 'working')) return { error: 'Some of its workers are still working. Stop them first.' }; store.remove(pid); push(); return { ok: true }; });
  d.handle('project-lead', (_e, pid, key) => { const r = store.setLead(pid, key); push(); return r.error ? r : { ok: true }; });
  d.handle('project-remember', (_e, pid, line) => { const r = store.remember(pid, line); push(); return r.error ? r : { ok: true }; });
  d.handle('project-forget', (_e, pid, id) => { store.forget(pid, id); push(); return { ok: true }; });
  d.handle('project-watch', (_e, pid) => { watched = String(pid || ''); const p = watched && store.get(watched); if (p) for (const t of p.tasks) if (t.where === 'cloud' && t.state === 'working' && (readAt.get(t.id) || 0) > d.now() + READ_OPEN) readAt.set(t.id, d.now() + 5000); return true; });
  d.handle('project-task', (_e, pid, tid, what, arg) => act(String(pid), String(tid), String(what), arg));

  return { leadTool, workerTool, named, leadNote, facts, taskOf, view, push, pump, onRunStart, onAsk, onStep, onRunEnd,
    // the project a chat leads: its role goes to its runs (tools and note)
    partOf(key, { fresh, projectId, task }) {
      if (task) return { role: 'worker', ...task }; if (fresh) return projectId && store.get(projectId) ? { role: 'lead', pid: projectId } : null;
      const w = taskOf(key); if (w) return { role: 'worker', ...w }; const p = store.byLead(key); return p ? { role: 'lead', pid: p.id } : null;
    },
    adopt(pid, key) { const p = store.get(pid); if (p && !p.leadKey) { store.setLead(pid, key); d.nameChat(key, p.name); push(); } }, // a new chat that leads a project has its name
    // The app starts: what worked here when it was closed does not work any more; the cloud went on.
    started() {
      for (const p of store.list()) for (const t of p.tasks) {
        const cut = (note) => store.patchTask(p.id, t.id, { state: 'waiting', card: false, question: '', app: true, note, ...back(t) }); // (a move that was cut off: it is still where it was)
        if (t.state === 'working' && t.where === 'cloud' && t.cloudId && !t.moving) { if (t.say) cut(t.say.typed ? 'The app was closed while your message was on its way, so it may have arrived: its own page shows it. "Send it" sends it again.' : 'The app was closed while a message from the lead was on its way. "Go on" sends it again.'); }
        else if (t.state === 'working' && !(t.key && d.busy(t.key))) cut('The app was closed while it worked. Click "Go on", or write to it.');
        else if (t.state === 'waiting' && t.card) cut('The app was closed while it waited for your answer. Click "Go on", and it asks again.');
      }
      push();
    },
    again() { lastSent = ''; push(); }, // a phone that reconnects gets the whole picture
    stop() { clearTimeout(timer); for (const g of going.values()) g.stopped = true; going.clear(); d.cloud.stop(); try { store.saveNow(); } catch { /* the last saved state stands */ } } };
}
module.exports = { createProjHub, SAID };
