// The GPT chats in our list are the ones ChatGPT shows, with the same names and times (Dec 26, 2026; src/history.js, src/codexlist.js,
// src/packed.js). Tasmeer: "chatgpt and multi chats are not syncing ... there was a chat i interacted today, still all shows as 1d old".
// Each case is a chat as Codex 0.180.0 really writes it (looked up in real files, the words are made up), in a made-up home.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src');
const ID = (n) => `01a2a5a9-2745-7641-8f6b-${String(n).padStart(12, '0')}`; const AT = (min) => new Date(Date.parse('2026-12-25T10:00:00.000Z') + min * 60000).toISOString();
const line = (min, type, payload) => JSON.stringify({ timestamp: AT(min), type, payload }); const say = (min, role, text) => line(min, 'response_item', { type: 'message', role, content: [{ type: role === 'user' ? 'input_text' : 'output_text', text }] });
const meta = (n, more = {}) => line(0, 'session_meta', { id: ID(n), timestamp: AT(0), cwd: 'C:\\code\\app' + n, originator: 'Codex Desktop', source: 'vscode', thread_source: 'user', ...more });
const RULES = say(0, 'user', '# AGENTS.md instructions\n\n<INSTRUCTIONS>\nBe kind.\n</INSTRUCTIONS>'); const SETTINGS = (min) => line(min, 'event_msg', { type: 'thread_settings_applied', settings: {} });
const DELEGATED = line(0, 'response_item', { type: 'function_call_output', id: 'x', name: 'create_thread', output: '<codex_delegation>\n  <source_thread_id>01a26ad5-4f01-7750-9474-52dec0c7a0e1</source_thread_id>\n  <input>Build the app, end to end.\nKeep 1 < 2 & "quotes".</input>\n</codex_delegation>' });
const chat = (n, ...lines) => ({ name: `sessions/2026/12/25/rollout-2026-12-25T10-00-00-${ID(n)}.jsonl`, id: ID(n), text: lines.join('\n') + '\n' });

// a made-up home with these chats; body runs in a child Node, H = src/history.js
function inHome(chats, body, { names = {}, env = {} } = {}) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-cxsync-')); const cx = path.join(home, '.codex'); fs.mkdirSync(path.join(home, '.claude', 'projects'), { recursive: true }); fs.mkdirSync(path.join(cx, 'sessions'), { recursive: true }); const at = new Date(AT(500));
  for (const c of chats) { const f = path.join(cx, c.name + (c.packed ? '.zst' : '')); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, c.packed ? zlib.zstdCompressSync(Buffer.from(c.text)) : c.text); fs.utimesSync(f, at, at); }
  fs.writeFileSync(path.join(cx, 'session_index.jsonl'), Object.entries(names).map(([n, name]) => JSON.stringify({ id: ID(n), thread_name: name, updated_at: AT(1) }) + '\n').join(''));
  const script = `const fs = require('fs'); const path = require('path'); const HOME = ${JSON.stringify(home)}; const CX = path.join(HOME, '.codex'); const SRC = ${JSON.stringify(SRC)}; const H = require(path.join(SRC, 'history.js')); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const short = (l) => l.filter((s) => s.engine === 'codex').map((s) => [Number(s.id.slice(-12)), s.title, new Date(s.updated).toISOString().slice(5, 16), ...(s.archived ? ['archived'] : []), ...(s.packed ? ['packed'] : [])]); const items = (n) => H.readBefore('codex', H.list().find((s) => Number(s.id.slice(-12)) === n).file).items.map((i) => [i.role, i.text, ...(i.via ? [i.via] : [])]);
    (async () => { ${body} })().then((v) => { process.stdout.write(JSON.stringify(v === undefined ? null : v)); process.exit(0); }, (e) => { process.stdout.write(JSON.stringify({ threw: String(e && e.stack || e) })); process.exit(0); });`;
  try { const out = JSON.parse(execFileSync(process.execPath, ['--no-warnings', '-e', script], { env: { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'none'), APPDATA: path.join(home, 'roaming'), CODEX_HOME: '', ...env }, encoding: 'utf8', windowsHide: true, timeout: 60000 })); if (out && out.threw) throw new Error(out.threw); return out; }
  finally { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}

