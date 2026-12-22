// Claude Code and Codex kept up to date by the app (Dec 22, 2026; Tasmeer: "these type of things should be happening auto
// updating in our app"). A new model often needs a new version of them, and the app runs the computer's own copies.
//
// Only a copy that npm installed (npm install -g), that comes first on PATH and that this user may change is touched. One update:
//   1. npm installs the new version into a folder of its own beside the live one (<npm folder>/.tasmeer-multi). Nothing live changes.
//   2. The new copy must start, say the right version, know every option this app uses, and answer it (the caller's check).
//   3. Once nothing holds the new copy any more (Windows or a virus scanner may, for some seconds after its test), the live folder
//      moves aside and the new one takes its place, in one go. The version is asked again through PATH, as the app runs it.
//      Anything wrong: the old one goes back.
//   4. The old copy is deleted once nothing uses it.
// A chat at work keeps running on the old Claude Code: Windows lets the folder of a running program be moved (checked Dec 22,
// 2026), and the next message starts the new one. Codex runs only while it answers, and starts parts of itself by path, so it is
// switched when none is running. Short of memory or disk: it waits. src/hub/index.js decides when, and holds the off switch.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { killTree, GROUP } = require('./kill-tree');
const { newer } = require('./models');

const WIN = process.platform === 'win32';
const CLIS = {
  claude: { pkg: '@anthropic-ai/claude-code', name: 'Claude Code', cmd: 'claude', help: ['--help'], knows: ['--input-format', '--output-format', '--resume', '--model', '--effort', '--permission-mode', '--permission-prompt-tool', '--mcp-config', '--replay-user-messages'], home: 'CLAUDE_CONFIG_DIR' },
  codex: { pkg: '@openai/codex', name: 'Codex', cmd: 'codex', help: ['exec', '--help'], knows: ['--json', '--model', '--skip-git-repo-check', '--config', '--dangerously-bypass-approvals-and-sandbox'], home: 'CODEX_HOME', idle: true },
};
const VERSION = /^\d{1,5}\.\d{1,5}\.\d{1,6}$/;
const WORK = '.tasmeer-multi';
const MIN_FREE = () => Math.min(2 * 1024 ** 3, os.totalmem() * 0.15); // memory: npm needs a few hundred MB for a minute
const MIN_DISK = 3 * 1024 ** 3; // the download, the new copy, and the old one until it is let go
const nodeExe = () => process.env.TM_NODE || (process.versions.electron ? 'node' : process.execPath);
const pathOf = (env) => { const k = Object.keys(env).find((x) => /^path$/i.test(x)); return k ? String(env[k] || '') : ''; };
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const versionIn = (dir) => { const j = dir && readJson(path.join(dir, 'package.json')); return j && VERSION.test(j.version) ? j.version : ''; };
const remove = (p) => { try { fs.rmSync(p, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }); } catch { /* the next sweep */ } };
const q = (s) => (WIN ? `"${s}"` : `'${String(s).split("'").join("'\\''")}'`);

// Where npm keeps the copy that `claude` (or `codex`) on PATH starts: { base: the folder with node_modules in it, live }. null: none, or
// the first one on PATH is another program (a native install updates itself).
function place(kind, env) {
  const c = CLIS[kind]; if (!c) return null;
  for (const d of pathOf(env).split(path.delimiter).filter(Boolean)) {
    const hit = (WIN ? [c.cmd + '.exe', c.cmd + '.cmd'] : [c.cmd]).find((n) => { try { fs.lstatSync(path.join(d, n)); return true; } catch { return false; } });
    if (!hit) continue;
    if (WIN) return hit.endsWith('.exe') ? null : { base: d, live: path.join(d, 'node_modules', ...c.pkg.split('/')) };
    let to = ''; try { to = path.resolve(d, fs.readlinkSync(path.join(d, hit))); } catch { return null; }
    const mark = '/node_modules/' + c.pkg + '/'; const i = to.lastIndexOf(mark); return i < 0 ? null : { base: to.slice(0, i), live: to.slice(0, i + mark.length - 1) };
  }
  return null;
}
function locate(kind, env = process.env) {
  const p = place(kind, env); const version = p && versionIn(p.live); return version ? { kind, ...p, version } : null;
}
const seen = new Map(); // the version is asked with every push of the accounts: read at most every 10 s
function installed(kind, env = process.env) {
  const s = seen.get(kind); if (s && Date.now() - s.at < 10000) return s.version;
  const p = locate(kind, env); const version = p ? p.version : ''; seen.set(kind, { at: Date.now(), version }); return version;
}
const mayChange = (p) => { try { fs.accessSync(p.base, fs.constants.W_OK); fs.accessSync(path.dirname(p.live), fs.constants.W_OK); return true; } catch { return false; } };

