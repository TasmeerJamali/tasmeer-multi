// The GitHub CLI side (Dec 18, 2026), against a stand-in `gh` (test/fixtures/fake-gh.cjs, found through TM_GH_EXE):
// open a pull request, find the one a branch has, read checks and comments; gh missing and signed out in plain words.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const G = require('../src/gh');

const FAKE = path.join(__dirname, 'fixtures', 'fake-gh.cjs');
const g = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8', windowsHide: true }).trim();
function setup(initial = {}) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-gh-')); const state = path.join(d, 'gh-state.json');
  const repo = path.join(d, 'repo'); fs.mkdirSync(repo); g(repo, 'init', '-q', '-b', 'feature-x'); g(repo, 'config', 'user.name', 'T'); g(repo, 'config', 'user.email', 't@example.com');
  fs.writeFileSync(path.join(repo, 'a.txt'), 'a\n'); g(repo, 'add', '.'); g(repo, 'commit', '-q', '-m', 'a');
  fs.writeFileSync(state, JSON.stringify({ prs: {}, ...initial }));
  const prev = { exe: process.env.TM_GH_EXE, st: process.env.TM_FAKE_GH_STATE };
  process.env.TM_GH_EXE = FAKE; process.env.TM_FAKE_GH_STATE = state;
  return { d, repo, state, read: () => JSON.parse(fs.readFileSync(state, 'utf8')), write: (o) => fs.writeFileSync(state, JSON.stringify(o)),
    done() { for (const [k, v] of [['TM_GH_EXE', prev.exe], ['TM_FAKE_GH_STATE', prev.st]]) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* best effort */ } } };
}

test('open a PR: title and body go to gh (the body through stdin), the link comes back, a second one is the same PR', async () => {
  const s = setup();
  try {
    const none = await G.prFind(s.repo); assert.deepEqual(none, { none: true });
    const r = await G.prCreate(s.repo, { title: 'Add the thing', body: 'Line one.\nLine two with "quotes" and $(no shell).\n' });
    assert.equal(r.url, 'https://github.com/example/repo/pull/12'); assert.equal(r.number, 12);
    const st = s.read(); const create = fs.readFileSync(s.state + '.calls', 'utf8').split(String.fromCharCode(10)).filter(Boolean).map((l) => JSON.parse(l)).find((c) => c.args[1] === 'create');
    assert.deepEqual(create.args.slice(0, 6), ['pr', 'create', '--title', 'Add the thing', '--body-file', '-']);
    assert.equal(st.prs['12'].body, 'Line one.\nLine two with "quotes" and $(no shell).\n'); assert.equal(st.prs['12'].branch, 'feature-x');
    const found = await G.prFind(s.repo); assert.deepEqual(found.pr, { number: 12, url: 'https://github.com/example/repo/pull/12', state: 'OPEN', title: 'Add the thing', branch: 'feature-x', draft: false });
    const again = await G.prCreate(s.repo, { title: 'Again', body: '' }); assert.equal(again.existed, true); assert.equal(again.number, 12);
    assert.match((await G.prCreate(s.repo, { title: '  ' })).error, /title/);
    const b = await G.prCreate(s.repo, { title: 'x', body: '', base: 'develop' }); assert.equal(b.existed, true);
  } finally { s.done(); }
});

test('snapshot: state, checks (while they fail or wait too) and every kind of comment', async () => {
  const s = setup({ prs: { 12: { number: 12, branch: 'feature-x', title: 'T', url: 'https://github.com/example/repo/pull/12', state: 'OPEN',
    checks: [{ name: 'test', bucket: 'fail', workflow: 'CI', link: 'https://x/1', completedAt: '2026-12-18T10:00:00Z' }, { name: 'lint', bucket: 'pass' }, { name: 'build', bucket: 'pending' }],
    comments: [{ id: 5, author: 'ann', body: 'Looks fine' }], reviews: [{ id: 6, author: 'bob', body: 'Please rename it', state: 'CHANGES_REQUESTED' }, { id: 7, author: 'cy', body: '', state: 'APPROVED' }],
    inline: [{ id: 9, user: 'bob', body: 'typo here', path: 'a.txt', line: 3 }] } } });
  try {
    const r = await G.snapshot(s.repo, 12);
    assert.equal(r.state, 'OPEN'); assert.equal(r.number, 12);
    assert.deepEqual(r.checks.map((c) => [c.name, c.bucket]), [['test', 'fail'], ['lint', 'pass'], ['build', 'pending']], 'gh exits 1 or 8 here, the JSON still counts');
    assert.equal(r.checks[0].workflow, 'CI'); assert.equal(r.checks[0].at, '2026-12-18T10:00:00Z');
    assert.deepEqual(r.comments.map((c) => [c.id, c.who]), [['c5', 'ann'], ['r6', 'bob'], ['i9', 'bob']], 'an empty review is not a comment');
    assert.equal(r.comments[2].file, 'a.txt'); assert.equal(r.comments[2].line, 3); assert.equal(r.comments[1].review, 'CHANGES_REQUESTED');
    const st = s.read(); st.prs['12'].checks = []; s.write(st); assert.deepEqual((await G.snapshot(s.repo, 12)).checks, [], 'a PR with no checks is fine');
    st.prs['12'].state = 'MERGED'; s.write(st); assert.equal((await G.snapshot(s.repo, 12)).state, 'MERGED');
    assert.ok((await G.snapshot(s.repo, 99)).error);
  } finally { s.done(); }
});

test('gh missing, signed out, or offline: said plainly, never thrown', async () => {
  const s = setup();
  try {
    process.env.TM_GH_EXE = path.join(s.d, 'no-such-gh');
    for (const call of [() => G.prCreate(s.repo, { title: 't' }), () => G.prFind(s.repo), () => G.snapshot(s.repo, 12)]) { const r = await call(); assert.equal(r.missing, true); assert.match(r.error, /not installed/); assert.match(r.error, /gh auth login/); }
    process.env.TM_GH_EXE = FAKE;
    s.write({ prs: {}, signedOut: true });
    for (const call of [() => G.prCreate(s.repo, { title: 't' }), () => G.prFind(s.repo), () => G.snapshot(s.repo, 12)]) { const r = await call(); assert.equal(r.signedOut, true); assert.match(r.error, /not signed in/); }
    s.write({ prs: {}, down: true });
    assert.match((await G.prFind(s.repo)).error, /could not reach GitHub/);
  } finally { s.done(); }
});
