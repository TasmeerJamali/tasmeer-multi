// The real desktop app, end to end (Dec 3, 2026): Electron starts src/main.js on throwaway folders (data, home,
// app data) with the fake Claude Code (writing its chat files like the real one), and the window opens a new
// chat, changes its mode, sends a message, shows the answer and switches the theme. Written before the core
// moved to src/hub/ and run on main first: the move must give the same lines. It starts a real (hidden) window,
// so it runs only with TM_E2E=1. The app is ended after the last step (the screenshot hook of a hidden window
// does not finish on its own, on main either).
// The second case drives the desktop's own answers to the hub (its menus, export, delete, the notification):
// helpers/desktop-host-hook.cjs, loaded into the app, keeps them off the screen, writes each one out and answers
// each menu as a person would. Both cases run the same on main and on a branch.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, execFile } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const FAKE = path.join(__dirname, 'fixtures', 'fake-claude.cjs');
const HOOK = path.join(__dirname, 'helpers', 'desktop-host-hook.cjs').replace(/\\/g, '/');

// runs the app with these page steps (one every 2.5 s) and returns everything it printed
async function runApp(steps, extraEnv = {}, setup = null, { ms, during } = {}) { // setup(home): files the made-up home starts with; ms: how long it may take; during(): runs beside it
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-smoke-'));
  const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data');
  for (const d of [home, data, path.join(home, 'AppData', 'Roaming'), path.join(home, 'AppData', 'Local')]) fs.mkdirSync(d, { recursive: true });
  if (setup) setup(home);
  const env = {
    ...process.env, CLAUDE_MULTI_DATA: data, HOME: home, USERPROFILE: home,
    APPDATA: path.join(home, 'AppData', 'Roaming'), LOCALAPPDATA: path.join(home, 'AppData', 'Local'),
    TM_CLAUDE_EXE: `node "${FAKE}"`, TM_FAKE_HOME_WRITE: '1',
    CLAUDE_MULTI_SHOT: `${path.join(tmp, 'shot.png')}|120000`, CLAUDE_MULTI_STEPS: steps.join('||'),
    NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require "${HOOK}"`].filter(Boolean).join(' '), ...extraEnv,
  };
  delete env.ELECTRON_RUN_AS_NODE;
  const electron = require('electron'); // in plain Node this is the path of the Electron binary
  const child = spawn(electron, ['.'], { cwd: ROOT, env, windowsHide: true });
  let out = '';
  const how = await new Promise((resolve) => {
    const t = setTimeout(() => resolve('timeout'), ms || 10000 + steps.length * 3000); if (during) during().catch((e) => { out += '\nDURING ' + (e && e.stack); });
    const take = (d) => { out += d; if (out.includes(`STEP ${steps.length - 1} `)) { clearTimeout(t); setTimeout(() => resolve('done'), 300); } };
    child.stdout.on('data', take); child.stderr.on('data', take);
  });
  // end the app and everything it started (its processes, the fake Claude)
  if (process.platform === 'win32') await new Promise((r) => execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], () => r()));
  else child.kill('SIGKILL');
  const lines = out.split(/\r?\n/);
  const step = (i) => { const l = lines.find((x) => x.startsWith(`STEP ${i} `)); return l ? l.slice(`STEP ${i} `.length) : '(no line)'; };
  const tagged = (tag) => lines.filter((l) => l.startsWith(tag + ' ')).map((l) => JSON.parse(l.slice(tag.length + 1)));
  const cleanup = async () => { await new Promise((r) => setTimeout(r, 500)); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* a process may still hold a file */ } };
  return { how, out, lines, step, tagged, home, data, cleanup };
}

test('the desktop app opens a chat, sends through the fake Claude, shows the answer and switches theme', { skip: !process.env.TM_E2E && 'set TM_E2E=1 (starts the real app)', timeout: 60000 }, async () => {
  const steps = [
    "window.multi.open('new').then(() => 'open')",
    "window.multi.setPrefs('new', { mode: 'ask' })",
    "window.multi.send('new', 'hello smoke').then(() => 'sent')",
    "new Promise((r) => setTimeout(() => r(document.body.innerText.includes('ANSWER hello smoke')), 2000))",
    "window.multi.organise({ kind: 'theme', theme: 'light' }).then(() => new Promise((r) => setTimeout(r, 300))).then(() => document.documentElement.dataset.theme)",
  ];
  const run = await runApp(steps);
  try {
    assert.ok(run.lines.includes('HOOK ready'), 'nothing reaches the screen');
    assert.equal(run.how, 'done', 'every step ran\n' + run.out.slice(-2000));
    assert.equal(run.step(0), '"open"');
    assert.equal(run.step(1), 'true');
    assert.equal(run.step(2), '"sent"');
    assert.equal(run.step(3), 'true', 'the answer shows in the window');
    assert.equal(run.step(4), '"light"');
    assert.deepEqual(run.lines.filter((l) => l.startsWith('RENDERER-ERROR')), []);
  } finally { await run.cleanup(); }
});

// Projects in the real window (Dec 24, 2026): the dialog, the message box, the panel and a question card, through the app's real preload. The
// fake Claude calls no tools, so the test calls the lead's tool the way Claude Code would, on the app's own local bridge.
test('a project in the real window: made in the dialog, its lead starts two workers, the question of one is answered in the panel', { skip: !process.env.TM_E2E && 'set TM_E2E=1 (starts the real app)', timeout: 120000 }, async () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-smoke-shop-')); fs.writeFileSync(path.join(repo, 'a.txt'), 'one\n'); const argvFile = path.join(repo, '..', path.basename(repo) + '-argv.jsonl'); const said = [];
  const git = (...a) => new Promise((ok) => { execFile('git', ['-C', repo, '-c', 'core.hooksPath=/dev/null', '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], () => ok()); }); await git('init', '-q', '-b', 'main'); await git('add', '-A'); await git('commit', '-q', '-m', 'one');
  const page = `(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const $ = (s) => document.querySelector(s); const seen = (s) => { const e = $(s); return !!(e && e.getClientRects().length); }; const text = (s) => ($(s) ? $(s).innerText : '').replace(/\\s+/g, ' ').trim(); const out = {};
    const until = async (f, what) => { for (let i = 0; i < 250; i += 1) { const v = f(); if (v) return v; await wait(100); } throw new Error('timed out: ' + what + ' | ' + text('#tasks').slice(0, 300)); }; const row = (t) => [...document.querySelectorAll('.tk-row')].find((x) => x.querySelector('.tk-title').textContent === t);
    try {
      $('#new').click(); await until(() => seen('#wl-start'), 'Start a project'); $('#wl-start').click(); await until(() => seen('#pj-name'), 'the dialog'); $('#pj-name').value = 'Shop'; $('#pj-folder').value = ${JSON.stringify(repo)}; $('#pj-form').requestSubmit();
      await until(() => /will lead Shop/.test(text('#wl-proj')), 'the new chat says what it will be'); const box = $('#input'); box.value = '[STEP] Hello lead'; box.dispatchEvent(new Event('input', { bubbles: true })); box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      await until(() => seen('#proj-btn'), 'the button in the header'); if (!seen('#tasks')) $('#proj-btn').click(); await until(() => row('Two') && /Waiting on you/.test(text('#tasks')), 'the question'); out.head = text('#tk-name'); out.list = document.querySelectorAll('#chats .chat').length;
      row('Two').click(); await until(() => seen('#tk-body .ask-card'), 'the question card'); out.asks = text('#tk-body .ask-text'); [...document.querySelectorAll('#tk-body .ask-opt')].find((x) => /Blue/.test(x.textContent)).click();
      await until(() => /PICKED Blue/.test(text('#tk-body')), 'its answer'); $('.tk-back').click(); await until(() => /All done/.test(text('#tk-sub')), 'both done'); out.groups = [...document.querySelectorAll('.tk-group')].map((x) => x.textContent); out.chats = [...document.querySelectorAll('#chats .chat')].map((x) => x.textContent).filter((x) => /One|Two/.test(x)).length;
    } catch (e) { out.error = String(e.message); } return out;
  })()`;
  const during = async () => { // the lead's part: two tasks
    const argvs = () => { try { return fs.readFileSync(argvFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l)); } catch { return []; } }; let lead = null; for (let i = 0; i < 400 && !lead; i += 1) { lead = argvs().find((a) => Array.isArray(a.argv) && a.argv.join(' ').includes('project_start_task')); if (!lead) await new Promise((r) => setTimeout(r, 100)); } if (!lead) { said.push('no lead'); return; }
    const env = JSON.parse(fs.readFileSync(lead.argv[lead.argv.indexOf('--mcp-config') + 1].replace(/"/g, ''), 'utf8')).mcpServers.tasmeer_multi.env;
    for (const args of [{ title: 'One', brief: 'First.' }, { title: 'Two', brief: '[ASK]' }]) said.push(await new Promise((ok) => { const q = require('node:http').request({ host: '127.0.0.1', port: Number(env.TM_BRIDGE_PORT), path: '/tool', method: 'POST', headers: { 'content-type': 'application/json' } }, (r) => { let d = ''; r.on('data', (c) => { d += c; }); r.on('end', () => ok(d)); }); q.on('error', (e) => ok(String(e))); q.end(JSON.stringify({ token: env.TM_BRIDGE_TOKEN, tool: 'project_start_task', args })); }));
  };
  const run = await runApp([page], { TM_FAKE_ARGV_FILE: argvFile, TM_FAKE_STEP_MS: '6000', TM_FREE_MB: '9000', CLAUDE_MULTI_TEST_CONFIRM: '1' }, null, { ms: 100000, during });
  try {
    assert.equal(run.how, 'done', run.out.slice(-2000)); const got = JSON.parse(run.step(0)); assert.equal(got.error, undefined, got.error + '\n' + said.join('\n') + '\n' + run.out.slice(-1500));
    assert.equal(said.length, 2); assert.match(said[0], /Started/); assert.equal(got.head, 'Shop'); assert.equal(got.asks, 'Pick one'); assert.deepEqual(got.groups, ['Done2']); assert.equal(got.chats, 0, 'the workers are in the panel, not in the list'); assert.deepEqual(run.lines.filter((l) => l.startsWith('RENDERER-ERROR')), []);
  } finally { await run.cleanup(); for (const f of [repo, argvFile]) try { fs.rmSync(f, { recursive: true, force: true }); } catch { /* git's files are read-only: the suite's own Temp folder goes as a whole */ } }
});

// A jam in the real window (Dec 31, 2026): its dialog, the message box, the page, the chats beside it and a chat on its own, through the app's real
// preload, with a made-up Claude and a made-up GPT that answer from a script (fixtures/jam-replies.cjs).
test('a jam in the real window: made in the dialog, both chats work on one page to the result, and what you write to one alone stays there', { skip: !process.env.TM_E2E && 'set TM_E2E=1 (starts the real app)', timeout: 120000 }, async () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-smoke-jam-')); const script = path.join(work, 'replies.json'); const DONE = '\nJAM: done';
  fs.writeFileSync(script, JSON.stringify({ 'Claude 1': [['Only between us', 'Yes, I am sure.'], ['Everybody says that the job is done', 'RESULT\nThe shop is fast.' + DONE], ['You open.', 'PLAN\n- GPT 1: the tests\n\n@GPT 1 please begin.' + DONE], ['', 'ok.' + DONE]], 'GPT 1': [['please begin', 'The tests are green.' + DONE], ['', 'I have read it.' + DONE]] }));
  const page = `(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const $ = (s) => document.querySelector(s); const all = (s) => [...document.querySelectorAll(s)]; const seen = (s) => { const e = $(s); return !!(e && e.getClientRects().length); }; const text = (s) => ($(s) ? $(s).innerText : '').replace(/\\s+/g, ' ').trim(); const out = {};
    const until = async (f, what) => { for (let i = 0; i < 300; i += 1) { const v = f(); if (v) return v; await wait(100); } throw new Error('timed out: ' + what + ' | ' + text('#log').slice(-300) + ' | ' + text('#jam-bar')); };
    const say = (t) => { const box = $('#input'); box.value = t; box.dispatchEvent(new Event('input', { bubbles: true })); box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); };
    try {
      $('#new').click(); await until(() => seen('#wl-jam'), 'Start a jam'); $('#wl-jam').click(); await until(() => seen('#jd-form') && all('.jd-seat').length > 1, 'the dialog'); out.offered = all('.jd-seat').map((x) => x.innerText.replace(/\\s+/g, ' ').slice(0, 8));
      for (const r of all('.jd-seat')) if (/Gemini/.test(r.innerText)) { r.querySelector('.icon-btn').click(); await wait(60); } $('#jd-name').value = 'Faster shop'; $('#jd-name').dispatchEvent(new Event('input', { bubbles: true })); $('#jd-folder').value = ${JSON.stringify(work)}; $('#jd-folder').dispatchEvent(new Event('input', { bubbles: true })); await wait(400);
      const top = (e) => { const r = e.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!(t && e.contains(t))) throw new Error('covered: ' + e.innerText + ' by ' + (t ? t.outerHTML.slice(0, 80) : 'nothing')); return e; }; // what a person could press (Jan 1, 2027: the models opened underneath the dialog)
      const model = () => all('.jd-seat')[0].querySelectorAll('.dd-btn')[1]; top(model()).click(); await wait(150); const other = all('.dd-pop .dd-item').find((x) => /Haiku/.test(x.innerText)); other.scrollIntoView({ block: 'nearest' }); top(other).click(); await wait(200); out.model = model().innerText.trim(); top($('#jd-ok')).click();
      await until(() => seen('#jam-bar'), 'the jam'); out.title = text('#title'); out.box = $('#input').placeholder; say('Make the shop fast.'); await until(() => /The jam is finished/.test(text('#log')), 'the end'); await wait(1200);
      out.page = text('#log'); out.posts = all('#log .jp').length; out.columns = all('.jc').map((c) => c.innerText.replace(/\\s+/g, ' ').slice(0, 400)); out.row = all('#chats .chat').map((x) => x.innerText.replace(/\\s+/g, ' ')).filter((x) => /Faster shop/.test(x));
      const key = window.TMJam.list()[0].seats.find((s) => s.name === 'Claude 1').key; await window.multi.open(key); await until(() => seen('#jam-back'), 'the chat on its own'); say('Only between us: are you sure?'); await until(() => /ANSWER Only between us|Yes, I am sure/.test(text('#log')), 'its answer to you alone'); out.alone = all('#log .msg.user').map((x) => x.innerText.trim()).pop();
      $('#jam-back').click(); await until(() => seen('#jam-bar'), 'back in the jam'); await wait(500); out.after = text('#log');
    } catch (e) { out.error = String(e.message); } return out;
  })()`;
  const run = await runApp([page], { TM_CODEX_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-codex.cjs')}"`, TM_FAKE_JAM: script, TM_FREE_MB: '9000', TM_BG_GRACE_MS: '300' }, (home) => { for (const [d, f] of [['.claude', '.credentials.json'], ['.codex', 'auth.json']]) { fs.mkdirSync(path.join(home, d), { recursive: true }); fs.writeFileSync(path.join(home, d, f), '{}'); } }, { ms: 100000 });
  try {
    assert.equal(run.how, 'done', run.out.slice(-2000)); const got = JSON.parse(run.step(0)); assert.equal(got.error, undefined, got.error + '\n' + run.out.slice(-1500));
    assert.match(got.model, /Haiku/, 'a model is picked in the dialog'); assert.match(got.box, /Write to everyone in the jam/); assert.match(got.page, /Make the shop fast\.[\s\S]*The tests are green\.[\s\S]*The shop is fast\./); assert.doesNotMatch(got.page, /JAM:/); assert.equal(got.columns.length, 2, 'both chats beside the page'); assert.ok(got.columns.every((c) => c.length > 20), JSON.stringify(got.columns)); assert.equal(got.row.length, 1, 'one row in the list for all of it: ' + JSON.stringify(got.row)); assert.match(got.row[0], /Finished/);
    assert.equal(got.alone, 'Only between us: are you sure?'); assert.doesNotMatch(got.after, /Only between us|I am sure/); assert.deepEqual(run.lines.filter((l) => l.startsWith('RENDERER-ERROR')), []);
  } finally { await run.cleanup(); try { fs.rmSync(work, { recursive: true, force: true }); } catch { /* the suite's own Temp folder goes as a whole */ } }
});

