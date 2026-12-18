// Scheduled messages, the logic (Dec 18, 2026): the plain choices, cron, next-run times across days and daylight-saving
// changes, the catch-up rule after downtime, and never running the same occurrence twice. The clock is a parameter, so
// each case travels in time; the zone is a parameter too, so the cases do not depend on this PC's zone.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const S = require('../src/schedules.js');

const NY = 'America/New_York';
const ny = (y, m, d, h = 0, mi = 0) => S.zoned(y, m, d, h, mi, NY);
const iso = (ms) => new Date(ms).toISOString();
const HOUR = 3600000;

test('time zones: the wall clock in a zone and back', () => {
  const t = Date.UTC(2026, 11, 18, 14, 30); // 9:30 AM in New York (EST)
  assert.deepEqual(S.localParts(t, NY), { y: 2026, m: 12, d: 18, h: 9, mi: 30, dow: 5 });
  assert.equal(S.zoned(2026, 12, 18, 9, 30, NY), t);
  assert.equal(iso(S.zoned(2026, 7, 4, 9, 0, NY)), '2026-07-04T13:00:00.000Z', 'summer time is one hour closer to UTC');
});

test('daylight saving: a daily time stays at the same clock time, a time that does not exist moves just after the jump, a time that happens twice runs once', () => {
  const w = { kind: 'daily', time: '09:00' };
  const mar7 = S.nextRun(w, ny(2026, 3, 7, 10), { tz: NY });
  assert.equal(iso(mar7), '2026-03-08T13:00:00.000Z', '9 AM on Mar 8 is EDT (13:00 UTC), 23 hours after 9 AM EST');
  assert.equal(S.nextRun(w, mar7, { tz: NY }) - mar7, 24 * HOUR);
  const gap = S.nextRun({ kind: 'daily', time: '02:30' }, ny(2026, 3, 7, 3), { tz: NY });
  assert.equal(iso(gap), '2026-03-08T07:30:00.000Z', '2:30 AM does not exist on Mar 8: it runs at 3:30 AM EDT, just after the jump');
  const fall = S.nextRun({ kind: 'daily', time: '01:30' }, ny(2026, 10, 31, 12), { tz: NY });
  assert.equal(iso(fall), '2026-11-01T05:30:00.000Z', '1:30 AM happens twice on Nov 1: the first one');
  assert.equal(iso(S.nextRun({ kind: 'daily', time: '01:30' }, fall, { tz: NY })), '2026-11-02T06:30:00.000Z', 'and the next day it is 1:30 AM EST');
  // every N hours is absolute time: the jump does not move it
  const ev = { kind: 'every', hours: 6, from: ny(2026, 3, 7, 22) };
  assert.equal(iso(S.nextRun(ev, ny(2026, 3, 7, 22), { tz: NY })), iso(ny(2026, 3, 7, 22) + 6 * HOUR));
});

test('plain choices: once, daily, weekdays (skips the weekend), every N hours', () => {
  const fri = ny(2026, 12, 18, 10); // Friday
  assert.equal(S.localParts(fri, NY).dow, 5);
  assert.equal(S.nextRun({ kind: 'daily', time: '09:00' }, fri, { tz: NY }), ny(2026, 12, 19, 9));
  assert.equal(S.nextRun({ kind: 'daily', time: '11:00' }, fri, { tz: NY }), ny(2026, 12, 18, 11), 'later today');
  assert.equal(S.nextRun({ kind: 'weekdays', time: '09:00' }, fri, { tz: NY }), ny(2026, 12, 21, 9), 'Friday 10 AM: the next weekday 9 AM is Monday');
  assert.equal(S.nextRun({ kind: 'weekdays', time: '09:00' }, ny(2026, 12, 19, 12), { tz: NY }), ny(2026, 12, 21, 9), 'from Saturday: Monday');
  assert.equal(S.nextRun({ kind: 'once', at: 123 }, 0), 123);
  assert.equal(S.nextRun({ kind: 'every', hours: 3, from: 1000 }, 1000), 1000 + 3 * HOUR);
  assert.equal(S.nextRun({ kind: 'every', hours: 3, from: 1000 }, 1000 + 7 * HOUR), 1000 + 9 * HOUR, 'keeps its rhythm');
  assert.equal(S.nextRun({ kind: 'daily', time: '25:00' }, fri, { tz: NY }), null);
});

test('after the next limit reset: a minute after the account resets; null when the reset is not known', () => {
  const reset = 5 * HOUR;
  assert.equal(S.nextRun({ kind: 'reset' }, HOUR, { resetOf: () => reset }), reset + 60000);
  assert.equal(S.nextRun({ kind: 'reset' }, HOUR, { resetOf: () => null }), null);
});

