// The review loop in a real hub (Dec 18, 2026): review comments going into the next message, the Changes panel's calls, commit /
// push / pull request, "Write it for me", and "Watch this PR" waking the chat. Each case runs a hub in a child Node with a made-up
// home, the fake Claude (test/fixtures/fake-claude.cjs), a stand-in `gh` (test/fixtures/fake-gh.cjs) and a temporary git repository
// as the chat's folder, with a bare repository as its "origin".
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src');
const g = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', ...a], { cwd, encoding: 'utf8', windowsHide: true }).trim();

// opts.dir: a data folder kept between two children (a restart); opts.branch: the branch the project is on
function inChild(body, { env: extra = {}, dir = null, gh = null, answer = '' } = {}) {
  const fresh = !dir || !fs.existsSync(dir);
  const tmp = dir || fs.mkdtempSync(path.join(os.tmpdir(), 'tm-hubrv-'));
  const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data'); const proj = path.join(tmp, 'proj'); const origin = path.join(tmp, 'origin.git');
  const ghFile = path.join(tmp, 'gh.json');
  if (fresh) {
    fs.cpSync(path.join(__dirname, 'fixtures', 'home'), home, { recursive: true });
    fs.mkdirSync(path.join(data, 'mixed'), { recursive: true }); fs.mkdirSync(proj, { recursive: true });
    g(proj, 'init', '-q', '-b', 'main'); g(proj, 'config', 'core.autocrlf', 'false'); g(proj, 'config', 'user.name', 'T'); g(proj, 'config', 'user.email', 't@example.com'); fs.writeFileSync(path.join(proj, 'a.txt'), 'one\ntwo\n'); g(proj, 'add', '.'); g(proj, 'commit', '-q', '-m', 'first');
    fs.mkdirSync(origin); g(origin, 'init', '-q', '--bare', '-b', 'main'); g(proj, 'remote', 'add', 'origin', origin); g(proj, 'push', '-q', 'origin', 'main'); g(proj, 'checkout', '-q', '-b', 'topic');
    fs.writeFileSync(path.join(data, 'prefs.json'), JSON.stringify({ draft: { accountId: 'main-claude', cwd: proj, mode: 'full', model: '' }, bypassDefaulted: true }));
    fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}');
    fs.writeFileSync(ghFile, JSON.stringify({ prs: {}, ...(gh || {}) }));
  }
  const argvFile = path.join(tmp, 'argv.jsonl');
  const script = `
    const fs = require('fs'); const path = require('path');
    const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))});
    const rec = [];
    const host = {
      emit: (ch, d) => rec.push([ch, JSON.parse(JSON.stringify(d === undefined ? null : d))]), menu: () => {},
      message: async () => ({ response: 0 }), saveText: async () => {}, pickFolder: async () => null,
      openExternal() {}, openPath() {}, reveal() {}, notify: (n) => rec.push(['(notify)', { title: n.title, body: n.body }]), attention() {}, setTheme() {},
      isLooking: () => false, signIn() {}, restart() {}, clipboard: null, caps: { files: false },
    };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (f, ms = 20000, what = 'it') => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what); await wait(25); } };
    const ev = (ch) => rec.filter(([c]) => c === ch).map(([, d]) => d);
    const DATA = ${JSON.stringify(data)}; const ARGV = ${JSON.stringify(argvFile)}; const PROJ = ${JSON.stringify(proj)}; const ORIGIN = ${JSON.stringify(origin)}; const GHF = ${JSON.stringify(ghFile)};
    const argvs = () => { try { return fs.readFileSync(ARGV, 'utf8').trim().split('\\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
    const listed = () => (ev('sessions').pop() || []);
    const git = (...a) => require('child_process').execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', ...a], { cwd: PROJ, encoding: 'utf8', windowsHide: true }).trim();
    const prefsNow = () => JSON.parse(fs.readFileSync(path.join(DATA, 'prefs.json'), 'utf8'));
    const ghNow = () => JSON.parse(fs.readFileSync(GHF, 'utf8'));
    const ghSet = (fn) => { const s = ghNow(); fn(s); fs.writeFileSync(GHF + '.tmp', JSON.stringify(s)); fs.renameSync(GHF + '.tmp', GHF); };
    const ghCalls = () => { try { return fs.readFileSync(GHF + '.calls', 'utf8').split(String.fromCharCode(10)).filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
    const prompts = (key) => ev('live').filter((l) => l.key === key && l.live && l.live.user).map((l) => l.live.user).filter((u, i, a) => a.indexOf(u) === i);
    const watches = (key) => ev('pr-watch').filter((w) => w.key === key).map((w) => w.watch);
    const hub = createAppHub({ root: DATA, host, opts: { where: 'desktop', browsers: false } });
    hub.start();
    // a chat that has run once, in PROJ: its key
    const firstChat = async () => {
      await hub.handlers.open(null, 'new'); await hub.handlers.send(null, 'new', 'Hello there');
      await until(() => argvs().length >= 1, 20000, 'Claude to start'); await until(() => listed().length >= 1, 15000, 'the chat in the list');
      const key = listed()[0].key; await wait(900); await hub.handlers.open(null, key); return key;
    };
    (async () => { await hub.handlers.init(); await wait(300); ${body} })().then((v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v)); process.exit(0); },
      (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'),
    TM_CLAUDE_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-claude.cjs')}"`, TM_FAKE_HOME_WRITE: '1', TM_FAKE_ARGV_FILE: argvFile, TM_BG_GRACE_MS: '300',
    TM_GH_EXE: path.join(__dirname, 'fixtures', 'fake-gh.cjs'), TM_FAKE_GH_STATE: ghFile, TM_PR_WATCH_MS: '600', ...(answer ? { TM_FAKE_ANSWER: answer } : {}),
    CLAUDE_MULTI_TEST_CONFIRM: '1', ...extra };
  for (const k of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC)/.test(k) && k !== 'CLAUDE_MULTI_TEST_CONFIRM') delete env[k];
  delete env.ELECTRON_RUN_AS_NODE; delete env.CODEX_HOME;
  let out;
  try { out = JSON.parse(execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 120000 })); }
  finally { if (!dir) { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* best effort */ } } }
  if (out && out.threw) throw new Error(out.threw);
  return out;
}

