// The "/" menu of the message box (Dec 21, 2026, round 2). The pure parts are in slash-core.js.
// "/" opens it at the start of a word anywhere in the text; what it lists depends on the engine that answers next and on
// where the word is. A pick replaces only that word. Esc or a space closes it. For Codex, a /prompts:name line is expanded
// in the window before it is sent (`codex exec` does not expand it) and what will be sent is shown above the box.
(function () {
  const C = window.TMSlashCore;
  function mount({ input, box, el, engine, commands, loading, grow }) {
    let items = []; let idx = 0; let word = null;
    const note = el('div', 'slash-expand', ''); note.id = 'slash-expand'; note.hidden = true; note.setAttribute('aria-live', 'polite');
    input.parentNode.insertBefore(note, input);
    const close = () => { box.hidden = true; items = []; };

    function renderExpand() {
      const eng = engine(); const text = input.value;
      const r = C.expand(text, eng, commands());
      note.textContent = ''; note.classList.remove('bad');
      if (r.expanded) {
        note.append(el('span', 'slash-expand-h', `/prompts:${r.name} will be sent as this text`), el('span', 'slash-expand-t', r.text.length > 300 ? r.text.slice(0, 300) + '…' : r.text));
        note.hidden = false;
      } else if (r.missing) { note.classList.add('bad'); note.append(el('span', 'slash-expand-h', r.why)); note.hidden = false; } else note.hidden = true;
    }

    function render() {
      renderExpand();
      const caret = input.selectionStart == null ? input.value.length : input.selectionStart;
      word = C.wordAt(input.value, caret);
      if (!word) { close(); return; }
      const eng = engine();
      if (!['claude', 'codex', 'antigravity'].includes(eng)) { close(); return; }
      const r = C.list(commands(), eng, word);
      items = r.items; box.textContent = ''; box.hidden = false;
      if (!items.length) { box.append(el('div', 'slash-empty', C.emptyText(eng, r.known, word.query, loading()))); if (r.note) box.append(el('div', 'slash-note', r.note)); return; }
      idx = Math.min(idx, items.length - 1);
      items.forEach((c, i) => {
        const row = el('button', 'slash-item' + (i === idx ? ' on' : '')); row.type = 'button';
        const top = el('span', 'slash-top'); top.append(el('span', 'slash-name', c.label), el('span', 'slash-kind ' + c.kind, c.kind));
        row.append(top);
        const d = [c.desc, c.hint].filter(Boolean).join('  ');
        if (d) row.append(el('span', 'slash-desc', d));
        row.onmousedown = (e) => { e.preventDefault(); pick(i); };
        box.append(row);
      });
      if (r.note) box.append(el('div', 'slash-note', r.note));
      box.querySelector('.slash-item.on')?.scrollIntoView({ block: 'nearest' });
    }

    function pick(i) {
      const c = items[i]; if (!c || !word) return;
      const r = C.apply(input.value, word, c);
      input.value = r.text; close(); grow(); input.focus();
      try { input.setSelectionRange(r.caret, r.caret); } catch { /* not focusable */ }
      renderExpand();
    }

    input.addEventListener('input', () => { idx = 0; render(); });
    input.addEventListener('click', render);
    input.addEventListener('keyup', (e) => { if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) render(); });
    input.addEventListener('blur', () => setTimeout(close, 150));
    input.addEventListener('keydown', (e) => {
      if (box.hidden) return;
      if (e.key === 'Escape') { e.stopImmediatePropagation(); close(); return; } // also the "nothing matches" menu
      if (!items.length) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopImmediatePropagation(); idx = (idx + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length; render(); }
      else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); pick(idx); }
      else if (e.key === 'Escape') { e.stopImmediatePropagation(); close(); }
    }, true);

    // What goes out for this text: a Codex prompt line is expanded; { text } or { error } (not sent half-filled).
    function outgoing(text) {
      const r = C.expand(text, engine(), commands());
      if (r.missing) return { error: r.why };
      return { text: r.expanded ? r.text : text };
    }
    return { render, close, outgoing, isOpen: () => !box.hidden };
  }
  window.TMSlash = { mount };
})();
