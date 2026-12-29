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
    keyOf: async (e) => e.key, tellChat(key, item) { (w.queued[key] = w.queued[key] || []).push(item); return {}; }, waiting: (key) => w.queued[key] || [], touchQueue() {}, takeQueue: (key, which) => { const q = w.queued[key] || []; const out = q.filter(which); w.queued[key] = q.filter((x) => !which(x)); return out; }, busy: (key) => w.runs.has(key) || (w.helpers && /^claude:w/.test(key)), stopEntry: (e) => w.end(e, { error: 'Stopped.' }), runOf: (k) => w.runs.get(k), leadHere: () => true, answerAsk: () => false, stopRun(key) { const e = w.runs.get(key); if (e) w.end(e, { error: 'Stopped.' }); }, say(key, text) { w.said.push([key, text]); const e = w.d.startRun(key, text, { task: w.hub.taskOf(key) }); return e.error ? 'refused' : 'sent'; },
    lead: () => ({ acct: main, mode: 'full', model: 'opus', effort: 'max' }), account: (r) => accts[r] || null, cloudLogin: () => (w.login === undefined ? main : w.login), roomy: (a) => (a.id === 'main-claude' && w.roomy ? accts.second : a), label: (a) => a.id, onGitHub: () => w.github !== false, nameChat: (k, name) => { w.named = [k, name]; }, prepareCopy: async (f, title) => (w.copyError ? { error: w.copyError } : { path: path.join(dir, 'copy-' + title.replace(/\W+/g, '-')), branch: 'tm/' + title.replace(/\W+/g, '-').toLowerCase() }), isRepo: () => w.repo, changed: async () => w.changed,
    pushBranch: async (cwd) => (w.pushError ? { error: w.pushError } : { branch: 'tm/x' }), pr: async (url) => w.prs[url] || null, envFor: () => ({}), dialog: async (x) => { w.dialogs.push(x); return w.answer; }, notify: (x) => w.notes.push(x), looking: () => !!w.looking, show() {}, open: (o) => w.opened.push(o), freeMb: () => w.free, log() {},
    cloud: { start: async (o) => { w.cloudCalls.push(['start', o.text]); if (w.ask && !(await o.ask(w.ask, { folder: o.cwd }))) return { error: 'You said no, so no cloud session was started.' }; return w.cloudError ? { error: w.cloudError } : { id: 'session_1', url: 'https://claude.ai/code/session_1', title: 't' }; }, send: async (o) => { w.cloudCalls.push(['send', o.text]); return { ok: true, url: 'u' }; }, read: async () => ({}), stop() {}, page: async (o) => { w.cloudCalls.push(['read', o.after || '']); const from = o.after ? Number(o.after) + 1 : 0; return w.rows ? { rows: w.rows.slice(from), more: false, last: w.rows.length ? String(w.rows.length - 1) : '' } : { error: 'no' }; } }, ...over };
  w.hub = createProjHub(w.d); w.p = w.store.create({ name: 'Site list', goal: 'A shorter list', folder: dir }).project; w.store.setLead(w.p.id, 'claude:lead');
  w.leadEntry = { key: 'claude:lead', p: { mode: 'full' }, project: { role: 'lead', pid: w.p.id } };
  w.lead = async (name, args) => { const r = await w.hub.leadTool(w.leadEntry, name, args); await tick(); return r; };
  w.end = async (e, ev = {}) => { e.done = true; w.runs.delete(e.key); w.hub.onRunEnd(e, ev); await tick(); }; w.task = (i) => w.store.get(w.p.id).tasks[i]; w.pass = async (ms) => { w.t += ms; for (const [, f] of w.ticks) await f(); await tick(); };
  w.done = () => { w.hub.stop(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); setTimeout(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }), 450); }; return w; // (what still runs may save once more, 0.3 s later)
}
const act = (w, i, what, arg) => w.handlers['project-task'](w.p.id, w.task(i).id, what, arg);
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

