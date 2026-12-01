// What a chat's browser tool call does in the app (Nov 30, 2026): pick the browser it means, pick the tab,
// send the command through the hub, and answer in words the chat can act on. Errors are sentences meant for
// the chat to read (and, through it, the user): which browser, what is wrong, what the user can do about it.
const fs = require('fs');
const path = require('path');
const { formatRead, formatFind, formatLogs, clip, where } = require('./answers.js');
const { cleanText } = require('../extension/clean.js');
const { checkUploadFiles } = require('./uploads.js');
const { runBatch } = require('./batch.js');
const { siteOf, mayUse, rememberForChat } = require('./sites.js');

const COMMAND = { browser_list: 'list', browser_open: 'open', browser_read: 'read', browser_screenshot: 'shot', browser_click: 'click', browser_type: 'type', browser_keys: 'keys', browser_scroll: 'scroll', browser_close: 'close', browser_wait: 'wait', browser_find: 'find', browser_hover: 'hover', browser_drag: 'drag', browser_select: 'select', browser_upload: 'upload', browser_nav: 'nav', browser_dialog: 'dialog', browser_console: 'console', browser_network: 'network', browser_js: 'js' };
const ACTING = new Set(['click', 'hover', 'drag', 'type', 'keys', 'scroll', 'select', 'upload']); // these move the pointer, tagged with who is acting
const FRESH = new Set(['click', 'hover', 'drag', 'type', 'keys', 'select', 'nav']); // the commands that take read: true
const secs = (ms) => String(Math.round((Number(ms) || 0) / 100) / 10);
const NONE = 'No browser is plugged into Tasmeer Multi yet. The user can plug one in from the Browsers panel.';
const STATE_WORDS = { closed: 'closed', paused: 'disconnected in the browser', new: 'not plugged in' };

