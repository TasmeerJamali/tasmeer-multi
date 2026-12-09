// Limit resets (Dec 8, 2026; Tasmeer: "I want to see and when I want to activate it, I want to activate it from over
// here, whether that's the five-hour one or weekly one, whether that's for Codex or for Claude"). The pure part: what
// Claude's and Codex's own answers say, as one list the window shows, and each outcome in plain words. The shapes are
// the ones both services answered with on Dec 8, 2026 (Claude: /api/oauth/usage?cedar_ember=1; Codex 0.155:
// account/rateLimits/read and account/rateLimitResetCredit/consume).
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../src/resets');

const NOW = Date.UTC(2026, 11, 8, 12, 0);
const claudeAnswer = (over = {}) => ({
  five_hour: { utilization: 27 }, seven_day: { utilization: 14 },
  cedar_ember: {
    eligible: true, ineligible_reason: null, at_limit: false, exhausted: [], next_grant_id: 'full-reset-2611', cooldown_until: null,
    grants: [
      { id: 'full-reset-2611', label: 'One full limit reset (November 2026)', resets_total: 1, resets_left: 1, starts_at: '2026-11-10T21:30:00+00:00', ends_at: '2026-12-10T22:00:00+00:00', clears: ['five_hour', 'seven_day', 'seven_day_overage_included'], paused: false, usable_now: true, use_requires_limit: false, blocking: [], type: 'full', unavailable_reason: null, gives_back_weekly: false },
      { id: 'launch-2610-fable', label: 'New model launch: one Fable reset for Max, Team Premium and Enterprise Premium', resets_total: 1, resets_left: 1, starts_at: '2026-11-09T18:00:00+00:00', ends_at: '2027-03-09T07:59:00+00:00', clears: ['five_hour', 'seven_day_overage_included'], paused: false, usable_now: true, use_requires_limit: false, blocking: [], type: 'full', unavailable_reason: null, gives_back_weekly: true },
    ],
    ...over,
  },
  juniper_tide: null,
});

test('Claude: each grant with a reset left is one item: its name, what it clears, how many are left, when it ends', () => {
  const s = R.fromClaude(claudeAnswer(), NOW);
  assert.equal(s.engine, 'claude');
  assert.equal(s.items.length, 2);
  const [full, fable] = s.items;
  assert.deepEqual(pick(full, ['id', 'program', 'title', 'left', 'total', 'usableNow', 'expiresAt']),
    { id: 'full-reset-2611', program: 'cedar_ember', title: 'One full limit reset (November 2026)', left: 1, total: 1, usableNow: true, expiresAt: Date.parse('2026-12-10T22:00:00Z') });
  assert.equal(full.clears, 'Clears the 5-hour and the weekly limit');
  assert.equal(fable.clears, 'Clears the 5-hour limit and gives back what Fable used this week');
  assert.equal(R.countOf(s.items), 2);
  assert.equal(R.soonest(s.items), Date.parse('2026-12-10T22:00:00Z'), 'the one to use first');
});

test('Claude: a grant already used, paused, not started or past its end is not counted; one not usable now says why', () => {
  const g = claudeAnswer().cedar_ember.grants[0];
  const s = R.fromClaude(claudeAnswer({ grants: [
    { ...g, id: 'used', resets_left: 0 },
    { ...g, id: 'ended', ends_at: '2026-12-01T00:00:00Z' },
    { ...g, id: 'later', starts_at: '2027-01-01T00:00:00Z' },
    { ...g, id: 'paused', paused: true },
    { ...g, id: 'cool', usable_now: false, unavailable_reason: 'cooldown' },
    { ...g, id: 'Bad Id!' },
  ] }), NOW);
  assert.deepEqual(s.items.map((i) => [i.id, i.usableNow, i.why]), [['paused', false, 'paused for now'], ['cool', false, 'cooling down after the last reset']]);
  assert.equal(R.countOf(s.items), 0);
  // Dec 8, 2026: right after a use Claude reports the others cooling down for a moment; they are still held, and the
  // account row counts what is held (a row that said 0 looked as if the use had taken them all)
  assert.equal(R.heldOf(s.items), 2);
  assert.equal(R.soonest(s.items), Date.parse(g.ends_at), 'a held reset that cannot be used this minute still ends');
});

test('Claude: an account that may not use resets says why, with nothing to use', () => {
  const s = R.fromClaude(claudeAnswer({ eligible: false, ineligible_reason: 'seat', grants: [] }), NOW);
  assert.deepEqual(s.items, []);
  assert.match(s.note, /plan|seat/i);
});

