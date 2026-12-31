// A jam, the hub's side (Dec 31, 2026; src/jamhub.js) in a made-up world: chats and accounts are stand-ins that record what they were
// asked to do. The rules themselves are tested in jams.test.cjs, the real hub in hub-jam.test.cjs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createJams } = require('../src/jams.js');
const { createJamHub } = require('../src/jamhub.js');

const tick = (ms = 5) => new Promise((r) => { setTimeout(() => setTimeout(r, 0), ms); }); // (two steps: on a busy PC a 5 ms timer can come before one of 0 ms)
const ACCTS = { a1: { id: 'a1', engine: 'claude' }, a2: { id: 'a2', engine: 'claude' }, c1: { id: 'c1', engine: 'codex' }, g1: { id: 'g1', engine: 'antigravity' } };
function world({ seats, free = 9000, ...more } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-jamhub-')); let n = 0;
  const w = { t: 1e12, dir, handlers: {}, sent: [], runs: new Map(), started: [], notes: [], free, repo: false, copies: [], ticks: [], into: [], canSay: new Set(['claude']), looking: false, prefs: {}, chats: { 'claude:old': { key: 'claude:old', engine: 'claude', cwd: dir, title: 'Shop design' } }, marks: [], stopped: [], feedAsked: [], queue: {} };
  w.store = createJams({ dir: () => dir, now: () => (w.t += 1000) });
  w.d = { store: w.store, now: () => w.t, send: (c, x) => w.sent.push([c, JSON.parse(JSON.stringify(x === undefined ? null : x))]), handle: (c, f) => { w.handlers[c] = (...a) => f(null, ...a); }, every: (f, ms) => w.ticks.push([ms, f]), log() {},
    startRun(key, prompt, opts) {
      if (w.refuse) return { error: w.refuse }; if (w.wouldQueue === key) { (w.queue[key] = w.queue[key] || []).push(opts.jam.jid); return { queued: true }; } const acct = ACCTS[opts.newChat ? opts.newChat.accountId : (w.prefs[key] || {}).accountId || 'a1']; const real = key.startsWith('new:') ? `${acct.engine}:n${n += 1}` : key;
      const entry = { key: real, prompt, opts, acct, live: { steps: 0, startedAt: w.t }, reply: '', jam: opts.jam || null, done: false }; if (opts.newChat) w.chats[real] = { key: real, engine: acct.engine, cwd: opts.newChat.cwd, title: opts.newChat.title };
      w.runs.set(real, entry); w.started.push(entry); w.hub.onRunStart(entry); if (opts.newChat) { entry.sid = 'x'; if (!w.slowNames) setTimeout(() => w.hub.named(entry, real), 0); } return { entry };
    },
    runOf: (k) => w.runs.get(k) || null, busyElsewhere: (k) => w.elsewhere === k, queued: (k) => (w.queue[k] || []).length, dropQueued: (k, jid) => { const q = w.queue[k] || []; w.queue[k] = q.filter((x) => x !== jid); return q.length !== w.queue[k].length; }, stopEntry: (e) => { w.stopped.push(e.key); setTimeout(() => w.end(e, { error: 'Stopped.' }), 0); },
    sayInto: (e, text) => { if (!w.canSay.has(e.acct.engine) || e.done) return null; w.into.push([e.key, text]); return 'm' + w.into.length; },
    account: (r) => ACCTS[r] || null, label: (a) => a.id + '@example.com', prefsOf: (k) => w.prefs[k] || { accountId: { claude: 'a1', codex: 'c1', antigravity: 'g1' }[k.split(':')[0]], mode: 'full', model: '', effort: '' }, chat: (k) => w.chats[k] || null, titleOf: (k) => (w.chats[k] || {}).title || k,
    isRepo: () => w.repo, room: (id, since) => w.roomAt > since, branchOf: (title, id) => 'tm/' + title.toLowerCase().replace(/\W+/g, '-') + '-' + id, prepareCopy: async (f, title, id) => { w.copies.push(title); return w.copyError ? { error: w.copyError } : { path: path.join(dir, 'copy-' + w.copies.length), branch: w.d.branchOf(title, id) }; },
    freeMb: () => w.free, notify: (x) => w.notes.push(x), looking: () => w.looking, show() {}, mark: (k) => w.marks.push(k), dialog: async () => 1, viewing: () => true, changed() {}, feed: { start: async (k) => { w.feedAsked.push(k); return { items: [{ role: 'user', text: 'hi' }], pos: { n: 1 } }; }, more: async (k, pos) => (pos.n < 2 ? { items: [{ role: 'assistant', text: 'yo' }], pos: { n: 2 } } : null) } };
  Object.assign(w.d, more); w.hub = createJamHub(w.d);
  w.make = async (over = {}) => { const r = await w.handlers['jam-create']({ name: 'Faster checkout', folder: dir, seats: seats || [{ accountId: 'a1' }, { accountId: 'c1' }], ...over }); assert.ok(!r.error, r.error); w.id = r.id; w.key = r.key; return r; };
  w.jam = () => w.store.get(w.id); w.seat = (name) => w.jam().seats.find((s) => s.name === name); w.say = async (text, to, files) => { const r = w.hub.userSays(w.key, text, files, to); await tick(); return r; };
  w.run = (name) => w.runs.get(w.seat(name).key) || w.started.filter((e) => !e.done && e.jam && e.jam.sid === w.seat(name).id).pop() || null;
  w.end = async (e, ev = {}) => { if (e.done) return; e.done = true; w.runs.delete(e.key); w.hub.onRunEnd(e, ev); await tick(); };
  w.answer = async (name, reply, steps = 1) => { const e = w.run(name); assert.ok(e, name + ' is not working'); for (let i = 0; i < steps; i += 1) w.hub.onStep(e, { name: 'Bash', detail: 'npm test' }); e.reply = reply; await w.end(e); };
  w.pass = async (ms) => { w.t += ms; for (const [, f] of w.ticks) await f(); await tick(); }; w.page = () => w.jam().posts.map((p) => `${p.by}: ${p.text}`); w.view = () => w.hub.view().find((x) => x.id === w.id);
  w.done = () => { w.hub.stop(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); }; return w;
}
const within = (name, o, f) => test(name, async () => { const w = world(o); try { await w.make(o && o.make); await f(w); } finally { w.done(); } });

