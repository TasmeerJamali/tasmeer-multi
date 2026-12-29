// The words and the memory of a chat that is in Claude's cloud (Dec 29, 2026). Claude Code cannot push a running chat to its cloud, so the
// app starts a session there and tells it the chat (handover); when the chat comes back, the one that answers here is told what happened
// there (catchUp, the same block a chat shared by Claude and GPT has in front of a message: src/mixed.js). The hub's part is in
// src/cloudhub.js, the project's files in src/cloudcopy.js, Claude Code's own commands in src/cloud.js.
//   take()    what a page of the session (cloud.js rowsOf) adds to the chat: your own words and the app's requests are left out
//   store     <data>/cloud-chats.json: where each chat is, its session, how far it was read; <data>/cloud-chats/<chat>.jsonl: the cloud's part
//             of the chat in the format of Claude Code's own files, so that everything that reads a chat reads it too
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const history = require('./history');
const { CATCH_TAG } = require('./mixed');
const { gitTop } = require('./worktrees');

const TAG = 'tasmeer-multi-handover'; const READY = 'TM-READY';
const START_MAX = 27000; const LINE_MAX = 30000; // what a start can hold: it goes on Windows' command line, where quotes and backslashes count twice
const MORE_MAX = 148000; // one message by the other way (tried with 150,000: it arrived to the last word)
const SUMMARY_MAX = 40000; const BACK_MAX = 40000; const RULES_MAX = 16000;
const clip = (t, n) => { const s = String(t || '').trim(); return s.length > n ? s.slice(0, n).trimEnd() + ' [...]' : s; };
const clipMid = (t, n) => { const s = String(t || '').trim(); return s.length > n ? s.slice(0, Math.round(n * 0.6)).trimEnd() + '\n[...]\n' + s.slice(-Math.round(n * 0.4)).trimStart() : s; };
const plural = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`;
const timeOf = (it) => Date.parse(it.ts || '') || 0;

// ---------- what was said, as text ----------
// Items of the window (src/history.js) as "USER (time): ...", "YOU: ...", steps in one line. The newest in full; when the room gets short, the
// older ones only by their beginning, and the oldest not at all (it says how many).
function talk(items, { date, room, me = 'YOU' }) {
  const blocks = []; let steps = []; const flush = () => { if (!steps.length) return; const l = steps.map((s) => clip(`${s.name} ${s.detail || ''}`.replace(/\s+/g, ' '), 110)); blocks.push({ quiet: true, text: `  [${plural(l.length, 'step')}: ${l.slice(-14).join('; ')}]` }); steps = []; };
  for (const it of items) {
    if (it.role === 'tool') { steps.push(it); continue; } const gpt = (it.who && it.who.engine === 'codex') || it.src === 'codex'; const by = gpt ? 'GPT (another agent in this chat)' : it.cloud && me === 'YOU' ? 'YOU, in the cloud' : me; let b = null;
    if (it.role === 'user') b = { head: `USER (${date(timeOf(it))}): `, body: it.text }; else if (it.role === 'assistant') b = { head: by + ': ', body: it.text }; else if (it.role === 'plan') b = { head: by + ' PROPOSED A PLAN: ', body: it.text };
    else if (it.role === 'ask') b = { head: by + ' ASKED: ', body: it.questions.map((q) => q.question + (q.options.length ? ` (${q.options.join(' / ')})` : '')).join(' ') }; else if (it.role === 'answered') b = { head: 'USER ANSWERED: ', body: it.skipped ? '(skipped)' : it.pairs.map(([q, a]) => `${q} ${a}`).join('; ') };
    else if (it.role === 'relay') b = { quiet: true, text: `  [message to the chat "${it.to}": ${clip(it.text, 300)}]` }; else if (it.role === 'files') b = { quiet: true, text: `  [showed files: ${it.files.join(', ')}]` }; else if (it.role === 'stopped') b = { quiet: true, text: '  [the user stopped it here]' };
    if (b) { flush(); blocks.push(b); }
  }
  flush(); const out = []; let used = 0; let left = 0;
  for (let i = blocks.length - 1; i >= 0; i -= 1) {
    const b = blocks[i]; const full = used < room * 0.7; if (used >= room) { left = blocks.slice(0, i + 1).filter((x) => !x.quiet).length; break; } if (b.quiet && !full) continue;
    const t = b.quiet ? b.text : b.head + clipMid(b.body, full ? Math.min(24000, Math.max(600, Math.round((room - used) * 0.6))) : 400); used += t.length + 2; out.unshift(t);
  }
  return (left ? `(${plural(left, 'older message')} ${left === 1 ? 'is' : 'are'} not shown.)\n\n` : '') + out.join('\n\n');
}

// ---------- to the cloud ----------
const some = (l, n) => l.slice(0, n).join(', ') + (l.length > n ? `, and ${l.length - n} more` : ''); const large = (n) => `${n} large ${n === 1 ? 'picture, video or the like' : 'pictures, videos and the like'}`;
// -> { start, more }: the text a session starts with, and the message to send right after it when the chat is too long for that ('' if not).
// project: { name, branch, top, changed, left, many, went, nested, keys, big, history } or null. rules: the user's standing instructions on the PC. redact: takes keys and passwords out.
function handover({ items = [], summary = '', rules = '', prompt = '', project = null, uses = [], others = [], mode = 'full', date = (ms) => new Date(ms).toISOString(), redact = (t) => t, max = MORE_MAX }) {
  const p = project; const words = String(prompt || '').trim();
  const where = [p ? `- On a Linux machine in Claude's cloud, in a copy of the project "${p.name}"${p.branch ? `, on the branch ${p.branch}` : ''}, exactly as it was on the PC a moment ago${p.changed ? ` (with the user's ${plural(p.changed, 'file')} that ${p.changed === 1 ? 'is' : 'are'} not committed)` : ''}. On the PC it is in ${p.top}.${p.history === false ? ' Its history was too long to go along: the copy begins with one commit, so nothing can be pushed from here; what you change goes back to the PC, and is pushed there.' : ''}${p.many ? ` ${p.many.toLocaleString('en-US')} files in the folder on the PC are not known to git yet: ${p.went ? `only the ${p.went} this chat worked on went along` : 'none of them went along'}. When you miss a file, say so: the user can name it, or move the chat back.` : p.left ? ` ${plural(p.left, 'new file')} too large to go along stayed on the PC.` : ''}${p.nested && p.nested.length ? ` Folders in it that are git projects of their own did not go along: ${some(p.nested, 12)}.` : ''}${p.keys && p.keys.length ? ` Files that hold keys or a login, by their name or by what stands in them, are not in it as they are on the PC: ${some(p.keys, 12)}.` : ''}${p.big ? ` ${large(p.big.n)} (${p.big.mb} MB) stayed on the PC, because the cloud takes only so much: ${p.big.where.join(', ')}. They are not deleted: leave every mention of them as it is, and say so when a step needs one.` : ''}`
    : "- On a Linux machine in Claude's cloud. No project went along: you are in an empty folder.",
  "- Only on the PC, not here: the user's browsers and logins, every other folder and program, files git ignores (like .env, and installed packages: install those again when a step needs them), the user's own skills, and the tools of Tasmeer Multi (mcp__tasmeer_multi__...).",
  ...(uses.length || others.length ? [`- This chat worked with these on the PC, and you do not have them here: ${[...uses.map((u) => u.replace(/\byour\b/g, "the user's").replace('on this PC', 'on the PC')), ...others.map((o) => `the project "${o.name}" (${o.top})`)].join(', ')}. When what the user wants needs one of them, do not try around it: say in a line or two what is missing, and end your turn.`] : []),
  '- When a step needs the PC, say so in plain words and end your turn: the user moves the chat back with one click.',
  '- Never use a tool whose name begins with mcp__claude-code-remote__: each waits for an OK that nobody can give here, and you would stand still for good. The file .claude/settings.local.json is from the app: leave it as it is.',
  `- ${p ? 'What you change in this project goes into the folder on the PC when the user moves the chat back, committed or not. So push' : 'Push'}, open a pull request or publish only when the user asked for it.`,
  '- Never use the AskUserQuestion tool or plan mode here: the user could not answer you. Put a question at the end of your last message instead.', ...(mode === 'ask' ? ['- The user set this chat to "Ask only": read and answer, but change no files.'] : [])].join('\n');
  const head = `<${TAG}>\nThis is a chat between the user and you, Claude. It went on on the user's PC, in the app Tasmeer Multi; now the user moved it to Claude's cloud, and you carry it on here. What was said so far is below. The user's new message comes after this block: answer it as the next turn of the same conversation.\n\nWhere you are now:\n${where}\n`;
  const foot = `\n</${TAG}>\n\n${words}`; const sum = (rules ? '\nThe user\'s standing instructions, from their CLAUDE.md and notes on the PC. Follow them here too; what they say about programs, folders or skills of the PC does not work here:\n' + clipMid(redact(rules), RULES_MAX) + '\n' : '') + (summary ? "\nClaude Code's own summary of the older part of the chat:\n" + clipMid(redact(summary), SUMMARY_MAX) + '\n' : ''); const room = Math.max(8000, max - head.length - foot.length - sum.length - 400);
  const said = redact(talk(items, { date, room })); const all = head + sum + (said ? '\nThe conversation so far, oldest first:\n\n' + said + '\n' : '') + foot;
  if (all.length <= START_MAX && all.length + (all.match(/["\\]/g) || []).length <= LINE_MAX) return { start: all, more: '' };
  return { start: `The user is moving a chat from their PC to you, in Claude's cloud. What was said in it so far, and what the user wants now, come in the next message. If that message is not here yet, use no tool and do nothing: answer with the one word ${READY} and end your turn. If it is here already, do not say that word: go straight to what the user wants.`, more: all };
}
const ownWords = (t) => { const s = String(t || ''); const i = s.indexOf(`</${TAG}>`); return i < 0 ? s : s.slice(i + TAG.length + 3).trim(); };
const PACK_HEAD = '[Tasmeer Multi: the app fetches what you changed in the project; nobody reads your words for this.';
const packText = (script, { copy = false, parts = 24 } = {}) => `${PACK_HEAD} ${copy ? 'It is only a copy for safety: the chat goes on here as before.' : 'The user moves this chat back to their PC.'}]

1. Run this as one Bash call, unchanged:

\`\`\`bash
${script}
\`\`\`

2. If the two ids after "base" and "final" are the same, or there are more than ${parts} parts, stop there. Otherwise print every part, each with a Bash call of its own that does nothing else: cat /tmp/tm-files/p000, then cat /tmp/tm-files/p001, and so on up to the last one. You may make these calls at the same time.

Change nothing. Then answer with the one word done.`;
const STOP_TEXT = '[Tasmeer Multi: the user pressed Stop. Stop what you are doing now and start nothing new. End your turn with one line that says where things stand.]';
const BEGIN_TEXT = '[Tasmeer Multi: the whole chat is here now. Begin with what the user wants: it stands at the end of the message with the conversation.]';
const CARRY_TEXT = '[Tasmeer Multi: the user moved this chat while you were in the middle of a reply. Carry on from where you stopped; look first at what is already done.]';

// ---------- back to this PC ----------
// items: the cloud's part the one who answers here has not seen. files: what bringIn() said, { error }, or null (no project went along).
function catchUp({ items = [], files = null, date = (ms) => new Date(ms).toISOString(), stillThere = false }) {
  if (!items.some((i) => i.role === 'user' || i.role === 'assistant')) return ''; const some = (l) => l.slice(0, 40).join(', ') + (l.length > 40 ? `, and ${l.length - 40} more` : ''); const f = files; const lines = [];
  if (f && f.error) lines.push(`What it changed in the project did not come back to this PC: ${f.error} The files here are as they were before the chat went to the cloud.`);
  else if (f) {
    if (f.written.length || f.removed.length) lines.push(`What it changed in the project is in the folder here already${f.written.length ? `. Written: ${some(f.written)}` : ''}${f.removed.length ? `. Removed: ${some(f.removed)}` : ''}. Read files again before you rely on what you saw earlier.`); else if (!f.both.length) lines.push('It changed no files in the project.');
    if (f.both.length) lines.push(`These files changed here too in the meantime, so they are still as they were here: ${some(f.both)}. The cloud's versions are in ${path.join(f.keep || '', 'cloud')}, the ones from before the move in ${path.join(f.keep || '', 'before')}: merge them first, and tell the user what you did.`);
  }
  return `<${CATCH_TAG}>\nThis chat went on in Claude's cloud for a while${stillThere ? '' : "; now it is back on the user's PC"}. You did not see the part below: another Claude answered it there. Older messages may be shortened.\n\n${talk(items, { date, room: BACK_MAX, me: 'CLAUDE IN THE CLOUD' })}\n\n${lines.join('\n')}${lines.length ? '\n\n' : ''}Continue as the next turn of this same conversation and answer the user's message below.\n</${CATCH_TAG}>`;
}

// ---------- what a session wrote ----------
const keyOf = (t) => { const s = String(t || '').replace(/\\/g, ''); return (s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '') || s.trim()).slice(0, 200); }; // the reader changes tags and a long text is cut: compared by its first letters
const HAND = keyOf(TAG); const PACK = keyOf(PACK_HEAD); const APP = new Set([STOP_TEXT, CARRY_TEXT, BEGIN_TEXT].map(keyOf));
// A session that says nothing. -> null while that is normal, else { asks: it waits for an OK that only its page on claude.ai can give, tool: the step without an answer, ms }.
const QUIET = Number(process.env.TM_CLOUD_QUIET_MS) || 12 * 60000; // (a command may take ten minutes, a long thought too; a tool that asks for nothing answers in seconds)
function quiet(rec, now) { const since = rec.heard || rec.at; if (!since) return null; const ms = now - since; const w = (rec.waits || [])[0] || ''; const m = /^mcp__(.+?)__(.+)$/.exec(w); const asks = !!m && ms > (m[1] === 'claude-code-remote' ? QUIET / 12 : QUIET / 3); return asks || ms > QUIET ? { asks, tool: m ? m[2] : w, ms } : null; }
const fresh = () => ({ place: 'pc', project: null, accountId: '', id: '', url: '', start: null, last: '', working: 0, steps: 0, touched: 0, safe: null, mode: 'work', sent: [], saying: [], own: [], answers: 0, open: false, turn: false, shown: false, lastEnd: '', hush: '', ready: false, got: false, packing: false, packSeen: false, hold: [], mixed: -1, waits: [], heard: 0, clock: 0, reply: '', asks: '', told: {}, at: 0, files: null, filesTold: false, stillThere: false, pending: '' });
const expect = (rec, text) => { rec.sent = [...rec.sent, keyOf(text)].slice(-20); };
function inputOf(r) { try { const j = JSON.parse(r.text); if (j && typeof j === 'object') return j; } catch { /* a cut row */ } return { description: (/"(?:command|file_path|path|pattern|query|url|prompt|description)":"((?:[^"\\]|\\.)*)/.exec(r.text) || [])[1] || r.text }; }
// What new rows of a session mean for the chat. Rows are told apart by what they are, never by where they stand: a message is listed the moment
// it is sent, so before the answer to what the session was doing then (looked at in real sessions, Dec 29, 2026). Left out: your own words (the
// chat has them), the app's requests, and what answers those: "/model" and "/effort", the word that it is ready, the turn that hands over the
// files. What is not finished on this page is kept in rec:
//   open      a turn is going on, or a message waits for one        shown  this turn did something that belongs to the chat
//   turn      the same, but only by what was read here: a message that was just sent makes it open, and may stand after the app's request
//   hush      the next end is that of a command or of "ready"
//   packing   the app has asked for the files, and the turn that hands them over is not finished
//   packSeen  ... it has begun      hold   rows that came since: whose they are is known only when a turn ends
//   mixed     ... from this one on they may answer you as well (-1: none does)
//   waits     the steps that have no answer yet (their tools), the oldest first      heard  when it last wrote something (quiet())
// -> { items, end, step, steps, reply, asks, ready, packed, packedAt, hidden, rows }. end: '' while it is open, else 'end' or 'failed'. ready: it
// said that it is ready and works on the chat next. packed: the turn that hands over the files is over; packedAt: rec.touched at that moment;
// hidden: the last words that were held back or left out.
const READS = /^(Read|Grep|Glob|LS|NotebookRead|WebFetch|WebSearch|ToolSearch|TodoWrite|Task\w*|Skill|AskUserQuestion|List chats|Read chat|Search chats)$/; // steps that change no file
const PACKS = (r) => (r.who === 'tool' && r.text.includes('/tmp/tm-files')) || (r.who === 'result' && /TM-FILES base /.test(r.text)) || (r.who === 'assistant' && /^done\W*$/i.test(r.text.trim()));
function take(rec, rows) {
  const out = { items: [], end: '', step: null, steps: 0, reply: rec.reply || '', asks: rec.asks || '', ready: false, packed: false, packedAt: 0, hidden: '', rows: rows.length }; let call = false; const open = (on) => { rec.open = on; rec.turn = on; };
  const ts = (ms) => { rec.clock = Math.max(ms || 0, (rec.clock || 0) + 1); return new Date(rec.clock).toISOString(); }; // the reader's times are to the minute: never before what is already there
  // (a note: a command that ran by itself has ended, and may have changed files)
  const add = (it) => { out.items.push(it); open(true); rec.shown = true; if (it.role === 'note' || (it.role === 'tool' && !READS.test(it.name))) rec.touched = (rec.touched || 0) + 1; };
  const plain = (r) => { // a row that belongs to the chat
    if (r.who === 'assistant') { const t = r.text.trim(); add({ role: 'assistant', text: t + (r.cut ? '\n\n[...]' : ''), ts: ts(r.at) }); out.reply = t; out.asks = ''; return; }
    if (r.who === 'tool') { const when = ts(r.at); const it = history.toolItem({ name: r.name, input: inputOf(r), id: 'cloud-' + rec.clock }, when); add(it); out.reply = ''; out.steps += 1; if (it.role === 'tool') out.step = { name: it.name, detail: it.detail }; if (it.role === 'ask') out.asks = (it.questions[0] || {}).question || 'It asks you something.'; return; }
    // Claude Code's own notices come as messages too (a background command that ended): a small note, as in any chat; other marks of its own are nothing for the chat
    const own = r.text.replace(/<\\(?=\/?[a-z]+-)/g, '<'); const n = /^\s*<[a-z]/i.test(own) ? history.normalize('claude', { type: 'user', message: { role: 'user', content: own } }) : null; if (n && !n.some((x) => x.role === 'user')) { for (const x of n) add({ ...x, ts: ts(r.at) }); return; }
    add({ role: 'user', text: r.text, ts: ts(r.at), via: 'claude.ai' }); out.reply = '';
  };
  const waits = rec.waits || (rec.waits = []);
  for (const r0 of rows) {
    if (r0.who === 'tool') waits.push(r0.name || ''); else if (r0.who === 'result' || r0.who === 'either') waits.shift(); else if (['assistant', 'end', 'failed'].includes(r0.who)) waits.length = 0;
    let r = r0; const talk = r.who === 'user' || r.who === 'either'; const was = call; call = r.who === 'tool';
    if (talk) { // the app's own requests and your own words are known by their words
      const k = keyOf(r.text); if (k.startsWith(HAND)) { rec.got = true; open(true); continue; } if (r.text.includes(READY)) { open(true); continue; } if (APP.has(k)) continue; if (k.startsWith(PACK)) { rec.packing = true; rec.packSeen = false; rec.hold = []; rec.mixed = rec.turn ? 0 : -1; continue; }
      const o = (rec.own || []).indexOf(r.text.trim()); if (o >= 0) { rec.own.splice(o, 1); rec.answers = (rec.answers || 0) + 1; continue; } const i = rec.sent.indexOf(k); if (i >= 0) { rec.sent.splice(i, 1); open(true); if (rec.packing && rec.mixed < 0) rec.mixed = rec.hold.length; continue; }
      if (r.who === 'either' && was) continue; // a tool's long answer
    }
    if (r.who === 'assistant') {
      let t = r.text.trim(); if (rec.answers > 0 && /^(Set|Kept|Current|Invalid|Unknown|Could not)\b.{0,60}\b(model|effort)/i.test(t)) { rec.answers -= 1; rec.hush = 'own'; continue; }
      if (rec.ready && t.startsWith(READY)) { t = t.slice(READY.length).trim(); if (!t) { rec.hush = 'ready'; continue; } r = { ...r, text: t }; } if (!t) continue; if (rec.got) rec.ready = false;
    }
    const over = r.who === 'end' || r.who === 'failed'; if (r.who === 'result') { out.asks = ''; if (PACKS(r)) rec.packSeen = true; continue; } if (!over && !talk && r.who !== 'assistant' && r.who !== 'tool') continue;
    if (rec.packing && !over) { if (r.who === 'assistant') out.hidden = r.text.trim(); if (PACKS(r)) { rec.packSeen = true; continue; } if (talk && rec.mixed < 0) rec.mixed = rec.hold.length; rec.hold.push({ who: r.who, name: r.name, text: r.text, at: r.at, ...(r.cut ? { cut: true } : {}) }); continue; }
    if (!over) { plain(r); continue; }
    if (rec.packing) { // whose turn was it? The files' own when they were handed over in it: then only what may answer you is shown
      const seen = rec.packSeen; const at = rec.touched || 0; for (const x of seen ? (rec.mixed < 0 ? [] : rec.hold.slice(rec.mixed)) : rec.hold) plain(x); rec.hold = []; if (seen) { rec.packing = false; rec.packSeen = false; out.packed = true; out.packedAt = at; if (!rec.shown) continue; }
    }
    const hush = rec.hush; rec.hush = ''; if (hush === 'ready' && rec.got) { rec.ready = false; out.ready = true; } if (hush && !rec.shown) continue; open(false); rec.shown = false; rec.lastEnd = r.who; out.asks = '';
  }
  if (out.items.length) out.ready = false; out.end = rec.open ? '' : rec.lastEnd || ''; rec.reply = out.reply; rec.asks = out.asks; return out;
}

