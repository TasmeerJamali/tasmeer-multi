// What a browser read or find says, in words a chat can act on (moved out of tools.js, Dec 2, 2026). A secret box
// (password, one-time code, card) is listed by its name only, whatever the data holds: its value never reaches a chat.
const { cleanText } = require('../extension/clean.js'); // the extension cleans first; an older one may not, so the words are cleaned here too
const clip = (s, n) => { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const where = (t) => `"${clip(t && t.title, 120)}" ${clip(t && t.url, 300)}`;
const SECRET_KINDS = new Set(['password box', 'code box', 'card box']);

// One element as one line: [3] button "Save" value "..." (checked) (disabled) (expanded) (selected) (options: ...) -> href
function elementLine(e) {
  let line = `${e.noNumber ? '-' : `[${e.n}]`} ${e.kind} "${clip(e.name, 80)}"`;
  if (SECRET_KINDS.has(e.kind)) line += ' (never read)';
  else if (e.value !== undefined && e.value !== null && e.value !== '') line += ` value "${clip(e.value, 60)}"`;
  if (e.checked) line += ' (checked)';
  if (e.disabled) line += ' (disabled)';
  if (e.expanded === true) line += ' (expanded)';
  else if (e.expanded === false) line += ' (collapsed)';
  if (e.selected) line += ' (selected)';
  if (Array.isArray(e.options) && e.options.length) line += ` (options: ${e.options.map((o) => clip(o, 40)).join(', ')}${e.moreOptions ? `, and ${e.moreOptions} more` : ''})`;
  if (e.href) line += ` -> ${clip(e.href, 80)}`;
  if (e.frame) line += e.noNumber ? ` (in the ${clip(e.frame, 60)} frame; not clickable by number; use a screenshot point)` : ` (in the ${clip(e.frame, 60)} frame)`;
  return line;
}

function formatRead(label, data) {
  const t = data.tab || {};
  const out = [`${label}, tab ${t.id}: ${where(t)}`, '', String(data.text || '').trim() || '(no text on this page)'];
  if (data.cut) out.push('(page text cut at 15,000 characters)');
  const comps = Array.isArray(data.components) ? data.components : [];
  if (comps.length) {
    out.push('', 'Text inside web components:');
    for (const c of comps) out.push(`- ${clip(c.host, 60)}: ${clip(c.text, 2000)}`);
  }
  const frames = Array.isArray(data.frames) ? data.frames : [];
  for (const f of frames) {
    out.push('', `Frame (${clip(f.site, 60)}):`, String(f.text || '').trim() || '(no text in this frame)');
    if (f.clickable) out.push(`(${f.clickable} thing${f.clickable === 1 ? '' : 's'} to click or type into in this frame, listed below)`);
  }
  out.push('');
  const els = Array.isArray(data.elements) ? data.elements : [];
  if (!els.length) out.push('Nothing on this page to click or type into.');
  else {
    out.push('Things to click or type into (numbers for browser_click and browser_type):');
    for (const e of els) out.push(elementLine(e));
  }
  const more = Number(data.more) || 0;
  if (more > 0) out.push(`${more} more things on this page are not listed; use browser_find to look for one by its words.`);
  return out.join('\n');
}

function formatFind(label, data) {
  const t = data.tab || {};
  const head = `${label}, tab ${t.id}:`;
  const els = Array.isArray(data.elements) ? data.elements : [];
  const lines = Array.isArray(data.lines) ? data.lines : [];
  const q = `"${clip(data.query, 80)}"`;
  if (!els.length && !lines.length) return `${head} Nothing on this page matches ${q}.`;
  const out = [`${head} ${where(t)}`];
  if (els.length) {
    out.push(`Things to click or type into that match ${q} (numbers for browser_click and browser_type):`);
    for (const e of els) out.push(elementLine(e));
  }
  if (lines.length) {
    out.push(`Text on the page that matches ${q}:`);
    for (const l of lines) out.push(clip(l, 200));
  }
  return out.join('\n');
}


// Console messages and requests (Dec 2, 2026): one line each, newest last, at most the last 100 shown.
const hms = (ms) => { const d = new Date(Number(ms) || 0); return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':'); };
const SHOWN = 100;
const bytes = (n) => (!Number.isFinite(n) ? '-' : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`);
function formatLogs(kind, label, data, { filtered = false, cleared = false } = {}) {
  const t = data.tab || {};
  const head = `${label}, tab ${t.id}:`;
  const noun = kind === 'console' ? 'console messages' : 'requests';
  if (data.fresh) return `${head} capturing ${noun} from now (${hms(data.since)}). Reload the page (browser_nav, go: reload) to see what it says while it starts.`;
  const all = Array.isArray(data.entries) ? data.entries : [];
  if (!all.length) return `${head} No ${noun}${filtered ? ' match' : ''} since capturing began (${hms(data.since)}).`;
  const rows = all.slice(-SHOWN);
  const lines = rows.map((e) => {
    if (kind === 'console') return `[${hms(e.t)}] ${clip(cleanText(e.level), 10)}: ${clip(cleanText(e.text), 300)} (${clip(cleanText(e.source), 200)})`;
    const result = e.status !== undefined && e.status !== null ? e.status : e.failed ? `failed: ${clip(cleanText(e.reason || 'failed'), 100)}` : 'pending';
    return `[${hms(e.t)}] ${clip(cleanText(e.method), 10)} ${clip(cleanText(e.url), 200)} -> ${result} ${clip(cleanText(e.type), 20)} ${bytes(e.size)} ${Number.isFinite(e.ms) ? e.ms : '-'} ms`;
  });
  const out = [`${head} ${all.length} ${noun} since ${hms(data.since)}${all.length > rows.length ? ` (the last ${rows.length} shown)` : ''}${cleared ? ', now cleared' : ''}:`, ...lines];
  return out.join('\n');
}

module.exports = { formatRead, formatFind, formatLogs, clip, where };
