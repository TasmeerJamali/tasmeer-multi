// The state gallery: photographs every demo state (src/demo/mock.js) in dark and light, runs the fit
// check (tools/fitcheck.js) in each, and collects console errors. One hidden window at a time.
// usage: npx electron tools/shoot.cjs [state ...]      results: tools/shots/<state>-<theme>.png, fit.json
const { app, BrowserWindow, nativeTheme, session } = require('electron');
const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(__dirname, 'shots');
const STEPS_REVIEW = [];
const STATES = [ // [state, width, height]
  ['search-results', 1280, 860], ['search-none', 1280, 860], ['search-indexing', 1280, 860], ['search-indexing-none', 1280, 860], ['search-off', 1280, 860], ['search-many', 1280, 860], ['search-long', 1280, 860], ['search-long', 720, 860], ['search-error', 1280, 860], ['search-progress', 1280, 860], ['search-open', 1280, 860], // search in the messages (Dec 18, 2026)
  ['cm-chat', 1280, 860], ['cm-sub', 1280, 860], ['cm-filter', 1280, 860], ['cm-danger', 1280, 860], ['cm-select', 1280, 860], ['cm-select', 720, 860], ['cm-many', 1280, 860], ['cm-edge', 1280, 860], ['cm-more', 1280, 860], ['cm-text', 1280, 860], ['cm-long', 1280, 860], ['cm-settings', 1280, 860], // our own menu, several chats at once (Dec 20, 2026)
  ['wt-new', 1280, 860], ['wt-setup', 1280, 860], ['wt-gone', 1280, 860], ['needs', 1280, 860], ['needs', 720, 860], // a worktree for each chat, and "Needs you" (Dec 18, 2026)
  ['side-attach', 1100, 860], ['side-attach', 1280, 860], ['side-attach-test', 1280, 860], // side chats take files (Dec 7, 2026; the README's cut is the 1280 one, shot last)
  ['moved', 720, 860], ['moved', 1280, 860], ['moved-limit', 1280, 860], // auto-switch near a limit (Dec 6, 2026; 1280 last: the README's cut)
  ['dot', 720, 860], ['dot-waiting', 1280, 860], ['dot', 1280, 860], // Dot chats (Dec 11, 2026; 1280 last: the README's cut)
  ['resets', 720, 860], ['resets', 1280, 860], ['resets-test', 1280, 860], // limit resets (Dec 8, 2026; 1280 last: the README's cut)
  ['autoswitch', 720, 860], ['autoswitch', 1280, 860], ['autoswitch-test', 1280, 860], // ...set in the account switcher (Dec 7, 2026; 1280 last: the README's cut)
  ['sidechat', 1100, 860], ['sidechat', 1440, 900], ['readnow', 1280, 860], ['readnow', 720, 860], ['resting', 720, 860], ['resting', 1280, 860], ['byok', 1280, 860], ['byok', 720, 860], // your own API key, any model (Dec 5, 2026) // a message waiting for a long step: Read it now, Take back (Dec 3, 2026) // side chats (Dec 3, 2026): the chat at its narrowest next to the panel, then roomy (the picture kept)
  ['chat-long', 1280, 860], ['chat-working', 1280, 860], ['new', 1280, 860], ['slash', 1280, 860],
  ['menu', 1280, 860], ['modal', 1280, 860], ['empty', 1280, 860], ['narrow', 720, 860], ['voice', 1280, 860],
  ['error', 1280, 860], ['attach', 1280, 860], ['hidden', 1280, 860], ['tucked', 1280, 860], ['fold', 1280, 860],
  ['accounts', 1280, 860], ['dnd', 1280, 860], ['ask', 1280, 860], ['perm', 1280, 860], ['plan', 1280, 860], ['files', 1280, 860],
  ['run-think', 1280, 860], ['run-agent', 1280, 860], ['agents', 1280, 860], ['agents-after', 1280, 860], ['agents-quiet', 1280, 860], ['relay', 1280, 860], ['now', 720, 860], ['mixed', 1280, 860], ['mixed-menu', 1280, 860], ['helpers', 1280, 860], ['sent-files', 1280, 860], ['drafts', 1280, 860], ['viewer', 1280, 860], ['browsers', 1280, 860], ['browser-setup', 1280, 860], ['browser-chat', 1280, 860], ['browser-ask', 1280, 860],
];
// the phone (Dec 3, 2026): each phone-* state at three common phone sizes (a small Android, an iPhone, a large Android)
const PHONE_STATES = ['phone-select', 'phone-menu-sheet', 'phone-list', 'phone-chat', 'phone-working', 'phone-resting', 'phone-new', 'phone-ask', 'phone-menu', 'phone-accounts', 'phone-signin', 'phone-folders', 'phone-settings', 'phone-pair', 'phone-offline', 'phone-inactive', 'phone-sidechat', 'phone-readnow', 'phone-byok', 'phone-moved', 'phone-acctmenu', 'phone-autoswitch', 'phone-resets', 'phone-fork', 'phone-dot', 'phone-dot-waiting', 'phone-search-results', 'phone-search-none', 'phone-search-indexing', 'phone-search-off', 'phone-search-many', 'phone-search-long', 'phone-wt-new', 'phone-wt-gone', 'phone-needs'];
for (const s of PHONE_STATES) for (const [w, h] of [[360, 780], [390, 844], [412, 915]]) STATES.push([s, w, h]);
// quick wins (Dec 18, 2026): the undo toast, the prompt stash, the context chip and the settings button, on the desktop and the phone
for (const s of ['undo', 'undo-long', 'undo-test', 'stash', 'stash-list', 'stash-test', 'context', 'context-warn', 'context-codex', 'context-running', 'context-test', 'settings']) STATES.push([s, 1280, 860]);
for (const s of ['stash', 'context-warn']) STATES.push([s, 720, 860]);
for (const s of ['phone-undo', 'phone-stash', 'phone-stash-list', 'phone-context', 'phone-context-warn']) for (const [w, h] of [[360, 780], [390, 844], [412, 915]]) STATES.push([s, w, h]);
// the review loop (Dec 18, 2026): the Changes panel, review comments, commit / push / PR and Watch this PR, on the desktop and the phone
for (const s of ['chg-open', 'chg-binary', 'chg-huge', 'chg-many', 'chg-branch', 'chg-nobranch', 'chg-last', 'chg-empty', 'chg-norepo', 'chg-nogit', 'chg-error', 'chg-loading', 'chg-comment', 'chg-chip', 'chg-chip-list', 'chg-commit', 'chg-commit-write', 'chg-commit-ticks', 'chg-commit-main', 'chg-commit-error', 'chg-pr', 'chg-pr-done', 'chg-gh-missing', 'chg-gh-signedout', 'chg-draft-error', 'chg-push', 'chg-push-main', 'watch', 'watch-stop', 'watch-ended', 'watch-error', 'watch-long', 'chg-test']) STEPS_REVIEW.push([s, 1280, 860]);
for (const s of ['chg-open', 'chg-comment', 'chg-commit', 'watch']) STEPS_REVIEW.push([s, 1100, 860]);
STATES.push(...STEPS_REVIEW);
for (const s of ['phone-chg-open', 'phone-chg-comment', 'phone-chg-chip', 'phone-chg-chip-list', 'phone-chg-commit', 'phone-chg-pr', 'phone-watch', 'phone-watch-strip', 'phone-chg-norepo', 'phone-chg-many', 'phone-chg-empty']) for (const [w, h] of [[360, 780], [390, 844], [412, 915]]) STATES.push([s, w, h]);
// a jam (Dec 31, 2026): the page with its lanes, the chats beside it, the row, the dialog
for (const s of ['jam-page', 'jam-own', 'jam-top', 'jam-plan', 'jam-two', 'jam-none', 'jam-empty', 'jam-asks', 'jam-done', 'jam-still', 'jam-memory', 'jam-due', 'jam-rests', 'jam-many', 'jam-long', 'jam-to', 'jam-who', 'jam-who-list', 'jam-menu', 'jam-list', 'jam-chat', 'jam-new', 'jam-new-list', 'jam-new-many', 'jam-new-find', 'jam-new-error', 'jam-add', 'jam-welcome', 'jam-test']) STATES.push([s, 1600, 900]);
for (const s of ['jam-page', 'jam-two', 'jam-empty', 'jam-new', 'jam-new-many']) STATES.push([s, 1180, 800]);
for (const s of ['phone-jam-page', 'phone-jam-own', 'phone-jam-empty', 'phone-jam-asks', 'phone-jam-done', 'phone-jam-still', 'phone-jam-many', 'phone-jam-long', 'phone-jam-to', 'phone-jam-new', 'phone-jam-new-list', 'phone-jam-new-many', 'phone-jam-who', 'phone-jam-who-list', 'phone-jam-one']) for (const [w, h] of [[360, 780], [390, 844]]) STATES.push([s, w, h]);
// projects (Dec 24, 2026): the Tasks panel, one task, the project's own page, the dialog, the lead in the list
for (const s of ['proj-tasks', 'proj-done', 'proj-task', 'proj-error', 'proj-review', 'proj-long', 'proj-working', 'proj-cloud', 'proj-other', 'proj-unsent', 'proj-queued', 'proj-ask', 'proj-empty', 'proj-context', 'proj-context-end', 'proj-menu', 'proj-list', 'proj-new', 'proj-new-error', 'proj-start', 'proj-worker', 'proj-test']) STATES.push([s, 1280, 860]);
for (const s of ['proj-tasks', 'proj-task', 'proj-long']) STATES.push([s, 1100, 860]);
for (const s of ['phone-proj-tasks', 'phone-proj-task', 'phone-proj-review', 'phone-proj-long', 'phone-proj-context', 'phone-proj-empty', 'phone-proj-new', 'phone-proj-other', 'phone-proj-unsent']) for (const [w, h] of [[360, 780], [390, 844], [412, 915]]) STATES.push([s, w, h]);
// talk to type (Dec 30, 2026; src/demo/talk.js)
for (const s of ['talk', 'talk-open', 'talk-first', 'talk-long', 'talk-mid', 'talk-end', 'talk-need', 'talk-getting', 'talk-almost', 'talk-failed', 'talk-blocked', 'talk-silent', 'talk-learned', 'talk-windows', 'talk-menu', 'talk-test']) STATES.push([s, 1280, 860]);
for (const s of ['talk', 'talk-open', 'talk-end', 'talk-need', 'talk-getting', 'talk-failed', 'talk-silent']) STATES.push([s, 760, 700]);
// this PC or Claude's cloud (Dec 29, 2026; src/demo/place.js)
for (const s of ['pc', 'panel', 'shot', 'big', 'lack', 'login', 'login-change', 'shared', 'still', 'deleted', 'loading', 'none', 'working', 'refused', 'lead', 'cloud', 'back', 'back-working', 'back-failed', 'back-copy', 'new', 'new-cloud', 'low', 'low-many', 'test']) STATES.push(['place-' + s, 1280, 860]);
for (const s of ['pc', 'panel', 'cloud', 'back-failed', 'low']) STATES.push(['place-' + s, 760, 700]);
for (const s of ['pc', 'panel', 'big', 'lack', 'login', 'login-change', 'shared', 'still', 'deleted', 'none', 'working', 'lead', 'cloud', 'back', 'back-working', 'back-failed', 'back-copy', 'new', 'low', 'low-many', 'test']) for (const [w, h] of [[360, 640], [390, 844]]) STATES.push(['phone-place-' + s, w, h]);
// the terminal (Dec 19, 2026): a panel beside the chat, and a screen of its own on the phone
for (const s of ['term-open', 'term-run', 'term-colors', 'term-error', 'term-running', 'term-stop', 'term-progress', 'term-cap', 'term-long', 'term-tabs', 'term-confirm', 'term-confirm-keep', 'term-confirm-stop', 'term-history', 'term-select', 'term-send', 'term-off', 'term-test']) STATES.push([s, 1280, 860]);
for (const s of ['term-run', 'term-select', 'term-tabs']) STATES.push([s, 1100, 860]); // as the Changes panel's: beside a panel the chat needs about 1100 px
for (const s of ['phone-term-open', 'phone-term-run', 'phone-term-running', 'phone-term-stop', 'phone-term-error', 'phone-term-tabs', 'phone-term-confirm', 'phone-term-select', 'phone-term-send', 'phone-term-off', 'phone-term-long', 'phone-term-history', 'phone-term-back']) for (const [w, h] of [[360, 780], [390, 844], [412, 915]]) STATES.push([s, w, h]);
// schedules, unattended runs and continue at reset (Dec 18, 2026), on the desktop and the phone
for (const s of ['sched-list', 'sched-empty', 'sched-many', 'sched-long', 'sched-edit', 'sched-edit-new', 'sched-edit-cron', 'sched-error', 'sched-from-chat', 'sched-test', 'sched-chat', 'sched-queue', 'unattended', 'unattended-empty', 'unattended-test', 'cont-offer', 'cont-on', 'cont-unknown', 'cont-test']) STATES.push([s, 1280, 860]);
for (const s of ['sched-list', 'sched-edit', 'cont-offer']) STATES.push([s, 720, 860]);
for (const s of ['phone-sched-list', 'phone-sched-empty', 'phone-sched-edit', 'phone-sched-edit-new', 'phone-sched-error', 'phone-sched-from-chat', 'phone-sched-chat', 'phone-sched-queue', 'phone-unattended', 'phone-unattended-empty', 'phone-cont-offer', 'phone-cont-on']) for (const [w, h] of [[360, 780], [390, 844], [412, 915]]) STATES.push([s, w, h]);
// reach you away from the desk (Dec 18, 2026): Telegram and push set-up, and the pairing check
for (const s of ['reach-off', 'reach-error', 'reach-ready', 'reach-waiting', 'reach-expired', 'reach-linked', 'reach-blocked', 'reach-long', 'reach-menu', 'reach-test']) STATES.push([s, 1280, 860]);
for (const s of ['reach-waiting', 'reach-long']) STATES.push([s, 720, 860]);
for (const s of ['phone-reach-off', 'phone-reach-error', 'phone-reach-waiting', 'phone-reach-linked', 'phone-reach-push-off', 'phone-reach-push-on', 'phone-reach-push-blocked', 'phone-reach-push-unsupported', 'phone-reach-long', 'phone-reach-settings', 'phone-reach-test', 'phone-pair-check', 'phone-pair-check-test']) for (const [w, h] of [[360, 780], [390, 844], [412, 915]]) STATES.push([s, w, h]);
// checkpoints and rewind (Dec 18, 2026): "Rewind to here", its dialog (all choices, refused, first message, error), the redo strip, the setting, and the exact Last reply
for (const s of ['cp-btn', 'cp-dialog', 'cp-dialog-refused', 'cp-dialog-first', 'cp-dialog-notgit', 'cp-dialog-error', 'cp-strip', 'cp-strip-error', 'cp-test', 'cp-settings', 'chg-last-nocopy']) STATES.push([s, 1280, 860]);
// the clean layout, the SIDEBAR (Dec 21, 2026; builder clean-side): its states
for (const s of ['side-cards', 'side-compact', 'side-filter', 'side-accounts', 'side-browsers', 'side-footer', 'side-search']) STATES.push([s, 1280, 1000]);
STATES.push(['side-narrow', 720, 860]);
for (const s of ['phone-side', 'phone-side-accounts']) for (const [w, h] of [[360, 780], [390, 844], [412, 915]]) STATES.push([s, w, h]);

