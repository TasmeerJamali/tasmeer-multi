// The server's socket (Dec 3, 2026): a paired phone drives the app's brain over one WebSocket. Each case starts
// a real server (server/main.js) in a child Node with the fake Claude Code and talks to it like the phone does.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { startTestServer, sleep, client } = require('./helpers/server.cjs');

const CHAT = 'claude:0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const chatFile = (srv) => path.join(srv.home, '.claude', 'projects', '-tmp-demo', '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d.jsonl');
const json = (x) => JSON.stringify(x);
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const isEv = (ch, pred = () => true) => (m) => m.t === 'ev' && m.ch === ch && pred(m.d);
async function ready(c) { await c.waitFor((m) => m.t === 'ready', 8000, 'ready'); return c; }
// a new chat from the phone: send, then open it when the app names it (the window does the same on 'select')
async function newChat(c, text, files) {
  await c.call('open', 'new');
  const r = await c.call('send', 'new', text, files);
  assert.equal(r.ok, true, json(r));
  const sel = await c.waitFor(isEv('select'), 10000, 'the new chat named');
  await c.call('open', sel.d);
  return sel.d;
}

test('access: a wrong key, another origin and calls off the list are refused', async () => {
  const srv = await startTestServer();
  try {
    const dev = await srv.pair();
    const bad = await srv.client({ device: dev, badKey: true });
    await bad.waitFor((m) => m.t === 'denied', 5000, 'denied');
    await sleep(300); assert.equal(bad.closed, 4401);
    await assert.rejects(srv.client({ device: dev, origin: 'https://evil.example' }), /refused: 403/);
    const c = await ready(await srv.client({ device: dev }));
    for (const m of ['open-file', 'reveal', 'reveal-file', 'browsers', 'save-attachment', 'open-external', 'no-such-call']) {
      const r = await c.call(m, 'x'); assert.equal(r.ok, false, m); assert.equal(r.e, 'unknown call', m);
    }
    await c.close();
  } finally { await srv.stop(); }
});

test('a window call that is not on the phone\'s list is refused, even one the app adds later', async () => {
  const http = require('node:http'); const os = require('node:os');
  const { createRpc } = require('../server/rpc'); const { createAuth } = require('../server/auth');
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-rpc-list-'));
  const auth = createAuth({ dataDir });
  const dev = auth.pair(auth.newPairing().code, 'phone');
  const rpc = createRpc({ auth, build: 'test' });
  rpc.attach({ handlers: { 'added-later': () => 'reached', 'mark-all-read': () => 'ok' }, resync() {} });
  const web = http.createServer(); rpc.listen(web);
  await new Promise((r) => web.listen(0, '127.0.0.1', r));
  const c = await ready(await client(web.address().port, { device: dev }));
  try {
    assert.equal((await c.call('mark-all-read')).ok, true, 'a listed call works');
    const r = await c.call('added-later');
    assert.equal(r.ok, false); assert.equal(r.e, 'unknown call');
  } finally { await c.close(); web.close(); }
});

// Jan 1, 2027: the server took "for whom" away from a message, so from the phone "only you" woke every chat of the jam
test('in a jam, a message from the phone goes to the chats it is for, and only to them', async () => {
  const srv = await startTestServer();
  try {
    const c = await ready(await srv.client({ device: await srv.pair() })); const seat = { accountId: 'main-claude' };
    const made = (await c.call('jam-create', { name: 'Shop', folder: srv.home, seats: [seat, seat] })).v; assert.ok(made && made.key, json(made)); await c.call('open', made.key);
    const mine = (words) => c.waitFor(isEv('append', (d) => d.key === made.key && d.items.some((p) => p.by === 'you' && p.text === words)), 8000, words).then((m) => m.d.items.find((p) => p.by === 'you'));
    assert.equal((await c.call('send', made.key, 'Only you.', [], ['s2'])).v, 'sent'); const one = await mine('Only you.'); assert.deepEqual([one.to, one.all], [['s2'], false]);
    assert.equal((await c.call('send-now', made.key, 'You too.', [], ['s1'])).v, 'sent'); assert.deepEqual((await mine('You too.')).to, ['s1']);
    assert.equal((await c.call('send', made.key, 'All of you.', [])).v, 'sent'); assert.equal((await mine('All of you.')).all, true);
    await c.close();
  } finally { await srv.stop(); }
});