test('a chat that another ChatGPT chat started is listed, and shows the task it was given', () => {
  const c = chat(1, meta(1, { thread_source: 'agent_created_thread' }), RULES, DELEGATED, say(5, 'assistant', 'I will check the pitch first.'));
  assert.deepEqual(inHome([c], 'return [short(H.list()), items(1)];', { names: { 1: 'Twenty Into One' } }), [[[1, 'Twenty Into One', '12-25T10:05']], [['user', 'Build the app, end to end.\nKeep 1 < 2 & "quotes".', 'another ChatGPT chat'], ['assistant', 'I will check the pitch first.']]]);
  assert.deepEqual(inHome([c], 'return short(H.list());'), [[1, 'Build the app, end to end. Keep 1 < 2 & "quotes".', '12-25T10:05']], 'without a name, its task is the title');
});

test('a chat you spoke instead of typed is listed, with your words', () => {
  const v = (min, t) => say(min, 'user', `<realtime_delegation>\n  <input>${t}</input>\n  <transcript_delta>user: Hey, how's it going\nassistant: Good!</transcript_delta>\n</realtime_delegation>`);
  assert.deepEqual(inHome([chat(2, meta(2), RULES, v(1, 'Can you read my other chats'), say(2, 'assistant', 'Yes.'), v(3, 'Okay, open the newest'))], 'return [short(H.list()), items(2)];'), [[[2, 'Can you read my other chats', '12-25T10:03']], [['user', 'Can you read my other chats', 'a voice chat'], ['assistant', 'Yes.'], ['user', 'Okay, open the newest', 'a voice chat']]]);
});

test('your answer to a question of ChatGPT is shown, with the question', () => {
  const a = say(3, 'user', '<send_user_message_question_reply>\n[{"questionItemId":"[\\"request_user_input_async\\",\\"call_1\\",0]","question":"Which key should I use?","answer":"no idea, create one"},{"questionItemId":"x","question":"And the region?","answer":"US"}]\n</send_user_message_question_reply>');
  assert.deepEqual(inHome([chat(3, meta(3), say(1, 'user', 'Start.'), a)], 'return items(3);'), [['user', 'Start.'], ['user', '> Which key should I use?\n\nno idea, create one\n\n> And the region?\n\nUS']]);
  assert.deepEqual(inHome([chat(3, meta(3), say(1, 'user', 'Start.'), say(2, 'user', '<send_user_message_question_reply>\nnot json\n</send_user_message_question_reply>'))], 'return items(3);'), [['user', 'Start.']], 'one it cannot read is left out, as before');
});

test('a first message longer than what the list reads does not hide the chat', () => {
  const big = say(1, 'user', 'Files: ' + 'x'.repeat(700 * 1024)); const more = Array.from({ length: 30 }, (_x, i) => say(2 + i, 'assistant', 'y'.repeat(12000))).join('\n');
  assert.deepEqual(inHome([chat(4, meta(4), big, more)], 'return short(H.list());', { names: { 4: 'TASKS (2)' } }), [[4, 'TASKS (2)', '12-25T10:31']]);
  assert.deepEqual(inHome([chat(4, meta(4), big, more)], 'return short(H.list());'), [[4, 'Chat in app4', '12-25T10:31']], 'and one without a name says where it is');
});

test('opening a chat in ChatGPT does not make it look new: settings lines are not talk', () => {
  assert.deepEqual(inHome([chat(5, meta(5), say(1, 'user', 'Hello'), say(2, 'assistant', 'Hi.'), SETTINGS(300), SETTINGS(400), line(410, 'event_msg', { type: 'thread_goal_updated' }))], 'const s = H.list()[0]; return [short([s]), new Date(H.lastTalk("codex", s.file, s.mtime)).toISOString().slice(5, 16)];'), [[[5, 'Hello', '12-25T10:02']], '12-25T10:02']);
});