for (const s of ['cp-dialog', 'cp-strip']) STATES.push([s, 720, 860]);
for (const s of ['phone-cp-btn', 'phone-cp-dialog', 'phone-cp-refused', 'phone-cp-first', 'phone-cp-error', 'phone-cp-strip', 'phone-cp-settings', 'phone-cp-test', 'phone-chg-last']) for (const [w, h] of [[360, 780], [390, 844], [412, 915]]) STATES.push([s, w, h]);
// the command palette, the shortcuts list and long chats (Dec 18, 2026), on the desktop and the phone
for (const s of ['pal-open', 'pal-results', 'pal-many', 'pal-long', 'pal-none', 'pal-keys', 'pal-keys-notes', 'pal-rebound', 'pal-test', 'big-open', 'big-prepend', 'big-stream', 'big-resize']) STATES.push([s, 1280, 860]);
// the clean layout, the HEADER, details card and conversation (Dec 21, 2026; builder clean-main): its states
for (const s of ['main-head', 'main-details', 'main-details-plain', 'main-chat', 'main-welcome']) STATES.push([s, 1280, 860]);
STATES.push(['main-narrow', 720, 860]);
for (const s of ['phone-main', 'phone-main-details']) for (const [w, h] of [[360, 780], [390, 844], [412, 915]]) STATES.push([s, w, h]);

