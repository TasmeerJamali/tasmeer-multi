// The terminal in a real hub (Dec 19, 2026): a terminal per chat in the chat's folder, up to 4, a command that keeps running, the question
// before closing one that runs, history kept per chat, and the safety rules: a server refuses terminals unless its own settings allow
// them, nothing a chat's tool or a schedule does can start one, and nothing typed or printed is written to any file.
// Each case runs a hub in a child Node with a made-up home and the fake Claude (test/fixtures/fake-claude.cjs).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src');
const WIN = process.platform === 'win32';

// opts.where: 'desktop' | 'server'; opts.settings: the server's own settings file (server-settings.json), if any
function inChild(body, { where = 'desktop', settings = null } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-hubterm-'));
  const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data'); fs.mkdirSync(path.join(tmp, 'proj'), { recursive: true }); const proj = fs.realpathSync(path.join(tmp, 'proj'));
  fs.cpSync(path.join(__dirname, 'fixtures', 'home'), home, { recursive: true });
  fs.mkdirSync(path.join(data, 'mixed'), { recursive: true });
  fs.writeFileSync(path.join(data, 'prefs.json'), JSON.stringify({ draft: { accountId: 'main-claude', cwd: proj, mode: 'full', model: '' }, bypassDefaulted: true }));
  fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}');
  if (settings) fs.writeFileSync(path.join(data, 'server-settings.json'), JSON.stringify(settings));
  fs.writeFileSync(path.join(proj, 'say.js'), "console.log(process.argv[2] || 'ok'); console.log('port=' + process.env.TM_PORT_BASE);");
  fs.writeFileSync(path.join(proj, 'serve.js'), "console.log('serving'); setInterval(() => {}, 1000);");
  const argvFile = path.join(tmp, 'argv.jsonl');
  const script = `
    const fs = require('fs'); const path = require('path');
    const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))});
    const rec = [];
    const host = {
      emit: (ch, d) => rec.push([ch, JSON.parse(JSON.stringify(d === undefined ? null : d))]), menu: (items) => rec.push(['(menu)', items]),
      message: async () => ({ response: 0 }), saveText: async () => {}, pickFolder: async () => null,
      openExternal() {}, openPath() {}, reveal() {}, notify() {}, attention() {}, setTheme() {},
      isLooking: () => false, signIn() {}, restart() {}, clipboard: null, caps: { files: false },
    };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (f, ms = 25000, what = 'it') => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await wait(25); } };
    const ev = (ch) => rec.filter(([c]) => c === ch).map(([, d]) => d);
    const DATA = ${JSON.stringify(data)}; const PROJ = ${JSON.stringify(proj)}; const ARGV = ${JSON.stringify(argvFile)};
    const argvs = () => { try { return fs.readFileSync(ARGV, 'utf8').trim().split(String.fromCharCode(10)).filter(Boolean); } catch { return []; } };
    const listed = () => (ev('sessions').pop() || []);
    const H = (n, ...a) => hub.handlers[n](null, ...a);
    const hub = createAppHub({ root: DATA, host, opts: { where: ${JSON.stringify(where)}, browsers: false } });
    hub.start();
    const firstChat = async () => {
      await hub.handlers.open(null, 'new'); await hub.handlers.send(null, 'new', 'Hello there');
      await until(() => argvs().length >= 1, 20000, 'Claude to start'); await until(() => listed().length >= 1, 15000, 'the chat in the list');
      const key = listed()[0].key; await wait(900); await hub.handlers.open(null, key); return key;
    };
    const lastText = async (key, id) => (await H('term-buffer', key, id)).lines.map((l) => l.map((s) => s.t).join(''));
    const idle = async (key, id) => { for (let i = 0; i < 800; i += 1) { const m = (await H('term-open', key, { create: false })).terms.find((x) => x.id === id); if (m && !m.running) return m; await wait(30); } throw new Error('still running'); }; // looks at the list, not the buffer: reading the buffer takes the events' place
    (async () => { await hub.handlers.init(); await wait(300); ${body} })().then((v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v)); process.exit(0); },
      (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'),
    TM_CLAUDE_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-claude.cjs')}"`, TM_FAKE_HOME_WRITE: '1', TM_FAKE_ARGV_FILE: argvFile, TM_BG_GRACE_MS: '300', CLAUDE_MULTI_TEST_CONFIRM: '1' };
  for (const k of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC)/.test(k) && k !== 'CLAUDE_MULTI_TEST_CONFIRM') delete env[k];
  delete env.ELECTRON_RUN_AS_NODE; delete env.CODEX_HOME;
  let out;
  try { out = JSON.parse(execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 120000 })); }
  finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* best effort */ } }
  if (out && out.threw) throw new Error(out.threw);
  return out;
}

