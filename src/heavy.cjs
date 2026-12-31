// One heavy run at a time on this PC, for all the chats of all jams (Dec 31, 2026): a whole test suite, a build, a type check, a browser.
//   node heavy.cjs "npm test"
// It waits for its turn and for free memory, runs the command, and ends with its end code. Four chats that worked together on Dec 30 had
// to write such a script for themselves after this PC had crashed under two test runs at once. The app copies it beside the jams' pages
// (src/jamhub.js), because the chats' own Node cannot read a file inside a packed app. The lock is a folder: making one is atomic.
const fs = require('fs'); const os = require('os'); const path = require('path'); const { spawn } = require('child_process');
const LOCK = path.join(__dirname, 'heavy.lock'); const WHO = path.join(LOCK, 'who.json'); const LOOK = Number(process.env.TM_HEAVY_LOOK_MS) || 2000;
const NEED_MB = 1500; const MEM_MS = Number(process.env.TM_HEAVY_MEM_MS) || 10 * 60 * 1000; const TURN_MS = 60 * 60 * 1000; const OLD_MS = 90 * 60 * 1000;
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); }); const say = (t) => process.stderr.write(`[one at a time] ${t}\n`);
const freeMb = () => Number(process.env.TM_FREE_MB) || os.freemem() / 1048576;
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const owner = () => { try { return JSON.parse(fs.readFileSync(WHO, 'utf8')); } catch { return null; } };
let mine = false; const letGo = () => { if (!mine) return; mine = false; try { fs.rmSync(LOCK, { recursive: true, force: true }); } catch { /* the next one sees that its owner is gone */ } };
async function turn(what) {
  const t0 = Date.now(); let told = '';
  for (;;) {
    try { fs.mkdirSync(LOCK); mine = true; fs.writeFileSync(WHO, JSON.stringify({ pid: process.pid, at: Date.now(), what })); return true; } catch (e) { if (e.code !== 'EEXIST') return true; } // nowhere to lock: better run than never
    const o = owner(); let age = 0; try { age = Date.now() - fs.statSync(LOCK).mtimeMs; } catch { continue; }
    if (o ? !alive(o.pid) || Date.now() - o.at > OLD_MS : age > 5000) { try { fs.rmSync(LOCK, { recursive: true, force: true }); } catch { /* somebody else did */ } continue; } // its owner is gone
    if (o && told !== o.what) { told = o.what; say(`Waits for its turn: "${o.what}" is running.`); } if (Date.now() - t0 > TURN_MS) return false; await wait(LOOK);
  }
}
(async () => {
  const what = process.argv.slice(2).join(' ').trim(); if (!what) { say(`Use it like this: node "${__filename}" "npm test"`); process.exit(2); }
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { letGo(); process.exit(130); }); process.on('exit', letGo);
  if (!await turn(what)) { say('The other one is still running after an hour. Try again later.'); process.exit(75); }
  const t0 = Date.now(); let told = false; while (freeMb() < NEED_MB && Date.now() - t0 < MEM_MS) { if (!told) { told = true; say(`Waits for memory: ${(freeMb() / 1000).toFixed(1)} GB is free.`); } await wait(LOOK); }
  const c = spawn(what, { shell: true, stdio: 'inherit', windowsHide: true }); c.on('error', (e) => { say('It could not start: ' + e.message); letGo(); process.exit(127); }); c.on('close', (code) => { letGo(); process.exit(code === null ? 1 : code); });
})();