test('a paired phone opens a chat, sends, and gets the reply', async () => {
  const srv = await startTestServer();
  try {
    const c = await ready(await srv.client({ device: await srv.pair() }));
    assert.equal((await c.call('init')).ok, true);
    const key = await newChat(c, 'hello there');
    await c.waitFor((m) => m.t === 'ev' && json(m.d).includes('ANSWER hello there'), 10000, 'the answer');
    await c.waitFor(isEv('sessions', (d) => d.some((s) => s.key === key)), 10000, 'the chat in the list');
    await c.close();
  } finally { await srv.stop(); }
});

test('words arrive within 300 ms', async () => {
  const srv = await startTestServer();
  try {
    const c = await ready(await srv.client({ device: await srv.pair() }));
    await c.call('init'); await c.call('open', 'new');
    await c.call('send', 'new', '[STAMP] how fast');
    const m = await c.waitFor((x) => x.t === 'ev' && x.ch === 'live' && x.d.live && /STAMP:\d+/.test(x.d.live.text || ''), 10000, 'the stamped words');
    const lag = Date.now() - Number(m.d.live.text.match(/STAMP:(\d+)/)[1]);
    assert.ok(lag < 300, `${lag} ms`);
  } finally { await srv.stop(); }
});

test('Send now and Stop work from the phone', async () => {
  const srv = await startTestServer({ env: { TM_FAKE_STEP_MS: '1500' } });
  try {
    const c = await ready(await srv.client({ device: await srv.pair() }));
    await c.call('init');
    const key = await newChat(c, '[STEP] one');
    await c.waitFor(isEv('live', (d) => d.key === key && d.live), 8000, 'the run');
    assert.equal((await c.call('send-now', key, 'two')).ok, true);
    await c.waitFor(isEv('live', (d) => d.key === key && d.live && (d.live.said || []).some((s) => s.text === 'two' && s.taken)), 10000, 'two taken by Claude');
    await c.waitFor(isEv('live', (d) => d.key === key && !d.live), 10000, 'the run over');
    assert.equal((await c.call('send', key, '[STEP] three')).ok, true);
    await c.waitFor(isEv('live', (d) => d.key === key && d.live), 8000, 'the second run');
    assert.equal((await c.call('stop', key)).ok, true);
    await c.waitFor(isEv('live', (d) => d.key === key && !d.live), 6000, 'stopped');
  } finally { await srv.stop(); }
});

// Dec 5, 2026 (key accounts): a phone can add one with a key; the key stays on the server and never comes back to any
// phone, in any message; the export leaves keys out.
test('from the phone: a key account is added with its key, which never comes back in any message', async () => {
  const KEY = 'sk-test-phone-0123456789'; // made up
  const srv = await startTestServer();
  try {
    const c = await ready(await srv.client({ device: await srv.pair() }));
    await c.call('init');
    const list = await c.call('key-providers');
    assert.equal(list.ok, true); assert.equal(list.v[0].id, 'openrouter');
    const r = await c.call('add-key-account', { provider: 'openrouter', engine: 'claude', key: KEY, model: 'google/gemini-3-pro' });
    assert.equal(r.ok, true, JSON.stringify(r)); assert.ok(r.v && r.v.id, JSON.stringify(r.v));
    const acc = await c.waitFor(isEv('accounts', (d) => d.accounts.some((a) => a.id === r.v.id)), 8000, 'the key account in the list');
    const a = acc.d.accounts.find((x) => x.id === r.v.id);
    assert.equal(a.signedIn, true); assert.equal(a.label, 'OpenRouter, google/gemini-3-pro');
    assert.equal((await c.call('edit-key-account', { id: r.v.id, model: 'x-ai/grok-4' })).v.ok, true);
    await c.waitFor(isEv('accounts', (d) => d.accounts.some((x) => x.id === r.v.id && x.byok.model === 'x-ai/grok-4')), 8000, 'the new model');
    assert.equal(c.msgs.some((m) => JSON.stringify(m).includes(KEY)), false, 'the key is in no message the phone got');
  } finally { await srv.stop(); }
});
test('the export leaves every key out', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'server', 'export.js'), 'utf8');
  assert.match(src.match(/const NEVER = \[[^\]]*\]/)[0], /'byok-key'/);
});

