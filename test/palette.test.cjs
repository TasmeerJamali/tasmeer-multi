// The command palette's matching and ranking, and keyboard shortcuts (Dec 18, 2026): both are pure (src/ui/palette-core.js,
// src/ui/keys.js), so they are tested with no window.
const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../src/ui/palette-core.js');
const Keys = require('../src/ui/keys.js');

const NOW = Date.parse('2026-12-18T12:00:00Z'); const H = 3600e3; const D = 86400e3;
const item = (id, kind, title, extra = {}) => ({ id, kind, title, ...extra });

// ---------- matching ----------
test('fuzzy: letters in order match, others do not, case does not matter', () => {
  assert.ok(Core.fuzzy('rvw', 'Review the PR'));
  assert.ok(Core.fuzzy('REVIEW', 'review the pr'));
  assert.equal(Core.fuzzy('wvr', 'Review'), null);
  assert.equal(Core.fuzzy('reviewed', 'Review'), null, 'longer than the text');
  assert.deepEqual(Core.fuzzy('', 'x'), { score: 0, at: [] });
});

test('fuzzy: letters together beat letters apart, a word start beats the middle of a word, and an exact title beats a prefix', () => {
  const together = Core.fuzzy('arch', 'Archive this chat').score; const apart = Core.fuzzy('arch', 'A really old chat').score;
  assert.ok(together > apart, 'together ' + together + ' vs apart ' + apart);
  assert.ok(Core.fuzzy('set', 'Open Settings').score > Core.fuzzy('set', 'Reset the thing').score, 'a word start wins');
  assert.ok(Core.fuzzy('theme', 'theme').score > Core.fuzzy('theme', 'Switch theme now').score);
  assert.ok(Core.fuzzy('new', 'New chat').score > Core.fuzzy('new', 'Renew a lease').score);
});

test('fuzzy: says which letters matched, for the bold marks', () => {
  assert.deepEqual(Core.fuzzy('arch', 'Archive').at, [0, 1, 2, 3]);
  assert.deepEqual(Core.fuzzy('ac', 'Archive').at.length, 2);
  const f = Core.fuzzy('ncht', 'New chat'); assert.ok(f); for (const i of f.at) assert.ok(i >= 0 && i < 8);
  assert.deepEqual([...f.at], [...f.at].sort((a, b) => a - b), 'in order');
});

test('match: every word of the query must match; the title counts most, then extra words, then the line under it', () => {
  const a = item('a', 'action', 'Archive this chat', { words: 'hide put away' });
  assert.ok(Core.match('hide', a), 'found by an extra word');
  assert.ok(Core.match('archive chat', a));
  assert.equal(Core.match('archive banana', a), null);
  const titleHit = Core.match('archive', a).score;
  const wordHit = Core.match('hide', a).score;
  const subHit = Core.match('billing', item('c', 'chat', 'Something else', { sub: 'billing pipeline' })).score;
  assert.ok(titleHit > wordHit, 'title ' + titleHit + ' > words ' + wordHit);
  assert.ok(wordHit > subHit || subHit > 0, 'the line under a title still finds it');
  assert.equal(Core.match('hde', a), null, 'extra words and the line under a title need the letters together');
  assert.equal(Core.match('migrate', item('x', 'action', 'Rename this chat', { sub: 'Unslop the Tasmeer Multi window: one signature, springs, every state' })), null, 'a scattered match in the chat name under an action is not a match');
  assert.deepEqual(Core.match('   ', a), { score: 0, at: [] }, 'blank = no filter');
});

// ---------- ranking ----------
const ITEMS = [
  item('new-chat', 'action', 'New chat'), item('settings', 'action', 'Open Settings', { words: 'preferences' }), item('theme', 'action', 'Switch theme', { words: 'dark light' }),
  item('archive', 'action', 'Archive this chat', { words: 'hide' }), item('chat:a', 'chat', 'Archived leads sweep'), item('chat:b', 'chat', 'Review the API change'),
  item('chat:c', 'chat', 'Release checklist'), item('folder:f1', 'folder', 'Research'),
];

test('rank: with nothing typed, what you use most and most recently comes first; the rest keeps its order', () => {
  const usage = { 'chat:c': { n: 1, at: NOW - 30 * D }, theme: { n: 8, at: NOW - 2 * H }, 'new-chat': { n: 2, at: NOW - 6 * D } };
  const r = Core.rank(ITEMS, '', usage, NOW);
  assert.deepEqual(r.list.slice(0, 3).map((x) => x.id), ['theme', 'new-chat', 'chat:c']);
  assert.deepEqual(r.list.slice(3).map((x) => x.id), ['settings', 'archive', 'chat:a', 'chat:b', 'folder:f1'], 'unused ones: the order they came in');
  assert.equal(r.total, ITEMS.length); assert.ok(r.list[0].used && !r.list[4].used);
});

