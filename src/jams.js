// A jam (Dec 31, 2026): several full chats, of any engine and as many as you like, working as equals on one job and talking on one
// shared PAGE, a file you see inside the app. The idea is Tasmeer's: on Dec 30 four chats of three makers built one thing together for
// five hours in a Word file on the desktop (140 messages). What they had to make up for themselves there is built in here: one writer
// at a time, who is called, who waits for whom, and nobody has to look at the file every few minutes, because the app wakes them.
// This file is what is remembered and the rules, as plain functions; it starts nothing. The hub's side is src/jamhub.js, the window's
// src/ui/jam.js. Each jam is a folder of its own in the app's data folder: jams/<id>/ jam.json, page.md (the page to read), pics/.
//   jam:  { id, name, folder, createdAt, state: 'on'|'paused'|'still'|'over', why, untilDone, seats, gone: [seats that left], posts, turns, talk }
//   seat: { id, name, hue, engine, key, keys, accountId, model, effort, speed, mode, made (its chat was made for the jam), copy: { path, branch },
//           read (the last post it was given), failedAt (the last post when it could not start or stopped: older ones do not start it again), owes (it has not answered yet what you wrote to it alone), stand: 'new'|'working'|'resting'|'waiting'|'done'|'stopped', waits: [seat ids], note, told, at }
//   post: { n, at, by: 'you'|'app'|seat id, to: [seat ids] (none and !all: said to nobody), all, user (it asks you), kind: 'say'|'plan'|'result'|'note', text, files, mid (said on the way, before its turn was over) }
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MAX_JAMS = 80; const MAX_POSTS = 4000; const PIC_MB = 25;
const NAME = { claude: 'Claude', codex: 'GPT', antigravity: 'Gemini' };
const HUES = { claude: 4, codex: 4, antigravity: 2 }; // how many colours each maker has (src/ui/jam.css): two chats of one maker still look different
const STANDS = ['new', 'working', 'resting', 'waiting', 'done', 'stopped'];
const PICTURE = /\.(png|jpe?g|gif|webp|bmp|svg)$/i;

const oneLine = (t, n) => String(t == null ? '' : t).replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n).trim();
const block = (t, n) => String(t == null ? '' : t).replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim().slice(0, n).trim();
const isFolder = (f) => { try { return fs.statSync(f).isDirectory(); } catch { return false; } };
const clip = (t, n) => (t.length > n ? t.slice(0, n).trimEnd() + ' [...]' : t);

