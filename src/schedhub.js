// The hub's side of scheduled messages, unattended-run safety and "Continue at reset" (Dec 18, 2026). The logic lives in
// src/schedules.js and src/unattended.js; this file joins it to the hub: the timer, sending through the normal send path,
// the window's calls, the chat tool schedule_message, the auto-deny of an unanswered question, and the continue at a
// limit reset. The hub gives it what it needs in `d` (see createSchedHub's callers) and calls the small hooks at the end.
//
// State: schedules.json (the schedules); prefs.limited[key] = { at, account, noRoom, prompt, ran, cont, n, resetAt };
// prefs.neverAllow (the never-allow list, absent = the defaults), prefs.askTimeoutMin, prefs.continueAtReset (default off),
// prefs.chatNotes[key] = [{ at, text }] (notes the app wrote in a chat).
const fs = require('fs');
const S = require('./schedules');
const U = require('./unattended');

const MAX_NOTES = 30;
const MAX_CONTINUES = 3;       // "Continue at reset" that hit the limit again this many times in a row stops
const CONTINUE_DELAY_MS = 60000; // a minute after the account's reset time
const headName = (t) => String(t || '').replace(/["\]\r\n]/g, "'").replace(/\s+/g, ' ').trim().slice(0, 60);
const SCHEDULED_HEAD = (name) => `[Tasmeer Multi: Scheduled: ${headName(name)}]`;

function createSchedHub(d) {
  const prefs = () => d.prefs();
  // The clock: tests move it with a file (TM_SCHEDULE_CLOCK_FILE holds milliseconds); otherwise the real one.
  const clockFile = process.env.TM_SCHEDULE_CLOCK_FILE;
  const now = () => { if (clockFile) { try { const n = Number(fs.readFileSync(clockFile, 'utf8')); if (Number.isFinite(n) && n > 0) return n; } catch { /* no file yet */ } } return Date.now(); };
  const tickMs = () => { const n = Number(process.env.TM_SCHEDULE_TICK_MS); return Number.isFinite(n) && n > 0 ? n : 20000; };
  const askMsOf = () => { const n = Number(process.env.TM_ASK_TIMEOUT_MS); return Number.isFinite(n) && n > 0 ? n : U.askMinutes(prefs()) * 60000; };
  let startedAt = 0;

  // ---------- who answers: the account a schedule's target uses, and when it next resets ----------
  function accountOfTarget(t) {
    if (!t) return null;
    if (t.kind === 'new') return d.getAcct(t.accountId) || d.getAcct(prefs().lastAccount.claude) || null;
    const s = d.sessions().find((x) => x.key === t.key); if (!s) return null;
    try { return d.getAcct(d.chatPrefs(s.key, s.engine).accountId) || null; } catch { return null; }
  }
  function nextResetOf(accountId, from) {
    const u = (prefs().usage || {})[accountId]; let best = null;
    for (const w of (u && u.windows) || []) if (w && w.resetsAt && w.resetsAt > from && (best == null || w.resetsAt < best)) best = w.resetsAt;
    return best;
  }
  const resetOf = (s, from) => { const a = accountOfTarget(s.target); return a ? nextResetOf(a.id, from) : null; };

  // ---------- sending a scheduled message: the normal send path ----------
  async function deliver(s) {
    const prompt = SCHEDULED_HEAD(s.name) + '\n\n' + s.text;
    const opts = { by: 'schedule', schedule: { id: s.id, name: s.name }, unattended: true };
    if (s.target.kind === 'chat') {
      const real = d.renamed.get(s.target.key) || s.target.key;
      const sess = d.sessions().find((x) => x.key === real);
      if (!sess) return { ok: false, note: 'that chat is not in the list any more' };
      if (d.runs.has(real) || d.queueOf(real).length || d.busyElsewhere(sess)) {
        const q = d.enqueue(real, { ...opts, prompt, note: `Scheduled: ${headName(s.name)}. Goes when this chat is free.` });
        return q.error ? { ok: false, note: q.error } : { ok: true, note: 'The chat was busy, so the message waits its turn.', key: real };
      }
      const st = d.startRun(real, prompt, opts);
      if (st.error && st.error !== 'busy') return { ok: false, note: st.error };
      if (st.error === 'busy') { const q = d.enqueue(real, { ...opts, prompt }); return q.error ? { ok: false, note: q.error } : { ok: true, note: 'The chat was busy, so the message waits its turn.', key: real }; }
      return { ok: true, key: real, note: st.queued ? 'It waits for the chat\'s helpers to finish.' : '' };
    }
    const acct = d.getAcct(s.target.accountId) || d.getAcct(prefs().lastAccount.claude);
    if (!acct) return { ok: false, note: 'no account to answer it' };
    if (!fs.existsSync(s.target.folder)) return { ok: false, note: 'the folder is gone: ' + s.target.folder };
    const newChat = { accountId: acct.id, cwd: s.target.folder, mode: (prefs().draft && prefs().draft.mode) || 'edit', model: '', effort: '', title: headName(s.name) };
    const st = d.startRun('new:' + d.newId(), prompt, { ...opts, newChat, stay: !!s.target.accountId });
    return st.error ? { ok: false, note: st.error } : { ok: true, note: 'Started a new chat.' };
  }

  const ctl = S.createSchedules({
    dir: () => d.root(), now, deliver, resetOf, log: d.log, ready: () => d.sessions().length > 0 || now() - startedAt > 20000,
    onChange: () => pushSchedules(),
  });

  // ---------- what the window shows ----------
  function rowOf(s) {
    const tg = s.target.kind === 'chat'
      ? { kind: 'chat', key: s.target.key, text: d.titleFor(d.renamed.get(s.target.key) || s.target.key) }
      : { kind: 'new', folder: s.target.folder, accountId: s.target.accountId, text: 'New chat in ' + s.target.folder };
    return { id: s.id, name: s.name, text: s.text, when: s.when, whenText: ctl.describe(s), target: s.target, targetText: tg.text, on: s.on, done: !!s.done, next: s.on && !s.done ? s.next : null,
      lastRun: s.lastRun || 0, lastNote: s.lastNote || '', by: s.by || '' };
  }
  function options() {
    return {
      accounts: d.accounts().filter((a) => a.engine === 'claude' || a.engine === 'codex').map((a) => ({ id: a.id, label: a.label || a.name, engine: a.engine, signedIn: !!a.signedIn })),
      chats: d.sessions().filter((s) => !s.archived && !s.archivedFile && !d.isSideKey(s.key) && s.engine !== 'dot').slice().sort((a, b) => (b.updated || 0) - (a.updated || 0)).slice(0, 150).map((s) => ({ key: s.key, title: d.titleFor(s.key), engine: s.engine, cwd: s.cwd })),
      folders: d.recentFolders().slice(0, 40), tz: ctl.tz(),
    };
  }
  const view = () => ({ items: ctl.list().map(rowOf), options: options(), now: now() });
  function pushSchedules() { d.send('schedules', { items: ctl.list().map(rowOf) }); }

  // ---------- the window's calls ----------
  d.handle('schedules', () => view());
  d.handle('schedule-save', (_e, id, input) => {
    const r = id ? ctl.update(String(id), input || {}) : ctl.add({ ...(input || {}), by: 'you' });
    return r.error ? { error: r.error } : { ok: true, id: r.schedule.id, items: ctl.list().map(rowOf) };
  });
  d.handle('schedule-pause', (_e, id, on) => { const r = ctl.setOn(String(id), !!on); return r.error ? { error: r.error } : { ok: true, items: ctl.list().map(rowOf) }; });
  d.handle('schedule-delete', (_e, id) => ({ ok: ctl.remove(String(id)), items: ctl.list().map(rowOf) }));
  d.handle('schedule-run-now', async (_e, id) => { const s = ctl.get(String(id)); if (!s) return { error: 'That schedule is gone.' }; const r = await deliver(s); return r.ok ? { ok: true, note: r.note || '' } : { error: r.note }; });

  // The settings of unattended runs
  const unattendedView = () => ({ askTimeoutMin: U.askMinutes(prefs()), neverAllow: U.neverList(prefs()).map((r) => ({ rule: r, why: U.describeRule(r) })), defaults: U.DEFAULT_NEVER.slice(), continueAtReset: prefs().continueAtReset === true, custom: Array.isArray(prefs().neverAllow) });
  d.handle('unattended', () => unattendedView());
  d.handle('unattended-set', (_e, v = {}) => {
    const p = prefs();
    if ('askTimeoutMin' in v) { const n = Math.round(Number(v.askTimeoutMin)); if (!(n >= 1 && n <= 1440)) return { error: 'Give a number of minutes from 1 to 1440.' }; p.askTimeoutMin = n; }
    if ('continueAtReset' in v) p.continueAtReset = v.continueAtReset === true;
    if ('neverAllow' in v) {
      if (v.neverAllow === null) delete p.neverAllow; // back to the defaults
      else {
        const raw = Array.isArray(v.neverAllow) ? v.neverAllow : []; const list = U.cleanList(raw);
        const bad = raw.filter((x) => String(x || '').trim() && !U.cleanRule(x));
        if (bad.length) return { error: `These rules cannot be used (no commas, quotes or % signs, at most 200 characters): ${bad.slice(0, 3).map((x) => String(x).slice(0, 40)).join('; ')}` };
        if (list.length > U.MAX_RULES + U.DEFAULT_NEVER.length) return { error: 'That is too many rules.' };
        p.neverAllow = list;
      }
    }
    d.save(); return { ok: true, ...unattendedView() };
  });

  // ---------- the chat tool schedule_message ----------
  const KINDS = { once: 'once', daily: 'daily', weekdays: 'weekdays', every_hours: 'every', after_reset: 'reset', cron: 'cron' };
  function whenFromArgs(a) {
    const kind = KINDS[String(a.when || '').toLowerCase()]; if (!kind) return { error: 'Say when: once, daily, weekdays, every_hours, after_reset or cron.' };
    if (kind === 'once') {
      const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})$/.exec(String(a.date_time || '').trim());
      if (!m) return { error: 'For "once", give date_time as local time like 2026-12-20T15:00.' };
      return { when: { kind: 'once', at: S.zoned(+m[1], +m[2], +m[3], +m[4], +m[5], ctl.tz()) } };
    }
    if (kind === 'daily' || kind === 'weekdays') return { when: { kind, time: a.time } };
    if (kind === 'every') return { when: { kind, hours: a.hours } };
    if (kind === 'cron') return { when: { kind, line: a.cron } };
    return { when: { kind } };
  }
  function toolText(entry, args) {
    const action = String(args.action || '').toLowerCase();
    // A run that a schedule started (or that another chat or a continue started) never makes schedules: a schedule can never multiply itself
    if (action === 'create' && (entry.schedule || entry.unattended)) return { error: entry.schedule
      ? `Refused: this run was started by the schedule "${entry.schedule.name}", and a scheduled run may not create schedules (so a schedule can never multiply itself). Tell the user what you wanted to schedule instead.`
      : 'Refused: this run was started without the user (by another chat or automatically), and such a run may not create schedules. Tell the user what you wanted to schedule instead.' };
    if (action === 'list') {
      const l = ctl.list(); if (!l.length) return { text: 'No schedules yet.' };
      return { text: l.map((s) => `- "${s.name}" | id ${s.id} | ${ctl.describe(s)} | ${s.target.kind === 'chat' ? 'to chat ' + s.target.key : 'new chat in ' + s.target.folder} | ${s.done ? 'done' : s.on ? 'on, next ' + (s.next ? d.usDate(s.next) : 'not known yet') : 'paused'}`).join('\n') };
    }
    if (action === 'delete') {
      const id = String(args.id || '').trim(); const s = ctl.get(id) || ctl.list().find((x) => x.name.toLowerCase() === id.toLowerCase());
      if (!s) return { error: 'No schedule "' + id + '". Use action list to see them.' };
      ctl.remove(s.id); return { text: `Deleted the schedule "${s.name}".` };
    }
    if (action !== 'create') return { error: 'action must be create, list or delete.' };
    if ((entry.p && entry.p.mode) === 'ask') return { error: 'This chat is in "Ask only" mode, so it may not schedule messages. Tell the user what you wanted to schedule instead.' };
    const w = whenFromArgs(args); if (w.error) return w;
    let target;
    if (args.folder) target = { kind: 'new', folder: String(args.folder), accountId: String(args.account ? (d.findAccount(args.account) || {}).id || '' : '') };
    else { const r = d.resolveChat(args.chat || (d.renamed.get(entry.key) || entry.key)); if (r.error) return { error: r.error }; target = { kind: 'chat', key: r.s.key }; }
    const r = ctl.add({ name: args.name, text: args.message, when: w.when, target, by: 'a chat: ' + headName(d.titleFor(entry.key)) });
    if (r.error) return { error: r.error };
    return { text: `Scheduled "${r.schedule.name}" (id ${r.schedule.id}): ${ctl.describe(r.schedule)}${r.schedule.next ? ', next run ' + d.usDate(r.schedule.next) : ''}. The user can change or pause it under Schedules.` };
  }

  // ---------- an unanswered question in an unattended run ----------
  // askTimers: entry -> Map(ask id -> timer). Cleared when the question is answered or the run ends.
  const timers = new WeakMap();
  function watchAsk(entry, id, what) {
    if (!entry.unattended || !id || what === 'ExitPlanMode') return; // a plan waits for you; a permission or a question is denied
    let m = timers.get(entry); if (!m) { m = new Map(); timers.set(entry, m); }
    clearTimeout(m.get(id));
    const ms = askMsOf();
    m.set(id, setTimeout(() => {
      m.delete(id);
      if (entry.done || !entry.live || !entry.live.ask || entry.live.ask.id !== id) return; // answered, or another question is up now
      const min = Math.max(1, Math.round(ms / 60000)); const text = U.autoDenyNote(what, min);
      const ok = d.answer(entry.key, id, { decision: 'deny', auto: true, message: text });
      if (ok) { d.log(`auto-deny in ${entry.key}: ${text}`); note(entry.key, text); }
    }, ms));
    if (m.get(id).unref) m.get(id).unref();
  }
  function clearAsk(entry, id) { const m = timers.get(entry); if (!m) return; for (const [k, t] of m) if (!id || k === id) { clearTimeout(t); m.delete(k); } }

  // A note in a chat (what the app did there): shown now, and again whenever the chat is opened.
  function note(key, text) {
    const p = prefs(); if (!p.chatNotes) p.chatNotes = {};
    const l = p.chatNotes[key] || (p.chatNotes[key] = []); l.push({ at: now(), text }); while (l.length > MAX_NOTES) l.shift(); d.save();
    if (d.viewKey() === key) d.send('append', { key, items: [{ role: 'note', text, ts: new Date(now()).toISOString() }] });
  }
  // The chat's own items with the app's notes put in their places by time
  function withNotes(key, items, from) {
    const l = (prefs().chatNotes || {})[key]; if (!l || !l.length) return items;
    const out = items.slice(); const first = Date.parse((items.find((i) => i.ts) || {}).ts || '') || 0;
    for (const n of l) {
      if (from > 0 && n.at < first) continue; // older than the part of the chat that is shown
      const i = out.findIndex((x) => x.ts && Date.parse(x.ts) > n.at);
      out.splice(i < 0 ? out.length : i, 0, { role: 'note', text: n.text, ts: new Date(n.at).toISOString() });
    }
    return out;
  }

  // ---------- Continue at reset ----------
  // A chat a usage limit stopped, with no other account of its kind that had room, may carry on by itself when the account
  // resets (opt-in per chat; prefs.continueAtReset is the default for chats that get stopped from now on).
  function limitedRecord(entry, { noRoom }) {
    const live = entry.live; const prev = entry.contN || 0;
    const ran = !!(live.steps || live.subSteps || String(entry.reply || '').trim() || String(live.text || '').trim() || (live.said || []).some((m) => m.taken));
    const original = String(entry.contText || live.user || '').slice(0, 8000);
    return { at: now(), real: Date.now(), account: entry.acct.id, noRoom: !!noRoom, prompt: original, ran: ran || !!entry.contRan, cont: !!noRoom && prev < MAX_CONTINUES && (entry.contAgain === true || prefs().continueAtReset === true), n: prev };
  }
  // When the stopped account has its limit back: the later reset of the windows that are used up, else the soonest one.
  function resetAtOf(l) {
    const u = (prefs().usage || {})[l.account]; const ws = ((u && u.windows) || []).filter((w) => w && w.resetsAt && w.resetsAt > (l.at || 0) - 1000);
    const used = ws.filter((w) => typeof w.used === 'number' && w.used >= 99.5);
    if (used.length) return Math.max(...used.map((w) => w.resetsAt));
    return ws.length ? Math.min(...ws.map((w) => w.resetsAt)) : 0;
  }
  const contView = (key) => {
    const l = (prefs().limited || {})[key]; if (!l || !l.noRoom || (l.n || 0) >= MAX_CONTINUES + 1) return null;
    const r = l.cont ? l.resetAt || resetAtOf(l) : 0;
    return { on: !!l.cont, at: r ? r + CONTINUE_DELAY_MS : 0, canOffer: true };
  };
  d.handle('continue-at-reset', (_e, key, on) => {
    const l = (prefs().limited || {})[key]; if (!l || !l.noRoom) return { error: 'This chat was not stopped by a limit with no other account to move to.' };
    l.cont = !!on; l.n = on ? Math.min(l.n || 0, MAX_CONTINUES - 1) : l.n; d.save(); d.pushSessions(); return { ok: true, cont: contView(key) };
  });
  async function continueTick() {
    const p = prefs(); const t = now();
    for (const key of Object.keys(p.limited || {})) {
      const l = p.limited[key]; if (!l || !l.cont || !l.noRoom) continue;
      if (d.runs.has(key)) continue;
      const real = d.renamed.get(key) || key; const s = d.sessions().find((x) => x.key === real);
      if (!s) { if (d.sessions().length) { delete p.limited[key]; d.save(); } continue; }
      // (the chat file's times are real time; l.real is the real time of the stop, since tests move the app clock)
      // you wrote in the chat yourself since (here it ends the stop at once; in another app it shows in the file)
      let talk = 0; try { talk = d.lastTalk(s); } catch { talk = 0; }
      if (d.busyElsewhere(s) || (talk && talk > (l.real || l.at) + 5000)) { l.cont = false; d.save(); d.pushSessions(); note(real, 'You wrote in this chat yourself, so it will not continue by itself at the limit reset.'); continue; }
      const at = resetAtOf(l); if (at && at !== l.resetAt) { l.resetAt = at; d.save(); d.pushSessions(); }
      if (!at || t < at + CONTINUE_DELAY_MS) continue;
      const text = l.ran || !l.prompt ? 'continue' : l.prompt;
      const prompt = SCHEDULED_HEAD('Continue at limit reset') + '\n\n' + text;
      const opts = { by: 'schedule', schedule: { id: 'continue', name: 'Continue at limit reset' }, unattended: true, contAgain: true, contN: (l.n || 0) + 1, contText: l.prompt, contRan: l.ran };
      d.log(`continue at reset: ${real} (${l.ran ? 'continue' : 'the message that was stopped'})`);
      const st = d.startRun(real, prompt, opts);
      if (st.error && st.error !== 'busy') { l.cont = false; d.save(); d.pushSessions(); note(real, 'Could not continue at the limit reset: ' + st.error); }
      else if (st.error === 'busy') { /* tried again next tick */ }
    }
  }

  async function tickAll() { try { await ctl.tick(); } catch (e) { d.log('schedule tick failed: ' + (e && e.stack || e)); } try { await continueTick(); } catch (e) { d.log('continue tick failed: ' + (e && e.stack || e)); } }

  return {
    start() { startedAt = now(); ctl.load(); d.every(tickAll, tickMs()); },
    tick: tickAll, toolText, watchAsk, clearAsk, note, withNotes, limitedRecord, contView, push: pushSchedules, ctl, SCHEDULED_HEAD,
  };
}

module.exports = { createSchedHub, SCHEDULED_HEAD, headName };