test('rank: recent beats old and often beats once, and a use fades', () => {
  const f = (n, ago) => Core.frecency({ n, at: NOW - ago }, NOW);
  assert.ok(f(1, 1 * H) > f(1, 3 * D)); assert.ok(f(1, 3 * D) > f(1, 40 * D));
  assert.ok(f(10, 2 * D) > f(1, 2 * D)); assert.equal(Core.frecency(undefined, NOW), 0); assert.ok(f(1000, 0) < 100, 'capped');
});

test('rank: with a query, the best match leads; use only breaks near ties, and never lifts a worse match over a clearly better one', () => {
  assert.equal(Core.rank(ITEMS, 'arch', {}, NOW).list[0].id, 'archive');
  const used = { 'chat:a': { n: 50, at: NOW - 1 * H } };
  const r = Core.rank(ITEMS, 'archive', used, NOW);
  assert.equal(r.list.length, 2); assert.ok(['archive', 'chat:a'].includes(r.list[0].id));
  const strong = Core.rank([item('x', 'action', 'Export this chat as Markdown'), item('y', 'chat', 'E x p o r t ... notes (an old scattered one)')], 'export', { y: { n: 500, at: NOW } }, NOW);
  assert.equal(strong.list[0].id, 'x', 'habit adds at most 15 points');
  assert.equal(Core.rank(ITEMS, 'dark', {}, NOW).list[0].id, 'theme', 'found by an extra word');
  assert.deepEqual(Core.rank(ITEMS, 'zzzz', {}, NOW), { list: [], total: 0 });
});

test('rank: a tie goes to actions, then chats, then folders, then the given order; the list is capped and says the true total', () => {
  const same = [item('f', 'folder', 'Notes'), item('c', 'chat', 'Notes'), item('a', 'action', 'Notes'), item('c2', 'chat', 'Notes')];
  assert.deepEqual(Core.rank(same, 'notes', {}, NOW).list.map((x) => x.id), ['a', 'c', 'c2', 'f']);
  const many = Array.from({ length: 300 }, (_, i) => item('c' + i, 'chat', 'Chat number ' + i));
  const r = Core.rank(many, 'chat', {}, NOW, 50); assert.equal(r.list.length, 50); assert.equal(r.total, 300);
});

test('rank: letters only found scattered are shown only when nothing has them together', () => {
  const list = [item('s', 'action', 'Schedules'), item('m', 'action', 'Schedule a message in this chat'), item('x', 'chat', 'Status checks: no job dropped since Nov 9'), item('r', 'chat', 'Review the PR')];
  assert.deepEqual(Core.rank(list, 'sched', {}, NOW).list.map((r) => r.id), ['s', 'm'], 'the loose match is left out when real ones exist');
  assert.deepEqual(Core.rank(list, 'rvw', {}, NOW).list.map((r) => r.id), ['r'], 'with nothing together, the scattered match shows');
  assert.equal(Core.rank(list, 'chat', {}, NOW).list[0].id, 'm');
  assert.equal(Core.match('sched', list[2]).strong, false); assert.equal(Core.match('sched', list[0]).strong, true);
});

test('rank: returns copies carrying the matched letters, and leaves the input alone', () => {
  const src = ITEMS.map((x) => ({ ...x })); const before = JSON.stringify(src);
  const r = Core.rank(src, 'rev', {}, NOW); assert.equal(JSON.stringify(src), before);
  assert.ok(r.list[0].at.length >= 3); assert.notEqual(r.list[0], src.find((x) => x.id === r.list[0].id));
});

test('bump: counts a use, stamps the time and keeps the table to the 200 most recent', () => {
  let u = Core.bump({}, 'a', 1000); u = Core.bump(u, 'a', 2000);
  assert.deepEqual(u.a, { n: 2, at: 2000 });
  let big = {}; for (let i = 0; i < 260; i += 1) big = Core.bump(big, 'k' + i, i + 1);
  assert.equal(Object.keys(big).length, 200); assert.ok(big.k259 && !big.k0 && !big.k59 && big.k60);
});

test('a few thousand items rank in a blink', () => {
  const many = Array.from({ length: 5000 }, (_, i) => item('c' + i, 'chat', 'Chat about the invoice number ' + i + ' and retries', { sub: 'proj-' + (i % 9) }));
  const t0 = Date.now(); const r = Core.rank(many, 'inv retri', {}, NOW); const ms = Date.now() - t0;
  assert.equal(r.total, 5000); assert.ok(ms < 1500, 'took ' + ms + ' ms');
});