test('helpers stay out of the list, with or without a name; so does a chat in which nothing was said yet', () => {
  const chats = [chat(6, meta(6, { parent_thread_id: ID(1), source: { subagent: { thread_spawn: {} } }, thread_source: 'subagent' }), say(1, 'user', 'Look at a file')), chat(7, meta(7, { source: { subagent: { other: 'guardian' } }, thread_source: 'guardian_review' }), say(1, 'user', 'Review this')), chat(8, meta(8), RULES, SETTINGS(1))];
  assert.deepEqual(inHome(chats, 'return short(H.list());', { names: { 6: 'A helper', 7: 'A guard' } }), []);
});

test('an old "this is not a chat" in the saved index is looked at again', () => {
  const c = chat(1, meta(1, { thread_source: 'agent_created_thread' }), RULES, DELEGATED, say(5, 'assistant', 'On it.'));
  const got = inHome([c], `const f = path.join(CX, ${JSON.stringify(c.name)}); const st = fs.statSync(f); const idx = path.join(HOME, 'index.json'); fs.writeFileSync(idx, JSON.stringify({ [f]: { size: st.size, mtime: st.mtimeMs, info: null } })); H.loadCache(idx); const first = H.list().length;
    const g = f.replace(${JSON.stringify(ID(1))}, ${JSON.stringify(ID(9))}); fs.writeFileSync(g, fs.readFileSync(f, 'utf8').replace(/agent_created_thread"/, 'subagent","parent_thread_id":"p"')); H.list(); H.saveCache(idx); const saved = JSON.parse(fs.readFileSync(idx, 'utf8')); return [first, saved[g].info, saved[g].v === saved[f].info.v];`);
  assert.deepEqual(got, [1, null, true]);
});

// ---------- what Codex itself says, and chats it has packed ----------
const { createCodexList } = require('../src/codexlist.js'); const { createPacked } = require('../src/packed.js');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tm-cxlist-')); const drop = (d) => fs.rmSync(d, { recursive: true, force: true, maxRetries: 3 });
const thread = (n, more = {}) => ({ id: ID(n), name: 'Chat ' + n, preview: 'hello', cwd: 'C:\\code\\app' + n, path: 'C:\\x\\rollout-' + ID(n) + '.jsonl', updatedAt: Date.parse(AT(400)) / 1000, recencyAt: Date.parse(AT(20 + n)) / 1000, ...more });
const answers = (...pages) => { const asked = []; const ask = async (steps) => { const got = []; for (const s of steps) { const x = s(got); if (x.done) return x.done; asked.push(x); const p = pages[got.length]; if (p.error) return p; got.push(p); } return got[got.length - 1]; }; return { ask, asked }; };

test('Codex is asked for its open chats, all pages of them; the answer is kept for the next start; an error changes nothing', async () => {
  const d = tmp(); try {
    fs.writeFileSync(path.join(d, 'state_5.sqlite'), 'x'); const file = path.join(d, 'codex-list.json'); let t = 1e12; const a = answers({ data: [thread(1), thread(2, { name: null, cwd: '\\\\?\\C:\\code\\two', path: '\\\\?\\C:\\x\\two.jsonl' })], nextCursor: 'c2' }, { data: [thread(3)], nextCursor: null });
    const l = createCodexList({ dir: d, file, ask: a.ask, now: () => t }); assert.equal(l.known(), null); await l.look(); assert.deepEqual(a.asked.map((x) => [x.method, x.params.cursor || '', x.params.useStateDbOnly]), [['thread/list', '', true], ['thread/list', 'c2', true]]);
    assert.deepEqual([...l.known().threads.values()].map((x) => [x.id.slice(-1), x.name, x.cwd, new Date(x.at).toISOString().slice(11, 16)]), [['1', 'Chat 1', 'C:\\code\\app1', '10:21'], ['2', '', 'C:\\code\\two', '10:22'], ['3', 'Chat 3', 'C:\\code\\app3', '10:23']]); assert.equal(l.known().threads.get(ID(2)).path, 'C:\\x\\two.jsonl');
    const again = createCodexList({ dir: d, file, ask: async () => ({ error: 'Codex did not answer in time' }), now: () => t }); assert.equal(again.known().threads.size, 3, 'from the last time'); await again.look(); assert.equal(again.known().threads.size, 3);
  } finally { drop(d); }
});

