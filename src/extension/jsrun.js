// browser_js for Tasmeer Multi's extension (Dec 2, 2026), loaded by background.js with importScripts (so it shares that
// worker's names: attach, cdp, guard, tabInfo, inFrames, cleanText ...). The app has already shown the user the code and
// got a yes for this one run. The code runs in the page's own context, top frame only, through the debugger's
// Runtime.evaluate; what comes back is JSON text, cleaned of secrets (the page's own password, one-time code and card
// box values from every frame, read here and never sent anywhere) and then cut at 10,000 characters.
const JS_MS = 10000; // the code is stopped after this long
const JS_OUT = 10000; // characters of answer
const JS_ERR = 2000;
const jsSecrets = async (tabId, into) => {
  try {
    for (const f of await inFrames(tabId, 'sensitiveValues')) for (const v of Array.isArray(f.result) ? f.result : []) if (typeof v === 'string' && v) into.add(v);
    return true;
  } catch { return false; }
};
const jsText = (r) => {
  if (r.unserializableValue) return String(r.unserializableValue);
  if (r.value === undefined) return r.type === 'undefined' || r.subtype === 'null' || !r.type ? 'undefined' : String(r.description || r.type);
  try { return JSON.stringify(r.value); } catch { return String(r.value); }
};

async function jsCmd(tabId, { code } = {}) {
  if (!String(code || '').trim()) throw new Error('Say what JavaScript to run ("code").');
  await guard(tabId);
  await attach(tabId);
  const secrets = new Set();
  const before = await jsSecrets(tabId, secrets); // boxes as they are before the code runs (it may clear or move them)
  const t0 = Date.now(); let timedOut = false; let timer;
  const keep = setInterval(() => { if (!halted.has(tabId)) touch(tabId); }, 1000); // the idle let-go must not detach the debugger under a long run
  const run = cdp(tabId, 'Runtime.evaluate', { expression: String(code), awaitPromise: true, returnByValue: true, userGesture: true, replMode: true, timeout: JS_MS });
  run.catch(() => {}); // (a late answer after the stop is dropped)
  const stop = new Promise((resolve) => { timer = setTimeout(() => { timedOut = true; resolve(null); }, JS_MS + 1500); }); // a promise that never settles is not covered by Chrome's own timeout
  let res;
  try { res = await Promise.race([run, stop]); }
  catch (e) {
    if (/terminated|timed? ?out/i.test(String(e && e.message)) || Date.now() - t0 >= JS_MS - 500) timedOut = true; // Chrome answers a stopped run with an error of its own (Internal error, or Execution was terminated)
    else throw e;
  } finally { clearTimeout(timer); clearInterval(keep); }
  if (timedOut || (res && res.exceptionDetails && /execution was terminated/i.test(JSON.stringify(res.exceptionDetails)))) {
    try { await cdp(tabId, 'Runtime.terminateExecution'); } catch { /* nothing running */ }
    return { tab: await tabInfo(tabId), timedOut: true };
  }
  const after = await jsSecrets(tabId, secrets); // and as they are after it
  if (!before && !after) throw new Error("The code ran, but its answer cannot be shown safely right now: the page's password and code boxes could not be read to hide their values. Try again in a moment.");
  const list = [...secrets];
  const info = await tabInfo(tabId);
  if (res && res.exceptionDetails) {
    const d = res.exceptionDetails;
    const said = (d.exception && (d.exception.description || (d.exception.value !== undefined ? String(d.exception.value) : ''))) || d.text || 'error';
    return { tab: info, error: cleanText(said.split('\n')[0], list).slice(0, JS_ERR) };
  }
  const text = cleanText(jsText((res && res.result) || {}), list); // cleaned whole, then cut, so a secret never straddles the cut
  return { tab: info, value: text.length > JS_OUT ? text.slice(0, JS_OUT - 1) + '…' : text };
}
