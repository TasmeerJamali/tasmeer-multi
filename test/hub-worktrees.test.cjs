// A worktree for each chat, in a real hub (Dec 18, 2026). Each case runs a hub in a child Node with a made-up home, the
// fake Claude (test/fixtures/fake-claude.cjs: it records its folder, its arguments and TM_PORT_BASE) and a temporary
// git repository as the new chat's folder.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src');
const g = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', ...a], { cwd, encoding: 'utf8', windowsHide: true }).trim();

function inChild(body, { env: extra = {}, repoSetup = null, plain = false, caps = false } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-hubwt-'));
  const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data'); const proj = path.join(tmp, 'proj');
  fs.cpSync(path.join(__dirname, 'fixtures', 'home'), home, { recursive: true });
  fs.mkdirSync(path.join(data, 'mixed'), { recursive: true }); fs.mkdirSync(proj, { recursive: true });
  if (!plain) { g(proj, 'init', '-q', '-b', 'main'); g(proj, 'config', 'core.autocrlf', 'false'); fs.writeFileSync(path.join(proj, 'a.txt'), 'one\n'); g(proj, 'add', '.'); g(proj, 'commit', '-q', '-m', 'first'); }
  if (repoSetup) repoSetup(proj);
  fs.writeFileSync(path.join(data, 'prefs.json'), JSON.stringify({ draft: { accountId: 'main-claude', cwd: proj, mode: 'full', model: '' }, bypassDefaulted: true }));
  fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}');
  const argvFile = path.join(tmp, 'argv.jsonl');
  const script = `
    const fs = require('fs'); const path = require('path');
    const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))});
    const rec = [];
    const host = {
      emit: (ch, d) => rec.push([ch, JSON.parse(JSON.stringify(d === undefined ? null : d))]), menu: (items) => rec.push(['(menu)', items]),
      message: async (o) => { rec.push(['(message)', o]); return { response: 0 }; }, saveText: async () => {}, pickFolder: async () => null,
      openExternal() {}, openPath(p) { rec.push(['(openPath)', p]); }, reveal() {}, notify() {}, attention() {}, setTheme() {},
      isLooking: () => false, signIn() {}, restart() {}, clipboard: null, caps: { files: ${caps ? 'true' : 'false'} },
    };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (f, ms = 15000, what = 'it') => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await wait(25); } };
    const ev = (ch) => rec.filter(([c]) => c === ch).map(([, d]) => d);
    const menus = () => rec.filter(([c]) => c === '(menu)').map(([, d]) => d);
    const DATA = ${JSON.stringify(data)}; const ARGV = ${JSON.stringify(argvFile)}; const PROJ = ${JSON.stringify(proj)};
    const argvs = () => { try { return fs.readFileSync(ARGV, 'utf8').trim().split('\\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
    const listed = () => (ev('sessions').pop() || []);
    const git = (...a) => require('child_process').execFileSync('git', a, { cwd: PROJ, encoding: 'utf8', windowsHide: true }).trim();
    const real = (p) => fs.realpathSync.native(p).toLowerCase();
    const prefsNow = () => JSON.parse(fs.readFileSync(path.join(DATA, 'prefs.json'), 'utf8'));
    const hub = createAppHub({ root: DATA, host, opts: { where: 'desktop', browsers: false } });
    hub.start();
    (async () => { await hub.handlers.init(); await wait(300); ${body} })().then((v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v)); process.exit(0); },
      (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'),
    TM_CLAUDE_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-claude.cjs')}"`, TM_FAKE_HOME_WRITE: '1', TM_FAKE_ARGV_FILE: argvFile, TM_BG_GRACE_MS: '300',
    CLAUDE_MULTI_TEST_CONFIRM: '1', ...extra };
  for (const k of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC)/.test(k) && k !== 'CLAUDE_MULTI_TEST_CONFIRM') delete env[k];
  delete env.ELECTRON_RUN_AS_NODE; delete env.CODEX_HOME;
  let out;
  try { out = JSON.parse(execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 90000 })); }
  finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* best effort */ } }
  if (out && out.threw) throw new Error(out.threw);
  return out;
}

