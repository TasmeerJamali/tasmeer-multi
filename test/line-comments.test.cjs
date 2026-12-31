// No code behind a `//` in the middle of a line (Dec 31, 2026): it had swallowed code five times, once in the released voice typing, where
// the choice "Use Windows voice typing" did nothing. tools/line-comments.cjs looks through src, server and test.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const look = (...files) => spawnSync(process.execPath, [path.join(__dirname, '..', 'tools', 'line-comments.cjs'), ...files], { encoding: 'utf8', windowsHide: true });

test('it sees code behind a comment, and leaves words, strings, addresses and patterns alone', () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tm-lines-')), 'a.js');
  fs.writeFileSync(f, ["const a = one(); // the first of two const b = two(a);", "const c = 1; // two halves; the second (later) wins", "const u = 'https://example.com/a(b);';", 'const r = /[/]\\/x(y);/; go(r);', 'x(); // e.g. { id, name }', 'const t = `// not a comment ${a(1)}; b(2);`;'].join('\n'));
  const r = look(f); assert.equal(r.status, 1, r.stdout); assert.match(r.stdout, /a\.js:1: the first of two const b = two\(a\);/); assert.equal(r.stdout.trim().split('\n').length, 2, r.stdout);
});
test('nowhere in the app', () => { const r = look(); assert.equal(r.status, 0, r.stdout); });
