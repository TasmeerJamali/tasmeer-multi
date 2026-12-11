// Dot: OpenAI's agent in ChatGPT, one chat per Dot (Dec 11, 2026; Tasmeer: "i already have dot on my plan, can we
// access then from here? if yes then please make sure end to end"). The client (src/dots.js) against a stand-in of
// ChatGPT's Dot service on this PC (test/fixtures/fake-dots.cjs). The sign-ins here are made up.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createFakeDots, ROOM, SHARED_ROOM, ME, DOT_USER, OTHER } = require('./fixtures/fake-dots.cjs');
const dots = require('../src/dots');

function codexHome(tokens = { access_token: 'tok-good', account_id: 'acct-1' }) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-dots-'));
  fs.writeFileSync(path.join(d, 'auth.json'), JSON.stringify({ OPENAI_API_KEY: null, tokens: { id_token: 'x.e30.y', refresh_token: 'r', ...tokens }, last_refresh: '2026-12-10T00:00:00Z' }));
  return d;
}
async function withFake(fn) {
  const fake = createFakeDots(); const base = await fake.listen();
  const was = process.env.TM_DOTS_API_BASE; process.env.TM_DOTS_API_BASE = base;
  try { await fn(fake); } finally { if (was === undefined) delete process.env.TM_DOTS_API_BASE; else process.env.TM_DOTS_API_BASE = was; await fake.close(); }
}

test('ChatGPT itself, unless a stand-in on this PC is set: a sign-in never goes anywhere else', () => {
  const was = process.env.TM_DOTS_API_BASE;
  try {
    delete process.env.TM_DOTS_API_BASE; assert.equal(dots.base(), 'https://chatgpt.com/backend-api');
    process.env.TM_DOTS_API_BASE = 'http://127.0.0.1:5123/backend-api/'; assert.equal(dots.base(), 'http://127.0.0.1:5123/backend-api');
    process.env.TM_DOTS_API_BASE = 'http://localhost:9/b'; assert.equal(dots.base(), 'http://localhost:9/b');
    for (const bad of ['https://example.com/backend-api', 'http://127.0.0.1.example.com/x', 'http://10.0.0.5:80/x', 'file:///c:/x']) {
      process.env.TM_DOTS_API_BASE = bad; assert.equal(dots.base(), 'https://chatgpt.com/backend-api', bad);
    }
  } finally { if (was === undefined) delete process.env.TM_DOTS_API_BASE; else process.env.TM_DOTS_API_BASE = was; }
});

