// The terminal's pure parts (Dec 19, 2026): ANSI text to coloured spans, progress lines that rewrite themselves (\r), the 5,000-line cap,
// the window's copy of the buffer (deltas), history, and the fenced block "Send to chat" builds.
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../src/ui/term-core');

const E = '\u001b';
const texts = (lines) => lines.map((l) => l.map((s) => s.t).join(''));
const fill = (b, text) => { b.write(text); return texts(b.lines()); };

test('ANSI colours and bold become spans', () => {
  const s = C.parseAnsi(`plain ${E}[31mred${E}[0m ${E}[1;32mbold green${E}[22m only green${E}[39m end`);
  assert.deepEqual(s.map((x) => x.t), ['plain ', 'red', ' ', 'bold green', ' only green', ' end']);
  assert.equal(s[1].fg, 1); assert.equal(s[1].b, undefined);
  assert.equal(s[3].fg, 2); assert.equal(s[3].b, 1);
  assert.equal(s[4].fg, 2); assert.equal(s[4].b, undefined); // 22 ends bold only
  assert.equal(s[5].fg, undefined);                          // 39 ends the colour
});

test('bright, background, 256-colour and true-colour codes', () => {
  const s = C.parseAnsi(`${E}[91mA${E}[0m${E}[44mB${E}[0m${E}[38;5;196mC${E}[0m${E}[38;5;240mD${E}[0m${E}[38;2;10;20;30mE${E}[0m${E}[4;3mF`);
  assert.equal(s[0].fg, 9); assert.equal(s[1].bg, 4); assert.equal(s[2].fg, '#ff0000'); assert.equal(s[3].fg, '#585858'); assert.equal(s[4].fg, '#0a141e');
  assert.equal(s[5].u, 1); assert.equal(s[5].i, 1);
});

test('other escape sequences (titles, cursor moves, modes) are dropped, not shown', () => {
  const b = C.createBuffer();
  assert.deepEqual(fill(b, `${E}]0;window title\u0007hello${E}[?25l${E}[2Aworld${E}[H${E}[Kok\n`), ['helloworldok']);
});

test('a sequence cut in the middle of a chunk is finished by the next chunk', () => {
  const b = C.createBuffer();
  b.write('a' + E); b.write('[3'); b.write('1mred' + E); b.write(']0;ti'); b.write('tle\u0007!\n');
  const l = b.lines()[0];
  assert.deepEqual(l.map((s) => s.t), ['a', 'red!']); assert.equal(l[1].fg, 1);
});

test('\\r rewrites the line: a progress bar ends as its last state', () => {
  const b = C.createBuffer();
  b.write('Downloading  10%\rDownloading  55%\rDownloading 100%\nDone\n');
  assert.deepEqual(texts(b.lines()), ['Downloading 100%', 'Done']);
});

test('\\r with a shorter text leaves the rest of the old line, like a real terminal; erase-in-line clears it', () => {
  const b = C.createBuffer();
  assert.deepEqual(fill(b, 'abcdef\rxy\n'), ['xycdef']);
  const c = C.createBuffer();
  assert.deepEqual(fill(c, `abcdef\r${E}[Kxy\n`), ['xy']);
  const d = C.createBuffer();
  assert.deepEqual(fill(d, `abcdef\r${E}[2Kxy\n`), ['xy']);
});

test('\\r\\n is one line break, and a \\r inside a coloured line keeps the colours', () => {
  const b = C.createBuffer();
  assert.deepEqual(fill(b, 'one\r\ntwo\r\n'), ['one', 'two']);
  const c = C.createBuffer();
  c.write(`${E}[32m50%\r100%${E}[0m\n`);
  const l = c.lines()[0]; assert.equal(l.map((s) => s.t).join(''), '100%'); assert.equal(l[0].fg, 2);
});

test('backspace and tab', () => {
  const b = C.createBuffer();
  assert.deepEqual(fill(b, 'abc\bX\n'), ['abX']);
  const c = C.createBuffer();
  assert.deepEqual(fill(c, 'a\tb\n'), ['a       b']);
});

test('the cap keeps the last 5,000 lines and counts what was dropped', () => {
  assert.equal(C.MAX_LINES, 5000);
  const b = C.createBuffer();
  let s = ''; for (let i = 0; i < 5600; i += 1) s += `line ${i}\n`;
  b.write(s);
  const all = texts(b.lines());
  assert.equal(all.length, 5000); assert.equal(all[0], 'line 600'); assert.equal(all[4999], 'line 5599');
  assert.equal(b.dropped, 600); assert.equal(b.total, 5600);
});

test('a small cap works the same way, and the line being written counts', () => {
  const b = C.createBuffer({ maxLines: 3 });
  b.write('1\n2\n3\n4\n5');
  assert.deepEqual(texts(b.lines()), ['3', '4', '5']); assert.equal(b.dropped, 2);
});

