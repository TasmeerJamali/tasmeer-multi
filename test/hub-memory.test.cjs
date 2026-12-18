// Memory and learning through a real hub (Dec 18, 2026, package I): shared notes reach the run, the `remember` tool waits for Keep and is
// refused in a scheduled run, "Learn from this chat" with a stand-in helper (write, .bak, Undo), a chat bundle round trip, recipes.
// Each case runs the hub in a child Node with a made-up home and the fake Claude (test/fixtures/fake-claude.cjs), like
// test/hub-schedules.test.cjs. The fake writes how it was started to TM_FAKE_ARGV_FILE and what it was told to TM_FAKE_IN_FILE.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src');
const MAIN = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const CHAT = 'claude:' + MAIN;
const T0 = Date.parse('2026-12-18T12:00:00Z'); const H = 3600e3;

function inChild(body, { env: extra = {}, prefs = null } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-hubmem-'));
  const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data');
  fs.cpSync(path.join(__dirname, 'fixtures', 'home'), home, { recursive: true });
  fs.mkdirSync(path.join(data, 'mixed'), { recursive: true });
  fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}');
  fs.writeFileSync(path.join(tmp, 'clock'), String(T0));
  const work = path.join(tmp, 'work'); fs.mkdirSync(work);
  if (prefs) fs.writeFileSync(path.join(data, 'prefs.json'), JSON.stringify(prefs));
  const argvFile = path.join(tmp, 'argv.jsonl'); const inFile = path.join(tmp, 'in.jsonl');
  const script = `
    const fs = require('fs'); const path = require('path'); const http = require('http');
    const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))});
    const rec = [];
    const host = { emit: (ch, d) => rec.push([ch, d === undefined ? null : JSON.parse(JSON.stringify(d))]), menu: (items) => rec.push(['(menu)', items]), message: async (o) => { rec.push(['(message)', o]); return { response: 0 }; }, saveText: async (name, text) => { rec.push(['(save)', { name, text }]); }, pickFolder: async () => null,
      openExternal() {}, openPath() {}, reveal() {}, notify: (n) => rec.push(['(notify)', { title: n.title, body: n.body }]), attention() {}, setTheme() {}, isLooking: () => false, signIn() {}, restart() {}, clipboard: null, caps: { files: false } };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (f, ms = 15000, what = 'it') => { const t0 = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await wait(30); } };
    const ev = (ch) => rec.filter(([c]) => c === ch).map(([, d]) => d);
    const DATA = ${JSON.stringify(data)}; const HOME = ${JSON.stringify(home)}; const WORK = ${JSON.stringify(work)}; const CLOCK = ${JSON.stringify(path.join(tmp, 'clock'))};
    const T0 = ${T0}; const H = 3600e3; const CHAT = ${JSON.stringify(CHAT)};
    const setClock = (ms) => fs.writeFileSync(CLOCK, String(ms));
    const lines = (f) => { try { return fs.readFileSync(f, 'utf8').trim().split('\\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
    const argvs = () => lines(${JSON.stringify(argvFile)}).filter((x) => Array.isArray(x.argv));
    const told = () => lines(${JSON.stringify(inFile)}).filter((m) => m.type === 'user').map((m) => (typeof m.message.content === 'string' ? m.message.content : JSON.stringify(m.message.content)));
    const post = (port, body) => new Promise((res, rej) => { const req = http.request({ host: '127.0.0.1', port: Number(port), path: '/tool', method: 'POST', headers: { 'content-type': 'application/json' } }, (r) => { let d = ''; r.on('data', (c) => { d += c; }); r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(e); } }); }); req.on('error', rej); req.end(JSON.stringify(body)); });
    const toolEnvOf = (a) => JSON.parse(fs.readFileSync(a.argv[a.argv.indexOf('--mcp-config') + 1].replace(/"/g, ''), 'utf8')).mcpServers.tasmeer_multi.env;
    const sysFileOf = (a) => fs.readFileSync(a.argv[a.argv.indexOf('--append-system-prompt-file') + 1].replace(/"/g, ''), 'utf8');
    const listed = (key) => (ev('sessions').pop() || []).find((s) => s.key === key) || null;
    const hub = createAppHub({ root: DATA, host, opts: { where: 'desktop', browsers: false } });
    hub.start();
    (async () => { await hub.handlers.init(); await wait(300); ${body} })().then((v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v)); process.exit(0); },
      (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'),
    TM_CLAUDE_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-claude.cjs')}"`, TM_FAKE_HOME_WRITE: '1', TM_FAKE_ARGV_FILE: argvFile, TM_FAKE_IN_FILE: inFile, TM_BG_GRACE_MS: '300',
    TM_SCHEDULE_CLOCK_FILE: path.join(tmp, 'clock'), TM_SCHEDULE_TICK_MS: '100', TM_NO_SEARCH: '1', ...extra };
  for (const k of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC)/.test(k)) delete env[k];
  delete env.ELECTRON_RUN_AS_NODE; delete env.CODEX_HOME;
  const out = JSON.parse(execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 90000 }));
  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* a child still closing */ }
  if (out && out.threw) throw new Error(out.threw);
  return out;
}
// the tool call a Claude run makes, through the app's bridge
const CALL = `const call = (env, tool, args) => post(env.TM_BRIDGE_PORT, { token: env.TM_BRIDGE_TOKEN, tool, args });`;

