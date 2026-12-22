// Antigravity (Google's Gemini agent) through its own agentapi.
// It talks to Antigravity's local service (its language server). When Antigravity is not running, that service is
// started on its own, hidden, with the Google login Antigravity saved in Windows, so no Antigravity window opens
// (Dec 2, 2026). Only an Antigravity without the bundled service, or with no saved login, is opened as an app.
// Chats are Antigravity's own: ~/.gemini/antigravity/conversations/<id>.db. They show up in Antigravity too.
const { spawn, execFile, execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const https = require('https');
const { watchTree } = require('./treewatch'); // did Antigravity write anything? (Dec 22, 2026)

const HOME = os.homedir();
const CONV_DIR = path.join(HOME, '.gemini', 'antigravity', 'conversations');
const APP_EXE = path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Antigravity', 'Antigravity.exe');
const LS_EXE = path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Antigravity', 'resources', 'bin', 'language_server.exe');
const READER = path.join(__dirname, 'agy-read.cjs');

const installed = () => process.platform === 'win32' && (fs.existsSync(CONV_DIR) || fs.existsSync(APP_EXE)); // the Antigravity app is Windows-only here

// ---------- reading (system Node has the SQLite reader; Electron's Node does not) ----------
function nodeExe() { return process.env.TM_NODE || 'node'; }
function reader(args) {
  return new Promise((resolve) => {
    execFile(nodeExe(), [READER, ...args], { windowsHide: true, maxBuffer: 256 * 1024 * 1024 }, (err, out) => {
      if (err && !out) return resolve({ error: `Could not read Antigravity chats (needs Node.js on this PC): ${err.message}` });
      try { resolve(JSON.parse(out)); } catch { resolve({ error: 'Could not read Antigravity chats.' }); }
    });
  });
}
let cache = new Map(); // file -> {size, mtime, info}
// Asked every 3 s: about 100 small looks at files each time. Now only when Antigravity wrote something since (the system says so,
// src/treewatch.js), and every 2 minutes in case that was missed; else the list of the last time, the very same one (Dec 22, 2026).
let kept = null; // { at, list, tree, changed }
const OURS = /^(conversations|annotations|conversation_summaries\.db)(?!.*-shm$)/; // what the list is made of (-shm: touched by mere reading)
async function list() {
  if (kept && kept.list && !kept.changed && kept.tree && kept.tree.live() && Date.now() - kept.at < 2 * 60 * 1000) return kept.list;
  if (kept && kept.tree) kept.tree.close(); const k = { at: Date.now(), list: null, tree: null, changed: false }; kept = k;
  k.tree = watchTree(AGY_DIR, (name) => { if (name == null || OURS.test(name.replace(/\\/g, '/'))) k.changed = true; }); // before the reading: what comes meanwhile counts as new
  k.list = await listNow(); return k.list;
}
function unfollow() { if (kept && kept.tree) kept.tree.close(); kept = null; }
async function listNow() {
  if (!fs.existsSync(CONV_DIR)) return [];
  const files = fs.readdirSync(CONV_DIR).filter((f) => f.endsWith('.db')).map((f) => path.join(CONV_DIR, f));
  const stat = (f) => { try { const s = fs.statSync(f); let m = s.mtimeMs; try { m = Math.max(m, fs.statSync(f + '-wal').mtimeMs); } catch { /* no wal */ } return { size: s.size, mtime: m }; } catch { return null; } };
  const todo = []; const out = [];
  const sumsFirst = await summaries(); // Antigravity's own names: no need to open a chat file just to name it
  for (const f of files) {
    const st = stat(f); if (!st) continue;
    const id = path.basename(f, '.db'); const sm = sumsFirst[id];
    if (sm && (sm.parent || sm.depth > 0)) continue;
    if (annotationTitle(id) || (sm && (sm.title || sm.preview))) { out.push({ key: `antigravity:${id}`, engine: 'antigravity', id, file: f, cwd: 'Antigravity', firstText: '', updated: st.mtime, size: st.size }); continue; }
    const c = cache.get(f);
    if (c && c.size === st.size && c.mtime === st.mtime) { if (c.info) out.push(c.info); continue; }
    todo.push([f, st]);
  }
  if (todo.length) {
    const res = await reader(['titles', ...todo.map(([f]) => f)]);
    const byFile = new Map((Array.isArray(res) ? res : []).map((r) => [r.file, r]));
    for (const [f, st] of todo) {
      const r = byFile.get(f);
      const id = path.basename(f, '.db');
      // 'Task id "..."' chats are helper tasks Antigravity starts for itself, not your chats.
      const info = r && !r.error && !/^Task id "/.test(r.title || '') ? { key: `antigravity:${id}`, engine: 'antigravity', id, file: f, cwd: 'Antigravity', firstText: r.title || '', updated: st.mtime, size: st.size } : null;
      cache.set(f, { ...st, info });
      if (info) out.push(info);
    }
  }
  // Overlay Antigravity's own list: its names (and your renames there), running state, folder; hide sub-chats.
  const sums = await summaries(); const final = [];
  for (const info of out) {
    const s = sums[info.id];
    if (s && (s.parent || s.depth > 0)) continue;
    const title = annotationTitle(info.id) || (s && (s.title || s.preview)) || info.firstText;
    if (!title) continue;
    // The time is Antigravity's own last_modified_time: its chat files get touched in batches (several
    // read Nov 23 16:48 while their last use was Nov 20), so the file's time is not when you last talked.
    final.push({ ...info, title, cwd: wsToPath(s && s.ws) || 'Antigravity', updated: (s && s.modified) || info.updated, mtime: info.updated, agyRunning: !!(s && (s.status === 'CASCADE_RUN_STATUS_RUNNING' || s.notIdle) && !s.killed), archived: annotationArchived(info.id) });
  }
  // Older chats are kept in an encrypted .pb file only Antigravity can open: list them by name anyway.
  const have = new Set(final.map((x) => x.id));
  for (const [id, s] of Object.entries(sums)) {
    if (have.has(id) || s.parent || s.depth > 0) continue;
    const pb = path.join(CONV_DIR, id + '.pb'); let st; try { st = fs.statSync(pb); } catch { continue; }
    const title = annotationTitle(id) || s.title || s.preview; if (!title) continue;
    final.push({ key: `antigravity:${id}`, engine: 'antigravity', id, file: pb, legacyPb: true, cwd: wsToPath(s.ws) || 'Antigravity', title, updated: s.modified || st.mtimeMs, size: st.size, agyRunning: false, archived: annotationArchived(id) });
  }
  return final;
}
const AGY_DIR = path.join(HOME, '.gemini', 'antigravity');
const SUM_DB = path.join(AGY_DIR, 'conversation_summaries.db');
const ANN_DIR = path.join(AGY_DIR, 'annotations');
let sumCache = { mtime: -1, map: {} };
async function summaries() {
  let mt = 0; try { mt = fs.statSync(SUM_DB).mtimeMs; try { mt = Math.max(mt, fs.statSync(SUM_DB + '-wal').mtimeMs); } catch { /* no wal */ } } catch { return {}; }
  if (mt === sumCache.mtime) return sumCache.map;
  const r = await reader(['summaries', SUM_DB]);
  if (r && !r.error) sumCache = { mtime: mt, map: r };
  return sumCache.map;
}
function wsToPath(ws) {
  try { const u = JSON.parse(ws || '[]')[0]; if (!u) return ''; return decodeURIComponent(u.replace(/^file:\/\/\//, '')).replace(/\//g, '\\').replace(/^([a-z]):/, (m, d) => d.toUpperCase() + ':'); } catch { return ''; }
}
// A name you give a chat in Antigravity is kept in annotations/<id>.pbtxt as title:"..."
function annotationTitle(id) {
  try { const t = fs.readFileSync(path.join(ANN_DIR, id + '.pbtxt'), 'utf8'); const m = t.match(/title:"((?:[^"\\]|\\.)*)"/); return m ? m[1].replace(/\\(["\\])/g, '$1') : ''; } catch { return ''; }
}
function rename(id, title) {
  const f = path.join(ANN_DIR, id + '.pbtxt');
  let rest = ''; try { rest = fs.readFileSync(f, 'utf8').replace(/title:"(?:[^"\\]|\\.)*"\s*/, '').trim(); } catch { /* new */ }
  const esc = String(title).replace(/[\\"]/g, (c) => '\\' + c).replace(/[\r\n]+/g, ' ');
  fs.mkdirSync(ANN_DIR, { recursive: true });
  fs.writeFileSync(f, ('title:"' + esc + '"' + (rest ? ' ' + rest : '')).trim());
  sumCache.mtime = -1;
  return true;
}
// Archived in Antigravity: its annotation file says archived:true, with archival_status_timestamp (Dec 2, 2026).
// The fields other than the name are read and changed outside the quoted name, so a name can never be mistaken.
function splitTitle(t) { const m = String(t || '').match(/title:"(?:[^"\\]|\\.)*"/); return m ? { title: m[0], rest: t.replace(m[0], ' ') } : { title: '', rest: String(t || '') }; }
function annotationArchived(id) {
  try { return /(^|\s)archived:true\b/.test(splitTitle(fs.readFileSync(path.join(ANN_DIR, id + '.pbtxt'), 'utf8')).rest); } catch { return false; }
}
function setArchived(id, on, now = Date.now()) {
  const f = path.join(ANN_DIR, id + '.pbtxt');
  let text = ''; try { text = fs.readFileSync(f, 'utf8'); } catch { /* new */ }
  const { title, rest } = splitTitle(text);
  const others = rest.replace(/(^|\s)archived:(true|false)\b/g, ' ').replace(/(^|\s)archival_status_timestamp:\{[^}]*\}/g, ' ').replace(/\s+/g, ' ').trim();
  const stamp = `archival_status_timestamp:{seconds:${Math.floor(now / 1000)} nanos:${(now % 1000) * 1e6}}`;
  fs.mkdirSync(ANN_DIR, { recursive: true });
  fs.writeFileSync(f, [title, on ? 'archived:true' : '', stamp, others].filter(Boolean).join(' '));
  sumCache.mtime = -1;
  return true;
}
async function items(file) {
  if (file.endsWith('.pb')) return { items: [{ role: 'note', text: 'This is an older Antigravity chat. Antigravity stores it in a format only Antigravity can open, so read and continue it in Antigravity.' }], legacy: true };
  const r = await reader(['items', file]); if (r.error) return { items: [], error: r.error };
  if (r.model) r.items = nameLastReply(r.items, r.model);
  return r;
}

// ---------- the Antigravity service ----------
let svc = null; // { pid, address, csrf }
function ps(script) {
  return new Promise((resolve) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (e, out) => resolve(String(out || ''))));
}
function healthz(port) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/healthz', timeout: 1500 }, (res) => { res.resume(); resolve(res.statusCode === 200); });
    req.on('error', () => resolve(false)); req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}
