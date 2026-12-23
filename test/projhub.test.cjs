// Projects, the hub's side (Dec 24, 2026; src/projhub.js) in a made-up world: chats, accounts and the cloud are stand-ins that record
// what they were asked to do. The rules themselves are tested in projects.test.cjs, the real hub in hub-projects.test.cjs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createProjects } = require('../src/projects.js');
const { createProjHub } = require('../src/projhub.js');

const tick = (ms = 5) => new Promise((r) => { setTimeout(r, ms); });
function world(over = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-projhub-')); let n = 0; let id = 0;
  const w = { t: 1e12, dir, handlers: {}, sent: [], runs: new Map(), started: [], queued: {}, told: [], notes: [], cloudCalls: [], free: 9000, repo: true, changed: 0, answer: 1, dialogs: [], prs: {}, said: [], ticks: [], raw: '', opened: [] };
  const main = { id: 'main-claude', engine: 'claude' }; const accts = { claude: main, 'main-claude': main, second: { id: 'second', engine: 'claude' }, codex: { id: 'cx', engine: 'codex' }, cx: { id: 'cx', engine: 'codex' } };
  w.store = createProjects({ dir: () => dir, now: () => (w.t += 10), newId: () => 'i' + (id += 1) });
  w.d = { store: w.store, now: () => w.t, send: (c, x) => w.sent.push([c, JSON.parse(JSON.stringify(x === undefined ? null : x))]), handle: (c, f) => { w.handlers[c] = (...a) => f(null, ...a); }, every: (f, ms) => w.ticks.push([ms, f]),
    startRun(key, prompt, opts) { if (w.refuse) return { error: w.refuse }; const entry = { key: key.startsWith('new:') ? 'claude:w' + (n += 1) : key, prompt, opts, acct: accts[opts.newChat ? opts.newChat.accountId : 'main-claude'], live: {}, reply: '', from: opts.from || null }; entry.task = opts.task || null; w.runs.set(entry.key, entry); w.started.push(entry); w.hub.onRunStart(entry); return { entry }; },
    keyOf: async (e) => e.key, tellChat(key, item) { (w.queued[key] = w.queued[key] || []).push(item); return {}; }, waiting: (key) => w.queued[key] || [], touchQueue() {}, busy: (key) => w.runs.has(key), stopRun(key) { const e = w.runs.get(key); if (e) w.end(e, { error: 'Stopped.' }); }, say(key, text) { w.said.push([key, text]); const e = w.d.startRun(key, text, { task: w.hub.taskOf(key) }); return e.error ? 'refused' : 'sent'; },
    lead: () => ({ acct: main, mode: 'full', model: 'opus', effort: 'max' }), account: (r) => accts[r] || null, roomy: (a) => (a.id === 'main-claude' && w.roomy ? accts.second : a), label: (a) => a.id, onGitHub: () => w.github !== false, nameChat: (k, name) => { w.named = [k, name]; }, prepareCopy: async (f, title) => (w.copyError ? { error: w.copyError } : { path: path.join(dir, 'copy-' + title.replace(/\W+/g, '-')), branch: 'tm/' + title.replace(/\W+/g, '-').toLowerCase() }), isRepo: () => w.repo, changed: async () => w.changed,
    pushBranch: async (cwd) => (w.pushError ? { error: w.pushError } : { branch: 'tm/x' }), pr: async (url) => w.prs[url] || null, envFor: () => ({}), dialog: async (x) => { w.dialogs.push(x); return w.answer; }, notify: (x) => w.notes.push(x), looking: () => !!w.looking, show() {}, open: (o) => w.opened.push(o), freeMb: () => w.free, log() {},
    cloud: { start: async (o) => { w.cloudCalls.push(['start', o.text]); if (w.ask && !(await o.ask(w.ask, { folder: o.cwd }))) return { error: 'You said no, so no cloud session was started.' }; return w.cloudError ? { error: w.cloudError } : { id: 'session_1', url: 'https://claude.ai/code/session_1', title: 't' }; }, send: async (o) => { w.cloudCalls.push(['send', o.text]); return { ok: true, url: 'u' }; }, read: async () => { w.cloudCalls.push(['read']); return w.raw ? { raw: w.raw } : { error: 'no' }; }, stop() {} }, ...over };
  w.hub = createProjHub(w.d); w.p = w.store.create({ name: 'Site list', goal: 'A shorter list', folder: dir }).project; w.store.setLead(w.p.id, 'claude:lead');
  w.leadEntry = { key: 'claude:lead', p: { mode: 'full' }, project: { role: 'lead', pid: w.p.id } };
  w.lead = async (name, args) => { const r = await w.hub.leadTool(w.leadEntry, name, args); await tick(); return r; };
  w.end = async (e, ev = {}) => { w.runs.delete(e.key); w.hub.onRunEnd(e, ev); await tick(); }; w.task = (i) => w.store.get(w.p.id).tasks[i]; w.pass = async (ms) => { w.t += ms; for (const [, f] of w.ticks) await f(); await tick(); };
  w.done = () => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); return w;
}
const start = (w, title, more) => w.lead('project_start_task', { title, brief: 'Do ' + title, ...more });

