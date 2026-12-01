// Console messages and network requests for Tasmeer Multi's extension (Dec 2, 2026), loaded by background.js with
// importScripts (so it shares that worker's names: attach, cdp, guard, tabInfo, inFrames ...). Capture starts at a tab's
// first ask (the debugger's Runtime, Log and Network events), keeps the last 300 of each in this worker, and lets go
// when the debugger does (idle 120 s while capturing). Never headers or bodies; every text goes through clean.js, with
// the page's own secret-box values, before it leaves here.
const CAPTURE_IDLE_MS = 120000; // how long the debugger stays on an idle tab while capturing (else pairing.idleMs, 30 s)
const LOG_RING = 300; const LOG_RAW = 2000; const LOG_TEXT = 300; const LOG_URL = 200;
const LOG_LEVELS = { verbose: 'debug', debug: 'debug', info: 'info', log: 'log', warning: 'warn', warn: 'warn', error: 'error', assert: 'error' };
const captures = new Map(); // tab id -> { console: { since, entries }, network: { since, entries, byId } }
const capturing = (tabId) => captures.has(tabId);
const forgetCapture = (tabId) => { captures.delete(tabId); };
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

// Text as kept: cleaned first (shapes, and every secret value seen so far in this capture), then cut, so a secret never
// straddles the cut.
const logKeep = (st, text) => cleanText(text, [...st.secrets]).slice(0, LOG_RAW);
function logPush(list, entry) { list.push(entry); if (list.length > LOG_RING) return list.shift(); return null; }
function logArg(a) {
  if (!a) return '';
  if (a.value !== undefined) return typeof a.value === 'string' ? a.value : JSON.stringify(a.value);
  if (a.unserializableValue) return a.unserializableValue;
  if (a.preview && Array.isArray(a.preview.properties)) return `${a.preview.subtype === 'array' ? '[' : '{'}${a.preview.properties.map((p) => (a.preview.subtype === 'array' ? '' : p.name + ': ') + (p.value === undefined ? p.type : p.value)).join(', ')}${a.preview.overflow ? ', ...' : ''}${a.preview.subtype === 'array' ? ']' : '}'}`;
  return a.description || a.type || '';
}
const logPlace = (url, line) => (url ? `${url}${Number.isInteger(line) ? ':' + (line + 1) : ''}` : '');

function onCaptureEvent(src, method, p) {
  const st = src && src.tabId !== undefined ? captures.get(src.tabId) : null;
  if (!st || !p) return;
  const c = st.console;
  if (c && c.live) {
    if (method === 'Runtime.consoleAPICalled') {
      const top = p.stackTrace && p.stackTrace.callFrames && p.stackTrace.callFrames[0];
      logPush(c.entries, { t: Date.now(), level: LOG_LEVELS[p.type] || 'log', text: logKeep(st, (p.args || []).map(logArg).join(' ')), source: top ? cleanUrl(logPlace(top.url, top.lineNumber)) : 'console' });
    } else if (method === 'Runtime.exceptionThrown') {
      const d = p.exceptionDetails || {};
      const said = (d.exception && (d.exception.description || d.exception.value)) || d.text || 'error';
      logPush(c.entries, { t: Date.now(), level: 'error', text: logKeep(st, 'Uncaught ' + said), source: cleanUrl(logPlace(d.url, d.lineNumber)) || 'exception' });
    } else if (method === 'Log.entryAdded' && p.entry) {
      const e = p.entry;
      logPush(c.entries, { t: Date.now(), level: LOG_LEVELS[e.level] || 'info', text: logKeep(st, String(e.text || '')), source: cleanUrl(logPlace(e.url, e.lineNumber)) || e.source || 'browser' });
    }
  }
  const n = st.network;
  if (n && n.live) {
    if (method === 'Network.requestWillBeSent') {
      const old = n.byId.get(p.requestId);
      if (old && p.redirectResponse) { old.status = p.redirectResponse.status; old.ms = Math.round((p.timestamp - old.ts) * 1000); old.failed = old.status >= 400; }
      const e = { t: Date.now(), ts: p.timestamp, method: String((p.request && p.request.method) || 'GET'), url: logKeep(st, String((p.request && p.request.url) || '')), type: String(p.type || '').toLowerCase() || 'other', id: p.requestId, status: undefined, size: undefined, ms: undefined, failed: false, reason: '' };
      const gone = logPush(n.entries, e);
      if (gone && n.byId.get(gone.id) === gone) n.byId.delete(gone.id);
      n.byId.set(p.requestId, e);
    } else {
      const e = n.byId.get(p.requestId);
      if (!e) return;
      if (method === 'Network.responseReceived' && p.response) { e.status = p.response.status; if (p.type) e.type = String(p.type).toLowerCase(); e.failed = e.status >= 400; }
      else if (method === 'Network.loadingFinished') { e.size = p.encodedDataLength; e.ms = Math.round((p.timestamp - e.ts) * 1000); n.byId.delete(p.requestId); }
      else if (method === 'Network.loadingFailed') { e.failed = true; e.reason = p.blockedReason ? 'blocked (' + p.blockedReason + ')' : p.canceled ? 'canceled' : String(p.errorText || 'failed').replace(/^net::/, ''); e.ms = Math.round((p.timestamp - e.ts) * 1000); n.byId.delete(p.requestId); }
    }
  }
}
chrome.debugger.onEvent.addListener(onCaptureEvent);

