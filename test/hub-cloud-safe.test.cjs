// Nothing is lost and nothing wrong is said when a chat goes to Claude's cloud (Dec 29, 2026; src/cloudhub.js): what a fresh reader of the code
// found, one test each. The way there and back itself: test/hub-cloud.test.cjs. The made-up world: test/helpers/hub-cloud.cjs.
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { world, inHub, clean, skip, KEY } = require('./helpers/hub-cloud.cjs');
const life = async (t, o, body, extra) => { const w = world(o); t.after(() => clean(w.tmp)); return inHub(w, body, extra); };
const GO = "call('open', KEY); await call('place-cloud', KEY, {});";

describe('nothing is lost, nothing wrong is said', { concurrency: 3, skip }, () => {
  test('back while the session cannot be read: it stays there and says so; later it comes back with everything it wrote', async (t) => {
    const r = await life(t, {}, `${GO} await call('send', KEY, 'Do it [CHANGE]'); await done(); process.env.FAKE_CLOUD_FAIL = 'read'; const no = await call('place-pc', KEY, {}); const still = place().place; const a = fs.readFileSync(path.join(REPO, 'a.txt'), 'utf8'); process.env.FAKE_CLOUD_FAIL = ''; const yes = await call('place-pc', KEY, {}); return { no, still, a, yes, after: fs.readFileSync(path.join(REPO, 'a.txt'), 'utf8') };`);
    assert.match(r.no.error, /nobody knows what it changed/); assert.deepEqual([r.no.canSkip, r.still, r.a, r.yes.ok], [true, 'cloud', 'one\ntwo, not committed\n', true]); assert.match(r.after, /from the cloud/);
  });

  test('two chats of one project at the same moment: one after the other, each with the right state', async (t) => {
    const r = await life(t, { two: true }, `call('open', KEY); const m = await Promise.all([call('place-cloud', KEY, {}), call('place-cloud', KEY2, {})]); const s = await Promise.all([call('send', KEY, 'One [CHANGE]'), call('send', KEY2, 'Two [CHANGE]')]); await done(); await done('the other', KEY2); const starts = calls().filter((c) => c.start); return { m, s, texts: starts.map((c) => [/slow/.test(c.text), /ugly/.test(c.text)]), files: starts.map((c) => fs.readFileSync(path.join(CLOUD, 'vm-' + c.start, 'a.txt'), 'utf8')) };`, { FAKE_CLOUD_SLOW: '1200' });
    assert.deepEqual(r.s, ['sent', 'sent']); assert.deepEqual(r.texts.map((x) => x.join()).sort(), ['false,true', 'true,false']); assert.deepEqual(r.files, Array(2).fill('one\ntwo, not committed\nfrom the cloud\n'));
  });

  test('a long piece of work nobody looked at: every step and the answer are there after it came back', async (t) => {
    const w = world(); t.after(() => clean(w.tmp)); await inHub(w, `${GO} await call('send', KEY, 'Go [WORK 1500]'); hub.closing(); hub.shutdown(); return { kill: true };`); const id = fs.readdirSync(w.cloud).find((f) => /^session_.*\.json$/.test(f)); const s = JSON.parse(fs.readFileSync(path.join(w.cloud, id), 'utf8')); const end = s.events.pop(); const now = Date.now(); for (const e of s.events) e.at = Math.min(e.at, now); for (let i = 0; i < 150; i += 1) s.events.push({ id: 'm' + i, at: now, label: 'Claude calls Read', text: JSON.stringify({ file_path: '/x/' + i }) }); s.events.push({ id: 'last', at: now, label: 'Claude', text: 'All 150 looked at.' }, { ...end, at: now }); fs.writeFileSync(path.join(w.cloud, id), JSON.stringify(s));
    const r = await inHub(w, `call('open', KEY); await done('its end'); const back = await call('place-pc', KEY, {}); return { back, reads: shown().filter((x) => /^tool: Read/.test(x)).length, last: shown().filter((x) => /^assistant/.test(x)).pop() };`); assert.equal(r.back.ok, true, JSON.stringify(r.back)); assert.equal(r.reads, 150); assert.equal(r.last, 'assistant: All 150 looked at.');
  });

  test('Stop while it is being moved: the words are not lost, nothing works on unseen, the next message goes to one session', async (t) => {
    const r = await life(t, {}, `${GO} const p = call('send', KEY, 'First words'); await until(() => live() && /Starting in/.test(live().setup), 'the start'); call('stop', KEY); const q = call('send', KEY, 'Second words'); const first = await p; const second = await q; await until(() => shown().some((x) => /CLOUD\\(default\\): Second words/.test(x)), 'the second answer'); await done(); await wait(600); const store = JSON.parse(fs.readFileSync(path.join(DATA, 'cloud-chats.json'), 'utf8')).chats[KEY];
      return { first, second, starts: calls().filter((c) => c.start).length, stops: calls().filter((c) => /pressed Stop/.test(c.text || '')).length, shown: shown(), working: store.working, live: live() };`, { FAKE_CLOUD_SLOW: '1500' });
    assert.deepEqual([r.first, r.second, r.starts, r.stops], ['sent', 'sent', 1, 1], 'the session had the first words already: it is asked to stop'); assert.ok(r.shown.includes('user: First words')); assert.deepEqual([r.working, r.live], [0, null]);
  });

  test('Stop before anything was sent: a waiting message and the first one of a new chat come back beside the box', async (t) => {
    const r = await life(t, { two: true }, `call('open', KEY2); await call('place-cloud', KEY2, {}); call('send', KEY2, 'Blocks the folder'); await until(() => live(KEY2) && /Starting in/.test(live(KEY2).setup), 'the first start'); call('open', 'new'); await call('set-prefs', 'new', { cwd: REPO }); await call('place-cloud', 'new', {}); const s = await call('send', 'new', 'Do not lose me'); const K3 = ev('select').pop(); await until(() => live(K3) && /Waits for another/.test(live(K3).setup), 'it waits'); call('stop', K3); await until(() => (ev('stash').filter((x) => x.key === K3).pop() || { items: [] }).items.length, 'the words'); const st = ev('stash').filter((x) => x.key === K3).pop(); await done('the first', KEY2); return { s, label: st.items[0].label, starts: calls().filter((c) => c.start).length };`, { FAKE_CLOUD_SLOW: '1500' });
    assert.equal(r.s, 'sent'); assert.match(r.label, /Do not lose me/); assert.equal(r.starts, 1);
  });

  test('another account answers: the files come home first; what changed on both sides is merged here before anything goes on', async (t) => {
    const r = await life(t, { login: true, prefs: { accounts: [{ id: 'main-claude', engine: 'claude', name: 'Claude', main: true }, { id: 'c-two', engine: 'claude', name: 'Claude two' }] } }, `${GO} await call('send', KEY, 'Do it [CHANGE]'); await done(); await call('set-prefs', KEY, { accountId: 'c-two' }); await call('send', KEY, 'Go on'); await until(() => shown().some((x) => /CLOUD\\(default\\): Go on/.test(x)), 'the new session'); await done(); const file = fs.readFileSync(path.join(REPO, 'a.txt'), 'utf8'); const note = shown().find((x) => /Another account answers now/.test(x)); await call('send', KEY, 'More [CHANGE]'); await done(); fs.writeFileSync(path.join(REPO, 'a.txt'), 'mine\\n'); await call('set-prefs', KEY, { accountId: 'main-claude' }); const no = await call('send', KEY, 'And now'); const err = ev('live').filter((x) => x.live && x.live.error).pop().live.error; const p = place().place; const again = await call('place-cloud', KEY, {}); return { file, note, no, err, p, again, starts: calls().filter((c) => c.start).length };`);
    assert.match(r.file, /from the cloud/); assert.match(r.note, /2 files the old one changed are in/); assert.equal(r.no, 'refused'); assert.match(r.err, /back on this PC: 1 file changed here and in the cloud/); assert.equal(r.p, 'pc'); assert.match(r.again.error, /not merged yet: a\.txt/); assert.equal(r.starts, 2);
  });

  test('a chat without a project: what it made gets a new folder every time', async (t) => {
    const r = await life(t, {}, `const trip = async () => { await call('place-cloud', KEY, { project: '' }); await call('send', KEY, 'Make it [CHANGE]'); await done(); await call('place-pc', KEY, {}); return shown().pop(); }; call('open', KEY); const a = await trip(); const f = path.join(require('os').homedir(), 'Tasmeer Multi', 'Fix the shop', 'made', 'new.txt'); fs.writeFileSync(f, 'my edit'); const b = await trip(); return { a, b, mine: fs.readFileSync(f, 'utf8') };`); assert.match(r.a, /Fix the shop: a\.txt|Fix the shop: made/); assert.match(r.b, /Fix the shop \(2\)/); assert.equal(r.mine, 'my edit');
  });

  test('Stop while the files are fetched: what the app had asked for is never shown, and your next words are', async (t) => {
    const r = await life(t, {}, `${GO} await call('send', KEY, 'Do it [CHANGE]'); await done(); const p = call('place-pc', KEY, {}); await until(() => calls().some((c) => /moves this chat back/.test(c.text || '')), 'the request'); call('stop', KEY); const back = await p; const n = shown().length; await call('send', KEY, 'Still there?'); await until(() => shown().some((x) => /CLOUD\\(default\\): Still there/.test(x)), 'the answer'); await done(); return { back, place: place().place, rest: shown().slice(n) };`);
    assert.match(r.back.error, /You stopped it/); assert.equal(r.place, 'cloud'); assert.deepEqual(r.rest, ['user: Still there?', 'assistant: CLOUD(default): Still there?']);
  });

  test('a copy of its files comes here by itself when it rests; coming back then asks for nothing', async (t) => {
    const r = await life(t, {}, `${GO} await call('send', KEY, 'Do it [CHANGE]'); await done(); await until(() => calls().filter((c) => /moves this chat back/.test(c.text || '')).length === 1, 'the copy'); await until(async () => (await call('place-info', KEY)).safeAt, 'it is here'); const before = shown(); const back = await call('place-pc', KEY, {}); return { back, asks: calls().filter((c) => /moves this chat back/.test(c.text || '')).length, a: fs.readFileSync(path.join(REPO, 'a.txt'), 'utf8'), hidden: !before.some((x) => /TM-FILES|cat$/.test(x)) };`, { TM_CLOUD_SAFE_MS: '600' });
    assert.deepEqual([r.back.ok, r.asks, r.hidden], [true, 1, true]); assert.match(r.a, /from the cloud/);
  });

  test('its session is gone for good: the copy that came here by itself is offered, and used', async (t) => {
    const r = await life(t, {}, `${GO} await call('send', KEY, 'Do it [CHANGE]'); await done(); await until(async () => (await call('place-info', KEY)).safeAt, 'the copy'); fs.unlinkSync(path.join(CLOUD, calls().find((c) => c.start).start + '.json')); const no = await call('place-pc', KEY, {}); const yes = await call('place-pc', KEY, { files: false }); return { no, yes, place: place().place, a: fs.readFileSync(path.join(REPO, 'a.txt'), 'utf8'), note: shown().pop() };`, { TM_CLOUD_SAFE_MS: '600' });
    assert.match(r.no.error, /could not be read/); assert.ok(r.no.canSkip && r.no.safeAt); assert.deepEqual([r.yes.ok, r.place], [true, 'pc']); assert.match(r.a, /from the cloud/); assert.match(r.note, /with the copy of its files from/);
  });

  test('it is busy with a turn of its own when the app asks for the files: that turn is shown, the request is not, and the files come', async (t) => {
    const r = await life(t, {}, `${GO} await call('send', KEY, 'Do it [CHANGE]'); await done(); await wait(1200); const f = path.join(CLOUD, calls().find((c) => c.start).start + '.json'); const s = JSON.parse(fs.readFileSync(f, 'utf8')); const n = Date.now(); s.events.push({ id: 'o1', at: n + 2500, label: 'Claude', text: 'My own turn.' }, { id: 'o2', at: n + 2501, label: 'turn ended', text: '' }); s.free = n + 2600; fs.writeFileSync(f, JSON.stringify(s)); const back = await call('place-pc', KEY, {}); return { back, a: fs.readFileSync(path.join(REPO, 'a.txt'), 'utf8'), shown: shown() };`);
    assert.equal(r.back.ok, true, JSON.stringify(r.back)); assert.match(r.a, /from the cloud/); assert.ok(r.shown.includes('assistant: My own turn.'), JSON.stringify(r.shown)); assert.ok(!r.shown.some((x) => /TM-FILES|moves this chat|: done$|tool: Bash/.test(x)), JSON.stringify(r.shown));
  });

  test('Stop while it comes back; Stop twice and then back; "Ask only" while it works', async (t) => {
    const r = await life(t, {}, `${GO} await call('send', KEY, 'Do it [CHANGE]'); await done(); await until(async () => (await call('place-info', KEY)).safeAt, 'the copy'); const p = call('place-pc', KEY, {}); await until(() => live() && /Reading what/.test(live().setup), 'the way back'); call('stop', KEY); const no = await p; const still = place().place; const a0 = fs.readFileSync(path.join(REPO, 'a.txt'), 'utf8');
      await call('send', KEY, 'Long [WORK 3000]'); await until(() => live() && live().steps, 'a step'); await call('set-prefs', KEY, { mode: 'ask' }); await call('send', KEY, 'only look'); await until(() => calls().some((c) => /only look/.test(c.text || '')), 'it is sent'); const told = calls().filter((c) => /only look/.test(c.text || '')).pop().text; call('stop', KEY); await wait(100); call('stop', KEY); await done('watching ends'); const yes = await call('place-pc', KEY, {}); return { no, still, a0, told, yes, a: fs.readFileSync(path.join(REPO, 'a.txt'), 'utf8'), shown: shown() };`, { TM_CLOUD_SAFE_MS: '600' });
    assert.match(r.no.error, /You stopped it/); assert.equal(r.still, 'cloud'); assert.ok(!/from the cloud/.test(r.a0)); assert.match(r.told, /^\[Tasmeer Multi: the user set this chat to "Ask only"/); assert.equal(r.yes.ok, true, JSON.stringify(r.yes)); assert.match(r.a, /from the cloud/); assert.ok(r.shown.some((x) => /CLOUD\(default\): Long/.test(x)), 'what it still wrote is shown: ' + JSON.stringify(r.shown)); assert.ok(!r.shown.some((x) => /tm-files|TM-FILES|: done$/.test(x)));
  });

  test('two chats of one project come back at the same moment: nothing of either is written over', async (t) => {
    const r = await life(t, { two: true }, `call('open', KEY); await call('place-cloud', KEY, {}); await call('place-cloud', KEY2, {}); await Promise.all([call('send', KEY, 'One [CHANGE]'), call('send', KEY2, 'Two [CHANGE]')]); await done(); await done('the other', KEY2); const vm = path.join(CLOUD, 'vm-' + calls().filter((c) => c.start)[1].start); fs.writeFileSync(path.join(vm, 'a.txt'), 'one\\ntwo, not committed\\nthe other one\\n'); const b = await Promise.all([call('place-pc', KEY, {}), call('place-pc', KEY2, {})]); return { b, a: fs.readFileSync(path.join(REPO, 'a.txt'), 'utf8') };`);
    assert.deepEqual(r.b.map((x) => x.ok), [true, true]); assert.deepEqual(r.b.map((x) => x.files.both).sort(), [0, 1], JSON.stringify(r.b)); assert.match(r.a, /from the cloud|the other one/);
  });

  test('deleted while it is on its way: its session is told to stop, and nothing of the chat is left here', async (t) => {
    const r = await life(t, {}, `${GO} const p = call('send', KEY, 'First words'); await until(() => live() && /Starting in/.test(live().setup), 'the start'); call('stop', KEY); process.env.CLAUDE_MULTI_TEST_CONFIRM = '1'; await call('delete-chat', KEY); await p; await until(() => calls().some((c) => /pressed Stop/.test(c.text || '')), 'the word to stop'); await wait(300); const st = fs.existsSync(path.join(DATA, 'cloud-chats.json')) ? JSON.parse(fs.readFileSync(path.join(DATA, 'cloud-chats.json'), 'utf8')).chats : {}; return { left: Object.keys(st), files: fs.existsSync(path.join(DATA, 'cloud-chats')) ? fs.readdirSync(path.join(DATA, 'cloud-chats')) : [] };`, { FAKE_CLOUD_SLOW: '1500' }); assert.deepEqual(r, { left: [], files: [] });
  });

  test('its login is gone: it does not say "working" for ever; "Ask only" is told; GPT stays GPT on a new chat', async (t) => {
    const r = await life(t, { login: true, prefs: { accounts: [{ id: 'main-claude', engine: 'claude', name: 'Claude', main: true }, { id: 'main-codex', engine: 'codex', name: 'Codex', main: true }, { id: 'c-two', engine: 'claude', name: 'Claude two' }], chat: { [KEY]: { accountId: 'c-two', mode: 'full' } } } }, `${GO} await call('send', KEY, 'Go [WORK 60000]'); await until(() => live() && live().steps, 'a step'); const cred = path.join(DATA, 'accounts', 'claude', 'c-two', '.credentials.json'); fs.renameSync(cred, cred + '.away'); await done('the end of watching'); const err = ev('live').filter((x) => x.live && x.live.error).pop().live.error; fs.renameSync(cred + '.away', cred); const s = JSON.parse(fs.readFileSync(path.join(CLOUD, calls().find((c) => c.start).start + '.json'), 'utf8')); s.free = 0; s.events = s.events.filter((e) => e.at <= Date.now()); fs.writeFileSync(path.join(CLOUD, s.id + '.json'), JSON.stringify(s));
      await call('set-prefs', KEY, { mode: 'ask' }); await call('send', KEY, 'What is this?'); await done(); const said = calls().filter((c) => c.sent).pop().text; call('open', 'new'); await call('place-cloud', 'new', { always: true }); await call('set-prefs', 'new', { accountId: 'main-codex' }); const gpt = place('new'); await call('set-prefs', 'new', { accountId: 'c-two', projectId: 'p1' }); const lead = place('new'); return { lead, err, said, shown: shown().filter((x) => /What is this/.test(x)), gpt };`);
    assert.match(r.err, /not signed in/); assert.match(r.said, /^\[Tasmeer Multi: the user set this chat to "Ask only"[\s\S]*What is this\?$/); assert.ok(r.shown.includes('user: What is this?')); assert.deepEqual([r.gpt.can, r.lead.can], [false, false]);
  });

  test('GPT picked for a chat that is there: it says that GPT answers here only, the words come back, nothing goes to the cloud', async (t) => {
    const r = await life(t, { prefs: { accounts: [{ id: 'main-claude', engine: 'claude', name: 'Claude', main: true }, { id: 'main-codex', engine: 'codex', name: 'Codex', main: true }] } }, `call('open', 'new'); await call('set-prefs', 'new', { cwd: REPO }); await call('place-cloud', 'new', {}); await call('send', 'new', 'Hello'); K0 = ev('select').pop(); await done('the first', K0); const n = calls().length; await call('set-prefs', K0, { accountId: 'main-codex' }); const s = await call('send', K0, 'You, GPT'); return { s, err: ev('live').filter((x) => x.live && x.live.error).pop().live.error, more: calls().length - n };`); assert.equal(r.s, 'refused'); assert.match(r.err, /answers only on this PC/); assert.equal(r.more, 0);
  });

  test('a reply that moves in the middle is not "finished", and a fork knows what happened in the cloud', async (t) => {
    const r = await life(t, {}, `call('open', KEY); call('send', KEY, '[STEP] long'); await until(() => live() && live().steps, 'a step'); await call('place-cloud', KEY, {}); const early = ev('(notify)').length; await until(() => shown().some((x) => /carried on/.test(x)), 'it carries on'); await done(); const notes = ev('(notify)').length; const f = await call('fork-chat', KEY); await until(() => ev('view').some((v) => v.key === f.key), 'the fork'); const fork = shown(f.key); K0 = f.key; await call('send', f.key, 'You know?'); await until(() => shown(f.key).some((x) => /^assistant: ANSWER/.test(x)), 'the answer here'); return { early, notes, f, fork, told: argvs().length, heard: /went on in Claude/.test(shown(f.key).join(' ')) };`);
    assert.deepEqual([r.early, r.notes], [0, 1]); assert.ok(r.fork.some((x) => /carried on/.test(x)), JSON.stringify(r.fork)); assert.equal(r.heard, true, 'the fork was told (the stand-in repeats what it was given)');
  });

  test('two answers for two messages: "finished" is said once, after the second', async (t) => {
    const r = await life(t, {}, `${GO} await call('send', KEY, 'One [WORK 1800]'); await until(() => live() && live().steps, 'a step'); await call('send', KEY, 'Two'); await done(); const at = shown(); await wait(1500); return { at, notes: ev('(notify)').length };`); assert.equal(r.at.filter((x) => /CLOUD\(/.test(x)).length, 2, JSON.stringify(r.at)); assert.equal(r.notes, 1);
  });

  test('closed while the long chat is on its way: the session that never got it is not used', async (t) => {
    const w = world({ long: 40 }); t.after(() => clean(w.tmp)); const one = await inHub(w, `${GO} process.env.FAKE_CLOUD_FAIL = 'send'; const s = await call('send', KEY, 'Hello'); const r = JSON.parse(fs.readFileSync(path.join(DATA, 'cloud-chats.json'), 'utf8')).chats[KEY]; process.env.FAKE_CLOUD_FAIL = ''; const again = await call('send', KEY, 'Hello'); return { s, id: r.id, again, starts: calls().filter((c) => c.start).length, whole: /Part 39/.test((calls().filter((c) => c.sent).pop() || {}).text || '') };`); assert.deepEqual(one, { s: 'refused', id: '', again: 'sent', starts: 2, whole: true }); assert.ok(KEY);
  });
});
