// A jam (Dec 31, 2026): several full chats on one job, talking on one shared page. The rules and the store (src/jams.js).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const J = require('../src/jams.js');

const SEATS = [{ id: 's1', name: 'Planner', engine: 'claude' }, { id: 's2', name: 'Claude 1', engine: 'claude' }, { id: 's3', name: 'GPT 1', engine: 'codex' }, { id: 's4', name: 'Gemini 1', engine: 'antigravity' }];
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tm-jam-'));

// ---------- names ----------
test('a new chat gets a short name of its kind with the next free number', () => {
  assert.strictEqual(J.nameFor('claude', []), 'Claude 1');
  assert.strictEqual(J.nameFor('codex', ['GPT 1', 'gpt 2']), 'GPT 3');
  assert.strictEqual(J.nameFor('antigravity', ['Gemini 2']), 'Gemini 1');
});
test('a name can be called: no @ or line break in it, never twice, never a word that calls everybody or the user', () => {
  assert.strictEqual(J.cleanName('  Shop @ night\n crew ', []), 'Shop night crew');
  assert.strictEqual(J.cleanName('GPT 1', ['gpt 1']), 'GPT 1 (2)');
  assert.strictEqual(J.cleanName('all', []), 'all 1');
  assert.strictEqual(J.cleanName('user', []), 'user 1');
  assert.strictEqual(J.cleanName('', []), 'Chat 1');
  assert.ok(J.cleanName('A very long title that somebody gave a chat a long time ago and never made shorter', []).length <= 32);
});

// ---------- who is called ----------
const calls = (t, from = 's1') => { const c = J.calls(t, SEATS, from); return [c.all ? 'all' : '', c.user ? 'user' : '', ...c.to].filter(Boolean).join(' '); };
test('@Name calls a chat, however it is written', () => {
  assert.strictEqual(calls('@Claude 1 please look at the cart page.'), 's2');
  assert.strictEqual(calls('Ready for review, @gpt 1 and `@Gemini 1`.'), 's3 s4');
  assert.strictEqual(calls('@claude_1, @GPT-1: joined.'), 's2 s3');
  assert.strictEqual(calls('@all the plan is below'), 'all');
  assert.strictEqual(calls('**@everyone** stop, please'), 'all');
  assert.strictEqual(calls('@user which of the two colours?'), 'user');
});
test('without any @, a sentence that begins with names and a colon, a comma or "please" calls them', () => {
  assert.strictEqual(calls('Pushed the cart branch. GPT 1: please take it in, it merges cleanly.'), 's3');
  assert.strictEqual(calls('The build passes (twice). Claude 1 and GPT 1, please sign.'), 's2 s3');
  assert.strictEqual(calls('Claude 1, Gemini 1: the misses again.'), 's2 s4');
  assert.strictEqual(calls('It holds GPT 1 4117f2b, Claude 1 fd813fb and mine.'), '', 'a list of commits');
  assert.strictEqual(calls('I hold until Claude 1, GPT 1 and my own check have passed.'), '', 'in the middle of a sentence');
  assert.strictEqual(calls('@Claude 1 look at this. GPT 1: 459 of 459 passed.'), 's2', 'where an @ is used, only the @ counts');
});
test('a paragraph that begins with a name and a colon or comma calls it too', () => {
  assert.strictEqual(calls('GPT 1: your branch is joined.'), 's3');
  assert.strictEqual(calls('Tests pass.\n\nClaude 1, take the header next.'), 's2');
  assert.strictEqual(calls('**Gemini 1:** the pictures are too dark'), 's4');
});
test('a list of who did what, a quote, an address, code and the own name call nobody', () => {
  assert.strictEqual(calls('- GPT 1: the cart\n- Claude 1: the header'), '');
  assert.strictEqual(calls('> @GPT 1 please join'), '');
  assert.strictEqual(calls('Write to orders@GPT 1.example'), '');
  assert.strictEqual(calls('```\n@GPT 1 notify()\n```\nDone.'), '');
  assert.strictEqual(calls('@Planner did this'), '', 'itself');
  assert.strictEqual(calls('@GPT 12 is not here'), '', 'a longer name is another one');
  assert.strictEqual(calls('GPT 1 found it, thanks.'), '');
});
test('names that begin alike are told apart', () => {
  const two = [{ id: 'a', name: 'Shop' }, { id: 'b', name: 'Shop 2' }];
  assert.deepStrictEqual(J.calls('@Shop 2 look', two, '').to, ['b']);
  assert.deepStrictEqual(J.calls('@Shop look, 2 files', two, '').to, ['a']);
});