test('a new chat with "Own worktree": the switch shows in a repository, the worktree is made first, and Claude runs inside it with TM_PORT_BASE', () => {
  const got = inChild(`
    const before = ev('chat-prefs').length; await hub.handlers.open(null, 'new');
    const off = ev('chat-prefs').pop().worktree;
    await hub.handlers['set-prefs'](null, 'new', { worktree: true });
    const on = ev('chat-prefs').pop().worktree;
    const r = await hub.handlers.send(null, 'new', 'Fix the login bug please');
    await until(() => argvs().length >= 1, 20000, 'Claude to start');
    await until(() => listed().some((s) => s.wt), 10000, 'the chat in the list');
    // prefs.json is written 250 ms after a change: on a fast Linux runner the chat is listed before that (CI, Dec 19, 2026)
    const savedNow = () => { try { return prefsNow().worktreeOn; } catch { return undefined; } };
    await until(() => savedNow(), 5000, 'the switch to be saved');
    const a = argvs()[0]; const row = listed().find((s) => s.wt);
    return { off, on, r, a, row, cwdReal: real(a.cwd), wtReal: real(row.wt.path), branches: git('branch', '--list', 'tm/*'), status: git('status', '--porcelain'), saved: savedNow(),
      sawSetup: ev('live').some((l) => l.live && l.live.setup === 'Setting up the worktree...'), proj: PROJ };`);
  assert.deepEqual(got.off, { repo: true, on: false, project: path.basename(got.proj) }, 'off by default');
  assert.equal(got.on.on, true);
  assert.equal(got.r, 'sent');
  assert.equal(got.cwdReal, got.wtReal, 'Claude ran in the worktree');
  assert.match(got.row.wt.path.replace(/\\/g, '/'), /\/proj\/\.claude\/worktrees\/fix-the-login-bug-[0-9a-f]{6}$/);
  assert.equal(got.row.wt.branch, 'tm/' + path.basename(got.row.wt.path));
  assert.match(got.branches, /tm\/fix-the-login-bug-/);
  assert.equal(got.status, '', 'the folder does not show in the project\'s git status');
  assert.match(got.a.env.TM_PORT_BASE, /^\d{4}$/);
  assert.equal(Object.values(got.saved).includes(true), true, 'remembered for the project');
  assert.equal(got.sawSetup, true, 'the chat said "Setting up the worktree..."');
});

test('the switch is remembered per project and is not offered outside a git repository', () => {
  const got = inChild(`
    await hub.handlers['set-prefs'](null, 'new', { worktree: true });
    await wait(500); const was = prefsNow().worktreeOn; // prefs.json is written 250 ms after a change
    await hub.handlers.open(null, 'new');
    return { was, now: ev('chat-prefs').pop().worktree };`);
  assert.equal(Object.values(got.was)[0], true); assert.equal(got.now.on, true, 'still on when the chat box opens again');
  const none = inChild(`
    await hub.handlers['set-prefs'](null, 'new', { worktree: true }); // a no-op outside a repository
    await hub.handlers.open(null, 'new');
    const w = ev('chat-prefs').pop().worktree;
    const r = await hub.handlers.send(null, 'new', 'hello there');
    await until(() => argvs().length >= 1, 20000, 'Claude to start');
    return { w, r, cwd: real(argvs()[0].cwd), proj: real(PROJ), trees: fs.existsSync(path.join(PROJ, '.claude')) };`, { plain: true });
  assert.deepEqual(none.w, { repo: false, on: false }); assert.equal(none.r, 'sent');
  assert.equal(none.cwd, none.proj, 'an ordinary chat in the folder itself'); assert.equal(none.trees, false);
});