// ---------- names ----------
const EVERYBODY = /^(all|everyone|everybody)$/i; const THE_USER = /^(user|you)$/i;
function nameFor(engine, taken) { const low = new Set((taken || []).map((x) => String(x).toLowerCase())); const base = NAME[engine] || 'Chat'; for (let i = 1; ; i += 1) if (!low.has(`${base} ${i}`.toLowerCase())) return `${base} ${i}`; }
function cleanName(name, taken) { // a name that can be called with @ and is nobody else's
  const low = new Set((taken || []).map((x) => String(x).toLowerCase())); let n = oneLine(String(name || '').replace(/[@"[\]<>|`*]+/g, ' '), 32) || 'Chat';
  if (EVERYBODY.test(n) || THE_USER.test(n) || n === 'Chat') n += ' 1';
  if (!low.has(n.toLowerCase())) return n; for (let i = 2; ; i += 1) if (!low.has(`${n} (${i})`.toLowerCase())) return `${n} (${i})`;
}

// ---------- who is called ----------
const squash = (s) => String(s).toLowerCase().replace(/[\s_-]+/g, '');
// Does `text` begin with this name? Written with spaces, underscores, dashes or none; the next character must not go on with the word.
function begins(text, name) {
  const want = squash(name); let i = 0; let got = 0;
  while (got < want.length && i < text.length) { const c = text[i].toLowerCase(); if (/[\s_-]/.test(c)) { if (!got) return 0; i += 1; continue; } if (c !== want[got]) return 0; got += 1; i += 1; }
  return got === want.length && !/[A-Za-z0-9]/.test(text[i] || '') ? i : 0;
}
// { all, user, to: [seat ids] }. An @ before a name calls it. Where nobody is called with an @, a sentence that begins with names and a
// colon, a comma or "please" calls them, as they wrote to each other on Dec 30 ("Pushed. GPT 1: please take it"; tried on those 136
// real messages). Not in code blocks or quotes, not in a list ("- GPT 1: the tests" says who does what), and nobody calls itself.
function calls(text, seats, from) {
  const out = { all: false, user: false, to: [] }; const hit = new Set(); const long = [...(seats || [])].sort((a, b) => squash(b.name).length - squash(a.name).length);
  const code = (line, k) => (line.slice(0, k).split('`').length % 2 === 0 && line.indexOf('`', k) > 0); // inside `code`: "the `@all` decorator" calls nobody
  const body = String(text || '').replace(/\r\n?/g, '\n').replace(/^[ \t]*(`{3,}|~{3,})[\s\S]*?(^[ \t]*\1`*[ \t]*$|$(?![\s\S]))/gm, '\n').split('\n').filter((l) => !/^\s*>/.test(l));
  for (const line of body) for (let k = line.indexOf('@'); k >= 0; k = line.indexOf('@', k + 1)) {
    if (/[A-Za-z0-9._%+-]/.test(line[k - 1] || '')) continue; const rest = line.slice(k + 1).replace(/^\[/, ''); const word = (/^[A-Za-z]+/.exec(rest) || [''])[0];
    const s = long.find((x) => begins(rest, x.name)); if (s) { if (s.id !== from) hit.add(s.id); continue; }
    if (/^[-/_\d]\S/.test(rest.slice(word.length)) || code(line, k)) continue; // "@all-contributors", "@user/pkg"
    if (EVERYBODY.test(word)) out.all = true; else if (THE_USER.test(word)) out.user = true;
  }
  if (!hit.size && !out.all) for (const line of body) {
    if (/^\s*([-*+\u2022]|\d+[.)])\s/.test(line)) continue;
    for (const part of line.split(/(?<=[.!?)])\s+/)) { // names at the start of a sentence: "GPT 1:", "Claude 1, GPT 1:", "GPT 1 and Claude 1, please"
      let t = part.replace(/^[\s*_`]+/, ''); const some = [];
      for (;;) { const s = long.find((x) => begins(t, x.name)); if (!s) break; t = t.slice(begins(t, s.name)); some.push(s.id); const j = /^[*_`\s]*(?:,|&|\/|and\b)[*_`\s]*/i.exec(t); if (!j || !long.some((x) => begins(t.slice(j[0].length), x.name))) break; t = t.slice(j[0].length); }
      if (some.length && /^[*_`\s]*[:,]|^[*_`]*\s+please\b/i.test(t)) for (const id of some) if (id !== from) hit.add(id);
    }
  }
  out.to = (seats || []).filter((s) => hit.has(s.id)).map((s) => s.id); return out;
}

// ---------- the last line of a turn ----------
const END = /^[\s>*_`#-]*JAM\s*[*_`]*\s*[:-]\s*[*_`]*\s*(working|waiting|done)\b[*_`]*[\s:,.-]*(.*?)[\s*_`]*$/i;
function readEnd(text) { // { text without it, state, rest }: only near the end, on a line of its own
  const lines = String(text || '').replace(/\r\n?/g, '\n').trimEnd().split('\n');
  for (let i = lines.length - 1, seen = 0; i >= 0 && seen < 4; i -= 1) {
    if (!lines[i].trim()) continue; seen += 1; const m = END.exec(lines[i]); if (!m) continue;
    lines.splice(i, 1); return { text: lines.join('\n').trim(), state: m[1].toLowerCase(), rest: m[2].trim() };
  }
  return { text: lines.join('\n').trim(), state: '', rest: '' };
}
const PHRASE = '(?:ok|okay|done|noted|read(?: it)?|understood|acknowledged|agreed|got it|thanks?(?: you)?|standing by|waiting|nothing(?: new| to add| more| further| else)?(?: from me)?(?: here)?(?: for now)?|no (?:reply|answer|changes?|action)(?: is| are)?(?: needed| required)?(?: from me)?)';
const NOTHING = new RegExp(`^${PHRASE}(?:[\\s,.;!-]+(?:and )?${PHRASE})*[\\s.!]*$`, 'i'); // the whole message is made of such phrases ("Read the code." is not)
const saysNothing = (t) => { const s = oneLine(String(t || '').replace(/[()[\]*_`]+/g, ' '), 400); return !s || NOTHING.test(s); };
const kindOf = (t) => { const m = /^[\s*_#`]*(PLAN|RESULT)(?=[\s*_`]*([:.\-\n]|$))/i.exec(String(t || '')); return m ? m[1].toLowerCase() : 'say'; };

// ---------- the page as a file ----------
const stamp = (ms) => new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const whoOf = (jam, id) => jam.seats.find((s) => s.id === id) || (jam.gone || []).find((s) => s.id === id) || null;
const nameOf = (jam, by) => (by === 'you' ? 'You' : by === 'app' ? 'Tasmeer Multi' : (whoOf(jam, by) || { name: 'A chat that left' }).name);
function toWords(jam, p) { const names = (p.to || []).map((id) => nameOf(jam, id)); if (p.user) names.push('the user'); return p.all ? 'to everyone' : names.length ? 'to ' + names.join(', ') : ''; }
const fileLines = (p) => (p.files || []).map((f) => `${PICTURE.test(f.path) ? '!' : ''}[${f.name}](<${f.path}>)`).join('\n');
function postText(jam, p) {
  if (p.kind === 'note') return `*${p.text}* | ${stamp(p.at)}`; const to = toWords(jam, p);
  return [`## ${nameOf(jam, p.by)}${to ? ', ' + to : ''} | ${stamp(p.at)}`, p.text, fileLines(p)].filter(Boolean).join('\n\n');
}
const pageText = (jam) => [`# ${jam.name}`, `The shared page of ${jam.seats.length} chats in Tasmeer Multi. The app writes this file: read it, do not edit it.`, ...jam.posts.map((p) => postText(jam, p))].join('\n\n') + '\n';

// ---------- what a chat is told ----------
const HEAD = (jam) => `[Tasmeer Multi jam "${oneLine(jam.name, 80).replace(/["\]]/g, "'")}"`;
const DIRECT = '[The user writes to you alone, in your own chat. The others do not see this:]';
const REPORT = 'Your last message stayed in your own chat, because the user had written to you alone. Put on the page what the others must know of your work, and nothing of what the user said to you alone. If there is nothing, write only your JAM line.';
const OWES = 'You have not answered yet what the user wrote to you alone. Answer that first, here in this chat: the last message of this turn stays here too. What the others must know, say on the page yourself, and nothing of what the user said to you alone.';
const madeBy = (s) => NAME[s.engine] || 'Chat';
// The one that writes the plan and the result: the first of those your last words were for (one you left out is never woken for it).
const opener = (jam) => { const p = jam.posts.filter((x) => x.by === 'you').pop(); return (p && !p.all && jam.seats.find((s) => p.to.includes(s.id))) || jam.seats[0]; };
// Every name in some words, in the order the chats sit: "waiting for @Terms and Conditions and @GPT 1". 'you' for the user.
function namesIn(text, seats, self) {
  const t = String(text || ''); const long = [...seats].sort((a, b) => squash(b.name).length - squash(a.name).length); const hit = new Set();
  for (let i = 0; i < t.length;) { if (!/[A-Za-z0-9]/.test(t[i]) || /[A-Za-z0-9]/.test(t[i - 1] || '')) { i += 1; continue; } const rest = t.slice(i); const s = long.find((x) => begins(rest, x.name)); if (s) { hit.add(s.id); i += begins(rest, s.name); continue; } const word = /^[A-Za-z0-9]+/.exec(rest)[0]; if (THE_USER.test(word)) hit.add('you'); else if (EVERYBODY.test(word)) for (const x of seats) hit.add(x.id); i += word.length; }
  return [...(hit.has('you') ? ['you'] : []), ...seats.map((s) => s.id).filter((id) => hit.has(id) && id !== self)];
}
function intro(jam, me, { page = '', say = '', tool = '', heavy = '', branches = {} } = {}) {
  const first = opener(jam); const branch = (s) => (s.copy && s.copy.branch) || branches[s.id] || ''; const copies = jam.seats.filter(branch); // branches: of the copies that are still being made
  return [
    `You are "${me.name}", one of ${jam.seats.length} chats that work together as equals on one job for the user. Nobody here is anybody's helper or boss. The others:`,
    ...jam.seats.filter((s) => s.id !== me.id).map((s) => `- ${s.name} (${madeBy(s)}${s.model ? ', ' + s.model : ''}${s.folder && s.folder !== me.folder ? ', in ' + s.folder : ''})`), '',
    `You all write on one shared page. The user reads it live and writes on it too. The whole page is the file ${page} : read it whenever you want; the app writes it, so never edit it.`, '',
    'How to speak:',
    '- The last message of each of your turns goes on the page by itself. Write it for the others: what you did, what you checked and saw, what is open. Short and plain, no greeting, no thanks.',
    tool ? `- To say something while you are still working, call mcp__tasmeer_multi__send_message with to: "${tool}". It is on the page at once.` : `- To say something while you are still working, write it into a new file (any name, ending in .md) in the folder "${say}" and nowhere else: it is on the page a second later and the file is taken away.`,
    '- Do that as soon as others need it: when you take a part, when a part is ready, when you find something that changes their work. Do not repeat it in your last message.',
    '- @Name calls a chat: the app wakes it with your words. @all calls everybody. Without an @ your words are only on the page. Call a chat only when it has to do or know something now.',
    '- @user asks the user. Only for a decision that nobody here can make: say what you recommend, and go on with everything that does not depend on it.',
    '- A picture: put its path in your message, ![what it shows](C:\\folder\\picture.png). The user sees it on the page.', '',
    'How to work together:',
    me.id === first.id ? '- You open. If the user wants something done, look at the job first, then write the plan: who does what, with its files or its branch, in what order, who joins and tests the whole at the end, and how all of you will know that it is finished. Begin that message with the word PLAN and call @all. It stays at the top of the page; a newer message that begins with PLAN replaces it. Then do your own part.'
      : `- ${first.name} writes the plan: who does what. Until it is on the page, read what you need and change nothing; then end your turn with JAM: waiting @${first.name}. If you know something that makes the plan better, say it.`,
    '- If the user only asks something, no plan is needed: answer it yourself, from what you know and checked, without waiting for the others.',
    '- Take a part by saying so, with the files or the branch you will change. What another one took is theirs: ask, do not edit it.',
    copies.length ? `- Each of you works in a copy of the project of its own, on its own branch: ${jam.seats.map((s) => `${s.name}: ${branch(s) || 'its own folder, no copy'}`).join('; ')}. Commit there. The plan says who joins the branches.` : '- You may all be in the same folder: read a file again right before you change it, and commit only what is yours.',
    "- Check each other's work and say plainly what is wrong and how you saw it. Take being corrected the same way. Do not agree out of politeness.",
    "- What the user says on the page counts for everybody. If the user tells you something in your own chat that matters to the others, put it on the page in the user's exact words, not in yours.",
    heavy ? `- This is one PC with little memory, and it crashes when two heavy runs go at once. Start every heavy command (a whole test suite, a build, a type check, a browser) with: node "${heavy}" "your command" . It waits for its turn and for memory, runs it, and gives you its output and end code. Small runs, like one test file, go without it.`
      : '- This is one PC with little memory: one heavy run at a time for all of you (a whole test suite, a build, a type check, a browser). Say on the page that you take the PC, and that it is free again.',
    '- Merge, publish, send or delete something outside your folders only if the user asked for it.', '',
    'End every turn with one last line of its own. The app reads it and takes it away:',
    'JAM: working   (you have more to do: the app starts your next turn at once)',
    'JAM: waiting @Name   (you need something from them first: you are woken when they call you, or when their turn is over)',
    'JAM: done   (your part is finished and checked and nothing on the page still waits for you)'].join('\n');
}
// What is new on the page for one chat: the newest words in full, older ones shortened, about 24,000 characters in all.
function news(jam, me, page) {
  const list = jam.posts.filter((p) => p.n > me.read && p.by !== me.id && p.kind !== 'note'); const out = []; let budget = 24000; let left = 0;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    if (budget <= 0) { left = i + 1; break; }
    const p = list[i]; const t = [`${nameOf(jam, p.by)}${toWords(jam, p) ? ', ' + toWords(jam, p) : ''} (${stamp(p.at)}):`, clip(p.text, p.by === 'you' || budget > 12000 ? 9000 : 700), fileLines(p)].filter(Boolean).join('\n'); budget -= t.length; out.unshift(t);
  }
  if (left) out.unshift(`(${left} older ${left === 1 ? 'message is' : 'messages are'} not shown here. The whole page: ${page})`);
  return { text: out.join('\n\n'), list };
}
const SHORT = (me, { say = '', tool = '' } = {}) => `(You are ${me.name}. Your last message of this turn goes on the page; @Name calls a chat; end with JAM: working, JAM: waiting @Name, or JAM: done.${tool ? ` To speak before that: send_message to "${tool}".` : say ? ` To speak before that: a new file (any name, ending in .md) in the folder "${say}".` : ''})`; // said again each time: a long work forgets its first message
// The message that starts a chat's next turn. more: words of the app itself (go on; nobody works; write the result).
function wakeText(jam, id, { page = '', say = '', tool = '', heavy = '', branches = {}, first = false, more = '' } = {}) {
  const me = whoOf(jam, id); const n = news(jam, me, page); const from = [...new Set(n.list.map((p) => nameOf(jam, p.by)))];
  return [`${HEAD(jam)}${from.length ? ', new on the page from: ' + from.join(', ') : ''}]`, first ? intro(jam, me, { page, say, tool, heavy, branches }) : '', first && n.text ? 'The page so far:' : '', n.text, more, first ? '' : SHORT(me, { say, tool })].filter(Boolean).join('\n\n');
}
// The user wrote to a chat of the jam in its own window: it gets what is new on the page along, and answers there, not on the page.
function directText(jam, id, prompt, o = {}) {
  const me = whoOf(jam, id); const n = news(jam, me, o.page || ''); const from = [...new Set(n.list.map((p) => nameOf(jam, p.by)))];
  if (!o.first && !n.text) return prompt;
  return [`${HEAD(jam)}${from.length ? ', new on the page from: ' + from.join(', ') : ''}]`, o.first ? intro(jam, me, o) : '', n.text, n.list.some((p) => forIt(p, id)) ? 'What the page asks of you comes to you again as a turn of its own, after this one: now only answer the user.' : '', 'Your answer to the user below stays in this chat. Put on the page what the others must know.', DIRECT, prompt].filter(Boolean).join('\n\n');
}
// You write to it alone while it works for the jam: the words join its turn, and its last message then stays in its chat too.
const midText = (jam, prompt, { say = '', tool = '' } = {}) => [`${HEAD(jam)}]`, `The user writes to you alone, in the middle of your work. Answer the user here, in this chat. Your last message of this turn stays in this chat too: what the others must know, say on the page yourself (${tool ? `send_message to "${tool}"` : `a new file, any name, ending in .md, in the folder "${say}"`}), and nothing of what the user says to you here.`, DIRECT, prompt].join('\n\n');
// A wake-up message in a chat's own history, for the window: { name, from: [names], text, direct (the user's own words, when there are some) }
function readWake(text) {
  const t = String(text || ''); const m = /^\[Tasmeer Multi jam "([^"\]]*)"(?:, new on the page from: ([^\]]*))?\]\s*/.exec(t); if (!m) return null;
  const at = t.indexOf(DIRECT); return { name: m[1], from: m[2] ? m[2].split(', ') : [], text: t.slice(m[0].length, at < 0 ? undefined : at).trim(), direct: at < 0 ? '' : t.slice(at + DIRECT.length).trim() };
}

// ---------- who starts next, and when it ends ----------
const forIt = (p, id) => p.by !== id && (p.all || (p.to || []).includes(id));
// The chats that have a reason to start now, in the order they sit: called, the one they wait for has spoken, or they said they go on.
// What the other one says on the way does not wake a chat that waits for it: that comes when its turn is over (in the second real jam
// chats were started for "I take the tests" and could do nothing yet).
function due(jam) {
  if (jam.state !== 'on') return []; const busy = (id) => jam.seats.some((s) => s.id === id && s.stand === 'working');
  return jam.seats.filter((s) => {
    const fresh = jam.posts.filter((p) => p.n > s.read && p.by !== s.id && p.kind !== 'note');
    if (fresh.some((p) => p.by === 'you' && forIt(p, s.id) && p.n > (s.failedAt || 0))) return true; if (!jam.untilDone || s.stand === 'stopped') return false;
    return s.stand === 'working' || fresh.some((p) => forIt(p, s.id)) || (s.stand === 'waiting' && fresh.some((p) => (s.waits || []).includes(p.by) && !(p.mid && busy(p.by))));
  });
}
// How the jam stands when nobody works and nobody is due.
function standing(jam) {
  if (jam.seats.every((s) => s.stand === 'new')) return { is: 'ready', why: '' };
  const open = jam.seats.filter((s) => s.stand !== 'done' && s.stand !== 'new'); if (!open.length) return { is: 'over', why: '' }; // one that nobody has spoken to yet holds nothing up
  const say = (s) => (s.stand === 'waiting' ? `${s.name} waits for ${(s.waits || []).map((id) => nameOf(jam, id)).join(', ') || 'something'}` : s.stand === 'stopped' ? `${s.name} stopped${s.note ? ': ' + s.note.replace(/\.$/, '') : ''}` : `${s.name} did not say that it is done`);
  return { is: 'still', why: open.map(say).join('. ') + '.', open: open.map((s) => s.id) };
}
const MANY = (jam) => Math.max(120, jam.seats.length * 40); // turns without a word from you, then they ask (the five hours of Dec 30: about 35 for each chat)
const talkLimit = (jam) => Math.max(8, jam.seats.length * 4); // turns in a row in which nobody did anything but talk
const onlyTalk = (jam) => (jam.talk || 0) >= talkLimit(jam);
function words(jam, live = {}) { // a line under the jam in the list. live: { working, asks }
  if (live.asks) return `${live.asks} ${live.asks === 1 ? 'waits' : 'wait'} for you`; if (live.working) return `${live.working} of ${jam.seats.length} working`;
  if (jam.state === 'paused') return 'Paused'; if (jam.state === 'over') return 'Finished'; if (jam.state === 'still') return 'Stands still'; return `${jam.seats.length} chats`;
}

// ---------- the store ----------
function createJams({ dir, now = Date.now, newId = () => crypto.randomBytes(5).toString('hex') }) {
  const home = () => path.join(dir(), 'jams'); const folder = (id) => path.join(home(), id); const pageFile = (id) => path.join(folder(id), 'page.md');
  let items = null; const timers = new Map(); const wrote = new Map(); // wrote: the page file as this app last left it (its length), to notice words somebody else put there
  const sizeOf = (f) => { try { return fs.statSync(f).size; } catch { return -1; } };
  function load() {
    if (items) return items; items = []; let names = []; try { names = fs.readdirSync(home()); } catch { return items; } // none yet
    for (const id of names) {
      const f = path.join(folder(id), 'jam.json'); let raw; try { raw = fs.readFileSync(f, 'utf8'); } catch { continue; }
      try { const j = JSON.parse(raw); if (!j || j.id !== id || !Array.isArray(j.seats) || !Array.isArray(j.posts)) throw new Error('not a jam'); for (const s of j.seats) if (!STANDS.includes(s.stand)) s.stand = 'resting'; items.push(j); wrote.set(id, sizeOf(pageFile(id))); }
      catch { try { fs.renameSync(f, f + '.bad-' + Date.now()); } catch { /* it stays where it is */ } }
    }
    return items;
  }
  function saveNow(id) {
    clearTimeout(timers.get(id)); timers.delete(id); const j = get(id); if (!j) return; fs.mkdirSync(folder(id), { recursive: true });
    const f = path.join(folder(id), 'jam.json'); fs.writeFileSync(f + '.tmp', JSON.stringify(j)); fs.renameSync(f + '.tmp', f);
  }
  function save(id) { if (timers.has(id)) return; const t = setTimeout(() => { try { saveNow(id); } catch { timers.delete(id); /* the next change saves */ } }, 250); if (t.unref) t.unref(); timers.set(id, t); }
  const saveAll = () => { for (const id of [...timers.keys()]) { try { saveNow(id); } catch { /* full disk: nothing more to do here */ } } };
  const get = (id) => load().find((j) => j.id === id) || null;
  const seat = (id, sid) => { const j = get(id); return (j && j.seats.find((s) => s.id === sid)) || null; };
  function byChat(key) { if (key) for (const jam of load()) for (const s of jam.seats) if (s.key === key || (s.keys || []).includes(key)) return { jam, seat: s }; return null; }
  function writePage(j) { fs.mkdirSync(folder(j.id), { recursive: true }); fs.writeFileSync(pageFile(j.id), pageText(j)); wrote.set(j.id, sizeOf(pageFile(j.id))); }

  function newSeat(j, input) {
    const i = input || {}; const engine = NAME[i.engine] ? i.engine : 'claude'; const key = String(i.key || ''); const other = byChat(key);
    if (key && other) return { error: `That chat is already in the jam "${other.jam.name}". Take it out there first.` };
    const all = [...j.seats, ...(j.gone || [])]; const taken = all.map((s) => s.name); const own = oneLine(i.name, 60); let n = 1; while (all.some((s) => s.id === 's' + n)) n += 1;
    const same = all.filter((s) => s.engine === engine).length;
    return { seat: { id: 's' + n, name: own ? cleanName(own, taken) : nameFor(engine, taken), hue: `${engine}-${same % HUES[engine]}`, engine, key, keys: key ? [key] : [], accountId: oneLine(i.accountId, 60), model: oneLine(i.model, 80), effort: oneLine(i.effort, 16), speed: oneLine(i.speed, 24), mode: ['full', 'edit', 'ask'].includes(i.mode) ? i.mode : 'full',
      made: !key, folder: oneLine(i.folder, 400), copy: null, read: 0, stand: 'new', waits: [], note: '', told: false, at: now() } };
  }
  function create(input) {
    const i = input || {}; if (load().length >= MAX_JAMS) return { error: `There are already ${MAX_JAMS} jams. Delete one first.` }; const f = String(i.folder || '').trim(); if (!isFolder(f)) return { error: 'Pick a folder that exists.' };
    const list = Array.isArray(i.seats) ? i.seats : []; if (list.length < 2) return { error: 'A jam needs at least two chats.' }; if (new Set(list.map((s) => s && s.key).filter(Boolean)).size < list.filter((s) => s && s.key).length) return { error: 'The same chat is in it twice.' };
    const jam = { v: 1, id: newId(), name: oneLine(i.name, 80) || 'New jam', named: !!oneLine(i.name, 80), folder: f, createdAt: now(), updated: now(), state: 'on', why: '', untilDone: i.untilDone !== false, own: !!i.own, seats: [], gone: [], posts: [], turns: 0, talk: 0 };
    for (const s of list) { const r = newSeat(jam, s); if (r.error) return r; jam.seats.push(r.seat); }
    items.push(jam); writePage(jam); saveNow(jam.id); return { jam };
  }
  function set(id, x) { // name, state, why, untilDone
    const j = get(id); if (!j) return null; const renamed = 'name' in x && oneLine(x.name, 80) && oneLine(x.name, 80) !== j.name;
    if (renamed) { j.name = oneLine(x.name, 80); j.named = true; } for (const k of ['state', 'why', 'untilDone', 'talk', 'turns', 'nudged', 'asked']) if (k in x) j[k] = x[k]; if (renamed) writePage(j); save(id); return j;
  }
  function addSeat(id, input) { const j = get(id); if (!j) return { error: 'That jam is gone.' }; const r = newSeat(j, input); if (r.error) return r; j.seats.push(r.seat); save(id); return r; }
  function setSeat(id, sid, x) {
    const s = seat(id, sid); if (!s) return null; const j = get(id); const was = s.name;
    if ('name' in x) s.name = cleanName(x.name, [...j.seats, ...j.gone].filter((o) => o !== s).map((o) => o.name));
    for (const k of ['accountId', 'model', 'effort', 'speed', 'mode', 'copy', 'folder', 'told', 'note', 'engine', 'failedAt', 'owes']) if (k in x) s[k] = x[k];
    if (x.key) { s.key = x.key; if (!s.keys.includes(x.key)) s.keys.push(x.key); } if (s.name !== was) writePage(j); save(id); return s;
  }
  function removeSeat(id, sid) { const j = get(id); const i = j ? j.seats.findIndex((s) => s.id === sid) : -1; if (i < 0) return null; const [s] = j.seats.splice(i, 1); const kept = { id: s.id, name: s.name, hue: s.hue, engine: s.engine }; j.gone.push(kept); for (const o of j.seats) o.waits = (o.waits || []).filter((x) => x !== sid); save(id); return s; }
  const read = (id, sid, n) => { const s = seat(id, sid); if (s) { s.read = n; save(id); } return s; };
  function stand(id, sid, state, waits = [], note = '') { const s = seat(id, sid); if (!s) return null; s.stand = STANDS.includes(state) ? state : 'resting'; s.waits = s.stand === 'waiting' ? waits.filter((x) => x !== sid) : []; s.note = oneLine(note, 300); s.at = now(); save(id); return s; }
  function turnEnded(id, sid, { steps = 0 } = {}) { const j = get(id); if (!j) return; j.turns = (j.turns || 0) + 1; j.talk = steps > 0 ? 0 : (j.talk || 0) + 1; save(id); }

  // A picture is copied beside the page: chats work in folders that get cleaned up.
  function keepPicture(id, file) {
    try { const st = fs.statSync(file); if (!st.isFile() || st.size > PIC_MB * 1048576) return file; const d = path.join(folder(id), 'pics'); if (path.dirname(file) === d) return file; fs.mkdirSync(d, { recursive: true }); const base = path.basename(file).replace(/[^\w.-]+/g, '-').slice(-60); for (let i = 1; ; i += 1) { const to = path.join(d, `${i}-${base}`); if (!fs.existsSync(to)) { fs.copyFileSync(file, to); return to; } } } catch { return file; }
  }
  const withPictures = (id, text) => text.replace(/!\[([^\]\n]*)\]\(\s*<?((?:[A-Za-z]:[\\/]|\/)[^\n>]*?)>?\s*\)/g, (all, alt, file) => (PICTURE.test(file) && fs.existsSync(file) ? `![${alt}](<${keepPicture(id, file)}>)` : all));
  // Something is said: { by, text, files, to: [seat ids] (the user's pick), kind }. Who is called is read from the words, except in notes.
  function post(id, input) {
    const j = get(id); if (!j) return null; const i = input || {}; const by = i.by || 'app'; const files = (Array.isArray(i.files) ? i.files : []).filter((f) => typeof f === 'string' && fs.existsSync(f)).slice(0, 20).map((f) => ({ name: path.basename(f), path: PICTURE.test(f) ? keepPicture(id, f) : f }));
    const text = withPictures(id, block(i.text, 30000)); if (!text && !files.length) return null; const mine = by === 'you'; const kind = i.kind || (by === 'app' ? 'note' : mine ? 'say' : kindOf(text));
    const c = kind === 'note' ? { all: false, user: false, to: [] } : calls(text, j.seats, by); const picked = Array.isArray(i.to) ? i.to.filter((x) => j.seats.some((s) => s.id === x)) : [];
    const to = mine ? (picked.length ? picked : c.to) : c.to; const p = { n: j.posts.length ? j.posts[j.posts.length - 1].n + 1 : 1, at: now(), by, to: c.all ? [] : to, all: c.all || (mine && !to.length), user: !mine && c.user, kind, text, ...(files.length ? { files } : {}), ...(i.mid ? { mid: true } : {}) };
    j.posts.push(p); if (j.posts.length > MAX_POSTS) j.posts.splice(0, j.posts.length - MAX_POSTS); j.updated = p.at;
    if (mine) { j.talk = 0; j.turns = 0; j.nudged = 0; if (!j.named && j.name === 'New jam' && text) { j.name = oneLine(text, 60) || j.name; writePage(j); } }
    try { if (sizeOf(pageFile(id)) !== wrote.get(id)) writePage(j); else { fs.appendFileSync(pageFile(id), '\n' + postText(j, p) + '\n'); wrote.set(id, sizeOf(pageFile(id))); } } catch { /* full or locked: the next one writes it whole */ wrote.set(id, -2); }
    save(id); return p;
  }
  // Words a chat put into the page file itself, though it was told not to: they are taken onto the page, so nothing said is ever lost.
  function takeForeign(id, by) {
    const j = get(id); if (!j) return []; let now2; try { now2 = fs.readFileSync(pageFile(id), 'utf8'); } catch { return []; } if (sizeOf(pageFile(id)) === wrote.get(id)) return [];
    const ours = pageText(j); const same = (t) => t.replace(/\r\n?/g, '\n').trim(); const had = same(ours); const has = same(now2); let extra = has.startsWith(had) ? has.slice(had.length).trim() : '';
    if (!extra) { const known = new Set(had.split('\n').map((l) => l.trim())); extra = has.split('\n').filter((l) => l.trim() && !known.has(l.trim())).join('\n').trim(); }
    writePage(j); const p = extra ? post(id, { by: by || 'app', kind: by ? undefined : 'say', text: extra }) : null; return p ? [p] : [];
  }
  function remove(id) {
    const i = load().findIndex((j) => j.id === id); if (i < 0) return false; clearTimeout(timers.get(id)); timers.delete(id); items.splice(i, 1); wrote.delete(id);
    if (/^[\w-]+$/.test(id)) { try { fs.rmSync(folder(id), { recursive: true, force: true }); } catch { /* open somewhere: only its page is left */ } } return true;
  }
  const touched = (id) => { const j = get(id); return !!j && sizeOf(pageFile(id)) !== wrote.get(id); }; // somebody else wrote into the page file
  return { touched, list: () => load().slice(), get, seat, byChat, create, set, addSeat, setSeat, removeSeat, read, stand, turnEnded, post, takeForeign, remove, saveNow, saveAll, folder, pageFile, sayFolder: (id, sid) => path.join(folder(id), 'say', sid), home };
}

module.exports = { nameFor, cleanName, namesIn, opener, midText, forIt, MANY, REPORT, OWES, calls, readEnd, saysNothing, kindOf, whoOf, nameOf, toWords, postText, pageText, intro, wakeText, directText, readWake, due, standing, talkLimit, onlyTalk, words, createJams, NAME, PICTURE };
