// Auto-switch near a limit (Dec 6, 2026; Tasmeer: "when 5 hour limit is at 2 percent, and weekly, it swtiches to other
// plan, (native obv, claude for claude codex for codex)"). The pure rules: when an account counts as nearly out, and
// which account a chat moves to.
const test = require('node:test');
const assert = require('node:assert/strict');
const { LEFT, lowWindow, roomOf, pickAccount, planLimit, ruleOf, RANGE } = require('../src/autoswitch');

const NOW = Date.UTC(2026, 11, 6, 10, 0); // Dec 6, 2026, 10:00 UTC
const HOUR = 3600e3;
const u = (...windows) => ({ at: NOW - 60e3, windows, status: '', extra: '' });
const w = (label, used, resetsAt = NOW + HOUR) => ({ label, used, resetsAt });

test('the line is 2% left', () => { assert.equal(LEFT, 2); });

test('an account with 2% left of its 5-hour limit is nearly out; 3% left is not', () => {
  assert.deepEqual(lowWindow(u(w('5-hour', 98), w('Weekly', 40)), NOW), { label: '5-hour', left: 2, resetsAt: NOW + HOUR });
  assert.equal(lowWindow(u(w('5-hour', 97), w('Weekly', 40)), NOW), null);
});

test('the weekly limit counts the same way, and the window with the least left is the one named', () => {
  assert.deepEqual(lowWindow(u(w('5-hour', 10), w('Weekly', 99, NOW + 30 * HOUR)), NOW), { label: 'Weekly', left: 1, resetsAt: NOW + 30 * HOUR });
  assert.deepEqual(lowWindow(u(w('5-hour', 98), w('Weekly', 100, NOW + 30 * HOUR)), NOW), { label: 'Weekly', left: 0, resetsAt: NOW + 30 * HOUR });
});

test('a window whose reset time has passed since the check is full again', () => {
  assert.equal(lowWindow(u(w('5-hour', 100, NOW - 60e3), w('Weekly', 40)), NOW), null);
});

test('only the 5-hour and the weekly limit count, not a one-model weekly limit', () => {
  assert.equal(lowWindow(u(w('5-hour', 10), w('Weekly', 20), w('Week Fable', 100), w('Weekly Opus', 100)), NOW), null);
});

test('no numbers is not nearly out', () => {
  assert.equal(lowWindow(null, NOW), null);
  assert.equal(lowWindow({ windows: [] }, NOW), null);
  assert.equal(lowWindow(u({ label: '5-hour', used: null, resetsAt: NOW + HOUR }), NOW), null);
});

test('room is the least left of the 5-hour and the weekly limit; unknown is null; a passed reset counts as full', () => {
  assert.equal(roomOf(u(w('5-hour', 30), w('Weekly', 55)), NOW), 45);
  assert.equal(roomOf(u(w('5-hour', 100, NOW - 1), w('Weekly', 55)), NOW), 45);
  assert.equal(roomOf(u(w('Week Fable', 10)), NOW), null);
  assert.equal(roomOf(undefined, NOW), null);
});

test('a watched limit without a number makes the room unknown (review, Dec 6): such an account is not picked', () => {
  assert.equal(roomOf(u(w('5-hour', 10), { label: 'Weekly', used: null, resetsAt: NOW + HOUR }), NOW), null);
  const accounts = [A('main-claude', 'claude', { main: true }), A('c2')];
  const usage = { 'main-claude': u(w('5-hour', 99)), c2: u(w('5-hour', 10), { label: 'Weekly', used: null, resetsAt: NOW + HOUR }) };
  assert.equal(pickAccount({ from: accounts[0], accounts, usage, now: NOW, signedIn: yes }), null);
});