// ---------- the last line of a turn ----------
test('the JAM line says how a chat stands and is taken out of what goes on the page', () => {
  assert.deepStrictEqual(J.readEnd('The cart is done.\n\nJAM: done'), { text: 'The cart is done.', state: 'done', rest: '' });
  assert.deepStrictEqual(J.readEnd('Built.\n**JAM: waiting @GPT 1**'), { text: 'Built.', state: 'waiting', rest: '@GPT 1' });
  assert.deepStrictEqual(J.readEnd('`JAM: working - the footer is next`'), { text: '', state: 'working', rest: 'the footer is next' });
  assert.deepStrictEqual(J.readEnd('Nothing at the end'), { text: 'Nothing at the end', state: '', rest: '' });
  assert.strictEqual(J.readEnd('JAM: done\n\nOne more thing: the logo is missing.').state, 'done', 'a line after it does not hide it');
  assert.strictEqual(J.readEnd('Write "JAM: done" as your last line.').state, '', 'a sentence about it is not it');
});
test('words that say nothing do not go on the page', () => {
  for (const t of ['', 'Nothing to add.', 'Noted.', 'No reply needed', 'Understood, standing by.', 'OK', '(nothing new)']) assert.ok(J.saysNothing(t), t);
  for (const t of ['Read the code.', 'Agreed, I take the header.', 'Done with the cart.', 'Noted: the price is wrong in two places.', 'OK, I take the cart page and the tests for it.', 'The build fails.']) assert.ok(!J.saysNothing(t), t);
});
test('a plan and a result are known by their first word', () => {
  assert.strictEqual(J.kindOf('PLAN\n1. ...'), 'plan');
  assert.strictEqual(J.kindOf('## Plan: who does what'), 'plan');
  assert.strictEqual(J.kindOf('RESULT: the shop is live on the test address'), 'result');
  assert.strictEqual(J.kindOf('Planning is over'), 'say');
  assert.strictEqual(J.kindOf('The plan holds'), 'say');
});

