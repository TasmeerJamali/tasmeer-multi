// Talk to type, getting it (Dec 30, 2026). The engine (transcribe.cpp, MIT) and the speech model are not part of this app: they come once, the
// first time someone talks, into <data folder>/talk, and "Remove" takes them away again. So the app stays small for everyone who types.
// Every part is pinned: its address, its size and its checksum stand below, and a file that is not exactly that is thrown away. A stopped
// download goes on where it was. No Electron in here; the tests hand in their own parts and a server of their own.
//   <data>/talk/lib/node_modules/...   the engine and its small bridge to Node (the npm packages as they are)
//   <data>/talk/model.gguf, vad.gguf   the speech model, the voice detector
//   <data>/talk/voice.wav             a voice to try it with, once (tried.json: how that went on this PC)
//   <data>/talk/english.txt            ordinary English words, so a name is told from a word (src/dictation/words.js)
//   <data>/talk/kit.json               which parts are in, by checksum
const fs = require('fs'); const path = require('path'); const crypto = require('crypto'); const zlib = require('zlib');

const NPM = 'https://registry.npmjs.org/'; const HF = 'https://huggingface.co/handy-computer/';
const PARTS = [
  { npm: 'transcribe-cpp', url: NPM + 'transcribe-cpp/-/transcribe-cpp-0.6.0.tgz', size: 63766, sum: 'sha512-tWm0W3i+Z6momq8xEV303TdD2tUCfg7OCeZBZ/C3X/8YmQVE7ncjYkwFtYNAuigrT7/uOQQp7NP5A76VKZn0HQ==' },
  { npm: 'koffi', url: NPM + 'koffi/-/koffi-3.6.0.tgz', size: 326180, sum: 'sha512-/XMdQTtOu0mpgdad0eqonOwQu5kQQHWvI3xJVdZWdFyMyMnW/GbkFNwJvnG+ClIOBeUUTv6kclONv5HmiJbEwg==' },
  { npm: '@koromix/koffi-win32-x64', url: NPM + '@koromix/koffi-win32-x64/-/koffi-win32-x64-3.6.0.tgz', size: 459525, sum: 'sha512-7LKIaW2BZ28Iy/0WbN0jCZrrAfmJgZ60JNVYcmCPx/bChnZ7Md1ZDCgamhP0GvW70tVlU2yBw9LF3AT9Y7kDUw==' },
  { npm: '@transcribe-cpp/win32-x64-cpu-vulkan', url: NPM + '@transcribe-cpp/win32-x64-cpu-vulkan/-/win32-x64-cpu-vulkan-0.6.0.tgz', size: 18226725, sum: 'sha512-G9em/adZI7z/vvYcU1253b3qe2QaXvbKC9qqJCrAtXMFAEtAY/PFRdA64jIkiMETWamQ69FDDjhf9bfb9fQ51g==' },
  { file: 'english.txt', words: [10, 20, 35, 40, 50].map((n) => `english-words-${n}.json`), url: NPM + 'wordlist-english/-/wordlist-english-1.2.1.tgz', size: 413959, sum: 'sha512-vaiQQiu95UeON0WZFtiTrWfZmIiUd2rhrhMCBeEzwq3oTVzHCX8naGCqv/smSspE9kH2sN+E8lZyV0JZjqSzGw==' },
  { file: 'vad.gguf', url: HF + 'silero-vad-v6.2-gguf/resolve/a9b2d61c20ae4ddf3644edb34969e8185a485448/silero-vad-v6.2-F32.gguf', size: 1241056, sum: 'sha256-0d871a800c420fdd5d1b17a3aea4296d1c39608f0ff4a9295eb76457eb1c88e6' },
  { file: 'voice.wav', url: 'https://raw.githubusercontent.com/handy-computer/transcribe.cpp/785fe3e3a40db8889e82d3800de93446ec7a1d4d/samples/jfk.wav', size: 352078, sum: 'sha256-59dfb9a4acb36fe2a2affc14bacbee2920ff435cb13cc314a08c13f66ba7860e' }, // eleven seconds of John F. Kennedy, 1961, public domain: getting ready with a real voice, and whether the right words come out
  { file: 'model.gguf', url: HF + 'cohere-transcribe-2.0-nano-gguf/resolve/e964315c3683c5c767418452ccce0819f455ac11/cohere-transcribe-2.0-nano-Q4_K_M.gguf', size: 334728224, sum: 'sha256-96685bb54510d43e6cd7c729d02931a232466721cc4de3cec5d5d4f3438bcf81' }, // the 4-bit file: 545 errors in 5,079 words of accented English, the 8-bit one (528 MB) 546
];
const supported = () => process.platform === 'win32' && process.arch === 'x64';

