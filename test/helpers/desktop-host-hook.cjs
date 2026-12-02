// Loaded into the desktop app's main process by the desktop smoke test (NODE_OPTIONS=--require, Dec 3, 2026), so
// nothing the app shows outside its hidden window reaches the screen, and what it would show is written out:
// - a menu it pops up: one MENU line (each item's label, type, checked, enabled, submenu), then answered with the
//   next label path in TM_TEST_MENU_ANSWERS ('Move to folder>Work'; '-' answers with no click), as a person would;
// - a notification: a NOTIFY line; the clipboard: a CLIPBOARD line; showing a file in Explorer: a REVEAL line.
// It is loaded before Electron has made its main-process modules (Menu, Notification), so it patches them as soon
// as they exist, long before the app's window can ask for a menu, and says "HOOK ready" (the test checks it).
// Child processes inherit NODE_OPTIONS (the fake Claude is plain Node): it does nothing outside Electron's main.
if (process.versions.electron && process.type === 'browser') {
  const line = (tag, v) => console.log(tag + ' ' + JSON.stringify(v));
  const answers = (process.env.TM_TEST_MENU_ANSWERS || '').split('||').filter((x) => x !== '');
  const shape = (menu) => menu.items.map((it) => ({
    label: it.label || undefined, type: it.type, enabled: it.enabled,
    ...(it.type === 'radio' || it.type === 'checkbox' ? { checked: it.checked } : {}),
    ...(it.submenu ? { sub: shape(it.submenu) } : {}),
  }));
  const patch = () => {
    const { Menu, Notification, shell, clipboard } = require('electron');
    if (!Menu || !Notification || !shell || !clipboard) { setTimeout(patch, 5); return; }
    Menu.prototype.popup = function popup() {
      line('MENU', shape(this));
      const want = answers.shift() || '-';
      if (want === '-') return;
      let menu = this; let item = null;
      for (const part of want.split('>')) { item = menu ? menu.items.find((x) => x.label === part) : null; menu = item && item.submenu; }
      if (item) setTimeout(() => item.click(), 50); else line('MENU-MISS', want); // later, as a real click comes after the popup
    };
    Notification.prototype.show = function show() { line('NOTIFY', { title: this.title, body: this.body }); };
    shell.showItemInFolder = (p) => line('REVEAL', p);
    clipboard.writeText = (t) => line('CLIPBOARD', t);
    console.log('HOOK ready');
  };
  setImmediate(patch);
}