test('cron: lists, ranges, steps, names, both-day rule, and plain errors', () => {
  const t0 = ny(2026, 12, 18, 10, 7);
  assert.equal(S.nextRun({ kind: 'cron', line: '*/15 * * * *' }, t0, { tz: NY }), ny(2026, 12, 18, 10, 15));
  assert.equal(S.nextRun({ kind: 'cron', line: '0 9 * * 1-5' }, t0, { tz: NY }), ny(2026, 12, 21, 9), 'Monday to Friday 9:00: after Friday 10:07 it is Monday');
  assert.equal(S.nextRun({ kind: 'cron', line: '30 8 1 * *' }, t0, { tz: NY }), ny(2027, 1, 1, 8, 30));
  assert.equal(S.nextRun({ kind: 'cron', line: '0 7,19 * * mon' }, t0, { tz: NY }), ny(2026, 12, 21, 7));
  assert.equal(S.nextRun({ kind: 'cron', line: '0 0 29 2 *' }, t0, { tz: NY }), ny(2028, 2, 29, 0), 'only leap years have a Feb 29');
  assert.equal(S.nextRun({ kind: 'cron', line: '0 0 13 * 5' }, t0, { tz: NY }), ny(2026, 12, 25, 0), 'day 13 OR a Friday, as cron does');
  for (const bad of ['', '* * * *', '61 * * * *', '* 24 * * *', '*/0 * * * *', 'a b c d e', '5-1 * * * *']) assert.ok(S.parseCron(bad).error, 'refuses "' + bad + '"');
  assert.match(S.parseCron('* * * *').error, /five parts/);
  assert.deepEqual(S.parseCron('0 9 * * 7').dows, [0], 'Sunday as 7');
});

test('plain words for each choice', () => {
  assert.equal(S.describeWhen({ kind: 'daily', time: '09:00' }), 'Every day at 9:00 AM');
  assert.equal(S.describeWhen({ kind: 'weekdays', time: '17:45' }), 'On weekdays at 5:45 PM');
  assert.equal(S.describeWhen({ kind: 'every', hours: 6 }), 'Every 6 hours');
  assert.equal(S.describeWhen({ kind: 'every', hours: 1 }), 'Every hour');
  assert.match(S.describeWhen({ kind: 'reset' }), /limit reset/);
  assert.equal(S.describeWhen({ kind: 'cron', line: '0 9 * * 1-5' }), 'Cron: 0 9 * * 1-5');
  assert.match(S.describeWhen({ kind: 'once', at: Date.UTC(2026, 11, 20, 20, 0) }, NY), /^Once, Dec 20, 2026/);
});

test('checking input: name, text, time, target, with plain reasons', () => {
  const now = Date.now(); const ok = { name: 'Morning', text: 'hi', when: { kind: 'daily', time: '9:05' }, target: { kind: 'chat', key: 'claude:1' } };
  const good = S.cleanInput(ok, now); assert.equal(good.when.time, '09:05'); assert.equal(good.on, true);
  assert.match(S.cleanInput({ ...ok, name: ' ' }, now).error, /name/);
  assert.match(S.cleanInput({ ...ok, text: '' }, now).error, /message/);
  assert.match(S.cleanInput({ ...ok, when: { kind: 'once', at: now - 1000 } }, now).error, /passed/);
  assert.match(S.cleanInput({ ...ok, when: { kind: 'every', hours: 0 } }, now).error, /hours/);
  assert.match(S.cleanInput({ ...ok, when: { kind: 'cron', line: 'x' } }, now).error, /cron/i);
  assert.match(S.cleanInput({ ...ok, target: { kind: 'new', folder: '' } }, now).error, /folder/);
  assert.equal(S.cleanInput({ ...ok, target: { kind: 'new', folder: '/work', accountId: 'a1' } }, now).target.accountId, 'a1');
});

// ---------- the store and the timer, with a clock the test moves ----------
function rig({ tz = NY, start = ny(2026, 12, 18, 8), resetOf = null, dir = null } = {}) {
  const d = dir || fs.mkdtempSync(path.join(os.tmpdir(), 'tm-sched-'));
  const clock = { t: start }; const sent = [];
  const make = () => S.createSchedules({ dir: d, tz, now: () => clock.t, resetOf, deliver: (s, occ) => { sent.push({ id: s.id, name: s.name, occ, at: clock.t }); return { ok: true }; } });
  const sc = make(); sc.load();
  return { sc, clock, sent, dir: d, again: () => { const n = make(); n.load(); return n; } };
}
const mk = (when, extra = {}) => ({ name: 'Job', text: 'go', when, target: { kind: 'chat', key: 'claude:1' }, ...extra });

