// Which chat files there are (Dec 22, 2026). Searching every chat folder for them, every 3 s, was the dearest part of a check in which
// nothing had happened (11 ms of 14, with 70 chats in 90 folders). Now the system says when one comes, goes or gets another name
// (src/treewatch.js). How long each file is and when it was written is still asked every time (half a ms for all): a program that keeps
// its file open while it writes, as Codex does, is told about only when it closes it. The folders are searched again every 2 minutes in
// case something was missed, and always when the app itself changed something (history.list() with no `quick`). Where a tree cannot be
// watched (Linux) they are searched every time, as before.
const fs = require('fs');
const path = require('path');
const { watchTree } = require('./treewatch');

const FULL_MS = 2 * 60 * 1000;
const isChat = (n, root) => n.endsWith('.jsonl') || (!!root.packed && n.endsWith('.jsonl.zst')); // packed: Codex packs chats nobody used for a while (Dec 26, 2026)

// roots: [{ dir, engine, flags, flat, packed }]   flat: <folder>/<chat>.jsonl only (Claude: deeper files are its helpers' logs); else at any depth (Codex)
function createChatFiles(roots, { now = Date.now, watch = watchTree } = {}) {
  let files = new Map(); // path -> root, in the order of a walk
  let trees = null; let missed = true; let fullAt = 0; let told = new Set(); // the paths where something came or went

  function under(root, dir, out) { // the chats inside a folder of this root
    let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const d of ents) { const p = path.join(dir, d.name); if (d.isDirectory()) { if (!root.flat) under(root, p, out); } else if (isChat(d.name, root)) out.push(p); }
  }
  function walk() {
    const all = new Map();
    for (const root of roots) {
      if (!root.flat) { const out = []; under(root, root.dir, out); for (const p of out) all.set(p, root); continue; }
      let ents = []; try { ents = fs.readdirSync(root.dir, { withFileTypes: true }); } catch { continue; }
      for (const d of ents) if (d.isDirectory()) { const out = []; under(root, path.join(root.dir, d.name), out); for (const p of out) all.set(p, root); }
    }
    return all;
  }
  function follow() { // one watch for each root that is there; false: this system cannot. A watch that only starts now knows nothing of what is in there already: walk once more
    if (!trees) trees = roots.map(() => null);
    roots.forEach((root, i) => {
      if (trees[i] && trees[i].live()) return; if (!fs.existsSync(root.dir)) { trees[i] = null; return; } missed = true;
      trees[i] = watch(root.dir, (name, type) => { if (name == null || told.size > 20000) missed = true; else if (type === 'rename') told.add(path.join(root.dir, name)); });
    });
    return roots.every((root, i) => (trees[i] ? trees[i].live() : !fs.existsSync(root.dir)));
  }
  function take(p) { // something came, went or got another name there: a chat, or a folder with all that is in it
    const root = roots.find((r) => p.startsWith(r.dir + path.sep)); if (!root) return; const depth = path.relative(root.dir, p).split(path.sep).length;
    if (isChat(p, root) && (!root.flat || depth === 2)) { if (!fs.existsSync(p)) files.delete(p); else if (!files.has(p)) files.set(p, root); return; }
    if (root.flat && depth !== 1) return;
    let there = false; try { there = fs.lstatSync(p).isDirectory(); } catch { /* gone */ } const inside = []; if (there) under(root, p, inside);
    const keep = new Set(inside); for (const f of files.keys()) if (f.startsWith(p + path.sep) && !keep.has(f)) files.delete(f); for (const f of inside) if (!files.has(f)) files.set(f, root);
  }

  // every chat file there is now: path -> its root
  function next({ quick = false } = {}) {
    const following = quick && trees && follow();
    if (following && !missed && now() - fullAt < FULL_MS) { const t = told; told = new Set(); for (const p of t) take(p); return files; }
    told = new Set(); fullAt = now(); missed = quick && !follow(); // first the watch, then the walk: nothing falls between
    files = walk(); return files;
  }
  return { next, walk, close() { for (const t of trees || []) if (t) t.close(); trees = null; missed = true; } };
}
module.exports = { createChatFiles, FULL_MS };