for (const s of ['pal-results', 'pal-keys']) STATES.push([s, 720, 860]);
for (const s of ['phone-pal-open', 'phone-pal-results', 'phone-pal-none', 'phone-pal-keys', 'phone-pal-run']) for (const [w, h] of [[360, 780], [390, 844], [412, 915]]) STATES.push([s, w, h]);
// memory and learning (Dec 18, 2026, package I): notes, the note cards, learn from a chat, recipes, import, on the desktop and the phone
for (const s of ['notes', 'notes-empty', 'notes-over', 'notes-test', 'remember-card', 'remember-many', 'remember-test', 'learn-intro', 'learn-working', 'learn-proposal', 'learn-diff', 'learn-error', 'learn-saved', 'learn-test', 'learn-offer', 'recipes-list', 'recipes-empty', 'recipes-many', 'recipes-long', 'recipe-edit', 'recipe-edit-new', 'recipe-error', 'recipe-from-chat', 'recipes-test', 'recipes-new', 'recipes-new-empty', 'import', 'import-test']) STATES.push([s, 1280, 860]);
// the clean layout, the COMPOSER (Dec 21, 2026; builder clean-composer): its states
for (const s of ['comp-idle', 'comp-picker', 'comp-speed', 'comp-speed-pill', 'comp-mode', 'comp-low', 'comp-busy', 'comp-full', 'comp-wt', 'comp-dot', 'comp-test']) STATES.push([s, 1280, 860]);
for (const s of ['comp-narrow', 'comp-full-narrow']) STATES.push([s, 720, 860]);
for (const s of ['phone-comp', 'phone-comp-picker', 'phone-comp-speed', 'phone-comp-speed-pill']) for (const [w, h] of [[360, 780], [390, 844], [412, 915]]) STATES.push([s, w, h]);
// round 2, the LIST: folder names switch, official logos, the filter's logo (Dec 21, 2026; builder r2-side): its states
for (const s of ['list2-names-off', 'list2-names-off-compact', 'list2-names-on', 'list2-filter-claude', 'list2-filter-codex', 'list2-filter-gemini', 'list2-filter-star', 'list2-logos', 'list2-logos-big']) STATES.push([s, 1280, 860]);
for (const s of ['list2-names-off', 'list2-logos']) STATES.push([s, 720, 860]);
for (const s of ['phone-list2-names-off', 'phone-list2-filter', 'phone-list2-settings']) for (const [w, h] of [[360, 780], [390, 844], [412, 915]]) STATES.push([s, w, h]);
// round 2, the MESSAGE BOX: "/" anywhere, each engine's own commands (Dec 21, 2026; builder r2-composer): its states
for (const s of ['slash2-mid', 'slash2-start', 'slash2-codex', 'slash2-codex-expand', 'slash2-gemini', 'slash2-none', 'slash2-long']) STATES.push([s, 1280, 860]);
for (const s of ['slash2-mid', 'slash2-codex']) STATES.push([s, 720, 860]);
// both limits under the box, Max by default, the live model list (Dec 22, 2026)
for (const s of ['limits-week', 'limits-5h', 'limits-models']) STATES.push([s, 1280, 860]);
STATES.push(['limits-week', 720, 860]);
for (const s of ['phone-limits', 'phone-limits-models']) for (const [w, h] of [[360, 780], [390, 844], [412, 915]]) STATES.push([s, w, h]);
for (const s of ['phone-slash2', 'phone-slash2-codex']) for (const [w, h] of [[360, 780], [390, 844], [412, 915]]) STATES.push([s, w, h]);
// round 2, SYNC with the CLIs: rewind and deleted messages (Dec 21, 2026; builder r2-sync): its states
for (const s of ['sync-rewind-dialog', 'sync-rewind-refused', 'sync-rewind-click', 'sync-cli-rewound']) STATES.push([s, 1280, 860]);
for (const s of ['sync-rewind-dialog']) STATES.push([s, 720, 860]);
for (const s of ['phone-sync-rewind-dialog', 'phone-sync-rewind-refused', 'phone-sync-cli-rewound']) for (const [w, h] of [[360, 780], [390, 844], [412, 915]]) STATES.push([s, w, h]);

