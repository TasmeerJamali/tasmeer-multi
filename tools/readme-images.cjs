// The README's pictures (docs/*.png), taken from the demo: made-up data only, never a real chat or account. Each one opens
// its demo state in a headless Chromium at twice the size, so it is sharp on any screen, and is cut around the parts of the
// window it shows (by their names, not by pixel positions, so a new layout does not cut them wrong). A state whose own check
// fails is not photographed. The demo's stress texts become plain words (PLAIN), and the files are saved with a palette, about half
// the size. (Rewritten Dec 22, 2026: before, they were cut from the gallery's shots at fixed positions.)
// usage: node tools/readme-images.cjs [name ...]      e.g. node tools/readme-images.cjs limits picker     (none: all of them)
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { pathToFileURL } = require('url');

const DOCS = path.join(__dirname, '..', 'docs');
const APP = pathToFileURL(path.join(__dirname, '..', 'src', 'app.html')).href;
const PHONE = { w: 390, h: 844, phone: true };
// The demo is full of hard content on purpose (a link that never ends, a 120-letter word): right for the gallery, odd on a public
// page. These pictures get plain words in the same places, put into the demo's own file on its way to the page (the file itself is
// not changed). A text that is no longer in the demo stops the tool, so a changed demo is noticed.
const PLAIN = [
  ['\\u{1F389} emoji first, then a link that never ends: https://claude.ai/code/artifact/0123456789abcdef0123456789abcdef?with=a&very=long&query=string&that=keeps&going=on&and=on', 'looks good. now write the release note, the page is https://example.com/releases/4.2'],
  ['Done. Long links break inside your bubble instead of pushing it wider.', 'Done: docs/release-4.2.md says what changed in plain words, with a link to each fix.'],
  ['The longest word a model will ever write: Pneumonoultramicroscopicsilicovolcanoconiosis_and_then_some_more_characters_with_no_break_at_all', 'Nothing was removed: every button, menu and shortcut is still there.'],
  ['a.very.long.address.for.testing@holdings-international.example.com', 'home@example.com'],
  ['team.second.account.with.a.long.name@example-company.com', 'team@example.com'],
  ["'a'.repeat(120)", "'What is left before the release?'"],
  ["https://example.com/a/very/long/address/that/has/no/spaces/at/all/and/keeps/going/and/going/for/a/long/time/so/the/line/must/wrap/' + 'x'.repeat(60)", "https://example.com/api/sessions'"],
  ['flight to Lahore is now 7:05 PM (PK-308)', 'flight is now at 7:05 PM'],
  ['Move the dentist reminder to 4:15 PM', 'Move the dentist reminder to 2:15 PM'],
  [' Supercalifragilisticexpialidociousgateinformationchangednoticeupdate.', ''],
  ['BrowserReconnectWindowAutoFillFixForTheBridgeVMCloudflareTapOnlyRunAndThenSomeMore', 'Reconnect the browser by itself'],
  ['A very long title that has to stay on one line however wide the sidebar is made, with a PR #1270 at the end', 'Profile the search query, indexes and plan'],
  ['/A very long title/', '/Profile the search query/'], // the same title, in that state's own check
  ['\\u{1F525} Notification "fetching message" fix, PR #1270', 'Notification "fetching message" fix'],
];
const plain = (src) => { let t = src; for (const [hard, easy] of PLAIN) { if (!t.includes(hard)) throw new Error('the demo has changed, this text is gone: ' + hard.slice(0, 70)); t = t.split(hard).join(easy); } return t; };
// name -> { state, theme (dark), w x h (1280 x 860), around: selectors whose visible parts the picture holds (none: the whole
// window), within: only whole things inside this one, pad: [left, top, right, bottom] around them, blur: no keyboard-focus ring in the
// picture, top: scroll these to their start first, hide: leave these out }
const PICS = {
  // the window
  'screenshot': { state: 'chat-working' },
  'light': { state: 'chat-working', theme: 'light' },
  'details': { state: 'main-details', around: ['#main'] },
  // the message box
  'limits': { state: 'limits-week', around: ['#composer', '#usage-line'], pad: [18, 18, 18, 12] },
  'picker': { state: 'comp-picker', blur: true, around: ['#who-pop', '#composer', '#usage-line'], pad: [18, 18, 18, 12] },
  'slash': { state: 'slash2-mid', hide: ['#log'], around: ['#slash', '#composer', '#usage-line'], pad: [18, 18, 18, 12] },
  'stash-list': { state: 'stash-list', hide: ['#log'], around: ['#stashed', '#composer', '#usage-line'], pad: [18, 18, 18, 12] },
  'context-warn': { state: 'context-warn', around: ['#top'] },
  // the list
  'list-cards': { state: 'side-cards', around: ['#side'], pad: [0, 0, 1, 0] },
  'list-names-off': { state: 'list2-names-off', around: ['#side'], pad: [0, 0, 1, 0] },
  'list-filter': { state: 'side-filter', around: ['#side'], pad: [0, 0, 1, 0] },
  'menu': { state: 'cm-chat', around: ['.cm', '#chats .chat.cm-on'], pad: [20, 60, 24, 24] },
  'many': { state: 'cm-many', around: ['.cm', '#chats .chat.picked', '#selbar'], pad: [20, 38, 24, 12] },
  'undo-toast': { state: 'undo', around: ['#undo-toast', '.tm-toast', '#composer', '#usage-line'], pad: [18, 18, 18, 12] },
  'search': { state: 'search-results', around: ['#side'], pad: [0, 0, 1, 0] },
  // accounts and limits
  'usage': { state: 'accounts', h: 1120, top: ['#accounts'], around: ['#acct-panel', '#side-foot'], pad: [8, 16, 16, 0] },
  'resets': { state: 'resets', around: ['#resetdlg .dialog'], pad: [20, 20, 20, 20] },
  'auto-switch': { state: 'autoswitch', blur: true, around: ['#who-pop', '#composer', '#usage-line'], pad: [18, 18, 18, 12] },
  'auto-switch-note': { state: 'moved', around: ['#log .moved'], pad: [24, 40, 24, 82] },
  'pick-who-answers': { state: 'new', around: ['#welcome h1', '#seats'], pad: [28, 28, 28, 18] },
  // chats at work
  'mixed-chat': { state: 'mixed', h: 980, around: ['#main'] },
  'helpers': { state: 'helpers', around: ['#log > *'], within: '#log', pad: [24, 14, 24, 24] },
  'agents': { state: 'agents', around: ['#log .agents'], pad: [24, 90, 24, 24] },
  'questions': { state: 'ask', around: ['.ask-card'], pad: [24, 12, 24, 24] },
  'chats-talk': { state: 'relay', around: ['#log > *'], within: '#log', pad: [24, 14, 24, 24] },
  'side-chat': { state: 'sidechat' },
  'side-chat-files': { state: 'side-attach', around: ['#sc-attach', '#sc-box', '#sc-mode'], pad: [14, 16, 14, 14] },
  'rewind': { state: 'sync-rewind-dialog', around: ['#cpdlg .dialog'], pad: [20, 20, 20, 20] },
  'changes': { state: 'chg-comment' },
  'projects': { state: 'proj-tasks' }, 'project-task': { state: 'proj-task' }, 'project-phone': { ...PHONE, state: 'phone-proj-task' },
  'cloud-move': { state: 'place-shot', blur: true, around: ['#place-pop', '#composer', '#usage-line'], pad: [18, 18, 18, 12] }, 'cloud-chat': { state: 'place-cloud' }, // Dec 29, 2026
  'talk': { state: 'talk', around: ['#composer'], pad: [18, 18, 14, 18] }, // Dec 30, 2026
  'jam': { state: 'jam-page', w: 1600, h: 900 }, 'jam-new': { state: 'jam-new', w: 1600, h: 900, around: ['#jamdlg .dialog'], pad: [22, 22, 22, 22] }, // Dec 31, 2026
  'terminal': { state: 'term-run' },
  'palette': { state: 'pal-results', around: ['#palette .pal-box'], pad: [24, 24, 24, 24] },
  'dot': { state: 'dot-waiting' },
  // browsers
  'browsers': { state: 'browser-chat' },
  'browser-ask': { state: 'browser-ask', around: ['.ask-card'], pad: [24, 44, 24, 24] },
  'browser-setup': { state: 'browser-setup', around: ['#bsetup .dialog'], pad: [20, 20, 20, 20] },
  // the phone
  'phone-list': { state: 'phone-list', ...PHONE },
  'phone-chat': { state: 'phone-chat', ...PHONE },
  'phone-side-chat': { state: 'phone-sidechat', ...PHONE },
};