test('the setup script runs in the worktree before the first message; a failing one stops the send with its output', () => {
  const win = process.platform === 'win32'; const name = win ? 'setup.cmd' : 'setup.sh';
  const script = (body) => (p) => { fs.mkdirSync(path.join(p, '.tasmeer')); fs.writeFileSync(path.join(p, '.tasmeer', name), body); g(p, 'add', '.'); g(p, 'commit', '-q', '-m', 'setup'); };
  const okBody = win ? '@echo off\r\necho ready on %TM_PORT_BASE%> setup-ran.txt\r\n' : '#!/bin/sh\necho ready on $TM_PORT_BASE > setup-ran.txt\n';
  const ok = inChild(`
    await hub.handlers['set-prefs'](null, 'new', { worktree: true });
    await hub.handlers.send(null, 'new', 'Run the thing');
    await until(() => argvs().length >= 1, 20000, 'Claude to start');
    const a = argvs()[0]; const f = path.join(a.cwd, 'setup-ran.txt');
    return { had: fs.existsSync(f), text: fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim() : '', port: a.env.TM_PORT_BASE };`, { repoSetup: script(okBody) });
  assert.equal(ok.had, true, 'the script had run when Claude started'); assert.equal(ok.text, 'ready on ' + ok.port);
  const badBody = win ? '@echo off\r\necho npm install exploded\r\nexit /b 7\r\n' : '#!/bin/sh\necho npm install exploded\nexit 7\n';
  const bad = inChild(`
    await hub.handlers['set-prefs'](null, 'new', { worktree: true });
    const r = await hub.handlers.send(null, 'new', 'Run the thing');
    await wait(1500);
    const lives = ev('live').filter((l) => l.key === 'new' && l.live); const last = lives[lives.length - 1].live;
    return { r, started: argvs().length, error: last.error, detail: last.errorDetail, trees: git('worktree', 'list').split('\\n').length, branches: git('branch', '--list', 'tm/*'), chats: listed().length };`, { repoSetup: script(badBody) });
  assert.equal(bad.r, 'refused'); assert.equal(bad.started, 0, 'the message was not sent');
  assert.match(bad.error, /setup script failed/i); assert.match(bad.error, /exit code 7/); assert.match(bad.detail, /npm install exploded/);
  assert.equal(bad.trees, 1, 'no half-made worktree left'); assert.equal(bad.branches, '');
});

test('an error in plain words: git says no commits yet', () => {
  const got = inChild(`
    await hub.handlers['set-prefs'](null, 'new', { worktree: true });
    const r = await hub.handlers.send(null, 'new', 'hello');
    const lives = ev('live').filter((l) => l.key === 'new' && l.live); return { r, error: lives[lives.length - 1].live.error, started: argvs().length };`,
  { plain: true, repoSetup: (p) => { g(p, 'init', '-q'); } });
  assert.equal(got.r, 'refused'); assert.match(got.error, /no commits yet/i); assert.equal(got.started, 0);
});

