// The quick look every 3 s gives the very same list as looking at everything (Dec 22, 2026; src/history.js, src/chatfiles.js). In a child
// Node with a made-up home, several hundred random file operations are done as Claude Code, Codex, a terminal or the person would do them;
// after each few, history.list({ quick: true }) is compared with a list read from nothing by a second, fresh copy of the reader.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const HISTORY = path.join(__dirname, '..', 'src', 'history.js');
function inHome(body) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-quick-')); for (const d of ['.claude/projects', '.claude/archived-sessions', '.codex/sessions', '.codex/archived_sessions']) fs.mkdirSync(path.join(home, d), { recursive: true });
  const script = `
    const fs = require('fs'); const path = require('path'); const HOME = ${JSON.stringify(home)}; const H = require(${JSON.stringify(HISTORY)}); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    let seed = 42; const rnd = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; }; const pick = (a) => a[rnd(a.length)]; let n = 0; const T0 = Date.now();
    const stamp = () => new Date(T0 - 3600e3 + (n += 1) * 1000).toISOString(); const J = (o) => JSON.stringify(o) + '\\n';
    const claudeLine = (t) => J({ type: 'user', timestamp: stamp(), cwd: 'C:/x', message: { role: 'user', content: t } }); const codexHead = (id) => J({ type: 'session_meta', timestamp: stamp(), payload: { id, cwd: 'C:/y' } }); const codexLine = (t) => J({ type: 'response_item', timestamp: stamp(), payload: { type: 'message', role: 'user', content: [{ text: t }] } });
    const P = path.join(HOME, '.claude', 'projects'); const A = path.join(HOME, '.claude', 'archived-sessions'); const C = path.join(HOME, '.codex', 'sessions'); const CA = path.join(HOME, '.codex', 'archived_sessions');
    // a reader that knows nothing yet: the same file, loaded again
    const freshList = () => { const keep = {}; for (const k of Object.keys(require.cache)) if (/[\\\\/](history|chatfiles)\\.js$/.test(k)) { keep[k] = require.cache[k]; delete require.cache[k]; } const l = require(${JSON.stringify(HISTORY)}).list(); for (const k of Object.keys(require.cache)) if (/[\\\\/](history|chatfiles)\\.js$/.test(k)) delete require.cache[k]; Object.assign(require.cache, keep); return l; };
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    (async () => { ${body} })().then((v) => { process.stdout.write(JSON.stringify(v)); process.exit(0); }, (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  try { const out = JSON.parse(execFileSync(process.execPath, ['-e', script], { env: { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'none') }, encoding: 'utf8', windowsHide: true, timeout: 90000, maxBuffer: 1 << 26 })); if (out && out.threw) throw new Error(out.threw); return out; }
  finally { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}

test('after hundreds of random changes the quick list is the full list, every time', () => {
  const got = inHome(`
    const files = []; const dirs = ['one', 'two']; for (const d of dirs) fs.mkdirSync(path.join(P, d)); let id = 0; H.list({ quick: true }); await wait(150); H.list({ quick: true });
    const make = { claude() { const f = path.join(P, pick(dirs), 'c' + (id += 1) + '.jsonl'); fs.writeFileSync(f, claudeLine('hello ' + id)); files.push(f); },
      newFolder() { const d = 'dir' + (id += 1); dirs.push(d); fs.mkdirSync(path.join(P, d)); const f = path.join(P, d, 'c' + id + '.jsonl'); fs.writeFileSync(f, claudeLine('in a new folder ' + id)); files.push(f); },
      codex() { const d = path.join(C, '2026', '12', String(10 + rnd(15))); fs.mkdirSync(d, { recursive: true }); const f = path.join(d, 'rollout-' + (id += 1) + '.jsonl'); fs.writeFileSync(f, codexHead('x' + id) + codexLine('hi ' + id)); files.push(f); },
      grow() { if (files.length) { const f = pick(files); fs.appendFileSync(f, f.includes('.codex') ? codexLine('more') : claudeLine('more')); } }, name() { const f = files.find((x) => !x.includes('.codex')); if (f) fs.appendFileSync(f, J({ type: 'custom-title', customTitle: 'Name ' + (id += 1) })); },
      gone() { if (files.length > 6) { const i = rnd(files.length); fs.rmSync(files[i]); files.splice(i, 1); } },
      archive() { const i = files.findIndex((f) => f.startsWith(C)); if (i >= 0) { const to = path.join(CA, path.basename(files[i])); fs.renameSync(files[i], to); files[i] = to; } const j = files.findIndex((f) => f.startsWith(P)); if (j >= 0) { const d = path.join(A, '2026-12-' + (10 + rnd(9))); fs.mkdirSync(d, { recursive: true }); const to = path.join(d, path.basename(files[j])); fs.renameSync(files[j], to); files[j] = to; } },
      helperLog() { const d = path.join(P, dirs[0], 'c1', 'subagents'); fs.mkdirSync(d, { recursive: true }); fs.appendFileSync(path.join(d, 'agent-1.jsonl'), claudeLine('a helper')); },
      folderIn() { const d = path.join(HOME, 'elsewhere' + (id += 1)); fs.mkdirSync(d); for (let i = 0; i < 3; i += 1) fs.writeFileSync(path.join(d, 'm' + id + '-' + i + '.jsonl'), claudeLine('moved in')); const n2 = 'moved' + id; fs.renameSync(d, path.join(P, n2)); for (let i = 0; i < 3; i += 1) files.push(path.join(P, n2, 'm' + id + '-' + i + '.jsonl')); },
      folderAway() { const d = dirs.length > 3 ? dirs.pop() : ''; if (d) { fs.rmSync(path.join(P, d), { recursive: true, force: true }); for (let i = files.length - 1; i >= 0; i -= 1) if (files[i].startsWith(path.join(P, d) + path.sep)) files.splice(i, 1); } },
      folderRenamed() { if (dirs.length > 3) { const i = dirs.length - 1; const to = dirs[i] + 'r'; fs.renameSync(path.join(P, dirs[i]), path.join(P, to)); for (let k = 0; k < files.length; k += 1) if (files[k].startsWith(path.join(P, dirs[i]) + path.sep)) files[k] = path.join(P, to, path.basename(files[k])); dirs[i] = to; } } };
    let rounds = 0; let most = 0; const wrong = []; let kept = 0; let before = null;
    for (let r = 0; r < 60; r += 1) { const did = []; for (let i = 0; i < 1 + rnd(6); i += 1) { const what = pick(Object.keys(make)); did.push(what); make[what](); }
      await wait(110); const q = H.list({ quick: true }); const full = freshList(); rounds += 1; most = Math.max(most, full.length); if (!same(q, full)) wrong.push([r, did.join(' '), q.length, full.length]); const again = H.list({ quick: true }); if (again === q) kept += 1; before = q; }
    return { rounds, most, wrong, kept };`);
  assert.deepEqual(got.wrong, []); assert.equal(got.rounds, 60); assert.ok(got.most > 25, got.most + ' chats at most'); assert.equal(got.kept, 60, 'and when nothing happened it is the same list object, made once');
});

test('a whole chat folder that goes and comes back is followed again', () => {
  const got = inHome(`fs.mkdirSync(path.join(P, 'one')); fs.writeFileSync(path.join(P, 'one', 'a.jsonl'), claudeLine('first')); H.list({ quick: true }); await wait(120); H.list({ quick: true }); const out = [H.list({ quick: true }).length];
    fs.rmSync(P, { recursive: true, force: true }); await wait(200); out.push(H.list({ quick: true }).length); const c0 = process.cpuUsage(); await wait(500); const c = process.cpuUsage(c0); fs.mkdirSync(path.join(P, 'two'), { recursive: true }); fs.writeFileSync(path.join(P, 'two', 'b.jsonl'), claudeLine('second')); out.push(H.list({ quick: true }).length); await wait(120);
    fs.writeFileSync(path.join(P, 'two', 'c.jsonl'), claudeLine('third')); await wait(150); out.push(H.list({ quick: true }).length); return { out, busy: (c.user + c.system) / 1000 };`);
  assert.deepEqual(got.out, [1, 0, 1, 2]); assert.ok(got.busy < 250, got.busy + ' ms of CPU in half a second of nothing');
});

test('a file another program keeps open and writes to shows at the next look', () => { // Windows says nothing about it until it is closed: Codex keeps its chat file open
  const got = inHome(`
    const d = path.join(C, '2026', '11', '02'); fs.mkdirSync(d, { recursive: true }); fs.mkdirSync(path.join(P, 'one')); const f = path.join(d, 'rollout-1.jsonl'); const g = path.join(P, 'one', 'old.jsonl'); fs.writeFileSync(f, codexHead('x1') + codexLine('from last month')); fs.writeFileSync(g, claudeLine('from last month too'));
    const old = new Date(Date.now() - 30 * 86400e3); for (const x of [f, g]) fs.utimesSync(x, old, old); H.list({ quick: true }); await wait(200); H.list({ quick: true }); const out = [];
    const held = [f, g].map((x) => fs.openSync(x, 'a')); for (let i = 0; i < 4; i += 1) { fs.writeSync(held[0], codexLine('more ' + i)); fs.writeSync(held[1], claudeLine('more ' + i)); await wait(120); const q = H.list({ quick: true }); out.push(same(q, freshList())); } for (const x of held) fs.closeSync(x); return out;`);
  assert.deepEqual(got, [true, true, true, true]);
});

test('what the app itself does shows at once, without waiting for the system to say so', () => {
  const got = inHome(`fs.mkdirSync(path.join(P, 'one')); const f = path.join(P, 'one', 'a.jsonl'); H.list({ quick: true }); fs.writeFileSync(f, claudeLine('first')); const made = H.list().length; fs.appendFileSync(f, J({ type: 'custom-title', customTitle: 'Named' })); const named = H.list()[0].title; fs.rmSync(f); return { made, named, gone: H.list().length };`);
  assert.deepEqual(got, { made: 1, named: 'Named', gone: 0 });
});

test('a long chat: its name, folder and first message stay right while it grows, and when another file takes its place', () => {
  const got = inHome(`
    fs.mkdirSync(path.join(P, 'one')); const f = path.join(P, 'one', 'long.jsonl'); const fill = (n2) => claudeLine('x'.repeat(1000)).repeat(n2); fs.writeFileSync(f, claudeLine('the first words') + fill(900)); const out = [];
    const look = () => { const q = H.list(); const full = freshList(); out.push([same(q, full), q[0].title]); }; look(); fs.appendFileSync(f, claudeLine('more')); look(); fs.appendFileSync(f, J({ type: 'custom-title', customTitle: 'New name' })); look();
    fs.rmSync(f); fs.writeFileSync(f, claudeLine('other words') + fill(900)); look(); fs.writeFileSync(f, claudeLine('written over in place') + fill(1200)); look(); return out;`);
  assert.deepEqual(got, [[true, 'the first words'], [true, 'the first words'], [true, 'New name'], [true, 'other words'], [true, 'written over in place']]);
});
