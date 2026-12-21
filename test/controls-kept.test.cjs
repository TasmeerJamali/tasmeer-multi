// Every control the window had before the clean redesign is still there (Dec 21, 2026). Tasmeer: "make my interface clean
// like this ... without missing any button that we already have or feature". A control may move (into a popover, a
// menu, the footer bar, the details card) and may look different; it may not vanish.
// The list: test/fixtures/controls-baseline.json, every id of src/app.html and every chat-list filter on main e6be958.
// An id counts as kept when the page still has it, or the window's code still makes it (el.id = ..., id: ..., setAttribute).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SRC = path.join(__dirname, '..', 'src');
const base = require('./fixtures/controls-baseline.json');
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const files = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'demo' ? [] : files(path.join(d, e.name))) : /\.(js|cjs|html)$/.test(e.name) ? [path.join(d, e.name)] : []));
const html = () => fs.readFileSync(path.join(SRC, 'app.html'), 'utf8');
const code = () => files(SRC).map((f) => fs.readFileSync(f, 'utf8')).join('\n');

test('every id the page had is still in the page, or made by the window\'s code', () => {
  const page = html(); const all = code();
  const kept = (id) => new RegExp(`\\sid="${esc(id)}"`).test(page)
    || new RegExp(`\\.id\\s*=\\s*['"\`]${esc(id)}['"\`]|\\bid:\\s*['"\`]${esc(id)}['"\`]|setAttribute\\(\\s*['"]id['"]\\s*,\\s*['"\`]${esc(id)}['"\`]`).test(all);
  const gone = base.ids.filter((id) => !kept(id));
  assert.deepEqual(gone, [], 'controls gone from the window: ' + gone.join(', '));
});

test('every filter of the chat list is still there', () => {
  const page = html(); const all = code();
  const gone = base.filters.filter((f) => !page.includes(`data-f="${f}"`) && !all.includes(`f: '${f}'`) && !all.includes(`dataset.f = '${f}'`));
  assert.deepEqual(gone, [], 'filters gone: ' + gone.join(', '));
});

// The controls the code makes (a chat row's parts, account rows, reset chips, panel rows ...), by their class names, from
// the control map (.worktrees/REDESIGN/controls.json, Dec 21, 2026): each class must still be written by some code.
// "Made" means written where an element gets its class (el(tag, 'cls ...'), className = ..., classList.add/toggle,
// class="..." in the page, or a quoted class handed to a helper), not merely looked for in a selector.
test('every class of a control the code makes is still made by some code', () => {
  const all = code(); const Q = '[\'"`]';
  const made = (k) => {
    const w = `(?<=[\\s'"\`]|^)${esc(k)}(?=[\\s'"\`]|$)`;
    return [
      new RegExp(`\\bel\\(\\s*${Q}[\\w-]+${Q}\\s*,\\s*${Q}[^'"\`]*?${w}`, 'm'),
      new RegExp(`className\\s*\\+?=\\s*[^;\\n]*?${Q}[^'"\`]*?${w}`, 'm'),
      new RegExp(`classList\\.(?:add|toggle|replace)\\([^)]*?${Q}${esc(k)}${Q}`, 'm'),
      new RegExp(`class="[^"]*?(?:\\s|")?${esc(k)}(?=[\\s"])`, 'm'),
      new RegExp(`${Q}(?:[\\w-]+ )*${esc(k)}(?: [\\w-]+)*${Q}\\s*[,)+]`, 'm'),
    ].some((r) => r.test(all));
  };
  const gone = base.classes.filter((k) => !made(k));
  assert.deepEqual(gone, [], 'kinds of controls no code makes any more: ' + gone.join(', '));
});

test('the baseline itself is whole (213 ids and 216 control classes from main e6be958, six filters)', () => {
  assert.equal(base.ids.length, 213); assert.equal(base.classes.length, 216);
  assert.deepEqual(base.filters, ['all', 'claude', 'codex', 'antigravity', 'star', 'archived']);
});