within('nothing runs until the user writes; then everybody starts, each told who it is and what the user said', {}, async (w) => {
  assert.equal(w.started.length, 0); assert.equal(await w.say('Make the checkout faster.'), 'sent'); assert.equal(w.started.length, 2);
  const [a, b] = w.started; assert.match(a.prompt, /You are "Claude 1"/); assert.match(a.prompt, /Make the checkout faster\./); assert.match(a.prompt, new RegExp(`send_message with to: "${w.key}"`)); assert.match(b.prompt, /You are "GPT 1"/); assert.match(b.prompt, /say[\\/]s2/);
  assert.equal(a.opts.newChat.accountId, 'a1'); assert.equal(a.opts.newChat.title, 'Claude 1 (Faster checkout)'); assert.equal(w.seat('Claude 1').key, 'claude:n1'); assert.ok(fs.existsSync(w.store.sayFolder(w.id, 's2')), 'its folder to speak through is there');
  const heavy = /Start every heavy command[^\n]*node "([^"]+heavy\.cjs)"/.exec(b.prompt); assert.ok(heavy && fs.existsSync(heavy[1]), 'the one-at-a-time script is there');
});
within('the last message of a turn is on the page, without its JAM line, and wakes the one it calls', {}, async (w) => {
  await w.say('Go.'); await w.answer('GPT 1', 'Read the code.\n\nJAM: waiting @Claude 1'); assert.deepEqual(w.page().slice(1), ['s2: Read the code.']); assert.equal(w.seat('GPT 1').stand, 'waiting'); assert.equal(w.run('GPT 1'), null);
  await w.answer('Claude 1', 'PLAN\n- GPT 1: tests\n\n@all go.\n\nJAM: working'); assert.ok(w.run('GPT 1'), 'called by @all'); assert.match(w.run('GPT 1').prompt, /new on the page from: Claude 1/); assert.doesNotMatch(w.run('GPT 1').prompt, /You are "GPT 1", one of/, 'the long introduction comes once');
  assert.ok(w.run('Claude 1'), 'it said it goes on'); assert.equal(w.view().plan, 3);
});
within('words to a working chat join its running turn; one that cannot take them gets them when its turn ends', { seats: [{ accountId: 'a1' }, { accountId: 'c1' }, { accountId: 'g1' }] }, async (w) => {
  await w.say('Go.'); const c = w.started.length; w.hub.said(w.run('GPT 1') && { ...w.run('GPT 1') }, '@Claude 1 @Gemini 1 the cart test is wrong.'); await tick();
  assert.equal(w.into.length, 1); assert.match(w.into[0][1], /the cart test is wrong/); assert.equal(w.started.length, c, 'nobody is started twice');
  await w.answer('Claude 1', 'Fixed.\nJAM: done'); assert.equal(w.run('Claude 1'), null, 'it has read it already'); await w.answer('Gemini 1', 'Looked.\nJAM: done'); assert.ok(w.run('Gemini 1'), 'it had not'); assert.match(w.run('Gemini 1').prompt, /the cart test is wrong/);
});
within('a chat that waits for another sleeps through what that one says on the way, and gets all of it when its turn is over', {}, async (w) => {
  await w.say('Go.'); await w.answer('GPT 1', 'Read it.\nJAM: waiting @Claude 1'); const n = w.started.length; w.hub.said(w.run('Claude 1'), 'I take the cart.'); await w.pass(1500); assert.equal(w.started.length, n, 'nobody was started for it');
  await w.answer('Claude 1', 'The cart is ready.\nJAM: done'); assert.ok(w.run('GPT 1')); assert.match(w.run('GPT 1').prompt, /I take the cart\.[\s\S]*The cart is ready\./);
});
// Found by the second review (Dec 31, 2026): a jam in a repository without a commit filled its page without end.
for (const [what, break_, mend, o] of [['its copy cannot be made', (w) => { w.repo = true; w.copyError = 'This repository has no commits yet.'; }, (w) => { w.copyError = ''; }, { make: { own: true } }], ['its account is not signed in', (w) => { w.refuse = 'Not signed in.'; }, (w) => { w.refuse = ''; }, {}], ['its account is gone', (w) => { w.store.setSeat(w.id, 's1', { accountId: 'gone' }); w.store.setSeat(w.id, 's2', { accountId: 'gone' }); }, (w) => { w.store.setSeat(w.id, 's1', { accountId: 'a1' }); w.store.setSeat(w.id, 's2', { accountId: 'c1' }); }, {}]]) {
  within('a chat that cannot start says so once, and your next message tries it once more with everything it missed: ' + what, o, async (w) => {
    const notes = () => w.page().filter((p) => /^app: Claude 1 stopped/.test(p)).length; break_(w); await w.say('Go.'); for (let i = 0; i < 6; i += 1) await w.pass(1500); assert.equal(notes(), 1); assert.equal(w.started.length, 0); assert.equal(w.jam().state, 'still');
    await w.handlers['jam-go'](w.id, true); for (let i = 0; i < 4; i += 1) await w.pass(1500); assert.equal(notes(), 2, '"Go on" tries it once'); mend(w); await w.say('Try again.'); await w.pass(1500); assert.equal(w.started.length, 2); assert.match(w.started[0].prompt, /Go\.[\s\S]*Try again\./);
  });
}
within('Stop comes before your private words are answered: with "Go on" it answers them first, to you alone, also after the app was closed', {}, async (w) => {
  await w.say('Go.'); const e = w.run('Claude 1'); const t = w.hub.privately(e, 'My number is 12345, is that enough?'); w.hub.onSaid(e, t); await w.handlers['jam-go'](w.id, false); await tick(20); assert.equal(w.seat('Claude 1').stand, 'stopped');
  w.store.saveAll(); assert.equal(JSON.parse(fs.readFileSync(path.join(w.store.folder(w.id), 'jam.json'), 'utf8')).seats[0].owes, true, 'kept through a restart');
  await w.handlers['jam-go'](w.id, true); await tick(); const e2 = w.run('Claude 1'); assert.match(e2.prompt, /not answered yet what the user wrote to you alone/); await w.answer('Claude 1', 'With 12345 it is enough.\nJAM: done'); assert.doesNotMatch(w.page().join(), /12345/); assert.match(w.run('Claude 1').prompt, /Your last message stayed in your own chat/);
  await w.answer('Claude 1', 'My part is ready.\nJAM: done'); assert.match(w.page().join(), /My part is ready\./, 'and from then on as always'); assert.ok(!w.seat('Claude 1').owes);
});
within('its account runs out after your private words: what it says on the next account stays with you too', {}, async (w) => {
  await w.say('Go.'); const e = w.run('Claude 1'); const t = w.hub.privately(e, 'My number is 12345, is that enough?'); w.hub.onSaid(e, t); e.done = true; w.runs.delete(e.key); // the hub moves it to another account: a new run, no end of the old one
  w.d.startRun(e.key, 'Carry on from where you stopped.', { jam: e.jam }); const e2 = w.run('Claude 1'); e2.reply = 'With 12345 it is enough.\nJAM: done'; await w.end(e2); assert.doesNotMatch(w.page().join(), /12345/); assert.match(w.run('Claude 1').prompt, /Your last message stayed in your own chat/);
});
within('each chat hears from the start on which branch the others work, though the copies are made one after the other', { make: { own: true } }, async (w) => {
  w.repo = true; await w.say('Go.'); await tick(20); assert.equal(w.started.length, 2); const said = (i, name) => (new RegExp(name + ': (tm/[^;. ]+)').exec(w.started[i].prompt) || [])[1]; assert.ok(said(0, 'GPT 1'), 'the first one, which writes the plan, knows it'); assert.equal(said(0, 'GPT 1'), w.jam().seats[1].copy.branch); assert.equal(said(1, 'Claude 1'), w.jam().seats[0].copy.branch); assert.match(said(0, 'GPT 1'), /^tm\/gpt-1-/, 'the branch says whose it is');
});
within('a joined message the turn never read is given again', {}, async (w) => {
  await w.say('Go.'); w.hub.said(w.run('GPT 1'), '@Claude 1 stop, wrong branch.'); await tick(); const e = w.run('Claude 1'); e.reply = 'Done.\nJAM: done'; const left = w.hub.takeBack(e, [w.into[0][1], 'my own words']); assert.deepEqual(left, ['my own words'], "the user's own words stay the user's");
  await w.end(e); assert.ok(w.run('Claude 1')); assert.match(w.run('Claude 1').prompt, /wrong branch/);
});
within('GPT speaks in the middle of its work by putting a file into its folder', {}, async (w) => {
  await w.say('Go.'); const f = path.join(w.store.sayFolder(w.id, 's2'), 'one.md'); fs.writeFileSync(f, 'I take the tests.'); fs.utimesSync(f, new Date(Date.now() - 5000), new Date(Date.now() - 5000));
  await w.pass(1000); assert.ok(w.page().includes('s2: I take the tests.')); assert.ok(!fs.existsSync(f)); assert.ok(w.run('GPT 1'), 'it goes on working');
});
within('a chat gets its name late: its next turn waits for it, and one that never gets it is told everything again', {}, async (w) => {
  w.slowNames = true; await w.say('Go.'); const gpt = w.started[1]; await w.answer('GPT 1', 'Read it.\nJAM: working'); assert.equal(w.started.length, 2, 'it would have begun a chat without memory'); await tick(80); assert.match(w.view().seats[1].why, /being saved/);
  w.hub.named(gpt, 'codex:late'); w.chats['codex:late'] = { key: 'codex:late', engine: 'codex', cwd: w.dir }; await tick(10); assert.equal(w.seat('GPT 1').key, 'codex:late'); assert.equal(w.started.length, 3); assert.equal(w.started[2].key, 'codex:late'); assert.doesNotMatch(w.started[2].prompt, /one of 2 chats/);
  await w.answer('Claude 1', 'PLAN\nx\nJAM: working'); assert.equal(w.started.length, 3); await w.pass(61000); assert.equal(w.started.length, 4, 'a minute is enough to wait'); assert.match(w.started[3].prompt, /You are "Claude 1", one of 2 chats/);
});
within('a file put into the folder above its own is heard all the same', { seats: [{ accountId: 'c1' }, { accountId: 'g1' }] }, async (w) => {
  await w.say('Go.'); const up = path.dirname(w.store.sayFolder(w.id, 's1')); for (const [f, t] of [['gemini-1-first.md', 'I am Gemini.'], ['note.md', 'I am the first that works.']]) { fs.writeFileSync(path.join(up, f), t); fs.utimesSync(path.join(up, f), new Date(Date.now() - 5000), new Date(Date.now() - 5000)); }
  await w.pass(1000); await w.pass(1000); assert.ok(w.page().includes('s2: I am Gemini.'), w.page().join(' / ')); assert.ok(w.page().includes('s1: I am the first that works.')); assert.deepEqual(fs.readdirSync(up).filter((f) => /\.md$/.test(f)), []);
});
within('several calls while a chat works become one message', {}, async (w) => {
  w.canSay.clear(); await w.say('Go.'); w.hub.said(w.run('GPT 1'), '@Claude 1 one'); w.hub.said(w.run('GPT 1'), '@Claude 1 two'); await tick(); const c = w.started.length; await w.answer('Claude 1', 'x\nJAM: done'); assert.equal(w.started.length, c + 1); assert.match(w.run('Claude 1').prompt, /one[\s\S]*two/);
});
within('one run with two finished answers: each is on the page by itself, and the last one says how the chat stands', {}, async (w) => {
  await w.say('Go.'); const e = w.run('Claude 1'); e.reply = 'The cart is done.\nJAM: done'; w.hub.onTurn(e); e.reply = ''; await tick(); assert.equal(w.page().at(-1), 's1: The cart is done.'); assert.ok(w.run('Claude 1'), 'it still works');
  e.reply = 'And the footer.\nJAM: waiting @GPT 1'; await w.end(e); assert.deepEqual(w.page().slice(-2), ['s1: The cart is done.', 's1: And the footer.']); assert.equal(w.seat('Claude 1').stand, 'waiting');
  await w.answer('GPT 1', 'Read it.\nJAM: done'); const e2 = w.run('Claude 1'); e2.reply = 'All good.\nJAM: done'; w.hub.onTurn(e2); e2.reply = ''; const n = w.page().length; await w.end(e2); assert.match(w.run('Claude 1').prompt, /RESULT/, 'an empty end changes nothing: both are done, so it writes the result'); assert.ok(w.page().length >= n);
});
within('empty words are not put on the page', {}, async (w) => {
  await w.say('Go.'); await w.answer('GPT 1', 'Nothing to add.\nJAM: done'); assert.equal(w.page().length, 1); assert.equal(w.seat('GPT 1').stand, 'done');
});

