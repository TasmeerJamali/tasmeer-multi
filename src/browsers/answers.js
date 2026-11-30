// What a browser read or find says, in words a chat can act on (moved out of tools.js, Dec 2, 2026). A secret box
// (password, one-time code, card) is listed by its name only, whatever the data holds: its value never reaches a chat.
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

module.exports = { formatRead, formatFind, clip, where };
