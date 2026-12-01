// Pure rules for a message that arrives while a chat's Claude process is still alive (Dec 2, 2026).
// A Claude process outlives its turn while background helpers work. The next message goes into that same
// process when it was started with the settings the chat has now; if the user changed them (account, model,
// mode, effort, browser tools, folder), the message waits for the process to end rather than killing the
// helpers; "send now" is the one way to force a restart.
const KEYS = ['accountId', 'mode', 'model', 'effort', 'chrome', 'browserTools', 'cwd'];
const norm = (v) => (v == null ? '' : typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
function sameSettings(a, b) {
  if (!a || !b) return false;
  return KEYS.every((k) => norm(a[k]) === norm(b[k]));
}
// -> 'reuse' | 'queue' | 'new'
function decideStart({ canTake, held, want, force }) {
  if (!canTake) return 'new';
  if (sameSettings(held, want)) return 'reuse';
  return force ? 'new' : 'queue';
}
module.exports = { decideStart, sameSettings, KEYS };