test('a terminal opens in the chat folder, runs a command, streams its output as events, and keeps history', () => {
  const got = inChild(`
    const key = await firstChat();
    const o = await H('term-open', key);
    const id = o.terms[0].id;
    const r = await H('term-run', key, id, 'node say.js hello');
    const b = await idle(key, id);
    await wait(250);
    const text = await lastText(key, id);
    await H('term-run', key, id, 'node say.js two'); await idle(key, id);
    const again = await H('term-open', key);
    const events = ev('term').filter((e) => e.key === key && e.id === id);
    return { o: { cwd: o.terms[0].cwd, n: o.terms.length, shell: o.shell, max: o.max, kept: o.kept, shells: o.shells.map((s) => s.id) }, proj: PROJ, r: { ok: r.ok, history: r.history }, text, history: again.history, eventLines: events.flatMap((e) => e.lines.map((l) => l.map((s) => s.t).join(''))), sawRunning: events.some((e) => e.running), statuses: ev('term-status').map((s) => s.running) };`);
  assert.equal(got.o.cwd, got.proj); assert.equal(got.o.n, 1); assert.equal(got.o.max, 4); assert.match(got.o.kept, /only while the app runs/);
  assert.equal(got.o.shell, WIN ? 'powershell' : 'bash'); assert.ok(got.o.shells.includes(got.o.shell));
  assert.equal(got.r.ok, true); assert.deepEqual(got.r.history, ['node say.js hello']);
  assert.ok(got.text.includes('hello'), got.text.join('|')); assert.ok(got.text.includes('port=undefined')); // a chat outside a worktree has no TM_PORT_BASE
  assert.deepEqual(got.history, ['node say.js hello', 'node say.js two']);
  assert.ok(got.eventLines.includes('hello'), 'the output came as events'); assert.ok(got.sawRunning);
  assert.ok(got.statuses.includes(1) && got.statuses[got.statuses.length - 1] === 0, 'the header status went 0 -> 1 -> 0: ' + got.statuses.join());
});

test('the hub passes the worktree port of the chat on: TM_PORT_BASE reaches the command (hub side, with stand-ins)', async () => {
  const { createTermHub } = require('../src/termhub');
  const proj = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tm-th-')));
  try {
    fs.writeFileSync(path.join(proj, 'p.js'), "console.log('port=' + process.env.TM_PORT_BASE)");
    const handlers = {}; const sent = [];
    createTermHub({ handle: (n, fn) => { handlers[n] = fn; }, send: (c, d) => sent.push([c, d]), sessions: () => [{ key: 'claude:x', cwd: proj }], where: () => 'desktop', dataDir: () => proj, envFor: (cwd) => (cwd === proj ? { TM_PORT_BASE: '45120' } : null) });
    const o = await handlers['term-open'](null, 'claude:x'); await handlers['term-run'](null, 'claude:x', o.terms[0].id, 'node p.js');
    const t0 = Date.now(); let b; do { await new Promise((r) => setTimeout(r, 40)); b = await handlers['term-buffer'](null, 'claude:x', o.terms[0].id); } while (b.running && Date.now() - t0 < 20000);
    assert.ok(b.lines.map((l) => l.map((s) => s.t).join('')).includes('port=45120'));
    await handlers['term-close'](null, 'claude:x', o.terms[0].id, { force: true });
  } finally { try { fs.rmSync(proj, { recursive: true, force: true }); } catch { /* best effort */ } }
});

