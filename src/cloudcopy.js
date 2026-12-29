// A project's part of a chat that goes to Claude's cloud and comes back (Dec 29, 2026; src/cloudhub.js uses it). Tried with real sessions of
// Claude Code 2.1.358: an upload holds the commit and the branch of a folder and the unsaved changes of files git knows, not new files and
// not other branches; and a work account may not be allowed to push to GitHub from there. So:
//   make      the folder's exact state, new files too, as a copy of the app's own, from which the cloud session is started. The user's folder
//             is only read. The copy shares git's storage and holds just the files that changed (a second or two, also for a big project).
//             A file whose name says that it holds keys or a login (.env, token.txt) stays here: the cloud gets it as it is in the last commit, or not at all.
//             So does a new document with a key in it. A git project inside the project does not travel.
//             The copy gets a settings file of the app's own (SHUT), which never comes to the PC.
//             A project that is too big goes without its history, then without its largest pictures, videos and the like. Code and text always go.
//   packScript  what the cloud runs to pack everything that changed there since: a git patch, zipped, as text in parts of 7,000 characters
//             (the reader of a session shows that much of every row, and it changes some characters of plain text)
//   readPack  those parts back into a patch, by its checksum
//   bringIn   the patch into the folder here: the result must be the very git tree the cloud had. A file that changed here meanwhile is left
//             alone; the cloud's version and the one before are put beside, for Claude to merge.
// git runs with an argument list, never a shell, and without the user's hooks.
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { spawn } = require('child_process');
const W = require('./worktrees');
const cp = require('./checkpoints');
const changes = require('./changes');