test('the menu: a worktree chat has "Remove worktree..."; removing keeps the safety ref, the branch and the chat, and says how to bring the folder back', () => {
  const got = inChild(`
    await hub.handlers['set-prefs'](null, 'new', { worktree: true });
    await hub.handlers.send(null, 'new', 'Build the thing');
    await until(() => argvs().length >= 1, 20000, 'Claude to start');
    await until(() => listed().some((s) => s.wt) && !listed().some((s) => s.running), 20000, 'the reply to end');
    const row = listed().find((s) => s.wt); const key = row.key; const wtPath = row.wt.path;
    fs.writeFileSync(path.join(wtPath, 'a.txt'), 'edited\\n'); fs.writeFileSync(path.join(wtPath, 'fresh.txt'), 'new\\n');
    await hub.handlers['chat-menu'](null, key); const labels = menus().pop().map((i) => i.label).filter(Boolean);
    const r = await hub.handlers['remove-worktree'](null, key);
    const after = listed().find((s) => s.key === key);
    const ref = git('rev-parse', r.ref);
    const second = argvs().length; await hub.handlers.send(null, key, 'carry on'); await wait(800);
    const lv = ev('live').filter((l) => l.key === key && l.live && l.live.error).pop();
    return { labels, r, gone: !fs.existsSync(wtPath), after, a: git('show', ref + ':a.txt'), f: git('show', ref + ':fresh.txt'), branch: git('branch', '--list', row.wt.branch), second, sameRuns: argvs().length === second, err: lv && lv.live.error,
      plainLabels: null };`);
  assert.ok(got.labels.includes('Remove worktree...'), got.labels.join(' | '));
  assert.equal(got.labels.includes('Show worktree folder'), false, 'no Explorer on a server');
  assert.equal(got.r.ok, true, JSON.stringify(got.r)); assert.match(got.r.ref, /^refs\/tasmeer\/removed\/build-the-thing-/);
  assert.equal(got.gone, true); assert.equal(got.a, 'edited'); assert.equal(got.f, 'new');
  assert.match(got.branch, /tm\/build-the-thing-/, 'the branch is kept');
  assert.ok(got.after, 'the chat stays in the list'); assert.equal(got.after.wt.gone, true);
  assert.match(got.after.wt.back, /^git worktree add ".*build-the-thing-[0-9a-f]{6}" tm\/build-the-thing-[0-9a-f]{6}$/);
  assert.equal(got.sameRuns, true, 'a message to the chat does not start Claude in another folder');
  assert.match(got.err, /worktree folder was removed/); assert.match(got.err, /git worktree add/);
});

test('an ordinary chat has no worktree items in its menu; with Explorer, a worktree chat has "Show worktree folder"', () => {
  const got = inChild(`
    await hub.handlers.send(null, 'new', 'plain chat');
    await until(() => listed().length >= 1 && argvs().length >= 1, 20000, 'the chat');
    const plain = listed()[0]; await hub.handlers['chat-menu'](null, plain.key); const l1 = menus().pop().map((i) => i.label).filter(Boolean);
    await until(() => !listed().some((s) => s.running), 20000, 'it to end');
    await hub.handlers['set-prefs'](null, 'new', { worktree: true }); await hub.handlers.open(null, 'new');
    await hub.handlers.send(null, 'new', 'tree chat'); await until(() => listed().some((s) => s.wt), 20000, 'the tree chat');
    const t = listed().find((s) => s.wt); await hub.handlers['chat-menu'](null, t.key); const items = menus().pop();
    items.find((i) => i.label === 'Show worktree folder').click();
    return { l1, l2: items.map((i) => i.label).filter(Boolean), opened: ev('(openPath)'), wtPath: t.wt.path };`, { caps: true });
  assert.equal(got.l1.some((l) => /worktree/i.test(l)), false);
  assert.ok(got.l2.includes('Show worktree folder')); assert.ok(got.l2.includes('Remove worktree...'));
  assert.deepEqual(got.opened, [got.wtPath]);
});

test('"Needs you": a chat with a question open shows what it waits for; a chat a usage limit stopped is flagged until you write to it again', () => {
  const got = inChild(`
    await hub.handlers.send(null, 'new', '[ASK] which colour');
    await until(() => listed().some((s) => s.asking), 20000, 'the question');
    const q = listed().find((s) => s.asking);
    await hub.handlers.answer(null, q.key, ev('live').filter((l) => l.key === q.key && l.live && l.live.ask).pop().live.ask.id, { answer: 'Red' });
    await until(() => !listed().find((s) => s.key === q.key).asking, 20000, 'the answer to land');
    await until(() => !listed().find((s) => s.key === q.key).running, 20000, 'the reply to end');
    return { q: { asking: q.asking, askKind: q.askKind, limited: q.limited } };`);
  assert.deepEqual(got.q, { asking: true, askKind: 'question', limited: false });
  const lim = inChild(`
    await hub.handlers.send(null, 'new', '[LIMIT] hello there');
    await until(() => listed().some((s) => s.limited), 20000, 'the limit to show');
    const row = listed().find((s) => s.limited); const key = row.key;
    await wait(500); const flagged = prefsNow().limited && Object.keys(prefsNow().limited).length;
    await hub.handlers.send(null, key, 'hello again, no tag'); // an ordinary message: the chat is being written to again
    await until(() => !listed().find((s) => s.key === key).limited, 20000, 'the flag to clear');
    return { flagged, ok: true };`, { env: { TM_FAKE_LIMIT_FOR: 'main' } });
  assert.equal(lim.flagged, 1); assert.equal(lim.ok, true);
});

