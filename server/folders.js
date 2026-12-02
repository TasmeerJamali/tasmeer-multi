// Folders on the server (Dec 3, 2026): where a chat started from the phone runs. They live in one base folder
// (~/code by default); the phone can make a new one, clone a repo into it, or pick one, from the folders sheet
// (src/net/ui.js). Only a real folder inside the home folder can be picked. A clone takes an https link, or
// owner/repo for GitHub, and nothing else (no ssh keys on a fresh server, no local paths, no options).
// A remote is shown as host/owner/repo, without any user or password a link may carry.
const fs = require('fs');
const path = require('path');
const { spawn, execFile } = require('child_process');
const { killTree, GROUP } = require('../src/kill-tree');

const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
const CLONE_MS = 10 * 60e3;

function cleanRemote(url) {
  const s = String(url || '').trim();
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) {
    try {
      const u = new URL(s);
      if (u.protocol === 'file:') return decodeURIComponent(u.pathname);
      return (u.host + u.pathname).replace(/\.git$/, '').replace(/\/+$/, '');
    } catch { return ''; }
  }
  const scp = s.match(/^[^@\s]+@([^:\s]+):(.+?)(?:\.git)?$/); // git@host:owner/repo.git
  return scp ? scp[1] + '/' + scp[2] : '';
}
function readRepo(dir) { // straight from .git: no process per folder
  const g = path.join(dir, '.git');
  let st; try { st = fs.statSync(g); } catch { return null; }
  if (!st.isDirectory()) return { remote: '', branch: '' }; // a worktree or submodule (.git is a file)
  let cfg = ''; try { cfg = fs.readFileSync(path.join(g, 'config'), 'utf8'); } catch { /* none */ }
  const m = cfg.match(/\[remote "origin"\][^[]*?\burl\s*=\s*(\S+)/);
  let head = ''; try { head = fs.readFileSync(path.join(g, 'HEAD'), 'utf8').trim(); } catch { /* none */ }
  return { remote: m ? cleanRemote(m[1]) : '', branch: head.startsWith('ref: refs/heads/') ? head.slice(16) : head.slice(0, 7) };
}
// what the phone typed -> a link git may clone, or null
function cloneUrl(input, allowFile) {
  const s = String(input || '').trim();
  if (/^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/.test(s)) return 'https://github.com/' + s.replace(/\.git$/, '') + '.git';
  let u; try { u = new URL(s); } catch { return null; }
  if (u.protocol === 'https:' && !u.username && !u.password && !u.search && !u.hash && /^\/[A-Za-z0-9._~/-]+$/.test(u.pathname)) return u.href;
  if (allowFile && u.protocol === 'file:') return u.href; // tests only (TM_CLONE_ALLOW_FILE)
  return null;
}

function parseGhStatus(text) {
  const m = String(text || '').match(/Logged in to github\.com (?:account|as) ([A-Za-z0-9-]+)/);
  return { installed: true, signedIn: !!m, user: m ? m[1] : '' };
}
function ghStatus() {
  const env = { ...process.env }; delete env.GH_TOKEN; delete env.GITHUB_TOKEN;
  return new Promise((resolve) => execFile('gh', ['auth', 'status', '--hostname', 'github.com'], { env, windowsHide: true, timeout: 15000 }, (e, out, errOut) => {
    if (e && e.code === 'ENOENT') { resolve({ installed: false, signedIn: false, user: '' }); return; }
    resolve(parseGhStatus(String(out || '') + '\n' + String(errOut || '')));
  }));
}

function createFolders({ home, base = path.join(home, 'code'), allowFile = !!process.env.TM_CLONE_ALLOW_FILE }) {
  const realHome = () => { try { return fs.realpathSync(home); } catch { return path.resolve(home); } };
  function valid(p) {
    if (typeof p !== 'string' || !path.isAbsolute(p)) return false;
    try {
      const real = fs.realpathSync(p); const h = realHome();
      return fs.statSync(real).isDirectory() && (real === h || real.startsWith(h + path.sep));
    } catch { return false; }
  }
  function list(recent = []) {
    try { fs.mkdirSync(base, { recursive: true }); } catch { /* read-only home */ }
    let names = []; try { names = fs.readdirSync(base, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.')).map((d) => d.name); } catch { /* none */ }
    names.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
    const items = names.map((name) => { const p = path.join(base, name); return { name, path: p, repo: readRepo(p) }; });
    const rec = [];
    for (const p of recent) if (rec.length < 8 && typeof p === 'string' && !rec.includes(p) && valid(p)) rec.push(p);
    return { base, items, recent: rec };
  }
  function create(name) {
    const n = String(name == null ? '' : name).trim();
    if (!NAME.test(n) || n === '..') return { error: 'A folder name is letters, digits, dots, dashes and underscores, up to 80, not starting with a dot.' };
    const p = path.join(base, n);
    if (fs.existsSync(p)) return { error: `There is already a folder called ${n}.` };
    fs.mkdirSync(p, { recursive: true });
    return p;
  }
  function clone(input, onLine = () => {}) {
    const url = cloneUrl(input, allowFile);
    if (!url) return Promise.resolve({ error: 'Clone takes an https link, or owner/repo for GitHub.' });
    const name = decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).pop() || '').replace(/\.git$/, '');
    if (!NAME.test(name)) return Promise.resolve({ error: 'That link does not end in a repo name.' });
    const target = path.join(base, name);
    if (fs.existsSync(target)) return Promise.resolve({ error: `There is already a folder called ${name}.` });
    fs.mkdirSync(base, { recursive: true });
    return new Promise((resolve) => {
      const env = { ...process.env, GIT_TERMINAL_PROMPT: '0' };
      const p = spawn('git', ['clone', '--progress', '--', url, target], { env, windowsHide: true, ...GROUP, stdio: ['ignore', 'pipe', 'pipe'] });
      let last = ''; let shown = 0;
      const take = (d) => {
        for (const line of String(d).split(/[\r\n]+/).map((l) => l.trim()).filter(Boolean)) {
          last = line;
          if (Date.now() - shown > 200) { shown = Date.now(); onLine(line); }
        }
      };
      p.stdout.on('data', take); p.stderr.on('data', take);
      const timer = setTimeout(() => { killTree(p.pid); }, CLONE_MS);
      p.on('error', (e) => { clearTimeout(timer); resolve({ error: e.code === 'ENOENT' ? 'git is not installed on the server.' : e.message }); });
      p.on('exit', (code) => {
        clearTimeout(timer);
        if (last) onLine(last);
        resolve(code === 0 && fs.existsSync(target) ? target : { error: last || `git clone stopped (exit ${code}).` });
      });
    });
  }
  return { list, create, clone, valid, base };
}

module.exports = { createFolders, ghStatus, parseGhStatus, cleanRemote, cloneUrl };
