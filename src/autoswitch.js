// Auto-switch near a limit (Dec 6, 2026; Tasmeer: "when 5 hour limit is at 2 percent, and weekly, it swtiches to other
// plan, (native obv, claude for claude codex for codex)"). Pure rules, no files: when an account counts as nearly out,
// and which account a chat moves to. The numbers are the ones the app already keeps for each account (prefs.usage:
// Claude Code's /usage and its live rate-limit events, Codex's own rate limits), shown as "% left" under Accounts.
// Dec 7, 2026 (Tasmeer: "a slider asking us when to swithc and whcih whcih account to ... tucked isnide theAccount
// switcher"): each account may have a rule of its own, set in the account switcher: its 5-hour and weekly lines, and the
// account its chats move to.
const LEFT = 2; // percent left, at or under which an account is nearly out (the default line of both windows)
const WATCHED = ['5-hour', 'Weekly']; // a one-model weekly limit (Week Fable, Weekly Opus) does not stop the others
const RANGE = { fiveHour: [0, 50], weekly: [0, 25] }; // what the switcher's sliders allow (0: only once it is out)
const KEY_OF = { '5-hour': 'fiveHour', Weekly: 'weekly' };

// One account's rule, whole: its own values where set and in range (whole percents), the defaults elsewhere.
function ruleOf(rules, id) {
  const r = (rules && id && rules[id]) || {};
  const pct = (v, [lo, hi]) => { const n = Math.round(Number(v)); return v === '' || v == null || !Number.isFinite(n) ? null : Math.min(hi, Math.max(lo, n)); };
  const five = pct(r.fiveHour, RANGE.fiveHour); const week = pct(r.weekly, RANGE.weekly);
  return { fiveHour: five == null ? LEFT : five, weekly: week == null ? LEFT : week, to: typeof r.to === 'string' && r.to ? r.to : 'any' };
}
// The line for one window: a number (both windows the same) or a rule ({ fiveHour, weekly }).
const lineOf = (rule, label) => (typeof rule === 'number' ? rule : rule && typeof rule[KEY_OF[label]] === 'number' ? rule[KEY_OF[label]] : LEFT);

// What is left of one window now, or null when it is not a watched one or has no number. A window whose reset time has
// passed since the check is full again.
function leftOf(w, now) {
  if (!w || !WATCHED.includes(w.label) || typeof w.used !== 'number' || !Number.isFinite(w.used)) return null;
  if (w.resetsAt && w.resetsAt <= now) return 100;
  return Math.max(0, 100 - w.used);
}
const windowsOf = (usage) => (usage && Array.isArray(usage.windows) ? usage.windows : []);

// The watched window with the least left among those at or under their line: { label, left, resetsAt }, else null.
function lowWindow(usage, now = Date.now(), rule = LEFT) {
  let worst = null;
  for (const w of windowsOf(usage)) {
    const l = leftOf(w, now);
    if (l == null || l > lineOf(rule, w.label)) continue;
    if (!worst || l < worst.left) worst = { label: w.label, left: l, resetsAt: w.resetsAt || 0 };
  }
  return worst;
}

// The least left across the watched windows, or null when unknown: none has a number, or one of them has none (review,
// Dec 6: a weekly limit with no number could be used up).
function roomOf(usage, now = Date.now()) {
  let room = null;
  for (const w of windowsOf(usage)) {
    if (!w || !WATCHED.includes(w.label)) continue;
    const l = leftOf(w, now); if (l == null) return null;
    room = room == null ? l : Math.min(room, l);
  }
  return room;
}

// A reply that failed because the plan's usage is used up, in Claude Code's or Codex's words. A passing rate limit (an
// API 429, "too many requests") or an overload is not one: the chat stays, as before (review, Dec 6).
// Dec 7, 2026: "You've hit your org's monthly spend limit · run /usage-credits ..." (a Team plan out of its 5-hour usage
// with the org's extra-usage cap reached) was missed, so nothing moved: "spend limit" counts too.
const PLAN_LIMIT = /usage limit|limit reached|hit your (usage )?limit|out of (credits|usage)|(5-hour|weekly) limit|spend limit/i;
const planLimit = (msg) => PLAN_LIMIT.test(String(msg || ''));

// The account a chat on `from` moves to: the same engine, a plan of its own (never a key account, billed per message,
// nor a login that is not on a subscription), signed in, not tried already, with its numbers known and above its own
// lines (its rule, else the default); the one picked in `from`'s rule (`prefer`) when it qualifies, else the most room,
// then the one higher in the list. -> { account, room } or null.
function pickAccount({ from, accounts, usage = {}, now = Date.now(), signedIn, exclude = [], rules = {}, prefer = 'any' }) {
  let best = null; let picked = null;
  for (const a of accounts || []) {
    if (!a || !from || a.id === from.id || a.engine !== from.engine || a.byok || exclude.includes(a.id)) continue;
    const u = usage[a.id];
    if (!u || u.extra === 'not on a subscription') continue;
    const room = roomOf(u, now);
    if (room == null || lowWindow(u, now, ruleOf(rules, a.id))) continue;
    if (a.id !== prefer && best && room <= best.room) continue;
    if (!signedIn(a)) continue;
    if (a.id === prefer) picked = { account: a, room };
    if (!best || room > best.room) best = { account: a, room };
  }
  return picked || best;
}

module.exports = { LEFT, WATCHED, RANGE, ruleOf, lowWindow, roomOf, pickAccount, planLimit };
