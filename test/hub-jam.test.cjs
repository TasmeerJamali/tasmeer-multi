// A jam in the real hub (Dec 31, 2026): real chats of the made-up Claude Code and Codex (test/fixtures) in a made-up home, which answer
// from a script. What is real here: starting, naming and waking the chats, the page file, the queue, the tools' bridge, the list.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SRC = path.join(__dirname, '..', 'src'); const OLD = 'claude:0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'; const FIX = path.join(__dirname, 'fixtures');
function clean(dir) { for (let i = 0; i < 12; i += 1) { try { fs.rmSync(dir, { recursive: true, force: true }); return; } catch { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250); } } }
function inChild(replies, body, extra = {}, was = null) { // was: { keep: true } keeps its folders for a second start of the app
  const again = !!(was && was.tmp); const tmp = again ? was.tmp : fs.mkdtempSync(path.join(os.tmpdir(), 'tm-hubjam-')); if (was) was.tmp = tmp; const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data'); const work = path.join(tmp, 'shop');
  if (!again) { fs.cpSync(path.join(FIX, 'home'), home, { recursive: true }); fs.mkdirSync(data, { recursive: true }); fs.mkdirSync(work); fs.writeFileSync(path.join(data, 'prefs.json'), JSON.stringify({ unreadFix1: true, bypassDefaulted: true, mixedChats: false })); }
  fs.writeFileSync(path.join(home, '.claude', '.credentials.json'), '{}'); fs.mkdirSync(path.join(home, '.codex'), { recursive: true }); fs.writeFileSync(path.join(home, '.codex', 'auth.json'), '{}'); const script = path.join(tmp, 'replies.json'); fs.writeFileSync(script, JSON.stringify(replies));
  const code = `
    const fs = require('fs'); const path = require('path'); const { createAppHub } = require(${JSON.stringify(path.join(SRC, 'hub', 'index.js'))}); let rec = []; let menus = [];
    const host = { emit: (ch, d) => rec.push([ch, JSON.parse(JSON.stringify(d === undefined ? null : d))]), menu(t) { menus.push(t); }, message: async () => ({ response: 0 }), saveText: async (n, t) => { rec.push(['(saved)', [n, t]]); }, pickFolder: async () => null, openExternal() {}, openPath: () => '', reveal() {}, notify: (n) => rec.push(['(notify)', { title: n.title, body: n.body }]), attention() {}, setTheme() {}, isLooking: () => false, signIn() {}, restart() {}, clipboard() {}, caps: { files: true }, quit() {} };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const ev = (ch) => rec.filter(([c]) => c === ch).map(([, d]) => d); const DATA = ${JSON.stringify(data)}; const WORK = ${JSON.stringify(work)}; const OLD = ${JSON.stringify(OLD)};
    const until = async (f, what, ms = 25000) => { const t0 = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out waiting for ' + what + ' ' + JSON.stringify(jam()).slice(0, 1500)); await wait(30); } };
    const hub = createAppHub({ root: DATA, host, opts: { where: 'desktop', browsers: false } }); const h = (n, ...a) => hub.handlers[n](null, ...a); const jam = () => (ev('jams').pop() || [])[0] || null; const seat = (n) => jam().seats.find((s) => s.name === n); const listed = (key) => (ev('sessions').pop() || []).find((s) => s.key === key);
    const prompts = () => { try { return fs.readFileSync(${JSON.stringify(script + '.log')}, 'utf8').trim().split('\\n').map((l) => JSON.parse(l)); } catch { return []; } }; const page = () => fs.readFileSync(jam().page, 'utf8');
    hub.start(); (async () => { await h('init'); await wait(300); ${body} })().then((v) => v, (e) => ({ threw: String(e && e.stack || e) })).then(async (v) => { hub.shutdown(); await wait(500); process.stdout.write(JSON.stringify(v === undefined ? null : v), () => process.exit(0)); });`;
  const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: path.join(home, 'AppData', 'Local'), APPDATA: path.join(home, 'AppData', 'Roaming'), TM_CLAUDE_EXE: `node "${path.join(FIX, 'fake-claude.cjs')}"`, TM_CODEX_EXE: `node "${path.join(FIX, 'fake-codex.cjs')}"`, TM_FAKE_HOME_WRITE: '1', TM_FAKE_JAM: script, TM_BG_GRACE_MS: '300', TM_FAKE_STEP_MS: '1500', TM_FREE_MB: '9000', TM_NO_SEARCH: '1', CLAUDE_MULTI_TEST_CONFIRM: '1', ...extra };
  for (const k of Object.keys(env)) if (/^(CLAUDE_CONFIG|CLAUDE_CODE|ANTHROPIC)/.test(k)) delete env[k]; delete env.ELECTRON_RUN_AS_NODE; delete env.CODEX_HOME;
  try { const out = JSON.parse(execFileSync(process.execPath, ['-e', code], { env, encoding: 'utf8', windowsHide: true, timeout: 80000 })); if (out && out.threw) throw new Error(out.threw); return out; }
  finally { if (!(was && was.keep)) clean(tmp); }
}
const make = (seats) => `const made = await h('jam-create', { name: 'Faster shop', folder: WORK, seats: ${JSON.stringify(seats)} }); if (made.error) throw new Error(made.error); h('open', made.key); await wait(100);`;