test('review comments: kept per chat, one chip, removable one by one, and they go in front of the next message; a refused message keeps them', () => {
  const got = inChild(`
    const key = await firstChat();
    const add = (file, line, comment, text = 'the line') => hub.handlers['review-add'](null, key, { file, line, side: 'new', text, comment });
    const id1 = await add('src/a.js', 12, 'Use let here.', 'const x = 1;'); const id2 = await add('src/b.js', 3, 'Why?'); await add('src/c.js', 9, 'Third one.');
    const bad = await hub.handlers['review-add'](null, key, { file: '', line: 1, comment: 'x' });
    const other = await hub.handlers['review-add'](null, 'claude:another-chat', { file: 'z.js', line: 1, comment: 'elsewhere' });
    const three = ev('review').filter((r) => r.key === key).pop().items;
    await hub.handlers['review-remove'](null, key, id2);
    const two = ev('review').filter((r) => r.key === key).pop().items;
    await wait(400); const saved = (prefsNow().review || {})[key];
    const before = argvs().length;
    const r = await hub.handlers.send(null, key, 'Please fix both.');
    await until(() => argvs().length > before, 20000, 'the second run');
    const sent = prompts(key); const after = ev('review').filter((x) => x.key === key).pop().items;
    return { id1: typeof id1, bad, other: typeof other, three: three.map((c) => c.file), two: two.map((c) => c.file), saved: saved.length, r, sent: sent[sent.length - 1], after, otherSaved: Object.keys(prefsNow().review || {}) };`);
  assert.equal(got.id1, 'string'); assert.equal(got.bad, false, 'a comment without a file is refused');
  assert.deepEqual(got.three, ['src/a.js', 'src/b.js', 'src/c.js']); assert.deepEqual(got.two, ['src/a.js', 'src/c.js']);
  assert.equal(got.saved, 2, 'kept in prefs.json, so they survive a restart');
  assert.equal(got.r, 'sent');
  assert.match(got.sent, /^Review comments on the changes \(2\)\./);
  assert.match(got.sent, /1\. src\/a\.js:12\n   line: const x = 1;\n   comment: Use let here\./);
  assert.match(got.sent, /2\. src\/c\.js:9[\s\S]*---\n\nPlease fix both\.$/);
  assert.deepEqual(got.after, [], 'sent: the chip is gone');
  assert.equal(got.other, 'string'); assert.equal(got.otherSaved.length >= 1, true);
  const kept = inChild(`
    const key = await firstChat(); await hub.handlers['review-add'](null, key, { file: 'a.js', line: 1, comment: 'keep me' });
    const r = await hub.handlers.send(null, 'claude:vanished-chat', 'hello'); // refused: no such chat
    const same = ev('review').filter((x) => x.key === key).pop().items.length;
    const cleared = await hub.handlers['review-clear'](null, key); const gone = ev('review').filter((x) => x.key === key).pop().items.length;
    return { r, same, cleared, gone };`);
  assert.notEqual(kept.r, 'sent'); assert.equal(kept.same, 1); assert.equal(kept.cleared, true); assert.equal(kept.gone, 0);
});

