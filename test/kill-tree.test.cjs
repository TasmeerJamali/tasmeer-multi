// Ending a process and everything it started (Dec 3, 2026): taskkill /T on Windows as the app always did,
// the process group elsewhere (a Linux server runs the same engine).
const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const { killTree, killTreeSync, GROUP } = require('../src/kill-tree.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
// every process still in the group led by pid (pgrep exits 1 when there is none)
const groupMembers = (pid) => { try { return execFileSync('pgrep', ['-g', String(pid)], { encoding: 'utf8' }).split(/\s+/).filter(Boolean); } catch { return []; } };
// the children Windows still lists for this parent
const winChildren = (pid) => execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
  `(Get-CimInstance Win32_Process -Filter "ParentProcessId=${Number(pid)}" | Measure-Object).Count`], { encoding: 'utf8', windowsHide: true }).trim();

for (const [label, kill] of [['killTree', killTree], ['killTreeSync', killTreeSync]]) {
  test(`${label} ends the whole group on Linux and macOS`, { skip: process.platform === 'win32' && 'process groups are POSIX' }, async () => {
    const c = spawn('sh', ['-c', 'sleep 30 & sleep 30 & wait'], { ...GROUP, stdio: 'ignore' });
    await sleep(300);
    assert.ok(groupMembers(c.pid).length >= 3, 'the shell and both sleeps run in one group');
    kill(c.pid); await sleep(700);
    assert.deepEqual(groupMembers(c.pid), []);
  });

  test(`${label} ends the tree on Windows as taskkill /T did`, { skip: process.platform !== 'win32' && 'taskkill is Windows' }, async () => {
    const c = spawn('cmd.exe', ['/c', 'ping -n 30 127.0.0.1 > nul'], { windowsHide: true });
    await sleep(500);
    assert.ok(Number(winChildren(c.pid)) >= 1, 'cmd runs ping (and its console host) as children');
    kill(c.pid); await sleep(1500);
    assert.equal(alive(c.pid), false);
    assert.equal(winChildren(c.pid), '0');
  });
}

test('GROUP starts a new process group only off Windows', () => {
  assert.deepEqual(GROUP, { detached: process.platform !== 'win32' });
});

test('killing nothing or a process that is gone never throws', () => {
  assert.doesNotThrow(() => { killTree(0); killTree(undefined); killTreeSync(0); });
  assert.doesNotThrow(() => { killTree(2 ** 22 + 12345); killTreeSync(2 ** 22 + 12345); });
});