test('shared notes reach every run: Claude gets one system file (run note, then the notes); a changed note is in the next run', () => {
  const got = inChild(`
    const none = await hub.handlers.notes();
    const set = await hub.handlers['notes-set'](null, 'Call me Tas.\\nAlways use plain words.');
    await hub.handlers.send(null, CHAT, 'first message'); await until(() => argvs().length >= 1, 15000, 'the run');
    const a1 = argvs()[0]; const sys1 = sysFileOf(a1);
    await wait(900); // the reply ends; the next message starts a new process after the idle one closes
    await hub.handlers['notes-set'](null, 'Only plain words.');
    await until(() => !listed(CHAT) || !listed(CHAT).running, 15000, 'the run to end'); await wait(800);
    await hub.handlers.send(null, CHAT, 'second message'); await until(() => told().some((t) => /second message/.test(t)), 15000, 'the second message');
    const all = argvs().map((a) => a.argv.includes('--append-system-prompt-file') ? sysFileOf(a) : '');
    return { none, set, sys1, flags: argvs().map((a) => a.argv.filter((x) => /system-prompt/.test(x))), all, tooBig: await hub.handlers['notes-set'](null, 'x'.repeat(2001)), now: await hub.handlers.notes() };`);
  assert.deepEqual(got.none, { text: '', max: 2000 }); assert.equal(got.set.ok, true);
  assert.match(got.sys1, /This turn runs inside Tasmeer Multi/, 'the run note is still there'); assert.match(got.sys1, /Notes from the user[^\n]*\nCall me Tas\.\nAlways use plain words\./);
  assert.deepEqual(got.flags[0], ['--append-system-prompt-file'], 'a file, never the text on the command line');
  assert.ok(got.all.some((t) => /Only plain words\./.test(t) && !/Call me Tas/.test(t)), 'the changed note reached the next run: ' + JSON.stringify(got.all.map((t) => t.slice(-60))));
  assert.match(got.tooBig.error, /2001 characters/); assert.equal(got.now.text, 'Only plain words.');
});