test('the Changes panel through the hub: views, the badge count, "last reply" from the chat file, and not-a-repository', () => {
  const got = inChild(`
    const key = await firstChat();
    fs.writeFileSync(path.join(PROJ, 'a.txt'), 'one\\nTWO\\n'); fs.writeFileSync(path.join(PROJ, 'fresh.txt'), 'new\\n');
    const u = await hub.handlers.changes(null, key, 'uncommitted');
    const afterView = ev('changes-count').filter((c) => c.key === key).pop(); // the count the view itself sent (Dec 21, 2026: it carries the lines too)
    await until(() => ev('changes-count').some((c) => c.key === key && c.files === 2), 15000, 'the badge count');
    const count = ev('changes-count').filter((c) => c.key === key).pop();
    // the chat file gets an Edit step in the last turn
    const file = fs.readdirSync(path.join(process.env.HOME, '.claude', 'projects')).map((d) => path.join(process.env.HOME, '.claude', 'projects', d)).flatMap((d) => fs.readdirSync(d).filter((f) => f.endsWith('.jsonl')).map((f) => path.join(d, f))).find((f) => fs.readFileSync(f, 'utf8').includes('Hello there'));
    fs.appendFileSync(file, JSON.stringify({ type: 'assistant', uuid: 'e1', timestamp: new Date().toISOString(), message: { role: 'assistant', model: 'fake', content: [{ type: 'tool_use', id: 'tu1', name: 'Edit', input: { file_path: path.join(PROJ, 'a.txt'), old_string: 'two', new_string: 'TWO' } }] } }) + '\\n');
    await wait(100);
    const last = await hub.handlers.changes(null, key, 'last');
    const branch = await hub.handlers.changes(null, key, 'branch');
    const one = await hub.handlers['changes-file'](null, key, 'uncommitted', 'fresh.txt');
    const nokey = await hub.handlers.changes(null, 'claude:nobody', 'uncommitted');
    return { files: u.files.map((f) => f.path), stats: u.stats, afterView, count, last: last.files.map((f) => f.path), lastNote: last.note, branch: [branch.ok, branch.files.map((f) => f.path)], one: one.file.add, nokey };`);
  assert.deepEqual(got.files, ['a.txt', 'fresh.txt']); assert.equal(got.count.repo, true); assert.equal(got.count.branch, 'topic');
  assert.deepEqual([got.afterView.files, got.afterView.add, got.afterView.del], [2, got.stats.add, got.stats.del], 'opening the view keeps the header +n -n: it sends the same lines the 6 s count sends');
  assert.ok(got.stats.add > 0);
  assert.deepEqual(got.last, ['a.txt', 'fresh.txt'], 'exact (checkpoints, Dec 18, 2026): everything changed since the copy saved before the message'); assert.match(got.lastNote, /^Exact: compared with the copy/);
  assert.equal(got.branch[0], true); assert.deepEqual(got.branch[1], ['a.txt', 'fresh.txt']);
  assert.equal(got.one, 1); assert.equal(got.nokey.ok, false);
});

