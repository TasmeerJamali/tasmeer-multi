// Rewinding a Claude chat in place, the way the terminal's rewind leaves the file (Dec 21, 2026, round 2, SYNC).
// Claude Code continues a chat from the newest user or assistant entry written to its file, and follows parentUuid back
// from there (src/branch.js). So "the chat goes back to message X" means: the next entry Claude Code writes has X as its
// parent. Checked on Claude Code 2.1.331, Dec 21, 2026, on throwaway chats:
//   - a line of our own (an attachment or a system entry) appended after X does NOT move where `claude --resume` goes on;
//   - `claude -p --resume <id> --resume-session-at <X> "<message>"` does: the message is written as a child of X in the
//     SAME file, and the next plain `claude -p --resume <id>` answers from X's branch only. X must be a user or
//     assistant message ("No message found with message.uuid" for an attachment);
//   - the local command /context runs with no model call (0 turns, 0 cost) and still writes its three lines (a caveat,
//     the command with its arguments, the output) as children of X.
// So a rewind is `claude -p --resume <id> --resume-session-at <X> ` with `/context tm-rewind` as the message
// (src/engine.js rewindClaude): the chat's newest entries become children of X, here and in the terminal at once.
// Nothing is deleted: the later messages stay in the file as an abandoned branch (as after Esc Esc in the terminal).
// The window hides the `/context tm-rewind` line (src/branch.js).
const branch = require('./branch');

// Take the chat back to the message at/above atUuid. `run(messageUuid)` runs the command and resolves { ok } | { error }.
async function rewindChat(file, atUuid, run) {
  if (!file || !/^[0-9a-f-]{36}$/i.test(String(atUuid || ''))) return { error: 'That point in the chat is not known.' };
  const v = branch.view(file); if (!v) return { error: 'This chat\'s history file is too large or cannot be read, so it cannot be rewound in place. Fork it instead.' };
  if (!v.has(atUuid)) return { error: 'That point is not in the history file of this chat.' };
  const above = v.above(atUuid); // a dead-end line after the last answer counts as the answer before it
  const target = above && v.messageAbove(above);
  if (!target) return { error: 'That message is not on the part of the chat that continues (it was already rewound away).' };
  const before = v.leaf;
  let r; try { r = await run(target); } catch (e) { r = { error: String((e && e.message) || e) }; }
  branch.forget(file);
  const w = branch.view(file);
  if (r && r.error) return { error: 'Claude Code did not take the chat back: ' + r.error };
  if (!w || !w.isOn(target) || w.leaf === before || (before !== target && w.isOn(before))) return { error: 'Claude Code ran, but the chat did not move back. It is as it was.' };
  return { ok: true, leaf: w.leaf, at: target };
}
module.exports = { rewindChat };
