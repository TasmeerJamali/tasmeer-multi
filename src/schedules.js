// Scheduled messages (Dec 18, 2026; ideas from Hermes Agent, OpenClaw, T3 Code). A schedule sends one message to a chat
// at a time you choose. This file holds the logic with no Electron and no hub in it: the plain choices for "when", the
// next-run maths (by time zone, so a daylight-saving change is handled), the catch-up rule after the PC was off, and the
// store (schedules.json in the data folder). The hub (src/hub/index.js) gives it a clock, a way to deliver a message
// and a way to find an account's next limit reset; the tests give it a clock they can move.
//
// A schedule: { id, name, when, target, text, on, createdAt, next, lastOccurrence, lastRun, lastNote, done }
//   when:   { kind: 'once', at } | { kind: 'daily', time:'HH:MM' } | { kind: 'weekdays', time } | { kind: 'every', hours, from }
//           | { kind: 'reset' } (a minute after the chat's account has its next limit reset) | { kind: 'cron', line }
//   target: { kind: 'chat', key } | { kind: 'new', folder, accountId }
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MIN = 60000; const HOUR = 3600000;
const CATCH_UP_MS = 12 * HOUR; // a run missed while the PC was off or asleep still goes if it was due within this long
const RESET_DELAY_MS = MIN;    // "after the next limit reset": a minute after the account's reset time
const MAX_SCHEDULES = 50;
const hubTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

// ---------- time zones ----------
const fmts = new Map();
function partsFmt(tz) {
  let f = fmts.get(tz);
  if (!f) { f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }); fmts.set(tz, f); }
  return f;
}
// The wall clock in a zone at an instant: { y, m (1-12), d, h, mi, dow (0 = Sunday) }
function localParts(ms, tz = hubTz()) {
  const o = {}; for (const p of partsFmt(tz).formatToParts(new Date(ms))) if (p.type !== 'literal') o[p.type] = Number(p.value);
  return { y: o.year, m: o.month, d: o.day, h: o.hour === 24 ? 0 : o.hour, mi: o.minute, dow: new Date(Date.UTC(o.year, o.month - 1, o.day)).getUTCDay() };
}
const offsetAt = (ms, tz) => { const p = localParts(ms, tz); return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi) - Math.floor(ms / MIN) * MIN; };
// The instant when a zone's clock reads y-m-d h:mi. A time that happens twice (the clock goes back): the first. A time that
// does not exist (the clock jumps forward): the same wall time on the old offset, which is just after the jump.
function zoned(y, m, d, h, mi, tz = hubTz()) {
  const wall = Date.UTC(y, m - 1, d, h, mi);
  const before = offsetAt(wall - 24 * HOUR, tz); const after = offsetAt(wall + 24 * HOUR, tz);
  const cands = [...new Set([wall - before, wall - after])].filter((c) => offsetAt(c, tz) === wall - c).sort((a, b) => a - b);
  return cands.length ? cands[0] : wall - before;
}
const addDays = (y, m, d, n) => { const t = new Date(Date.UTC(y, m - 1, d + n)); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), dow: t.getUTCDay() }; };

// ---------- the plain choices ----------
const TIME = /^([01]?\d|2[0-3]):([0-5]\d)$/;
function parseTime(t) { const m = TIME.exec(String(t || '').trim()); return m ? { h: Number(m[1]), mi: Number(m[2]) } : null; }
const pad = (n) => String(n).padStart(2, '0');

