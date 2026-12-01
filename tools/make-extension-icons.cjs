// The browser extension's icons (src/extension/icons/16, 32, 48 and 128 px), made from the app's own icon
// (build/icon.png, drawn by tools/make-icon.cjs), so the toolbar shows the same mark as the app.
// usage: npx electron tools/make-extension-icons.cjs
const { app, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'build', 'icon.png');
const OUT = path.join(__dirname, '..', 'src', 'extension', 'icons');
app.whenReady().then(() => {
  const img = nativeImage.createFromPath(SRC);
  if (img.isEmpty()) { console.error('Could not read ' + SRC); app.exit(1); return; }
  fs.mkdirSync(OUT, { recursive: true });
  for (const s of [16, 32, 48, 128]) {
    const f = path.join(OUT, `${s}.png`);
    fs.writeFileSync(f, img.resize({ width: s, height: s, quality: 'best' }).toPNG());
    console.log('wrote ' + f);
  }
  app.exit(0);
});
