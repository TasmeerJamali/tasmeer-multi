// Real input for the extension's service worker (Dec 2, 2026), loaded by background.js with importScripts: the
// debugger call, the mouse (clicks of every kind, with keys held), the drag (a mouse drag, and HTML drag and drop)
// and the key presses with their tables. It shares the worker's globals with background.js (glide, pointerCall, ...).
const lastInput = new Map(); // tab id -> when the extension last sent it real input (background.js: which tab an opened tab belongs to)
const cdp = (tabId, method, params = {}) => { haltCheck(tabId); if (method.startsWith('Input.')) { notePerson(tabId); lastInput.set(tabId, Date.now()); } return chrome.debugger.sendCommand({ tabId }, method, params); }; // (haltCheck: background.js; a refused input is never recorded)

// Keys as the person would press them: "Enter", "ctrl+a", "shift+Tab", "Tab Tab Enter".
const NAMED = {
  enter: { key: 'Enter', code: 'Enter', keyCode: 13, text: '\r' }, tab: { key: 'Tab', code: 'Tab', keyCode: 9 },
  escape: { key: 'Escape', code: 'Escape', keyCode: 27 }, esc: { key: 'Escape', code: 'Escape', keyCode: 27 },
  backspace: { key: 'Backspace', code: 'Backspace', keyCode: 8 }, delete: { key: 'Delete', code: 'Delete', keyCode: 46 },
  arrowup: { key: 'ArrowUp', code: 'ArrowUp', keyCode: 38 }, up: { key: 'ArrowUp', code: 'ArrowUp', keyCode: 38 },
  arrowdown: { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 }, down: { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 },
  arrowleft: { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 }, left: { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 },
  arrowright: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 }, right: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 },
  home: { key: 'Home', code: 'Home', keyCode: 36 }, end: { key: 'End', code: 'End', keyCode: 35 },
  pageup: { key: 'PageUp', code: 'PageUp', keyCode: 33 }, pagedown: { key: 'PageDown', code: 'PageDown', keyCode: 34 },
  space: { key: ' ', code: 'Space', keyCode: 32, text: ' ' },
};
const MODS = { alt: 1, ctrl: 2, control: 2, meta: 4, cmd: 4, win: 4, shift: 8 };
function parseKey(combo) {
  const parts = combo.split('+').filter(Boolean);
  let modifiers = 0; let main = null;
  for (const p of parts) { const lo = p.toLowerCase(); if (MODS[lo] && parts.length > 1 && p !== parts[parts.length - 1]) modifiers |= MODS[lo]; else main = p; }
  if (!main) throw new Error(`"${combo}" is not a key.`);
  let k = NAMED[main.toLowerCase()];
  if (!k && /^f([1-9]|1[0-2])$/i.test(main)) { const f = Number(main.slice(1)); k = { key: 'F' + f, code: 'F' + f, keyCode: 111 + f }; }
  if (!k && main.length === 1) {
    const ch = modifiers & 8 ? main.toUpperCase() : main;
    k = { key: ch, code: /[a-z]/i.test(main) ? 'Key' + main.toUpperCase() : /\d/.test(main) ? 'Digit' + main : '', keyCode: main.toUpperCase().charCodeAt(0), text: ch };
  }
  if (!k) throw new Error(`"${combo}" is not a key Tasmeer Multi knows (try Enter, Tab, Escape, Backspace, an arrow, or one character).`);
  if (modifiers & (1 | 2 | 4)) k = { ...k, text: undefined }; // ctrl+a selects, it does not type an "a"
  return { ...k, modifiers };
}
async function pressKey(tabId, k) {
  const base = { key: k.key, code: k.code, windowsVirtualKeyCode: k.keyCode, nativeVirtualKeyCode: k.keyCode, modifiers: k.modifiers || 0 };
  await cdp(tabId, 'Input.dispatchKeyEvent', { type: k.text ? 'keyDown' : 'rawKeyDown', ...base, ...(k.text ? { text: k.text, unmodifiedText: k.text } : {}) });
  await cdp(tabId, 'Input.dispatchKeyEvent', { type: 'keyUp', ...base });
}

