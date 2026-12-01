// Frames for Tasmeer Multi's extension (Dec 2, 2026): loaded by background.js with importScripts, so it shares that
// worker's names (VERSION, tabInfo, protectedSentence, scales). Chromium runs a frame from another site in a process
// of its own, which the top page cannot see into; every frame has its own page.js, and this file talks to each one.
// - inPage / callIn: one call into one frame (or one document) of a tab; the script goes in only when it is missing.
// - inFrames: the same call in every frame of the tab at once.
// - The number table: a read gives each thing a number that is unique across the tab's frames; the table remembers
//   which frame (and which document in it) the number belongs to, so a click by number reaches the right frame. It
//   lives in this worker only: if the worker restarts it is empty, and an old number is refused ("read it again"),
//   never mapped to another element.
// - readTab / findTab / numberFor / locateTarget: reading, finding and pointing, with frames included. A point found
//   inside a frame is turned into top-window pixels with the offset the frames post to each other (page.js).
const CHANGED = 'The page changed since it was read; read it again (browser_read) for new numbers.';
const missingNumber = (n) => `There is no element ${n} on this page; read it again (browser_read).`;
const NO_PICK = 'not clickable by number; use a screenshot point';
const NO_SCALE = 'Take a screenshot of this tab first (browser_screenshot): a point (x, y) is measured on the last picture, and this browser does not have one for this tab.';
// The picture scale of a tab (picture pixels per CSS pixel), from its last whole-screen screenshot. Kept in memory and in
// chrome.storage.session, so a worker that restarted still knows it; null when there never was one (never guessed as 1).
const scaleKey = (tabId) => `tmScale${tabId}`;
async function scaleOf(tabId) {
  const known = scales.get(tabId);
  if (known) return known;
  try {
    const s = await chrome.storage.session.get(scaleKey(tabId));
    const v = Number(s[scaleKey(tabId)]);
    if (v > 0) { scales.set(tabId, v); return v; }
  } catch { /* no session storage: only what this worker saw */ }
  return null;
}
const saveScale = (tabId, k) => { scales.set(tabId, k); chrome.storage.session.set({ [scaleKey(tabId)]: k }).catch(() => {}); };
const forgetScale = (tabId) => { scales.delete(tabId); chrome.storage.session.remove(scaleKey(tabId)).catch(() => {}); };
// Only a document or frame that is no longer there means "changed"; a page method that threw, or anything else, is
// reported as it is.
const vanished = (e) => /No (document|frame) with id|was removed|tab .*(closed|No tab)|No tab with id/i.test(String((e && e.message) || e));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// A page that does not answer a call in 3 s is showing a dialog it opened while nothing was attached (a dialog blocks the
// page's scripts and is not announced to a debugger that comes later) or is busy: said so, never waited for.
const NOT_ANSWERING = 'The page is not answering: it may be showing a dialog that Tasmeer Multi did not see open (the user can answer it in the browser window) or be busy.';
function watchdog(work) {
  let timer;
  const stuck = new Promise((_resolve, reject) => { timer = setTimeout(() => reject(new Error(NOT_ANSWERING)), 3000); });
  return Promise.race([work, stuck]).finally(() => clearTimeout(timer));
}
const MAX_FRAMES = 10; const MAX_FRAME_TEXT = 3000; const MAX_ELEMENTS = 300; const MAX_FIND_ELEMENTS = 20; const MAX_FIND_LINES = 10; const MAX_CANDIDATES = 8;
if (!globalThis.__tmNumbers) globalThis.__tmNumbers = new Map(); // tab id -> { topDoc, byKey, byGlobal }
// The next free number, one counter for every tab, kept in chrome.storage.session too: a restarted worker has an empty
// table, and must never give out a number it gave out before (an old number would then name another element).
if (!globalThis.__tmCounter) globalThis.__tmCounter = { next: 1 };
async function restoreNumbers() { // at worker start (runCommand waits for it), and in tests as the restart path
  try {
    const s = await chrome.storage.session.get('tmNext');
    if (Number(s.tmNext) > globalThis.__tmCounter.next) globalThis.__tmCounter.next = Number(s.tmNext);
  } catch { /* no session storage: numbers still never repeat while this worker lives */ }
}
const saveNumbers = () => chrome.storage.session.set({ tmNext: globalThis.__tmCounter.next }).catch(() => {});
const numbersReady = restoreNumbers();
const nonce = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');

