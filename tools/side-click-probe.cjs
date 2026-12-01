// Real mouse input on the chat list (Dec 1, 2026): a click whose press and release fall either side of a list
// update must still open the chat. Loads the "side-idle" demo state, presses the
// mouse on a row, lets the chat change (which redraws the list), releases, and prints what was opened.
// usage: npx electron tools/side-click-probe.cjs        prints SIDECLICK {...}
const { app, BrowserWindow, session } = require('electron');
const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  await session.defaultSession.clearStorageData({ storages: ['localstorage'] });
  const win = new BrowserWindow({ show: false, width: 1280, height: 860, webPreferences: { offscreen: true, contextIsolation: true, sandbox: true, backgroundThrottling: false } });
  win.webContents.setFrameRate(30);
  win.webContents.on('console-message', (e, level, message) => { const m = e.message ?? message; if (/error|THREW/i.test(m)) console.log('CONSOLE ' + m); });
  await win.loadFile(path.join(__dirname, '..', 'src', 'app.html'), { query: { demo: 'side-idle', theme: 'dark' } }); // no step: just the list
  for (let i = 0; i < 100; i += 1) { if (await win.webContents.executeJavaScript('!!window.__demoReady').catch(() => false)) break; await sleep(100); }
  await sleep(500);
  const js = (x) => win.webContents.executeJavaScript(x);
  const out = {};
  for (const key of ['claude:g3', 'claude:g7']) {
    const pt = await js(`(() => { const n = document.querySelector('.chat[data-key="${key}"]'); n.scrollIntoView({ block: 'center' }); const r = n.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
    win.webContents.sendInputEvent({ type: 'mouseMove', x: pt.x, y: pt.y });
    win.webContents.sendInputEvent({ type: 'mouseDown', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
    await sleep(100);
    if (!process.env.NOBUMP) await js(`window.__sideBump('${key}', true)`); // the chat starts working while the button is down: the list is redrawn
    await sleep(150);
    win.webContents.sendInputEvent({ type: 'mouseUp', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
    await sleep(300);
    out[key] = await js(`(() => { const on = document.querySelector('.chat.on'); return on ? on.dataset.key : null; })()`);
    await js(`window.__sideBump('${key}', false)`); await sleep(100);
  }
  out.ok = out['claude:g3'] === 'claude:g3' && out['claude:g7'] === 'claude:g7';
  console.log('SIDECLICK ' + JSON.stringify(out));
  app.exit(out.ok ? 0 : 1);
});