// GitHub's Linux runners (Dec 19, 2026): a quick command started and ended inside one 60 ms batch, so the window never saw it running.
test('a command shows as running the moment it starts: its line and the running state go to the window at once, not with the next batch', async () => {
  const { createTermHub } = require('../src/termhub');
  const proj = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tm-th-')));
  try {
    fs.writeFileSync(path.join(proj, 'w.js'), 'setTimeout(() => {}, 1500)');
    const handlers = {}; const sent = [];
    createTermHub({ handle: (n, fn) => { handlers[n] = fn; }, send: (c, d) => sent.push([c, d]), sessions: () => [{ key: 'claude:x', cwd: proj }], where: () => 'desktop', dataDir: () => proj });
    const o = await handlers['term-open'](null, 'claude:x'); const id = o.terms[0].id;
    sent.length = 0;
    await handlers['term-run'](null, 'claude:x', id, 'node w.js');
    const first = sent.filter(([c, d]) => c === 'term' && d.id === id).map(([, d]) => d); // before the 60 ms batch timer could fire
    assert.equal(first.length, 1, 'one event at once');
    assert.equal(first[0].running, true);
    assert.ok(first[0].lines.some((l) => l.map((s) => s.t).join('').includes('node w.js')), 'the command line itself');
    await handlers['term-close'](null, 'claude:x', id, { force: true });
  } finally { try { fs.rmSync(proj, { recursive: true, force: true }); } catch { /* best effort */ } }
});

test('up to 4 terminals per chat; a fifth is refused with a reason', () => {
  const got = inChild(`
    const key = await firstChat(); await H('term-open', key);
    const made = []; for (let i = 0; i < 4; i += 1) made.push(await H('term-new', key));
    const list = await H('term-open', key);
    return { made: made.map((m) => m.error || m.term.id), n: list.terms.length, titles: list.terms.map((t) => t.title) };`);
  assert.equal(got.n, 4); assert.deepEqual(got.titles, ['Terminal 1', 'Terminal 2', 'Terminal 3', 'Terminal 4']);
  assert.ok(got.made[0] && got.made[1] && got.made[2]); assert.match(got.made[3], /4 terminals at most/);
});

test('a long-running command keeps running: the header status says so; closing the terminal asks first, and stops it when you agree', () => {
  const got = inChild(`
    const key = await firstChat(); const o = await H('term-open', key); const id = o.terms[0].id;
    await H('term-run', key, id, 'node serve.js');
    for (let i = 0; i < 400; i += 1) { const t = await lastText(key, id); if (t.includes('serving')) break; await wait(30); }
    const open2 = await H('term-open', key, { create: false });
    const status = ev('term-status').pop();
    const ask = await H('term-close', key, id);
    const still = (await H('term-open', key, { create: false })).terms.map((t) => t.running);
    const sent = await H('term-close', key, id, { force: true });
    const after = (await H('term-open', key, { create: false })).terms.length;
    return { running: open2.terms[0].running, status, ask, still, sent, after, finalStatus: ev('term-status').pop() };`);
  assert.equal(got.running, true); assert.equal(got.status.running, 1);
  assert.equal(got.ask.needsConfirm, true); assert.match(got.ask.message, /node serve\.js/); assert.match(got.ask.message, /stops it/);
  assert.deepEqual(got.still, [true]); assert.equal(got.sent.ok, true); assert.equal(got.after, 0); assert.equal(got.finalStatus.running, 0);
});

test('the window can look without opening a shell, and a chat with no folder or an unknown chat gets a plain answer', () => {
  const got = inChild(`
    const key = await firstChat();
    const look = await H('term-open', key, { create: false });
    const unknown = await H('term-open', 'claude:not-a-chat');
    const forNew = await H('term-open', 'new');
    const badId = await H('term-run', key, 'tNOPE', 'echo hi');
    return { look, unknown, forNew, badId };`);
  assert.equal(got.look.terms.length, 0); assert.match(got.unknown.error, /Open a chat/); assert.match(got.forNew.error, /Open a chat/); assert.match(got.badId.error, /closed/);
});