const stopped = () => Object.assign(new Error('Stopped.'), { stopped: true });
const rm = (p) => fs.rmSync(p, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
const pause = (ms, signal) => new Promise((r) => { const t = setTimeout(r, ms); if (signal) signal.addEventListener('abort', () => { clearTimeout(t); r(); }, { once: true }); });
async function sumOf(file, like) {
  const kind = like.startsWith('sha512') ? 'sha512' : 'sha256'; const h = crypto.createHash(kind); for await (const c of fs.createReadStream(file, { highWaterMark: 1 << 20 })) h.update(c);
  return `${kind}-${h.digest(kind === 'sha512' ? 'base64' : 'hex')}`;
}

// One file, in pieces, several at once (one connection alone is often held back), each tried again when the line drops. Beside the unfinished
// file lies a map of the pieces that are in, so a stopped download goes on there.
async function fetchFile(url, to, { size, sum, onBytes = () => {}, signal, piece = 4 << 20, conns = 8, tries = 6, wait = 700 }) {
  const part = `${to}.part`; const map = `${to}.map`; const n = Math.ceil(size / piece); let have = Buffer.alloc(n);
  try { const m = fs.readFileSync(map); if (m.length === n && fs.statSync(part).size <= size) have = m; } catch { /* from the start */ }
  const fd = await fs.promises.open(part, have.includes(1) ? 'r+' : 'w'); const len = (i) => Math.min(size, (i + 1) * piece) - i * piece;
  let done = 0; for (let i = 0; i < n; i += 1) if (have[i]) done += len(i); if (done) onBytes(done);
  const todo = []; for (let i = 0; i < n; i += 1) if (!have[i]) todo.push(i); let whole = false; let failed = null; const over = () => failed || whole || (signal && signal.aborted);
  const one = async (i) => {
    for (let k = 1; !over(); k += 1) {
      const quit = new AbortController(); const end = () => quit.abort(); if (signal) signal.addEventListener('abort', end, { once: true }); let late = setTimeout(end, 30000);
      try {
        const r = await fetch(url, { headers: { range: `bytes=${i * piece}-${i * piece + len(i) - 1}` }, signal: quit.signal }); if (r.status !== 206 && r.status !== 200) throw new Error(`the server said ${r.status}`);
        if (r.status === 200 && n > 1) { if (whole) { end(); return; } whole = true; let at = 0; for await (const c of r.body) { clearTimeout(late); late = setTimeout(end, 30000); await fd.write(c, 0, c.length, at); at += c.length; onBytes(Math.min(at, size)); } if (at !== size) throw new Error('the file ended early'); done = size; return; } // it knows no pieces: all of it, in one go
        const got = []; let sofar = 0; for await (const c of r.body) { clearTimeout(late); late = setTimeout(end, 30000); got.push(c); sofar += c.length; } if (sofar !== len(i)) throw new Error('a piece ended early');
        await fd.write(Buffer.concat(got), 0, sofar, i * piece); have[i] = 1; fs.writeFileSync(map, have); done += sofar; onBytes(done); return;
      } catch (e) { if (signal && signal.aborted) return; whole = false; if (k >= tries) { failed = failed || e; return; } await pause(wait * k, signal); } finally { clearTimeout(late); if (signal) signal.removeEventListener('abort', end); }
    }
  };
  try { await Promise.all(Array.from({ length: Math.min(conns, todo.length) }, async () => { while (todo.length && !over()) await one(todo.shift()); })); } finally { await fd.close(); }
  if (done !== size) { if (signal && signal.aborted) throw stopped(); throw Object.assign(new Error(`No connection (${(failed && ((failed.cause && failed.cause.code) || failed.message)) || 'it stopped'}). What is already here is kept: try again in a moment.`), { offline: true }); }
  if ((await sumOf(part, sum)) !== sum) { rm(part); rm(map); throw new Error('What came is not the file we know (its checksum is another one), so it was thrown away. Try again.'); }
  rm(map); rm(to); fs.renameSync(part, to);
}

// An npm package (.tgz) into a folder: plain files only, never outside of it.
function untar(tgz, dir) {
  const b = zlib.gunzipSync(tgz); const root = path.resolve(dir); const str = (at, n) => { const s = b.toString('utf8', at, at + n); const z = s.indexOf('\0'); return z < 0 ? s : s.slice(0, z); }; let long = '';
  for (let p = 0; p + 512 <= b.length && b[p]; ) {
    const size = parseInt(str(p + 124, 12).trim() || '0', 8); const type = String.fromCharCode(b[p + 156] || 48); const pre = str(p + 257, 5) === 'ustar' ? str(p + 345, 155) : ''; const name = long || (pre ? `${pre}/` : '') + str(p, 100); const at = p + 512; p = at + Math.ceil(size / 512) * 512;
    if (type === 'x') { const m = /(?:^|\n)\d+ path=([^\n]+)\n/.exec(b.toString('utf8', at, at + size)); long = m ? m[1] : ''; continue; } if (type === 'L') { long = str(at, size); continue; } long = '';
    if (type !== '0') continue; const to = path.resolve(root, name.split('/').slice(1).join('/')); if (to === root || !to.startsWith(root + path.sep)) continue;
    fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, b.subarray(at, at + size));
  }
}

