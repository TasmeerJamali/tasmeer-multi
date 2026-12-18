// "Watch this PR" (Dec 18, 2026): the rules, as plain functions. The hub (src/reviewhub.js) holds the timer and sends the message;
// this decides what a reading of the pull request means for a chat. A watch record lives in prefs.prWatch[chat key]:
//   { on, number, url, branch, startedAt, baselined, seenFail: { key: true }, seenComments: [ids], quiet, wakes, lastAt, lastError, errors }
// Rules: a failing check is told once (a re-run that fails again is a new failure); a comment is told once; the comments that
// were already there when the watch began are not told; three wake-ups in a row that held only comments end the watch; so does a
// merged or closed pull request.
const QUIET_LIMIT = 3;
const MAX_SEEN = 400;
const clip = (s, n) => { s = String(s || '').replace(/\r\n/g, '\n').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

const failKey = (c) => (c.name || '?') + '@' + (c.at || c.link || '');
function newRecord({ number, url, branch }, now = Date.now()) {
  return { on: true, number: Number(number), url: url || '', branch: branch || '', startedAt: now, baselined: false, seenFail: {}, seenComments: [], quiet: 0, wakes: 0, lastAt: 0, lastError: '', errors: 0 };
}
// A line each: "- test (CI): https://..."
const checkLine = (c) => '- ' + c.name + (c.workflow && c.workflow !== c.name ? ' (' + c.workflow + ')' : '') + (c.link ? ': ' + c.link : '');
function quote(c) {
  const where = c.file ? ` on ${c.file}${c.line ? ':' + c.line : ''}` : c.review ? ' (review' + (/^[A-Z_]+$/.test(c.review) ? ': ' + c.review.toLowerCase().replace(/_/g, ' ') : '') + ')' : '';
  return `${c.who}${where} wrote:\n` + clip(c.body, 1500).split('\n').map((l) => '> ' + l).join('\n') + (c.url ? '\n' + c.url : '');
}
// The one message a chat gets for what is new. fails: checks, comments: items from gh.snapshot.
function message(number, fails, comments) {
  const parts = [];
  if (fails.length) {
    const names = fails.map((c) => c.name);
    parts.push(`PR #${number}: ${fails.length} check${fails.length === 1 ? '' : 's'} failed: ${names.join(', ')}. Please fix ${fails.length === 1 ? 'it' : 'them'}.\n\nFailing checks:\n${fails.map(checkLine).join('\n')}`);
  }
  if (comments.length) {
    const shown = comments.slice(0, 10);
    parts.push(`PR #${number}: ${comments.length === 1 ? 'a new comment arrived' : comments.length + ' new comments arrived'}. Please read ${comments.length === 1 ? 'it' : 'them'} and answer or fix what they ask:\n\n${shown.map(quote).join('\n\n')}${comments.length > shown.length ? `\n\n(${comments.length - shown.length} more are on the pull request.)` : ''}`);
  }
  return parts.join('\n\n');
}
// rec + a gh snapshot -> { rec (new), message?, stop?: { why, text } }. Never changes `rec` itself.
function decide(rec, snap, now = Date.now()) {
  const r = { ...rec, seenFail: { ...rec.seenFail }, seenComments: [...rec.seenComments], lastAt: now, lastError: '', errors: 0 };
  if (snap.state === 'MERGED') return { rec: r, stop: { why: 'merged', text: `PR #${rec.number} was merged, so the watch stopped.` } };
  if (snap.state === 'CLOSED') return { rec: r, stop: { why: 'closed', text: `PR #${rec.number} was closed, so the watch stopped.` } };
  const seen = new Set(rec.seenComments);
  const fresh = snap.comments.filter((c) => !seen.has(c.id));
  const comments = rec.baselined ? fresh : []; // what was already there when the watch began is old news
  const fails = snap.checks.filter((c) => c.bucket === 'fail' && !rec.seenFail[failKey(c)]);
  r.baselined = true;
  for (const c of fresh) r.seenComments.push(c.id);
  if (r.seenComments.length > MAX_SEEN) r.seenComments = r.seenComments.slice(-MAX_SEEN);
  for (const c of fails) r.seenFail[failKey(c)] = true;
  const keys = Object.keys(r.seenFail); if (keys.length > MAX_SEEN) for (const k of keys.slice(0, keys.length - MAX_SEEN)) delete r.seenFail[k];
  if (!fails.length && !comments.length) return { rec: r };
  r.wakes += 1; r.quiet = fails.length ? 0 : r.quiet + 1;
  const out = { rec: r, message: message(rec.number, fails, comments) };
  if (r.quiet >= QUIET_LIMIT) out.stop = { why: 'quiet', text: `PR #${rec.number}: the last ${QUIET_LIMIT} wake-ups in a row were only comments, so the watch stopped. Turn it on again when you want it back.` };
  return out;
}
// What the window shows about a watch ('Watching PR #12', or why it stopped). null: no watch.
function view(rec) {
  if (!rec) return null;
  return { on: !!rec.on, number: rec.number, url: rec.url || '', branch: rec.branch || '', wakes: rec.wakes || 0, lastAt: rec.lastAt || 0, lastError: rec.lastError || '', ended: rec.ended ? { why: rec.ended.why, text: rec.ended.text, at: rec.ended.at } : null };
}
module.exports = { newRecord, decide, message, view, failKey, QUIET_LIMIT };