// ---------- the end ----------
within('when everybody is done the first one writes the result for the user, then it is over', {}, async (w) => {
  await w.say('Go.'); await w.answer('GPT 1', 'Tests are green.\nJAM: done'); await w.answer('Claude 1', 'The cart is faster.\nJAM: done');
  const e = w.run('Claude 1'); assert.ok(e); assert.match(e.prompt, /RESULT/); assert.equal(w.jam().state, 'on'); await w.answer('Claude 1', 'RESULT\nThe checkout takes 0.4 s, before 1.9 s.\nJAM: done'); assert.equal(w.jam().state, 'over'); assert.equal(w.view().result, w.jam().posts.find((p) => p.kind === 'result').n);
  const n = w.notes.at(-1); assert.match(n.title, /Faster checkout/); assert.match(n.body, /takes 0\.4 s/); assert.deepEqual(w.marks, [w.key]); await w.pass(60000); assert.equal(w.runs.size, 0, 'and stays quiet');
  await w.say('One more thing: the footer.'); assert.equal(w.jam().state, 'on'); assert.equal(w.runs.size, 2);
});
within('a question to everybody ends without a wrap-up', { make: { untilDone: false } }, async (w) => {
  await w.say('Which name is better?'); await w.answer('GPT 1', 'The short one. @Claude 1 agree?'); await w.answer('Claude 1', 'The long one.\nJAM: working'); assert.equal(w.runs.size, 0); assert.match(w.notes.at(-1).body, /2 chats answered/); assert.equal(w.jam().state, 'on');
});
within('when nobody works and it is not finished they are asked twice, then the user is told why it stands still', {}, async (w) => {
  await w.say('Go.'); await w.answer('GPT 1', 'I need the key.\nJAM: waiting @Claude 1'); await w.answer('Claude 1', 'I need the tests.\nJAM: waiting @GPT 1'); assert.equal(w.runs.size, 2, 'each waited for the other, and each has said something the other has not read');
  for (let i = 0; i < 8 && w.runs.size; i += 1) { for (const e of [...w.runs.values()]) { e.reply = `Still waiting ${i}.\nJAM: waiting ${e.jam.sid === 's1' ? '@GPT 1' : '@Claude 1'}`; await w.end(e); } }
  assert.equal(w.runs.size, 0); assert.equal(w.jam().state, 'still'); assert.match(w.notes.at(-1).body, /stands still|only talked/i); const c = w.started.length; await w.handlers['jam-go'](w.id, true); await tick(); assert.equal(w.jam().state, 'on'); assert.ok(w.started.length > c, '"Go on" starts them again');
});
within('two that only thank each other are stopped, and it costs few turns', {}, async (w) => {
  await w.say('Go.'); let turns = 0; for (; turns < 60 && w.runs.size; turns += 1) { const e = [...w.runs.values()][0]; e.reply = e.jam.sid === 's1' ? '@GPT 1 you are right, thank you for the kind words today.' : '@Claude 1 no, thank you, it was a pleasure to work with you.'; await w.end(e); }
  assert.ok(turns <= 14, String(turns)); assert.equal(w.jam().state, 'still'); assert.match(w.jam().why, /only talked/);
});