test('what the app itself said about a task ("You stopped it.") goes when it works again; what its worker said stays', async () => {
  const w = world({ quickMs: 20 }); try {
    await start(w, 'One'); await act(w, 0, 'stop'); assert.equal(w.task(0).note, 'You stopped it.'); await act(w, 0, 'go-on'); assert.equal(w.task(0).state, 'working'); assert.equal(w.task(0).note, '');
    const e = w.started.at(-1); w.hub.workerTool(e, { note: 'The list is read.' }); await act(w, 0, 'stop'); await act(w, 0, 'go-on'); w.hub.workerTool(w.started.at(-1), { note: 'Half of it is cut.' }); await w.end(w.started.at(-1)); assert.equal(w.task(0).note, 'Half of it is cut.'); await act(w, 0, 'reply', 'More.'); assert.equal(w.task(0).state, 'working'); assert.equal(w.task(0).note, 'Half of it is cut.');
    await w.end(w.started.at(-1), { error: 'API error 500' }); assert.match(w.task(0).note, /API error/); await act(w, 0, 'go-on'); assert.equal(w.task(0).note, '');
    await start(w, 'Two', { where: 'cloud' }); w.store.patchTask(w.p.id, w.task(1).id, { state: 'review' }); await act(w, 1, 'reply', 'x'); await act(w, 1, 'stop'); assert.match(w.task(1).note, /does not watch it/); await act(w, 1, 'go-on'); assert.equal(w.task(1).state, 'working'); assert.equal(w.task(1).note, '');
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
    const row = (who, text = '', name = '') => ({ who, text, name, at: 1 }); w.rows = [row('user', 'go'), row('tool', '{"command":"npm test"}', 'Bash')]; await w.pass(4 * 60000); assert.equal(w.hub.view()[0].tasks[0].step, 'Bash npm test'); assert.equal(t().state, 'working'); assert.ok(w.cloudCalls.some(([k]) => k === 'read'));
    w.rows.push(row('result', 'ok'), row('assistant', 'TASK REPORT {"state":"review","note":"Cut to 12 sites.","steps":[["Cut",true]],"outputs":["https://github.com/a/b/pull/9","/home/user/shop/notes.md"]} More words.')); await w.pass(4 * 60000); assert.equal(t().state, 'working', 'said, but not over'); w.rows.push(row('end')); await w.pass(4 * 60000);
    assert.equal(t().state, 'review'); assert.equal(t().note, 'Cut to 12 sites.'); assert.deepEqual(t().outputs.map((o) => o.url || o.file), ['https://github.com/a/b/pull/9'], 'a file in the cloud cannot be opened here'); assert.match(w.queued['claude:lead'][0].prompt, /Cut to 12 sites/);
    const reads = w.cloudCalls.length; await w.pass(10 * 60000); assert.equal(w.cloudCalls.length, reads, 'a finished one is not read again'); await w.handlers['project-task'](w.p.id, t().id, 'reply', 'One more.'); assert.match(w.cloudCalls.at(-1)[1], /^One more\.\n\n\(Begin your last message with the TASK REPORT line/); assert.equal(t().state, 'working');
    await w.pass(4 * 60000); assert.equal(t().state, 'working', 'the old end is not taken for the answer to the new message'); assert.equal(w.cloudCalls.at(-1)[1], '4', 'only what is new is read');
    w.rows.push(row('user', 'One more.'), row('assistant', 'API Error: overloaded'), row('failed')); await w.pass(4 * 60000); assert.equal(t().state, 'waiting'); assert.match(t().note, /API Error: overloaded/);
  } finally { w.done(); }
});

test('a cloud worker goes only with the login that only the user uses; without one it does not go', async () => {
  const w = world(); try { w.login = null; const r = await start(w, 'A', { where: 'cloud' }); assert.match(`${r.error || ''} ${w.task(0) ? w.task(0).note : ''}`, /login that only you use/); assert.ok(!w.cloudCalls.some(([k]) => k === 'start')); } finally { w.done(); }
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

test('stopped in its first moments: the copy it got is kept for later, and a run that has no name yet is stopped too', async () => {
  let ready; const w = world(); try {
    const make = w.d.prepareCopy; w.d.prepareCopy = (f, t) => new Promise((r) => { ready = () => r(make(f, t)); }); const going = w.hub.leadTool(w.leadEntry, 'project_start_task', { title: 'One', brief: 'x' }); await tick(); await w.handlers['project-task'](w.p.id, w.task(0).id, 'stop'); ready(); await going; await tick();
    assert.equal(w.task(0).state, 'waiting'); assert.equal(w.started.length, 0); assert.match(w.task(0).copy.path, /copy-One/, 'not left behind unknown'); w.d.prepareCopy = make; await w.handlers['project-task'](w.p.id, w.task(0).id, 'go-on'); await tick(); assert.equal(w.started.length, 1); assert.match(w.started[0].opts.newChat.cwd, /copy-One/); await w.end(w.started[0]);
    let name; w.d.keyOf = () => new Promise((r) => { name = r; }); w.d.stopEntry = (e) => { w.stopped = e; w.end(e, { error: 'Stopped.' }); }; const second = w.hub.leadTool(w.leadEntry, 'project_start_task', { title: 'Two', brief: 'x' }); await tick(); await w.handlers['project-task'](w.p.id, w.task(1).id, 'stop'); assert.ok(w.stopped && w.stopped.opts.newChat.title === 'Two'); name('claude:w9'); await second; await tick(); assert.equal(w.task(1).state, 'waiting'); assert.equal(w.task(1).note, 'You stopped it.');
  } finally { w.done(); }
});

test('a cloud worker that cannot be brought here stays in the cloud, and says why', async () => {
  const w = world(); try {
    await start(w, 'One', { where: 'cloud' }); const id = w.task(0).id; w.store.patchTask(w.p.id, id, { state: 'review' }); w.d.keyOf = async () => null; await w.handlers['project-task'](w.p.id, id, 'move', 'pc'); await tick(); const e = w.started[0]; assert.equal(e.opts.newChat.teleport, 'session_1'); await w.end(e, { error: 'Your working tree has changes.' });
    assert.equal(w.task(0).where, 'cloud'); assert.equal(w.task(0).state, 'waiting'); assert.match(w.task(0).note, /could not be brought.*working tree has changes/); assert.equal(w.queued['claude:lead'], undefined, 'nothing the lead could do'); await w.handlers['project-task'](w.p.id, id, 'reply', 'Go on there.'); assert.equal(w.cloudCalls.at(-1)[0], 'send');
  } finally { w.done(); }
});

// ---------- what a fresh reader found (Dec 24, 2026): each of these was wrong before ----------
test('a start that takes long: the lead gets an answer in time, and hears of it if it fails later', async () => {
  let ready; const w = world({ quickMs: 40 }); try {
    w.d.prepareCopy = () => new Promise((r) => { ready = r; }); const r = await w.hub.leadTool(w.leadEntry, 'project_start_task', { title: 'One', brief: 'x' }); assert.match(r.text, /"One".*being set up/); assert.equal(w.queued['claude:lead'], undefined); ready({ error: 'The setup script failed.' }); await tick(20); assert.equal(w.task(0).state, 'waiting'); assert.match(w.queued['claude:lead'][0].prompt, /"One".*setup script failed/s);
  } finally { w.done(); }
});

test('stop, then go on, while the copy is still being made: one worker, not two; a cloud session that arrives after the stop is not lost', async () => {
  let ready = []; const w = world({ quickMs: 20 }); try {
    const make = w.d.prepareCopy; w.d.prepareCopy = (f, t) => new Promise((r) => { ready.push(() => r(make(f, t))); }); await start(w, 'One'); await w.handlers['project-task'](w.p.id, w.task(0).id, 'stop'); const again = w.handlers['project-task'](w.p.id, w.task(0).id, 'go-on'); for (let i = 0; i < 5; i += 1) { for (const f of ready.splice(0)) f(); await tick(20); } await again; assert.equal(w.started.length, 1); w.d.prepareCopy = make;
    let go; const real = w.d.cloud.start; w.d.cloud.start = (o) => new Promise((r) => { go = () => r(real(o)); }); await start(w, 'Two', { where: 'cloud' }); await w.handlers['project-task'](w.p.id, w.task(1).id, 'stop'); go(); await tick(20); assert.equal(w.task(1).state, 'waiting'); assert.equal(w.task(1).cloudId, 'session_1', 'its page can still be opened'); await w.handlers['project-task'](w.p.id, w.task(1).id, 'reply', 'Go on.'); assert.equal(w.cloudCalls.at(-1)[0], 'send');
  } finally { w.done(); }
});

test('stopped before its chat had a name, then started again: the late name of the first one does not replace the second', async () => {
  const w = world(); try {
    const names = []; w.d.keyOf = (e) => new Promise((ok) => { names.push([e, ok]); }); await start(w, 'One'); const id = w.task(0).id; assert.equal(w.task(0).key, ''); await w.handlers['project-task'](w.p.id, id, 'stop'); await tick();
    await w.handlers['project-task'](w.p.id, id, 'go-on'); await tick(); assert.equal(w.started.length, 2); names[0][1]('claude:first'); await tick(); assert.equal(w.task(0).key, '', 'not the chat that was stopped'); names[1][1]('claude:second'); await tick(); assert.equal(w.task(0).key, 'claude:second');
    w.started[1].key = 'claude:second'; w.started[1].reply = 'Done.'; await w.end(w.started[1]); assert.equal(w.task(0).state, 'done'); w.hub.named(w.started[0], 'claude:first'); assert.equal(w.task(0).key, 'claude:second', 'however late it comes');
    await start(w, 'Two'); await w.handlers['project-task'](w.p.id, w.task(1).id, 'stop'); await tick(); names[2][1]('claude:third'); await tick(); assert.equal(w.task(1).key, 'claude:third', 'nothing newer: it is the chat to go on in');
  } finally { w.done(); }
});

test('a worker is stopped once, not twice: to the engine a second stop means kill', async () => {
  const w = world(); try { let stops = 0; await start(w, 'One'); w.d.stopEntry = () => { stops += 1; }; w.d.stopRun = () => { stops += 1; }; await w.handlers['project-task'](w.p.id, w.task(0).id, 'stop'); assert.equal(stops, 1); } finally { w.done(); }
});

test('stop, then go on at once: the end of the stopped run comes late and changes nothing', async () => {
  const w = world(); try { await start(w, 'One'); const old = w.started[0]; const id = w.task(0).id; w.d.stopRun = () => {}; await w.handlers['project-task'](w.p.id, id, 'stop'); assert.equal(w.task(0).note, 'You stopped it.'); await w.handlers['project-task'](w.p.id, id, 'go-on'); assert.equal(w.task(0).state, 'working'); w.hub.onRunEnd(old, { error: 'Stopped.' }); await tick(); assert.equal(w.task(0).state, 'working'); old.reply = 'It went on after all.'; w.runs.clear(); w.hub.onRunEnd(old, {}); await tick(); assert.equal(w.task(0).note, 'It went on after all.'); } finally { w.done(); }
});

test('a question card is answered by the user only: the lead is told so, words typed in the panel are the answer', async () => {
  const w = world(); try {
    await start(w, 'One'); const e = w.started[0]; const id = w.task(0).id; e.live.ask = { kind: 'question', id: 'a1', input: { questions: [{ question: 'A or B?' }] } }; w.hub.onAsk(e); const r = await w.lead('project_message_task', { task: id, message: 'Take A.' }); assert.match(r.error, /only the user/i); assert.equal(w.queued['claude:w1'], undefined);
    assert.match((await w.handlers['project-task'](w.p.id, id, 'remove')).error, /working/); w.d.answerAsk = (k, t) => { w.answered = [k, t]; return true; }; assert.ok((await w.handlers['project-task'](w.p.id, id, 'reply', 'B please')).ok); assert.deepEqual(w.answered, ['claude:w1', 'B please']); assert.equal(w.said.length, 0);
  } finally { w.done(); }
});

test('a pull request that is only mentioned does not finish a task', async () => {
  const w = world(); try { await start(w, 'One'); const e = w.started[0]; e.reply = 'I followed https://github.com/o/lib/pull/12; my change is committed here.'; await w.end(e); assert.equal(w.task(0).state, 'review'); w.prs['https://github.com/o/lib/pull/12'] = { state: 'MERGED' }; await w.pass(5 * 60000); assert.equal(w.task(0).state, 'review'); } finally { w.done(); }
});

test('a cloud worker that cannot be read any more does not hang: it says so in the end, and the user can let go of it at any time', async () => {
  const w = world(); try {
    await start(w, 'One', { where: 'cloud' }); await start(w, 'Two', { where: 'cloud' }); const [a, b] = w.store.get(w.p.id).tasks; assert.ok((await w.handlers['project-task'](w.p.id, b.id, 'done')).ok); assert.equal(w.store.task(w.p.id, b.id).state, 'done'); for (let i = 0; i < 12; i += 1) await w.pass(4 * 60000); assert.equal(w.store.task(w.p.id, a.id).state, 'waiting'); assert.match(w.store.task(w.p.id, a.id).note, /could not be read/);
  } finally { w.done(); }
});

test('a follow-up waits for a place and for memory like a start does, and goes before new tasks; the places on this PC count for all projects', async () => {
  const w = world(); try {
    await start(w, 'One'); await w.end(w.started[0]); await start(w, 'Two'); await start(w, 'Three'); await start(w, 'Four'); await w.handlers['project-task'](w.p.id, w.task(0).id, 'reply', 'One more thing.'); assert.equal(w.task(0).state, 'queued'); assert.equal(w.said.length, 0); await w.end(w.started[1]); assert.deepEqual(w.said, [['claude:w1', 'One more thing.']]); assert.equal(w.task(3).state, 'queued');
    const other = w.store.create({ name: 'Other', folder: w.dir }).project; w.store.setLead(other.id, 'claude:lead2'); const r = await w.hub.leadTool({ key: 'claude:lead2', p: { mode: 'full' }, project: { role: 'lead', pid: other.id } }, 'project_start_task', { title: 'Theirs', brief: 'x' }); assert.match(r.text, /queued/);
  } finally { w.done(); }
});

test('a worker whose helpers still work is not finished; if nothing comes after them, the app says so itself', async () => {
  const w = world(); try { await start(w, 'One'); const e = w.started[0]; e.reply = 'Started a helper.'; w.helpers = true; w.runs.delete(e.key); w.hub.onRunEnd(e, {}); await tick(); assert.equal(w.task(0).state, 'working'); await w.pass(15000); assert.equal(w.task(0).state, 'working'); w.helpers = false; await w.pass(15000); assert.equal(w.task(0).state, 'done'); assert.equal(w.queued['claude:lead'].length, 1); } finally { w.done(); }
});

test('a lot of news is not cut off: the rest goes in a next message; a lead that only writes to workers is stopped too', async () => {
  const w = world(); try {
    w.store.update(w.p.id, { cloud: 8 }); w.rows = [{ who: 'assistant', text: 'word '.repeat(700), at: 1 }, { who: 'end', text: '', at: 1 }]; for (let i = 0; i < 8; i += 1) await start(w, 'T' + i, { where: 'cloud' }); await w.pass(4 * 60000); const all = w.queued['claude:lead']; assert.ok(all.length > 1); for (let i = 0; i < 8; i += 1) assert.ok(all.some((q) => q.prompt.includes('"T' + i + '"')), 'T' + i);
    let r; for (let i = 0; i < 25; i += 1) r = await w.lead('project_message_task', { task: 'T0', message: 'again' }); assert.match(r.error, /24/);
  } finally { w.done(); }
});

test('a chat that gets its name late is still known; a project whose lead is gone shows its workers again and takes another lead; no Gemini workers; a wrong "after" is said', async () => {
  const w = world(); try {
    w.d.keyOf = async () => null; await start(w, 'One'); assert.equal(w.task(0).key, ''); const e = w.started[0]; w.hub.named(e, 'claude:late'); assert.equal(w.task(0).key, 'claude:late'); assert.ok(w.hub.facts('claude:late').worker); w.d.leadHere = () => false; assert.deepEqual(w.hub.facts('claude:late'), {}); assert.ok((await w.handlers['project-lead'](w.p.id, 'claude:new')).ok);
    w.leadEntry.key = 'claude:new'; w.d.account = (x) => (x === 'gemini' ? { id: 'g', engine: 'antigravity' } : null); assert.match((await start(w, 'G', { account: 'gemini' })).error, /Gemini/); assert.match((await start(w, 'H', { after: ['nope'] })).error, /"nope"/);
  } finally { w.done(); }
});

test('a lead that is not in Full mode asks the user once before its first cloud worker', async () => {
  const w = world(); try { w.d.lead = () => ({ acct: { id: 'main-claude', engine: 'claude' }, mode: 'edit', model: '', effort: '' }); w.answer = 0; await start(w, 'A', { where: 'cloud' }); assert.match(w.dialogs[0].message, /cloud/i); assert.match(w.dialogs[0].detail, /without asking/); assert.equal(w.task(0).state, 'waiting'); assert.equal(w.cloudCalls.length, 0); w.answer = 1; await start(w, 'B', { where: 'cloud' }); await start(w, 'C', { where: 'cloud' }); assert.equal(w.dialogs.length, 2); assert.equal(w.cloudCalls.length, 2); } finally { w.done(); }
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

// ---------- found by a second fresh reader (Dec 24, 2026) ----------
const idle = async (w, title, more) => { const n = w.started.length; await start(w, title, more); if (w.started[n]) await w.end(w.started[n]); }; // it began, and is done with its first turn

test('its account runs out and the chat goes on with another one: the run that goes on is the worker, and its end counts', async () => {
  const w = world(); try {
    await start(w, 'One'); const e = w.started[0]; w.runs.delete(e.key); e.done = true; await w.pass(30000); assert.equal(w.task(0).state, 'working', 'a gap of half a minute is not an end'); // the hub moves the chat and tells nobody of this end
    const n = w.d.startRun(e.key, 'carry on', { task: w.hub.taskOf(e.key) }).entry; n.reply = 'All done.'; await w.end(n); assert.equal(w.task(0).state, 'done'); assert.match(w.queued['claude:lead'][0].prompt, /All done/);
    await start(w, 'Two'); const x = w.started.at(-1); w.runs.delete(x.key); x.done = true; for (let i = 0; i < 9; i += 1) await w.pass(15000); assert.equal(w.task(1).state, 'waiting', 'and when nothing goes on, it does not hang'); assert.match(w.task(1).note, /without a word/);
  } finally { w.done(); }
});

test('a move that waits for a place can be taken back; words typed meanwhile, or before it, go along', async () => {
  const w = world(); try {
    w.store.update(w.p.id, { cloud: 1 }); await idle(w, 'One'); await start(w, 'Filler', { where: 'cloud' }); await act(w, 0, 'move', 'cloud'); assert.equal(w.task(0).state, 'queued'); await act(w, 0, 'move', 'pc'); await tick();
    assert.deepEqual([w.task(0).state, w.task(0).where, w.task(0).key, w.task(0).moving, w.started.length], ['done', 'pc', 'claude:w1', '', 1], 'as it was, and no new chat');
    await act(w, 0, 'move', 'cloud'); assert.deepEqual(await act(w, 0, 'reply', 'ALSO THE FOOTER'), { ok: true }); assert.ok(!w.task(0).brief.includes('FOOTER')); await act(w, 1, 'done'); await tick(20);
    const text = w.cloudCalls.filter(([k]) => k === 'start').at(-1)[1]; assert.match(text, /You take over a task/); assert.match(text, /ALSO THE FOOTER/); assert.equal(w.task(0).say, null);
    w.store.patchTask(w.p.id, w.task(0).id, { state: 'review' }); await idle(w, 'Three'); await start(w, 'Four'); await start(w, 'Five'); await act(w, 0, 'move', 'pc'); await act(w, 0, 'reply', 'AND THE HEADER'); assert.equal(w.task(0).state, 'queued'); await w.end(w.started.at(-1)); await tick(20);
    assert.equal(w.started.at(-1).opts.newChat.teleport, 'session_1'); assert.match(w.started.at(-1).prompt, /brought you from Claude's cloud[\s\S]*AND THE HEADER/);
  } finally { w.done(); }
});

test('words that wait for a place, then the task moves: they go with it, to the right place', async () => {
  const w = world(); try {
    await idle(w, 'One'); await start(w, 'Two'); await start(w, 'Three'); await act(w, 0, 'reply', 'FIX THE FOOTER'); assert.equal(w.task(0).state, 'queued'); await act(w, 0, 'move', 'cloud'); await tick(20);
    assert.deepEqual(w.cloudCalls.map(([k]) => k), ['start'], 'no message to a session that is not there'); assert.match(w.cloudCalls[0][1], /FIX THE FOOTER/); assert.equal(w.task(0).state, 'working'); assert.equal(w.said.length, 0);
  } finally { w.done(); }
});

test('words that could not be sent are kept and shown, and "Go on" sends them; when the box still has them they are not kept twice', async () => {
  const w = world({ quickMs: 20 }); try {
    await start(w, 'One', { where: 'cloud' }); w.store.patchTask(w.p.id, w.task(0).id, { state: 'review' }); let go; const sent = []; w.d.cloud.send = (o) => { sent.push(o.text); return new Promise((r) => { go = r; }); }; const unsent = () => w.hub.view()[0].tasks[0].unsent;
    assert.deepEqual(await act(w, 0, 'reply', 'my long words'), { ok: true }); go({ error: 'no network' }); await tick(20); assert.equal(w.task(0).state, 'waiting'); assert.match(w.task(0).note, /no network/); assert.equal(unsent(), 'my long words'); assert.equal(w.queued['claude:lead'], undefined, 'it is yours, not the lead\'s');
    const slow = w.d.cloud.send; w.d.cloud.send = async () => ({ error: 'still no network' }); assert.match((await act(w, 0, 'go-on')).error, /still no network/); assert.equal(unsent(), 'my long words', 'not in the box, so kept'); assert.match((await act(w, 0, 'reply', 'and more')).error, /still no network/); assert.equal(unsent(), 'my long words', 'the box has the new ones'); w.d.cloud.send = slow;
    const p = act(w, 0, 'go-on'); await tick(); assert.match(sent.at(-1), /^my long words/); go({ ok: true }); await p; assert.equal(unsent(), ''); assert.equal(w.task(0).state, 'working');
    w.store.patchTask(w.p.id, w.task(0).id, { state: 'review' }); w.d.cloud.send = async () => ({ error: 'no network' }); assert.match((await act(w, 0, 'reply', 'again')).error, /no network/); assert.equal(unsent(), '', 'the box has them');
    w.store.patchTask(w.p.id, w.task(0).id, { state: 'review' }); w.d.cloud.send = () => new Promise((r) => { go = r; }); assert.match((await w.lead('project_message_task', { task: 'One', message: 'from the lead' })).text, /Sent/); go({ error: 'no network' }); await tick(20); assert.match(w.queued['claude:lead'].at(-1).prompt, /could not be sent[\s\S]*no network/);
  } finally { w.done(); }
});

test('stopped while words are on their way to the cloud, or before its session has an id: it stays stopped, and there is one session', async () => {
  const w = world({ quickMs: 20 }); try {
    await start(w, 'One', { where: 'cloud' }); w.store.patchTask(w.p.id, w.task(0).id, { state: 'review' }); let go; w.d.cloud.send = () => new Promise((r) => { go = r; }); await act(w, 0, 'reply', 'more'); await act(w, 0, 'stop'); go({ ok: true }); await tick(20); assert.equal(w.task(0).state, 'waiting'); assert.equal(w.task(0).say, null, 'it has the words');
    const gos = []; w.d.cloud.start = () => new Promise((r) => { gos.push(() => r({ id: 'session_' + (gos.length + 6), url: 'https://claude.ai/code/x' })); }); await start(w, 'Two', { where: 'cloud' }); await act(w, 1, 'stop'); assert.match((await act(w, 1, 'go-on')).error, /still starting/); assert.match((await act(w, 1, 'remove')).error, /still/); assert.equal(gos.length, 1);
    gos[0](); await tick(20); assert.equal(w.task(1).cloudId, 'session_7'); assert.equal(w.task(1).state, 'waiting'); assert.match(w.task(1).note, /had already started/); const p = act(w, 1, 'go-on'); await tick(); go({ ok: true }); await p; assert.equal(gos.length, 1); assert.equal(w.task(1).state, 'working');
  } finally { w.done(); }
});

test('the lead writes to a worker while you are asked whether it may move: it is not moved in the middle of its work', async () => {
  const w = world(); try {
    await idle(w, 'One'); let ans; w.d.dialog = () => new Promise((r) => { ans = r; }); const m = act(w, 0, 'move', 'cloud'); await tick(); await w.lead('project_message_task', { task: 'One', message: 'fix x' }); w.d.startRun('claude:w1', 'fix x', { task: w.hub.taskOf('claude:w1') }); ans(1);
    assert.match((await m).error, /began to work/); assert.equal(w.task(0).where, 'pc'); assert.equal(w.cloudCalls.length, 0);
  } finally { w.done(); }
});

test('you type in the whole chat of a worker while words for it wait for a place: both are done, one after the other', async () => {
  const w = world(); try {
    await idle(w, 'One'); await start(w, 'Two'); await start(w, 'Three'); await act(w, 0, 'reply', 'FIX THE FOOTER'); const e = w.d.startRun('claude:w1', 'typed in its chat', { task: w.hub.taskOf('claude:w1') }).entry; assert.equal(w.task(0).state, 'working'); await w.end(e); assert.equal(w.task(0).state, 'queued'); assert.equal(w.task(0).say.text, 'FIX THE FOOTER');
    await w.end(w.started[1]); await tick(); assert.equal(w.said.at(-1)[1], 'FIX THE FOOTER'); assert.equal(w.task(0).state, 'working'); assert.equal(w.task(0).say, null);
  } finally { w.done(); }
});

test('a message that waits in its chat (in use elsewhere) is no end; Stop takes it out, and keeps what you typed', async () => {
  const w = world(); try {
    await idle(w, 'One'); await w.lead('project_message_task', { task: 'One', message: 'fix y' }); for (let i = 0; i < 9; i += 1) await w.pass(15000); assert.equal(w.task(0).state, 'working'); assert.match(w.hub.view()[0].tasks[0].step, /Waits until its chat is free/);
    w.queued['claude:w1'].push({ by: 'you', prompt: 'and mine' }, { by: 'chat', from: { key: 'claude:other' }, prompt: 'from another chat' }); await act(w, 0, 'stop'); assert.deepEqual((w.queued['claude:w1'] || []).map((x) => x.prompt), ['from another chat']); assert.equal(w.task(0).state, 'waiting'); assert.equal(w.hub.view()[0].tasks[0].unsent, 'and mine');
  } finally { w.done(); }
});

test('without its lead chat a project still asks you before its first cloud worker; a question card that a restart closed is not shown as open', async () => {
  const w = world(); try {
    w.d.lead = () => null; w.answer = 0; w.store.addTask(w.p.id, { title: 'x', brief: 'b', where: 'cloud' }); await w.hub.pump(); assert.equal(w.dialogs.length, 1); assert.equal(w.cloudCalls.length, 0); w.d.lead = () => ({ acct: { id: 'main-claude', engine: 'claude' }, mode: 'full' });
    await start(w, 'One'); const e = w.started[0]; e.live.ask = { kind: 'permission', tool: 'Bash', detail: 'npm test' }; w.hub.onAsk(e); assert.match(w.task(1).question, /npm test/); w.runs.clear(); w.hub.started(); assert.equal(w.task(1).question, ''); assert.match(w.task(1).note, /asks again/); assert.equal(w.task(1).state, 'waiting');
    await start(w, 'Two'); const f = w.started.at(-1); w.hub.workerTool(f, { state: 'waiting', question: 'Which list?' }); await w.end(f); w.hub.started(); assert.equal(w.task(2).question, 'Which list?', 'one that it wrote down is still open');
  } finally { w.done(); }
});

test('words that are still on their way to the cloud are not offered again, and not sent twice', async () => {
  const w = world({ quickMs: 20 }); try {
    await start(w, 'One', { where: 'cloud' }); w.store.patchTask(w.p.id, w.task(0).id, { state: 'review' }); let go; let n = 0; w.d.cloud.send = () => { n += 1; return new Promise((r) => { go = r; }); }; const unsent = () => w.hub.view()[0].tasks[0].unsent;
    await act(w, 0, 'reply', 'my words'); await act(w, 0, 'stop'); assert.equal(unsent(), '', 'it is being sent'); assert.match((await act(w, 0, 'go-on')).error, /still on its way/); assert.match((await act(w, 0, 'reply', 'x')).error, /still on its way/); assert.equal(n, 1);
    go({ error: 'no network' }); await tick(20); assert.equal(unsent(), 'my words', 'now it is known that it was not'); assert.equal(w.task(0).state, 'waiting');
  } finally { w.done(); }
});

test('the lead cannot call a task done while a message of yours waits for its worker, or while you move it', async () => {
  const w = world(); try {
    await idle(w, 'One'); await start(w, 'Two'); await start(w, 'Three'); await act(w, 0, 'reply', 'FIX THE FOOTER'); assert.match((await w.lead('project_update_task', { task: 'One', state: 'done' })).error, /The user/); assert.equal(w.task(0).state, 'queued'); assert.equal((await w.lead('project_update_task', { task: 'One', note: 'Nearly there.' })).text, 'Updated.');
    await w.end(w.started[1]); await tick(); assert.equal(w.said.at(-1)[1], 'FIX THE FOOTER'); await w.end(w.runs.get('claude:w1')); assert.equal((await w.lead('project_update_task', { task: 'One', state: 'review' })).text, 'Updated.');
    w.store.update(w.p.id, { cloud: 1 }); await start(w, 'Filler', { where: 'cloud' }); assert.match((await w.lead('project_update_task', { task: 'Filler', state: 'done' })).error, /still working/, 'in the cloud too'); await act(w, 0, 'move', 'cloud'); assert.match((await w.lead('project_update_task', { task: 'One', state: 'done' })).error, /The user/); assert.equal(w.task(0).moving, 'pc');
  } finally { w.done(); }
});

test('the app is closed while words, or a move, are on their way to the cloud: the task says so, and nothing says "working" for ever', async () => {
  const w = world({ quickMs: 20 }); try {
    await start(w, 'One', { where: 'cloud' }); w.store.patchTask(w.p.id, w.task(0).id, { state: 'review' }); w.d.cloud.send = () => new Promise(() => {}); await act(w, 0, 'reply', 'my words'); w.hub.stop(); w.d.cloud.send = async () => ({ ok: true }); w.hub = createProjHub(w.d); w.hub.started();
    assert.equal(w.task(0).state, 'waiting'); assert.match(w.task(0).note, /may have arrived/); assert.equal(w.hub.view()[0].tasks[0].unsent, 'my words'); await act(w, 0, 'go-on'); assert.equal(w.task(0).state, 'working'); assert.equal(w.task(0).say, null);
    await idle(w, 'Two'); w.store.patchTask(w.p.id, w.task(1).id, { cloudId: 'session_old' }); w.d.cloud.start = () => new Promise(() => {}); await act(w, 1, 'move', 'cloud'); assert.equal(w.task(1).state, 'working'); w.hub.stop(); w.hub = createProjHub(w.d); w.hub.started(); assert.deepEqual([w.task(1).state, w.task(1).where, w.task(1).moving], ['waiting', 'pc', '']);
    w.store.patchTask(w.p.id, w.task(0).id, { state: 'working' }); w.hub.started(); assert.equal(w.task(0).state, 'working', 'one that works in the cloud went on without the app');
  } finally { w.done(); }
});
