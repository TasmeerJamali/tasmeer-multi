// Folders on the server (Dec 3, 2026): where a chat started from the phone runs. They live in one base folder
// (~/code); the phone can make one or clone a repo into it, and pick any of them. Nothing outside the home folder
// can be picked, a clone link must be https (or owner/repo for GitHub), and no password in a remote is ever shown.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createFolders, parseGhStatus } = require('../server/folders.js');

function setup(opts = {}) {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tm-folders-')));
  return { home, f: createFolders({ home, ...opts }) };
}
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
function sourceRepo(dir) { // a small repo with one commit on 'main'
  fs.mkdirSync(dir, { recursive: true });
  git(dir, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(dir, 'README.md'), '# shed\n');
  git(dir, 'add', '.'); git(dir, '-c', 'user.name=Test', '-c', 'user.email=test@example.com', 'commit', '-q', '-m', 'first');
  return dir;
}

test('creates a folder in the base folder, and refuses bad names', () => {
  const { f, home } = setup();
  const p = f.create('shed-planner');
  assert.equal(p, path.join(home, 'code', 'shed-planner'));
  assert.ok(fs.statSync(p).isDirectory());
  for (const bad of ['..', '.hidden', 'a/b', 'a\\b', '', ' ', 'x'.repeat(81), 'shed-planner']) assert.ok(f.create(bad).error, JSON.stringify(bad));
  assert.deepEqual(f.list([]).items.map((i) => i.name), ['shed-planner']);
});

test('clones a repo and lists it with its branch', { timeout: 60000 }, async () => {
  const { f, home } = setup({ allowFile: true });
  const src = sourceRepo(path.join(home, 'src-repo'));
  const lines = [];
  const p = await f.clone('file://' + src.replace(/\\/g, '/'), (l) => lines.push(l));
  assert.equal(typeof p, 'string', JSON.stringify(p));
  assert.equal(p, path.join(home, 'code', 'src-repo'));
  assert.ok(fs.existsSync(path.join(p, 'README.md')));
  const it = f.list([]).items.find((i) => i.name === 'src-repo');
  assert.equal(it.repo.branch, 'main');
  assert.ok(lines.length >= 1, 'progress lines');
});

test('refuses file, ssh, git@ and http links, and a clone over an existing folder', async () => {
  const { f, home } = setup();
  for (const bad of ['file:///tmp/x', 'ssh://git@github.com/a/b.git', 'git@github.com:a/b.git', 'http://github.com/a/b', 'https://github.com/a/b;rm -rf', 'ftp://x/y', '--upload-pack=x', 'a/b/c/d']) {
    const r = await f.clone(bad, () => {});
    assert.ok(r && r.error, bad);
  }
  fs.mkdirSync(path.join(home, 'code', 'b'), { recursive: true });
  const r = await f.clone('owner/b', () => {});
  assert.match(r.error, /already/);
});

test('valid refuses folders outside home and a link that points outside', () => {
  const { f, home } = setup();
  const inside = f.create('ok');
  assert.equal(f.valid(inside), true);
  assert.equal(f.valid(home), true);
  assert.equal(f.valid(path.dirname(home)), false);
  assert.equal(f.valid(process.platform === 'win32' ? 'C:\\Windows' : '/etc'), false);
  assert.equal(f.valid('relative/path'), false);
  assert.equal(f.valid(path.join(home, 'missing')), false);
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-outside-'));
  const link = path.join(home, 'code', 'sneaky');
  fs.symlinkSync(outside, link, 'junction');
  assert.equal(f.valid(link), false);
});

test('remotes lose their credentials', () => {
  const { f, home } = setup();
  const d = path.join(home, 'code', 'private');
  fs.mkdirSync(path.join(d, '.git'), { recursive: true });
  fs.writeFileSync(path.join(d, '.git', 'config'), '[core]\n\tbare = false\n[remote "origin"]\n\turl = https://someone:ghp_madeUpToken000@github.com/owner/private.git\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n');
  fs.writeFileSync(path.join(d, '.git', 'HEAD'), 'ref: refs/heads/feature/long-branch\n');
  const it = f.list([]).items.find((i) => i.name === 'private');
  assert.equal(it.repo.remote, 'github.com/owner/private');
  assert.equal(it.repo.branch, 'feature/long-branch');
  assert.ok(!JSON.stringify(f.list([])).includes('ghp_'));
});

test('recent folders are the chats folders that still exist, inside home', () => {
  const { f, home } = setup();
  const a = f.create('a'); const b = f.create('b');
  const l = f.list([b, path.join(home, 'gone'), a, b, os.tmpdir()]);
  assert.deepEqual(l.recent, [b, a]);
});

test('gh status reads the signed-in user', () => {
  assert.deepEqual(parseGhStatus('github.com\n  \u2713 Logged in to github.com account octocat (keyring)\n  - Active account: true\n'), { installed: true, signedIn: true, user: 'octocat' });
  assert.deepEqual(parseGhStatus('github.com\n  \u2713 Logged in to github.com as octocat (oauth_token)\n'), { installed: true, signedIn: true, user: 'octocat' });
  assert.deepEqual(parseGhStatus('You are not logged into any GitHub hosts. To log in, run: gh auth login\n'), { installed: true, signedIn: false, user: '' });
});