// ---------- the store and the page ----------
function made(input = {}) {
  const dir = tmp(); let t = Date.UTC(2026, 11, 31, 17, 0, 0); const store = J.createJams({ dir: () => dir, now: () => (t += 60000) });
  const r = store.create({ name: 'Faster checkout', folder: dir, seats: [{ engine: 'claude', accountId: 'a1', model: 'opus', effort: 'max' }, { engine: 'codex', accountId: 'c1', model: 'gpt-6.3-astra', effort: 'persistent', speed: 'priority' }, { engine: 'claude', key: 'claude:abc', name: 'Shop design', accountId: 'a1' }], ...input });
  return { dir, store, jam: r.jam, error: r.error, tick: (ms) => { t += ms; } };
}
test('a jam needs two chats, and keeps what was picked for each', () => {
  assert.match(made({ seats: [{ engine: 'claude' }] }).error, /at least two/i);
  const { jam } = made();
  assert.deepStrictEqual(jam.seats.map((s) => s.name), ['Claude 1', 'GPT 1', 'Shop design']);
  assert.deepStrictEqual([jam.seats[1].model, jam.seats[1].effort, jam.seats[1].speed], ['gpt-6.3-astra', 'persistent', 'priority']);
  assert.deepStrictEqual(jam.seats.map((s) => s.made), [true, true, false], 'a chat that was there before is not the jam\'s own');
  assert.strictEqual(new Set(jam.seats.map((s) => s.hue)).size, 3, 'each has a colour of its own');
});
test('there is no limit on how many chats, and colours come round again', () => {
  const { jam } = made({ seats: Array.from({ length: 14 }, () => ({ engine: 'claude', accountId: 'a1' })) });
  assert.strictEqual(jam.seats.length, 14); assert.strictEqual(jam.seats[13].name, 'Claude 14'); assert.ok(jam.seats.every((s) => /^claude-[0-3]$/.test(s.hue)));
});
test('what is said is on the page, in the file, and still there after a restart', () => {
  const { store, jam, dir } = made();
  store.post(jam.id, { by: 'you', text: 'Make the checkout faster.' });
  store.post(jam.id, { by: jam.seats[0].id, text: 'PLAN\n- Claude 1: the cart\n- GPT 1: the tests' });
  store.post(jam.id, { by: jam.seats[1].id, text: '@Claude 1 the tests are in `test/cart.js`.' });
  const page = fs.readFileSync(store.pageFile(jam.id), 'utf8');
  assert.match(page, /^# Faster checkout/); assert.match(page, /## You, to everyone \| Dec 31/); assert.match(page, /## GPT 1, to Claude 1 \|/); assert.match(page, /Make the checkout faster\./);
  assert.strictEqual(store.get(jam.id).posts[1].kind, 'plan');
  store.saveNow(jam.id);
  const again = J.createJams({ dir: () => dir }); const j2 = again.get(jam.id);
  assert.deepStrictEqual(j2.posts.map((p) => [p.n, p.by, p.kind]), [[1, 'you', 'say'], [2, 's1', 'plan'], [3, 's2', 'say']]);
});
test('pictures are copied beside the page, so they stay when the chat cleans up', () => {
  const { store, jam, dir } = made(); const png = path.join(dir, 'shot one.png'); fs.writeFileSync(png, 'png');
  const p = store.post(jam.id, { by: 's1', text: `Before and after:\n\n![the cart](${png})` });
  const m = /!\[the cart\]\(<?([^)>]+)>?\)/.exec(p.text); assert.ok(m, p.text); assert.notStrictEqual(m[1], png); fs.unlinkSync(png); assert.ok(fs.existsSync(m[1]));
  const doc = path.join(dir, 'notes.pdf'); fs.writeFileSync(doc, 'x'); const shot = path.join(dir, 'two.png'); fs.writeFileSync(shot, 'y');
  const u = store.post(jam.id, { by: 'you', text: 'Look at these', files: [shot, doc, path.join(dir, 'gone.png')] });
  assert.deepStrictEqual(u.files.map((f) => f.name), ['two.png', 'notes.pdf']); assert.ok(u.files[0].path.startsWith(store.folder(jam.id))); assert.strictEqual(u.files[1].path, doc, 'only pictures are copied');
});
test('words somebody wrote into the file by hand are taken onto the page, and the file is not lost', () => {
  const { store, jam } = made(); store.post(jam.id, { by: 'you', text: 'Go.' });
  fs.appendFileSync(store.pageFile(jam.id), '\nGPT 1 here: I take the tests.\n');
  const got = store.takeForeign(jam.id, 's2'); assert.strictEqual(got.length, 1); assert.strictEqual(got[0].by, 's2'); assert.match(got[0].text, /I take the tests/);
  assert.strictEqual(store.takeForeign(jam.id, 's2').length, 0, 'once');
  store.post(jam.id, { by: 's1', text: 'Fine.' }); assert.match(fs.readFileSync(store.pageFile(jam.id), 'utf8'), /I take the tests[\s\S]*Fine\./);
});