// The service's one-time local key (and, from Antigravity 2.35, its ports). Older Antigravity put the key on
// the language server's start-up line (--csrf_token). 2.35 (Nov 2026) passes it only to its own helpers and
// writes it, with the ports, to ~/.gemini/antigravity/daemon/hub_<port>.json for local tools; without it
// every read was refused. The file must be the running server's (its pid): files of servers that have
// stopped stay behind. The key stays in memory.
const DAEMON_DIR = path.join(HOME, '.gemini', 'antigravity', 'daemon');
function serviceKey(cmd, pid, dir = DAEMON_DIR) {
  const parts = String(cmd || '').split(/\s+/); let csrf = '';
  for (let i = 0; i < parts.length; i++) { if (parts[i] === '--csrf_token') csrf = parts[i + 1] || ''; else if (parts[i].startsWith('--csrf_token=')) csrf = parts[i].slice(13); }
  if (csrf) return { csrf, ports: [] };
  let names = []; try { names = fs.readdirSync(dir).filter((f) => /^hub_\d+\.json$/.test(f)); } catch { return { csrf: '', ports: [] }; }
  for (const f of names) {
    let j = null; try { j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { continue; }
    if (!j || j.pid !== pid || typeof j.csrfToken !== 'string' || !j.csrfToken) continue;
    return { csrf: j.csrfToken, ports: [j.httpsPort, j.httpPort].map(Number).filter((p) => p > 0) };
  }
  return { csrf: '', ports: [] };
}
// Which running service to use: the Antigravity app's own when the app is open (the chat then shows live in its
// window), else the one this app started hidden.
function pickService(cands) {
  if (!cands || !cands.length) return null;
  return cands.find((c) => /^antigravity(\.exe)?$/i.test(String(c.parent || ''))) || cands[0];
}
async function findService() {
  const out = await ps("$all = Get-CimInstance Win32_Process; $all | Where-Object { $_.Name -like 'language_server*' -and $_.CommandLine -like '*antigravity*' } | ForEach-Object { $pp = $_.ParentProcessId; $par = ($all | Where-Object { $_.ProcessId -eq $pp } | Select-Object -First 1).Name; '@@' + $_.ProcessId + '|' + $par + '|' + $_.ExecutablePath + '|' + $_.CommandLine }");
  const cands = out.split('@@').slice(1).map((chunk) => {
    const [pid, parent, exe, ...cmd] = chunk.replace(/\r?\n/g, ' ').split('|');
    return { pid: Number(pid), parent: String(parent || '').trim(), exe: String(exe || '').trim(), cmd: cmd.join('|') };
  }).filter((c) => c.pid);
  const c = pickService(cands); if (!c) return null;
  const { pid } = c;
  if (svc && svc.pid === pid && await healthz(svc.port)) return svc;
  const { csrf, ports: known } = serviceKey(c.cmd, pid);
  const ports = known.length ? known : await listenPorts(pid);
  for (const port of ports) if (await healthz(port)) { svc = { pid, exe: c.exe, port, ports, address: `localhost:${port}`, csrf }; return svc; }
  return null;
}
async function listenPorts(pid) {
  return (await ps(`(Get-NetTCPConnection -OwningProcess ${pid} -State Listen -ErrorAction SilentlyContinue).LocalPort | Sort-Object -Unique`)).split(/\s+/).map(Number).filter(Boolean);
}

// ---------- the account's model quotas ----------
// Antigravity shows a 5-hour quota per model. Its language server reports them through GetUserStatus,
// the same read-only call Antigravity's own window makes: per model, a remaining fraction and a reset time.
// The call stays on this PC (127.0.0.1, the server's own self-signed certificate) and carries the one-time
// local token from the server's start-up line, kept in memory like for agentapi. Only the quotas and the
// plan name are kept; the reply's name, email and picture are not. Once the port is known no process is
// started, so it is cheap enough to run every 30 s (Nov 24, 2026: Gemini usage next to the other accounts).
let statusAt = null; // { pid, port, proto, csrf } of the server that answered last
function lsCall(at, method) { // one read-only call to the language server; the parsed reply, or null
  return new Promise((resolve) => {
    const data = JSON.stringify({ metadata: { ideName: 'antigravity', extensionName: 'antigravity', locale: 'en' } });
    const req = (at.proto === 'https' ? https : http).request({ host: '127.0.0.1', port: at.port, path: '/exa.language_server_pb.LanguageServerService/' + method, method: 'POST', rejectUnauthorized: false, timeout: 5000,
      headers: { 'Content-Type': 'application/json', 'Connect-Protocol-Version': '1', 'X-Codeium-Csrf-Token': at.csrf, 'Content-Length': Buffer.byteLength(data) } }, (res) => {
      let b = ''; res.setEncoding('utf8');
      res.on('data', (d) => { b += d; if (b.length > 8e6) req.destroy(); });
      res.on('end', () => { if (res.statusCode !== 200) return resolve(null); try { resolve(JSON.parse(b)); } catch { resolve(null); } });
    });
    req.on('error', () => resolve(null)); req.on('timeout', () => { req.destroy(); resolve(null); });
    req.end(data);
  });
}
async function endpoint(fresh = false) { // where the language server answers (found once, then reused)
  if (statusAt && !fresh) return statusAt;
  statusAt = null;
  const s = await findService(); if (!s) return null;
  for (const port of s.ports || await listenPorts(s.pid)) for (const proto of ['https', 'http']) {
    const at = { pid: s.pid, port, proto, csrf: s.csrf }; const j = await lsCall(at, 'GetUserStatus');
    if (j && j.userStatus) { statusAt = at; return at; }
  }
  return null;
}
async function call(method) { // retries once on a freshly found server (Antigravity restarts change port and token)
  let at = await endpoint(); if (!at) return null;
  let j = await lsCall(at, method); if (j) return j;
  at = await endpoint(true); return at ? lsCall(at, method) : null;
}
// Antigravity's own quota view (Nov 24, 2026: it has weekly limits too). Models share limits in
// groups ("Gemini models", "Claude and GPT models"), and each group has a 5-hour and a weekly limit. The
// per-model numbers in GetUserStatus lag behind it (they read 100% while the group had 8% used).
async function quota() {
  const sum = await call('RetrieveUserQuotaSummary');
  const groups = sum && sum.response && sum.response.groups;
  if (Array.isArray(groups) && groups.length) {
    const windows = [];
    for (const g of groups) {
      const group = String(g.displayName || 'Models').replace(/\bModels\b/, 'models');
      const order = (b) => (b.window === '5h' ? 0 : b.window === 'weekly' ? 1 : 2);
      for (const b of (g.buckets || []).slice().sort((a, c) => order(a) - order(c))) {
        if (b.remainingFraction == null) continue;
        windows.push({ group, label: b.window === '5h' ? '5-hour' : b.window === 'weekly' ? 'Weekly' : String(b.displayName || b.window || 'Limit'), used: Math.max(0, Math.min(100, Math.round((1 - Number(b.remainingFraction)) * 100))), resetsAt: Date.parse(b.resetTime || '') || null, status: '' });
      }
    }
    if (windows.length) return { at: Date.now(), windows, status: '', extra: 'Antigravity: the models in a group share a 5-hour and a weekly limit', source: 'antigravity' };
  }
  // Older Antigravity without the summary: one quota per model from GetUserStatus.
  const st = await call('GetUserStatus'); const u = st && st.userStatus;
  if (!u) return { error: 'Antigravity is not running, so its quotas cannot be read' };
  const fam = new Map(); // one quota per model: its effort variants (Low, Medium, High...) share it
  for (const c of (u.cascadeModelConfigData && u.cascadeModelConfigData.clientModelConfigs) || []) {
    const q = c.quotaInfo; if (!q || q.remainingFraction == null) continue;
    const name = String(c.label || '').replace(/\s*\((?:minimal|low|medium|high|xhigh|max|thinking)\)\s*$/i, '').trim(); if (!name) continue;
    const at = Date.parse(q.resetTime || '') || null; const f = fam.get(name);
    if (!f) fam.set(name, { rem: Number(q.remainingFraction), at });
    else { f.rem = Math.min(f.rem, Number(q.remainingFraction)); if (at && (!f.at || at < f.at)) f.at = at; }
  }
  if (!fam.size) return { error: 'Antigravity reported no model quotas' };
  let windows = [...fam].map(([name, f]) => ({ label: name, short: name.replace(/^(Gemini|Claude)\s+/i, ''), used: Math.max(0, Math.min(100, Math.round((1 - f.rem) * 100))), resetsAt: f.at, status: '' }));
  windows.sort((a, b) => b.used - a.used || a.label.localeCompare(b.label)); // the most used first
  const same = windows.every((w) => w.used === windows[0].used && Math.abs((w.resetsAt || 0) - (windows[0].resetsAt || 0)) < 60000);
  if (same) windows = [{ label: `All ${windows.length} models`, short: 'All models', used: windows[0].used, resetsAt: windows[0].resetsAt, status: '' }];
  else windows = windows.slice(0, 4);
  const plan = u.planStatus && u.planStatus.planInfo && u.planStatus.planInfo.planName;
  return { at: Date.now(), windows, status: '', extra: plan ? `Antigravity ${plan} plan, quotas per model` : '', source: 'antigravity' };
}
// ---------- the service started here, hidden ----------
// Antigravity's own start-up flags for its local service (2.35, lsDefaults.baseLsArgs), in desktop mode. Not
// --headless: a headless service keeps its login in a file of its own and asks for a new Google sign-in, while
// desktop mode uses the login Antigravity saved in Windows. The key goes in the environment, as Antigravity
// passes it, so it never shows on a command line.
function serviceCommand({ version, csrf }) {
  return {
    file: LS_EXE,
    args: ['--standalone', '--override_ide_name', 'antigravity', '--subclient_type', 'hub', ...(version ? ['--override_ide_version', version] : []),
      '--override_user_agent_name', 'antigravity', '--https_server_port', '0', '--app_data_dir', 'antigravity',
      '--api_server_url', 'https://generativelanguage.googleapis.com', '--cloud_code_endpoint', 'https://daily-cloudcode-pa.googleapis.com'],
    env: { ANTIGRAVITY_SERVER_CSRF_TOKEN: csrf, AGY_REQUIRE_AUTHENTICATED_UI_BOOTSTRAP: '1' },
  };
}
async function appVersion() { // "2.35.0.0" -> "2.35.0", what Antigravity passes (its app version)
  const v = (await ps(`(Get-Item -LiteralPath '${APP_EXE.replace(/'/g, "''")}' -ErrorAction SilentlyContinue).VersionInfo.ProductVersion`)).trim();
  return /^\d+\.\d+\.\d+/.test(v) ? v.split('.').slice(0, 3).join('.') : '';
}
async function signedIn(s) { // the service has a Google login: GetUserStatus names the user (nothing of it is kept)
  for (const port of s.ports) for (const proto of ['https', 'http']) {
    const j = await lsCall({ port, proto, csrf: s.csrf }, 'GetUserStatus');
    if (j && j.userStatus) return !!(j.userStatus.email || j.userStatus.name);
  }
  return false;
}
// The service this app started ({ pid, at }), kept across its restarts so the next run can stop it when idle.
const OWN_FILE = path.join(os.tmpdir(), 'tasmeer-multi-antigravity-service.json');
function readOwn() { try { const j = JSON.parse(fs.readFileSync(OWN_FILE, 'utf8')); return Number(j.pid) ? { pid: Number(j.pid), at: Number(j.at) || 0 } : null; } catch { return null; } }
function saveOwn(pid) { try { fs.writeFileSync(OWN_FILE, JSON.stringify({ pid, at: Date.now() })); } catch { /* temp folder not writable */ } }
function clearOwn() { try { fs.unlinkSync(OWN_FILE); } catch { /* none */ } }
const deps = () => ({
  find: findService, exists: fs.existsSync, version: appVersion, spawn, ownKey: (pid) => serviceKey('', pid), healthz, signedIn,
  kill: (pid) => { try { process.kill(pid); } catch { /* gone */ } }, saveOwn, clearOwn,
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  openApp: () => spawn('explorer.exe', [APP_EXE], { detached: true, stdio: 'ignore' }).unref(),
});
// Starts the service hidden. Resolves with it, with { signIn: true } when no Google login is saved, or null.
async function startOwn(d) {
  const csrf = crypto.randomUUID();
  const c = serviceCommand({ version: await d.version(), csrf });
  let child = null;
  try { child = d.spawn(c.file, c.args, { detached: true, stdio: 'ignore', windowsHide: true, cwd: os.homedir(), env: { ...process.env, ...c.env } }); } catch { return null; }
  if (!child || !child.pid) return null;
  if (child.unref) child.unref();
  d.saveOwn(child.pid);
  for (let i = 0; i < 60; i++) { // its discovery file names the key and ports; it is up in about half a second
    const k = d.ownKey(child.pid);
    for (const port of k.ports) {
      if (!(await d.healthz(port))) continue;
      const s = { pid: child.pid, exe: c.file, port, ports: k.ports, address: `localhost:${port}`, csrf: k.csrf || csrf };
      if (await d.signedIn(s)) return s;
      d.kill(child.pid); d.clearOwn(); return { signIn: true };
    }
    await d.sleep(500);
  }
  d.kill(child.pid); d.clearOwn(); return null;
}
// noApp: never open the Antigravity window (reading the model list in the background); null when it cannot.
async function ensureService(onWait, d = deps(), { noApp = false } = {}) {
  let s = await d.find(); if (s) return s;
  let why = 'Opening Antigravity (it has to be running for Gemini)...';
  if (d.exists(LS_EXE)) {
    onWait && onWait('Starting Antigravity in the background for Gemini...');
    const own = await startOwn(d);
    if (own && !own.signIn) { svc = own; return own; }
    if (own && own.signIn) why = 'Antigravity has no saved Google sign-in, so it is opening: sign in there, then send again.';
  }
  if (noApp) return null;
  if (!d.exists(APP_EXE)) throw new Error('Antigravity is not installed on this PC.');
  onWait && onWait(why);
  d.openApp();
  for (let i = 0; i < 30; i++) { await d.sleep(2000); s = await d.find(); if (s) return s; }
  throw new Error('Antigravity did not start. Open it, sign in, then try again.');
}
// The hidden service stops once nothing of Gemini is at work: no reply followed here and no chat running in
// Antigravity (its own list says), for IDLE_MS. The Antigravity app's own service is never touched.
const IDLE_MS = Number(process.env.TM_AGY_IDLE_MS) || 10 * 60 * 1000; // TM_AGY_IDLE_MS: shorter, for a live check
let active = 0; let idleTimer = null;
function idleStop({ ownPid, active: n, running }) { return !!ownPid && !n && !running; }
const busyNow = (sums) => Object.values(sums || {}).some((s) => (s.status === 'CASCADE_RUN_STATUS_RUNNING' || s.notIdle) && !s.killed);
// Still the language server this app started, and not a number Windows has since given to another process (even
// Antigravity's own service): same name, started within a minute of when this app started it.
const ownCheck = (pid) => `$p = Get-Process -Id ${Number(pid)} -ErrorAction SilentlyContinue; if ($p) { $p.ProcessName + '|' + ([DateTimeOffset]$p.StartTime).ToUnixTimeMilliseconds() }`;
function stillOwn(out, at) { const [name, ms] = String(out || '').trim().split('|'); return /^language_server/i.test(name || '') && Math.abs(Number(ms) - at) < 60000; }
function stopOwn(own, isOwn) {
  if (isOwn) { try { process.kill(own.pid); } catch { /* gone */ } }
  clearOwn();
  if (svc && svc.pid === own.pid) svc = null;
  if (statusAt && statusAt.pid === own.pid) statusAt = null;
}
function scheduleIdleStop(ms = IDLE_MS) {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(async () => {
    const own = readOwn(); const running = busyNow(await summaries());
    if (own && idleStop({ ownPid: own.pid, active, running })) stopOwn(own, stillOwn(await ps(ownCheck(own.pid)), own.at));
    else if (own && !active) scheduleIdleStop(ms); // a chat still runs in Antigravity: look again later
  }, ms);
  if (idleTimer.unref) idleTimer.unref();
}
function init({ dataDir: dir } = {}) { // at start-up: the saved model list, and a service an earlier run left behind
  if (dir) dataDir = dir;
  try { loadCatalog(JSON.parse(fs.readFileSync(catalogFile(), 'utf8'))); } catch { /* none saved yet */ }
  if (readOwn()) scheduleIdleStop();
}
function quit() { // at quit: stop it now if nothing of Gemini is at work (else the next start stops it when idle)
  const own = readOwn();
  if (!own || !idleStop({ ownPid: own.pid, active, running: busyNow(sumCache.map) })) return;
  let out = ''; try { out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ownCheck(own.pid)], { windowsHide: true, encoding: 'utf8', timeout: 8000 }); } catch { /* unknown: leave it */ }
  stopOwn(own, stillOwn(out, own.at));
}
function agentapi(s, args) {
  return new Promise((resolve) => {
    const env = { ...process.env, ANTIGRAVITY_LS_ADDRESS: s.address, ANTIGRAVITY_CSRF_TOKEN: s.csrf };
    // Called without a shell, so the message text is passed exactly as typed.
    execFile(s.exe, ['agentapi', ...args], { env, windowsHide: true, maxBuffer: 16 * 1024 * 1024 }, (err, out) => {
      try { resolve(JSON.parse(out)); } catch { resolve({ error: (err && err.message) || String(out).slice(0, 300) }); }
    });
  });
}