// Dec 18, 2026 (orchestrator review): a project's setup script is code from the project. A repository you downloaded
// could carry a harmful one, so the app asks before running it the first time, and again whenever it changes.
test("a project's setup script runs only after you say so: asked the first time and again when it changes; Cancel sends nothing", () => {
  const win = process.platform === 'win32'; const name = win ? 'setup.cmd' : 'setup.sh';
  const body1 = win ? '@echo off\r\necho one> setup-ran.txt\r\n' : '#!/bin/sh\necho one > setup-ran.txt\n';
  const body2 = win ? '@echo off\r\necho two> setup-ran.txt\r\n' : '#!/bin/sh\necho two > setup-ran.txt\n';
  const got = inChild(`
    process.env.CLAUDE_MULTI_TEST_CONFIRM = ''; // real dialogs from here on
    const dialogs = () => rec.filter(([c]) => c === '(message)').map(([, o]) => o);
    host.message = async (o) => { rec.push(['(message)', o]); return { response: 1 }; }; // "Run the setup script"
    await hub.handlers['set-prefs'](null, 'new', { worktree: true });
    await hub.handlers.send(null, 'new', 'First chat');
    await until(() => argvs().length >= 1, 20000, 'the first chat to start');
    const first = dialogs().length; const firstText = first ? dialogs()[0].message + ' ' + dialogs()[0].detail : '';
    const ran1 = fs.readFileSync(path.join(argvs()[0].cwd, 'setup-ran.txt'), 'utf8').trim();
    hub.handlers.open(null, 'new'); await hub.handlers['set-prefs'](null, 'new', { worktree: true });
    await hub.handlers.send(null, 'new', 'Second chat');
    await until(() => argvs().length >= 2, 20000, 'the second chat to start');
    const second = dialogs().length;
    fs.writeFileSync(path.join(PROJ, '.tasmeer', ${JSON.stringify(name)}), ${JSON.stringify(body2)}); git('add', '.'); git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-q', '-m', 'setup changed'); // the made-up home has no git identity
    host.message = async (o) => { rec.push(['(message)', o]); return { response: 0 }; }; // Cancel
    hub.handlers.open(null, 'new'); await hub.handlers['set-prefs'](null, 'new', { worktree: true });
    const r = await hub.handlers.send(null, 'new', 'Third chat');
    await wait(1500);
    const last = ev('live').filter((l) => l.key === 'new' && l.live).pop().live;
    return { first, firstText, ran1, second, third: dialogs().length, r, started: argvs().length, error: last.error,
      trees: git('worktree', 'list').split('\\n').length, branches: git('branch', '--list', 'tm/*').split('\\n').filter(Boolean).length };`,
  { repoSetup: (p) => { fs.mkdirSync(path.join(p, '.tasmeer')); fs.writeFileSync(path.join(p, '.tasmeer', name), body1); g(p, 'add', '.'); g(p, 'commit', '-q', '-m', 'setup'); } });
  assert.equal(got.first, 1, 'asked before the first run'); assert.match(got.firstText, new RegExp(name.replace('.', '\\.')));
  assert.equal(got.ran1, 'one', 'it ran after the yes');
  assert.equal(got.second, 1, 'not asked again for the same script');
  assert.equal(got.third, 2, 'asked again once the script changed');
  assert.equal(got.r, 'refused'); assert.equal(got.started, 2, 'Cancel: the third message was not sent');
  assert.match(got.error, /setup script was not run/i);
  assert.equal(got.trees, 3, 'the cancelled worktree is gone (the project and the two chats remain)'); assert.equal(got.branches, 2);
});
