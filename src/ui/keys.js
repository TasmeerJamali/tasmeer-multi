// Keyboard shortcuts (Dec 18, 2026): the built-in list, reading keybindings.json, and turning a key press into an action.
// Pure: no window, no files. The window loads it as a script (window.TMKeys); the hub and the tests require() it.
// keybindings.json lives in the app's data folder and holds { "<action id>": "Ctrl+Shift+O", "<another>": null }.
// A key is written Ctrl, Shift, Alt and one key joined with "+" ("Ctrl+Shift+P", "F6", "Alt+ArrowUp"). Mod means Ctrl.
// null takes the built-in shortcut away. Anything wrong is skipped with a plain note; the rest still works.
(function (root) {
  // id: what the action is called in keybindings.json and in the palette. `keys` is the built-in shortcut ('' for none).
  const DEFAULTS = [
    { id: 'palette', label: 'Open the command palette', keys: 'Ctrl+Shift+P', group: 'Everywhere' },
    { id: 'search', label: 'Search chats', keys: 'Ctrl+K', group: 'Everywhere' },
    { id: 'shortcuts', label: 'Show all shortcuts', keys: 'Ctrl+/', group: 'Everywhere' },
    { id: 'new-chat', label: 'New chat', keys: 'Ctrl+N', group: 'Everywhere' },
    { id: 'toggle-side', label: 'Show or hide the chat list', keys: 'Ctrl+B', group: 'Everywhere' },
    { id: 'focus-next', label: 'Move focus: list, chat, message box, side panel', keys: 'F6', group: 'Everywhere' },
    { id: 'settings', label: 'Open Settings', keys: 'Ctrl+,', group: 'Everywhere' },
    { id: 'theme', label: 'Switch theme', keys: 'Ctrl+Shift+L', group: 'Everywhere' },
    { id: 'stash', label: 'Stash the message you are typing', keys: 'Ctrl+Shift+S', group: 'Message box' },
    { id: 'send-now', label: 'Send it now, ahead of the queue', keys: 'Ctrl+Enter', group: 'Message box', fixed: true },
    { id: 'schedules', label: 'Schedules', keys: '', group: 'Everywhere' },
    { id: 'reach', label: 'Messages when you are away', keys: '', group: 'Everywhere' },
    { id: 'mark-read', label: 'Mark all chats as read', keys: '', group: 'Everywhere' },
    { id: 'usage', label: 'Check usage now', keys: '', group: 'Everywhere' },
    { id: 'changes', label: 'Open Changes', keys: 'Ctrl+Shift+G', group: 'This chat' },
    { id: 'rename', label: 'Rename this chat', keys: 'F2', group: 'This chat' },
    { id: 'pin', label: 'Pin or unpin this chat', keys: '', group: 'This chat' },
    { id: 'archive', label: 'Archive or unarchive this chat', keys: '', group: 'This chat' },
    { id: 'fork', label: 'Fork this chat', keys: '', group: 'This chat' },
    { id: 'side', label: 'Start a side chat', keys: '', group: 'This chat' },
    { id: 'export', label: 'Export this chat as Markdown', keys: '', group: 'This chat' },
  ];
  const BY_ID = new Map(DEFAULTS.map((d) => [d.id, d]));
  const MODS = { ctrl: 'Ctrl', control: 'Ctrl', mod: 'Ctrl', cmd: 'Ctrl', command: 'Ctrl', meta: 'Ctrl', shift: 'Shift', alt: 'Alt', option: 'Alt' };
  const NAMED = { esc: 'Escape', escape: 'Escape', enter: 'Enter', return: 'Enter', tab: 'Tab', space: 'Space', ' ': 'Space', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight',
    arrowup: 'ArrowUp', arrowdown: 'ArrowDown', arrowleft: 'ArrowLeft', arrowright: 'ArrowRight', home: 'Home', end: 'End', pageup: 'PageUp', pagedown: 'PageDown',
    backspace: 'Backspace', delete: 'Delete', del: 'Delete', insert: 'Insert', plus: '+', comma: ',', period: '.', slash: '/', backslash: '\\' };
  // keys a person needs for typing and copying: never taken, whatever the file says
  const KEPT = new Set(['Ctrl+C', 'Ctrl+V', 'Ctrl+X', 'Ctrl+A', 'Ctrl+Z', 'Ctrl+Y', 'Ctrl+Shift+Z', 'Ctrl+F', 'Ctrl+W', 'Ctrl+Q', 'Ctrl+R', 'Ctrl+Shift+I', 'Escape', 'Enter', 'Tab', 'Shift+Enter', 'Backspace', 'Delete', 'Space']);

  // "ctrl + shift + p" -> "Ctrl+Shift+P"; null if it is not a key
  function normalize(text) {
    if (typeof text !== 'string') return null;
    const parts = text.trim().split(/\s*\+\s*/); // "Ctrl++" (a plus key) is written Ctrl+Plus
    if (!parts.length || parts.some((p) => !p)) return null;
    const mods = new Set(); let key = null;
    for (const raw of parts) {
      const low = raw.toLowerCase();
      if (MODS[low] && parts.length > 1 && raw !== parts[parts.length - 1]) { mods.add(MODS[low]); continue; }
      if (key !== null) return null; // two keys
      if (NAMED[low]) key = NAMED[low];
      else if (/^f([1-9]|1[0-2])$/i.test(raw)) key = raw.toUpperCase();
      else if (raw.length === 1) key = raw.toUpperCase();
      else return null;
    }
    if (key === null) return null;
    return [...['Ctrl', 'Alt', 'Shift'].filter((m) => mods.has(m)), key].join('+');
  }
  // a key from a keydown event, in the same words
  function fromEvent(e) {
    let k = e.key; if (!k || ['Control', 'Shift', 'Alt', 'Meta'].includes(k)) return '';
    k = NAMED[String(k).toLowerCase()] || (k.length === 1 ? k.toUpperCase() : k);
    const m = [e.ctrlKey || e.metaKey ? 'Ctrl' : '', e.altKey ? 'Alt' : '', e.shiftKey ? 'Shift' : ''].filter(Boolean);
    if (e.shiftKey && k.length === 1 && !/[A-Z]/.test(k) && e.code && /^Key[A-Z]$/.test(e.code)) k = e.code.slice(3); // a letter held with Shift
    return [...m, k].join('+');
  }
  // can this be a shortcut? plain letters would stop you typing, and a few keys belong to the text box
  function problem(k) {
    if (!k) return 'it is not a key I understand (write it like Ctrl+Shift+P or F6)';
    if (KEPT.has(k)) return k + ' is kept for typing and copying';
    const parts = k.split('+'); const key = parts[parts.length - 1]; const mods = parts.length - 1;
    if (!mods && !/^F\d+$/.test(key)) return 'it needs Ctrl or Alt as well, or it would stop you typing';
    if (mods === 1 && parts[0] === 'Shift' && !/^F\d+$/.test(key)) return 'Shift alone would stop you typing';
    return '';
  }
  const shown = (k) => (k || '').replace(/\bCtrl\b/g, (typeof navigator !== 'undefined' && /Mac/.test(navigator.platform || '') ? 'Cmd' : 'Ctrl'));

  // Reads the file's text. Returns { bindings: { id: 'Ctrl+..' | '' }, notes: [plain sentences] }; `bindings` holds the
  // built-ins with the file's changes applied. A text that is not usable at all returns the built-ins and one note.
  function parse(text, defaults = DEFAULTS) {
    const notes = []; const base = {};
    for (const d of defaults) base[d.id] = d.keys;
    let data = null;
    if (text != null && String(text).trim()) {
      try { data = JSON.parse(String(text)); } catch (e) { return { bindings: base, notes: ['keybindings.json could not be read (' + String(e.message).replace(/^JSON\.parse: /, '').slice(0, 80) + '). The built-in shortcuts are used.'] }; }
      if (!data || typeof data !== 'object' || Array.isArray(data)) return { bindings: base, notes: ['keybindings.json should hold one object like { "palette": "Ctrl+Shift+O" }. The built-in shortcuts are used.'] };
    } else data = {};
    const known = new Map(defaults.map((d) => [d.id, d]));
    const out = { ...base };
    for (const [id, v] of Object.entries(data)) {
      if (!known.has(id)) { notes.push('"' + id.slice(0, 40) + '" is not an action, so it was skipped. Open the shortcuts list (Ctrl+/) for the names.'); continue; }
      if (known.get(id).fixed) { notes.push('"' + id + '" cannot be changed here.'); continue; }
      if (v === null || v === '') { out[id] = ''; continue; }
      if (typeof v !== 'string') { notes.push('"' + id + '": a shortcut is written as text like "Ctrl+Shift+O", or null to turn it off. Skipped.'); continue; }
      const k = normalize(v);
      const why = problem(k);
      if (why) { notes.push('"' + id + '": "' + v.slice(0, 30) + '" was skipped: ' + why + '.'); continue; }
      out[id] = k;
    }
    // two actions on one key: the one the file set wins over a built-in (if both came from the file, the earlier one in the list
    // wins); the other goes without a shortcut, with a note
    const set = (id) => Object.prototype.hasOwnProperty.call(data, id) && out[id] !== base[id];
    const seen = new Map();
    for (const d of defaults) {
      const k = out[d.id]; if (!k) continue;
      if (!seen.has(k)) { seen.set(k, d.id); continue; }
      const first = seen.get(k);
      const loser = set(d.id) && !set(first) ? first : d.id;
      const winner = loser === d.id ? first : d.id;
      out[loser] = ''; seen.set(k, winner);
      notes.push('"' + k + '" was given to both "' + first + '" and "' + d.id + '", so "' + winner + '" keeps it and "' + loser + '" has no shortcut.');
    }
    return { bindings: out, notes };
  }
  // key text -> action id, for the key handler
  function lookup(bindings) { const m = new Map(); for (const [id, k] of Object.entries(bindings || {})) if (k) m.set(k, id); return m; }
  const labelOf = (id) => (BY_ID.get(id) || {}).label || id;

  const api = { DEFAULTS, normalize, fromEvent, problem, parse, lookup, labelOf, shown };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TMKeys = api;
})(typeof window !== 'undefined' ? window : globalThis);
