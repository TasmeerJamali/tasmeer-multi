// Forking a chat (Dec 10, 2026; Tasmeer: "add option to fork the chats end to end please"). A fork is a copy of a
// chat's history under a new chat id, named "<name> (fork)", to carry on separately; the original is never touched.
// - Claude: its history file is copied line by line beside the original, every line naming the new chat (as the
//   Claude app's own fork does), the fork's name as the first and the last line (Claude Code takes the last name
//   line), and nothing past the last finished entry. Claude Code then resumes the copy like any chat.
// - Codex: Codex copies its own thread (src/sidechat.js forkCodex).
// The copy is written to a ".forking" file first and only takes its real name once whole, so the chat list never
// shows half a chat. It reads what the file held when the copy began: a reply still being written is not copied.
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function title(name) {
  const n = String(name || '').trim() || 'Chat';
  return (n.length > 190 ? n.slice(0, 190).trimEnd() : n) + ' (fork)';
}

async function copyClaude(src, { id, title: name, upTo = null } = {}) {
  if (!ID.test(String(id || ''))) throw new Error('That is not a chat id.');
  const file = path.join(path.dirname(src), id + '.jsonl');
  if (fs.existsSync(file)) throw new Error('A chat with that id is already there.');
  const size = fs.statSync(src).size; // what the file held when the copy began
  const tmp = file + '.forking';
  const nameLine = JSON.stringify({ type: 'custom-title', customTitle: String(name || title('')), sessionId: id });
  const out = fs.createWriteStream(tmp, { flags: 'wx', encoding: 'utf8' });
  const outError = new Promise((_, reject) => out.on('error', reject));
  outError.catch(() => {}); // a copy given up while its file still opened errors its writes: already handled below
  const write = (s) => (out.write(s + '\n') ? null : new Promise((resolve) => out.once('drain', resolve)));
  let lines = 0; let reached = !upTo; let held = []; // lines that did not read as JSON: kept only if more lines follow
  const input = size > 0 ? fs.createReadStream(src, { encoding: 'utf8', start: 0, end: size - 1 }) : null;
  try {
    await write(nameLine);
    if (input) {
      const rl = readline.createInterface({ input, crlfDelay: Infinity });
      for await (const raw of rl) {
        const l = raw.replace(/\r$/, ''); if (!l.trim()) continue;
        let o; try { o = JSON.parse(l); } catch { held.push(l); continue; }
        for (const h of held) { const w = write(h); if (w) await w; } held = []; // a broken line in the middle: kept as it was
        if (o && typeof o === 'object' && o.type === 'custom-title') continue; // the fork's own name wins
        if (o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, 'sessionId')) o.sessionId = id;
        const w = write(JSON.stringify(o)); if (w) await w;
        lines += 1;
        if (upTo && o && o.uuid === upTo) { reached = true; break; }
      }
      input.destroy();
    }
    if (!reached) throw new Error('That point is not in that chat.');
    await write(nameLine);
    await Promise.race([new Promise((resolve) => out.end(resolve)), outError]);
    if (fs.existsSync(file)) throw new Error('A chat with that id is already there.');
    await fs.promises.rename(tmp, file);
    return { file, lines };
  } catch (e) {
    if (input) input.destroy();
    // the half file goes only once its stream has closed: one given up while still opening would come back after
    await new Promise((resolve) => { if (out.closed) { resolve(); return; } out.once('close', resolve); out.destroy(); });
    await fs.promises.rm(tmp, { force: true }).catch(() => {});
    throw e;
  }
}

module.exports = { title, copyClaude, ID };
