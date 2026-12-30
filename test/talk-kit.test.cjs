// Talk to type, getting it (Dec 30, 2026; src/dictation/kit.js): the engine and the speech model come once, in pieces, checked, and can go again.
// Everything here is served by a small server of its own on this PC; nothing is fetched from the internet.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const K = require('../src/dictation/kit');

const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-kit-')); t.after(() => fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })); return d; };
const sha256 = (b) => 'sha256-' + crypto.createHash('sha256').update(b).digest('hex'); const sha512 = (b) => 'sha512-' + crypto.createHash('sha512').update(b).digest('base64');
const noise = (n) => { const b = Buffer.alloc(n); for (let i = 0; i < n; i += 1) b[i] = (i * 31 + (i >> 8) * 7) & 255; return b; };
// files: { '/name': Buffer }. o.fault(req, n): 'drop' | 503 | null for the n-th request; o.ranges === false: a server that knows no pieces
async function server(t, files, o = {}) {
  const log = []; let open = 0; let most = 0;
  const s = http.createServer((req, res) => {
    const b = files[req.url.split('?')[0]]; log.push({ url: req.url, range: req.headers.range || '' }); open += 1; most = Math.max(most, open); res.on('close', () => { open -= 1; });
    const f = o.fault && o.fault(req, log.length); if (f === 'drop') { req.socket.destroy(); return; } if (f) { res.writeHead(f); res.end(); return; } if (!b) { res.writeHead(404); res.end(); return; }
    const r = o.ranges === false ? null : /^bytes=(\d+)-(\d+)$/.exec(req.headers.range || ''); const part = r ? b.subarray(Number(r[1]), Number(r[2]) + 1) : b;
    setTimeout(() => { res.writeHead(r ? 206 : 200, { 'content-length': part.length, ...(r ? { 'content-range': `bytes ${r[1]}-${r[2]}/${b.length}` } : {}) }); res.end(part); }, o.slow || 0);
  });
  await new Promise((r) => s.listen(0, '127.0.0.1', r)); t.after(() => { s.closeAllConnections(); s.close(); }); return { url: `http://127.0.0.1:${s.address().port}`, log, most: () => most };
}
// a .tgz as npm makes them: [name, text or { type, link }]
function tgz(entries) {
  const out = []; for (const [name, body] of entries) {
    const data = typeof body === 'string' ? Buffer.from(body) : Buffer.alloc(0); const h = Buffer.alloc(512); let n = name; if (n.length > 100) { const cut = n.lastIndexOf('/', 150); h.write(n.slice(0, cut), 345); n = n.slice(cut + 1); }
    h.write(n, 0); h.write('0000644\0', 100); h.write(data.length.toString(8).padStart(11, '0') + '\0', 124); h.write('        ', 148); h.write(typeof body === 'object' ? body.type : '0', 156); if (typeof body === 'object' && body.link) h.write(body.link, 157); h.write('ustar\x0000', 257);
    h.write([...h].reduce((a, x) => a + x, 0).toString(8).padStart(6, '0') + '\0 ', 148); out.push(h, data, Buffer.alloc((512 - (data.length % 512)) % 512));
  } return zlib.gzipSync(Buffer.concat([...out, Buffer.alloc(1024)]));
}

