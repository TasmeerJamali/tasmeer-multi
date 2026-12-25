// Chats Codex has packed (Dec 26, 2026): a chat nobody used for a while goes from rollout-....jsonl to rollout-....jsonl.zst. ChatGPT still
// lists it, and unpacks it when you go on in it. To read one here it is unpacked into a copy of ours, in the app's data folder; Codex's own
// file is never touched. Only the few copies used last are kept, because such a chat can be hundreds of MB. The unpacking is done by the
// Node on this computer (src/unpack-child.cjs), like the search: the one inside Electron cannot do it.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const CHILD = path.join(__dirname, 'unpack-child.cjs');
const freeOn = (dir) => { const s = fs.statfsSync(dir); return s.bavail * s.bsize; };

function createPacked({ dir, nodeExe, keep = 3, free = freeOn }) {
  const busy = new Map();
  const nameOf = (zst, st) => path.join(dir, `${path.basename(zst).replace(/\.jsonl\.zst$/, '')}-${st.size}-${Math.round(st.mtimeMs)}.jsonl`); // a file packed again later has another copy
  function copyOf(zst) { try { const f = nameOf(zst, fs.statSync(zst)); return fs.existsSync(f) ? f : null; } catch { return null; } }
  function tidy(last) { // the copies used longest ago go
    let all = []; try { all = fs.readdirSync(dir).map((n) => path.join(dir, n)); } catch { return; }
    const by = all.filter((f) => f !== last).map((f) => { try { return [f, fs.statSync(f).mtimeMs]; } catch { return [f, 0]; } }).sort((a, b) => b[1] - a[1]);
    for (const [f] of [...by.filter(([x]) => !x.endsWith('.jsonl')), ...by.filter(([x]) => x.endsWith('.jsonl')).slice(Math.max(0, keep - 1))]) { try { fs.rmSync(f, { force: true }); } catch { /* open somewhere: next time */ } }
  }
  async function unpack(zst) {
    let st; try { st = fs.statSync(zst); fs.mkdirSync(dir, { recursive: true }); } catch (e) { return { error: 'This older chat could not be unpacked: ' + e.message }; }
    const out = nameOf(zst, st); const need = st.size * 8 + 300e6; try { if (free(dir) < need) return { error: `There is not enough room on this disk to unpack this older chat: it may need ${Math.ceil(need / 1e6)} MB.` }; } catch { /* not known: try */ }
    const r = await new Promise((resolve) => {
      let err = ''; const c = spawn(nodeExe(), [CHILD, zst, out], { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
      c.on('error', () => resolve('node')); c.stderr.on('data', (d) => { err = (err + d).slice(-400); }); c.on('close', (code) => resolve(code === 0 ? '' : code === 3 ? 'node' : err.trim() || 'it ended with ' + code));
    });
    if (r) return { error: r === 'node' ? 'ChatGPT has packed this older chat. To read it here, this computer needs Node.js 22.15 or newer. Or open it once in ChatGPT.' : 'This older chat could not be unpacked: ' + r };
    tidy(out); return { file: out };
  }
  // -> { file } the copy, or { error } in plain words
  function open(zst) {
    const have = copyOf(zst); if (have) { try { const t = new Date(); fs.utimesSync(have, t, t); } catch { /* only for the order */ } return Promise.resolve({ file: have }); }
    if (!busy.has(zst)) busy.set(zst, unpack(zst).finally(() => busy.delete(zst))); return busy.get(zst);
  }
  return { open, copyOf };
}
module.exports = { createPacked };
