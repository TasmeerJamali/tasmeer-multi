// The "/" menu's pure parts (Dec 21, 2026, round 2): no window, no files. The window loads it as a script
// (window.TMSlashCore); the tests require() it.
// A command is { name, kind: 'skill' | 'command' | 'prompt', desc?, engine?, body? } as the hub lists them; no `engine` means Claude.
//   Claude:  skills work named anywhere in a message (checked: `claude -p "hello, please use /pong-test now"` ran the skill);
//            built-in and custom slash commands run only at the very start of a message.
//   Codex:   skills as $name anywhere (checked with `codex exec`); custom prompts as /prompts:name args, which `codex exec`
//            does not expand (checked: "/skills" reached the model as plain text), so the window expands them (expand()).
//   Gemini:  skills (Antigravity reads them from its global folder); agentapi is not known to expand "/name", so a pick writes
//            the plain sentence "use the <name> skill", which the model acts on and which the box shows as it is.
(function (root) {
  const WORD = /[\w:.-]/;

  // The "/" word the caret is in or at the end of: it must begin the box or follow white space, so paths, links and dates
  // never open the menu. { start, end (to the end of the word), query (up to the caret), atStart } or null.
  function wordAt(text, caret) {
    text = String(text || ''); caret = Math.max(0, Math.min(caret == null ? text.length : caret, text.length));
    let i = caret; while (i > 0 && WORD.test(text[i - 1])) i -= 1;
    if (i === 0 || text[i - 1] !== '/') return null;
    const start = i - 1;
    if (start > 0 && !/\s/.test(text[start - 1])) return null;
    let end = caret; while (end < text.length && WORD.test(text[end])) end += 1;
    return { start, end, query: text.slice(start + 1, caret), atStart: text.slice(0, start).trim() === '' };
  }

  // How an item reads in the menu and what a pick writes.
  function present(c) {
    const engine = c.engine || 'claude';
    if (engine === 'codex') return c.kind === 'prompt' ? { label: '/prompts:' + c.name, insert: '/prompts:' + c.name, startOnly: true } : { label: '$' + c.name, insert: '$' + c.name, startOnly: false };
    if (engine === 'antigravity') return { label: c.name, insert: 'use the ' + c.name + ' skill', startOnly: false };
    return { label: '/' + c.name, insert: '/' + c.name, startOnly: c.kind !== 'skill' };
  }
  const score = (c, q) => { const n = c.name.toLowerCase(); const tail = n.split(':').pop(); return tail.startsWith(q) ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : (c.desc || '').toLowerCase().includes(q) && q.length > 2 ? 3 : 9; };

  // What the menu lists for this engine at this place. { items, note, known } - `known` is how many the engine has at all.
  function list(commands, engine, { query = '', atStart = true } = {}) {
    const q = String(query || '').toLowerCase();
    const mine = (commands || []).filter((c) => (c.engine || 'claude') === engine && c.name);
    const rows = mine.map((c) => ({ ...c, ...present(c), s: score(c, q) })).filter((c) => c.s < 9);
    const items = rows.filter((c) => atStart || !c.startOnly)
      .sort((x, y) => x.s - y.s || (x.kind === y.kind ? x.name.localeCompare(y.name) : x.kind === 'skill' ? -1 : 1)).slice(0, 60);
    let note = '';
    const held = rows.filter((c) => !atStart && c.startOnly);
    if (held.length) note = q ? `${held[0].label} only works at the start of a message.` : `${held[0].kind === 'prompt' ? 'Prompts' : 'Commands'} such as ${held[0].label} only work at the start of a message.`;
    if (!note && engine === 'antigravity' && items.length) note = 'A pick writes "use the NAME skill" in your message.';
    return { items, note, known: mine.length };
  }

  // Put the pick in place of the word: the rest of the text stays, the caret goes after the new word and one space.
  function apply(text, word, item) {
    text = String(text || ''); const after = text.slice(word.end);
    if (after[0] === ' ') { const t = text.slice(0, word.start) + item.insert + after; return { text: t, caret: word.start + item.insert.length + 1 }; }
    return { text: text.slice(0, word.start) + item.insert + ' ' + after, caret: word.start + item.insert.length + 1 };
  }

  // The box's empty text: what works for the engine that answers.
  function hint(engine, commands) {
    if (engine === 'claude') return ', / for skills'; // Claude's list loads in the background, and it always has skills
    const mine = (commands || []).filter((c) => c.engine === engine);
    if (engine === 'codex') return mine.some((c) => c.kind === 'prompt') ? ', / for skills and prompts' : mine.length ? ', / for skills' : '';
    return mine.length ? ', / for skills' : '';
  }

  // What the menu says when it lists nothing.
  function emptyText(engine, known, query, loading) {
    if (engine === 'claude' && !known) return loading ? 'Loading your skills and commands from Claude Code...' : 'No skill or command matches.';
    if (!known) return engine === 'codex' ? 'No Codex skills or prompts found (~/.codex/skills, ~/.codex/prompts).' : 'No Gemini skills found (~/.gemini/config/skills).';
    return query ? (engine === 'claude' ? 'No skill or command matches.' : engine === 'codex' ? 'No skill or prompt matches.' : 'No skill matches.') : 'Nothing to list here.';
  }

  // ---- Codex custom prompts: /prompts:name args (the TUI's rules from OpenAI's custom-prompts page) ----
  const tokens = (s) => (String(s).match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || []);
  const unquote = (v) => v.replace(/^"([\s\S]*)"$|^'([\s\S]*)'$/, (m, a, b) => (a !== undefined ? a : b));
  function expand(text, engine, commands) {
    const none = { text, expanded: false };
    if (engine !== 'codex') return none;
    const m = String(text || '').match(/^\s*\/prompts:([\w.-]+)(?:\s+([\s\S]*))?$/); if (!m) return none;
    const p = (commands || []).find((c) => c.engine === 'codex' && c.kind === 'prompt' && c.name === m[1]); if (!p) return none;
    const raw = (m[2] || '').trim(); const pos = []; const named = {};
    for (const t of tokens(raw)) { const n = t.match(/^([A-Z_][A-Z0-9_]*)=([\s\S]*)$/); if (n) named[n[1]] = unquote(n[2]); else pos.push(unquote(t)); }
    const missing = [];
    const out = String(p.body || '').replace(/\$(\$|ARGUMENTS|[1-9]|[A-Z][A-Z0-9_]*)/g, (all, k) => {
      if (k === '$') return '$'; if (k === 'ARGUMENTS') return raw;
      if (/^\d$/.test(k)) return pos[Number(k) - 1] || '';
      if (named[k] !== undefined) return named[k];
      if (!missing.includes(k)) missing.push(k); return all;
    });
    if (missing.length) return { text, expanded: false, name: p.name, missing, why: `This prompt needs ${missing.map((k) => k + '=...').join(' ')} after its name.` };
    return { text: out, expanded: true, name: p.name };
  }
  // What will be sent in place of a /prompts: line, short (shown above the box so nothing is hidden).
  function preview(text, engine, commands) {
    const r = expand(text, engine, commands); if (!r.expanded) return '';
    return r.text.length > 300 ? r.text.slice(0, 300) + '…' : r.text;
  }

  const api = { wordAt, present, list, apply, hint, emptyText, expand, preview };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TMSlashCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