test('a big file comes in several pieces at once, is checked, and says how far it is', async (t) => {
  const d = tmp(t); const b = noise(900000); const s = await server(t, { '/m': b }, { slow: 15 }); const seen = []; const to = path.join(d, 'm.bin');
  await K.fetchFile(s.url + '/m', to, { size: b.length, sum: sha256(b), piece: 100000, conns: 4, onBytes: (n) => seen.push(n) });
  assert.deepEqual(fs.readFileSync(to), b); assert.ok(s.most() >= 3 && s.most() <= 4, 'pieces at once: ' + s.most()); assert.equal(seen.at(-1), b.length); assert.deepEqual([...seen].sort((x, y) => x - y), seen); assert.deepEqual(fs.readdirSync(d), ['m.bin'], 'nothing half done is left');
});
test('stopped halfway, it goes on where it was', async (t) => {
  const d = tmp(t); const b = noise(1000000); const s = await server(t, { '/m': b }, { slow: 10 }); const to = path.join(d, 'm.bin'); const ac = new AbortController(); const o = { size: b.length, sum: sha256(b), piece: 100000, conns: 2 };
  await assert.rejects(K.fetchFile(s.url + '/m', to, { ...o, signal: ac.signal, onBytes: (n) => { if (n >= 500000) ac.abort(); } }), (e) => e.stopped === true); assert.ok(!fs.existsSync(to)); const before = s.log.length;
  await K.fetchFile(s.url + '/m', to, o); assert.deepEqual(fs.readFileSync(to), b); assert.ok(s.log.length - before <= 6, 'only what was missing: ' + (s.log.length - before));
});
test('a line that drops and a busy server are tried again', async (t) => {
  const d = tmp(t); const b = noise(600000); const s = await server(t, { '/m': b }, { fault: (_q, n) => (n % 3 === 1 ? 'drop' : n % 5 === 0 ? 503 : null) });
  await K.fetchFile(s.url + '/m', path.join(d, 'm.bin'), { size: b.length, sum: sha256(b), piece: 100000, conns: 3, wait: 5 }); assert.deepEqual(fs.readFileSync(path.join(d, 'm.bin')), b);
});
test('no connection at all: said in plain words, and what is there is kept', async (t) => {
  const d = tmp(t); const s = await server(t, {}, { fault: () => 'drop' }); await assert.rejects(K.fetchFile(s.url + '/m', path.join(d, 'm.bin'), { size: 300000, sum: 'sha256-0', piece: 100000, conns: 2, wait: 1 }), /No connection/);
});
test('a file that is not the one we know is thrown away', async (t) => {
  const d = tmp(t); const b = noise(300000); const s = await server(t, { '/m': b }); await assert.rejects(K.fetchFile(s.url + '/m', path.join(d, 'm.bin'), { size: b.length, sum: sha256(noise(10)), piece: 100000, conns: 2 }), /not the file/); assert.deepEqual(fs.readdirSync(d), []);
});
test('a server that knows no pieces works too', async (t) => {
  const d = tmp(t); const b = noise(400000); const s = await server(t, { '/m': b }, { ranges: false }); await K.fetchFile(s.url + '/m', path.join(d, 'm.bin'), { size: b.length, sum: sha512(b), piece: 100000, conns: 3 }); assert.deepEqual(fs.readFileSync(path.join(d, 'm.bin')), b);
});
test('an npm package is unpacked, and never outside its folder', (t) => {
  const d = tmp(t); const long = 'package/' + 'deep/'.repeat(24) + 'end.txt'; K.untar(tgz([['package/index.js', 'one'], ['package/lib/a.txt', 'two'], ['package/../../evil.txt', 'no'], ['package/link', { type: '2', link: '/etc/passwd' }], [long, 'far']]), path.join(d, 'in'));
  assert.equal(fs.readFileSync(path.join(d, 'in', 'index.js'), 'utf8'), 'one'); assert.equal(fs.readFileSync(path.join(d, 'in', 'lib', 'a.txt'), 'utf8'), 'two'); assert.equal(fs.readFileSync(path.join(d, 'in', ...'deep/'.repeat(24).split('/').filter(Boolean), 'end.txt'), 'utf8'), 'far');
  assert.ok(!fs.existsSync(path.join(d, 'evil.txt')) && !fs.existsSync(path.join(d, '..', 'evil.txt')) && !fs.existsSync(path.join(d, 'in', 'link')));
});

