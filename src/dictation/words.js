// Talk to type, the words (Dec 30, 2026). Tasmeer: "catching the semantics and the words correctly too is the main part". A speech model writes
// what it heard; this file makes it what the person meant. Pure text, no sound: the window and the tests load it (no Node in here).
//   harvest   the names of this person, out of their own chats: capitals inside a sentence, more often than not
//   repair    a name that was heard almost right ("Mirelle") gets its own spelling. Only a word the spelling checker does not know is touched
//   learn     a word the person corrected before sending is remembered; apply writes it right from then on; forget takes it back
//   join, fit blocks of speech become one text, and that text stands right at the cursor (space, capital, full stop)
//   clean     no "um", no "the the"
(function (root) {
  const TOKEN = /[\p{L}\p{N}]+(?:['\u2019][\p{L}\p{N}]+)*/gu;
  const letters = (w) => String(w || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const uncap = (s) => s.charAt(0).toLowerCase() + s.slice(1);

  function tokens(text) { const out = []; for (const m of String(text || '').matchAll(TOKEN)) out.push({ w: m[0], at: m.index, end: m.index + m[0].length }); return out; }

  // How far apart two words are, letter by letter; and how near, from 0 to 1.
  function distance(a, b) {
    let row = Array.from({ length: b.length + 1 }, (_x, i) => i);
    for (let i = 1; i <= a.length; i += 1) { const next = [i]; for (let j = 1; j <= b.length; j += 1) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
    return row[b.length];
  }
  const near = (a, b) => (a || b ? 1 - distance(a, b) / Math.max(a.length, b.length) : 0);

  // How a word sounds, written as its consonants: "Tasmeer" and "Tasmere" are both tsmr. Sounds that are taken for one another are one letter
  // (b and p, d and t, g and k, v and f, z and s), an r before a consonant is not heard ("super" and "supa"), and only a first vowel counts.
  function sounds(word, strict) { // strict: every r counts
    let s = letters(word).replace(/^kn/, 'n').replace(/^wr/, 'r').replace(/ph/g, 'f').replace(/tch|ch|sch|sh/g, '1').replace(/gh/g, 'g').replace(/wh/g, 'w').replace(/x/g, 'ks');
    s = s.replace(/c(?=[eiy])/g, 's').replace(/[cq]/g, 'k').replace(strict ? /$^/ : /r(?=[^aeiouyr0-9])/g, '').replace(/([bcdfgjklmnpqstvwz1])h/g, '$1');
    s = s.replace(/b/g, 'p').replace(/d/g, 't').replace(/g/g, 'k').replace(/v/g, 'f').replace(/z/g, 's');
    return (/^[aeiouy]/.test(s) ? 'a' : '') + s.replace(/[aeiouy]/g, '').replace(/(.)\1+/g, '$1');
  }

  // Heard almost right: the same consonants, or one of four or more is off while nearly all letters agree.
  function almost(heard, name) {
    const a = letters(heard); const b = letters(name); if (a.length < 3 || b.length < 4) return 0;
    if (a.length > b.length && a.startsWith(b)) return 0; // "Norlander" is made from Norland and is not it
    const n = near(a, b); const x = sounds(a); const y = sounds(b); if (x === y && sounds(a, true) !== sounds(b, true)) return n >= 0.7 ? n : 0; // only alike without an r ("superbase"): nearly all letters must agree, or "German" becomes Gemini
    if (x === y) return n >= (b.length < 6 ? 0.6 : 0.5) ? n : 0; // a short name has few letters to agree: "Jona" is not "Joon"
    return Math.max(x.length, y.length) >= 4 && x[0] === y[0] && distance(x, y) <= 1 && n >= 0.7 ? n : 0;
  }

  // The names in a text, as this person writes them. An ordinary word stays what it is, however near it sounds: "june" is only made "Joon" once
  // the person has corrected it (learn). A name of ordinary words only (Land, Follow Up) is left to the ear: land is mostly just land.
  // known(word): is it an ordinary word (the list that comes with the model, src/dictation/kit.js).
  function repair(text, list, o = {}) {
    const known = o.known || (() => false); const t = String(text || ''); const names = []; const seen = new Set();
    for (const n of list || []) if (n.split(/\s+/).some((p) => !known(p))) for (const one of [n, ...(/\s/.test(n) ? n.split(/\s+/) : [])]) { const l = letters(one); if (l.length < 2 || seen.has(l) || (one !== n && known(one))) continue; seen.add(l); names.push({ name: one, l, words: one.split(/\s+/) }); }
    const tk = tokens(t); const changes = []; let out = ''; let from = 0; const exact = new Map(names.map((n) => [n.l, n]));
    const start = (i) => i === 0 || /[.?!:\n]\s*["'\u201c(]*$/.test(t.slice(0, tk[i].at)); // the first word of a sentence keeps its capital
    for (let i = 0; i < tk.length; i += 1) {
      let hit = null;
      for (const surely of [true, false]) for (let k = Math.min(3, tk.length - i); k >= 1 && !hit; k -= 1) { // the same letters first, in one, two or three words; only then what sounds almost like it
        const last = tk[i + k - 1]; if (k > 1 && !/^[^\n.,;:?!]*$/.test(t.slice(tk[i].at, last.end))) continue;
        const own = /['\u2019]s$/i.exec(last.w); const end = own ? last.end - own[0].length : last.end; const heard = t.slice(tk[i].at, end);
        if (surely) { const same = exact.get(letters(heard)); if (same) hit = { k, end, heard, name: same.name }; continue; }
        const parts = tk.slice(i, i + k).map((x, j) => (own && j === k - 1 ? x.w.slice(0, -own[0].length) : x.w)); if (parts.every((p) => known(p))) continue;
        let best = 0; for (const n of names) { if (n.words.length !== k) continue; let s = 1; for (let j = 0; j < k && s; j += 1) s = letters(parts[j]) === letters(n.words[j]) ? s : Math.min(s, almost(parts[j], n.words[j])); if (s > best) { best = s; hit = { k, end, heard, name: n.name }; } } // word by word: the "is" beside a name is not part of it
      }
      if (!hit) continue;
      const name = /^\p{Ll}/u.test(hit.name) && /^\p{Lu}/u.test(hit.heard) && start(i) ? cap(hit.name) : hit.name;
      if (name !== hit.heard) { out += t.slice(from, tk[i].at) + name; from = hit.end; changes.push({ from: hit.heard, to: name }); }
      i += hit.k - 1;
    }
    return { text: out + t.slice(from), changes };
  }

  // ---------- what the person corrected ----------
  const alike = (a, b) => { const x = letters(a); const y = letters(b); if (!x || !y) return false; const p = sounds(x); const q = sounds(y); return near(x, y) >= 0.5 || p === q || (p[0] === q[0] && Math.max(p.length, q.length) >= 3 && distance(p, q) <= 1); };
  const KEEP = 400; // words kept; the oldest go first
  // said: the text as it was written down; sent: the same text as the person sent it. A word they put in place of one that sounds like it was
  // misheard. What they rewrote, added or cut teaches nothing.
  function learn(memory, said, sent, o = {}) {
    const a = tokens(said); const b = tokens(sent); const m = { ...memory }; if (!a.length || !b.length || a.length > 600 || b.length > 900) return m;
    const x = a.map((t) => letters(t.w)); const y = b.map((t) => letters(t.w)); const L = Array.from({ length: x.length + 1 }, () => new Uint16Array(y.length + 1));
    for (let i = x.length - 1; i >= 0; i -= 1) for (let j = y.length - 1; j >= 0; j -= 1) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const pairs = []; let i = 0; let j = 0; let p = 0; let q = 0; const gap = () => { if (i > p && j > q && i - p <= 3 && j - q <= 3) pairs.push([said.slice(a[p].at, a[i - 1].end), sent.slice(b[q].at, b[j - 1].end)]); };
    while (i < x.length && j < y.length) { if (x[i] === y[j]) { gap(); i += 1; j += 1; p = i; q = j; } else if (L[i + 1][j] >= L[i][j + 1]) i += 1; else j += 1; } i = x.length; j = y.length; gap();
    for (const [f, t] of pairs) {
      const from = f.toLowerCase(); const to = t.replace(/['\u2019]s$/i, ''); const back = m[to.toLowerCase()];
      if (back && letters(back.to) === letters(f)) { delete m[to.toLowerCase()]; continue; } // it was "corrected" by this memory, and the person put it back
      if (letters(f).length < 2 || !alike(f, t)) continue;
      const was = m[from] && m[from].to === to ? m[from] : null; m[from] = { to, n: (was ? was.n : 0) + 1, at: o.now ?? Date.now() };
    }
    const all = Object.keys(m); if (all.length > KEEP) for (const k of all.sort((c, d) => m[c].at - m[d].at).slice(0, all.length - KEEP)) delete m[k];
    return m;
  }
  // Once is enough for a word that is no word ("Demetry"); an ordinary one ("june") must have been corrected twice.
  function apply(text, memory, o = {}) {
    const known = o.known || (() => false); const ready = (k) => memory[k].n >= 2 || !tokens(k).every((z) => known(z.w));
    const t = String(text || ''); const keys = Object.keys(memory || {}).filter(ready).sort((a, b) => b.length - a.length); const changes = []; if (!keys.length || !t) return { text: t, changes };
    const re = new RegExp(`(?<![\\p{L}\\p{N}])(${keys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')).join('|')})(?![\\p{L}\\p{N}])`, 'giu');
    return { text: t.replace(re, (h, _g, at) => { const e = memory[h.toLowerCase().replace(/\s+/g, ' ')]; if (!e) return h; const to = /^\p{Ll}/u.test(e.to) && /^\p{Lu}/u.test(h) && /(^|[.?!:\n]\s*)$/.test(t.slice(0, at)) ? cap(e.to) : e.to; if (to !== h) changes.push({ from: h, to }); return to; }), changes };
  }
  const wordsOf = (memory) => [...new Set(Object.values(memory || {}).sort((a, b) => b.at - a.at).map((e) => e.to))];
  const forget = (memory, word) => Object.fromEntries(Object.entries(memory || {}).filter(([, e]) => e.to !== word));

  // ---------- the person's own names, out of their chats ----------
  const NO = new Set('i ok okay yes no the a an and or but not if so then this that these those it its we you he she they my your our his her their is are was were be do does did has have had will would can could should may might must what when where which who why how here there now new all any some each every both more most less only just also very too in on at by to of for from with as up out off over about into after before monday tuesday wednesday thursday friday saturday sunday january february march april june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec am pm et utc'.split(' '));
  const NAMELIKE = /^\p{Lu}[\p{L}]*$/u;
  // chats: [{ mine: what the person wrote, reply: what the assistants wrote }]. The person mostly writes small and fast, the assistants write
  // names right: so a word counts when replies in two chats or more write it with a capital inside a sentence, more often than small, and the
  // person used it too. least: 1 is for the one chat that is open: what it names twice counts at once, also when no other chat knows it.
  function harvest(chats, o = {}) {
    const max = o.max || 150; const least = o.least || 2; const by = new Map(); const small = new Map();
    for (const c of chats || []) {
      const said = ` ${String(c.mine || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `; const here = new Map();
      for (const line of String(c.reply || '').replace(/```[\s\S]*?(```|$)/g, '\n').replace(/`[^`\n]*`/g, ' ` ').replace(/\S*(?:@|:\/\/|[\\/_=]|\d)\S*/g, ' ` ').split(/\n|(?<=[.?!:])\s+/)) {
        const tk = tokens(line); let run = [];
        const flush = () => { if (run.length) { const name = run.join(' '); const l = letters(name); if (l.length > 1 && !(run.length === 1 && NO.has(run[0].toLowerCase()))) here.set(l, name); } run = []; };
        tk.forEach((t, i) => {
          const w = t.w.replace(/['\u2019]s$/, ''); const gap = i ? line.slice(tk[i - 1].end, t.at) : '`'; const inside = i > 0 && /^[,;]?\s+["'\u201c(*]*$/.test(gap);
          if (!NAMELIKE.test(w) || (w.length > 12 && w === w.toUpperCase())) { flush(); if (/^\p{Ll}/u.test(w)) small.set(letters(w), (small.get(letters(w)) || 0) + 1); return; }
          if (run.length && gap === ' ' && run.length < 3) run.push(w); else { flush(); if (inside && !NO.has(w.toLowerCase())) run = [w]; }
          if (w !== t.w) flush();
        }); flush();
      }
      for (const [l, name] of here) { const e = by.get(l) || { forms: new Map(), replies: 0, mine: 0, cap: 0 }; e.replies += 1; e.forms.set(name, (e.forms.get(name) || 0) + 1); if (said.includes(` ${name.toLowerCase()} `)) e.mine += 1; e.cap += (String(c.reply).split(name).length - 1) || 1; by.set(l, e); }
    }
    return [...by].filter(([l, e]) => e.replies >= least && e.mine >= 1 && e.cap >= 2 && e.cap > (small.get(l) || 0)).map(([, e]) => ({ name: [...e.forms].sort((a, b) => b[1] - a[1])[0][0], score: e.mine * 3 + e.replies }))
      .sort((a, b) => b.score - a.score || (a.name < b.name ? -1 : 1)).slice(0, max).map((x) => x.name);
  }

  // ---------- blocks of speech, and the cursor ----------
  const ENDS = /[.?!:\u2026]["'\u201d)\]]*\s*$/;
  // Mid-sentence a first word is written small, unless it is always written big: I, LA, HomePort, a name.
  function keepsCapital(text, names) { const w = (tokens(text)[0] || { w: '' }).w; return /^I(['\u2019]|$)/.test(w) || /^\p{Lu}.*\p{Lu}/u.test(w) || (names || []).some((n) => n.split(/\s+/)[0] === w.replace(/['\u2019]s$/, '')); }
  function join(texts, o = {}) {
    let out = ''; for (const x of texts || []) { const t = String(x || '').trim(); if (!t) continue; if (!out) { out = t; continue; } out += ' ' + (ENDS.test(out) || keepsCapital(t, o.names) ? t : uncap(t)); }
    return out;
  }
  function fit(text, before, after, o = {}) {
    let t = String(text || '').trim(); if (!t) return ''; const b = String(before || ''); const a = String(after || ''); const goesOn = /^\s*[\p{Ll},;]/u.test(a);
    if (b.trim() && !ENDS.test(b) && !/\n\s*$/.test(b) && !keepsCapital(t, o.names)) t = uncap(t);
    if (goesOn) t = t.replace(/\.$/, ''); else if (/^[.?!]/.test(a)) t = t.replace(/[.?!]$/, ''); // the sentence goes on, or has its end already
    return (b && !/[\s([{"'\u201c]$/.test(b) ? ' ' : '') + t + (a && !/^[\s.,;:?!)\]}]/.test(a) ? ' ' : '');
  }

  // What a later look wrote beyond what was shown ("Ask him to", "Ask him to check it.": "check it."). The last shown word is looked for near its place,
  // because a look may write "going to" for "gonna". When the beginning is another one, nothing is guessed.
  function beyond(shown, final) {
    const a = tokens(shown); const b = tokens(final); const f = String(final || ''); if (!a.length) return f.trim(); if (b.length <= a.length) return ''; const like = (x, y) => near(letters(x.w), letters(y.w));
    let same = 0; a.forEach((x, i) => { if (like(x, b[i]) >= 0.5) same += 1; }); if (same / a.length < 0.6) return '';
    const k = a.length; let best = k - 1; let top = 0.39; for (const j of [k - 1, k - 2, k, k + 1]) if (j >= 0 && j < b.length && like(a[k - 1], b[j]) > top) { top = like(a[k - 1], b[j]); best = j; }
    return best + 1 < b.length ? f.slice(b[best + 1].at).trim() : '';
  }

  const TWICE = 'the|is|a|an|to|and|of|in|it|we|you|i|this|my|for|on|are|was|with|if|so|but|or|at|be|can|will|they|he|she|our|your'; // said twice by accident; "had had", "that that" and "no no" can be meant
  function clean(text) {
    const t = String(text || ''); const UM = "(?:u+m+|u+h+m*|e+r+m+)(?![-'\u2019\\p{L}\\p{N}])";
    let s = t.replace(new RegExp(`(^|[.?!]\\s+)([\\p{L}'\u2019]+),\\s+${UM},`, 'giu'), '$1$2,').replace(new RegExp(`,\\s+${UM}(?:,|(?=[.?!]))`, 'giu'), '').replace(new RegExp(`(^|\\s)${UM}[,.]?(?=\\s|$|[,.?!])`, 'giu'), '$1'); // "how, um, dots" is "how dots": the commas were the um's; after one first word ("So, um, I") one stays
    s = s.replace(new RegExp(`\\b(${TWICE})(?:,?\\s+\\1\\b)+`, 'gi'), '$1');
    s = s.replace(/[ \t]{2,}/g, ' ').replace(/\s+([,.?!])/g, '$1').trim(); return /^\p{Lu}/u.test(t.trim()) ? cap(s) : s;
  }

  const api = { harvest, repair, learn, apply, forget, wordsOf, join, fit, beyond, clean, sounds, near };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TMWords = api;
})(typeof window !== 'undefined' ? window : globalThis);