// ---------- calls into pages ----------
// One call into a frame (or a document) when its script is already there; the file goes in only when it is missing or
// older than this extension (the version stamp), so a command is one executeScript, not two. Answers { r, documentId }.
// Every call into a page goes through here (callIn, inPage, inElement, offsetOf, locateGlobal), so work the person stopped
// (haltCheck, background.js) can do nothing more in the page: no scrolling into view, no typing, no pointer. The pointer's
// own clean-up (off, unhide, inputBusy) still gets through. inFrames (below) only reads and answers per frame, so it stays as is.
async function callFull(tabId, where, file, global, method, args) {
  if (!(file === 'cursor.js' && (method === 'off' || method === 'unhide' || method === 'inputBusy'))) haltCheck(tabId);
  const target = where.documentId ? { tabId, documentIds: [where.documentId] } : where.frameId ? { tabId, frameIds: [where.frameId] } : { tabId };
  const run = () => chrome.scripting.executeScript({ target, func: async (g, m, a, v) => {
    const o = globalThis[g];
    if (!o || o.v !== v) return { missing: true };
    try { return { r: await o[m](...a) }; } catch (e) { return { __tmError: String((e && e.message) || e) }; }
  }, args: [global, method, args, VERSION] });
  let [res] = await watchdog(run());
  if (res && res.result && res.result.missing) {
    await watchdog(chrome.scripting.executeScript({ target, files: [file] }));
    [res] = await watchdog(run());
  }
  if (!res || !res.result) throw new Error(CHANGED); // the document went away mid-call (a navigation): never hand callers an undefined to trip on
  if (res.result.missing) throw new Error(`The page script ${file} did not start in this page.`);
  if (res.result.__tmError) throw new Error(`The page could not do "${method}": ${res.result.__tmError}`);
  return { r: res.result.r, documentId: res.documentId };
}
async function callIn(tabId, frameId, file, global, method, args) { return (await callFull(tabId, { frameId }, file, global, method, args)).r; }
async function protect(tabId, e) {
  if (/cannot access|cannot be scripted|extensions gallery|chrome:\/\/|edge:\/\//i.test(String(e && e.message))) throw new Error(protectedSentence((await tabInfo(tabId)).url));
  throw e;
}
async function inPage(tabId, method, args = [], frameId = 0) {
  haltCheck(tabId); // work the person stopped does nothing more in the page
  try { return await callIn(tabId, frameId, 'page.js', '__tmPage', method, args); }
  catch (e) { return protect(tabId, e); }
}
// The same call in every frame of the tab: [{ frameId, documentId, result }] (a frame that cannot be scripted is left out).
async function inFrames(tabId, method, args = []) {
  const ask = () => chrome.scripting.executeScript({ target: { tabId, allFrames: true }, func: async (m, a, v) => {
    const o = globalThis.__tmPage;
    if (!o || o.v !== v) return { missing: true };
    try { return { r: await o[m](...a) }; } catch (e) { return { __tmError: String((e && e.message) || e) }; }
  }, args: [method, args, VERSION] });
  let res;
  try {
    res = await watchdog(ask());
    if (res.some((r) => r && r.result && r.result.missing)) { await watchdog(chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['page.js'] })); res = await watchdog(ask()); }
  } catch (e) { return protect(tabId, e); }
  const bad = res.find((r) => r && r.result && r.result.__tmError);
  if (bad) throw new Error(`The page could not do "${method}" (frame ${bad.frameId}): ${bad.result.__tmError}`);
  return res.filter((r) => r && r.result && !r.result.missing).map((r) => ({ frameId: r.frameId, documentId: r.documentId, result: r.result.r })).sort((a, b) => a.frameId - b.frameId); // the order the frames were made in
}