// Dec 3, 2026: a message typed while Claude works goes into the reply; "Read it now" and "Take back" on it.
test('from the phone: a message typed while Claude works goes into the reply, and Read it now and Take back work', async () => {
  const srv = await startTestServer({ env: { TM_FAKE_STEP_MS: '4000', TM_FAKE_NOW_GRACE_MS: '100' } });
  try {
    const c = await ready(await srv.client({ device: await srv.pair() }));
    await c.call('init');
    const key = await newChat(c, '[STEP] one');
    await c.waitFor(isEv('live', (d) => d.key === key && d.live && (d.live.running || []).length), 8000, 'the step');
    assert.equal((await c.call('send', key, 'oops')).v, 'sent-in');
    const s1 = await c.waitFor(isEv('live', (d) => d.key === key && d.live && (d.live.said || []).some((s) => s.text === 'oops')), 5000, 'oops in the reply');
    const back = await c.call('take-back', key, s1.d.live.said.find((s) => s.text === 'oops').id);
    assert.equal(back.ok, true); assert.equal(back.v, 'oops');
    assert.equal((await c.call('send', key, 'read me')).v, 'sent-in');
    const t0 = Date.now();
    assert.equal((await c.call('read-now', key)).v, true);
    await c.waitFor(isEv('live', (d) => d.key === key && d.live && (d.live.said || []).some((s) => s.text === 'read me' && s.taken)), 5000, 'read me taken by Claude');
    assert.ok(Date.now() - t0 < 3000, 'the 4 s step was cut short');
    await c.waitFor(isEv('live', (d) => d.key === key && !d.live), 10000, 'the run over');
  } finally { await srv.stop(); }
});

test('a Claude question is answered from the phone', async () => {
  const srv = await startTestServer();
  try {
    const c = await ready(await srv.client({ device: await srv.pair() }));
    await c.call('init'); await c.call('open', 'new');
    await c.call('send', 'new', '[ASK] colour');
    const m = await c.waitFor(isEv('live', (d) => d.live && d.live.ask), 10000, 'the question');
    const r = await c.call('answer', m.d.key, m.d.live.ask.id, { decision: 'allow', answers: { 'Pick one': 'Blue' } });
    assert.equal(r.ok, true); assert.equal(r.v, true);
    const sel = await c.waitFor(isEv('select'), 10000, 'the chat named');
    await c.call('open', sel.d);
    await c.waitFor((x) => x.t === 'ev' && json(x.d).includes('PICKED Blue'), 10000, 'the answer used');
  } finally { await srv.stop(); }
});

test('a phone can open a side chat and gets it back when it comes back on that chat (only then)', async () => {
  const srv = await startTestServer();
  try {
    const dev = await srv.pair();
    const c = await ready(await srv.client({ device: dev, view: CHAT }));
    await c.call('init'); await c.call('open', CHAT);
    const r = await c.call('side-new', CHAT, 30);
    assert.equal(r.ok, true, json(r)); const key = r.v && r.v.key; assert.ok(key, json(r.v));
    await c.waitFor(isEv('side-view', (d) => !!d && d.key === key), 5000, 'the side chat beside');
    await c.close();
    const back = await ready(await srv.client({ device: dev, view: CHAT })); // the phone says which chat it is on
    await back.waitFor(isEv('sides', (d) => Array.isArray(d) && d.some((s) => s.key === key)), 5000, 'the side chats');
    const again = await back.waitFor(isEv('side-view', (d) => !!d && d.key === key), 5000, 'the side chat beside again');
    assert.equal(again.d.again, true, 'marked as sent again');
    await back.close();
    const other = await ready(await srv.client({ device: dev, view: 'claude:5f6e7d8c-9b0a-4c1d-8e2f-3a4b5c6d7e8f' }));
    await other.waitFor(isEv('sides'), 5000, 'the side chats');
    await sleep(800);
    assert.ok(!other.msgs.some(isEv('side-view', (d) => !!d)), 'not sent to a phone on another chat');
    await other.close();
  } finally { await srv.stop(); }
});