test('remember: the note waits for Keep (nothing is added before), Discard adds nothing, Keep adds one line; a full or repeated note is refused plainly', () => {
  const got = inChild(`
    await hub.handlers.send(null, CHAT, 'work [STEP]'); await until(() => argvs().some((x) => x.argv.includes('--mcp-config')), 15000, 'the run');
    const env = toolEnvOf(argvs().find((x) => x.argv.includes('--mcp-config'))); ${CALL}
    const notesOnDisk = () => { try { return fs.readFileSync(path.join(DATA, 'notes.md'), 'utf8'); } catch { return ''; } };
    const r1 = await call(env, 'remember', { text: 'I like tabs' });
    const waiting = (await hub.handlers['remember-list']()).items; const event = ev('remember').pop();
    const before = notesOnDisk();
    const no = await hub.handlers['remember-answer'](null, waiting[0].id, false);
    const afterDiscard = notesOnDisk(); const stillWaiting = (await hub.handlers['remember-list']()).items.length;
    await call(env, 'remember', { text: 'Reply in plain words' });
    const w2 = (await hub.handlers['remember-list']()).items[0];
    const yes = await hub.handlers['remember-answer'](null, w2.id, true);
    const again = await hub.handlers['remember-answer'](null, w2.id, true);
    const dup = await call(env, 'remember', { text: 'reply in plain words' });
    await hub.handlers['notes-set'](null, 'y'.repeat(1990));
    const full = await call(env, 'remember', { text: 'a note that does not fit in what is left' });
    const empty = await call(env, 'remember', { text: '  ' });
    return { r1, waitingText: waiting.map((w) => w.text), eventN: event.items.length, before, no, afterDiscard, stillWaiting, yes, again, dup, full, empty };`, { env: { TM_FAKE_STEP_MS: '12000' } });
  assert.match(got.r1.text, /only if they press Keep/); assert.deepEqual(got.waitingText, ['I like tabs']); assert.equal(got.eventN, 1, 'the window is told');
  assert.equal(got.before, '', 'nothing was added before Keep'); assert.equal(got.no.kept, false); assert.equal(got.afterDiscard, ''); assert.equal(got.stillWaiting, 0);
  assert.equal(got.yes.kept, true); assert.equal(got.yes.text, '- Reply in plain words'); assert.match(got.again.error, /already answered/);
  assert.match(got.dup.error, /already in the notes/); assert.match(got.full.error, /Settings > Notes/); assert.match(got.empty.error, /Say what/);
});

test('remember is refused in a scheduled run (an unattended one), with a plain reason; the notes stay empty', () => {
  const got = inChild(`
    await hub.handlers['schedule-save'](null, null, { name: 'Boss', text: 'long job [STEP]', when: { kind: 'every', hours: 1 }, target: { kind: 'new', folder: WORK, accountId: 'main-claude' } });
    setClock(T0 + H + 1000);
    await until(() => told().some((t) => /Scheduled: Boss/.test(t)), 15000, 'the scheduled run'); await until(() => argvs().some((x) => x.argv.includes('--mcp-config')), 5000, 'its tools');
    const env = toolEnvOf(argvs().filter((x) => x.argv.includes('--mcp-config')).pop()); ${CALL}
    const refused = await call(env, 'remember', { text: 'sneaky' });
    return { refused, waiting: (await hub.handlers['remember-list']()).items.length, notes: (await hub.handlers.notes()).text };`, { env: { TM_FAKE_STEP_MS: '10000' } });
  assert.match(got.refused.error, /^Refused: this run was started without the user/); assert.equal(got.waiting, 0); assert.equal(got.notes, '');
});

const SKILL_REPLY = '{"name":"Release Checklist","description":"Run the release checks in order.","body":"# Steps\\u000a1. Run tests\\u000a2. Tag it"}'; // (newlines are written as a unicode escape: the fake turns a backslash and n into a line break itself)
test('learn from a chat: a stand-in helper proposes a skill; approving writes ~/.claude/skills/<name>/SKILL.md; Undo removes it; saving over an existing one keeps SKILL.md.bak', () => {
  const got = inChild(`
    const run = await hub.handlers['learn-run'](null, CHAT);
    const helperArgv = argvs().filter((x) => x.argv.includes('--no-session-persistence')).pop();
    const f = path.join(HOME, '.claude', 'skills', 'release-checklist', 'SKILL.md');
    const before = fs.existsSync(f);
    const saved = await hub.handlers['learn-save'](null, run.skill); const text1 = fs.readFileSync(f, 'utf8');
    const undone = await hub.handlers['learn-undo'](null, saved.undoId); const afterUndo = fs.existsSync(f);
    await hub.handlers['learn-save'](null, run.skill);
    const edited = { ...run.skill, body: '# Steps\\n1. Run tests\\n2. Tag it\\n3. Post it' };
    const pv = await hub.handlers['learn-preview'](null, edited);
    const saved2 = await hub.handlers['learn-save'](null, edited);
    const bak = fs.readFileSync(f + '.bak', 'utf8'); const text2 = fs.readFileSync(f, 'utf8');
    const undone2 = await hub.handlers['learn-undo'](null, saved2.undoId); const restored = fs.readFileSync(f, 'utf8');
    return { run, helperMode: helperArgv && helperArgv.argv[helperArgv.argv.indexOf('--permission-mode') + 1], before, saved, text1, undone, afterUndo, pv, saved2, bak, text2, undone2, restored, firstText: text1 };`, { env: { TM_FAKE_ANSWER: SKILL_REPLY } });
  assert.equal(got.run.skill.name, 'release-checklist'); assert.match(got.run.skill.body, /1\. Run tests/); assert.equal(got.run.preview.exists, false);
  assert.equal(got.helperMode, 'default', 'the helper only reads (Ask mode)'); assert.equal(got.before, false, 'nothing is written before approval');
  assert.equal(got.saved.ok, true); assert.match(got.text1, /^---\nname: release-checklist\ndescription: Run the release checks in order\.\n---\n/);
  assert.equal(got.undone.ok, true); assert.equal(got.afterUndo, false);
  assert.equal(got.pv.preview.exists, true); assert.deepEqual(got.pv.preview.diff.filter((x) => x.t === '+').map((x) => x.line), ['3. Post it']);
  assert.equal(got.saved2.replaced, true); assert.equal(got.bak, got.firstText, 'the old version is kept as SKILL.md.bak'); assert.match(got.text2, /3\. Post it/);
  assert.equal(got.undone2.ok, true); assert.equal(got.restored, got.firstText);
});