test("the Codex account's own ChatGPT sign-in, read from its auth.json; an API-key login or none has no Dots", () => {
  assert.deepEqual(dots.authOf(codexHome()), { token: 'tok-good', account: 'acct-1' });
  const keyOnly = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-dots-')); fs.writeFileSync(path.join(keyOnly, 'auth.json'), JSON.stringify({ OPENAI_API_KEY: 'sk-x', tokens: null }));
  assert.equal(dots.authOf(keyOnly), null);
  assert.equal(dots.authOf(path.join(os.tmpdir(), 'tm-dots-none-' + Date.now())), null);
  const bad = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-dots-')); fs.writeFileSync(path.join(bad, 'auth.json'), '{nope');
  assert.equal(dots.authOf(bad), null);
});

test('list: each Dot of the account, the primary first, none being deleted; asked with the sign-in in headers only', async () => withFake(async (fake) => {
  const c = dots.client(codexHome());
  const list = await c.list();
  assert.deepEqual(list.map((d) => [d.id, d.name, d.primary, d.scope, d.roomId]), [['f3c5a1d2-7b4e-4c1a-9e2f-0a1b2c3d4e5f~4a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b', 'TAS', true, 'personal', ROOM], ['0b8d6f4a-2c1e-4f3a-8b5d-7e9f1a3c5b7d~9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b', 'Team Dot', false, 'shared', '']]);
  const r = fake.state.requests[0];
  assert.equal(r.path, '/tbo'); assert.equal(r.query.include_room_preview, 'false');
  assert.equal(r.headers.authorization, 'Bearer tok-good'); assert.equal(r.headers['chatgpt-account-id'], 'acct-1');
  assert.match(r.headers['user-agent'], /^TasmeerMulti\//);
  assert.doesNotMatch(r.url, /tok-good/);
}));

test("rooms: each Dot's newest message, who wrote it and when you last read the room", async () => withFake(async (fake) => {
  fake.state.msg(ROOM, ME, 'hello'); const last = fake.state.msg(ROOM, DOT_USER, 'Morning check-in: two things today.');
  fake.state.rooms[ROOM].last_read_at = '2026-12-10T08:01:00Z';
  const rooms = await dots.client(codexHome()).rooms();
  const r = rooms.get('f3c5a1d2-7b4e-4c1a-9e2f-0a1b2c3d4e5f~4a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b');
  assert.equal(r.roomId, ROOM); assert.equal(r.latestId, last.id); assert.equal(r.latestAt, Date.parse(last.created_at));
  assert.equal(r.fromDot, true); assert.equal(r.preview, 'Morning check-in: two things today.');
  assert.equal(r.readAt, Date.parse('2026-12-10T08:01:00Z'));
}));

test("open: the room's members tell you from the Dot; deleted and outsiders' messages are left out; files are named", async () => withFake(async (fake) => {
  fake.state.msg(ROOM, DOT_USER, 'Good morning. **Two** things today.');
  fake.state.msg(ROOM, ME, 'what are they?');
  fake.state.msg(ROOM, ME, 'never mind', { deleted_at: '2026-12-10T09:00:00Z' });
  fake.state.msg(ROOM, OTHER, 'not a member');
  fake.state.msg(ROOM, DOT_USER, 'Here is the file.', { content: { text: 'Here is the file.', attachments: [{ type: 'file', file_id: 'f1' }] } });
  const c = dots.client(codexHome());
  const [tas] = await c.list();
  const o = await c.open(tas);
  assert.equal(o.room, ROOM); assert.deepEqual(o.who, { viewer: ME, member: DOT_USER });
  assert.deepEqual(o.items.map((i) => [i.role, i.text]), [
    ['assistant', 'Good morning. **Two** things today.'], ['user', 'what are they?'], ['assistant', 'Here is the file.\n\n(1 attachment: open it in ChatGPT to see it)']]);
  assert.match(o.items[0].ts, /^2026-12-10T\d\d:\d\d:00\.000Z$/);
  assert.equal(o.lastId, fake.state.rooms[ROOM].messages.at(-1).id);
  assert.equal(o.more, null, 'all of it fits in one page');
}));

test("open: a shared Dot's own room is asked for first, as Codex does", async () => withFake(async (fake) => {
  const c = dots.client(codexHome());
  const team = (await c.list()).find((d) => d.scope === 'shared');
  const o = await c.open(team);
  assert.equal(o.room, SHARED_ROOM);
  assert.ok(fake.state.requests.some((r) => r.method === 'POST' && r.path === '/messaging/dots/0b8d6f4a-2c1e-4f3a-8b5d-7e9f1a3c5b7d~9e8d7c6b5a4f3e2d1c0b9a8f7e6d5c4b/dm'));
}));

test("open: a room that is not this Dot's is refused, and a room id that is not one never reaches a URL", async () => withFake(async (fake) => {
  const c = dots.client(codexHome());
  fake.state.rooms[ROOM].aeon_id = 'dot_someone_else';
  await assert.rejects(c.open({ id: 'f3c5a1d2-7b4e-4c1a-9e2f-0a1b2c3d4e5f~4a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b', roomId: ROOM, scope: 'personal' }), (e) => e.code === 'unavailable');
  const before = fake.state.requests.length;
  await assert.rejects(c.open({ id: 'f3c5a1d2-7b4e-4c1a-9e2f-0a1b2c3d4e5f~4a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b', roomId: '../tbo', scope: 'personal' }), (e) => e.code === 'unavailable');
  assert.equal(fake.state.requests.length, before, 'nothing was asked');
}));

test('older pages, and what came after a message (many pages of it)', async () => withFake(async (fake) => {
  for (let i = 1; i <= 45; i += 1) fake.state.msg(ROOM, i % 2 ? ME : DOT_USER, 'line ' + i);
  const c = dots.client(codexHome());
  const o = await c.open({ id: 'f3c5a1d2-7b4e-4c1a-9e2f-0a1b2c3d4e5f~4a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b', roomId: ROOM, scope: 'personal' });
  assert.equal(o.items.length, 20); assert.equal(o.items[0].text, 'line 26'); assert.ok(o.more);
  const older = await c.older(ROOM, o.more, o.who);
  assert.equal(older.items.length, 20); assert.equal(older.items[0].text, 'line 6'); assert.ok(older.more);
  const first = fake.state.rooms[ROOM].messages[2];
  const after = await c.after(ROOM, first.id);
  assert.equal(after.length, 42, 'every page after it'); assert.equal(after[0].content.text, 'line 4');
}));

test('send: the words go with one new id as request and idempotency id, and the answer is checked', async () => withFake(async (fake) => {
  const c = dots.client(codexHome());
  const m = await c.send(ROOM, 'Plan my morning');
  const r = fake.state.requests.find((x) => x.method === 'POST');
  assert.equal(r.path, `/messaging/rooms/${ROOM}/messages`);
  assert.deepEqual(r.body.content, { text: 'Plan my morning', attachments: [] });
  assert.match(r.body.request_id, /^[0-9a-f-]{36}$/); assert.equal(r.body.idempotency_token, r.body.request_id);
  assert.equal(m.request_id, r.body.request_id);
  fake.state.sendAnswer = 'other'; // the answer is not the message sent: it is looked for in the newest page
  const m2 = await c.send(ROOM, 'again');
  assert.equal(m2.content.text, 'again');
}));

test('errors in plain words: a sign-in read again once, a Dot that is gone, too many requests, ChatGPT out of reach', async () => withFake(async (fake) => {
  const home = codexHome();
  const c = dots.client(home);
  fake.state.fail.push({ method: 'GET', path: /^\/tbo$/, status: 401, times: 1 }); // Codex renewed the sign-in a moment ago
  assert.equal((await c.list()).length, 2, 'the second try read auth.json again');
  fake.state.token = 'tok-renewed';
  await assert.rejects(c.list(), (e) => e.code === 'signin' && /sign-in/.test(e.message));
  fs.writeFileSync(path.join(home, 'auth.json'), JSON.stringify({ tokens: { access_token: 'tok-renewed', account_id: 'acct-1' } }));
  assert.equal((await c.list()).length, 2, 'the renewed sign-in is used with no restart');
  fake.state.fail.push({ method: 'GET', path: /^\/messaging\/rooms\//, status: 410, times: 2 });
  await assert.rejects(c.open({ id: 'f3c5a1d2-7b4e-4c1a-9e2f-0a1b2c3d4e5f~4a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b', roomId: ROOM, scope: 'personal' }), (e) => e.code === 'unavailable' && e.message === 'This Dot is unavailable.');
  fake.state.fail.push({ method: 'GET', path: /^\/tbo$/, status: 429, times: 1 });
  await assert.rejects(c.list(), (e) => e.code === 'busy' && /too many/i.test(e.message));
  process.env.TM_DOTS_API_BASE = 'http://127.0.0.1:1/backend-api';
  await assert.rejects(c.list(), (e) => e.code === 'network' && /reach ChatGPT/.test(e.message));
  assert.equal(dots.client(fs.mkdtempSync(path.join(os.tmpdir(), 'tm-dots-'))).list instanceof Function, true);
  await assert.rejects(dots.client(fs.mkdtempSync(path.join(os.tmpdir(), 'tm-dots-'))).list(), (e) => e.code === 'signin');
}));

test('run: the message goes, each Dot message after it is the answer, and it ends after a quiet spell', async () => withFake(async (fake) => {
  fake.state.reply = () => [{ text: 'On it.', delayMs: 60 }, { text: 'Done: 3 meetings moved.', delayMs: 140 }];
  const c = dots.client(codexHome()); const who = { viewer: ME, member: DOT_USER };
  const evs = await new Promise((resolve) => { const out = []; dots.run({ client: c, room: ROOM, who, prompt: 'Move my meetings', pollMs: 25, quietMs: 250, waitMs: 3000 }, (ev) => { out.push(ev); if (ev.kind === 'done') resolve(out); }); });
  assert.deepEqual(evs.map((e) => e.kind), ['sent', 'text', 'text', 'done']);
  assert.deepEqual(evs.filter((e) => e.kind === 'text').map((e) => e.text), ['On it.', 'Done: 3 meetings moved.']);
  assert.equal(evs.at(-1).error, undefined); assert.equal(evs.at(-1).noReply, undefined);
}));

test('run: no answer in time ends quietly, Stop ends it at once, and a send that fails says why', async () => withFake(async (fake) => {
  const c = dots.client(codexHome()); const who = { viewer: ME, member: DOT_USER };
  const quiet = await new Promise((resolve) => dots.run({ client: c, room: ROOM, who, prompt: 'hi', pollMs: 20, quietMs: 100, waitMs: 150 }, (ev) => { if (ev.kind === 'done') resolve(ev); }));
  assert.equal(quiet.noReply, true); assert.equal(quiet.error, undefined);
  let stopped = null;
  const h = dots.run({ client: c, room: ROOM, who, prompt: 'hi again', pollMs: 20, quietMs: 100, waitMs: 5000 }, (ev) => { if (ev.kind === 'done') stopped = ev; });
  await new Promise((r) => setTimeout(r, 80)); h.stop();
  assert.equal(stopped.error, 'Stopped.');
  fake.state.fail.push({ method: 'POST', path: /\/messages$/, status: 403, times: 1 });
  const failed = await new Promise((resolve) => dots.run({ client: c, room: ROOM, who, prompt: 'x', pollMs: 20 }, (ev) => { if (ev.kind === 'done') resolve(ev); }));
  assert.equal(failed.error, 'This Dot is unavailable.');
}));

test("each Dot message stands on its own in the chat: its own block and time, even right after another", () => {
  const { groupItems } = require('../src/group');
  const who = { viewer: ME, member: DOT_USER };
  const items = dots.itemsOf([
    { id: 'a', role: 'user', account_user_id: DOT_USER, created_at: '2026-12-09T08:00:00Z', content: { text: 'Morning check-in.' } },
    { id: 'b', role: 'user', account_user_id: DOT_USER, created_at: '2026-12-10T14:00:00Z', content: { text: 'Afternoon check-in.' } },
    { id: 'c', role: 'user', account_user_id: ME, created_at: '2026-12-10T14:05:00Z', content: { text: 'thanks' } },
  ], who);
  assert.equal(items[0].own, true);
  const blocks = groupItems(items);
  assert.deepEqual(blocks.map((b) => [b.kind, b.ts]), [['assistant', '2026-12-09T08:00:00.000Z'], ['assistant', '2026-12-10T14:00:00.000Z'], ['user', '2026-12-10T14:05:00.000Z']]);
  // a Claude or Codex reply in parts stays one block
  assert.equal(groupItems([{ role: 'assistant', text: 'a', ts: '2026-12-10T14:00:00Z' }, { role: 'assistant', text: 'b', ts: '2026-12-10T14:00:01Z' }]).length, 1);
});

test("rooms: asked in pages ChatGPT accepts (at most 32), so a Dot's room after 40 chats with people is still found", async () => withFake(async (fake) => {
  for (let i = 0; i < 40; i += 1) fake.state.otherRooms.push({ id: 'person-room-' + i, aeon_id: null, type: 'DM', members: [], latest_messages: [], message_preview: { latest_item_timestamp: '2026-12-10T09:00:00Z' } });
  const last = fake.state.msg(ROOM, DOT_USER, 'Check-in.');
  const rooms = await dots.client(codexHome()).rooms();
  assert.equal(rooms.get('f3c5a1d2-7b4e-4c1a-9e2f-0a1b2c3d4e5f~4a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b').latestId, last.id);
  const asked = fake.state.requests.filter((r) => r.path === '/messaging/rooms');
  assert.ok(asked.length >= 2, 'more than one page');
  assert.ok(asked.every((r) => Number(r.query.limit) <= 32), asked.map((r) => r.query.limit).join(','));
}));