test('a very long line is split instead of growing without end', () => {
  const b = C.createBuffer({ maxCols: 10 });
  b.write('x'.repeat(25) + '\n');
  assert.deepEqual(texts(b.lines()), ['x'.repeat(10), 'x'.repeat(10), 'x'.repeat(5)]);
});

test('flush() gives only what changed, and applyDelta() rebuilds the same lines in the window', () => {
  const b = C.createBuffer({ maxLines: 5 }); const win = {};
  const sync = () => C.applyDelta(win, b.flush(), 5);
  b.write('a\nb\nprog 1'); let d = b.flush(); assert.equal(d.from, 0); C.applyDelta(win, d, 5);
  b.write('\rprog 2'); d = b.flush(); assert.equal(d.from, 2); assert.equal(d.lines.length, 1); C.applyDelta(win, d, 5);
  assert.deepEqual(texts(win.lines), ['a', 'b', 'prog 2']);
  b.write('\nc\nd\ne\nf\n'); sync();
  assert.deepEqual(texts(win.lines), texts(b.lines())); assert.equal(win.base, b.dropped);
  b.write('g\n'); sync(); assert.deepEqual(texts(win.lines), texts(b.lines())); assert.equal(win.total, b.total);
  assert.equal(b.flush().lines.length, 0); // nothing changed since
});

test('a blank line is flushed too', () => {
  const b = C.createBuffer(); const win = {};
  b.write('a\n'); C.applyDelta(win, b.flush());
  b.write('\n'); C.applyDelta(win, b.flush());
  b.write('b\n'); C.applyDelta(win, b.flush());
  assert.deepEqual(texts(win.lines), ['a', '', 'b']);
});

test('text(from, to) gives plain lines without colour codes or trailing spaces, for Copy', () => {
  const b = C.createBuffer();
  b.write(`${E}[31merror${E}[0m   \nsecond\nthird\n`);
  assert.equal(b.text(0, 2), 'error\nsecond'); assert.equal(b.text(1, 3), 'second\nthird'); assert.equal(b.text(), 'error\nsecond\nthird');
  assert.ok(!/\u001b/.test(b.text()));
});

test('Send to chat: a fenced block, longer than any run of backticks inside it', () => {
  assert.equal(C.fence('boom\nat x.js:1'), '```\nboom\nat x.js:1\n```');
  const inner = C.fence('see:\n```js\ncode\n```\nend');
  assert.ok(inner.startsWith('````\n') && inner.endsWith('\n````')); // 4 backticks around a 3-backtick block
  assert.equal(C.fence('a `b` c', { cmd: 'npm test' }), 'Output of `npm test`:\n```\na `b` c\n```');
  assert.equal(C.fence('x\n\n\n'), '```\nx\n```'); // trailing blank lines are cut
});

test('the block goes into the message box after what is already typed', () => {
  assert.equal(C.addToDraft('', '```\nx\n```'), '```\nx\n```\n');
  assert.equal(C.addToDraft('Why does this fail?\n', '```\nx\n```'), 'Why does this fail?\n\n```\nx\n```\n');
});

test('history: no empty commands, no repeats in a row, newest last, at most 200', () => {
  let h = [];
  h = C.pushHistory(h, 'npm test'); h = C.pushHistory(h, '  '); h = C.pushHistory(h, 'npm test'); h = C.pushHistory(h, 'git status'); h = C.pushHistory(h, 'npm test');
  assert.deepEqual(h, ['npm test', 'git status', 'npm test']);
  for (let i = 0; i < 300; i += 1) h = C.pushHistory(h, 'cmd ' + i);
  assert.equal(h.length, 200); assert.equal(h[199], 'cmd 299'); assert.equal(h[0], 'cmd 100');
});

test('history: up and down walk the list and give back what you were typing', () => {
  const list = ['one', 'two', 'three'];
  let r = C.stepHistory(list, list.length, -1, 'half typed'); assert.deepEqual(r, { idx: 2, text: 'three', moved: true });
  r = C.stepHistory(list, r.idx, -1, 'half typed'); assert.equal(r.text, 'two');
  r = C.stepHistory(list, r.idx, -1, 'half typed'); assert.equal(r.text, 'one');
  r = C.stepHistory(list, r.idx, -1, 'half typed'); assert.equal(r.text, 'one'); assert.equal(r.moved, false); // the top: stays
  r = C.stepHistory(list, r.idx, +1, 'half typed'); assert.equal(r.text, 'two');
  r = C.stepHistory(list, 2, +1, 'half typed'); assert.deepEqual(r, { idx: 3, text: 'half typed', moved: true }); // past the end: your own line
  r = C.stepHistory(list, 3, +1, 'half typed'); assert.equal(r.moved, false);
  assert.equal(C.stepHistory([], 0, -1, 'x').text, 'x');
});