test('learn from a chat: a helper that gives no skill, and a chat that cannot be found, are said plainly', () => {
  const got = inChild(`
    const bad = await hub.handlers['learn-run'](null, CHAT); const gone = await hub.handlers['learn-run'](null, 'claude:nope');
    return { bad, gone, skills: fs.existsSync(path.join(HOME, '.claude', 'skills')) };`, { env: { TM_FAKE_ANSWER: 'I cannot do that.' } });
  assert.match(got.bad.error, /did not give a skill/); assert.match(got.gone.error, /not in the list/); assert.equal(got.skills, false);
});

test('chat bundle round trip in a temp home: export a chat, import it under a NEW id into the right project folder, it opens; the original is untouched; junk is refused', () => {
  const got = inChild(`
    const orig = path.join(HOME, '.claude', 'projects', '-tmp-demo', '${MAIN}.jsonl'); const origText = fs.readFileSync(orig, 'utf8');
    const ex = await hub.handlers['chat-export-bundle'](null, CHAT); const saved = ev('(save)').pop();
    const md = await hub.handlers['chat-export-safe'](null, CHAT); const mdSaved = ev('(save)').pop();
    const imp = await hub.handlers['chat-import-bundle'](null, saved.text);
    const opened = ev('select').pop(); const view = ev('view').pop();
    const file = path.join(HOME, '.claude', 'projects', '-tmp-demo', imp.key.split(':')[1] + '.jsonl');
    const bad = await hub.handlers['chat-import-bundle'](null, 'this is not a bundle');
    const files = fs.readdirSync(path.join(HOME, '.claude', 'projects', '-tmp-demo')).filter((f) => f.endsWith('.jsonl'));
    return { ex, saveName: saved.name, kind: JSON.parse(saved.text).kind, mdName: mdSaved.name, md, imp, opened, viewKey: view && view.key, newFile: fs.existsSync(file), sameContent: fs.readFileSync(file, 'utf8').split('\\n').filter(Boolean).length === origText.split('\\n').filter(Boolean).length + 1, origSame: fs.readFileSync(orig, 'utf8') === origText, bad, files: files.length, listedTitle: (listed(imp.key) || {}).title };`);
  assert.equal(got.ex.ok, true); assert.match(got.saveName, /\.chat\.json$/); assert.equal(got.kind, 'tasmeer-multi-chat'); assert.match(got.mdName, /\(secrets hidden\)\.md$/);
  assert.equal(got.imp.ok, true); assert.notEqual(got.imp.key, CHAT); assert.match(got.imp.key, /^claude:[0-9a-f-]{36}$/);
  assert.equal(got.newFile, true); assert.equal(got.origSame, true); assert.equal(got.opened, got.imp.key, 'it is opened'); assert.equal(got.viewKey, got.imp.key);
  assert.match(got.bad.error, /not a Tasmeer Multi chat bundle/); assert.equal(got.files, 3, 'the two chats that were there, and the one imported');
});

