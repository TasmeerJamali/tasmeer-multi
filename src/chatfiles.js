// Which chat files there are, and which of them to look at again (Dec 22, 2026). Walking every chat folder and asking for every file's
// size took most of the app's own CPU: about 1,000 files, every 3 s, with a stall of up to 110 ms each time. Now the system says what
// changed (src/treewatch.js) and only those files are looked at, and the ones written lately: a program that keeps its file open, as
// Codex does, is reported late. Everything is walked again every 2 minutes in case something was missed, and always when the app itself
// changed something (history.list() with no `quick`). Where a tree cannot be watched (Linux) every look is a full one, as before.
const fs = require('fs');
const path = require('path');
const { watchTree } = require('./treewatch');

const FULL_MS = 2 * 60 * 1000; const LATELY_MS = 10 * 60 * 1000;
const isChat = (n) => n.endsWith('.jsonl');

// roots: [{ dir, engine, flags, flat }]   flat: <folder>/<chat>.jsonl only (Claude: deeper files are its helpers' logs); else at any depth (Codex)
function createChatFiles(roots, { now = Date.now, watch = watchTree } = {}) {
  let files = new Map(); // path -> root, in the order of a walk
  let trees = null; let missed = true; let fullAt = 0; let told = new Map(); // path -> 'rename' when something came or went there, else 'change'

  function under(root, dir, out) { // the chats inside a folder of this root
    let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const d of ents) { const p = path.join(dir, d.name); if (d.isDirectory()) { if (!root.flat) under(root, p, out); } else if (isChat(d.name)) out.push(p); }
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
      trees[i] = watch(root.dir, (name, type) => { if (name == null || told.size > 20000) { missed = true; return; } const p = path.join(root.dir, name); if (type === 'rename' || !told.has(p)) told.set(p, type || 'rename'); });
    });
    return roots.every((root, i) => (trees[i] ? trees[i].live() : !fs.existsSync(root.dir)));
  }
  const drop = (dir, keep, gone) => { for (const f of files.keys()) if (f.startsWith(dir + path.sep) && !keep.has(f)) { files.delete(f); gone.push(f); } };
  function take(p, type, look, gone) { // one thing the system told about
    const root = roots.find((r) => p.startsWith(r.dir + path.sep)); if (!root) return; const depth = path.relative(root.dir, p).split(path.sep).length;
    if (isChat(p) && (!root.flat || depth === 2)) { if (fs.existsSync(p)) { if (!files.has(p)) files.set(p, root); look.add(p); } else if (files.delete(p)) gone.push(p); return; }
    if (type !== 'rename' || (root.flat && depth !== 1)) return; // a folder that came, went or got another name: all that is in it
    let there = false; try { there = fs.lstatSync(p).isDirectory(); } catch { /* gone */ } const inside = []; if (there) under(root, p, inside);
    for (const f of inside) { if (!files.has(f)) files.set(f, root); look.add(f); } drop(p, new Set(inside), gone);
  }

  // { files, look, gone }   look: the files to ask the size of (null: all of them); gone: files that left since the last look
  function next({ quick = false, writtenAt = () => 0 } = {}) {
    const following = quick && trees && follow();
    if (!following || missed || now() - fullAt >= FULL_MS) {
      told = new Map(); fullAt = now(); missed = quick && !follow(); // first the watch, then the walk: nothing falls between
      files = walk(); return { files, look: null, gone: [] };
    }
    const look = new Set(); const gone = []; const t = told; told = new Map(); for (const [p, type] of t) take(p, type, look, gone);
    const since = now() - LATELY_MS; for (const f of files.keys()) if (writtenAt(f) > since) look.add(f);
    return { files, look, gone };
  }
  return { next, walk, close() { for (const t of trees || []) if (t) t.close(); trees = null; missed = true; }, drop(f) { files.delete(f); } };
}
module.exports = { createChatFiles, FULL_MS, LATELY_MS };