// ---------- kept on this PC ----------
const input = { ask: (it) => ['AskUserQuestion', { questions: it.questions.map((q) => ({ ...q, options: q.options.map((label) => ({ label })) })) }], plan: (it) => ['ExitPlanMode', { plan: it.text }], files: (it) => ['SendUserFile', { files: it.files, caption: it.caption }], tool: (it) => [it.name, { description: it.detail }] };
function entryOf(it, model) {
  const e = { uuid: crypto.randomUUID(), timestamp: it.ts }; if (it.role === 'user') return { type: 'user', ...e, ...(it.via ? { entrypoint: it.via } : {}), message: { role: 'user', content: it.text } }; if (it.role === 'note') return { type: 'tm-note', ...e, text: it.text };
  const c = it.role === 'assistant' ? { type: 'text', text: it.text } : input[it.role] ? { type: 'tool_use', id: it.id || '', name: input[it.role](it)[0], input: input[it.role](it)[1] } : null; return c && { type: 'assistant', ...e, message: { role: 'assistant', model: model || '', content: [c] } };
}
const itemsOf = (e) => (e.type === 'tm-note' ? [{ role: 'note', text: e.text, ts: e.timestamp }] : history.normalize('claude', e));
function createStore({ dir, now = Date.now }) {
  const at = () => (typeof dir === 'function' ? dir() : dir); const file = () => path.join(at(), 'cloud-chats.json'); let mem = null; // (dir may be a function: the app knows its folder only once it starts)
  const all = () => { if (mem) return mem; mem = {}; try { const j = JSON.parse(fs.readFileSync(file(), 'utf8')); if (j && j.chats && typeof j.chats === 'object') mem = j.chats; } catch { /* none yet */ } return mem; };
  const save = () => { try { fs.mkdirSync(at(), { recursive: true }); fs.writeFileSync(file() + '.tmp', JSON.stringify({ v: 1, chats: all() }, null, 1)); fs.renameSync(file() + '.tmp', file()); } catch { /* the next change tries again */ } };
  const fileOf = (key) => path.join(at(), 'cloud-chats', String(key).replace(/[^A-Za-z0-9._-]+/g, '-').slice(0, 100) + '.jsonl'); const has = (key) => Object.prototype.hasOwnProperty.call(all(), key); const rec = (key) => (has(key) ? { ...fresh(), ...all()[key] } : fresh()); const put = (key, r) => { all()[key] = r; save(); };
  const write = (key, items, model) => { const l = items.map((it) => entryOf(it, model)).filter(Boolean); if (!l.length) return; fs.mkdirSync(path.dirname(fileOf(key)), { recursive: true }); fs.appendFileSync(fileOf(key), l.map((e) => JSON.stringify(e) + '\n').join('')); };
  const stamp = (key) => { const r = rec(key); r.clock = Math.max(now(), (r.clock || 0) + 1); put(key, r); return new Date(r.clock).toISOString(); };
  return { rec, put, has, fileOf, save, keys: () => Object.keys(all()),
    say(key, text) { const it = { role: 'user', text, ts: stamp(key) }; write(key, [it]); return it; }, note(key, text) { const it = { role: 'note', text, ts: stamp(key) }; write(key, [it]); return it; }, add(key, items, { model = '' } = {}) { write(key, items, model); },
    items(key, after = 0) { let s = ''; try { s = fs.readFileSync(fileOf(key), 'utf8'); } catch { return []; } const out = []; for (const l of s.split('\n')) { if (!l) continue; try { out.push(...itemsOf(JSON.parse(l))); } catch { /* a cut line */ } } return after ? out.filter((x) => timeOf(x) > after) : out; },
    move(from, to) { if (!has(from) || from === to) return; all()[to] = all()[from]; delete all()[from]; try { fs.renameSync(fileOf(from), fileOf(to)); } catch { /* nothing written yet */ } save(); },
    copy(from, to, until = Infinity) { const l = this.items(from).filter((x) => timeOf(x) <= until); if (!l.length) return; const r = rec(from); put(to, { ...fresh(), accountId: r.accountId, model: r.model, clock: r.clock, at: Math.min(r.at || 0, until), files: r.files, filesTold: r.filesTold }); write(to, l, r.model); },
    remove(key) { if (has(key)) { delete all()[key]; save(); } try { fs.unlinkSync(fileOf(key)); } catch { /* none */ } } };
}