const kitOf = async (t, d, extra = {}) => {
  const model = noise(500000); const lib = tgz([['package/package.json', '{"name":"engine"}'], ['package/index.js', 'module.exports = 1;']]); const words = tgz([['package/english-words-10.json', '["hello","world"]'], ['package/english-words-20.json', '["parcel","hello"]']]);
  const s = await server(t, { '/model': model, '/lib.tgz': lib, '/words.tgz': words }, extra.server); const parts = [{ npm: 'engine', url: s.url + '/lib.tgz', size: lib.length, sum: sha512(lib) }, { words: ['english-words-10.json', 'english-words-20.json'], file: 'english.txt', url: s.url + '/words.tgz', size: words.length, sum: sha512(words) }, { file: 'model.gguf', url: s.url + '/model', size: model.length, sum: sha256(extra.bad ? lib : model) }];
  return { kit: K.createKit({ dir: path.join(d, 'talk'), parts, piece: 100000, wait: 5, ...extra.opts }), s, model, parts };
};
test('the whole kit: not there, comes once, is there, goes again', async (t) => {
  const d = tmp(t); const { kit, s, model } = await kitOf(t, d); assert.equal(kit.have(), false); assert.ok(kit.bytes > 500000); const steps = [];
  const a = kit.get((x) => steps.push(x)); const b = kit.get(); await Promise.all([a, b]); assert.equal(kit.have(), true); assert.equal(s.log.filter((l) => l.url === '/lib.tgz').length, 1, 'asked twice, fetched once'); assert.equal(steps.at(-1).done, kit.bytes); assert.equal(steps.at(-1).total, kit.bytes);
  assert.deepEqual(fs.readFileSync(kit.path('model.gguf')), model); assert.equal(fs.readFileSync(kit.path('english.txt'), 'utf8'), 'hello\nworld\nparcel'); assert.ok(fs.existsSync(kit.path('lib', 'node_modules', 'engine', 'index.js')));
  const n = s.log.length; await kit.get(); assert.equal(s.log.length, n, 'there already: nothing is fetched'); kit.remove(); assert.equal(kit.have(), false); assert.ok(!fs.existsSync(path.join(d, 'talk')));
});
test('a file that lies there already and is the right one is not fetched again; a wrong one is', async (t) => {
  const d = tmp(t); const { kit, s, model } = await kitOf(t, d); fs.mkdirSync(path.join(d, 'talk')); fs.writeFileSync(kit.path('model.gguf'), model); await kit.get(); assert.equal(kit.have(), true); assert.equal(s.log.filter((l) => l.url === '/model').length, 0);
  kit.remove(); fs.mkdirSync(path.join(d, 'talk')); fs.writeFileSync(kit.path('model.gguf'), noise(500000).fill(1, 0, 9)); await kit.get(); assert.ok(s.log.filter((l) => l.url === '/model').length > 0); assert.deepEqual(fs.readFileSync(kit.path('model.gguf')), model);
});
test('one part is newer in the next version of the app: only that one comes', async (t) => {
  const d = tmp(t); const { kit, s, parts } = await kitOf(t, d); await kit.get(); const n = s.log.length; const k2 = K.createKit({ dir: path.join(d, 'talk'), piece: 100000, parts: [{ ...parts[0], npm: 'engine2' }, parts[1], parts[2]] }); assert.equal(k2.have(), false); await k2.get(); assert.equal(k2.have(), true); assert.deepEqual(s.log.slice(n).map((l) => l.url), ['/lib.tgz']);
});
test('a wrong part: nothing counts as there, and the next try starts over with it', async (t) => {
  const d = tmp(t); const { kit } = await kitOf(t, d, { bad: true }); await assert.rejects(kit.get(), /not the file/); assert.equal(kit.have(), false); assert.ok(!fs.existsSync(kit.path('model.gguf')));
});
test('too little room on the drive is said before anything is fetched', async (t) => {
  const d = tmp(t); const { kit, s } = await kitOf(t, d, { opts: { room: () => 100000 } }); await assert.rejects(kit.get(), /needs .* free/i); assert.equal(s.log.length, 0);
});
test('stopped by the person: quiet, and it can go on later', async (t) => {
  const d = tmp(t); const { kit } = await kitOf(t, d, { server: { slow: 20 }, opts: { conns: 2 } }); const p = kit.get((x) => { if (x.done > 200000) kit.stop(); }); await assert.rejects(p, (e) => e.stopped === true); assert.equal(kit.have(), false); await kit.get(); assert.equal(kit.have(), true);
});
test('what this app fetches is pinned: every part has its address, its size and its checksum', () => {
  for (const p of K.PARTS) { assert.match(p.url, /^https:\/\/(registry\.npmjs\.org|huggingface\.co|raw\.githubusercontent\.com\/handy-computer\/transcribe\.cpp\/[0-9a-f]{40})\//); assert.ok(p.size > 1000); assert.match(p.sum, /^sha(256-[0-9a-f]{64}|512-[A-Za-z0-9+/]{86}==)$/); assert.ok(!/\/(main|latest)\//.test(p.url), 'a fixed version, never "the newest"'); }
});