test('a used-up plan reads as one (Claude Code and Codex wording); a passing 429 or an overload does not', () => {
  for (const t of ["You've hit your limit · resets 4pm (Asia/Karachi)", 'Claude AI usage limit reached|1733500800', "You've hit your usage limit. Try again in 2 days 3 hours.", 'You are out of usage for this week',
    // Dec 7, 2026, 1:36 AM PKT: a Team plan out of its 5-hour usage with the org's extra-usage cap reached (missed, so nothing moved)
    "You've hit your org's monthly spend limit · run /usage-credits to ask your admin for a higher limit · your 5-hour limit resets 2:40am (Asia/Karachi)",
    "You've hit your org's monthly spend limit · run /usage-credits to ask your admin for a higher limit"]) assert.equal(planLimit(t), true, t);
  for (const t of ['API Error: 429 {"type":"error","error":{"type":"rate_limit_error","message":"Number of request tokens has exceeded your per-minute rate limit"}}', 'API Error: overloaded', 'Too many requests', '', null]) assert.equal(planLimit(t), false, String(t));
});

const A = (id, engine = 'claude', more = {}) => ({ id, engine, ...more });
const yes = () => true;

test('it picks the account of the same kind with the most room: Claude for Claude', () => {
  const accounts = [A('main-claude', 'claude', { main: true }), A('c2'), A('c3'), A('main-codex', 'codex', { main: true })];
  const usage = { 'main-claude': u(w('5-hour', 98), w('Weekly', 50)), c2: u(w('5-hour', 60), w('Weekly', 10)), c3: u(w('5-hour', 5), w('Weekly', 20)), 'main-codex': u(w('Weekly', 0)) };
  const got = pickAccount({ from: accounts[0], accounts, usage, now: NOW, signedIn: yes });
  assert.equal(got.account.id, 'c3'); assert.equal(got.room, 80);
});

test('Codex for Codex: a Codex chat never moves to a Claude account', () => {
  const accounts = [A('main-claude', 'claude', { main: true }), A('main-codex', 'codex', { main: true }), A('x2', 'codex')];
  const usage = { 'main-claude': u(w('5-hour', 0), w('Weekly', 0)), 'main-codex': u(w('5-hour', 20), w('Weekly', 99)), x2: u(w('5-hour', 50), w('Weekly', 30)) };
  assert.equal(pickAccount({ from: accounts[1], accounts, usage, now: NOW, signedIn: yes }).account.id, 'x2');
  const onlyClaude = { ...usage, x2: u(w('Weekly', 99)) };
  assert.equal(pickAccount({ from: accounts[1], accounts, usage: onlyClaude, now: NOW, signedIn: yes }), null);
});

test('never a key account (billed to a key), one that is signed out, one already tried, or one with no numbers', () => {
  const accounts = [A('main-claude', 'claude', { main: true }), A('key', 'claude', { byok: { provider: 'anthropic', model: 'claude-x' } }), A('out'), A('tried'), A('blank'), A('ok')];
  const room = u(w('5-hour', 0), w('Weekly', 0));
  const usage = { 'main-claude': u(w('5-hour', 99)), key: room, out: room, tried: room, ok: u(w('5-hour', 90), w('Weekly', 90)) };
  const got = pickAccount({ from: accounts[0], accounts, usage, now: NOW, signedIn: (a) => a.id !== 'out', exclude: ['tried'] });
  assert.equal(got.account.id, 'ok');
});

test('not one that is not on a subscription (it would be billed per message), nor one that is nearly out itself', () => {
  const accounts = [A('main-claude', 'claude', { main: true }), A('api'), A('low')];
  const usage = { 'main-claude': u(w('5-hour', 100)), api: { ...u(w('5-hour', 0), w('Weekly', 0)), extra: 'not on a subscription' }, low: u(w('5-hour', 10), w('Weekly', 98)) };
  assert.equal(pickAccount({ from: accounts[0], accounts, usage, now: NOW, signedIn: yes }), null);
});

test('equal room: the one higher in the account list', () => {
  const accounts = [A('main-claude', 'claude', { main: true }), A('c2'), A('c3')];
  const same = u(w('5-hour', 50), w('Weekly', 50));
  const usage = { 'main-claude': u(w('5-hour', 100)), c2: same, c3: same };
  assert.equal(pickAccount({ from: accounts[0], accounts, usage, now: NOW, signedIn: yes }).account.id, 'c2');
});