// in the page: the box around everything these selectors show, cut to the window (and to `within`)
const boxOf = ({ around, within, pad }) => {
  const lim = within ? document.querySelector(within).getBoundingClientRect() : { left: 0, top: 0, right: innerWidth, bottom: innerHeight }; let b = null;
  for (const s of around) for (const n of document.querySelectorAll(s)) {
    if (!n.getClientRects().length || getComputedStyle(n).visibility === 'hidden') continue; const r = n.getBoundingClientRect(); if (within && r.top < lim.top - 1) continue; // cut by the top: leave it out
    const c = { l: Math.max(r.left, lim.left), t: Math.max(r.top, lim.top), r: Math.min(r.right, lim.right), b: Math.min(r.bottom, lim.bottom) }; if (c.r - c.l < 1 || c.b - c.t < 1) continue;
    b = b ? { l: Math.min(b.l, c.l), t: Math.min(b.t, c.t), r: Math.max(b.r, c.r), b: Math.max(b.b, c.b) } : c;
  }
  if (!b) return null;
  const x = Math.max(0, Math.floor(b.l - pad[0])); const y = Math.max(0, Math.floor(b.t - pad[1]));
  return { x, y, width: Math.min(innerWidth, Math.ceil(b.r + pad[2])) - x, height: Math.min(innerHeight, Math.ceil(b.b + pad[3])) - y };
};