test('adding an account from the phone: the sign-in sheet gets the link, and a pasted code signs it in', async () => {
  const srv = await startTestServer({ env: { TM_LOGIN_FAKE: path.join(__dirname, 'fixtures', 'fake-login.cjs'), TM_LOGIN_FAKE_DIR: path.join(__dirname, 'fixtures', 'signin'), FAKE_LOGIN_PASTE: '1' } });
  try {
    const c = await ready(await srv.client({ device: await srv.pair() }));
    await c.call('init');
    const added = await c.call('add-account', { engine: 'claude', name: 'Second' });
    assert.equal(added.ok, true);
    const link = await c.waitFor((m) => m.t === 'host' && m.kind === 'signin' && m.d.step === 'link' && m.d.paste, 8000, 'the sign-in link');
    assert.equal(new URL(link.d.url).host, 'claude.ai');
    assert.equal((await c.call('signin-code', link.d.flow, 'GOOD#STATE')).v, true);
    await c.waitFor((m) => m.t === 'host' && m.kind === 'signin' && m.d.step === 'done', 8000, 'signed in');
    await c.waitFor(isEv('accounts', (d) => d.accounts.some((a) => a.id === added.v && a.signedIn)), 8000, 'the account shown signed in');
  } finally { await srv.stop(); }
});

const LOGIN_ENV = { TM_LOGIN_FAKE: path.join(__dirname, 'fixtures', 'fake-login.cjs'), TM_LOGIN_FAKE_DIR: path.join(__dirname, 'fixtures', 'signin') };
const signinMsg = (pred) => (m) => m.t === 'host' && m.kind === 'signin' && pred(m.d);

test('a sign-in still running shows again on the phone that comes back, and its code still signs it in', async () => {
  const srv = await startTestServer({ env: { ...LOGIN_ENV, FAKE_LOGIN_PASTE: '1' } });
  try {
    const dev = await srv.pair();
    const c = await ready(await srv.client({ device: dev }));
    await c.call('init');
    const added = await c.call('add-account', { engine: 'claude', name: 'Second' });
    const link = await c.waitFor(signinMsg((d) => d.step === 'link' && d.paste), 8000, 'the sign-in link');
    await c.close(); // the phone went to the browser and lost its link, or its page
    const back = await ready(await srv.client({ device: dev }));
    const again = await back.waitFor(signinMsg((d) => d.flow === link.d.flow && d.step === 'link'), 5000, 'the sign-in shown again');
    assert.equal(again.d.url, link.d.url); assert.equal(again.d.paste, true); assert.equal(again.d.replay, true);
    assert.equal((await back.call('signin-code', link.d.flow, 'GOOD#STATE')).v, true);
    await back.waitFor(signinMsg((d) => d.flow === link.d.flow && d.step === 'done'), 8000, 'signed in');
    await back.waitFor(isEv('accounts', (d) => d.accounts.some((a) => a.id === added.v && a.signedIn)), 8000, 'the account signed in');
    await back.close();
  } finally { await srv.stop(); }
});

