// The Windows-only spots stay quiet on Linux (Dec 3, 2026): no PowerShell, no Antigravity, no Claude app
// records, and a main account counts as signed in only when its login file exists. Each case runs in a child
// process with process.platform forced to 'linux' and an empty home folder.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src');
// runs `body` (async JS, ends with `return <value>`) in a fresh Node; gives back the JSON of the value
function inChild(body, { platform = 'linux', home } = {}) {
  home = home || fs.mkdtempSync(path.join(os.tmpdir(), 'tm-guard-'));
  const script = `
    ${platform ? `Object.defineProperty(process, 'platform', { value: ${JSON.stringify(platform)} });` : ''}
    const SRC = ${JSON.stringify(SRC)};
    (async () => { ${body} })().then((v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v)); process.exit(0); },
      (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local') };
  const out = execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 20000 });
  return { value: JSON.parse(out), home };
}

const newHome = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tm-guard-'));

test('Antigravity is never installed off Windows, even with its folder present', () => {
  const home = newHome();
  fs.mkdirSync(path.join(home, '.gemini', 'antigravity', 'conversations'), { recursive: true }); // what Windows would read as installed
  const { value } = inChild(`return require(SRC + '/agy.js').installed();`, { home });
  assert.equal(value, false);
});

test('the Claude app check answers no at once off Windows (no PowerShell)', () => {
  const { value } = inChild(`const t = Date.now(); const on = await require(SRC + '/originals.js').claudeAppRunning(); return { on, ms: Date.now() - t };`);
  assert.equal(value.on, false);
  assert.ok(value.ms < 100, `took ${value.ms} ms`);
});

test('there are no Claude app records off Windows, even with one on disk', () => {
  const home = newHome();
  const d = path.join(home, 'AppData', 'Local', 'Claude-Data', 'claude_test', 'claude-code-sessions', 'acct', 'org');
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'local_one.json'), JSON.stringify({ cliSessionId: 'made-up-session', title: 'A made-up chat' }));
  const { value } = inChild(`return require(SRC + '/originals.js').claudeRecords();`, { home });
  assert.deepEqual(value, []);
});

for (const [engine, file] of [['claude', ['.claude', '.credentials.json']], ['codex', ['.codex', 'auth.json']]]) {
  test(`off Windows the main ${engine} account is signed in only when its login file exists`, () => {
    const ask = `return require(SRC + '/engine.js').isSignedIn(require('os').tmpdir(), { id: 'main-${engine}', engine: '${engine}', main: true });`;
    const first = inChild(ask);
    assert.equal(first.value, false);
    fs.mkdirSync(path.join(first.home, file[0]), { recursive: true });
    fs.writeFileSync(path.join(first.home, ...file), '{}');
    assert.equal(inChild(ask, { home: first.home }).value, true);
  });
}

test('on Windows the main account stays signed in with no file (as before)', { skip: process.platform !== 'win32' && 'Windows behaviour' }, () => {
  const { value } = inChild(`return require(SRC + '/engine.js').isSignedIn(require('os').tmpdir(), { id: 'main-claude', engine: 'claude', main: true });`, { platform: null });
  assert.equal(value, true);
});