// ---------- the user ----------
within('words to one chat start only that one, and the others can read them', {}, async (w) => {
  await w.say('Only you: check the cart.', ['s2']); assert.equal(w.started.length, 1); assert.equal(w.started[0].jam.sid, 's2'); assert.match(w.started[0].prompt, /You, to GPT 1/);
});
within('chats that were never spoken to do not hold a jam open, and are not started by its end', {}, async (w) => {
  await w.say('Only you: say hello.', ['s1']); await w.answer('Claude 1', 'Hello.\nJAM: done'); assert.equal(w.started.length, 1, w.started.map((e) => e.prompt.slice(0, 200)).join(' // ')); assert.equal(w.jam().state, 'over'); assert.equal(w.seat('GPT 1').stand, 'new');
});
// ---------- what an independent review found (Dec 31, 2026), each one shown before it was repaired ----------
within('1: words you write to one chat alone while it works for the jam: neither they nor its answer to them go on the page, and its report is asked for', {}, async (w) => {
  await w.say('Go.'); const e = w.run('Claude 1'); const t = w.hub.privately(e, 'My salary number is 12345, keep it to yourself.'); assert.match(t, /12345/); assert.match(t, /send_message/); assert.equal(e.done, false); w.hub.onSaid(e, t); w.hub.onStep(e, { name: 'Bash', detail: 'x' }); e.reply = 'Noted, 12345 stays here. The cart is done.\nJAM: done'; await w.end(e);
  assert.doesNotMatch(w.page().join(' '), /12345/); const again = w.run('Claude 1'); assert.ok(again, 'it is asked what the others must know'); assert.match(again.prompt, /stayed in your own chat/); again.reply = 'The cart is done.\nJAM: done'; await w.end(again); assert.ok(w.page().includes('s1: The cart is done.'));
  await w.say('More.'); const e2 = w.run('GPT 1'); const t2 = w.hub.privately(e2, 'just you'); assert.deepEqual(w.hub.takeBack(e2, [t2]), ['just you'], 'never read: your own words come back, not the wrapping'); e2.reply = 'Tests are green.\nJAM: done'; await w.end(e2); assert.ok(w.page().includes('s2: Tests are green.'), 'and its report is an ordinary one');
});
within('1b: a chat that has already said on the page what the others must know is not asked again', {}, async (w) => {
  await w.say('Go.'); const e = w.run('Claude 1'); w.hub.onSaid(e, w.hub.privately(e, 'How long?')); w.hub.said(e, 'The cart is done, the footer is next.'); e.reply = 'Ten minutes.\nJAM: done'; await w.end(e); assert.equal(w.run('Claude 1'), null); assert.doesNotMatch(w.page().join(' '), /Ten minutes/);
});
within('2: a new chat whose first turn fails before it has a name is tried again with the job, not only with the introduction', {}, async (w) => {
  w.slowNames = true; await w.say('Paint the shop blue.'); const e = w.run('GPT 1'); e.sid = ''; await w.end(e, { error: 'API error 500' }); await w.pass(40000); const again = w.started.filter((x) => x.jam.sid === 's2').pop(); assert.notEqual(again, e); assert.match(again.prompt, /You are "GPT 1", one of/); assert.match(again.prompt, /Paint the shop blue\./);
});
within('3: Stop also takes back a turn that still waits in a chat\'s queue, and Go on gives it its words again', { seats: [{ key: 'claude:old' }, { accountId: 'c1' }] }, async (w) => {
  w.wouldQueue = 'claude:old'; await w.say('Paint it.'); assert.equal(w.queue['claude:old'].length, 1); await w.handlers['jam-go'](w.id, false); await tick(20); assert.equal(w.queue['claude:old'].length, 0); w.wouldQueue = ''; await w.handlers['jam-go'](w.id, true); await tick(); const e = w.started.filter((x) => x.key === 'claude:old').pop(); assert.ok(e); assert.match(e.prompt, /Paint it\./);
});
within('4: "Send now" to a chat that cannot be joined cuts its turn; it answers you, then goes on with the jam', {}, async (w) => {
  await w.say('Go.'); const e = w.run('GPT 1'); e.cut = true; w.queue[e.key] = ['yours']; await w.end(e, { error: 'Stopped.' }); await tick(20); assert.equal(w.run('GPT 1'), null, 'your message goes first'); w.queue[e.key] = [];
  const r = w.hub.before(e.key, 'Quick question', { typed: true }); const d = { key: e.key, acct: ACCTS.c1, jam: r.jam, live: {}, reply: 'Yes.', done: false }; w.runs.set(e.key, d); w.hub.onRunStart(d); await w.end(d); assert.ok(w.run('GPT 1')); assert.match(w.run('GPT 1').prompt, /cut your last turn|go on where you stopped/i);
});
within('5: a message in its own window does not swallow a call from the page; one from another chat is not taken for yours', {}, async (w) => {
  w.canSay.clear(); await w.say('Go.'); w.hub.said(w.run('Claude 1'), '@GPT 1 run the tests now.'); await tick(); const g = w.run('GPT 1'); g.reply = 'Read it.\nJAM: waiting @Claude 1'; w.queue[g.key] = ['yours']; await w.end(g); w.queue[g.key] = [];
  const r = w.hub.before(g.key, 'What did you read?', { typed: true }); assert.match(r.prompt, /run the tests now/); const d = { key: g.key, acct: ACCTS.c1, jam: r.jam, live: {}, reply: 'The cart.', done: false }; w.runs.set(g.key, d); w.hub.onRunStart(d); await w.end(d); assert.ok(w.run('GPT 1'), 'it is still called'); assert.match(w.run('GPT 1').prompt, /run the tests now/);
  const o = w.hub.before(g.key, '[Tasmeer Multi: message from the chat "X"] hello', { typed: false }); assert.equal(o.prompt, '[Tasmeer Multi: message from the chat "X"] hello'); assert.equal(o.jam.direct, true);
});
within('6: words written into the page file are on the page before the next message is', {}, async (w) => {
  await w.say('Go.'); fs.appendFileSync(w.store.pageFile(w.id), '\nI also fixed the footer.\n'); w.hub.said(w.run('Claude 1'), 'The cart is next.'); const p = w.page().join(' / '); assert.match(p, /I also fixed the footer\.[\s\S]*The cart is next\./); assert.match(fs.readFileSync(w.store.pageFile(w.id), 'utf8'), /I also fixed the footer/);
});
within('7: reading the page is no work, however its path is written; and there is an end to it after very many turns', {}, async (w) => {
  await w.say('Go.'); let n = 0; for (; n < 80 && w.runs.size; n += 1) { const e = [...w.runs.values()][0]; w.hub.onStep(e, { name: 'Read', detail: w.store.pageFile(w.id).replace(/\\/g, '/') }); e.reply = e.jam.sid === 's1' ? '@GPT 1 you are right about the whole thing.' : '@Claude 1 no, you are right about it all.'; await w.end(e); } assert.ok(n <= 14, String(n));
  await w.say('Go on, really.'); let m = 0; for (; m < 400 && w.runs.size; m += 1) { const e = [...w.runs.values()][0]; w.hub.onStep(e, { name: 'Bash', detail: 'npm test' }); e.reply = e.jam.sid === 's1' ? '@GPT 1 test it once more.' : '@Claude 1 look at it once more.'; await w.end(e); } assert.ok(m < 200, String(m)); assert.match(w.jam().why, /turns since you last wrote/);
});
within('8: a restart in the middle of a private answer does not turn it into a turn for the page', {}, async (w) => {
  await w.say('Go.'); await w.answer('GPT 1', 'Green.\nJAM: done'); const key = w.seat('GPT 1').key; const r = w.hub.before(key, 'Tell me more', { typed: true }); const d = { key, acct: ACCTS.c1, jam: r.jam, live: {}, reply: '', done: false }; w.runs.set(key, d); w.hub.onRunStart(d); assert.equal(w.view().seats[1].stand, 'working', 'you see it work'); assert.equal(w.seat('GPT 1').stand, 'done');
});
within('9: a window that comes back gets the chats\' whole newest part again', {}, async (w) => {
  await w.say('Go.'); w.hub.open(w.key); await tick(10); await w.handlers['jam-watch'](w.id, ['s1']); await tick(); w.sent.length = 0; w.hub.open(w.key); await w.handlers['jam-watch'](w.id, ['s1']); await tick(); const f = w.sent.filter(([c, d]) => c === 'jam-items' && d.sid === 's1'); assert.ok(f.length && f[0][1].reset, JSON.stringify(f));
});
within('10: a chat you left out is not started, not for the result either, and the plan is written by one you wrote to', { seats: [{ accountId: 'a1' }, { accountId: 'c1' }, { accountId: 'a2' }] }, async (w) => {
  await w.say('Only you two: fix it.', ['s2', 's3']); assert.match(w.started[0].prompt, /You open/); assert.match(w.started[1].prompt, /GPT 1 writes the plan/); await w.answer('GPT 1', 'Half of it is done.\nJAM: done'); await w.answer('Claude 2', 'The other half too.\nJAM: done'); assert.deepEqual([...new Set(w.started.map((e) => e.jam.sid))], ['s2', 's3']); assert.match(w.run('GPT 1').prompt, /RESULT/);
});
within('11: it can wait for a chat with "and" or a comma in its name', { seats: [{ accountId: 'a1' }, { accountId: 'c1', name: 'Terms and Conditions' }, { accountId: 'a2', name: 'Red, green' }] }, async (w) => {
  await w.say('Go.'); await w.answer('Claude 1', 'x is ready.\nJAM: waiting for @Terms and Conditions and @Red, green'); assert.deepEqual(w.seat('Claude 1').waits, ['s2', 's3']); await w.answer('Red, green', 'y is ready.\nJAM: waiting @user'); assert.deepEqual(w.seat('Red, green').waits, ['you']);
});
within('13: a chat whose run is over without a word is not "working" for ever', {}, async (w) => {
  await w.say('Go.'); const e = w.run('GPT 1'); e.done = true; w.runs.delete(e.key); await w.pass(60000); assert.equal(w.view().seats[1].stand, 'working'); await w.pass(3 * 60000); assert.notEqual(w.view().seats[1].stand, 'working');
});
within('the user writes to a chat in its own window: it knows the jam, answers there, and nothing goes on the page', {}, async (w) => {
  await w.say('Go.'); await w.answer('GPT 1', 'Tests are green.\nJAM: done'); await w.answer('Claude 1', 'ok\nJAM: waiting @GPT 1'); const before = w.page().length; for (const e of [...w.runs.values()]) { e.reply = 'x\nJAM: done'; await w.end(e); }
  const key = w.seat('GPT 1').key; const r = w.hub.before(key, 'What did you test?', { typed: true }); assert.match(r.prompt, /What did you test\?$/); assert.equal(r.jam.direct, true); const p = w.page().length;
  const e = { key, acct: ACCTS.c1, jam: r.jam, live: { steps: 0 }, reply: 'The cart and the footer.', done: false }; w.runs.set(key, e); w.hub.onRunStart(e); assert.equal(w.view().seats[1].stand, 'working'); await w.end(e); assert.equal(w.page().length, p); assert.equal(w.seat('GPT 1').stand, 'done', 'it stands as before'); assert.ok(before);
  assert.equal(w.hub.before('claude:nobody', 'x'), null);
});
within('a chat that was there before joins with its own settings, and its name is its title', { seats: [{ key: 'claude:old' }, { accountId: 'c1' }] }, async (w) => {
  assert.equal(w.jam().seats[0].name, 'Shop design'); w.prefs['claude:old'] = { accountId: 'a2', mode: 'edit', model: 'sonnet', effort: 'low' }; await w.say('Go.'); const e = w.started[0]; assert.equal(e.key, 'claude:old'); assert.equal(e.opts.newChat, undefined); const v = w.view().seats[0]; assert.deepEqual([v.accountId, v.mode, v.model, v.effort, v.made], ['a2', 'edit', 'sonnet', 'low', false]);
});
within('a question for the user is said out loud; the answer goes to everybody', {}, async (w) => {
  await w.say('Go.'); w.hub.said(w.run('Claude 1'), '@user two colours fit, I would take the green one. Which one?'); await tick(); assert.match(w.notes.at(-1).body, /Claude 1 asks you: .*green/); assert.equal(w.view().asked, true); await w.say('Green.'); assert.equal(w.view().asked, false);
});
within('a card that waits for an OK is shown on the jam, and said once', {}, async (w) => {
  await w.say('Go.'); const e = w.run('Claude 1'); e.live.ask = { kind: 'permission', tool: 'Bash', detail: 'npm test' }; w.hub.onAsk(e); w.hub.onAsk(e); await tick(80); assert.match(w.view().seats[0].asks, /Bash/); assert.equal(w.notes.length, 1); assert.equal(w.hub.facts(w.key).jam.asks, 1); e.live.ask = null; w.hub.onAsk(e); assert.equal(w.view().seats[0].asks, '');
});

