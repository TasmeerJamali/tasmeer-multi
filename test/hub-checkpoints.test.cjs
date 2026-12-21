// Checkpoints and rewind in a real hub (Dec 18, 2026): a send saves a copy of the chat's folder, "Rewind to here" (files, chat,
// both), the refusals, redo, the setting, the menu, and the exact "Last reply". Each case runs a hub in a child Node with a made-up
// home, the fake Claude (test/fixtures/fake-claude.cjs) and a temporary git repository as the chat's folder.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src');
const g = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', ...a], { cwd, encoding: 'utf8', windowsHide: true }).trim();

function inChild(body, { env: extra = {}, plain = false } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-hubcp-'));
  const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data'); const proj = path.join(tmp, 'proj'); const other = path.join(tmp, 'plain');
  fs.cpSync(path.join(__dirname, 'fixtures', 'home'), home, { recursive: true });
  fs.mkdirSync(path.join(data, 'mixed'), { recursive: true }); fs.mkdirSync(proj, { recursive: true }); fs.mkdirSync(other, { recursive: true });
  fs.writeFileSync(path.join(other, 'x.txt'), 'not a repository\n');
  g(proj, 'init', '-q', '-b', 'main'); g(proj, 'config', 'core.autocrlf', 'false');
  fs.writeFileSync(path.join(proj, 'a.txt'), 'one\ntwo\n'); fs.writeFileSync(path.join(proj, 'b.txt'), 'bee\n'); g(proj, 'add', '.'); g(proj, 'commit', '-q', '-m', 'first');
  fs.writeFileSync(path.join(data, 'prefs.json'), JSON.stringify({ draft: { accountId: 'main-claude', cwd: plain ? other : proj, mode: 'full', model: '' }, bypassDefaulted: true }));
  fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}');
  const argvFile = path.join(tmp, 'argv.jsonl');
  const script = `
    const fs = require('fs'); const path = require('path');
    const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))});
    const rec = [];
    const host = {
      emit: (ch, d) => rec.push([ch, JSON.parse(JSON.stringify(d === undefined ? null : d))]), menu: (items) => rec.push(['(menu)', items.map((i) => ({ label: i.label, enabled: i.enabled, type: i.type, checked: i.checked, click: i.click, sub: i.submenu && i.submenu.map((x) => ({ label: x.label, checked: x.checked })) }))]),
      message: async (o) => { rec.push(['(message)', o]); return { response: 1 }; }, saveText: async () => {}, pickFolder: async () => null,
      openExternal() {}, openPath() {}, reveal() {}, notify() {}, attention() {}, setTheme() {},
      isLooking: () => false, signIn() {}, restart() {}, clipboard: null, caps: { files: false },
    };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (f, ms = 20000, what = 'it') => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await wait(25); } };
    const ev = (ch) => rec.filter(([c]) => c === ch).map(([, d]) => d);
    const DATA = ${JSON.stringify(data)}; const ARGV = ${JSON.stringify(argvFile)}; const PROJ = ${JSON.stringify(proj)}; const OTHER = ${JSON.stringify(other)}; const HOME = ${JSON.stringify(home)};
    const argvs = () => { try { return fs.readFileSync(ARGV, 'utf8').trim().split('\\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
    const listed = () => (ev('sessions').pop() || []);
    const git = (...a) => require('child_process').execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', ...a], { cwd: PROJ, encoding: 'utf8', windowsHide: true }).trim();
    const refs = () => git('for-each-ref', '--format=%(refname)', 'refs/tasmeer/checkpoints/').split('\\n').filter(Boolean);
    const rd = (f) => fs.readFileSync(path.join(PROJ, f), 'utf8'); const wr = (f, t) => fs.writeFileSync(path.join(PROJ, f), t);
    const state = (key) => hub.handlers.checkpoints(null, key);
    const recordOf = (key) => JSON.parse(fs.readFileSync(path.join(DATA, 'mixed', key.slice(6) + '.json'), 'utf8')); // new chats are chats Claude and GPT share
    const turnsOf = (key) => recordOf(key).turns.filter((t) => !t.pending).map((t) => t.user);
    const claudeFile = (key) => { const r = recordOf(key); return r.sessions.claude ? sessionFile(r.sessions.claude) : null; };
    const sessionFile = (sid) => { const r = path.join(HOME, '.claude', 'projects'); for (const d of fs.readdirSync(r)) { const f = path.join(r, d, sid + '.jsonl'); if (fs.existsSync(f)) return f; } return null; };
    const linesOf = (f) => fs.readFileSync(f, 'utf8').split('\\n').filter(Boolean).map((l) => JSON.parse(l));
    // the run for this chat has ended (its last "live" event is empty or done)
    const idle = async (key, from = 0) => { await until(() => { const l = ev('live').filter((x) => x.key === key); return l.length > from && (!l[l.length - 1].live || l[l.length - 1].live.done); }, 20000, 'the run to end'); await wait(500); };
    const hub = createAppHub({ root: DATA, host, opts: { where: 'desktop', browsers: false } });
    hub.start();
    // a chat that has run once in its folder: its key, after the first copy was saved
    const firstChat = async (text = 'Hello there', copy = true) => {
      await hub.handlers.open(null, 'new'); await hub.handlers.send(null, 'new', text);
      await until(() => argvs().length >= 1, 20000, 'Claude to start'); await until(() => listed().length >= 1, 15000, 'the chat in the list');
      const key = listed()[0].key; await idle(key); await hub.handlers.open(null, key); if (copy) await copied(key, 1); return key;
    };
    // the copy is saved beside the run, so a very quick run can end first: wait for it where one is expected
    const copied = (key, n) => until(() => hub.handlers.checkpoints(null, key).count >= n, 30000, 'the copy to be saved');
    const sendAndWait = async (key, text, { copy = true } = {}) => { const c0 = hub.handlers.checkpoints(null, key).count; const n = ev('live').filter((x) => x.key === key).length; const r = await hub.handlers.send(null, key, text); await idle(key, n); if (copy) await copied(key, c0 + 1); return r; };
    (async () => { await hub.handlers.init(); await wait(300); ${body} })().then((v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v)); process.exit(0); },
      (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'),
    TM_CLAUDE_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-claude.cjs')}"`, TM_FAKE_HOME_WRITE: '1', TM_FAKE_ARGV_FILE: argvFile, TM_BG_GRACE_MS: '300',
    CLAUDE_MULTI_TEST_CONFIRM: '1', ...extra };
  for (const k of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC)/.test(k) && k !== 'CLAUDE_MULTI_TEST_CONFIRM') delete env[k];
  delete env.ELECTRON_RUN_AS_NODE; delete env.CODEX_HOME;
  let out;
  try { out = JSON.parse(execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 150000 })); }
  finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* best effort */ } }
  if (out && out.threw) throw new Error(out.threw);
  return out;
}