test('a server refuses every terminal call while its own settings are off (the default), and allows them when they say so', () => {
  const off = inChild(`
    const key = await firstChat();
    const calls = {};
    for (const [n, args] of [['term-open', [key]], ['term-new', [key]], ['term-buffer', [key, 't1']], ['term-run', [key, 't1', 'echo hi']], ['term-input', [key, 't1', 'x']], ['term-eof', [key, 't1']], ['term-stop', [key, 't1']], ['term-clear', [key, 't1']], ['term-close', [key, 't1']]]) calls[n] = await H(n, ...args);
    const menu = (await H('chat-menu', key), rec.filter(([c]) => c === '(menu)').pop());
    return { calls, hasTerminalItem: JSON.stringify(menu[1]).includes('Terminal') };`, { where: 'server' });
  for (const [n, r] of Object.entries(off.calls)) { assert.equal(r.off, true, n + ' was not refused'); assert.match(r.error, /Terminals are off on this server/); assert.match(r.error, /terminal on/); }
  assert.equal(off.hasTerminalItem, false, 'no Terminal item in the menu while it is off');
  const on = inChild(`
    const key = await firstChat(); const o = await H('term-open', key); const id = o.terms[0].id;
    await H('term-run', key, id, 'node say.js phone'); await idle(key, id); await wait(200);
    const menu = (await H('chat-menu', key), rec.filter(([c]) => c === '(menu)').pop());
    return { text: await lastText(key, id), hasTerminalItem: JSON.stringify(menu[1]).includes('Terminal') };`, { where: 'server', settings: { terminal: true } });
  assert.ok(on.text.includes('phone')); assert.equal(on.hasTerminalItem, true);
  const falsy = inChild(`const key = await firstChat(); return await H('term-open', key);`, { where: 'server', settings: { terminal: 'yes' } }); // only a real true counts
  assert.equal(falsy.off, true);
});

test('nothing a chat tool, a schedule or the palette table does can start a terminal', () => {
  const got = inChild(`
    const key = await firstChat();
    hub.actions.terminal(key); await wait(100); // the shared action table: it only opens the panel
    const shown = ev('term-show');
    const afterAct = await H('term-open', key, { create: false });
    const names = Object.keys(hub.handlers).filter((n) => /^term-/.test(n));
    return { shown, terms: afterAct.terms.length, names };`);
  assert.deepEqual(got.shown, [{ key: got.shown[0].key }]); assert.equal(got.terms, 0, 'the palette action must not start a shell');
  // the chat tools' door (src/mcp/tm-tools.cjs and the hub's bridge), the schedules and the notes know nothing of terminals
  const src = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');
  for (const f of ['mcp/tm-tools.cjs', 'schedhub.js', 'schedules.js', 'memhub.js', 'unattended.js']) assert.ok(!/termhub|term\.js|createTermHub|term-run/i.test(src(f)), f + ' reaches for the terminal');
  const hubSrc = src('hub/index.js');
  const bridge = hubSrc.slice(hubSrc.indexOf('async function bridgeTool'), hubSrc.indexOf('const titleFor = '));
  assert.ok(!/term/i.test(bridge), 'the bridge for chat tools must not mention the terminal');
  assert.equal((hubSrc.match(/createTermHub\(/g) || []).length, 1);
  for (const f of fs.readdirSync(SRC)) if (/\.js$/.test(f) && f !== 'termhub.js') assert.ok(!/require\(['"]\.\/termhub['"]\)|require\(['"]\.\/term['"]\)/.test(src(f)), f + ' requires the terminal');
});

test('commands and output are not written anywhere: not to the settings, not to any file in the data folder', () => {
  const got = inChild(`
    const key = await firstChat(); const o = await H('term-open', key); const id = o.terms[0].id;
    await H('term-run', key, id, 'node say.js SECRET-WORD-71'); await idle(key, id); await wait(1500); // the settings are saved a moment later
    const found = [];
    const walk = (d) => { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); const s = fs.statSync(p); if (s.isDirectory()) walk(p); else if (s.size < 5e6 && fs.readFileSync(p, 'utf8').includes('SECRET-WORD-71')) found.push(p); } };
    walk(DATA); walk(path.dirname(DATA));
    return { found: found.map((p) => path.basename(p)) };`);
  assert.deepEqual(got.found, []);
});

test('a chat that is deleted takes its terminals with it', () => {
  const got = inChild(`
    const key = await firstChat(); const o = await H('term-open', key); const id = o.terms[0].id;
    await H('term-run', key, id, 'node serve.js'); await wait(1200);
    await hub.handlers['delete-chat'](null, key); await wait(300);
    const after = await H('term-buffer', key, id);
    return { after, status: ev('term-status').pop() };`);
  assert.match(got.after.error, /closed/); assert.equal(got.status.running, 0);
});