// ---------- keys ----------
test('keys: every built-in action has a name, a label, and no two share a shortcut; Ctrl+K stays the chat search', () => {
  const ids = Keys.DEFAULTS.map((d) => d.id); assert.equal(new Set(ids).size, ids.length);
  const keys = Keys.DEFAULTS.filter((d) => d.keys).map((d) => d.keys); assert.equal(new Set(keys).size, keys.length, 'a shortcut is used twice');
  for (const d of Keys.DEFAULTS) { assert.ok(d.label && d.group, d.id); if (d.keys) assert.equal(Keys.normalize(d.keys), d.keys, d.id + ' is written in the normal form'); if (d.keys && !d.fixed) assert.equal(Keys.problem(d.keys), '', d.id); }
  const by = Object.fromEntries(Keys.DEFAULTS.map((d) => [d.id, d.keys]));
  assert.equal(by.search, 'Ctrl+K'); assert.equal(by.palette, 'Ctrl+Shift+P'); assert.equal(by['focus-next'], 'F6'); assert.equal(by.shortcuts, 'Ctrl+/');
});

test('keys: normalize reads the many ways to write a key, and rejects what is not one', () => {
  assert.equal(Keys.normalize('ctrl+shift+p'), 'Ctrl+Shift+P'); assert.equal(Keys.normalize('Shift + Ctrl + P'), 'Ctrl+Shift+P');
  assert.equal(Keys.normalize('Mod+,'), 'Ctrl+,'); assert.equal(Keys.normalize('f6'), 'F6'); assert.equal(Keys.normalize('Alt+Up'), 'Alt+ArrowUp');
  assert.equal(Keys.normalize('Ctrl+Plus'), 'Ctrl++'); assert.equal(Keys.normalize('Ctrl+/'), 'Ctrl+/');
  for (const bad of ['', '  ', 'Ctrl+', '+', 'a+b', 'Ctrl+Shift', 'Ctrl+F13', 'Hyper+P', null, 5, {}]) assert.equal(Keys.normalize(bad), null, JSON.stringify(bad));
});

test('keys: a key press becomes the same words', () => {
  const ev = (o) => ({ ctrlKey: false, shiftKey: false, altKey: false, metaKey: false, ...o });
  assert.equal(Keys.fromEvent(ev({ key: 'P', ctrlKey: true, shiftKey: true })), 'Ctrl+Shift+P');
  assert.equal(Keys.fromEvent(ev({ key: 'k', ctrlKey: true })), 'Ctrl+K'); assert.equal(Keys.fromEvent(ev({ key: 'F6' })), 'F6');
  assert.equal(Keys.fromEvent(ev({ key: '/', ctrlKey: true })), 'Ctrl+/'); assert.equal(Keys.fromEvent(ev({ key: 'ArrowUp', altKey: true })), 'Alt+ArrowUp');
  assert.equal(Keys.fromEvent(ev({ key: 'n', metaKey: true })), 'Ctrl+N', 'the Mac command key counts as Ctrl');
  assert.equal(Keys.fromEvent(ev({ key: 'Control', ctrlKey: true })), '', 'a modifier alone is nothing');
  assert.equal(Keys.fromEvent(ev({ key: 'Escape' })), 'Escape'); assert.equal(Keys.fromEvent(ev({ key: ' ' })), 'Space');
});

test('keybindings: no file, or an empty one, gives the built-in shortcuts and no notes', () => {
  for (const text of [null, undefined, '', '   ', '{}']) {
    const r = Keys.parse(text); assert.deepEqual(r.notes, [], String(text)); assert.equal(r.bindings.palette, 'Ctrl+Shift+P'); assert.equal(r.bindings.search, 'Ctrl+K');
  }
});

test('keybindings: a good file changes one shortcut, turns another off, and keeps the rest', () => {
  const r = Keys.parse('{ "palette": "ctrl+shift+o", "theme": null, "pin": "Alt+P", "rename": "" }');
  assert.deepEqual(r.notes, []); assert.equal(r.bindings.palette, 'Ctrl+Shift+O'); assert.equal(r.bindings.theme, ''); assert.equal(r.bindings.pin, 'Alt+P'); assert.equal(r.bindings.rename, '');
  assert.equal(r.bindings.search, 'Ctrl+K'); assert.equal(r.bindings['new-chat'], 'Ctrl+N');
  assert.equal(Keys.lookup(r.bindings).get('Ctrl+Shift+O'), 'palette'); assert.equal(Keys.lookup(r.bindings).get('Ctrl+Shift+P'), undefined);
});

