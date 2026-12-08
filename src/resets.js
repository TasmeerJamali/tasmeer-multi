// Limit resets (Dec 8, 2026; Tasmeer: "I want to see and when I want to activate it, I want to activate it from over
// here, whether that's the five-hour one or weekly one, whether that's for Codex or for Claude"). Pure: what Claude's
// and Codex's own answers say about the resets an account holds, as one list for the window, and each outcome of using
// one in plain words. Nothing here reads a file or the network (src/engine.js does, src/hub uses both).
//
// Claude (read from Claude Code 2.1.331 and its answers on Dec 8, 2026): GET /api/oauth/usage?cedar_ember=1 carries
// a `cedar_ember` block (grants: one per kind of reset, each with resets left, the windows it clears, its dates) and
// a `juniper_tide` block (a 5-hour reset once a week, for some plans). A reset is used with
// POST /api/organizations/<org>/reset_rate_limits, { program, grant_id, request_id } or { program: "juniper_tide" }.
// Codex 0.155: account/rateLimits/read carries rateLimitResetCredits ({ availableCount, credits }); a credit is used
// with account/rateLimitResetCredit/consume ({ idempotencyKey, creditId }).
const crypto = require('crypto');

const GRANT_ID = /^[a-z0-9_-]{1,40}$/; // what Claude Code itself refuses to send otherwise
const WINDOW_WORD = { five_hour: '5-hour', seven_day: 'weekly', seven_day_opus: 'Opus weekly', seven_day_sonnet: 'Sonnet weekly' };
const WHY = { // a reset that cannot be used now, in plain words (Claude Code's own reasons)
  cooldown: 'cooling down after the last reset', blocked_five_hour: 'not while the 5-hour limit blocks it', blocked_seven_day: 'not while the weekly limit blocks it',
  config_off: 'switched off for now', tier: 'not for this plan', seat: 'not for this plan (a team seat)', mobile: 'only on another device',
  surface: 'only in another app', cli_version: 'needs a newer Claude Code', no_grant: 'none left', tenure: 'not yet for this account',
  other_experiment: 'not for this account', unavailable: 'not available right now', unknown: 'not available right now',
};
const whyOf = (r) => WHY[r] || (r ? String(r).replace(/_/g, ' ') : 'not available right now');
const time = (v) => { const t = typeof v === 'number' ? v : Date.parse(v || ''); return Number.isFinite(t) && t > 0 ? t : null; };

// "Clears the 5-hour and the weekly limit", "Clears the 5-hour limit and gives back what Fable used this week"
function clearsText(clears, givesBackWeekly) {
  const words = [...new Set((Array.isArray(clears) ? clears : []).map((c) => WINDOW_WORD[c]).filter(Boolean))];
  const what = !words.length ? 'Clears the limits it names' : words.length === 1 ? `Clears the ${words[0]} limit` : `Clears the ${words.slice(0, -1).join(', the ')} and the ${words[words.length - 1]} limit`;
  return givesBackWeekly ? what + ' and gives back what Fable used this week' : what;
}

// Claude's answer -> { engine, items, note }. An item: { id, program, title, detail, clears, left, total, usableNow, why,
// startsAt, expiresAt }. Only grants with a reset left that has started and not ended are kept.
function fromClaude(json, now = Date.now()) {
  const out = { engine: 'claude', items: [], note: '' };
  const ce = json && typeof json === 'object' ? json.cedar_ember : null;
  if (ce && typeof ce === 'object') {
    if (ce.eligible === false) out.note = 'This account may not use resets: ' + whyOf(ce.ineligible_reason) + '.';
    for (const g of Array.isArray(ce.grants) ? ce.grants : []) {
      if (!g || typeof g !== 'object' || !GRANT_ID.test(String(g.id || ''))) continue;
      const left = Number.isInteger(g.resets_left) ? g.resets_left : 0;
      const starts = time(g.starts_at); const ends = time(g.ends_at);
      if (left <= 0 || (ends && ends <= now) || (starts && starts > now)) continue;
      const why = g.paused ? 'paused for now' : g.usable_now === false ? whyOf(g.unavailable_reason || (Array.isArray(g.blocking) && g.blocking[0])) : '';
      out.items.push({ id: g.id, program: 'cedar_ember', title: String(g.label || 'Limit reset').slice(0, 160), detail: '', clears: clearsText(g.clears, !!g.gives_back_weekly),
        left, total: Number.isInteger(g.resets_total) ? g.resets_total : left, usableNow: !why, why, startsAt: starts, expiresAt: ends });
    }
  }
  const jt = json && typeof json === 'object' ? json.juniper_tide : null;
  if (jt && typeof jt === 'object' && jt.eligible) {
    const next = time(jt.next_available_at);
    out.items.push({ id: 'juniper_tide', program: 'juniper_tide', title: '5-hour limit reset (once a week)', detail: 'Still counts toward your weekly limit.', clears: clearsText(['five_hour'], false),
      left: jt.available ? 1 : 0, total: 1, usableNow: !!jt.available, why: jt.available ? '' : next ? 'used for this week' : 'not available right now', startsAt: null, expiresAt: null, nextAt: next });
  }
  return out;
}