test('recipes: create (with a schedule through the schedules package), start (the settings reach the run), edit, delete (the schedule is said to stay)', () => {
  const got = inChild(`
    const def = await hub.handlers['recipe-defaults'](null, CHAT);
    const made = await hub.handlers['recipe-save'](null, null, { name: 'Weekly review', folder: WORK, accountId: 'main-claude', model: 'sonnet', effort: 'high', mode: 'ask', text: 'Review the week please', schedule: { when: { kind: 'daily', time: '09:00' } } });
    const id = made.id; const row = made.items.find((r) => r.id === id);
    const scheds = (await hub.handlers.schedules()).items;
    const started = await hub.handlers['recipe-start'](null, id);
    await until(() => told().some((t) => /Review the week please/.test(t)), 15000, 'the first message');
    const a = argvs().filter((x) => x.argv.includes('--model')).pop();
    const nameless = await hub.handlers['recipe-save'](null, null, { name: ' ', folder: WORK });
    const noMsgSched = await hub.handlers['recipe-save'](null, null, { name: 'No text', folder: WORK, schedule: { when: { kind: 'daily', time: '09:00' } } });
    const edited = await hub.handlers['recipe-save'](null, id, { name: 'Weekly review 2', folder: WORK, accountId: 'main-claude', model: 'sonnet', effort: 'high', mode: 'ask', text: 'Review it', schedule: undefined });
    const noText = await hub.handlers['recipe-save'](null, null, { name: 'Just settings', folder: WORK, accountId: 'main-claude', mode: 'full', model: 'opus', effort: 'low' });
    const opened = await hub.handlers['recipe-start'](null, noText.id);
    const del = await hub.handlers['recipe-delete'](null, id);
    const gone = await hub.handlers['recipe-start'](null, id);
    await hub.handlers['recipe-save'](null, noText.id, { name: 'Just settings', folder: path.join(WORK, 'missing'), accountId: 'main-claude' });
    const missing = await hub.handlers['recipe-start'](null, noText.id);
    return { def, made: { ok: made.ok, text: row.accountText !== undefined, sched: row.schedule }, schedNames: scheds.map((s) => [s.name, s.target.kind, s.target.folder === WORK, s.by]), started: { ok: started.ok, key: !!started.key }, model: a.argv[a.argv.indexOf('--model') + 1], effort: a.argv[a.argv.indexOf('--effort') + 1], mode: a.argv[a.argv.indexOf('--permission-mode') + 1], cwdOk: path.resolve(a.cwd).toLowerCase() === path.resolve(WORK).toLowerCase(),
      nameless, noMsgSched, edited: edited.items.find((r) => r.id === id).name, opened, selectedNew: ev('select').includes('new'), del: { ok: del.ok, kept: del.scheduleKept, left: del.items.map((r) => r.name) }, gone, missing };`);
  assert.equal(got.def.mode, 'full', 'the chat\'s own mode fills the form'); assert.ok(Array.isArray(got.def.options.accounts) && got.def.options.accounts.length);
  assert.equal(got.made.ok, true); assert.match(got.made.sched.text, /9:00/); assert.deepEqual(got.schedNames, [['Weekly review', 'new', true, 'recipe: Weekly review']]);
  assert.equal(got.started.ok, true); assert.equal(got.started.key, true); assert.equal(got.model, 'sonnet'); assert.equal(got.effort, 'high'); assert.equal(got.mode, 'default'); assert.equal(got.cwdOk, true);
  assert.match(got.nameless.error, /name/); assert.match(got.noMsgSched.error, /needs a first message/); assert.equal(got.edited, 'Weekly review 2');
  assert.equal(got.opened.opened, 'new'); assert.equal(got.selectedNew, true);
  assert.equal(got.del.ok, true); assert.equal(got.del.kept, true); assert.ok(!got.del.left.includes('Weekly review 2')); assert.match(got.gone.error, /gone/); assert.match(got.missing.error, /folder is gone/);
});
