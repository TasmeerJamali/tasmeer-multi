// Projects (Dec 24, 2026; src/projects.js): the store and its rules, without a window, a chat or a cloud.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const P = require('../src/projects.js');

function store(over = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-projects-')); let t = 1e12; let n = 0;
  const make = () => P.createProjects({ dir: () => dir, now: () => (t += 1000), newId: () => 'id' + (n += 1), ...over });
  return { dir, make, s: make(), done: () => fs.rmSync(dir, { recursive: true, force: true }) };
}
const base = { name: 'Site list', goal: 'A shorter list', folder: os.tmpdir() };

test('a project is kept across a restart, with its tasks', () => {
  const w = store(); try {
    const { project } = w.s.create(base); w.s.setLead(project.id, 'claude:lead'); const { task } = w.s.addTask(project.id, { title: 'Shorten the list', brief: 'Do it.', steps: ['Read it', 'Cut it'] });
    w.s.patchTask(project.id, task.id, { state: 'working', key: 'claude:w1' }); w.s.saveNow();
    const again = w.make(); const p = again.byLead('claude:lead'); assert.equal(p.name, 'Site list'); assert.equal(p.tasks.length, 1); assert.deepEqual(p.tasks[0].steps, [{ text: 'Read it', done: false }, { text: 'Cut it', done: false }]);
    const hit = again.byWorker('claude:w1'); assert.equal(hit.project.id, project.id); assert.equal(hit.task.title, 'Shorten the list'); assert.equal(again.byLead('claude:nobody'), null);
  } finally { w.done(); }
});

test('a broken file never takes the app down, and is kept aside', () => {
  const w = store(); try { fs.writeFileSync(path.join(w.dir, 'projects.json'), '{ not json'); assert.deepEqual(w.make().list(), []); assert.ok(fs.readdirSync(w.dir).some((f) => /^projects\.json\.bad/.test(f))); } finally { w.done(); }
});

test('what may go into a project: a name, a folder that exists, limits within reason', () => {
  const w = store(); try {
    assert.match(w.s.create({ ...base, name: '  ' }).error, /name/); assert.match(w.s.create({ ...base, folder: path.join(w.dir, 'nowhere') }).error, /folder/);
    const p = w.s.create({ ...base, name: 'A\nB '.repeat(60), pc: 9, cloud: 99, where: 'moon' }).project; assert.ok(p.name.length <= 80 && !/\n/.test(p.name)); assert.deepEqual([p.pc, p.cloud, p.where], [3, 8, 'pc']);
    const d = w.s.create(base).project; assert.deepEqual([d.pc, d.cloud], [2, 4]);
    assert.match(w.s.addTask(p.id, { title: '', brief: 'x' }).error, /title/); assert.match(w.s.addTask(p.id, { title: 'x', brief: ' ' }).error, /brief/); assert.match(w.s.addTask('gone', { title: 'x', brief: 'y' }).error, /project/);
  } finally { w.done(); }
});

test('a chat leads one project at most, and a worker is never a lead', () => {
  const w = store(); try {
    const a = w.s.create(base).project; const b = w.s.create({ ...base, name: 'Other' }).project; assert.ok(!w.s.setLead(a.id, 'claude:x').error); assert.match(w.s.setLead(b.id, 'claude:x').error, /already/);
    const t = w.s.addTask(a.id, { title: 't', brief: 'b' }).task; w.s.patchTask(a.id, t.id, { key: 'claude:w' }); assert.match(w.s.setLead(b.id, 'claude:w').error, /worker/);
  } finally { w.done(); }
});

test('what starts next: the oldest first, within the limits of each place, and not without memory', () => {
  const tasks = (list) => ({ pc: 2, cloud: 1, tasks: list.map(([id, state, where, after]) => ({ id, state, where, after: after || [], title: id })) });
  const go = (p, o = {}) => { const r = P.next(p, { freeMb: 8000, ...o }); return [r.start.map((t) => t.id).join(','), Object.entries(r.why).map(([k, v]) => k + ':' + v).join('|')]; };
  assert.deepEqual(go(tasks([['a', 'queued', 'pc'], ['b', 'queued', 'pc'], ['c', 'queued', 'pc']])), ['a,b', 'c:Waits for a free place: 2 work on this PC at a time.']);
  assert.deepEqual(go(tasks([['a', 'working', 'pc'], ['b', 'waiting', 'pc'], ['c', 'queued', 'pc'], ['d', 'queued', 'cloud'], ['e', 'queued', 'cloud']])), ['c,d', 'e:Waits for a free place: 1 works in the cloud at a time.']); // one that waits for you holds no place
  assert.deepEqual(go(tasks([['a', 'queued', 'pc'], ['b', 'queued', 'cloud']]), { freeMb: 700 }), ['b', 'a:Waits for memory: 0.7 GB is free on this PC, a worker needs about 1.5 GB.']);
  assert.deepEqual(go(tasks([['a', 'working', 'pc'], ['b', 'queued', 'pc', ['a']]])), ['', 'b:Starts after "a".']);
  assert.deepEqual(go(tasks([['a', 'done', 'pc'], ['b', 'queued', 'pc', ['a', 'gone']]])), ['b', '']); // what it waited for is done, or no longer there
  assert.deepEqual(go(tasks([['a', 'queued', 'pc'], ['b', 'queued', 'pc']]), { freeMb: 2600 }), ['a', 'b:Waits for memory: 2.6 GB is free on this PC, a worker needs about 1.5 GB.']); // each start takes its share
});