// ---------- which project a chat works on ----------
// Many chats run in one folder and work in another (a workspace with several projects, a worktree). So the chat's newest steps are looked at:
// the git project of every path in them counts, changing a file more than reading one, the newest most. -> project folders, the best first.
const PATHS = process.platform === 'win32' ? [/([A-Za-z]:[\\/][^\s"'<>|*?;&()]+)/g, /(?:^|[\s"'=(])(\/[a-zA-Z]\/[^\s"'<>|*?;&()]+)/g] : [/(?:^|[\s"'=(])(\/[^\s"'<>|*?;&()]{2,})/g]; const QUOTED = /"((?:[A-Za-z]:[\\/]|\/)[^"\n]+)"|'((?:[A-Za-z]:[\\/]|\/)[^'\n]+)'/g;
const real = (p) => (process.platform === 'win32' ? p.replace(/^\/([a-zA-Z])\//, (_, d) => d.toUpperCase() + ':\\').replace(/\//g, '\\') : p); const same = (p) => (process.platform === 'win32' ? p.toLowerCase() : p);
const isAbs = (p) => (process.platform === 'win32' ? /^([A-Za-z]:[\\/]|\/[a-zA-Z]\/)/ : /^\//).test(p);
function pathsIn(x, out = []) {
  if (typeof x === 'string') { const s = x.slice(0, 4000); if (isAbs(s) && !/\n/.test(s)) out.push(real(s)); for (const m of s.matchAll(QUOTED)) out.push(real(m[1] || m[2])); for (const re of PATHS) for (const m of s.matchAll(re)) out.push(real(m[1])); }
  else if (x && typeof x === 'object') for (const v of Object.values(x)) pathsIn(v, out); return out;
}
function tail(file, max) { const fd = fs.openSync(file, 'r'); try { const size = fs.fstatSync(fd).size; const b = Buffer.alloc(Math.min(size, max)); fs.readSync(fd, b, 0, b.length, size - b.length); const s = b.toString('utf8'); return size > max ? s.slice(s.indexOf('\n') + 1) : s; } finally { fs.closeSync(fd); } }
function callsIn(files, max) { // the steps in a chat's files, oldest first: { w: 3 for one that changes a file, x: what it was given }
  const calls = []; for (const f of files) { let s = ''; try { s = tail(f, max); } catch { continue; } for (const l of s.split('\n')) { if (!/"(tool_use|function_call|custom_tool_call|local_shell_call)"/.test(l)) continue; try { const e = JSON.parse(l); for (const c of (e.message && Array.isArray(e.message.content) ? e.message.content : [])) if (c.type === 'tool_use') calls.push({ w: /^(Edit|Write|MultiEdit|NotebookEdit)$/.test(c.name) ? 3 : 1, x: c.input, n: c.name }); const p = e.payload; if (p && /_call$/.test(p.type || '')) { let a = p.arguments || p.input || p.action; if (typeof a === 'string') try { a = JSON.parse(a); } catch { /* a patch, a script */ } calls.push({ w: /patch|write|edit/i.test(p.name || '') ? 3 : 1, x: a, n: p.name || '' }); } } catch { /* a cut line */ } } } return calls;
}
const projectsOf = (o) => rank(o).map((x) => x.top);
function rank({ files = [], cwd = '', skip = [os.tmpdir()], max = 3 * 1024 * 1024 }) { // the same with how much each counts: { top, n }
  const calls = callsIn(files, max);
  const tops = new Map(); const topOf = (p) => { const d = /\.[^\\/.]{1,8}$/.test(p) ? path.dirname(p) : p; const k = same(d); if (!tops.has(k)) tops.set(k, gitTop(d) || ''); return tops.get(k); }; const out = new Map(); const shut = skip.filter(Boolean).map((s) => same(path.resolve(s)) + path.sep);
  const count = (top, n) => { if (!top || shut.some((s) => (same(top) + path.sep).startsWith(s))) return; const k = same(top); const o = out.get(k) || { top, n: 0 }; o.n += n; out.set(k, o); };
  calls.reverse().slice(0, 400).forEach((c, i) => { for (const top of new Set(pathsIn(c.x).map(topOf))) count(top, c.w * 0.97 ** i); }); if (cwd) count(gitTop(cwd), 0.05);
  return [...out.values()].sort((a, b) => b.n - a.n);
}
// What a chat lately used that is only on the PC (its last steps; once is by chance): the panel says it before the chat goes, and Claude there is told.
const USES = [['GitHub with your login', (n, s) => /\bgh\s+(pr|run|api|repo|release|workflow|issue|auth)\b|\bgit\s+(push|fetch|pull|ls-remote)\b/.test(s)], ['your browsers', (n) => /browser_|claude-in-chrome|playwright|Claude_Browser/i.test(n)], ['a server on this PC (localhost)', (n, s) => /\b(localhost|127\.0\.0\.1):\d{2,5}\b/.test(s)], ['PowerShell', (n, s) => n === 'PowerShell' || /\bpowershell(\.exe)?\s+-/i.test(s)]];
function usesOf({ files = [], steps = 150, max = 4 * 1024 * 1024 }) {
  const calls = callsIn(files, max).slice(-steps).map((c) => { const x = c.x || {}; const v = x.command || x.cmd || ''; return [c.n || '', Array.isArray(v) ? v.join(' ') : String(v)]; }); const out = USES.filter(([, is]) => calls.filter(([n, s]) => is(n, s)).length > 1).map(([label]) => label);
  const apps = new Map(); for (const [n] of calls) { const m = /^mcp__(.+?)__/.exec(n); if (m && !/^(tasmeer_multi|claude-code-remote|ide|ccd_.*|claude-in-chrome|playwright|Claude_Browser)$/.test(m[1])) { const k = m[1].replace(/^claude_ai_/, '').replace(/_/g, ' '); apps.set(k, (apps.get(k) || 0) + 1); } } const l = [...apps].filter(([, n]) => n > 1).map(([k]) => k); if (l.length) out.push('the tools of ' + some(l, 3)); return out;
}
// The files of one project that a chat's steps and your last words name, as git writes them (small letters on Windows): whole paths in it, the
// words of a command that look like one, and the same in the cloud (there a project is /home/user/<name>).
function touchedIn({ files = [], top, text = '', max = 8 * 1024 * 1024 }) {
  const root = same(path.resolve(top)) + path.sep; const out = new Set(); const put = (rel) => { const r = rel.replace(/\\/g, '/').replace(/^\.\//, '').replace(/[.:!?/]+$/, ''); if (r && r.length < 400 && !r.split('/').includes('..')) out.add(same(r)); };
  const whole = (x) => { for (const p of pathsIn(x)) { const a = path.resolve(p); if (same(a).startsWith(root)) put(a.slice(root.length)); } }; const words = (s) => { for (const w of String(s || '').slice(0, 8000).split(/[\s"'`<>|;&()=,]+/)) { const v = w.replace(/^\/home\/user\/[^/]+\//, ''); if (/[./\\]/.test(v) && !isAbs(v) && !v.startsWith('/')) put(v); else if (/^[\w-]{3,}$/.test(v)) put(v); } };
  for (const c of callsIn(files, max)) { whole(c.x); const x = c.x || {}; for (const v of [x.command, x.cmd, x.description]) words(Array.isArray(v) ? v.join(' ') : v); } whole(text); words(text); return out;
}
// The newest summary Claude Code wrote of a long chat: { text, at }, or null.
function summaryOf(file, max = 30 * 1024 * 1024) {
  let s = ''; try { s = tail(file, max); } catch { return null; } const i = s.lastIndexOf('"isCompactSummary":true'); if (i < 0) return null; const from = s.lastIndexOf('\n', i) + 1; const to = s.indexOf('\n', i);
  try { const e = JSON.parse(s.slice(from, to < 0 ? undefined : to)); const c = e.message && e.message.content; const text = typeof c === 'string' ? c : (Array.isArray(c) ? c.map((x) => x.text || '').join('\n') : ''); return text ? { text, at: Date.parse(e.timestamp) || 0 } : null; } catch { return null; }
}

module.exports = { some, large, TAG, READY, STOP_TEXT, CARRY_TEXT, BEGIN_TEXT, handover, ownWords, packText, catchUp, fresh, expect, take, createStore, keyOf, projectsOf, rank, usesOf, quiet, touchedIn, summaryOf, timeOf };
