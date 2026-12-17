// "Context nearly full" (Dec 18, 2026; idea from OpenCode and T3 Code): how full a chat's context is, from the CLI's own
// numbers, never an estimate of ours.
//  - Claude: the latest assistant message's usage (input + cache read + cache creation tokens) against the model's
//    window: 200,000, or 1,000,000 for a model name ending [1m].
//  - Codex: its token_count events (event_msg in the rollout file), which carry model_context_window.
// The same numbers are read from the chat file (the tail) when a chat is opened, so an idle chat shows them too.
// The hub (src/hub/index.js, "context" hook points) sends the window `{ key, tokens, window, chip }`.
const fs = require('fs');

const WINDOW = 200000; const BIG_WINDOW = 1000000;
const QUIET_AT = 80; const WARN_AT = 90;

// The window of a Claude model. A reading above 200,000 can only come from the 1,000,000 window (an assumption we make
// where the model name does not say so, e.g. a chat file that names the plain model).
function claudeWindow(model, tokens = 0) {
  if (/\[1m\]\s*$/i.test(String(model || ''))) return BIG_WINDOW;
  return tokens > WINDOW ? BIG_WINDOW : WINDOW;
}

// One line of a Claude chat file, or one `assistant` event of its live stream (the same shape). null: not a reading.
// { reset: true }: a compaction just emptied the context.
function fromClaudeLine(o, modelHint = '') {
  if (!o || typeof o !== 'object') return null;
  if (o.type === 'system' && o.subtype === 'compact_boundary') return { reset: true };
  if (o.type !== 'assistant' || o.isSidechain || o.parent_tool_use_id || o.isApiErrorMessage) return null; // a helper agent has a window of its own
  const m = o.message; const u = m && m.usage;
  if (!u || m.model === '<synthetic>') return null;
  const tokens = (Number(u.input_tokens) || 0) + (Number(u.cache_read_input_tokens) || 0) + (Number(u.cache_creation_input_tokens) || 0);
  if (!(tokens > 0)) return null;
  const model = String(m.model || '');
  return { tokens, window: claudeWindow(/\[1m\]\s*$/i.test(String(modelHint || '')) ? modelHint : model, tokens), model };
}

// One line of a Codex rollout: a token_count event. The context is what the last turn carried (last_token_usage).
function fromCodexLine(o) {
  const p = o && o.type === 'event_msg' && o.payload;
  if (!p || p.type !== 'token_count' || !p.info) return null;
  const last = p.info.last_token_usage || {};
  const tokens = Number(last.total_tokens) || ((Number(last.input_tokens) || 0) + (Number(last.output_tokens) || 0));
  const window = Number(p.info.model_context_window);
  if (!(tokens > 0) || !(window > 0)) return null;
  return { tokens, window, model: '' };
}

// The newest reading in some JSON lines of a file's end (a cut first or last line is skipped). A compaction after the
// newest reading means there is none now.
function lastIn(engine, text, modelHint = '') {
  const read = engine === 'claude' ? (o) => fromClaudeLine(o, modelHint) : engine === 'codex' ? fromCodexLine : null;
  if (!read) return null;
  const lines = String(text || '').split('\n');
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const l = lines[i]; if (!l || l.charCodeAt(0) !== 123) continue;
    let o; try { o = JSON.parse(l); } catch { continue; }
    const r = read(o); if (!r) continue;
    return r.reset ? null : r;
  }
  return null;
}

// The end of a chat file, a bigger piece each time until a reading turns up (up to 4 MB: a reply with a huge tool result
// can sit between two readings).
function readLast(engine, file, modelHint = '') {
  let size; try { size = fs.statSync(file).size; } catch { return null; }
  let fd; try { fd = fs.openSync(file, 'r'); } catch { return null; }
  try {
    for (let len = 256 * 1024; ; len *= 2) {
      const n = Math.min(len, size); const buf = Buffer.alloc(n);
      fs.readSync(fd, buf, 0, n, size - n);
      const r = lastIn(engine, buf.toString('utf8'), modelHint);
      if (r || n >= size || len >= 4 * 1024 * 1024) return r;
    }
  } catch { return null; } finally { fs.closeSync(fd); }
}

// What the header shows: null under 80 %; quiet from 80 %; amber from 90 % (with Compact where it works).
function chip(c, engine, canCompact = false) {
  if (!c || !(c.window > 0) || !(c.tokens > 0)) return null;
  const pct = Math.min(100, Math.round((c.tokens / c.window) * 100));
  if (pct < QUIET_AT) return null;
  const level = pct >= WARN_AT ? 'warn' : 'quiet';
  return { pct, level, text: `Context ${pct}% full`, compact: level === 'warn' && engine === 'claude' && !!canCompact };
}

module.exports = { WINDOW, BIG_WINDOW, QUIET_AT, WARN_AT, claudeWindow, fromClaudeLine, fromCodexLine, lastIn, readLast, chip };