test('the lead starts three tasks: two work at once, the third goes when a place is free', async () => {
  const w = world(); try {
    const r = await start(w, 'One', { steps: ['a', 'b'] }); assert.match(r.text, /Started "One"/); await start(w, 'Two'); const q = await start(w, 'Three'); assert.match(q.text, /queued.*Waits for a free place/s);
    assert.deepEqual(w.store.get(w.p.id).tasks.map((t) => t.state), ['working', 'working', 'queued']); assert.equal(w.started.length, 2);
    const e = w.started[0]; assert.equal(e.opts.newChat.title, 'One'); assert.equal(e.opts.newChat.mode, 'full'); assert.match(e.opts.newChat.cwd, /copy-One/, 'in a copy of its own'); assert.equal(w.task(0).copy.branch, 'tm/one'); assert.equal(w.task(0).key, 'claude:w1');
    assert.match(e.prompt, /Do One/); assert.match(e.prompt, /A shorter list/); assert.match(e.prompt, /task_report/); assert.match(e.prompt, /never merge/i);
    e.reply = 'All good.'; await w.end(e); assert.equal(w.task(0).state, 'done'); assert.equal(w.task(2).state, 'working'); assert.equal(w.started.length, 3);
  } finally { w.done(); }
});

test('a worker reports: the panel follows, and the lead is told once, in one message while it is busy', async () => {
  const w = world(); try {
    await start(w, 'One'); await start(w, 'Two'); const [a, b] = w.started; w.hub.workerTool(a, { state: 'working', note: 'Reading.', steps: [['Read', true], ['Cut', false]] }); assert.equal(w.task(0).note, 'Reading.'); assert.equal(w.task(0).state, 'working');
    w.hub.workerTool(a, { state: 'review', note: 'The list is shorter.', steps: [['Read', true], ['Cut', true]], outputs: ['https://github.com/a/b/pull/7'] }); assert.equal(w.task(0).state, 'working', 'still at work until its reply ends'); a.reply = 'Done, see the PR.'; await w.end(a);
    assert.equal(w.task(0).state, 'review'); assert.equal(w.task(0).outputs[0].kind, 'pr'); b.reply = 'Second one done.'; await w.end(b);
    const q = w.queued['claude:lead']; assert.equal(q.length, 1, 'one message'); assert.match(q[0].prompt, /"One".*ready for review.*The list is shorter\..*pull\/7.*"Two".*done.*Second one done\./s); assert.equal(q[0].hop, 0);
    assert.deepEqual(w.notes, [], 'the lead tells the user, not each worker'); assert.deepEqual(w.task(0).steps.map((s) => s.done), [true, true]);
  } finally { w.done(); }
});

test('a question from a worker is "waiting on you", with the words of the question; answered, it works again', async () => {
  const w = world(); try {
    await start(w, 'One'); const e = w.started[0]; e.live.ask = { kind: 'question', input: { questions: [{ question: 'Which list, A or B?' }] } }; w.hub.onAsk(e); assert.equal(w.task(0).state, 'waiting'); assert.equal(w.task(0).question, 'Which list, A or B?'); assert.ok(w.notes.some((x) => /Which list/.test(x.body)));
    e.live.ask = null; w.hub.onAsk(e); assert.equal(w.task(0).state, 'working'); assert.equal(w.task(0).question, '');
    e.live.ask = { kind: 'permission', tool: 'Bash', detail: 'npm test' }; w.hub.onAsk(e); assert.match(w.task(0).question, /May it use Bash: npm test/);
  } finally { w.done(); }
});

test('what a worker does right now is said without the long path of its copy, and its own reports are no news; an answer that is only code is no note', async () => {
  const w = world(); try {
    await start(w, 'One', { steps: ['a', 'b'] }); const e = w.started[0]; const dir = w.task(0).copy.path; const now = async (name, detail) => { e.live.step = { name, detail }; w.hub.onStep(e); await tick(80); return w.sent.filter(([c]) => c === 'projects').pop()[1][0].tasks[0].step; };
    assert.equal(await now('Bash', `cd "${dir}" && npm test`), 'Bash npm test'); assert.equal(await now('Edit', path.join(dir, 'src', 'a.js')), 'Edit ' + path.join('src', 'a.js')); assert.equal(await now('mcp__tasmeer_multi__task_report', ''), 'Edit ' + path.join('src', 'a.js')); assert.equal(await now('mcp__claude_ai_Gmail__search', 'x'), 'claude_ai_Gmail: search x');
    w.hub.workerTool(e, { done_steps: 1 }); assert.deepEqual(w.task(0).steps.map((s) => s.done), [true, false]); e.reply = '```md\n# Title\nlong text\n```\nThat is the whole file.'; await w.end(e); assert.equal(w.task(0).note, 'That is the whole file.');
  } finally { w.done(); }
});

