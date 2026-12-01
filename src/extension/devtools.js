// What the browser says about a tab's page, for Tasmeer Multi's extension (Dec 2, 2026): loaded by background.js with
// importScripts, so it shares that worker's names. The debugger announces a JavaScript dialog (alert, confirm, prompt,
// or the "Leave site?" of a page being left) while this worker is attached to the tab; the state is kept here so a chat
// is told at once, and answers it with the command dialog. A dialog that opened while nothing was attached is never
// announced (and blocks the page's scripts): the 3 s watchdog in frames.js says "not answering", and the dialog command
// cannot answer it either (see UNHEARD below): only the person can, in the browser window.
const dialogs = new Map(); // tab id -> { type, message, defaultPrompt } of the dialog open now
const dialogWaiters = new Map(); // tab id -> functions to call when a dialog opens there
const openDialog = (tabId) => dialogs.get(tabId) || null;
function forgetDialog(tabId) { dialogs.delete(tabId); }
const clipText = (s, n) => { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
// "a confirm", "an alert"
const article = (type) => (/^[aeiou]/i.test(type) ? 'an' : 'a');
const dialogWords = (d) => ({ type: d.type, message: clipText(d.message, 300) });

chrome.debugger.onEvent.addListener((src, method, params) => {
  if (src.tabId === undefined) return;
  if (method === 'Page.javascriptDialogOpening') {
    const type = String(params.type || 'dialog');
    const d = { type, message: String(params.message || '') || (type === 'beforeunload' ? 'Leave site?' : ''), // the browser's own question has no words of the page's
      defaultPrompt: String(params.defaultPrompt || '') };
    dialogs.set(src.tabId, d);
    for (const fn of [...(dialogWaiters.get(src.tabId) || [])]) fn(d);
  } else if (method === 'Page.javascriptDialogClosed') dialogs.delete(src.tabId);
});
chrome.debugger.onDetach.addListener((src) => { if (src.tabId !== undefined) dialogs.delete(src.tabId); });
chrome.tabs.onRemoved.addListener((tabId) => { dialogs.delete(tabId); dialogWaiters.delete(tabId); });

// A page command on a tab with a dialog open fails at once, saying what the dialog says.
function failIfDialog(tabId) {
  const d = openDialog(tabId);
  if (d) throw new Error(`${article(d.type) === 'an' ? 'An' : 'A'} ${d.type} is open on the page: "${clipText(d.message, 300)}". Answer it with browser_dialog (accept true or false).`);
}
// A promise that settles when a dialog opens on the tab (at once if one is open), and a way to stop listening.
function dialogOpens(tabId) {
  let fn; let stop = () => {};
  const promise = new Promise((resolve) => {
    const d = openDialog(tabId);
    if (d) { resolve(d); return; }
    fn = resolve;
    if (!dialogWaiters.has(tabId)) dialogWaiters.set(tabId, new Set());
    dialogWaiters.get(tabId).add(fn);
    stop = () => { const s = dialogWaiters.get(tabId); if (s) s.delete(fn); };
  });
  return { promise, stop };
}
// Real input that a dialog can hold up (a click that opens a confirm does not return until it is answered): resolves
// when the work is done or a dialog opened, whichever is first. The caller asks openDialog(tabId) which it was.
async function orDialog(tabId, work) {
  const p = Promise.resolve(work); p.catch(() => {}); // a late failure after the dialog won is not reported
  const w = dialogOpens(tabId);
  try { return await Promise.race([p, w.promise]); } finally { w.stop(); }
}
// Checked on Chromium (Dec 2, 2026): a debugger that attaches after a dialog opened is never told of it, and
// Page.handleJavaScriptDialog then says "No dialog is showing"; so such a dialog can be reported but not answered from here.
const UNHEARD = 'The page is showing a dialog that opened while Tasmeer Multi was not watching it, and the browser gives no way to answer such a dialog from here; ask the user to answer it in the browser window, then try again.';
// The command dialog: answers the dialog open on the tab (accept true or false; text for a prompt).
async function dialog(tabId, { accept, text }) {
  const before = (await guard(tabId)).url;
  // attached without Page.enable first: a dialog open before this attach holds that call up
  const fresh = await attach(tabId, { enable: false });
  const known = openDialog(tabId);
  let answered = true;
  try { await cdp(tabId, 'Page.handleJavaScriptDialog', { accept: !!accept, ...(text !== undefined && text !== null ? { promptText: String(text) } : {}) }); }
  catch (e) {
    if (!/no dialog/i.test(String((e && e.message) || e))) throw e;
    answered = false;
  }
  dialogs.delete(tabId);
  if (!answered) {
    // CDP knows only the dialogs it saw open. A page that does not answer is held by one this browser never announced here.
    try { await inPage(tabId, 'viewport'); } catch (e) { if (e && e.message === NOT_ANSWERING) { await detach(tabId); throw new Error(UNHEARD); } throw e; }
  }
  if (fresh) await cdp(tabId, 'Page.enable').catch(() => {}); // from now on dialogs are announced (the page answers, so this returns)
  if (!answered) { touch(tabId); return { tab: await tabInfo(tabId), answered: false }; }
  const after = await settleAfter(tabId, before);
  touch(tabId);
  return { tab: await tabInfo(tabId), answered: true, ...(known ? dialogWords(known) : {}), ...afterNote(after) };
}