test('commit, push, open a pull request, "Write it for me": the main branch asks first, gh problems are plain, nothing merges', () => {
  const got = inChild(`
    const key = await firstChat();
    fs.writeFileSync(path.join(PROJ, 'a.txt'), 'one\\nTWO\\n'); fs.writeFileSync(path.join(PROJ, 'extra.txt'), 'x\\n');
    const draft = await hub.handlers['changes-draft'](null, key, 'commit');
    const prDraft = await hub.handlers['changes-draft'](null, key, 'pr');
    const empty = await hub.handlers['changes-commit'](null, key, { message: ' ' });
    const prEarly = await hub.handlers['changes-pr-create'](null, key, { title: 'Early', body: '' });
    const c = await hub.handlers['changes-commit'](null, key, { message: draft.subject + '\\n\\n' + draft.body, files: ['a.txt'] });
    const left = git('status', '--porcelain');
    const prUnpushed = await hub.handlers['changes-pr-create'](null, key, { title: 'Not pushed', body: '' });
    const p = await hub.handlers['changes-push'](null, key, {});
    const pr = await hub.handlers['changes-pr-create'](null, key, { title: prDraft.subject, body: prDraft.body });
    const found = await hub.handlers['changes-pr'](null, key);
    const calls = ghCalls().map((x) => x.args.slice(0, 2).join(' '));
    ghSet((s) => { s.signedOut = true; }); fs.writeFileSync(path.join(PROJ, 'again.txt'), 'y\\n');
    const signed = await hub.handlers['changes-pr'](null, key);
    // the main branch: the extra question, and nothing happens without it
    git('checkout', '-q', 'main'); fs.writeFileSync(path.join(PROJ, 'onmain.txt'), 'm\\n');
    const mc = await hub.handlers['changes-commit'](null, key, { message: 'on main' }); const mp = await hub.handlers['changes-push'](null, key, {}); const mpr = await hub.handlers['changes-pr-create'](null, key, { title: 't', body: '' });
    const logMain = git('log', '--format=%s', '-n', '2');
    return { draft, prDraft, empty, cdebug: c, prEarly, c, left, prUnpushed, p, pr, found: found.pr, calls, signed, mc, mp, mpr, logMain, remote: git('branch', '--list', '-r'), merge: calls.some((x) => /merge/.test(x)) };`, { answer: 'Add the TWO change\\n\\nMakes line two upper case.\\nTests still pass.' });
  assert.deepEqual(got.draft, { subject: 'Add the TWO change', body: 'Makes line two upper case.\nTests still pass.' });
  assert.equal(got.prDraft.subject, 'Add the TWO change');
  assert.match(got.empty.error, /message/); assert.match(got.prEarly.error, /Push the branch first/);
  assert.equal(got.c.ok, true, JSON.stringify(got.c)); assert.equal(got.c.count, 1); assert.equal(got.left, '?? extra.txt', 'only the ticked file was committed');
  assert.match(got.prUnpushed.error, /not pushed yet|Push the branch first/);
  assert.equal(got.p.ok, true); assert.match(got.remote, /origin\/topic/);
  assert.equal(got.pr.ok, true); assert.equal(got.pr.number, 12); assert.equal(got.pr.url, 'https://github.com/example/repo/pull/12');
  assert.equal(got.found.number, 12);
  assert.deepEqual(got.calls.filter((x) => x.startsWith('pr create')), ['pr create']); assert.equal(got.merge, false, 'no merge call, ever');
  assert.equal(got.signed.signedOut, true); assert.match(got.signed.error, /not signed in/);
  assert.equal(got.mc.needsConfirm, 'main'); assert.equal(got.mp.needsConfirm, 'main'); assert.match(got.mpr.error, /main branch/);
  assert.doesNotMatch(got.logMain, /on main/);
});