for (const s of ['notes', 'learn-diff', 'recipes-list', 'remember-card']) STATES.push([s, 720, 860]);
for (const s of ['phone-notes', 'phone-notes-over', 'phone-remember-card', 'phone-remember-many', 'phone-learn-intro', 'phone-learn-proposal', 'phone-learn-diff', 'phone-learn-saved', 'phone-learn-offer', 'phone-recipes-list', 'phone-recipes-long', 'phone-recipe-edit', 'phone-recipe-edit-new', 'phone-recipe-error', 'phone-recipes-new', 'phone-import', 'phone-settings-memory', 'phone-notes-test', 'phone-recipes-test', 'phone-learn-test']) for (const [w, h] of [[360, 780], [390, 844], [412, 915]]) STATES.push([s, w, h]);
const THEMES = ['dark', 'light'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(win, expr, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await win.webContents.executeJavaScript(`!!(${expr})`).catch(() => false)) return true; await sleep(100); }
  return false;
}

app.on('window-all-closed', () => {}); // one window at a time: closing one must not quit
app.whenReady().then(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await session.defaultSession.clearStorageData({ storages: ['localstorage'] }); // drafts from an earlier test must not show up in the photos
  const fitSrc = fs.readFileSync(path.join(__dirname, 'fitcheck.js'), 'utf8');
  const only = process.argv.slice(2).filter((a) => !a.startsWith('-') && !a.endsWith('.cjs'));
  const results = [];
  for (const [state, w, h] of STATES.filter(([s]) => !only.length || only.includes(s))) {
    for (const theme of THEMES) {
      const errors = [];
      // every state starts clean: a draft typed by one state (slash, attach) must not show in the next one
      await session.defaultSession.clearStorageData({ storages: ['localstorage'] });
      nativeTheme.themeSource = theme; // as the app does before its window opens
      // Offscreen rendering keeps the page's clock running (a plain hidden window freezes transitions
      // and entrances at their first frame), and every paint hands over the whole frame.
      const win = new BrowserWindow({ show: false, width: w, height: h, backgroundColor: theme === 'dark' ? '#070709' : '#fcfcfb', webPreferences: { offscreen: true, contextIsolation: true, sandbox: true, backgroundThrottling: false } });
      let frame = null; win.webContents.on('paint', (_e, _dirty, image) => { frame = image; });
      win.webContents.setFrameRate(30);
      win.webContents.on('console-message', (e, level, message) => { const lv = e.level ?? level; const msg = e.message ?? message; if (lv === 3 || lv === 'error' || lv === 2 || lv === 'warning') errors.push(String(msg).slice(0, 300)); });
      await win.loadFile(path.join(ROOT, 'src', 'app.html'), { query: { demo: state, theme } });
      const ready = await waitFor(win, 'window.__demoReady === true', /^big-/.test(state) ? 60000 : 10000); // a 5,000-item chat is measured (open, scroll, re-flow) before it is ready
      await sleep(1100); // let entrances, springs and the done pulses settle
      const fit = JSON.parse(await win.webContents.executeJavaScript(`${fitSrc}\n;JSON.stringify(window.fitCheck(document.body))`));
      await sleep(120);
      const img = frame && !frame.isEmpty() ? frame : await win.webContents.capturePage();
      const file = path.join(OUT, /^phone-/.test(state) ? `${state}-${w}-${theme}.png` : `${state}-${theme}.png`);
      fs.writeFileSync(file, img.toPNG());
      results.push({ state, ...(/^phone-/.test(state) ? { width: w } : {}), theme, ready, frames: fit.frames, issues: fit.issues, trimmed: fit.trimmed, errors });
      console.log(`SHOT ${state}-${theme} ready=${ready} frames=${fit.frames} issues=${fit.issues.length} trimmed=${fit.trimmed.length} errors=${errors.length}`);
      for (const i of fit.issues) console.log('  ISSUE ' + JSON.stringify(i));
      for (const er of errors) console.log('  ERROR ' + er);
      win.destroy();
      await sleep(150);
    }
  }
  fs.writeFileSync(path.join(OUT, 'fit.json'), JSON.stringify(results, null, 2));
  const bad = results.filter((r) => r.issues.length || r.errors.length || !r.ready);
  console.log(`DONE ${results.length} shots, ${bad.length} with problems`);
  app.exit(bad.length ? 1 : 0);
});