// The values of the page's password, one-time code and card boxes, from every frame (for the cleaner only). They are
// remembered in the capture (this worker only, dropped with it), so a value the page logged and then cleared from its
// box stays hidden. When the boxes cannot be read, nothing is shown: { ok: false, why }.
const LOG_SECRETS_MAX = 200;
async function secretValues(tabId, st) {
  try {
    for (const f of await inFrames(tabId, 'sensitiveValues')) for (const v of Array.isArray(f.result) ? f.result : []) if (typeof v === 'string' && v && st.secrets.size < LOG_SECRETS_MAX) st.secrets.add(v);
    return { ok: true };
  } catch (e) { return { ok: false, why: String((e && e.message) || e) }; }
}

// kind: 'console' | 'network'. The first ask for a tab starts the capture (and answers with nothing yet).
async function askLogs(tabId, kind, { match, clear, only }) {
  await guard(tabId);
  await attach(tabId);
  let st = captures.get(tabId);
  if (!st) { st = { secrets: new Set() }; captures.set(tabId, st); }
  let fresh = false;
  if (!st[kind]) {
    fresh = true;
    st[kind] = kind === 'console' ? { since: Date.now(), entries: [], live: false } : { since: Date.now(), entries: [], byId: new Map(), live: false };
    try {
      if (kind === 'console') { await cdp(tabId, 'Runtime.enable'); await cdp(tabId, 'Log.enable'); }
      else await cdp(tabId, 'Network.enable');
    } catch (e) { delete st[kind]; if (!st.console && !st.network) captures.delete(tabId); throw e; } // nothing left to capture: the debugger is not held for it
    st[kind].live = true; // what the browser replays while enabling (older messages) is not kept: capture is from now
  }
  touch(tabId); // the longer let-go now applies
  const seen = await secretValues(tabId, st);
  if (!seen.ok && !fresh) throw new Error(`The ${kind} text cannot be shown safely right now: the page's password and code boxes could not be read to hide their values (${seen.why}). Try again in a moment.`);
  const secrets = [...st.secrets];
  const want = String(match || '').toLowerCase();
  const out = [];
  for (const e of st[kind].entries) {
    const row = kind === 'console'
      ? { t: e.t, level: e.level, text: cut(cleanText(e.text, secrets), LOG_TEXT), source: cut(cleanUrl(e.source), LOG_URL) }
      : { t: e.t, method: e.method, url: cut(cleanText(cleanUrl(e.url), secrets), LOG_URL), status: e.status, type: e.type, size: e.size, ms: e.ms, failed: !!e.failed, ...(e.failed && e.status === undefined ? { reason: cut(cleanText(e.reason, secrets), LOG_TEXT) } : {}) };
    if (only && !only(row)) continue;
    if (want && !(kind === 'console' ? row.text + ' ' + row.source : row.url).toLowerCase().includes(want)) continue;
    out.push(row);
  }
  if (clear) { st[kind].entries = []; }
  return { tab: await tabInfo(tabId), since: st[kind].since, fresh, entries: fresh ? [] : out };
}
const consoleCmd = (tabId, { errorsOnly, match, clear } = {}) => askLogs(tabId, 'console', { match, clear, only: errorsOnly ? (r) => r.level === 'error' : null });
const networkCmd = (tabId, { failedOnly, match, clear } = {}) => askLogs(tabId, 'network', { match, clear, only: failedOnly ? (r) => r.failed : null });
