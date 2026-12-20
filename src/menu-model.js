// A hub menu (host.menu(items): a desktop-style template) -> plain items with ids ("3", "5.1") that can cross to a window
// or a phone, and the actions kept here by id (Dec 20, 2026). Shared by the desktop's own menu (src/main.js, drawn by
// src/ui/menu.js) and the phone server (server/host.js, drawn as a sheet by src/net/ui.js).
//
// What an item may carry besides label, type, checked, enabled and submenu: icon (a name from src/ui/icons.js), danger
// (it destroys something: drawn in the error colour), accel (its shortcut, shown at the right), note (a second, quieter
// line), copy (picking it writes this text to the clipboard), head (a heading, not an item) with marks (engine names).

function serialize(items, actions = new Map(), prefix = '') {
  const out = (items || []).map((it, i) => {
    const id = prefix + i;
    if (it.type === 'separator') return { type: 'separator' };
    const o = { id, label: String(it.label || '') };
    if (it.type === 'radio' || it.type === 'checkbox') { o.type = it.type; o.checked = !!it.checked; }
    if (it.enabled === false) o.enabled = false;
    for (const k of ['icon', 'accel', 'note']) if (it[k]) o[k] = String(it[k]);
    if (it.danger) o.danger = true;
    if (it.head) { // a heading ("3 chats", an account): drawn as one, with the chats' engine marks
      o.head = true;
      if (Array.isArray(it.marks)) o.marks = it.marks.map(String).filter((m) => /^[a-z]{1,20}$/.test(m));
    }
    if (it.copy !== undefined) { o.copy = String(it.copy); if (it.enabled !== false) actions.set(id, { copy: o.copy }); }
    if (it.submenu) o.sub = serialize(it.submenu, actions, id + '.').items;
    else if (typeof it.click === 'function' && it.enabled !== false) actions.set(id, { click: it.click });
    return o;
  });
  return { items: out, actions };
}

// The person picked `id`: run its click (null), or hand back a copy for the host to put on the clipboard ({ copy }).
// Anything else (a greyed-out item, a submenu, a separator, nothing, an id that is not there) does nothing.
function run(actions, id) {
  if (typeof id !== 'string' || !actions || !actions.has(id)) return null;
  const a = actions.get(id);
  if (a.copy !== undefined) return { copy: a.copy };
  try { a.click(); } catch (e) { console.error('menu item failed: ' + (e && e.message)); }
  return null;
}

module.exports = { serialize, run };
