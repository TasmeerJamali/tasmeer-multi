// The chats ChatGPT shows, asked from Codex itself (Dec 26, 2026; Tasmeer: "chatgpt and multi chats are not syncing"). The chat files say
// what was said and when, and they are read as ever (src/history.js). What they do not say is in Codex's own index: their names, which ones
// you archived there, and the chats Codex has packed (a file nobody used for a while becomes .jsonl.zst). `thread/list` of its app server
// gives exactly the list ChatGPT shows, from the index alone, without opening a chat: 0.2 s and a quarter second of CPU with 21 chats
// (measured on 0.180.0). It is asked at the start, and again only when Codex's own files changed; the last answer is kept for the next
// start. Without Codex, or when it does not answer, the list is what the files say, as before.
const fs = require('fs');
const path = require('path');

const PAGES = 10; const PAGE = 100; const SINGLES = 20; // pages of chats, open or archived; chats asked about one by one
const KINDS = ['cli', 'vscode', 'exec', 'appServer', 'unknown']; // every kind but the helpers a chat starts for itself; ChatGPT shows cli and vscode
const plainPath = (p) => String(p || '').replace(/^\\\\\?\\/, ''); // Windows' long form of a path, \\?\C:\...
const there = (f) => { try { return fs.existsSync(f); } catch { return false; } };

// dir: Codex's folder; file: where the last answer is kept; ask(steps): one talk with `codex app-server` (src/sidechat.js appServer);
// others(): the ids of ChatGPT's chats we have a file of
function createCodexList({ dir, file, ask, others = () => [], now = Date.now, log = () => {} }) {
  let known = load(); let work = null; let askedAt = 0; let seen = null; // seen: how Codex's files stood after the last answer

  // { at, threads: Map id -> { id, name, cwd, path, at, preview, archived?, started? } }   started: by a program, not in ChatGPT
  function load() {
    try { const j = JSON.parse(fs.readFileSync(file, 'utf8')); return j && j.v === 1 && Array.isArray(j.threads) ? { at: Number(j.at) || 0, threads: new Map(j.threads.filter((t) => t && t.id).map((t) => [t.id, t])) } : null; } catch { return null; }
  }
  function keep() { try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify({ v: 1, at: known.at, threads: [...known.threads.values()] })); fs.renameSync(file + '.tmp', file); } catch { /* the next answer */ } }
  // its index and its list of names, by size and time. '': there is no Codex here
  function stamp() {
    let names = []; try { names = fs.readdirSync(dir).filter((n) => /^state_\d+\.sqlite(-wal)?$/.test(n) || n === 'session_index.jsonl'); } catch { return ''; }
    return names.some((n) => n.startsWith('state_')) ? names.map((n) => { try { const s = fs.statSync(path.join(dir, n)); return `${n}:${s.size}:${s.mtimeMs}`; } catch { return n; } }).join('|') : '';
  }
  const clean = (t, more) => ({ id: String(t.id), name: String(t.name || ''), cwd: plainPath(t.cwd), path: plainPath(t.path), at: (Number(t.recencyAt) || Number(t.updatedAt) || 0) * 1000, preview: String(t.preview || '').slice(0, 300), ...(t.source === 'vscode' || t.source === 'cli' || !t.source ? {} : { started: true }), ...more });
  // One talk with Codex: the open chats, the archived ones, then each chat we have a file of that is in neither. For those only Codex's own
  // word counts (their file lies in archived_sessions): a file that was copied here is simply not known to it, and stays in the list.
  function* talk(out) {
    for (const archived of [false, true]) {
      let cursor = null;
      for (let i = 0; i < PAGES; i += 1) {
        const r = yield { method: 'thread/list', params: { limit: PAGE, sortKey: 'updated_at', useStateDbOnly: true, modelProviders: [], sourceKinds: KINDS, ...(archived ? { archived } : {}), ...(cursor ? { cursor } : {}) } };
        if (!r || !Array.isArray(r.data)) throw new Error('an answer without chats');
        for (const t of r.data) if (t && t.id && !t.parentThreadId) out.set(String(t.id), clean(t, archived ? { archived: true } : {})); cursor = r.nextCursor; if (!cursor) break;
      }
    }
    for (const id of others().filter((x) => !out.has(x)).slice(0, SINGLES)) { const r = yield { method: 'thread/read', params: { threadId: id }, soft: true }; const t = r && r.thread; if (t && t.id && /[\\/]archived_sessions[\\/]/.test(t.path || '')) out.set(String(t.id), clean(t, { archived: true })); }
  }
  async function refresh() {
    askedAt = now(); const at = now(); const out = new Map(); const it = talk(out); let whole = false;
    const step = (got) => { const x = it.next(got[got.length - 1]); if (!x.done) return x.value; whole = true; return { done: {} }; };
    let r; try { r = await ask(Array.from({ length: 2 * PAGES + SINGLES + 1 }, () => step)); } catch (e) { r = { error: String((e && e.message) || e) }; }
    seen = stamp(); // our own question touches Codex's files too: that is not news
    if (!whole || (r && r.error)) { log('Codex chat list: ' + ((r && r.error) || 'no answer')); return false; }
    // a packed chat is known from here only: one that is missing from an answer (Codex builds its index again) stays while its file is there
    if (known) for (const [id, t] of known.threads) if (!out.has(id) && t.path && !there(t.path) && there(t.path + '.zst')) out.set(id, t);
    known = { at, threads: out }; keep(); return true;
  }
  // Is there something new to ask about? minMs: not sooner than this after the last question. -> true when there is a new answer
  function look({ minMs = 60000 } = {}) {
    if (work) return work; if (askedAt && now() - askedAt < minMs) return Promise.resolve(false); const s = stamp(); if (!s || (seen !== null && s === seen)) return Promise.resolve(false);
    work = refresh().finally(() => { work = null; }); return work;
  }
  return { known: () => known, look };
}
module.exports = { createCodexList };