test('two Claude chats do one job on one page: plan, call, answer, result; both are chats of their own', () => {
  const r = inChild({ 'Claude 1': [['Everybody says that the job is done', 'RESULT\nThe shop loads in 0.4 s.\nJAM: done'], ['The tests are green', 'I joined it and checked it.\nJAM: done'], ['You open.', 'PLAN\n- Claude 2: the tests\n\n@Claude 2 please begin.\nJAM: waiting @Claude 2'], ['', 'Noted.\nJAM: waiting @Claude 2']], 'Claude 2': [['please begin', 'The tests are green. @Claude 1 your turn.\nJAM: done'], ['', 'I read the code.\nJAM: waiting @Claude 1']] },
    `${make([{ accountId: 'main-claude' }, { accountId: 'main-claude', model: 'sonnet', effort: 'low' }])} const sent = await h('send', made.key, 'Make the shop faster.'); await until(() => jam() && jam().state === 'over', 'the end'); await until(() => seat('Claude 2').key.startsWith('claude:') && seat('Claude 1').key.startsWith('claude:'), 'their names'); await h('jam-watch', made.id, ['s1', 's2']); await wait(900);
     const fed = ev('jam-items').filter((x) => x.sid === 's2'); const items = ev('append').filter((x) => x.key === made.key).flatMap((x) => x.items); const row = listed(made.key); const own = listed(seat('Claude 1').key); await h('export-chat', made.key);
     return { sent, page: page(), row: [row.engine, row.title, row.jam.words, row.done, row.jam.engines], own: own && own.seat, items: items.map((p) => [p.by, p.kind]), fed: fed[0] && fed[0].items.map((i) => i.role), prompts: prompts().map((p) => [p.who, p.prompt.length]), notes: ev('(notify)'), prefs: h0(), saved: ev('(saved)')[0][0], view: ev('view').filter((v) => v.key === made.key)[0].engine }; function h0() { return JSON.parse(fs.readFileSync(path.join(DATA, 'jams', made.id, 'jam.json'), 'utf8')).seats.map((s) => [s.name, s.stand, s.model, s.effort]); }`);
  assert.equal(r.sent, 'sent'); assert.match(r.page, /## You, to everyone[\s\S]*Make the shop faster\.[\s\S]*PLAN[\s\S]*The tests are green[\s\S]*I joined it[\s\S]*RESULT/); assert.doesNotMatch(r.page, /JAM:/);
  assert.deepEqual(r.row, ['jam', 'Faster shop', 'Finished', true, ['claude']]); assert.equal(r.own.made, true); assert.equal(r.own.jam, 'Faster shop'); assert.deepEqual(r.items.at(-2), ['s1', 'result']); assert.ok(r.fed.includes('assistant'), JSON.stringify(r.fed));
  assert.deepEqual(r.prefs, [['Claude 1', 'done', '', ''], ['Claude 2', 'done', 'sonnet', 'low']]); assert.equal(r.notes.length, 1, 'one notice for the whole jam: ' + JSON.stringify(r.notes)); assert.match(r.notes[0].body, /Finished\. The shop loads in 0\.4 s/); assert.equal(r.saved, 'Faster shop.md'); assert.equal(r.view, 'jam');
  assert.ok(r.prompts.filter(([w]) => w === 'Claude 2')[1][1] < 1500, 'the introduction comes only once');
});

test('Claude and GPT in one jam: GPT speaks in the middle of its turn through its folder', () => {
  const r = inChild({ 'Claude 1': [['Everybody says that the job is done', 'RESULT\nAll done.\nJAM: done'], ['All of them are green', 'Good work, joined.\nJAM: done'], ['You open.', 'PLAN\n- GPT 1: the tests\n\n@GPT 1 please begin.\nJAM: waiting @GPT 1'], ['', 'Noted.\nJAM: waiting @GPT 1']], 'GPT 1': [['please begin', 'SAY @Claude 1 half of them are green.\nAll of them are green.\nJAM: done'], ['', 'SAY I take the tests.\nI have read it.\nJAM: waiting @Claude 1']] },
    `${make([{ accountId: 'main-claude' }, { accountId: 'main-codex' }])} await h('send', made.key, 'Make the shop faster.'); await until(() => jam() && jam().state === 'over', 'the end'); return { page: page(), left: fs.readdirSync(path.join(DATA, 'jams', made.id, 'say', 's2')), first: prompts().find((p) => p.who === 'GPT 1').prompt.slice(0, 4000) };`);
  assert.match(r.page, /## GPT 1 \|[^\n]*\n\nI take the tests\./); assert.match(r.page, /## GPT 1, to Claude 1[^\n]*\n\n@Claude 1 half of them are green\.[\s\S]*All of them are green\./); assert.deepEqual(r.left, []); assert.match(r.first, /ending in \.md/);
});

// Found by the review of Dec 31, 2026: words you write to a chat in its own window while it works for the jam.
test('what you write to a chat alone while it works for the jam stays between you two, and can be taken back in your own words', () => {
  const r = inChild({ 'Claude 1': [['Your last message stayed in your own chat', 'The job is ready.\nJAM: done'], ['', 'ok.\nJAM: done']], 'Claude 2': [['', 'ok.\nJAM: done']] },
    `${make([{ accountId: 'main-claude' }, { accountId: 'main-claude' }])} await h('send', made.key, '[STEP] do the job', [], ['s1']); await until(() => seat('Claude 1').key.startsWith('claude:'), 'its name'); const key = seat('Claude 1').key; h('open', key); await wait(150);
     const lines = () => (ev('live').filter((x) => x.key === key && x.live).pop() || { live: { said: [] } }).live.said; const one = await h('send', key, 'FIRST THOUGHT, not for the others'); const id = lines()[0].id; const back = await h('take-back', key, id); await wait(100); const left = lines().length;
     const two = await h('send', key, 'PRIVATE: my number is 12345'); const row = lines()[0]; await until(() => prompts().some((p) => /Your last message stayed/.test(p.prompt)), 'the question for the page'); await until(() => !jam().seats.some((s) => s.stand === 'working'), 'the end'); await wait(200);
     const all = fs.readdirSync(path.join(process.env.USERPROFILE, '.claude', 'projects'), { recursive: true }).map(String); const file = fs.readFileSync(path.join(process.env.USERPROFILE, '.claude', 'projects', all.find((f) => f.endsWith(key.split(':')[1] + '.jsonl'))), 'utf8'); return { one, back, left, two, show: row.show, sent: row.text, page: page(), file: /12345/.test(file), taken: /FIRST THOUGHT/.test(file), stand: seat('Claude 1').stand, turns: prompts().filter((p) => p.who === 'Claude 1').length }; `, { TM_FAKE_STEP_MS: '3000' });
  assert.equal(r.one, 'sent-in'); assert.equal(r.back, 'FIRST THOUGHT, not for the others', 'your words come back, not what the app put around them'); assert.equal(r.left, 0); assert.equal(r.two, 'sent-in'); assert.equal(r.show, 'PRIVATE: my number is 12345'); assert.match(r.sent, /writes to you alone, in the middle of your work/);
  assert.equal(r.file, true, 'it did get them'); assert.equal(r.taken, false); assert.doesNotMatch(r.page, /12345|STEP DONE|FIRST THOUGHT/, 'nothing of it is on the page'); assert.match(r.page, /The job is ready\./); assert.equal(r.stand, 'done');
});

test('a turn that waits in its chat (helpers with other settings still work there) goes away when the jam stops, and comes when it goes on', () => {
  const r = inChild({ 'Claude 1': [['SECONDTASK', 'I did the second task.\nJAM: done'], ['', 'ok.\nJAM: done']], 'Claude 2': [['', 'ok.\nJAM: done']] },
    `${make([{ accountId: 'main-claude', model: 'sonnet' }, { accountId: 'main-claude' }])} await h('send', made.key, '[BG] start', [], ['s1']); await until(() => seat('Claude 1').key.startsWith('claude:') && /LAUNCHED/.test(page()), 'the helper'); const key = seat('Claude 1').key; await h('set-prefs', key, { model: '' });
     const waits = () => (ev('queue').filter((q) => q.key === key).pop() || { items: [] }).items; await h('send', made.key, 'SECONDTASK please', [], ['s1']); await until(() => waits().length, 'the row'); const row = waits()[0]; const before = prompts().length; await h('jam-go', made.id, false); await wait(200); const afterStop = [waits().length, jam().state, seat('Claude 1').stand];
     await until(() => { const l = ev('agent-live').filter((x) => x.key === key).pop(); return l && !l.tasks.length; }, 'the end of the helper'); await wait(1500); const ran = prompts().length - before; await h('jam-go', made.id, true); await until(() => /I did the second task/.test(page()), 'the second task'); return { jam: row.jam, afterStop, ran, last: prompts().filter((p) => p.who === 'Claude 1' && /SECONDTASK/.test(p.prompt)).pop().prompt }; `, { TM_FAKE_HELPER_MS: '9000' });
  assert.equal(r.jam, 'Faster shop', 'the row says where it comes from'); assert.deepEqual(r.afterStop, [0, 'paused', 'stopped']); assert.equal(r.ran, 0, 'nothing started after Stop'); assert.match(r.last, /SECONDTASK please/, 'your message comes with the next turn'); // (the helper works long enough for a busy PC to get to Stop before it ends)
});

test('a turn that waits in its chat, taken out by you: nothing lands in your box, it says what it waits for, and your next message brings both', () => {
  const r = inChild({ 'Claude 1': [['SECONDTASK', 'I did the second task.\nJAM: done'], ['', 'ok.\nJAM: done']], 'Claude 2': [['', 'ok.\nJAM: done']] },
    `${make([{ accountId: 'main-claude', model: 'sonnet' }, { accountId: 'main-claude' }])} await h('send', made.key, '[BG] start', [], ['s1']); await until(() => seat('Claude 1').key.startsWith('claude:') && /LAUNCHED/.test(page()), 'the helper'); const key = seat('Claude 1').key; await h('set-prefs', key, { model: '' });
     const waits = () => (ev('queue').filter((q) => q.key === key).pop() || { items: [] }).items; await h('send', made.key, 'SECONDTASK please', [], ['s1']); await until(() => waits().length, 'the row'); const given = await h('unqueue', key, waits()[0].id); await wait(200); const dropped = [waits().length, seat('Claude 1').stand];
     await h('send', made.key, 'SECONDTASK again', [], ['s1']); await wait(300); const why = seat('Claude 1').why; await until(() => /I did the second task/.test(page()), 'the second task'); return { given, dropped, why, last: prompts().filter((p) => p.who === 'Claude 1' && /SECONDTASK/.test(p.prompt)).pop().prompt }; `, { TM_FAKE_HELPER_MS: '9000' });
  assert.equal(r.given, ''); assert.deepEqual(r.dropped, [0, 'stopped']); assert.match(r.why, /helpers/); assert.doesNotMatch(r.why, /another app/); assert.match(r.last, /SECONDTASK please[\s\S]*SECONDTASK again/);
});

test('a chat of a jam asks for your OK: one notice, from the jam, and the jam shows it until you have answered', () => {
  const r = inChild({ 'Claude 1': [['', 'ok.\nJAM: done']], 'Claude 2': [['', 'ok.\nJAM: done']] }, `${make([{ accountId: 'main-claude', mode: 'edit' }, { accountId: 'main-claude' }])} await h('send', made.key, '[PERM] do it', [], ['s1']); const asks = await until(() => seat('Claude 1').asks, 'the question'); await wait(300);
     const words = jam().words; const l = ev('live').filter((x) => x.live && x.live.ask).pop(); await h('answer', l.key, l.live.ask.id, { decision: 'allow' }); await until(() => !seat('Claude 1').asks, 'the answer'); await until(() => /PERM allow/.test(page()), 'the end'); return { asks, words, notes: ev('(notify)').filter((n) => /asks/.test(n.body)) }; `);
  assert.match(r.asks, /Bash/); assert.match(r.words, /1 waits for you/); assert.equal(r.notes.length, 1, JSON.stringify(r.notes)); assert.equal(r.notes[0].title, 'Faster shop'); assert.match(r.notes[0].body, /Claude 1 asks: May it use Bash/);
});

test('a jam in a repository without a commit: no copies can be made there, so they work in its folder', () => {
  const r = inChild({ 'Claude 1': [['', 'ok.\nJAM: done']], 'Claude 2': [['', 'ok.\nJAM: done']] }, `require('child_process').execFileSync('git', ['init', '-q'], { cwd: WORK, windowsHide: true }); const there = await h('jam-folder', WORK); const made = await h('jam-create', { name: 'Faster shop', folder: WORK, own: true, seats: [{ accountId: 'main-claude' }, { accountId: 'main-claude' }] }); h('open', made.key); await wait(100);
     await h('send', made.key, 'Do it.'); await until(() => jam().state === 'over', 'the end'); return { there, page: page(), folders: jam().seats.map((s) => s.folder === WORK) }; `);
  assert.equal(r.there.there, true); assert.equal(r.there.repo, false, 'the switch for own copies is not offered'); assert.doesNotMatch(r.page, /stopped/); assert.deepEqual(r.folders, [true, true]);
});

for (const [how, code] of [['closed', 'hub.closing();'], ['restarted for an update', "await h('restart', false);"]]) test('the app is ' + how + ' in the middle of a jam: open again, the ones at work carry on by themselves', () => {
  const was = { keep: true }; const one = inChild({ 'Claude 1': [['', 'ok.\nJAM: done']], 'Claude 2': [['', 'ok.\nJAM: done']] }, `${make([{ accountId: 'main-claude' }, { accountId: 'main-claude' }])} await h('send', made.key, '[STEP] do the job', [], ['s1']); await until(() => seat('Claude 1').key.startsWith('claude:'), 'its name'); const key = seat('Claude 1').key; ${code} await wait(200); return { key }; `, { TM_FAKE_STEP_MS: '6000' }, was); was.keep = false;
  const two = inChild({ 'Claude 1': [['app was closed', 'I went on, and it is ready.\nJAM: done']], 'Claude 2': [['', 'ok.\nJAM: done']] }, `await until(() => jam() && jam().state === 'over', 'the end'); return { page: page(), key: seat('Claude 1').key }; `, {}, was);
  assert.match(two.page, /I went on, and it is ready\./); assert.doesNotMatch(two.page, /stopped/); assert.equal(two.key, one.key, 'the same chat');
});

test('Send now to a chat that cannot be joined: it answers you, then goes on with its part by itself', () => {
  const r = inChild({ 'GPT 1': [['cut your last turn', 'My part is ready.\nJAM: done'], ['do your part', 'Never said.\nJAM: done']], 'Claude 1': [['', 'ok.\nJAM: done']] },
    `${make([{ accountId: 'main-codex' }, { accountId: 'main-claude' }])} await h('send', made.key, 'Please do your part.', [], ['s1']); await until(() => seat('GPT 1').key.startsWith('codex:'), 'its name'); const key = seat('GPT 1').key; h('open', key); await wait(300); const how = await h('send-now', key, 'What is 2 plus 2?');
     await until(() => /My part is ready/.test(page()), 'its part'); await wait(300); return { how, page: page(), stand: seat('GPT 1').stand, asked: prompts().filter((p) => p.who === 'GPT 1').length }; `, { FAKE_CODEX_NO_SERVER: '1', FAKE_CODEX_EXEC_MS: '2500' });
  assert.equal(r.how, 'stopping'); assert.equal(r.stand, 'done'); assert.doesNotMatch(r.page, /Never said|2 plus 2/); assert.match(r.page, /My part is ready\./);
});

test('a chat from the list joins; what you write in its own window knows the page and stays there; menus lead both ways', () => {
  const r = inChild({ 'Claude 1': [['Everybody says that the job is done', 'RESULT\nWe met.\nJAM: done'], ['', 'Hello from the new one.\nJAM: done']], 'Plan the garden shed build': [['', 'It is all fine.']] },
    `${make([{ accountId: 'main-claude' }, { key: OLD }])} const name = jam().seats[1].name; await h('send', made.key, 'Say hello.', [], ['s1']); await until(() => jam().state !== 'on' || jam().seats[0].stand === 'done', 'the hello'); await wait(200);
     h('open', OLD); await wait(100); await h('send', OLD, 'What is new?'); const live = await until(() => ev('live').filter((x) => x.key === OLD && x.live).pop(), 'its answer'); await until(() => !ev('live').filter((x) => x.key === OLD).pop().live, 'the end of it'); const answer = prompts().filter((p) => p.who === name).map((p) => p.prompt).join('=====');
     const posts = page().split('## ').length; h('chat-menu', OLD); const chatM = menus.pop().map((m) => m.label); h('chat-menu', made.key); const jamM = menus.pop().map((m) => m.label); await h('jam-seat-remove', made.id, 's2'); await wait(200); const out = listed(OLD).seat || null;
     await h('delete-chat', made.key); await wait(300); return { name, typed: live.live.user, answer, posts, chatM, jamM, out, gone: !listed(made.key), kept: !!listed(jamKey) , folder: fs.existsSync(path.join(DATA, 'jams', made.id)) };`.replace('const name = jam()', 'let jamKey = ""; const name = jam()').replace("await h('delete-chat'", "jamKey = seat('Claude 1').key; await h('delete-chat'"));
  assert.ok(r.name && r.name !== 'Claude 2', r.name); assert.equal(r.typed, 'What is new?', 'the window shows your words, not the page'); assert.match(r.answer, /Hello from the new one/, 'it was told what is on the page: ' + r.answer.length + ' ' + r.answer.slice(0, 300) + ' ... ' + r.answer.slice(-700)); assert.match(r.answer, /What is new\?$/); assert.doesNotMatch(r.answer, /=====/, 'nobody else woke it'); assert.equal(r.posts, 3, 'its answer is not on the page');
  assert.ok(r.chatM.some((l) => /Back to the jam "Faster shop"/.test(l || '')), JSON.stringify(r.chatM)); assert.ok(r.jamM.includes('Delete the jam...')); assert.equal(r.out, null); assert.equal(r.gone, true); assert.equal(r.kept, true, 'the chats stay'); assert.equal(r.folder, false);
});