test('a candidate whose 5-hour limit reset since its last check has its weekly room', () => {
  const accounts = [A('main-claude', 'claude', { main: true }), A('c2')];
  const usage = { 'main-claude': u(w('5-hour', 99)), c2: u(w('5-hour', 100, NOW - HOUR), w('Weekly', 70)) };
  const got = pickAccount({ from: accounts[0], accounts, usage, now: NOW, signedIn: yes });
  assert.equal(got.account.id, 'c2'); assert.equal(got.room, 30);
});

// Dec 7, 2026 (Tasmeer: "a slider asking us when to swithc and whcih whcih account to ... tucked isnide theAccount
// switcher"): each account's own rule, set in the account switcher.
test('a rule: its own 5-hour and weekly lines, kept in range, and where to go; anything missing is the default', () => {
  assert.deepEqual(ruleOf({}, 'a'), { fiveHour: 2, weekly: 2, to: 'any' });
  assert.deepEqual(ruleOf({ a: { fiveHour: 20, weekly: 5, to: 'b' } }, 'a'), { fiveHour: 20, weekly: 5, to: 'b' });
  assert.deepEqual(ruleOf({ a: { fiveHour: 99, weekly: -4, to: 7 } }, 'a'), { fiveHour: RANGE.fiveHour[1], weekly: 0, to: 'any' });
  assert.deepEqual(ruleOf({ a: { fiveHour: '12.6', weekly: 'x' } }, 'a'), { fiveHour: 13, weekly: 2, to: 'any' });
  assert.deepEqual(RANGE, { fiveHour: [0, 50], weekly: [0, 25] });
});

test('with a rule, each window has its own line: 20% left of the 5-hour, 2% of the week', () => {
  const rule = { fiveHour: 20, weekly: 2 };
  assert.deepEqual(lowWindow(u(w('5-hour', 80), w('Weekly', 40)), NOW, rule), { label: '5-hour', left: 20, resetsAt: NOW + HOUR });
  assert.equal(lowWindow(u(w('5-hour', 79), w('Weekly', 40)), NOW, rule), null);
  assert.equal(lowWindow(u(w('5-hour', 10), w('Weekly', 97)), NOW, rule), null, '3% of the week is above its 2% line');
  assert.equal(lowWindow(u(w('5-hour', 10), w('Weekly', 100)), NOW, { fiveHour: 0, weekly: 0 }).left, 0, 'at 0 it waits until the account is out');
});

test('a target must be above its own line, and the account picked as "move to" wins over the one with the most room', () => {
  const accounts = [A('main-claude', 'claude', { main: true }), A('c2'), A('c3')];
  const usage = { 'main-claude': u(w('5-hour', 99)), c2: u(w('5-hour', 10), w('Weekly', 10)), c3: u(w('5-hour', 60), w('Weekly', 30)) };
  assert.equal(pickAccount({ from: accounts[0], accounts, usage, now: NOW, signedIn: yes }).account.id, 'c2', 'most room');
  assert.equal(pickAccount({ from: accounts[0], accounts, usage, now: NOW, signedIn: yes, prefer: 'c3' }).account.id, 'c3', 'the picked one');
  // c3 would itself switch at 45% left of its 5-hour (40% left now): it is no target
  assert.equal(pickAccount({ from: accounts[0], accounts, usage, now: NOW, signedIn: yes, prefer: 'c3', rules: { c3: { fiveHour: 45, weekly: 2 } } }).account.id, 'c2');
  // the picked one signed out, of another kind, or already tried: the one with the most room
  assert.equal(pickAccount({ from: accounts[0], accounts, usage, now: NOW, signedIn: (a) => a.id !== 'c3', prefer: 'c3' }).account.id, 'c2');
  assert.equal(pickAccount({ from: accounts[0], accounts, usage, now: NOW, signedIn: yes, prefer: 'c3', exclude: ['c3'] }).account.id, 'c2');
});
