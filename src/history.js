// Reads the chats that Claude Code and Codex already keep on this PC. Nothing is copied or stored:
// the list and the messages come straight from ~/.claude/projects and ~/.codex/sessions.
// Some files are gigabytes, so only small pieces are ever read (head for the title, tail for the view).
const fs = require('fs');
const path = require('path');
const { MAIN } = require('./engine');
const codexsegs = require('./codexsegs'); // Dec 21, 2026, round 2: a Codex chat that was taken back has a second file (src/codexsegs.js)
const branch = require('./branch'); // Dec 21, 2026, round 2: only the branch Claude Code continues (src/branch.js)
const { createChatFiles } = require('./chatfiles'); // which chat files there are (Dec 22, 2026)
const { stripCatchUp } = require('./mixed'); // a mixed chat's messages carry a catch-up block in front (mixed.js)

const CLAUDE_DIR = path.join(MAIN.claude, 'projects');
const CODEX_DIR = path.join(MAIN.codex, 'sessions');
const CODEX_ARCHIVE_DIR = path.join(MAIN.codex, 'archived_sessions');
const HEAD = 512 * 1024;
const TAIL = 256 * 1024;

function readRange(file, start, end) {
  const fd = fs.openSync(file, 'r');
  try {
    const len = Math.max(0, end - start);
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, start);
    return buf.toString('utf8');
  } finally { fs.closeSync(fd); }
}
// Whole JSON lines inside [start,end). A line cut at either edge is dropped.
function linesIn(file, start, end, size) {
  const text = readRange(file, start, end);
  const parts = text.split('\n');
  if (start > 0) parts.shift();
  if (end < size) parts.pop();
  const out = [];
  for (const p of parts) {
    if (!p || p.charCodeAt(0) !== 123) continue; // '{'
    try { out.push(JSON.parse(p)); } catch { /* partial or broken line */ }
  }
  return out;
}

// ---------- text helpers ----------
const isNoise = (t) => !t || /^\s*<[a-z_][\w-]*[ >]/i.test(t) && /<\/[a-z_][\w-]*>\s*$/i.test(String(t).trim()) || /^\s*<(command-|local-command|system-reminder|environment_context|user_instructions|permissions|recommended_plugins|INSTRUCTIONS|turn_aborted|user_shell_command)/i.test(t) || /^# AGENTS\.md/.test(t) || /^Caveat: The messages below/.test(t);
function claudeText(content) {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content.filter((c) => c.type === 'text').map((c) => c.text).join('\n');
}
function codexText(content) {
  if (!Array.isArray(content)) return typeof content === 'string' ? content : '';
  return content.map((c) => c.text || '').join('');
}
// What a person, or another chat, said in a line of a Codex chat, apart from what the program itself puts there. Looked up in real files of
// Codex 0.180.0 (Dec 26, 2026): words you speak come as <realtime_delegation><input>, your answer to one of its questions as JSON in
// <send_user_message_question_reply>, and the task of a chat that another chat started as <codex_delegation><input> in a tool's output.
// The tags made all three look like the program's own notes: they were not shown, and a chat with nothing else was not even listed.
const inTag = (t, tag) => { const a = t.indexOf(`<${tag}>`); const b = tag === 'input' && t.includes('<transcript_delta>') ? t.indexOf(`</${tag}>`, a) : t.lastIndexOf(`</${tag}>`); return a < 0 || b < a ? '' : t.slice(a + tag.length + 2, b).trim(); };
function codexSays(p) {
  if (p.type === 'function_call_output') { const t = typeof p.output === 'string' ? p.output : ''; const task = /^\s*<codex_delegation>/.test(t) ? inTag(t, 'input') : ''; return task ? { text: task, via: 'another ChatGPT chat' } : null; }
  if (p.type !== 'message' || p.role !== 'user') return null; const raw = codexText(p.content);
  if (/^\s*<realtime_delegation>/.test(raw)) { const t = inTag(raw, 'input'); return t ? { text: t, via: 'a voice chat' } : null; }
  if (/^\s*<send_user_message_question_reply>/.test(raw)) {
    let l = []; try { l = JSON.parse(inTag(raw, 'send_user_message_question_reply')); } catch { /* another shape: left out */ }
    const t = (Array.isArray(l) ? l : []).filter((x) => x && x.answer).map((x) => (x.question ? '> ' + String(x.question).trim().replace(/\n/g, '\n> ') + '\n\n' : '') + String(x.answer).trim()).join('\n\n'); return t ? { text: t } : null;
  }
  const cu = stripCatchUp(raw); return cu && !isNoise(cu.text) ? { text: cu.text, ...(cu.caughtUp ? { caughtUp: true } : {}) } : null;
}
// Talk, for the time a chat shows: not the settings ChatGPT writes into a chat whenever you open it (they made old chats look new).
const codexTalk = (e) => e.type === 'response_item' || (e.type === 'event_msg' && !/^thread_/.test((e.payload && e.payload.type) || ''));
function clip(s, n) { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '...' : s; }
// run_agent's tasks on its step line: "3 tasks: fix the upload test | fix the avatar test | ..."
const tasksDetail = (tasks) => `${tasks.length} task${tasks.length === 1 ? '' : 's'}: ` + tasks.map((t) => String((typeof t === 'string' ? t : t && t.task) || '').replace(/\s+/g, ' ').trim()).filter(Boolean).join(' | ');
function toolDetail(input) {
  if (input == null) return '';
  if (typeof input === 'string') { try { input = JSON.parse(input); } catch { return clip(input, 160); } }
  const many = Array.isArray(input.tasks) && input.tasks.length;
  const v = input.command || input.cmd || input.file_path || input.path || input.pattern || input.url || input.query || input.description || input.prompt || input.task || (many ? tasksDetail(input.tasks) : '');
  return clip(Array.isArray(v) ? v.join(' ') : v, many ? 400 : 160);
}