test('an error, a stop and a restart of the app all end in "waiting on you", and going on is one click', async () => {
  const w = world(); try {
    await start(w, 'One'); await w.end(w.started[0], { error: 'API error 500' }); assert.equal(w.task(0).state, 'waiting'); assert.match(w.task(0).note, /API error 500/);
    await w.handlers['project-task'](w.p.id, w.task(0).id, 'go-on'); assert.equal(w.task(0).state, 'working'); assert.match(w.said[0][1], /Carry on/); await w.handlers['project-task'](w.p.id, w.task(0).id, 'stop'); await tick(); assert.equal(w.task(0).note, 'You stopped it.');
    w.store.patchTask(w.p.id, w.task(0).id, { state: 'working' }); w.runs.clear(); w.hub.started(); assert.equal(w.task(0).state, 'waiting'); assert.match(w.task(0).note, /app was closed/);
  } finally { w.done(); }
});

test('the user writes to a worker from the panel: it works again, and the lead hears how it ended', async () => {
  const w = world(); try {
    await start(w, 'One'); w.started[0].reply = 'x'; await w.end(w.started[0]); w.queued = {}; const r = await w.handlers['project-task'](w.p.id, w.task(0).id, 'reply', 'Also the footer, please.'); assert.ok(r.ok); assert.deepEqual(w.said[0], ['claude:w1', 'Also the footer, please.']); assert.equal(w.task(0).state, 'working');
    const e = w.runs.get('claude:w1'); e.reply = 'Footer too.'; await w.end(e); assert.match(w.queued['claude:lead'][0].prompt, /Footer too/);
    await start(w, 'Two'); await start(w, 'Three'); await start(w, 'Four'); const four = w.store.get(w.p.id).tasks.find((t) => t.title === 'Four'); assert.equal(four.state, 'queued'); await w.handlers['project-task'](w.p.id, four.id, 'reply', 'Use blue.'); assert.match(w.store.task(w.p.id, four.id).brief, /Use blue\./, 'not started yet: it goes into the brief');
  } finally { w.done(); }
});

test('a lead in "Ask only" mode starts nothing, and one that keeps starting tasks by itself is stopped until the user writes', async () => {
  const w = world(); try {
    w.leadEntry.p.mode = 'ask'; assert.match((await start(w, 'One')).error, /Ask only/); w.leadEntry.p.mode = 'full'; w.store.update(w.p.id, { cloud: 8 });
    let last; for (let i = 0; i < 13; i += 1) last = await start(w, 'T' + i, { where: 'cloud' }); assert.match(last.error, /12 tasks/); w.hub.onRunStart({ key: 'claude:lead', from: null, project: { role: 'lead', pid: w.p.id }, live: {} }); assert.ok((await start(w, 'Again')).text);
  } finally { w.done(); }
});