test('a sign-in that finished while the phone was away is told to it when it comes back', async () => {
  const srv = await startTestServer({ env: { ...LOGIN_ENV, FAKE_LOGIN_WAIT: '1500' } });
  try {
    const dev = await srv.pair();
    const c = await ready(await srv.client({ device: dev }));
    await c.call('init');
    await c.call('add-account', { engine: 'codex', name: 'Work' });
    const link = await c.waitFor(signinMsg((d) => d.step === 'link' && d.code), 8000, 'the device code');
    await c.close();
    await sleep(2500); // it signs in while nobody is connected
    const back = await ready(await srv.client({ device: dev }));
    const told = await back.waitFor(signinMsg((d) => d.flow === link.d.flow && d.step !== 'link'), 5000, 'how it ended');
    assert.equal(told.d.step, 'done'); assert.equal(told.d.replay, true);
    await back.close();
  } finally { await srv.stop(); }
});

test('the folder picker lists the server folders, makes one, and a new chat runs there; nothing outside home is taken', async () => {
  const srv = await startTestServer();
  try {
    const c = await ready(await srv.client({ device: await srv.pair() }));
    await c.call('init'); await c.call('open', 'new');
    const made = await c.call('folder-create', 'shed-planner');
    assert.equal(made.v, path.join(srv.home, 'code', 'shed-planner'));
    const listed = await c.call('folders');
    assert.deepEqual(listed.v.items.map((i) => i.name), ['shed-planner']);
    assert.equal(typeof listed.v.gh.installed, 'boolean');
    let picking = c.call('pick-folder');
    let ask = await c.waitFor((m) => m.t === 'host' && m.kind === 'pick-folder', 5000, 'the picker');
    c.send({ t: 'host-ret', id: ask.id, v: path.dirname(srv.home) }); // outside home: refused
    await picking;
    picking = c.call('pick-folder');
    ask = await c.waitFor((m) => m.t === 'host' && m.kind === 'pick-folder' && m.id !== ask.id, 5000, 'the picker again');
    c.send({ t: 'host-ret', id: ask.id, v: made.v });
    await picking;
    await c.waitFor(isEv('chat-prefs', (d) => d.key === 'new' && d.cwd === made.v), 5000, 'the new chat set to run there');
  } finally { await srv.stop(); }
});

test('a menu becomes a sheet, and its tap runs the item', async () => {
  const srv = await startTestServer();
  try {
    const c = await ready(await srv.client({ device: await srv.pair() }));
    await c.call('init');
    await c.waitFor(isEv('sessions', (d) => d.some((s) => s.key === CHAT)), 8000, 'the fixture chat');
    await c.call('chat-menu', CHAT);
    const menu = await c.waitFor((m) => m.t === 'host' && m.kind === 'menu', 5000, 'the menu');
    const labels = menu.d.items.map((i) => i.label);
    assert.ok(!labels.includes('Show history file') && !labels.includes('Open folder it runs in'), labels.join(' | '));
    assert.deepEqual(menu.d.items.find((i) => i.label === 'Copy chat id').copy, '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d');
    const pin = menu.d.items.find((i) => i.label === 'Pin to top');
    c.send({ t: 'host-ret', id: menu.id, v: pin.id });
    await c.waitFor(isEv('org', (d) => d.meta && d.meta[CHAT] && d.meta[CHAT].pin), 5000, 'the chat pinned');
  } finally { await srv.stop(); }
});

test('delete asks first and deletes on the right button; export downloads the text', async () => {
  const srv = await startTestServer();
  try {
    const c = await ready(await srv.client({ device: await srv.pair() }));
    await c.call('init');
    await c.waitFor(isEv('sessions', (d) => d.some((s) => s.key === CHAT)), 8000, 'the fixture chat');
    await c.call('export-chat', CHAT);
    const dl = await c.waitFor((m) => m.t === 'host' && m.kind === 'download', 5000, 'the download');
    assert.match(dl.d.name, /\.md$/); assert.match(dl.d.text, /Plan the garden shed build/);
    const done = c.call('delete-chat', CHAT);
    const q = await c.waitFor((m) => m.t === 'host' && m.kind === 'dialog', 5000, 'the question');
    const del = q.d.buttons.findIndex((b) => /delete/i.test(b));
    assert.ok(del > 0, json(q.d.buttons));
    c.send({ t: 'host-ret', id: q.id, v: del });
    await done;
    assert.equal(fs.existsSync(chatFile(srv)), false);
  } finally { await srv.stop(); }
});