// ---------- the number table ----------
function tableFor(tabId, topDocumentId) { // a new top document starts a new table (its numbers do not carry over)
  let t = globalThis.__tmNumbers.get(tabId);
  if (!t || (topDocumentId && t.topDoc !== topDocumentId)) {
    t = { topDoc: topDocumentId || null, byKey: new Map(), byGlobal: new Map() };
    globalThis.__tmNumbers.set(tabId, t);
  }
  return t;
}
function globalFor(t, frameId, documentId, local) {
  const key = `${documentId}:${local}`;
  let n = t.byKey.get(key);
  if (!n) { n = globalThis.__tmCounter.next; globalThis.__tmCounter.next += 1; t.byKey.set(key, n); t.byGlobal.set(n, { frameId, documentId, local }); }
  return n;
}
function entryFor(tabId, n) {
  const t = globalThis.__tmNumbers.get(tabId);
  if (!t || !t.byGlobal.size) throw new Error(CHANGED); // nothing was read since the worker (or the page) started
  const e = t.byGlobal.get(Number(n));
  if (!e) throw new Error(missingNumber(n));
  return e;
}
// A call into the document a number was read in; that document gone (navigated away, closed) is "changed".
async function inElement(tabId, n, method, extra = []) {
  const e = entryFor(tabId, n);
  let out;
  try { out = await callFull(tabId, { documentId: e.documentId }, 'page.js', '__tmPage', method, [e.local, ...extra]); }
  catch (err) { if (vanished(err)) throw new Error(CHANGED); return protect(tabId, err); }
  return { entry: e, r: out.r };
}

// ---------- where a frame is in the top window ----------
// The top page posts each child frame its content box (in top-window pixels), the children pass it on to theirs; the
// frame asks for what it received. Cross-process frames get the messages like any other.
async function offsetOf(tabId, documentId) {
  const nn = nonce();
  await inPage(tabId, 'measureFrames', [nn, 0, 0]);
  for (let i = 0; i < 40; i += 1) {
    let o = null;
    try { o = (await callFull(tabId, { documentId }, 'page.js', '__tmPage', 'offsetFor', [nn])).r; } catch (err) { if (vanished(err)) throw new Error(CHANGED); return protect(tabId, err); }
    if (o) return { ...o, nonce: nn };
    await sleep(30);
  }
  throw new Error('That frame could not be located on the page (is it hidden?); read the page again.');
}
// The frame (deepest) that holds a point of the top window, with its offset; null when no frame does.
async function frameAtPoint(tabId, x, y) {
  await inFrames(tabId, 'frameHello'); // every frame needs its page script before it can hear where it sits
  const nn = nonce();
  await inPage(tabId, 'measureFrames', [nn, 0, 0]);
  let got = []; let last = -1;
  for (let i = 0; i < 12; i += 1) {
    await sleep(30);
    got = (await inFrames(tabId, 'offsetFor', [nn])).filter((f) => f.frameId !== 0 && f.result);
    if (got.length && got.length === last) break;
    last = got.length;
  }
  let best = null;
  for (const f of got) {
    const o = f.result;
    if (x >= o.x && y >= o.y && x < o.x + o.w && y < o.y + o.h && (!best || o.w * o.h < best.result.w * best.result.h)) best = f;
  }
  return best ? { frameId: best.frameId, documentId: best.documentId, x: best.result.x, y: best.result.y } : null;
}

// Which of these frames answer the offset message (a frame drawn hidden, or one the page script cannot reach, never
// does): their things cannot be pointed at by number, because there is no way to say where they are.
async function answering(tabId, want) {
  if (!want.length) return new Set();
  const nn = nonce();
  await inPage(tabId, 'measureFrames', [nn, 0, 0]);
  let got = new Set();
  for (let i = 0; i < 8; i += 1) {
    await sleep(30);
    got = new Set((await inFrames(tabId, 'offsetFor', [nn])).filter((f) => f.result).map((f) => f.frameId));
    if (want.every((id) => got.has(id))) break;
  }
  return got;
}

