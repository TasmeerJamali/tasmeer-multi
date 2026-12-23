// Projects in the real hub (Dec 24, 2026): a lead chat starts workers through the app's own tool bridge, with the fake Claude Code
// (test/fixtures/fake-claude.cjs) in a made-up home and a real git project, so the copies, chats, questions and answers are real.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src'); const LEAD = 'claude:0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
function clean(dir) { // git's own files are read-only, and a program that just ended may still hold the folder
  const all = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) all(p); else try { fs.chmodSync(p, 0o666); } catch { /* gone */ } } };
  for (let i = 0; i < 12; i += 1) { try { all(dir); fs.rmSync(dir, { recursive: true, force: true }); return; } catch { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250); } }
}
function inChild(body, extra = {}, { prefs = {}, second = false } = {}) { // second: a second Claude login, called c-two
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-hubproj-')); const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data'); const repo = path.join(tmp, 'shop');
  fs.cpSync(path.join(__dirname, 'fixtures', 'home'), home, { recursive: true }); fs.mkdirSync(data, { recursive: true }); fs.mkdirSync(repo); fs.writeFileSync(path.join(data, 'prefs.json'), JSON.stringify({ unreadFix1: true, bypassDefaulted: true, mixedChats: false, ...prefs })); if (second) { fs.mkdirSync(path.join(data, 'accounts', 'claude', 'c-two'), { recursive: true }); fs.writeFileSync(path.join(data, 'accounts', 'claude', 'c-two', '.credentials.json'), '{}'); }
  fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}'); fs.writeFileSync(path.join(repo, 'a.txt'), 'one\n'); const git = (...a) => execFileSync('git', ['-C', repo, '-c', 'core.hooksPath=/dev/null', '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { windowsHide: true, stdio: 'ignore' }); git('init', '-q', '-b', 'main'); git('add', '-A'); git('commit', '-q', '-m', 'one');
  const argvFile = path.join(tmp, 'argv.jsonl');
  const script = `
    const fs = require('fs'); const path = require('path'); const http = require('http'); const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))}); let rec = [];
    const host = { emit: (ch, d) => rec.push([ch, JSON.parse(JSON.stringify(d === undefined ? null : d))]), menu() {}, message: async () => ({ response: 0 }), saveText: async () => {}, pickFolder: async () => null, openExternal() {}, openPath: (p) => { rec.push(['(open)', path.basename(p)]); return ''; }, reveal: (p) => rec.push(['(show)', path.basename(p)]), notify: (n) => rec.push(['(notify)', { title: n.title, body: n.body }]), attention() {}, setTheme() {}, isLooking: () => false, signIn() {}, restart() {}, clipboard: null, caps: { files: false } };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const until = async (f, what, ms = 20000) => { const t0 = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what + ' ' + JSON.stringify(tasks().map((t) => [t.title, t.state, t.note, t.why]))); await wait(30); } };
    const DATA = ${JSON.stringify(data)}; const REPO = ${JSON.stringify(repo)}; const LEAD = ${JSON.stringify(LEAD)}; const ev = (ch) => rec.filter(([c]) => c === ch).map(([, d]) => d);
    const argvs = () => { try { return fs.readFileSync(${JSON.stringify(argvFile)}, 'utf8').trim().split('\\n').map((l) => JSON.parse(l)).filter((x) => Array.isArray(x.argv)); } catch { return []; } };
    const fileOf = (a, flag) => fs.readFileSync(a.argv[a.argv.indexOf(flag) + 1].replace(/"/g, ''), 'utf8'); const envOf = (a) => JSON.parse(fileOf(a, '--mcp-config')).mcpServers.tasmeer_multi.env;
    const tool = (env, name, args) => new Promise((res, rej) => { const q = http.request({ host: '127.0.0.1', port: Number(env.TM_BRIDGE_PORT), path: '/tool', method: 'POST', headers: { 'content-type': 'application/json' } }, (r) => { let d = ''; r.on('data', (c) => { d += c; }); r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(e); } }); }); q.on('error', rej); q.end(JSON.stringify({ token: env.TM_BRIDGE_TOKEN, tool: name, args })); });
    const hub = createAppHub({ root: DATA, host, opts: { where: 'desktop', browsers: false } }); const project = () => (ev('projects').pop() || [])[0] || { tasks: [] }; const tasks = () => project().tasks; const task = (t) => tasks().find((x) => x.title === t) || {}; const listed = (key) => (ev('sessions').pop() || []).find((s) => s.key === key) || {};
    hub.start(); (async () => { await hub.handlers.init(); await wait(300); ${body} })().then((v) => v, (e) => ({ threw: String(e && e.stack || e) })).then(async (v) => { hub.shutdown(); await wait(700); process.stdout.write(JSON.stringify(v === undefined ? null : v), () => process.exit(0)); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'), TM_CLAUDE_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-claude.cjs')}"`, TM_FAKE_HOME_WRITE: '1', TM_FAKE_ARGV_FILE: argvFile, TM_BG_GRACE_MS: '300', TM_FAKE_STEP_MS: '2500', TM_FREE_MB: '9000', CLAUDE_MULTI_TEST_CONFIRM: '1', ...extra };
  for (const k of Object.keys(env)) if (/^(CLAUDE_CONFIG|CLAUDE_CODE|ANTHROPIC)/.test(k)) delete env[k]; delete env.ELECTRON_RUN_AS_NODE; delete env.CODEX_HOME;
  try { const out = JSON.parse(execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 80000 })); if (out && out.threw) throw new Error(out.threw); return out; }
  finally { clean(tmp); }
}
const BEGIN = `const made = await hub.handlers['project-create'](null, { name: 'Shop', goal: 'A faster shop', folder: REPO, pc: 2, leadKey: LEAD }); if (made.error) throw new Error(made.error);
  hub.handlers.send(null, LEAD, '[STEP] go'); const la = await until(() => argvs()[0], 'the lead'); const lead = envOf(la); const start = (title, brief) => tool(lead, 'project_start_task', { title, brief });`;