test('Codex is asked again only when its own files changed, not too often, and never because of our own question', async () => {
  const d = tmp(); try {
    const db = path.join(d, 'state_5.sqlite'); fs.writeFileSync(db, 'x'); let t = 1e12; let n = 0; const l = createCodexList({ dir: d, file: path.join(d, 'l.json'), now: () => t, ask: async () => { n += 1; fs.appendFileSync(db, 'our question touches it'); return { pages: [{ data: [thread(1)] }] }; } });
    await l.look(); assert.equal(n, 1, 'once at the start'); t += 3600e3; await l.look(); assert.equal(n, 1, 'nothing happened since'); fs.appendFileSync(db, 'ChatGPT wrote'); await l.look(); assert.equal(n, 2); fs.appendFileSync(db, 'ChatGPT wrote'); t += 5000; await l.look(); assert.equal(n, 2, 'five seconds later: not yet'); t += 6000; await l.look({ minMs: 10000 }); assert.equal(n, 3, 'you came back to the window');
    const none = createCodexList({ dir: path.join(d, 'nothing'), file: path.join(d, 'm.json'), now: () => t, ask: async () => { n += 100; return {}; } }); await none.look(); assert.equal(n, 3, 'no Codex on this computer: never asked');
  } finally { drop(d); }
});

test('packed chats are in the list, dated and named by Codex; unpacked ones are read as ever', () => {
  const p = chat(1, meta(1), say(1, 'user', 'An older chat'), say(2, 'assistant', 'Yes.')); const files = [{ ...p, packed: true }, chat(2, meta(2), say(1, 'user', 'A newer one'), say(30, 'assistant', 'Hi.'))]; const PATH = `path.join(CX, ${JSON.stringify(p.name)})`;
  assert.deepEqual(inHome(files, 'return short(H.list());'), [[2, 'A newer one', '12-25T10:30']], 'without Codex: only what can be read');
  const all = inHome(files, `const k = new Map([[${JSON.stringify(ID(1))}, { id: ${JSON.stringify(ID(1))}, name: 'Find funded roles', cwd: 'C:/code/app1', path: ${PATH}, at: Date.parse(${JSON.stringify(AT(20))}) }], [${JSON.stringify(ID(3))}, { id: ${JSON.stringify(ID(3))}, name: 'Its file is gone', cwd: 'C:/x', path: path.join(CX, 'sessions', 'gone.jsonl'), at: 1 }], [${JSON.stringify(ID(2))}, { id: ${JSON.stringify(ID(2))}, name: '', cwd: '', path: '', at: Date.parse(${JSON.stringify(AT(45))}) }]]); let copy = null; const known = { at: Date.now(), threads: k };
    H.setCodex({ known, copyOf: () => copy }); const one = H.list(); const first = short(one); const same = H.list({ quick: true }) === H.list({ quick: true }); const s = one.find((x) => x.packed); const where = [s.cwd, s.packed === ${PATH} + '.zst', s.file === ${PATH}];
    copy = path.join(HOME, 'copy.jsonl'); fs.writeFileSync(copy, require('zlib').zstdDecompressSync(fs.readFileSync(s.packed))); const words = H.readBefore('codex', H.list().find((x) => x.packed).file).items.map((i) => i.text); fs.writeFileSync(${PATH}, fs.readFileSync(copy)); return { first, same, where, words, back: short(H.list()) };`);
  assert.deepEqual(all, { first: [[2, 'A newer one', '12-25T10:45'], [1, 'Find funded roles', '12-25T10:20', 'packed']], same: true, where: ['C:/code/app1', true, true], words: ['An older chat', 'Yes.'], back: [[2, 'A newer one', '12-25T10:45'], [1, 'Find funded roles', '12-25T10:20']] });
});

