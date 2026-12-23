// The demo screens' own checks in a real browser, in this copy of the app or in two copies side by side (Dec 24, 2026). Every demo state
// checks itself (src/demo/*.js) and writes what is wrong to the console; this opens many at once and lists only those that complain.
// usage: node tools/demo-check.cjs <pattern | all> [--other=<another copy>] [--lanes=5] [--theme=dark|light|both] [--rounds=1]
const path = require('path'); const fs = require('fs'); const { pathToFileURL } = require('url');
const opt = (name, or) => (process.argv.find((a) => a.startsWith('--' + name + '=')) || '').split('=').slice(1).join('=') || or; const pat = process.argv.slice(2).find((a) => !a.startsWith('--')) || 'all'; const LANES = Number(opt('lanes', 5)); const ROUNDS = Number(opt('rounds', 1)); const themes = opt('theme', 'dark');
const R = [path.join(__dirname, '..'), ...(opt('other') ? [path.resolve(opt('other'))] : [])]; const { chromium } = require(path.join(R[0], 'node_modules', 'playwright-core'));
const statesOf = (root) => { const src = fs.readFileSync(path.join(root, 'tools', 'shoot.cjs'), 'utf8'); return new Function('require', '__dirname', src.slice(0, src.indexOf('const THEMES')) + '\nreturn STATES;')((m) => (m === 'electron' ? { app: {}, BrowserWindow() {}, nativeTheme: {}, ipcMain: { on() {}, handle() {} } } : require(m)), path.join(root, 'tools')); };
(async () => {
  const b = await chromium.launch({ channel: 'chromium', headless: true, args: ['--force-device-scale-factor=1'] }); const jobs = []; const res = {}; const t0 = Date.now(); let n = 0;
  for (let i = 0; i < ROUNDS; i += 1) for (const root of R) for (const [s, w, h] of statesOf(root)) if (pat === 'all' || new RegExp(pat).test(s)) for (const th of themes === 'both' ? ['dark', 'light'] : [themes]) jobs.push([root, s, w, h, th]);
  const total = jobs.length;
  const one = async ([root, s, w, h, th]) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, colorScheme: th, timezoneId: 'Asia/Karachi', locale: 'en-US', ...(s.startsWith('phone') ? { hasTouch: true } : {}) }); const p = await ctx.newPage(); const errors = [];
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 260)); }); p.on('pageerror', (e) => errors.push('page error ' + String(e).slice(0, 260)));
    try { await p.goto(`${pathToFileURL(path.join(root, 'src', 'app.html')).href}?demo=${s}&theme=${th}`); await p.waitForFunction(() => window.__demoReady, null, { timeout: 30000 }).catch(() => errors.push('never became ready')); await p.waitForTimeout(400); } catch (e) { errors.push('tool: ' + String(e).slice(0, 160)); }
    await ctx.close().catch(() => {}); const k = `${s}@${w}x${h}`; const v = path.basename(root); res[k] = res[k] || {}; res[k][v] = res[k][v] || []; res[k][v].push(errors); n += 1; if (n % 100 === 0) console.log(`${n} of ${total}, ${Math.round((Date.now() - t0) / 1000)} s`);
  };
  await Promise.all(Array.from({ length: LANES }, async () => { while (jobs.length) await one(jobs.shift()); }));
  await Promise.race([b.close(), new Promise((r) => { setTimeout(r, 2000); })]); // its graphics process takes a minute to end (Dec 24, 2026): it does that by itself, the result need not wait
  const names = R.map((r) => path.basename(r)); console.log(`${total} loads in ${Math.round((Date.now() - t0) / 1000)} s`); let clean = 0;
  for (const [k, v] of Object.entries(res)) { const bad = names.map((x) => (v[x] || []).filter((e) => e.length).length); if (!bad.some(Boolean)) { clean += 1; continue; } console.log(k, names.map((x, i) => `${x}: ${bad[i]} of ${(v[x] || []).length} complain`).join(' | '), '|', names.map((x) => (v[x] || []).flat()[0] || '').filter(Boolean).map((x) => x.replace(/\s+/g, ' ').slice(0, 170)).join(' <> ')); }
  console.log(`screens with no complaint in any version: ${clean} of ${Object.keys(res).length}`); process.exit(clean === Object.keys(res).length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