const freeOn = (dir) => { try { const s = fs.statfsSync(dir); return s.bavail * s.bsize; } catch { return Infinity; } };
const gb = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : `${Math.round(n / 1e6)} MB`);

function createKit({ dir, parts = PARTS, room = freeOn, piece, conns, wait }) {
  const at = (...p) => path.join(dir, ...p); const list = at('kit.json'); const bytes = parts.reduce((n, p) => n + p.size, 0); let going = null; let quit = null;
  const inside = () => { try { return JSON.parse(fs.readFileSync(list, 'utf8')).parts || {}; } catch { return {}; } }; const nameOf = (p) => p.npm || p.file; const place = (p) => (p.npm ? at('lib', 'node_modules', ...p.npm.split('/'), 'package.json') : at(p.file));
  const isIn = (p, l) => { try { return l[nameOf(p)] === p.sum && (p.npm || p.words ? fs.existsSync(place(p)) : fs.statSync(place(p)).size === p.size); } catch { return false; } };
  const have = () => { const l = inside(); return parts.every((p) => isIn(p, l)); };
  async function run(onStep) {
    quit = new AbortController(); const l = inside(); const need = parts.filter((p) => !isIn(p, l)); const left = need.reduce((n, p) => n + p.size, 0); let before = bytes - left; const say = (n) => onStep.forEach((f) => f({ done: Math.min(bytes, n), total: bytes })); if (!need.length) return;
    fs.mkdirSync(dir, { recursive: true }); const free = room(dir); if (free < left * 1.15) throw new Error(`Talking to type needs ${gb(left * 1.15)} free on this drive, and only ${gb(free)} is.`);
    for (const p of need) {
      if (p.file && !p.words && fs.existsSync(place(p)) && fs.statSync(place(p)).size === p.size && (await sumOf(place(p), p.sum)) === p.sum) { l[nameOf(p)] = p.sum; fs.writeFileSync(list, JSON.stringify({ parts: l }, null, 1)); before += p.size; say(before); continue; } // it lies there already (copied from another PC, or the list was lost)
      const tmp = at(`${nameOf(p).replace(/[^\w.-]/g, '_')}${p.npm || p.words ? '.tgz' : ''}`); await fetchFile(p.url, tmp, { size: p.size, sum: p.sum, signal: quit.signal, onBytes: (n) => say(before + n), ...(piece ? { piece } : {}), ...(conns ? { conns } : {}), ...(wait ? { wait } : {}) });
      if (p.npm) { const to = path.dirname(place(p)); rm(to); untar(fs.readFileSync(tmp), to); rm(tmp); } else if (p.words) { const u = at('words.tmp'); untar(fs.readFileSync(tmp), u); const all = new Set(); for (const f of p.words) for (const w of JSON.parse(fs.readFileSync(path.join(u, f), 'utf8'))) all.add(w); fs.writeFileSync(place(p), [...all].join('\n')); rm(u); rm(tmp); }
      l[nameOf(p)] = p.sum; fs.writeFileSync(list, JSON.stringify({ parts: l }, null, 1)); before += p.size; say(before);
    }
  }
  const steps = [];
  return {
    bytes, have, path: at, dir,
    // Fetches what is missing. Asked twice at once, it is one download with two listeners.
    get(onStep) { if (onStep) steps.push(onStep); if (!going) going = run(steps).finally(() => { going = null; quit = null; steps.length = 0; }); return going; },
    getting: () => !!going, stop() { if (quit) quit.abort(); }, remove() { if (quit) quit.abort(); rm(dir); },
  };
}
module.exports = { createKit, fetchFile, untar, PARTS, supported, gb };