test('a send saves a checkpoint of the folder before the message; a new chat\'s first copy goes with it to its real key', () => {
  const got = inChild(`
    fs.writeFileSync(path.join(PROJ, 'a.txt'), 'one\\ntwo\\nEDITED BEFORE\\n'); fs.writeFileSync(path.join(PROJ, 'fresh.txt'), 'new before\\n');
    const key = await firstChat('Hello there, please start');
    const st = await state(key); const r = refs();
    const sha = git('rev-parse', r[0]); const files = git('ls-tree', '-r', '--name-only', sha).split('\\n');
    const recs = JSON.parse(fs.readFileSync(path.join(DATA, 'checkpoints.json'), 'utf8'));
    return { key, st, r, files, text: git('show', sha + ':a.txt'), recs, events: ev('checkpoints').length, newLeft: Object.keys(recs.chats) };`);
  assert.equal(got.st.items.length, 1, JSON.stringify(got.st)); assert.equal(got.st.items[0].text, 'Hello there, please start'); assert.equal(got.st.mode, 'each');
  assert.equal(got.r.length, 1); assert.match(got.r[0], /^refs\/tasmeer\/checkpoints\//);
  assert.deepEqual(got.files.sort(), ['a.txt', 'b.txt', 'fresh.txt'], 'tracked and new files');
  assert.match(got.text, /EDITED BEFORE/);
  assert.deepEqual(got.newLeft, [got.key], 'the temporary "new" key is gone: the record belongs to the chat');
  assert.equal(got.recs.chats[got.key].items[0].kind, 'message'); assert.ok(got.events >= 1, 'the window is told');
});

test('"both": forks the chat from just before the message, puts the files back, the original chat stays; Redo undoes the files', () => {
  const got = inChild(`
    const key = await firstChat('First message');
    wr('a.txt', 'one\\ntwo\\nSTATE BEFORE MESSAGE 2\\n');
    await sendAndWait(key, 'Second message');
    wr('a.txt', 'the reply ruined it\\n'); wr('made-by-reply.txt', 'x\\n'); fs.unlinkSync(path.join(PROJ, 'b.txt'));
    const st = await state(key); const second = st.items.find((i) => i.text === 'Second message');
    const original = claudeFile(key); const origBefore = fs.readFileSync(original, 'utf8'); const origTurns = turnsOf(key);
    const info = await hub.handlers['checkpoint-info'](null, key, second.n);
    const res = await hub.handlers.rewind(null, key, second.n, 'forkboth');
    const forkFile = res.forkKey ? claudeFile(res.forkKey) : null; const fl = forkFile ? linesOf(forkFile) : [];
    const after = { a: rd('a.txt'), made: fs.existsSync(path.join(PROJ, 'made-by-reply.txt')), b: rd('b.txt') };
    const stForkState = res.forkKey ? await state(res.forkKey) : null;
    const redo = await hub.handlers['rewind-redo'](null, key);
    const redone = { a: rd('a.txt'), made: fs.existsSync(path.join(PROJ, 'made-by-reply.txt')), b: fs.existsSync(path.join(PROJ, 'b.txt')) };
    return { second, info, res, forkTexts: fl.filter((o) => o.type === 'user').map((o) => o.message.content), forkTurns: turnsOf(res.forkKey), origTurns, origTurnsAfter: turnsOf(key), after, stRedo: st.redo, forkRedo: stForkState && stForkState.redo, redo, redone,
      origSame: fs.readFileSync(original, 'utf8') === origBefore, selected: ev('select').pop(), state2: await state(key) };`);
  assert.ok(got.second && got.second.canChat, 'the second message knows where in the chat it started: ' + JSON.stringify(got.second));
  assert.equal(got.info.files.why, null); assert.equal(got.info.fork.why, null); assert.match(got.info.outside, /not undone/);
  assert.equal(got.res.ok, true, JSON.stringify(got.res)); assert.match(got.res.forkKey, /^mixed:/); assert.equal(got.res.changed.removed >= 1, true);
  assert.deepEqual(got.forkTexts, ['First message'], 'the fork holds the chat only up to before message 2'); assert.deepEqual(got.forkTurns, ['First message']); assert.deepEqual(got.origTurnsAfter, got.origTurns, 'the original keeps its turns');
  assert.deepEqual(got.after, { a: 'one\ntwo\nSTATE BEFORE MESSAGE 2\n', made: false, b: 'bee\n' }, 'files as they were just before the message');
  assert.equal(got.origSame, true, 'the original chat is untouched'); assert.equal(got.selected, got.res.forkKey, 'the fork opens');
  assert.ok(got.forkRedo, 'the fork can redo the files too'); assert.equal(got.redo.ok, true, JSON.stringify(got.redo));
  assert.deepEqual(got.redone, { a: 'the reply ruined it\n', made: true, b: false }, 'Redo puts back the state from before the rewind');
  assert.equal(got.state2.redo, null);
});

test('"files" only and "chat" only; Redo clears at the next message', () => {
  const got = inChild(`
    const key = await firstChat('One'); wr('a.txt', 'v2\\n');
    await sendAndWait(key, 'Two'); wr('a.txt', 'v3\\n');
    const st = await state(key); const two = st.items.find((i) => i.text === 'Two');
    const listBefore = listed().length;
    const f = await hub.handlers.rewind(null, key, two.n, 'files');
    const filesOnly = { r: f, a: rd('a.txt'), forkKey: f.forkKey || null, listSame: listed().length === listBefore, redo: (await state(key)).redo };
    await sendAndWait(key, 'Three'); const afterThree = (await state(key)).redo;
    const st3 = await state(key); const three = st3.items.find((i) => i.text === 'Three'); wr('a.txt', 'v4\\n');
    const c = await hub.handlers.rewind(null, key, three.n, 'fork');
    return { filesOnly, afterThree, chat: { r: c, aStill: rd('a.txt'), forkTexts: c.forkKey ? turnsOf(c.forkKey) : null } };`);
  assert.equal(got.filesOnly.r.ok, true); assert.equal(got.filesOnly.a, 'v2\n'); assert.equal(got.filesOnly.forkKey, null); assert.equal(got.filesOnly.listSame, true);
  assert.ok(got.filesOnly.redo && got.filesOnly.redo.toAt, 'the strip has what it needs');
  assert.equal(got.afterThree, null, 'the next message makes the rewind final');
  assert.equal(got.chat.r.ok, true); assert.equal(got.chat.aStill, 'v4\n', 'a chat-only rewind leaves the files alone');
  assert.deepEqual(got.chat.forkTexts, ['One', 'Two']);
});

test('refusals: this chat is running, another chat is running in the same folder, not a git repository, the first message has no chat to fork', () => {
  const got = inChild(`
    const key = await firstChat('One'); await sendAndWait(key, 'Two');
    const st = await state(key); const one = st.items.find((i) => i.text === 'One'); const two = st.items.find((i) => i.text === 'Two');
    const firstOnly = await hub.handlers.rewind(null, key, one.n, 'fork'); const firstBoth = await hub.handlers['checkpoint-info'](null, key, one.n);
    // another chat starts in the same folder and works for a while
    await hub.handlers.open(null, 'new'); const n0 = listed().length; await hub.handlers.send(null, 'new', '[STEP] work in the same folder');
    await until(() => argvs().length >= 2, 20000, 'the second chat to start');
    const sameFolder = await hub.handlers.rewind(null, key, two.n, 'files'); const sameInfo = await hub.handlers['checkpoint-info'](null, key, two.n);
    const filesAfterRefusal = rd('a.txt');
    return { firstOnly, firstInfo: { files: firstBoth.files, chat: firstBoth.fork }, sameFolder, sameInfo, filesAfterRefusal };`);
  assert.match(got.firstOnly.error, /first one/); assert.equal(got.firstInfo.files.why, null, 'the files of the first message can be rewound');
  assert.match(got.sameFolder.error, /Another chat .* working in this same folder/); assert.match(got.sameInfo.files.why, /same folder/); assert.equal(got.sameInfo.fork.why, null, 'the chat itself can still be forked');
  assert.equal(got.filesAfterRefusal, 'one\ntwo\n', 'a refusal changes nothing');
  const running = inChild(`
    const key = await firstChat('One'); const st = await state(key); const one = st.items[0];
    const n = ev('live').filter((x) => x.key === key).length;
    await hub.handlers.send(null, key, '[STEP] long step'); await until(() => ev('live').filter((x) => x.key === key).length > n, 15000, 'the run');
    const r = await hub.handlers.rewind(null, key, one.n, 'files'); const i = await hub.handlers['checkpoint-info'](null, key, one.n);
    return { r, why: i.files.why };`);
  assert.match(running.r.error, /working right now/); assert.match(running.why, /working right now/);
  const plain = inChild(`
    const key = await firstChat('Hello', false); const st = await state(key); const i = await hub.handlers['checkpoint-info'](null, key, 1);
    return { st, files: i.files, count: (await state(key)).count, mode: st.mode };`, { plain: true });
  assert.equal(plain.st.items.length, 0, 'no copy where there is no git'); assert.equal(plain.count, 0);
});

test('a checkpoint that fails never stops the send: it is one quiet line in errors.log', () => {
  const got = inChild(`
    const key = await firstChat('One');
    fs.writeFileSync(path.join(PROJ, '.git', 'index'), 'not an index'); // every copy fails from now on
    const before = argvs().length; const n = ev('live').filter((x) => x.key === key).length;
    const r = await hub.handlers.send(null, key, 'Two goes out anyway'); await idle(key, n);
    const st = await state(key); const log = (() => { try { return fs.readFileSync(path.join(DATA, 'errors.log'), 'utf8'); } catch { return ''; } })();
    return { r, items: st.items.map((i) => i.text), log, sent: ev('live').some((l) => l.live && l.live.user === 'Two goes out anyway') };`);
  assert.equal(got.r, 'sent'); assert.equal(got.sent, true); assert.deepEqual(got.items, ['One']); assert.match(got.log, / checkpoint: /);
});

test('the setting: off and "only by hand" save nothing on a send; Checkpoint now saves one; the menu and the settings menu show it', () => {
  const got = inChild(`
    const key = await firstChat('One'); const c1 = (await state(key)).count;
    const set = await hub.handlers['checkpoint-mode'](null, 'off'); await sendAndWait(key, 'Two', { copy: false }); const c2 = (await state(key)).count;
    await hub.handlers['checkpoint-mode'](null, 'manual'); await sendAndWait(key, 'Three', { copy: false }); const c3 = (await state(key)).count;
    wr('a.txt', 'by hand\\n'); const now = await hub.handlers['checkpoint-now'](null, key); const c4 = (await state(key)).count;
    const bad = await hub.handlers['checkpoint-mode'](null, 'sometimes');
    await hub.handlers['checkpoint-mode'](null, 'each'); await sendAndWait(key, 'Four'); const c5 = (await state(key)).count;
    await hub.handlers['chat-menu'](null, key); const m = ev('(menu)').pop();
    await hub.handlers['settings-menu'](null); const sm = ev('(menu)').pop();
    const del = m.find((i) => /^Delete checkpoints/.test(i.label || ''));
    return { c: [c1, c2, c3, c4, c5], set, now, bad, labels: m.map((i) => i.label).filter(Boolean), del, settings: sm.map((i) => ({ label: i.label, sub: i.sub })), prefs: JSON.parse(fs.readFileSync(path.join(DATA, 'prefs.json'), 'utf8')).checkpoints };`);
  assert.deepEqual(got.c, [1, 1, 1, 2, 3], 'each, off, by hand, Checkpoint now, each again'); assert.equal(got.set.mode, 'off'); assert.equal(got.now.ok, true); assert.ok(got.bad.error);
  assert.ok(got.labels.includes('Checkpoint now')); assert.equal(got.del.label, 'Delete checkpoints (3)...'); assert.equal(got.del.enabled, true);
  const cp = got.settings.find((s) => s.label === 'Checkpoints'); assert.ok(cp, JSON.stringify(got.settings));
  assert.deepEqual(cp.sub.map((x) => x.label), ['Before each message', 'Also before risky commands', 'Only when I press "Checkpoint now"', 'Off']);
  assert.equal(cp.sub.find((x) => x.checked).label, 'Before each message'); assert.equal(got.prefs, 'each');
});

test('Delete checkpoints removes this chat\'s copies from git and the list', () => {
  const got = inChild(`
    const key = await firstChat('One'); await sendAndWait(key, 'Two'); const before = { c: (await state(key)).count, refs: refs().length };
    await hub.handlers['chat-menu'](null, key); const del = ev('(menu)').pop().find((i) => /^Delete checkpoints/.test(i.label || ''));
    del.click(); await wait(1500);
    return { before, after: { c: (await state(key)).count, refs: refs().length }, asked: ev('(message)').some((m) => /Delete the 2 saved copies/.test(m.message || '')) };`);
  assert.deepEqual(got.before, { c: 2, refs: 2 }); assert.deepEqual(got.after, { c: 0, refs: 0 });
});

test('"Last reply" is exact: only what changed since the copy saved before the last message, and it says so', () => {
  const got = inChild(`
    const key = await firstChat('One');
    wr('a.txt', 'one\\ntwo\\nALREADY HERE before message 2\\n'); wr('early.txt', 'e\\n'); // not the reply's work
    await sendAndWait(key, 'Two');
    wr('b.txt', 'bee\\nthe reply added this\\n'); wr('later.txt', 'new\\n');
    const r = await hub.handlers.changes(null, key, 'last');
    const full = await hub.handlers['changes-file'](null, key, 'last', 'b.txt');
    // a chat with no copy for its last message (setting off) falls back to the files its steps edited
    await hub.handlers['checkpoint-mode'](null, 'off'); await sendAndWait(key, 'Three', { copy: false });
    const r2 = await hub.handlers.changes(null, key, 'last');
    return { r: { exact: r.exact, note: r.note, files: (r.files || []).map((f) => f.path + ':' + f.status), stats: r.stats }, full: full.file && full.file.add, fallback: { exact: r2.exact || null, note: r2.note } };`);
  assert.ok(got.r.exact, JSON.stringify(got.r)); assert.match(got.r.note, /^Exact: compared with the copy saved at \d{1,2}:\d{2} (AM|PM), just before your last message/);
  assert.deepEqual(got.r.files, ['b.txt:M', 'later.txt:A'], 'not early.txt or the earlier edit of a.txt: they were there before the message');
  assert.equal(got.full, 1); assert.equal(got.fallback.exact, null); assert.doesNotMatch(got.fallback.note, /^Exact/);
});