test('a chat you archived in ChatGPT is archived here too; one Codex cannot know yet, or an answer that looks incomplete, hides nothing', () => {
  const c = (n) => chat(n, meta(n, n === 5 ? { source: 'exec' } : {}), say(n, 'user', 'Chat ' + n)); const files = [1, 2, 3, 4, 5].map(c); const k = (...ns) => `H.setCodex({ known: { at: Date.now() + 120000, threads: new Map(${JSON.stringify(ns.map((n) => [ID(n), { id: ID(n), name: 'Chat ' + n, cwd: '', path: '', at: 0 }]))}) }, copyOf: () => null });`;
  const got = inHome(files, `${k(1, 2, 3)} const a = short(H.list()).filter((x) => x[3]).map((x) => x[0]); ${k(1)} const b = short(H.list()).filter((x) => x[3]).length; ${k(1, 2, 3)} const f = path.join(CX, ${JSON.stringify(c(4).name)}); const now = new Date(Date.now() + 3600e3); fs.utimesSync(f, now, now); return [a, b, short(H.list()).filter((x) => x[3]).length];`);
  assert.deepEqual(got, [[4], 0, 0], 'only the archived one (5 was started by this app, which ChatGPT does not list); one of five known: not believed; written to since: not archived');
});

test('a packed chat is unpacked into a copy of ours, once, and only a few copies are kept', { skip: !zlib.zstdCompressSync && 'this Node cannot pack' }, async () => {
  const d = tmp(); try {
    const dir = path.join(d, 'unpacked'); const p = createPacked({ dir, nodeExe: () => process.execPath, keep: 2 }); const zst = (n) => { const f = path.join(d, `rollout-2026-12-25T10-00-00-${ID(n)}.jsonl.zst`); fs.writeFileSync(f, zlib.zstdCompressSync(Buffer.from('{"n":' + n + '}\n'.repeat(1)))); return f; };
    const a = zst(1); assert.equal(p.copyOf(a), null); const [r, twice] = await Promise.all([p.open(a), p.open(a)]); assert.equal(r.file, twice.file); assert.equal(fs.readFileSync(r.file, 'utf8'), '{"n":1}\n'); assert.equal(p.copyOf(a), r.file); assert.ok(fs.existsSync(a), 'the packed file is not touched');
    for (const n of [2, 3]) { await new Promise((ok) => { setTimeout(ok, 20); }); assert.ok((await p.open(zst(n))).file); } assert.equal(fs.readdirSync(dir).length, 2); assert.equal(p.copyOf(a), null, 'the one used longest ago went');
    fs.writeFileSync(a, 'not packed at all'); assert.match((await p.open(a)).error, /could not be unpacked/); assert.ok(fs.readdirSync(dir).every((f) => f.endsWith('.jsonl'))); assert.match((await createPacked({ dir, nodeExe: () => path.join(d, 'no-node') }).open(zst(4))).error, /Node\.js/); assert.match((await createPacked({ dir, nodeExe: () => process.execPath, free: () => 1000 }).open(zst(4))).error, /room/);
  } finally { drop(d); }
});