test('a question left open resolves as Cancel when the phone drops, and a late answer does nothing', async () => {
  const srv = await startTestServer();
  try {
    const dev = await srv.pair();
    const c = await ready(await srv.client({ device: dev }));
    await c.call('init');
    await c.waitFor(isEv('sessions', (d) => d.some((s) => s.key === CHAT)), 8000, 'the fixture chat');
    c.call('delete-chat', CHAT);
    const q = await c.waitFor((m) => m.t === 'host' && m.kind === 'dialog', 5000, 'the question');
    await c.close(); await sleep(400);
    assert.equal(fs.existsSync(chatFile(srv)), true);
    const c2 = await ready(await srv.client({ device: dev }));
    c2.send({ t: 'host-ret', id: q.id, v: q.d.buttons.findIndex((b) => /delete/i.test(b)) });
    await sleep(600);
    assert.equal(fs.existsSync(chatFile(srv)), true);
  } finally { await srv.stop(); }
});

test('the newest visible device takes over; a hidden one does not; focus takes it back', async () => {
  const srv = await startTestServer();
  try {
    const a = await srv.client({ device: await srv.pair('A') });
    assert.equal((await ready(a)).msgs.find((m) => m.t === 'ready').active, true);
    const b = await srv.client({ device: await srv.pair('B') });
    const rb = await b.waitFor((m) => m.t === 'ready', 8000, 'B ready');
    assert.equal(rb.active, true);
    await a.waitFor((m) => m.t === 'inactive', 5000, 'A told');
    await b.waitFor(isEv('sessions'), 5000, 'B resynced');
    assert.deepEqual(b.msgs.filter((m) => m.t === 'ev').slice(0, 5).map((m) => m.ch), ['accounts', 'org', 'collapsed', 'commands', 'sessions']);
    const r = await a.call('init'); assert.equal(r.ok, false); assert.equal(r.e, 'inactive');
    a.send({ t: 'focus' });
    await a.waitFor((m) => m.t === 'ready' && m.active && a.msgs.indexOf(m) > 0, 5000, 'A active again');
    await b.waitFor((m) => m.t === 'inactive', 5000, 'B told');
    const h = await srv.client({ device: await srv.pair('hidden'), visible: false });
    const rh = await h.waitFor((m) => m.t === 'ready', 8000, 'hidden ready');
    assert.equal(rh.active, false);
    assert.equal((await a.call('commands')).ok, true, 'A stays in charge');
  } finally { await srv.stop(); }
});

test('reconnect gets a full resync with the run still going, and no duplicates', async () => {
  const srv = await startTestServer({ env: { TM_FAKE_STEP_MS: '4000' } });
  try {
    const dev = await srv.pair();
    const a = await ready(await srv.client({ device: dev }));
    await a.call('init');
    const key = await newChat(a, '[STEP] one');
    await a.waitFor(isEv('live', (d) => d.key === key && d.live), 8000, 'the run');
    await a.close();
    const a2 = await ready(await srv.client({ device: dev, view: key }));
    const run = await a2.waitFor(isEv('live', (d) => d.key === key && d.live), 8000, 'the run, after reconnecting');
    assert.match(run.d.live.user || '', /one/, 'the running message shows while it works');
    await a2.waitFor(isEv('view', (d) => d.key === key), 8000, 'the chat opened again');
    await a2.waitFor(isEv('live', (d) => d.key === key && !d.live), 12000, 'the run over');
    const from = a2.msgs.length; await a2.call('open', key);
    const view = await a2.waitFor((m) => a2.msgs.indexOf(m) >= from && m.t === 'ev' && m.ch === 'view' && m.d.key === key, 8000, 'the chat, after the run');
    const mine = view.d.items.filter((i) => i.role === 'user' && /\bone\b/.test(i.text || ''));
    assert.equal(mine.length, 1, json(view.d.items.map((i) => [i.role, i.text])));
  } finally { await srv.stop(); }
});