test('a report is cleaned: states it knows, short words, safe links, steps that move on', () => {
  const r = P.cleanReport({ state: 'Ready for review', note: ' It works.\n\n\n\nReally. ', steps: [['Add', true], { text: 'Test', done: 0 }, 'Ship', '', { text: 'x'.repeat(400), done: true }], outputs: ['https://github.com/a/b/pull/12', { label: 'Notes', url: 'javascript:alert(1)' }, { label: 'Report', file: 'C:\\x\\report.html' }, 7], question: 'Which one?' });
  assert.equal(r.state, 'review'); assert.equal(r.note, 'It works.\n\nReally.'); assert.deepEqual(r.steps.map((s) => s.done), [true, false, false, true]); assert.ok(r.steps[3].text.length <= 200);
  assert.deepEqual(r.outputs, [{ kind: 'pr', label: 'b #12', url: 'https://github.com/a/b/pull/12' }, { kind: 'file', label: 'Report', file: 'C:\\x\\report.html' }]); assert.equal(r.question, 'Which one?');
  assert.deepEqual(P.cleanReport({ outputs: ['\\\\server\\share\\a.docx', { file: '//server/share/a.docx' }, { file: '/\\server\\a' }] }).outputs, [], 'no network path: opening one sends your Windows login to that server'); assert.equal(P.cleanReport({ outputs: ['/home/me/a.md'] }).outputs.length, 1);
  assert.deepEqual(P.cleanReport({ steps: ['a', 'b', 'c'], done_steps: 2 }).steps.map((s) => s.done), [true, true, false]); assert.equal(P.cleanReport({ done_steps: 3 }).upTo, 3); assert.equal('upTo' in P.cleanReport({ steps: ['a'] }), false);
  assert.deepEqual(P.settled([{ text: 'a', done: false }], 'review'), [{ text: 'a', done: true }]); assert.deepEqual(P.settled([{ text: 'a', done: true }, { text: 'b', done: false }], 'done').map((s) => s.done), [true, false]); assert.equal(P.settled([{ text: 'a', done: false }], 'waiting')[0].done, false);
  assert.equal(P.cleanReport({ state: 'finished' }).state, 'done'); assert.equal(P.cleanReport({ state: 'blocked' }).state, 'waiting'); assert.equal(P.cleanReport({ state: 'whatever' }).state, ''); assert.deepEqual(P.cleanReport(null), { state: '', note: '', steps: null, outputs: null, question: '' });
});

test('the report line of a worker without tools is found in its answer, wherever it stands, and taken out of the text', () => {
  const j = '{"state":"review","note":"Done & checked: \\"quoted\\" {braces}","steps":[["Add",true]],"outputs":["https://github.com/a/b/pull/3"]}';
  for (const text of [`TASK REPORT ${j}\nThe rest of it.`, `Hello.\n\nTASK REPORT: ${j} The rest of it.`, '**TASK REPORT** ```json\n' + j + '\n```\nThe rest of it.']) { const r = P.readReport(text); assert.equal(r.report.state, 'review', text); assert.equal(r.report.note, 'Done & checked: "quoted" {braces}'); assert.ok(/The rest of it\.$/.test(r.text.trim()) && !/TASK REPORT|"state"/.test(r.text), r.text); }
  assert.equal(P.readReport('No report here').report, null); assert.equal(P.readReport('TASK REPORT {"state":"review","note":"cut of').report, null);
});

test('where a task stands when its worker stops: its own word first, then what happened', () => {
  const after = (task, end) => { const r = P.afterRun({ state: 'working', ...task }, end); return [r.state, r.note || '']; };
  assert.equal(after({}, { reported: 'review' })[0], 'review'); assert.equal(after({}, { reported: 'done' })[0], 'done'); assert.equal(after({}, { reported: 'waiting' })[0], 'waiting');
  assert.deepEqual(after({}, { error: 'It broke.' }), ['waiting', 'It stopped with an error: It broke.']); assert.deepEqual(after({}, { stopped: true }), ['waiting', 'You stopped it.']); assert.match(after({}, { limit: true, error: 'limit' })[1], /usage limit/);
  assert.equal(after({ outputs: [{ kind: 'pr', url: 'x' }] }, {})[0], 'review'); assert.equal(after({}, { changed: 3 })[0], 'review'); assert.equal(after({}, {})[0], 'done'); assert.equal(after({}, { reported: 'working' })[0], 'done', 'it stopped without a last word');
  assert.equal(P.afterRun({ state: 'done' }, {}).state, 'done');
});

test('a project remembers lines, once each, and forgets one', () => {
  const w = store(); try { const { project: p } = w.s.create(base); w.s.remember(p.id, ' Target the main branch. '); w.s.remember(p.id, 'Target the main branch.'); w.s.remember(p.id, 'No em dashes.'); assert.deepEqual(w.s.get(p.id).memory.map((m) => m.text), ['Target the main branch.', 'No em dashes.']); w.s.forget(p.id, w.s.get(p.id).memory[0].id); assert.deepEqual(w.s.get(p.id).memory.map((m) => m.text), ['No em dashes.']); assert.match(w.s.remember(p.id, '  ').error, /empty/); } finally { w.done(); }
});

test('the counts the list and the header show', () => {
  const c = P.counts({ tasks: [['waiting'], ['working'], ['working'], ['queued'], ['review'], ['done'], ['done']].map(([state]) => ({ state })) }); assert.deepEqual(c, { waiting: 1, working: 2, queued: 1, review: 1, done: 2, open: 5 });
  assert.equal(P.words(c), '1 waits for you, 2 working'); assert.equal(P.words(P.counts({ tasks: [{ state: 'review' }, { state: 'review' }] })), '2 to review'); assert.equal(P.words(P.counts({ tasks: [{ state: 'done' }] })), 'All done'); assert.equal(P.words(P.counts({ tasks: [] })), 'No tasks yet'); assert.equal(P.words(P.counts({ tasks: [{ state: 'queued' }] })), '1 queued');
});