// Is a program inside this folder running? A running one cannot be opened for writing.
function inUse(dir) {
  let list = []; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return false; }
  for (const f of list) {
    const p = path.join(dir, f.name); if (f.isDirectory()) { if (inUse(p)) return true; continue; } if (!f.isFile()) continue;
    if (WIN ? !/\.(exe|dll|node)$/i.test(f.name) : !(fs.statSync(p).mode & 0o100)) continue;
    try { fs.closeSync(fs.openSync(p, 'r+')); } catch (e) { if (['EBUSY', 'EPERM', 'EACCES', 'ETXTBSY'].includes(e.code)) return true; }
  }
  return false;
}
// Old copies that nothing uses any more, and what an update that was cut off left.
function sweep(kind, env = process.env, keep = '') {
  const p = place(kind, env); if (!p) return; const work = path.join(p.base, WORK); let list = []; try { list = fs.readdirSync(work); } catch { return; }
  if (!versionIn(p.live)) return; // first put the live one back (repair)
  for (const n of list) { if (n === keep || !new RegExp(`^(old-|bad-)?${kind}-`).test(n)) continue; const d = path.join(work, n); if (/^(old|bad)-/.test(n) && inUse(d)) continue; remove(d); }
  try { fs.rmdirSync(work); } catch { /* not empty */ }
}
// The computer went off in the middle of the switch (between two renames): the old copy goes back. true: it did.
function repair(kind, env = process.env) {
  const p = place(kind, env); if (!p || versionIn(p.live)) return false; const work = path.join(p.base, WORK);
  let old = []; try { old = fs.readdirSync(work).filter((n) => n.startsWith(`old-${kind}-`) && versionIn(path.join(work, n))); } catch { return false; } if (!old.length) return false;
  old.sort((a, b) => Number(a.split('-').pop()) - Number(b.split('-').pop())); remove(p.live);
  try { fs.renameSync(path.join(work, old.pop()), p.live); seen.delete(kind); return true; } catch { return false; }
}

