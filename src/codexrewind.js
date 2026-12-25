// Taking a Codex chat back in place, the way the Codex app-server does it (Dec 21, 2026, round 2, SYNC with the CLIs).
// Verified on Codex 0.155.0, Dec 21, 2026, on a throwaway chat: `thread/resume`, then `thread/revert { threadId, beforeTurnId }`
// ("replace the thread's durable history with the prefix before one turn; it does not revert local file changes"), then
// `thread/unsubscribe`. After it `codex exec resume <id>` answered from the shorter history (it knew the first message only),
// and the thread has a second rollout file that the window reads (src/codexsegs.js). `thread/rollback` is refused for these
// chats ("paginated threads do not support thread/rollback") and is deprecated, so it is not used.
// The checkpoint knows the message's text and the time just before it was sent; the turn is found in the rollout's own lines.
const fs = require('fs');
const codexsegs = require('./codexsegs');

const norm = (t) => String(t || '').replace(/\s+/g, ' ').trim();
const isNoise = (t) => /^\s*<(environment_context|user_instructions|permissions|recommended_plugins|INSTRUCTIONS|turn_aborted|user_shell_command)/i.test(t) || /^# AGENTS\.md/.test(t);
// [{ id, at (ms), text }] for every turn of the chat as it stands, oldest first
function turnsOf(lines) {
  const out = []; let cur = null;
  for (const e of lines) {
    const p = e.payload || {};
    if (e.type === 'event_msg' && p.type === 'task_started' && p.turn_id) { cur = { id: p.turn_id, at: Date.parse(e.timestamp || '') || 0, text: '' }; out.push(cur); }
    else if (cur && !cur.text && e.type === 'response_item' && ((p.type === 'message' && p.role === 'user') || p.type === 'function_call_output')) {
      const said = require('./history').codexSays(p); const t = said ? said.text : Array.isArray(p.content) ? p.content.map((c) => c.text || '').join('') : ''; // the words as the window shows them
      if (t && !isNoise(t)) cur.text = t;
    }
  }
  return out;
}
// The turn that began with this message: the first turn that started at or after `at` (minus a little) whose first words match.
function findTurn(lines, rec) {
  const want = norm(rec.text).slice(0, 40); const from = (Number(rec.at) || 0) - 5000;
  const c = turnsOf(lines).filter((t) => t.at >= from && (!want || norm(t.text).startsWith(want) || want.startsWith(norm(t.text).slice(0, 40))));
  return c.length ? c[0] : null;
}
function linesOfChat(file, segs) {
  if (segs && segs.length > 1) { const g = codexsegs.groups(segs).values().next().value; if (g) return codexsegs.compose(g); }
  const size = fs.statSync(file).size; if (size > 300 * 1024 * 1024) return null;
  const out = []; for (const l of fs.readFileSync(file, 'utf8').split('\n')) { if (!l || l.charCodeAt(0) !== 123) continue; try { out.push(JSON.parse(l)); } catch { /* a line being written */ } }
  return out;
}
// { ok, turn } | { error }. `appServer(steps)` is src/sidechat.js's: resolves the last answer or { error }.
async function rewindCodex({ file, segs, threadId, rec, appServer }) {
  const lines = linesOfChat(file, segs);
  if (!lines) return { error: 'This chat\'s history is too large to take back in place. Use Fork from here instead.' };
  const turn = findTurn(lines, rec);
  if (!turn) return { error: 'Could not find that message in this chat\'s history, so it cannot be taken back. Use Fork from here, or rewind the files.' };
  const r = await appServer([
    () => ({ method: 'thread/resume', params: { threadId } }),
    () => ({ method: 'thread/revert', params: { threadId, beforeTurnId: turn.id } }),
    () => ({ method: 'thread/unsubscribe', params: { threadId } }),
  ]);
  if (r && r.error) return { error: 'Codex did not take the chat back: ' + r.error };
  return { ok: true, turn: turn.id };
}
module.exports = { rewindCodex, findTurn, turnsOf };