// A cron line: five parts (minute hour day-of-month month weekday): numbers, *, lists (1,3), ranges (1-5) and steps (*/15).
const NAMES = { month: ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], dow: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] };
function parseCron(line) {
  const parts = String(line || '').trim().split(/\s+/);
  if (parts.length !== 5) return { error: 'The cron line needs five parts: minute, hour, day of the month, month, weekday. For example 0 9 * * 1-5.' };
  const spec = [['minute', 0, 59], ['hour', 0, 23], ['day of the month', 1, 31], ['month', 1, 12, 'month', 1], ['weekday', 0, 7, 'dow', 0]];
  const sets = []; const star = [];
  for (let i = 0; i < 5; i++) {
    const [label, lo, hi, names, nameBase] = spec[i]; const set = new Set();
    const num = (s) => { const n = names ? NAMES[names].indexOf(s.toLowerCase()) : -1; if (n >= 0) return n + nameBase; return /^\d+$/.test(s) ? Number(s) : NaN; };
    star.push(parts[i] === '*' || /^\*\/\d+$/.test(parts[i]));
    for (const piece of parts[i].split(',')) {
      const m = /^(\*|[A-Za-z0-9]+(?:-[A-Za-z0-9]+)?)(?:\/(\d+))?$/.exec(piece);
      if (!m) return { error: `The ${label} part of the cron line is not understood: "${piece}".` };
      const step = m[2] ? Number(m[2]) : 1; if (!step) return { error: `The ${label} part of the cron line has a step of 0.` };
      let a; let b;
      if (m[1] === '*') { a = lo; b = i === 4 ? 6 : hi; } else { const r = m[1].split('-'); a = num(r[0]); b = r.length > 1 ? num(r[1]) : (m[2] ? hi : a); }
      if (!Number.isFinite(a) || !Number.isFinite(b) || a < lo || b > hi || a > b) return { error: `The ${label} part of the cron line must be between ${lo} and ${hi}.` };
      for (let v = a; v <= b; v += step) set.add(i === 4 && v === 7 ? 0 : v);
    }
    sets.push([...set].sort((x, y) => x - y));
  }
  return { minutes: sets[0], hours: sets[1], doms: sets[2], months: sets[3], dows: sets[4], domStar: star[2], dowStar: star[4] };
}
function cronDayOk(c, p) { // like cron: when both the day of the month and the weekday are restricted, either one matches
  if (!c.months.includes(p.m)) return false;
  const dom = c.doms.includes(p.d); const dow = c.dows.includes(p.dow);
  return c.domStar && c.dowStar ? true : c.domStar ? dow : c.dowStar ? dom : dom || dow;
}

// The first run strictly after `from` (ms), or null. ctx: { tz, resetOf(from) -> the account's next reset time after from }
function nextRun(when, from, ctx = {}) {
  const tz = ctx.tz || hubTz();
  if (!when) return null;
  if (when.kind === 'once') return Number.isFinite(when.at) ? when.at : null;
  if (when.kind === 'every') {
    const step = Math.max(1, Number(when.hours) || 1) * HOUR; const start = Number(when.from) || from;
    return start + step * Math.max(1, Math.floor((from - start) / step) + 1);
  }
  if (when.kind === 'reset') { const r = ctx.resetOf ? ctx.resetOf(from) : null; return r ? r + RESET_DELAY_MS : null; }
  const p0 = localParts(from, tz);
  if (when.kind === 'daily' || when.kind === 'weekdays') {
    const t = parseTime(when.time); if (!t) return null;
    for (let i = 0; i < 9; i++) {
      const day = addDays(p0.y, p0.m, p0.d, i);
      if (when.kind === 'weekdays' && (day.dow === 0 || day.dow === 6)) continue;
      const at = zoned(day.y, day.m, day.d, t.h, t.mi, tz); if (at > from) return at;
    }
    return null;
  }
  if (when.kind === 'cron') {
    const c = parseCron(when.line); if (c.error) return null;
    for (let i = 0; i < 366 * 6; i++) {
      const day = addDays(p0.y, p0.m, p0.d, i);
      if (!cronDayOk(c, { m: day.m, d: day.d, dow: day.dow })) continue;
      let best = null;
      for (const h of c.hours) for (const mi of c.minutes) { const at = zoned(day.y, day.m, day.d, h, mi, tz); if (at > from && (best == null || at < best)) best = at; }
      if (best != null) return best;
    }
  }
  return null;
}

// Of the runs that came due, the one to send now: the latest that was due within the catch-up window and not yet handled
// (`s.next` is the first not handled). null when the newest one is older than the window: skipped, with a note.
function dueOccurrence(s, now, ctx = {}) {
  if (s.next == null || s.next > now) return null;
  if (s.when.kind === 'once' || s.when.kind === 'reset') return now - s.next <= CATCH_UP_MS ? s.next : null;
  let cur = nextRun(s.when, Math.max(s.next - 1, now - CATCH_UP_MS - 1), ctx); // the first one inside the window
  if (cur == null || cur > now) return null;
  for (let i = 0; i < 2000; i++) { const n = nextRun(s.when, cur, ctx); if (n == null || n > now) break; cur = n; }
  return cur >= s.next ? cur : null;
}

