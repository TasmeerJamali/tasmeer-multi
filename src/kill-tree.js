// Ending a process and everything it started (Dec 3, 2026).
// Windows: taskkill /T /F, exactly as the app always did. Elsewhere (a Linux server runs the same engine): the
// process group, which every spawn that is ended later starts with GROUP, so the shell, the CLI under it and
// whatever that CLI started all go together.
const { execFile, execFileSync } = require('child_process');

const WIN = process.platform === 'win32';
const GROUP = { detached: !WIN }; // spread into spawn options: a new process group off Windows, nothing on Windows

function killGroup(pid) {
  try { process.kill(-pid, 'SIGKILL'); } catch { try { process.kill(pid, 'SIGKILL'); } catch { /* already gone */ } }
}
function killTree(pid) {
  if (!pid) return;
  if (WIN) { execFile('taskkill', ['/PID', String(pid), '/T', '/F'], () => {}); return; }
  killGroup(pid);
}
function killTreeSync(pid) {
  if (!pid) return;
  if (WIN) { try { execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore', timeout: 5000 }); } catch { /* already gone */ } return; }
  killGroup(pid);
}
// For the places that used child.kill(): unchanged on Windows (and for a child with no pid, like a test's
// stand-in); the whole group elsewhere, where kill() would only end the shell and leave the CLI running.
function endChild(child) {
  if (!child) return;
  if (WIN || !child.pid) { try { child.kill(); } catch { /* already gone */ } return; }
  killGroup(child.pid);
}

module.exports = { killTree, killTreeSync, endChild, GROUP };