// Your words for a title: drop wrapper blocks that tools put in front of a message, keep pasted text.
const KEEP_INNER = /^(pasted_content|pasted|user_query|user_message|request)$/i;
// A message one chat sent another (send_message / start_chat) starts with the app's own header line.
const RELAY_HEAD = /^\[Tasmeer Multi: (?:Scheduled: [^\]\n]*\]|(?:message|reply) from the chat "[^"\n]*" \([^)\n]*\)[^\]\n]*\])\s*/; // or a scheduled message's mark (Dec 18, 2026)
const JAM_HEAD = /^\[Tasmeer Multi jam "([^"\]]*)"[^\]]*\]\s*(?:You are "([^"]+)", one of )?/; // a chat made for a jam (Dec 31, 2026, src/jams.js): its first message is the app's
function cleanTitle(t) {
  const jam = JAM_HEAD.exec(String(t || '').trimStart()); if (jam) return jam[2] ? `${jam[2]} (${jam[1]})` : `From the jam "${jam[1]}"`;
  let s = String(t || '').replace(RELAY_HEAD, '').split(/\s+Attached files? \(open from these paths\):/)[0].trim();
  for (let i = 0; i < 8; i++) {
    const m = s.match(/^<([a-z_][\w-]*)(\s[^>]*)?>([\s\S]*?)<\/\1>\s*/i);
    if (!m) break;
    s = KEEP_INNER.test(m[1]) ? m[3].trim() + ' ' + s.slice(m[0].length) : s.slice(m[0].length);
    s = s.trim();
  }
  s = s.replace(/<\/?[a-z_][\w-]*(\s[^>]*)?>/gi, ' ').replace(/\s+/g, ' ').trim();
  return s;
}

// ---------- one entry -> display items ----------
// A slash command is saved as Claude Code's markup (<command-name>/my-skill</command-name>
// <command-args>run this end to end</command-args>); read it back the way it was typed. Without this the
// message was thrown away as noise, so a chat run by a skill never showed what you asked (Nov 24, 2026).
function commandText(t) {
  const name = /<command-name>([^<]*)<\/command-name>/.exec(t || '');
  if (!name) return null;
  const args = /<command-args>([\s\S]*?)<\/command-args>/.exec(t);
  return (name[1].trim() + ' ' + (args ? args[1].trim() : '')).trim() || null;
}
// Tools that read better as what they did: files shown to you (SendUserFile in the Claude app,
// send_user_file in Tasmeer Multi), a question Claude asked you, a plan it proposed.
function toolItem(c, ts) {
  const inp = c.input || {};
  if (/^(SendUserFile|mcp__tasmeer_multi__send_user_file)$/.test(c.name) && Array.isArray(inp.files)) return { role: 'files', files: inp.files.map(String).slice(0, 20), caption: String(inp.caption || '').slice(0, 300), ts };
  if (c.name === 'AskUserQuestion' && Array.isArray(inp.questions)) return { role: 'ask', questions: inp.questions.slice(0, 4).map((q) => ({ question: String(q.question || ''), header: String(q.header || ''), options: (q.options || []).map((o) => String(o.label || '')) })), ts };
  if (c.name === 'ExitPlanMode' && inp.plan) return { role: 'plan', text: String(inp.plan).slice(0, 20000), ts };
  // A message this chat sent another chat, or a chat it started (Tasmeer Multi's chat tools)
  if (/^mcp__tasmeer_multi__(send_message|start_chat)$/.test(c.name)) {
    const start = c.name.endsWith('start_chat');
    return { role: 'relay', kind: start ? 'start' : 'send', to: String((start ? inp.title : inp.to) || ''), text: String((start ? inp.prompt : inp.message) || '').slice(0, 4000), reportBack: start ? inp.report_back !== false : !!inp.report_back, ts, id: c.id || '' };
  }
  if (c.name === 'mcp__tasmeer_multi__list_chats') return { role: 'tool', name: 'List chats', detail: String(inp.query || ''), ts, id: c.id || '' };
  if (c.name === 'mcp__tasmeer_multi__search_chats') return { role: 'tool', name: 'Search chats', detail: String(inp.query || ''), ts, id: c.id || '' };
  if (c.name === 'mcp__tasmeer_multi__read_chat') return { role: 'tool', name: 'Read chat', detail: String(inp.chat || ''), ts, id: c.id || '' };
  // the user's own browsers (Nov 30, 2026): what the step did, and on what
  const bt = /tasmeer_multi(?:__|\.)(browser_[a-z]+)$/.exec(String(c.name || ''));
  if (bt && BROWSER_STEP[bt[1]]) return { role: 'tool', name: BROWSER_STEP[bt[1]], detail: browserDetail(bt[1], inp), ts, id: c.id || '' };
  const it = { role: 'tool', name: c.name, detail: toolDetail(inp), ts, id: c.id || '' };
  // a helper agent Claude started (every Agent call: Claude Code 2.1 runs them in the background unless told not to,
  // and the flag is often absent) or woke (SendMessage): kept so the chat can show which ones are working
  // (src/agents.js). Whether it went to the background is in the call's result (agentResult, below).
  if (c.name === 'Agent' || c.name === 'Task') it.agent = { desc: clip(String(inp.description || inp.subagent_type || 'Helper agent'), 120), type: String(inp.subagent_type || ''), name: inp.name ? String(inp.name) : '', bg: inp.run_in_background === true };
  else if (c.name === 'SendMessage' && inp.to) it.agent = { send: true, to: String(inp.to) };
  return it;
}
const BROWSER_STEP = { browser_list: 'List browsers', browser_open: 'Open page', browser_read: 'Read page', browser_screenshot: 'Screenshot', browser_click: 'Click', browser_type: 'Type', browser_keys: 'Press keys', browser_scroll: 'Scroll', browser_close: 'Close tab', browser_wait: 'Wait for page', browser_find: 'Find on page', browser_hover: 'Hover', browser_drag: 'Drag', browser_select: 'Choose option', browser_upload: 'Upload file', browser_nav: 'Back, forward, reload', browser_dialog: 'Answer dialog', browser_console: 'Console messages', browser_network: 'Network requests', browser_js: 'Run JavaScript', browser_batch: 'Several steps' };
function browserDetail(tool, inp) {
  if (tool === 'browser_open') return String(inp.url || '').slice(0, 200);
  if (tool === 'browser_drag') { const end = (t) => (t && t.element !== undefined && t.element !== null ? `element ${t.element}` : t && t.name ? String(t.name).slice(0, 40) : t && t.x !== undefined ? `${t.x}, ${t.y}` : '?'); return `${end(inp.from)} to ${end(inp.to)}`; }
  if (tool === 'browser_click' || tool === 'browser_hover') return inp.element !== undefined && inp.element !== null ? `element ${inp.element}` : inp.name ? String(inp.name).slice(0, 60) : inp.x !== undefined ? `${inp.x}, ${inp.y}` : '';
  if (tool === 'browser_select') return `${inp.element !== undefined && inp.element !== null ? `element ${inp.element}` : String(inp.name || '').slice(0, 40)}: ${[].concat(inp.options || []).join(', ').slice(0, 60)}`;
  if (tool === 'browser_upload') return [].concat(inp.files || []).map((f) => String(f).split(/[\\/]/).pop()).join(', ').slice(0, 80);
  if (tool === 'browser_nav') return String(inp.go || '');
  if (tool === 'browser_dialog') return inp.accept === false ? 'dismiss' : 'accept';
  if (tool === 'browser_console' || tool === 'browser_network') return String(inp.match || '').slice(0, 60);
  if (tool === 'browser_js') return String(inp.code || '').replace(/\s+/g, ' ').slice(0, 60);
  if (tool === 'browser_find') return String(inp.text || '').slice(0, 60);
  if (tool === 'browser_type') return String(inp.text || '').slice(0, 60);
  if (tool === 'browser_keys') return String(inp.keys || '');
  if (tool === 'browser_scroll') return String(inp.direction || '');
  if (tool === 'browser_close') return inp.tab !== undefined && inp.tab !== null ? `tab ${inp.tab}` : '';
  if (tool === 'browser_wait') return inp.text ? String(inp.text).slice(0, 60) : inp.seconds ? `${inp.seconds} s` : '';
  return String(inp.browser || '');
}
// A background agent's or command's "finished" notice, as one line: Claude Code's own summary
// ('Agent "Check the PRs" finished', 'Background command "npm test" completed (exit code 0)').
function taskNote(t, ts) {
  const pick = (tag) => ((new RegExp('<' + tag + '>([\\s\\S]*?)</' + tag + '>').exec(t) || [])[1] || '').trim();
  const sum = pick('summary'); const status = pick('status');
  let text = sum ? clip(sum.replace(/\s+/g, ' '), 200) : 'A background task finished and reported back';
  if (status && !/^completed$/i.test(status) && !text.toLowerCase().includes(status.toLowerCase())) text += ' (' + clip(status, 40) + ')';
  return { role: 'note', text, ts, task: true, toolUseId: pick('tool-use-id'), taskId: pick('task-id'), status: status.toLowerCase() };
}
const resultText = (x) => (typeof x.content === 'string' ? x.content : Array.isArray(x.content) ? x.content.map((y) => y.text || '').join('') : '');
// Your answer to AskUserQuestion comes back as its tool result: "...answered: "Q"="A", "Q2"="B"..."
function answeredItem(content, ts) {
  if (!Array.isArray(content)) return null;
  for (const x of content) {
    if (x.type !== 'tool_result') continue;
    const t = resultText(x);
    if (/^(Your questions have been answered|User has answered your question)/.test(t)) {
      const pairs = []; const re = /"((?:[^"\\]|\\.)*)"="((?:[^"\\]|\\.)*)"/g; let m;
      while ((m = re.exec(t)) && pairs.length < 8) pairs.push([m[1], m[2]]);
      return { role: 'answered', pairs, ts };
    }
    if (x.is_error && /^The user skipped this question/.test(t)) return { role: 'answered', pairs: [], skipped: true, ts };
  }
  return null;
}
// What came back for an Agent or SendMessage call: Claude Code saves it as a tool result with toolUseResult
// { status: 'async_launched' | 'completed', agentId, ... } (is_error when the call did not start). Kept as a
// role 'model' item, which the message list skips, so src/agents.js can pair it with its call by id.
function agentResults(content, tur, ts) {
  if (!Array.isArray(content)) return [];
  const blocks = content.filter((x) => x && x.type === 'tool_result' && x.tool_use_id); const o = tur && typeof tur === 'object' && !Array.isArray(tur) ? tur : null; const out = [];
  for (const x of blocks) {
    const error = !!x.is_error; const text = resultText(x);
    const agentId = (blocks.length === 1 && o && typeof o.agentId === 'string' ? o.agentId : '') || (/(?:^|\n)agentId:\s*([\w-]{4,64})/.exec(text) || [])[1] || '';
    const status = blocks.length === 1 && o && typeof o.status === 'string' ? o.status : '';
    if (error || agentId || status) out.push({ role: 'model', agentResult: { toolUseId: String(x.tool_use_id), status, agentId, error }, ts });
  }
  return out;
}
function normalize(engine, e) {
  const out = [];
  const ts = e.timestamp;
  if (engine === 'claude') {
    if (e.isSidechain || e.isMeta) return out;
    // A message you sent while a reply was running ("Send now" here, or typing while it works in the Claude
    // app) is saved as a queued_command note, not as a message; without this it never showed (Nov 25, 2026).
    if (e.type === 'attachment' && e.attachment && e.attachment.type === 'queued_command') {
      const a = e.attachment; const p = a.prompt;
      const t = typeof p === 'string' ? p : Array.isArray(p) ? p.filter((x) => x && x.type === 'text').map((x) => x.text).join('\n') : '';
      if (!t || !t.trim()) return out;
      const from = (a.origin && a.origin.kind) || '';
      // Claude Code's own "a background agent or command finished" notice travels the same way. Not your
      // words: a small note naming it, as the Claude app shows it (the full result went to Claude).
      if (a.commandMode === 'task-notification' || from === 'task-notification' || /^\s*<task-notification>/.test(t)) { out.push(taskNote(t, ts)); return out; }
      // a message another Claude session sent this one (the Claude app's SendMessage), not you
      if (from === 'peer' || /^\s*<cross-session-message/.test(t)) { out.push({ role: 'note', text: 'A message from another Claude session' + (a.origin && a.origin.name ? `, "${clip(a.origin.name, 80)}"` : ''), ts }); return out; }
      out.push({ role: 'user', text: t, ts, via: '', midRun: true });
      return out;
    }
    if (e.type === 'user' && e.message && (e.isCompactSummary || e.isVisibleInTranscriptOnly)) { out.push({ role: 'note', text: 'Claude Code summarized the earlier conversation here (the chat got long)', ts }); return out; }
    if (e.type === 'user' && e.message && (e.promptSource === 'system' || e.turnOrigin === 'task_notification' || /^\s*<task-notification>/.test(claudeText(e.message.content)))) { const tx = claudeText(e.message.content); out.push(/^\s*<task-notification>/.test(tx) ? taskNote(tx, ts) : { role: 'note', text: 'A background task finished and reported back', ts }); return out; }
    if (e.type === 'user' && e.message) {
      const c = e.message.content;
      const ans = answeredItem(c, ts); if (ans) { out.push(ans); return out; }
      const ar = agentResults(c, e.toolUseResult, ts); if (ar.length) { out.push(...ar); return out; }
      const cu = stripCatchUp(claudeText(c)); const raw = cu.text; const cmd = commandText(raw); const t = cmd || raw;
      if (t && (cmd || !isNoise(t)) && !(Array.isArray(c) && c.some((x) => x.type === 'tool_result'))) out.push({ role: 'user', text: t, ts, via: VIA[e.entrypoint] || e.entrypoint || '', ...(cu.caughtUp ? { caughtUp: true } : {}) });
    } else if (e.type === 'assistant' && e.message) {
      for (const c of e.message.content || []) {
        // Claude Code's own line when a turn is cut off ("No response requested.", model "<synthetic>") is not the chat's answer.
        // Only that exact text is the stopped note: other <synthetic> entries (a rate limit, a spend limit) keep their words.
        if (c.type === 'text' && c.text && c.text.trim() === 'No response requested.' && e.message.model === '<synthetic>') out.push({ role: 'stopped', ts });
        else if (c.type === 'text' && c.text && c.text.trim()) out.push({ role: 'assistant', text: c.text, ts, model: e.message.model });
        else if (c.type === 'thinking' && c.thinking && c.thinking.trim()) out.push({ role: 'thinking', text: c.thinking.slice(0, 20000), ts }); // shown folded, like the Claude app
        else if (c.type === 'tool_use') out.push(toolItem(c, ts));
      }
    }
  } else {
    const p = e.payload || {};
    if (e.type === 'turn_context' && p.model) { out.push({ role: 'model', model: p.model, effort: p.effort || p.reasoning_effort || '' }); return out; }
    if (e.type !== 'response_item') return out;
    if (p.type === 'message' || p.type === 'function_call_output') {
      const said = codexSays(p); const t = p.role === 'assistant' ? codexText(p.content) : '';
      if (said) out.push({ role: 'user', text: said.text, ts, ...(said.via ? { via: said.via } : {}), ...(said.caughtUp ? { caughtUp: true } : {}) });
      else if (t.trim()) out.push({ role: 'assistant', text: t, ts });
    } else if (p.type === 'function_call' || p.type === 'custom_tool_call' || p.type === 'local_shell_call') {
      out.push({ role: 'tool', name: p.name || 'shell', detail: toolDetail(p.arguments ?? p.input ?? p.action), ts });
    } else if (p.type === 'web_search_call') {
      out.push({ role: 'tool', name: 'web search', detail: clip(p.action?.query || '', 160), ts });
    } else if (p.type === 'reasoning') { // Codex keeps a summary of its reasoning
      const t = (Array.isArray(p.summary) ? p.summary : []).map((x) => x && x.text || '').join('\n\n').trim();
      if (t) out.push({ role: 'thinking', text: t.slice(0, 20000), ts });
    }
  }
  return out;
}

// ---------- the list ----------
let cache = new Map(); // file -> {size, mtime, info}
const INFO_VERSION = 4; // 2: `updated` is the last real message, not the file's modified time; 3: slash commands name chats; 4: Codex chats by what they are, not by how they begin (Dec 26, 2026)
// When the last real message was written. The file's modified time is not it: the Claude desktop app
// appends bookkeeping lines (cost-state, artifact-comment-monitor, last-prompt) to many chats at once,
// which made old chats read "2m" and jump to the top of the list (seen Nov 24, 2026).
function talkTime(engine, lines) {
  let at = 0;
  for (const e of lines) {
    let t = 0;
    if (engine === 'claude' && (e.type === 'user' || e.type === 'assistant') && !e.isMeta) t = Date.parse(e.timestamp || '') || 0;
    else if (engine === 'codex' && codexTalk(e)) t = Date.parse(e.timestamp || '') || 0;
    if (t > at) at = t;
  }
  return at;
}
// What the first half MB says about a chat: its folder, its first message, a name given there. It never changes while the chat grows,
// and reading it again was most of the work for a chat at work, so it is kept as long as it is the same file with the same start
// (Dec 22, 2026). The end of the file is read each time, as before.
const heads = new Map(); // file -> { id, mark, said }
function headSays(engine, head) {
  let cwd = ''; let title = ''; let first = '';
  if (engine === 'claude') {
    for (const e of head) { if (!cwd && e.cwd) cwd = e.cwd; if (!first && e.type === 'user' && !e.isSidechain && !e.isMeta && !e.isCompactSummary && !e.isVisibleInTranscriptOnly && e.promptSource !== 'system') { const raw = claudeText(e.message?.content); const cmd = commandText(raw); const t = cmd || raw; if ((cmd || !isNoise(t)) && !(Array.isArray(e.message?.content) && e.message.content.some((x) => x.type === 'tool_result')) && cleanTitle(t)) first = cleanTitle(t); } }
    title = titleFrom(head, title);
    return { cwd, title, first };
  }
  const meta = head.find((e) => e.type === 'session_meta')?.payload; if (!meta) return { meta: null, first };
  for (const e of head) {
    if (e.type !== 'response_item' || !e.payload) continue; const said = codexSays(e.payload); if (!said) continue;
    const t = said.caughtUp ? codexText(e.payload.content) : said.text; if (cleanTitle(t)) { first = cleanTitle(t); break; }
  }
  const helper = (meta.source && typeof meta.source === 'object') || (meta.parent_thread_id && meta.parent_thread_id !== meta.id); // started by a chat for itself, not a chat of yours
  return { meta: { id: meta.id, cwd: meta.cwd, helper: !!helper, shown: meta.source === 'vscode' || meta.source === 'cli', history_base: meta.history_base }, first }; // shown: the kind ChatGPT lists
}
function titleFrom(lines, title) {
  for (const e of lines) {
    if (e.type === 'custom-title' && e.customTitle) title = e.customTitle;
    else if (e.type === 'agent-name' && e.agentName && !title) title = e.agentName;
    else if (e.type === 'summary' && e.summary && !title) title = e.summary;
  }
  return title;
}
function headOf(engine, file, st) { // only for a file longer than HEAD
  const id = `${st.ino}:${st.birthtimeMs}`; const mark = readRange(file, 0, 4096) + readRange(file, HEAD - 4096, HEAD); const h = heads.get(file); if (h && h.id === id && h.mark === mark) return h.said;
  const said = headSays(engine, linesIn(file, 0, HEAD, st.size)); if (heads.size > 400) heads.clear(); heads.set(file, { id, mark, said }); return said;
}
function infoFor(engine, file, st) {
  const long = st.size > HEAD; const whole = long ? null : linesIn(file, 0, st.size, st.size);
  const said = long ? headOf(engine, file, st) : headSays(engine, whole); const tail = long ? linesIn(file, Math.max(0, st.size - TAIL), st.size, st.size) : whole;
  let id; let cwd = ''; let title = ''; let quiet = false; let shown = false; const { first } = said;
  if (engine === 'claude') {
    id = path.basename(file, '.jsonl'); cwd = said.cwd; title = titleFrom(tail, said.title);
    if (!first && !title) return null;
  } else {
    const { meta } = said;
    if (!meta) return null;
    if (meta.helper) return null;
    id = meta.id; cwd = meta.cwd || ''; shown = meta.shown;
    for (const e of tail) if (e.type === 'event_msg' && /thread_name/.test(e.payload?.type || '') && e.payload.name) title = e.payload.name;
    // Nothing said in it (yet): listed only when it has a name, or Codex lists it. Not so a long one whose first message is longer than what is
    // read here, and the new file of a chat just taken back, which holds no message yet (src/codexsegs.js).
    quiet = !first && !title && !meta.history_base && !long; if (!first && !title) title = 'Chat in ' + (cwd.split(/[\\/]/).filter(Boolean).pop() || 'Codex');
  }
  // the last real message in the tail; the file's time only when the tail holds none (one line bigger
  // than the tail, which is a message being written right now)
  const updated = talkTime(engine, tail) || st.mtimeMs;
  return { key: `${engine}:${id}`, engine, id, file, cwd, title: clip(title || first, 90), updated: Math.min(updated, st.mtimeMs), mtime: st.mtimeMs, size: st.size, v: INFO_VERSION, ...(quiet ? { quiet } : {}), ...(shown ? { shown } : {}) };
}

function walkCodex(dir, out) {
  let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const d of ents) {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) walkCodex(p, out); else if (d.name.endsWith('.jsonl')) out.push(p);
  }
}
// Archived chats live where their own app put them (Dec 2, 2026): Codex moves an archived chat's file into
// ~/.codex/archived_sessions; a Claude transcript moved out of its project sits in ~/.claude/archived-sessions/<date>/.
const MOVED = { archived: true, archivedFile: true };
function allFiles() {
  const files = [];
  try {
    for (const d of fs.readdirSync(CLAUDE_DIR, { withFileTypes: true })) {
      if (!d.isDirectory()) continue;
      const dir = path.join(CLAUDE_DIR, d.name);
      for (const f of fs.readdirSync(dir)) if (f.endsWith('.jsonl')) files.push(['claude', path.join(dir, f)]);
    }
  } catch { /* no claude history */ }
  try {
    for (const d of fs.readdirSync(ARCHIVE_DIR)) { // only the chats themselves, not their helpers' logs
      let fl = []; try { fl = fs.readdirSync(path.join(ARCHIVE_DIR, d)); } catch { continue; }
      for (const f of fl) if (f.endsWith('.jsonl')) files.push(['claude', path.join(ARCHIVE_DIR, d, f), MOVED]);
    }
  } catch { /* none archived */ }
  const cx = []; walkCodex(CODEX_DIR, cx);
  for (const f of cx) files.push(['codex', f]);
  const ax = []; walkCodex(CODEX_ARCHIVE_DIR, ax);
  for (const f of ax) files.push(['codex', f, MOVED]);
  return files;
}
// quick (the check every 3 s): the folders are only searched for chats when the system says one came or went (src/chatfiles.js); every chat
// file is still asked for its size and time, and when nothing changed the list of the last time is the answer, the very same one.
let chatFiles = null; let lastList = null; // { list, names, app, known, packed, zst }
// What Codex itself says about its chats (src/codexlist.js) and where our copy of a packed one is (src/packed.js); the hub gives both.
let codexOwn = { known: null, copyOf: () => null };
function setCodex(o) { codexOwn = { ...codexOwn, ...o }; }
const finder = () => (chatFiles = chatFiles || createChatFiles([{ dir: CLAUDE_DIR, engine: 'claude', flat: true }, { dir: ARCHIVE_DIR, engine: 'claude', flags: MOVED, flat: true }, { dir: CODEX_DIR, engine: 'codex', packed: true }, { dir: CODEX_ARCHIVE_DIR, engine: 'codex', flags: MOVED, packed: true }]));
const threadOf = (f) => (/-([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:_[0-9a-f-]+)?\.jsonl(?:\.zst)?$/.exec(f) || [])[1] || ''; // the chat's id in a Codex file's name
function list({ quick = false } = {}) {
  const out = []; const seen = new Set(); let news = !quick || !lastList; const zst = [];
  for (const [file, { engine, flags }] of finder().next({ quick })) {
    if (file.endsWith('.zst')) { zst.push(file); continue; }
    let st; try { st = fs.statSync(file); } catch { continue; }
    seen.add(file);
    const c = cache.get(file); // (an older reader's "not a chat" does not count either: it was remembered for good)
    if (c && c.size === st.size && c.mtime === st.mtimeMs && (c.info ? c.info.v : c.v) === INFO_VERSION) { if (c.info) out.push(flags ? { ...c.info, ...flags } : c.info); continue; }
    let info = null; try { info = infoFor(engine, file, st); } catch { /* unreadable */ }
    cache.set(file, { size: st.size, mtime: st.mtimeMs, info, ...(info ? {} : { v: INFO_VERSION }) }); news = true;
    if (info) out.push(flags ? { ...info, ...flags } : info);
  }
  for (const k of cache.keys()) if (!seen.has(k)) { cache.delete(k); heads.delete(k); news = true; }
  if (!news && lastList.names === codexNames() && lastList.app === appChats() && lastList.known === codexOwn.known && lastList.zst === zst.join('|') && lastList.packed.every(([z, copy]) => codexOwn.copyOf(z) === copy)) return lastList.list;
  out.sort((a, b) => b.updated - a.updated);
  foldCodexSegments(out);
  // Codex keeps the names you see in its app in session_index.jsonl (newest line per chat wins).
  const names = codexNames();
  const seenKey = new Set(); const final = []; const cx = codexOwn.known ? codexOwn.known.threads : null; const packed = [];
  const byThread = new Map(); for (const z of [...zst].sort((a, b) => (path.basename(a) < path.basename(b) ? -1 : 1))) { const id = seen.has(z.slice(0, -4)) ? '' : threadOf(z); if (id) byThread.set(id, [...(byThread.get(id) || []), z]); } // a chat's packed files, oldest first; not one Codex has unpacked again beside it
  for (const s of out) {
    if (seenKey.has(s.key)) continue; // one chat can have an older copy of its file; keep the newest
    seenKey.add(s.key); if (s.engine !== 'codex') { final.push(s); continue; }
    const k = cx && cx.get(s.id); const name = names[s.id] || (k && k.name); if (s.quiet && !name && !k) continue;
    const gone = !!k && !!k.archived && !s.archived && s.mtime < codexOwn.known.at; const later = k && k.at > s.updated; // later: words you spoke are not always in the file
    const z = byThread.get(s.id); const whole = z ? pieces(segsByFile.get(s.file) || [s.file], z, packed) : ''; // only a part of it is packed
    final.push(name || gone || later || z ? { ...s, ...(name ? { title: name } : {}), ...(later ? { updated: k.at } : {}), ...(gone ? { archived: true } : {}), ...(z ? { packed: z, segs: segsByFile.get(s.file) || [s.file], file: whole || s.file } : {}) } : s);
  }
  // The chats Codex has packed: there is no .jsonl to read, only .zst files. What is in the list about them comes from Codex.
  if (cx) for (const k of cx.values()) {
    const z = seenKey.has('codex:' + k.id) ? null : byThread.get(k.id); if (!z) continue; let st; try { st = fs.statSync(z[z.length - 1]); } catch { continue; }
    const file = pieces([], z, packed) || z[z.length - 1].slice(0, -4);
    final.push({ key: 'codex:' + k.id, engine: 'codex', id: k.id, file, packed: z, cwd: k.cwd, title: clip(names[k.id] || k.name || cleanTitle(k.preview) || 'An older chat', 90), updated: k.at || st.mtimeMs, mtime: st.mtimeMs, size: st.size, v: INFO_VERSION, ...(k.archived ? { archived: true, archivedFile: true } : {}), ...(k.started ? { started: true } : {}) });
  }
  // The Claude desktop app keeps its own record of the chats it lists: the name, archived or not, starred or not.
  // That record is the original for those (a change made here is written there, originals.js), so it is shown as is.
  const app = appChats();
  const have = new Map(final.map((s, i) => [s.key, i]));
  for (const r of app) {
    const key = 'claude:' + r.cliSessionId;
    if (!have.has(key)) continue; // its transcript is gone: nothing to read
    const i = have.get(key);
    final[i] = { ...final[i], ...(r.title ? { title: r.title } : {}), archived: !!(final[i].archived || r.isArchived), starred: !!r.isStarred, record: r.file };
  }
  final.sort((a, b) => b.updated - a.updated);
  lastList = { list: final, names, app, known: codexOwn.known, packed, zst: zst.join('|') };
  return final;
}
// A chat that was taken back has more than one file, and Codex may have packed some or all of them. When there is a copy of ours of every packed
// one (src/packed.js), the chat is read from all its files together: -> the newest one, else ''. packed: what the quick look compares.
function pieces(plain, zs, packed) {
  const all = [...plain.map((f) => [f, f]), ...zs.map((z) => { const copy = codexOwn.copyOf(z); packed.push([z, copy]); return [z.slice(0, -4), copy]; })].sort((a, b) => (path.basename(a[0]) < path.basename(b[0]) ? -1 : 1));
  if (all.some((x) => !x[1])) return ''; const files = all.map((x) => x[1]); const newest = files[files.length - 1]; if (files.length > 1) segsByFile.set(newest, files); return newest;
}
function unfollow() { if (chatFiles) chatFiles.close(); }
// Dec 21, 2026, round 2: a Codex chat taken back (thread/revert) lives in two or more rollout files (src/codexsegs.js). The list
// shows it once, as its newest file, with the older ones in `segs`; the older files' entries leave the list.
let segsByFile = new Map(); // newest file -> every file of the chat, oldest first
function foldCodexSegments(out) {
  const by = new Map();
  for (const s of out) if (s.engine === 'codex') { if (!by.has(s.key)) by.set(s.key, []); by.get(s.key).push(s); }
  const next = new Map(); const drop = new Set();
  for (const arr of by.values()) {
    if (arr.length < 2) continue;
    const g = codexsegs.groups(arr.map((s) => s.file)).get(arr[0].id); if (!g) continue;
    const files = g.map((x) => x.file); const newest = files[files.length - 1];
    next.set(newest, files);
    const root = arr.find((s) => s.file === files[0]); const top = arr.find((s) => s.file === newest);
    for (const s of arr) if (s !== top) drop.add(s);
    if (root && top) { const i = out.indexOf(top); if (i >= 0) out[i] = { ...top, title: root.title || top.title, updated: Math.max(top.updated, root.updated), segs: files }; }
  }
  segsByFile = next;
  for (let i = out.length - 1; i >= 0; i -= 1) if (drop.has(out[i])) out.splice(i, 1);
}
const segsOf = (file) => segsByFile.get(file) || null;
// the whole chat of a Codex file that has older files: { items, size } (size = the newest file's, where following goes on)
function composeCodex(file) {
  const segs = segsByFile.get(file); if (!segs) return null;
  const total = segs.reduce((n, f) => { try { return n + fs.statSync(f).size; } catch { return n; } }, 0);
  if (total > 300 * 1024 * 1024) return null; // too big to hold: shown as its newest file, as before
  const g = codexsegs.groups(segs).values().next().value; if (!g) return null;
  const lines = codexsegs.compose(g);
  return { items: lines.flatMap((e) => normalize('codex', e)), size: fs.statSync(file).size };
}
function loadCache(f) { try { cache = new Map(Object.entries(JSON.parse(fs.readFileSync(f, 'utf8')))); } catch { /* none */ } }
function saveCache(f) { try { fs.writeFileSync(f + '.tmp', JSON.stringify(Object.fromEntries(cache))); fs.renameSync(f + '.tmp', f); } catch { /* ignore */ } }

// ---------- reading a chat ----------
// Dec 21, 2026, round 2 (SYNC): a Claude history file keeps every branch (what you went back from in the terminal stays
// in it), and Claude Code continues only the newest. The readers drop entries of the abandoned branches (src/branch.js), so
// the window shows what `claude --resume` would. A chat rewound in place (src/rewind.js) ends at the entry it was rewound to.
function branchFilter(engine, file) {
  if (engine !== 'claude') return () => true;
  let v = null; try { v = branch.view(file); } catch { /* unreadable: show it all, as before */ }
  return v ? v.keeps : () => true;
}
function onBranch(engine, file, entries) { return engine === 'claude' ? entries.filter(branchFilter(engine, file)) : entries; }
const CHUNK = 3 * 1024 * 1024;
// Items from the part of the file that ends at `end`. Reads back further until there is something to show.
function readBefore(engine, file, end) {
  if (engine === 'codex' && end == null) { const c = composeCodex(file); if (c) return { items: c.items, start: 0, size: c.size }; }
  const size = fs.statSync(file).size;
  if (end == null) end = size;
  let start = end; let items = [];
  while (start > 0 && items.filter((i) => i.role !== 'tool' && i.role !== 'thinking').length < 6) {
    start = Math.max(0, start - CHUNK);
    const entries = onBranch(engine, file, linesIn(file, start, end, size));
    items = entries.flatMap((e) => normalize(engine, e));
    if (end - start > 20 * CHUNK) break;
  }
  return { items, start, size };
}
// New items appended since `from` (for following a chat that is running anywhere).
function readAfter(engine, file, from) {
  const size = fs.statSync(file).size;
  if (size <= from) return { items: [], end: from, size };
  const text = readRange(file, from, size);
  const lastNl = text.lastIndexOf('\n');
  if (lastNl < 0) return { items: [], end: from, size };
  const items = []; const keeps = branchFilter(engine, file);
  for (const line of text.slice(0, lastNl).split('\n')) {
    if (!line || line.charCodeAt(0) !== 123) continue;
    try { const e = JSON.parse(line); if (keeps(e)) items.push(...normalize(engine, e)); } catch { /* skip */ }
  }
  return { items, end: from + Buffer.byteLength(text.slice(0, lastNl + 1), 'utf8'), size };
}
// A chat's items up to and including the entry with this uuid (all of them when it is not there): how a side chat
// shows the main chat it is a copy of, until it has a copy of its own (Dec 3, 2026). Reads the last 30 MB.
function itemsUpTo(engine, file, uuid) {
  const size = fs.statSync(file).size; const start = Math.max(0, size - 30 * 1024 * 1024);
  const entries = onBranch(engine, file, linesIn(file, start, size, size));
  const i = uuid ? entries.findIndex((e) => e && e.uuid === uuid) : -1;
  return (i >= 0 ? entries.slice(0, i + 1) : entries).flatMap((e) => normalize(engine, e));
}
function findFile(engine, id) {
  const hits = [];
  for (const [eng, f] of allFiles()) if (eng === engine && path.basename(f).includes(id)) hits.push(f);
  if (hits.length > 1 && engine === 'codex') { const g = codexsegs.groups(hits).values().next().value; if (g) return g[g.length - 1].file; } // the newest file of a chat that was taken back
  return hits[0] || null;
}
// What a chat that Claude and GPT share reads from one engine's file: the last 30 MB, or a taken-back Codex chat whole.
function readTail(engine, file, max = 30 * 1024 * 1024) {
  if (engine === 'codex') { const c = composeCodex(file); if (c) return { items: c.items, end: c.size }; }
  const size = fs.statSync(file).size; const r = readAfter(engine, file, Math.max(0, size - max));
  return { items: r.items, end: r.end };
}

// Exact Claude model ids that answered your recent chats (e.g. claude-opus-5-5), newest chats first.
function claudeModelsSeen(limit = 60) {
  const files = allFiles().filter(([e]) => e === 'claude').map(([, f]) => { try { return [f, fs.statSync(f)]; } catch { return null; } })
    .filter(Boolean).sort((a, b) => b[1].mtimeMs - a[1].mtimeMs).slice(0, limit);
  const seen = new Set();
  for (const [f, st] of files) {
    let text = '';
    try { text = readRange(f, Math.max(0, st.size - 300 * 1024), st.size); } catch { continue; }
    for (const m of text.matchAll(/"model":"(claude-[a-z]+-[0-9][0-9-]*)/g)) seen.add(m[1].replace(/-$/, ''));
  }
  return [...seen];
}

// Every display item of a chat, read line by line (safe for very large files).
async function readAll(engine, file) {
  if (engine === 'codex') { const c = composeCodex(file); if (c) return c.items; }
  const readline = require('readline');
  const items = []; const keeps = branchFilter(engine, file);
  const rl = readline.createInterface({ input: fs.createReadStream(file, { encoding: 'utf8' }), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line || line.charCodeAt(0) !== 123) continue;
    try { const e = JSON.parse(line); if (keeps(e)) items.push(...normalize(engine, e)); } catch { /* skip */ }
  }
  return items;
}

// ---------- Claude desktop app's chat records ----------
let appCache = { at: 0, list: [] };
// Every chat record of the Claude desktop app (the newest one per chat), archived ones too.
function appChats() {
  if (Date.now() - appCache.at < 20000) return appCache.list;
  const byId = new Map();
  for (const x of require('./originals').claudeRecords()) {
    const r = x.rec; const old = byId.get(r.cliSessionId);
    if (old && (old.lastActivityAt || 0) >= (r.lastActivityAt || 0)) continue;
    byId.set(r.cliSessionId, { cliSessionId: r.cliSessionId, title: r.title || '', cwd: r.cwd || '', lastActivityAt: r.lastActivityAt || 0, isArchived: r.isArchived === true, isStarred: r.isStarred === true, file: x.file });
  }
  appCache = { at: Date.now(), list: [...byId.values()] };
  return appCache.list;
}
function forgetAppChats() { appCache.at = 0; } // after a change written to the Claude app's records

const ARCHIVE_DIR = path.join(MAIN.claude, 'archived-sessions');

const CODEX_INDEX = path.join(MAIN.codex, 'session_index.jsonl');
let namesCache = { mtime: 0, map: {} }; const NO_NAMES = {};
function codexNames() {
  try {
    const st = fs.statSync(CODEX_INDEX);
    if (st.mtimeMs === namesCache.mtime) return namesCache.map;
    const map = {};
    for (const line of fs.readFileSync(CODEX_INDEX, 'utf8').split('\n')) { if (!line) continue; try { const j = JSON.parse(line); if (j.id && j.thread_name) map[j.id] = j.thread_name; } catch { /* skip */ } }
    namesCache = { mtime: st.mtimeMs, map };
    return map;
  } catch { return NO_NAMES; }
}
// Rename the real chat, the same way each tool does it itself, so the new name shows everywhere.
function rename(engine, id, file, title) {
  if (engine === 'codex') fs.appendFileSync(CODEX_INDEX, JSON.stringify({ id, thread_name: title, updated_at: new Date().toISOString() }) + '\n');
  else if (engine === 'claude') {
    const fd = fs.openSync(file, 'a+');
    try {
      const size = fs.fstatSync(fd).size; let nl = '';
      if (size > 0) { const b = Buffer.alloc(1); fs.readSync(fd, b, 0, 1, size - 1); if (b[0] !== 10) nl = '\n'; }
      fs.writeSync(fd, nl + JSON.stringify({ type: 'custom-title', customTitle: title, sessionId: id }) + '\n');
    } finally { fs.closeSync(fd); }
  } else return false;
  return true;
}

// Where a message was sent from (Claude Code writes this on every message).
const VIA = { 'claude-desktop': 'Claude app', cli: 'terminal', 'sdk-cli': 'headless (Tasmeer Multi or a script)', 'claude-vscode': 'VS Code', 'sdk-ts': 'a script', 'sdk-py': 'a script' };

// When was the last real message (not a bookkeeping line) written? Used for the "working" marker.
const talkCache = new Map();
function lastTalk(engine, file, mtime) {
  const c = talkCache.get(file); if (c && c.mtime === mtime) return c.at;
  let at = 0;
  try {
    const size = fs.statSync(file).size;
    for (const e of linesIn(file, Math.max(0, size - 128 * 1024), size, size)) {
      let t = 0;
      if (engine === 'claude' && (e.type === 'user' || e.type === 'assistant') && !e.isMeta) t = Date.parse(e.timestamp || '') || 0;
      if (engine === 'codex' && codexTalk(e)) t = Date.parse(e.timestamp || '') || 0;
      if (t > at) at = t;
    }
  } catch { /* busy */ }
  talkCache.set(file, { mtime, at });
  return at;
}

// When each helper agent's own log last grew (ms), or null when it has none: Claude Code writes it to
// <folder of the chat file>/<session id>/subagents/agent-<agentId>.jsonl for as long as the agent works.
function agentLogTimes(file, ids) {
  const dir = path.join(path.dirname(file), path.basename(file, '.jsonl'), 'subagents'); const out = {};
  for (const id of ids || []) {
    if (!/^[\w-]{1,64}$/.test(String(id))) continue;
    try { out[id] = fs.statSync(path.join(dir, 'agent-' + id + '.jsonl')).mtimeMs; } catch { out[id] = null; }
  }
  return out;
}
module.exports = { cleanTitle, codexSays, setCodex, unfollow, segsOf, readTail, agentLogTimes, lastTalk, rename, readAll, claudeModelsSeen, list, forgetAppChats, readBefore, readAfter, itemsUpTo, findFile, loadCache, saveCache, toolItem, normalize };