// ---------- a turn ----------
function run({ chat, prompt }, on) {
  let stopped = false; let done = false;
  active += 1; clearTimeout(idleTimer);
  const finish = (e) => {
    if (done) return; done = true;
    active = Math.max(0, active - 1); if (!active && readOwn()) scheduleIdleStop();
    on({ kind: 'done', ...e });
  };
  (async () => {
    try {
      const s = await ensureService((msg) => on({ kind: 'text', text: msg, partial: true }));
      if (stale()) fetchModels(s).catch(() => false); // the service is up: refresh the model list on the side
      if (stopped) return;
      let id = chat.sessionId;
      let before = 0;
      if (id) {
        const f = path.join(CONV_DIR, id + '.db');
        before = fs.existsSync(f) ? (await items(f)).items.length : 0;
        const r = await agentapi(s, ['send-message', id, prompt]);
        if (r.error) return finish({ error: r.error });
      } else {
        const args = ['new-conversation'];
        if (chat.model) args.push(`--model=${chat.model}`);
        args.push(`--title=${prompt.replace(/\s+/g, ' ').slice(0, 60)}`, prompt);
        const r = await agentapi(s, args);
        if (r.error || !r.response?.newConversation?.conversationId) return finish({ error: r.error || 'Antigravity did not start a conversation.' });
        id = r.response.newConversation.conversationId;
        on({ kind: 'session', id });
      }
      // Antigravity answers in the background; follow its conversation file until the reply settles.
      const file = path.join(CONV_DIR, id + '.db');
      let lastSteps = -1; let still = 0; let shown = 0; const started = Date.now();
      while (!stopped && Date.now() - started < 30 * 60 * 1000) {
        await new Promise((r) => setTimeout(r, 1500));
        if (!fs.existsSync(file)) continue;
        const r = await items(file);
        const fresh = r.items.slice(before);
        for (const it of fresh.slice(shown)) {
          if (it.role === 'tool') on({ kind: 'tool', name: it.name, detail: it.detail });
          else if (it.role === 'assistant') on({ kind: 'text', text: it.text });
        }
        shown = fresh.length;
        const answered = fresh.some((i) => i.role === 'assistant');
        if (r.steps === lastSteps) still += 1; else still = 0;
        lastSteps = r.steps;
        if (answered && r.lastType === 15 && (r.lastStatus === 3 || r.lastStatus === 5) && still >= 2) return finish({});
      }
      finish({ error: stopped ? 'Stopped.' : 'Antigravity is still working on this. Open the chat in Antigravity to see the rest.' });
    } catch (e) { finish({ error: e.message || String(e) }); }
  })();
  return { stop() { stopped = true; finish({ error: 'Stopped. (Antigravity may keep working in the background; check it in Antigravity.)' }); } };
}