// ---------- reading ----------
const siteOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, '') || '(inline)'; } catch { return '(inline)'; } };
async function readTab(tabId) {
  const all = await inFrames(tabId, 'read', [{}]);
  const top = all.find((f) => f.frameId === 0);
  if (!top) throw new Error('This page could not be read; try again.');
  const t = tableFor(tabId, top.documentId);
  const elements = top.result.elements.map((e) => ({ ...e, n: globalFor(t, 0, top.documentId, e.n) }));
  let more = top.result.more || 0; const frames = [];
  const reach = await answering(tabId, all.filter((f) => f.frameId !== 0 && f.result.elements.length).map((f) => f.frameId));
  for (const f of all) {
    if (f.frameId === 0) continue;
    const r = f.result; const site = siteOf(r.url);
    if (!r.elements.length && !String(r.text || '').trim()) continue;
    if (frames.length >= MAX_FRAMES) { more += r.elements.length + (r.more || 0); continue; }
    let listed = 0;
    for (const e of r.elements) {
      if (elements.length >= MAX_ELEMENTS) { more += 1; continue; }
      if (reach.has(f.frameId)) { elements.push({ ...e, n: globalFor(t, f.frameId, f.documentId, e.n), frame: site }); listed += 1; }
      else elements.push({ ...e, n: null, frame: site, noNumber: true }); // no number for what cannot be located
    }
    more += r.more || 0;
    frames.push({ site, text: String(r.text || '').slice(0, MAX_FRAME_TEXT), clickable: listed });
  }
  await saveNumbers();
  return { tab: await tabInfo(tabId), text: top.result.text, cut: top.result.cut, elements, components: top.result.components || [], frames, more };
}
async function findTab(tabId, text, kind) {
  const all = await inFrames(tabId, 'find', [String(text || ''), kind || null]);
  const top = all.find((f) => f.frameId === 0);
  if (!top) throw new Error('This page could not be searched; try again.');
  const t = tableFor(tabId, top.documentId);
  const elements = []; const lines = [];
  const sites = new Map((all.length > 1 ? await inFrames(tabId, 'frameHello') : []).map((h) => [h.frameId, h.result.site || '(inline)']));
  const ordered = [top, ...all.filter((f) => f.frameId !== 0)];
  const reach = await answering(tabId, ordered.filter((f) => f.frameId !== 0 && f.result.elements.length).map((f) => f.frameId));
  for (const f of ordered) {
    const site = f.frameId === 0 ? null : (sites.get(f.frameId) || '(inline)');
    for (const e of f.result.elements) {
      if (elements.length >= MAX_FIND_ELEMENTS) break;
      if (f.frameId === 0 || reach.has(f.frameId)) elements.push({ ...e, n: globalFor(t, f.frameId, f.documentId, e.n), ...(site ? { frame: site } : {}) });
      else elements.push({ ...e, n: null, frame: site, noNumber: true });
    }
    for (const l of f.result.lines) if (lines.length < MAX_FIND_LINES) lines.push(site ? `(in the ${site} frame) ${l}` : l);
  }
  await saveNumbers();
  return { tab: await tabInfo(tabId), elements, lines };
}