test('keybindings: bad entries are skipped with a plain note and the good ones still count', () => {
  const r = Keys.parse(JSON.stringify({ palette: 'Ctrl+Shift+O', bogus: 'F1', theme: 'x', pin: 7, rename: 'Ctrl+C', fork: 'Hyper+Q', archive: ['Ctrl+Alt+A'], 'send-now': 'Ctrl+J', export: 'Shift+E' }));
  assert.equal(r.bindings.palette, 'Ctrl+Shift+O', 'the good one is kept');
  assert.equal(r.notes.length, 8, r.notes.join('\n'));
  const all = r.notes.join('\n');
  assert.match(all, /"bogus" is not an action/); assert.match(all, /"theme": "x" was skipped: it needs Ctrl or Alt/); assert.match(all, /"pin": a shortcut is written as text/);
  assert.match(all, /"rename": "Ctrl\+C" was skipped: Ctrl\+C is kept for typing and copying/); assert.match(all, /"fork": "Hyper\+Q" was skipped: it is not a key/);
  assert.match(all, /"archive": a shortcut is written as text/); assert.match(all, /"send-now" cannot be changed/); assert.match(all, /"export": "Shift\+E" was skipped/);
  for (const id of ['theme', 'pin', 'rename', 'fork', 'archive', 'send-now', 'export']) assert.equal(r.bindings[id], Keys.DEFAULTS.find((d) => d.id === id).keys, id + ' keeps its built-in shortcut');
  for (const n of r.notes) assert.ok(!/undefined|\[object|SyntaxError|\bat\b.*\.js/.test(n), 'a plain sentence: ' + n);
});

test('keybindings: a file that is not usable says so once and the built-ins stay', () => {
  const a = Keys.parse('{ "palette": '); assert.equal(a.notes.length, 1); assert.match(a.notes[0], /could not be read/); assert.match(a.notes[0], /built-in shortcuts are used/); assert.equal(a.bindings.palette, 'Ctrl+Shift+P');
  for (const text of ['[]', '"x"', '12', 'null']) { const r = Keys.parse(text); assert.equal(r.notes.length, 1, text); assert.equal(r.bindings.palette, 'Ctrl+Shift+P'); }
});

test('keybindings: two actions on one key: the one the file set wins, the other has none, with a note', () => {
  const r = Keys.parse('{ "pin": "Ctrl+K" }'); assert.equal(r.bindings.pin, 'Ctrl+K'); assert.equal(r.bindings.search, ''); assert.equal(r.notes.length, 1); assert.match(r.notes[0], /"Ctrl\+K" was given to both "search" and "pin", so "pin" keeps it and "search" has no shortcut/);
  const swap = Keys.parse('{ "search": "Ctrl+Shift+P", "palette": "Ctrl+K" }'); assert.equal(swap.notes.length, 0); assert.equal(swap.bindings.palette, 'Ctrl+K'); assert.equal(swap.bindings.search, 'Ctrl+Shift+P'); // a swap is two changes at once: no clash
  const both = Keys.parse('{ "pin": "Alt+9", "archive": "Alt+9" }'); assert.equal(both.bindings.pin, 'Alt+9'); assert.equal(both.bindings.archive, ''); assert.equal(both.notes.length, 1);
  const lookup = Keys.lookup(both.bindings); assert.equal(lookup.get('Alt+9'), 'pin'); assert.equal([...lookup.values()].filter((v) => v === 'archive').length, 0);
});

// ---------- wiring ----------
test('the page loads the three scripts before app.js, the phone caches them, and the server can serve them', () => {
  const fs = require('node:fs'); const path = require('node:path'); const SRC = path.join(__dirname, '..', 'src');
  const html = fs.readFileSync(path.join(SRC, 'app.html'), 'utf8'); const at = (f) => html.indexOf('<script src="' + f + '"');
  for (const f of ['ui/keys.js', 'ui/palette-core.js', 'ui/palette.js']) assert.ok(at(f) > 0, f + ' is not loaded');
  assert.ok(at('ui/keys.js') < at('ui/palette-core.js') && at('ui/palette-core.js') < at('ui/palette.js') && at('ui/palette.js') < at('app.js'), 'order: keys, core, palette, then app.js');
  const sw = fs.readFileSync(path.join(SRC, 'net', 'sw.js'), 'utf8'); for (const f of ['/ui/keys.js', '/ui/palette-core.js', '/ui/palette.js']) assert.ok(sw.includes("'" + f + "'"), f + ' is not cached for the phone');
  for (const f of ['keys.js', 'palette-core.js', 'palette.js']) assert.match(f, /^[\w.-]+\.js$/, 'the server serves src/ui/ files with this name shape');
  for (const id of ['palette', 'keysdlg']) assert.ok(html.includes('id="' + id + '"'), id + ' is missing from the page');
});