test('a removed device is cut off at once', async () => {
  const srv = await startTestServer();
  try {
    const devA = await srv.pair('A');
    const a = await ready(await srv.client({ device: devA, visible: false }));
    const b = await ready(await srv.client({ device: await srv.pair('B') }));
    const list = await b.call('devices');
    assert.deepEqual(list.v.map((d) => d.name).sort(), ['A', 'B']);
    assert.equal(list.v.find((d) => d.name === 'B').current, true);
    assert.ok(!json(list.v).includes(devA.key), 'no keys');
    assert.equal((await b.call('device-remove', devA.deviceId)).v, true);
    for (let i = 0; i < 30 && a.closed == null; i += 1) await sleep(100);
    assert.equal(a.closed, 4403);
  } finally { await srv.stop(); }
});

// Dec 3, 2026: a message typed while Claude works goes into the reply (Claude reads it after the step it is on); one
// Claude has not read when the server stops is handed back and saved, so it is queued after the restart.
test('shutdown leaves no run behind, and a message Claude had not read yet is queued after the restart', { skip: process.platform === 'win32' && 'Windows has no SIGTERM handler to test; the server runs on Linux' }, async () => {
  const argvFile = path.join(require('node:os').tmpdir(), 'tm-argv-' + Date.now() + '.jsonl');
  const srv = await startTestServer({ env: { TM_FAKE_STEP_MS: '8000', TM_FAKE_ARGV_FILE: argvFile } });
  let srv2 = null;
  try {
    const dev = await srv.pair();
    const c = await ready(await srv.client({ device: dev }));
    await c.call('init');
    const key = await newChat(c, '[STEP] long one');
    await c.waitFor(isEv('live', (d) => d.key === key && d.live), 8000, 'the run');
    for (let i = 0; i < 50 && !fs.existsSync(argvFile); i += 1) await sleep(100); // the run starts in the app a moment before the process does
    const pid = JSON.parse(fs.readFileSync(argvFile, 'utf8').trim().split('\n')[0]).pid;
    assert.equal(alive(pid), true);
    assert.equal((await c.call('send', key, 'queued two')).v, 'sent-in');
    await c.waitFor(isEv('live', (d) => d.key === key && d.live && (d.live.said || []).some((s) => s.text === 'queued two' && !s.taken)), 5000, 'in the reply, not read yet');
    await srv.stop('SIGTERM');
    for (let i = 0; i < 20 && alive(pid); i += 1) await sleep(100);
    assert.equal(alive(pid), false, 'the fake Claude is gone');
    srv2 = await startTestServer({ reuse: srv, env: { TM_FAKE_STEP_MS: '8000' } });
    const c2 = await ready(await srv2.client({ device: dev, view: key }));
    await c2.waitFor(isEv('queue', (d) => d.key === key && d.items.some((i) => i.text === 'queued two')), 8000, 'still queued after the restart');
  } finally { if (srv2) await srv2.stop(); await srv.stop(); }
});

// ---------- review fixes (Dec 3, 2026): a slow or locked-out proof is not a wrong key; control follows the person ----------
test('a slow proof is not a wrong key: the server closes with 4408 and the device stays paired', async () => {
  const srv = await startTestServer({ env: { TM_PROOF_MS: '300' } });
  try {
    const dev = await srv.pair();
    const slow = await srv.client({}); // never answers the challenge
    for (let i = 0; i < 40 && slow.closed == null; i += 1) await sleep(100);
    assert.equal(slow.closed, 4408);
    const again = await srv.client({ device: dev });
    assert.equal((await again.waitFor((m) => m.t === 'ready', 5000, 'ready')).active, true, 'the same key still works');
  } finally { await srv.stop(); }
});

test('during the proof lockout a right key is told to wait (4429), never that it is wrong', async () => {
  const srv = await startTestServer();
  try {
    const dev = await srv.pair();
    for (let i = 0; i < 20; i += 1) { const b = await srv.client({ device: dev, badKey: true }); await b.waitFor((m) => m.t === 'denied', 5000, 'denied'); }
    const c = await srv.client({ device: dev });
    for (let i = 0; i < 40 && c.closed == null; i += 1) await sleep(100);
    assert.equal(c.closed, 4429);
    assert.ok(c.msgs.some((m) => m.t === 'denied' && m.why === 'locked'), JSON.stringify(c.msgs));
  } finally { await srv.stop(); }
});