test('Write it for me: no changes to describe is said; a fenced reply with labels is cleaned up', () => {
  const got = inChild(`
    const key = await firstChat();
    const none = await hub.handlers['changes-draft'](null, key, 'commit');
    fs.writeFileSync(path.join(PROJ, 'a.txt'), 'x\\n');
    const slow = await hub.handlers['changes-draft'](null, key, 'commit');
    return { none, slow };`, { answer: '```\\nSubject: Quoted subject\\n\\nBody: one line\\n```' });
  assert.match(got.none.error, /no changes/);
  assert.deepEqual(got.slow, { subject: 'Quoted subject', body: 'one line' }, 'a code fence and the labels are dropped');
});

test('Watch this PR: a failing check wakes the chat once, comments wake it, three comment-only wake-ups stop it, and it says so', () => {
  const got = inChild(`
    const key = await firstChat();
    fs.writeFileSync(path.join(PROJ, 'n.txt'), 'n\\n'); await hub.handlers['changes-commit'](null, key, { message: 'n' }); await hub.handlers['changes-push'](null, key, {});
    const none = await hub.handlers['pr-watch'](null, key, true); // no pull request yet
    await hub.handlers['changes-pr-create'](null, key, { title: 'T', body: '' });
    ghSet((s) => { s.prs['12'].comments = [{ id: 1, author: 'old', body: 'an old comment' }]; });
    const on = await hub.handlers['pr-watch'](null, key, true);
    await wait(1500); const baseline = prompts(key).filter((p) => /^PR #12/.test(p)).length; // old comments are not told
    ghSet((s) => { s.prs['12'].checks = [{ name: 'test', bucket: 'fail', workflow: 'CI', link: 'https://ci/test/1', completedAt: 't1' }, { name: 'lint', bucket: 'pass' }]; });
    await until(() => prompts(key).some((p) => /^PR #12: 1 check failed: test\\. Please fix it\\./.test(p)), 30000, 'the failure message');
    await wait(2200); const failMsgs = prompts(key).filter((p) => /check failed/.test(p)).length; // the same failure again: silence
    const sawWatching = watches(key).some((w) => w && w.on && w.number === 12);
    for (let i = 1; i <= 3; i++) {
      ghSet((s) => { s.prs['12'].comments.push({ id: 100 + i, author: 'ann', body: 'comment number ' + i }); });
      await until(() => prompts(key).some((p) => p.includes('comment number ' + i)), 30000, 'comment ' + i);
    }
    await until(() => watches(key).some((w) => w && w.ended && w.ended.why === 'quiet'), 30000, 'the watch to stop');
    // the chat's own "Claude finished." can land just after the stop notice on a fast Linux runner: wait for the notice itself (CI, Dec 19, 2026)
    const stopNote = () => ev('(notify)').filter((n) => /watch stopped/.test(String(n && n.body))).pop();
    await until(() => stopNote(), 10000, 'the watch-stopped notice');
    const last = watches(key).filter(Boolean).pop(); const note = stopNote();
    await wait(600); const saved = prefsNow().prWatch[key]; // prefs.json is written 250 ms after a change
    const commentMsgs = prompts(key).filter((p) => /^PR #12: a new comment/.test(p));
    return { none, on, baseline, failMsgs, sawWatching, last, note, saved: { on: saved.on, wakes: saved.wakes }, commentMsgs: commentMsgs.length, firstQuote: commentMsgs[0], dismissed: await hub.handlers['pr-watch-dismiss'](null, key), after: watches(key).pop() };`);
  assert.match(got.none.error, /no pull request yet/); assert.equal(got.on.ok, true); assert.equal(got.baseline, 0);
  assert.equal(got.failMsgs, 1, 'once per failure'); assert.equal(got.sawWatching, true);
  assert.equal(got.commentMsgs, 3); assert.match(got.firstQuote, /ann wrote:\n> comment number 1/);
  assert.equal(got.last.on, false); assert.match(got.last.ended.text, /last 3 wake-ups in a row were only comments/);
  assert.match(got.note.body, /watch stopped/); assert.deepEqual(got.saved, { on: false, wakes: 4 });
  assert.equal(got.dismissed, true); assert.equal(got.after, null);
});

