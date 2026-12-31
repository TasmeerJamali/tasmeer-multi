// Pure rules for a message that arrives while a chat's Claude process is still alive (Dec 2, 2026).
// A Claude process outlives its turn while background helpers work. The next message goes into that same
// process when it was started with the settings the chat has now; if the user changed them (account, model,
// mode, effort, browser tools, folder), the message waits for the process to end rather than killing the
// helpers; "send now" is the one way to force a restart.
const path = require('path');
const KEYS = ['accountId', 'mode', 'model', 'effort', 'speed', 'chrome', 'browserTools', 'cwd', 'unattended', 'jam']; // jam: its page tools need no card (Dec 31, 2026). unattended: a run that nobody started at the screen has its own never-allow list (Dec 18, 2026)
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
const WORDS = { accountId: 'the account', mode: 'the mode', model: 'the model', effort: 'the effort', speed: 'the speed', chrome: 'the browser tools', browserTools: 'the browser tools', cwd: 'the folder', unattended: 'who started it', jam: 'its place in a jam' };
const listOf = (changed) => {
  const what = [...new Set(changed.map((k) => WORDS[k] || k))];
  return what.length > 1 ? what.slice(0, -1).join(', ') + ' and ' + what[what.length - 1] : what[0] || 'the settings';
};
// Why a message waits, in the queue row.
function queueNote(changed) {
  return `Waits for the helpers to finish (you changed ${listOf(changed)}). Send now stops them.`;
}
// ...or, while the change is being made in the live process (inPlaceChange), until Claude Code has taken it.
function inPlaceNote(changed) {
  return `Changing ${listOf(changed)} in the process its helpers run in. It goes in a moment.`;
}
// -> 'reuse' | 'queue' | 'new'
function decideStart({ canTake, held, want, force }) {
  if (!canTake) return 'new';
  if (sameSettings(held, want)) return 'reuse';
  return force ? 'new' : 'queue';
}
// Dec 3, 2026: the model, the effort and the mode change in the live process itself, between turns (Claude Code
// 2.1.331's set_model, apply_flag_settings and set_permission_mode; the next message ran on the new model), so a
// message no longer waits for the helpers over those. The account, the folder and the browser tools cannot change
// in place, nor can a switch to full access (bypassPermissions needs a process started with it), nor a switch back
// to "Default" (there is no name to switch to). -> { model?, effort?, speed?, mode? } to change, or null.
// The speed too (Dec 31, 2026): apply_flag_settings fastMode, seen to take in a live process.
const IN_PLACE = ['model', 'effort', 'speed', 'mode'];
function inPlaceChange(held, want) {
  if (!held || !want) return null;
  const changed = changedKeys(held, want);
  if (!changed.length || changed.some((k) => !IN_PLACE.includes(k))) return null;
  const c = {};
  for (const k of changed) {
    if (!want[k] || (k === 'mode' && want.mode === 'full')) return null;
    c[k] = want[k];
  }
  return c;
}
module.exports = { decideStart, sameSettings, changedKeys, queueNote, inPlaceNote, inPlaceChange, normCwd, KEYS };