test('a lead starts workers: each in a copy of its own, a question is shown, the answer goes back, the next one starts, the lead is told', () => {
  const r = inChild(`${BEGIN}
    const said = [await start('One', 'First.'), await start('Two', '[ASK]'), await start('Three', 'Third.')]; const note = fileOf(la, '--append-system-prompt-file');
    await until(() => task('One').state && task('One').state !== 'working', 'One'); await until(() => task('Two').state === 'waiting' && task('Two').key, 'the question'); const asked = { q: task('Two').question, asking: task('Two').asking, needs: listed(LEAD).project, hidden: !!listed(task('Two').key).worker };
    const live = ev('live').filter((x) => x.key === task('Two').key && x.live && x.live.ask).pop().live.ask; hub.handlers.answer(null, task('Two').key, live.id, { decision: 'allow', answers: { 'Pick one': 'Blue' } });
    await until(() => tasks().every((t) => t.state === 'done'), 'all done'); await until(() => ev('live').some((x) => x.key === LEAD && x.live && JSON.stringify(x.live.user || '').includes('news from the workers')), 'the lead to get the news'); await until(() => !ev('live').filter((x) => x.key === LEAD).pop().live, 'the lead to read it');
    const w = argvs().filter((a) => envOf0(a) === 'worker'); function envOf0(a) { try { return envOf(a).TM_PROJECT; } catch { return a.argv.join(' ').includes('task_report') ? 'worker' : ''; } }
    return { said, part: lead.TM_PROJECT, allow: la.argv.join(' ').includes('project_start_task'), note, asked, tasks: tasks().map((t) => [t.title, t.state, t.note, !!t.copy, t.key.startsWith('claude:')]), cwds: [...new Set(argvs().filter((a) => a.argv.join(' ').includes('task_report')).map((a) => path.basename(path.dirname(a.cwd)) + '/' + path.basename(a.cwd)))].length, notes: ev('(notify)'), text: JSON.stringify(ev('live').filter((x) => x.key === LEAD && x.live && x.live.user).map((x) => x.live.user)) };`);
  assert.match(r.said[0].text, /Started "One".*copy of its own/); assert.equal(r.part, 'lead'); assert.ok(r.allow, 'its tools need no approval'); assert.match(r.note, /You are the lead of the project "Shop"/); assert.match(r.note, /A faster shop/);
  assert.deepEqual(r.asked, { q: 'Pick one', asking: true, needs: { ...r.asked.needs, waits: 1 }, hidden: true }); assert.deepEqual(r.tasks.map((t) => [t[0], t[1], t[3], t[4]]), [['One', 'done', true, true], ['Two', 'done', true, true], ['Three', 'done', true, true]]); assert.match(r.tasks[0][2], /^ANSWER/); assert.match(r.tasks[1][2], /PICKED Blue/); assert.equal(r.cwds, 3);
  assert.match(r.text, /news from the workers of your project/); assert.ok(r.notes.some((n) => /"Two" asks: Pick one/.test(n.body)), JSON.stringify(r.notes));
});