// ---------- the models: Antigravity's own list ----------
// GetUserStatus names every model Antigravity offers this login: its name as Antigravity shows it, the exact id
// agentapi takes (--model=<id>; an id it does not offer silently runs on the flash tier), a description, and the
// code its chat files record for each reply. Kept on disk, so the picker is right while Antigravity is closed.
// (Dec 2, 2026: the picker used to offer made-up tiers and raw ids picked out of old chat files.)
let dataDir = '';
let catalog = { at: 0, list: [], def: null, codes: {} };
const catalogFile = () => path.join(dataDir || os.tmpdir(), 'antigravity-models.json');
function modelsFromStatus(u) {
  const cd = (u && u.cascadeModelConfigData) || {};
  const all = (cd.clientModelConfigs || []).filter((c) => c && c.modelId && c.label)
    .map((c) => ({ value: String(c.modelId), label: String(c.label), desc: String(c.tagDescription || ''), code: String((c.modelOrAlias && c.modelOrAlias.model) || '') }));
  const order = []; // Antigravity's "Recommended" order
  for (const s of (cd.clientModelSorts || []).slice(0, 1)) for (const g of s.groups || []) for (const l of g.modelLabels || []) order.push(l);
  const rank = (m) => { const i = order.indexOf(m.label); return i < 0 ? order.length + all.indexOf(m) : i; };
  const list = all.slice().sort((a, b) => rank(a) - rank(b));
  const dc = cd.defaultOverrideModelConfig && cd.defaultOverrideModelConfig.modelOrAlias && cd.defaultOverrideModelConfig.modelOrAlias.model;
  const d = list.find((m) => m.code && m.code === dc);
  const codes = {}; for (const m of list) if (m.code) codes[m.code] = m.label;
  return { at: Date.now(), list, def: d ? { value: d.value, label: d.label } : null, codes };
}
function loadCatalog(c, { save = false } = {}) {
  if (!c || !Array.isArray(c.list)) return;
  // names of models Antigravity no longer offers stay known, for the replies they wrote
  catalog = { at: c.at || 0, list: c.list, def: c.def || null, codes: { ...catalog.codes, ...(c.codes || {}) } };
  if (save) { try { fs.mkdirSync(path.dirname(catalogFile()), { recursive: true }); fs.writeFileSync(catalogFile(), JSON.stringify(catalog)); } catch { /* not writable: kept in memory */ } }
}
async function fetchModels(s) { // from a running service; true when the list was read
  for (const port of s.ports || [s.port]) for (const proto of ['https', 'http']) {
    const j = await lsCall({ port, proto, csrf: s.csrf }, 'GetUserStatus');
    if (j && j.userStatus) { const c = modelsFromStatus(j.userStatus); if (!c.list.length) return false; loadCatalog(c, { save: true }); return true; }
  }
  return false;
}
const stale = () => !catalog.list.length || Date.now() - catalog.at > 6 * 3600 * 1000;
// At start-up and every 6 hours: from Antigravity's service when it runs. With no list yet, or one older than 6 hours, the
// service is started hidden just to read it (never the Antigravity window); it stops by itself when idle. (Until Dec 22, 2026
// an old list was kept as long as Antigravity was closed: his was 20 days old, so a new Gemini model would not have shown.)
async function refreshModels({ find = findService, ensure = () => ensureService(null, deps(), { noApp: true }), read = fetchModels } = {}) { // the three are swapped in tests
  let s = await find();
  if (!s && stale()) s = await Promise.resolve(ensure()).catch(() => null);
  if (s) await read(s).catch(() => false);
  if (readOwn() && !active) scheduleIdleStop();
}
function models() { return catalog.list.map(({ value, label, desc }) => ({ value, label, desc })); }
function defaultModel() { return catalog.def; }
function nameLastReply(items, code) { // the chat file records which model wrote the latest reply
  const label = (code && catalog.codes[code]) || ''; if (!label) return items;
  for (let i = items.length - 1; i >= 0; i--) if (items[i].role === 'assistant') { items[i] = { ...items[i], model: label }; break; }
  return items;
}

module.exports = { unfollow, installed, list, items, run, rename, setArchived, annotationArchived, models, defaultModel, refreshModels, modelsFromStatus, loadCatalog, nameLastReply, quota, serviceKey, ensureService, pickService, idleStop, stillOwn, init, quit, CONV_DIR, APP_EXE, LS_EXE };
