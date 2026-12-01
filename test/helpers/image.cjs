// Reads one pixel of a PNG or JPEG for the browser tests (Dec 2, 2026). JPEG cannot be decoded by hand, so the
// picture is drawn on a canvas in a throwaway page of the test's own Chromium and read back from there.
const fs = require('node:fs');

// `count` pixels along row y from x0, as [r, g, b] each (pass count 1 for a single pixel)
async function pixelsOfRow(ctx, file, x0, y, count) {
  const mime = /\.jpe?g$/i.test(file) ? 'image/jpeg' : 'image/png';
  const b64 = fs.readFileSync(file).toString('base64');
  const page = await ctx.newPage();
  try {
    return await page.evaluate(async ({ src, px, py, n }) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(Math.round(px), Math.round(py), n, 1).data;
      const out = [];
      for (let i = 0; i < n; i += 1) out.push([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]);
      return out;
    }, { src: `data:${mime};base64,${b64}`, px: x0, py: y, n: count });
  } finally { await page.close(); }
}

const pixelAtImage = async (ctx, file, x, y) => (await pixelsOfRow(ctx, file, x, y, 1))[0];

module.exports = { pixelAtImage, pixelsOfRow };