// ---------- stop, errors, memory ----------
within('Stop ends every turn and starts none; Go on lets the same ones carry on', {}, async (w) => {
  await w.say('Go.'); await w.handlers['jam-go'](w.id, false); await tick(20); assert.equal(w.runs.size, 0); assert.equal(w.jam().state, 'paused'); await w.pass(5000); assert.equal(w.runs.size, 0); await w.handlers['jam-go'](w.id, true); await tick(); assert.equal(w.runs.size, 2); assert.match(w.started.at(-1).prompt, /stopped you|go on/i);
});
within('a chat that runs out of usage is named to the ones that wait for it, and the rest goes on', {}, async (w) => {
  await w.say('Go.'); await w.answer('Claude 1', 'x\nJAM: waiting @GPT 1'); const e = w.run('GPT 1'); await w.end(e, { error: 'You have hit your limit', limit: true }); assert.equal(w.seat('GPT 1').stand, 'stopped'); assert.match(w.seat('GPT 1').note, /usage limit/); assert.ok(w.run('Claude 1')); assert.match(w.run('Claude 1').prompt, /GPT 1 stopped/);
});
within('one its account\'s limit stopped goes on by itself when there is room again, also when the jam had come to a stand', {}, async (w) => {
  await w.say('Go.'); await w.end(w.run('GPT 1'), { error: 'You have hit your limit', limit: true }); for (let i = 0; i < 9 && w.runs.size; i += 1) { const e = [...w.runs.values()][0]; e.reply = 'My part is ready, I wait for the rest of it.\nJAM: waiting @GPT 1'; await w.end(e); } assert.equal(w.jam().state, 'still'); const c = w.started.length;
  await w.pass(5 * 60000); await w.pass(6 * 60000); assert.equal(w.started.length, c, 'no room yet'); w.roomAt = w.t; await w.pass(60000); assert.equal(w.jam().state, 'on'); assert.equal(w.started.length, c + 1); assert.match(w.run('GPT 1').prompt, /has room again/); assert.match(w.page().join(' '), /GPT 1 goes on: its account has room again/);
  await w.end(w.run('GPT 1'), { error: 'You have hit your limit', limit: true }); const n = w.started.length; await w.pass(60000); assert.ok(w.started.slice(n).every((e) => e.jam.sid !== 's2'), 'not over and over');
});
within('an error is tried once more, then it stops and says so', {}, async (w) => {
  await w.say('Go.'); await w.end(w.run('GPT 1'), { error: 'API error 500' }); assert.equal(w.run('GPT 1'), null); await w.pass(40000); assert.ok(w.run('GPT 1'), 'once more after half a minute'); await w.end(w.run('GPT 1'), { error: 'API error 500' }); await w.pass(40000); assert.equal(w.run('GPT 1'), null); assert.match(w.seat('GPT 1').note, /API error 500/);
});
within('with little memory they start one after the other, and it says why one waits', { free: 1300 }, async (w) => {
  await w.say('Go.'); assert.equal(w.runs.size, 1); await tick(80); assert.match(w.view().seats[1].why, /memory/i); await w.pass(2000); assert.equal(w.runs.size, 1); w.free = 6000; await w.pass(70000); assert.equal(w.runs.size, 2);
});
within('each new chat gets a copy of the project of its own, when that is picked and the folder is a git project', { make: { own: true } }, async (w) => {
  w.repo = true; await w.say('Go.'); await tick(20); assert.equal(w.copies.length, 2); assert.match(w.started[0].opts.newChat.cwd, /copy-1/); assert.match(w.started[0].prompt, /tm\//); assert.equal(w.view().seats[0].copy.branch, w.jam().seats[0].copy.branch);
});
within('a restart of the app: the ones that were at work carry on', {}, async (w) => {
  await w.say('Go.'); await w.answer('GPT 1', 'x\nJAM: done'); w.runs.clear(); w.store.saveAll(); const h2 = createJamHub({ ...w.d, handle() {}, every() {} }); w.hub.stop(); w.hub = h2; const c = w.started.length; h2.started(); await tick(); assert.equal(w.started.length, c + 1); assert.match(w.started.at(-1).prompt, /app was closed/i); assert.equal(w.started.at(-1).jam.sid, 's1');
});
within('a jam that was left long ago does not start by itself with the app', {}, async (w) => {
  await w.say('Go.'); w.runs.clear(); const h2 = createJamHub({ ...w.d, handle() {}, every() {} }); w.hub.stop(); w.hub = h2; w.t += 5 * 3600 * 1000; const c = w.started.length; h2.started(); await tick(); assert.equal(w.started.length, c); assert.equal(w.jam().state, 'paused');
});

// ---------- who is in, and what the window gets ----------
within('a chat can be added while they work, and taken out again', {}, async (w) => {
  await w.say('Go.'); const r = await w.handlers['jam-seat-add'](w.id, { accountId: 'g1' }); assert.equal(r.sid, 's3'); await tick(); assert.ok(w.run('Gemini 1'), 'it reads the page and joins in'); assert.match(w.run('Gemini 1').prompt, /The page so far/); assert.match(w.page().at(-1), /^app: Gemini 1 joined/);
  await w.handlers['jam-seat-remove'](w.id, 's3'); await tick(20); assert.equal(w.jam().seats.length, 2); assert.equal(w.hub.facts('antigravity:n3').seat, undefined, 'it is a chat like any other again');
});
within('the list knows a jam from its chats, and hides the chats made for it', { seats: [{ key: 'claude:old' }, { accountId: 'c1' }] }, async (w) => {
  await w.say('Go.'); assert.equal(w.hub.facts(w.key).jam.words, '2 of 2 working'); assert.deepEqual(w.hub.facts(w.key).jam.engines, ['claude', 'codex']); assert.deepEqual(w.hub.facts('claude:old').seat, { jid: w.id, sid: 's1', jam: 'Faster checkout', made: false }); assert.equal(w.hub.facts('codex:n1').seat.made, true); assert.deepEqual(w.hub.facts('claude:other'), {});
  const rows = w.hub.rows(); assert.equal(rows[0].key, w.key); assert.equal(rows[0].engine, 'jam'); assert.equal(rows[0].title, 'Faster checkout');
});
within('the window gets the page as items, and what the open chats do', {}, async (w) => {
  await w.say('Go.'); const it = w.hub.items(w.id); assert.equal(it[0].role, 'post'); assert.equal(it[0].by, 'you'); assert.equal(it[0].all, true); assert.ok(it[0].ts); const app = w.sent.filter(([c]) => c === 'append'); assert.ok(app.length); assert.equal(app[0][1].key, w.key);
  await w.handlers['jam-watch'](w.id, ['s1', 's2']); await tick(); const fed = w.sent.filter(([c]) => c === 'jam-items'); assert.equal(fed.length, 2); assert.ok(fed[0][1].reset); await w.pass(1000); assert.equal(w.sent.filter(([c]) => c === 'jam-items').length, 4, 'and what is new');
});
within('a jam can be deleted: its chats stay', {}, async (w) => {
  await w.say('Go.'); const key = w.seat('Claude 1').key; await w.hub.remove(w.id); await tick(20); assert.equal(w.store.get(w.id), null); assert.equal(w.runs.size, 0); assert.ok(w.chats[key]); assert.deepEqual(w.hub.facts(key), {});
});
