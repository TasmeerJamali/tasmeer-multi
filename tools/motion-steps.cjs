// Writes src/ui/motion.css: the endless motions of the window (the working bars, the busy ring, the breathing mark, the helpers' dots) with
// exactly the same curves and speeds as in app.css, but drawn only when they have really moved (Dec 22, 2026). A 120 Hz screen drew them
// 120 times a second, for moves of an eighth of a pixel: about a quarter of a CPU core, all the time a chat worked. Now each motion
// follows its curve in steps of at most one pixel: 30 a second, and 60 for the rings, whose rim moves faster. (Not started on one exact
// clock through the Web Animations API: tried, and Chromium then drew the rings on the page's own thread, three times the cost.)
//                                                                                              usage: node tools/motion-steps.cjs
const fs = require('fs'); const path = require('path');
const bezier = (x1, y1, x2, y2) => (x) => { const at = (t, a, b) => 3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t; let lo = 0; let hi = 1; for (let i = 0; i < 60; i += 1) { const m = (lo + hi) / 2; if (at(m, x1, x2) < x) lo = m; else hi = m; } return at((lo + hi) / 2, y1, y2); };
const inOut = bezier(0.42, 0, 0.58, 1); // ease-in-out
const num = (x, d = 4) => String(Number(x.toFixed(d)));
const mix = (a, b, e) => a + (b - a) * e;
const there = (e) => (p) => (p < 0.5 ? e(p * 2) : 1 - e(p * 2 - 1)); // out and back, each half with its own curve, as "0%, 100% {} 50% {}" does
function stepped(name, ms, perSecond, frame) { // frame(p): the declarations at p (0 to 1) of the way; each step shows the middle of its time
  const n = Math.round((ms / 1000) * perSecond); const out = []; for (let i = 0; i < n; i += 1) out.push(`${num((i / n) * 100, 3)}% { ${frame((i + 0.5) / n)} }`);
  return `@keyframes ${name} { ${out.join(' ')} 100% { ${frame(0.5 / n)} } }`;
}
function build() {
  const go = there(inOut); const easeOut = bezier(0.23, 1, 0.32, 1); // --ease-out in app.css
  return `/* Written by tools/motion-steps.cjs: change that, not this. The endless motions of app.css, with the same names, curves and speeds, drawn
   only when they have moved (at most a pixel a step), not 120 times a second on a 120 Hz screen (Dec 22, 2026). */
.eq i, .live-mark .lm-core, .live-mark .lm-ring, .ag-pulse { animation-timing-function: step-end; }
.seat.busy .seat-busy { animation-timing-function: steps(66); } .icon-btn.spinning .ic { animation-timing-function: steps(54); } .ag-spin { animation-timing-function: steps(27); }
${stepped('eq', 900, 30, (p) => `transform: scaleY(${num(mix(0.28, 1, go(p)))});`)}
${stepped('lm-breathe', 1600, 30, (p) => `transform: scale(${num(mix(0.82, 1, go(p)))});`)}
${stepped('lm-breathe-d', 1600, 30, (p) => `transform: rotate(45deg) scale(${num(mix(0.78, 0.96, go(p)))});`)}
${stepped('lm-ring', 1600, 30, (p) => `transform: scale(${num(mix(1, 2.4, easeOut(p)))}); opacity: ${num(mix(0.55, 0, easeOut(p)))};`)}
${stepped('ag-pulse', 1600, 30, (p) => `opacity: ${num(mix(0.35, 1, go(p)))}; transform: scale(${num(mix(0.8, 1, go(p)))});`)}
`;
}
module.exports = { build, bezier, stepped, inOut, there };
if (require.main === module) { const f = path.join(__dirname, '..', 'src', 'ui', 'motion.css'); fs.writeFileSync(f, build()); console.log(f + ', ' + Math.round(fs.statSync(f).size / 1024) + ' KB'); }
