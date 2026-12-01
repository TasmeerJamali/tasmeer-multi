// Pure rules for a message that arrives while a chat's Claude process is still alive (Dec 2, 2026).
// A Claude process outlives its turn while background helpers work. The next message goes into that same
// process when it was started with the settings the chat has now; if the user changed them (account, model,
// mode, effort, browser tools, folder), the message waits for the process to end rather than killing the
// helpers; "send now" is the one way to force a restart.
const path = require('path');
const KEYS = ['accountId', 'mode', 'model', 'effort', 'chrome', 'browserTools', 'cwd'];
// The same folder written two ways: a new chat's draft says "C:\Work\Repo\", Claude's own file says "c:/work/repo".
function normCwd(c, win = process.platform === 'win32') {
  if (!c) return '';
  let r = (win ? path.win32 : path).resolve(String(c)).replace(/[\\/]+$/, '');
  return win ? r.toLowerCase() : r;
}
const norm = (v, k) => (k === 'cwd' ? normCwd(v) : v == null ? '' : typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
function changedKeys(a, b) { return KEYS.filter((k) => norm(a && a[k], k) !== norm(b && b[k], k)); }
function sameSettings(a, b) {
  if (!a || !b) return false;
  return !changedKeys(a, b).length;
}
const WORDS = { accountId: 'the account', mode: 'the mode', model: 'the model', effort: 'the effort', chrome: 'the browser tools', browserTools: 'the browser tools', cwd: 'the folder' };
// Why a message waits, in the queue row.
function queueNote(n, changed) {
  const what = [...new Set(changed.map((k) => WORDS[k] || k))];
  const list = what.length > 1 ? what.slice(0, -1).join(', ') + ' and ' + what[what.length - 1] : what[0] || 'the settings';
  const who = n === 0 ? 'the background work' : n === 1 ? 'the helper' : `the ${n} helpers`;
  return `Waits for ${who} to finish (you changed ${list}). Send now stops ${n === 1 ? 'it' : n === 0 ? 'it' : 'them'}.`;
}
// -> 'reuse' | 'queue' | 'new'
function decideStart({ canTake, held, want, force }) {
  if (!canTake) return 'new';
  if (sameSettings(held, want)) return 'reuse';
  return force ? 'new' : 'queue';
}
module.exports = { decideStart, sameSettings, changedKeys, queueNote, normCwd, KEYS };