test('in the cloud: started with the brief, read now and then, its report found, the lead told', async () => {
  const w = world(); try {
    const r = await start(w, 'Cloudy', { where: 'cloud' }); assert.match(r.text, /cloud/); const t = () => w.task(0); assert.equal(t().cloudId, 'session_1'); assert.equal(t().state, 'working'); assert.match(w.cloudCalls[0][1], /TASK REPORT/); assert.match(w.cloudCalls[0][1], /Do Cloudy/); assert.equal(w.started.length, 0);
    const line = (s, x) => `[2026-12-23T20:52:${String(s).padStart(2, '0')}.000000Z] ${x}\n`; w.raw = line(1, 'user: go') + line(2, 'tool_use Bash: {"command":"npm test"}'); await w.pass(4 * 60000); assert.equal(t().state, 'working'); assert.ok(w.cloudCalls.some(([k]) => k === 'read'));
    w.raw += line(5, 'assistant: TASK REPORT {"state":"review","note":"Cut to 12 sites.","steps":[["Cut",true]],"outputs":["https://github.com/a/b/pull/9"]} More words.') + line(6, 'result: success is_error=false turns=1 duration=2s — TASK'); await w.pass(4 * 60000);
    assert.equal(t().state, 'review'); assert.equal(t().note, 'Cut to 12 sites.'); assert.equal(t().outputs[0].url, 'https://github.com/a/b/pull/9'); assert.match(w.queued['claude:lead'][0].prompt, /Cut to 12 sites/);
    const reads = w.cloudCalls.length; await w.pass(10 * 60000); assert.equal(w.cloudCalls.length, reads, 'a finished one is not read again'); await w.handlers['project-task'](w.p.id, t().id, 'reply', 'One more.'); assert.match(w.cloudCalls.at(-1)[1], /^One more\.\n\n\(Begin your last message with the TASK REPORT line/); assert.equal(t().state, 'working');
    await w.pass(4 * 60000); assert.equal(t().state, 'working', 'the old end is not taken for the answer to the new message');
  } finally { w.done(); }
});

test('the cloud asks first, or cannot: the user decides, and the task says why it waits', async () => {
  const w = world(); try {
    w.ask = 'upload'; w.answer = 0; await start(w, 'A', { where: 'cloud' }); assert.match(w.dialogs[0].message, /upload/i); assert.equal(w.task(0).state, 'waiting'); assert.match(w.task(0).note, /You said no/);
    w.ask = ''; w.cloudError = 'You are not signed in.'; await start(w, 'B', { where: 'cloud' }); assert.match(w.task(1).note, /not signed in/); w.repo = false; const r = await start(w, 'C', { where: 'cloud' }); assert.match(r.error, /git/);
  } finally { w.done(); }
});

test('moving a worker: to the cloud its branch is pushed after a yes; back here the whole conversation comes along', async () => {
  const w = world(); try {
    await start(w, 'One'); w.started[0].reply = 'Half way.'; await w.end(w.started[0]); const id = w.task(0).id; const move = (to) => w.handlers['project-task'](w.p.id, id, 'move', to);
    w.answer = 0; await move('cloud'); assert.equal(w.task(0).where, 'pc'); assert.match(w.dialogs[0].detail, /GitHub/); w.answer = 1; w.pushError = 'No access.'; assert.match((await move('cloud')).error, /No access/); w.pushError = ''; assert.ok((await move('cloud')).ok);
    assert.equal(w.task(0).where, 'cloud'); assert.equal(w.task(0).state, 'working'); assert.match(w.cloudCalls[0][1], /Half way\./); assert.match(w.cloudCalls[0][1], /Do One/);
    w.store.patchTask(w.p.id, id, { state: 'review' }); assert.ok((await move('pc')).ok); await tick(); const e = w.started.at(-1); assert.equal(e.opts.newChat.teleport, 'session_1'); assert.equal(w.task(0).where, 'pc'); assert.equal(w.task(0).key, e.key); assert.equal(w.task(0).keys.length, 2);
  } finally { w.done(); }
});

test('a merged pull request finishes its task by itself', async () => {
  const w = world(); try {
    await start(w, 'One'); w.hub.workerTool(w.started[0], { state: 'review', outputs: ['https://github.com/a/b/pull/7'] }); await w.end(w.started[0]); w.prs['https://github.com/a/b/pull/7'] = { state: 'OPEN', checks: 'pass' }; await w.pass(5 * 60000); assert.equal(w.task(0).state, 'review'); assert.equal(w.task(0).outputs[0].state, 'open'); assert.equal(w.task(0).outputs[0].checks, 'pass');
    w.prs['https://github.com/a/b/pull/7'] = { state: 'MERGED' }; await w.pass(5 * 60000); assert.equal(w.task(0).state, 'done'); assert.equal(w.task(0).outputs[0].state, 'merged');
  } finally { w.done(); }
});

test('what the list and the window get: the lead with its counts, workers marked, reasons to wait', async () => {
  const w = world(); try {
    await start(w, 'One'); w.free = 700; await start(w, 'Two'); await tick(100); assert.deepEqual(w.hub.facts('claude:w1').worker, { pid: w.p.id, tid: w.task(0).id, title: 'One' }); const f = w.hub.facts('claude:lead').project; assert.equal(f.name, 'Site list'); assert.equal(f.words, '1 working, 1 queued'); assert.deepEqual(w.hub.facts('claude:other'), {});
    const v = w.sent.filter(([c]) => c === 'projects').pop()[1][0]; assert.match(v.tasks[1].why, /memory: 0\.7 GB/); assert.equal(v.tasks[0].who, 'main-claude'); w.free = 9000; await w.pass(20000); assert.equal(w.task(1).state, 'working');
    assert.match(w.hub.leadNote(w.p.id), /Site list.*A shorter list/s); assert.doesNotMatch(w.hub.leadNote(w.p.id), /no GitHub remote/); w.github = false; assert.match(w.hub.leadNote(w.p.id), /no GitHub remote/); w.store.remember(w.p.id, 'Target main.'); assert.match(w.hub.leadNote(w.p.id), /Target main\./);
  } finally { w.done(); }
});