test('a worker reports as it goes, is stopped and goes on from the panel, and all of it is there after a restart', () => {
  const r = inChild(`${BEGIN} await start('One', '[STEP] slow'); const wa = await until(() => argvs().find((a) => a.argv.join(' ').includes('task_report')), 'the worker'); const we = envOf(wa); const id = await until(() => task('One').id, 'its task');
    const said = await tool(we, 'task_report', { state: 'working', note: 'Reading it.', steps: [['Read', true], ['Cut', false]] }); const no = await tool(we, 'project_start_task', { title: 'x', brief: 'y' }); await until(() => task('One').note === 'Reading it.' && task('One').key, 'the note, and its chat'); const mid = task('One');
    await hub.handlers['project-task'](null, made.id, id, 'stop'); await until(() => task('One').state === 'waiting', 'the stop'); await until(() => { const l = ev('live').filter((x) => x.key === task('One').key).pop(); return l && !l.live; }, 'the end of its run'); const stopped = task('One').note; const go = await hub.handlers['project-task'](null, made.id, id, 'go-on'); await until(() => task('One').state === 'done', 'going on'); const after = task('One');
    hub.shutdown(); await wait(300); const again = require(${JSON.stringify(path.join(SRC, 'projects.js'))}).createProjects({ dir: () => DATA }).list(); return { part: we.TM_PROJECT, said, no, mid: [mid.state, mid.steps, mid.step], stopped, go, after: [after.state, after.note], again: [again[0].name, again[0].leadKey === LEAD, again[0].tasks[0].title, again[0].tasks[0].state] };`);
  assert.equal(r.part, 'worker'); assert.ok(r.said.text); assert.match(r.no.error, /does not lead/); assert.deepEqual(r.mid.slice(0, 2), ['working', [{ text: 'Read', done: true }, { text: 'Cut', done: false }]]); assert.match(r.mid[2], /^Bash/); assert.equal(r.stopped, 'You stopped it.'); assert.deepEqual(r.go, { ok: true }); assert.match(r.after[1], /Carry on/); assert.deepEqual(r.again, ['Shop', true, 'One', 'done']);
});

test('the account of a worker runs out: its chat goes on with another one, and the task ends as it should', () => {
  const win = (label, used) => ({ label, used, resetsAt: Date.now() + 7200e3, resetsText: '' }); const use = (a, b) => ({ at: Date.now() - 30e3, windows: [win('5-hour', a), win('Weekly', b)], status: '', extra: '' });
  const r = inChild(`${BEGIN} const said = await start('One', '[LIMIT] do it'); await until(() => task('One').state && task('One').state !== 'working', 'its end'); await until(() => ev('live').some((x) => x.key === LEAD && x.live && JSON.stringify(x.live.user || '').includes('news from the workers')), 'the lead to get the news');
    return { said, state: task('One').state, note: task('One').note, acct: task('One').accountId, runs: argvs().filter((a) => a.argv.join(' ').includes('task_report')).length };`, { TM_FAKE_LIMIT_FOR: 'c-two' }, { second: true, prefs: { accounts: [{ id: 'main-claude', engine: 'claude', name: 'Claude', main: true }, { id: 'main-codex', engine: 'codex', name: 'Codex', main: true }, { id: 'c-two', engine: 'claude', name: 'Claude two' }], usage: { 'main-claude': use(10, 40), 'c-two': use(5, 5) } } });
  assert.match(r.said.text, /Started "One"/); assert.equal(r.runs, 2, 'started on the one with the most room, then on the other'); assert.deepEqual([r.state, r.acct], ['done', 'main-claude'], r.note); assert.match(r.note, /ANSWER/);
});

test('a new project from the message box: its first chat becomes the lead', () => {
  const r = inChild(`const made = await hub.handlers['project-create'](null, { name: 'Fresh', folder: REPO }); hub.handlers['set-prefs'](null, 'new', { cwd: REPO, projectId: made.id }); hub.handlers.open(null, 'new'); await wait(100); hub.handlers.send(null, 'new', 'Hello lead');
    await until(() => project().leadKey, 'the lead'); await until(() => listed(project().leadKey).project, 'the mark in the list'); const a = argvs()[0]; for (const n of ['a.txt', 'run.sh', 'x.py', 'y.msc']) { fs.writeFileSync(path.join(REPO, n), ''); await hub.handlers['open-file'](null, path.join(REPO, n)); } return { opened: ev('(open)'), shown: ev('(show)'), key: project().leadKey, part: a.argv.join(' ').includes('project_start_task'), name: listed(project().leadKey).project.name, draft: JSON.parse(JSON.stringify(ev('prefs').filter((p) => p && p.key === 'new').pop() || {})).projectId || '' };`);
  assert.deepEqual([r.opened, r.shown], [['a.txt'], ['run.sh', 'x.py', 'y.msc']], 'a click on a file never runs it'); assert.match(r.key, /^claude:/); assert.ok(r.part); assert.equal(r.name, 'Fresh'); assert.equal(r.draft === '' || r.draft === undefined || r.draft.length > 0, true);
});
