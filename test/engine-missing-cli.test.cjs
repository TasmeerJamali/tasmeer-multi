// A check against a CLI that is not installed (or ends at once) answers instead of crashing the app (Dec 3,
// 2026). A fresh server has no Claude Code yet; writing to the input of a process that already ended raised an
// unhandled EPIPE and took the whole server down (found by the Linux CI). Each check runs in a child Node whose
// PATH holds no claude and no codex.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src');
function inChild(body) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-nocli-'));
  const empty = path.join(tmp, 'bin'); const home = path.join(tmp, 'home');
  fs.mkdirSync(empty); fs.mkdirSync(home);
  const script = `
    const engine = require(${JSON.stringify(path.join(SRC, 'engine.js'))});
    const originals = require(${JSON.stringify(path.join(SRC, 'originals.js'))});
    const root = ${JSON.stringify(tmp)};
    const claude = { id: 'main-claude', engine: 'claude', main: true };
    const codex = { id: 'main-codex', engine: 'codex', main: true };
    (async () => { ${body} })().then((v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v)); process.exit(0); });`;
  const env = { ...process.env, PATH: empty, Path: empty, HOME: home, USERPROFILE: home };
  delete env.ELECTRON_RUN_AS_NODE;
  return JSON.parse(execFileSync(process.execPath, ['-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 60000 }));
}

test('the slash-command check answers when Claude Code is missing', () => {
  const got = inChild(`const r = await engine.probeCommands(root, claude); return { answered: true, r };`);
  assert.equal(got.answered, true);
});

test('the Claude usage check answers when Claude Code is missing', () => {
  const got = inChild(`const r = await engine.probeUsage(root, claude); return { answered: true, r };`);
  assert.equal(got.answered, true);
});

test('the Codex usage check answers when Codex is missing', () => {
  const got = inChild(`const r = await engine.codexLimits(root, codex, { timeoutMs: 10000 }); return { answered: true, r };`);
  assert.equal(got.answered, true);
  assert.ok(got.r && got.r.error, JSON.stringify(got.r));
});

test('a Codex app-server request answers when Codex is missing', () => {
  const got = inChild(`const r = await originals.codexThread('thread/list', {}, { timeoutMs: 10000 }); return { answered: true, r };`);
  assert.equal(got.answered, true);
  assert.ok(got.r && got.r.error, JSON.stringify(got.r));
});