// ---------- what a chat is told ----------
test('the first message to a chat says who it is, who the others are, where the page is and how to speak', () => {
  const { store, jam } = made(); store.post(jam.id, { by: 'you', text: 'Make the checkout faster.' });
  const t = J.wakeText(store.get(jam.id), 's2', { page: store.pageFile(jam.id), say: 'C:\\say\\s2', first: true });
  assert.match(t, /^\[Tasmeer Multi jam "Faster checkout"/); assert.match(t, /You are "GPT 1"/); assert.match(t, /- Claude 1 \(Claude/); assert.match(t, /- Shop design \(Claude/); assert.ok(t.includes(store.pageFile(jam.id)));
  assert.ok(t.includes('C:\\say\\s2'), 'GPT speaks through a file'); assert.doesNotMatch(t, /send_message/);
  assert.match(t, /Claude 1 writes the plan/); assert.match(t, /You, to everyone[\s\S]*Make the checkout faster\./); assert.match(t, /JAM: done/);
  const c = J.wakeText(store.get(jam.id), 's1', { page: 'p', say: '', tool: 'jam:' + jam.id, first: true });
  assert.match(c, /send_message[\s\S]*jam:/); assert.match(c, /You open/);
});
test('later messages bring only what is new to that chat, never its own words, and stay short', () => {
  const { store, jam } = made(); store.post(jam.id, { by: 'you', text: 'Go.' }); store.read(jam.id, 's1', 1);
  store.post(jam.id, { by: 's1', text: 'MY OWN WORDS' }); store.post(jam.id, { by: 's2', text: '@Claude 1 the test fails.' });
  assert.match(J.wakeText(store.get(jam.id), 's1', { page: 'p', say: 'C:\\say\\s1' }), /in the folder "C:\\say\\s1"\./, 'where it speaks is said each time');
  const t = J.wakeText(store.get(jam.id), 's1', { page: 'p' });
  assert.match(t, /the test fails/); assert.doesNotMatch(t, /MY OWN WORDS/); assert.doesNotMatch(t, /\bGo\.\n/); assert.ok(t.length < 1500, String(t.length));
});
test('a long absence is caught up with the newest words in full and the older ones shortened', () => {
  const { store, jam } = made(); for (let i = 0; i < 40; i += 1) store.post(jam.id, { by: 's2', text: `Message ${i}. ` + 'long words '.repeat(200) + `END${i}` });
  const t = J.wakeText(store.get(jam.id), 's1', { page: 'THE-PAGE' });
  assert.ok(t.length < 34000, String(t.length)); assert.match(t, /END39/); assert.doesNotMatch(t, /END0\b/); assert.match(t, /THE-PAGE/); assert.match(t, /Message 39/);
});
test('the wake-up message is recognised again in a chat\'s history', () => {
  const { store, jam } = made(); store.post(jam.id, { by: 'you', text: 'Go.' }); store.post(jam.id, { by: 's2', text: 'Hello @Claude 1' });
  const t = J.wakeText(store.get(jam.id), 's1', { page: 'p' }); const r = J.readWake(t);
  assert.strictEqual(r.name, 'Faster checkout'); assert.deepStrictEqual(r.from, ['You', 'GPT 1']);
  assert.strictEqual(J.readWake('hello'), null);
  const own = J.directText(store.get(jam.id), 's1', 'What do you think?', { page: 'p' }); assert.strictEqual(J.readWake(own).direct, 'What do you think?');
});

test('in the list, a chat made for a jam is named by who it is in it, never by the first line of its instructions', () => {
  const { cleanTitle } = require('../src/history.js'); const { store, jam } = made(); store.post(jam.id, { by: 'you', text: 'Go.' }); assert.strictEqual(cleanTitle(J.wakeText(store.get(jam.id), 's1', { page: 'p', first: true })), 'Claude 1 (Faster checkout)'); assert.strictEqual(cleanTitle(J.wakeText(store.get(jam.id), 's1', { page: 'p' })), 'From the jam "Faster checkout"');
});

// ---------- who starts next ----------
const names = (jam, o) => J.due(jam, o).map((x) => x.id);
test('the user\'s words start everybody; words to one start that one', () => {
  const { store, jam } = made(); store.post(jam.id, { by: 'you', text: 'Go.' }); assert.deepStrictEqual(names(store.get(jam.id)), ['s1', 's2', 's3']);
  for (const s of jam.seats) store.read(jam.id, s.id, 1);
  store.post(jam.id, { by: 'you', text: 'And you check it.', to: ['s2'] }); assert.deepStrictEqual(names(store.get(jam.id)), ['s2']);
});
test('a chat is started when it is called, or when the one it waits for has spoken; not by talk to somebody else', () => {
  const { store, jam } = made(); store.post(jam.id, { by: 'you', text: 'Go.' }); for (const s of jam.seats) store.read(jam.id, s.id, 1);
  store.post(jam.id, { by: 's1', text: '@GPT 1 please test.' }); assert.deepStrictEqual(names(store.get(jam.id)), ['s2']);
  store.read(jam.id, 's2', 2); store.stand(jam.id, 's3', 'waiting', ['s2']); assert.deepStrictEqual(names(store.get(jam.id)), []);
  store.post(jam.id, { by: 's2', text: 'All green.' }); assert.deepStrictEqual(names(store.get(jam.id)), ['s3']);
});
test('one that waits for another is not woken by what that one says in the middle of its work, only when it is called or the other one stops', () => {
  const { store, jam } = made(); store.post(jam.id, { by: 'you', text: 'Go.' }); for (const s of jam.seats) store.read(jam.id, s.id, 1); store.stand(jam.id, 's3', 'waiting', ['s2']); store.stand(jam.id, 's2', 'working'); const up = () => names(store.get(jam.id)).includes('s3');
  store.post(jam.id, { by: 's2', text: 'I take the tests.', mid: true }); assert.strictEqual(up(), false, 'only words on the way');
  store.stand(jam.id, 's2', 'done'); assert.strictEqual(up(), true, 'it stopped, without a last word'); store.stand(jam.id, 's2', 'working'); assert.strictEqual(up(), false);
  store.post(jam.id, { by: 's2', text: '@' + jam.seats[2].name + ' half of them are green.', mid: true }); assert.strictEqual(up(), true, 'called');
});
test('a chat that could not start is not due again for the same words, only for new ones of yours', () => {
  const { store, jam } = made(); store.post(jam.id, { by: 'you', text: 'Go.' }); for (const s of jam.seats.slice(1)) store.read(jam.id, s.id, 1); assert.deepStrictEqual(names(store.get(jam.id)), ['s1']);
  store.stand(jam.id, 's1', 'stopped', [], 'Its copy could not be made.'); store.setSeat(jam.id, 's1', { failedAt: 1 }); assert.deepStrictEqual(names(store.get(jam.id)), []);
  store.post(jam.id, { by: 'you', text: 'Try again.', to: ['s1'] }); assert.deepStrictEqual(names(store.get(jam.id)), ['s1']); assert.match(J.wakeText(store.get(jam.id), 's1', { page: 'p' }), /Go\.[\s\S]*Try again\./);
});
test('names in code are not calls for everybody or for you; a chat called in code marks is still called', () => {
  assert.strictEqual(calls('Add the `@all` decorator to it.'), ''); assert.strictEqual(calls('Install `@user/pkg` and thank @all-contributors.'), ''); assert.strictEqual(calls('See @user/pkg.'), ''); assert.strictEqual(calls('`@GPT 1` please look.'), 's3');
  assert.strictEqual(calls('@all: go'), 'all'); assert.strictEqual(calls('@all - go on.'), 'all'); assert.strictEqual(calls("It is @user's call."), 'user'); assert.strictEqual(calls('Ready @all.'), 'all');
});
test('one that said it goes on is started again; one that is done waits to be called', () => {
  const { store, jam } = made(); store.post(jam.id, { by: 'you', text: 'Go.' }); for (const s of jam.seats) { store.read(jam.id, s.id, 1); store.stand(jam.id, s.id, 'done'); }
  store.stand(jam.id, 's1', 'working'); assert.deepStrictEqual(names(store.get(jam.id)), ['s1']);
});
test('answer-once jams: only the user starts anybody', () => {
  const { store, jam } = made({ untilDone: false }); store.post(jam.id, { by: 'you', text: 'Which name is best?' }); assert.strictEqual(names(store.get(jam.id)).length, 3); for (const s of jam.seats) store.read(jam.id, s.id, 1);
  store.post(jam.id, { by: 's1', text: '@all I like the short one.' }); store.stand(jam.id, 's2', 'working'); assert.deepStrictEqual(names(store.get(jam.id)), []);
});
test('a paused jam starts nobody', () => {
  const { store, jam } = made(); store.post(jam.id, { by: 'you', text: 'Go.' }); store.set(jam.id, { state: 'paused' }); assert.deepStrictEqual(names(store.get(jam.id)), []);
});

// ---------- when it is over, and when it stands still ----------
test('it is over when every chat says done; else it stands still and says who waits for whom', () => {
  const { store, jam } = made(); store.post(jam.id, { by: 'you', text: 'Go.' }); for (const s of jam.seats) { store.read(jam.id, s.id, 1); store.stand(jam.id, s.id, 'done'); }
  assert.strictEqual(J.standing(store.get(jam.id)).is, 'over');
  store.stand(jam.id, 's1', 'waiting', ['s2']); const st = J.standing(store.get(jam.id)); assert.strictEqual(st.is, 'still'); assert.match(st.why, /Claude 1 waits for GPT 1/);
  store.stand(jam.id, 's1', 'stopped', [], 'Its account reached the usage limit.'); assert.match(J.standing(store.get(jam.id)).why, /Claude 1 stopped/);
});
test('two that only talk to each other are stopped after a while, work resets the count', () => {
  const { store, jam } = made(); const lim = J.talkLimit(store.get(jam.id)); assert.ok(lim >= 8);
  for (let i = 0; i < lim; i += 1) store.turnEnded(jam.id, 's1', { steps: 0 }); assert.ok(J.onlyTalk(store.get(jam.id)));
  store.turnEnded(jam.id, 's1', { steps: 3 }); assert.ok(!J.onlyTalk(store.get(jam.id)));
});

// ---------- changing who is in ----------
test('a chat can join and leave in the middle; a renamed one keeps its words', () => {
  const { store, jam } = made(); store.post(jam.id, { by: 's2', text: 'Tests are green.' });
  const r = store.addSeat(jam.id, { engine: 'antigravity', accountId: 'g1' }); assert.strictEqual(r.seat.name, 'Gemini 1'); assert.strictEqual(r.seat.read, 0, 'it reads the page from its start');
  store.setSeat(jam.id, 's2', { name: 'Tester' }); assert.match(fs.readFileSync(store.pageFile(jam.id), 'utf8'), /## Tester/);
  store.removeSeat(jam.id, 's2'); assert.deepStrictEqual(store.get(jam.id).seats.map((s) => s.name), ['Claude 1', 'Shop design', 'Gemini 1']);
  assert.strictEqual(J.whoOf(store.get(jam.id), 's2').name, 'Tester', 'what it said still has its name');
});
test('a chat sits in one jam only, and is found by its key', () => {
  const { store, jam, dir } = made(); assert.strictEqual(store.byChat('claude:abc').seat.id, 's3'); assert.strictEqual(store.byChat('claude:zzz'), null);
  assert.match(store.create({ name: 'Two', folder: dir, seats: [{ engine: 'claude', key: 'claude:abc' }, { engine: 'claude' }] }).error, /already in the jam "Faster checkout"/);
});
test('a removed jam takes its page along and leaves everything else', () => {
  const { store, jam, dir } = made(); store.post(jam.id, { by: 'you', text: 'Go.' }); const f = store.folder(jam.id); assert.ok(fs.existsSync(f));
  assert.ok(store.remove(jam.id)); assert.ok(!fs.existsSync(f)); assert.strictEqual(store.get(jam.id), null); assert.ok(fs.existsSync(dir));
});
test('a broken file is put aside, never deleted', () => {
  const { store, jam, dir } = made(); store.saveNow(jam.id); fs.writeFileSync(path.join(store.folder(jam.id), 'jam.json'), '{broken');
  const again = J.createJams({ dir: () => dir }); assert.strictEqual(again.get(jam.id), null); assert.ok(fs.readdirSync(store.folder(jam.id)).some((f) => /jam\.json\.bad/.test(f)));
});