// ---------- pointing ----------
// The number of the thing a chat means by name: the exact name in any frame, else the one that contains it (case and
// spaces ignored); several is an error listing up to 8 with their numbers.
async function numberByName(tabId, name) {
  const all = await inFrames(tabId, 'matches', [String(name)]);
  const top = all.find((f) => f.frameId === 0);
  if (!top) throw new Error('That element could not be found; read the page again.');
  const t = tableFor(tabId, top.documentId);
  const hit = all.filter((f) => f.result.total > 0);
  const reach = await answering(tabId, hit.filter((f) => f.frameId !== 0).map((f) => f.frameId));
  const label0 = String(name).replace(/\s+/g, ' ').trim();
  const usable = hit.filter((f) => f.frameId === 0 || reach.has(f.frameId));
  if (hit.length && !usable.length) throw new Error(`"${label0}" is inside a frame that is ${NO_PICK} (browser_screenshot).`);
  const anyExact = usable.some((f) => f.result.exact);
  const pool = usable.filter((f) => f.result.exact === anyExact);
  const total = pool.reduce((s, f) => s + f.result.total, 0);
  const label = String(name).replace(/\s+/g, ' ').trim();
  if (!total) throw new Error(`Nothing called "${label}" on this page; find it with browser_find or read the page (browser_read).`);
  const items = [];
  for (const f of pool) for (const it of f.result.items) items.push({ n: globalFor(t, f.frameId, f.documentId, it.n), kind: it.kind, name: it.name });
  await saveNumbers();
  if (total === 1) return items[0].n;
  const list = items.slice(0, MAX_CANDIDATES).map((it) => `[${it.n}] ${it.kind} "${it.name}"`).join(', ');
  throw new Error(`Several things match "${label}": ${list}. Say which with "element".`);
}
async function numberFor(tabId, { n, name }) {
  if (n !== undefined && n !== null) return n;
  if (name === undefined || name === null || !String(name).trim()) return null;
  return numberByName(tabId, name);
}
// A numbered element's centre in top-window pixels. An element inside a frame: found in the frame, plus where the
// frame sits; a frame that is out of the top window's view is scrolled to first (in its parent) and measured again.
async function locateGlobal(tabId, n, gently) {
  const { entry, r: l } = await inElement(tabId, n, 'locate', gently ? [true] : []);
  if (!l || !l.ok) { const m = String((l && l.error) || ''); throw new Error(!m || m.startsWith('There is no element') ? CHANGED : m); }
  if (entry.frameId === 0) return { x: l.x, y: l.y, desc: l.desc, frameId: 0 };
  let off = await offsetOf(tabId, entry.documentId);
  const outside = async (o) => { const vp = await inPage(tabId, 'viewport'); const x = l.x + o.x; const y = l.y + o.y; return x < 0 || y < 0 || x >= vp.w || y >= vp.h; };
  if (await outside(off)) { // scroll each frame on the way into view of its parent, then measure again
    const hello = await inFrames(tabId, 'frameHello');
    let cur = off;
    for (let depth = 0; depth < 5 && cur; depth += 1) {
      const parent = hello.find((h) => h.result.token === cur.parentToken);
      if (!parent) break;
      await inPage(tabId, 'scrollFrameIntoView', [cur.idx], parent.frameId);
      if (parent.frameId === 0) break;
      cur = (await callFull(tabId, { documentId: parent.documentId }, 'page.js', '__tmPage', 'offsetFor', [off.nonce]).catch((err) => { if (vanished(err)) throw new Error(CHANGED); throw err; })).r;
    }
    off = await offsetOf(tabId, entry.documentId);
  }
  return { x: Math.round(l.x + off.x), y: Math.round(l.y + off.y), desc: l.desc, frameId: entry.frameId };
}
// The spot a chat means, in CSS pixels of the top window: an element by number, an element by name, or a point from
// the last screenshot. gently: move the page only when the element is out of view (scroll targets). The answer
// carries the element's number (n) when there is one, so the pointer can follow it if it moves.
async function locateTarget(tabId, { n, name, x, y }, { gently = false } = {}) {
  const num = await numberFor(tabId, { n, name });
  if (num !== null) {
    const l = await locateGlobal(tabId, num, gently);
    return { x: l.x, y: l.y, desc: l.desc, frameId: l.frameId, n: num };
  }
  if (x === undefined || x === null || y === undefined || y === null) return null; // no target: the caller decides
  const s = await scaleOf(tabId);
  if (!s) throw new Error(NO_SCALE);
  return { x: Number(x) / s, y: Number(y) / s, desc: `the point ${x}, ${y}`, frameId: 0 };
}
// A numbered element's box in top-window pixels, scrolled into view in its own frame first (for a zoomed screenshot).
async function boxOf(tabId, n) {
  const { entry, r } = await inElement(tabId, n, 'box');
  if (!r || !r.ok) throw new Error((r && r.error && !String(r.error).startsWith('There is no element') && r.error) || CHANGED);
  if (entry.frameId === 0) return r;
  const off = await offsetOf(tabId, entry.documentId);
  return { ...r, x: r.x + off.x, y: r.y + off.y };
}
