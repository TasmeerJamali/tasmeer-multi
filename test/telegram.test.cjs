// Telegram notifications (Dec 18, 2026): the token check, the link by "/start <code>", unlink and link again, sending,
// and where the token goes (nowhere but its file). A stand-in Telegram API on 127.0.0.1 (test/helpers/fake-telegram.cjs).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startFakeTelegram, TOKEN } = require('./helpers/fake-telegram.cjs');

process.env.TM_TELEGRAM_POLL_S = '1'; process.env.TM_TELEGRAM_RETRY_MS = '50';
const { createTelegram } = require('../src/telegram');
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tm-tg-'));
const until = async (f, ms = 6000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 20)); } };

async function setup(t) {
  const fake = await startFakeTelegram().start(); process.env.TM_TELEGRAM_API = fake.url;
  const d = dir(); const changes = []; const tg = createTelegram({ dataDir: d, onChange: (s) => changes.push(s) });
  t.after(async () => { tg.stop(); await fake.close(); delete process.env.TM_TELEGRAM_API; });
  return { fake, d, tg, changes };
}

test('a token that does not look like one is refused without asking Telegram', async (t) => {
  const { fake, tg } = await setup(t);
  for (const bad of ['', 'hello', '123:abc', TOKEN + ' extra']) assert.match((await tg.setToken(bad)).error, /does not look like a bot token/);
  assert.equal(fake.st.calls.length, 0);
});

test('a token Telegram does not know is refused and nothing is kept', async (t) => {
  const { tg, d } = await setup(t);
  const r = await tg.setToken('987654321:AAWrongTokenWrongTokenWrongToken_1234');
  assert.match(r.error, /does not know this token/);
  assert.equal(tg.status().state, 'off'); assert.ok(!fs.existsSync(path.join(d, 'telegram.json')));
});

test('a good token is checked with getMe, kept in a private file, and a code is shown', async (t) => {
  const { fake, tg, d } = await setup(t);
  const r = await tg.setToken(TOKEN);
  assert.equal(r.state, 'waiting'); assert.equal(r.bot, '@tm_test_bot'); assert.match(r.code, /^[A-Z2-9]{8}$/); assert.equal(r.command, '/start ' + r.code);
  assert.equal(fake.st.calls[0].method, 'getMe');
  const f = path.join(d, 'telegram.json'); assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).token, TOKEN);
  if (process.platform !== 'win32') assert.equal(fs.statSync(f).mode & 0o077, 0);
  assert.ok(!JSON.stringify(tg.status()).includes(TOKEN.split(':')[1]), 'the status never holds the token');
  for (const s of [r, ...Object.values(tg)].filter((x) => typeof x === 'object')) assert.ok(!JSON.stringify(s).includes('AAFakeToken'));
});

test('only the exact /start <code> from a private chat links; other messages are ignored', async (t) => {
  const { fake, tg, changes } = await setup(t);
  const { code } = await tg.setToken(TOKEN);
  fake.say('hello'); fake.say('/start'); fake.say('/start WRONGCODE'); fake.say('/start ' + code + ' extra');
  fake.say('/start ' + code, { chat: { id: -100, type: 'group', title: 'A group' } }); // the right words in a group: not linked
  await new Promise((r) => setTimeout(r, 1700));
  assert.equal(tg.status().state, 'waiting'); assert.equal(fake.sent().length, 0, 'it never answers strangers');
  fake.say('/start ' + code);
  await until(() => tg.status().state === 'linked');
  assert.equal(tg.status().chat, 'Test Person');
  await until(() => fake.sent().length === 1);
  assert.match(fake.sent()[0], /^Linked\./); assert.equal(fake.st.sent[0].chat_id, 4242);
  assert.ok(changes.some((s) => s.state === 'linked'));
  // after linking it reads nothing more
  const polls = fake.st.calls.filter((c) => c.method === 'getUpdates').length; await new Promise((r) => setTimeout(r, 1400));
  assert.ok(fake.st.calls.filter((c) => c.method === 'getUpdates').length - polls <= 1, 'it stops reading');
});

test('the bot\'s own name after /start is accepted (Telegram adds it in groups and menus)', async (t) => {
  const { fake, tg } = await setup(t);
  const { code } = await tg.setToken(TOKEN); fake.say(`/start@tm_test_bot ${code}`);
  await until(() => tg.status().state === 'linked');
});