test('the desktop menus, export, delete and the finished notification work through the host', { skip: !process.env.TM_E2E && 'set TM_E2E=1 (starts the real app)', timeout: 90000 }, async () => {
  const first = "document.querySelector('#chats .chat').dataset.key";
  const steps = [
    "window.multi.open('new').then(() => 'open')",
    "window.multi.send('new', 'menu smoke').then(() => 'sent')",
    "new Promise((r) => setTimeout(() => r([...document.querySelectorAll('#chats .chat')].map((c) => c.dataset.key)), 2000))",
    "window.multi.organise({ kind: 'new-folder', name: 'Work' }).then(() => new Promise((r) => setTimeout(r, 400))).then(() => org.folders.map((f) => f.name))",
    `window.multi.chatMenu(${first}).then(() => 'chat menu: move')`,
    `window.multi.chatMenu(${first}).then(() => 'chat menu: export')`,
    "window.multi.folderMenu(org.folders[0].id).then(() => 'folder menu')",
    "window.multi.accountMenu('main-claude').then(() => 'account menu')",
    `window.multi.chatMenu(${first}).then(() => 'chat menu: copy')`,
    `window.multi.chatMenu(${first}).then(() => 'chat menu: delete')`,
    "new Promise((r) => setTimeout(() => r(document.querySelectorAll('#chats .chat').length), 1500))",
  ];
  const answers = ['Move to folder>Work', 'Export>Export as Markdown...', '-', '-', 'Copy chat id', 'Delete permanently...']; // our own menu since Dec 20, 2026: Export is a submenu; the one folder cannot move up
  const run = await runApp(steps, { CLAUDE_MULTI_TEST_CONFIRM: '1', TM_TEST_MENU_ANSWERS: answers.join('||') });
  try {
    assert.ok(run.lines.includes('HOOK ready'), 'nothing reaches the screen');
    assert.equal(run.how, 'done', 'every step ran\n' + run.out.slice(-2000));
    const keys = JSON.parse(run.step(2));
    assert.equal(keys.length, 1, 'the new chat is listed');
    assert.equal(run.step(3), '["Work"]');
    assert.equal(run.step(4), '"chat menu: move"');
    const menus = run.tagged('MENU');
    assert.equal(menus.length, 6, 'six menus asked for\n' + run.out.slice(-1500));
    const find = (list, label) => (list || []).find((x) => x.label === label);
    // the chat menu: a radio submenu, a disabled item, the Explorer items
    const [chat1, chat2, folderMenu, accountMenu] = menus;
    for (const label of ['Open', 'Pin to top', 'Star', 'Rename...', 'Move to folder', 'Export', 'Copy chat id', 'Show history file', 'Open folder it runs in', 'Delete permanently...']) assert.ok(find(chat1, label), 'the chat menu has ' + label);
    assert.equal(find(find(chat1, 'Move to folder').sub, 'Work').type, 'radio');
    assert.equal(find(find(chat1, 'Move to folder').sub, 'Work').checked, false);
    assert.equal(find(find(chat1, 'Move to folder').sub, 'Back to its project').enabled, false);
    // a copy item is a click that writes the clipboard: the chat's id
    const copied = run.tagged('CLIPBOARD');
    assert.deepEqual(copied, [keys[0].split(':').pop()], 'the chat id, copied'); // (a chat started here is the app's own mixed chat)
    // the radio click moved it: the next menu shows it in Work
    assert.equal(find(find(chat2, 'Move to folder').sub, 'Work').checked, true, 'moved to Work');
    assert.equal(find(find(chat2, 'Move to folder').sub, 'Back to its project').enabled, true);
    assert.deepEqual(folderMenu.map((x) => x.label || x.type), ['Rename folder...', 'Move up', 'Move down', 'separator', 'Delete folder']);
    assert.equal(find(find(chat1, 'Export').sub, 'Export as Markdown...').type, 'normal', 'the exports are one submenu');
    assert.equal(find(folderMenu, 'Move up').enabled, false, 'the only folder cannot move up');
    assert.equal(accountMenu[0].enabled, false, 'the account name heads its menu');
    assert.equal(find(accountMenu, 'Remove...').enabled, false, 'the main account cannot be removed');
    assert.deepEqual(run.lines.filter((l) => l.startsWith('MENU-MISS')), []);
    // export wrote the chat and showed it in its folder
    const md = fs.readFileSync(path.join(run.data, 'export-test.md'), 'utf8');
    assert.match(md, /## You\s+menu smoke/); assert.match(md, /ANSWER menu smoke/);
    assert.deepEqual(run.tagged('REVEAL'), [path.join(run.data, 'export-test.md')]);
    // delete removed it: from the list and from the disk
    assert.equal(run.step(10), '0', 'the list is empty');
    const left = []; const walk = (d) => { for (const e of fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }) : []) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (p.endsWith('.jsonl')) left.push(p); } };
    walk(path.join(run.home, '.claude', 'projects'));
    assert.deepEqual(left, [], 'the chat file is gone');
    // the reply finished while the window was not looked at: one notification
    const notes = run.tagged('NOTIFY');
    assert.equal(notes.length, 1, 'one notification'); assert.match(notes[0].body, /finished/);
    assert.deepEqual(run.lines.filter((l) => l.startsWith('RENDERER-ERROR')), []);
  } finally { await run.cleanup(); }
});

