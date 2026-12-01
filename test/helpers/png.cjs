// Reads one pixel of a PNG (8-bit RGB or RGBA, not interlaced: what Chrome's screenshots are), for the browser
// tests that must check what a screenshot shows, such as that the pointer is never in it.
const zlib = require('node:zlib');

function decode(buf) {
  let pos = 8; let width = 0; let height = 0; let type = 0; const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos); const kind = buf.toString('latin1', pos + 4, pos + 8); const data = buf.subarray(pos + 8, pos + 8 + len);
    if (kind === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4); type = data[9];
      if (data[8] !== 8 || data[12] !== 0) throw new Error('only 8-bit, non-interlaced PNGs');
    } else if (kind === 'IDAT') idat.push(data);
    else if (kind === 'IEND') break;
    pos += 12 + len;
  }
  const ch = type === 6 ? 4 : type === 2 ? 3 : 0;
  if (!ch) throw new Error('only RGB or RGBA PNGs');
  const raw = zlib.inflateSync(Buffer.concat(idat)); const stride = width * ch; const out = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y += 1) {
    const f = raw[y * (stride + 1)]; const row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i += 1) {
      const a = i >= ch ? out[y * stride + i - ch] : 0; const b = y > 0 ? out[(y - 1) * stride + i] : 0; const c = i >= ch && y > 0 ? out[(y - 1) * stride + i - ch] : 0;
      let v = row[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c; const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[y * stride + i] = v & 255;
    }
  }
  return { width, height, ch, out };
}
function pixelAt(buf, x, y) {
  const d = decode(buf); const i = (Math.round(y) * d.width + Math.round(x)) * d.ch;
  return [d.out[i], d.out[i + 1], d.out[i + 2], d.ch === 4 ? d.out[i + 3] : 255];
}

module.exports = { decode, pixelAt };