// ---------- plain words ----------
const when12 = (t) => { const x = parseTime(t); if (!x) return String(t); return `${x.h % 12 || 12}:${pad(x.mi)} ${x.h < 12 ? 'AM' : 'PM'}`; };
const dateWords = (ms, tz) => new Date(ms).toLocaleString('en-US', { timeZone: tz || undefined, month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
function describeWhen(w, tz) {
  if (!w) return '';
  if (w.kind === 'once') return 'Once, ' + dateWords(w.at, tz);
  if (w.kind === 'daily') return 'Every day at ' + when12(w.time);
  if (w.kind === 'weekdays') return 'On weekdays at ' + when12(w.time);
  if (w.kind === 'every') return w.hours === 1 ? 'Every hour' : `Every ${w.hours} hours`;
  if (w.kind === 'reset') return "After the next limit reset of the chat's account";
  if (w.kind === 'cron') return 'Cron: ' + w.line;
  return '';
}

// ---------- checking what a person typed ----------
const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);
function cleanWhen(w, now) {
  if (!w || typeof w !== 'object') return { error: 'Choose when it should run.' };
  if (w.kind === 'once') { const at = Number(w.at); if (!Number.isFinite(at)) return { error: 'Pick a date and time.' }; if (at <= now) return { error: 'That time has already passed.' }; return { when: { kind: 'once', at } }; }
  if (w.kind === 'daily' || w.kind === 'weekdays') { const t = parseTime(w.time); if (!t) return { error: 'Give the time like 09:00.' }; return { when: { kind: w.kind, time: `${pad(t.h)}:${pad(t.mi)}` } }; }
  if (w.kind === 'every') { const h = Math.round(Number(w.hours)); if (!(h >= 1 && h <= 720)) return { error: 'Give a number of hours from 1 to 720.' }; return { when: { kind: 'every', hours: h, from: now } }; }
  if (w.kind === 'reset') return { when: { kind: 'reset' } };
  if (w.kind === 'cron') { const line = clean(w.line, 80); const c = parseCron(line); if (c.error) return { error: c.error }; return { when: { kind: 'cron', line } }; }
  return { error: 'Choose when it should run.' };
}
function cleanTarget(t) {
  if (!t || typeof t !== 'object') return { error: 'Choose a chat, or a new chat.' };
  if (t.kind === 'chat') { const key = clean(t.key, 200); return key ? { target: { kind: 'chat', key } } : { error: 'Choose which chat gets the message.' }; }
  if (t.kind === 'new') { const folder = clean(t.folder, 500); if (!folder) return { error: 'Choose a folder for the new chat.' }; return { target: { kind: 'new', folder, accountId: clean(t.accountId, 80) } }; }
  return { error: 'Choose a chat, or a new chat.' };
}
// Input from the window or a chat tool -> a clean schedule body, or { error }.
function cleanInput(input, now) {
  const i = input || {};
  const name = clean(i.name, 60); if (!name) return { error: 'Give the schedule a name.' };
  const text = String(i.text == null ? '' : i.text).replace(/\r\n/g, '\n').trim().slice(0, 8000); if (!text) return { error: 'Write the message to send.' };
  const w = cleanWhen(i.when, now); if (w.error) return w;
  const t = cleanTarget(i.target); if (t.error) return t;
  return { name, text, when: w.when, target: t.target, on: i.on !== false };
}

// ---------- the store and the timer's work ----------
// opts: { dir, now() -> ms, tz, deliver(s, occurrence) -> { ok, note?, key? } (may be async), resetOf(s, from) -> ms|null, onChange(), log(line) }
function createSchedules(opts) {
  const o = opts || {};
  const now = o.now || (() => Date.now());
  const tzOf = () => o.tz || hubTz();
  const dir = () => (typeof o.dir === 'function' ? o.dir() : o.dir); // the hub's data folder is known only once it starts
  const file = () => path.join(dir(), 'schedules.json');
  const log = o.log || (() => {});
  let items = []; let ticking = false;
  const ctxFor = (s) => ({ tz: tzOf(), resetOf: (from) => (o.resetOf ? o.resetOf(s, from) : null) });

  function load() {
    try { const j = JSON.parse(fs.readFileSync(file(), 'utf8')); items = Array.isArray(j.items) ? j.items.filter((x) => x && typeof x.id === 'string' && x.when && x.target) : []; } catch { items = []; }
    return items;
  }
  function save() {
    try { fs.mkdirSync(dir(), { recursive: true }); fs.writeFileSync(file() + '.tmp', JSON.stringify({ v: 1, items }, null, 1)); fs.renameSync(file() + '.tmp', file()); }
    catch (e) { log('schedules.json not saved: ' + (e && e.message || e)); }
  }
  const changed = () => { save(); if (o.onChange) o.onChange(); };
  const find = (id) => items.find((x) => x.id === id) || null;
  const recompute = (s, from) => { s.next = s.done ? null : nextRun(s.when, from, ctxFor(s)); };

  function add(input) {
    if (items.length >= MAX_SCHEDULES) return { error: `There are already ${MAX_SCHEDULES} schedules. Delete one first.` };
    const t = now(); const c = cleanInput(input, t); if (c.error) return c;
    const s = { id: crypto.randomBytes(6).toString('hex'), ...c, createdAt: t, next: null, lastOccurrence: 0, lastRun: 0, lastNote: '', done: false, by: clean(input.by, 80) };
    recompute(s, t); items.push(s); changed();
    return { schedule: s };
  }
  function update(id, input) {
    const s = find(id); if (!s) return { error: 'That schedule is gone.' };
    const t = now(); const c = cleanInput({ ...s, ...input, when: input && input.when ? input.when : s.when, target: input && input.target ? input.target : s.target }, s.when.kind === 'once' && !(input && input.when) ? 0 : t);
    if (c.error) return c;
    if (c.when.kind === 'every' && s.when.kind === 'every' && c.when.hours === s.when.hours) c.when.from = s.when.from; // unchanged: keeps its rhythm
    const whenChanged = JSON.stringify(c.when) !== JSON.stringify(s.when);
    Object.assign(s, c);
    if (whenChanged) { s.done = false; s.lastNote = ''; recompute(s, t); } else if (s.next == null) recompute(s, t);
    changed(); return { schedule: s };
  }
  function setOn(id, on) {
    const s = find(id); if (!s) return { error: 'That schedule is gone.' };
    s.on = !!on;
    if (s.on && !s.done) recompute(s, now()); // resumed: runs from now on, nothing is made up for the time it was paused
    changed(); return { schedule: s };
  }
  function remove(id) { const n = items.length; items = items.filter((x) => x.id !== id); if (items.length !== n) changed(); return items.length !== n; }

  // One pass: send what is due. Never the same run twice: the run is written down before it is sent.
  async function tick() {
    if (ticking || (o.ready && !o.ready())) return; ticking = true; // not before the chat list is in (the hub says when)
    try {
      for (const s of items.slice()) {
        if (!s.on || s.done) continue;
        const t = now();
        if (s.next == null) { recompute(s, t); if (s.next != null) changed(); continue; }
        if (s.when.kind === 'reset' && s.next > t) { // the account's numbers may have moved
          const n = nextRun(s.when, Math.max(s.lastOccurrence, t - 1), ctxFor(s)); if (n && n !== s.next) { s.next = n; changed(); }
        }
        if (s.next > t) continue;
        const occ = dueOccurrence(s, t, ctxFor(s));
        if (occ == null || occ <= s.lastOccurrence) {
          s.lastNote = occ == null ? `Skipped the run due ${dateWords(s.next, tzOf())}: the app was not running and it was more than 12 hours ago.` : 'Not sent again: that run already went.';
          log(`schedule "${s.name}": ${s.lastNote}`);
        } else {
          s.lastOccurrence = occ; s.lastRun = t; s.lastNote = '';
          if (s.when.kind === 'once') s.done = true;
          recompute(s, Math.max(t, occ));
          save(); // written down before it is sent
          let r; try { r = await o.deliver(s, occ); } catch (e) { r = { ok: false, note: String(e && e.message || e) }; }
          s.lastNote = r && r.ok ? (r.note || '') : 'Could not send: ' + ((r && r.note) || 'unknown reason');
          if (r && r.key) s.lastKey = r.key;
          if (occ < t - 90000 && r && r.ok) s.lastNote = ('Sent late: the app was not running at ' + dateWords(occ, tzOf()) + '. ' + s.lastNote).trim();
          changed(); continue;
        }
        if (s.when.kind === 'once') s.done = true;
        recompute(s, t); changed();
      }
    } finally { ticking = false; }
  }
  return { load, save, list: () => items, get: find, add, update, setOn, remove, tick, describe: (s) => describeWhen(s.when, tzOf()), tz: tzOf };
}

module.exports = { MIN, HOUR, CATCH_UP_MS, RESET_DELAY_MS, MAX_SCHEDULES, localParts, zoned, parseTime, parseCron, nextRun, dueOccurrence, describeWhen, cleanInput, createSchedules };
