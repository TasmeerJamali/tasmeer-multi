// Grouping a chat's items into what the window draws (Dec 1, 2026): your messages, notes, and one assistant block
// per turn made of parts (steps, words, files, questions...). Kept apart from app.js so the tests can load it.
const tsOf = (it) => { const t = it && it.ts ? new Date(it.ts).getTime() : NaN; return Number.isFinite(t) ? t : null; };
function groupItems(items) {
  // user bubbles, and one assistant block for everything between two user messages
  const out = []; let block = null; let lastT = null;
  for (const it of items) {
    if (it.role === 'model') continue;
    const t = tsOf(it);
    if (it.role === 'post') { block = null; out.push({ kind: 'post', post: it, ts: it.ts }); } // a message on a jam's page (Dec 31, 2026)
    else if (it.role === 'note') { block = null; out.push({ kind: 'note', text: it.text, ts: it.ts, voice: !!it.voice }); }
    else if (it.role === 'user') { block = null; out.push({ kind: 'user', text: it.text, ts: it.ts, via: it.via, midRun: !!it.midRun, caughtUp: !!it.caughtUp }); }
    else {
      if (!block || it.own) { block = { kind: 'assistant', parts: [], who: it.who || null }; out.push(block); } // `own`: a message that stands alone (a Dot's, Dec 11, 2026)
      else if (it.who && block.who && it.who.engine !== block.who.engine) { block = { kind: 'assistant', parts: [], who: it.who }; out.push(block); } // the other engine took over
      if (it.ts) block.ts = it.ts;
      const last = block.parts[block.parts.length - 1];
      if (it.role === 'tool' || it.role === 'thinking') { // thinking folds in with the steps around it
        const x = it.role === 'thinking' ? { thinking: true, text: it.text, ts: it.ts } : it;
        if (last && last.kind === 'tools') { last.list.push(x); if (t) last.end = t; }
        else block.parts.push({ kind: 'tools', list: [x], start: lastT, end: t || lastT });
      } else {
        if (last && last.kind === 'tools' && t) last.end = t; // whatever comes after the steps closes them
        if (it.role === 'relay') block.parts.push({ kind: 'relay', relay: it });
        else if (it.role === 'files') block.parts.push({ kind: 'files', files: it.files, caption: it.caption });
        else if (it.role === 'ask') block.parts.push({ kind: 'ask', questions: it.questions });
        else if (it.role === 'answered') { const q = [...block.parts].reverse().find((p) => p.kind === 'ask' && !p.answered); if (q) q.answered = it; else block.parts.push({ kind: 'ask', questions: [], answered: it }); }
        else if (it.role === 'plan') block.parts.push({ kind: 'plan', text: it.text });
        else if (it.role === 'stopped') block.parts.push({ kind: 'stopped', ts: it.ts });
        else block.parts.push({ kind: 'text', text: it.text });
      }
    }
    if (t) lastT = t;
  }
  return out;
}
if (typeof module !== 'undefined') module.exports = { groupItems, tsOf };