// "ctrl", "shift" or "ctrl+shift" as the bit mask the debugger takes (alt 1, ctrl 2, meta 4, shift 8).
function parseModifiers(text) {
  let mask = 0;
  for (const p of String(text || '').split('+').map((x) => x.trim().toLowerCase()).filter(Boolean)) {
    if (!MODS[p]) throw new Error('"modifiers" are keys like "ctrl", "shift" or "ctrl+shift".');
    mask |= MODS[p];
  }
  return mask;
}

// The mouse: move to the point, then press and release `count` times (clickCount 1..count), the keys held on every event.
const BUTTONS = { left: 1, right: 2, middle: 4 };
async function mouse(tabId, { x, y, button = 'left', count = 1, modifiers = 0, move = true }) {
  const buttons = BUTTONS[button] || 1;
  const at = { x, y, modifiers };
  if (move) await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseMoved', ...at });
  for (let i = 1; i <= count; i += 1) {
    await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mousePressed', ...at, button, buttons, clickCount: i });
    await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseReleased', ...at, button, buttons: 0, clickCount: i });
  }
}

// Dragging: press at `from`, move to `to` in steps, release. A page with HTML drag and drop (draggable elements) never
// gets the mouse moves of a drag: Chrome starts a drag of its own that a debugger cannot move, so interception is on
// while dragging, and the drag Chrome would have started comes back as Input.dragIntercepted; it is then finished
// with dragEnter, dragOver and drop events at `to`. Answers { html5 }: true when that path was taken.
const dragWatch = new Map(); // tab id -> { data } (the intercepted drag, once there is one)
chrome.debugger.onEvent.addListener((src, method, params) => {
  const w = src && src.tabId !== undefined ? dragWatch.get(src.tabId) : null;
  if (w && method === 'Input.dragIntercepted') w.data = (params && params.data) || {};
});
const DRAG_STEPS = 8;
async function drag(tabId, from, to, who) {
  const watch = { data: null };
  dragWatch.set(tabId, watch);
  const move = (x, y) => cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1 });
  let intercepting = false; let pressed = false; let last = { x: from.x, y: from.y };
  try {
    await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x: from.x, y: from.y });
    await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mousePressed', x: from.x, y: from.y, button: 'left', buttons: 1, clickCount: 1 });
    pressed = true;
    await cdp(tabId, 'Input.setInterceptDrags', { enabled: true });
    intercepting = true;
    let pointer = null;
    for (let i = 1; i <= DRAG_STEPS && !watch.data; i += 1) {
      const x = from.x + ((to.x - from.x) * i) / DRAG_STEPS; const y = from.y + ((to.y - from.y) * i) / DRAG_STEPS;
      await move(x, y);
      last = { x, y };
      pointer = pointerCall(tabId, 'moveTo', x, y); // the pointer follows (not waited for between steps)
      await new Promise((r) => setTimeout(r, 25)); // the intercepted drag arrives as an event, a moment after the move
    }
    await pointer;
    const html5 = !!watch.data;
    if (html5) {
      const at = { x: to.x, y: to.y, data: watch.data, modifiers: 0 };
      await cdp(tabId, 'Input.dispatchDragEvent', { type: 'dragEnter', ...at });
      await cdp(tabId, 'Input.dispatchDragEvent', { type: 'dragOver', ...at });
      await cdp(tabId, 'Input.dispatchDragEvent', { type: 'drop', ...at });
    }
    last = { x: to.x, y: to.y };
    await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseReleased', x: to.x, y: to.y, button: 'left', buttons: 0, clickCount: 1 });
    pressed = false;
    return { html5 };
  } finally {
    dragWatch.delete(tabId);
    // a failure after the press must not leave the button down in the page
    if (pressed) { try { await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseReleased', x: last.x, y: last.y, button: 'left', buttons: 0, clickCount: 1 }); } catch { /* the tab went away */ } }
    if (intercepting) { try { await cdp(tabId, 'Input.setInterceptDrags', { enabled: false }); } catch { /* the tab went away */ } }
  }
}

// Typing key by key, as a person does, so widgets that listen to keydown and keyup (tag boxes, autocompletes) see it.
// Characters with no key (emoji, Urdu and other non-Latin letters, newline, tab) go in with Input.insertText in their
// place, so a newline in a one-line box never presses Enter. The focus is checked before each of the first 8
// characters (one-character code boxes pass the focus on within the first few), then every `checkEvery`; a secret box
// stops the typing there. Text over 200 characters goes in with one insertText after the first check.
const TYPE_KEYS_MAX = 200;
const TYPE_FIRST_CHECKS = 8;
// A US keyboard: the printable ASCII keys with their real codes and virtual key codes (the shifted ones with Shift held),
// so key listeners see real keys. Anything else is typed with insertText.
const PUNCT = {};
for (const [lo, hi, code, vk] of [['`', '~', 'Backquote', 192], ['-', '_', 'Minus', 189], ['=', '+', 'Equal', 187], ['[', '{', 'BracketLeft', 219], [']', '}', 'BracketRight', 221],
  ["\\", '|', 'Backslash', 220], [';', ':', 'Semicolon', 186], ["'", '"', 'Quote', 222], [',', '<', 'Comma', 188], ['.', '>', 'Period', 190], ['/', '?', 'Slash', 191]]) {
  PUNCT[lo] = { key: lo, code, keyCode: vk, text: lo, modifiers: 0 }; PUNCT[hi] = { key: hi, code, keyCode: vk, text: hi, modifiers: 8 };
}
'!@#$%^&*('.split('').forEach((ch, i) => { PUNCT[ch] = { key: ch, code: 'Digit' + (i + 1), keyCode: 49 + i, text: ch, modifiers: 8 }; });
PUNCT[')'] = { key: ')', code: 'Digit0', keyCode: 48, text: ')', modifiers: 8 };
function keyFor(ch) {
  if (ch === ' ') return { ...NAMED.space, modifiers: 0 };
  if (/^[a-z0-9]$/.test(ch)) return parseKey(ch);
  if (/^[A-Z]$/.test(ch)) return parseKey('shift+' + ch);
  return PUNCT[ch] ? { ...PUNCT[ch] } : null;
}
async function typeText(tabId, text, { checkEvery = 20 } = {}) {
  const chars = Array.from(String(text == null ? '' : text).replace(/\r\n?/g, '\n')); // a Windows line break is one break
  let typed = 0; let skipped = 0;
  const check = async () => {
    const s = await focusSensitive(tabId);
    if (s) throw new Error(`${SECRET[s]} (typed ${typed} characters before it)`);
  };
  if (chars.length > TYPE_KEYS_MAX) {
    await check();
    // a new line inserted into a one-line box can press Enter and submit what is typed so far: it becomes a space there
    let replaced = 0; let out = chars;
    if (chars.includes('\n') && !(await focusMultiline(tabId))) out = chars.map((c) => { if (c !== '\n') return c; replaced += 1; return ' '; });
    await cdp(tabId, 'Input.insertText', { text: out.join('') });
    return { typed: chars.length, skipped: replaced, replaced }; // (skipped: the app's answer says how many new lines a one-line box did not take)
  }
  for (let i = 0; i < chars.length; i += 1) {
    if (i < TYPE_FIRST_CHECKS || i % checkEvery === 0) await check();
    const k = keyFor(chars[i]);
    if (k) await pressKey(tabId, k);
    else if (chars[i] === '\n' && !(await focusMultiline(tabId))) { skipped += 1; continue; } // a one-line box has no new line
    else await cdp(tabId, 'Input.insertText', { text: chars[i] });
    typed += 1;
  }
  return { typed, skipped };
}
