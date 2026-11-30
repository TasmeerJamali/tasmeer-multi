// The page reader Tasmeer Multi's extension puts into a page (Nov 30, 2026), run in the extension's own
// isolated world, so the page's scripts can neither see nor change it. It turns the page into what a chat can
// work with: its text, and a numbered list of what can be clicked or typed into ("click 3").
// - A password's value never leaves the page: a password box is listed by its name only, and typing into one
//   is refused.
// - Numbers belong to the read that made them. If the page changed since (another page, or the element was
//   removed), a number is refused instead of clicking whatever now stands in its place.
// Injected by the extension only when a page does not have it yet, or has an older one: it carries a version stamp
// (the extension's version; a plain page without chrome.runtime, as in the tests, gets 'plain'), and redefines itself
// when the stamp differs.
(() => {
  const V = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getManifest && chrome.runtime.getManifest().version) || 'plain';
  if (globalThis.__tmPage && globalThis.__tmPage.v === V) return;
  const SELECTOR = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=checkbox], [role=radio], [role=tab], [role=menuitem], [contenteditable=""], [contenteditable=true], [onclick], [tabindex]:not([tabindex="-1"])';
  const ERR = {
    changed: 'The page changed since it was read; read it again (browser_read) for new numbers.',
    missing: (n) => `There is no element ${n} on this page; read it again (browser_read).`,
    password: 'That is a password field: Tasmeer Multi never types into or reads password fields.',
    nothing: 'Nothing to type into here: name a text box with "element" (a number from browser_read), or click into one first.',
  };
  let state = null; // { doc, refs: Map of number -> WeakRef(element) }, from the last read
  // when the page last changed, for browser_wait ("quiet" = no changes for a while); the pointer does not count
  let lastChange = performance.now();
  try {
    const isPtr = (n) => !!n && n.nodeName === 'TM-POINTER';
    const pointerOnly = (m) => isPtr(m.target) || ((m.addedNodes.length || m.removedNodes.length) && [...m.addedNodes, ...m.removedNodes].every(isPtr));
    new MutationObserver((list) => { if (list.some((m) => !pointerOnly(m))) lastChange = performance.now(); })
      .observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true });
  } catch { /* no document yet */ }

  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  // A password box, also one shown as text by its eye button (its name or id still says so).
  const isPassword = (el) => !!el && el.tagName === 'INPUT' && (String(el.type).toLowerCase() === 'password'
    || /\b(current-password|new-password)\b/i.test(el.getAttribute('autocomplete') || '')
    || /password|passwd|\bpwd\b/i.test((el.getAttribute('name') || '') + ' ' + (el.id || '')));
  // The focused element, also inside web components (their shadow roots).
  const deepActive = () => { let a = document.activeElement; while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement; return a; };
  const NOT_TEXT = new Set(['button', 'submit', 'reset', 'checkbox', 'radio', 'file', 'image', 'range', 'color', 'hidden']);
  const takesTyping = (a) => !!a && (/^(IFRAME|FRAME|TEXTAREA)$/.test(a.tagName) || a.isContentEditable || (a.tagName === 'INPUT' && !NOT_TEXT.has(String(a.type).toLowerCase())));
  function visible(el) {
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    if (el.checkVisibility) return el.checkVisibility({ visibilityProperty: true });
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden';
  }
  function kindOf(el) {
    const tag = el.tagName; const role = String(el.getAttribute('role') || '').toLowerCase(); const type = String(el.type || '').toLowerCase();
    if (tag === 'INPUT') {
      if (isPassword(el)) return 'password box';
      if (type === 'checkbox') return 'checkbox';
      if (type === 'radio') return 'radio';
      if (['button', 'submit', 'reset', 'image', 'file'].includes(type)) return 'button';
      return 'text box';
    }
    if (tag === 'TEXTAREA') return 'text area';
    if (tag === 'SELECT') return 'select';
    if (tag === 'BUTTON') return 'button';
    if (tag === 'A') return 'link';
    if (tag === 'SUMMARY') return 'summary';
    const byRole = { button: 'button', link: 'link', checkbox: 'checkbox', radio: 'radio', tab: 'tab', menuitem: 'menu item' }[role];
    if (byRole) return byRole;
    if (el.isContentEditable) return 'editable';
    return 'clickable';
  }
  function nameOf(el) {
    const cut = (s) => clean(s).slice(0, 80);
    const aria = el.getAttribute('aria-label');
    if (clean(aria)) return cut(aria);
    const by = el.getAttribute('aria-labelledby');
    if (by) { const t = by.split(/\s+/).map((id) => { const x = document.getElementById(id); return x ? x.innerText : ''; }).join(' '); if (clean(t)) return cut(t); }
    if (el.labels && el.labels.length) { const t = [...el.labels].map((l) => l.innerText).join(' '); if (clean(t)) return cut(t); }
    for (const a of ['placeholder', 'title', 'alt']) { const v = el.getAttribute(a); if (clean(v)) return cut(v); }
    if (el.tagName === 'INPUT' && ['button', 'submit', 'reset'].includes(String(el.type).toLowerCase()) && clean(el.value)) return cut(el.value);
    if (el.tagName === 'INPUT') return ''; // a box's own text is what it holds, which is its value, not its name
    const img = el.querySelector && el.querySelector('img[alt]');
    return cut(el.innerText || el.textContent || (img ? img.getAttribute('alt') : ''));
  }
  function describe(el, n) {
    const kind = kindOf(el);
    const e = { n, kind, name: nameOf(el) };
    if (kind === 'link' && el.href) e.href = String(el.href);
    if ((kind === 'text box' || kind === 'text area') && el.value) e.value = String(el.value).slice(0, 200);
    if (kind === 'select' && el.selectedOptions && el.selectedOptions[0]) e.value = clean(el.selectedOptions[0].text).slice(0, 200);
    if ((kind === 'checkbox' || kind === 'radio') && (el.checked || el.getAttribute('aria-checked') === 'true')) e.checked = true;
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') e.disabled = true;
    return e;
  }
  // The element a number stands for, or why it cannot be used.
  function resolve(n) {
    if (!state || state.doc !== document) return { error: ERR.changed };
    const ref = state.refs.get(Number(n));
    if (!ref) return { error: ERR.missing(n) };
    const el = ref.deref();
    if (!el || !el.isConnected || el.ownerDocument !== document) return { error: ERR.changed };
    return { el };
  }

  globalThis.__tmPage = {
    v: V,
    read({ maxText = 15000, maxElements = 300 } = {}) {
      const refs = new Map(); const elements = [];
      for (const el of document.querySelectorAll(SELECTOR)) {
        if (elements.length >= maxElements) break;
        if (!visible(el)) continue;
        const n = elements.length + 1;
        refs.set(n, new WeakRef(el));
        elements.push(describe(el, n));
      }
      state = { doc: document, refs };
      const raw = (document.body ? document.body.innerText : '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
      const cut = raw.length > maxText;
      return { title: document.title, url: location.href, text: cut ? raw.slice(0, maxText) : raw, cut, elements };
    },
    locate(n, gently) { // gently: move the page only if the element is not in view already (scroll targets)
      const r = resolve(n);
      if (r.error) return { ok: false, error: r.error };
      const v = r.el.getBoundingClientRect(); const cx = v.left + v.width / 2; const cy = v.top + v.height / 2;
      const inView = cx >= 0 && cy >= 0 && cx < innerWidth && cy < innerHeight;
      if (!gently || !inView) r.el.scrollIntoView({ block: gently ? 'nearest' : 'center', inline: gently ? 'nearest' : 'center', behavior: 'instant' });
      const b = r.el.getBoundingClientRect();
      if (b.width <= 0 || b.height <= 0) return { ok: false, error: ERR.changed }; // hidden since it was read
      return { ok: true, x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2), desc: `${kindOf(r.el)} "${nameOf(r.el)}"` };
    },
    // an element's box in CSS pixels, scrolled into view first (for a zoomed screenshot)
    box(n) {
      const r = resolve(n);
      if (r.error) return { ok: false, error: r.error };
      r.el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      const b = r.el.getBoundingClientRect();
      if (b.width <= 0 || b.height <= 0) return { ok: false, error: ERR.changed };
      return { ok: true, x: b.left, y: b.top, width: b.width, height: b.height };
    },
    prepareType(n, clear) {
      let el = deepActive();
      const named = n !== null && n !== undefined;
      if (named) { const r = resolve(n); if (r.error) return { ok: false, error: r.error }; el = r.el; }
      if (isPassword(el)) return { ok: false, error: ERR.password };
      if (named) { el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); el.focus(); }
      const a = deepActive();
      if (isPassword(a)) return { ok: false, error: ERR.password };
      if (!takesTyping(a)) return { ok: false, error: ERR.nothing }; // never report typing that went nowhere
      if (clear && a) {
        if (/^(INPUT|TEXTAREA)$/.test(a.tagName) && typeof a.select === 'function') a.select();
        else if (a.isContentEditable) { const range = document.createRange(); range.selectNodeContents(a); const s = getSelection(); s.removeAllRanges(); s.addRange(range); }
      }
      return { ok: true };
    },
    focusInfo() { return { password: isPassword(deepActive()) }; },
    // what a wheel at this point would scroll: the nearest pane that can scroll there, and the page
    scrollState(x, y) {
      let el = document.elementFromPoint(x, y); let pane = null;
      while (el && el.shadowRoot) { const inner = el.shadowRoot.elementFromPoint(x, y); if (!inner || inner === el) break; el = inner; } // into web components
      const frame = !!el && /^(IFRAME|FRAME)$/.test(el.tagName);
      for (let n = el; n && n !== document.body && n !== document.documentElement;) {
        const cs = getComputedStyle(n);
        if (/(auto|scroll|overlay)/.test(cs.overflowY + ' ' + cs.overflowX) && (n.scrollHeight > n.clientHeight + 1 || n.scrollWidth > n.clientWidth + 1)) { pane = n; break; }
        n = n.parentElement || (n.getRootNode && n.getRootNode().host) || null;
      }
      const se = document.scrollingElement || document.documentElement;
      const bodyY = document.body && document.body !== se ? Math.round(document.body.scrollTop) : 0; // pages whose body is the scroller
      const name = pane && clean(pane.getAttribute('aria-label') || pane.getAttribute('title') || (pane.id ? '#' + pane.id : pane.tagName.toLowerCase())).slice(0, 60);
      return { winY: Math.round(scrollY) + bodyY, height: Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0), frame, pane: pane ? { top: Math.round(pane.scrollTop), left: Math.round(pane.scrollLeft), desc: `the "${name}" pane` } : null };
    },
    quiet(text) { return { quietMs: Math.round(performance.now() - lastChange), found: !text || (document.body ? document.body.innerText : '').includes(String(text)) }; },
    // where the focused box is, for the pointer (null when nothing visible has the focus)
    focusPoint() {
      let a = document.activeElement;
      if (!a || a === document.body || a === document.documentElement) return null;
      const b = a.getBoundingClientRect();
      if (b.width <= 0 || b.height <= 0) return null;
      return { x: Math.round(b.left + Math.min(b.width / 2, 24)), y: Math.round(b.top + b.height / 2) };
    },
  };
})();