const MAX_MB = Number(process.env.TM_CLOUD_MAX_MB) || 90; const ROOM_MB = MAX_MB * 2 / 3; // Claude Code uploads up to 100 MB; what is over that is made smaller, down to this (40 MB took 25 s from the click to the start)
const MAX_PARTS = 24; const FEW_PARTS = 8; // 168,000 characters: the session has to print them, and carries them in its memory from then on; a copy nobody asked for stays small
const IDENT = { GIT_AUTHOR_NAME: 'Tasmeer Multi', GIT_AUTHOR_EMAIL: 'tasmeer-multi@localhost', GIT_COMMITTER_NAME: 'Tasmeer Multi', GIT_COMMITTER_EMAIL: 'tasmeer-multi@localhost' };
const QUIET = { GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', GIT_LITERAL_PATHSPECS: '1' }; // no window asks for a password
const SHA = /^[0-9a-f]{40,64}$/;
const KEYS = [/\.env(\.[^.]+)*$/, /^\.(npmrc|netrc|pgpass|htpasswd|pypirc|git-credentials)$|^_netrc$|^id_(rsa|dsa|ecdsa|ed25519)$|^kubeconfig$/, /\.(pem|key|p12|pfx|ppk|jks|keystore|kdbx|ovpn|token)$/, /(^|[-_.])auth([-_.].*)?\.json$/,
  /(credential|secret|passw|token|cookie|api[-_ ]?key|private[-_ ]?key|service[-_ ]?account|storage[-_ ]?state|adminsdk).*\.(json|ya?ml|txt|ini|cfg|conf|toml|csv|properties|log)$/, /^(?=.{1,40}$)[^.]*(credential|secret|passw|token|cookie|(^|[-_ ])keys?$)[^.]*$/,
  /^(?=.{1,44}$)(.*[-_. ])?(secrets?|tokens?|credentials?|creds|passwords?|passwd|logins|(api|access|private|secret)[-_ ]?keys?|keys)([-_. ].*)?\.(mdx?|rtf|docx?|odt|pdf|xlsx?|numbers|pages)$/];
// ... and by what stands in it, for new documents and data files up to 1 MB: git has never seen them, so nobody looked at them for keys. Only what
// nothing but a key looks like. Code goes along whatever it holds: a test's made-up key would keep it here.
const LOOSE = /\.(mdx?|txt|rtf|jsonl?|ya?ml|toml|ini|cfg|conf|[ct]sv|log|xml|html?|sql|sh|ps1|bat|cmd|properties|patch|diff|http)$|^[^.]+$/i;
const KEY_IN = /(?<![A-Za-z0-9_-])sk-(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{24,}|\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{30,}|\bglpat-[\w-]{20,}|\bxox[abprs]-[A-Za-z0-9-]{20,}|\b(AKIA|ASIA)[0-9A-Z]{16}\b|\bAIza[\w-]{35}|\b[sr]k_live_[A-Za-z0-9]{20,}|\bnpm_[A-Za-z0-9]{36}\b|\bpit-[0-9a-f]{8}-[0-9a-f-]{27}\b|\beyJ[\w-]{16,}\.eyJ[\w-]{16,}\.[\w-]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(postgres(ql)?|mysql|mongodb(\+srv)?|rediss?|amqps?):\/\/[^\s:@/"']+:[^\s@/"']{8,}@/;
async function withKey(top, list) { const out = []; const q = list.filter((x) => LOOSE.test(path.posix.basename(x.path.toString('utf8')))); await Promise.all(Array.from({ length: 8 }, async () => { for (let x; (x = q.shift());) try { const f = path.join(top, x.path.toString('utf8')); if ((await fs.promises.stat(f)).size <= 1048576 && KEY_IN.test(await fs.promises.readFile(f, 'utf8'))) out.push(x); } catch { /* gone, or a folder */ } })); return out; }
const holdsKeys = (file) => { const l = String(file).toLowerCase().split('/'); const name = l.pop(); return !/example|sample|template/.test(name) && (l.some((d) => /^\.(secrets?|credentials?|ssh|aws|gnupg|auth)$/.test(d)) || KEYS.some((re) => re.test(name))); };

// { code, out (a Buffer: names may hold any character), err }
function run(cwd, args, { env, input, ms = 60000 } = {}) {
  return new Promise((resolve) => {
    const out = []; let err = ''; let over = false; let child; const fin = (r) => { if (over) return; over = true; clearTimeout(timer); resolve({ code: -1, out: Buffer.concat(out), err: err.trim(), ...r }); };
    const timer = setTimeout(() => { try { child.kill(); } catch { /* gone */ } fin({ err: 'git took too long' }); }, ms);
    try { child = spawn('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'core.quotepath=false', ...args], { cwd, env: { ...process.env, ...QUIET, ...(env || {}) }, windowsHide: true }); } catch (e) { fin({ err: String(e && e.message || e) }); return; }
    child.stdout.on('data', (d) => out.push(d)); child.stderr.on('data', (d) => { err += d; }); child.on('error', (e) => fin({ err: String(e && e.message || e) })); child.on('close', (code) => fin({ code })); child.stdin.on('error', () => {}); child.stdin.end(input === undefined ? '' : input);
  });
}
class Stop extends Error {}
const must = async (cwd, args, o) => { const r = await run(cwd, args, o); if (r.code !== 0) throw new Stop(W.plain(r.err)); return r.out; };
const text = async (cwd, args, o) => (await must(cwd, args, o)).toString('utf8').trim();
const maybe = async (cwd, args, o) => { const r = await run(cwd, args, o); return r.code === 0 ? r.out.toString('utf8').trim() : ''; };
const said = async (work) => { try { return await work(); } catch (e) { return { error: e instanceof Stop ? e.message : String(e && e.message || e) }; } };
const tmpIndex = async (work) => { const f = path.join(os.tmpdir(), 'tm-cc-' + crypto.randomBytes(6).toString('hex')); try { return await work({ GIT_INDEX_FILE: f }); } finally { for (const x of [f, f + '.lock']) try { fs.unlinkSync(x); } catch { /* none */ } } };
const names = (buf) => { const l = []; let from = 0; for (let i; (i = buf.indexOf(0, from)) >= 0; from = i + 1) l.push(buf.subarray(from, i)); return l; };
const zero = (list) => Buffer.concat(list.flatMap((b) => [Buffer.isBuffer(b) ? b : Buffer.from(b), Buffer.from([0])]));
const withFiles = (top, tree, list) => tmpIndex(async (env) => { // that tree with these files as said: { path, mode, sha }, sha '' takes one out
  await must(top, ['read-tree', tree], { env }); await must(top, ['update-index', '-z', '--index-info'], { env, input: Buffer.concat(list.flatMap((x) => [Buffer.from(x.sha ? `${x.mode} ${x.sha}\t` : `0 ${'0'.repeat(tree.length)}\t`), x.path, Buffer.from([0])])) }); return text(top, ['write-tree'], { env });
});
function wipe(dir) { // git's own files are read-only, which Windows does not delete
  const open = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) open(p); else if (!e.isSymbolicLink()) try { fs.chmodSync(p, 0o666); } catch { /* gone */ } } };
  if (!fs.existsSync(dir)) return; try { open(dir); } catch { /* as far as it goes */ } fs.rmSync(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 150 });
}
const noPassword = (url) => String(url || '').replace(/^(\w+:\/\/)[^@/]*@/, '$1');
const repoName = (url) => (/([^/:\\]+?)(?:\.git)?\/?$/.exec(String(url || '')) || [])[1] || '';
const mb = async (cwd, args) => { const n = Number(await maybe(cwd, ['rev-list', '--disk-usage', '--objects', ...args], { ms: 30000 })); return Number.isFinite(n) ? n / 1048576 : 0; }; // (an older git cannot say: then Claude Code will)

// What the panel says about a folder: { top, name, branch, changed, many }. top is '' when it is not in a git project. many: it has so many new
// files that only those the chat worked on go along (else 0).
async function look(folder) {
  const none = { top: '', name: path.basename(String(folder || '')), branch: '', changed: 0, many: 0 }; const top = folder && fs.existsSync(folder) ? await changes.topOf(folder) : ''; if (!top) return none;
  const c = await changes.countChanges(top); const url = await maybe(top, ['config', '--get', 'remote.origin.url']); const common = await maybe(top, ['rev-parse', '--git-common-dir']); const main = common ? path.dirname(path.resolve(top, common)) : top;
  return { top, name: repoName(url) || path.basename(main), branch: await maybe(top, ['symbolic-ref', '-q', '--short', 'HEAD']), changed: (c && c.files) || 0, many: c && c.fresh > cp.LIMITS.maxNew ? c.fresh : 0 };
}

// What stays here when even the newest state of a project is too big: its largest pictures, videos and the like, no more of them than needed.
// -> { mb: what goes, left: what does not, out: [paths], tooBig }
const MEDIA = /\.(png|jpe?g|gif|webp|avif|hei[cf]|bmp|tiff?|ico|icns|psd|ai|eps|sketch|fig|xd|mp4|mov|avi|mkv|webm|m4v|wmv|mp3|wav|m4a|og[ga]|flac|aac|aiff|pdf|zip|7z|rar|t?gz|bz2|xz|zst|tar|jar|war|apk|ipa|exe|dll|so|dylib|dmg|pkg|msi|iso|img|bin|dat|wasm|whl|docx?|pptx?|xlsx?|ttf|otf|woff2?|eot|glb|gltf|fbx|blend|stl|usdz|hdr|exr|onnx|pth?|ckpt|safetensors|gguf|h5|pkl|np[yz]|parquet|sqlite3?|db|bak)$/i; const LITTLE = 64 * 1024;
async function bulk(top, trees, { maxMb, roomMb }) {
  const by = new Map(); for (const t of trees) for (const l of names(await must(top, ['ls-tree', '-r', '-z', t]))) { const i = l.indexOf(9); const [, type, sha] = l.subarray(0, i).toString().split(' '); if (type !== 'blob') continue; const x = by.get(sha) || { bytes: 0, media: true, paths: [] }; const p = l.subarray(i + 1); x.paths.push(p); x.media = x.media && MEDIA.test(p.toString('utf8')); by.set(sha, x); }
  let all = 0; for (const l of (await text(top, ['cat-file', '--batch-check=%(objectname) %(objectsize:disk)'], { input: [...by.keys()].join('\n') + '\n' })).split('\n')) { const [sha, n] = l.split(' '); const x = by.get(sha); if (x) { x.bytes = Number(n) || 0; all += x.bytes; } }
  let left = 0; const out = new Map(); for (const x of [...by.values()].filter((v) => v.media && v.bytes > LITTLE).sort((a, b) => b.bytes - a.bytes)) { if (all - left <= roomMb * 1048576) break; left += x.bytes; for (const p of x.paths) out.set(p.toString('latin1'), p); }
  return { mb: (all - left) / 1048576, left: left / 1048576, out: [...out.values()], tooBig: all - left > maxMb * 1048576 };
}
// Tools of Claude Code's cloud that ask for an OK only the page on claude.ai can show: a session that calls one stands still for good (2.1.358;
// Dec 29, 2026: ten hours, and the chat said "Thinking"). Allowing them does not help, denying them takes them away.
const SHUT = ['mcp__claude-code-remote']; const LOCAL = '.claude/settings.local.json'; const thing = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
const settings = (had) => { let j = {}; try { j = thing(JSON.parse(had)); } catch { /* none, or not readable */ } const p = thing(j.permissions); return JSON.stringify({ ...j, permissions: { ...p, deny: [...new Set([...(Array.isArray(p.deny) ? p.deny : []), ...SHUT])] } }, null, 2) + '\n'; };
async function withSettings(top, tree) { const sha = await text(top, ['hash-object', '-w', '--stdin'], { input: settings(await maybe(top, ['cat-file', 'blob', `${tree}:${LOCAL}`])) }); return withFiles(top, tree, [{ path: Buffer.from(LOCAL), mode: '100644', sha }]); }
const placesOf = (paths) => { const by = new Map(); for (const p of paths) { const d = path.posix.dirname(p.toString('utf8')).split('/').slice(0, 2).join('/'); by.set(d, (by.get(d) || 0) + 1); } const l = [...by].sort((a, b) => b[1] - a[1]); return [...l.slice(0, 6).map(([d, n]) => `${d === '.' ? 'the top folder' : d} (${n})`), ...(l.length > 6 ? [`${l.length - 6} other folders`] : [])]; };
// For the panel: how much of a project goes along, by its last commit. big, bigMb: the files that stay here because of the size.
const measure = async (top, { maxMb = MAX_MB, roomMb = Math.min(ROOM_MB, maxMb) } = {}) => { const all = await mb(top, ['--max-count=1', 'HEAD']); if (all <= maxMb) return { mb: Math.ceil(all), big: 0, bigMb: 0, tooBig: false }; const b = await bulk(top, ['HEAD'], { maxMb, roomMb }); return { mb: Math.ceil(b.mb), big: b.out.length, bigMb: Math.max(1, Math.round(b.left)), tooBig: b.tooBig }; };
const short = (s) => crypto.createHash('sha256').update(process.platform === 'win32' ? String(s).toLowerCase() : String(s)).digest('hex').slice(0, 10);
const folderFor = (top) => path.basename(top).replace(/[^\w.-]+/g, '-').slice(0, 40) + '-' + short(top); const refFor = (key) => 'refs/tasmeer/cloud/' + short(key); // the same folder every time: Claude Code asks about each folder once

// More new files than git is asked to take (checkpoints.js LIMITS.maxNew: most often a folder with the work of months that git was never told
// about): those the chat worked on go along (touched), and what lies beside them in a folder that is not huge.
const NEAR = 200; const MOST_NEW = 1000; const low = (s) => (process.platform === 'win32' ? s.toLowerCase() : s); const dirOf = (f) => (f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : '');
const nearby = (touched) => (fresh) => { const by = new Map(); for (const f of fresh) { const d = low(dirOf(f)); by.set(d, (by.get(d) || 0) + 1); } const near = new Set([...touched, ...[...touched].map(dirOf)].filter((d) => d && by.get(d) <= NEAR)); const mine = fresh.filter((f) => touched.has(low(f))); return [...mine, ...fresh.filter((f) => !touched.has(low(f)) && near.has(low(dirOf(f))))].slice(0, MOST_NEW); };
// The new files that went along with a chat, picked again for the way back; more: what else has to be looked at.
const wentWith = async (top, start, more = []) => { const r = await run(top, ['diff-tree', '-r', '-z', '--name-only', '--no-renames', '--diff-filter=A', start.head, start.tree]); const set = new Set([...(r.code === 0 ? names(r.out).map((b) => b.toString('utf8')) : []), ...more]); return (fresh) => fresh.filter((f) => set.has(f)); };

// -> { dir, top, branch, head, tree, changed, left, many, went, keys, big, history, upload } or { error, tooBig }. head: the commit the copy stands on. tree: the whole
// state as git sees it, kept under `ref` for the way back. left: new files that stay (too large, or too many: then many is how many there are, and
// went how many of them go along). upload: always, since the settings file is only here. keys: the names of those that stay here because
// they say, or show, that they hold keys. nested: folders that are git projects of their own. big: { n, mb, where }, what stays here because of the size (null: nothing).
const make = (from, dir, { light = process.platform === 'win32', maxMb = MAX_MB, roomMb = Math.min(ROOM_MB, maxMb), ref = '', touched = null } = {}) => said(async () => {
  const r = await cp.repoOf(from); if (r.error) return { error: 'This folder is not a git project, so its files cannot go along.' }; const top = r.top;
  const s = await cp.snapshotTree(top, { ms: 60000, some: touched && ((fresh) => nearby(touched())(fresh)) }); if (s.error) return { error: s.error };
  const mine = [...(await raw(top, s.tree, s.head || await text(top, ['mktree']))).values()].filter((x) => !x.fresh); const nested = mine.filter((x) => x.from === '160000'); const files = mine.filter((x) => x.from !== '160000'); const named = files.filter((x) => holdsKeys(x.path.toString('utf8')));
  const own = [...named, ...await withKey(top, files.filter((x) => !x.sha && !named.includes(x)))].sort((a, b) => Buffer.compare(a.path, b.path)); if (own.length + nested.length) s.tree = await withFiles(top, s.tree, [...own, ...nested]);
  let head = s.head; let history = !!head; const commit = (tree, ...more) => text(top, ['commit-tree', tree, ...more], { env: IDENT });
  if (!head) head = await commit(s.tree, '-m', 'As it was on the PC'); const above = () => commit(s.tree, '-p', head, '-m', 'As it was on the PC'); let state = await above(); let big = null;
  const extra = await mb(top, [state, '--not', head]); let size = await mb(top, [head]) + extra;
  if (size > maxMb) { // its whole history is too long for the upload: the newest state goes alone
    history = false; size = await mb(top, ['--max-count=1', head]) + extra; let base = await text(top, ['rev-parse', head + '^{tree}']);
    if (size > maxMb) { // ... and without its largest pictures and videos, in both trees: nothing there looks deleted
      const b = await bulk(top, [base, s.tree], { maxMb, roomMb }); if (b.tooBig) return { tooBig: Math.ceil(b.mb), error: `This project is too big to go along, also without its pictures and videos: ${Math.ceil(b.mb)} MB, and Claude's cloud takes ${MAX_MB}.` };
      const none = b.out.map((p) => ({ path: p, sha: '' })); base = await withFiles(top, base, none); s.tree = await withFiles(top, s.tree, none); size = b.mb; big = { n: b.out.length, mb: Math.max(1, Math.round(b.left)), where: placesOf(b.out) };
    }
    head = await commit(base, '-m', (await maybe(top, ['log', '-1', '--format=%s', head])) || 'As it was on the PC');
  }
  s.tree = await withSettings(top, s.tree); state = await above(); if (ref) await must(top, ['update-ref', ref, state]);
  const branch = (await maybe(top, ['symbolic-ref', '-q', '--short', 'HEAD'])) || 'from-pc-' + head.slice(0, 7); const url = noPassword(await maybe(top, ['config', '--get', 'remote.origin.url']));
  wipe(dir); fs.mkdirSync(dir, { recursive: true }); await must(dir, ['init', '-q', '--template=']);
  for (const k of ['core.autocrlf', 'core.eol', 'core.safecrlf', 'core.longpaths']) { const v = await maybe(top, ['config', '--get', k]); if (v) await must(dir, ['config', k, v]); }
  if (light) { const objects = path.resolve(top, await text(top, ['rev-parse', '--git-path', 'objects'])); fs.mkdirSync(path.join(dir, '.git', 'objects', 'info'), { recursive: true }); fs.writeFileSync(path.join(dir, '.git', 'objects', 'info', 'alternates'), objects.replace(/\\/g, '/') + '\n'); } // Claude Code refuses shared storage on Linux and macOS: there the copy gets its own
  else { await must(dir, ['symbolic-ref', 'HEAD', 'refs/heads/tm-none']); await must(top, ['push', '-q', '--no-verify', dir, `${head}:refs/tm/head`, `${state}:refs/tm/state`], { ms: 180000 }); }
  await must(dir, ['update-ref', 'refs/heads/' + branch, head]); await must(dir, ['symbolic-ref', 'HEAD', 'refs/heads/' + branch]); await must(dir, ['read-tree', s.tree]); if (!light) for (const x of ['refs/tm/head', 'refs/tm/state']) await run(dir, ['update-ref', '-d', x]);
  const diff = names(await must(dir, ['diff-tree', '-r', '-z', '--name-status', '--no-renames', head, s.tree])); const put = []; for (let i = 0; i + 1 < diff.length; i += 2) if (diff[i].toString() !== 'D') put.push(diff[i + 1]);
  if (light) { await must(dir, ['update-index', '-z', '--skip-worktree', '--stdin'], { input: await must(dir, ['ls-files', '-z']) }); if (put.length) { await must(dir, ['update-index', '-z', '--no-skip-worktree', '--stdin'], { input: zero(put) }); await must(dir, ['checkout-index', '-f', '-u', '-z', '--stdin'], { input: zero(put) }); } }
  else await must(dir, ['checkout-index', '-f', '-u', '-a'], { ms: 180000 });
  if (url) await must(dir, ['remote', 'add', 'origin', url]);
  const changed = (diff.length >> 1) - (diff.some((x, i) => i % 2 && x.toString() === LOCAL) ? 1 : 0);
  return { dir, top, branch, head, tree: s.tree, changed, left: s.skipped || 0, many: s.many, went: s.many ? s.many - s.skipped - [...own, ...nested].filter((x) => !x.sha).length : 0, nested: nested.map((x) => x.path.toString('utf8')), keys: own.map((x) => x.path.toString('utf8')), big, history, mb: Math.ceil(size), upload: true, ...(ref ? { ref } : {}) };
});

// A chat that has no project: Claude Code starts a cloud session only from a git project, so it gets one with a single page in it.
const empty = (dir) => said(async () => {
  if (!fs.existsSync(path.join(dir, LOCAL))) { wipe(dir); fs.mkdirSync(path.join(dir, '.claude'), { recursive: true }); fs.writeFileSync(path.join(dir, LOCAL), settings('')); await must(dir, ['init', '-q', '--template=']); await must(dir, ['symbolic-ref', 'HEAD', 'refs/heads/main']); fs.writeFileSync(path.join(dir, 'README.md'), 'This chat was moved here from a PC without a project. Nothing of the PC is in this folder.\n'); await must(dir, ['add', '-f', 'README.md', LOCAL]); await must(dir, ['commit', '-q', '--no-gpg-sign', '-m', 'Start'], { env: IDENT }); }
  return { dir, top: '', branch: 'main', head: await text(dir, ['rev-parse', 'HEAD']), tree: await text(dir, ['rev-parse', 'HEAD^{tree}']), changed: 0, left: 0, keys: [], big: null, history: true, upload: true };
});
// Copies nobody started from for a month: a folder of the app's own, a few files each.
function prune(dir, days = 30) { let l = []; try { l = fs.readdirSync(dir); } catch { return 0; } let n = 0; for (const x of l) { if (x === 'no-project') continue; const p = path.join(dir, x); try { if (Date.now() - fs.statSync(path.join(p, '.git', 'HEAD')).mtimeMs > days * 86400000) { wipe(p); n += 1; } } catch { /* in use, or not one of ours */ } } return n; }
const drop = async (m) => { if (m && m.ref && m.top && fs.existsSync(m.top)) await run(m.top, ['update-ref', '-d', m.ref]); }; // the state it left with is not needed any more

// ---------- back ----------
const packScript = (head) => {
  if (!SHA.test(head)) throw new Error('not a commit');
  return ['cd "$(git rev-parse --show-toplevel)" || exit 1', `B=${head}; git cat-file -e "$B^{commit}" 2>/dev/null || B=$(git rev-list --max-parents=0 HEAD | tail -n 1)`, 'D=/tmp/tm-files; rm -rf "$D"; mkdir -p "$D"; cp "$(git rev-parse --git-path index)" "$D/index"',
    'GIT_INDEX_FILE="$D/index" git add -A 2>/dev/null; F=$(GIT_INDEX_FILE="$D/index" git write-tree)', 'git diff --binary --full-index --no-renames --no-color --no-ext-diff --no-textconv "$B" "$F" | gzip -9 -n | base64 -w 0 > "$D/all"', 'split -b 7000 -d -a 3 "$D/all" "$D/p"',
    'echo "TM-FILES base $(git rev-parse "$B^{tree}") final $F size $(wc -c < "$D/all" | tr -d " ") parts $(ls "$D" | grep -c "^p") sha $(sha256sum < "$D/all" | cut -c1-64)"'].join('\n');
};
// rows: what the session wrote (cloud.js rowsOf). most: how many parts it was told to print. -> { base, final, patch } | { missing } (not all of
// it is there yet) | { tooMuch: KB, parts } | { error }
function readPack(rows, most = MAX_PARTS) {
  let at = -1; let m = null; rows.forEach((r, i) => { const x = r.who === 'result' || r.who === 'either' ? /TM-FILES base ([0-9a-f]{40,64}) final ([0-9a-f]{40,64}) size (\d+) parts (\d+) sha ([0-9a-f]{64})/.exec(r.text) : null; if (x) { m = x; at = i; } });
  if (!m) return { missing: true }; const [, base, final, size, parts, sha] = m; if (base === final) return { base, final, patch: Buffer.alloc(0) }; if (Number(parts) > most) return { tooMuch: Math.round(Number(size) * 0.75 / 1024), parts: Number(parts) };
  let all = ''; for (const r of rows.slice(at + 1)) if (r.who === 'result' || r.who === 'either') for (const l of r.text.split('\n')) if (/^[A-Za-z0-9+/]+=*$/.test(l.trim())) all += l.trim();
  if (all.length < Number(size)) return { missing: true }; all = all.slice(0, Number(size)); if (crypto.createHash('sha256').update(all).digest('hex') !== sha) return { error: 'What came from the cloud is damaged.' };
  try { return { base, final, patch: zlib.gunzipSync(Buffer.from(all, 'base64')) }; } catch { return { error: 'What came from the cloud is damaged.' }; }
}
const raw = async (top, a, b) => { // what differs between two trees: path -> { path (a Buffer), mode, sha } as it is in b ('' when it is not there); from: its mode in a
  const l = names(await must(top, ['diff-tree', '-r', '-z', '--raw', '--no-renames', a, b])); const map = new Map(); for (let i = 0; i + 1 < l.length; i += 2) { const f = l[i].toString().slice(1).split(' '); const gone = f[4][0] === 'D'; map.set(l[i + 1].toString('latin1'), { path: l[i + 1], from: f[0], fresh: f[4][0] === 'A', mode: gone ? '' : f[1], sha: gone ? '' : f[3] }); } return map;
};
// start: what make() gave when the chat left. keep: a folder for what cannot simply be written. -> { written, removed, both } (paths) or { error }
const bringIn = (folder, start, pack, { keep = '' } = {}) => said(async () => {
  const none = { written: [], removed: [], both: [] }; if (pack.error) return { error: pack.error }; if (!pack.patch.length) return none;
  const r = await cp.repoOf(folder); if (r.error) return { error: r.error }; const top = r.top;
  if ((await run(top, ['cat-file', '-e', pack.base + '^{tree}'])).code !== 0 || (await run(top, ['cat-file', '-e', start.tree + '^{tree}'])).code !== 0) return { error: 'This folder is not the project the chat left with.' };
  const final = await tmpIndex(async (env) => { await must(top, ['read-tree', pack.base], { env }); await must(top, ['apply', '--cached', '--binary', '--whitespace=nowarn', '-'], { env, input: pack.patch }); return text(top, ['write-tree'], { env }); });
  if (final !== pack.final) return { error: 'What came from the cloud does not add up to what the cloud had.' };
  const there = await raw(top, start.tree, final); there.delete(LOCAL); if (!there.size) return none; const now = await cp.snapshotTree(top, { ms: 60000, some: await wentWith(top, start, [...there.values()].map((x) => x.path.toString('utf8'))) }); if (now.error) return { error: now.error }; const here = await raw(top, start.tree, now.tree);
  const take = []; const both = []; const equal = []; for (const [k, x] of there) { const mine = here.get(k); if (!mine && x.fresh && fs.existsSync(path.join(top, x.path.toString('utf8')))) { (await maybe(top, ['hash-object', '--', x.path.toString('utf8')]) !== x.sha ? both : equal).push(x); } /* a file git does not see here (it ignores it, or it is very large): never written over */ else if (!mine) take.push(x); else (mine.sha !== x.sha || mine.mode !== x.mode ? both : equal).push(x); }
  // equal: it is as the cloud had it already (a second try after one that broke off)
  const word = (x) => x.path.toString('utf8');
  if (take.length) {
    const a = await cp.apply(top, now.tree, await withFiles(top, now.tree, take)); if (a.error) return { error: a.error };
  }
  if (both.length && keep) for (const [name, tree] of [['cloud', final], ['before', start.tree]]) { const to = path.join(keep, name); wipe(to); fs.mkdirSync(to, { recursive: true }); await tmpIndex(async (env) => { await must(top, ['read-tree', tree], { env }); const has = new Set(names(await must(top, ['ls-files', '-z'], { env })).map((b) => b.toString('latin1'))); const l = both.filter((x) => has.has(x.path.toString('latin1'))).map((x) => x.path); if (l.length) await must(top, ['checkout-index', '-f', '-z', '--stdin', '--prefix=' + to.replace(/\\/g, '/') + '/'], { env, input: zero(l) }); }); }
  const there2 = [...take, ...equal]; return { written: there2.filter((x) => x.sha).map(word), removed: there2.filter((x) => !x.sha).map(word), both: both.map(word) };
});

// What a chat without a project made there: into a folder of its own here. -> { written, removed, both, folder } or { error }
const unpack = (repo, pack, folder) => said(async () => {
  if (pack.error) return { error: pack.error }; if (!pack.patch.length) return { written: [], removed: [], both: [], folder: '' };
  return tmpIndex(async (env) => { await must(repo, ['read-tree', pack.base], { env }); await must(repo, ['apply', '--cached', '--binary', '--whitespace=nowarn', '-'], { env, input: pack.patch }); if (await text(repo, ['write-tree'], { env }) !== pack.final) return { error: 'What came from the cloud does not add up to what the cloud had.' };
    const l = names(await must(repo, ['diff-tree', '-r', '-z', '--name-only', '--no-renames', '--diff-filter=AM', pack.base, pack.final])); if (l.length) { fs.mkdirSync(folder, { recursive: true }); await must(repo, ['checkout-index', '-f', '-z', '--stdin', '--prefix=' + folder.replace(/\\/g, '/') + '/'], { env, input: zero(l) }); } return { written: l.map((b) => b.toString('utf8')), removed: [], both: [], folder: l.length ? folder : '' }; });
});

module.exports = { holdsKeys, wentWith, prune, measure, folderFor, refFor, unpack, look, make, empty, drop, packScript, readPack, bringIn, wipe, noPassword, repoName, MAX_MB, MAX_PARTS, FEW_PARTS };