test('the same device reconnecting takes over from its own stale socket, even while hidden', async () => {
  const srv = await startTestServer();
  try {
    const dev = await srv.pair();
    const a = await ready(await srv.client({ device: dev }));
    const back = await srv.client({ device: dev, visible: false }); // the same phone on a new link, its page not in view yet
    assert.equal((await back.waitFor((m) => m.t === 'ready', 8000, 'ready')).active, true);
    await a.waitFor((m) => m.t === 'inactive', 5000, 'the stale socket told');
  } finally { await srv.stop(); }
});

test('a visible device follows when the one in charge leaves, and coming into view takes over when nobody is in charge', async () => {
  const srv = await startTestServer();
  try {
    const a = await ready(await srv.client({ device: await srv.pair('A') }));
    const b = await srv.client({ device: await srv.pair('B'), visible: false });
    assert.equal((await b.waitFor((m) => m.t === 'ready', 8000, 'B ready')).active, false);
    const c = await srv.client({ device: await srv.pair('C'), visible: false });
    assert.equal((await c.waitFor((m) => m.t === 'ready', 8000, 'C ready')).active, false);
    b.send({ t: 'vis', visible: true }); await sleep(300);
    assert.ok(!b.msgs.some((m) => m.t === 'ready' && m.active), 'another device is in charge: coming into view does not take over');
    await a.close();
    await b.waitFor((m) => m.t === 'ready' && m.active, 5000, 'B in charge after A left');
    await b.close(); await sleep(300);
    c.send({ t: 'vis', visible: true });
    await c.waitFor((m) => m.t === 'ready' && m.active, 5000, 'C in charge on coming into view');
  } finally { await srv.stop(); }
});

test('the phone cannot point a new chat outside home, set an unknown mode, or attach files', async () => {
  const srv = await startTestServer();
  try {
    const c = await ready(await srv.client({ device: await srv.pair() }));
    await c.call('init'); await c.call('open', 'new');
    const before = c.ev('chat-prefs').filter((d) => d.key === 'new').pop();
    await c.call('set-prefs', 'new', { cwd: path.dirname(srv.home), mode: 'root' });
    await sleep(200);
    const after = c.ev('chat-prefs').filter((d) => d.key === 'new').pop();
    assert.equal(after.cwd, before.cwd, 'a folder outside home is not taken');
    assert.equal(after.mode, before.mode, 'an unknown mode is not taken');
    await c.call('set-prefs', 'new', { mode: 'ask' }); await sleep(200);
    assert.equal(c.ev('chat-prefs').filter((d) => d.key === 'new').pop().mode, 'ask', 'a real mode is');
    const key = await newChat(c, 'look at this', ['/etc/passwd']);
    await c.waitFor(isEv('live', (d) => d.key === key && !d.live), 10000, 'the run over'); // a new chat's file joins the list after its run
    const from = c.msgs.length; await c.call('open', key);
    const view = await c.waitFor((m) => c.msgs.indexOf(m) >= from && m.t === 'ev' && m.ch === 'view' && m.d.key === key, 8000, 'the chat');
    assert.ok(json(view.d).includes('look at this'), 'the message is there');
    assert.ok(!json(view.d).includes('/etc/passwd'), 'no attached path reached the chat');
  } finally { await srv.stop(); }
});

test('pairing takes JSON only, so a web page cannot post to it', async () => {
  const srv = await startTestServer();
  try {
    const { post } = require('./helpers/server.cjs');
    const r = await post(srv.port, '/api/pair', { code: 'AAAA-AAAA', name: 'x' }, { 'Content-Type': 'text/plain' });
    assert.equal(r.status, 415);
  } finally { await srv.stop(); }
});