test('Claude: the weekly 5-hour reset (its other program) is an item when it is available', () => {
  const s = R.fromClaude({ ...claudeAnswer({ grants: [] }), juniper_tide: { eligible: true, in_experiment: true, available: true, next_available_at: null } }, NOW);
  assert.deepEqual(pick(s.items[0], ['id', 'program', 'title', 'usableNow']), { id: 'juniper_tide', program: 'juniper_tide', title: '5-hour limit reset (once a week)', usableNow: true });
  assert.equal(s.items[0].clears, 'Clears the 5-hour limit');
  const later = R.fromClaude({ ...claudeAnswer({ grants: [] }), juniper_tide: { eligible: true, available: false, next_available_at: '2026-12-12T10:00:00Z' } }, NOW);
  assert.equal(later.items[0].usableNow, false); assert.equal(later.items[0].why, 'used for this week');
  // the window writes the date in the reader's own time: no raw ISO text in the words
  assert.doesNotMatch(later.items[0].why, /\d{4}-\d{2}-\d{2}T/); assert.equal(later.items[0].nextAt, Date.parse('2026-12-12T10:00:00Z'));
});

test('Claude: nothing readable is no resets, never a crash', () => {
  for (const x of [null, {}, { cedar_ember: 'x' }, { cedar_ember: { grants: 'x' } }]) assert.deepEqual(R.fromClaude(x, NOW).items, []);
});

test('Codex: each available credit is one item; without details, one item for the next credit, counted', () => {
  const r = { rateLimitResetCredits: { availableCount: 2, credits: [
    { id: 'cr_1', resetType: 'codexRateLimits', status: 'available', grantedAt: 1794524201, expiresAt: 1797116201, title: 'Full reset', description: "Thanks for using Codex! You've been granted one free rate limit reset." },
    { id: 'cr_2', resetType: 'codexRateLimits', status: 'redeemed', grantedAt: 1794524201, expiresAt: null, title: 'Full reset', description: null },
  ] } };
  const s = R.fromCodex(r, NOW);
  assert.equal(s.engine, 'codex');
  assert.deepEqual(s.items.map((i) => pick(i, ['id', 'program', 'title', 'usableNow', 'left', 'expiresAt'])), [{ id: 'cr_1', program: 'codex', title: 'Full reset', usableNow: true, left: 1, expiresAt: 1797116201000 }]);
  assert.equal(s.items[0].clears, "Clears Codex's limits");
  assert.equal(s.items[0].detail, "Thanks for using Codex! You've been granted one free rate limit reset.");
  const bare = R.fromCodex({ rateLimitResetCredits: { availableCount: '3', credits: null } }, NOW);
  assert.deepEqual(bare.items.map((i) => pick(i, ['id', 'left', 'usableNow'])), [{ id: '', left: 3, usableNow: true }]);
  assert.equal(R.countOf(bare.items), 3);
  assert.deepEqual(R.fromCodex(null, NOW).items, []);
});

test('every outcome in plain words', () => {
  assert.match(R.outcomeText('codex', { outcome: 'reset' }), /used/i);
  assert.match(R.outcomeText('codex', { outcome: 'nothingToReset' }), /nothing to reset/i);
  assert.match(R.outcomeText('codex', { outcome: 'noCredit' }), /no reset/i);
  assert.match(R.outcomeText('codex', { outcome: 'alreadyRedeemed' }), /already/i);
  assert.match(R.outcomeText('claude', { result: 'reset', cleared: ['five_hour', 'seven_day'], resets_left: 0 }), /5-hour and the weekly limit/);
  for (const [r, re] of [['already_used', /already/], ['not_limited', /nothing to reset/i], ['cooldown', /cooling down/], ['ineligible', /may not/], ['unavailable', /not available/], ['rate_limited', /too many/i], ['error', /could not/i]]) assert.match(R.outcomeText('claude', { result: r }), re, r);
  assert.equal(R.succeeded('claude', { result: 'reset' }), true); assert.equal(R.succeeded('codex', { outcome: 'reset' }), true);
  assert.equal(R.succeeded('claude', { result: 'already_used' }), false);
});

test('a request id each time: what Claude Code sends, never reused', () => {
  const a = R.newRequestId(); const b = R.newRequestId();
  assert.match(a, /^[A-Za-z0-9_-]{1,64}$/); assert.notEqual(a, b);
  assert.equal(R.GRANT_ID.test('full-reset-2611'), true); assert.equal(R.GRANT_ID.test('Bad Id!'), false);
});

function pick(o, keys) { return Object.fromEntries(keys.map((k) => [k, o[k]])); }