const usable = (r) => r.state === 'connected' && r.allowed;
const profileOf = (r) => r.profile || ((/'(.*)'$/.exec(r.label) || [])[1]) || '';
const browserOf = (r) => r.browser || String(r.label).split(' ')[0];
const norm = (s) => String(s || '').trim().replace(/^['"]|['"]$/g, '').trim().toLowerCase();
// One end of a drag as the extension takes it: { n, name, x, y } (the chat's "element" is the number)
const pointOf = (t) => (t && typeof t === 'object' ? Object.fromEntries(Object.entries({ n: t.element, name: t.name, x: t.x, y: t.y }).filter(([, v]) => v !== undefined && v !== null)) : {});
const hasTarget = (t) => !!t && (t.n !== undefined || !!String(t.name || '').trim() || (t.x !== undefined && t.y !== undefined));
const listOf = (rows) => rows.map((r) => r.label).join(', ');

// Why this browser cannot be used right now (null when it can).
function whyNot(r) {
  if (r.state === 'new') return `${r.label} is not plugged in yet; the user can connect it from the Browsers panel.`;
  if (!r.allowed) return `${r.label} is switched off for chats; the user can switch it on in the Browsers panel.`;
  if (r.state === 'paused') return `${r.label} was disconnected from its Tasmeer Multi button in the browser; the user can click it and choose Connect.`;
  if (r.state !== 'connected') return `${r.label} is closed; open it first.`;
  return null;
}

function pickBrowser(rows, name) {
  rows = rows || [];
  if (name !== undefined && name !== null && String(name).trim()) {
    const n = norm(name);
    let hits = rows.filter((r) => [r.label, profileOf(r), r.id].some((x) => norm(x) === n));
    if (!hits.length) hits = rows.filter((r) => norm(browserOf(r)) === n);
    if (!hits.length) return { error: `No browser called "${String(name).trim()}". The browsers are: ${listOf(rows) || 'none yet'}.` };
    if (hits.length > 1) return { error: `"${String(name).trim()}" fits more than one browser: ${listOf(hits)}. Say which one with "browser".` };
    const why = whyNot(hits[0]);
    return why ? { error: why } : { row: hits[0] };
  }
  const paired = rows.filter((r) => r.paired || r.state === 'connected');
  if (!paired.length) return { error: NONE };
  const ok = rows.filter(usable);
  if (ok.length === 1) return { row: ok[0] };
  if (ok.length > 1) return { error: `Several browsers are connected: ${listOf(ok)}. Say which one with "browser".` };
  const on = paired.filter((r) => r.allowed);
  if (!on.length) return { error: paired.length === 1 ? whyNot(paired[0]) : `${listOf(paired)} are switched off for chats; the user can switch them on in the Browsers panel.` };
  if (on.length === 1) return { error: whyNot(on[0]) };
  if (on.every((r) => r.state === 'closed')) return { error: `None of the browsers are open (${listOf(on)}); open one first.` };
  return { error: on.map(whyNot).join(' ') };
}

// ---------- answers in words (a read and a find are in answers.js) ----------
function formatList(entries) { // entries: [{ row, tabs } | { row, error } | { row, state }]
  const out = [];
  for (const e of entries) {
    if (e.tabs) {
      out.push(`${e.row.label}:`);
      if (!e.tabs.length) out.push('  no tabs open');
      for (const t of e.tabs.slice(0, 50)) out.push(`  tab ${t.id}: ${where(t)}${t.active ? ' (active)' : ''}${t.grouped ? ' (in the Tasmeer Multi group)' : ''}`);
      if (e.tabs.length > 50) out.push(`  and ${e.tabs.length - 50} more tabs`);
    } else if (e.error) out.push(`${e.row.label}: ${e.error}`);
    else out.push(`${e.row.label}: ${e.state}`);
  }
  return out.join('\n');
}

// ---------- screenshots ----------
function cleanShots(dir, now, maxAgeMs = 86400000) {
  let names = []; try { names = fs.readdirSync(dir); } catch { return 0; }
  let n = 0;
  for (const f of names) {
    if (!/^shot-.*\.(png|jpg)$/.test(f)) continue;
    const p = path.join(dir, f);
    try { if (fs.statSync(p).mtimeMs < now - maxAgeMs) { fs.unlinkSync(p); n += 1; } } catch { /* in use or gone */ }
  }
  return n;
}
const two = (n) => String(n).padStart(2, '0');
function shotFile(dir, at, tabId) {
  const d = new Date(at);
  const base = `shot-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}-${tabId}`;
  let f = path.join(dir, base + '.jpg'); let i = 2;
  while (fs.existsSync(f)) f = path.join(dir, `${base}-${i++}.jpg`);
  return f;
}

// ---------- asking before a chat uses a new site ----------
// A site this chat may not use yet is asked about in the chat's window (c.ask); the time spent waiting is paused time
// for a batch (c.pausedMs). A "no" is remembered for the rest of this call, so a batch does not ask twice.
// With no c.ask (nobody to ask) nothing is gated.
const noSite = (site) => ({ error: `The user did not allow ${site} for this chat.` });
async function clearSite(c, r, site) {
  if (!site || typeof c.ask !== 'function' || mayUse(r, c.run, site)) return null;
  if (c.denied && c.denied.has(site)) return noSite(site);
  const clock = c.now || Date.now; const t0 = clock();
  let a;
  try { a = await c.ask({ kind: 'site', site, rowId: r.id, label: r.label, who: c.who && c.who.name }); }
  finally { c.pausedMs = (c.pausedMs || 0) + Math.max(0, clock() - t0); }
  const answer = a && typeof a === 'object' ? a.answer : a;
  if (answer === 'chat' || answer === 'always') {
    rememberForChat(c.run, r.id, site);
    if (answer === 'always' && typeof c.allowAlways === 'function') c.allowAlways(r.id, site);
    return null;
  }
  if (!c.denied) c.denied = new Set();
  c.denied.add(site);
  if (a && typeof a === 'object' && a.reason === 'no answer') return { error: `The user did not answer whether this chat may use ${site} (asked for 10 minutes), so it is not allowed.` };
  return noSite(site);
}
// JavaScript is asked about every run, in place of the site ask; the OK covers this one run and never adds the site.
const noJs = () => ({ error: 'The user did not allow this JavaScript.' });
async function askJs(c, r, code, site, whoName) {
  if (typeof c.ask !== 'function') return false;
  const clock = c.now || Date.now; const t0 = clock();
  let a;
  try { a = await c.ask({ kind: 'js', code, site: site || '', rowId: r.id, label: r.label, who: whoName }); }
  finally { c.pausedMs = (c.pausedMs || 0) + Math.max(0, clock() - t0); }
  return (a && typeof a === 'object' ? a.answer : a) === 'allow';
}
const watching = (c, r) => typeof c.ask === 'function' && r.askSites !== false;

// ---------- one tool call ----------
// read: true (click, hover, drag, type, keys, select, nav): after the action the page settles (a started load, else 300 ms
// without changes, at most 2 s) and the answer carries the fresh page as browser_read gives it. The one place for it.
async function runTool(c, tool, args = {}) {
  if (!c.run) c.run = {};
  if (tool === 'browser_batch') return runBatch(c, args || {}, runTool); // each step comes back through here
  const out = await runStep(c, tool, args);
  const after = out._after;
  if (!after) return out;
  delete out._after;
  if (!out.text) return out;
  // The click's reply can still show the old address (a slow or redirecting navigation): the wait and the read carry the
  // site that was cleared (expectSite); if the extension says the page moved, ask about the new site, then read.
  let site = after.site;
  for (let tries = 0; ; tries += 1) {
    if (after.gate) {
      const no = await clearSite(c, after.row, site);
      if (no) return { ...out, text: out.text + '\n\n' + no.error + ' The page was not read.' };
    }
    const watch = after.gate ? { expectSite: site || '' } : {};
    try {
      await after.hub.command(after.id, 'wait', { tab: after.tab, quietMs: 300, seconds: 2, ...watch }, { timeoutMs: 7000 });
      const data = await after.hub.command(after.id, 'read', { tab: after.tab, ...watch }, { timeoutMs: 30000 });
      return { ...out, text: out.text + '\n\n' + formatRead(after.label, data || {}) };
    } catch (e) {
      const msg = String(e && e.message || e);
      if (after.gate && tries < 2 && /^The page moved to /.test(msg)) {
        try { const w = await after.hub.command(after.id, 'where', { tab: after.tab }, { timeoutMs: 15000 }); site = siteOf(w && w.tab && w.tab.url); continue; } catch { /* the note below says it */ }
      }
      return { ...out, text: out.text + `\n\n(The fresh page could not be read: ${msg})` };
    }
  }
}
const openedNote = (data) => (Array.isArray(data.opened) ? data.opened.map((o) => `; it opened tab ${o.id}: "${clip(o.title, 120)}" ${clip(o.url, 300)}`).join('') : '');
// a dialog the action raised: the page is stuck until it is answered
const dialogNote = (data) => (data.dialog && data.dialog.type ? `; ${/^[aeiou]/i.test(data.dialog.type) ? 'an' : 'a'} ${data.dialog.type} opened: "${clip(data.dialog.message, 300)}". Answer it with browser_dialog (accept true or false).` : '');

async function runStep(c, tool, args = {}) {
  let { hub, rows, run, shotsDir, now = Date.now, who } = c;
  const cmd = COMMAND[tool];
  if (!cmd) return { error: `Unknown browser tool: ${tool}` };
  args = args || {};
  rows = rows || [];
  run = run || {};
  if (!(run.browserTabs instanceof Map)) run.browserTabs = new Map();

  if (cmd === 'list') {
    let pick = null;
    if (args.browser) { pick = pickBrowser(rows, args.browser); if (pick.error) return { error: pick.error }; }
    else if (!rows.some((r) => r.paired || r.state === 'connected')) return { error: NONE };
    const ask = pick ? [pick.row] : rows.filter(usable);
    const entries = [];
    for (const r of ask) {
      try { const d = await hub.command(r.id, 'list', {}); entries.push({ row: r, tabs: (d && d.tabs) || [] }); } catch (e) { entries.push({ row: r, error: e.message }); }
    }
    if (!pick) for (const r of rows) if (!usable(r)) entries.push({ row: r, state: !r.allowed && r.state !== 'new' ? 'switched off' : STATE_WORDS[r.state] || r.state });
    return { text: formatList(entries) };
  }

  const pick = pickBrowser(rows, args.browser);
  if (pick.error) return { error: pick.error };
  const r = pick.row;
  const sent = {};
  for (const [k, v] of Object.entries(args)) if (k !== 'browser' && k !== 'element' && k !== 'tab' && k !== 'read' && v !== undefined) sent[k] = v;
  if (cmd === 'drag') for (const k of ['from', 'to']) sent[k] = pointOf(args[k]);
  if (args.element !== undefined && args.element !== null) sent.n = args.element;
  if (cmd === 'open') { if (!args.url) return { error: 'Say which page to open ("url").' }; if (args.tab !== undefined) sent.tab = args.tab; } // a new tab unless one is named
  else if (cmd === 'close') { if (args.tab === undefined || args.tab === null) return { error: 'Say which tab to close ("tab": an id from browser_list).' }; sent.tab = args.tab; }
  else sent.tab = args.tab !== undefined && args.tab !== null ? args.tab : (run.browserTabs.has(r.id) ? run.browserTabs.get(r.id) : 'active');
  if ((cmd === 'click' || cmd === 'hover') && sent.n === undefined && !String(sent.name || '').trim() && (sent.x === undefined || sent.y === undefined)) return { error: `Say what to ${cmd === 'click' ? 'click' : 'hover over'}: "element" (a number from browser_read), "name" (what it says), or "x" and "y" (pixels in the last screenshot).` };
  if (cmd === 'click') {
    if (sent.button !== undefined && !['left', 'right', 'middle'].includes(sent.button)) return { error: '"button" is left, right or middle.' };
    if (sent.count !== undefined && ![1, 2, 3].includes(Number(sent.count))) return { error: '"count" is 1, 2 or 3.' };
    if (sent.modifiers !== undefined && !/^(alt|ctrl|control|meta|cmd|win|shift)(\+(alt|ctrl|control|meta|cmd|win|shift))*$/i.test(String(sent.modifiers).trim())) return { error: '"modifiers" are keys like "ctrl", "shift" or "ctrl+shift".' };
    if (sent.count !== undefined) sent.count = Number(sent.count);
  }
  if (cmd === 'select') {
    if (sent.n === undefined && !String(sent.name || '').trim()) return { error: 'Say which dropdown: "element" (a number from browser_read), or "name" (what it says).' };
    const list = (Array.isArray(sent.options) ? sent.options : [sent.options]).filter((o) => o !== undefined && o !== null && String(o).trim()).map(String);
    if (!list.length) return { error: 'Say which option to choose ("options": the words an option shows).' };
    sent.options = list;
  }
  if (cmd === 'upload') {
    const checked = checkUploadFiles(Array.isArray(sent.files) ? sent.files : sent.files ? [sent.files] : []);
    if (checked.error) return { error: checked.error };
    if (sent.n === undefined && !String(sent.name || '').trim()) return { error: 'Say which upload button: "element" (a number from browser_read), or "name" (what it says).' };
    sent.files = checked.files;
  }
  if (cmd === 'dialog' && typeof sent.accept !== 'boolean') return { error: 'Say whether to accept the dialog ("accept": true or false).' };
  if (cmd === 'console' || cmd === 'network') { // snake_case from the tool, camelCase to the extension
    for (const [from, to] of [['errors_only', 'errorsOnly'], ['failed_only', 'failedOnly']]) { if (from in sent) { sent[to] = sent[from] === true; delete sent[from]; } }
    if (sent.clear !== undefined) sent.clear = sent.clear === true;
    if (sent.match !== undefined) sent.match = String(sent.match);
  }
  if (cmd === 'js') {
    if (!String(sent.code || '').trim()) return { error: 'Say what JavaScript to run ("code").' };
    sent.code = String(sent.code);
  }
  if (cmd === 'nav' && !['back', 'forward', 'reload'].includes(sent.go)) return { error: '"go" is back, forward or reload.' };
  if (cmd === 'drag' && !(hasTarget(sent.from) && hasTarget(sent.to))) return { error: 'Say where to drag from and to ("from" and "to", each an element, a name or x and y).' };
  if (cmd === 'find' && !String(sent.text || '').trim()) return { error: 'Say what to find ("text").' };
  if (cmd === 'type' && (sent.text === undefined || sent.text === null)) return { error: 'Say what to type ("text").' };
  if (cmd === 'keys' && !sent.keys) return { error: 'Say which keys to press ("keys"), like "Enter" or "ctrl+a".' };
  if (cmd === 'keys' && sent.repeat !== undefined) {
    const n = Number(sent.repeat);
    if (!Number.isInteger(n) || n < 1 || n > 50) return { error: '"repeat" is a whole number from 1 to 50.' };
    sent.repeat = n;
  }
  if (cmd === 'scroll' && !['up', 'down', 'left', 'right'].includes(sent.direction)) return { error: 'Say which way to scroll ("direction": up, down, left or right).' };
  if (cmd === 'wait') sent.seconds = Math.min(30, Math.max(1, Math.round(Number(args.seconds) || 10)));
  if (who && cmd !== 'open' && cmd !== 'close') sent.who = who; // acting commands move the pointer with it; every page command shows the pill with its name

  let data;
  let fromMemory = cmd !== 'open' && cmd !== 'close' && (args.tab === undefined || args.tab === null) && run.browserTabs.has(r.id);
  const fail = (msg) => ({ error: r.update ? `${msg} (${r.label} has an older Tasmeer Multi extension; the user must click Reload on its extensions page.)` : msg });
  const gate = cmd === 'js' ? false : watching(c, r);
  if (gate && cmd === 'open') { const no = await clearSite(c, r, siteOf(sent.url)); if (no) return no; }
  if (gate && cmd !== 'open' && cmd !== 'close') { // which site is the tab on now? ask first; the extension refuses if it moves meanwhile
    const whereIs = (tab) => hub.command(r.id, 'where', { tab }, { timeoutMs: 15000 });
    let w;
    try { w = await whereIs(sent.tab); }
    catch (e) {
      const msg = String(e && e.message || e);
      if (!(fromMemory && msg === `Tab ${sent.tab} is not open any more.`)) return fail(msg);
      run.browserTabs.delete(r.id);
      try { w = await whereIs('active'); } catch (e2) { return fail(String(e2 && e2.message || e2)); }
    }
    const wt = (w && w.tab) || {};
    if (wt.id !== undefined && wt.id !== null) sent.tab = wt.id; // the tab that was checked is the tab that is used
    fromMemory = false;
    const site = siteOf(wt.url);
    const no = await clearSite(c, r, site);
    if (no) return no;
    sent.expectSite = site || '';
  }
  if (cmd === 'js') { // its own ask every run, shown with the code; which site the tab is on is checked first and pinned
    if (typeof c.ask !== 'function') return noJs();
    let w;
    try { w = await hub.command(r.id, 'where', { tab: sent.tab }, { timeoutMs: 15000 }); }
    catch (e) {
      const msg = String(e && e.message || e);
      if (!(fromMemory && msg === `Tab ${sent.tab} is not open any more.`)) return fail(msg);
      run.browserTabs.delete(r.id);
      try { w = await hub.command(r.id, 'where', { tab: 'active' }, { timeoutMs: 15000 }); } catch (e2) { return fail(String(e2 && e2.message || e2)); }
    }
    const wt = (w && w.tab) || {};
    if (wt.id !== undefined && wt.id !== null) sent.tab = wt.id;
    fromMemory = false;
    const site = siteOf(wt.url);
    if (!(await askJs(c, r, sent.code, site || (() => { try { return new URL(wt.url).host; } catch { return ''; } })(), c.who && c.who.name))) return noJs();
    sent.expectSite = site || '';
  }
  const timeoutMs = cmd === 'js' ? 20000 : cmd === 'open' ? 50000 : cmd === 'wait' ? (sent.seconds + 5) * 1000 : 30000; // a page gets up to 30 s to load
  const ask = (a) => hub.command(r.id, cmd, a, { timeoutMs });
  try { data = await ask(sent); }
  catch (e) {
    let msg = String(e && e.message || e);
    // the tab this chat used last was closed since: as promised, use the active tab instead (once)
    if (fromMemory && msg === `Tab ${sent.tab} is not open any more.`) {
      run.browserTabs.delete(r.id);
      try { data = await ask({ ...sent, tab: 'active' }); msg = null; } catch (e2) { msg = String(e2 && e2.message || e2); }
    }
    if (msg === 'file-access') return { error: `Uploading needs "Allow access to file URLs" for Tasmeer Multi in ${r.label}: open its extensions page, click Details on Tasmeer Multi and turn it on (once).` };
    if (msg !== null) return { error: r.update ? `${msg} (${r.label} has an older Tasmeer Multi extension; the user must click Reload on its extensions page.)` : msg };
  }
  data = data || {};
  const t = data.tab || {};
  if (cmd === 'close') { if (run.browserTabs.get(r.id) === sent.tab) run.browserTabs.delete(r.id); return { text: `${r.label}: closed tab ${sent.tab}.` }; }
  if (t.id !== undefined && t.id !== null) run.browserTabs.set(r.id, t.id);
  if (cmd === 'open') { // says "in the background" only when the extension says it opened it so (an older one ignores "show" and says nothing)
    const how = data.background === true ? `opened tab ${t.id} in the background` : sent.show === true && data.background === false ? `opened and showed tab ${t.id}` : `opened tab ${t.id}`;
    const old = data.background === undefined && r.update ? ` (${r.label} has an older Tasmeer Multi extension, so the tab may have come to the front; the user must click Reload on its extensions page.)` : '';
    return { text: `${r.label}: ${how}: ${where(t)}${data.loading ? ' (still loading)' : ''}${old}` };
  }
  if (cmd === 'read') return { text: formatRead(r.label, data) };
  if (cmd === 'find') return { text: formatFind(r.label, { ...data, query: sent.text }) };
  if (cmd === 'shot') {
    const at = now();
    if (!data.jpeg) return { error: `${r.label}: the browser's Tasmeer Multi extension sent no picture; it may be older than the app. Open its extensions page and click Reload on Tasmeer Multi.` };
    cleanShots(shotsDir, at);
    fs.mkdirSync(shotsDir, { recursive: true });
    const file = shotFile(shotsDir, at, t.id);
    fs.writeFileSync(file, Buffer.from(String(data.jpeg || ''), 'base64'));
    if (sent.zoom || sent.n !== undefined) return { text: `Zoomed screenshot of tab ${t.id} "${clip(t.title, 120)}" (${data.width}x${data.height}), saved at ${file}. It shows a closer look; browser_click x and y still mean pixels in the last whole-screen screenshot.`, image: file };
    return { text: `Screenshot of tab ${t.id} "${clip(t.title, 120)}" (${data.width}x${data.height}), saved at ${file}. browser_click x and y are pixels in this picture.`, image: file };
  }
  const head = `${r.label}, tab ${t.id}:`;
  const reply = (text) => ({ text, ...(args.read === true && FRESH.has(cmd) && !(data.dialog && data.dialog.type) ? { _after: { hub, id: r.id, label: r.label, tab: t.id, ...(gate ? { gate: true, row: r, site: siteOf(t.url) } : {}) } } : {}) });
  const opened = openedNote(data) + dialogNote(data);
  if (cmd === 'click') {
    const asked = (sent.button && sent.button !== 'left') || Number(sent.count) > 1 || !!sent.modifiers;
    const done = data.done && typeof data.done === 'object' ? data.done : null;
    // an older extension makes a plain left click whatever was asked: it is believed only for what it echoes
    if (asked && !done) return { error: `${r.label}: the browser's Tasmeer Multi extension did not say what kind of click it made; it may be older than the app. Open its extensions page and click Reload on Tasmeer Multi.` };
    const times = { 2: 'double', 3: 'triple' }[done ? done.count : 1]; const kind = { right: 'right', middle: 'middle' }[done ? done.button : 'left'];
    const verb = times && kind ? `${kind}-${times}-clicked` : times ? `${times}-clicked` : kind ? `${kind}-clicked` : 'clicked';
    const held = done ? [[1, 'alt'], [2, 'ctrl'], [4, 'meta'], [8, 'shift']].filter(([bit]) => Number(done.modifiers) & bit).map(([, n]) => n).join('+') : '';
    const keys = held ? ` with ${held} held` : '';
    const note = data.menu === 'none' ? " The page showed no menu of its own here (the browser's own menu is not visible to a chat)." : '';
    return reply(`${head} ${verb} ${data.target || (sent.n !== undefined ? 'element ' + sent.n : `${sent.x}, ${sent.y}`)}${keys}.${note} Now: ${where(t)}${opened}`);
  }
  if (cmd === 'hover') return reply(`${head} moved the pointer over ${data.target || (sent.n !== undefined ? 'element ' + sent.n : `${sent.x}, ${sent.y}`)}; menus that open on hover are showing now (browser_read or browser_screenshot to see them). Now: ${where(t)}`);
  if (cmd === 'drag') return reply(`${head} dragged ${data.from || 'the start'} to ${data.to || 'the end'} (${data.html5 ? 'drag and drop' : 'mouse drag'}). Now: ${where(t)}${opened}`);
  if (cmd === 'type') return reply(`${head} typed ${Number.isInteger(data.typed) ? data.typed : String(sent.text).length} characters${data.replaced > 0 ? ` (${data.replaced} new line${data.replaced > 1 ? 's became spaces' : ' became a space'}: a one-line box)` : data.skipped > 0 ? ` (left out ${data.skipped} new line${data.skipped > 1 ? 's' : ''}: a one-line box)` : ''}${sent.submit ? ' and pressed Enter' : ''}. Now: ${where(t)}${opened}`);
  if (cmd === 'keys') return reply(`${head} pressed ${sent.keys}${sent.repeat > 1 ? ` ${sent.repeat} times` : ''}. Now: ${where(t)}${opened}`);
  if (cmd === 'select') return reply(`${head} chose ${(Array.isArray(data.chosen) ? data.chosen : []).map((c) => `"${clip(c, 60)}"`).join(', ') || 'the option'} in ${data.target || (sent.n !== undefined ? 'element ' + sent.n : 'the dropdown')}. Now: ${where(t)}${opened}`);
  if (cmd === 'upload') return { text: `${head} attached ${data.count || sent.files.length} file${(data.count || sent.files.length) === 1 ? '' : 's'} through ${data.target || 'the upload button'}. Now: ${where(t)}${opened}` };
  if (cmd === 'console' || cmd === 'network') return { text: formatLogs(cmd, r.label, data, { filtered: !!(sent.match || sent.errorsOnly || sent.failedOnly), cleared: sent.clear === true }) };
  if (cmd === 'js') {
    if (data.timedOut) return { text: `${head} the code ran past 10 s and was stopped.` };
    if (data.error !== undefined && data.error !== null) return { text: `${head} the code threw: ${clip(cleanText(String(data.error)), 2000)}` };
    return { text: `${head} the code returned: ${data.value === undefined || data.value === null ? 'undefined' : clip(cleanText(String(data.value)), 10000)}` };
  }
  if (cmd === 'nav') return reply(`${head} ${{ back: 'went back', forward: 'went forward', reload: 'reloaded the page' }[sent.go]}${data.loading ? ' (the page is still loading)' : ''}. Now: ${where(t)}${opened}`);
  if (cmd === 'dialog') {
    if (!data.answered) return { text: `${head} no dialog was open.` };
    const what = data.type ? `the ${data.type}${data.message !== undefined && data.message !== null ? ` "${clip(data.message, 300)}"` : ''}` : 'the dialog';
    return reply(`${head} ${sent.accept ? 'accepted' : 'dismissed'} ${what}. Now: ${where(t)}${opened}`);
  }
  if (cmd === 'scroll') {
    const there = data.where || 'the page';
    if (data.moved === null) return { text: `${head} scrolled ${sent.direction} over a frame; it cannot see inside to tell whether anything moved.` };
    const sideways = sent.direction === 'left' || sent.direction === 'right';
    const state = sideways && data.scrollX !== undefined ? `${data.scrollX} pixels across of ${data.scrollWidth}` : `${data.scrollY} pixels down of ${data.scrollHeight}`;
    return { text: data.moved === false ? `${head} nothing scrolled there (${there}); try another element or point.` : `${head} scrolled ${sent.direction} inside ${there}; the page is ${state}.` };
  }
  if (cmd === 'wait') {
    if (data.ready) return { text: `${head} ready after ${secs(data.waitedMs)} s. Now: ${where(t)}` };
    const quoted = `"${clip(sent.text, 80)}"`;
    const why = sent.gone && data.still ? `${`"${clip(sent.gone, 80)}"`} is still on the page` : sent.text ? (data.found ? `${quoted} is on the page, but the page is still changing` : `no ${quoted} on the page yet`) : 'the page is still loading or changing';
    return { text: `${head} still not ready after ${secs(data.waitedMs)} s (${why}).` };
  }
  return { text: `${head} done.` };
}

module.exports = { pickBrowser, runTool, formatRead, formatFind, cleanShots, COMMAND };