// Codex's answer (account/rateLimits/read) -> { engine, items, note }. Without details, one item stands for "the next
// credit" (Codex picks it), counting them all.
function fromCodex(result, now = Date.now()) {
  const out = { engine: 'codex', items: [], note: '' };
  const c = result && typeof result === 'object' ? result.rateLimitResetCredits : null;
  if (!c || typeof c !== 'object') return out;
  const count = Math.max(0, Number(c.availableCount) || 0);
  if (Array.isArray(c.credits)) {
    for (const x of c.credits) {
      if (!x || typeof x !== 'object' || x.status !== 'available' || typeof x.id !== 'string' || !x.id) continue;
      const ends = x.expiresAt ? x.expiresAt * 1000 : null; if (ends && ends <= now) continue;
      out.items.push({ id: x.id, program: 'codex', title: String(x.title || 'Limit reset').slice(0, 160), detail: String(x.description || '').slice(0, 300), clears: "Clears Codex's limits",
        left: 1, total: 1, usableNow: true, why: '', startsAt: x.grantedAt ? x.grantedAt * 1000 : null, expiresAt: ends });
    }
  } else if (count) out.items.push({ id: '', program: 'codex', title: count === 1 ? 'Limit reset' : 'Limit resets', detail: 'Codex uses the next one.', clears: "Clears Codex's limits", left: count, total: count, usableNow: true, why: '', startsAt: null, expiresAt: null });
  return out;
}

const countOf = (items) => (items || []).reduce((n, i) => n + (i.usableNow ? i.left : 0), 0); // usable this minute
// every reset held, usable now or not (Dec 8, 2026: for a moment after a use Claude reports the others cooling down;
// a row that counted only the usable ones said 0 and looked as if the use had taken them all)
const heldOf = (items) => (items || []).reduce((n, i) => n + (i.left > 0 ? i.left : 0), 0);
const soonest = (items) => (items || []).filter((i) => i.left > 0 && i.expiresAt).reduce((m, i) => (m == null || i.expiresAt < m ? i.expiresAt : m), null);
const succeeded = (engine, r) => !!r && (engine === 'codex' ? r.outcome === 'reset' : r.result === 'reset');

// What happened, in plain words.
function outcomeText(engine, r) {
  if (engine === 'codex') {
    return ({ reset: 'Reset used: Codex\'s limits are back.', nothingToReset: 'Nothing to reset: Codex\'s limits had room, so the reset was kept.', noCredit: 'No reset was left to use.',
      alreadyRedeemed: 'That reset was already used.' })[r && r.outcome] || 'Codex did not say what happened. Check its numbers before trying again.';
  }
  const res = r && r.result;
  if (res === 'reset') {
    const words = clearsText(r.cleared, false).replace(/^Clears the /, '').replace(/ limit$/, ' limit');
    const left = Number.isInteger(r.resets_left) ? ` ${r.resets_left} of this kind left.` : '';
    return `Reset used: the ${words} ${/ and /.test(words) ? 'are' : 'is'} back.${left}`;
  }
  return ({ already_used: 'That reset was already used.', not_limited: 'Nothing to reset: the limits had room, so the reset was kept.', cooldown: 'This reset is cooling down: try again later.',
    ineligible: 'This account may not use that reset.', unavailable: 'That reset is not available right now.', rate_limited: 'Too many tries: wait a minute, then try again.',
    auth_error: 'The account\'s sign-in did not work: open a chat on it, then try again.', error: 'Could not use the reset. Check its numbers before trying again.' })[res] || 'Claude did not say what happened. Check its numbers before trying again.';
}

const newRequestId = () => crypto.randomUUID(); // [0-9a-f-]{36}: within Claude Code's own /^[A-Za-z0-9_-]{1,64}$/

module.exports = { GRANT_ID, fromClaude, fromCodex, countOf, heldOf, soonest, succeeded, outcomeText, clearsText, newRequestId };