// Dec 10, 2026 (Tasmeer: "add option to fork the chats end to end please"): Fork, picked in the real chat menu
test('Fork in the chat menu, in the real app: a copy named "(fork)" joins the list and opens; the original stays', { skip: !process.env.TM_E2E && 'set TM_E2E=1 (starts the real app)', timeout: 90000 }, async () => {
  const first = "document.querySelector('#chats .chat').dataset.key";
  // (no "||" in a step: the steps reach the app joined by it)
  const rows = "[...document.querySelectorAll('#chats .chat')].map((c) => ({ key: c.dataset.key, title: c.querySelector('.tt') ? c.querySelector('.tt').textContent : c.textContent, on: c.classList.contains('on') }))";
  const steps = [
    "window.multi.open('new').then(() => 'open')",
    "window.multi.send('new', 'fork smoke').then(() => 'sent')",
    `new Promise((r) => setTimeout(() => r(${rows}), 2000))`,
    `window.multi.chatMenu(${first}).then(() => 'chat menu: fork')`,
    `new Promise((r) => setTimeout(() => r(${rows}), 2500))`,
  ];
  const run = await runApp(steps, { TM_TEST_MENU_ANSWERS: 'Fork' });
  try {
    assert.ok(run.lines.includes('HOOK ready'), 'nothing reaches the screen');
    assert.equal(run.how, 'done', 'every step ran\n' + run.out.slice(-2000));
    const before = JSON.parse(run.step(2)); const after = JSON.parse(run.step(4));
    assert.equal(before.length, 1, 'one chat to start with');
    assert.equal(after.length, 2, 'the fork joined the list\n' + run.step(4));
    const forked = after.find((c) => c.key !== before[0].key);
    assert.equal(forked.title, before[0].title + ' (fork)');
    assert.equal(forked.on, true, 'the fork is the chat open now');
    assert.ok(after.some((c) => c.key === before[0].key), 'the original is still there');
    const files = []; const walk = (d) => { for (const e of fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }) : []) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (p.endsWith('.jsonl')) files.push(p); } };
    walk(path.join(run.home, '.claude', 'projects'));
    assert.equal(files.length, 2, "the chat's history and its copy");
    assert.deepEqual(run.lines.filter((l) => l.startsWith('MENU-MISS')), []);
    assert.deepEqual(run.lines.filter((l) => l.startsWith('RENDERER-ERROR')), []);
  } finally { await run.cleanup(); }
});