// ---------- in the real hub, with a stand-in Codex ----------
test('the app asks Codex at the start: its list is ChatGPT\'s, and a packed chat opens, is exported, and is found by its words', { skip: !zlib.zstdCompressSync && 'this Node cannot pack' }, () => {
  const old = chat(1, meta(1), say(1, 'user', 'Find me funded roles abroad'), say(2, 'assistant', 'Here are three marzipan grants.')); const made = chat(2, meta(2, { thread_source: 'agent_created_thread' }), RULES, DELEGATED, say(30, 'assistant', 'Working on it.')); const gone = chat(3, meta(3), say(1, 'user', 'Archived over there')); const more = [4, 5].map((n) => chat(n, meta(n), say(n, 'user', 'Chat ' + n)));
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-cxhub-')); const cx = path.join(home, '.codex'); const data = path.join(home, 'data'); fs.mkdirSync(data, { recursive: true }); fs.mkdirSync(path.join(home, '.claude', 'projects'), { recursive: true }); const at = new Date(AT(500));
  for (const c of [{ ...old, packed: true }, made, gone, ...more]) { const f = path.join(cx, c.name + (c.packed ? '.zst' : '')); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, c.packed ? zlib.zstdCompressSync(Buffer.from(c.text)) : c.text); fs.utimesSync(f, at, at); } fs.writeFileSync(path.join(cx, 'state_5.sqlite'), 'x'); fs.writeFileSync(path.join(data, 'prefs.json'), JSON.stringify({ mixedChats: false }));
  const threads = [{ ...thread(2), name: 'Production build' }, { ...thread(1), name: 'Funded roles', path: path.join(cx, old.name) }, thread(4), thread(5)]; const log = path.join(home, 'calls.jsonl');
  const script = `const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))}); const fs = require('fs'); const rec = []; const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const until = async (f, what) => { for (let i = 0; i < 400; i += 1) { const v = await f(); if (v) return v; await wait(40); } throw new Error('timed out: ' + what + ' ' + JSON.stringify(rec.filter(([c]) => c === 'sessions').pop() || '').slice(0, 900)); };
    const host = { emit: (c, d) => rec.push([c, d === undefined ? null : JSON.parse(JSON.stringify(d))]), menu() {}, message: async (o) => { rec.push(['(message)', o]); return { response: 0 }; }, saveText: async (n, t) => rec.push(['(saved)', n + '\\n' + t]), pickFolder: async () => null, openExternal() {}, openPath() {}, reveal() {}, notify() {}, attention() {}, setTheme() {}, isLooking: () => false, signIn() {}, restart() {}, clipboard: null, caps: { files: false } };
    const last = (c) => (rec.filter(([x]) => x === c).pop() || [])[1]; const KEY = 'codex:' + ${JSON.stringify(ID(1))}; const hub = createAppHub({ root: ${JSON.stringify(data)}, host, opts: { where: 'desktop', browsers: false } }); hub.start(); (async () => { await hub.handlers.init();
      const l = await until(() => { const s = last('sessions') || []; return s.some((x) => x.key === KEY) && s; }, 'the packed chat in the list'); hub.handlers.open(null, KEY); const v = await until(() => { const x = last('view'); return x && x.key === KEY && x; }, 'the chat opened'); await hub.handlers['export-chat'](null, KEY);
      const found = await until(async () => { const r = await hub.handlers['search-chats'](null, 'marzipan'); return r.ok && r.results.length && r.results.map((x) => x.key); }, 'the search'); return { l: l.map((x) => [x.key.slice(-1), x.title, !!x.archived || !!x.archivedFile]), items: v.items.map((i) => i.text), error: v.error || '', saved: last('(saved)'), found, calls: fs.readFileSync(${JSON.stringify(log)}, 'utf8').split('\\n').filter((x) => x.includes('thread/list')).length }; })().then((r) => r, (e) => ({ threw: String(e && e.stack || e) })).then(async (r) => { hub.shutdown(); await wait(400); process.stdout.write(JSON.stringify(r), () => process.exit(0)); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'none'), APPDATA: path.join(home, 'roaming'), TM_CODEX_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-codex.cjs')}"`, FAKE_CODEX_THREADS: JSON.stringify(threads), TM_FAKE_ARGV_FILE: log, TM_CODEX_LIST_MS: '50' }; delete env.CODEX_HOME;
  try {
    const r = JSON.parse(execFileSync(process.execPath, ['--no-warnings', '-e', script], { env, encoding: 'utf8', windowsHide: true, timeout: 60000 })); assert.equal(r.threw, undefined, r.threw);
    assert.deepEqual(r.l.filter((x) => !x[2]).map((x) => x.slice(0, 2)).sort(), [['1', 'Funded roles'], ['2', 'Production build'], ['4', 'Chat 4'], ['5', 'Chat 5']]); assert.equal(r.error, ''); assert.deepEqual(r.items, ['Find me funded roles abroad', 'Here are three marzipan grants.']); assert.match(r.saved, /^Funded roles\.md[\s\S]*marzipan/); assert.deepEqual(r.found, ['codex:' + ID(1)]); assert.equal(r.calls, 1, 'one question to Codex');
  } finally { for (let i = 0; i < 20; i += 1) { try { fs.rmSync(home, { recursive: true, force: true }); break; } catch { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250); } } } // (the search's own process still holds the folder for a moment)
});