test('a due message is sent once, then the next run is set', async () => {
  const r = rig(); const { schedule } = r.sc.add(mk({ kind: 'daily', time: '09:00' }));
  assert.equal(schedule.next, ny(2026, 12, 18, 9));
  await r.sc.tick(); assert.equal(r.sent.length, 0, 'not yet');
  r.clock.t = ny(2026, 12, 18, 9, 0) + 5000; await r.sc.tick();
  assert.equal(r.sent.length, 1); assert.equal(r.sent[0].occ, ny(2026, 12, 18, 9));
  assert.equal(schedule.next, ny(2026, 12, 19, 9)); assert.equal(schedule.lastRun, r.clock.t);
  await r.sc.tick(); await r.sc.tick(); assert.equal(r.sent.length, 1, 'ticking again at once sends nothing more');
});

test('never the same occurrence twice, even across a restart or a clock that steps back', async () => {
  const r = rig(); r.sc.add(mk({ kind: 'daily', time: '09:00' }));
  r.clock.t = ny(2026, 12, 18, 9, 1); await r.sc.tick(); assert.equal(r.sent.length, 1);
  const again = r.again(); await again.tick(); assert.equal(r.sent.length, 1, 'a new start of the app sends nothing more');
  // the schedule file says the run happened but its next was lost: the occurrence is still not repeated
  const f = path.join(r.dir, 'schedules.json'); const j = JSON.parse(fs.readFileSync(f, 'utf8')); j.items[0].next = ny(2026, 12, 18, 9); fs.writeFileSync(f, JSON.stringify(j));
  const third = r.again(); await third.tick(); assert.equal(r.sent.length, 1, 'the same occurrence is never sent twice');
  assert.match(third.list()[0].next ? 'ok' : 'none', /ok/); assert.equal(third.list()[0].next, ny(2026, 12, 19, 9));
});

test('catch-up: off for 3 hours at the time it was due: runs once; off 3 days but the latest run was within 12 hours: runs once, not three times', async () => {
  const r = rig(); r.sc.add(mk({ kind: 'daily', time: '09:00' })); // next: Dec 18 9:00
  r.clock.t = ny(2026, 12, 18, 12); const app = r.again(); await app.tick();
  assert.equal(r.sent.length, 1); assert.equal(r.sent[0].occ, ny(2026, 12, 18, 9));
  assert.match(app.list()[0].lastNote, /Sent late/);
  // three days off
  r.clock.t = ny(2026, 12, 21, 11); const app2 = r.again(); await app2.tick();
  assert.equal(r.sent.length, 2, 'one catch-up run, not one for each missed day');
  assert.equal(r.sent[1].occ, ny(2026, 12, 21, 9), 'the latest missed run');
});

test('catch-up: missed by more than 12 hours is skipped, with a note, and the next run is set', async () => {
  const r = rig(); r.sc.add(mk({ kind: 'daily', time: '09:00' }));
  r.clock.t = ny(2026, 12, 18, 22); const app = r.again(); await app.tick();
  assert.equal(r.sent.length, 0);
  const s = app.list()[0]; assert.match(s.lastNote, /Skipped/); assert.match(s.lastNote, /12 hours/);
  assert.equal(s.next, ny(2026, 12, 19, 9));
  r.clock.t = ny(2026, 12, 19, 9, 0); await app.tick(); assert.equal(r.sent.length, 1, 'and the next one goes as usual');
});

test('catch-up edge: exactly 12 hours late still goes; 12 hours and a minute does not', async () => {
  const a = rig(); a.sc.add(mk({ kind: 'daily', time: '09:00' })); a.clock.t = ny(2026, 12, 18, 21); await a.sc.tick(); assert.equal(a.sent.length, 1);
  const b = rig(); b.sc.add(mk({ kind: 'daily', time: '09:00' })); b.clock.t = ny(2026, 12, 18, 21, 1); await b.sc.tick(); assert.equal(b.sent.length, 0);
});

test('every N hours after downtime: one run, and the rhythm goes on', async () => {
  const r = rig(); r.sc.add(mk({ kind: 'every', hours: 2 })); // runs at 10:00, 12:00 ...
  r.clock.t = ny(2026, 12, 18, 15, 30); await r.sc.tick();
  assert.equal(r.sent.length, 1); assert.equal(r.sent[0].occ, ny(2026, 12, 18, 14), 'the latest due run');
  assert.equal(r.sc.list()[0].next, ny(2026, 12, 18, 16));
});