test('Watch this PR: a merged pull request ends the watch; Stop ends it at once; gh signed out ends it with the reason', () => {
  const got = inChild(`
    const key = await firstChat();
    fs.writeFileSync(path.join(PROJ, 'n.txt'), 'n\\n'); await hub.handlers['changes-commit'](null, key, { message: 'n' }); await hub.handlers['changes-push'](null, key, {});
    await hub.handlers['changes-pr-create'](null, key, { title: 'T', body: '' });
    await hub.handlers['pr-watch'](null, key, true);
    await hub.handlers['pr-watch'](null, key, false); const stopped = watches(key).pop();
    await hub.handlers['pr-watch'](null, key, true);
    ghSet((s) => { s.prs['12'].state = 'MERGED'; });
    await until(() => watches(key).some((w) => w && w.ended && w.ended.why === 'merged'), 30000, 'merged');
    const merged = watches(key).filter(Boolean).pop();
    await hub.handlers['pr-watch-dismiss'](null, key);
    ghSet((s) => { s.prs['12'].state = 'OPEN'; });
    await hub.handlers['pr-watch'](null, key, true); ghSet((s) => { s.signedOut = true; });
    await until(() => watches(key).some((w) => w && w.ended && w.ended.why === 'gh'), 30000, 'signed out');
    return { stopped, merged, signed: watches(key).filter(Boolean).pop() };`);
  assert.equal(got.stopped, null, 'Stop: the watch is gone');
  assert.equal(got.merged.on, false); assert.match(got.merged.ended.text, /PR #12 was merged/);
  assert.match(got.signed.ended.text, /not signed in/);
});

test('Watch this PR survives a restart: the record is in prefs and the next hub keeps watching, without telling the old news again', () => {
  const dir = path.join(os.tmpdir(), 'tm-hubrv-restart-' + process.pid + '-' + Date.now());
  try {
    const first = inChild(`
      const key = await firstChat();
      fs.writeFileSync(path.join(PROJ, 'n.txt'), 'n\\n'); await hub.handlers['changes-commit'](null, key, { message: 'n' }); await hub.handlers['changes-push'](null, key, {});
      await hub.handlers['changes-pr-create'](null, key, { title: 'T', body: '' });
      ghSet((s) => { s.prs['12'].checks = [{ name: 'test', bucket: 'fail', link: 'l', completedAt: 't1' }]; });
      await hub.handlers['pr-watch'](null, key, true);
      await until(() => prompts(key).some((p) => /check failed/.test(p)), 30000, 'the first failure');
      await wait(500); hub.closing();
      return { key, saved: prefsNow().prWatch[key].on };`, { dir });
    assert.equal(first.saved, true);
    const second = inChild(`
      const key = ${JSON.stringify(first.key)};
      await until(() => listed().some((s) => s.key === key), 15000, 'the chat');
      await wait(2000); const quiet = prompts(key).filter((p) => /^PR #12/.test(p)).length; // the old failure is not told twice
      ghSet((s) => { s.prs['12'].checks.push({ name: 'build', bucket: 'fail', link: 'l2', completedAt: 't2' }); });
      await hub.handlers.open(null, key);
      await until(() => prompts(key).some((p) => /^PR #12: 1 check failed: build\\./.test(p)), 30000, 'the new failure');
      return { quiet, watch: ev('pr-watch').filter((w) => w.key === key).pop().watch };`, { dir });
    assert.equal(second.quiet, 0); assert.equal(second.watch.on, true); assert.equal(second.watch.number, 12);
  } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ } }
});
