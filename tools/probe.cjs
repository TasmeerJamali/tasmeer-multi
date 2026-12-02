// Load one demo state in a hidden window and print what some expressions evaluate to.
// usage: npx electron tools/probe.cjs <state> <theme> "<js expression>" ["<js expression>" ...]
//        PROBE_CHECK=<name> npx electron tools/probe.cjs <state> <theme>   (a named check from tools/probe-checks.cjs)
const { app, BrowserWindow, session } = require('electron');
const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const args = process.argv.slice(2).filter((a) => !a.endsWith('.cjs'));
  const [state, theme, ...exprs] = args;
  await session.defaultSession.clearStorageData({ storages: ['localstorage'] }); // start clean (drafts are kept in localStorage)
  // offscreen, so the page's clock runs (a plain hidden window never runs animation frames)
  const [pw, ph] = (process.env.PROBE_SIZE || (/^phone-/.test(state) ? '390x844' : '')).split('x').map(Number); // a phone state: a phone's size (PROBE_SIZE=360x780 to change)
  const win = new BrowserWindow({ show: false, width: pw || Number(process.env.PROBE_WIDTH) || 1280, height: ph || 860, // PROBE_WIDTH=720 for the narrow window
    webPreferences: { offscreen: true, contextIsolation: true, sandbox: true, backgroundThrottling: false } });
  win.webContents.setFrameRate(30);
  win.webContents.on('console-message', (e, level, message) => console.log('CONSOLE ' + (e.message ?? message)));
  await win.loadFile(path.join(__dirname, '..', 'src', 'app.html'), { query: { demo: state, theme } });
  for (let i = 0; i < 100; i += 1) { if (await win.webContents.executeJavaScript('!!window.__demoReady').catch(() => false)) break; await sleep(100); }
  await sleep(800);
  if (process.env.PROBE_CHECK) { // a named window check (tools/probe-checks.cjs): PASS or FAIL per line, exit 1 on any FAIL
    const rows = await require('./probe-checks.cjs')[process.env.PROBE_CHECK](win); let bad = 0;
    for (const [label, pass, detail] of rows) { if (!pass) bad += 1; console.log((pass ? 'PASS ' : 'FAIL ') + label + (detail && !pass ? '  [' + detail + ']' : '')); }
    console.log(`CHECK ${process.env.PROBE_CHECK}: ${rows.length - bad} of ${rows.length} pass`);
    app.exit(bad ? 1 : 0); return;
  }
  for (const x of exprs) {
    // an expression may return a promise: it is awaited
    const v = await win.webContents.executeJavaScript(`(async () => { try { return JSON.stringify(await (${x})); } catch (e) { return 'THREW ' + e.message; } })()`).catch((e) => 'FAILED ' + e.message);
    console.log('PROBE ' + x + '\n  = ' + v);
  }
  app.exit(0);
});
