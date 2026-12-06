// Auto-switch near a limit (Dec 6, 2026; Tasmeer: "when 5 hour limit is at 2 percent, and weekly, it swtiches to other
// plan, (native obv, claude for claude codex for codex)"). Pure rules, no files: when an account counts as nearly out,
// and which account a chat moves to. The numbers are the ones the app already keeps for each account (prefs.usage:
// Claude Code's /usage and its live rate-limit events, Codex's own rate limits), shown as "% left" under Accounts.
const LEFT = 2; // percent left, at or under which an account is nearly out
const WATCHED = ['5-hour', 'Weekly']; // a one-model weekly limit (Week Fable, Weekly Opus) does not stop the others

// What is left of one window now, or null when it is not a watched one or has no number. A window whose reset time has
// passed since the check is full again.
function leftOf(w, now) {
  if (!w || !WATCHED.includes(w.label) || typeof w.used !== 'number' || !Number.isFinite(w.used)) return null;
  if (w.resetsAt && w.resetsAt <= now) return 100;
  return Math.max(0, 100 - w.used);
}
const windowsOf = (usage) => (usage && Array.isArray(usage.windows) ? usage.windows : []);

// The watched window with the least left when that is LEFT or under: { label, left, resetsAt }, else null.
function lowWindow(usage, now = Date.now(), left = LEFT) {
  let worst = null;
  for (const w of windowsOf(usage)) {
    const l = leftOf(w, now);
    if (l == null || l > left) continue;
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
// nor a login that is not on a subscription), signed in, not tried already, with its numbers known and more than LEFT
// left on both watched windows; the most room wins, then the one higher in the list. -> { account, room } or null.
function pickAccount({ from, accounts, usage = {}, now = Date.now(), signedIn, exclude = [], left = LEFT }) {
  let best = null;
  for (const a of accounts || []) {
    if (!a || !from || a.id === from.id || a.engine !== from.engine || a.byok || exclude.includes(a.id)) continue;
    const u = usage[a.id];
    if (!u || u.extra === 'not on a subscription') continue;
    const room = roomOf(u, now);
    if (room == null || room <= left) continue;
    if (best && room <= best.room) continue;
    if (!signedIn(a)) continue;
    best = { account: a, room };
  }
  return best;
}

module.exports = { LEFT, WATCHED, lowWindow, roomOf, pickAccount, planLimit };