const running = new Set(); // the programs an update has open, so closing the app ends them
function run(command, args, { env, shell = false, timeoutMs = 120000 } = {}) {
  return new Promise((resolve) => {
    let out = ''; let timer = null; let done = false; let c;
    const end = (code, more = '') => { if (done) return; done = true; clearTimeout(timer); if (c) running.delete(c); resolve({ code, out: out + more }); };
    try { c = spawn(command, args, { env, shell, windowsHide: true, cwd: os.tmpdir(), stdio: ['ignore', 'pipe', 'pipe'], ...GROUP }); } catch (e) { end(-1, e.message); return; }
    running.add(c); try { os.setPriority(c.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* as it is */ } // never in the way of a chat
    const add = (d) => { if (out.length < 200000) out += d; }; c.stdout.on('data', add); c.stderr.on('data', add);
    c.on('error', (e) => end(-1, e.message)); c.on('close', (code) => end(code));
    timer = setTimeout(() => { killTree(c.pid); end(-1, '\nit took too long'); }, timeoutMs);
  });
}
function stop() { for (const c of running) killTree(c.pid); running.clear(); }

// How to start the program inside a package folder: { file, args, command } (command: the same as one line for a shell).
function binOf(dir, cmd) {
  const j = readJson(path.join(dir, 'package.json')) || {}; const rel = typeof j.bin === 'string' ? j.bin : j.bin && j.bin[cmd]; if (!rel) return null; const file = path.join(dir, rel);
  return /\.[cm]?js$/i.test(file) ? { file, run: nodeExe(), args: [file], command: `${q(nodeExe())} ${q(file)}` } : { file, run: file, args: [], command: q(file) };
}
// npm's own words, one line
const npmSaid = (out) => { const l = String(out).split(/\r?\n/).map((x) => x.replace(/^npm (ERR!|error)\s*/i, '').trim()).filter((x) => x && !/^(code|errno|syscall|A complete log|path|dest)\b/i.test(x)); return (l.map((x) => x.replace(/^\w+ (?=No matching|request)/, ''))[0] || 'no reason given').slice(0, 140); };
const launchersOf = (c) => (WIN ? [c.cmd, c.cmd + '.cmd', c.cmd + '.ps1'] : []); // elsewhere it is a link into the package
const same = (a, b) => { try { return fs.readFileSync(a).equals(fs.readFileSync(b)); } catch { return false; } };

// One update. { ok, from, to } done ({ same } when there was nothing to do), { wait, why } try again soon, { why } no good
// ({ cannot }: never will be, on this computer).
async function update(kind, version, { env = process.env, check = async () => '', onStep = () => {}, freeMem = os.freemem, freeDisk = (p) => { const s = fs.statfsSync(p); return s.bavail * s.bsize; } } = {}) {
  const c = CLIS[kind]; if (!c || !VERSION.test(String(version))) return { why: 'not a version this app installs' };
  repair(kind, env); const at = locate(kind, env);
  if (!at) return { cannot: true, why: `npm did not install this ${c.name}` }; if (!mayChange(at)) return { cannot: true, why: 'this user may not change its folder' };
  if (!newer(version, at.version)) { sweep(kind, env); return { ok: true, same: true, from: at.version, to: at.version }; }
  const name = `${kind}-${version}`; const work = path.join(at.base, WORK); const stage = path.join(work, name); const ready = path.join(stage, 'ready'); // the tested copy
  const fresh = path.join(stage, ...(WIN ? [] : ['lib']), 'node_modules', ...c.pkg.split('/')); const drop = (why) => { remove(stage); sweep(kind, env); return { why }; };
  const clean = Object.fromEntries(Object.entries(env).filter(([k]) => !/^(CLAUDE|ANTHROPIC_|CODEX_|OPENAI_|ELECTRON_RUN_AS_NODE$)/i.test(k)));
  if (versionIn(ready) !== version) {
    if (freeMem() < MIN_FREE()) return { wait: true, why: 'the computer is short of memory' };
    let disk = Infinity; try { disk = freeDisk(at.base); } catch { /* unknown */ } if (disk < MIN_DISK) return { wait: true, why: 'the disk is nearly full' };
    sweep(kind, env, name); remove(stage); try { fs.mkdirSync(stage, { recursive: true }); } catch { return { cannot: true, why: 'this user may not change its folder' }; } onStep('download');
    // its own cache: npm's shared one would grow by every version
    const got = await run(`${env.TM_NPM_EXE || 'npm'} install -g --prefix ${q(stage)} --cache ${q(path.join(stage, 'cache'))} --no-audit --no-fund --no-update-notifier --loglevel=error ${c.pkg}@${version}`, [], { env: clean, shell: true, timeoutMs: 15 * 60000 });
    remove(path.join(stage, 'cache')); if (got.code !== 0) return drop('npm: ' + npmSaid(got.out));
    onStep('test'); const bin = binOf(fresh, c.cmd); if (!bin || !fs.existsSync(bin.file)) return drop('the download has no program in it');
    const mine = { ...clean, [c.home]: path.join(stage, 'home') }; fs.mkdirSync(mine[c.home], { recursive: true }); // an empty settings folder: no login is touched
    const v = await run(bin.run, [...bin.args, '--version'], { env: mine }); if (v.code !== 0) return drop('the new one does not start'); if (!v.out.includes(version)) return drop('the new one says another version');
    const h = await run(bin.run, [...bin.args, ...c.help], { env: mine }); const lacks = c.knows.filter((o) => !h.out.includes(o)); if (lacks.length) return drop(`the new one no longer knows ${lacks.join(', ')}`);
    const bad = await Promise.resolve(check(kind, bin, mine)).catch((e) => String((e && e.message) || e)); if (bad) return drop(bad);
    let free = false; for (let i = 0; i < 60 && !free; i += 1) { try { fs.renameSync(fresh, ready); free = true; } catch { await new Promise((r) => { setTimeout(r, 500); }); } } if (!free) return { wait: true, why: 'something still holds the new copy' };
  }
  const starts = launchersOf(c).filter((n) => !same(path.join(at.base, n), path.join(stage, n)) && fs.existsSync(path.join(stage, n))); // a shell reads its start file while it waits: changed ones only go in when nothing runs
  if ((c.idle || starts.length) && inUse(at.live)) return { wait: true, ready: true, why: `${c.name} is running` };
  onStep('switch'); const old = path.join(work, `old-${name.split('-')[0]}-${at.version}-${Date.now()}`);
  try { fs.renameSync(at.live, old); } catch { return { wait: true, ready: true, why: 'its folder is in use' }; }
  try { fs.renameSync(ready, at.live); } catch { fs.renameSync(old, at.live); return { wait: true, ready: true, why: 'its folder is in use' }; }
  const before = starts.map((n) => { const f = path.join(at.base, n); let was = null; try { was = fs.readFileSync(f); } catch { /* there was none */ } fs.copyFileSync(path.join(stage, n), f); return [f, was]; });
  const said = await run(c.cmd, ['--version'], { env: clean, shell: true });
  if (said.code !== 0 || !said.out.includes(version)) {
    try { fs.renameSync(at.live, path.join(work, `bad-${name}`)); fs.renameSync(old, at.live); } catch { repair(kind, env); }
    for (const [f, was] of before) { if (was) fs.writeFileSync(f, was); else remove(f); }
    return drop('the new one did not start in its place, so the old one went back');
  }
  seen.delete(kind); remove(stage); sweep(kind, env); return { ok: true, from: at.version, to: version };
}

module.exports = { CLIS, locate, installed, update, sweep, repair, stop, inUse };