// A screen has few colours, so each picture is saved with a palette of 256: its commonest, then the ones that would be most off.
// PNG by hand (zlib is in Node), so nothing to install. off: the most any colour channel of any pixel moved, of 255.
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const chunk = (type, data) => { const b = Buffer.concat([Buffer.from(type, 'latin1'), data]); let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); const o = Buffer.alloc(b.length + 8); o.writeUInt32BE(data.length, 0); b.copy(o, 4); o.writeUInt32BE((c ^ 0xffffffff) >>> 0, b.length + 4); return o; };
const pack = (png) => {
  const w = png.readUInt32BE(16); const h = png.readUInt32BE(20); const bpp = { 2: 3, 6: 4 }[png[25]]; if (png[24] !== 8 || !bpp || png[28]) return { buf: png, off: 0 };
  const parts = []; for (let i = 8; i < png.length;) { const n = png.readUInt32BE(i); if (png.toString('latin1', i + 4, i + 8) === 'IDAT') parts.push(png.subarray(i + 8, i + 8 + n)); i += n + 12; }
  const z = zlib.inflateSync(Buffer.concat(parts)); const row = w * bpp; const px = Buffer.alloc(row * h);
  for (let y = 0; y < h; y += 1) { // undo each row's filter
    const t = z[y * (row + 1)]; const s = y * (row + 1) + 1; const o = y * row;
    for (let x = 0; x < row; x += 1) { const a = x >= bpp ? px[o + x - bpp] : 0; const b = y ? px[o + x - row] : 0; const c = x >= bpp && y ? px[o + x - row - bpp] : 0; const p = a + b - c; const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c);
      px[o + x] = z[s + x] + (t === 0 ? 0 : t === 1 ? a : t === 2 ? b : t === 3 ? (a + b) >> 1 : pa <= pb && pa <= pc ? a : pb <= pc ? b : c); }
  }
  const count = new Map(); for (let i = 0; i < px.length; i += bpp) { const k = (px[i] << 16) | (px[i + 1] << 8) | px[i + 2]; count.set(k, (count.get(k) || 0) + 1); }
  const all = [...count].sort((a, b) => b[1] - a[1]); const far = (a, b) => ((a >> 16) - (b >> 16)) ** 2 + (((a >> 8) & 255) - ((b >> 8) & 255)) ** 2 + ((a & 255) - (b & 255)) ** 2;
  const pal = all.slice(0, 128).map((e) => e[0]); const best = all.map(([k]) => { let d = Infinity; let j = 0; pal.forEach((q, i) => { const e = far(k, q); if (e < d) { d = e; j = i; } }); return { d, j }; });
  while (pal.length < 256 && pal.length < all.length) { // the colour that is most off (a little more so when many pixels have it) joins the palette
    let m = 0; let top = -1; for (let i = 0; i < all.length; i += 1) { const v = best[i].d * Math.log2(all[i][1] + 1); if (v > top) { top = v; m = i; } } if (top <= 0) break;
    const q = all[m][0]; const j = pal.push(q) - 1; for (let i = 0; i < all.length; i += 1) { const e = far(all[i][0], q); if (e < best[i].d) best[i] = { d: e, j }; }
  }
  const at = new Map(all.map(([k], i) => [k, best[i].j])); let off = 0; for (const [k, j] of at) { const q = pal[j]; off = Math.max(off, Math.abs((k >> 16) - (q >> 16)), Math.abs(((k >> 8) & 255) - ((q >> 8) & 255)), Math.abs((k & 255) - (q & 255))); }
  const idx = Buffer.alloc((w + 1) * h); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const i = (y * w + x) * bpp; idx[y * (w + 1) + 1 + x] = at.get((px[i] << 16) | (px[i + 1] << 8) | px[i + 2]); }
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 3;
  const buf = Buffer.concat([png.subarray(0, 8), chunk('IHDR', head), chunk('PLTE', Buffer.from(pal.flatMap((k) => [k >> 16, (k >> 8) & 255, k & 255]))), chunk('IDAT', zlib.deflateSync(idx, { level: 9, memLevel: 9 })), chunk('IEND', Buffer.alloc(0))]);
  return buf.length < png.length ? { buf, off } : { buf: png, off: 0 };
};

