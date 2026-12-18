// Reaching the person away from the desk (Dec 18, 2026): one function, notify(event), that Telegram and the phone's
// push both hang off. The hub calls it only when the person was not looking (its own "were you looking" check), so
// nothing here decides that.
//   notify({ kind, key, title, detail })
//     kind: 'done' (a chat finished), 'ask' (it needs an answer: question, permission or plan), 'limit' (a usage limit
//           stopped it), 'schedule' (a scheduled run finished: the hook for package E).
//     key:    the chat's key (a tap on the push opens it); title: the chat's (or the schedule's) name, always in the text.
//     detail: a short line of what happened (the question, the account, how the run ended).
// Bursts are merged: events for the same chat and kind within MERGE_MS become one (the newest wins), and everything
// that arrives in that window goes out as ONE message ("3 chats need you"). At most PER_MINUTE messages a minute go to
// each channel; what is over waits and joins the next message. Telegram's own "slow down" (429) is honoured.
const MERGE_MS = 8000;
const PER_MINUTE = 6;
const MAX_LINES = 8;

const one = (s, n) => { const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1).trimEnd() + '...' : t; };
const name = (e) => '"' + (one(e.title, 60) || 'A chat') + '"';
const KINDS = ['done', 'ask', 'limit', 'schedule'];

// what happened to one chat, as words that follow its name
function tail(e) {
  const d = one(e.detail, 140);
  switch (e.kind) {
    case 'ask': return `needs your answer${d ? ': ' + d : '.'}`;
    case 'limit': return `stopped: ${d || 'a usage limit was reached.'}`;
    case 'schedule': return d || 'finished.';
    default: return e.failed ? `stopped with an error${d ? ': ' + d : '.'}` : `finished${d ? ': ' + d : '.'}`;
  }
}
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
// one event as one plain line (the name is always in it)
const line = (e) => (e.kind === 'schedule' ? `Scheduled run ${name(e)} ${tail(e)}` : `${name(e)} ${tail(e)}`);
// events -> { text, title, body, key } (text for Telegram, title/body/key for a push)
function compose(events) {
  if (events.length === 1) { const e = events[0]; return { text: line(e), title: one(e.title, 60) || 'Tasmeer Multi', body: cap(tail(e)), key: e.key || null }; }
  const asks = events.filter((e) => e.kind === 'ask').length;
  const head = asks === events.length ? `${events.length} chats need your answer` : `${events.length} chats need you`;
  const shown = events.slice(0, MAX_LINES).map((e) => '- ' + line(e)); const more = events.length - shown.length;
  if (more > 0) shown.push(`and ${more} more.`);
  return { text: head + ':\n' + shown.join('\n'), title: head, body: shown.slice(0, 3).map((l) => l.slice(2)).join('\n'), key: null };
}

function createReach({ telegram = null, push = null, now = Date.now, mergeMs = MERGE_MS, perMinute = PER_MINUTE, log = () => {} } = {}) {
  let pending = []; let timer = null;
  const sentAt = { telegram: [], push: [] }; let holdUntil = 0;

  const room = (ch) => { const t = now(); sentAt[ch] = sentAt[ch].filter((x) => t - x < 60e3); return sentAt[ch].length < perMinute; };
  const wait = () => { // when the next message may go: after the merge window, the rate limit and any "slow down"
    const t = now(); let at = Math.max(t, holdUntil);
    for (const ch of ['telegram', 'push']) if (!room(ch) && sentAt[ch].length) at = Math.max(at, sentAt[ch][0] + 60e3);
    return at;
  };

  function schedule(ms) {
    clearTimeout(timer);
    timer = setTimeout(flush, Math.max(0, ms)); if (timer.unref) timer.unref();
  }
  function notify(e) {
    if (!e || !KINDS.includes(e.kind)) return false;
    const ev = { kind: e.kind, key: e.key == null ? null : String(e.key), title: e.title, detail: e.detail, at: now() };
    pending = pending.filter((p) => !(p.kind === ev.kind && p.key === ev.key && ev.key !== null)); pending.push(ev); // the same chat twice is one line
    if (!timer) schedule(mergeMs);
    return true;
  }

  async function flush() {
    clearTimeout(timer); timer = null;
    if (!pending.length) return null;
    const until = wait();
    if (until > now()) { schedule(until - now() + 20); return null; } // over the limit: wait, and let more join
    const batch = pending; pending = [];
    const m = compose(batch); const out = { text: m.text, telegram: null, push: null };
    const tg = telegram && telegram.linked();
    if (tg && room('telegram')) {
      sentAt.telegram.push(now()); const r = await telegram.send(m.text); out.telegram = r;
      if (r && r.retryAfter) { holdUntil = now() + r.retryAfter * 1000; pending = [...batch, ...pending]; schedule(r.retryAfter * 1000 + 50); return out; } // not sent: try again later
    }
    if (push && room('push')) { sentAt.push.push(now()); try { out.push = await push({ title: m.title, body: m.body, key: m.key, text: m.text }); } catch (e) { log('push failed: ' + String(e && e.message || e).slice(0, 100)); out.push = { error: 'failed' }; } }
    if (pending.length) schedule(mergeMs);
    return out;
  }
  const close = () => { clearTimeout(timer); timer = null; pending = []; };
  return { notify, flush, close, pending: () => pending.slice(), compose };
}

module.exports = { createReach, compose, line, MERGE_MS, PER_MINUTE };