// Dec 11, 2026 (Tasmeer: "i already have dot on my plan, can we access then from here? if yes then please make sure end to
// end"): a Dot in the real app. The made-up home's Codex account has a made-up ChatGPT sign-in, and a stand-in of
// ChatGPT's Dot service runs here (test/fixtures/fake-dots.cjs): the Dot is listed, opens with its messages and its own
// message box, and a message to it goes and its answer shows.
test('a Dot in the real app: listed, opened with its own message box, a message goes and its answer shows', { skip: !process.env.TM_E2E && 'set TM_E2E=1 (starts the real app)', timeout: 90000 }, async () => {
  const { createFakeDots, ROOM, DOT_USER } = require('./fixtures/fake-dots.cjs');
  const fake = createFakeDots(); const base = await fake.listen();
  fake.state.msg(ROOM, DOT_USER, 'Good morning. Two things today.');
  fake.state.reply = () => [{ text: 'Sure. Your day: gym at 9.', delayMs: 300 }];
  const KEY = 'dot:f3c5a1d2-7b4e-4c1a-9e2f-0a1b2c3d4e5f~4a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b';
  // (no "||" in a step: the steps reach the app joined by it)
  const look = "({ msgs: [...document.querySelectorAll('#log .msg')].map((m) => (m.classList.contains('user') ? 'you: ' : 'dot: ') + m.textContent.trim().slice(0, 40)), who: document.querySelector('#dot-who').hidden ? null : document.querySelector('#dot-who').textContent, ph: document.querySelector('#input').placeholder, picks: ['.acct-pick', '.joined', '#attach-btn', '#mode-chip', '#low-chip', '#who-model'].filter((q) => document.querySelector(q).getClientRects().length > 0) })";
  const steps = [
    "new Promise((r) => setTimeout(() => r([...document.querySelectorAll('#chats .chat')].map((c) => c.dataset.key).filter((k) => k.startsWith('dot:'))), 1500))",
    `window.multi.open('${KEY}').then(() => 'open')`,
    `new Promise((r) => setTimeout(() => r(${look}), 1500))`,
    `window.multi.send('${KEY}', 'Plan my day').then((x) => 'send: ' + x)`,
    `new Promise((r) => setTimeout(() => r(${look}), 2000))`,
  ];
  const run = await runApp(steps, { TM_DOTS_API_BASE: base, TM_DOT_POLL_MS: '200', TM_DOT_QUIET_MS: '600', TM_DOT_FOLLOW_MS: '300' }, (home) => {
    fs.mkdirSync(path.join(home, '.codex'), { recursive: true });
    fs.writeFileSync(path.join(home, '.codex', 'auth.json'), JSON.stringify({ OPENAI_API_KEY: null, tokens: { id_token: 'x.e30.y', access_token: 'tok-good', refresh_token: 'r', account_id: 'acct-1' } }));
  });
  try {
    assert.equal(run.how, 'done', 'every step ran\n' + run.out.slice(-2000));
    assert.deepEqual(JSON.parse(run.step(0)), [KEY, 'dot:0b8d6f4a-2c1e-4f3a-8b5d-7e9f1a3c5b7d~9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b'], 'the Dots are in the list');
    const opened = JSON.parse(run.step(2));
    assert.deepEqual(opened.msgs.map((m) => m.slice(0, 18)), ['dot: Good morning.'], run.step(2));
    assert.match(opened.who, /TAS/); assert.equal(opened.ph, 'Message TAS'); assert.deepEqual(opened.picks, [], 'no account, model or file controls');
    assert.equal(JSON.parse(run.step(3)), 'send: sent');
    const after = JSON.parse(run.step(4));
    assert.deepEqual(after.msgs.map((m) => m.slice(0, 18)), ['dot: Good morning.', 'you: Plan my day', 'dot: Sure. Your da'], run.step(4));
    assert.deepEqual(fake.state.requests.filter((q) => q.method === 'POST' && q.path.endsWith('/messages')).map((q) => q.body.content.text), ['Plan my day']);
    assert.deepEqual(run.lines.filter((l) => l.startsWith('RENDERER-ERROR')), []);
  } finally { await run.cleanup(); await fake.close(); }
});
