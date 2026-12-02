// The real desktop app, end to end (Dec 3, 2026): Electron starts src/main.js on throwaway folders (data, home,
// app data) with the fake Claude Code, and the window opens a new chat, changes its mode, sends a message, shows
// the answer and switches the theme. Written before the core moved to src/hub/ and run on main first: the move
// must give the same lines. Starts a real window (hidden steps, one screenshot), so it runs only with TM_E2E=1.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const FAKE = path.join(__dirname, 'fixtures', 'fake-claude.cjs');

test('the desktop app opens a chat, sends through the fake Claude, shows the answer and switches theme', { skip: !process.env.TM_E2E && 'set TM_E2E=1 (starts the real app)', timeout: 60000 }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-smoke-'));
  const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data'); const shot = path.join(tmp, 'shot.png');
  for (const d of [home, data, path.join(home, 'AppData', 'Roaming'), path.join(home, 'AppData', 'Local')]) fs.mkdirSync(d, { recursive: true });
  const steps = [
    "window.multi.open('new').then(() => 'open')",
    "window.multi.setPrefs('new', { mode: 'ask' })",
    "window.multi.send('new', 'hello smoke').then(() => 'sent')",
    "document.body.innerText.includes('ANSWER hello smoke')",
    "window.multi.organise({ kind: 'theme', theme: 'light' }).then(() => new Promise((r) => setTimeout(r, 300))).then(() => document.documentElement.dataset.theme)",
  ];
  const env = {
    ...process.env, CLAUDE_MULTI_DATA: data, HOME: home, USERPROFILE: home,
    APPDATA: path.join(home, 'AppData', 'Roaming'), LOCALAPPDATA: path.join(home, 'AppData', 'Local'),
    TM_CLAUDE_EXE: `node "${FAKE}"`, CLAUDE_MULTI_SHOT: `${shot}|15000`, CLAUDE_MULTI_STEPS: steps.join('||'),
  };
  delete env.ELECTRON_RUN_AS_NODE;
  const electron = require('electron'); // in plain Node this is the path of the Electron binary
  const child = spawn(electron, ['.'], { cwd: ROOT, env, windowsHide: true });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  const code = await new Promise((resolve) => {
    const t = setTimeout(() => { child.kill(); resolve('timeout'); }, 45000);
    child.on('exit', (c) => { clearTimeout(t); resolve(c); });
  });
  const lines = out.split(/\r?\n/);
  const step = (i) => { const l = lines.find((x) => x.startsWith(`STEP ${i} `)); return l ? l.slice(`STEP ${i} `.length) : '(no line)'; };
  try {
    assert.equal(code, 0, 'the app exits by itself after the screenshot\n' + out.slice(-2000));
    assert.equal(step(0), '"open"');
    assert.equal(step(1), 'true');
    assert.equal(step(2), '"sent"');
    assert.equal(step(3), 'true', 'the answer shows in the window');
    assert.equal(step(4), '"light"');
    assert.deepEqual(lines.filter((l) => l.startsWith('RENDERER-ERROR')), []);
    assert.ok(fs.statSync(shot).size > 10 * 1024, 'a real screenshot was taken');
  } finally {
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* a process may still hold a file */ }
  }
});
