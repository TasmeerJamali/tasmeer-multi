// The phone states in Safari's engine (Dec 3, 2026): Playwright's WebKit loads app.html?demo=<phone state>
// from a small local server at an iPhone's size (390 x 844, touch, the iPhone's user agent), in dark and light,
// runs the fit check (with the 44 px tap check) and the phone self-test.
// Once on a PC: npx playwright-core install webkit
// usage: node tools/shoot-webkit.cjs [state ...]      results: tools/shots/webkit/<state>-<theme>.png, tools/shots/fit-webkit.json
const http = require('http');
const fs = require('fs');
const path = require('path');
const { webkit } = require('playwright-core');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const OUT = path.join(__dirname, 'shots', 'webkit');
const STATES = ['phone-list', 'phone-chat', 'phone-working', 'phone-new', 'phone-ask', 'phone-menu', 'phone-accounts', 'phone-signin', 'phone-folders', 'phone-settings', 'phone-pair', 'phone-offline', 'phone-inactive', 'phone-sidechat', 'phone-test'];
const THEMES = ['dark', 'light'];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function serve() { // the src folder, read-only, on a free local port
  const srv = http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '');
    const file = path.resolve(SRC, rel || 'app.html');
    if (!file.startsWith(SRC + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv)));
}

(async () => {
  const only = process.argv.slice(2).filter((a) => !a.startsWith('-'));
  fs.mkdirSync(OUT, { recursive: true });
  const fitSrc = fs.readFileSync(path.join(__dirname, 'fitcheck.js'), 'utf8');
  const srv = await serve(); const port = srv.address().port;
  const browser = await webkit.launch();
  const results = [];
  for (const state of STATES.filter((s) => !only.length || only.includes(s))) {
    for (const theme of THEMES) {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, userAgent: IPHONE, colorScheme: theme });
      const page = await ctx.newPage();
      const errors = [];
      // Safari ignores interactive-widget (Chrome's keyboard setting; the iPhone's keyboard goes through visualViewport): expected
      page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !/"interactive-widget" not recognized/.test(m.text())) errors.push(m.text()); if (m.text().startsWith('PHONE ')) console.log('  ' + m.text()); });
      page.on('pageerror', (e) => errors.push(String(e && e.message || e)));
      await page.goto(`http://127.0.0.1:${port}/app.html?demo=${state}&theme=${theme}`);
      let ready = false;
      for (let i = 0; i < 150; i += 1) { if (await page.evaluate('window.__demoReady === true').catch(() => false)) { ready = true; break; } await sleep(100); }
      await sleep(state === 'phone-test' ? 200 : 1100);
      let phoneResult = null;
      if (state === 'phone-test') { for (let i = 0; i < 100 && !phoneResult; i += 1) { phoneResult = await page.evaluate('window.__phoneResult || null'); if (!phoneResult) await sleep(100); } }
      const fit = JSON.parse(await page.evaluate(`${fitSrc}\n;JSON.stringify(window.fitCheck(document.body))`));
      await page.screenshot({ path: path.join(OUT, `${state}-${theme}.png`) });
      results.push({ state, theme, ready, issues: fit.issues, trimmed: fit.trimmed, errors, ...(phoneResult ? { phoneResult } : {}) });
      const bad = phoneResult ? Object.entries(phoneResult).filter(([, v]) => v !== true).map(([k]) => k) : [];
      console.log(`SHOT webkit ${state}-${theme} ready=${ready} issues=${fit.issues.length} trimmed=${fit.trimmed.length} errors=${errors.length}${phoneResult ? ' phone-test false: ' + (bad.join(',') || 'none') : ''}`);
      for (const i of fit.issues) console.log('  ISSUE ' + JSON.stringify(i));
      for (const er of errors) console.log('  ERROR ' + er);
      await ctx.close();
    }
  }
  await browser.close(); srv.close();
  fs.writeFileSync(path.join(__dirname, 'shots', 'fit-webkit.json'), JSON.stringify(results, null, 2));
  const bad = results.filter((r) => r.issues.length || r.errors.length || !r.ready || (r.phoneResult && Object.values(r.phoneResult).some((v) => v !== true)));
  console.log(`DONE ${results.length} webkit shots, ${bad.length} with problems`);
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