test('once: runs, then is done and never again; a missed one-time run past 12 hours is skipped and done', async () => {
  const r = rig(); r.sc.add(mk({ kind: 'once', at: ny(2026, 12, 18, 9) }));
  r.clock.t = ny(2026, 12, 18, 9, 1); await r.sc.tick(); assert.equal(r.sent.length, 1);
  assert.equal(r.sc.list()[0].done, true); assert.equal(r.sc.list()[0].next, null);
  r.clock.t = ny(2026, 12, 25); await r.sc.tick(); assert.equal(r.sent.length, 1);
  const q = rig(); q.sc.add(mk({ kind: 'once', at: ny(2026, 12, 18, 9) })); q.clock.t = ny(2026, 12, 19, 9); await q.sc.tick();
  assert.equal(q.sent.length, 0); assert.equal(q.sc.list()[0].done, true); assert.match(q.sc.list()[0].lastNote, /Skipped/);
});

test('paused: nothing runs, and resuming does not make up what was missed', async () => {
  const r = rig(); const { schedule } = r.sc.add(mk({ kind: 'daily', time: '09:00' }));
  r.sc.setOn(schedule.id, false);
  r.clock.t = ny(2026, 12, 19, 9, 1); await r.sc.tick(); assert.equal(r.sent.length, 0);
  r.sc.setOn(schedule.id, true); await r.sc.tick(); assert.equal(r.sent.length, 0, 'no make-up run');
  assert.equal(schedule.next, ny(2026, 12, 20, 9));
});

test('editing the time sets a new next run; unchanged "every" keeps its rhythm; delete removes it', async () => {
  const r = rig(); const { schedule } = r.sc.add(mk({ kind: 'every', hours: 4 }));
  const before = schedule.next;
  r.clock.t += 10 * 60000; r.sc.update(schedule.id, { name: 'Renamed' });
  assert.equal(schedule.next, before); assert.equal(schedule.name, 'Renamed');
  r.sc.update(schedule.id, { when: { kind: 'daily', time: '23:00' } }); assert.equal(schedule.next, ny(2026, 12, 18, 23));
  assert.equal(r.sc.remove(schedule.id), true); assert.equal(r.sc.list().length, 0); assert.equal(r.sc.remove(schedule.id), false);
  assert.match(r.sc.update('nope', {}).error, /gone/);
});

test('"after the next limit reset": waits for the reset, runs a minute later, then waits for the one after', async () => {
  const resets = [ny(2026, 12, 18, 12)]; let nowRef = null;
  const r = rig({ resetOf: (s, from) => resets.find((x) => x > from) || null }); nowRef = r.clock;
  const { schedule } = r.sc.add(mk({ kind: 'reset' }));
  assert.equal(schedule.next, ny(2026, 12, 18, 12) + 60000);
  r.clock.t = ny(2026, 12, 18, 12, 0, 30); await r.sc.tick(); assert.equal(r.sent.length, 0);
  resets.push(ny(2026, 12, 18, 17)); r.clock.t = ny(2026, 12, 18, 12, 2); await r.sc.tick();
  assert.equal(r.sent.length, 1); assert.equal(schedule.next, ny(2026, 12, 18, 17) + 60000);
  await r.sc.tick(); assert.equal(r.sent.length, 1);
  assert.ok(nowRef);
});

test('a delivery that fails is noted, not retried, and the schedule goes on', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-sched-')); const clock = { t: ny(2026, 12, 18, 8) }; let calls = 0;
  const sc = S.createSchedules({ dir: d, tz: NY, now: () => clock.t, deliver: () => { calls += 1; return { ok: false, note: 'the chat is gone' }; } }); sc.load();
  const { schedule } = sc.add(mk({ kind: 'daily', time: '09:00' }));
  clock.t = ny(2026, 12, 18, 9, 1); await sc.tick(); await sc.tick();
  assert.equal(calls, 1); assert.match(schedule.lastNote, /Could not send: the chat is gone/); assert.equal(schedule.next, ny(2026, 12, 19, 9));
});

test('at most 50 schedules', () => {
  const r = rig(); for (let i = 0; i < 50; i++) assert.ok(r.sc.add(mk({ kind: 'daily', time: '09:00' }, { name: 'n' + i })).schedule);
  assert.match(r.sc.add(mk({ kind: 'daily', time: '09:00' })).error, /50/);
});
