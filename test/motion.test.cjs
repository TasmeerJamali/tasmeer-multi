// The endless motions, drawn in steps (Dec 22, 2026; tools/motion-steps.cjs writes src/ui/motion.css): the same names, the same curves as the
// smooth ones in app.css, never more than about a pixel a step, and the file is what the tool writes today.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const M = require('../tools/motion-steps.cjs');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', ...f.split('/')), 'utf8').replace(/\r\n/g, '\n');
const css = read('ui/motion.css'); const app = read('app.css');
const frames = (name) => { const m = new RegExp(`@keyframes ${name} \\{ (.*) \\}\\n`).exec(css); assert.ok(m, name); return [...m[1].matchAll(/([\d.]+)% \{ ([^}]*) \}/g)].map((x) => ({ at: Number(x[1]) / 100, scale: Number((/scaleY?\(([\d.]+)\)/.exec(x[2]) || [])[1]), opacity: Number((/opacity: ([\d.]+)/.exec(x[2]) || [])[1]), text: x[2] })); };

test('the stylesheet is what the tool writes, and the page loads it after app.css', () => {
  assert.equal(css, M.build()); const html = read('app.html'); assert.ok(html.indexOf('href="ui/motion.css"') > html.indexOf('href="app.css"') && html.indexOf('href="ui/motion.css"') > html.indexOf('href="ui/brand.css"'));
});

test('each step lies on the smooth curve, and no step moves more than a pixel', () => {
  const go = M.there(M.inOut); const out = M.bezier(0.23, 1, 0.32, 1); assert.match(app, /--ease-out: cubic-bezier\(\.23, 1, \.32, 1\)/);
  for (const [name, a, b, size, curve, smooth] of [['eq', 0.28, 1, 11, go, /@keyframes eq \{ 0%, 100% \{ transform: scaleY\(\.28\); \} 50% \{ transform: scaleY\(1\); \} \}/], ['lm-breathe', 0.82, 1, 9, go, /@keyframes lm-breathe \{ 0%, 100% \{ transform: scale\(\.82\); \} 50% \{ transform: scale\(1\); \} \}/], ['lm-breathe-d', 0.78, 0.96, 9, go, /@keyframes lm-breathe-d \{ 0%, 100% \{ transform: rotate\(45deg\) scale\(\.78\); \} 50% \{ transform: rotate\(45deg\) scale\(\.96\); \} \}/],
    ['lm-ring', 1, 2.4, 9 / 2, out, /@keyframes lm-ring \{ 0% \{ transform: scale\(1\); opacity: \.55; \} 100% \{ transform: scale\(2\.4\); opacity: 0; \} \}/], ['ag-pulse', 0.8, 1, 6, go, /@keyframes ag-pulse \{ 0%, 100% \{ opacity: \.35; transform: scale\(\.8\); \} 50% \{ opacity: 1; transform: scale\(1\); \} \}/]]) {
    assert.match(app, smooth, 'the smooth one this was made from: ' + name); const f = frames(name); const n = f.length - 1; let most = 0;
    f.slice(0, n).forEach((k, i) => { assert.ok(Math.abs(k.at - i / n) < 1e-4, name); assert.ok(Math.abs(k.scale - (a + (b - a) * curve((i + 0.5) / n))) < 1e-3, `${name} at step ${i}`); if (i) most = Math.max(most, Math.abs(k.scale - f[i - 1].scale) * size); });
    assert.ok(most <= 1.05, `${name}: ${most.toFixed(2)} px in one step`);
  }
});

test('the speeds stay in app.css, and no steps where motion is switched off', () => {
  for (const s of ['.eq i {', '.live-mark .lm-core {', '.live-mark .lm-ring {', '.ag-pulse {', '.seat.busy .seat-busy {', '.icon-btn.spinning .ic {', '.ag-spin {']) assert.ok(app.includes(s), s); assert.ok(!/animation:|animation-name|animation-duration/.test(css), 'only how a motion is drawn, never whether or how fast');
});
