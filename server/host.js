// The server's host (Dec 3, 2026): what the app's brain (src/hub) asks of the person, answered on the device in
// charge. Menus become sheets and questions in-app dialogs (src/net/ui.js draws both), an export downloads, a
// notification is a toast. There is no Explorer, no clipboard and no theme of the machine's own on a server.
const fs = require('fs');
const os = require('os');
const path = require('path');

const menuModel = require('../src/menu-model');

// a desktop menu template -> plain items with ids ("3", "5.1") for the sheet; the clicks stay here, in `clicks` (id ->
// function). Since Dec 20, 2026 src/menu-model.js does the work for the desktop's own menu and this sheet alike.
function serialize(items, clicks = new Map()) {
  const { items: out, actions } = menuModel.serialize(items);
  for (const [id, a] of actions) if (a.click) clicks.set(id, a.click);
  return out;
}

// a folder the phone picked: a real folder inside the home folder (the folders screen lists only those)
function okFolder(p, home = os.homedir()) {
  if (typeof p !== 'string' || !path.isAbsolute(p)) return false;
  try {
    const real = fs.realpathSync(p); const base = fs.realpathSync(home);
    return fs.statSync(real).isDirectory() && (real === base || real.startsWith(base + path.sep));
  } catch { return false; }
}

function createServerHost(rpc, { restart, signIn, validFolder = okFolder, push } = {}) {
  return {
    ...(push ? { push } : {}), // push(message): to the phones that allowed it (Dec 18, 2026); the desktop's host has none
    emit: (ch, d) => rpc.emit(ch, d),
    menu(items) {
      const { items: plain, actions } = menuModel.serialize(items);
      rpc.ask('menu', { items: plain }, null).then((id) => { menuModel.run(actions, id == null ? null : String(id)); }); // a copy item was copied on the phone
    },
    async message({ type = 'info', message = '', detail = '', buttons = ['OK'], defaultId, cancelId } = {}) {
      const cancel = cancelId != null ? cancelId : 0;
      const v = await rpc.ask('dialog', { type, message, detail, buttons, defaultId, cancelId: cancel }, cancel);
      return { response: Number.isInteger(v) && v >= 0 && v < buttons.length ? v : cancel };
    },
    async saveText(name, text) { rpc.tell('download', { name: String(name), text: String(text) }); },
    async pickFolder(current) { const p = await rpc.ask('pick-folder', { current }, null); return validFolder(p) ? p : null; },
    openExternal() {}, openPath() {}, reveal() {}, setTheme() {},
    keepAwake() {}, // the server's PC is not the person's: nothing to hold awake (Dec 18, 2026)
    notify({ title, body, onClick }) { rpc.ask('notify', { title, body }, null, 10 * 60e3).then((v) => { if (v) onClick(); }); },
    attention(a) { rpc.tell('attention', { waiting: a.waiting || 0, done: a.done || 0 }); },
    isLooking: () => rpc.activeVisible(),
    signIn(account) {
      if (signIn) { signIn(account); return; }
      rpc.ask('dialog', { type: 'info', message: 'Signing in from the phone comes with the next update of the server.', buttons: ['OK'] }, 0);
    },
    restart: () => { if (restart) restart(); },
    clipboard: null,
    caps: { files: false, awake: false }, // awake: no PC of the person's to keep awake (Dec 18, 2026)
  };
}

module.exports = { createServerHost, serialize, okFolder };
