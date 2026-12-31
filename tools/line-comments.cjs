// A `//` comment in the middle of a dense line swallows the code after it (it happened four times by Dec 31, 2026, always found late or by
// luck). This lists every line whose comment holds what looks like code. usage: node tools/line-comments.cjs [files...]; ends with 1 if any.
const fs = require('fs'); const path = require('path'); const root = path.join(__dirname, '..');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === 'node_modules' ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : /\.(c?js)$/.test(e.name) ? [path.join(d, e.name)] : []));
const files = process.argv.length > 2 ? process.argv.slice(2) : ['src', 'server', 'test'].flatMap((d) => walk(path.join(root, d)));
// the place where a comment begins on a line, outside strings, patterns and templates; -1 without one. Lines inside a template are skipped.
function commentAt(line, state) {
  let q = state.q; for (let i = 0; i < line.length; i += 1) {
    const c = line[i]; if (q) { if (c === '\\') { i += 1; continue; } if (q === '`' && c === '$' && line[i + 1] === '{') { state.deep.push('`'); q = ''; i += 1; continue; } if (c === q) q = ''; continue; }
    if (c === '}' && state.deep.length && !state.open) { q = state.deep.pop(); continue; } if (c === '{' && state.deep.length) state.open += 1; if (c === '}' && state.open) { state.open -= 1; continue; }
    if (c === "'" || c === '"' || c === '`') { q = c; continue; } if (c === '/' && line[i + 1] === '*') { const e = line.indexOf('*/', i + 2); if (e < 0) return -1; i = e + 1; continue; } if (c === '/' && line[i + 1] === '/') { state.q = ''; return i; }
    if (c === '/' && /(^|[=(,:[!&|?{};+\n]|return|typeof|=>)\s*$/.test(line.slice(0, i))) { let k = i + 1; let set = false; for (; k < line.length; k += 1) { if (line[k] === '\\') { k += 1; continue; } if (line[k] === '[') set = true; else if (line[k] === ']') set = false; else if (line[k] === '/' && !set) break; } i = k; }
  } state.q = q === '`' ? '`' : ''; return -1;
}
const CODE = (t) => /[;{}]\s*$/.test(t) && t.includes(';') && /[=(]/.test(t) && /[;)}\]'"`]\s*[;{}]?\s*$/.test(t); let bad = 0; // words end with a full stop or a bracket, code with ; or a brace, and has a ; in it
for (const f of files) { const state = { q: '', deep: [], open: 0 }; fs.readFileSync(f, 'utf8').split(/\r?\n/).forEach((l, n) => { const at = commentAt(l, state); if (at <= 0 || !l.slice(0, at).trim()) return; const t = l.slice(at + 2); if (!CODE(t)) return; bad += 1; console.log(`${path.relative(root, f)}:${n + 1}: ${t.trim().slice(0, 160)}`); }); }
console.log(bad ? `${bad} to look at` : 'no code behind a comment'); process.exit(bad ? 1 : 0);
