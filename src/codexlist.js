// The chats ChatGPT shows, asked from Codex itself (Dec 26, 2026; Tasmeer: "chatgpt and multi chats are not syncing"). The chat files say
// what was said and when, and they are read as ever (src/history.js). What they do not say is in Codex's own index: which chats you
// archived there, their names, and the chats Codex has packed (a file nobody used for a while becomes .jsonl.zst). `thread/list` of its app
// server gives exactly the list ChatGPT shows, from the index alone, without opening a chat: 0.2 s and a quarter second of CPU with 21
// chats (measured on 0.180.0). It is asked at the start, and again only when Codex's own files changed; the last answer is kept for the
// next start. Without Codex, or when it does not answer, the list is what the files say, as before.
const fs = require('fs');
const path = require('path');

const PAGES = 10; const PAGE = 100;
const plainPath = (p) => String(p || '').replace(/^\\\\\?\\/, ''); // Windows' long form of a path, \\?\C:\...

// dir: Codex's folder; file: where the last answer is kept; ask(steps): one talk with `codex app-server` (src/sidechat.js appServer)
function createCodexList({ dir, file, ask, now = Date.now, log = () => {} }) {
  let known = load(); let work = null; let askedAt = 0; let seen = null; // seen: how Codex's files stood after the last answer

  function load() {
    try { const j = JSON.parse(fs.readFileSync(file, 'utf8')); return j && j.v === 1 && Array.isArray(j.threads) ? { at: Number(j.at) || 0, threads: new Map(j.threads.map((t) => [t.id, t])) } : null; } catch { return null; }
  }
  function keep() { try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify({ v: 1, at: known.at, threads: [...known.threads.values()] })); fs.renameSync(file + '.tmp', file); } catch { /* the next answer */ } }
  // its index and its list of names, by size and time. '' : there is no Codex here
  function stamp() {
    let names = []; try { names = fs.readdirSync(dir); } catch { return ''; }
    return names.filter((n) => /^state_\d+\.sqlite(-wal)?$/.test(n) || n === 'session_index.jsonl').map((n) => { try { const s = fs.statSync(path.join(dir, n)); return `${n}:${s.size}:${s.mtimeMs}`; } catch { return n; } }).join('|');
  }
  const clean = (t) => ({ id: String(t.id), name: String(t.name || ''), cwd: plainPath(t.cwd), path: plainPath(t.path), at: (Number(t.recencyAt) || Number(t.updatedAt) || 0) * 1000, preview: String(t.preview || '').slice(0, 300) });
  async function refresh() {
    askedAt = now(); const at = now();
    const page = (cursor) => ({ method: 'thread/list', params: { limit: PAGE, sortKey: 'updated_at', useStateDbOnly: true, modelProviders: [], ...(cursor ? { cursor } : {}) } });
    const steps = Array.from({ length: PAGES + 1 }, (_x, i) => (got) => { const last = got[i - 1]; return i && (i === PAGES || !last || !last.nextCursor) ? { done: { pages: got } } : page(last && last.nextCursor); });
    let r; try { r = await ask(steps); } catch (e) { r = { error: String((e && e.message) || e) }; }
    seen = stamp(); // our own question touches Codex's files too: that is not news
    const pages = r && Array.isArray(r.pages) ? r.pages : null; if (!pages || pages.some((p) => !Array.isArray(p.data))) { log('Codex chat list: ' + ((r && r.error) || 'no answer')); return false; }
    known = { at, threads: new Map(pages.flatMap((p) => p.data).filter((t) => t && t.id && !t.parentThreadId).map((t) => [String(t.id), clean(t)])) }; keep(); return true;
  }
  // Is there something new to ask about? minMs: not sooner than this after the last question. -> true when there is a new answer
  function look({ minMs = 60000 } = {}) {
    if (work) return work; if (askedAt && now() - askedAt < minMs) return Promise.resolve(false); const s = stamp(); if (!s || (seen !== null && s === seen)) return Promise.resolve(false);
    work = refresh().finally(() => { work = null; }); return work;
  }
  return { known: () => known, look };
}
module.exports = { createCodexList };
