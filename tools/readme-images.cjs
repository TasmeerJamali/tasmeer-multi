// The README's pictures, cut from the gallery's demo shots (made-up data only).
// usage: npx electron tools/shoot.cjs chat-working new accounts ask relay chat-long mixed-menu helpers browser-chat browser-setup agents browser-ask autoswitch moved side-attach resets
//        npx electron tools/readme-images.cjs
const { app, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');
const SHOTS = path.join(__dirname, 'shots');
const DOCS = path.join(__dirname, '..', 'docs');
const CUTS = [ // [file in docs/, gallery shot, crop (null = whole window)]
  ['screenshot.png', 'chat-working-dark.png', null],
  ['pick-who-answers.png', 'new-dark.png', { x: 430, y: 170, width: 720, height: 430 }],
  ['usage.png', 'accounts-dark.png', { x: 0, y: 552, width: 300, height: 308 }],
  ['questions.png', 'ask-dark.png', { x: 400, y: 112, width: 660, height: 612 }],
  ['chats-talk.png', 'relay-dark.png', { x: 400, y: 112, width: 770, height: 612 }],
  ['light.png', 'chat-long-light.png', null],
  ['mixed-chat.png', 'mixed-menu-dark.png', { x: 400, y: 262, width: 790, height: 548 }],
  ['helpers.png', 'helpers-dark.png', { x: 400, y: 56, width: 790, height: 474 }],
  ['browsers.png', 'browser-chat-dark.png', null],
  ['browser-setup.png', 'browser-setup-dark.png', { x: 409, y: 257, width: 462, height: 346 }],
  ['agents.png', 'agents-dark.png', { x: 400, y: 398, width: 770, height: 324 }],
  ['browser-ask.png', 'browser-ask-dark.png', { x: 400, y: 56, width: 780, height: 228 }],
  // Dec 7, 2026: auto-switch (its panel in the account picker, and the line a chat shows when it moved) and side chats with files
  // (shots: npx electron tools/shoot.cjs autoswitch moved side-attach; each state's 1280 px shot is taken last)
  ['auto-switch.png', 'autoswitch-dark.png', { x: 400, y: 318, width: 790, height: 512 }],
  ['auto-switch-note.png', 'moved-dark.png', { x: 400, y: 245, width: 780, height: 200 }],
  ['side-chat-files.png', 'side-attach-dark.png', { x: 860, y: 520, width: 420, height: 340 }],
  // Dec 8, 2026: an account's limit resets (shots: npx electron tools/shoot.cjs resets; its 1280 px shot is taken last)
  ['resets.png', 'resets-dark.png', { x: 392, y: 184, width: 496, height: 492 }],
  // Dec 11, 2026: a Dot's chat, waiting for its answer (shots: npx electron tools/shoot.cjs dot-waiting), the whole window
  ['dot.png', 'dot-waiting-dark.png', null],
  // Dec 20, 2026: our own menu and several chats at once (shots: npx electron tools/shoot.cjs cm-chat cm-many; the 1280 px shots)
  ['menu.png', 'cm-chat-dark.png', { x: 0, y: 150, width: 420, height: 710 }],
  ['many.png', 'cm-many-dark.png', { x: 0, y: 160, width: 400, height: 380 }],
];
// name pictures to cut only those (npx electron tools/readme-images.cjs browsers.png); none: all of them
const ONLY = process.argv.slice(2).filter((a) => a.endsWith('.png'));
app.whenReady().then(() => {
  fs.mkdirSync(DOCS, { recursive: true });
  for (const [out, shot, crop] of CUTS.filter(([o]) => !ONLY.length || ONLY.includes(o))) {
    const img = nativeImage.createFromPath(path.join(SHOTS, shot));
    if (img.isEmpty()) { console.error('missing shot: ' + shot); continue; }
    const pic = crop ? img.crop(crop) : img;
    fs.writeFileSync(path.join(DOCS, out), pic.toPNG());
    const s = pic.getSize(); console.log(`${out} ${s.width}x${s.height}`);
  }
  app.exit(0);
});