(async () => {
  const want = process.argv.slice(2).map((a) => a.replace(/\.png$/, '')); const unknown = want.filter((n) => !PICS[n]); if (unknown.length) { console.error('no such picture: ' + unknown.join(', ')); process.exit(2); }
  const names = want.length ? want : Object.keys(PICS); let bad = 0; let bytes = 0; fs.mkdirSync(DOCS, { recursive: true });
  const demo = plain(fs.readFileSync(path.join(__dirname, '..', 'src', 'demo', 'mock.js'), 'utf8'));
  const { chromium } = require('playwright-core'); const browser = await chromium.launch({ channel: 'chromium', headless: true });
  const take = async (name) => {
    const p = { theme: 'dark', w: 1280, h: 860, pad: [0, 0, 0, 0], ...PICS[name] };
    const ctx = await browser.newContext({ viewport: { width: p.w, height: p.h }, deviceScaleFactor: 2, colorScheme: p.theme, ...(p.phone ? { hasTouch: true } : {}) });
    let swapped = false; await ctx.route('**/demo/mock.js', (r) => { swapped = true; return r.fulfill({ contentType: 'text/javascript; charset=utf-8', body: demo }); });
    const page = await ctx.newPage(); const said = []; page.on('console', (m) => { if (/CHECK FAILED|demo step/.test(m.text())) said.push(m.text().slice(0, 240)); }); page.on('pageerror', (e) => said.push(String(e).slice(0, 240)));
    // (functions, not text: the page's policy forbids eval)
    await page.goto(`${APP}?demo=${p.state}&theme=${p.theme}`); await page.waitForFunction(() => window.__demoReady === true, null, { timeout: 30000 }).catch(() => said.push('the demo never became ready'));
    if (!swapped) said.push('the plain words did not reach the page');
    await page.waitForTimeout(1300); // entrances and springs settle
    if (p.blur) await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
    if (p.top) await page.evaluate((all) => { for (const s of all) document.querySelector(s).scrollTop = 0; }, p.top);
    if (p.hide) await page.evaluate((all) => { for (const s of all) document.querySelector(s).style.visibility = 'hidden'; }, p.hide);
    if (p.blur || p.top || p.hide) await page.waitForTimeout(250);
    const clip = p.around ? await page.evaluate(boxOf, { around: p.around, within: p.within || '', pad: p.pad }) : null;
    if (p.around && !clip) said.push('nothing to show for ' + p.around.join(', '));
    if (said.length) { bad += 1; console.error(`${name}: NOT TAKEN: ${said.join(' | ')}`); } else {
      const png = await page.screenshot(clip ? { clip } : {}); const { buf, off } = pack(png); fs.writeFileSync(path.join(DOCS, name + '.png'), buf); bytes += buf.length;
      console.log(`${name}.png ${clip ? clip.width + 'x' + clip.height : p.w + 'x' + p.h} (at 2x), ${Math.round(png.length / 1024)} -> ${Math.round(buf.length / 1024)} KB, colours at most ${off} of 255 off, ${Math.round(os.freemem() / 1048576)} MB free`);
    }
    await ctx.close();
  };
  // three pages of one browser at a time; while the PC is short of memory only one page goes on, the others wait for theirs
  const left = names.slice(); let open = 0; const short = () => os.freemem() < 1500 * 1048576;
  const lane = async () => { while (left.length) { if (open && short()) { await new Promise((r) => { setTimeout(r, 400); }); continue; } open += 1; try { await take(left.shift()); } finally { open -= 1; } } };
  try { await Promise.all([lane(), lane(), lane()]); } finally { await browser.close(); }
  if (bad) { console.error(`${bad} of ${names.length} pictures were not taken`); process.exit(1); }
  console.log(`${names.length} pictures, ${(bytes / 1048576).toFixed(1)} MB`);
})().catch((e) => { console.error(e); process.exit(1); });
