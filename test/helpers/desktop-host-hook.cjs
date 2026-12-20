// Loaded into the desktop app's main process by the desktop smoke test (NODE_OPTIONS=--require, Dec 3, 2026), so
// nothing the app shows outside its hidden window reaches the screen, and what it would show is written out:
// - a menu (since Dec 20, 2026 the app draws its own, src/ui/menu.js, sent to the window as plain items): one MENU line
//   (each item's label, type, checked, enabled, submenu), then answered with the next label path in TM_TEST_MENU_ANSWERS
//   ('Move to folder>Work'; '-' closes it with Esc) by clicking those items in the window, as a person would, so the
//   real menu, its pick and the action behind it all run;
// - a notification: a NOTIFY line; the clipboard: a CLIPBOARD line; showing a file in Explorer: a REVEAL line.
// It is loaded before Electron has made its main-process modules, so it patches them as soon as they exist, long before
// the app's window can ask for a menu, and says "HOOK ready" (the test checks it).
// Child processes inherit NODE_OPTIONS (the fake Claude is plain Node): it does nothing outside Electron's main.
if (process.versions.electron && process.type === 'browser') {
  const line = (tag, v) => console.log(tag + ' ' + JSON.stringify(v));
  const answers = (process.env.TM_TEST_MENU_ANSWERS || '').split('||').filter((x) => x !== '');
  // the items as the window gets them (src/menu-model.js), in the shape the tests read (as Electron's menus had it)
  const shape = (items) => (items || []).map((it) => ({
    label: it.label || undefined, type: it.type === 'separator' ? 'separator' : it.type || (it.sub ? 'submenu' : 'normal'), enabled: it.type === 'separator' || it.enabled !== false,
    ...(it.type === 'radio' || it.type === 'checkbox' ? { checked: !!it.checked } : {}),
    ...(it.sub ? { sub: shape(it.sub) } : {}),
  }));
  // in the window: click each item of the path (a submenu opens on its item's click), or press Esc for none
  const clickPath = (parts) => `(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const parts = ${JSON.stringify(parts)};
    for (let i = 0; i < 40 && !document.querySelector('.cm'); i += 1) await wait(25);
    if (!document.querySelector('.cm')) return 'no menu in the window';
    if (!parts.length) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); return 'closed'; }
    for (let i = 0; i < parts.length; i += 1) {
      const panel = [...document.querySelectorAll('.cm')][i]; if (!panel) return 'no panel ' + i;
      const it = [...panel.querySelectorAll('.cm-it')].find((n) => n.querySelector('.cm-lb') && n.querySelector('.cm-lb').textContent === parts[i]);
      if (!it) return 'no item ' + parts[i];
      it.click(); await wait(i < parts.length - 1 ? 150 : 10);
    }
    return 'picked';
  })()`;
  const patch = () => {
    const { app, Notification, shell, clipboard } = require('electron');
    if (!app || !Notification || !shell || !clipboard) { setTimeout(patch, 5); return; }
    app.on('web-contents-created', (_e, wc) => {
      const send = wc.send.bind(wc);
      wc.send = (ch, ...args) => {
        const r = send(ch, ...args);
        if (ch === 'menu' && args[0]) {
          const d = args[0]; line('MENU', shape(d.items));
          const want = answers.shift() || '-'; const parts = want === '-' ? [] : want.split('>');
          let list = d.items; let found = true; // the path must be among the items offered
          for (const p of parts) { const it = (list || []).find((x) => x.label === p); if (!it) { found = false; break; } list = it.sub; }
          const go = (path) => setTimeout(() => wc.executeJavaScript(clickPath(path)).then((v) => { if (v !== 'picked' && v !== 'closed') line('MENU-MISS', want + ': ' + v); }, (e) => line('MENU-MISS', want + ': ' + e.message)), 50);
          if (found) go(parts); else { line('MENU-MISS', want); go([]); }
        }
        return r;
      };
    });
    Notification.prototype.show = function show() { line('NOTIFY', { title: this.title, body: this.body }); };
    shell.showItemInFolder = (p) => line('REVEAL', p);
    clipboard.writeText = (t) => line('CLIPBOARD', t);
    console.log('HOOK ready');
  };
  setImmediate(patch);
}