test('send goes to the linked chat as plain text; before linking it says so', async (t) => {
  const { fake, tg } = await setup(t);
  assert.match((await tg.send('hi')).error, /not linked/);
  const { code } = await tg.setToken(TOKEN); fake.say('/start ' + code); await until(() => tg.linked()); await until(() => fake.sent().length === 1);
  assert.deepEqual(await tg.send('Garden shed <b>finished</b>'), { ok: true });
  const m = fake.st.sent.pop(); assert.equal(m.text, 'Garden shed <b>finished</b>'); assert.equal(m.parse_mode, undefined);
});

test('unlink forgets the chat, link again needs a new code, and the link survives a restart', async (t) => {
  const { fake, tg, d } = await setup(t);
  const first = await tg.setToken(TOKEN); fake.say('/start ' + first.code); await until(() => tg.linked());
  const again = createTelegram({ dataDir: d }); assert.equal(again.status().state, 'linked'); again.stop();
  assert.equal(tg.unlink().state, 'token'); assert.match((await tg.send('x')).error, /not linked/);
  const second = tg.startLink(); assert.notEqual(second.code, first.code);
  fake.say('/start ' + first.code); await new Promise((r) => setTimeout(r, 1700)); assert.equal(tg.status().state, 'waiting', 'the old code does nothing');
  fake.say('/start ' + second.code); await until(() => tg.linked());
  assert.equal(tg.forget().state, 'off'); assert.ok(!fs.existsSync(path.join(d, 'telegram.json')));
});

test('an old code stops working after ten minutes', async (t) => {
  const fake = await startFakeTelegram().start(); process.env.TM_TELEGRAM_API = fake.url;
  let at = 1_000_000; const tg = createTelegram({ dataDir: dir(), now: () => at });
  t.after(async () => { tg.stop(); await fake.close(); delete process.env.TM_TELEGRAM_API; });
  const { code } = await tg.setToken(TOKEN); at += 10 * 60e3 + 1;
  assert.equal(tg.status().state, 'expired'); fake.say('/start ' + code); await new Promise((r) => setTimeout(r, 1300));
  assert.equal(tg.linked(), false);
});

test('failures say what to do, and never carry the token', async (t) => {
  const { fake, tg } = await setup(t);
  const { code } = await tg.setToken(TOKEN); fake.say('/start ' + code); await until(() => tg.linked()); await until(() => fake.sent().length === 1);
  fake.st.fail.sendMessage = { status: 429, parameters: { retry_after: 7 } };
  const slow = await tg.send('x'); assert.equal(slow.retryAfter, 7); assert.equal(slow.code, 'rate');
  delete fake.st.fail.sendMessage; fake.st.blocked = true;
  const blocked = await tg.send('x'); assert.match(blocked.error, /press Start|unblock/);
  assert.match(tg.status().error, /press Start|unblock/);
  fake.st.blocked = false;
  process.env.TM_TELEGRAM_API = 'http://127.0.0.1:1'; // nothing there
  const down = await tg.send('x'); assert.equal(down.code, 'network'); assert.ok(!JSON.stringify(down).includes('AAFakeToken'));
  process.env.TM_TELEGRAM_API = fake.url;
});

test('an address that is not this PC is never used for the token', async (t) => {
  const { tg } = await setup(t);
  process.env.TM_TELEGRAM_API = 'https://evil.example';
  const origFetch = global.fetch; const seen = [];
  global.fetch = (u, o) => { seen.push(String(u)); return origFetch('http://127.0.0.1:1/', o); };
  try { await tg.setToken(TOKEN); } finally { global.fetch = origFetch; }
  assert.ok(seen.length && seen.every((u) => u.startsWith('https://api.telegram.org/')), seen.join(','));
});

test('a webhook on the bot is explained, not retried forever', async (t) => {
  const { fake, tg } = await setup(t); fake.st.webhook = true;
  await tg.setToken(TOKEN); await until(() => /webhook/.test(tg.status().error || ''));
  const n = fake.st.calls.filter((c) => c.method === 'getUpdates').length; await new Promise((r) => setTimeout(r, 400));
  assert.equal(fake.st.calls.filter((c) => c.method === 'getUpdates').length, n);
});
