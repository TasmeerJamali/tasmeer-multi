// The page reader Tasmeer Multi's extension puts into a page (Nov 30, 2026), run in the extension's own
// isolated world, so the page's scripts can neither see nor change it. It turns the page into what a chat can
// work with: its text, and a numbered list of what can be clicked or typed into ("click 3").
// - A password's value never leaves the page: a password box is listed by its name only, and typing into one
//   is refused. The same holds for one-time code boxes and card boxes (Dec 2, 2026), found by what the page
//   calls them (autocomplete, name, id, label), never by a long number alone.
// - Numbers belong to their element for as long as the page lives (a read does not renumber). If the page
//   changed since (another page, or the element was removed), a number is refused instead of clicking whatever
//   now stands in its place.
// - Web components are walked too, closed ones as well (chrome.dom opens them for an extension), so a page
//   built from them (GHL, Gmail) reads and clicks like any other. The walk is one pass, with a cap on what it lists.
// - Frames (Dec 2, 2026): every frame has this script too. A frame says where it sits in the top window through a
//   postMessage handshake (the parent posts its child frames' content boxes, each child repeats for its own), which
//   works for frames from other sites as well, and the extension adds the offset to a point found inside a frame.
// Injected by the extension only when a page does not have it yet, or has an older one: it carries a version stamp
// (the extension's version; a plain page without chrome.runtime, as in the tests, gets 'plain'), and redefines itself
// when the stamp differs.
(() => {
  const V = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getManifest && chrome.runtime.getManifest().version) || 'plain';
  if (globalThis.__tmPage && globalThis.__tmPage.v === V) return;
  const SELECTOR = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=checkbox], [role=radio], [role=tab], [role=menuitem], [contenteditable=""], [contenteditable=true], [onclick], [tabindex]:not([tabindex="-1"])';
  const SKIP = new Set(['TM-POINTER', 'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE']); // never walked: the pointer is ours, the rest holds no controls
  const NO_TEXT = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'TM-POINTER', 'TEXTAREA', 'SELECT']); // boxes show what they hold elsewhere (value, options)
  const MAX_COMPONENT_TEXT = 2000; const MAX_COMPONENTS = 40; const MAX_OPTIONS = 20;
  const MAX_FIND_ELEMENTS = 20; const MAX_FIND_LINES = 10; const MAX_CANDIDATES = 8;
  const SECRET = {
    password: 'That is a password field: Tasmeer Multi never types into or reads password fields.',
    code: 'That is a one-time code box: Tasmeer Multi never types or reads one-time codes; ask the user to type it.',
    card: 'That is a card box: Tasmeer Multi never types or reads card numbers or codes; ask the user to type it.',
  };
  const ERR = {
    changed: 'The page changed since it was read; read it again (browser_read) for new numbers.',
    missing: (n) => `There is no element ${n} on this page; read it again (browser_read).`,
    nothing: 'Nothing to type into here: name a text box with "element" (a number from browser_read), or click into one first.',
    several: (name, list) => `Several things match "${name}": ${list}. Say which with "element".`,
    nobody: (name) => `Nothing called "${name}" on this page; find it with browser_find or read the page (browser_read).`,
  };
  // When the page last changed, for browser_wait ("quiet" = no changes for a while); the pointer does not count.
  let lastChange = performance.now();
  try {
    const isPtr = (n) => !!n && n.nodeName === 'TM-POINTER';
    const pointerOnly = (m) => isPtr(m.target) || ((m.addedNodes.length || m.removedNodes.length) && [...m.addedNodes, ...m.removedNodes].every(isPtr));
    new MutationObserver((list) => { if (list.some((m) => !pointerOnly(m))) lastChange = performance.now(); })
      .observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true });
  } catch { /* no document yet */ }

  // The page's context menus, for a right click: read after the page's handlers ran (defaultPrevented = it made its own menu).
  let lastMenuEvent = null; let lastMenuAt = 0;
  addEventListener('contextmenu', (e) => { lastMenuEvent = e; lastMenuAt = Date.now(); });

  // ---------- numbers: an element keeps its number while the page lives ----------
  let nums = { doc: null, byEl: null, byN: null, next: 1 };
  function table() {
    if (nums.doc !== document) nums = { doc: document, byEl: new WeakMap(), byN: new Map(), next: 1 };
    return nums;
  }
  function numberOf(el) {
    const t = table();
    let n = t.byEl.get(el);
    if (!n) { n = t.next; t.next += 1; t.byEl.set(el, n); t.byN.set(n, new WeakRef(el)); }
    return n;
  }
  function prune() { // numbers of elements that are gone need no entry (a number is never given out twice)
    const t = table();
    for (const [n, ref] of t.byN) { const el = ref.deref(); if (!el || !el.isConnected) t.byN.delete(n); }
  }
  // The element a number stands for, or why it cannot be used.
  function resolve(n) {
    const t = table();
    if (!t.byN.size) return { error: ERR.changed }; // nothing was numbered in this page yet (a new page, or an old number)
    const ref = t.byN.get(Number(n));
    if (!ref) return { error: ERR.missing(n) };
    const el = ref.deref();
    if (!el || !el.isConnected || el.ownerDocument !== document) return { error: ERR.changed };
    return { el };
  }

  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const squash = (s) => clean(s).toLowerCase().replace(/ /g, ''); // for names: case and spaces ignored
  // A shadow root, open or closed (an extension may open both).
  const rootOf = (el) => (el && (el.shadowRoot || (globalThis.chrome && chrome.dom && chrome.dom.openOrClosedShadowRoot ? chrome.dom.openOrClosedShadowRoot(el) : null))) || null;
  // The focused element, also inside web components (their shadow roots).
  const deepActive = () => { let a = document.activeElement; for (let r = rootOf(a); a && r && r.activeElement; r = rootOf(a)) a = r.activeElement; return a; };
  const NOT_TEXT = new Set(['button', 'submit', 'reset', 'checkbox', 'radio', 'file', 'image', 'range', 'color', 'hidden']);
  const takesTyping = (a) => !!a && (/^(IFRAME|FRAME|TEXTAREA)$/.test(a.tagName) || a.isContentEditable || (a.tagName === 'INPUT' && !NOT_TEXT.has(String(a.type).toLowerCase())));
  function visible(el) {
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    if (el.checkVisibility) return el.checkVisibility({ visibilityProperty: true });
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden';
  }
  const shown = (el) => (el.checkVisibility ? el.checkVisibility({ visibilityProperty: true }) : true); // a host may have no box of its own (display: contents)

  // ---------- boxes that are never read or typed into ----------
  // A password box, also one shown as text by its eye button (its name or id still says so).
  const isPassword = (el) => !!el && el.tagName === 'INPUT' && (String(el.type).toLowerCase() === 'password'
    || /\b(current-password|new-password)\b/i.test(el.getAttribute('autocomplete') || '')
    || /password|passwd|\bpwd\b/i.test((el.getAttribute('name') || '') + ' ' + (el.id || '')));
  const byId = (el, id) => { const root = el.getRootNode && el.getRootNode(); return root && root.getElementById ? root.getElementById(id) : document.getElementById(id); };
  // What the page calls a box: its labels, aria-label, aria-labelledby and placeholder.
  function labelsOf(el) {
    const parts = [];
    if (el.labels) for (const l of el.labels) parts.push(l.innerText || l.textContent);
    parts.push(el.getAttribute('aria-label'), el.getAttribute('placeholder'));
    const by = el.getAttribute('aria-labelledby');
    if (by) for (const id of by.split(/\s+/)) { const x = byId(el, id); if (x) parts.push(x.innerText || x.textContent); }
    return clean(parts.filter(Boolean).join(' '));
  }
  const CODE_WORDS = /(^|[^a-z])(otp|totp|2fa|mfa)([^a-z]|$)|one[-_ ]?time|verification[-_ ]?code|pass[-_ ]?code/i;
  const CARD_WORDS = /card[-_ ]?(number|num|no)(?![a-z])|cc[-_ ]?(number|num|csc|cvc|cvv|exp)|(^|[^a-z])(cvv2?|cvc2?|csc)([^a-z]|$)|expiry|expiration|exp[-_ ]?(date|month|year)/i;
  // 'password' | 'code' | 'card' | null, for the box this element is.
  function secretOf(el) {
    if (!el) return null;
    if (isPassword(el)) return 'password';
    const auto = String(el.getAttribute('autocomplete') || '').toLowerCase().split(/\s+/);
    // a card expiry dropdown (cc-exp-month, cc-exp-year) is a card box too: its choice is never read
    if (el.tagName === 'SELECT') return auto.some((a) => a.startsWith('cc-exp')) ? 'card' : null;
    const text = el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !NOT_TEXT.has(String(el.type).toLowerCase()));
    if (!text) return null;
    // camelCase ids and names ("otpCode", "cardCVV", "OTPCode") are split into words first
    const said = `${el.getAttribute('name') || ''} ${el.id || ''} ${labelsOf(el)}`.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2');
    if (auto.includes('one-time-code') || CODE_WORDS.test(said)) return 'code';
    if (auto.some((a) => a === 'cc-number' || a === 'cc-csc' || a.startsWith('cc-exp')) || CARD_WORDS.test(said)) return 'card';
    return null;
  }

  function kindOf(el) {
    const tag = el.tagName; const role = String(el.getAttribute('role') || '').toLowerCase(); const type = String(el.type || '').toLowerCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      const s = secretOf(el);
      if (s) return { password: 'password box', code: 'code box', card: 'card box' }[s];
    }
    if (tag === 'INPUT') {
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
    if (by) { const t = by.split(/\s+/).map((id) => { const x = byId(el, id); return x ? x.innerText : ''; }).join(' '); if (clean(t)) return cut(t); }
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
    if ((kind === 'text box' || kind === 'text area') && el.value) e.value = String(el.value).slice(0, 200); // the secret kinds have kinds of their own and never a value
    if (kind === 'select') {
      if (el.selectedOptions && el.selectedOptions[0]) e.value = clean(el.selectedOptions[0].text).slice(0, 200);
      const all = [...(el.options || [])].map((o) => clean(o.text).slice(0, 60));
      e.options = all.slice(0, MAX_OPTIONS);
      if (all.length > MAX_OPTIONS) e.moreOptions = all.length - MAX_OPTIONS;
    }
    if ((kind === 'checkbox' || kind === 'radio') && (el.checked || el.getAttribute('aria-checked') === 'true')) e.checked = true;
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') e.disabled = true;
    const ex = el.getAttribute('aria-expanded');
    if (ex === 'true' || ex === 'false') e.expanded = ex === 'true';
    else if (el.tagName === 'SUMMARY' && el.parentElement && el.parentElement.tagName === 'DETAILS') e.expanded = el.parentElement.open;
    if (el.getAttribute('aria-selected') === 'true') e.selected = true;
    return e;
  }

  // ---------- the walk: one depth-first pass over the page and every web component in it ----------
  // onEl(el) for each visible thing that can be clicked or typed into; onHost(host, root) for each web component.
  // A shadow root's content comes before its host's own children, as it shows on the page.
  function scan(onEl, onHost) {
    const stack = [document.body || document.documentElement];
    while (stack.length) {
      const el = stack.pop();
      if (!el || SKIP.has(el.tagName)) continue;
      if (el.matches(SELECTOR) && visible(el)) onEl(el);
      const kids = el.children;
      for (let i = kids.length - 1; i >= 0; i -= 1) stack.push(kids[i]);
      const root = rootOf(el);
      if (root) {
        if (onHost) onHost(el, root);
        const inner = root.children;
        for (let i = inner.length - 1; i >= 0; i -= 1) stack.push(inner[i]);
      }
    }
  }
  // The text of one shadow root, node by node (not of the roots nested in it, which are components of their own).
  function rootLines(root) {
    const out = []; const stack = [...root.childNodes].reverse();
    while (stack.length) {
      const n = stack.pop();
      if (n.nodeType === 3) { const t = clean(n.nodeValue); if (t) out.push(t); }
      else if (n.nodeType === 1 && !NO_TEXT.has(n.tagName) && !n.hidden) { const k = n.childNodes; for (let i = k.length - 1; i >= 0; i -= 1) stack.push(k[i]); }
    }
    return out;
  }
  const hostName = (h) => h.tagName.toLowerCase() + (h.id ? '#' + h.id : '');
  // The page's text shows a dropdown's choices as lines of their own: a card expiry dropdown's must not reach a chat.
  const secretChoices = new Set();
  const noteSecretChoices = (el) => { if (el.tagName === 'SELECT' && secretOf(el)) for (const o of el.options || []) secretChoices.add(clean(o.text)); };
  const withoutSecretChoices = (text) => (secretChoices.size ? text.split('\n').filter((l) => !secretChoices.has(clean(l))).join('\n') : text);
  const pageLines = () => withoutSecretChoices(document.body ? document.body.innerText : '').split('\n').map(clean).filter(Boolean);

  // ---------- frames: where this frame sits in the top window ----------
  const TOKEN = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
  const offsets = new Map(); // nonce -> where this frame's content starts in the top window (the last few reads)
  const framesHere = () => { // every frame element of this document, web components too, in document order (the index is stable)
    const out = []; const stack = [document.documentElement];
    while (stack.length) {
      const el = stack.pop();
      if (!el || SKIP.has(el.tagName)) continue;
      if (/^(IFRAME|FRAME)$/.test(el.tagName)) out.push(el);
      const root = el instanceof HTMLElement ? rootOf(el) : null; // (an SVG element has no shadow root to ask for)
      if (root) for (let i = root.children.length - 1; i >= 0; i -= 1) stack.push(root.children[i]);
      for (let i = el.children.length - 1; i >= 0; i -= 1) stack.push(el.children[i]);
    }
    return out;
  };
  function measureFrames(nonce, ox, oy) { // tell each visible child frame where its content box is; the child tells its own
    let posted = 0; const list = framesHere();
    for (let idx = 0; idx < list.length; idx += 1) {
      const el = list[idx];
      if (!visible(el) || !el.contentWindow) continue;
      const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
      const x = ox + r.left + el.clientLeft + (parseFloat(cs.paddingLeft) || 0);
      const y = oy + r.top + el.clientTop + (parseFloat(cs.paddingTop) || 0);
      try { el.contentWindow.postMessage({ __tm: nonce, x, y, parentToken: TOKEN, idx }, '*'); posted += 1; } catch { /* a frame that is gone */ }
    }
    return posted;
  }
  addEventListener('message', (ev) => {
    const d = ev.data;
    if (window.parent === window || ev.source !== window.parent || !d || typeof d !== 'object') return; // only what my own parent says
    if (typeof d.__tm !== 'string' || !/^[0-9a-f]{16,64}$/.test(d.__tm) || offsets.has(d.__tm)) return;
    if (!Number.isFinite(d.x) || !Number.isFinite(d.y)) return;
    offsets.set(d.__tm, { x: d.x, y: d.y, parentToken: String(d.parentToken || '').slice(0, 32), idx: Number(d.idx) || 0 });
    if (offsets.size > 20) offsets.delete(offsets.keys().next().value);
    try { measureFrames(d.__tm, d.x, d.y); } catch { /* the page is going away */ }
  });

  // The element at a point (into web components), whether it is a frame, and the nearest pane that can scroll there.
  function paneAt(x, y) {
    let el = document.elementFromPoint(x, y); let pane = null;
    for (let r = rootOf(el); el && r; r = rootOf(el)) { const inner = r.elementFromPoint(x, y); if (!inner || inner === el) break; el = inner; } // into web components, closed ones too
    const frame = !!el && /^(IFRAME|FRAME)$/.test(el.tagName);
    for (let n = el; n && n !== document.body && n !== document.documentElement;) {
      const cs = getComputedStyle(n);
      if (/(auto|scroll|overlay)/.test(cs.overflowY + ' ' + cs.overflowX) && (n.scrollHeight > n.clientHeight + 1 || n.scrollWidth > n.clientWidth + 1)) { pane = n; break; }
      n = n.parentElement || (n.getRootNode && n.getRootNode().host) || null;
    }
    return { frame, pane };
  }

  globalThis.__tmPage = {
    v: V,
    read({ maxText = 15000, maxElements = 300 } = {}) {
      prune();
      secretChoices.clear();
      const elements = []; const components = []; let more = 0; let budget = maxText;
      scan((el) => { noteSecretChoices(el); if (elements.length < maxElements) elements.push(describe(el, numberOf(el))); else more += 1; }, (host, root) => {
        if (components.length >= MAX_COMPONENTS || budget <= 0 || !shown(host)) return;
        const text = rootLines(root).join(' ').slice(0, MAX_COMPONENT_TEXT);
        if (text) { components.push({ host: hostName(host), text }); budget -= text.length; }
      });
      const raw = withoutSecretChoices(document.body ? document.body.innerText : '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
      const cut = raw.length > maxText;
      return { title: document.title, url: location.href, text: cut ? raw.slice(0, maxText) : raw, cut, elements, components, more };
    },
    // The element called this: the exact name (case and spaces ignored), else the one that contains it.
    byName(name) {
      const want = squash(name);
      const exact = []; const part = [];
      if (want) scan((el) => { const nm = squash(nameOf(el)); if (!nm) return; if (nm === want) exact.push(el); else if (nm.includes(want)) part.push(el); });
      const pool = exact.length ? exact : part;
      if (pool.length === 1) return { ok: true, n: numberOf(pool[0]) };
      if (!pool.length) return { ok: false, error: ERR.nobody(clean(name)) };
      const list = pool.slice(0, MAX_CANDIDATES).map((el) => `[${numberOf(el)}] ${kindOf(el)} "${nameOf(el)}"`).join(', ');
      return { ok: false, error: ERR.several(clean(name), list) };
    },
    // Like byName, but for the extension to merge across frames: whether the matches are exact ones, how many there are,
    // and the first few (numbers are given out to those only).
    matches(name) {
      const want = squash(name);
      const exact = []; const part = [];
      if (want) scan((el) => { const nm = squash(nameOf(el)); if (!nm) return; if (nm === want) exact.push(el); else if (nm.includes(want)) part.push(el); });
      const isExact = exact.length > 0; const pool = isExact ? exact : part;
      return { exact: isExact, total: pool.length, items: pool.slice(0, MAX_CANDIDATES).map((el) => ({ n: numberOf(el), kind: kindOf(el), name: nameOf(el) })) };
    },
    // Things on the page that match all the words (in a name, a value, a link address or a label), and text lines that do.
    find(words, kind) {
      const ws = clean(words).toLowerCase().split(' ').filter(Boolean);
      if (!ws.length) return { elements: [], lines: [] };
      const all = (s) => { const t = s.toLowerCase(); return ws.every((w) => t.includes(w)); };
      const want = kind ? squash(kind) : null;
      const elements = [];
      secretChoices.clear();
      scan((el) => {
        noteSecretChoices(el);
        if (elements.length >= MAX_FIND_ELEMENTS) return;
        if (want && squash(kindOf(el)) !== want) return;
        const d = describe(el, 0);
        const hay = [d.name, secretOf(el) ? '' : d.value, d.href, labelsOf(el)].filter(Boolean).join(' ');
        if (all(hay)) elements.push({ ...d, n: numberOf(el) });
      });
      const lines = [];
      for (const l of pageLines()) { if (lines.length >= MAX_FIND_LINES) break; if (all(l)) lines.push(l.slice(0, 200)); }
      if (lines.length < MAX_FIND_LINES) {
        scan(() => {}, (host, root) => { if (shown(host)) for (const l of rootLines(root)) if (lines.length < MAX_FIND_LINES && all(l)) lines.push(l.slice(0, 200)); });
      }
      return { elements, lines };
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
      const s = secretOf(el);
      if (s) return { ok: false, error: SECRET[s] };
      if (named) { el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); el.focus(); }
      const a = deepActive();
      const sa = secretOf(a);
      if (sa) return { ok: false, error: SECRET[sa] };
      if (!takesTyping(a)) return { ok: false, error: ERR.nothing }; // never report typing that went nowhere
      if (clear && a) {
        if (/^(INPUT|TEXTAREA)$/.test(a.tagName) && typeof a.select === 'function') a.select();
        else if (a.isContentEditable) { const range = document.createRange(); range.selectNodeContents(a); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range); }
      }
      return { ok: true };
    },
    // A native dropdown: the wanted options by exact text, else the one that contains it, else by value; then the page hears
    // input and change like from a person. A card-expiry dropdown is a secret box: never chosen from.
    selectOption(n, wanted) {
      const r = resolve(n);
      if (r.error) return { ok: false, error: r.error };
      const el = r.el;
      if (el.tagName !== 'SELECT') return { ok: false, error: 'That is not a native dropdown: click it (browser_click), then click the option.' };
      const s = secretOf(el);
      if (s) return { ok: false, error: SECRET[s] };
      const words = (Array.isArray(wanted) ? wanted : [wanted]).map((w) => clean(w)).filter(Boolean);
      if (!words.length) return { ok: false, error: 'Say which option to choose ("options": the words an option shows).' };
      if (words.length > 1 && !el.multiple) return { ok: false, error: 'That dropdown takes one choice; give one option.' };
      const opts = [...el.options];
      const low = (t) => clean(t).toLowerCase();
      const picked = new Set();
      for (const w of words) {
        const lw = w.toLowerCase();
        let hit = opts.filter((o) => low(o.text) === lw);
        if (!hit.length) hit = opts.filter((o) => low(o.text).includes(lw));
        if (hit.length > 1) return { ok: false, error: `Several options fit "${w}": ${hit.slice(0, 8).map((o) => `"${clean(o.text).slice(0, 40)}"`).join(', ')}. Say which with more of its words.` };
        if (!hit.length) hit = opts.filter((o) => o.value === w);
        if (!hit.length) return { ok: false, error: `No option "${w.slice(0, 60)}" in this dropdown; it has: ${opts.slice(0, 20).map((o) => `"${clean(o.text).slice(0, 40)}"`).join(', ')}.` };
        if (hit[0].disabled) return { ok: false, error: `The option "${clean(hit[0].text).slice(0, 40)}" is disabled.` };
        picked.add(hit[0]);
      }
      if (el.multiple) for (const o of opts) o.selected = picked.has(o);
      else el.value = [...picked][0].value;
      el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return { ok: true, chosen: [...el.selectedOptions].map((o) => clean(o.text).slice(0, 60)) };
    },
    // What this frame's secret boxes (password, one-time code, card; also hidden ones) hold right now, so the cleaner can
    // hide those values wherever a page prints them. Asked by the extension only: it never goes to the app.
    sensitiveValues() {
      const out = new Set(); const stack = [document.documentElement];
      while (stack.length) {
        const el = stack.pop();
        if (!el || SKIP.has(el.tagName)) continue;
        if ((el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && el.value && secretOf(el)) out.add(String(el.value));
        for (const k of el.children) stack.push(k);
        const root = rootOf(el);
        if (root) for (const k of root.children) stack.push(k);
      }
      return [...out];
    },
    focusInfo() { return { sensitive: secretOf(deepActive()) }; },
    focusMultiline() { const a = deepActive(); return !!a && (a.tagName === 'TEXTAREA' || a.isContentEditable); }, // a box that takes several lines
    focusedFrame() { const a = deepActive(); return !!a && /^(IFRAME|FRAME)$/.test(a.tagName); }, // the focus is on a frame: the frame's own page script says what is in it
    // what a wheel at this point would scroll: the nearest pane that can scroll there, and the page
    scrollState(x, y) {
      const { frame, pane } = paneAt(x, y);
      const se = document.scrollingElement || document.documentElement;
      const bodyY = document.body && document.body !== se ? Math.round(document.body.scrollTop) : 0; // pages whose body is the scroller
      const bodyX = document.body && document.body !== se ? Math.round(document.body.scrollLeft) : 0;
      const name = pane && clean(pane.getAttribute('aria-label') || pane.getAttribute('title') || (pane.id ? '#' + pane.id : pane.tagName.toLowerCase())).slice(0, 60);
      return { winY: Math.round(scrollY) + bodyY, winX: Math.round(scrollX) + bodyX, width: Math.max(document.documentElement.scrollWidth, document.body ? document.body.scrollWidth : 0), height: Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0), frame, pane: pane ? { top: Math.round(pane.scrollTop), left: Math.round(pane.scrollLeft), desc: `the "${name}" pane` } : null };
    },
    // The wheel's work done by the page itself: for a frame in its own process, whose wheel the browser does not always
    // deliver. Scrolls the nearest pane at the point (else the page) by dy.
    scrollBy(x, y, dy, dx = 0) {
      const { pane } = paneAt(x, y);
      const el = pane || document.scrollingElement || document.documentElement;
      el.scrollBy({ top: dy, left: dx, behavior: 'instant' });
      return true;
    },
    // the last context menu event here: when, and whether the page's own handlers cancelled the browser's menu (it opened its own)
    lastMenu() { return lastMenuEvent ? { at: lastMenuAt, prevented: lastMenuEvent.defaultPrevented } : null; },
    // ----- frames -----
    frameHello() { return { token: TOKEN, site: location.hostname.replace(/^www\./, '') }; },
    measureFrames,
    offsetFor(nonce) { const o = offsets.get(String(nonce)); return o ? { ...o, token: TOKEN, w: innerWidth, h: innerHeight } : null; },
    scrollFrameIntoView(idx) { const el = framesHere()[idx]; if (!el) return false; el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); return true; },
    viewport() { return { w: innerWidth, h: innerHeight }; },
    quiet(text, gone) { const body = document.body ? document.body.innerText : ''; return { quietMs: Math.round(performance.now() - lastChange), found: !text || body.includes(String(text)), still: !!gone && body.includes(String(gone)) }; },
    // where the focused box is, for the pointer (null when nothing visible has the focus)
    focusPoint() {
      const a = deepActive();
      if (!a || a === document.body || a === document.documentElement) return null;
      const b = a.getBoundingClientRect();
      if (b.width <= 0 || b.height <= 0) return null;
      return { x: Math.round(b.left + Math.min(b.width / 2, 24)), y: Math.round(b.top + b.height / 2) };
    },
  };
})();
