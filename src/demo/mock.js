// Demo data for the state gallery and the motion recording (tools/shoot.cjs, tools/record.cjs).
// It only runs when the page is opened as app.html?demo=<state> outside the app, where there is no
// window.multi; inside the app the preload's window.multi exists and this file does nothing.
// Every name and number here is made up, and picked to be hard: long words, long titles, long
// emails, money, percentages, emoji first, a stale usage check, a failed run.
(function () {
  const q = new URLSearchParams(location.search);
  // phone-* states (Dec 3, 2026): the page as the server serves it to a phone, on the data of a desktop state
  const PHONE = { 'phone-list': 'chat-long', 'phone-chat': 'chat-long', 'phone-working': 'chat-working', 'phone-new': 'new', 'phone-ask': 'ask',
    'phone-menu': 'chat-long', 'phone-accounts': 'accounts', 'phone-signin': 'chat-long', 'phone-folders': 'new', 'phone-settings': 'chat-long',
    'phone-pair': 'empty', 'phone-offline': 'chat-long', 'phone-inactive': 'chat-long', 'phone-test': 'chat-long', 'phone-sidechat': 'chat-long', 'phone-readnow': 'chat-long', 'phone-resting': 'chat-long', 'phone-byok': 'chat-long', 'phone-moved': 'moved', 'phone-fork': 'chat-long', 'phone-acctmenu': 'accounts', 'phone-autoswitch': 'chat-long', 'phone-resets': 'accounts', 'phone-dot': 'dot', 'phone-dot-waiting': 'dot-waiting', 'phone-search-results': 'chat-long', 'phone-search-none': 'chat-long', 'phone-search-indexing': 'chat-long', 'phone-search-off': 'chat-long', 'phone-search-many': 'chat-long', 'phone-search-long': 'chat-long', 'phone-wt-new': 'wt-new', 'phone-wt-gone': 'wt-gone', 'phone-needs': 'needs' };
  // Dec 18, 2026 (quick wins): the undo toast, the prompt stash and the context chip on the phone
  // Dec 18, 2026 (review loop): the Changes panel, review comments and Watch this PR on the phone
  Object.assign(PHONE, Object.fromEntries(['phone-chg-open', 'phone-chg-comment', 'phone-chg-chip', 'phone-chg-chip-list', 'phone-chg-commit', 'phone-chg-pr', 'phone-watch', 'phone-watch-strip', 'phone-chg-norepo', 'phone-chg-many', 'phone-chg-empty'].map((s) => [s, 'chat-long'])));
  // Dec 19, 2026 (terminal): the terminal panel on the phone
  Object.assign(PHONE, Object.fromEntries(['phone-term-open', 'phone-term-run', 'phone-term-running', 'phone-term-stop', 'phone-term-error', 'phone-term-tabs', 'phone-term-confirm', 'phone-term-select', 'phone-term-send', 'phone-term-off', 'phone-term-long', 'phone-term-history', 'phone-term-back'].map((s) => [s, 'chat-long'])));
  // Dec 18, 2026 (schedules): the Schedules screen, the editor, Unattended runs and Continue at reset on the phone
  Object.assign(PHONE, { 'phone-sched-list': 'chat-long', 'phone-sched-empty': 'chat-long', 'phone-sched-edit': 'chat-long', 'phone-sched-edit-new': 'chat-long', 'phone-sched-error': 'chat-long', 'phone-sched-chat': 'sched-chat', 'phone-sched-queue': 'sched-queue',
    'phone-unattended': 'chat-long', 'phone-unattended-empty': 'chat-long', 'phone-cont-offer': 'cont-offer', 'phone-cont-on': 'cont-on', 'phone-sched-from-chat': 'chat-long' });
  // Dec 18, 2026 (reach): Telegram and push set-up, the pairing check
  Object.assign(PHONE, Object.fromEntries(['phone-reach-off', 'phone-reach-error', 'phone-reach-waiting', 'phone-reach-linked', 'phone-reach-push-off', 'phone-reach-push-on', 'phone-reach-push-blocked', 'phone-reach-push-unsupported', 'phone-reach-long', 'phone-reach-settings', 'phone-reach-test'].map((k) => [k, 'chat-long'])), { 'phone-pair-check': 'empty', 'phone-pair-check-test': 'empty' });
  // Dec 18, 2026 (checkpoints): Rewind to here, its dialog, the redo strip and the setting, on the phone
  Object.assign(PHONE, Object.fromEntries(['phone-cp-btn', 'phone-cp-dialog', 'phone-cp-refused', 'phone-cp-first', 'phone-cp-error', 'phone-cp-strip', 'phone-cp-settings', 'phone-cp-test', 'phone-chg-last'].map((k) => [k, 'chat-long'])));
  // Dec 18, 2026 (package I, memory and learning): notes, learn from a chat, recipes, import, on the phone
  Object.assign(PHONE, Object.fromEntries(['notes', 'notes-over', 'remember-card', 'remember-many', 'learn-intro', 'learn-proposal', 'learn-diff', 'learn-saved', 'learn-offer', 'recipes-list', 'recipes-long', 'recipe-edit', 'recipe-edit-new', 'recipe-error', 'import', 'notes-test', 'recipes-test', 'learn-test'].map((k) => ['phone-' + k, 'chat-long'])), { 'phone-recipes-new': 'recipes-new', 'phone-settings-memory': 'chat-long' });
  Object.assign(PHONE, Object.fromEntries(['tasks', 'task', 'review', 'long', 'context', 'empty', 'new', 'test', 'other', 'unsent'].map((k) => ['phone-proj-' + k, 'chat-long']))); // projects (Dec 24, 2026; src/demo/projects.js)
  Object.assign(PHONE, Object.fromEntries(['pc', 'panel', 'shot', 'big', 'lack', 'login', 'login-change', 'shared', 'still', 'deleted', 'none', 'working', 'lead', 'cloud', 'back', 'back-working', 'back-failed', 'back-copy', 'new', 'low', 'low-many', 'test'].map((k) => ['phone-place-' + k, 'chat-long']))); // this PC or Claude's cloud (Dec 29, 2026; src/demo/place.js)
  Object.assign(PHONE, Object.fromEntries(['page', 'own', 'empty', 'asks', 'done', 'still', 'many', 'long', 'to', 'new', 'new-list', 'new-many', 'who', 'who-list', 'one'].map((k) => ['phone-jam-' + k, 'chat-long']))); // a jam (Dec 31, 2026; src/demo/jam.js)
  Object.assign(PHONE, { 'phone-limits': 'chat-long', 'phone-limits-models': 'chat-long' }); // both limits under the box, the live model list (Dec 22, 2026)
  Object.assign(PHONE, { 'phone-slash2': 'chat-long', 'phone-slash2-codex': 'chat-long' }); // the "/" menu on the phone (Dec 21, 2026, round 2)
  Object.assign(PHONE, { 'phone-comp': 'chat-long', 'phone-comp-picker': 'chat-long' }); // the composer of the clean layout (Dec 21, 2026)
  Object.assign(PHONE, { 'phone-comp-speed': 'chat-long', 'phone-comp-speed-pill': 'chat-long' }); // a speed and a level that keeps going (Dec 31, 2026)
  Object.assign(PHONE, { 'phone-sync-rewind-dialog': 'chat-long', 'phone-sync-rewind-refused': 'chat-long', 'phone-sync-cli-rewound': 'chat-long' }); // Dec 21, 2026, round 2 (SYNC): the phone's names must be known here, before the states below are set up
  Object.assign(PHONE, { 'phone-select': 'chat-long', 'phone-menu-sheet': 'chat-long' }); // our own menu on the phone, several chats at once (Dec 20, 2026)
  Object.assign(PHONE, { 'phone-main': 'main-chat', 'phone-main-details': 'main-details' }); // the clean layout, the HEADER (Dec 21, 2026): the conversation and the details sheet on the phone
  Object.assign(PHONE, { 'phone-side': 'chat-long', 'phone-side-accounts': 'accounts' }); // the clean layout, the SIDEBAR (Dec 21, 2026)
  Object.assign(PHONE, { 'phone-undo': 'chat-long', 'phone-stash': 'chat-long', 'phone-stash-list': 'chat-long', 'phone-context': 'chat-long', 'phone-context-warn': 'chat-long' });
  // Dec 18, 2026 (command palette): the palette, its results, the shortcuts list and the phone's way in
  Object.assign(PHONE, { 'phone-pal-open': 'chat-long', 'phone-pal-results': 'chat-long', 'phone-pal-none': 'chat-long', 'phone-pal-keys': 'chat-long', 'phone-pal-run': 'chat-long' });
  Object.assign(PHONE, { 'phone-list2-names-off': 'chat-long', 'phone-list2-filter': 'chat-long', 'phone-list2-settings': 'chat-long' }); // round 2, the LIST (Dec 21, 2026)
  const asked = q.get('demo');
  const phone = Object.prototype.hasOwnProperty.call(PHONE, asked) ? asked : null;
  const state = phone ? PHONE[phone] : asked;
  if (window.multi || !state) return;
  const now = Date.now(); const MIN = 60e3; const HOUR = 3600e3; const DAY = 86400e3;
  const iso = (ago) => new Date(now - ago).toISOString();
  const H = {};
  const on = (n) => (fn) => { (H[n] ||= []).push(fn); };
  const placeBy = {}; // where a chat runs (Dec 29, 2026): this PC, unless a state says so; the chats that cannot go to Claude's cloud have no switch
  const emit = (n, d) => { if (n === 'chat-prefs' && d && d.place === undefined) { const s = d.key && d.key !== 'new' ? sessions.find((x) => x.key === d.key) : null; d = { ...d, place: placeBy[d.key || 'new'] || (d.key === 'new' || !d.key || (s && ['claude', 'mixed'].includes(s.engine)) ? { can: true, why: '', place: 'pc', url: '', busy: '' } : null) }; } (H[n] || []).forEach((f) => { try { f(d); } catch (e) { console.error('demo ' + n, e); } }); };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const mark = (name) => console.log('MARK ' + name); // tools/record.cjs cuts its contact sheets around these

  // ---------- accounts ----------
  const efforts = { default: 'max', options: [{ value: 'low', label: 'Low' }, { value: 'medium', label: 'Medium' }, { value: 'high', label: 'High' }, { value: 'xhigh', label: 'Extra high' }, { value: 'max', label: 'Max' }] };
  // as Claude Code 2.1.358 and Codex 0.180 list them for a login (Dec 22 and 31, 2026; src/models.js), with a made-up one that needs a newer version
  const fast = [{ value: 'fast', label: 'Fast', desc: 'Quicker answers. Fast mode draws from usage credits, even if your plan has usage left.' }];
  const claude = (value, label, desc, x = {}) => ({ value, label, desc, efforts: efforts.options, speeds: [], ...x });
  const claudeModels = { default: 'opus', defaultLabel: 'Opus 5.6', efforts, options: [
    claude('opus', 'Opus 5.6', 'For complex work and everyday tasks'),
    claude('claude-opus-5-5', 'Opus 5.5', 'For complex work and everyday tasks', { speeds: fast }),
    claude('fable', 'Fable 5.2', 'For your toughest challenges', { speeds: fast }),
    claude('sonnet', 'Sonnet 5.6', 'Most efficient for simpler tasks'),
    claude('haiku', 'Haiku 5.5', 'Fastest for quick answers'),
    claude('claude-sonnet-5-5', 'Sonnet 5.5', 'Most efficient for simpler tasks', { old: true }),
    claude('claude-opus-5', 'Opus 5', 'For complex work and everyday tasks', { old: true, speeds: fast }),
    claude('claude-sonnet-4-6', 'Sonnet 4.6', 'Most efficient for simpler tasks', { old: true }),
    claude('claude-opus-5-5[1m]', 'Opus 5.5 (1M context)', 'claude-opus-5-5[1m]', { old: true }),
  ], speeds: [] };
  if (/^(phone-)?limits-models$/.test(q.get('demo') || '')) { // (the asked name: on the phone `state` is the screen behind it) // a model that needs a newer Claude Code, and the quiet line about it
    claudeModels.options.splice(5, 0, { value: 'cc-update-required-1', label: 'Opus 5.7', desc: 'Update to 2.1.400+ to use Opus 5.7', meta: 'needs Claude Code 2.1.400', disabled: true });
    claudeModels.note = 'Claude Code 2.1.400 is out, this computer has 2.1.354. New models can need it.';
  }
  const codexEfforts = [['low', 'Low', 'Fast responses with lighter reasoning'], ['medium', 'Medium', 'Balances speed and reasoning depth for everyday tasks'], ['high', 'High', 'Greater reasoning depth for complex problems'],
    ['xhigh', 'Extra high', 'Extra high reasoning depth for complex problems'], ['max', 'Max', 'Maximum reasoning depth for the hardest problems'], ['ultra', 'Ultra', 'Maximum reasoning with automatic task delegation'],
    ['persistent', 'Persistent', 'Keep working on long-running tasks']].map(([value, label, desc]) => ({ value, label, desc }));
  const gpt = (value, label, levels, speed) => ({ value, label, efforts: codexEfforts.slice(0, levels), speeds: [{ value: 'priority', label: 'Fast', desc: speed }] });
  const codexModels = { default: 'gpt-6.3-astra', defaultLabel: 'GPT-6.3-Astra', efforts: { default: 'medium', options: codexEfforts }, options: [
    gpt('gpt-6.3-astra', 'GPT-6.3-Astra', 7, '2x speed, increased usage'), gpt('gpt-6.2-astra', 'GPT-6.2-Astra', 6, '2x speed, increased usage'), gpt('gpt-6.2-sol', 'GPT-6.2-Sol', 6, '2x speed, increased usage'),
    gpt('gpt-6.1-terra', 'GPT-6.1-Terra', 6, '1.5x speed'), gpt('gpt-6.1-sol', 'GPT-6.1-Sol', 6, '2x speed, increased usage'), gpt('gpt-6-luna', 'GPT-6-Luna', 5, '1.5x speed'),
  ] };
  codexModels.speeds = codexModels.options[0].speeds;
  // Antigravity's own list and default, as its GetUserStatus named them on Dec 2, 2026 (cut to five)
  const geminiModels = { default: 'gemini-4-neon-high', defaultLabel: 'Gemini 4 Neon (High)', options: [
    { value: 'gemini-4-neon-high', label: 'Gemini 4 Neon (High)', desc: 'For most deep reasoning and complex problems' },
    { value: 'gemini-4-carbon-high', label: 'Gemini 4 Carbon (High)', desc: 'For your hardest, long-horizon tasks' },
    { value: 'gemini-4-hydrogen-high', label: 'Gemini 4 Hydrogen (High)', desc: 'For speed and efficiency in execution tasks' },
    { value: 'claude-opus-5-5-high', label: 'Claude Opus 5.5 (High)', desc: '' },
    { value: 'claude-sonnet-5-5-medium', label: 'Claude Sonnet 5.5 (Medium)', desc: '' }] };
  const usage = (five, week, extra = {}) => ({ at: now - 3 * MIN, windows: [
    { label: '5-hour', used: five, resetsAt: now + 2.2 * HOUR },
    { label: 'Weekly', used: week, resetsAt: now + 3.9 * DAY },
  ], ...extra });
  let accounts = [
    { id: 'c-main', engine: 'claude', main: true, label: 'main@example.com', signedIn: true, models: claudeModels, usage: usage(15, 78), resets: { count: 3, usable: 2, soonest: now + 40 * HOUR } }, // the row counts every reset held: 3, 2 of them usable now
    { id: 'c-tc', engine: 'claude', label: 'work@example.com', signedIn: true, models: claudeModels, usage: usage(21, 40), resets: { count: 2, usable: 0, soonest: now + 90 * DAY } }, // held, none usable this minute (just after a use): dimmed
    { id: 'c-team', engine: 'claude', label: 'team@example.com', signedIn: true, models: claudeModels,
      usage: { ...usage(93, 10), failedAt: now - MIN, failReason: 'skipped: under 0.8 GB free' } },
    { id: 'c-long', engine: 'claude', label: 'a.very.long.address.for.testing@holdings-international.example.com', signedIn: false, models: claudeModels },
    { id: 'x-main', engine: 'codex', main: true, label: 'main@example.com', signedIn: true, models: codexModels,
      usage: { at: now - 11 * MIN, windows: [{ label: '5-hour', used: 34, resetsAt: now + 4.1 * HOUR }, { label: 'Weekly', used: 12, resetsAt: now + 6 * DAY }, { label: 'Weekly (code review)', used: 3, resetsText: 'Mon 9:00 AM' }] }, resets: { count: 2, soonest: now + 4 * DAY } },
    { id: 'x-ops', engine: 'codex', label: 'ops@example.com', signedIn: true, models: codexModels, sameAs: 'main@example.com', usage: { at: now - 11 * MIN, windows: [{ label: '5-hour', used: 34, resetsAt: now + 4.1 * HOUR }, { label: 'Weekly', used: 12, resetsAt: now + 6 * DAY }] } },
    { id: 'g-main', engine: 'antigravity', main: true, label: 'main@example.com', signedIn: true, models: geminiModels,
      usage: { at: now - 20e3, source: 'antigravity', extra: 'Antigravity: the models in a group share a 5-hour and a weekly limit', windows: [
        { group: 'Gemini models', label: '5-hour', used: 62, resetsAt: now + 3.1 * HOUR }, { group: 'Gemini models', label: 'Weekly', used: 35, resetsAt: now + 6.2 * DAY },
        { group: 'Claude and GPT models', label: '5-hour', used: 0, resetsAt: now + 5 * HOUR }, { group: 'Claude and GPT models', label: 'Weekly', used: 4, resetsAt: now + 6.9 * DAY }] } },
  ];

  // ---------- browsers (the Browsers panel, Nov 30, 2026) ----------
  // Three profiles everywhere (a usual PC); the browser states get six, one in every state, with a long name.
  const B = (id, profile, st, extra = {}) => { const browser = { chrome: 'Chrome', edge: 'Edge', brave: 'Brave' }[id.split(':')[0]]; return { id, browser, profile, label: `${browser} '${profile}'`, state: st, allowed: true, paired: st !== 'new', update: false, askSites: true, sites: [], ...extra }; };
  const browserState = { note: '', codex: true, rows: /^browser/.test(state) ? [
    B('chrome:Default', 'Personal', 'connected', { sites: ['app.example.com', 'portal.example.org'] }), B('chrome:Profile 1', 'work.example.com', 'new'), B('edge:Default', 'Profile 1', 'closed', { allowed: false }),
    B('edge:Profile 2', 'Profile 2', 'new'), B('brave:Default', 'A profile with a very long name for testing the row width', 'connected', { update: true }),
    B('chrome:Profile 3', 'Side project', 'paused'),
  ] : [B('chrome:Default', 'Personal', 'connected', { sites: ['app.example.com'] }), B('chrome:Profile 1', 'work.example.com', 'new'), B('edge:Default', 'Profile 1', 'closed')] };
  const browsersNow = () => JSON.parse(JSON.stringify(browserState));
  const calls = (fn, args) => (window.__calls ||= []).push({ fn, args });

  // ---------- chats ----------
  const HOME = 'C:\\Users\\you';
  const WT = HOME + '\\code\\shop-api\\.claude\\worktrees\\calm-otter-1f2e3d';
  const S = (key, title, ago, cwd, extra = {}) => ({ key, engine: key.split(':')[0], id: key.split(':')[1], title, cwd, updated: now - ago, running: false, active: false, done: false, ...extra });
  let sessions = [
    S('claude:desk', 'Release checklist, morning run (backend first, then the web app)', 20e3, HOME + '\\code\\ops', { running: true }),
    S('mixed:demo', 'Fix the flaky upload test, then review the fix', 90e3, HOME + '\\code\\shop-api', { engines: ['claude', 'codex'] }),
    S('claude:team', 'Three failing tests, one GPT helper each', 5 * DAY, HOME + '\\code\\shop-api'),
    S('claude:long', 'Unslop the Tasmeer Multi window: one signature, springs, every state', 3 * MIN, HOME + '\\tasmeer-multi'),
    S('codex:mail', 'Fix the upload path on Windows', 12 * MIN, HOME + '\\code\\mailer', { done: true }),
    S('antigravity:voice', 'Most Powerful Gemini Model', 47 * MIN, HOME + '\\code\\ops'),
    S('dot:dot_tas', 'TAS', 25 * MIN, 'Dot', { done: state !== 'dot' && state !== 'dot-waiting' }), // a Dot in ChatGPT (Dec 11, 2026): its check-in came while you were elsewhere
    S('claude:err', 'Payments webhook deep dive, retry check', 2 * HOUR, HOME + '\\code\\ops'),
    S('claude:emoji', '\u{1F525} Notification "fetching message" fix, PR #1270', 5 * HOUR, HOME + '\\code\\web-app'),
    S('claude:longword', 'BrowserReconnectWindowAutoFillFixForTheBridgeVMCloudflareTapOnlyRunAndThenSomeMore', DAY + 2 * HOUR, WT),
    S('codex:arch', 'Old CSV import, January batch (file archived)', 3 * DAY, HOME + '\\code\\maps', { archivedFile: true }),
    S('claude:pin1', 'Status page v5', 2 * DAY, WT),
    S('codex:pin2', 'Pinned alerts on the map view', 6 * DAY, HOME + '\\code\\maps'),
    S('claude:u1', 'Profile the search query, indexes and plan', 4 * DAY, HOME + '\\code\\ops'),
    S('claude:u2', 'Fact check, 336 claims against the source data', 15 * DAY, HOME + '\\code\\ops'),
    S('claude:g1', 'Onboarding flow, three real users', 9 * HOUR, HOME + '\\code\\mailer'),
    S('codex:g2', 'Status checks: no job dropped since Nov 9', 30 * HOUR, HOME + '\\code\\web-app'),
    S('claude:g3', 'Android build: run it on the phone', 2 * DAY + HOUR, HOME + '\\code\\android-app'),
    S('antigravity:g4', 'Cache warmer, 55 entries written and read back', 3 * DAY + 5 * HOUR, HOME + '\\code\\ops', { archived: true }), // archived in Antigravity
    S('claude:g5', 'Approval hole on live', 5 * DAY, HOME + '\\code\\maps'),
    S('codex:g6', 'Slow database investigation', 7 * DAY, HOME + '\\code\\web-app'),
    S('claude:g7', 'Row menu and old account cleanup', 8 * DAY, HOME + '\\code\\web-app', { starred: true, record: true }), // starred in the Claude app
    S('claude:g8', 'Notes hand-off, verified on one record', 11 * DAY, HOME + '\\code\\web-app', { archived: true, record: true }), // archived in the Claude app
    S('codex:g9', 'Model retirement check across every app', 19 * DAY, HOME + '\\code\\ops'),
    S('claude:g10', 'Disk space on C: and the bad blocks warning', 26 * DAY, HOME),
  ];
  // limit resets (Dec 8, 2026): what Claude's and Codex's answers look like, made up (one ends within two days)
  const resetsHeld = {
    'c-main': [
      { id: 'full-reset-2611', program: 'cedar_ember', title: 'One full limit reset (November 2026)', detail: '', clears: 'Clears the 5-hour and the weekly limit', left: 1, total: 1, usableNow: true, why: '', expiresAt: now + 40 * HOUR },
      { id: 'launch-2610-fable', program: 'cedar_ember', title: 'New model launch: one Fable reset for Max, Team Premium and Enterprise Premium', detail: '', clears: 'Clears the 5-hour limit and gives back what Fable used this week', left: 1, total: 1, usableNow: true, why: '', expiresAt: now + 91 * DAY },
      { id: 'launch-2610-fable-6mo', program: 'cedar_ember', title: "New model launch: one more Fable reset at 6 months' tenure", detail: '', clears: 'Clears the 5-hour limit and gives back what Fable used this week', left: 1, total: 1, usableNow: false, why: 'cooling down after the last reset', expiresAt: now + 91 * DAY },
    ],
    'x-main': [
      { id: 'cr_1', program: 'codex', title: 'Full reset', detail: "Thanks for using Codex! You've been granted one free rate limit reset.", clears: "Clears Codex's limits", left: 1, total: 1, usableNow: true, why: '', expiresAt: now + 4 * DAY },
      { id: 'cr_2', program: 'codex', title: 'Full reset', detail: "Thanks for using Codex! You've been granted one free rate limit reset.", clears: "Clears Codex's limits", left: 1, total: 1, usableNow: true, why: '', expiresAt: now + 18 * DAY },
    ],
  };
  const org = {
    meta: { 'claude:long': { star: true }, 'claude:emoji': { star: true }, 'codex:g6': { archived: true } },
    folders: [{ id: 'f1', name: 'Research', order: ['claude:u1', 'claude:u2'] }],
    pinOrder: ['claude:pin1', 'codex:pin2'],
    theme: q.get('theme') || 'dark', readAloud: false, chrome: true, sideWidth: 300, sideHidden: state === 'hidden',
    // auto-switch (Dec 7, 2026): main@ moves at 10% of its 5-hour, to work@
    autoSwitch: { on: true, rules: { 'c-main': { fiveHour: 10, weekly: 2, to: 'c-tc' } }, range: { fiveHour: [0, 50], weekly: [0, 25] }, defaults: { fiveHour: 2, weekly: 2, to: 'any' } },
  };
  let collapsed = state === 'tucked' ? { __accounts: true } : /^(wt-|needs|cont-)/.test(state) ? { __accounts: true, __browsers: true, __pinned: true } : {}; // the worktree states tuck the panels away so the list has room
  if (/^(dnd|dnd-test|reorder|reorder-test|side-test|side-idle)$/.test(state)) { org.pinOrder = []; org.folders = []; } // a list with nothing pinned and no folders

  const tools = (list, from, step) => list.map(([name, detail], i) => ({ role: 'tool', name, detail, ts: iso(from - i * step) }));
  const md = [
    '### What changed',
    '',
    'The window now has **one signature**: the seat token, an account\'s own colour with a ring that shows how much of its 5-hour limit is left.',
    '',
    '1. Engine marks differ by shape as well as colour: a filled square for Claude, a hollow one for Codex, a diamond for Gemini.',
    '2. Every chat row is one line: mark, title, star, time.',
    '3. The ring sweeps when usage changes (0.50 s, no bounce).',
    '',
    '| Item | Before | After | Change |',
    '|---|---|---|---|',
    '| CSS lines | 353 | 412 | +16.7% |',
    '| Loops at rest | 4 | 0 | -100% |',
    '| Monthly cost | $1,250,000.00 | $1,187,500.00 | -5% |',
    '| Cold start | 2.5 s | 2.4 s | -0.1 s |',
    '',
    'The longest word a model will ever write: Pneumonoultramicroscopicsilicovolcanoconiosis_and_then_some_more_characters_with_no_break_at_all',
    '',
    'See [app.css](file:///C:/Users/you/tasmeer-multi/src/app.css) and `src/ui/token.js`, or the talk at https://developer.apple.com/videos/play/wwdc2023/10158/',
    '',
    '```js',
    'const s = new Spring(0, { duration: 0.5, bounce: 0.18 });',
    's.to(300, performance.now() / 1000); // aim somewhere new, from wherever it is now, keeping its speed',
    '```',
    '',
    '> Restraint makes the alive parts visible.',
  ].join('\n');
  const THINK = [
    'The brief is to unslop it without removing anything. So first a count: where are the glows, the pills, the gradients, the emoji standing in for icons? Then the one thing that should carry the identity.',
    '',
    'Who is answering matters most in this app: the same chat can be answered by any account. So the signature should be about the seat: an account token with its own colour and a ring for its 5-hour limit.',
    '',
    'Motion: springs for anything that can be interrupted, nothing that loops at rest. Check every state with hard content: long emails, a title that runs on, emoji first, a failed usage check.',
  ].join('\n');
  // a chat using your own browser (the README's picture; made-up supplier portal)
  if (state === 'browser-chat' || state === 'browser-ask') sessions.unshift(S('claude:web', 'Has the supplier shipped order 4471?', 70e3, [HOME, 'code', 'shop-api'].join(String.fromCharCode(92))));
  const chats = {
    'claude:web': [
      { role: 'user', text: 'has the supplier shipped order 4471 yet? their portal is open in my Chrome, I am signed in', ts: iso(3 * MIN), via: 'Tasmeer Multi' },
      { role: 'thinking', text: 'The portal is in Chrome. List the browsers, open the orders page, find 4471 and read its status.', ts: iso(2.95 * MIN) },
      ...tools([
        ['List browsers', ''], ['Open page', 'https://portal.example.com/orders'], ['Read page', ''], ['Type', '4471'],
        ['Press keys', 'Enter'], ['Click', 'element 12'], ['Read page', ''], ['Screenshot', ''],
      ], 2.9 * MIN, 11e3),
      { role: 'assistant', text: 'Yes. Order **4471** shipped on Nov 28 by ground freight, tracking `1Z 999 AA1 01 2345 6784`, and the portal expects it on Dec 3. The order is open in a new tab in your Chrome, in the "Tasmeer Multi" group.', ts: iso(70e3), model: 'claude-opus-5-5' },
    ],
    'claude:long': [
      { role: 'user', text: 'Make the UI feel designed (inspiration attached), without removing any feature: /unslop-ui it.', ts: iso(52 * MIN), via: 'Tasmeer Multi' },
      { role: 'assistant', text: 'Starting with an audit: before photos in dark and light, then a count of the slop.', ts: iso(51.5 * MIN), model: 'claude-opus-5-5' },
      { role: 'thinking', text: THINK, ts: iso(51.4 * MIN) },
      ...tools([
        ['Read', HOME + '\\tasmeer-multi\\src\\app.css'], ['Grep', 'box-shadow|gradient|border-radius: 999px'], ['Bash', 'node tools/audit.cjs > tools/audit-before.txt'],
        ['Read', HOME + '\\.claude\\skills\\unslop-ui\\references\\numbers.md'], ['Bash', 'node tools/sample-colors.cjs "' + HOME + '\\Pictures\\Screenshots\\Screenshot 2026-11-24 021455.png" 40,40 220,300 640,700'],
        ['Write', HOME + '\\tasmeer-multi\\DESIGN.md'], ['Write', HOME + '\\tasmeer-multi\\src\\ui\\spring.js'], ['Write', HOME + '\\tasmeer-multi\\src\\ui\\token.js'],
        ['Edit', HOME + '\\tasmeer-multi\\src\\app.html'], ['Bash', 'node tools/contrast.cjs'], ['Write', HOME + '\\tasmeer-multi\\src\\app.css'], ['Write', HOME + '\\tasmeer-multi\\src\\app.js'],
      ], 51 * MIN, 80e3),
      { role: 'assistant', text: md, ts: iso(35 * MIN), model: 'claude-opus-5-5' },
      { role: 'model', model: 'claude-opus-5-5', effort: 'xhigh' },
      { role: 'note', text: 'Continued with work@example.com', ts: iso(30 * MIN) },
      { role: 'user', text: 'ok and the done dot, does it keep pulsing?\nit should stop after a couple of times\n\nalso check the light theme', ts: iso(29 * MIN), via: 'Orca' },
      { role: 'tool', name: 'Bash', detail: 'node tools/audit.cjs > tools/audit-after.txt && node tools/contrast.cjs', ts: iso(28.6 * MIN) },
      { role: 'assistant', text: 'It pulses twice, 600 ms each, then rests. Light theme contrast passes AA everywhere; the lowest pair is muted text on the sidebar at 4.8:1.', ts: iso(28 * MIN), model: 'claude-opus-5-5' },
      { role: 'user', text: '\u{1F389} emoji first, then a link that never ends: https://claude.ai/code/artifact/0123456789abcdef0123456789abcdef?with=a&very=long&query=string&that=keeps&going=on&and=on', ts: iso(4 * MIN), via: 'Tasmeer Multi' },
      { role: 'thinking', text: 'The bubble is capped at 80% of the column and breaks anywhere, so a link that never ends wraps inside it. Check the light theme too before saying it is done.', ts: iso(3.6 * MIN) },
      { role: 'assistant', text: 'Done. Long links break inside your bubble instead of pushing it wider.', ts: iso(3 * MIN), model: 'claude-opus-5-5' },
    ],
    'claude:desk': [
      { role: 'user', text: 'what is waiting on the reviewers today', ts: iso(44 * MIN), via: 'Tasmeer Multi' },
      ...tools([['Read', 'reviews since Nov 23, 9:00 AM'], ['Bash', 'node scripts/orphan-sweep.cjs'], ['Read', 'CI status for 14 PRs']], 43.8 * MIN, 50e3),
      { role: 'assistant', text: 'Three reviewers have open asks: two re-reviews and one approval waiting on a fix.', ts: iso(40 * MIN), model: 'claude-opus-5-5' },
      // the run going on now (started 31 minutes ago)
      { role: 'user', text: '/release-desk run this end to end', ts: iso(31 * MIN - 2000), via: 'Tasmeer Multi' },
      { role: 'thinking', text: 'Dana is out today, so Lee covers the release. Read the review comments first, then the 17 open PRs, then draft.', ts: iso(30.9 * MIN) },
      ...tools([['Read', HOME + '\\code\\ops\\release\\playbook.md'], ['Bash', 'node scripts/changes-since.cjs --since "Nov 23, 9:00 AM"'], ['Grep', 'TODO|FIXME|breaking change'], ['Read', 'CI status for 17 PRs']], 30.8 * MIN, 40e3),
      { role: 'assistant', text: '17 open PRs; 3 ship this week. Checking each one\'s last review now.', ts: iso(26 * MIN), model: 'claude-opus-5-5' },
      { role: 'relay', kind: 'send', to: 'claude:g1', text: 'When you finish the onboarding review, list the PRs that have no reviewer yet, with the PR number and the author.', reportBack: true, ts: iso(12 * MIN), id: 'rl-1' },
      ...tools([['Grep', '"reviewer" in PRs since Nov 20'], ['Read', 'PR 3184 description']], 11 * MIN, 30e3),
      { role: 'tool', name: 'Bash', detail: 'node scripts/orphan-sweep.cjs --prs 17 --since "Nov 23, 9:00 AM"', ts: iso(47e3), id: 'run-1' },
    ],
    'claude:team': [
      { role: 'user', text: 'run the test suite on main', ts: iso(9 * MIN), via: 'Tasmeer Multi' },
      ...tools([['Bash', 'npm test 2>&1 | tail -40']], 8.9 * MIN, 20e3),
      { role: 'assistant', text: '3 of 214 tests fail on main: `upload`, `avatar` and `banner`. Each one fails in its own file.', ts: iso(8 * MIN), model: 'claude-opus-5-5' },
      { role: 'user', text: 'Give each failing test to its own GPT helper at the same time, then check their fixes and run the whole suite again.', ts: iso(2.3 * MIN), via: 'Tasmeer Multi' },
      { role: 'thinking', text: 'Three failures in three different files, so the fixes cannot collide. One task each, in a single run_agent call so the helpers work side by side.', ts: iso(2.25 * MIN) },
      { role: 'tool', name: 'Read', detail: HOME + '\\code\\shop-api\\test\\banner.test.js', ts: iso(2.1 * MIN), id: 'tm-2' },
      { role: 'tool', name: 'mcp__tasmeer_multi__run_agent', detail: '3 tasks: Fix the failing upload test (test/upload.test.js) and say what caused it | Fix the failing avatar test (test/avatar.test.js) and say what caused it | Fix the failing promo banner test (test/banner.test.js) and say what caused it', ts: iso(80e3), id: 'run-h' },
    ],
    'mixed:demo': [
      { role: 'user', text: 'The upload test fails about one run in five. Find out why and fix it.', ts: iso(26 * MIN), via: 'Tasmeer Multi' },
      { role: 'thinking', text: 'A test that fails one run in five usually races something. Read the test first, then the upload handler.', ts: iso(25.9 * MIN), who: { engine: 'claude', account: 'main@example.com', model: 'claude-opus-5-5' } },
      { role: 'tool', name: 'Read', detail: HOME + '\\code\\shop-api\\test\\upload.test.js', ts: iso(25.8 * MIN), who: { engine: 'claude', account: 'main@example.com', model: 'claude-opus-5-5' } },
      { role: 'tool', name: 'Bash', detail: 'npm test -- upload --repeat 20', ts: iso(25 * MIN), who: { engine: 'claude', account: 'main@example.com', model: 'claude-opus-5-5' } },
      { role: 'tool', name: 'Edit', detail: HOME + '\\code\\shop-api\\src\\upload.js', ts: iso(22 * MIN), who: { engine: 'claude', account: 'main@example.com', model: 'claude-opus-5-5' } },
      { role: 'assistant', text: 'The test read the file before the write had finished. `saveUpload` now waits for the stream to close; 20 runs in a row pass.', ts: iso(21 * MIN), model: 'claude-opus-5-5', who: { engine: 'claude', account: 'main@example.com', model: 'claude-opus-5-5' } },
      { role: 'user', text: 'GPT, review that fix. Anything Claude missed?', ts: iso(12 * MIN), via: 'Tasmeer Multi', caughtUp: true },
      { role: 'tool', name: 'shell', detail: 'git diff src/upload.js', ts: iso(11.8 * MIN), who: { engine: 'codex', account: 'main@example.com', model: 'gpt-5.5' } },
      { role: 'tool', name: 'shell', detail: 'rg "saveUpload" src test', ts: iso(11.5 * MIN), who: { engine: 'codex', account: 'main@example.com', model: 'gpt-5.5' } },
      { role: 'assistant', text: 'The fix is right for uploads, but `saveAvatar` has the same race: it also reads before the stream closes. Same one-line change there.', ts: iso(10 * MIN), who: { engine: 'codex', account: 'main@example.com', model: 'gpt-5.5' } },
      { role: 'user', text: 'Claude, apply that to saveAvatar too.', ts: iso(3 * MIN), via: 'Tasmeer Multi', caughtUp: true },
      { role: 'tool', name: 'Edit', detail: HOME + '\\code\\shop-api\\src\\avatar.js', ts: iso(2.6 * MIN), who: { engine: 'claude', account: 'work@example.com', model: 'claude-opus-5-5' } },
      { role: 'assistant', text: 'Done: `saveAvatar` waits for the stream too, and the avatar tests pass 20 times in a row.', ts: iso(90e3), model: 'claude-opus-5-5', who: { engine: 'claude', account: 'work@example.com', model: 'claude-opus-5-5' } },
    ],
    'claude:g1': [
      { role: 'user', text: 'review the three real sign-ups from this morning and tell me what broke', ts: iso(30 * MIN), via: 'Tasmeer Multi' },
      ...tools([['Read', 'sign-ups 641, 642, 645'], ['Bash', 'node scripts/signup-check.cjs --since 9:00']], 29 * MIN, 60e3),
      { role: 'assistant', text: 'All three accounts were created and saved; one invite link opened the sign-in page blank.', ts: iso(26 * MIN), model: 'claude-opus-5-5' },
      { role: 'user', text: '[Tasmeer Multi: message from the chat "Release checklist, morning run (backend first, then the web app)" (claude:desk). Your final reply goes back to it automatically when you finish.]\n\nWhen you finish the onboarding review, list the PRs that have no reviewer yet, with the PR number and the author.', ts: iso(12 * MIN), via: 'headless (Tasmeer Multi or a script)' },
      { role: 'thinking', text: 'Two PRs have no reviewer. Name them with their authors.', ts: iso(11.8 * MIN) },
      { role: 'tool', name: 'mcp__tasmeer_multi__read_chat', detail: 'claude:desk', ts: iso(11.7 * MIN) },
      { role: 'assistant', text: 'Two PRs have no reviewer yet: **#3184** (Dana) and **#3181** (Lee).', ts: iso(11 * MIN), model: 'claude-opus-5-5' },
      { role: 'user', text: 'ok, ask the mailer chat to build the two-recipient fix, and start a new chat for the time zone research', ts: iso(9 * MIN), via: 'Tasmeer Multi' },
      { role: 'relay', kind: 'send', to: 'codex:mail', text: 'Three asks came in from the team: keep both recipients when one record has two addresses, show the sign-in page and return to the page you were on, and let staff open attachments without a second sign-in. Build them, test with made-up data, and give me a short status.', reportBack: true, ts: iso(8.8 * MIN) },
      { role: 'relay', kind: 'start', to: 'Time zone research', text: 'Research how the scheduler should store time zones: UTC in the database, each user zone on screen, and what happens when the clocks change.', reportBack: true, ts: iso(8.6 * MIN) },
      { role: 'assistant', text: 'Sent to the mailer chat and started "Time zone research". Their replies come back here when they finish.', ts: iso(8.5 * MIN), model: 'claude-opus-5-5' },
      { role: 'user', text: '[Tasmeer Multi: reply from the chat "Fix the upload path on Windows" (codex:mail) to your message "Three asks came in from the team"]\n\nBuilt all three: the sync keeps both recipients, the sign-in page returns to where you were, and staff access checks the user, the record and the file. Tests pass with made-up data.', ts: iso(2 * MIN), via: 'headless (Tasmeer Multi or a script)' },
      { role: 'assistant', text: 'The mailer chat finished all three and its tests pass. Want me to draft the release note?', ts: iso(1.5 * MIN), model: 'claude-opus-5-5' },
    ],
    'claude:err': [
      { role: 'user', text: 'check whether the August contract renewal was signed', ts: iso(2 * HOUR + 3 * MIN), via: 'Tasmeer Multi' },
      { role: 'assistant', text: 'The renewal in the shared folder has their signature but not ours yet.', ts: iso(2 * HOUR), model: 'claude-opus-5-5' },
    ],
    'dot:dot_tas': [
      { role: 'assistant', text: 'Good morning. **Two** things today: the dentist moved to **3:30 PM** (they emailed at 7:12 AM), and the electricity bill of **$1,099.40** is due Friday. Want me to put both on your calendar? [Bill](https://example.com/billing/statements/2026-12/account-000123456789/statement.pdf)', ts: iso(26 * HOUR), id: 'm1', own: true },
      { role: 'user', text: 'yes, both. and remind me an hour before the dentist', ts: iso(25 * HOUR + 50 * MIN), id: 'm2' },
      { role: 'assistant', text: 'Done:\n\n- **Dentist**, Thursday 3:30 PM, reminder at 2:30 PM\n- **Electricity bill**, Friday, $1,099.40\n\nI will check the bill was paid on Saturday morning.', ts: iso(25 * HOUR + 48 * MIN), id: 'm3', own: true },
      { role: 'assistant', text: 'Here is the statement you asked about last week.\n\n(1 attachment: open it in ChatGPT to see it)', ts: iso(3 * HOUR), id: 'm4', own: true },
      { role: 'assistant', text: 'Check-in: your 6 PM flight to Lahore is now 7:05 PM (PK-308). Leave home by 4:45 PM instead of 3:30 PM. Supercalifragilisticexpialidociousgateinformationchangednoticeupdate.', ts: iso(25 * MIN), id: 'm5', own: true },
    ],
    'antigravity:voice': [
      { role: 'note', text: 'Started voice chat', ts: iso(95 * MIN) },
      { role: 'user', text: 'Can you check why the Gemini chat names are not syncing?', via: 'voice (spoken)', ts: iso(94 * MIN) },
      { role: 'note', voice: true, text: 'Voice replied: "Sure. The names live in a separate summaries file, so I will read that first, then the renames."', ts: iso(93.5 * MIN) },
      { role: 'tool', name: 'view_file', detail: HOME + '\\.gemini\\antigravity\\conversations\\conversation_summaries.db' },
      { role: 'tool', name: 'grep_search', detail: 'title: in annotations\\*.pbtxt' },
      { role: 'tool', name: 'run_command', detail: 'node agy-read.cjs --list' },
      { role: 'assistant', text: 'The titles come from **conversation_summaries.db**; renames are kept in `annotations/<id>.pbtxt`, so the app reads both.', ts: iso(90 * MIN), model: 'Gemini 4 Carbon (High)' },
      { role: 'note', text: 'Stopped voice chat, 47m 23s', ts: iso(47 * MIN) },
    ],
  };
  // "sent-files": messages with files attached show the files (pictures whole, other files as cards). The
  // pictures are this project's own README pictures, so the demo shows real images without any user data.
  if (state === 'sent-files' || state === 'files-test' || state === 'viewer-test' || state === 'viewer') {
    const REPO = decodeURIComponent(location.pathname.replace(/^\//, '')).replace(/\/src\/app\.html$/, '').replace(/\//g, '\\');
    chats['claude:long'].push(
      { role: 'user', text: 'Why is the bar for the team account red, and does the renewal change our limits?\n\nAttached files (open from these paths):\n- ' + REPO + '\\docs\\pick-who-answers.png\n- ' + HOME + '\\Downloads\\Vendor agreement - Acme Hosting - signed renewal (August).pdf', ts: iso(3 * MIN), via: 'Tasmeer Multi' },
      { role: 'assistant', text: 'Red means under 10% of its 5-hour window is left: team@example.com is at 7%, back at 100% in 2h 11m. The renewal is for hosting only; it does not touch the model limits.', ts: iso(2.6 * MIN), model: 'claude-opus-5-5' },
      { role: 'user', text: 'Look at the attached file.\n\nAttached file (open from these paths):\n- ' + REPO + '\\docs\\usage.png', ts: iso(70e3), via: 'Tasmeer Multi' },
      { role: 'assistant', text: 'That is the account list: the second Codex account is flagged because its numbers match the first one exactly.', ts: iso(40e3), model: 'claude-opus-5-5' },
    );
  }
  const older = [
    { role: 'user', text: 'first, read the screenshot I attached', ts: iso(70 * MIN), via: 'Tasmeer Multi' },
    { role: 'assistant', text: 'It is an Antigravity window: a dark canvas, a quiet sidebar, and one composer box with the model picker inside.', ts: iso(69 * MIN), model: 'claude-opus-5-5' },
  ];
  const lives = {
    'claude:desk': { user: '/release-desk run this end to end', text: '', thinking: '', phase: 'tool', account: 'work@example.com', error: null, suggest: null, startedAt: now - 31 * MIN, steps: 112, subSteps: 0, sub: null,
      step: { name: 'Bash', detail: 'node scripts/orphan-sweep.cjs --prs 17 --since "Nov 23, 9:00 AM"', id: 'run-1', at: now - 47e3 },
      running: [{ name: 'Bash', detail: 'node scripts/orphan-sweep.cjs --prs 17 --since "Nov 23, 9:00 AM" --out C:\\Users\\you\\code\\ops\\release\\sweep-2026-11-24.json', id: 'run-1', at: now - 47e3 }] },
    'claude:err': { user: null, text: '', tools: [], account: 'team@example.com', done: true, suggest: { accountId: 'c-tc', name: 'work@example.com' },
      error: 'Claude usage limit reached. Your limit resets at 4:30 PM (Europe/London). Switch to another account to keep going in this same chat.' },
  };
  // auto-switch (Dec 6, 2026): moved off an account with 2% left before the message went; and moved after a limit hit partway
  if (state === 'moved') lives['claude:desk'].moved = { from: 'team.second.account.with.a.long.name@example-company.com', to: 'work@example.com', why: 'low', window: 'Weekly', left: 2, resetsAt: now + 17.5 * HOUR, resent: false };
  if (state === 'moved-limit') Object.assign(lives['claude:err'], { suggest: null, error: "You've hit your limit · resets 4pm (Europe/London)",
    moved: { from: 'team@example.com', to: 'work@example.com', why: 'limit', window: '', left: 0, resetsAt: 0, resent: false } });
  if (state === 'run-think') Object.assign(lives['claude:desk'], { phase: 'thinking', running: [], thinking: 'The sweep found 2 PRs with no reviewer. Before drafting anything, check whether Dana already picked up #3184: read the review log for Nov 23 first, then the PR, then decide whether the nudge goes to Dana or to Lee.' });
  if (state === 'helpers') {
    Object.assign(sessions.find((x) => x.key === 'claude:team'), { running: true, updated: now - 5e3 });
    lives['claude:team'] = { user: 'Give each failing test to its own GPT helper at the same time, then check their fixes and run the whole suite again.', text: '', thinking: '', phase: 'tool', account: 'main@example.com', engine: 'claude', error: null, suggest: null,
      startedAt: now - 2.3 * MIN, steps: 3, subSteps: 0, sub: null,
      helpers: [
        { who: 'GPT 1/3', task: 'Fix the failing upload test (test/upload.test.js) and say what caused it', step: '', detail: '', steps: 4, done: true, error: false },
        { who: 'GPT 2/3', task: 'Fix the failing avatar test (test/avatar.test.js) and say what caused it', step: 'Shell', detail: 'npm test -- test/avatar.test.js --repeat 20', steps: 3, done: false, error: false },
        { who: 'GPT 3/3', task: 'Fix the failing promo banner test (test/banner.test.js) and say what caused it', step: 'Edit', detail: 'src/banner.js', steps: 2, done: false, error: false },
      ],
      step: { name: 'mcp__tasmeer_multi__run_agent', detail: '3 tasks: Fix the failing upload test (test/upload.test.js) and say what caused it | Fix the failing avatar test (test/avatar.test.js) and say what caused it | Fix the failing promo banner test (test/banner.test.js) and say what caused it', id: 'run-h', at: now - 80e3 },
      running: [{ name: 'mcp__tasmeer_multi__run_agent', detail: '3 tasks: Fix the failing upload test (test/upload.test.js) and say what caused it | Fix the failing avatar test (test/avatar.test.js) and say what caused it | Fix the failing promo banner test (test/banner.test.js) and say what caused it', id: 'run-h', at: now - 80e3 }] };
  }
  if (state === 'run-agent') Object.assign(lives['claude:desk'], { phase: 'tool', running: [{ name: 'Agent', detail: 'Check the 17 PRs for review comments nobody answered', id: 'run-1', at: now - 3 * MIN - 12e3 }], sub: { name: 'Grep', detail: '"changes requested" in reviews since Nov 20', id: 'sub-9' }, subSteps: 23 });
  // helper agents Claude started in the background (Dec 1, 2026): 'agents' = a run going with three working and one
  // just finished; 'agents-after' = the turn is over, two still working and one done a few seconds ago
  const bgAgent = (id, desc, ago) => [{ role: 'tool', name: 'Agent', detail: desc, ts: iso(ago), id, agent: { desc, type: 'general-purpose', name: '', bg: false } },
    { role: 'model', ts: iso(ago - 1e3), agentResult: { toolUseId: id, status: 'async_launched', agentId: 'aid-' + id, error: false } }]; // as Claude Code writes it: no run_in_background in the call
  const bgDone = (id, status, ago) => ({ role: 'note', text: 'Agent finished', ts: iso(ago), task: true, toolUseId: id, taskId: 'aid-' + id, status });
  // what the main process would say of each agent's log (agent-liveness): { procAlive, files: { agentId: ms | null } }
  let agentLive = { procAlive: true, files: {} };
  // what the chat's own process says each helper is doing (the 'agent-live' event, as main.js sends it): ag-3 has no live data on purpose
  let agentTasks = null; let agentsOn = null;
  const liveTask = (id, description, toolUses, tokens) => ({ id: 'aid-' + id, toolUseId: id, type: 'local_agent', description, lastTool: 'Bash', toolUses, tokens, ms: toolUses * 4000, status: '' });
  if (state === 'agents') {
    chats['claude:desk'].push(...bgAgent('ag-1', 'Review Task 9: upload retry', 2 * MIN), ...bgAgent('ag-2', 'Review Task 10: avatar crop and the banner', 100e3), ...bgAgent('ag-3', 'Check the 17 PRs for review comments nobody answered', 95e3), ...bgAgent('ag-4', 'Write the release notes draft', 90e3), bgDone('ag-4', 'failed', 15e3));
    Object.assign(lives['claude:desk'], { startedAt: now - (2 * MIN + 14e3), steps: 7, phase: 'tool', running: [{ name: 'Bash', detail: 'npm test -- --runInBand', id: 'run-1', at: now - 47e3 }] });
    agentsOn = { key: 'claude:desk', n: 3 };
    agentTasks = { key: 'claude:desk', tasks: [liveTask('ag-1', 'Running npm test -- test/upload.test.js --repeat 20', 5, 31200), liveTask('ag-2', 'Editing src/avatar-crop.js and the banner stylesheet and then rerunning every one of the affected tests', 3, 22800)] };
  }
  if (state === 'agents-after') {
    chats['claude:long'].push(...bgAgent('ag-1', 'Review Task 9: upload retry', 5 * MIN), ...bgAgent('ag-2', 'Review Task 10: avatar crop and the banner', 4 * MIN), ...bgAgent('ag-3', 'Check the 17 PRs for review comments nobody answered', 3 * MIN), bgDone('ag-3', 'completed', 12e3));
    agentLive = { procAlive: false, files: { 'aid-ag-1': now - 4e3, 'aid-ag-2': now - 9e3 } };
    agentsOn = { key: 'claude:long', n: 2 };
    agentTasks = { key: 'claude:long', tasks: [liveTask('ag-1', 'Running Sleep for 30 seconds', 4, 18579), liveTask('ag-2', 'Reading test/banner.test.js', 1, 9200)] };
  }
  if (state === 'agents-quiet') { // one agent working, one that nobody has heard from for 25 minutes, one done
    chats['claude:long'].push(...bgAgent('ag-1', 'Review Task 9: upload retry', 40 * MIN), ...bgAgent('ag-2', 'Review Task 10: avatar crop and the banner', 4 * MIN), ...bgAgent('ag-3', 'Check the 17 PRs for review comments nobody answered', 3 * MIN), bgDone('ag-3', 'completed', 12e3));
    agentLive = { procAlive: false, files: { 'aid-ag-1': now - 25 * MIN, 'aid-ag-2': now - 3e3 } };
    agentsOn = { key: 'claude:long', n: 1 };
  }
  if (agentsOn) Object.assign(sessions.find((x) => x.key === agentsOn.key), { agents: agentsOn.n });
  // messages waiting for a chat to be free (yours, and another chat's)
  const queues = state === 'chat-working' || state === 'comp-busy' || state === 'now' || state === 'run-think' || state === 'run-agent' ? { 'claude:desk': [
    { id: 'q-you', text: 'also add the release date to the page', by: 'you', from: null, at: now - 2 * MIN },
    { id: 'q-chat', text: '[Tasmeer Multi: message from the chat "Onboarding flow, three real users" (claude:g1). To answer it, use send_message to "claude:g1".]\n\nWhen the run is done, say who gets the #3184 nudge.', by: 'chat', from: { key: 'claude:g1', title: 'Onboarding flow, three real users' }, at: now - MIN },
  ] } : {};
  // what a run can ask you (the 'ask', 'perm' and 'plan' states), on the long chat
  const ASKS = {
    ask: { id: 'q-demo', kind: 'question', tool: 'AskUserQuestion', input: { questions: [
      { question: 'Which PRs should the run cover today?', header: 'Scope', multiSelect: true, options: [
        { label: 'All 17 open PRs', description: 'Every PR on the release board' },
        { label: 'Only the 3 shipping this week', description: '#3170, #3176 and #3184' },
        { label: 'Only PRs with a reply waiting', description: 'Where a reviewer or the CI wrote last and nobody answered yet' }] },
      { question: 'When the page is ready, should I post it in the team channel, or hold it so you can check it first?', header: 'Posting', multiSelect: false, options: [
        { label: 'Hold it for me', description: 'Save the page, show it here, post nothing' },
        { label: 'Post it in the channel', description: 'Post the link in the team channel as you' }] },
    ] } },
    perm: { id: 'p-demo', kind: 'permission', tool: 'Bash', detail: 'git push origin feature/upload-path --force-with-lease', input: { command: 'git push origin feature/upload-path --force-with-lease', description: 'Push the rebased branch' } },
    plan: { id: 'pl-demo', kind: 'plan', tool: 'ExitPlanMode', input: { plan: '### Plan\n\n1. Read the 17 open PRs and their last comments (reviews, CI, chat).\n2. Mark each one: waiting on us, waiting on them, or done.\n3. Draft the follow-ups the authors would send; **send nothing**.\n4. Rebuild the page and show it here for your check.\n\nRisks: two PRs have no reviewer, so their rows say so instead of guessing.' } },
  };
  if (ASKS[state]) {
    lives['claude:long'] = { user: null, text: '', tools: [], account: 'main@example.com', error: null, suggest: null, startedAt: now - 4 * MIN, steps: 9, step: null, ask: ASKS[state] };
    sessions.find((x) => x.key === 'claude:long').asking = true;
  }
  // the first time a chat wants a site in your browser: the ask card (the README's picture), after the chat listed the browsers
  if (state === 'browser-ask') {
    chats['claude:web'] = chats['claude:web'].slice(0, 1);
    lives['claude:web'] = { user: null, text: '', thinking: '', phase: 'tool', running: [], sub: null, subSteps: 0, tools: [], account: 'main@example.com', error: null, suggest: null, startedAt: now - 9e3, steps: 1, step: null,
      ask: { id: 'site-demo', kind: 'site', site: 'portal.example.com', label: "Chrome 'Personal'", who: 'Claude', input: {}, detail: '', tool: 'Site' } };
    sessions.find((x) => x.key === 'claude:web').asking = true;
  }
  if (state === 'files') chats['claude:long'].push(
    { role: 'user', text: '/release-desk run this end to end', ts: iso(2.5 * MIN), via: 'Tasmeer Multi' },
    { role: 'tool', name: 'Bash', detail: 'node scripts/orphan-sweep.cjs --prs 17', ts: iso(2.4 * MIN) },
    { role: 'ask', questions: [{ question: 'When the page is ready, should I post it in the team channel, or hold it so you can check it first?', header: 'Posting', options: ['Hold it for me', 'Post it in the channel'] }], ts: iso(2.2 * MIN) },
    { role: 'answered', pairs: [['When the page is ready, should I post it in the team channel, or hold it so you can check it first?', 'Hold it for me']], ts: iso(2 * MIN) },
    { role: 'plan', text: ASKS.plan.input.plan, ts: iso(1.8 * MIN) },
    { role: 'files', files: ['C:\\Users\\you\\tasmeer-multi\\tools\\shots\\before-after.png', 'C:\\Users\\you\\tasmeer-multi\\DESIGN.md', 'C:\\Users\\you\\code\\ops\\release\\runs\\2026-11-24\\Release desk, Nov 24 (17 PRs, 10 open rows, 2 due Tuesday).html'], caption: 'The release page, the before and after, and the design notes', ts: iso(1.2 * MIN) },
    { role: 'assistant', text: 'Saved and shown above. Publishing the page link has to happen in the Claude app.', ts: iso(MIN), model: 'claude-opus-5-5' },
  );
  // a worktree for each chat (Dec 18, 2026): the new-chat switch, chats with a branch tag (one whose folder was removed), and
  // "Needs you": two chats with something open (a question, a permission), a plan, and two stopped by a usage limit
  const WTD = HOME + '\\code\\shop-api\\.claude\\worktrees\\';
  const wtOf = (slug, gone) => ({ branch: 'tm/' + slug, slug, path: WTD + slug, gone: !!gone, ref: gone ? 'refs/tasmeer/removed/' + slug : '', note: '', back: gone ? 'git worktree add "' + WTD + slug + '" tm/' + slug : '' });
  if (/^wt-/.test(state)) {
    sessions.unshift(
      S('claude:wt1', 'Add a dark mode switch to the settings page', 8 * MIN, WTD + 'add-a-dark-mode-3f2a91', { wt: wtOf('add-a-dark-mode-3f2a91') }),
      S('claude:wt2', 'Fix the login bug where the code is asked twice', 3 * HOUR, WTD + 'fix-the-login-bug-c0ffee', { wt: wtOf('fix-the-login-bug-c0ffee', true) }),
      S('mixed:wt3', 'Rework the whole notification pipeline and then some more words that go on', 5 * HOUR, WTD + 'rework-the-whole-9a8b7c', { engines: ['claude'], wt: wtOf('rework-the-whole-notification-pipeline-9a8b7c') }),
    );
    chats['claude:wt2'] = [
      { role: 'user', text: 'The login code is asked twice after a password reset. Find out why and fix it.', ts: iso(3.2 * HOUR), via: 'Tasmeer Multi' },
      { role: 'assistant', text: 'Found it: the reset flow sets the "needs code" flag twice. Fixed in `auth/reset.js` and added a test. The work is committed on this branch.', ts: iso(3 * HOUR), model: 'claude-opus-5-5' },
    ];
    chats['claude:wt1'] = [{ role: 'user', text: 'Add a dark mode switch to the settings page.', ts: iso(10 * MIN), via: 'Tasmeer Multi' }, { role: 'assistant', text: 'Added the switch and saved the choice. Look at it on port 5120.', ts: iso(8 * MIN), model: 'claude-opus-5-5' }];
  }
  if (state === 'needs') {
    const sx = (k) => sessions.find((x) => x.key === k);
    Object.assign(sx('claude:desk'), { asking: true, askKind: 'question' }); Object.assign(sx('mixed:demo'), { asking: true, askKind: 'permission' });
    Object.assign(sx('claude:team'), { asking: true, askKind: 'plan' }); Object.assign(sx('claude:err'), { limited: true });
    Object.assign(sx('claude:g1'), { limited: true });
  }
  if (/^cont-/.test(state)) { // Continue at reset (Dec 18, 2026): chats a limit stopped with no account to move to
    const sx = (k) => sessions.find((x) => x.key === k);
    Object.assign(sx('claude:err'), { limited: true, cont: state === 'cont-on' || state === 'cont-test-on' ? { on: true, at: now + 1.4 * HOUR + 60e3, canOffer: true } : { on: false, at: 0, canOffer: true } });
    Object.assign(sx('claude:g1'), { limited: true, cont: { on: true, at: state === 'cont-unknown' ? 0 : now + 28 * HOUR, canOffer: true } });
    Object.assign(sx('claude:desk'), { limited: true });
  }
  if (state === 'sched-chat') { // a message a schedule sent, and what the app did when nobody answered (Dec 18, 2026)
    chats['claude:long'].push(
      { role: 'user', text: '[Tasmeer Multi: Scheduled: Morning check]\n\nRun the test suite and tell me what is red. If something needs a permission, ask.', ts: iso(26 * MIN) },
      { role: 'tool', name: 'Bash', detail: 'npm test', ts: iso(25 * MIN) },
      { role: 'note', text: 'Nobody answered "Bash" for 10 minutes, so it was denied automatically (this run was started without you)', ts: iso(14 * MIN) },
      { role: 'assistant', text: 'I could not run the tests: the permission to run `npm test` was denied automatically because nobody answered. Run them yourself, or answer next time.', ts: iso(13 * MIN), model: 'claude-opus-5-5' },
      { role: 'user', text: '[Tasmeer Multi: Scheduled: Continue at limit reset]\n\ncontinue', ts: iso(2 * MIN) },
    );
  }
  if (state === 'sched-queue') queues['claude:desk'] = [{ id: 'q-sched', text: '[Tasmeer Multi: Scheduled: Evening review]\n\nLook at today\'s changes and list anything left undone.', by: 'schedule', from: null, at: now - MIN, note: 'Scheduled: Evening review. Goes when this chat is free.' }];
  const commands = [
    { name: 'unslop-ui', kind: 'skill', desc: 'Turn an interface that looks AI-generated, generic or lifeless into a crafted, distinctive, alive one' },
    { name: 'reviewer', kind: 'skill', desc: 'Review a PR end to end: tests, risks, rollout' },
    { name: 'team-skills:incident-deep-dive-with-a-really-long-plugin-skill-name', kind: 'skill', desc: 'Build a detailed, evidence-tiered incident report with a timeline, the root cause and the follow-ups' },
    { name: 'unified-review', kind: 'command', desc: 'Review the current diff' },
    { name: 'usage', kind: 'command', desc: 'Show plan usage limits' },
    // Dec 21, 2026, round 2: Codex's and Gemini's own items (each has an engine), as src/enginecmds.js lists them
    { name: 'my-voice', kind: 'skill', engine: 'codex', desc: 'Write anything Tasmeer will post under his own name so it sounds like him' },
    { name: 'grill-me', kind: 'skill', engine: 'codex', desc: 'Interactive alignment interview, one question at a time' },
    { name: 'clear-answers', kind: 'skill', engine: 'codex', desc: 'Short plain verdict first, then tables' },
    { name: 'draftpr', kind: 'prompt', engine: 'codex', desc: 'Draft a pull request description', hint: 'FILE=<path>', body: 'Draft a pull request description for $FILE. Notes: $ARGUMENTS' },
    { name: 'release-notes', kind: 'prompt', engine: 'codex', desc: 'Write release notes for a version', body: 'Write release notes for version $1, in plain words.' },
    { name: 'clear-answers', kind: 'skill', engine: 'antigravity', desc: 'Short plain verdict first, then tables' },
    { name: 'my-voice', kind: 'skill', engine: 'antigravity', desc: 'Write anything Tasmeer will post under his own name' },
    { name: 'gdrive', kind: 'skill', engine: 'antigravity', desc: 'Read and search files in Google Drive' },
  ];
  const prefsBy = {
    new: { accountId: 'c-main', mode: 'full', model: '', effort: '', cwd: HOME + '\\code\\ops' },
    'claude:long': { accountId: 'c-main', mode: 'full', model: '', effort: '' },
    'mixed:demo': { accountId: 'x-main', mode: 'full', model: '', effort: '' },
    'claude:desk': { accountId: 'c-tc', mode: 'full', model: '', effort: 'high' },
    'claude:err': { accountId: state === 'moved-limit' ? 'c-tc' : 'c-team', mode: 'full', model: '', effort: '' }, // moved-limit: the hub moved it to work@
    'antigravity:voice': { accountId: 'g-main', mode: 'full', model: '', effort: '' },
    'dot:dot_tas': { accountId: '', mode: 'full', model: '', effort: '', browsers: false, dot: true }, // the Dot answers itself: nothing to pick
  };
  if (/^(wt-|comp-wt)/.test(state)) Object.assign(prefsBy.new, { cwd: HOME + '\\code\\shop-api', worktree: { repo: true, on: false, project: 'shop-api' } }); // a git folder: the "Own worktree" switch shows (Dec 18, 2026)
  const prefsFor = (k, eng) => prefsBy[k] || (prefsBy[k] = { accountId: accounts.find((a) => a.engine === eng && a.main)?.id, mode: 'full', model: '', effort: '' });

  // ---------- what the app asks for ----------
  if (state === 'empty') { accounts = []; sessions = []; }
  const START = { 'browser-chat': 'claude:web', 'browser-ask': 'claude:web', helpers: 'claude:team', mixed: 'mixed:demo', 'mixed-menu': 'mixed:demo', 'mixed-test': 'mixed:demo', new: 'new', 'recipes-new': 'new', 'recipes-new-empty': 'new', modal: 'new', empty: 'new', 'chat-working': 'claude:desk', 'comp-busy': 'claude:desk', 'run-think': 'claude:desk', 'run-agent': 'claude:desk', agents: 'claude:desk', now: 'claude:desk', relay: 'claude:g1', error: 'claude:err', voice: 'antigravity:voice', moved: 'claude:desk', 'moved-limit': 'claude:err', dot: 'dot:dot_tas', 'dot-waiting': 'dot:dot_tas', 'wt-new': 'new', 'wt-setup': 'new', 'wt-gone': 'claude:wt2', 'sched-queue': 'claude:desk', 'cont-offer': 'claude:err', 'cont-on': 'claude:err', 'cont-unknown': 'claude:err', 'cont-test': 'claude:err', 'cont-test-on': 'claude:err' }[state] || 'claude:long';
  let firstOpen = true; let view = null;
  function open(key) {
    if (firstOpen && key === 'new') key = START;
    firstOpen = false;
    if (key === 'new') {
      const p = prefsBy.new; const a = accounts.find((x) => x.id === p.accountId) || { engine: 'claude' };
      view = { key: 'new', engine: a.engine };
      emit('view', { key: 'new', engine: a.engine, cwd: p.cwd, title: 'New chat', items: [], more: false });
      emit('chat-prefs', { key: 'new', ...p }); emit('live', { key: 'new', live: lives.new || null });
      return Promise.resolve();
    }
    const s = sessions.find((x) => x.key === key); if (!s) return Promise.resolve();
    view = { key, engine: s.engine };
    emit('view', { key, engine: s.engine, cwd: s.cwd, title: org.meta[key]?.title || s.title, items: (chats[key] || []).slice(), more: key === 'claude:long' });
    emit('chat-prefs', { key, ...prefsFor(key, s.engine) }); emit('live', { key, live: lives[key] || null }); emit('queue', { key, items: queues[key] || [] });
    if (s.done) { s.done = false; emit('sessions', sessions); }
    return Promise.resolve();
  }
  function setPrefs(key, patch) {
    const p = key === 'new' ? prefsBy.new : prefsFor(key, sessions.find((x) => x.key === key)?.engine);
    if ('worktree' in patch) { p.worktree = { ...p.worktree, on: !!patch.worktree }; patch = { ...patch }; delete patch.worktree; } // the "Own worktree" switch (Dec 18, 2026)
    Object.assign(p, patch);
    if (key === 'new' && patch.accountId) { const a = accounts.find((x) => x.id === patch.accountId); if (a) view = { key: 'new', engine: a.engine }; }
    emit('chat-prefs', { key, ...p });
    return Promise.resolve(true);
  }
  function organise(op) {
    if (op.kind === 'theme') org.theme = op.theme;
    else if (op.kind === 'side') { if ('width' in op) org.sideWidth = op.width; if ('hidden' in op) org.sideHidden = op.hidden; }
    else if (op.kind === 'chrome') org.chrome = op.on;
    else if (op.kind === 'folder-names') org.folderNames = !!op.on; // round 2, the LIST (Dec 21, 2026)
    else if (op.kind === 'default-effort') { efforts.default = op.effort; emit('accounts', { accounts }); } // "Make High the default" (Dec 22, 2026)
    else if (op.kind === 'read-aloud') org.readAloud = op.on;
    else if (op.kind === 'star') (org.meta[op.key] ||= {}).star = op.on;
    else if (op.kind === 'new-folder') org.folders.push({ id: 'f' + Date.now(), name: op.name || 'New folder', order: op.key ? [op.key] : Array.isArray(op.keys) ? op.keys.slice() : [] });
    else if (op.kind === 'place') { org.pinOrder = org.pinOrder.filter((k) => k !== op.key); for (const f of org.folders) f.order = f.order.filter((k) => k !== op.key); org.listOrder = op.order.slice(); }
    else if (op.kind === 'sort') { if (op.mode === 'recent') delete org.listOrder; }
    else if (op.kind === 'move') {
      org.pinOrder = org.pinOrder.filter((k) => k !== op.key); for (const f of org.folders) f.order = f.order.filter((k) => k !== op.key);
      if (op.to === 'pinned') org.pinOrder.splice(op.index ?? org.pinOrder.length, 0, op.key);
      else if (op.to !== 'project') org.folders.find((f) => f.id === op.to)?.order.splice(op.index ?? 1e9, 0, op.key);
    }
    emit('org', JSON.parse(JSON.stringify(org)));
    return Promise.resolve(true);
  }
  // A whole exchange, for the motion recording: streamed words, a step, the reply landing, the ring sweeping.
  async function send(key, text) {
    if (key.startsWith('dot:')) return sendDot(key, text);
    const s = sessions.find((x) => x.key === key); const p = prefsFor(key, s?.engine);
    const a = accounts.find((x) => x.id === p.accountId);
    if (lives[key] && !lives[key].done) {
      const l = lives[key]; // Claude and GPT take it into the reply that runs (Dec 3 and Dec 31, 2026); Gemini queues it
      if (l.engine !== 'antigravity' && !(queues[key] || []).length) { l.said = [...(l.said || []), { id: 's' + Date.now(), text, at: Date.now(), taken: false, now: false }]; emit('live', { key, live: { ...l } }); return 'sent-in'; }
      (queues[key] ||= []).push({ id: 'q' + Date.now(), text, by: 'you', at: Date.now() }); emit('queue', { key, items: queues[key].slice() }); return 'queued';
    }
    const live = { user: text, text: '', thinking: '', phase: 'starting', running: [], sub: null, subSteps: 0, account: a.label, error: null, suggest: null, startedAt: Date.now(), steps: 0, step: null };
    lives[key] = live; if (s) { s.running = true; s.updated = Date.now(); }
    mark('send'); emit('live', { key, live }); emit('sessions', sessions);
    await wait(500);
    mark('think'); const thought = 'The ring should follow real usage numbers, so sweep from the old value to the new one and never bounce.'.split(' ');
    for (let i = 1; i <= thought.length; i += 3) { live.phase = 'thinking'; live.thinking = thought.slice(0, i).join(' '); emit('live', { key, live: { ...live } }); await wait(80); }
    live.thinking = '';
    const words = 'The ring now follows the real numbers. When a usage check comes back, it sweeps from the old value to the new one over half a second, with no bounce, so it reads as a measurement rather than a toy.'.split(' ');
    mark('stream');
    for (let i = 1; i <= words.length; i += 3) { live.phase = 'writing'; live.text = words.slice(0, i).join(' '); emit('live', { key, live: { ...live } }); await wait(90); }
    const first = live.text;
    const step = { name: 'Edit', detail: HOME + '\\tasmeer-multi\\src\\ui\\token.js', id: 'e1', at: Date.now() };
    mark('step'); live.text = ''; live.phase = 'tool'; live.steps += 1; live.step = step; live.running = [step]; emit('live', { key, live: { ...live } }); // a step started: the run lets go of its words
    await wait(350);
    const t0 = Date.now();
    chats[key].push({ role: 'user', text, ts: new Date(live.startedAt + 300).toISOString(), via: 'Tasmeer Multi' }, { role: 'assistant', text: first, ts: new Date(t0 - 2000).toISOString(), model: 'claude-opus-5-5' }, { role: 'tool', name: 'Edit', detail: step.detail, ts: new Date(t0).toISOString(), id: 'e1' });
    emit('append', { key, items: chats[key].slice(-3) });
    await wait(700);
    live.running = []; live.phase = 'thinking'; emit('live', { key, live: { ...live } }); // the step finished
    await wait(300);
    const more = 'Done: the token in the message box and the one in the account list both sweep, and nothing moves when the numbers stay the same.'.split(' ');
    for (let i = 1; i <= more.length; i += 3) { live.phase = 'writing'; live.text = more.slice(0, i).join(' '); emit('live', { key, live: { ...live } }); await wait(90); }
    const last = live.text;
    delete lives[key];
    chats[key].push({ role: 'assistant', text: last, ts: new Date().toISOString(), model: 'claude-opus-5-5' });
    mark('final'); emit('live', { key, live: null });
    await wait(250);
    emit('append', { key, items: chats[key].slice(-1) });
    if (s) { s.running = false; s.updated = Date.now(); }
    await wait(500);
    a.usage = { ...a.usage, at: Date.now(), windows: a.usage.windows.map((w, i) => (i === 0 ? { ...w, used: w.used + 9 } : w)) };
    mark('usage'); emit('sessions', sessions); emit('accounts', { accounts });
  }

  // A message to a Dot: it goes at once, the chat waits for the Dot, its answer lands, the wait ends.
  async function sendDot(key, text) {
    const s = sessions.find((x) => x.key === key);
    const live = { user: text, text: '', thinking: '', phase: 'waiting', running: [], sub: null, subSteps: 0, account: s.title, engine: 'dot', error: null, suggest: null, startedAt: Date.now(), steps: 0, step: null };
    lives[key] = live; s.running = true; s.updated = Date.now();
    emit('live', { key, live: { ...live } }); emit('sessions', sessions);
    await wait(300);
    chats[key].push({ role: 'user', text, ts: new Date().toISOString() }); emit('append', { key, items: chats[key].slice(-1) });
    if (state === 'dot-waiting') return 'sent'; // the gallery shot: still waiting for the Dot
    await wait(1400);
    chats[key].push({ role: 'assistant', text: 'On it. I moved the reminder to **4:15 PM** and told the driver.', ts: new Date().toISOString(), own: true }); emit('append', { key, items: chats[key].slice(-1) });
    await wait(900);
    delete lives[key]; s.running = false; emit('live', { key, live: null }); emit('sessions', sessions);
    return 'sent';
  }
  window.multi = {
    onSelectMode: on('select-mode'), // several chats at once (Dec 20, 2026)
    onAccounts: on('accounts'), onSessions: on('sessions'), onView: on('view'), onAppend: on('append'), onPrepend: on('prepend'),
    onLive: on('live'), onPrefs: on('chat-prefs'), onAsk: on('ask'), onSelect: on('select'), onCollapsed: on('collapsed'),
    onCommands: on('commands'), onUsageDone: on('usage-done'), onOrg: on('org'), onQueue: on('queue'), onAgentLive: on('agent-live'),
    sendNow: (k, t) => { const l = lives[k]; if (l && !l.done) { l.said = [...(l.said || []), { id: 's' + Date.now(), text: t, at: Date.now(), taken: false, now: true }]; (window.__sentNow ||= []).push(t); emit('live', { key: k, live: { ...l } }); return Promise.resolve('sent-now'); } return window.multi.send(k, t); },
    readNow: (k) => { const l = lives[k]; (window.__readNow ||= []).push(k); if (l) { l.reading = true; emit('live', { key: k, live: { ...l } }); } return Promise.resolve(true); },
    takeBack: (k, id) => { const l = lives[k]; const m = l && (l.said || []).find((x) => x.id === id && !x.taken); if (!m) return Promise.resolve(null); l.said = l.said.filter((x) => x.id !== id); (window.__takenBack ||= []).push(id); emit('live', { key: k, live: { ...l } }); return Promise.resolve(m.text); },
    queueSendNow: (k, id) => { const q = queues[k] || []; const i = q.findIndex((x) => x.id === id); if (i < 0) return Promise.resolve(null); const [it] = q.splice(i, 1); emit('queue', { key: k, items: q.slice() }); return window.multi.sendNow(k, it.text); },
    agentLiveness: (key, ids) => Promise.resolve({ procAlive: agentLive.procAlive, files: Object.fromEntries((ids || []).map((x) => [x, x in agentLive.files ? agentLive.files[x] + (Date.now() - now) : null])) }), // the demo's clock moves on with the page
    unqueue: (key, id) => { const q = queues[key] || []; const i = q.findIndex((x) => x.id === id); if (i < 0) return Promise.resolve(null); const [it] = q.splice(i, 1); emit('queue', { key, items: q.slice() }); (window.__unqueued ||= []).push(id); return Promise.resolve(it.by === 'you' ? it.text : ''); },
    refreshUsage: async () => { await wait(1200); for (const a of accounts) if (a.usage) a.usage = { ...a.usage, at: Date.now(), failedAt: undefined }; emit('accounts', { accounts }); emit('usage-done', true); },
    commands: () => Promise.resolve(commands),
    organise, chatMenu: () => {}, folderMenu: () => {}, markAllRead: () => {}, deleteChat: () => {},
    voiceType: () => {}, speakLast: () => {}, stopSpeaking: () => {}, exportChat: () => {},
    init: () => { emit('accounts', { accounts }); emit('org', JSON.parse(JSON.stringify(org))); emit('sessions', sessions); emit('collapsed', collapsed); if (agentTasks) setTimeout(() => emit('agent-live', agentTasks), 250); return Promise.resolve(true); },
    open, more: () => { emit('prepend', { key: view.key, items: older, more: false }); return Promise.resolve(); },
    setPrefs: (k, patch) => { calls('setPrefs', [k, patch]); return setPrefs(k, patch); }, setCollapsed: (c) => { collapsed = c; return Promise.resolve(); },
    pickFolder: () => {}, reveal: () => {}, send: (k, t) => Promise.race([send(k, t), wait(20)]).then((x) => x || 'sent'),
    saveAttachment: (name) => Promise.resolve(HOME + '\\AppData\\Roaming\\Tasmeer Multi\\attachments\\' + Date.now() + '-3f9c2a-' + name),
    // key accounts (Dec 5, 2026): the same providers as src/byok.js; a model list for any key; no network, no real keys
    keyProviders: () => Promise.resolve([
      { id: 'openrouter', label: 'OpenRouter (any model)', short: 'OpenRouter', engines: ['claude', 'codex'], hint: 'One key for hundreds of models: Claude, GPT, Gemini, Grok, DeepSeek, Llama, Qwen and more. Model names look like google/gemini-3-pro.' },
      { id: 'anthropic', label: 'Anthropic API', short: 'Anthropic', engines: ['claude'], hint: 'A key from console.anthropic.com. Claude models.' },
      { id: 'openai', label: 'OpenAI API', short: 'OpenAI', engines: ['codex'], hint: 'A key from platform.openai.com. GPT models, through Codex.' },
      { id: 'anthropic-compatible', label: 'Another service with an Anthropic-style API', short: 'Anthropic-style', engines: ['claude'], custom: true, example: 'https://api.deepseek.com/anthropic', hint: 'Any service that speaks Anthropic\'s Messages API.' },
      { id: 'openai-compatible', label: 'Another service with an OpenAI-style API', short: 'OpenAI-style', engines: ['codex'], custom: true, keyOptional: true, example: 'http://localhost:11434/v1', hint: 'Any service that speaks OpenAI\'s Responses API, or a model on this computer.' },
    ]),
    keyModels: (input) => { (window.__keyListed ||= []).push({ ...input, key: input.key ? 'typed' : '' }); return Promise.resolve(input.key || input.id ? { models: ['google/gemini-3-pro', 'openai/gpt-5', 'x-ai/grok-4'] } : { error: 'Paste your API key.' }); },
    addKeyAccount: (input) => {
      (window.__keyAdded ||= []).push(input);
      const short = { openrouter: 'OpenRouter', anthropic: 'Anthropic', openai: 'OpenAI' }[input.provider] || 'API key';
      accounts.push({ id: 'key-' + accounts.length, engine: input.engine || 'claude', name: input.name || '', label: input.name || `${short}, ${input.model}`, signedIn: true, usage: null,
        byok: { provider: input.provider, engine: input.engine || 'claude', baseUrl: 'https://openrouter.ai/api', model: input.model, models: input.models || [] }, models: { default: input.model, options: [{ value: input.model, label: input.model }], efforts: { default: '', options: [] } } });
      emit('accounts', { accounts }); return Promise.resolve({ id: 'key-' + (accounts.length - 1) });
    },
    editKeyAccount: (input) => { (window.__keyEdited ||= []).push(input); return Promise.resolve({ ok: true }); },
    pathOf: () => '', stop: (k) => { (window.__stopped ||= []).push(k); }, addAccount: () => {}, accountMenu: () => {}, renameAccount: () => {}, openExternal: () => {},
    // the account switcher's auto-switch panel: kept here as the hub would, every call written down for the self-test
    // limit resets (Dec 8, 2026): made-up resets as Claude and Codex describe them; each use written down for the self-test
    resets: async (id) => { await wait(120); return { engine: id.startsWith('x-') ? 'codex' : 'claude', items: (resetsHeld[id] || []).slice(), note: '' }; },
    useReset: async (id, itemId) => { (window.__resetUses ||= []).push([id, itemId]); await wait(150); const list = resetsHeld[id] || [];
      const i = list.findIndex((x) => x.id === itemId); if (i < 0) return { ok: false, error: 'That reset is not available any more.', items: list };
      list.splice(i, 1); const a = accounts.find((x) => x.id === id); if (a && a.resets) a.resets.count = list.length;
      return { ok: true, text: 'Reset used: the 5-hour and the weekly limit are back. 0 of this kind left.', items: list.slice() }; },
    autoSwitch: async (p) => { (window.__autoSwitchCalls ||= []).push(p); const A = org.autoSwitch; if ('on' in p) A.on = !!p.on;
      if (p.account) A.rules[p.account] = { ...A.defaults, ...(A.rules[p.account] || {}), ...(p.rule || {}) }; return { ok: true }; },
    // your answer to what a run asked: recorded for the tests, and the card goes away like in the app
    answer: (key, id, reply) => {
      (window.__answers ||= []).push({ key, id, ...reply });
      const l = lives[key]; if (l && l.ask && l.ask.id === id) { lives[key] = { ...l, ask: null }; const s = sessions.find((x) => x.key === key); if (s) s.asking = false; emit('live', { key, live: { ...lives[key] } }); emit('sessions', sessions); }
      return Promise.resolve(true);
    },
    openFile: () => Promise.resolve(''), revealFile: () => Promise.resolve(),
    onBrowsers: on('browsers'),
    browsers: () => Promise.resolve(browsersNow()),
    browserConnect: (id) => {
      calls('browserConnect', [id]);
      const r = browserState.rows.find((x) => x.id === id);
      if (state !== 'browser-setup') setTimeout(() => { r.state = 'connected'; r.paired = true; emit('browsers', browsersNow()); }, 1500); // the person loaded it
      const [bk, folder] = id.split(':');
      return Promise.resolve({ path: [HOME, 'AppData', 'Roaming', 'Tasmeer Multi', 'browser-extension', bk + '-' + folder.replace(/[^A-Za-z0-9]+/g, '-')].join(String.fromCharCode(92)), browser: r.browser, profile: r.profile, extensionsUrl: bk + '://extensions/', opened: true });
    },
    browserAskSites: (id, on) => { calls('browserAskSites', [id, on]); const r = browserState.rows.find((x) => x.id === id); if (r) r.askSites = !!on; return Promise.resolve(); },
    browserForgetSite: (id, site) => { calls('browserForgetSite', [id, site]); const r = browserState.rows.find((x) => x.id === id); if (r) r.sites = r.sites.filter((s) => s !== site); return Promise.resolve(); },
    browserAllow: (id, on) => { calls('browserAllow', [id, on]); const r = browserState.rows.find((x) => x.id === id); if (r) r.allowed = !!on; emit('browsers', browsersNow()); return Promise.resolve(); },
  };

  // Side chats (Dec 3, 2026): made-up ones of the open chat. The menu only records that it was asked for; a test
  // or a state then makes one with makeSide, as picking a time in the menu would.
  let sidesNow = []; const sideItems = {};
  const sideList = () => sidesNow.map((s) => ({ ...s, running: !!(lives[s.key] && !lives[s.key].done) }));
  function openSide(key) {
    const s = sidesNow.find((x) => x.key === key); if (!s) { emit('side-view', null); return; }
    emit('side-view', { key, parent: s.parent, parentTitle: s.parentTitle, engine: 'mixed', cwd: '', title: s.title, items: sideItems[key].slice(), expiresAt: s.expiresAt });
    emit('chat-prefs', { key, ...prefsBy[key] }); emit('live', { key, live: lives[key] || null }); emit('queue', { key, items: queues[key] || [] });
  }
  function makeSide(parent, min) {
    const p = sessions.find((x) => x.key === parent) || {}; const title = org.meta[parent]?.title || p.title || 'chat';
    const key = 'mixed:side' + (sidesNow.length + 1);
    sidesNow.push({ key, parent, parentTitle: title, title: 'Side chat: ' + title, created: Date.now(), expiresAt: Date.now() + min * 60000 });
    sideItems[key] = (chats[parent] || []).slice(-6); // the end of the main chat, as a side chat starts with it
    prefsBy[key] = { ...prefsFor(parent, p.engine || 'claude') }; // the main chat's mode too (Dec 31, 2026)
    emit('sides', sideList()); openSide(key);
    return key;
  }
  // ---------- search in the messages (Dec 18, 2026): what the hub's 'search-chats' answers, made up per state ----------
  const SEARCH = { mode: 'results', st: { state: 'ready', done: 0, total: 0, first: false, message: '' } };
  const hitOf = (key, role, ago, text, word) => {
    const s = sessions.find((x) => x.key === key) || { title: key, engine: key.split(':')[0] };
    const hl = []; const re = new RegExp(word, 'gi'); let m; while ((m = re.exec(text))) hl.push([m.index, m.index + m[0].length]);
    return { key, title: s.title, engine: s.engine, role, ts: now - ago, snippet: text, hl };
  };
  const searchHits = (mode) => {
    if (mode === 'none' || mode === 'indexing-none') return [];
    if (mode === 'many') {
      const keys = sessions.filter((s) => s.engine !== 'dot' && !s.archived && !s.archivedFile && !(org.meta[s.key] && org.meta[s.key].archived)).map((s) => s.key);
      return Array.from({ length: 50 }, (_, i) => hitOf(keys[i % keys.length], i % 3 ? 'assistant' : 'user', (i + 1) * 5 * HOUR, `... number ${i + 1}: the chat came back to this and said the chat should keep its place in the list ...`, 'chat'));
    }
    if (mode === 'long') return [
      hitOf('claude:longword', 'assistant', 2 * HOUR, '... The search for BrowserReconnectWindowAutoFillFixForTheBridgeVMCloudflareTapOnlyRunAndThenSomeMoreAndMoreAndMoreWithoutAnySpaceAtAll1234567890 stopped at the first match, so the rest of this very long message goes on and on about the search index, how it is built from the chat files, one line at a time, and why a long line is cut so that nothing in the list grows past its box ...', 'search'),
      hitOf('claude:long', 'user', 3 * DAY, 'search', 'search'),
      hitOf('claude:emoji', 'user', 20 * DAY, '\u{1F525} search \u{1F525} the "fetching message" notice, then search again with an emoji first and a very long run of words after it', 'search'),
    ];
    return [
      hitOf('claude:long', 'user', 2 * HOUR, 'Can the sidebar search look inside the messages too, not only the titles? I cannot find the chat where we decided the colors.', 'search'),
      hitOf('mixed:demo', 'assistant', 5 * HOUR, '... the flaky upload test was a search race: the list was read before the file was written, so it found nothing. Wait for the write, then search ...', 'search'),
      hitOf('codex:mail', 'assistant', 26 * HOUR, 'On Windows the upload path is built with path.join, so a search for the folder by its slash form finds nothing. Use the same join on both sides.', 'search'),
      hitOf('antigravity:voice', 'user', 4 * DAY, 'search my notes for the dentist and tell me which day it was', 'search'),
      hitOf('claude:u1', 'assistant', 9 * DAY, '... Profile the search query first: the plan shows a full scan on the messages table. An index on (chat, time) turns that search from 900 ms into 12 ms ...', 'search'),
      hitOf('claude:g7', 'user', 40 * DAY, 'we decided in March that the search box stays at the top of the list', 'search'),
    ];
  };
  Object.assign(window.multi, {
    onSearchStatus: on('search-status'),
    searchChats: async (q) => {
      await wait(120); const mode = SEARCH.mode;
      (window.__searchCalls ||= []).push(q);
      if (mode === 'off') return { ok: false, state: 'unavailable', message: 'Search needs Node.js 22.5 or newer on this PC' };
      if (mode === 'error') return { ok: false, state: 'ready', message: 'Search took too long. Try again in a moment.' };
      const building = mode === 'indexing' || mode === 'indexing-none';
      return { ok: true, results: searchHits(mode), hits: searchHits(mode).length, building, progress: { done: building ? 1234 : 0, total: building ? 5678 : 0 }, full: mode === 'many' };
    },
  });
  Object.assign(window.multi, {
    onSides: on('sides'), onSideView: on('side-view'), onSideAppend: on('side-append'), onSideGone: on('side-gone'),
    sideNew: (k, min) => Promise.resolve({ key: makeSide(k, min) }),
    sideMenu: (k) => { calls('sideMenu', [k]); return Promise.resolve(); },
    sideOpen: (k) => { calls('sideOpen', [k]); if (k) openSide(k); return Promise.resolve(); },
    sideSet: (k, o) => { calls('sideSet', [k, o]); return Promise.resolve(true); },
    sideDelete: (k) => { calls('sideDelete', [k]); return Promise.resolve({ ok: true }); },
  });

  // The page as the server serves it (phone-* states, or ?where=server): no desktop-only calls, the server's own
  // calls with made-up answers, and menus drawn as the phone draws them (net/ui.js), as the server's host does.
  if (phone || q.get('where') === 'server') {
    for (const k of ['browsers', 'browserConnect', 'browserAllow', 'browserAskSites', 'browserForgetSite', 'onBrowsers', 'voiceType', 'speakLast', 'stopSpeaking', 'reveal', 'revealFile', 'openFile', 'saveAttachment', 'pathOf']) delete window.multi[k];
    const DEVICES = [
      { id: 'd1', name: 'Pixel 9 Pro', pairedAt: now - 9 * DAY, lastSeen: now - 2 * MIN, current: true },
      { id: 'd2', name: 'iPad', pairedAt: now - 30 * DAY, lastSeen: now - 3 * DAY },
      { id: 'd3', name: 'Work laptop browser, second profile, the one with the long name', pairedAt: now - 2 * DAY, lastSeen: now - 5 * HOUR },
    ];
    const GH = { installed: true, signedIn: true, user: 'octocat' };
    const FOLDERS = { base: '/home/demo/code', recent: ['/home/demo/code/shed-planner'], gh: GH, items: [
      { name: 'shed-planner', path: '/home/demo/code/shed-planner', repo: { remote: 'github.com/demo/shed-planner', branch: 'main' } },
      { name: 'a-very-long-repository-name-that-keeps-going-well-past-the-edge', path: '/home/demo/code/a-very-long-repository-name-that-keeps-going-well-past-the-edge',
        repo: { remote: 'github.com/some-organisation-with-a-long-name/a-very-long-repository-name-that-keeps-going-well-past-the-edge', branch: 'feature/phone-layout-and-a-long-branch-name' } },
      { name: 'notes', path: '/home/demo/code/notes', repo: null },
    ] };
    const chatItems = (key) => [
      { id: '0', label: 'Open', icon: 'open' },
      { id: '1', label: 'Side chat', icon: 'sidechat', sub: [{ id: 'side.30', label: '30 minutes' }, { id: 'side.120', label: '2 hours' }, { id: 'side.1440', label: '1 day' }, { id: 'side.10080', label: '1 week' }] },
      { id: '1f', label: 'Fork', icon: 'fork' }, // a copy in the list, carried on separately (Dec 10, 2026)
      { type: 'separator' },
      { id: '2', label: 'Pin to top', icon: 'pin' }, { id: '3', label: 'Star', icon: 'star' }, { id: '4', label: 'Rename...', icon: 'edit' },
      { id: '5', label: 'Move to folder', icon: 'folder', sub: [
        { id: '5.0', label: 'Client work', type: 'radio', checked: true }, { id: '5.1', label: 'Side projects, 2026, the long list', type: 'radio' },
        { type: 'separator' }, { id: '5.3', label: 'New folder...' }, { id: '5.4', label: 'Back to its project' }] },
      { id: '6', label: 'Archive', icon: 'archive', note: 'Only in this list: Claude Code keeps no archive' }, { id: 'sel', label: 'Select', icon: 'select' }, { type: 'separator' },
      { id: '8', label: 'Export', icon: 'export', sub: [{ id: '8.0', label: 'Export as Markdown...' }, { id: '8.1', label: 'Export as Markdown (secrets hidden)...' }] }, { id: '9', label: 'Copy chat id', icon: 'copy', copy: key }, { type: 'separator' },
      { id: '11', label: 'Delete permanently...', icon: 'trash', danger: true },
    ];
    Object.assign(window.multi, {
      where: 'server', rttMs: 142,
      serverInfo: async () => ({ build: '1.0.0+5a680b0', hostname: 'demo-server', port: 7878 }),
      devices: async () => DEVICES, deviceRemove: async () => true, ghStatus: async () => GH, ghSignIn: () => {},
      folders: async () => FOLDERS, folderCreate: async (n) => '/home/demo/code/' + n,
      folderClone: async () => { for (const l of ['Cloning into shed-planner...', 'Receiving objects: 100% (412/412), 1.2 MiB', 'Resolving deltas: 100% (198/198), done.']) { window.tmUI.folderProgress(l); await wait(300); } return '/home/demo/code/shed-planner'; },
      signinCode: () => {}, signinCancel: () => {},
      chatMenu: (key) => { (window.__menuCalls ||= []).push(key); return window.tmUI.sheet(chatItems(key)).then((id) => { if (id === 'sel') emit('select-mode', { key }); const m = /^side\.(\d+)$/.exec(String(id || '')); if (m) makeSide(key, Number(m[1])); return id; }); },
      folderMenu: (id) => window.tmUI.sheet([{ id: '0', label: 'Rename folder...' }, { id: '1', label: 'Move up' }, { id: '2', label: 'Move down' }, { type: 'separator' }, { id: '4', label: 'Delete folder (chats go back to their projects)' }]),
      accountMenu: () => window.tmUI.sheet([{ id: '0', label: 'claude.second.account.with.a.long.address@example-company.com', enabled: false }, { type: 'separator' }, { id: '2', label: 'Sign in...' },
        { type: 'separator' }, { id: '4', label: 'Switch accounts at 2% left', type: 'checkbox', checked: true }, { type: 'separator' }, { id: '6', label: 'Remove...' }]),
      pickFolder: () => window.tmUI.folders(FOLDERS),
    });
  }

  // ---------- quick wins (Dec 18, 2026): stand-ins for the hub's undo toast, prompt stash, context chip and settings ----------
  // Made-up and in this page only: window.__qw keeps what the window asked for, so the demo steps can check it.
  const qw = { stash: {}, sent: [], ctx: {}, menus: 0, undoCalls: [], rec: null };
  window.__qw = qw;
  Object.assign(org, { keepAwake: true, canKeepAwake: !phone }); // the settings switch is the desktop's
  const qwClip = (t, n = 40) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const qwText = (op, title) => {
    const name = `"${qwClip(title)}"`;
    if (op.kind === 'archive') return `${op.on ? 'Archived' : 'Unarchived'} ${name}`;
    if (op.kind === 'pin') return `${op.on ? 'Pinned' : 'Unpinned'} ${name}`;
    if (op.kind === 'star') return `${op.on ? 'Starred' : 'Unstarred'} ${name}`;
    if (op.kind === 'rename') return `Renamed ${name} to "${qwClip(op.title)}"`;
    if (op.kind === 'move') return op.to === 'project' ? `Moved ${name} back to its project` : `Moved ${name} to "${qwClip((org.folders.find((f) => f.id === op.to) || {}).name || 'a folder')}"`;
    return '';
  };
  const qwSnap = () => JSON.stringify({ meta: org.meta, pinOrder: org.pinOrder, folders: org.folders, ses: sessions.map((s) => [s.key, s.title, !!s.archived]) });
  const baseOrganise = window.multi.organise;
  window.multi.organise = (op) => {
    const s = sessions.find((x) => x.key === op.key); const kinds = ['archive', 'pin', 'star', 'move', 'rename'];
    if (!s || !kinds.includes(op.kind)) return baseOrganise(op);
    const snap = qwSnap(); const title = s.title;
    if (op.kind === 'pin') { org.pinOrder = org.pinOrder.filter((k) => k !== op.key); if (op.on) org.pinOrder.push(op.key); (org.meta[op.key] ||= {}).pin = !!op.on; }
    else if (op.kind === 'archive') { s.archived = !!op.on; if (op.on) { org.pinOrder = org.pinOrder.filter((k) => k !== op.key); for (const f of org.folders) f.order = f.order.filter((k) => k !== op.key); } emit('sessions', sessions); }
    else if (op.kind === 'rename') { s.title = String(op.title); emit('sessions', sessions); }
    const r = baseOrganise(op);
    const id = 'q' + Date.now() + Math.random().toString(36).slice(2, 6);
    qw.rec = { id, snap }; // one at a time: this replaces the last
    emit('undo-toast', { id, text: qwText(op, title), ms: 6000 });
    return r;
  };
  window.multi.undo = (id) => {
    qw.undoCalls.push(id);
    if (!qw.rec || qw.rec.id !== id) return Promise.resolve(false);
    const o = JSON.parse(qw.rec.snap); qw.rec = null;
    org.meta = o.meta; org.pinOrder = o.pinOrder; org.folders = o.folders;
    for (const [key, title, archived] of o.ses) { const s = sessions.find((x) => x.key === key); if (s) { s.title = title; s.archived = archived; } }
    emit('sessions', sessions); emit('org', JSON.parse(JSON.stringify(org)));
    return Promise.resolve(true);
  };
  // prompt stash: newest first, 20 at most per chat, words and files
  const qwLabel = (it) => { const first = String(it.text || '').split('\n').map((l) => l.trim()).find(Boolean) || ''; const c = first.length > 60 ? first.slice(0, 59) + '…' : first; const n = (it.files || []).length; const f = n ? `${n} file${n === 1 ? '' : 's'}` : ''; return c ? (f ? `${c} (${f})` : c) : f || 'Empty'; };
  const qwItems = (k) => (qw.stash[k] || []).map((x) => ({ id: x.id, label: qwLabel(x), at: x.at }));
  const qwPush = (k) => emit('stash', { key: k, items: qwItems(k) });
  Object.assign(window.multi, {
    onUndoToast: on('undo-toast'), onStash: on('stash'), onContext: on('context'),
    stashAdd: (k, d) => {
      if (!d || (!String(d.text || '').trim() && !(d.files || []).length)) return Promise.resolve(false);
      qw.stash[k] = [{ id: 's' + Math.random().toString(36).slice(2, 8), text: d.text || '', files: d.files || [], at: Date.now() }, ...(qw.stash[k] || [])].slice(0, 20);
      qwPush(k); return Promise.resolve(true);
    },
    stashPick: (k, id, typed, files) => {
      const it = (qw.stash[k] || []).find((x) => x.id === id); if (!it) return Promise.resolve(null);
      const have = String(typed || '').trim() ? typed : '';
      return Promise.resolve({ text: it.text.trim() ? (have ? it.text + '\n\n' + have : it.text) : have, files: [...it.files, ...(files || []).filter((f) => !it.files.some((g) => g.path === f.path))] });
    },
    stashDrop: (k, id) => { qw.stash[k] = (qw.stash[k] || []).filter((x) => x.id !== id); qwPush(k); return Promise.resolve(true); },
  });
  // context chip: the numbers the hub would send (the same 80 % and 90 % lines as src/context.js)
  const qwCtxOut = (key, tokens, win, engine) => {
    if (!tokens) return { key, engine: '', tokens: 0, window: 0, chip: null };
    const pct = Math.min(100, Math.round((tokens / win) * 100));
    const chip = pct < 80 ? null : { pct, level: pct >= 90 ? 'warn' : 'quiet', text: `Context ${pct}% full`, compact: pct >= 90 && engine === 'claude' };
    return { key, engine, tokens, window: win, chip };
  };
  window.__ctx = (key, tokens, win, engine = 'claude') => { qw.ctx[key] = [tokens, win, engine]; emit('context', qwCtxOut(key, tokens, win, engine)); };
  const baseOpen = window.multi.open;
  window.multi.open = (k) => { const r = baseOpen(k); qwPush(k); const c = qw.ctx[k]; emit('context', c ? qwCtxOut(k, ...c) : qwCtxOut(k, 0)); return r; };
  const baseSend = window.multi.send;
  window.multi.send = (k, t, f) => { if (t === '/compact') { qw.sent.push([k, t]); delete qw.ctx[k]; emit('context', qwCtxOut(k, 0)); return Promise.resolve('sent'); } return baseSend(k, t, f); };
  // ---------- our own menu (Dec 20, 2026): the desktop's menus reach the window the way the app sends them ----------
  // (multi.onMenu, then multi.menuPick), each as the hub builds it (src/hub/index.js), with what picking an item does here.
  // The window draws them with src/ui/menu.js, so the gallery photographs the real menu, not a stand-in.
  if (!phone) {
    const menuSubs = []; let menuSeq = 0; const menuActs = new Map();
    window.multi.onMenu = (fn) => { menuSubs.push(fn); };
    window.multi.menuPick = async (seq, id) => { const a = menuActs.get(seq); menuActs.delete(seq); (window.__menuPicks ||= []).push(id); if (a && id != null && typeof a[id] === 'function') a[id](); return true; };
    const showMenu = (items, acts = {}) => { menuSeq += 1; menuActs.set(menuSeq, acts); for (const fn of menuSubs) fn({ seq: menuSeq, items }); return Promise.resolve(); };
    window.__demoMenu = showMenu;
    const sel = (d) => emit('select-mode', d);
    const inFolder = (k) => org.folders.some((f) => f.order.includes(k));
    window.multi.chatMenu = (key) => {
      (window.__menuCalls ||= []).push(key);
      const s = sessions.find((x) => x.key === key) || { engine: 'claude', title: key };
      const pinned = org.pinOrder.includes(key); const starred = !!(s.starred || (org.meta[key] || {}).star);
      return showMenu([
        { id: '0', label: 'Open', icon: 'open' },
        { id: '1', label: 'Side chat', icon: 'sidechat', sub: ['30 minutes', '2 hours', '1 day', '1 week'].map((l, i) => ({ id: '1.' + i, label: l })) },
        { id: '2', label: 'Fork', icon: 'fork' }, { id: '3', label: 'Terminal', icon: 'terminal' },
        { type: 'separator' },
        { id: '5', label: pinned ? 'Unpin' : 'Pin to top', icon: 'pin' }, { id: '6', label: starred ? 'Remove star' : 'Star', icon: 'star' },
        { id: '7', label: 'Rename...', icon: 'edit', accel: 'F2' },
        { id: '8', label: 'Move to folder', icon: 'folder', sub: [
          ...org.folders.map((f, i) => ({ id: '8.' + i, label: f.name, type: 'radio', checked: f.order.includes(key) })), ...(org.folders.length ? [{ type: 'separator' }] : []),
          { id: '8.n', label: 'New folder...' }, { id: '8.b', label: 'Back to its project', ...(inFolder(key) || pinned ? {} : { enabled: false }) }] },
        { id: '9', label: 'Archive', icon: 'archive', ...(s.engine === 'claude' ? { note: 'Only in this list: Claude Code keeps no archive' } : {}) },
        { id: '10', label: 'Select', icon: 'select', accel: 'Ctrl+Click' },
        { type: 'separator' },
        { id: '12', label: 'Schedule a message...', icon: 'clock' }, { id: '13', label: 'Save as recipe...', icon: 'bookmark' }, { id: '14', label: 'Learn from this chat...', icon: 'spark' },
        { type: 'separator' },
        { id: '16', label: 'Export', icon: 'export', sub: [{ id: '16.0', label: 'Export as Markdown...' }, { id: '16.1', label: 'Export as Markdown (secrets hidden)...' }, { id: '16.2', label: 'Export chat bundle...' }] },
        { id: '17', label: 'Copy chat id', icon: 'copy', copy: String(key).split(':').pop() },
        { id: '18', label: 'Show history file', icon: 'file' }, { id: '19', label: 'Open folder it runs in', icon: 'folder' },
        { type: 'separator' }, { id: '21', label: 'Checkpoint now', icon: 'flag' }, { id: '22', label: 'Delete checkpoints (0)...', icon: 'trash', enabled: false },
        { type: 'separator' }, { id: '24', label: 'Delete permanently...', icon: 'trash', danger: true, accel: 'Del' },
      ], {
        '0': () => window.multi.open(key), '5': () => organise({ kind: 'move', key, to: pinned ? 'project' : 'pinned' }), '6': () => organise({ kind: 'star', key, on: !starred }),
        '7': () => emit('ask', { kind: 'rename-chat', key, name: s.title }), '10': () => sel({ key }), '8.n': () => emit('ask', { kind: 'new-folder', key }),
        '8.b': () => organise({ kind: 'move', key, to: 'project' }), ...Object.fromEntries(org.folders.map((f, i) => ['8.' + i, () => organise({ kind: 'move', key, to: f.id })])),
        '24': () => { (window.__deleted ||= []).push(key); },
      });
    };
    window.multi.chatsMenu = (keys) => {
      const ks = (keys || []).filter((k) => sessions.some((s) => s.key === k)); if (ks.length === 1) return window.multi.chatMenu(ks[0]); if (!ks.length) return Promise.resolve();
      const word = ks.length + ' chats'; const marks = ks.map((k) => (sessions.find((s) => s.key === k) || {}).engine || 'claude');
      return showMenu([
        { id: '0', label: word, head: true, marks, enabled: false },
        { id: '1', label: 'Archive ' + word, icon: 'archive' },
        { id: '2', label: 'Move to folder', icon: 'folder', sub: [...org.folders.map((f, i) => ({ id: '2.' + i, label: f.name })), ...(org.folders.length ? [{ type: 'separator' }] : []),
          { id: '2.n', label: 'New folder...' }, { id: '2.b', label: 'Back to their projects', ...(ks.some((k) => inFolder(k) || org.pinOrder.includes(k)) ? {} : { enabled: false }) }] },
        { id: '3', label: 'Pin ' + word + ' to top', icon: 'pin' },
        { type: 'separator' }, { id: '5', label: 'Clear selection', icon: 'close', accel: 'Esc' },
        { type: 'separator' }, { id: '7', label: 'Delete ' + word + ' permanently...', icon: 'trash', danger: true, accel: 'Del' },
      ], { '1': () => window.multi.archiveChats(ks), '5': () => sel({ clear: true }), '7': () => window.multi.deleteChats(ks), '2.n': () => emit('ask', { kind: 'new-folder', keys: ks }),
        ...Object.fromEntries(org.folders.map((f, i) => ['2.' + i, () => { for (const k of ks) organise({ kind: 'move', key: k, to: f.id }); }])) });
    };
    window.multi.deleteChats = async (keys) => { (window.__deleted ||= []).push(...keys); sessions = sessions.filter((s) => !keys.includes(s.key)); emit('sessions', sessions); sel({ clear: true }); return { deleted: keys.length, kept: 0 }; };
    window.multi.archiveChats = async (keys) => { (window.__archived ||= []).push(...keys); emit('undo-toast', { id: 'u-many', text: `Archived ${keys.length} chats`, ms: 6000 }); return { ok: true, changed: keys.length }; };
    window.multi.folderMenu = (id) => {
      const i = org.folders.findIndex((f) => f.id === id);
      return showMenu([{ id: '0', label: 'Rename folder...', icon: 'edit' }, { id: '1', label: 'Move up', icon: 'arrowUp', ...(i > 0 ? {} : { enabled: false }) },
        { id: '2', label: 'Move down', icon: 'arrowDown', ...(i < org.folders.length - 1 ? {} : { enabled: false }) }, { type: 'separator' },
        { id: '4', label: 'Delete folder', icon: 'trash', note: 'Its chats go back to their projects' }]);
    };
    window.multi.accountMenu = (id) => {
      const a = accounts.find((x) => x.id === id) || accounts[0] || { label: 'Account' };
      return showMenu([{ id: '0', label: a.label, head: true, enabled: false }, { type: 'separator' },
        { id: '2', label: a.main ? 'Sign in again' : 'Sign in...', icon: 'key', ...(a.main ? { note: 'Your normal login' } : {}) }, { id: '3', label: 'Open its folder', icon: 'folder', ...(a.main ? { enabled: false } : {}) },
        { type: 'separator' }, { id: '5', label: 'Auto-switch near a limit (set when in the account picker)', type: 'checkbox', checked: true }, { id: '6', label: 'Resets...', icon: 'refresh' },
        { type: 'separator' }, { id: '8', label: 'Remove...', icon: 'trash', danger: true, ...(a.main ? { enabled: false } : {}) }]);
    };
    window.multi.settingsMenu = () => {
      qw.menus += 1;
      const modes = [['each', 'Before each message'], ['risky', 'Also before risky commands'], ['manual', 'Only when I press "Checkpoint now"'], ['off', 'Off']];
      const cpMode = window.__cp ? window.__cp.mode : 'each';
      return showMenu([
        { id: '0', label: 'Keep this PC awake while chats work', type: 'checkbox', checked: !!org.keepAwake }, { id: '0b', label: 'Update Claude Code and Codex by itself', type: 'checkbox', checked: org.autoCli !== false }, { type: 'separator' }, // 0b: src/cliup.js (Dec 22, 2026)
        { id: '1', label: 'Compact list', type: 'checkbox', checked: !!org.compactList },
        { id: '1b', label: 'Folder names', type: 'checkbox', checked: org.folderNames !== false }, { type: 'separator' }, // the clean layout, the SIDEBAR (Dec 21, 2026); Folder names: round 2, the LIST (Dec 21, 2026)
        { id: '2', label: 'Checkpoints', icon: 'flag', sub: modes.map(([v, l], i) => ({ id: '2.' + i, label: l, type: 'radio', checked: cpMode === v })) },
        { id: '3', label: 'Schedules...', icon: 'clock' }, { id: '4', label: 'Unattended runs...', icon: 'shield' }, { id: '5', label: 'Messages when you are away...', icon: 'bell' },
        { type: 'separator' }, { id: '7', label: 'Notes...', icon: 'note' }, { id: '8', label: 'Recipes...', icon: 'bookmark' }, { id: '9', label: 'Import chat bundle...', icon: 'import' },
      ], {
        '0': () => { org.keepAwake = !org.keepAwake; emit('org', JSON.parse(JSON.stringify(org))); }, '0b': () => { org.autoCli = org.autoCli === false; },
        '1': () => { org.compactList = !org.compactList; emit('org', JSON.parse(JSON.stringify(org))); },
        '1b': () => { org.folderNames = org.folderNames === false; emit('org', JSON.parse(JSON.stringify(org))); }, // round 2, the LIST (Dec 21, 2026)
        ...Object.fromEntries(modes.map(([v], i) => ['2.' + i, () => window.multi.checkpointMode(v)])),
        '3': () => emit('ask', { kind: 'schedules' }), '4': () => emit('ask', { kind: 'unattended' }), '5': () => emit('ask', { kind: 'reach' }),
        '7': () => emit('ask', { kind: 'notes' }), '8': () => emit('ask', { kind: 'recipes' }), '9': () => emit('ask', { kind: 'import-bundle' }),
      });
    };
  }

  // ---------- each state's last step: what a person would have done to get there ----------
  const $ = (s) => document.querySelector(s);
  const typeInto = async (text, gap = 35) => { const box = $('#input'); box.focus(); for (const ch of text) { box.value += ch; box.dispatchEvent(new Event('input', { bubbles: true })); await wait(gap); } };
  // A Dot's chat shows none of the account, model, effort, mode, browser or file controls, and its box names the Dot;
  // while it waits, the activity line says so. Anything else is logged as DOT-CHECK FAILED (the gallery fails on it).
  const dotCheck = (waiting) => {
    const shown = (sel) => { const n = $(sel); return !!(n && n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden'); };
    const wrong = ['#attach-btn', '.acct-pick', '.joined', '#chrome', '#go-now'].filter(shown);
    if (shown('#mode')) wrong.push('#mode');
    if (!shown('#dot-who') || !/TAS/.test($('#dot-who').textContent)) wrong.push('no #dot-who naming TAS');
    if (!/^Message TAS/.test($('#input').placeholder || '')) wrong.push('placeholder "' + $('#input').placeholder + '"');
    if (waiting && !/Waiting for\s*TAS/.test(($('.activity') || {}).textContent || '')) wrong.push('no "Waiting for TAS" line');
    if (wrong.length) console.error('DOT-CHECK FAILED: ' + wrong.join(', '));
  };
  function picture(w, h, label) { // a stand-in screenshot for the attachment chips
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    g.fillStyle = '#1f6fb2'; g.fillRect(0, 0, w, h); g.fillStyle = '#d97757'; g.fillRect(w * 0.1, h * 0.2, w * 0.5, h * 0.5);
    g.fillStyle = '#fff'; g.font = `${Math.round(h / 8)}px Segoe UI`; g.fillText(label, w * 0.12, h * 0.85);
    return new Promise((r) => c.toBlob((b) => r(new File([b], label + '.png', { type: 'image/png' })), 'image/png'));
  }
  const STEPS = {
    // ---------- search in the messages (Dec 18, 2026) ----------
    // each state types a word into the search box and checks what the list shows under the titles
    ...Object.fromEntries(['results', 'none', 'indexing', 'indexing-none', 'off', 'many', 'long', 'error', 'progress', 'open'].map((mode) => ['search-' + mode, async () => {
      const bad = (m) => console.error('SEARCH-CHECK FAILED: ' + mode + ': ' + m);
      SEARCH.mode = mode === 'progress' || mode === 'open' ? 'results' : mode;
      const building = mode === 'indexing' || mode === 'indexing-none' || mode === 'progress';
      SEARCH.st = building ? { state: 'building', done: 1234, total: 5678, first: true, message: '' } : mode === 'off' ? { state: 'unavailable', done: 0, total: 0, first: false, message: 'Search needs Node.js 22.5 or newer on this PC' } : { state: 'ready', done: 0, total: 0, first: false, message: '' };
      emit('search-status', SEARCH.st); await wait(100);
      const note = $('#search-note'); const noteText = note && !note.hidden ? note.textContent : '';
      if (mode === 'progress') { // no query: only the progress under the box
        if (noteText !== 'Indexing chats: 1,234 of 5,678') bad('progress line is "' + noteText + '"');
        if ($('.msg-sect')) bad('"In messages" shows with nothing typed');
        return;
      }
      if (!building && noteText) bad('progress line shows when nothing is being indexed: ' + noteText);
      if (mode === 'indexing' && noteText !== 'Indexing chats: 1,234 of 5,678') bad('progress line under the box is "' + noteText + '"');
      const box = $('#search'); box.focus(); box.value = mode === 'none' || mode === 'indexing-none' ? 'quokkas' : mode === 'many' ? 'chat' : 'search';
      box.dispatchEvent(new Event('input', { bubbles: true })); await wait(800);
      const sect = $('.msg-sect'); if (!sect) { bad('no "In messages" part'); return; }
      sect.scrollIntoView({ block: 'start' }); await wait(80);
      const rows = [...sect.querySelectorAll('.msg-hit')]; const notes = [...sect.querySelectorAll('.msg-note')].map((n) => n.textContent);
      const head = sect.querySelector('.list-label span')?.textContent;
      if (head !== 'In messages') bad('heading is "' + head + '"');
      const want = { results: 6, none: 0, indexing: 6, 'indexing-none': 0, off: 0, many: 50, long: 3, error: 0, open: 6 }[mode];
      if (rows.length !== want) bad(rows.length + ' result rows, wanted ' + want);
      for (const r of rows) { if (!r.querySelector('.mh-title')?.textContent || !r.querySelector('.mh-when')?.textContent || !/^(You|Assistant|Claude|Codex|Gemini)/.test(r.querySelector('.mh-body b')?.textContent || '')) bad('a row is missing its title, date or speaker: ' + r.textContent.slice(0, 60)); }
      if (rows.length && !rows.some((r) => r.querySelector('mark'))) bad('no match is marked');
      const has = (re) => notes.some((n) => re.test(n));
      if (mode === 'none' && !has(/^No messages match "quokkas"\.$/)) bad('nothing-found line: ' + notes.join(' | '));
      if (mode === 'indexing' && !has(/^Still indexing chats \(1,234 of 5,678\): older chats may be missing\.$/)) bad('indexing line: ' + notes.join(' | '));
      if (mode === 'indexing-none' && !has(/^Nothing found yet for "quokkas"\. Still indexing chats/)) bad('indexing-nothing line: ' + notes.join(' | '));
      if (mode === 'off' && !has(/^Search needs Node\.js 22\.5 or newer on this PC$/)) bad('unavailable line: ' + notes.join(' | '));
      if (mode === 'error' && !has(/took too long/)) bad('error line: ' + notes.join(' | '));
      if (mode === 'many' && !has(/^Showing the first 50\./)) bad('many line: ' + notes.join(' | '));
      if (mode === 'results' && notes.length) bad('stray note: ' + notes.join(' | '));
      for (const r0 of rows) { if (r0.scrollWidth > r0.clientWidth + 1) bad('a long result is wider than its row: ' + [...r0.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().right > r0.getBoundingClientRect().right + 1).map((n) => n.className + ' ' + Math.round(n.getBoundingClientRect().right) + '>' + Math.round(r0.getBoundingClientRect().right)).join('; ')); }
      if (mode === 'open') { // a click opens that chat; Enter opens the first thing shown
        const opened = []; const realOpen = window.multi.open; window.multi.open = (k) => { opened.push(k); return realOpen(k); };
        const r = rows[1]; r.click(); await wait(500);
        if (opened[0] !== r.dataset.key) bad('a click opened ' + opened[0] + ', wanted ' + r.dataset.key);
        box.value = 'chat'; box.dispatchEvent(new Event('input', { bubbles: true })); await wait(700);
        const first = $('#chats .chat, #chats .msg-hit'); box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(500);
        if (!first || opened[1] !== first.dataset.key) bad('Enter opened ' + opened[1] + ', wanted ' + (first && first.dataset.key));
        window.multi.open = realOpen;
      }
    }])),
    ...Object.fromEntries(['results', 'none', 'indexing', 'off', 'many', 'long'].map((m) => ['phone-search-' + m, async () => { await STEPS['search-' + m](); }])),
    // ---------- key accounts (Dec 5, 2026): your own API key, any model ----------
    // the dialog open on OpenRouter, a key typed (hidden), its models listed and one picked: for the pictures
    byok: async () => {
      $('#add-acct').click(); await wait(150); $('#m-key').click(); await wait(300);
      $('#k-key').value = 'sk-or-v1-made-up-key-0123456789'; $('#k-list').click(); await wait(250);
      $('#k-model').value = 'google/gemini-3-pro';
    },
    // the whole flow, checked step by step: results in window.__byokResult
    'byok-test': async () => {
      const r = {}; const vis = (s) => { const e = $(s); if (!e || e.hidden) return false; const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0; }; // fixed dialogs have no offsetParent
      $('#add-acct').click(); await wait(150);
      r.linkShown = vis('#m-key') && /API key/.test($('#m-key').textContent);
      $('#m-key').click(); await wait(300);
      r.signInClosed = $('#modal').hidden; r.dialogOpen = vis('#keydlg');
      const opts = [...$('#k-provider').options].map((o) => o.value);
      r.providers = JSON.stringify(opts) === JSON.stringify(['openrouter', 'anthropic', 'openai', 'anthropic-compatible', 'openai-compatible']);
      r.openRouterAsksWhichAgent = vis('#k-engine') && !vis('#k-base-row') && /hundreds of models/.test($('#k-help').textContent);
      r.keyHidden = $('#k-key').type === 'password';
      const pick = (v) => { $('#k-provider').value = v; $('#k-provider').dispatchEvent(new Event('change')); };
      pick('anthropic-compatible'); await wait(50);
      r.customAsksAddress = vis('#k-base-row') && !vis('#k-engine') && $('#k-base').placeholder === 'https://api.deepseek.com/anthropic';
      pick('openrouter'); await wait(50);
      $('#k-list').click(); await wait(150);
      r.noKeyNoList = $('#k-msg').classList.contains('bad') && /key/i.test($('#k-msg').textContent);
      $('#k-key').value = 'sk-or-v1-made-up-key-0123456789'; $('#k-list').click(); await wait(200);
      r.listed = [...$('#k-models').options].map((o) => o.value).join(',') === 'google/gemini-3-pro,openai/gpt-5,x-ai/grok-4' && /3 models/.test($('#k-msg').textContent);
      document.querySelector('input[name=keng][value=codex]').checked = true;
      $('#k-model').value = 'openai/gpt-5';
      $('#k-form').requestSubmit(); await wait(250);
      const added = (window.__keyAdded || [])[0] || {};
      r.added = added.provider === 'openrouter' && added.engine === 'codex' && added.model === 'openai/gpt-5' && added.key === 'sk-or-v1-made-up-key-0123456789' && (added.models || []).length === 3;
      r.closedAndCleared = $('#keydlg').hidden && $('#k-key').value === '';
      const row = [...document.querySelectorAll('#accounts .acct')].find((x) => x.textContent.includes('OpenRouter, openai/gpt-5'));
      r.rowSaysKey = !!row && /API key/.test(row.textContent) && !row.textContent.includes('sk-or');
      // its menu's "Change key or model...": the same dialog, its provider fixed, the key left empty to keep the saved one
      emit('ask', { kind: 'edit-key', id: 'key-x', name: '', byok: { provider: 'openrouter', engine: 'codex', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-5', models: ['openai/gpt-5', 'x-ai/grok-4'] } }); await wait(300);
      r.editOpens = vis('#keydlg') && $('#k-title').textContent === 'Change key or model' && $('#k-provider').disabled && $('#k-model').value === 'openai/gpt-5' && $('#k-key').value === '' && /keep/.test($('#k-key').placeholder) && $('#k-ok').textContent === 'Save';
      $('#k-model').value = 'x-ai/grok-4'; $('#k-form').requestSubmit(); await wait(200);
      const ed = (window.__keyEdited || [])[0] || {};
      r.edited = ed.id === 'key-x' && ed.model === 'x-ai/grok-4' && ed.key === '' && $('#keydlg').hidden;
      $('#add-acct').click(); await wait(150); $('#m-key').click(); await wait(250);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(100);
      r.escapeCloses = $('#keydlg').hidden;
      window.__byokResult = r; console.log('BYOK ' + JSON.stringify(r));
    },
    // ---------- Claude reads what you send while it works (Dec 3, 2026): a long step, one message that waits for it
    // (Read it now, Take back) and one sent now ----------
    readnow: async () => {
      const key = 'claude:long'; const T = (ago) => new Date(Date.now() - ago).toISOString();
      const step = { name: 'Bash', detail: 'cd /c/Users/demo/vision-train && bash watch.sh "2026-12-02T15:57:06Z"', id: 'w1', at: Date.now() - 4 * 60000 };
      emit('append', { key, items: [{ role: 'user', text: 'Watch the Deal Vision run and tell me when the CI for #1318 is green.', ts: T(5 * 60000), via: 'Tasmeer Multi' }] });
      lives[key] = { user: 'Watch the Deal Vision run', text: '', thinking: '', phase: 'tool', account: accounts[0].label, engine: 'claude', startedAt: Date.now() - 5 * 60000, running: [step], step, steps: 28,
        said: [{ id: 'sa', text: 'just answer the buyer one for now please', at: Date.now() - 50000, taken: false, now: false }, { id: 'sb', text: 'and skip the Deal Vision check today', at: Date.now() - 2000, taken: false, now: true }] };
      emit('live', { key, live: { ...lives[key] } });
    },
    // ---------- GPT rests inside its turn (Dec 31, 2026): the line says when it looks again, calm; what you type wakes it ----------
    resting: async () => {
      const key = 'codex:mail'; $(`#chats .chat[data-key="${key}"]`)?.click(); await wait(400);
      emit('append', { key, items: [{ role: 'user', text: 'Watch the release build and tell me when it is green. Look every half hour.', ts: new Date(Date.now() - 6 * 60000).toISOString(), via: 'Tasmeer Multi' }] });
      const rest = () => ({ user: 'Watch the release build', text: '', thinking: '', phase: 'resting', until: Date.now() + 24 * 60000, running: [], step: null, steps: 3, sub: null, subSteps: 0, account: 'main@example.com', engine: 'codex', error: null, suggest: null, startedAt: Date.now() - 6 * 60000, said: [] });
      lives[key] = rest(); emit('live', { key, live: { ...lives[key] } }); await wait(250);
      const w = []; const inp = $('#input'); const act = () => document.querySelector('#log .activity.rest'); const type = (t) => { inp.value = t; inp.dispatchEvent(new Event('input', { bubbles: true })); };
      if (!/^Resting, looks again at \d{1,2}:\d\d.*\. Write to it and it wakes\./.test(act()?.querySelector('.act-verb')?.textContent || '')) w.push('the line says: ' + (act()?.textContent || 'nothing'));
      if (act() && [...act().querySelectorAll('.live-mark *')].some((x) => getComputedStyle(x).animationName !== 'none')) w.push('the mark moves while it rests');
      type('how is it going?'); await wait(80);
      const now = $('#go-now'); if (now.hidden || now.textContent !== 'Send now' || !/GPT reads it/.test(now.title)) w.push('the button: ' + (now.hidden ? '(hidden)' : now.textContent + ' / ' + now.title));
      $('#go').click(); await wait(250); // (the send button: a phone's Enter is a new line)
      const said = document.querySelector('#log .said'); if (!said || !/GPT reads it/.test(said.textContent) || document.querySelector('#log .queued')) w.push('it did not go into the reply: ' + (said?.textContent || 'queued'));
      if (said?.querySelector('.said-read, .said-back')) w.push('GPT offers Read it now or Take back');
      type(''); lives[key] = rest(); emit('live', { key, live: { ...lives[key] } }); await wait(200);
      if (w.length) console.error('REST-CHECK FAILED: ' + w.join('; '));
    },
    'phone-resting': async () => { await STEPS.resting(); },
    // ---------- side chats (Dec 3, 2026): one open beside the chat, answering; and the side panel's self-test ----------
    sidechat: async () => {
      const key = makeSide('claude:long', 120); await wait(300);
      const step = { name: 'Read', detail: HOME + '\\tasmeer-multi\\src\\hub\\index.js', id: 'r1', at: Date.now() - 4000 };
      lives[key] = { user: 'Before we change the deploy step, what would break if the token check moved into the hub?', text: '', thinking: '', phase: 'tool', account: accounts[0].label, engine: 'claude',
        startedAt: Date.now() - 23000, running: [step], step, steps: 3, said: [] };
      emit('live', { key, live: { ...lives[key] } });
    },
    // side chats take screenshots and files like the main box (Dec 7, 2026; Tasmeer: "in the Side chat, it doent take the
    // things that main chat does, 1 screnehsots, 2 docs and stuff")
    'side-attach': async () => {
      makeSide('claude:long', 120); await wait(300);
      const dt = new DataTransfer(); dt.items.add(await picture(1600, 900, 'Screenshot 2026-12-07 214455'));
      $('#sc-input').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); await wait(200);
      const d2 = new DataTransfer(); d2.items.add(new File([new Uint8Array(48213)], 'Vendor agreement - Acme Hosting - signed renewal (August).pdf', { type: 'application/pdf' }));
      $('#sidechat').dispatchEvent(new DragEvent('drop', { dataTransfer: d2, bubbles: true, cancelable: true })); await wait(200);
      const box = $('#sc-input'); box.value = 'does this match the contract?'; box.dispatchEvent(new Event('input', { bubbles: true }));
    },
    'side-attach-test': async () => {
      const fails = []; const check = (ok, what) => { if (!ok) fails.push(what); };
      const key = makeSide('claude:long', 120); await wait(300);
      const chips = (sel) => document.querySelectorAll(sel + ' .file-chip').length;
      check(!!$('#sc-attach-btn') && $('#sc-attach-btn').getBoundingClientRect().width > 0, 'the side box has its own attach button');
      const dt = new DataTransfer(); dt.items.add(await picture(1200, 700, 'Screenshot 2026-12-07 214455'));
      $('#sc-input').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); await wait(250);
      check(chips('#sc-attach') === 1 && !!$('#sc-attach .file-chip img'), 'a pasted screenshot shows as a picture in the side box');
      check(chips('#attach') === 0, 'not in the main box');
      const d2 = new DataTransfer(); d2.items.add(new File([new Uint8Array(2048)], 'notes.pdf', { type: 'application/pdf' }));
      $('#sc-log').dispatchEvent(new DragEvent('drop', { dataTransfer: d2, bubbles: true, cancelable: true })); await wait(250);
      check(chips('#sc-attach') === 2 && chips('#attach') === 0, 'a file dropped on the side panel goes to the side box only');
      check(!$('#sc-go').disabled, 'files alone can be sent');
      [...document.querySelectorAll('#sc-attach .file-chip')].find((c) => /notes\.pdf/.test(c.textContent)).querySelector('button').click(); await wait(100);
      check(chips('#sc-attach') === 1, 'a file can be taken off');
      const sent = []; const realSend = window.multi.send;
      window.multi.send = (k, t, f) => { sent.push([k, t, f]); return Promise.resolve('sent'); };
      const box = $('#sc-input'); box.value = 'what is on this screen?'; box.dispatchEvent(new Event('input', { bubbles: true }));
      box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await wait(250);
      check(sent.length === 1 && sent[0][0] === key && sent[0][1] === 'what is on this screen?' && Array.isArray(sent[0][2]) && sent[0][2].length === 1 && /Screenshot 2026-12-07 214455/.test(sent[0][2][0]), 'sent to the side chat with its file: ' + JSON.stringify(sent));
      check(chips('#sc-attach') === 0 && $('#sc-attach').hidden && box.value === '', 'the side box is empty after sending');
      const d3 = new DataTransfer(); d3.items.add(new File([new Uint8Array(10)], 'only-a-file.txt', { type: 'text/plain' }));
      $('#sidechat').dispatchEvent(new DragEvent('drop', { dataTransfer: d3, bubbles: true, cancelable: true })); await wait(250);
      box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await wait(250);
      check(sent.length === 2 && sent[1][1] === '' && sent[1][2].length === 1, 'a file with no words goes too');
      window.multi.send = (k, t, f) => { sent.push([k, t, f]); return Promise.resolve('refused'); };
      const d4 = new DataTransfer(); d4.items.add(new File([new Uint8Array(10)], 'kept.txt', { type: 'text/plain' }));
      $('#sidechat').dispatchEvent(new DragEvent('drop', { dataTransfer: d4, bubbles: true, cancelable: true })); await wait(250);
      box.value = 'refused one'; box.dispatchEvent(new Event('input', { bubbles: true }));
      box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await wait(300);
      check(chips('#sc-attach') === 1 && box.value === 'refused one', 'a refused send gives the words and the file back');
      window.multi.send = realSend;
      const d5 = new DataTransfer(); d5.items.add(new File([new Uint8Array(10)], 'main.txt', { type: 'text/plain' }));
      $('#main').dispatchEvent(new DragEvent('drop', { dataTransfer: d5, bubbles: true, cancelable: true })); await wait(250);
      check(chips('#attach') === 1 && chips('#sc-attach') === 1, 'a drop on the main chat still goes to the main box');
      if (fails.length) console.error('SIDE-ATTACH-TEST FAILED: ' + fails.join(' | ')); else console.log('SIDE-ATTACH-TEST OK');
    },
    'sidechat-test': async () => {
      const r = {}; const vis = (s) => { const n = $(s); return !!n && !n.hidden && n.getBoundingClientRect().width > 0; };
      window.__calls = [];
      $('#side-chat').click(); await wait(250);
      r.buttonAsks = window.__calls.some((c) => c.fn === 'sideMenu' && c.args[0] === 'claude:long');
      const key = makeSide('claude:long', 30); await wait(400); // what picking "30 minutes" in the menu does
      r.opensBeside = vis('#sidechat') && vis('#main') && $('#main').getBoundingClientRect().width >= 320 && $('#sidechat').getBoundingClientRect().width >= 320;
      r.showsMain = $('#sc-log').querySelectorAll('.blk').length > 0;
      const before = $('#log').querySelectorAll('.blk').length; const sent = []; const realSend = window.multi.send;
      window.multi.send = (k, t) => { sent.push([k, t]); return Promise.resolve('sent'); };
      const box = $('#sc-input'); box.value = 'side question'; box.dispatchEvent(new Event('input', { bubbles: true }));
      box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await wait(250);
      window.multi.send = realSend;
      r.sendsToSide = sent.length === 1 && sent[0][0] === key && sent[0][1] === 'side question' && $('#log').querySelectorAll('.blk').length === before && box.value === '';
      const likeMain = $('#sc-mode').value === 'full' && /^Bypass mode/.test($('#sc-note').textContent) && [...$('#sc-mode').options].map((o) => o.value).join() === 'full,edit,ask';
      window.__calls = [];
      const mode = $('#sc-mode'); mode.value = 'ask'; mode.dispatchEvent(new Event('change', { bubbles: true })); await wait(150);
      r.modeLikeMain = likeMain && window.__calls.some((c) => c.fn === 'setPrefs' && c.args[0] === key && c.args[1].mode === 'ask') && /^Ask mode/.test($('#sc-note').textContent);
      r.countdown = /^deletes in /.test($('#sc-left').textContent);
      const mainText = $('#log').textContent;
      lives[key] = { user: 'side question', text: '', thinking: '', phase: 'thinking', account: accounts[0].label, engine: 'claude', startedAt: Date.now(), running: [], steps: 0, said: [] };
      emit('live', { key, live: { ...lives[key] } }); await wait(250);
      r.liveBeside = /is working/.test($('#sc-log').textContent) && $('#log').textContent === mainText;
      delete lives[key]; emit('live', { key, live: null }); await wait(150);
      window.__calls = [];
      $('#sc-close').click(); await wait(300);
      const closed = !vis('#sidechat') && !window.__calls.some((c) => c.fn === 'sideDelete');
      $('#side-chat').click(); await wait(400);
      r.closeKeeps = closed && vis('#sidechat') && window.__calls.some((c) => c.fn === 'sideOpen' && c.args[0] === key);
      sidesNow = []; emit('side-gone', { key, why: 'expired' }); emit('sides', []); await wait(400);
      r.goneCloses = !vis('#sidechat') && [...document.querySelectorAll('.tm-toast')].some((t) => /Side chat deleted: its time ran out\./.test(t.textContent));
      // a side chat of another chat (another device's, sent again) is not shown beside this one
      emit('side-view', { key: 'mixed:sideother', parent: 'claude:other-chat', parentTitle: 'Another chat', engine: 'mixed', cwd: '', title: 'Side chat: Another chat', items: [], expiresAt: Date.now() + 60000 }); await wait(300);
      r.ignoresOther = !vis('#sidechat');
      window.__sidechatResult = r; console.log('SIDECHAT ' + JSON.stringify(r));
    },
    // ---------- a worktree for each chat (Dec 18, 2026) ----------
    // the new-chat switch: off at first, one click turns it on and the hint changes; a failure is a console error
    'wt-new': async () => {
      await wait(250); const row = $('#wt-row'); const sw = $('#wt-switch');
      if (!row || row.hidden) { console.error('WT-NEW-CHECK FAILED: the switch is not shown in a git folder'); return; }
      if (sw.getAttribute('aria-checked') !== 'false' || !/Off/.test($('#wt-hint').textContent)) console.error('WT-NEW-CHECK FAILED: not off at first: ' + $('#wt-hint').textContent);
      sw.click(); await wait(250);
      if (sw.getAttribute('aria-checked') !== 'true' || !/own folder and branch/.test($('#wt-hint').textContent)) console.error('WT-NEW-CHECK FAILED: not on after a click: ' + $('#wt-hint').textContent);
      const tags = [...document.querySelectorAll('#chats .wt-tag')].map((x) => x.textContent);
      if (tags.length !== 3 || !tags[0].startsWith('tm/')) console.error('WT-NEW-CHECK FAILED: branch tags on the rows: ' + tags.join(' | '));
    },
    'phone-wt-new': async () => { $('#new').click(); await wait(350); await STEPS['wt-new'](); },
    // a message was sent from a new chat in a repository with the switch on: the chat says what it is doing
    'wt-setup': async () => {
      await STEPS['wt-new'](); await typeInto('Fix the login bug where the code is asked twice', 4);
      lives.new = { user: 'Fix the login bug where the code is asked twice', text: '', thinking: '', phase: 'setup', setup: 'Setting up the worktree...', prep: '', account: 'main@example.com', engine: 'claude', error: null, suggest: null, startedAt: Date.now() - 4000, step: null, running: [], sub: null, steps: 0, subSteps: 0, said: [] };
      emit('live', { key: 'new', live: { ...lives.new } }); await wait(400);
      if (!/Setting up the worktree\.\.\./.test($('#log').textContent)) console.error('WT-SETUP-CHECK FAILED: the setup line is missing: ' + $('#log').textContent.slice(0, 120));
    },
    // a chat whose worktree folder was removed: it stays, the notice says how to bring the folder back
    'wt-gone': async () => {
      await wait(300); const n = $('#notice');
      if (n.hidden || !/worktree folder was removed/.test(n.textContent) || !/git worktree add/.test(n.textContent) || !/refs\/tasmeer\/removed\//.test(n.textContent)) console.error('WT-GONE-CHECK FAILED: notice: ' + n.textContent);
      const gone = document.querySelector('#chats .chat[data-key="claude:wt2"] .wt-tag.gone'); if (!gone) console.error('WT-GONE-CHECK FAILED: the row has no "gone" tag');
    },
    'phone-wt-gone': async () => { $('#chats .chat[data-key="claude:wt2"]')?.click(); await wait(450); await STEPS['wt-gone'](); },
    // "Needs you": on top of the list with counts; each row says what it waits for
    needs: async () => {
      await wait(300); const h = document.querySelector('#chats .group');
      if (!h || !/Needs you/.test(h.textContent) || h.querySelector('.count').textContent !== '5') console.error('NEEDS-CHECK FAILED: heading: ' + (h && h.textContent));
      const sub = document.querySelector('#chats .needs-sub'); if (!sub || !/3 waiting for your answer, 2 stopped by a usage limit/.test(sub.textContent)) console.error('NEEDS-CHECK FAILED: counts: ' + (sub && sub.textContent));
      const why = [...document.querySelectorAll('#chats .chat[data-where="needs"] .need-why')].map((x) => x.textContent).join(',');
      if (why !== 'Question,Permission,Plan,Limit,Limit') console.error('NEEDS-CHECK FAILED: reasons: ' + why);
      const keys = [...document.querySelectorAll('#chats .chat')].map((x) => x.dataset.key); if (new Set(keys).size !== keys.length) console.error('NEEDS-CHECK FAILED: a chat is listed twice');
    },
    'phone-needs': async () => { await STEPS.needs(); },
    // ---------- phone-* (Dec 3, 2026): what each shows, and the phone's own self-test ----------
    'phone-chat': async () => { $('#chats .chat[data-key="claude:long"]')?.click(); },
    // a Dot's chat (Dec 11, 2026): no account, model, mode, browser or file controls; who you write to instead.
    // Checked here: none of those controls shows, and the box names the Dot.
    'dot': async () => { await wait(200); dotCheck(); },
    'dot-waiting': async () => { await wait(200); await typeInto('Move the dentist reminder to 4:15 PM, I have a call at 2:30', 6); $('#composer').requestSubmit(); await wait(900); dotCheck(true); },
    'phone-dot': async () => { $('#chats .chat[data-key="dot:dot_tas"]')?.click(); await wait(450); dotCheck(); },
    'phone-dot-waiting': async () => { $('#chats .chat[data-key="dot:dot_tas"]')?.click(); await wait(450); await typeInto('Move the dentist reminder to 4:15 PM', 6); $('#composer').requestSubmit(); await wait(900); dotCheck(true); },
    'phone-byok': async () => { await STEPS.byok(); }, // the API key dialog on the phone
    'phone-readnow': async () => { $('#chats .chat[data-key="claude:long"]')?.click(); await wait(400); await STEPS.readnow(); }, // a message waiting behind a long step, on the phone
    'phone-sidechat': async () => { $('#chats .chat[data-key="claude:long"]')?.click(); await wait(400); await STEPS.sidechat(); }, // a side chat answering, on its own screen
    'phone-working': async () => { $('#chats .chat[data-key="claude:desk"]')?.click(); await wait(300); await typeInto('also add the release date', 4); },
    'phone-new': async () => { $('#new').click(); },
    'phone-ask': async () => { $('#chats .chat[data-key="claude:long"]')?.click(); },
    // Fork in a chat's menu (Dec 10, 2026): the menu's first level, Fork just after Side chat; a failure is a console error
    'phone-fork': async () => { $('#chats .chat[data-key="claude:long"]')?.click(); await wait(400); $('#chat-more').click(); await wait(350); const labels = [...document.querySelectorAll('.tm-item .tm-label')].map((x) => x.textContent); if (labels.indexOf('Fork') !== labels.indexOf('Side chat') + 1 || labels.indexOf('Fork') < 1) console.error('PHONE-FORK FAILED: ' + labels.join(' | ')); },
    'phone-menu': async () => { $('#chats .chat[data-key="claude:long"]')?.click(); await wait(400); $('#chat-more').click(); await wait(350); [...document.querySelectorAll('.tm-item')].find((b) => /Move to folder/.test(b.textContent))?.click(); },
    'phone-accounts': async () => { $('#phone-accts').click(); },
    'phone-moved': async () => { $('#chats .chat[data-key="claude:desk"]')?.click(); }, // auto-switch (Dec 6, 2026): the note above the reply
    // auto-switch inside the account switcher (Dec 7, 2026): the list open with its panel open
    autoswitch: async () => { $('#who-pill').click(); await wait(300); if (!$('.as-open[aria-expanded="true"]')) $('.as-open')?.click(); await wait(300); },
    'phone-autoswitch': async () => { $('#chats .chat[data-key="claude:long"]')?.click(); await wait(400); $('#who-pill').click(); await wait(300); if (!$('.as-open[aria-expanded="true"]')) $('.as-open')?.click(); await wait(300); },
    // limit resets (Dec 8, 2026): an account's resets open from its row's chip
    resets: async () => { $('#accounts .reset-chip')?.click(); await wait(500); },
    'phone-resets': async () => {
      $('#phone-accts').click(); await wait(400); document.querySelector('.reset-chip')?.click(); await wait(500);
      // opened from the accounts sheet, the resets must sit on top of it: what a tap in the dialog's middle reaches is the dialog
      const d = $('#resetdlg .dialog').getBoundingClientRect(); const hit = document.elementFromPoint(d.left + d.width / 2, d.top + 40);
      if ($('#resetdlg').hidden || !hit || !hit.closest('#resetdlg')) console.error('PHONE-RESETS FAILED: the resets dialog is under ' + (hit ? (hit.className || hit.tagName) : 'nothing'));
    },
    // its self-test: the chip, the list, Use asking once more (Cancel sends nothing), the use, the list after; a failure is a console error
    'resets-test': async () => {
      const fails = []; const check = (ok, what) => { if (!ok) fails.push(what); };
      const chip = $('#accounts .reset-chip');
      check(chip && /^3 resets, one ends /.test(chip.textContent) && chip.classList.contains('soon') && !chip.classList.contains('later'), 'the row says 3 resets held, one ending soon: ' + (chip && chip.textContent));
      const held = [...document.querySelectorAll('#accounts .reset-chip')].find((c) => c.textContent === '2 resets');
      check(held && held.classList.contains('later') && /None can be used/.test(held.title), 'a row holding resets none of which can be used this minute is dimmed and says why');
      chip.click(); await wait(500);
      const rows = () => [...document.querySelectorAll('#rs-list .rs-item')];
      check(!$('#resetdlg').hidden && rows().length === 3, 'the dialog lists the 3 resets');
      check(/Not now: cooling down/.test(rows()[2].textContent) && !rows()[2].querySelector('.rs-use'), 'one not usable says why, with no Use');
      check(/Use by .*\(in \d+ h\)/.test(rows()[0].querySelector('.rs-ends').textContent) && rows()[0].querySelector('.rs-ends').classList.contains('soon'), 'the one ending within two days says so');
      window.__resetUses = [];
      rows()[0].querySelector('.rs-use').click(); await wait(50);
      check(/Use it now\?/.test(rows()[0].textContent), 'Use asks once more');
      [...rows()[0].querySelectorAll('button')].find((b) => b.textContent === 'Cancel').click(); await wait(50);
      check(window.__resetUses.length === 0 && !!rows()[0].querySelector('.rs-use'), 'Cancel uses nothing');
      rows()[0].querySelector('.rs-use').click(); await wait(50);
      [...rows()[0].querySelectorAll('button')].find((b) => b.textContent === 'Use reset').click(); await wait(400);
      check(JSON.stringify(window.__resetUses) === JSON.stringify([['c-main', 'full-reset-2611']]), 'one use, of that reset: ' + JSON.stringify(window.__resetUses));
      check(/Reset used/.test($('#rs-msg').textContent) && $('#rs-msg').classList.contains('ok') && rows().length === 2, 'it says what happened and lists what is left');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(50);
      check($('#resetdlg').hidden, 'Escape closes it');
      if (fails.length) console.error('RESETS-TEST FAILED: ' + fails.join(' | ')); else console.log('RESETS-TEST OK');
    },
    // its self-test: a slider, a target and the switch each save what they show; a failure is a console error (the gallery counts them)
    'autoswitch-test': async () => {
      const fails = []; const check = (ok, what) => { if (!ok) fails.push(what); };
      $('#who-pill').click(); await wait(300);
      check($('.as-sum') && /10% of 5-hour or 2% of week, to work@example\.com/.test($('.as-sum').textContent), 'summary shows the saved rule: ' + ($('.as-sum') || {}).textContent);
      if (!$('.as-open[aria-expanded="true"]')) $('.as-open').click(); await wait(200);
      const range = document.querySelectorAll('.as-row input[type=range]')[0];
      range.value = '25'; range.dispatchEvent(new Event('input')); range.dispatchEvent(new Event('change')); await wait(50);
      check(/25% left/.test(range.parentElement.querySelector('.as-val').textContent), 'the slider shows its value');
      check(/at 25% of 5-hour/.test($('.as-sum').textContent), 'the summary follows the slider');
      const anyOpt = [...document.querySelectorAll('.as-opt')].find((b) => /most room/.test(b.textContent)); anyOpt.click(); await wait(50);
      check(anyOpt.getAttribute('aria-checked') === 'true' && document.querySelectorAll('.as-opt[aria-checked="true"]').length === 1, 'one target is picked');
      $('.as-head .switch').click(); await wait(50);
      check($('.as-head .switch').getAttribute('aria-checked') === 'false' && /Off/.test($('.as-sum').textContent), 'the switch turns it off');
      const calls = JSON.stringify(window.__autoSwitchCalls || []);
      check(calls === JSON.stringify([{ account: 'c-main', rule: { fiveHour: 25 } }, { account: 'c-main', rule: { to: 'any' } }, { on: false }]), 'saved calls: ' + calls);
      check(!!$('#who-pop:not([hidden])'), 'the list stayed open while the panel was used');
      if (fails.length) console.error('AUTOSWITCH-TEST FAILED: ' + fails.join(' | ')); else console.log('AUTOSWITCH-TEST OK');
    },
    'phone-acctmenu': async () => { $('#phone-accts').click(); await wait(400); window.multi.accountMenu('c-tc'); }, // its switch in an account's menu
    'phone-signin': async () => { window.tmUI.signin({ flow: 'f1', kind: 'claude', label: 'claude.second.account@example-company.com', step: 'link', url: 'https://claude.ai/oauth/authorize?demo=1', paste: true }); },
    'phone-folders': async () => { $('#new').click(); await wait(400); window.multi.pickFolder(); },
    'phone-settings': async () => { $('#phone-more').click(); },
    'phone-pair': async () => { window.tmUI.pairScreen({ code: 'K7PX2M9Q' }); },
    'phone-offline': async () => { $('#chats .chat[data-key="claude:long"]')?.click(); await wait(300); window.tmUI.offline(true); },
    'phone-inactive': async () => { window.tmUI.inactive(true); },
    'phone-test': async () => {
      const r = {}; const d = document.documentElement; const row = () => $('#chats .chat[data-key="claude:long"]');
      r.listFirst = d.classList.contains('phone') && d.dataset.screen === 'list';
      row().click(); await wait(450);
      r.opensChat = d.dataset.screen === 'chat';
      history.back(); await wait(450);
      r.backToList = d.dataset.screen === 'list';
      row().click(); await wait(450);
      $('#chat-more').click(); await wait(350);
      const sheetOpen = !!document.querySelector('.tm-layer:not(.leaving) .tm-sheet');
      history.back(); await wait(450);
      r.sheetBackCloses = sheetOpen && !document.querySelector('.tm-layer:not(.leaving)') && d.dataset.screen === 'chat';
      history.back(); await wait(450);
      window.__menuCalls = [];
      const b = row(); const rc = b.getBoundingClientRect();
      const o = { pointerType: 'touch', pointerId: 7, isPrimary: true, clientX: rc.left + 30, clientY: rc.top + 12, bubbles: true };
      b.dispatchEvent(new PointerEvent('pointerdown', o)); await wait(560); b.dispatchEvent(new PointerEvent('pointerup', o));
      r.longPressMenu = window.__menuCalls.includes('claude:long');
      window.tmUI.closeAll(); await wait(350);
      // a real tap next (finger down, up, click): the long press's own click never came, as when the sheet took
      // the finger, and must not swallow this one
      const tap = (n) => { const q = n.getBoundingClientRect(); const p = { ...o, clientX: q.left + 30, clientY: q.top + 12 }; n.dispatchEvent(new PointerEvent('pointerdown', p)); n.dispatchEvent(new PointerEvent('pointerup', p)); n.click(); };
      tap(row()); await wait(450);
      r.tapAfterLongPress = d.dataset.screen === 'chat';
      const c = $('#composer').getBoundingClientRect();
      r.composerAboveBottom = c.bottom <= innerHeight && c.bottom >= innerHeight - 120;
      r.hiddenDesktopOnly = ['#reveal', '#mic', '#speaker', '#attach-btn'].every((s) => getComputedStyle($(s)).display === 'none');
      // side chats (Dec 3, 2026): from the chat's menu, Side chat > 30 minutes opens the side screen; Back returns to the chat
      if (d.dataset.screen !== 'chat') { row().click(); await wait(450); }
      const tapItem = (label) => [...document.querySelectorAll('.tm-layer:not(.leaving) .tm-item')].find((b) => b.textContent.trim().startsWith(label));
      $('#chat-more').click(); await wait(350);
      tapItem('Side chat')?.click(); await wait(300);
      tapItem('30 minutes')?.click(); await wait(700);
      const sideShown = d.dataset.screen === 'sidechat' && !$('#sidechat').hidden && $('#sidechat').getBoundingClientRect().width >= innerWidth - 2;
      history.back(); await wait(600);
      r.sideScreen = sideShown && d.dataset.screen === 'chat' && $('#sidechat').hidden;
      // the side chat sent again (the phone came back online) does not pull the phone off its list
      window.dispatchEvent(new Event('tm-back')); await wait(500); // back to the list, as Back does with nothing open
      const onList = d.dataset.screen === 'list'; const s1 = sidesNow[sidesNow.length - 1];
      emit('side-view', { key: s1.key, parent: s1.parent, parentTitle: s1.parentTitle, engine: 'mixed', cwd: '', title: s1.title, items: [], expiresAt: s1.expiresAt, again: true }); await wait(400);
      r.sideStaysOnList = onList && d.dataset.screen === 'list';
      window.__phoneResult = r; console.log('PHONE ' + JSON.stringify(r));
    },
    slash: () => typeInto('/un', 10),
    now: () => typeInto('also add the release date to the page', 5), // a reply runs and you type: Send now shows
    menu: () => $('#who-pill')?.click(),
    'mixed-menu': () => $('#who-pill')?.click(), // a chat Claude and GPT share: both kinds of account to pick from
    modal: () => $('#add-acct')?.click(),
    voice: () => $('#input')?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })),
    attach: async () => {
      const dt = new DataTransfer();
      dt.items.add(await picture(1600, 900, 'Screenshot 2026-11-24 021455'));
      dt.items.add(new File([new Uint8Array(48213)], 'Vendor agreement - Acme Hosting - signed renewal (August).pdf', { type: 'application/pdf' }));
      $('#main').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
      await wait(200); await typeInto('compare these two', 5);
    },
    fold: () => { const d = document.querySelector('#log details.steps'); if (d) { d.open = true; d.scrollIntoView({ block: 'center' }); } },
    // a picture you sent, opened inside the app
    viewer: async () => { await wait(300); $('#log .sent-img')?.click(); await wait(300); },
    // unsent messages kept per chat: a picture and words waiting here, words waiting in another chat and in a new one
    drafts: async () => {
      try { localStorage.setItem('tm-draft:claude:g1', 'ask Dana whether the onboarding copy is final'); localStorage.setItem('tm-draft:new', 'compare the two release pages'); } catch { /* storage off */ }
      const dt = new DataTransfer(); dt.items.add(await picture(1600, 900, 'Screenshot 2026-11-26 203114'));
      $('#input').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
      await wait(300); await typeInto('why does this row still say 3m', 5);
    },
    accounts: async () => { window.SideUI.open('accts'); await wait(250); const a = $('#accounts'); a.scrollTop = a.scrollHeight; }, // the Codex accounts: three usage windows, a same-login warning (the accounts popover, Dec 21, 2026)
    // a chat that used your browser: its steps unfolded (the README's picture)
    'browser-chat': async () => { await wait(200); document.querySelectorAll('#log details.steps').forEach((x) => { x.open = true; }); await wait(250); },
    // the Browsers panel: one profile in every state, a long name, an older extension
    browsers: async () => { await wait(200); window.SideUI.open('browsers'); await wait(250); }, // the browsers popover (Dec 21, 2026)
    // plugging a profile in: the three steps, the copied folder, waiting for the extension
    'browser-setup': async () => { await wait(200); document.querySelector('#browsers .brow[data-id="chrome:Profile 1"] .bconnect').click(); await wait(300); },
    // the panel, the setup dialog and the globe per chat, checked step by step: results in window.__browsersResult
    'browsers-test': async () => {
      const r = {}; const errs = []; const onErr = (e) => errs.push(String((e && (e.reason || e.message)) || e));
      window.addEventListener('error', onErr); window.addEventListener('unhandledrejection', onErr);
      const until = async (fn, ms) => { const end = performance.now() + ms; while (!fn() && performance.now() < end) await wait(50); return fn(); };
      const row = (id) => document.querySelector(`#browsers .brow[data-id="${id}"]`);
      const words = (id) => row(id).querySelector('.bstate').textContent;
      await wait(300);
      r.rows6 = document.querySelectorAll('#browsers .brow').length === 6;
      const sw0 = row('chrome:Default').querySelector('.bsites .switch');
      r.askSwitchOn = !!sw0 && sw0.getAttribute('aria-checked') === 'true' && row('chrome:Default').querySelector('.bsites-label').textContent === 'Ask before new sites' && !row('chrome:Profile 1').querySelector('.bsites');
      sw0.click(); await wait(100);
      const asked = (window.__calls || []).find((c) => c.fn === 'browserAskSites');
      r.askSwitchCalls = !!asked && JSON.stringify(asked.args) === JSON.stringify(['chrome:Default', false]) && sw0.getAttribute('aria-checked') === 'false';
      sw0.click(); await wait(100);
      const chips = [...row('chrome:Default').querySelectorAll('.bchip')];
      r.chips = chips.length === 2 && chips[0].dataset.site === 'app.example.com' && chips[0].querySelector('.bchip-x').getAttribute('aria-label') === 'Remove app.example.com';
      chips[0].querySelector('.bchip-x').click(); await wait(100);
      const forgot = (window.__calls || []).find((c) => c.fn === 'browserForgetSite');
      r.chipRemoves = !!forgot && JSON.stringify(forgot.args) === JSON.stringify(['chrome:Default', 'app.example.com']) && row('chrome:Default').querySelectorAll('.bchip').length === 1;
      { // a site ask in a chat: three buttons, each answers the app
        const key = 'claude:long'; $('.chat[data-key="' + key + '"]').click(); await wait(300);
        lives[key] = { user: 'open the portal', text: '', thinking: '', phase: 'tool', running: [], sub: null, subSteps: 0, account: 'main@example.com', startedAt: Date.now(), steps: 0, step: null, ask: { id: 'ask-1', kind: 'site', site: 'portal.example.org', label: "Chrome 'Personal'", who: 'Claude', input: {}, detail: '', tool: 'Site' } };
        emit('live', { key, live: { ...lives[key] } }); await wait(250);
        const card = document.querySelector('#log .ask-card');
        const btns = card ? [...card.querySelectorAll('.ask-actions button')].map((b) => b.textContent) : [];
        r.siteCard = !!card && card.querySelector('.ask-text').textContent === "Claude wants to use portal.example.org in Chrome 'Personal'" && JSON.stringify(btns) === JSON.stringify(["Don't allow", 'Allow for this chat', 'Always allow']);
        if (card) { [...card.querySelectorAll('.ask-actions button')][2].click(); await wait(150); }
        const ans = (window.__answers || []).pop();
        r.siteCardAnswers = !!ans && ans.id === 'ask-1' && ans.decision === 'allow' && ans.answer === 'always';
        delete lives[key]; emit('live', { key, live: null }); await wait(200);
      }
      r.stateWords = words('chrome:Default') === 'Chrome, connected' && words('chrome:Profile 1') === 'Chrome, not set up' && words('edge:Default') === 'Edge, closed' && words('chrome:Profile 3') === 'Chrome, disconnected in the browser';
      const upd = row('brave:Default').querySelector('.bstate');
      r.updateWarn = upd.textContent === 'update: click Reload on the extensions page' && upd.classList.contains('warn');
      row('chrome:Default').querySelector('.switch').click(); await wait(100);
      const allow = (window.__calls || []).find((c) => c.fn === 'browserAllow');
      r.switchCallsAllow = !!allow && JSON.stringify(allow.args) === JSON.stringify(['chrome:Default', false]) && row('chrome:Default').querySelector('.switch').getAttribute('aria-checked') === 'false';
      row('chrome:Default').querySelector('.switch').click(); await wait(100); // back on, for the globe below
      row('chrome:Profile 1').querySelector('.bconnect').click(); await wait(200);
      r.connectOpensDialog = !$('#bsetup').hidden && $('#bs-title').textContent === "Plug in Chrome 'work.example.com'";
      r.pathShown = $('#bs-path').textContent === ['C:', 'Users', 'you', 'AppData', 'Roaming', 'Tasmeer Multi', 'browser-extension', 'chrome-Profile-1'].join(String.fromCharCode(92));
      r.threeSteps = document.querySelectorAll('#bsetup .bs-steps li').length === 3;
      r.chromeStepTopRight = $('#bs-step1').textContent === 'Turn on Developer mode (top right).';
      const t0 = performance.now();
      const connected = await until(() => $('#bs-status').textContent === 'Connected.', 2000);
      const closed = await until(() => $('#bsetup').hidden, 3500 - (performance.now() - t0));
      r.connectedThenCloses = connected && $('#bs-status').classList.contains('done') && closed;
      row('edge:Profile 2').querySelector('.bconnect').click(); await wait(200);
      r.edgeStepLeftSide = $('#bs-step1').textContent === 'Turn on Developer mode (left side, under Extensions).';
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(100);
      r.escCloses = $('#bsetup').hidden;
      await until(() => browserState.rows.find((x) => x.id === 'edge:Profile 2').state === 'connected', 2500); // that Connect lands first
      $('.chat[data-key="codex:mail"]').click(); await wait(400); // a GPT chat
      const g = $('#chrome');
      r.globeForCodex = !g.hidden && g.classList.contains('on') && g.title.startsWith("Browser tools are ON for this chat: it can use Chrome 'Personal'");
      g.click(); await wait(150);
      const sp = (window.__calls || []).filter((c) => c.fn === 'setPrefs').pop();
      r.globeClickSetsPref = !!sp && sp.args[0] === 'codex:mail' && JSON.stringify(sp.args[1]) === JSON.stringify({ browsers: false }) && !g.classList.contains('on') && g.title === 'Browser tools are OFF for this chat. Click to turn them on.';
      const saved = JSON.stringify(browserState.rows);
      browserState.rows.forEach((x) => { x.state = 'new'; x.paired = false; }); emit('browsers', browsersNow()); await wait(150); // nothing plugged in yet
      const codexHidden = g.hidden;
      $('.chat[data-key="claude:long"]').click(); await wait(400);
      r.noneInUseRestoresChrome = codexHidden && !g.hidden && g.title.startsWith('Claude in Chrome is');
      browserState.rows = JSON.parse(saved); emit('browsers', browsersNow()); await wait(150);
      browserState.note = 'Browsers need npm install in the app folder.'; emit('browsers', browsersNow()); await wait(150); // the browsers could not start
      r.noteKeepsChrome = !g.hidden && g.title.startsWith('Claude in Chrome is') && $('#brow-note').textContent === 'Browsers need npm install in the app folder.' && !$('#brow-note').hidden;
      browserState.note = ''; emit('browsers', browsersNow()); await wait(150);
      $('#brow-toggle').click(); await wait(150);
      r.tuckedSquares6 = document.querySelectorAll('#brow-dots i').length === 6 && $('#browsers').hidden;
      $('#brow-toggle').click(); await wait(100);
      r.noErrors = errs.length === 0;
      if (errs.length) r.errors = errs;
      window.__browsersResult = r; console.log('BROWSERS ' + JSON.stringify(r));
    },
    // "just sent" bubbles: gone once the file has the message or anything newer; long runs show their step
    'pending-test': async () => {
      const r = {}; const key = 'claude:long'; const shown = () => !!document.querySelector('#log .msg.user.pending');
      lives[key] = { user: '/release-desk run this end to end', text: '', account: 'main@example.com', startedAt: Date.now() - 1000, steps: 0, step: null, phase: 'starting', running: [] };
      emit('live', { key, live: { ...lives[key] } }); await wait(120);
      r.bubbleAtSend = shown(); r.dotsAtSend = !!document.querySelector('#log .activity .live-mark'); /* the working mark (it replaced the three dots) */
      emit('append', { key, items: [{ role: 'tool', name: 'Bash', detail: 'node scripts/orphan-sweep.cjs', ts: new Date().toISOString(), id: 'p1' }] }); await wait(120);
      const st = { name: 'Bash', detail: 'node scripts/orphan-sweep.cjs --prs 17', id: 'p1', at: Date.now() };
      lives[key] = { ...lives[key], startedAt: Date.now() - 31 * MIN - 1000, steps: 112, step: st, running: [st], phase: 'tool' }; emit('live', { key, live: { ...lives[key] } }); await wait(120);
      r.bubbleAfterOutput = shown(); r.stepLine = document.querySelector('#log .activity')?.textContent || ''; r.whoMeta = document.querySelector('#log .who-meta')?.textContent || '';
      delete lives[key]; emit('live', { key, live: null }); await wait(400);
      lives[key] = { user: '/usage', text: '', account: 'main@example.com', startedAt: Date.now(), steps: 0, step: null, phase: 'starting', running: [] }; emit('live', { key, live: { ...lives[key] } }); await wait(120);
      r.secondBubble = shown();
      emit('append', { key, items: [{ role: 'user', text: '/usage', ts: new Date().toISOString(), via: 'headless' }] }); await wait(120);
      r.secondAfterSave = shown(); r.lastUserBlock = [...document.querySelectorAll('#log .user-wrap .msg.user')].pop()?.textContent;
      window.__pendResult = r; console.log('PEND ' + JSON.stringify(r));
    },
    // A run is one unit at the bottom (Nov 24, 2026): its steps never land above its "is working" line,
    // the step running now shows once (on the activity line), the line always says what it is doing, and
    // when it finishes everything stays in place as the reply. A message typed meanwhile waits under it.
    'live-test': async () => {
      const r = {}; const key = 'claude:long'; const T = () => new Date().toISOString();
      const blocks = () => [...document.querySelectorAll('#log > .blk')];
      const box = () => document.querySelector('#log > .msg.assistant.live');
      const act = () => box()?.querySelector('.activity')?.textContent || '';
      const count = (re) => (document.querySelector('#log').textContent.match(re) || []).length;
      lives[key] = { user: 'check the gallery', text: '', thinking: '', phase: 'starting', running: [], sub: null, subSteps: 0, account: 'main@example.com', startedAt: Date.now(), steps: 0, step: null };
      emit('live', { key, live: { ...lives[key] } }); await wait(150);
      r.startLine = act(); r.pendingAtSend = !!document.querySelector('#log .msg.user.pending');
      emit('append', { key, items: [{ role: 'user', text: 'check the gallery', ts: T(), via: 'Tasmeer Multi' }] }); await wait(150);
      r.pendingGone = !document.querySelector('#log .msg.user.pending');
      const s1 = { name: 'Bash', detail: 'node tools/shoot.cjs --all', id: 'b1', at: Date.now() };
      lives[key] = { ...lives[key], phase: 'tool', running: [s1], step: s1, steps: 1 }; emit('live', { key, live: { ...lives[key] } });
      emit('append', { key, items: [{ role: 'tool', name: 'Bash', detail: 'node tools/shoot.cjs --all', ts: T(), id: 'b1' }] }); await wait(150);
      r.nothingOfTheRunAbove = !!blocks().pop()?.classList.contains('user-wrap');
      r.runningStepShownOnce = count(/node tools\/shoot\.cjs --all/g);
      r.runningLine = act();
      lives[key] = { ...lives[key], phase: 'thinking', running: [], thinking: 'The gallery has 40 shots and all of them fit' }; emit('live', { key, live: { ...lives[key] } }); await wait(150);
      r.thinkingLine = act(); r.finishedStepInsideBox = !!box()?.querySelector('.turn details.steps'); r.stillNothingAbove = !!blocks().pop()?.classList.contains('user-wrap');
      lives[key] = { ...lives[key], phase: 'writing', text: 'All 40 shots fit.', thinking: '' }; emit('live', { key, live: { ...lives[key] } }); await wait(150);
      r.writingLine = act(); r.streamed = box()?.querySelector(':scope > .body')?.textContent || '';
      emit('append', { key, items: [{ role: 'assistant', text: 'All 40 shots fit.', ts: T(), model: 'claude-opus-5-5' }] });
      delete lives[key]; emit('live', { key, live: null }); await wait(250);
      const last = blocks().pop();
      r.boxGone = !box(); r.replyKeepsItsStep = !!last?.querySelector('details.steps') && /All 40 shots fit/.test(last?.textContent || ''); r.replyOnce = count(/All 40 shots fit/g);
      lives[key] = { user: 'and now the light theme', text: '', phase: 'thinking', running: [], account: 'main@example.com', startedAt: Date.now(), steps: 0 };
      emit('live', { key, live: { ...lives[key] } }); await wait(150);
      r.lastReplyStaysPut = !!blocks().some((b) => /All 40 shots fit/.test(b.textContent)) && !/All 40 shots fit/.test(box()?.textContent || '');
      const inp = $('#input'); r.buttonWhileWorking = $('#go').getAttribute('aria-label');
      inp.value = 'then check the narrow window'; inp.dispatchEvent(new Event('input', { bubbles: true })); await wait(50);
      r.buttonWithText = $('#go').getAttribute('aria-label');
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(250);
      r.queued = document.querySelector('#log .queued .msg.user')?.textContent || ''; r.boxCleared = inp.value === '';
      document.querySelector('#log .queued .q-drop')?.click(); await wait(250);
      r.takenBack = inp.value; r.queueGone = !document.querySelector('#log .queued');
      window.__liveResult = r; console.log('LIVE ' + JSON.stringify(r));
    },
    // "Send now": the button shows only while a reply runs and something is typed; Ctrl+Enter sends into
    // the reply; the message reads "sent" until Claude takes it, then "Claude has it", and once the chat
    // file has it, it sits in the chat as "sent while it worked". A queued message can be sent now too.
    'now-test': async () => {
      const r = {}; const key = 'claude:long'; const T = () => new Date().toISOString();
      const btn = () => $('#go-now'); const inp = $('#input');
      const st = { name: 'Bash', detail: 'npm test', id: 'n1', at: Date.now() };
      lives[key] = { user: 'run the tests', text: '', phase: 'tool', running: [st], step: st, steps: 1, account: 'main@example.com', startedAt: Date.now(), said: [] };
      emit('append', { key, items: [{ role: 'user', text: 'run the tests', ts: T(), via: 'Tasmeer Multi' }] });
      emit('live', { key, live: { ...lives[key] } }); await wait(150);
      r.hiddenWhenEmpty = btn().hidden;
      inp.value = 'also check the light theme'; inp.dispatchEvent(new Event('input', { bubbles: true })); await wait(50);
      r.shownWhenTyped = !btn().hidden; r.label = btn().textContent;
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true })); await wait(200);
      r.sentIntoReply = (window.__sentNow || [])[0]; r.boxCleared = inp.value === '';
      r.sentLabel = document.querySelector('#log .said .said-words')?.textContent;
      lives[key] = { ...lives[key], said: lives[key].said.map((m) => ({ ...m, taken: true })) }; emit('live', { key, live: { ...lives[key] } }); await wait(150);
      r.takenLabel = document.querySelector('#log .said .said-words')?.textContent;
      emit('append', { key, items: [{ role: 'user', text: 'also check the light theme', ts: T(), via: '', midRun: true }] }); await wait(200);
      r.pendingGone = !document.querySelector('#log .said');
      const stamps = [...document.querySelectorAll('#log .user-wrap .stamp')].map((x) => x.textContent);
      r.inTheChat = stamps.some((x) => /sent while it worked/.test(x));
      r.boxBelowIt = !!document.querySelector('#log > .msg.assistant.live') && [...document.querySelectorAll('#log > *')].indexOf(document.querySelector('#log > .msg.assistant.live')) > [...document.querySelectorAll('#log > .user-wrap')].findIndex((x) => /also check the light theme/.test(x.textContent));
      // Enter while Claude works (Dec 3, 2026): into the reply too, read after the step it is on; it offers
      // "Read it now" and "Take back" until Claude has it
      const enter = async (t) => { inp.value = t; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await wait(200); };
      const bubble = (t) => [...document.querySelectorAll('#log .said')].find((x) => x.textContent.includes(t));
      await enter('and the narrow window');
      r.enterIntoReply = !!bubble('and the narrow window') && !document.querySelector('#log .queued');
      r.enterLabel = bubble('and the narrow window')?.querySelector('.said-words')?.textContent;
      r.readNowButton = bubble('and the narrow window')?.querySelector('.said-read')?.textContent;
      r.takeBackButton = !!bubble('and the narrow window')?.querySelector('.said-back');
      bubble('and the narrow window')?.querySelector('.said-back')?.click(); await wait(200);
      r.takenBack = inp.value; r.bubbleGone = !bubble('and the narrow window');
      inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true }));
      await enter('one more thing');
      bubble('one more thing')?.querySelector('.said-read')?.click(); await wait(200);
      r.readNowCalled = JSON.stringify(window.__readNow || []) === JSON.stringify([key]);
      r.readingLabel = bubble('one more thing')?.querySelector('.said-words')?.textContent;
      r.readButtonGone = !bubble('one more thing')?.querySelector('.said-read');
      // a message that still waits its turn (sent before the settings changed): Send now makes Claude read it now
      (queues[key] ||= []).push({ id: 'qw', text: 'with the new model', by: 'you', at: Date.now() }); emit('queue', { key, items: queues[key].slice() }); await wait(150);
      r.queuedNowTitle = document.querySelector('#log .queued .q-now')?.title;
      document.querySelector('#log .queued .q-now')?.click(); await wait(200);
      r.queuedSentNow = (window.__sentNow || [])[1]; r.queueEmpty = !document.querySelector('#log .queued');
      window.__nowResult = r; console.log('NOW ' + JSON.stringify(r));
    },
    // A chat Claude and GPT share (Nov 25, 2026): its picker offers Claude and Codex accounts, each reply
    // says who wrote it, and a run names the engine answering, with Send now matching that engine.
    'mixed-test': async () => {
      const r = {}; const key = 'mixed:demo'; const inp = $('#input'); const btn = () => $('#go-now');
      const whoText = () => document.querySelector('#log .msg.assistant.live .who-text')?.textContent || '';
      r.pickerGroups = [...document.querySelectorAll('#acct optgroup')].map((g) => g.label + ' ' + g.children.length);
      r.whoLines = [...document.querySelectorAll('#log .turn-who .tw-name')].map((x) => x.textContent);
      r.caughtUpStamps = [...document.querySelectorAll('#log .user-wrap .stamp')].filter((x) => /what the other agent did/.test(x.textContent)).length;
      r.listMark = document.querySelector('#chats [data-key="mixed:demo"] .emark')?.className || '';
      document.querySelector('#filter [data-f="codex"]')?.click(); await wait(100);
      r.inCodexFilter = !!document.querySelector('#chats [data-key="mixed:demo"]');
      document.querySelector('#filter [data-f="claude"]')?.click(); await wait(100);
      r.inClaudeFilter = !!document.querySelector('#chats [data-key="mixed:demo"]');
      document.querySelector('#filter [data-f="all"]')?.click(); await wait(100);
      r.hintOnGpt = inp.dataset.idle;
      const sel = $('#acct'); sel.value = 'c-main'; sel.dispatchEvent(new Event('change', { bubbles: true })); await wait(150);
      r.hintOnClaude = inp.dataset.idle; r.modelOnClaude = $('#model').selectedOptions[0]?.textContent || '';
      // GPT answering: the line names it, and the button sends into its reply (Dec 31, 2026)
      lives[key] = { user: 'GPT, check the avatar tests too', text: '', phase: 'tool', running: [], step: null, steps: 0, account: 'main@example.com', engine: 'codex', startedAt: Date.now(), said: [] };
      emit('live', { key, live: { ...lives[key] } }); await wait(150);
      inp.value = 'and the banner'; inp.dispatchEvent(new Event('input', { bubbles: true })); await wait(50);
      r.gptLine = whoText(); r.gptButton = btn().hidden ? '(hidden)' : btn().textContent; if (r.gptButton !== 'Send now') console.error('MIXED-CHECK FAILED: a GPT reply offers ' + r.gptButton);
      delete lives[key]; emit('live', { key, live: null }); await wait(150);
      // Claude answering: the button sends into its reply
      lives[key] = { user: 'Claude, check the banner too', text: '', phase: 'tool', running: [], step: null, steps: 0, account: 'main@example.com', engine: 'claude', startedAt: Date.now(), said: [] };
      emit('live', { key, live: { ...lives[key] } }); await wait(150);
      inp.dispatchEvent(new Event('input', { bubbles: true })); await wait(50);
      r.claudeLine = whoText(); r.claudeButton = btn().hidden ? '(hidden)' : btn().textContent;
      delete lives[key]; emit('live', { key, live: null }); inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true }));
      window.__mixedResult = r; console.log('MIXED ' + JSON.stringify(r));
    },
    // Files you attached show as the files (Nov 25, 2026): a picture whole, a PDF as a card, no path text;
    // a file sent alone shows without the app's "Look at the attached file."; a deleted picture becomes a card.
    'files-test': async () => {
      const r = {}; const key = 'claude:long'; const T = () => new Date().toISOString();
      await wait(300);
      const users = [...document.querySelectorAll('#log .user-wrap')];
      const two = users.slice(-2);
      const imgs = two[0].querySelectorAll('.sent-files img.sent-img');
      r.firstPictures = imgs.length; r.firstPictureLoaded = !!(imgs[0] && imgs[0].complete && imgs[0].naturalWidth > 0);
      r.firstPictureWhole = !!(imgs[0] && Math.abs(imgs[0].clientWidth / imgs[0].clientHeight - imgs[0].naturalWidth / imgs[0].naturalHeight) < 0.03);
      r.firstCard = two[0].querySelector('.sent-file .file-name')?.textContent || '';
      r.firstWords = two[0].querySelector('.msg.user')?.textContent || '';
      r.filesAboveWords = !!two[0].querySelector('.sent-files + .msg.user');
      r.aloneHasNoWords = !two[1].querySelector('.msg.user') && !!two[1].querySelector('img.sent-img');
      r.noPathTextAnywhere = ![...document.querySelectorAll('#log .msg.user')].some((m) => /Attached files? \(open from these paths\)/.test(m.textContent));
      emit('append', { key, items: [{ role: 'user', text: 'and this one\n\nAttached file (open from these paths):\n- C:\\Users\\you\\Pictures\\deleted-long-ago.png', ts: T(), via: 'Tasmeer Multi' }] });
      await wait(600);
      const last = [...document.querySelectorAll('#log .user-wrap')].pop();
      r.deletedPictureIsACard = !!last.querySelector('.sent-file.missing') && /deleted-long-ago\.png/.test(last.textContent);
      emit('queue', { key, items: [{ id: 'qf', text: 'compare with this\n\nAttached file (open from these paths):\n- C:\\Users\\you\\Downloads\\budget.xlsx', by: 'you', from: null, at: Date.now() }] }); await wait(300);
      const q = document.querySelector('#log .queued');
      r.queuedShowsCard = !!(q && q.querySelector('.sent-file') && !/Attached file/.test(q.textContent));
      emit('queue', { key, items: [] });
      window.__filesResult = r; console.log('FILES ' + JSON.stringify(r));
    },
    // Each chat keeps its own unsent files with its text (Nov 26, 2026): a screenshot pasted in one chat used
    // to follow you into every chat. A chat with something unsent says "Draft" in the list.
    'drafts-test': async () => {
      const r = {}; const A = 'claude:long'; const B = 'claude:g1';
      const chips = () => document.querySelectorAll('#attach .file-chip').length;
      const rowHasDraft = (k) => !!$(`.chat[data-key="${k}"] .draft-mark`);
      const stored = (k) => { try { return JSON.parse(localStorage.getItem('tm-files:' + k) || '[]').length; } catch { return -1; } };
      const paste = async (name, w = 800, h = 450) => { const dt = new DataTransfer(); dt.items.add(await picture(w, h, name)); $('#input').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); };
      const openRow = async (k) => { $(`.chat[data-key="${k}"]`).click(); await wait(250); };
      const setText = (t) => { $('#input').value = t; $('#input').dispatchEvent(new Event('input', { bubbles: true })); };
      const errs = []; const onErr = (e) => errs.push(String((e && (e.reason || e.message)) || e));
      window.addEventListener('unhandledrejection', onErr); window.addEventListener('error', onErr);
      await wait(200);
      await paste('shot-a'); await wait(400);
      r.chipInA = chips() === 1;
      r.storedInA = stored(A) === 1;
      r.markOnA = rowHasDraft(A);
      await openRow(B);
      r.noChipInB = chips() === 0 && $('#attach').hidden;
      r.noMarkOnB = !rowHasDraft(B);
      await typeInto('x', 5); await wait(100);
      r.textMarksB = rowHasDraft(B);
      await openRow(A);
      r.chipBackInA = chips() === 1 && /shot-a\.png/.test($('#attach .file-name')?.textContent || '');
      await paste('shot-race'); $(`.chat[data-key="${B}"]`).click(); await wait(600); // switched before the picture was saved
      r.raceStaysInA = chips() === 0 && stored(A) === 2;
      await openRow(A);
      const realSend = window.multi.send; window.multi.send = () => Promise.resolve('refused');
      setText('try'); $('#composer').requestSubmit(); await wait(300);
      r.refusedGivesFilesBack = $('#input').value === 'try' && chips() === 2;
      window.multi.send = realSend;
      $('#composer').requestSubmit(); await wait(300);
      r.sentClears = chips() === 0 && localStorage.getItem('tm-files:' + A) === null && !rowHasDraft(A);
      const realSet = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) { if (String(k).startsWith('tm-files:')) throw new DOMException('full', 'QuotaExceededError'); return realSet.call(this, k, v); };
      await paste('shot-q'); await wait(400);
      r.quotaSafe = errs.length === 0 && chips() === 1;
      Storage.prototype.setItem = realSet;
      // a send refused while you already pasted something new: both come back, the refused ones first
      await openRow(B);
      await paste('r1'); await wait(400);
      let refuse = null; window.multi.send = () => new Promise((res) => { refuse = () => res('refused'); });
      $('#composer').requestSubmit(); await wait(50);
      await paste('r2');
      for (let i = 0; i < 40 && chips() < 1; i += 1) await wait(50); // the new picture is in the box first
      if (refuse) refuse(); await wait(300); // then the send comes back refused
      const names = [...document.querySelectorAll('#attach .file-name')].map((n) => n.textContent);
      r.refusedMergesWithNew = names.length === 2 && /r1\.png/.test(names[0]) && /r2\.png/.test(names[1]);
      window.multi.send = realSend;
      $('#new').click(); await wait(250);
      await typeInto('y', 5); await wait(100);
      const newOn = !!$('#new .draft-mark');
      setText(''); await wait(100);
      r.newMark = newOn && !$('#new .draft-mark');
      // a new chat's follow-up draft moved to its real key: the next new chat's draft still shows the mark
      await typeInto('y', 5); await wait(100);
      sentFromNew = Date.now(); // as right after a new chat's first send
      await openRow(A); // the chat gets its key: the follow-up moves there
      $('#new').click(); await wait(250);
      await typeInto('z', 5); await wait(150);
      r.newMarkAfterCarry = !!$('#new .draft-mark');
      if (errs.length) r.errors = errs.slice(0, 3);
      window.removeEventListener('unhandledrejection', onErr); window.removeEventListener('error', onErr);
      window.__draftsResult = r; console.log('DRAFTS ' + JSON.stringify(r));
    },
    // Pictures open inside the app (Nov 26, 2026), not in the Windows Photos app: a sent picture, the message
    // box's chip and a run's file card. Esc, Close and a click outside the picture close it; a click on the
    // picture switches between fitted and actual size; files that are not pictures still open outside.
    'viewer-test': async () => {
      const r = {}; const key = 'claude:long';
      const REPO = decodeURIComponent(location.pathname.replace(/^\//, '')).replace(/\/src\/app\.html$/, '').replace(/\//g, '\\');
      let opened = 0; const realOpen = window.multi.openFile; window.multi.openFile = () => { opened += 1; return Promise.resolve(''); };
      const shown = () => !!$('#viewer') && !$('#viewer').hidden;
      const vimg = () => $('#viewer-img');
      const fits = (b) => !!b && b.width > 0 && b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight;
      const paste = async (w, h, label) => { const dt = new DataTransfer(); dt.items.add(await picture(w, h, label)); $('#input').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); await wait(400); };
      await wait(300);
      const first = $('#log .sent-img'); const name = first ? decodeURIComponent(first.src.split('/').pop()) : '';
      first?.click(); await wait(400);
      r.opens = !!name && shown() && !!vimg() && decodeURIComponent(vimg().src).endsWith(name);
      r.photosNotCalled = opened === 0;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(150);
      r.escCloses = !shown() && document.activeElement === $('#input');
      showPicture(REPO + '\\docs\\screenshot.png'); await wait(500); // 1280 x 860, as big as this window
      r.bigFits = shown() && fits(vimg()?.getBoundingClientRect());
      vimg()?.click(); await wait(200);
      const actual = vimg()?.getBoundingClientRect().width;
      vimg()?.click(); await wait(200);
      r.zoomToggles = Math.round(actual) === vimg()?.naturalWidth && vimg().getBoundingClientRect().width < actual;
      $('#viewer').dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 4, clientY: innerHeight - 4 })); await wait(150);
      r.scrimCloses = !shown();
      showPicture(REPO + '\\build\\icon.png'); await wait(400); // 256 x 256: never blown up
      const ib = vimg()?.getBoundingClientRect();
      r.smallNotUpscaled = shown() && !!ib && ib.width > 0 && ib.width <= vimg().naturalWidth;
      $('#viewer-close')?.click(); await wait(150);
      r.closeButton = !shown();
      await paste(800, 450, 'chip');
      $('#attach .file-chip img')?.click(); await wait(300);
      r.chipOpens = shown() && /chip\.png/.test($('#viewer-name')?.textContent || '') && opened === 0;
      $('#viewer-close')?.click(); await wait(150);
      showPicture('C:\\Users\\you\\Pictures\\gone.png'); await wait(400);
      r.missingSaysSo = shown() && ($('#viewer')?.textContent || '').includes('This picture is not on this PC any more.') && (!vimg() || vimg().hidden || !vimg().naturalWidth);
      $('#viewer-close')?.click(); await wait(150);
      $('#log .sent-file:not(.missing)')?.click(); await wait(150);
      r.pdfStillOpens = opened === 1;
      emit('append', { key, items: [{ role: 'files', files: [REPO + '\\docs\\usage.png'], caption: 'shots', ts: new Date().toISOString() }] }); await wait(400);
      [...document.querySelectorAll('#log .fthumb')].pop()?.click(); await wait(300);
      r.runCardOpens = shown() && opened === 1;
      $('#viewer-close')?.click();
      window.multi.openFile = realOpen;
      window.__viewerResult = r; console.log('VIEWER ' + JSON.stringify(r));
    },
    // what a run asks you: one click answers one question; several questions, a typed answer that
    // survives a redraw, and a permission denied with a reason
    'ask-test': async () => {
      const r = {}; const key = 'claude:long'; const A = () => (window.__answers || []).shift();
      const put = (ask) => { lives[key] = { user: null, text: '', account: 'main@example.com', startedAt: Date.now(), steps: 3, step: null, ...(lives[key] || {}), ask }; const s = sessions.find((x) => x.key === key); s.asking = !!ask; emit('live', { key, live: { ...lives[key] } }); emit('sessions', sessions); };
      put({ id: 'q1', kind: 'question', tool: 'AskUserQuestion', input: { questions: [{ question: 'Which color?', header: 'Color', multiSelect: false, options: [{ label: 'Red' }, { label: 'Blue' }] }] } }); await wait(150);
      r.cardShown = !!document.querySelector('#log .ask-card'); r.whoText = document.querySelector('#log .who-text')?.textContent; r.sidebarMark = !!document.querySelector('.chat[data-key="claude:long"] .ask-dot');
      [...document.querySelectorAll('#log .ask-opt')].find((b) => b.textContent.includes('Blue')).click(); await wait(150);
      r.oneClick = A(); r.cardGone = !document.querySelector('#log .ask-card');
      put({ id: 'q2', kind: 'question', tool: 'AskUserQuestion', input: { questions: [{ question: 'Which PRs?', multiSelect: true, options: [{ label: 'All 17' }, { label: 'Shipping this week' }, { label: 'Replies waiting' }] }, { question: 'Post it?', multiSelect: false, options: [{ label: 'Hold it' }, { label: 'Post it' }] }] } }); await wait(150);
      const opts = () => [...document.querySelectorAll('#log .ask-card .ask-opt')];
      opts().find((b) => b.textContent.includes('Shipping this week')).click(); opts().find((b) => b.textContent.includes('Replies waiting')).click();
      r.submitBeforeSecond = !document.querySelector('#log .ask-card .primary').disabled;
      const other = document.querySelectorAll('#log .ask-card .ask-other')[1]; other.value = 'Hold it until 9 AM'; other.dispatchEvent(new Event('input', { bubbles: true }));
      emit('live', { key, live: { ...lives[key], steps: 4 } }); await wait(150); // a redraw arrives mid-answer
      r.typedSurvived = document.querySelectorAll('#log .ask-card .ask-other')[1]?.value;
      r.submitAfter = !document.querySelector('#log .ask-card .primary').disabled;
      document.querySelector('#log .ask-card .primary').click(); await wait(150);
      r.multi = A();
      put({ id: 'p1', kind: 'permission', tool: 'Bash', detail: 'git push --force', input: { command: 'git push --force' } }); await wait(150);
      r.permTitle = document.querySelector('#log .ask-card .ask-text')?.textContent;
      const why = document.querySelector('#log .ask-card .ask-other'); why.value = 'not without a review';
      [...document.querySelectorAll('#log .ask-card .ghost-btn')].find((b) => b.textContent === 'Deny').click(); await wait(150);
      r.deny = A();
      window.__askResult = r; console.log('ASK ' + JSON.stringify(r));
    },
    // reordering the main list: the blue line follows the half of the row under the pointer, the drop
    // lands there, the list says it is in your order, and "Newest first" undoes it
    'reorder-test': async () => {
      const r = {}; const ev = (node, type, dt, y) => node.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, clientY: y }));
      const keys = () => [...document.querySelectorAll('#chats .chat')].map((x) => x.dataset.key);
      const before = keys(); r.g7At = before.indexOf('claude:g7'); r.g3At = before.indexOf('claude:g3');
      const dt = new DataTransfer(); const src = $('.chat[data-key="claude:g7"]'); ev(src, 'dragstart', dt); await wait(60);
      const tgt = $('.chat[data-key="claude:g3"]'); const rc = tgt.getBoundingClientRect();
      ev(tgt, 'dragover', dt, rc.top + 3); r.topHalfLine = tgt.classList.contains('drop-before') ? getComputedStyle(tgt, '::before').backgroundColor : 'none';
      ev(tgt, 'dragover', dt, rc.bottom - 3); r.bottomHalfLine = tgt.classList.contains('drop-after') ? getComputedStyle(tgt, '::after').backgroundColor : 'none';
      r.onlyOneLine = document.querySelectorAll('#chats .drop-before, #chats .drop-after').length === 1;
      ev(tgt, 'drop', dt, rc.bottom - 3); ev(src, 'dragend', dt); await wait(150);
      const k = keys(); r.landedRightBelow = k.indexOf('claude:g7') === k.indexOf('claude:g3') + 1; r.label = document.querySelector('#chats .list-label')?.textContent;
      // drop ABOVE another row, near the top of the list
      const dt2 = new DataTransfer(); const src2 = $('.chat[data-key="claude:g10"]'); ev(src2, 'dragstart', dt2); await wait(60);
      const t2 = $('.chat[data-key="claude:long"]'); const r2 = t2.getBoundingClientRect(); ev(t2, 'dragover', dt2, r2.top + 3); ev(t2, 'drop', dt2, r2.top + 3); ev(src2, 'dragend', dt2); await wait(150);
      const k2 = keys(); r.landedRightAbove = k2.indexOf('claude:g10') === k2.indexOf('claude:long') - 1;
      document.querySelector('#chats .list-sort')?.click(); await wait(150);
      const k3 = keys(); r.newestFirstAgain = !org.listOrder && k3.indexOf('claude:g7') === before.indexOf('claude:g7');
      window.__reorderResult = r; console.log('REORDER ' + JSON.stringify(r));
    },
    reorder: async () => { // the photo: a chat held over the lower half of another row
      const dt = new DataTransfer(); const ev = (node, type, y) => node.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, clientY: y }));
      ev($('.chat[data-key="claude:g7"]'), 'dragstart'); await wait(250);
      const tgt = $('.chat[data-key="claude:g1"]'); const rc = tgt.getBoundingClientRect(); ev(tgt, 'dragover', rc.bottom - 3);
    },
    // a chat being dragged, held over the Pin target (for the photo)
    dnd: async () => {
      const dt = new DataTransfer(); const row = $('.chat[data-key="claude:g1"]');
      row.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: dt }));
      await wait(250);
      $('.dnd-target').dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
    },
    // the chat list between updates (Dec 1, 2026): rows kept when nothing about them changed, a redraw held back while a button is down
    'side-idle': () => { window.__sideBump = (key, on) => { sessions.find((x) => x.key === key).running = on; emit('sessions', sessions); }; }, // for tools/side-click-probe.cjs (real mouse input)
    'side-test': async () => {
      const r = {}; const rows = () => new Map([...document.querySelectorAll('#chats .chat')].map((x) => [x.dataset.key, x]));
      const heads = () => [...document.querySelectorAll('#chats > *')];
      STEPS['side-idle']();
      const a = rows(); const ha = heads();
      renderSide(); // a redraw with nothing changed
      const b = rows(); r.sameRows = a.size > 5 && [...a].every(([k, n]) => b.get(k) === n);
      r.sameChildren = ha.length === heads().length && ha.every((n, i) => heads()[i] === n);
      window.__sideBump('claude:g5', true); await wait(80); // one chat starts working
      const c = rows(); r.changedRowRebuilt = c.get('claude:g5') !== a.get('claude:g5') && c.get('claude:g5').classList.contains('working');
      r.othersKept = [...a].filter(([k]) => k !== 'claude:g5').every(([k, n]) => c.get(k) === n);
      const box = $('#chats'); box.scrollTop = 40; const sc = box.scrollTop; renderSide(); r.scrollKept = sc > 0 ? box.scrollTop === sc : null;
      // one chat jumps to the top (its time changed): rows that did not move must stay attached the whole time (never detached and re-attached)
      { const order0 = [...rows().keys()]; const last = sessions.find((x) => x.key === order0[order0.length - 1]); const removed = []; const mo = new MutationObserver((ms) => { for (const m of ms) for (const n of m.removedNodes) removed.push(n); }); mo.observe($('#chats'), { childList: true });
        const before = rows(); sessions.splice(sessions.indexOf(last), 1); sessions.unshift(last); last.updated = Date.now() + 60000; emit('sessions', sessions); /* the newest chat is first, as in the real list */ await wait(80); mo.disconnect();
        const after = rows(); const moved = [...after.keys()][0] === last.key;
        r.movedToTop = moved; r.removedCount = removed.length; r.unmovedNotDetached = [...before].filter(([k]) => k !== last.key).every(([k, n]) => after.get(k) === n && !removed.includes(n)); }
      // a button is down on a row while its chat changes: the row is not replaced until the button is up
      const g3 = c.get('claude:g3'); g3.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 }));
      window.__sideBump('claude:g3', true); await wait(80);
      r.heldWhileDown = c.get('claude:g3').isConnected && rows().get('claude:g3') === g3 && !g3.classList.contains('working');
      g3.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 })); await wait(80);
      r.updatedAfterUp = rows().get('claude:g3') !== g3 && rows().get('claude:g3').classList.contains('working');
      window.__sideBump('claude:g3', false); window.__sideBump('claude:g5', false); await wait(80);
      window.__sideResult = r; console.log('SIDE ' + JSON.stringify(r));
    },
    // the whole drag and drop story, checked step by step: results in window.__dndResult
    'dnd-test': async () => {
      const r = {}; const ev = (node, type, dt) => node.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
      const drag = async (key, target) => { const dt = new DataTransfer(); const row = $(`.chat[data-key="${key}"]`); ev(row, 'dragstart', dt); await wait(60); const bar = getComputedStyle($('.dnd-bar')).display; const t = typeof target === 'function' ? target() : target; ev(t, 'dragover', dt); ev(t, 'drop', dt); ev(row, 'dragend', dt); await wait(80); return bar; };
      r.barWhileDragging = await drag('claude:g1', () => document.querySelectorAll('.dnd-target')[0]);
      r.barAfter = getComputedStyle($('.dnd-bar')).display;
      r.pinned = org.pinOrder.slice(); r.pinnedHeader = !![...document.querySelectorAll('.group .gname')].find((x) => x.textContent === 'Pinned');
      await drag('claude:g3', () => document.querySelectorAll('.dnd-target')[1]); // New folder: asks for a name
      r.askOpen = !$('#modal').hidden; $('#m-input').value = 'Work'; $('#m-form').dispatchEvent(new Event('submit', { cancelable: true })); await wait(80);
      r.folders = org.folders.map((f) => f.name + ':' + f.order.join(','));
      await drag('claude:g1', () => $('#chats .list-label') || $('#chats')); // back onto the plain list: unpin
      r.pinnedAfterUnpin = org.pinOrder.slice();
      sessions.find((x) => x.key === 'claude:g5').running = true; emit('sessions', sessions); // a list update arrives mid-drag
      const dt2 = new DataTransfer(); const row2 = $('.chat[data-key="claude:g7"]'); ev(row2, 'dragstart', dt2); await wait(60);
      sessions.find((x) => x.key === 'claude:g5').running = false; emit('sessions', sessions);
      r.rowSurvivedUpdate = row2.isConnected; ev(row2, 'dragend', dt2); await wait(80); r.redrawnAfter = row2.isConnected && !row2.classList.contains('dragging') && !$('#chats').classList.contains('dnd'); // the held-back redraw ran (the row is kept: nothing about it changed)
      const files = new DataTransfer(); files.items.add(new File(['hello'], 'notes.txt', { type: 'text/plain' }));
      ev($('#side'), 'dragover', files); ev($('#side'), 'drop', files); await wait(300); // a file let go over the sidebar
      r.attachedFromSidebar = [...document.querySelectorAll('.file-chip .file-name')].map((x) => x.textContent);
      window.__dndResult = r; console.log('DND ' + JSON.stringify(r));
    },
    cycle: async () => {
      await wait(700);
      const sel = $('#acct'); sel.value = 'c-tc'; mark('switch'); sel.dispatchEvent(new Event('change', { bubbles: true })); // switch who answers
      await wait(1100);
      mark('type'); await typeInto('make the ring sweep when usage changes');
      await wait(300);
      $('#input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await wait(6800);
      const d = sessions.find((x) => x.key === 'claude:desk'); d.running = false; d.done = true; d.updated = Date.now(); delete lives['claude:desk'];
      mark('other-done'); emit('sessions', sessions); // another chat finishes while you are here
      await wait(2000);
      mark('hide'); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', ctrlKey: true, bubbles: true }));
      await wait(900);
      mark('show'); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', ctrlKey: true, bubbles: true }));
      await wait(900);
      window.__cycleDone = true;
    },
  };
  // ---------- the clean layout, the SIDEBAR (Dec 21, 2026): its states go here (builder: clean-side) ----------
  // Each state checks itself and logs "SIDE-CHECK FAILED: ..." (the gallery counts that as a problem).
  {
    const bad = (name, list) => { if (list.length) console.error(name + '-CHECK FAILED: ' + list.join('; ')); };
    const vis = (sel) => { const n = $(sel); return !!(n && !n.hidden && n.getClientRects().length); };
    const sx = (k) => sessions.find((x) => x.key === k);
    const cs = (n, p) => getComputedStyle(n)[p];
    const px = (n, p) => parseFloat(cs(n, p));
    const isPhoneNow = () => document.documentElement.classList.contains('phone');
    const reorg = () => emit('org', JSON.parse(JSON.stringify(org)));
    // nothing inside the card, popover or sidebar sticks out past its box (the one thing the person would see as broken)
    const within = (root, w, what, skip = '.pick') => {
      const r = root.getBoundingClientRect();
      for (const n of root.querySelectorAll('*')) { if (skip && n.matches(skip)) continue; const b = n.getBoundingClientRect(); if (!b.width) continue; if (b.right > r.right + 1 || b.left < r.left - 1) { w.push(what + ': ' + (n.className.baseVal ?? n.className) + ' leaves its box (' + Math.round(b.left) + '..' + Math.round(b.right) + ' in ' + Math.round(r.left) + '..' + Math.round(r.right) + ')'); break; } }
    };
    const inWindow = (n, w, what) => { const r = n.getBoundingClientRect(); if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) w.push(what + ' leaves the window: ' + [r.left, r.top, r.right, r.bottom].map(Math.round)); };
    // the list with an example of everything a row can say: working, done, asking, limit, draft, helpers, star, archived, worktrees, long names
    const setCards = () => {
      org.pinOrder = []; org.folders = []; org.meta = { 'claude:long': { star: true }, 'claude:emoji': { star: true } }; reorg();
      Object.assign(sx('claude:team'), { asking: true, askKind: 'question' }); Object.assign(sx('claude:err'), { limited: true });
      sx('claude:longword').wt = wtOf('browser-reconnect-window-auto-fill-1a2b3c'); sx('claude:pin1').wt = wtOf('status-page-v5-9f8e7d', true);
      sx('claude:long').agents = 2; sx('codex:arch').archivedFile = true;
      sx('claude:u2').cwd = HOME + '\\code\\a-very-long-project-folder-name-to-test-the-badge-and-the-ellipsis';
      sx('claude:u1').title = 'A very long title that has to stay on one line however wide the sidebar is made, with a PR #1270 at the end';
      try { localStorage.setItem('tm-draft:claude:u1', 'ask Dana whether the profile numbers are final'); } catch { /* storage off */ }
      emit('sessions', sessions);
    };
    // archived chats are only listed under the Archived filter: look there, then come back to All
    const archivedShown = async () => { $('#filter [data-f="archived"]').click(); await wait(250); const ok = !!document.querySelector('#chats .chat .arch'); $('#filter [data-f="all"]').click(); await wait(250); return ok; };
    const cardsCheck = (w) => {
      const rows = [...document.querySelectorAll('#chats .chat')]; const list = $('#chats');
      if (!rows.length) { w.push('no cards'); return rows; }
      if (list.scrollWidth > list.clientWidth + 1) w.push('the list scrolls sideways');
      for (const r of rows) {
        within(r, w, 'card "' + (r.querySelector('.tt')?.textContent || '').slice(0, 24) + '"');
        const tt = r.querySelector('.tt'); if (tt && tt.getBoundingClientRect().height > 23) w.push('a title takes more than one line: ' + tt.textContent.slice(0, 30));
      }
      return rows;
    };
    Object.assign(STEPS, {
      // the list as cards
      'side-cards': async () => {
        setCards(); await wait(300); const w = [];
        const rows = cardsCheck(w); const one = rows.find((r) => r.querySelector('.c3')) || rows[0];
        const need = (sel, what) => { if (!document.querySelector('#chats .chat ' + sel)) w.push('no card shows ' + what); };
        need('.eq', 'the working bars'); need('.done-dot', 'the done dot'); need('.done-word', '"Done"'); need('.ask-dot, .need-why', 'a question or a limit'); need('.draft-mark', 'Draft');
        need('.ag-mark', 'helper agents'); need('.star', 'a star'); need('.wt-tag .ic', 'a worktree branch with its icon'); need('.wt-tag.gone', 'a removed worktree');
        if (![...document.querySelectorAll('#chats .need-why')].some((x) => x.textContent === 'Limit')) w.push('no card says "Limit"');
        if (document.querySelectorAll('#chats .chat .mono').length !== rows.length) w.push('not every card has its project badge');
        const m = rows[0].querySelector('.mono'); if (m) { const b = m.getBoundingClientRect(); if (Math.round(b.width) !== 16 || Math.round(b.height) !== 16) w.push('the badge is ' + b.width + 'x' + b.height); if (px(m, 'borderTopLeftRadius') !== 4) w.push('badge radius ' + cs(m, 'borderTopLeftRadius')); }
        const tt = one.querySelector('.tt'); if (px(tt, 'fontSize') !== 14) w.push('title is ' + cs(tt, 'fontSize'));
        // T3 Code's rule (Dec 21, 2026): a chat with news (done, working) or the open one is medium, a read one normal; never bold
        for (const r of rows) { const t = r.querySelector('.tt'); const want = r.matches('.on, .working, .done') ? 500 : 400; const got = Number(cs(t, 'fontWeight')); if (got !== want) w.push('"' + t.textContent.slice(0, 24) + '" is ' + got + ', wanted ' + want); }
        const pj = one.querySelector('.proj'); if (px(pj, 'fontSize') !== 12) w.push('project name is ' + cs(pj, 'fontSize'));
        if (px(one, 'borderTopLeftRadius') !== 6 || px(one, 'paddingTop') !== 8 || px(one, 'paddingLeft') !== 10) w.push('card radius/padding ' + cs(one, 'borderTopLeftRadius') + ' ' + cs(one, 'paddingTop') + ' ' + cs(one, 'paddingLeft'));
        const longP = [...document.querySelectorAll('#chats .proj')].find((p) => /a-very-long-project/.test(p.textContent)); if (!longP) w.push('the long project name is not shown'); else if (longP.scrollWidth <= longP.clientWidth) w.push('the long project name was not cut with an ellipsis');
        const plain = rows.find((r) => !r.querySelector('.c3')); if (plain && plain.getBoundingClientRect().height > 62) w.push('a card with two lines is ' + plain.getBoundingClientRect().height + ' px tall');
        if (!await archivedShown()) w.push('the Archived filter shows no archived mark');
        bad('SIDE-CARDS', w);
      },
      // Settings > Compact list: one-line rows with the same indicators
      'side-compact': async () => {
        setCards(); await wait(200); const w = [];
        $('#settings-btn').click(); await wait(250);
        const item = [...document.querySelectorAll('.cm [role="menuitemcheckbox"]')].find((i) => /Compact list/.test(i.textContent));
        if (!item) { bad('SIDE-COMPACT', ['no "Compact list" in the settings menu']); return; }
        if (item.getAttribute('aria-checked') !== 'false') w.push('the switch is not off at first');
        item.click(); await wait(500);
        if (!document.documentElement.classList.contains('compact-list')) w.push('the list is not compact after the click');
        const rows = cardsCheck(w);
        for (const r of rows) { const h = Math.round(r.getBoundingClientRect().height); if (h !== 32) { w.push('a compact row is ' + h + ' px tall: ' + (r.querySelector('.tt')?.textContent || '').slice(0, 24)); break; } }
        if ([...document.querySelectorAll('#chats .chat .mono')].some((m) => m.getClientRects().length)) w.push('a badge still shows');
        if (!await archivedShown()) w.push('the Archived filter shows no archived mark in the compact list');
        for (const sel of ['.eq', '.done-dot', '.draft-mark', '.ag-mark', '.star', '.wt-tag', '.need-why']) if (!document.querySelector('#chats .chat ' + sel)) w.push('no row shows ' + sel);
        if ([...document.querySelectorAll('#chats .chat .done-word')].some((m) => m.getClientRects().length)) w.push('"Done" shows in the compact list (the dot and the time do)');
        bad('SIDE-COMPACT', w);
      },
      // the filter popover: Claude chosen, the dot on the button, the list narrowed; then opened again
      'side-filter': async () => {
        const w = []; const btn = $('#filter-btn');
        if ($('#filter-btn .s-dot').getClientRects().length) w.push('a dot shows with no filter');
        btn.click(); await wait(250);
        const pop = $('#filter-pop'); if (!vis('#filter-pop')) { bad('SIDE-FILTER', ['the popover did not open']); return; }
        const b6 = pop.querySelectorAll('[data-f]'); if (b6.length !== 6) w.push(b6.length + ' filters in the popover');
        for (const b of b6) if (b.getBoundingClientRect().height < 31) w.push('a filter row is ' + b.getBoundingClientRect().height + ' px');
        inWindow(pop, w, 'the popover'); if (pop.getBoundingClientRect().top < btn.getBoundingClientRect().bottom) w.push('the popover covers its button');
        if (px(pop, 'borderTopLeftRadius') !== 12) w.push('popover radius ' + cs(pop, 'borderTopLeftRadius'));
        $('#filter [data-f="claude"]').click(); await wait(300);
        if (vis('#filter-pop')) w.push('the popover stays open after a choice');
        if (!vis('#filter-btn .f-brand.claude')) w.push('no Claude logo on the filter button while Claude is on'); // round 2 (Dec 21, 2026): the logo replaced the dot; as strict as before
        const keys = [...document.querySelectorAll('#chats .chat')].map((r) => r.dataset.key); const other = keys.filter((k) => { const s = sx(k); return s && s.engine !== 'claude' && !(s.engine === 'mixed' && (s.engines || []).includes('claude')); });
        if (!keys.length || other.length) w.push('the list shows other chats: ' + other.join(','));
        btn.click(); await wait(300);
        if (!$('#filter [data-f="claude"]').classList.contains('on')) w.push('Claude is not marked in the popover');
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(120);
        if (vis('#filter-pop')) w.push('Esc did not close the popover');
        btn.click(); await wait(300);
        document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await wait(120);
        if (vis('#filter-pop')) w.push('a click outside did not close the popover');
        btn.click(); await wait(300); // left open for the picture
        bad('SIDE-FILTER', w);
      },
      // the accounts popover: seven accounts, one low, one whose check failed, the reset chips
      'side-accounts': async () => {
        const w = []; const strip = $('#acct-strip');
        if (!strip.querySelectorAll('.seat').length) w.push('no tokens in the strip');
        strip.click(); await wait(300);
        const pop = $('#acct-panel'); if (!vis('#acct-panel') || !pop.classList.contains('pop-open')) { bad('SIDE-ACCOUNTS', ['the popover did not open']); return; }
        const rows = pop.querySelectorAll('#accounts .acct'); if (rows.length !== 7) w.push(rows.length + ' account rows, wanted 7');
        if (!pop.querySelector('.ubar.low')) w.push('no low bar'); if (!pop.querySelector('.ucheck.stale')) w.push('no failed check'); if (pop.querySelectorAll('.reset-chip').length < 2) w.push('no reset chips');
        for (const id of ['#usage-refresh', '#add-acct', '#acct-toggle']) if (!vis(id)) w.push(id + ' is not visible in the popover');
        const r = pop.getBoundingClientRect(); inWindow(pop, w, 'the popover');
        if (r.height > innerHeight * 0.7 + 1) w.push('the popover is ' + Math.round(r.height) + ' px tall (limit ' + Math.round(innerHeight * 0.7) + ')');
        if (r.bottom > $('#side-foot').getBoundingClientRect().top + 1) w.push('the popover covers the footer');
        within(pop, w, 'the popover', '.pick, .seat-ring, .seat-ring *');
        // right-click on a row opens its menu and the popover stays
        rows[0].dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 60, clientY: 200 })); await wait(300);
        if (!document.querySelector('.cm')) w.push('right-click opened no account menu'); else if (!vis('#acct-panel')) w.push('the popover closed under the account menu');
        if (window.TMMenu && window.TMMenu.close) window.TMMenu.close(); await wait(150);
        if (!vis('#acct-panel')) w.push('the popover did not stay after the menu closed');
        bad('SIDE-ACCOUNTS', w);
      },
      // the browsers popover
      'side-browsers': async () => {
        browserState.rows = [B('chrome:Default', 'Personal', 'connected', { sites: ['app.example.com', 'portal.example.org'] }), B('chrome:Profile 1', 'work.example.com', 'new'), B('edge:Default', 'Profile 1', 'closed', { allowed: false }),
          B('edge:Profile 2', 'Profile 2', 'new'), B('brave:Default', 'A profile with a very long name for testing the row width', 'connected', { update: true }), B('chrome:Profile 3', 'Side project', 'paused')];
        emit('browsers', browsersNow());
        const w = []; await wait(300); if (!vis('#brow-btn')) { bad('SIDE-BROWSERS', ['no browsers button in the footer']); return; }
        $('#brow-btn').click(); await wait(300); const pop = $('#browsers-panel');
        if (!pop.classList.contains('pop-open') || !vis('#browsers-panel')) { bad('SIDE-BROWSERS', ['the popover did not open']); return; }
        if (pop.querySelectorAll('#browsers .brow').length !== 6) w.push('not six browser rows');
        for (const sel of ['.bconnect', '.switch', '.bchip-x']) if (!pop.querySelector(sel)) w.push('no ' + sel);
        inWindow(pop, w, 'the popover'); within(pop, w, 'the popover'); if (pop.getBoundingClientRect().height > innerHeight * 0.7 + 1) w.push('taller than 70% of the window');
        bad('SIDE-BROWSERS', w);
      },
      // nine accounts: six tokens and "+3"
      'side-footer': async () => {
        for (const [i, label] of ['ops@example.com', 'qa@example.com'].entries()) accounts.push({ id: 'x-extra' + i, engine: 'codex', label, signedIn: true, models: codexModels, usage: usage(10 + i * 40, 20) });
        emit('accounts', { accounts }); await wait(400); const w = [];
        const strip = $('#acct-strip'); const seats = strip.querySelectorAll('.seat'); const more = strip.querySelector('.strip-more');
        if (seats.length !== 6) w.push(seats.length + ' tokens, wanted 6'); if (!more || more.textContent !== '+3') w.push('the rest says "' + (more && more.textContent) + '", wanted +3');
        const f = $('#side-foot').getBoundingClientRect(); if (Math.round(f.height) !== 40) w.push('footer is ' + f.height + ' px');
        for (const s of seats) if (px(s.querySelector('.seat-face'), 'width') !== 20) { w.push('a token is not 20 px'); break; }
        const sr = strip.getBoundingClientRect(); for (const n of strip.children) { const b = n.getBoundingClientRect(); if (b.right > sr.right + 1 || b.left < sr.left - 1) { w.push('the strip is wider than its button'); break; } }
        for (const id of ['#settings-btn', '#theme']) { const n = $(id); const b = n.getBoundingClientRect(); if (n.hidden) { if (id !== '#settings-btn') w.push(id + ' is hidden'); } else if (Math.round(b.width) !== 28) w.push(id + ' is ' + b.width + ' px'); }
        bad('SIDE-FOOTER', w);
      },
      // typing in the search box: titles, then "In messages" hits, as cards
      'side-search': async () => {
        await STEPS['search-results'](); const w = []; await wait(200);
        const row = $('.srow'); if (Math.round(row.getBoundingClientRect().height) !== 32) w.push('the search row is ' + row.getBoundingClientRect().height + ' px');
        const sr = $('.search').getBoundingClientRect(); const bs = [...document.querySelectorAll('.srow .s-ic')]; if (bs.length !== 3) w.push(bs.length + ' buttons beside the search box');
        for (const b of bs) { const r = b.getBoundingClientRect(); if (Math.round(r.width) !== 28 || Math.round(r.height) !== 28) w.push(b.id + ' is ' + r.width + 'x' + r.height); if (r.left < sr.right - 0.5) w.push(b.id + ' overlaps the search box'); }
        if (!$('.msg-sect .msg-hit')) w.push('no message hits'); for (const h of document.querySelectorAll('.msg-hit')) within(h, w, 'a hit');
        const list = $('#chats'); if (list.scrollWidth > list.clientWidth + 1) w.push('the list scrolls sideways');
        bad('SIDE-SEARCH', w);
      },
      // a 720 px window: the sidebar keeps its width, the strip and the search row fit
      'side-narrow': async () => {
        setCards(); await wait(300); const w = []; const sd = $('#side').getBoundingClientRect(); cardsCheck(w);
        if (sd.width > 330) w.push('the sidebar is ' + sd.width + ' px'); within($('#side'), w, 'the sidebar', '.pick, .seat-ring, .seat-ring *');
        const f = $('#side-foot'); if (f.scrollWidth > f.clientWidth + 1) w.push('the footer scrolls sideways');
        $('#acct-strip').click(); await wait(300); inWindow($('#acct-panel'), w, 'the accounts popover'); bad('SIDE-NARROW', w);
      },
      // the phone: the list in the same order, tap targets 44 px, a card per chat
      'phone-side': async () => {
        setCards(); await wait(300); const w = []; if (!isPhoneNow()) w.push('not in phone mode');
        const rows = cardsCheck(w);
        for (const sel of ['#phone-more', '#search', '#filter-btn', '#newf-btn', '#new', '#theme', '#acct-strip']) { const n = $(sel); if (!n) { w.push(sel + ' is missing'); continue; } const r = n.closest('label') ? n.closest('label').getBoundingClientRect() : n.getBoundingClientRect(); if (!n.hidden && r.height < 43.5) w.push(sel + ' is ' + Math.round(r.height) + ' px tall'); if (!n.hidden && sel !== '#search' && r.width < 43.5) w.push(sel + ' is ' + Math.round(r.width) + ' px wide'); }
        if (!$('#phone-accts').querySelector('.seat')) w.push('the top accounts button has no token');
        for (const r of rows) { const h = r.getBoundingClientRect().height; if (h < 63.5) { w.push('a card is ' + Math.round(h) + ' px tall'); break; } }
        const top = $('.side-top').getBoundingClientRect(); const first = $('.find').getBoundingClientRect(); if (first.top < top.bottom - 0.5) w.push('the search row sits over the top row');
        $('#filter-btn').click(); await wait(300); const pop = $('#filter-pop'); if (!vis('#filter-pop')) w.push('the filter panel did not open'); else { const r = pop.getBoundingClientRect(); if (Math.abs(r.bottom - innerHeight) > 1 || r.left > 1 || r.right < innerWidth - 1) w.push('the filter panel is not at the bottom, full width: ' + [r.left, r.right, r.bottom].map(Math.round)); for (const b of pop.querySelectorAll('[data-f]')) if (b.getBoundingClientRect().height < 43.5) { w.push('a filter row is under 44 px'); break; } }
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(150);
        bad('PHONE-SIDE', w);
      },
      // the phone's accounts: the footer strip and the top button open the same sheet
      'phone-side-accounts': async () => {
        await wait(200); const w = []; if (!$('#acct-strip').querySelectorAll('.seat').length) w.push('no tokens in the strip');
        $('#acct-strip').click(); await wait(500);
        const sheet = document.querySelector('.tm-sheet'); if (!sheet) { bad('PHONE-SIDE-ACCOUNTS', ['no sheet']); return; }
        if (!sheet.contains($('#acct-panel')) || !vis('#acct-panel')) w.push('the accounts are not in the sheet');
        if (sheet.querySelectorAll('#accounts .acct').length !== 7) w.push('not seven accounts in the sheet');
        const sr = sheet.getBoundingClientRect(); if (sr.right > innerWidth + 0.5 || sr.left < -0.5) w.push('the sheet leaves the screen');
        for (const id of ['#usage-refresh', '#add-acct']) { const r = $(id).getBoundingClientRect(); if (r.height < 43.5 || r.width < 43.5) w.push(id + ' is ' + Math.round(r.width) + 'x' + Math.round(r.height)); }
        within(sheet, w, 'the sheet', '.seat-ring, .seat-ring *');
        bad('PHONE-SIDE-ACCOUNTS', w);
      },
    });
  }

  // ---------- quick wins (Dec 18, 2026): the states of the undo toast, prompt stash, context chip and settings ----------
  // Each one checks itself and logs "<NAME>-CHECK FAILED: ..." (the gallery counts that as a problem).
  {
    const bad = (name, list) => { if (list.length) console.error(name + '-CHECK FAILED: ' + list.join('; ')); };
    const open = async (key) => { $('#chats .chat[data-key="' + key + '"]')?.click(); await wait(400); };
    const shown = (sel) => { const n = $(sel); return !!(n && !n.hidden && n.getClientRects().length); };
    const toastNode = () => document.querySelector('#undo-toast, .tm-toast');
    const toastText = () => (toastNode()?.querySelector('.ut-text, .tm-label')?.textContent || '');
    const undoButton = () => toastNode()?.querySelector('.ut-act, .tm-act');
    const pressStash = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'S', ctrlKey: true, shiftKey: true, bubbles: true }));
    const seed = (k, items) => { window.__qw.stash[k] = items.map((x, i) => ({ id: 'seed' + i, at: Date.now() - (i + 1) * 17 * 60e3, text: x[0], files: x[1] || [] })); window.multi.open(k); };
    const file = (n) => ({ path: HOME + '\\Pictures\\' + n, name: n, ext: 'PNG', size: 52000 });
    const SEEDS = [['Fix the upload path, then rerun the whole suite and tell me which tests still fail', [file('crash.png'), file('log.png')]], ['Also check the retry logic in the mailer, the backoff looks off by one'], ['a'.repeat(120)]];
    Object.assign(STEPS, {
      // ---- undo ----
      undo: async () => {
        await open('codex:mail'); await window.multi.organise({ kind: 'archive', key: 'codex:mail', on: true }); await wait(250);
        const w = []; if (toastText() !== 'Archived "Fix the upload path on Windows"') w.push('text was "' + toastText() + '"');
        if (!undoButton() || undoButton().textContent !== 'Undo') w.push('no Undo button'); bad('UNDO', w);
      },
      'undo-long': async () => { // a title with no break at all: it is clipped to 40 characters, and the toast stays inside the window
        await window.multi.organise({ kind: 'pin', key: 'claude:longword', on: true }); await wait(250);
        const w = []; if (!/^Pinned "BrowserReconnectWindowAutoFillFixFor/.test(toastText())) w.push('text was "' + toastText() + '"');
        const r = toastNode()?.getBoundingClientRect(); if (!r || r.left < 0 || r.right > innerWidth + 0.5) w.push('the toast leaves the window'); bad('UNDO', w);
      },
      'undo-test': async () => {
        const w = []; const rows = () => [...document.querySelectorAll('#chats .chat')].map((x) => x.dataset.key);
        await window.multi.organise({ kind: 'archive', key: 'codex:mail', on: true }); await wait(250);
        if (rows().includes('codex:mail') && !$('#chats .chat[data-key="codex:mail"].archived')) { /* archived chats leave the list unless the filter shows them */ }
        const hidden = !rows().includes('codex:mail'); if (!hidden) w.push('the archived chat is still listed');
        undoButton().click(); await wait(300);
        if (!rows().includes('codex:mail')) w.push('Undo did not bring the chat back'); if (toastNode()) w.push('the toast stayed after Undo'); if (window.__qw.undoCalls.length !== 1) w.push('Undo was not asked once');
        // one at a time
        await window.multi.organise({ kind: 'pin', key: 'claude:g1', on: true }); await wait(120);
        await window.multi.organise({ kind: 'star', key: 'claude:g3', on: true }); await wait(250);
        const n = document.querySelectorAll('#undo-toast, .tm-toast').length; if (n !== 1) w.push(n + ' toasts at once'); if (!/^Starred/.test(toastText())) w.push('the old toast is still there: ' + toastText());
        // it ends after 6 s
        await wait(6300); if (toastNode()) w.push('the toast is still there after 6 s'); bad('UNDO', w);
      },
      'phone-undo': async () => {
        await open('codex:mail'); await window.multi.organise({ kind: 'archive', key: 'codex:mail', on: true }); await wait(300);
        const w = []; if (!/^Archived "Fix the upload path/.test(toastText())) w.push('text was "' + toastText() + '"'); if (!undoButton()) w.push('no Undo button');
        const r = undoButton()?.getBoundingClientRect(); if (r && (r.height < 44 || r.width < 44)) w.push('the Undo button is under 44 px: ' + r.width + 'x' + r.height); bad('PHONE-UNDO', w);
      },
      // ---- prompt stash ----
      stash: async () => {
        seed('claude:long', SEEDS.slice(0, 2)); await wait(150);
        const box = $('#input'); box.value = 'Fix the upload path, then rerun the suite'; box.dispatchEvent(new Event('input', { bubbles: true })); await wait(100);
        const w = []; if (!shown('#stash-btn')) w.push('no Stash button while words are typed'); if (!shown('#stashed-btn') || $('#stashed-btn').textContent !== 'Stashed (2)') w.push('Stashed (n) says "' + $('#stashed-btn').textContent + '"'); bad('STASH', w);
      },
      'stash-list': async () => {
        seed('claude:long', SEEDS); await wait(150);
        $('#stashed-btn').click(); await wait(200);
        const items = [...document.querySelectorAll('#stashed .stashed-item')]; const w = [];
        if (items.length !== 3) w.push(items.length + ' items, 3 expected'); if (!/\(2 files\)/.test(items[0]?.textContent || '')) w.push('the file count is missing from the first');
        const r = $('#stashed').getBoundingClientRect(); if (r.left < 0 || r.right > innerWidth + 0.5) w.push('the list leaves the window'); bad('STASH', w);
      },
      'stash-test': async () => {
        const w = []; const box = $('#input'); const type = (t) => { box.value = t; box.dispatchEvent(new Event('input', { bubbles: true })); };
        if (shown('#stashbar')) w.push('the stash row shows with nothing to do');
        type('draft A'); await wait(80); if (!shown('#stash-btn')) w.push('no Stash button'); if (shown('#stashed-btn')) w.push('Stashed (n) shows with an empty stash');
        const dt = new DataTransfer(); dt.items.add(await picture(400, 300, 'shot-one')); $('#main').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); await wait(300);
        pressStash(); await wait(300);
        if (box.value !== '') w.push('the box was not emptied: "' + box.value + '"'); if (shown('#attach')) w.push('the files stayed attached'); if ($('#stashed-btn').textContent !== 'Stashed (1)') w.push('count is ' + $('#stashed-btn').textContent);
        type('newer words'); await wait(60); $('#stashed-btn').click(); await wait(150);
        if (document.querySelectorAll('#stashed .stashed-item').length !== 1) w.push('the list does not hold one item');
        document.querySelector('#stashed .stashed-item').click(); await wait(300);
        if (box.value !== 'draft A\n\nnewer words') w.push('the box holds "' + box.value + '" (the stashed words go above what is typed)');
        if (!document.querySelector('#attach .file-chip')) w.push('the files did not come back'); if (shown('#stashed-btn')) w.push('the stash still lists it'); if (!$('#stashed').hidden) w.push('the list stayed open');
        for (let i = 0; i < 22; i++) { type('word ' + i); await window.multi.stashAdd('claude:long', { text: 'word ' + i, files: [] }); } await wait(150);
        if ($('#stashed-btn').textContent !== 'Stashed (20)') w.push('the cap: ' + $('#stashed-btn').textContent); bad('STASH', w);
      },
      'phone-stash': async () => { seed('claude:long', SEEDS.slice(0, 2)); await wait(150); await open('claude:long'); const box = $('#input'); box.value = 'Fix the upload path, then rerun the suite'; box.dispatchEvent(new Event('input', { bubbles: true })); await wait(150);
        const w = []; const r = $('#stash-btn').getBoundingClientRect(); if (!shown('#stash-btn') || !shown('#stashed-btn')) w.push('a stash button is missing'); if (r.height < 32) w.push('Stash is ' + r.height + ' px tall'); bad('PHONE-STASH', w); },
      'phone-stash-list': async () => { seed('claude:long', SEEDS); await wait(150); await open('claude:long'); $('#stashed-btn').click(); await wait(250);
        const w = []; const items = [...document.querySelectorAll('#stashed .stashed-item')]; if (items.length !== 3) w.push(items.length + ' items'); if (items.some((i) => i.getBoundingClientRect().height < 44)) w.push('a row under 44 px');
        const r = $('#stashed').getBoundingClientRect(); if (r.left < 0 || r.right > innerWidth + 0.5) w.push('the list leaves the screen'); bad('PHONE-STASH', w); },
      // ---- context chip ----
      context: async () => { window.__ctx('claude:long', 172000, 200000); window.multi.open('claude:long'); await wait(200);
        const w = []; if (!shown('#ctx') || $('#ctx-text').textContent !== 'Context 86% full') w.push('chip says "' + $('#ctx-text').textContent + '"'); if ($('#ctx').dataset.level !== 'quiet') w.push('level ' + $('#ctx').dataset.level); if (shown('#ctx-compact')) w.push('Compact shows under 90 %'); bad('CONTEXT', w); },
      'context-warn': async () => { window.__ctx('claude:long', 190000, 200000); window.multi.open('claude:long'); await wait(200);
        const w = []; if ($('#ctx-text').textContent !== 'Context 95% full' || $('#ctx').dataset.level !== 'warn') w.push('chip says "' + $('#ctx-text').textContent + '" at ' + $('#ctx').dataset.level); if (!shown('#ctx-compact')) w.push('no Compact'); if ($('#ctx-compact').disabled) w.push('Compact is disabled'); bad('CONTEXT', w); },
      'context-codex': async () => { await open('codex:mail'); window.__ctx('codex:mail', 241000, 258400, 'codex'); await wait(200);
        const w = []; if ($('#ctx-text').textContent !== 'Context 93% full' || $('#ctx').dataset.level !== 'warn') w.push('chip says "' + $('#ctx-text').textContent + '"'); if (shown('#ctx-compact')) w.push('Compact shows for Codex'); bad('CONTEXT', w); },
      'context-running': async () => { await open('claude:desk'); window.__ctx('claude:desk', 184000, 200000); await wait(250);
        const w = []; if (!shown('#ctx-compact')) w.push('no Compact'); else if (!$('#ctx-compact').disabled) w.push('Compact is on while a reply runs'); bad('CONTEXT', w); },
      'context-test': async () => {
        const w = []; window.__ctx('claude:long', 188000, 200000); window.multi.open('claude:long'); await wait(200);
        if (!shown('#ctx-compact')) w.push('no Compact at 94 %'); else $('#ctx-compact').click(); await wait(200);
        if (JSON.stringify(window.__qw.sent) !== JSON.stringify([['claude:long', '/compact']])) w.push('/compact was not sent as a message: ' + JSON.stringify(window.__qw.sent)); if (shown('#ctx')) w.push('the chip stayed after compacting');
        window.__ctx('claude:long', 1000000 * 0.5, 1000000); await wait(100); if (shown('#ctx')) w.push('a 1M window at 50 % shows a chip');
        window.__ctx('claude:long', 160000, 200000); await wait(100); if (!shown('#ctx')) w.push('80 % does not show'); window.__ctx('claude:long', 158000, 200000); await wait(100); if (shown('#ctx')) w.push('79 % shows'); bad('CONTEXT', w); },
      'phone-context': async () => { await open('claude:long'); window.__ctx('claude:long', 172000, 200000); await wait(250); const w = []; if (!shown('#ctx')) w.push('no chip');
        const r = $('#ctx').getBoundingClientRect(); if (r.right > innerWidth + 0.5) w.push('the chip leaves the screen'); bad('PHONE-CONTEXT', w); },
      'phone-context-warn': async () => { await open('claude:long'); window.__ctx('claude:long', 192000, 200000); await wait(250); const w = []; if (!shown('#ctx-compact')) w.push('no Compact');
        const r = $('#ctx-compact').getBoundingClientRect(); if (r.width < 44 || r.height < 22) w.push('Compact is small: ' + r.width + 'x' + r.height); const c = $('#ctx').getBoundingClientRect(); if (c.right > innerWidth + 0.5) w.push('the chip leaves the screen'); bad('PHONE-CONTEXT', w); },
      // ---- settings (desktop) ----
      settings: async () => { const w = []; if (!shown('#settings-btn')) w.push('no settings button'); $('#settings-btn').click(); await wait(150);
        const row = document.querySelector('.cm [role="menuitemcheckbox"]'); if (!row || !/Keep this PC awake while chats work/.test(row.textContent) || row.getAttribute('aria-checked') !== 'true') w.push('the switch is missing or not on by default'); bad('SETTINGS', w); },
    });
  }
  // ---------- the review loop (Dec 18, 2026): the Changes panel, review comments, commit / push / PR, Watch this PR ----------
  // Made-up data in this page only (window.__rv keeps what the window asked for). Every state checks itself and logs "<NAME>-CHECK FAILED: ...".
  {
    const bad = (name, list) => { if (list.length) console.error(name + '-CHECK FAILED: ' + list.join('; ')); };
    const shown = (sel) => { const n = $(sel); return !!(n && !n.hidden && n.getClientRects().length); };
    const KEY = 'claude:long';
    const rv = { mode: 'ok', key: KEY, comments: {}, watch: {}, pr: null, calls: [], onMain: false, ghMissing: false, draftError: false, files: 0, ahead: 2 };
    window.__rv = rv;
    // a hunk from rows like ' keep', '+added', '-removed'; line numbers are counted from the starts
    const hunk = (o, n, rows, ctx = '') => { const lines = []; for (const r of rows) { const t = r[0]; const text = r.slice(1); if (t === '+') lines.push(['+', null, n++, text]); else if (t === '-') lines.push(['-', o++, null, text]); else lines.push([' ', o++, n++, text]); } return { h: '', ctx, lines }; };
    const file = (path, status, hunks, extra = {}) => { const add = hunks.reduce((s, h) => s + h.lines.filter((l) => l[0] === '+').length, 0); const del = hunks.reduce((s, h) => s + h.lines.filter((l) => l[0] === '-').length, 0); return { path, status, add, del, hunks, ...extra }; };
    const gen = (n, prefix) => Array.from({ length: n }, (_, i) => '+' + prefix + ' ' + i + ': const value' + i + ' = compute(' + i + ');');
    const LONG = 'https://example.com/a/very/long/address/that/has/no/spaces/at/all/and/keeps/going/and/going/for/a/long/time/so/the/line/must/wrap/' + 'x'.repeat(60);
    const sample = () => [
      file('src/hub/index.js', 'M', [hunk(210, 210, [' function pushSessions() {', ' ', '-  const nowActive = new Set();', '+  const nowActive = new Set(); let changed = false;', '+  const url = "' + LONG + '";', ' ', ' const out = sessions.map((s) => ({', '+  key: s.key,', ' })); '], 'function pushSessions() {'), hunk(300, 302, [' }', '-// old comment', '+// new comment', ' '])]),
      file('src/ui/changes.js', 'A', [hunk(0, 1, ['+// The Changes panel', '+(function () {', '+  const $ = (s) => document.querySelector(s);', '+  return null;', '+})();'])], { untracked: true }),
      file('docs/old-notes.md', 'D', [hunk(1, 0, ['-# Old notes', '-', '-Nothing here matters any more.', '-It was written in March.'])]),
      file('src/app.css', 'R', [hunk(40, 40, [' .a { color: red; }', '-.b { color: blue; }', '+.b { color: green; }', '+.c { color: black; }', ' .d { margin: 0; }'])], { oldPath: 'src/style.css' }),
      file('assets/logo.png', 'M', [], { binary: true }),
      file('test/very/deeply/nested/folder/structure/with/a/long/path/name/example-feature-handles-many-cases.test.cjs', 'M', [hunk(5, 5, [' test("a", () => {', '-  assert.equal(1, 2);', '+  assert.equal(1, 1);', ' });'])]),
      file('data/seed.json', 'M', [{ h: '', ctx: '', lines: [[' ', 1, 1, '['], ...Array.from({ length: 398 }, (_, i) => ['+', null, i + 2, '  { "id": ' + i + ', "name": "item ' + i + '" },'])] }], { cut: 1102 }),
    ].map((f) => (f.path === 'data/seed.json' ? { ...f, add: 1500, lineCount: 1500 } : f));
    const many = () => Array.from({ length: 60 }, (_, i) => file('packages/module-' + String(i).padStart(2, '0') + '/src/feature' + i + '.js', i % 7 === 0 ? 'A' : 'M', i < 22 ? [hunk(1, 1, [' // module ' + i, ...gen(7, 'line')])] : [], i < 22 ? (i % 7 === 0 ? { untracked: true } : {}) : { lazy: true, add: 7, lineCount: 8 })).map((f) => (f.lazy ? { ...f, add: 7, del: 0 } : f));
    const repoInfo = () => ({ branch: rv.onMain ? 'main' : 'tm/fix-the-login-bug-3f2a91', detached: false, hasCommits: true, upstream: rv.upstream === false ? '' : 'origin/tm/fix-the-login-bug-3f2a91', ahead: rv.ahead, behind: 0, onDefault: rv.onMain, defaultBranch: 'main', top: '/home/demo/shed-planner' });
    const read = (view) => {
      if (rv.mode === 'norepo') return { ok: false, state: 'no-repo', message: 'This folder is not a git repository, so there are no changes to show.' };
      if (rv.mode === 'nogit') return { ok: false, state: 'no-git', message: 'Git is not installed on this computer (or it is not on the PATH). Install Git for Windows, then open this panel again.' };
      if (rv.mode === 'error') return { ok: false, state: 'error', message: 'Another git command is running in this project right now (it left a lock file). Wait a moment and try again.' };
      let files = rv.mode === 'empty' ? [] : rv.mode === 'many' ? many() : sample(); let note = '';
      if (view === 'branch') { files = files.slice(0, 4); note = ''; if (rv.mode === 'nobranch') { files = []; note = "You are on main, the project's main branch, so no separate branch is open. Use \"Uncommitted\" for your changes."; } }
      if (view === 'last') { // Dec 18, 2026 (checkpoints): exact against the copy saved before the last message; rv.noCopy shows the older fallback
        if (rv.noCopy) { files = rv.mode === 'empty' ? [] : [sample()[0], { path: 'src/gone-since.js', status: 'same', add: 0, del: 0, hunks: [], note: 'No uncommitted change: it matches the last commit now (perhaps it was committed, or the edit was undone).' }]; note = 'The files the last reply edited, with their changes as they are now.'; if (rv.mode === 'empty') note = 'The last reply did not edit any files.'; }
        else { files = rv.mode === 'empty' ? [] : sample().slice(0, 2); note = rv.mode === 'empty' ? 'Nothing in this folder has changed since the copy saved just before your last message.' : 'Exact: compared with the copy saved at ' + new Date(now - 4 * MIN).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) + ', just before your last message. Everything in this folder that changed since then is here, whoever changed it.'; } }
      const stats = { files: files.length, add: files.reduce((s, f) => s + f.add, 0), del: files.reduce((s, f) => s + f.del, 0) };
      return { ok: true, view, repo: repoInfo(), files, note, stats, outside: view === 'last' && rv.noCopy && rv.mode !== 'empty' ? ['/tmp/outside.txt'] : [], ...(view === 'last' && !rv.noCopy ? { exact: { at: now - 4 * MIN } } : {}) };
    };
    const countOf = () => (rv.mode === 'norepo' || rv.mode === 'nogit' ? { repo: false, state: rv.mode === 'nogit' ? 'no-git' : 'no-repo' } : { repo: true, files: rv.mode === 'empty' ? 0 : rv.mode === 'many' ? 60 : 7, ...repoInfo() });
    const pushState = (key) => { emit('changes-count', { key, ...countOf() }); emit('review', { key, items: rv.comments[key] || [] }); emit('pr-watch', { key, watch: rv.watch[key] || null }); };
    const wd = (ms) => new Promise((r) => setTimeout(r, ms));
    Object.assign(window.multi, {
      onChangesCount: on('changes-count'), onReview: on('review'), onPrWatch: on('pr-watch'),
      changes: async (_k, view) => { rv.calls.push(['changes', view]); await wd(rv.slow ? 4000 : 60); return read(view); },
      changesFile: async (_k, _view, p) => { rv.calls.push(['file', p]); await wd(80); if (p === 'data/seed.json') return { ok: true, file: file(p, 'M', [{ h: '', ctx: '', lines: [[' ', 1, 1, '['], ...Array.from({ length: 1499 }, (_, i) => ['+', null, i + 2, '  { "id": ' + i + ', "name": "item ' + i + '" },'])] }]) }; return { ok: true, file: file(p, 'M', [hunk(1, 1, [' // module', ...gen(7, 'line')])]) }; },
      changesRefresh: async (k) => { pushState(k); return true; },
      changesCommit: async (k, o) => { rv.calls.push(['commit', o]); await wd(150); if (rv.onMain && !o.confirmMain) return { needsConfirm: 'main', branch: 'main', message: "You are on main, the project's main branch. Commits and pushes there go straight to the main line. Do it anyway?" }; if (rv.commitError) return { error: 'A git hook stopped it: pre-commit: lint failed in src/app.js' }; rv.ahead += 1; return { ok: true, sha: 'a1b2c3d', subject: String(o.message).split('\n')[0], branch: repoInfo().branch, count: o.files ? o.files.length : 7 }; },
      changesPush: async (k, o) => { rv.calls.push(['push', o]); await wd(150); if (rv.onMain && !o.confirmMain) return { needsConfirm: 'main', branch: 'main', message: "You are on main, the project's main branch. Commits and pushes there go straight to the main line. Do it anyway?" }; rv.ahead = 0; rv.upstream = true; return { ok: true, branch: repoInfo().branch }; },
      changesPrCreate: async (k, o) => { rv.calls.push(['pr', o]); await wd(200); if (rv.ghMissing) return { error: 'The GitHub CLI (gh) is not installed on this computer, so this cannot talk to GitHub. Install it from cli.github.com, then run "gh auth login" in a terminal once.', missing: true }; if (rv.ghOut) return { error: 'The GitHub CLI (gh) is not signed in. Run "gh auth login" in a terminal once, then try again.', signedOut: true }; rv.pr = { number: 12, url: 'https://github.com/example/shed-planner/pull/12', state: 'OPEN', title: o.title, branch: repoInfo().branch }; return { ok: true, number: 12, url: rv.pr.url }; },
      changesPr: async () => { await wd(60); return rv.pr ? { pr: rv.pr } : { none: true }; },
      changesDraft: async (_k, kind) => { rv.calls.push(['draft', kind]); await wd(rv.slow ? 5000 : 350); if (rv.draftError) return { error: 'The helper took too long. Try again, or write it yourself.' }; return kind === 'pr' ? { subject: 'Fix the login code being asked twice', body: 'The code was asked once on the sign-in screen and again after the redirect.\nIt is now kept after the first check.\nThe two tests that covered this are updated.' } : { subject: 'Ask for the login code only once', body: 'Keeps the code after the first check, so the redirect does not ask again.' }; },
      reviewAdd: async (k, c) => { const list = rv.comments[k] ||= []; const id = 'c' + Math.random().toString(36).slice(2, 7); list.push({ id, ...c }); emit('review', { key: k, items: list.slice() }); return id; },
      reviewRemove: async (k, id) => { rv.comments[k] = (rv.comments[k] || []).filter((c) => c.id !== id); emit('review', { key: k, items: rv.comments[k].slice() }); return true; },
      reviewClear: async (k) => { rv.comments[k] = []; emit('review', { key: k, items: [] }); return true; },
      prWatch: async (k, on_) => { rv.calls.push(['watch', on_]); await wd(120); if (on_) { rv.watch[k] = { on: true, number: 12, url: 'https://github.com/example/shed-planner/pull/12', branch: 'x', wakes: 0, lastAt: Date.now(), lastError: '', ended: null }; } else delete rv.watch[k]; emit('pr-watch', { key: k, watch: rv.watch[k] || null }); return { ok: true }; },
      prWatchDismiss: async (k) => { delete rv.watch[k]; emit('pr-watch', { key: k, watch: null }); return true; },
    });
    const baseOpen2 = window.multi.open;
    window.multi.open = (k) => { const r = baseOpen2(k); setTimeout(() => pushState(k), 30); return r; };
    window.__rvPush = pushState;
    const open = async (key = KEY) => { $('#chats .chat[data-key="' + key + '"]')?.click(); await wait(450); };
    const setup = async (mode = 'ok', extra = {}) => { Object.assign(rv, { mode, ...extra }); await open(); await wait(150); };
    const panel = async (view) => { if (!shown('#changes')) { $('#changes-btn').click(); await wait(350); } if (view) { $('#ch-view-' + view).click(); await wait(300); } };
    const ln = (path, text) => [...document.querySelectorAll('#ch-body .ch-ln')].find((r) => r.dataset.file === path && (!text || r.textContent.includes(text)));
    const noXScroll = (w, what) => { const b = $('#ch-body'); if (b && b.scrollWidth > b.clientWidth + 1) w.push(what + ' scrolls sideways: ' + b.scrollWidth + ' > ' + b.clientWidth); const c = $('#changes'); if (c) { const r = c.getBoundingClientRect(); if (r.right > innerWidth + 0.5 || r.left < -0.5) w.push('the panel leaves the window'); } };
    const phoneGate = (w) => { for (const b of ['#ch-commit', '#ch-push', '#ch-open', '#ch-close', '#ch-refresh', '#changes-btn']) { const n = $(b); if (!n || !n.getClientRects().length) continue; const r = n.getBoundingClientRect(); if (r.height < 43.5 || r.width < 43.5) w.push(b + ' is ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' (the phone wants 44)'); } };
    const typeIn = (node, text) => { node.value = text; node.dispatchEvent(new Event('input', { bubbles: true })); };
    const comment = async (path, text, words) => { ln(path, text).click(); await wait(120); const ta = $('#ch-body .ch-edit textarea'); typeIn(ta, words); [...document.querySelectorAll('#ch-body .ch-edit button')].find((b) => /Add comment/.test(b.textContent)).click(); await wait(200); };
    Object.assign(STEPS, {
      'chg-open': async () => { await setup(); await panel();
        const w = []; if (!shown('#changes-btn') || !/7 files changed/.test($('#changes-btn').title)) w.push('the header badge says "' + $('#changes-btn').textContent + '"'); if (!shown('#changes')) w.push('no panel');
        const files = document.querySelectorAll('#ch-body .ch-file'); if (files.length !== 7) w.push(files.length + ' files drawn, wanted 7');
        const first = files[0]; if (!first || first.querySelector('.ch-fhead').getAttribute('aria-expanded') !== 'true') w.push('the first file is not open');
        if (!document.querySelector('.ch-ln.add .ln-n') || !document.querySelector('.ch-ln.del .ln-o')) w.push('no line numbers on + and - lines');
        if (!/Renamed from src\/style\.css/.test($('#ch-body').textContent)) w.push('no rename note'); if (!/\+\d/.test($('.ch-nums').textContent)) w.push('no +/- counts');
        noXScroll(w, 'the body'); bad('CHG', w); },
      'chg-binary': async () => { await setup(); await panel(); [...document.querySelectorAll('.ch-file')].forEach((f) => { if (f.dataset.path === 'assets/logo.png' || f.dataset.path === 'docs/old-notes.md') f.querySelector('.ch-fhead').click(); }); await wait(200);
        const w = []; if (!/A binary file/.test($('#ch-body').textContent)) w.push('no binary note'); $('.ch-file[data-path="assets/logo.png"]').scrollIntoView(); noXScroll(w, 'the body'); bad('CHG', w); },
      'chg-huge': async () => { await setup(); await panel(); const f = $('.ch-file[data-path="data/seed.json"]'); f.querySelector('.ch-fhead').click(); await wait(250); f.scrollIntoView(); await wait(100);
        const w = []; if (!/1,?102 more lines are hidden/.test(f.textContent.replace(/(\d)(\d{3})/, '$1,$2')) && !/1102 more lines are hidden/.test(f.textContent)) w.push('no "more lines are hidden": ' + f.querySelector('.ch-cut')?.textContent);
        const b = [...f.querySelectorAll('.ch-cut .ch-link')][0]; if (!b) w.push('no Show all'); else { b.click(); await wait(400); if (f.querySelectorAll('.ch-ln').length < 1500) w.push('Show all gave ' + f.querySelectorAll('.ch-ln').length + ' lines'); if (f.querySelector('.ch-cut')) w.push('the cut note stayed'); } bad('CHG', w); },
      'chg-many': async () => { await setup('many'); await panel(); const w = []; const n = document.querySelectorAll('#ch-body .ch-file').length; if (n !== 60) w.push(n + ' files'); if (!/60 files changed/.test($('#ch-sum').textContent)) w.push('summary says "' + $('#ch-sum').textContent + '"');
        const last = document.querySelectorAll('#ch-body .ch-file')[59]; last.scrollIntoView(); last.querySelector('.ch-fhead').click(); await wait(400); if (!last.querySelector('.ch-ln')) w.push('a file past the budget did not load its lines when opened'); noXScroll(w, 'the body'); bad('CHG', w); },
      'chg-branch': async () => { await setup(); await panel('branch'); const w = []; if (document.querySelectorAll('#ch-body .ch-file').length !== 4) w.push('the branch view shows ' + document.querySelectorAll('#ch-body .ch-file').length + ' files'); if ($('#ch-view-branch').getAttribute('aria-selected') !== 'true') w.push('the tab is not selected'); bad('CHG', w); },
      'chg-nobranch': async () => { await setup('nobranch', { onMain: true }); await panel('branch'); const w = []; if (!/no separate branch is open/.test($('#ch-body').textContent)) w.push('no explanation'); bad('CHG', w); },
      'chg-last': async () => { await setup(); await panel('last'); const w = []; const t = $('#ch-body').textContent; if (!/Exact: compared with the copy saved at \d{1,2}:\d{2} (AM|PM), just before your last message/.test(t)) w.push('no "Exact" note'); if (!$('#ch-body .ch-note.exact')) w.push('the note is not marked exact'); if (/No uncommitted change/.test(t)) w.push('a file that did not change is listed'); if (document.querySelectorAll('#ch-body .ch-file').length !== 2) w.push(document.querySelectorAll('#ch-body .ch-file').length + ' files listed'); bad('CHG', w); },
      'chg-last-nocopy': async () => { rv.noCopy = true; await setup(); await panel('last'); const w = []; const t = $('#ch-body').textContent; if (/Exact: compared/.test(t)) w.push('says exact with no copy'); if (!/1 file outside this project/.test(t)) w.push('no outside note'); if (!/No uncommitted change/.test(t)) w.push('no "no change now" file'); rv.noCopy = false; bad('CHG', w); },
      'chg-empty': async () => { await setup('empty'); await panel(); const w = []; if (!/No changes/.test($('#ch-body').textContent)) w.push('no "No changes"'); if ($('#ch-commit').disabled !== true) w.push('Commit is on with nothing to commit'); bad('CHG', w); },
      'chg-norepo': async () => { await setup('ok'); await panel(); rv.mode = 'norepo'; $('#ch-refresh').click(); await wait(300); const w = []; if (!/not a git repository/.test($('#ch-body').textContent)) w.push('no explanation'); if (!shown('#changes')) w.push('the panel closed'); bad('CHG', w); },
      'chg-nogit': async () => { await setup('ok'); await panel(); rv.mode = 'nogit'; $('#ch-refresh').click(); await wait(300); const w = []; if (!/Git is not installed/.test($('#ch-body').textContent)) w.push('no "Git is not installed"'); bad('CHG', w); },
      'chg-error': async () => { await setup('ok'); await panel(); rv.mode = 'error'; $('#ch-refresh').click(); await wait(300); const w = []; if (!/lock file/.test($('#ch-body').textContent)) w.push('no lock-file words'); bad('CHG', w); },
      'chg-loading': async () => { rv.slow = true; Object.assign(rv, { mode: 'ok' }); await open(); $('#changes-btn').click(); await wait(500); const w = []; if (!/Reading the changes/.test($('#ch-body').textContent)) w.push('no loading line'); bad('CHG', w); },
      'chg-comment': async () => { await setup(); await panel(); const row = ln('src/hub/index.js', 'nowActive = new Set(); let changed'); row.click(); await wait(150);
        const w = []; const ta = $('#ch-body .ch-edit textarea'); if (!ta) w.push('no comment box under the line'); else { typeIn(ta, 'Why is changed declared here? It is never read after the loop, so it could go.'); }
        const c1 = rv.comments[KEY] ? rv.comments[KEY].length : 0; if (c1) w.push('a comment was kept before Add was pressed'); noXScroll(w, 'the body'); bad('CHG', w); },
      'chg-chip': async () => { await setup(); await panel(); await comment('src/hub/index.js', 'let changed', 'Why is changed declared here?'); await comment('src/app.css', '.b { color: green; }', 'Use the token, not a colour.'); await comment('src/app.css', 'color: blue', 'Was this used anywhere?');
        const w = []; if (!shown('#review-chip') || $('#review-chip').textContent !== '3 review comments') w.push('the chip says "' + $('#review-chip').textContent + '"'); if (document.querySelectorAll('#ch-body .ch-cmt').length !== 3) w.push(document.querySelectorAll('#ch-body .ch-cmt').length + ' comments under their lines, wanted 3');
        const r = $('#reviewbar').getBoundingClientRect(); const t = $('#input').getBoundingClientRect(); if (r.bottom > t.top + 1) w.push('the chip is not above the message box'); bad('CHG', w); },
      'chg-chip-list': async () => { await STEPS['chg-chip'](); $('#review-chip').click(); await wait(200); const w = []; const items = document.querySelectorAll('#reviewlist .rv-item'); if (items.length !== 3) w.push(items.length + ' rows in the list'); const r = $('#reviewlist').getBoundingClientRect(); if (r.left < 0 || r.right > innerWidth + 0.5) w.push('the list leaves the window');
        items[1].querySelector('.rv-x').click(); await wait(200); if ($('#review-chip').textContent !== '2 review comments') w.push('after removing one: "' + $('#review-chip').textContent + '"'); if (document.querySelectorAll('#reviewlist .rv-item').length !== 2) w.push('the list was not redrawn'); bad('CHG', w); },
      'chg-commit': async () => { await setup(); await panel(); $('#ch-commit').click(); await wait(300); const w = []; if (!shown('#ch-dlg .ch-card')) w.push('no commit dialog'); else { if ($('#ch-dlg input[type="text"]').value !== '') w.push('the message is not empty'); if (document.querySelectorAll('#ch-dlg .ch-pick-r').length !== 7) w.push('files listed: ' + document.querySelectorAll('#ch-dlg .ch-pick-r').length); if (!/Write it for me/.test($('#ch-dlg').textContent)) w.push('no "Write it for me"'); } bad('CHG', w); },
      'chg-commit-write': async () => { await STEPS['chg-commit'](); [...document.querySelectorAll('#ch-dlg .ch-write')][0].click(); await wait(700); const w = []; if ($('#ch-dlg input[type="text"]').value !== 'Ask for the login code only once') w.push('the helper text did not land: "' + $('#ch-dlg input[type="text"]').value + '"'); if (!/Keeps the code/.test($('#ch-dlg textarea').value)) w.push('no body'); bad('CHG', w); },
      'chg-commit-ticks': async () => { await STEPS['chg-commit'](); const boxes = [...document.querySelectorAll('#ch-dlg .ch-pick-r input')]; boxes[1].click(); boxes[2].click(); await wait(100); const w = []; if (!/Commit 5 files/.test($('#ch-dlg .primary').textContent)) w.push('the button says "' + $('#ch-dlg .primary').textContent + '"'); typeIn($('#ch-dlg input[type="text"]'), 'Only some files'); $('#ch-dlg .primary').click(); await wait(500);
        const c = rv.calls.find((x) => x[0] === 'commit'); if (!c || !c[1].files || c[1].files.includes('docs/old-notes.md') || !c[1].files.includes('src/style.css')) w.push('the call: ' + JSON.stringify(c)); if (shown('#ch-dlg')) w.push('the dialog stayed'); if (!/Committed a1b2c3d: Only some files/.test($('#ch-msg').textContent)) w.push('no result line: ' + $('#ch-msg').textContent); bad('CHG', w); },
      'chg-commit-main': async () => { await setup('ok', { onMain: true }); await panel(); $('#ch-commit').click(); await wait(300); typeIn($('#ch-dlg input[type="text"]'), 'Straight to main'); $('#ch-dlg .primary').click(); await wait(500);
        const w = []; if (!/You are on main/.test($('#ch-dlg').textContent)) w.push('no extra question'); if (!/Commit on main anyway/.test($('#ch-dlg').textContent)) w.push('no "anyway" button'); if (rv.calls.filter((x) => x[0] === 'commit').length !== 1) w.push('calls: ' + rv.calls.length); bad('CHG', w); },
      'chg-commit-error': async () => { await setup('ok', { commitError: true }); await panel(); $('#ch-commit').click(); await wait(300); typeIn($('#ch-dlg input[type="text"]'), 'Will fail'); $('#ch-dlg .primary').click(); await wait(500); const w = []; if (!/lint failed/.test($('#ch-dlg .ch-err').textContent)) w.push('no error text'); if (!shown('#ch-dlg')) w.push('the dialog closed on an error'); bad('CHG', w); },
      'chg-pr': async () => { await setup(); await panel(); $('#ch-open').click(); await wait(300); [...document.querySelectorAll('#ch-dlg .ch-write')][0].click(); await wait(700); const w = []; if ($('#ch-dlg input[type="text"]').value !== 'Fix the login code being asked twice') w.push('title: "' + $('#ch-dlg input[type="text"]').value + '"'); if (!/Nothing is merged/.test($('#ch-dlg').textContent)) w.push('no "nothing is merged"'); bad('CHG', w); },
      'chg-pr-done': async () => { await STEPS['chg-pr'](); $('#ch-dlg .primary').click(); await wait(600); const w = []; if (shown('#ch-dlg')) w.push('the dialog stayed'); if (!/Opened PR #12/.test($('#ch-msg').textContent) || !$('#ch-msg a')) w.push('no link line: ' + $('#ch-msg').textContent); if (!shown('#ch-pr') || !/Pull request #12/.test($('#ch-pr').textContent)) w.push('no PR row'); if (shown('#ch-open')) w.push('Open PR stayed'); if (!$('#ch-pr .switch')) w.push('no watch switch'); bad('CHG', w); },
      'chg-gh-missing': async () => { await setup('ok', { ghMissing: true }); await panel(); $('#ch-open').click(); await wait(300); typeIn($('#ch-dlg input[type="text"]'), 'A title'); $('#ch-dlg .primary').click(); await wait(500); const w = []; if (!/not installed/.test($('#ch-dlg .ch-err').textContent)) w.push('no "not installed"'); bad('CHG', w); },
      'chg-gh-signedout': async () => { await setup('ok', { ghOut: true }); await panel(); $('#ch-open').click(); await wait(300); typeIn($('#ch-dlg input[type="text"]'), 'A title'); $('#ch-dlg .primary').click(); await wait(500); const w = []; if (!/not signed in/.test($('#ch-dlg .ch-err').textContent)) w.push('no "not signed in"'); bad('CHG', w); },
      'chg-draft-error': async () => { await setup('ok', { draftError: true }); await panel(); $('#ch-commit').click(); await wait(300); [...document.querySelectorAll('#ch-dlg .ch-write')][0].click(); await wait(700); const w = []; if (!/took too long/.test($('#ch-dlg .ch-err').textContent)) w.push('no error under the dialog'); bad('CHG', w); },
      'chg-push': async () => { await setup(); await panel(); const w = []; if (!/Push \(2\)/.test($('#ch-push').textContent)) w.push('Push says "' + $('#ch-push').textContent + '"'); $('#ch-push').click(); await wait(500); if (!/Pushed tm\/fix-the-login-bug/.test($('#ch-msg').textContent)) w.push('no result: ' + $('#ch-msg').textContent); if (!/pushed/.test($('#ch-sub').textContent)) w.push('the branch line says "' + $('#ch-sub').textContent + '"'); bad('CHG', w); },
      'chg-push-main': async () => { await setup('ok', { onMain: true }); await panel(); $('#ch-push').click(); await wait(400); const w = []; if (!/Push to main anyway/.test($('#ch-dlg').textContent)) w.push('no extra question'); bad('CHG', w); },
      watch: async () => { await STEPS['chg-pr-done'](); $('#ch-pr .switch').click(); await wait(400); const w = []; if (!shown('#prw') || !/^Watching PR #12/.test($('#prw-text').textContent)) w.push('the strip says "' + $('#prw-text').textContent + '"'); if ($('#prw-act').textContent !== 'Stop') w.push('no Stop'); if ($('#ch-pr .switch').getAttribute('aria-checked') !== 'true') w.push('the switch is off'); bad('WATCH', w); },
      'watch-stop': async () => { await STEPS.watch(); $('#prw-act').click(); await wait(300); const w = []; if (shown('#prw')) w.push('the strip stayed after Stop'); if ($('#ch-pr .switch').getAttribute('aria-checked') !== 'false') w.push('the switch stayed on'); bad('WATCH', w); },
      'watch-ended': async () => { await setup(); rv.watch[KEY] = { on: false, number: 12, url: '', branch: 'x', wakes: 4, ended: { why: 'quiet', text: 'PR #12: the last 3 wake-ups in a row were only comments, so the watch stopped. Turn it on again when you want it back.', at: Date.now() } }; pushState(KEY); await wait(200); const w = []; if (!shown('#prw') || !/only comments/.test($('#prw-text').textContent)) w.push('no "stopped" words'); if ($('#prw-act').textContent !== 'OK') w.push('no OK'); $('#prw-act').click(); await wait(250); if (shown('#prw')) w.push('OK did not dismiss'); bad('WATCH', w); },
      'watch-error': async () => { await setup(); rv.watch[KEY] = { on: true, number: 12, url: '', branch: 'x', wakes: 1, lastError: 'The GitHub CLI could not reach GitHub (no connection?).', ended: null }; pushState(KEY); await wait(200); const w = []; if (!/could not read it just now/.test($('#prw-text').textContent)) w.push('the strip says "' + $('#prw-text').textContent + '"'); bad('WATCH', w); },
      'watch-long': async () => { await setup(); rv.watch[KEY] = { on: false, number: 123456, url: '', branch: 'x', wakes: 4, ended: { why: 'errors', text: 'PR #123456: the watch stopped after 5 readings in a row failed. The last one said: gh said: GraphQL: Could not resolve to a PullRequest with the number of 123456 in the repository example/a-very-long-repository-name-that-keeps-going.', at: Date.now() } }; pushState(KEY); await wait(200); bad('WATCH', shown('#prw') ? [] : ['no strip']); },
      'chg-test': async () => { // the whole loop, step by step
        const w = []; await setup(); await panel(); const k = KEY;
        // views
        for (const v of ['branch', 'last', 'uncommitted']) { $('#ch-view-' + v).click(); await wait(250); if (!document.querySelector('#ch-body .ch-file') && !/No changes|did not/.test($('#ch-body').textContent)) w.push('the ' + v + ' view drew nothing'); }
        const asked = rv.calls.filter((c) => c[0] === 'changes').map((c) => c[1]); if (asked.join() !== 'uncommitted,branch,last,uncommitted') w.push('views asked: ' + asked.join());
        // collapse
        const head = $('.ch-file .ch-fhead'); head.click(); await wait(100); if (head.getAttribute('aria-expanded') !== 'false' || head.parentElement.querySelector('.ch-fbody').getClientRects().length) w.push('a file did not collapse'); head.click(); await wait(100);
        // comment: cancel keeps nothing
        ln('src/hub/index.js', 'let changed').click(); await wait(100); [...document.querySelectorAll('#ch-body .ch-edit button')].find((b) => b.textContent === 'Cancel').click(); await wait(100); if (document.querySelector('#ch-body .ch-edit')) w.push('Cancel left the box'); if ((rv.comments[k] || []).length) w.push('Cancel kept a comment');
        // empty comment adds nothing
        ln('src/hub/index.js', 'let changed').click(); await wait(100); [...document.querySelectorAll('#ch-body .ch-edit button')].find((b) => /Add comment/.test(b.textContent)).click(); await wait(100); if ((rv.comments[k] || []).length) w.push('an empty comment was kept'); [...document.querySelectorAll('#ch-body .ch-edit button')].find((b) => b.textContent === 'Cancel').click();
        // a removed line: its comment is for the old side
        await comment('docs/old-notes.md', 'Old notes', 'Keep this file.'); const c = rv.comments[k][0]; if (!c || c.side !== 'old' || c.line !== 1 || c.file !== 'docs/old-notes.md') w.push('a removed line comment: ' + JSON.stringify(c));
        await comment('src/hub/index.js', 'let changed', 'Second.'); const c2 = rv.comments[k][1]; if (!c2 || c2.side !== 'new' || c2.line !== 212) w.push('an added line comment: ' + JSON.stringify(c2));
        if ($('#review-chip').textContent !== '2 review comments') w.push('chip: ' + $('#review-chip').textContent);
        // they survive closing the panel
        $('#ch-close').click(); await wait(250); if (shown('#changes')) w.push('the panel did not close'); if ($('#review-chip').textContent !== '2 review comments' || !shown('#reviewbar')) w.push('the chip went with the panel');
        // and coming back, each is under its line again
        $('#changes-btn').click(); await wait(400); if (document.querySelectorAll('#ch-body .ch-cmt').length !== 2) w.push('comments back under their lines: ' + document.querySelectorAll('#ch-body .ch-cmt').length);
        // removing from the line
        $('#ch-body .ch-cmt-x').click(); await wait(200); if ($('#review-chip').textContent !== '1 review comment') w.push('after removing one: ' + $('#review-chip').textContent);
        // another chat has none
        await open('codex:mail'); if (shown('#reviewbar')) w.push('the chip shows in another chat'); await open(KEY); if (!shown('#reviewbar')) w.push('the chip did not come back');
        // a folder that stops being a repository: the badge goes and the panel closes
        rv.mode = 'norepo'; window.__rvPush(k); await wait(250); if (shown('#changes-btn')) w.push('the badge shows for a folder that is not a repository'); if (shown('#changes')) w.push('the panel stayed open'); bad('CHG', w); },
      'phone-chg-open': async () => { await setup(); $('#changes-btn').click(); await wait(500); const w = []; if (document.documentElement.dataset.screen !== 'changes') w.push('the phone did not show the screen: ' + document.documentElement.dataset.screen); phoneGate(w); noXScroll(w, 'the body'); bad('PHONE-CHG', w); },
      'phone-chg-comment': async () => { await setup(); $('#changes-btn').click(); await wait(500); ln('src/hub/index.js', 'let changed').click(); await wait(250); typeIn($('#ch-body .ch-edit textarea'), 'Why is changed declared here?'); const w = []; const ta = $('#ch-body .ch-edit textarea').getBoundingClientRect(); if (ta.right > innerWidth + 0.5) w.push('the box leaves the screen'); phoneGate(w); bad('PHONE-CHG', w); },
      'phone-chg-chip': async () => { await setup(); $('#changes-btn').click(); await wait(500); await comment('src/hub/index.js', 'let changed', 'Why is changed declared here?'); await comment('src/app.css', '.b { color: green; }', 'Use the token.'); $('#ch-close').click(); await wait(450); const w = []; if (document.documentElement.dataset.screen !== 'chat') w.push('back from the panel went to ' + document.documentElement.dataset.screen); if ($('#review-chip').textContent !== '2 review comments') w.push('chip: ' + $('#review-chip').textContent); const r = $('#review-chip').getBoundingClientRect(); if (r.height < 43.5) w.push('the chip is ' + r.height + ' px tall'); bad('PHONE-CHG', w); },
      'phone-chg-chip-list': async () => { await STEPS['phone-chg-chip'](); $('#review-chip').click(); await wait(250); const w = []; const rows = document.querySelectorAll('#reviewlist .rv-item'); if (rows.length !== 2) w.push(rows.length + ' rows'); for (const x of document.querySelectorAll('#reviewlist .rv-x, #reviewlist .rv-text')) { const r = x.getBoundingClientRect(); if (r.height < 43.5) w.push('a row is ' + r.height + ' px tall'); } const r = $('#reviewlist').getBoundingClientRect(); if (r.left < 0 || r.right > innerWidth + 0.5) w.push('the list leaves the screen'); bad('PHONE-CHG', w); },
      'phone-chg-commit': async () => { await setup(); $('#changes-btn').click(); await wait(500); $('#ch-commit').click(); await wait(350); const w = []; const c = $('#ch-dlg .ch-card').getBoundingClientRect(); if (c.right > innerWidth + 0.5 || c.left < -0.5 || c.bottom > innerHeight + 0.5) w.push('the dialog leaves the screen'); for (const b of document.querySelectorAll('#ch-dlg .ghost-btn, #ch-dlg .primary')) { const r = b.getBoundingClientRect(); if (r.height < 43.5) w.push(b.textContent + ' is ' + r.height + ' px tall'); } bad('PHONE-CHG', w); },
      'phone-chg-pr': async () => { await setup(); $('#changes-btn').click(); await wait(500); $('#ch-open').click(); await wait(350); [...document.querySelectorAll('#ch-dlg .ch-write')][0].click(); await wait(700); const w = []; const c = $('#ch-dlg .ch-card').getBoundingClientRect(); if (c.bottom > innerHeight + 0.5) w.push('the dialog leaves the screen'); bad('PHONE-CHG', w); },
      'phone-watch': async () => { await setup(); $('#changes-btn').click(); await wait(500); $('#ch-open').click(); await wait(350); typeIn($('#ch-dlg input[type="text"]'), 'Fix the login code being asked twice'); $('#ch-dlg .primary').click(); await wait(700); $('#ch-pr .switch').click(); await wait(400); const w = []; const sw = $('#ch-pr .switch').getBoundingClientRect(); if (sw.height < 43.5 || sw.width < 43.5) w.push('the switch is ' + sw.width + 'x' + sw.height); bad('PHONE-WATCH', w); },
      'phone-watch-strip': async () => { await setup(); rv.watch[KEY] = { on: true, number: 12, url: '', branch: 'x', wakes: 0, lastError: '', ended: null }; pushState(KEY); await wait(250); const w = []; if (!shown('#prw')) w.push('no strip'); const r = $('#prw-act').getBoundingClientRect(); if (r.height < 43.5) w.push('Stop is ' + r.height + ' px tall'); const s = $('#prw').getBoundingClientRect(); if (s.right > innerWidth + 0.5) w.push('the strip leaves the screen'); bad('PHONE-WATCH', w); },
      'phone-chg-norepo': async () => { await setup('ok'); $('#changes-btn').click(); await wait(500); rv.mode = 'norepo'; $('#ch-refresh').click(); await wait(300); const w = []; if (!/not a git repository/.test($('#ch-body').textContent)) w.push('no explanation'); bad('PHONE-CHG', w); },
      'phone-chg-many': async () => { await setup('many'); $('#changes-btn').click(); await wait(500); const w = []; phoneGate(w); noXScroll(w, 'the body'); bad('PHONE-CHG', w); },
      'phone-chg-empty': async () => { await setup('empty'); $('#changes-btn').click(); await wait(500); const w = []; if (!/No changes/.test($('#ch-body').textContent)) w.push('no "No changes"'); bad('PHONE-CHG', w); },
    });
  }
  // ---------- our own menu and several chats at once (Dec 20, 2026): the states ----------
  // Each one does what a person would (a right-click, a key, a Ctrl+click) and checks itself: CM-...-CHECK FAILED lines fail
  // the gallery. Every menu must stay 8 px inside the window.
  if (!phone) {
    const bad = (name, list) => { if (list.length) console.error(name + '-CHECK FAILED: ' + list.join('; ')); };
    const shownEl = (s) => { const n = $(s); return !!(n && n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden'); };
    const rows = () => [...document.querySelectorAll('#chats .chat')];
    const ctx = (n, dx = 60, dy = 16) => { const r = n.getBoundingClientRect(); n.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + dx, clientY: r.top + dy, button: 2 })); };
    const press = (k) => document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    const tap = (n, o = {}) => { const r = n.getBoundingClientRect(); n.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: r.left + 40, clientY: r.top + 12, ...o })); };
    const hover = (n) => { const r = n.getBoundingClientRect(); n.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: r.left + 30, clientY: r.top + r.height / 2 })); };
    const panels = () => [...document.querySelectorAll('.cm')];
    const labelsOf = (p) => [...p.querySelectorAll('.cm-it .cm-lb')].map((x) => x.textContent);
    const itemNamed = (p, label) => [...p.querySelectorAll('.cm-it')].find((x) => x.querySelector('.cm-lb') && x.querySelector('.cm-lb').textContent === label);
    const inside = (w) => { for (const p of panels()) { const r = p.getBoundingClientRect(); if (r.left < 7.5 || r.top < 7.5 || r.right > innerWidth - 7.5 || r.bottom > innerHeight - 7.5) w.push('a menu runs off the window: ' + [r.left, r.top, r.right, r.bottom].map(Math.round).join(',')); } };
    const settle = () => wait(340); // the 160 ms grow-in, and the highlight's glide, finished
    Object.assign(STEPS, {
      'cm-chat': async () => { // right-click a chat: our menu at the pointer, its row marked, the highlight on the second item
        await wait(150); const w = []; const r = rows()[2]; if (!r) { bad('CM', ['no rows']); return; }
        ctx(r); await wait(60); press('ArrowDown'); press('ArrowDown'); await settle();
        const p = panels(); if (p.length !== 1) w.push('menus open: ' + p.length);
        else {
          const ls = labelsOf(p[0]); for (const l of ['Open', 'Side chat', 'Rename...', 'Move to folder', 'Archive', 'Select', 'Export', 'Copy chat id', 'Delete permanently...']) if (!ls.includes(l)) w.push('no ' + l);
          if (!r.classList.contains('menu-for')) w.push('the row is not marked');
          const on = p[0].querySelector('.cm-it.on .cm-lb'); if (!on || on.textContent !== 'Side chat') w.push('the highlight is on ' + (on ? on.textContent : 'nothing'));
          const d = itemNamed(p[0], 'Delete permanently...'); if (!d || !d.classList.contains('danger')) w.push('Delete is not the red one');
          if (Math.abs(p[0].getBoundingClientRect().left - (r.getBoundingClientRect().left + 60)) > 1.5) w.push('not at the pointer');
        }
        inside(w); bad('CM', w);
      },
      'cm-sub': async () => { // Move to folder: its submenu beside it, the folder the chat is in ticked
        await wait(150); const w = []; ctx(rows()[1]); await wait(60);
        const p = panels()[0]; const mv = p && itemNamed(p, 'Move to folder'); if (!mv) { bad('CM-SUB', ['no Move to folder']); return; }
        hover(mv); await wait(420);
        const ps = panels(); if (ps.length !== 2) w.push('submenus open: ' + (ps.length - 1));
        else { const pr = p.getBoundingClientRect(); const sr = ps[1].getBoundingClientRect(); if (sr.left < pr.right - 6) w.push('the submenu is not beside its menu'); if (!ps[1].querySelector('[role="menuitemradio"]')) w.push('no folders in it'); }
        inside(w); bad('CM-SUB', w);
      },
      'cm-filter': async () => { // typing in an open menu: "markd" finds the two Markdown exports inside Export
        await wait(150); const w = []; ctx(rows()[1]); await wait(60); press('m');
        const inp = $('.cm-input'); if (!inp) { bad('CM-FILTER', ['typing did not start a filter']); return; }
        inp.value = 'markd'; inp.dispatchEvent(new Event('input', { bubbles: true })); await settle();
        const p = panels()[0]; const ls = labelsOf(p); if (ls.join('|') !== 'Export as Markdown...|Export as Markdown (secrets hidden)...') w.push('found: ' + ls.join('|'));
        const path = p.querySelector('.cm-path'); if (!path || path.textContent !== 'Export') w.push('no path "Export"');
        inside(w); bad('CM-FILTER', w);
      },
      'cm-danger': async () => { // End: the highlight on the one red item, and red itself
        await wait(150); const w = []; ctx(rows()[1]); await wait(60); press('End'); await settle();
        const p = panels()[0]; const on = p && p.querySelector('.cm-it.on'); if (!on || !on.classList.contains('danger')) w.push('the highlight is not on Delete');
        if (!p || !p.querySelector('.cm-hl.danger')) w.push('the highlight did not turn red'); inside(w); bad('CM-DANGER', w);
      },
      'cm-select': async () => { // Ctrl+click three chats: every row shows its box, the bar says 3
        await wait(150); const w = []; const rs = rows(); tap(rs[0], { ctrlKey: true }); tap(rs[2], { ctrlKey: true }); tap(rs[3], { ctrlKey: true }); await settle();
        if (!$('#chats.selecting')) w.push('not picking'); const n = document.querySelectorAll('#chats .chat.picked').length; if (n !== 3) w.push('picked: ' + n);
        if (!shownEl('#selbar') || $('#sb-n').textContent !== '3') w.push('the bar does not say 3');
        bad('CM-SELECT', w);
      },
      'cm-many': async () => { // right-click a picked chat: one menu for all three, their marks fanned at the top
        await STEPS['cm-select'](); const w = []; ctx(rows()[2]); await settle();
        const p = panels()[0]; if (!p) { bad('CM-MANY', ['no menu']); return; }
        const h = p.querySelector('.cm-head'); if (!h || h.textContent !== '3 chats') w.push('heading: ' + (h ? h.textContent : 'none'));
        if (p.querySelectorAll('.cm-fan .emark').length !== 3) w.push('marks: ' + p.querySelectorAll('.cm-fan .emark').length);
        const last = [...p.querySelectorAll('.cm-it')].pop(); if (!last || !/Delete 3 chats permanently/.test(last.textContent) || !last.classList.contains('danger')) w.push('the last item is not Delete 3 chats');
        inside(w); bad('CM-MANY', w);
      },
      'cm-edge': async () => { // a chat near the bottom of the window: the menu opens upward and stays inside
        await wait(150); const w = []; const rs = rows().filter((x) => { const b = x.getBoundingClientRect(); return b.height && b.bottom < innerHeight - 10; });
        const r = rs[rs.length - 1]; if (!r) { bad('CM-EDGE', ['no row']); return; } ctx(r); await settle();
        const p = panels()[0]; if (!p) { bad('CM-EDGE', ['no menu']); return; } if (!p.classList.contains('from-below')) w.push('it did not open upward'); inside(w); bad('CM-EDGE', w);
      },
      'cm-more': async () => { // the ... button in a chat's header: the same menu, under the button, its right edge lined up
        open('claude:long'); await wait(450); const w = []; const b = $('#chat-more'); if (!b || !shownEl('#chat-more')) { bad('CM-MORE', ['no ... button']); return; }
        tap(b); await settle(); const p = panels()[0]; if (!p) { bad('CM-MORE', ['no menu']); return; }
        const br = b.getBoundingClientRect(); const pr = p.getBoundingClientRect(); if (pr.top < br.bottom - 1) w.push('not under the button'); inside(w); bad('CM-MORE', w);
      },
      'cm-text': async () => { // right-click in the message box: the spelling, cut, copy and paste menu, the same menu
        const box = $('#input'); box.focus(); box.value = 'Plese check the garden shed plans before Friday'; box.dispatchEvent(new Event('input', { bubbles: true })); box.setSelectionRange(0, 5);
        const r = box.getBoundingClientRect(); box.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 36, clientY: r.top + 20, button: 2 }));
        await window.__demoMenu([{ id: '0', label: 'Please' }, { id: '1', label: 'Pleas' }, { type: 'separator' },
          { id: '3', label: 'Cut', icon: 'cut', accel: 'Ctrl+X' }, { id: '4', label: 'Copy', icon: 'copy', accel: 'Ctrl+C' }, { id: '5', label: 'Paste', icon: 'paste', accel: 'Ctrl+V' },
          { type: 'separator' }, { id: '7', label: 'Select all', accel: 'Ctrl+A' }]);
        await settle(); const w = []; if (!panels().length) w.push('no menu'); inside(w); bad('CM-TEXT', w);
      },
      'cm-long': async () => { // hard content: a folder name that runs on, in Move to folder; no menu wider than 360 px
        await wait(150); const w = []; org.folders.push({ id: 'flong', name: 'Client work for the regional planning office, phases two and three of 2026', order: [] }); emit('org', JSON.parse(JSON.stringify(org)));
        await wait(120); ctx(rows()[1]); await wait(60); const p = panels()[0]; const mv = p && itemNamed(p, 'Move to folder'); if (mv) { hover(mv); await wait(420); } else w.push('no Move to folder');
        for (const q of panels()) { const r = q.getBoundingClientRect(); if (r.width > 361) w.push('a menu wider than 360 px: ' + Math.round(r.width)); }
        if (panels().length !== 2) w.push('the submenu did not open'); inside(w); bad('CM-LONG', w);
      },
      'cm-settings': async () => { // the settings menu: under its button, Checkpoints as a submenu
        await wait(150); const w = []; $('#settings-btn').click(); await wait(60); const p = panels()[0]; if (!p) { bad('CM-SETTINGS', ['no menu']); return; }
        const cpi = itemNamed(p, 'Checkpoints'); if (cpi) { hover(cpi); await wait(420); } else w.push('no Checkpoints');
        if (panels().length !== 2) w.push('the Checkpoints submenu did not open'); inside(w); bad('CM-SETTINGS', w);
      },
    });
  }

  if (phone) { // the phone: the same menu as a sheet, and picking chats by Select, then taps
    const sheetItem = (re) => [...document.querySelectorAll('.tm-layer:not(.leaving) .tm-item')].find((b) => re.test(b.textContent.trim()));
    Object.assign(STEPS, {
      'phone-menu-sheet': async () => { window.multi.chatMenu('claude:long'); await wait(450); const w = [];
        const del = sheetItem(/^Delete permanently/); if (!del || !del.classList.contains('danger')) w.push('Delete is not red');
        if (!document.querySelector('.tm-layer:not(.leaving) .tm-item .tm-ic svg')) w.push('no icons'); if (!document.querySelector('.tm-layer:not(.leaving) .tm-note')) w.push('no help line under Archive');
        if (w.length) console.error('PHONE-MENU-SHEET-CHECK FAILED: ' + w.join('; ')); },
      'phone-select': async () => { window.multi.chatMenu('claude:long'); await wait(450); const w = [];
        const it = sheetItem(/^Select/); if (!it) { console.error('PHONE-SELECT-CHECK FAILED: no Select in the menu'); return; }
        it.click(); await wait(450);
        const rs = [...document.querySelectorAll('#chats .chat')].filter((r) => r.dataset.key !== 'claude:long'); if (rs[0]) rs[0].click(); if (rs[1]) rs[1].click(); await wait(350);
        const n = document.querySelectorAll('#chats .chat.picked').length; if (n !== 3) w.push('picked: ' + n);
        const bar = document.querySelector('#selbar'); if (!bar || bar.hidden) w.push('no bar'); else if (document.querySelector('#sb-n').textContent !== '3') w.push('the bar does not say 3');
        if (w.length) console.error('PHONE-SELECT-CHECK FAILED: ' + w.join('; ')); },
    });
  }

  // ---------- the clean layout, the HEADER, the details card and the conversation (Dec 21, 2026): states here (builder: clean-main) ----------
  // main-head (every header button, a long title and project), main-details (the details card with a worktree, changes and three helpers),
  // main-details-plain (no worktree, no helpers), main-chat (a long conversation), main-welcome (the new-chat screen), main-narrow (720 px),
  // phone-main and phone-main-details. Each checks itself and logs "MAIN-CHECK FAILED: ...".
  {
    const bad = (name, list) => { if (list.length) console.error(name + '-CHECK FAILED: ' + list.join('; ')); };
    const shown = (sel) => { const n = $(sel); return !!(n && !n.hidden && n.getClientRects().length); };
    const rect = (sel) => { const n = $(sel); return n ? n.getBoundingClientRect() : null; };
    const sx = (k) => sessions.find((x) => x.key === k);
    const TITLE = 'Unslop the Tasmeer Multi window, then move every control of the old header into one details card without losing a single button';
    const KEY = 'claude:long'; const TEAM = 'claude:team';
    const REPO = decodeURIComponent(location.pathname.replace(/^\//, '')).replace(/\/src\/app\.html$/, '').replace(/\//g, '\\');
    // ----- the data (read when the page starts) -----
    if (state === 'main-head') Object.assign(sx(KEY), { cwd: HOME + '\\code\\a-very-long-project-folder-name-for-the-crumb-test', title: TITLE });
    if (state === 'main-details') { // the team chat: its own worktree, three helpers at work (a GPT, a Gemini, a Claude one)
      const slug = 'fix-the-three-failing-tests-3f2a91';
      Object.assign(sx(TEAM), { running: true, updated: now - 5e3, cwd: WTD + slug, wt: wtOf(slug) });
      const task = (n) => 'Fix the failing ' + n + ' test (test/' + n + '.test.js) and say what caused it';
      lives[TEAM] = { user: 'Give each failing test to its own helper at the same time, then check their fixes and run the whole suite again.', text: '', thinking: '', phase: 'tool', account: 'main@example.com', engine: 'claude', error: null, suggest: null,
        startedAt: now - 2.3 * MIN, steps: 3, subSteps: 0, sub: null,
        helpers: [{ who: 'GPT 1/3', task: task('upload'), step: 'Shell', detail: 'npm test -- test/upload.test.js --repeat 20', steps: 4, done: false, error: false }, { who: 'Gemini 2/3', task: task('avatar'), step: 'Edit', detail: 'src/avatar.js', steps: 3, done: false, error: false }, { who: 'Helper 3/3', task: task('promo banner'), step: 'Read', detail: 'src/banner.js', steps: 2, done: false, error: false }],
        step: { name: 'mcp__tasmeer_multi__run_agent', detail: '3 tasks', id: 'tm-3', at: now - 2.2 * MIN }, running: [{ name: 'mcp__tasmeer_multi__run_agent', detail: '3 tasks', id: 'tm-3', at: now - 2.2 * MIN }] };
    }
    if (/^main-(chat|narrow)$/.test(state)) { // a long conversation, with a question waiting and a message queued behind it
      const a = REPO + '\\docs\\usage.png'; const b = REPO + '\\docs\\agents.png';
      chats[KEY].push(
        { role: 'user', text: 'Look at the attached pictures and tell me which account the team should use.\n\nAttached files (open from these paths):\n- ' + a + '\n- ' + HOME + '\\Downloads\\Vendor agreement - Acme Hosting - signed renewal (August).pdf', ts: iso(3 * MIN), via: 'Tasmeer Multi' },
        { role: 'tool', name: 'Read', detail: a, ts: iso(2.9 * MIN) }, { role: 'tool', name: 'Bash', detail: 'node tools/contrast.cjs', ts: iso(2.8 * MIN) },
        { role: 'assistant', text: 'The second Codex account shows the same numbers as the first one, so it is probably the same login. Use `main@example.com` for the team and keep the other for overflow.', ts: iso(2.6 * MIN), model: 'claude-opus-5-5' },
        { role: 'relay', kind: 'send', to: 'claude:g1', text: 'When you finish the onboarding review, list the PRs that have no reviewer yet, with the PR number and the author.', reportBack: true, ts: iso(2.4 * MIN), id: 'rl-main' },
        { role: 'user', text: '/release-desk run this end to end', ts: iso(2.2 * MIN), via: 'Tasmeer Multi' },
        { role: 'ask', questions: [{ question: 'When the page is ready, should I post it in the team channel, or hold it so you can check it first?', header: 'Posting', options: ['Hold it for me', 'Post it in the channel'] }], ts: iso(2.1 * MIN) },
        { role: 'answered', pairs: [['When the page is ready, should I post it in the team channel, or hold it so you can check it first?', 'Hold it for me']], ts: iso(2 * MIN) },
        { role: 'plan', text: ASKS.plan.input.plan, ts: iso(1.8 * MIN) },
        { role: 'files', files: [a, b], caption: 'The two pictures, side by side', ts: iso(1.4 * MIN) },
        { role: 'assistant', text: 'Saved and shown above. I will ask once more before anything is posted.', ts: iso(1.2 * MIN), model: 'claude-opus-5-5' },
        { role: 'user', text: 'Great. Now run the whole thing again for the other 14 PRs and tell me which ones still wait on a reviewer.', ts: iso(50e3), via: 'Tasmeer Multi' },
      );
      lives[KEY] = { user: null, text: '', tools: [], account: 'main@example.com', error: null, suggest: null, startedAt: now - 40e3, steps: 4, step: null, ask: ASKS.ask };
      sx(KEY).asking = true;
      queues[KEY] = [{ id: 'q-main', text: 'also add the release date to the page', by: 'you', from: null, at: now - 20e3 }];
    }
    // ----- the steps -----
    const clickRow = async (key) => { $('#chats .chat[data-key="' + key + '"]')?.click(); await wait(450); };
    const diffFit = (w, what) => { const l = $('#log'); if (l && l.scrollWidth > l.clientWidth + 1) w.push(what + ': the conversation scrolls sideways (' + l.scrollWidth + ' > ' + l.clientWidth + ')'); };
    const inside = (w, sel, box, what) => { const r = rect(sel); if (!r) { w.push(what + ': no ' + sel); return; } if (r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1) w.push(what + ': ' + sel + ' leaves its box (' + [r.left, r.top, r.right, r.bottom].map(Math.round) + ' vs ' + [box.left, box.top, box.right, box.bottom].map(Math.round) + ')'); };
    // the open card sits beside the column, never over it, when #main is 920 px or wider; the column narrows only as much as it must
    const dockCheck = (w) => {
      const m = rect('#main'); const c = rect('#details'); if (!c || m.width < 920) return;
      if (!shown('#log')) { const s = rect('#seats'); if (s && s.right > c.left - 8 + 0.5) w.push('the card covers the new-chat screen: the seats end at ' + Math.round(s.right) + ', the card starts at ' + Math.round(c.left)); return; }
      const l = $('#log'); const cs = getComputedStyle(l); const lr = l.getBoundingClientRect();
      const left = lr.left + parseFloat(cs.paddingLeft); const right = lr.left + l.clientWidth - parseFloat(cs.paddingRight); const col = right - left;
      if (right > c.left - 8 + 0.5) w.push('the card covers the conversation: the column ends at ' + Math.round(right) + ', the card starts at ' + Math.round(c.left));
      if (col < 560) w.push('the column shrank to ' + Math.round(col) + ' px beside the card');
      const box = $('#composer'); if (box && box.getClientRects().length) { // the message box moves with the column
        const b = box.getBoundingClientRect(); if (b.right > c.left - 8 + 0.5 && b.top < c.bottom) w.push('the card covers the message box');
        if (Math.abs(b.left - left) > 2 || Math.abs(b.right - right) > 2) w.push('the message box (' + Math.round(b.left) + '-' + Math.round(b.right) + ') is not under the column (' + Math.round(left) + '-' + Math.round(right) + ')');
      }
    };
    const headCheck = (w, phoneMode) => {
      const h = rect('#top'); if (!h) { w.push('no header'); return; }
      const cs = getComputedStyle($('#top'));
      if (Math.abs(h.height - (phoneMode ? 52 : 48)) > 0.6) w.push('the header is ' + h.height + ' px tall');
      if (parseFloat(cs.borderBottomWidth) !== 0 || !/^rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor)) w.push('the header has a fill or a border: ' + cs.backgroundColor + ' ' + cs.borderBottomWidth);
      const kids = [...$('#top').children].filter((n) => n.getClientRects().length);
      for (const n of kids) { const r = n.getBoundingClientRect(); if (r.right > h.right + 0.5) w.push((n.id || n.className) + ' runs out of the header on the right'); }
      const crumbs = rect('.crumbs'); const btns = kids.filter((n) => n.matches('button, #ctx')); const first = btns.find((n) => n.getBoundingClientRect().left > crumbs.left + 10);
      if (first && crumbs.right > first.getBoundingClientRect().left + 1) w.push('the crumbs run under ' + first.id);
      const min = phoneMode ? 44 : 28;
      for (const id of ['#details-btn', '#chat-more', '#changes-btn', '#term-btn', '#side-chat', '#back', '#side-toggle']) { if (!shown(id)) continue; const r = rect(id); if (r.height < min - 0.6 || r.width < min - 0.6) w.push(id + ' is ' + Math.round(r.width) + ' x ' + Math.round(r.height)); }
    };
    Object.assign(STEPS, {
      'main-head': async () => {
        $('#side-close').click(); await wait(500); window.__ctx(KEY, 190000, 200000); await wait(150);
        emit('changes-count', { key: KEY, repo: true, files: 7, add: 12, del: 3, branch: 'tm/fix-the-login-bug-3f2a91', detached: false, hasCommits: true, upstream: '', ahead: 2, behind: 0, onDefault: false }); await wait(250);
        const w = []; headCheck(w, false);
        for (const id of ['#side-toggle', '#ctx', '#ctx-compact', '#changes-btn', '#term-btn', '#side-chat', '#details-btn', '#chat-more']) if (!shown(id)) w.push(id + ' is not shown');
        const mono = $('#crumb-mono .mono'); if (!mono || mono.getBoundingClientRect().width !== 16 || !/^[A-Z0-9?]{1,2}$/.test(mono.textContent)) w.push('no 16 px project badge in the crumbs: ' + (mono && mono.textContent));
        const t = $('#title'); if (t.scrollWidth <= t.clientWidth) w.push('the long title does not truncate'); const p = $('#crumb-proj'); if (p.scrollWidth <= p.clientWidth) w.push('the long project does not truncate');
        if (getComputedStyle(t).fontSize !== '14px' || getComputedStyle(p).fontSize !== '13px') w.push('crumb sizes: ' + getComputedStyle(p).fontSize + ' / ' + getComputedStyle(t).fontSize);
        if (!/\+12/.test($('#changes-diff').textContent) || !/-3/.test($('#changes-diff').textContent)) w.push('the Changes button says "' + $('#changes-btn').textContent + '", not +12 -3');
        if (shown('#details')) w.push('the details card is open by itself'); if (shown('#folder')) w.push('the folder is still in the header');
        bad('MAIN', w); },
      'main-details': async () => {
        await clickRow(TEAM); emit('changes-count', { key: TEAM, repo: true, files: 7, add: 12, del: 3, branch: 'tm/fix-the-three-failing-tests-3f2a91', detached: false, hasCommits: true, upstream: '', ahead: 2, behind: 0, onDefault: false }); await wait(300);
        const w = []; if (shown('#details')) w.push('the card is open before the button was pressed'); $('#details-btn').click(); await wait(400);
        if (!shown('#details')) { w.push('no details card'); bad('MAIN', w); return; }
        const c = rect('#details'); const m = rect('#main'); const hd = rect('#top');
        if ($('#details-btn').getAttribute('aria-expanded') !== 'true') w.push('aria-expanded is not true');
        if (Math.abs(c.width - 280) > 0.6) w.push('the card is ' + c.width + ' px wide'); if (getComputedStyle($('#details')).borderRadius !== '16px') w.push('card radius ' + getComputedStyle($('#details')).borderRadius);
        if (c.top < hd.bottom - 0.5 || Math.abs(m.right - c.right - 16) > 1) w.push('the card is not 16 px from the right under the header: ' + Math.round(c.top) + ' / ' + Math.round(m.right - c.right));
        const rows = [...document.querySelectorAll('#details .dc-row')].filter((r) => r.getClientRects().length && !r.classList.contains('dc-quiet'));
        for (const r of rows) { const h = r.getBoundingClientRect().height; if (Math.abs(h - 32) > 0.6) w.push('a row is ' + h + ' px: ' + r.textContent.trim().slice(0, 30)); }
        for (const id of ['#folder', '#reveal', '#dc-model', '#dc-tree', '#dc-changes', '#dc-term', '#dc-side', '#dc-helpers']) if (!shown(id)) w.push(id + ' is not shown');
        if (!/Opus 5\.5|Sonnet|Haiku|claude/i.test($('#ran').textContent)) w.push('the model line says "' + $('#ran').textContent + '"');
        if (!/^tm\//.test($('#dc-branch').textContent)) w.push('the branch says "' + $('#dc-branch').textContent + '"');
        if (!/\+12/.test($('#dc-changes-n').textContent) || !/-3/.test($('#dc-changes-n').textContent)) w.push('Changes says "' + $('#dc-changes-n').textContent + '"');
        const hs = [...document.querySelectorAll('#dc-helpers-list .dc-helper')]; if (hs.length !== 3) w.push(hs.length + ' helpers, wanted 3');
        else { const eng = hs.map((h) => h.querySelector('.emark').className.replace('emark ', '')).join(','); if (eng !== 'codex,antigravity,claude') w.push('helper engine marks: ' + eng); if (!hs.every((h) => /^\d+m \d\ds$|^\d+s$/.test(h.querySelector('.dc-clock').textContent))) w.push('helper clocks: ' + hs.map((h) => h.querySelector('.dc-clock').textContent)); }
        inside(w, '#details', m, 'the card'); dockCheck(w);
        // the rows do what the header buttons do
        $('#dc-changes').click(); await wait(400); if (!shown('#changes')) w.push('the Changes row did not open the Changes panel'); if (shown('#changes')) { $('#ch-close').click(); await wait(300); }
        $('#dc-term').click(); await wait(500); if (!shown('#term')) w.push('the Terminal row did not open the terminal'); if (shown('#term')) { $('#tm-close').click(); await wait(300); }
        $('#dc-side').click(); await wait(200); if (!(window.__calls || []).some((x) => x.fn === 'sideMenu' || x.fn === 'sideOpen')) w.push('the Side chat row did not ask for a side chat');
        // Esc closes, the button opens again, and it is remembered
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(150); if (shown('#details')) w.push('Esc did not close the card'); if (localStorage.getItem('tm.details') !== '0') w.push('the closed state is not remembered');
        $('#details-btn').click(); await wait(300); if (!shown('#details')) w.push('the button did not open the card again'); if (localStorage.getItem('tm.details') !== '1') w.push('the open state is not remembered');
        bad('MAIN', w); },
      'main-details-plain': async () => {
        emit('changes-count', { key: KEY, repo: true, files: 3, add: 40, del: 9, branch: 'main', detached: false, hasCommits: true, upstream: 'origin/main', ahead: 0, behind: 0, onDefault: true }); await wait(250);
        $('#details-btn').click(); await wait(400); const w = [];
        if (!shown('#details')) { w.push('no card'); bad('MAIN', w); return; }
        for (const id of ['#folder', '#reveal', '#dc-model', '#dc-changes', '#dc-term']) if (!shown(id)) w.push(id + ' is not shown');
        for (const id of ['#dc-tree', '#dc-helpers']) if (shown(id)) w.push(id + ' is shown in a chat with no worktree and no helpers');
        const first = [...document.querySelectorAll('#details .dc-group')].find((g) => !g.hidden); if (first && getComputedStyle(first).borderTopWidth !== '0px') w.push('the first group has a top rule');
        if (!/\+40/.test($('#dc-changes-n').textContent)) w.push('Changes says "' + $('#dc-changes-n').textContent + '"');
        dockCheck(w); bad('MAIN', w); },
      'main-chat': async () => {
        await wait(400); const w = []; diffFit(w, 'chat');
        const log = $('#log'); const cs = getComputedStyle(log); const col = log.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        if (Math.abs(col - 736) > 2 && log.clientWidth > 800) w.push('the column is ' + Math.round(col) + ' px, wanted 736');
        const u = $('#log .msg.user'); const us = getComputedStyle(u); if (us.borderRadius !== '16px' || us.paddingTop !== '12px' || us.paddingLeft !== '14px') w.push('bubble: ' + us.borderRadius + ' ' + us.paddingTop + ' ' + us.paddingLeft);
        for (const b of document.querySelectorAll('#log .user-wrap')) { const r = b.getBoundingClientRect(); if (r.width > col * 0.8 + 2 && log.clientWidth > 800) w.push('a bubble is wider than 80%'); }
        for (const need of ['.steps', '.ask-card', '.relay-out', '.queued .q-now', '.sent-img', '.stamp .reply-copy', '.asked', '.fcard', '.who']) if (!$('#log ' + need)) w.push('no ' + need + ' in the chat');
        if (![...document.querySelectorAll('#log details.steps summary')].some((s) => /plan/i.test(s.textContent))) w.push('no plan fold');
        const st = getComputedStyle($('#log details.steps')); if (st.fontSize !== '13px') w.push('fold text is ' + st.fontSize);
        const body = $('#log .body'); if (body && getComputedStyle(body).fontSize !== '14.5px') w.push('body text ' + getComputedStyle(body).fontSize);
        $('#log').scrollTop = 0; await wait(150); bad('MAIN', w); },
      'main-welcome': async () => {
        $('#new').click(); await wait(500); const w = [];
        if (!shown('#welcome') || shown('#log')) w.push('the new-chat screen is not showing'); const cards = document.querySelectorAll('#seats .seat-card'); if (cards.length < 3) w.push(cards.length + ' seat cards');
        $('#details-btn').click(); await wait(350); if (!shown('#folder') || $('#folder').disabled) w.push('the folder row is not usable on a new chat'); if (shown('#reveal') || shown('#dc-model')) w.push('a new chat shows a history file or a model');
        if (shown('#chat-more')) w.push('the chat menu shows on a new chat'); if ($('#title').textContent !== 'New chat') w.push('title "' + $('#title').textContent + '"');
        headCheck(w, false); inside(w, '#seats', rect('#main'), 'the seats'); dockCheck(w); bad('MAIN', w); },
      'main-narrow': async () => {
        await wait(300); $('#details-btn').click(); await wait(400); const w = []; headCheck(w, false); diffFit(w, 'narrow');
        if (!shown('#details')) w.push('no card'); else inside(w, '#details', rect('#main'), 'the card');
        const m = rect('#main'); for (const b of document.querySelectorAll('#log .user-wrap')) { const r = b.getBoundingClientRect(); if (r.right > m.right + 1) w.push('a bubble leaves the window'); }
        bad('MAIN', w); },
    });
    // the phone: the same screens as sheets, targets of 44 px
    STEPS['phone-main'] = async () => {
      await clickRow(KEY); await wait(300); const w = []; headCheck(w, true); diffFit(w, 'phone');
      for (const id of ['#changes-btn', '#term-btn', '#side-chat']) if (!$(id)) w.push(id + ' is gone from the page');
      if (!$('#crumb-mono .mono')) w.push('no project badge');
      for (const id of ['#back', '#details-btn', '#chat-more']) if (!shown(id)) w.push(id + ' is not shown');
      for (const b of document.querySelectorAll('#log .stamp .reply-copy, #log .reply-meta .reply-copy')) { const r = b.getBoundingClientRect(); if (getComputedStyle(b.parentNode).opacity === '0') w.push('Copy is hidden on the phone'); if (r.height < 43.5 || r.width < 43.5) { w.push('a Copy button is ' + Math.round(r.width) + ' x ' + Math.round(r.height)); break; } }
      const vw = document.documentElement.clientWidth; for (const b of document.querySelectorAll('#log .user-wrap')) if (b.getBoundingClientRect().right > vw + 1) w.push('a bubble leaves the screen');
      bad('PHONE-MAIN', w); };
    STEPS['phone-main-details'] = async () => {
      await clickRow(TEAM); emit('changes-count', { key: TEAM, repo: true, files: 7, add: 12, del: 3, branch: 'main', detached: false, hasCommits: true, upstream: '', ahead: 0, behind: 0, onDefault: true }); await wait(300);
      const w = []; $('#details-btn').click(); await wait(450); if (!shown('#details')) { w.push('no sheet'); bad('PHONE-MAIN', w); return; }
      const c = rect('#details'); const vw = document.documentElement.clientWidth; const vh = window.innerHeight;
      if (Math.abs(c.width - vw) > 1 || Math.abs(c.bottom - vh) > 1) w.push('the sheet is not full width at the bottom: ' + [c.left, c.width, c.bottom].map(Math.round));
      if (!shown('#details-scrim')) w.push('no scrim');
      for (const r of document.querySelectorAll('#details button.dc-row')) if (r.getClientRects().length && r.getBoundingClientRect().height < 43.5) w.push('a row is ' + Math.round(r.getBoundingClientRect().height) + ' px: ' + r.textContent.trim().slice(0, 24));
      for (const id of ['#folder', '#dc-model', '#dc-tree', '#dc-changes', '#dc-term', '#dc-side', '#dc-helpers']) if (!shown(id)) w.push(id + ' is not shown');
      if (shown('#reveal')) w.push('the history file row shows on the phone (it cannot open a folder here)');
      if (c.top < 0) w.push('the sheet is taller than the screen');
      for (const n of document.querySelectorAll('#details .dc-text')) if (n.getBoundingClientRect().right > c.right + 1) w.push('a row runs out of the sheet');
      // a tap outside closes it; the Changes row closes it and opens the panel
      $('#details-scrim').click(); await wait(250); if (shown('#details')) w.push('the scrim did not close the sheet');
      $('#details-btn').click(); await wait(300); $('#dc-changes').click(); await wait(500); if (shown('#details')) w.push('the sheet stayed over the Changes screen'); if (!shown('#changes')) w.push('the Changes row did not open the Changes screen');
      if (shown('#changes')) { $('#ch-close').click(); await wait(350); } $('#details-btn').click(); await wait(450);
      bad('PHONE-MAIN', w); };
  }

  // ---------- the terminal (Dec 19, 2026): stand-ins for the hub's calls, and the states ----------
  // Made-up shells in this page only: no process starts. Commands the demo knows: npm test, npm run build (fails), npm run dev (keeps running),
  // download (a \r progress line), many (6,000 lines), long (one line with no spaces), colors, anything else is "not found". Every state checks
  // itself and logs "<NAME>-CHECK FAILED: ...".
  {
    const bad = (name, list) => { if (list.length) console.error(name + '-CHECK FAILED: ' + list.join('; ')); };
    const shown = (sel) => { const n = $(sel); return !!(n && !n.hidden && n.getClientRects().length); };
    const KEY = 'claude:long'; const E = String.fromCharCode(27);
    const tm = { mode: 'ok', by: {}, calls: [], seq: 0, timers: {} }; window.__tm = tm;
    const core = () => window.TMTermCore;
    const chatOf = (k) => (tm.by[k] ||= { terms: [], seq: 0, history: [] });
    const metaOf = (t) => ({ id: t.id, title: t.title, cwd: t.cwd, running: t.running, exit: t.exit, last: t.last, shell: 'powershell' });
    const statusOf = (k) => ({ key: k, count: chatOf(k).terms.length, running: chatOf(k).terms.filter((t) => t.running).length });
    const OFF = 'Terminals are off on this server. They run with your rights on the computer the server is on, so you turn them on yourself: run "tasmeer-multi-server terminal on" there, then open the terminal again.';
    const cwdOf = (k) => (sessions.find((s) => s.key === k) || {}).cwd || '/home/demo/shed-planner';
    const delta = (k, t) => ({ key: k, id: t.id, ...t.buf.flush(), running: t.running, cwd: t.cwd, exit: t.exit, last: t.last });
    const out = (k, t, s) => { t.buf.write(s); emit('term', delta(k, t)); };
    const finish = (k, t, code, stopped) => {
      clearInterval(tm.timers[t.id]); t.running = false; t.exit = { code, stopped: !!stopped };
      out(k, t, stopped ? E + '[33m[stopped after 12 s]' + E + '[0m\n' : code === 0 ? E + '[2m[exit 0, 4.2 s]' + E + '[0m\n' : E + '[31m[exit ' + code + ', 2.9 s]' + E + '[0m\n'); emit('term-status', statusOf(k));
    };
    const script = (k, t, cmd) => {
      const w = (s) => out(k, t, s); const later = (ms, fn) => { tm.timers[t.id + ms] = setTimeout(fn, ms); };
      if (/^npm test/.test(cmd)) { w('> shed-planner@1.2.0 test\n> node --test\n\n'); later(120, () => { w(E + '[32m✔' + E + '[0m builds the plan from the sketch (12 ms)\n' + E + '[32m✔' + E + '[0m keeps the roof pitch (3 ms)\n' + E + '[31m✖' + E + '[0m adds up the cost of the posts\n'); w('  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:\n    actual: 412\n    expected: 480\n      at test/cost.test.cjs:31:10\n\nTests: 11 passed, 1 failed\n'); finish(k, t, 1); }); return; }
      if (/^npm run build/.test(cmd)) { w('> vite build\n'); later(120, () => { w(E + '[36mvite v5.2.0' + E + '[0m ' + E + '[32mbuilding for production...' + E + '[0m\n' + E + '[31merror' + E + '[0m during build:\n' + E + '[1mCould not resolve "./roof" from "src/plan.ts"' + E + '[0m\n    at src/plan.ts:14:21\n    at async build (node_modules/vite/dist/build.js:210:5)\n'); finish(k, t, 1); }); return; }
      if (/^npm run dev/.test(cmd)) { w(E + '[2m> vite' + E + '[0m\n\n  ' + E + '[32m' + E + '[1mVITE' + E + '[22m ready in 412 ms' + E + '[0m\n\n  Local:   ' + E + '[36mhttp://localhost:' + E + '[1m5173' + E + '[22m/' + E + '[0m\n'); return; }
      if (/^download/.test(cmd)) { let n = 0; tm.timers[t.id] = setInterval(() => { n += 20; w('Downloading plan.zip  ' + n + '%\r'); if (n >= 100) { w('Downloading plan.zip  100%\ndone\n'); finish(k, t, 0); } }, 60); return; }
      if (/^many/.test(cmd)) { let s = ''; for (let i = 1; i <= 6000; i += 1) s += 'line ' + i + ' of the long build log\n'; w(s); finish(k, t, 0); return; }
      if (/^long/.test(cmd)) { w('https://example.com/a/very/long/address/that/has/no/spaces/at/all/and/keeps/going/and/going/for/a/long/time/so/the/line/must/wrap/' + 'x'.repeat(120) + '\n'); finish(k, t, 0); return; }
      if (/^colors/.test(cmd)) { let s = ''; for (let i = 0; i < 8; i += 1) s += E + '[' + (30 + i) + 'm' + 'color ' + i + E + '[0m '; for (let i = 0; i < 8; i += 1) s += E + '[' + (90 + i) + 'm' + 'bright ' + i + E + '[0m '; w(s + '\n' + E + '[1mbold' + E + '[0m ' + E + '[4munderline' + E + '[0m ' + E + '[44m on blue ' + E + '[0m ' + E + '[38;5;208morange' + E + '[0m ' + E + '[38;2;120;200;80mgreen' + E + '[0m\n'); finish(k, t, 0); return; }
      w('\'' + cmd.split(' ')[0] + '\' is not recognized as the name of a cmdlet, function, script file, or operable program.\n'); finish(k, t, 1);
    };
    const mk = (k) => { const c = chatOf(k); c.seq += 1; const t = { id: 't' + c.seq, title: 'Terminal ' + c.seq, cwd: cwdOf(k), running: false, exit: null, last: '', buf: core().createBuffer() }; c.terms.push(t); return t; };
    const find = (k, id) => chatOf(k).terms.find((t) => t.id === id);
    const wd = (ms) => new Promise((r) => setTimeout(r, ms));
    Object.assign(window.multi, {
      onTerm: on('term'), onTermStatus: on('term-status'), onTermShow: on('term-show'),
      termOpen: async (k, o) => { tm.calls.push(['open', k, o]); await wd(40); if (tm.mode === 'off') return { error: OFF, off: true }; const c = chatOf(k); if (!c.terms.length && !(o && o.create === false)) { mk(k); emit('term-status', statusOf(k)); } return { ok: true, shell: 'powershell', shells: [{ id: 'powershell', name: 'PowerShell' }, { id: 'cmd', name: 'Command Prompt' }], max: 4, terms: c.terms.map(metaOf), history: c.history.slice(), kept: 'Terminals are kept only while the app runs.' }; },
      termNew: async (k) => { tm.calls.push(['new', k]); if (chatOf(k).terms.length >= 4) return { error: 'A chat can have 4 terminals at most. Close one first.' }; const t = mk(k); emit('term-status', statusOf(k)); return { ok: true, term: metaOf(t) }; },
      termBuffer: async (k, id) => { await wd(30); const t = find(k, id); if (!t) return { error: 'That terminal is closed.' }; return { ok: true, ...t.buf.full(), running: t.running, cwd: t.cwd, exit: t.exit }; },
      termRun: async (k, id, cmd) => { tm.calls.push(['run', cmd]); const t = find(k, id); if (!t) return { error: 'That terminal is closed.' }; if (t.running) return { error: 'A command is still running here. Stop it with Ctrl+C, or open another terminal.' }; const c = chatOf(k); c.history = core().pushHistory(c.history, cmd); t.last = cmd; t.exit = null; t.running = true; out(k, t, E + '[1;36m$' + E + '[0m ' + E + '[1m' + cmd + E + '[0m\n'); emit('term-status', statusOf(k)); script(k, t, cmd); return { ok: true, history: c.history.slice() }; },
      termInput: async (k, id, text) => { tm.calls.push(['input', text]); const t = find(k, id); if (!t || !t.running) return { error: 'No command is waiting for input.' }; out(k, t, E + '[2m' + text + E + '[0m\n'); return { ok: true }; },
      termEof: async () => ({ ok: true }),
      termStop: async (k, id) => { tm.calls.push(['stop']); const t = find(k, id); if (!t || !t.running) return { ok: true, stopped: false }; finish(k, t, null, true); return { ok: true, stopped: true }; },
      termClose: async (k, id, o) => { tm.calls.push(['close', id, o]); const c = chatOf(k); const t = find(k, id); if (!t) return { ok: true }; if (t.running && !(o && o.force)) return { needsConfirm: true, message: '"' + t.last.slice(0, 80) + '" is still running. Closing this terminal stops it.' }; clearInterval(tm.timers[t.id]); c.terms = c.terms.filter((x) => x !== t); emit('term-status', statusOf(k)); return { ok: true }; },
      termClear: async (k, id) => { const t = find(k, id); if (t) t.buf.clear(); return { ok: true }; },
      termShell: async (n) => ({ ok: true, shell: n }),
    });
    const baseOpen3 = window.multi.open;
    window.multi.open = (k) => { const r = baseOpen3(k); setTimeout(() => emit('term-status', statusOf(k)), 30); return r; };
    const open = async (key = KEY) => { $('#chats .chat[data-key="' + key + '"]')?.click(); await wait(450); };
    const setup = async (mode = 'ok') => { Object.keys(tm.by).forEach((k) => delete tm.by[k]); tm.mode = mode; tm.calls.length = 0; await open(); await wait(150); };
    const panel = async () => { if (!shown('#term')) { $('#term-btn').click(); await wait(450); } };
    const typeCmd = (text) => { const i = $('#tm-in'); i.value = text; i.dispatchEvent(new Event('input', { bubbles: true })); };
    const key = (k, o = {}) => $('#tm-in').dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o }));
    const runCmd = async (text, ms = 500) => { typeCmd(text); key('Enter'); await wait(ms); };
    const lines = () => [...document.querySelectorAll('#tm-lines .tm-ln')].map((n) => n.textContent);
    const noXScroll = (w, what) => { const o = $('#tm-out'); if (o && o.scrollWidth > o.clientWidth + 1) w.push(what + ' scrolls sideways: ' + o.scrollWidth + ' > ' + o.clientWidth); const p = $('#term'); if (p) { const r = p.getBoundingClientRect(); if (r.right > innerWidth + 0.5 || r.left < -0.5) w.push('the panel leaves the window'); } };
    const phoneGate = (w) => { for (const b of ['#tm-close', '#tm-go', '#tm-stop', '#tm-clear', '#tm-selmode', '#tm-copy', '#tm-send', '#term-btn', '.tm-tab-b', '.tm-tab-x', '.tm-add']) for (const n of document.querySelectorAll(b)) { if (!n.getClientRects().length) continue; const r = n.getBoundingClientRect(); if (r.height < 43.5 || (b !== '.tm-tab-b' && r.width < 43.5)) w.push(b + ' is ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' (the phone wants 44)'); } };
    const fits = (w) => { for (const n of document.querySelectorAll('#term button, #term select')) { if (!n.getClientRects().length) continue; if (n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).overflow !== 'visible') w.push((n.id || n.className) + ' cuts its words: ' + n.scrollWidth + ' > ' + n.clientWidth); const r = n.getBoundingClientRect(); const p = $('#term').getBoundingClientRect(); if (r.right > p.right + 1 && !n.closest('#tm-tabs')) w.push((n.id || n.className) + ' leaves the panel'); } };
    const cls = (c) => !!document.querySelector('#tm-lines .' + c);
    const selfTest = async (w) => {
      await panel(); await runCmd('npm run build', 500);
      if (!lines().some((l) => /Could not resolve/.test(l))) w.push('no build error line'); if (!cls('tf1')) w.push('the error is not red'); if (!lines().some((l) => /^\[exit 1/.test(l))) w.push('no exit line');
      await runCmd('npm test', 700); await runCmd('download', 100);
      key('ArrowUp'); if ($('#tm-in').value !== 'npm test' && $('#tm-in').value !== 'download') w.push('Up gave "' + $('#tm-in').value + '"');
      typeCmd(''); await wait(30);
    };
    Object.assign(STEPS, {
      'term-open': async () => { await setup(); await panel(); const w = []; if (!shown('#term')) w.push('no panel'); if (document.querySelectorAll('.tm-tab').length !== 1) w.push('tabs: ' + document.querySelectorAll('.tm-tab').length); if (!/vim/.test($('#tm-note').textContent) || !/only while the app runs/.test($('#tm-note').textContent)) w.push('the note does not say what does not work'); if (!/Nothing here yet/.test($('#tm-empty').textContent)) w.push('no empty line: "' + $('#tm-empty').textContent + '"'); if ($('#tm-in').disabled) w.push('the input is off'); if (!/folder|shed|tasmeer/i.test($('#tm-sub').textContent) && !$('#tm-sub').textContent) w.push('no folder in the header'); noXScroll(w, 'the output'); fits(w); bad('TERM', w); },
      'term-run': async () => { await setup(); await panel(); await runCmd('npm test', 900); const w = []; const l = lines(); if (l[0] !== '$ npm test') w.push('first line: ' + l[0]); if (!l.some((x) => /Tests: 11 passed, 1 failed/.test(x))) w.push('no result line'); if (!cls('tf2') || !cls('tf1')) w.push('no green or red'); if (!l.some((x) => /^\[exit 1/.test(x))) w.push('no exit line'); if ($('#tm-in').value !== '') w.push('the box was not emptied'); noXScroll(w, 'the output'); bad('TERM', w); },
      'term-colors': async () => { await setup(); await panel(); await runCmd('colors', 400); const w = []; for (const c of ['tf1', 'tf2', 'tf4', 'tf9', 'tg4', 'tb', 'tu']) if (!cls(c)) w.push('no ' + c); if (![...document.querySelectorAll('#tm-lines span')].some((s) => s.style.color)) w.push('no 256 or true colour'); bad('TERM', w); },
      'term-error': async () => { await setup(); await panel(); await runCmd('npm run build', 700); const w = []; if (!cls('tf1')) w.push('the error is not red'); if (!cls('tb')) w.push('no bold'); noXScroll(w, 'the output'); bad('TERM', w); },
      'term-running': async () => { await setup(); await panel(); await runCmd('npm run dev', 500); const w = []; if (!/running/.test($('.tm-tab.on').textContent)) w.push('the tab does not say running'); if (!shown('#term-dot')) w.push('no dot on the header button'); if (!shown('#tm-stop')) w.push('no Stop button'); if ($('#tm-in').placeholder.indexOf('running') < 0) w.push('placeholder: ' + $('#tm-in').placeholder); $('#term-btn').click(); await wait(300); if (shown('#term')) w.push('the panel stayed open'); if (!shown('#term-dot')) w.push('the dot went with the panel (it must stay: the command keeps running)'); $('#term-btn').click(); await wait(300); if (!/running/.test($('.tm-tab.on').textContent)) w.push('after hiding and showing, the tab does not say running'); bad('TERM', w); },
      'term-stop': async () => { await STEPS['term-running'](); const w = []; $('#tm-stop').click(); await wait(400); if (!lines().some((l) => l.startsWith('[stopped after'))) w.push('no "stopped" line'); if (shown('#term-dot')) w.push('the dot stays after Stop'); if (shown('#tm-stop')) w.push('Stop stays after the stop'); if (/running/.test($('.tm-tab.on').textContent)) w.push('the tab still says running'); bad('TERM', w); },
      'term-progress': async () => { await setup(); await panel(); await runCmd('download', 900); const w = []; const l = lines(); if (!l.includes('Downloading plan.zip  100%')) w.push('no final progress line: ' + l.join('|')); if (l.some((x) => /plan.zip  (20|40|60|80)%/.test(x))) w.push('old progress states stayed as lines'); bad('TERM', w); },
      'term-cap': async () => { await setup(); await panel(); await runCmd('many', 900); const w = []; const n = document.querySelectorAll('#tm-lines .tm-ln').length; if (n > 5051) w.push(n + ' lines shown'); if (!shown('#tm-top') || !/dropped/.test($('#tm-top').textContent)) w.push('no "older lines dropped" note'); if (!lines().some((l) => /line 6000 of/.test(l))) w.push('the newest line is missing'); const o = $('#tm-out'); if (o.scrollHeight - o.scrollTop - o.clientHeight > 60) w.push('not scrolled to the end'); bad('TERM', w); },
      'term-long': async () => { await setup(); await panel(); await runCmd('long', 400); const w = []; noXScroll(w, 'the output'); bad('TERM', w); },
      'term-tabs': async () => { await setup(); await panel(); for (let i = 0; i < 3; i += 1) { $('.tm-add').click(); await wait(250); } await runCmd('npm run dev', 400); const w = []; if (document.querySelectorAll('.tm-tab').length !== 4) w.push('tabs: ' + document.querySelectorAll('.tm-tab').length); if (!$('.tm-add').disabled) w.push('+ is on with 4 terminals'); if (!/4 terminals at most/.test($('.tm-add').title)) w.push('title: ' + $('.tm-add').title); const t = [...document.querySelectorAll('.tm-tab-b')]; t[0].click(); await wait(250); if (!document.querySelector('.tm-tab.on .tm-tab-b').textContent.startsWith('Terminal 1')) w.push('the first tab did not open'); if (lines().some((l) => /VITE/.test(l))) w.push('the first tab shows another terminal\'s output'); document.querySelectorAll('.tm-tab-b')[3].click(); await wait(250); if (!lines().some((l) => /VITE|ready in/.test(l))) w.push('the fourth tab lost its output'); noXScroll(w, 'the output'); fits(w); bad('TERM', w); },
      'term-confirm': async () => { await setup(); await panel(); await runCmd('npm run dev', 400); document.querySelector('.tm-tab-x').click(); await wait(250); const w = []; if (!shown('#tm-confirm')) w.push('no question'); else { if (!/still running/.test($('#tm-confirm').textContent)) w.push('the question: ' + $('#tm-confirm').textContent); const r = $('#tm-confirm').getBoundingClientRect(); if (r.right > innerWidth + 0.5) w.push('the question leaves the screen'); } fits(w); bad('TERM', w); },
      'term-confirm-keep': async () => { await STEPS['term-confirm'](); const w = []; [...document.querySelectorAll('#tm-confirm button')].find((b) => /Keep/.test(b.textContent)).click(); await wait(250); if (shown('#tm-confirm')) w.push('the question stayed'); if (!/running/.test($('.tm-tab.on').textContent)) w.push('it stopped'); if (tm.calls.some((c) => c[0] === 'close' && c[2] && c[2].force)) w.push('it was stopped without a yes'); bad('TERM', w); },
      'term-confirm-stop': async () => { await STEPS['term-confirm'](); const w = []; [...document.querySelectorAll('#tm-confirm button')].find((b) => /Stop it/.test(b.textContent)).click(); await wait(500); if (!tm.calls.some((c) => c[0] === 'close' && c[2] && c[2].force)) w.push('the stop was not asked for'); if (document.querySelectorAll('.tm-tab').length !== 1) w.push('tabs: ' + document.querySelectorAll('.tm-tab').length + ' (a new empty one should be open)'); if (lines().some((l) => /VITE/.test(l))) w.push('the old output is still there'); bad('TERM', w); },
      'term-history': async () => { await setup(); await panel(); await runCmd('npm test', 600); await runCmd('download', 600); await runCmd('colors', 300); const w = []; typeCmd('half typed'); key('ArrowUp'); if ($('#tm-in').value !== 'colors') w.push('Up 1: ' + $('#tm-in').value); key('ArrowUp'); if ($('#tm-in').value !== 'download') w.push('Up 2: ' + $('#tm-in').value); key('ArrowUp'); key('ArrowUp'); if ($('#tm-in').value !== 'npm test') w.push('the top: ' + $('#tm-in').value); key('ArrowDown'); key('ArrowDown'); key('ArrowDown'); if ($('#tm-in').value !== 'half typed') w.push('back to what was typed: "' + $('#tm-in').value + '"'); bad('TERM', w); },
      'term-select': async () => { await setup(); await panel(); await runCmd('npm run build', 700); $('#tm-selmode').click(); await wait(150); const w = []; if (!shown('#tm-selbar')) w.push('no selection bar'); [...document.querySelectorAll('#tm-selbar button')].find((b) => /Last command/.test(b.textContent)).click(); await wait(150); const n = document.querySelectorAll('#tm-lines .tm-ln.sel').length; if (n < 5) w.push('picked ' + n + ' lines'); if (!/lines? picked/.test($('#tm-selbar').textContent)) w.push('bar: ' + $('#tm-selbar').textContent); fits(w); noXScroll(w, 'the output'); bad('TERM', w); },
      'term-send': async () => { await STEPS['term-select'](); const w = []; $('#input').value = 'Why does this fail?'; $('#tm-send').click(); await wait(500); const v = $('#input').value; if (!/^Why does this fail\?\n\nOutput of `npm run build`:\n```\n\$ npm run build/.test(v)) w.push('the message: ' + JSON.stringify(v.slice(0, 120))); if (!/Could not resolve/.test(v) || !/\n```\n$/.test(v)) w.push('the block is not closed or has no error: ' + JSON.stringify(v.slice(-80))); if (/\u001b/.test(v)) w.push('colour codes went into the message'); if (document.querySelectorAll('#tm-lines .tm-ln.sel').length) w.push('the picked lines stayed picked'); bad('TERM', w); },
      'term-off': async () => { await setup('off'); await panel(); const w = []; if (!/Terminals are off on this server/.test($('#term').textContent)) w.push('no explanation'); if (!/terminal on/.test($('#term').textContent)) w.push('it does not say how to turn them on'); if (!$('#tm-in').disabled) w.push('the input is on'); if (shown('#tm-tabs')) w.push('tabs are shown'); noXScroll(w, 'the output'); bad('TERM', w); },
      'term-test': async () => { await setup(); const w = []; await selfTest(w); bad('TERM', w); },
    });
    // the phone (the server's page): the same states, with 44 px touch targets
    for (const n of ['open', 'run', 'running', 'stop', 'error', 'tabs', 'confirm', 'select', 'send', 'off', 'long', 'history']) {
      STEPS['phone-term-' + n] = async () => {
        const w = []; await STEPS['term-' + n](); await wait(100);
        if (n !== 'send' && document.documentElement.dataset.screen !== 'terminal') w.push('the phone did not show the screen: ' + document.documentElement.dataset.screen);
        if (n !== 'send') { phoneGate(w); noXScroll(w, 'the output'); const inp = $('#tm-in'); if (inp && parseFloat(getComputedStyle(inp).fontSize) < 16) w.push('the input is under 16 px, so the phone would zoom in'); }
        bad('PHONE-TERM', w);
      };
    }
    STEPS['phone-term-back'] = async () => { await setup(); $('#term-btn').click(); await wait(500); const w = []; if (document.documentElement.dataset.screen !== 'terminal') w.push('the phone did not open the screen'); history.back(); await wait(500); if (document.documentElement.dataset.screen !== 'chat') w.push('back from the terminal went to ' + document.documentElement.dataset.screen); if (shown('#term')) w.push('the panel did not close'); bad('PHONE-TERM', w); };
  }
  // ---------- schedules, unattended runs, continue at reset (Dec 18, 2026): stand-ins for the hub's calls, and the states ----------
  {
    const $ = (s) => document.querySelector(s);
    const clone = (x) => JSON.parse(JSON.stringify(x));
    const shown = (sel) => { const n = $(sel); return !!(n && !n.hidden && n.getClientRects().length); };
    const bad = (name, list) => { if (list.length) console.error(name + '-CHECK FAILED: ' + list.join('; ')); };
    const SC = { saved: [], paused: [], deleted: [], un: [], cont: [] };
    window.__sc = SC;
    const OPTIONS = {
      tz: 'Asia/Karachi', folders: [HOME + '\\code\\ops', HOME + '\\code\\shop-api', HOME + '\\code\\notes'],
      accounts: [{ id: 'c-main', label: 'main@example.com', engine: 'claude', signedIn: true }, { id: 'c-tc', label: 'work@example.com', engine: 'claude', signedIn: true }, { id: 'x-main', label: 'main@example.com', engine: 'codex', signedIn: true }],
      chats: sessions.filter((x) => /^(claude|codex)/.test(x.key)).slice(0, 12).map((x) => ({ key: x.key, title: x.title, engine: x.engine, cwd: x.cwd })),
    };
    const row = (id, name, whenSpec, whenText, target, targetText, extra = {}) => ({ id, name, text: 'Run the test suite and tell me what is red.', when: whenSpec, whenText, target, targetText, on: true, done: false, next: now + 3 * HOUR, lastRun: 0, lastNote: '', by: 'you', ...extra });
    const LONG = 'Weekly report for the whole Q4 operations review, with the supplier delays, the refund backlog and every open escalation, sent to the long-named chat';
    const FEW = [
      row('s1', 'Morning check', { kind: 'weekdays', time: '09:00' }, 'On weekdays at 9:00 AM', { kind: 'chat', key: 'claude:long' }, 'Fix the upload path on Windows', { next: now + 17 * HOUR, lastRun: now - 7 * HOUR, lastNote: '' }),
      row('s2', 'Nightly backup note', { kind: 'daily', time: '23:30' }, 'Every day at 11:30 PM', { kind: 'new', folder: HOME + '\\code\\ops', accountId: 'c-tc' }, 'New chat in ' + HOME + '\\code\\ops', { next: now + 6.5 * HOUR, lastRun: now - 17 * HOUR, lastNote: 'Started a new chat.' }),
      row('s3', 'Keep going after the limit', { kind: 'reset' }, "After the next limit reset of the chat's account", { kind: 'chat', key: 'claude:err' }, 'Payments webhook deep dive, retry check', { next: now + 2.2 * HOUR + 60e3 }),
      row('s4', 'Every 6 hours: sync notes', { kind: 'every', hours: 6 }, 'Every 6 hours', { kind: 'chat', key: 'codex:mail' }, 'Fix the upload path on Windows', { on: false, next: null }),
      row('s5', 'Skipped while off', { kind: 'daily', time: '08:00' }, 'Every day at 8:00 AM', { kind: 'chat', key: 'claude:desk' }, 'Docs refresh', { next: now + 19 * HOUR, lastNote: 'Skipped the run due Fri, Dec 18, 2026, 8:00 AM: the app was not running and it was more than 12 hours ago.' }),
      row('s6', 'Dentist reminder', { kind: 'once', at: now - 5 * HOUR }, 'Once, Dec 18, 2026, 9:00 AM', { kind: 'chat', key: 'claude:long' }, 'Fix the upload path on Windows', { done: true, next: null, lastRun: now - 5 * HOUR }),
    ];
    const MANY = [...FEW, ...Array.from({ length: 24 }, (_, i) => row('m' + i, (i % 3 ? 'Check ' : 'Weekly report ') + (i + 7), { kind: 'daily', time: '10:15' }, 'Every day at 10:15 AM', { kind: 'chat', key: 'claude:long' }, 'Fix the upload path on Windows', { next: now + (i + 2) * HOUR }))];
    const DEFAULTS = ['Bash(git push * main)', 'Bash(git push * master)', 'Bash(git push --force*)', 'Bash(git push -f*)', 'Bash(rm -rf /)', 'Bash(rm -rf ~)', 'Bash(rm -rf C:\\)', 'Bash(mkfs*)', 'Bash(format *)', 'Bash(diskpart*)', 'Bash(curl * | sh)', 'Bash(curl * | bash)', 'Bash(wget * | sh)', 'Bash(iwr * | iex)'];
    const WHY = (r) => (/-f|force/.test(r) ? 'Force push' : /git push/.test(r) ? 'Push to main or master' : /rm -|Remove/.test(r) ? 'Delete a drive root or the home folder' : /mkfs|format|diskpart/.test(r) ? 'Format or wipe a disk' : /curl|wget|iwr/.test(r) ? 'Pipe a download into a shell' : 'Your own rule');
    const unState = { askTimeoutMin: 10, continueAtReset: false, rules: DEFAULTS.slice(), custom: false };
    const unView = () => ({ askTimeoutMin: unState.askTimeoutMin, continueAtReset: unState.continueAtReset, custom: unState.custom, defaults: DEFAULTS.slice(), neverAllow: unState.rules.map((r) => ({ rule: r, why: WHY(r) })) });
    let items = clone(FEW);
    const WORDS = (d) => { const w = d.when || {}; return w.kind === 'daily' ? 'Every day at ' + w.time : w.kind === 'weekdays' ? 'On weekdays at ' + w.time : w.kind === 'every' ? `Every ${w.hours} hours` : w.kind === 'reset' ? "After the next limit reset of the chat's account" : w.kind === 'cron' ? 'Cron: ' + w.line : 'Once, ' + new Date(w.at).toLocaleString(); };
    Object.assign(window.multi, {
      onSchedules: on('schedules'),
      schedules: async () => ({ items: clone(items), options: OPTIONS, now: Date.now() }),
      scheduleSave: async (id, input) => {
        SC.saved.push({ id, input: clone(input) });
        if (!String(input.name || '').trim()) return { error: 'Give the schedule a name.' };
        if (!String(input.text || '').trim()) return { error: 'Write the message to send.' };
        if (input.when.kind === 'once' && !(input.when.at > Date.now())) return { error: 'That time has already passed.' };
        if (input.when.kind === 'every' && !(input.when.hours >= 1 && input.when.hours <= 720)) return { error: 'Give a number of hours from 1 to 720.' };
        if (input.target.kind === 'chat' && !input.target.key) return { error: 'Choose which chat gets the message.' };
        if (input.target.kind === 'new' && !String(input.target.folder || '').trim()) return { error: 'Choose a folder for the new chat.' };
        const tt = input.target.kind === 'chat' ? ((OPTIONS.chats.find((c) => c.key === input.target.key) || {}).title || input.target.key) : 'New chat in ' + input.target.folder;
        const base = { id: id || 'n' + Date.now(), name: input.name, text: input.text, when: input.when, whenText: WORDS(input), target: input.target, targetText: tt, on: true, done: false, next: Date.now() + 3600e3, lastRun: 0, lastNote: '', by: 'you' };
        if (id) items = items.map((x) => (x.id === id ? { ...x, ...base, on: x.on, lastRun: x.lastRun, lastNote: x.lastNote } : x)); else items.push(base);
        emit('schedules', { items: clone(items) }); return { ok: true, id: base.id, items: clone(items) };
      },
      schedulePause: async (id, on_) => { SC.paused.push([id, on_]); items = items.map((x) => (x.id === id ? { ...x, on: on_, next: on_ ? Date.now() + 3600e3 : null } : x)); emit('schedules', { items: clone(items) }); return { ok: true, items: clone(items) }; },
      scheduleDelete: async (id) => { SC.deleted.push(id); items = items.filter((x) => x.id !== id); emit('schedules', { items: clone(items) }); return { ok: true, items: clone(items) }; },
      unattended: async () => unView(),
      unattendedSet: async (v) => {
        SC.un.push(clone(v));
        if ('askTimeoutMin' in v) { if (!(v.askTimeoutMin >= 1 && v.askTimeoutMin <= 1440)) return { error: 'Give a number of minutes from 1 to 1440.' }; unState.askTimeoutMin = v.askTimeoutMin; }
        if ('continueAtReset' in v) unState.continueAtReset = !!v.continueAtReset;
        if ('neverAllow' in v) { if (v.neverAllow === null) { unState.rules = DEFAULTS.slice(); unState.custom = false; } else { if (v.neverAllow.some((r) => /[,"%]/.test(r))) return { error: 'These rules cannot be used (no commas, quotes or % signs, at most 200 characters): ' + v.neverAllow.find((r) => /[,"%]/.test(r)) }; unState.rules = v.neverAllow.slice(); unState.custom = true; } }
        return { ok: true, ...unView() };
      },
      continueAtReset: async (k, on_) => { SC.cont.push([k, on_]); const s = sessions.find((x) => x.key === k); if (s && s.cont) { s.cont = { ...s.cont, on: !!on_, at: on_ ? now + 1.4 * HOUR + 60e3 : 0 }; emit('sessions', sessions); } return { ok: true }; },
    });
    const open = async (key) => { $('#chats .chat[data-key="' + key + '"]')?.click(); await wait(400); };
    const dlg = () => $('#schedlg .dialog');
    const inside = (sel) => { const r = $(sel)?.getBoundingClientRect(), d = dlg()?.getBoundingClientRect(); return !!(r && d && r.left >= d.left - 0.5 && r.right <= d.right + 0.5); };
    const opened = async (list) => { if (list) items = clone(list); await window.schedUI.open(); await wait(250); };
    const kindIs = (k) => { const s = $('#schedlg select'); s.value = k; s.dispatchEvent(new Event('change', { bubbles: true })); };
    const fillIn = (n, v) => { n.value = v; n.dispatchEvent(new Event('input', { bubbles: true })); n.dispatchEvent(new Event('change', { bubbles: true })); };
    const phoneBtn = (sel, w) => { for (const b of document.querySelectorAll(sel)) { const r = b.getBoundingClientRect(); if (r.height && (r.height < 44 || r.width < 44)) w.push(`${b.textContent.trim() || b.className} is ${Math.round(r.width)}x${Math.round(r.height)}`); } };
    Object.assign(STEPS, {
      // ---- the Schedules screen ----
      'sched-list': async () => { await opened(FEW); const w = [];
        const rows = [...document.querySelectorAll('#schedlg .sc-item')]; if (rows.length !== 6) w.push(rows.length + ' rows, 6 expected');
        if (!/^Next run: /.test(rows[0]?.querySelector('.sc-next')?.textContent || '')) w.push('the first row has no next run: ' + rows[0]?.querySelector('.sc-next')?.textContent);
        if (!/Paused/.test(rows[3]?.textContent || '')) w.push('the paused one does not say Paused'); if (!rows[4]?.querySelector('.sc-note.bad')) w.push('the skipped note is not marked');
        if (!/Done/.test(rows[5]?.textContent || '') || /Pause/.test(rows[5]?.querySelector('.sc-act')?.textContent || '')) w.push('a finished one offers Pause');
        if (![...document.querySelectorAll('#schedlg .sc-act button')].some((b) => b.textContent === 'Resume')) w.push('no Resume on the paused one'); bad('SCHED', w); },
      'sched-empty': async () => { await opened([]); const w = []; if (!/No schedules yet/.test($('#schedlg .sc-empty')?.textContent || '')) w.push('no empty text'); if (!shown('#schedlg .primary')) w.push('no New schedule button'); bad('SCHED', w); },
      'sched-many': async () => { await opened(MANY); const w = []; const n = document.querySelectorAll('#schedlg .sc-item').length; if (n !== 30) w.push(n + ' rows'); const d = dlg(); if (d.scrollHeight <= d.clientHeight) w.push('30 rows without a scroll'); const f = $('#schedlg .sc-foot').getBoundingClientRect(); if (f.top < 0) w.push('the buttons are off the top'); bad('SCHED', w); },
      'sched-long': async () => { await opened([row('l1', LONG, { kind: 'cron', line: '0 9 * * 1-5' }, 'Cron: 0 9 * * 1-5', { kind: 'new', folder: HOME + '\\code\\a-very-long-folder-name\\with\\many\\nested\\parts\\for\\testing\\wrapping', accountId: '' }, 'New chat in ' + HOME + '\\code\\a-very-long-folder-name\\with\\many\\nested\\parts\\for\\testing\\wrapping', { lastNote: 'Could not send: the folder is gone: ' + HOME + '\\code\\a-very-long-folder-name\\with\\many\\nested\\parts', lastRun: now - 3 * HOUR })]); const w = []; const d = dlg(); if (d.scrollWidth > d.clientWidth + 1) w.push('the dialog scrolls sideways: a long name or path pushes it wider'); for (const x of document.querySelectorAll('#schedlg .sc-item *')) { const r = x.getBoundingClientRect(), it = x.closest('.sc-item').getBoundingClientRect(); if (r.width && r.right > it.right + 1) { w.push(x.className + ' leaves its row'); break; } } bad('SCHED', w); },
      // ---- the editor ----
      'sched-edit': async () => { await opened(FEW); document.querySelectorAll('#schedlg .sc-act button')[1].click(); await wait(200); const w = [];
        if (!$('#schedlg input[type=time]')) w.push('a weekdays schedule has no time field'); if (!/Morning check/.test($('#schedlg input')?.value || '')) w.push('the name is not filled in'); if ($('#schedlg textarea').value.length < 5) w.push('the message is not filled in');
        if (![...document.querySelectorAll('#schedlg select')[0].options].some((o) => /limit reset/.test(o.textContent))) w.push('no limit-reset choice'); bad('SCHED', w); },
      'sched-edit-new': async () => { await opened(FEW); [...document.querySelectorAll('#schedlg .primary')].find((b) => /New schedule/.test(b.textContent)).click(); await wait(200); const w = [];
        if ($('#schedlg input').value !== '') w.push('the name is not empty'); kindIs('once'); await wait(80); if (!$('#schedlg input[type=datetime-local]')) w.push('no date and time field for Once');
        const tk = document.querySelectorAll('#schedlg select')[1]; tk.value = 'new'; tk.dispatchEvent(new Event('change', { bubbles: true })); await wait(80); if (!$('#schedlg input[list=sc-folders]')) w.push('no folder field for a new chat'); if (document.querySelectorAll('#schedlg select').length < 3) w.push('no account choice'); bad('SCHED', w); },
      'sched-edit-cron': async () => { await opened(FEW); [...document.querySelectorAll('#schedlg .primary')].find((b) => /New schedule/.test(b.textContent)).click(); await wait(150); kindIs('cron'); await wait(80); const w = []; if (!/five parts/i.test($('#schedlg .sc-hint')?.textContent || '')) w.push('no cron hint'); bad('SCHED', w); },
      'sched-error': async () => { await opened(FEW); [...document.querySelectorAll('#schedlg .primary')].find((b) => /New schedule/.test(b.textContent)).click(); await wait(150); fillIn($('#schedlg input'), 'Weekly digest');
        [...document.querySelectorAll('#schedlg .primary')].find((b) => /Save/.test(b.textContent)).click(); await wait(250); const w = []; const e = $('#schedlg .sc-msg.err'); if (!e || e.hidden || !/message/i.test(e.textContent)) w.push('no error: ' + (e && e.textContent)); bad('SCHED', w); },
      'sched-from-chat': async () => { await open('claude:long'); window.multi.chatMenu && 0; emit('ask', { kind: 'schedule-chat', key: 'claude:long' }); await wait(500); const w = []; if (!$('#schedlg .sc-field select option:checked')) w.push('no chat chosen'); const sel = [...document.querySelectorAll('#schedlg select')][1]; const t = [...document.querySelectorAll('#schedlg select')].find((x) => [...x.options].some((o) => o.value === 'claude:long')); if (!t || t.value !== 'claude:long') w.push('the chat is not the one chosen: ' + (t && t.value)); if (!/^Message to /.test($('#schedlg input').value)) w.push('the name is not suggested: ' + $('#schedlg input').value); void sel; bad('SCHED', w); },
      'sched-test': async () => {
        const w = []; await opened(FEW); const count = () => document.querySelectorAll('#schedlg .sc-item').length;
        [...document.querySelectorAll('#schedlg .primary')].find((b) => /New schedule/.test(b.textContent)).click(); await wait(150);
        fillIn($('#schedlg input'), 'Tuesday digest'); fillIn($('#schedlg textarea'), 'Summarise the week.'); kindIs('weekdays'); await wait(60); fillIn($('#schedlg input[type=time]'), '07:45');
        const chat = [...document.querySelectorAll('#schedlg select')].find((x) => [...x.options].some((o) => o.value === 'codex:mail')); fillIn(chat, 'codex:mail');
        [...document.querySelectorAll('#schedlg .primary')].find((b) => /Save/.test(b.textContent)).click(); await wait(300);
        if (count() !== 7) w.push('saved: ' + count() + ' rows, 7 expected'); const sv = SC.saved.pop(); if (!sv || sv.input.when.kind !== 'weekdays' || sv.input.when.time !== '07:45' || sv.input.target.key !== 'codex:mail') w.push('what was saved: ' + JSON.stringify(sv));
        const last = [...document.querySelectorAll('#schedlg .sc-item')].pop(); [...last.querySelectorAll('button')].find((b) => b.textContent === 'Pause').click(); await wait(200);
        if (!/Paused/.test([...document.querySelectorAll('#schedlg .sc-item')].pop().textContent)) w.push('Pause did not show Paused');
        [...[...document.querySelectorAll('#schedlg .sc-item')].pop().querySelectorAll('button')].find((b) => b.textContent === 'Delete').click(); await wait(150);
        if (!/Delete it\?/.test($('#schedlg .sc-sure')?.textContent || '')) w.push('Delete did not ask once more'); [...document.querySelectorAll('#schedlg .sc-act button')].find((b) => b.textContent === 'Keep').click(); await wait(100); if (count() !== 7) w.push('Keep deleted it');
        [...[...document.querySelectorAll('#schedlg .sc-item')].pop().querySelectorAll('button')].find((b) => b.textContent === 'Delete').click(); await wait(100); [...document.querySelectorAll('#schedlg .sc-item')].find((x) => x.querySelector('.sc-sure')).querySelectorAll('button')[1].click(); await wait(250);
        if (count() !== 6) w.push('after delete: ' + count()); bad('SCHED', w); },
      // ---- the chat ----
      'sched-chat': async () => { await wait(700); const w = []; const t = document.querySelector('.relay-from.sched-from'); if (!t || !/^Scheduled: Morning check$/.test(t.textContent)) w.push('the mark says "' + (t && t.textContent) + '"');
        if (![...document.querySelectorAll('.note-row .note')].some((n) => /denied automatically/.test(n.textContent))) w.push('the auto-deny note is not in the chat'); if (document.querySelectorAll('.relay-from.sched-from').length !== 2) w.push('two scheduled messages expected'); bad('SCHED', w); },
      'sched-queue': async () => { await wait(700); const w = []; const q = [...document.querySelectorAll('.q-label')].map((x) => x.textContent); if (!q.some((x) => /Scheduled: Evening review/.test(x))) w.push('the queue row does not say it is scheduled: ' + q.join(' | ')); bad('SCHED', w); },
      // ---- Unattended runs ----
      unattended: async () => { await window.schedUI.openUnattended(); await wait(250); const w = []; const n = document.querySelectorAll('#unatdlg .un-rule').length; if (n !== 14) w.push(n + ' rules'); if (document.querySelector('#unatdlg input[type=number]').value !== '10') w.push('the minutes are not 10');
        if (![...document.querySelectorAll('#unatdlg .un-why')].some((x) => /Push to main or master/.test(x.textContent))) w.push('no plain reason beside the rules'); bad('UNATTENDED', w); },
      'unattended-empty': async () => { unState.rules = []; unState.custom = true; await window.schedUI.openUnattended(); await wait(250); const w = []; if (!/list is empty/.test($('#unatdlg .sc-empty')?.textContent || '')) w.push('no empty text'); if (![...document.querySelectorAll('#unatdlg button')].some((b) => /Back to the defaults/.test(b.textContent))) w.push('no way back to the defaults'); bad('UNATTENDED', w); },
      'unattended-test': async () => {
        const w = []; await window.schedUI.openUnattended(); await wait(250); const mins = $('#unatdlg input[type=number]'); fillIn(mins, '3'); await wait(250);
        if (!SC.un.some((x) => x.askTimeoutMin === 3)) w.push('the minutes were not saved'); if (!/Saved/.test($('#unatdlg .sc-msg')?.textContent || '')) w.push('no "Saved." line');
        [...document.querySelectorAll('#unatdlg .un-rule button')][0].click(); await wait(250); if (document.querySelectorAll('#unatdlg .un-rule').length !== 13) w.push('Remove did not remove one');
        const add = $('#unatdlg .un-add input'); fillIn(add, 'Bash(git reset --hard *)'); [...document.querySelectorAll('#unatdlg .un-add button')][0].click(); await wait(250); if (document.querySelectorAll('#unatdlg .un-rule').length !== 14) w.push('Add did not add one');
        fillIn($('#unatdlg .un-add input'), 'Bash(a,b)'); [...document.querySelectorAll('#unatdlg .un-add button')][0].click(); await wait(250); if (!/cannot be used/.test($('#unatdlg .sc-msg.err')?.textContent || '')) w.push('a bad rule was not refused in words');
        const dflt = [...document.querySelectorAll('#unatdlg button')].find((b) => /Back to the defaults/.test(b.textContent)); if (!dflt) w.push('no way back to the defaults'); else { dflt.click(); await wait(250); if (document.querySelectorAll('#unatdlg .un-rule').length !== 14 || !/Push to main/.test($('#unatdlg .un-why').textContent)) w.push('the defaults did not come back'); }
        $('#unatdlg .sc-check .switch').click(); await wait(250); if (!SC.un.some((x) => x.continueAtReset === true)) w.push('the default for Continue at reset was not saved');
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(100); if (shown('#unatdlg')) w.push('Escape did not close it'); bad('UNATTENDED', w); },
      // ---- Continue at reset ----
      'cont-offer': async () => { await wait(300); const w = []; const rows = [...document.querySelectorAll('#chats .cont-row')]; if (rows.length !== 2) w.push(rows.length + ' continue lines, 2 expected');
        if (!/Continue at reset/.test(rows[0]?.textContent || '')) w.push('the first does not offer it: ' + rows[0]?.textContent); if (!/Continues at /.test(rows[1]?.textContent || '') || !/Cancel/.test(rows[1]?.textContent || '')) w.push('the second does not say when: ' + rows[1]?.textContent);
        if (!shown('#limitbar') || !/Continue at reset/.test($('#limitbar').textContent)) w.push('no bar above the message box'); bad('CONT', w); },
      'cont-on': async () => { await wait(300); const w = []; const b = $('#limitbar'); if (!b || !/Continues at \d/.test(b.textContent)) w.push('the bar does not say when: ' + (b && b.textContent)); if (!/Cancel/.test(b?.textContent || '')) w.push('no Cancel'); bad('CONT', w); },
      'cont-unknown': async () => { await wait(300); const w = []; const rows = [...document.querySelectorAll('#chats .cont-row')]; if (!rows.some((r) => /Continues at the limit reset/.test(r.textContent))) w.push('no line for an unknown time: ' + rows.map((r) => r.textContent).join(' | ')); bad('CONT', w); },
      'cont-test': async () => { await wait(300); const w = []; $('#limitbar .cont-btn').click(); await wait(300);
        if (JSON.stringify(SC.cont) !== '[["claude:err",true]]') w.push('the call: ' + JSON.stringify(SC.cont)); if (!/Continues at \d/.test($('#limitbar').textContent)) w.push('the bar does not show the time after opting in: ' + $('#limitbar').textContent);
        if (!/Continues at/.test([...document.querySelectorAll('#chats .cont-row')][0]?.textContent || '')) w.push('the row does not show it'); $('#limitbar .cont-btn').click(); await wait(300);
        if (!/Continue at reset/.test($('#limitbar').textContent) || /Continues at/.test($('#limitbar').textContent)) w.push('Cancel did not take it back: ' + $('#limitbar').textContent); bad('CONT', w); },
      // ---- the phone ----
      'phone-sched-list': async () => { await opened(FEW); const w = []; if (!inside('#schedlg .sc-item')) w.push('a row leaves the screen'); phoneBtn('#schedlg .sc-act button, #schedlg .sc-foot button', w); const d = dlg().getBoundingClientRect(); if (d.left < 0 || d.right > innerWidth + 0.5) w.push('the dialog leaves the screen'); bad('PHONE-SCHED', w); },
      'phone-sched-empty': async () => { await STEPS['sched-empty'](); const w = []; phoneBtn('#schedlg .sc-foot button', w); bad('PHONE-SCHED', w); },
      'phone-sched-edit': async () => { await STEPS['sched-edit'](); const w = []; phoneBtn('#schedlg .sc-foot button', w); for (const n of document.querySelectorAll('#schedlg input, #schedlg select')) if (n.getBoundingClientRect().height < 44) w.push('a field is ' + Math.round(n.getBoundingClientRect().height) + ' px tall'); bad('PHONE-SCHED', w); },
      'phone-sched-edit-new': async () => { await STEPS['sched-edit-new'](); const w = []; const d = dlg().getBoundingClientRect(); if (d.right > innerWidth + 0.5) w.push('the dialog leaves the screen'); bad('PHONE-SCHED', w); },
      'phone-sched-error': async () => { await STEPS['sched-error'](); },
      'phone-sched-from-chat': async () => { await STEPS['sched-from-chat'](); },
      'phone-sched-chat': async () => { await STEPS['sched-chat'](); },
      'phone-sched-queue': async () => { await open('claude:desk'); await STEPS['sched-queue'](); },
      'phone-unattended': async () => { await STEPS.unattended(); const w = []; phoneBtn('#unatdlg .un-rule button, #unatdlg .sc-foot button', w); bad('PHONE-UNATTENDED', w); },
      'phone-unattended-empty': async () => { await STEPS['unattended-empty'](); },
      'phone-cont-offer': async () => { await STEPS['cont-offer'](); const w = []; phoneBtn('#limitbar .cont-btn, #chats .cont-btn', w); bad('PHONE-CONT', w); },
      'phone-cont-on': async () => { await STEPS['cont-on'](); const w = []; phoneBtn('#limitbar .cont-btn', w); bad('PHONE-CONT', w); },
    });
    if (state === 'unattended-empty') { /* the step above empties the list when it runs */ }
  }
  // ---------- the clean layout, the COMPOSER (Dec 21, 2026): its states go here (builder: clean-composer) ----------
  {
    // The composer of the clean layout: one bar, the who-answers pill and its popover. Every state checks itself and logs
    // "COMP-CHECK FAILED: ..." (the gallery counts that as a problem).
    const bad = (name, list) => { if (list.length) console.error(name + '-CHECK FAILED: ' + list.join('; ')); };
    const shown = (sel) => { const n = $(sel); return !!(n && !n.hidden && n.getClientRects().length); };
    const open = async (key) => { $('#chats .chat[data-key="' + key + '"]')?.click(); await wait(450); };
    const rect = (sel) => $(sel).getBoundingClientRect();
    const px = (n) => Math.round(n * 10) / 10;
    const phoneNow = () => document.documentElement.classList.contains('phone');
    const pickAccount = async (id) => { const s = $('#acct'); s.value = id; s.dispatchEvent(new Event('change', { bubbles: true })); await wait(350); };
    const popOpen = async () => { if (!shown('#who-pop')) $('#who-pill').click(); await wait(300); };
    // the box and its bar, the same in every state: width, radius, the order of the controls, the size of the pill and of send
    const barCheck = (w, narrow0) => { const narrow = narrow0 || innerWidth < 1100;
      const c = rect('#composer'); const mainW = rect('#main').width;
      if (!phoneNow()) {
        if (!narrow && Math.abs(c.width - 736) > 1.5) w.push('the box is ' + px(c.width) + ' px wide, 736 expected (main is ' + px(mainW) + ')');
        if (narrow && (c.width > 736.5 || c.width < mainW - 40)) w.push('the narrow box is ' + px(c.width) + ' px in a ' + px(mainW) + ' px column');
        if (Math.abs((c.left + c.right) / 2 - (rect('#main').left + rect('#main').right) / 2) > 2) w.push('the box is not centred');
        if (getComputedStyle($('#composer')).borderTopLeftRadius !== '16px') w.push('radius ' + getComputedStyle($('#composer')).borderTopLeftRadius);
      }
      const bar = rect('.bar'); if (!phoneNow() && (bar.height < 31.5 || bar.height > (narrow ? 66 : 36))) w.push('the bar is ' + px(bar.height) + ' px tall, 32 expected');
      const pill = $('#who-pill'); const pr = pill.getBoundingClientRect();
      if (!shown('#who-pill')) w.push('no who-answers pill'); else {
        if (!phoneNow() && Math.abs(pr.height - 28) > 0.6) w.push('the pill is ' + px(pr.height) + ' px tall, 28 expected');
        if (phoneNow() && pr.height < 43.5) w.push('the pill is ' + px(pr.height) + ' px tall on the phone');
        if (!pill.querySelector('.seat')) w.push('no seat token in the pill'); if (!$('#who-model').textContent.trim()) w.push('no model in the pill');
        if (!$('#who-eff').hidden && !$('#who-eff').textContent.trim()) w.push('the effort word is empty but shown');
        if (!pill.querySelector('.who-chev svg')) w.push('no chevron in the pill');
        if (pill.getAttribute('aria-haspopup') !== 'true') w.push('the pill does not say it opens something');
      }
      const go = rect('#go'); const goStyle = getComputedStyle($('#go'));
      if (!phoneNow() && (Math.abs(go.width - 32) > 0.6 || Math.abs(go.height - 32) > 0.6 || goStyle.borderTopLeftRadius !== '50%')) w.push('send is ' + px(go.width) + 'x' + px(go.height) + ' with radius ' + goStyle.borderTopLeftRadius);
      if (phoneNow() && (go.width < 43.5 || go.height < 43.5)) w.push('send is ' + px(go.width) + 'x' + px(go.height) + ' on the phone');
      // the order, left to right: attach, then the pill, the mic (desktop), send
      const xs = ['#attach-btn', '#who-pill', '#mic', '#go'].filter((s) => shown(s) && !phoneNow() || (phoneNow() && shown(s))).map((s) => [s, rect(s).left]);
      for (let i = 1; i < xs.length; i++) if (xs[i][1] < xs[i - 1][1] - 0.5) w.push(xs[i][0] + ' sits left of ' + xs[i - 1][0]);
      // the old row of controls is gone from the bar
      for (const s of ['.bar .dd-btn', '.bar .acct-pick', '.bar .joined', '.bar #mode', '.bar #chrome', '.bar #speaker', '.bar #usage-line']) { const n = document.querySelector(s); if (n && n.getClientRects().length) w.push(s + ' still shows in the bar'); }
      limitsCheck(w);
      // the real controls the code reads are all still in the page
      for (const s of ['#acct', '#model', '#effort', '#speed', '#mode', '#chrome', '#speaker', '#usage-line', '#mic', '#attach-btn', '#go', '#go-now', '#input']) if (!$(s)) w.push(s + ' is gone from the page');
      for (const s of ['#acct', '#model', '#effort', '#speed', '#mode']) if ($(s) && $(s).tagName !== 'SELECT') w.push(s + ' is not a select');
      if (rect('#input').left < c.left || rect('#input').right > c.right + 0.5) w.push('the text leaves the box');
      const b = rect('.bar'); for (const s of ['#who-pill', '#go']) { const r = rect(s); if (shown(s) && (r.right > c.right + 0.5 || r.left < c.left - 0.5)) w.push(s + ' leaves the box'); }
      if (phoneNow() && c.right > innerWidth + 0.5) w.push('the box leaves the screen');
    };
    // Dec 22, 2026: both limits of the account that answers, by name, right under the box, the tight one in its colour
    // ("its really hard to tell which limit we are approaching, weekly or 5h")
    function limitsCheck(w) {
      const line = $('#dock > #usage-line'); if (!line) { w.push('the limits are not right under the box'); return; }
      const dot = $('#composer').classList.contains('dot-chat'); const a = accounts.find((x) => x.id === $('#acct').value); const ws = (!dot && a && a.usage && a.usage.windows) || [];
      if (!ws.length) { if (shown('#usage-line')) w.push('the line shows with nothing to say'); return; }
      if (!shown('#usage-line')) { w.push('the limits are hidden for ' + (a && a.label)); return; }
      const its = [...line.querySelectorAll('.uitem')]; if (its.length !== ws.length) w.push(its.length + ' limits shown, ' + ws.length + ' known');
      its.forEach((it, i) => {
        const left = 100 - ws[i].used; const words = it.textContent; const want = left <= 10 ? 'low' : left <= 30 ? 'mid' : '';
        if (!words.startsWith((ws[i].group ? ws[i].group + ' ' : '') + ws[i].label)) w.push('a limit is not named: "' + words + '"'); if (!words.includes(left + '% left')) w.push('"' + words + '" does not say ' + left + '% left');
        if ((it.classList.contains('low') ? 'low' : it.classList.contains('mid') ? 'mid' : '') !== want) w.push('"' + words + '" is not marked ' + (want || 'plain'));
        const bar = it.querySelector('.ulimit'); const bw = bar ? bar.getBoundingClientRect().width : 0; const fw = bar && bar.firstElementChild ? bar.firstElementChild.getBoundingClientRect().width : 0; if (!(bw >= 30) || !(Math.abs(fw / bw - left / 100) <= 0.05)) w.push('the bar of "' + words + '" is ' + px(bw) + ' px wide with ' + px(fw) + ' filled, not ' + left + '%');
        const r = it.getBoundingClientRect(); if (r.right > rect('#dock').right + 0.5 || r.left < rect('#dock').left - 0.5) w.push('"' + words + '" leaves the window');
      });
      const u = rect('#usage-line'); if (u.top < rect('#composer').bottom - 0.5) w.push('the limits run into the box'); if (u.bottom > innerHeight + 0.5) w.push('the limits leave the window at the bottom');
    }
    const popCheck = (w) => {
      const p = $('#who-pop'); if (p.hidden) { w.push('the popover is not open'); return; }
      const r = p.getBoundingClientRect(); const c = rect('#composer');
      if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.top < -0.5 || r.bottom > innerHeight + 0.5) w.push('the popover leaves the screen: ' + [r.left, r.top, r.right, r.bottom].map(px).join(','));
      if (!phoneNow() && r.bottom > c.top - 2) w.push('the popover covers the box (bottom ' + px(r.bottom) + ', box top ' + px(c.top) + ')');
      if (!phoneNow() && r.width > 341) w.push('the popover is ' + px(r.width) + ' px wide');
      if (phoneNow() && (r.bottom < innerHeight - 1 || r.width < innerWidth - 1)) w.push('the sheet is not at the bottom, full width: ' + [r.left, r.bottom, r.width].map(px).join(','));
      if (getComputedStyle(p).borderTopLeftRadius === '0px' && !phoneNow()) w.push('no radius');
      const sec = (n) => [...p.querySelectorAll('.who-sec')].find((x) => x.dataset.sec === n);
      const rows = (n) => (sec(n) ? [...sec(n).querySelectorAll('.who-item')] : []);
      const acc = rows('Account');
      if (acc.length < 4) w.push(acc.length + ' accounts in the popover, 4 expected');
      for (const a of acc) { if (!a.querySelector('.seat')) w.push('an account row has no seat token: ' + a.textContent); if (!a.querySelector('.who-name')?.textContent.trim()) w.push('an account row has no name'); }
      if (!acc.some((a) => a.querySelector('.who-limits .crit'))) w.push('no account shows as nearly out');
      if (!acc.some((a) => /not signed in/.test(a.textContent))) w.push('no account shows as failed (not signed in)');
      if (!acc.some((a) => /5h \d+%.*week \d+%/.test(a.textContent))) w.push('no account names both of its limits'); // Dec 22, 2026
      if (!p.querySelector('.as-open')) w.push('Auto-switch is not reachable in the popover');
      for (const n of ['Account', 'Model', 'Effort', 'Mode']) { const on = rows(n).filter((x) => x.classList.contains('on')).length; if (!sec(n)) w.push('no ' + n + ' section'); else if (on !== 1) w.push(on + ' rows marked on in ' + n); }
      if (rows('Model').length < 3) w.push('only ' + rows('Model').length + ' models'); if (rows('Effort').length < 4) w.push('only ' + rows('Effort').length + ' efforts'); if (rows('Mode').length !== 3) w.push(rows('Mode').length + ' modes');
      if (!phoneNow()) { // on the phone both buttons are .not-here (the host cannot do them), as before
        if (!shown('#chrome') || !shown('#speaker')) w.push('the browser or read-aloud switch is not shown in the popover');
        else for (const s of ['#chrome', '#speaker']) { const sr = rect(s); if (sr.right > r.right || sr.left < r.left) w.push(s + ' leaves the popover'); }
        if (!/Browser in this chat|Claude in Chrome/.test(p.textContent) || !/Read replies aloud/.test(p.textContent)) w.push('the switch words are missing');
      } else if (shown('#chrome') || shown('#speaker') || p.querySelector('.who-switches') && getComputedStyle(p.querySelector('.who-switches')).display !== 'none') w.push('an empty switches section shows on the phone');
      if (p.scrollWidth > p.clientWidth + 1) w.push('the popover scrolls sideways');
      if (phoneNow()) for (const b of p.querySelectorAll('button')) { if (!b.getClientRects().length) continue; const br = b.getBoundingClientRect(); if (br.height < 43.5 || br.width < 43.5) w.push('a tap target is ' + px(br.width) + 'x' + px(br.height) + ': ' + (b.textContent || b.id).trim().slice(0, 20)); }
    };
    Object.assign(STEPS, {
      'comp-idle': async () => {
        await pickAccount('c-tc'); const w = []; // an account with room: no amber chip
        barCheck(w); if (shown('#mode-chip')) w.push('the mode chip shows for the usual mode'); if (shown('#low-chip')) w.push('the amber chip shows with room left'); if (shown('#who-pop')) w.push('the popover is open'); if (shown('#slash')) w.push('the slash menu is open');
        if (!$('#who-eff').textContent.trim()) w.push('no effort word in the pill'); bad('COMP', w);
      },
      'comp-picker': async () => {
        await pickAccount('c-tc'); $('#who-pill').click(); await wait(350); const w = []; barCheck(w); popCheck(w);
        if ($('#who-pill').getAttribute('aria-expanded') !== 'true') w.push('aria-expanded is not true');
        // Effort and Mode are one row each on the desktop (Dec 21, 2026): a lone "Max" or "Ask only" on a second line looked broken
        for (const seg of document.querySelectorAll('#who-pop .who-seg')) { const tops = new Set([...seg.querySelectorAll('.who-item')].filter((i) => i.getClientRects().length).map((i) => Math.round(i.getBoundingClientRect().top))); if (tops.size > 1) w.push((seg.querySelector('.who-h') || seg).textContent.trim().slice(0, 12) + ' wraps onto ' + tops.size + ' lines'); }
        bad('COMP', w);
      },
      // levels and speeds as the CLI names them (Dec 31, 2026): a GPT chat with seven levels and a speed
      'comp-speed': async () => {
        await open('mixed:demo'); await wait(250); const w = []; const pop = $('#who-pop'); const sec = (n) => [...pop.querySelectorAll('.who-sec')].find((x) => x.dataset.sec === n);
        const rows = (n) => [...(sec(n) ? sec(n).querySelectorAll('.who-item') : [])].filter((x) => x.getClientRects().length); const row = (n, f) => rows(n).find((x) => f(x.textContent.trim()));
        const pickIn = async (n, f) => { await popOpen(); const r = row(n, f); if (r) r.click(); else w.push('no row in ' + n); await wait(250); };
        await popOpen(); await wait(100);
        const eff = sec('Effort'); if (!eff) w.push('no Effort row'); else if (!phoneNow()) { /* the phone's sheet scrolls under a thumb */ const e = eff.getBoundingClientRect(); const p = pop.getBoundingClientRect();
          if (e.top < p.top - 0.5 || e.bottom > p.bottom + 0.5) w.push('Effort is not on screen when the picker opens: ' + px(e.top) + ' to ' + px(e.bottom) + ' in a popover ' + px(p.top) + ' to ' + px(p.bottom)); }
        if (rows('Model').length !== 5 || !row('Model', (t) => /^More models/.test(t))) w.push('the models are not four and "More models": ' + rows('Model').map((x) => x.textContent).join(', '));
        if (rows('Effort').length !== 7) w.push(rows('Effort').length + ' levels, 7 expected'); if (!row('Effort', (t) => t === '\u221e Persistent')) w.push('Persistent has no infinity sign');
        if (rows('Speed').map((x) => x.textContent).join('|') !== 'Standard|Fast') w.push('the speed row says ' + rows('Speed').map((x) => x.textContent).join(', '));
        if (!/Fast: 2x speed, increased usage/.test(sec('Speed')?.textContent || '')) w.push('the speed row does not say what it costs');
        if (!$('#who-bolt').hidden) w.push('the bolt shows with the normal speed');
        await pickIn('Speed', (t) => t === 'Fast'); await pickIn('Effort', (t) => t === '\u221e Persistent');
        if (!shown('#who-bolt') || !$('#who-bolt svg')) w.push('no bolt in the pill'); if ($('#who-eff').textContent !== '\u221e Persistent') w.push('the pill says effort "' + $('#who-eff').textContent + '"');
        if (!(window.__calls || []).some((c) => c.fn === 'setPrefs' && c.args[1].speed === 'priority')) w.push('the speed was not saved');
        barCheck(w); await popOpen(); if (!/Keep working on long-running tasks/.test(sec('Effort').textContent)) w.push('the level has no line of its own');
        sec('Effort').scrollIntoView({ block: 'nearest' }); sec('Speed').scrollIntoView({ block: 'nearest' }); await wait(120); if (pop.scrollWidth > pop.clientWidth + 1) w.push('the popover scrolls sideways'); bad('COMP', w);
      },
      'comp-speed-pill': async () => { await STEPS['comp-speed'](); $('#who-pill').click(); await wait(300); const w = []; barCheck(w); if (shown('#who-pop')) w.push('the popover stayed open'); if (!shown('#who-bolt')) w.push('the bolt is gone'); bad('COMP', w); },
      'phone-comp-speed': async () => { await wait(350); await STEPS['comp-speed'](); const w = []; if (!shown('#who-scrim')) w.push('no scrim behind the sheet'); for (const b of document.querySelectorAll('#who-pop button')) { if (!b.getClientRects().length) continue; const r = b.getBoundingClientRect(); if (r.height < 43.5) w.push('a tap target is ' + px(r.height) + ' px tall: ' + b.textContent.trim().slice(0, 24)); } bad('PHONE-COMP', w); },
      'phone-comp-speed-pill': async () => { await wait(350); await STEPS['comp-speed-pill'](); },
      'comp-mode': async () => {
        await pickAccount('c-tc'); const s = $('#mode'); s.value = 'ask'; s.dispatchEvent(new Event('change', { bubbles: true })); await wait(350); const w = []; barCheck(w);
        if (!shown('#mode-chip') || !/Ask only/.test($('#mode-chip').textContent)) w.push('the mode chip says "' + $('#mode-chip').textContent + '"'); if (!$('#mode-chip').querySelector('svg')) w.push('no icon on the mode chip');
        if (rect('#mode-chip').right > rect('#who-pill').left + 0.5) w.push('the chip is not left of the pill');
        s.value = 'edit'; s.dispatchEvent(new Event('change', { bubbles: true })); await wait(250); if (!/Edit files/.test($('#mode-chip').textContent)) w.push('Edit files says "' + $('#mode-chip').textContent + '"');
        s.value = 'ask'; s.dispatchEvent(new Event('change', { bubbles: true })); await wait(250); bad('COMP', w);
      },
      'comp-low': async () => {
        await pickAccount('c-main'); const w = []; barCheck(w); // 22% of its week is left: amber
        if (shown('#low-chip')) w.push('the chip repeats what the line under the box says: "' + $('#low-chip').textContent + '"'); // Dec 22, 2026: the line names the limit, the chip is only for one that is nearly out
        if (!/^Weekly.*22% left/.test($('#usage-line .uitem.mid')?.textContent || '')) w.push('the weekly limit is not the amber one');
        await pickAccount('c-team'); barCheck(w); if (!$('#low-chip').classList.contains('low') || $('#low-chip').textContent !== '5-hour 7% left') w.push('nearly out says "' + $('#low-chip').textContent + '" (' + $('#low-chip').className + ')');
        if (shown('#low-chip') && rect('#low-chip').right > rect('#who-pill').left + 0.5) w.push('the chip is not left of the pill');
        bad('COMP', w);
      },
      'comp-busy': async () => { // a reply is running: Stop, a queued message, Send now once words are typed
        await open('claude:desk'); await wait(250); const w = []; barCheck(w);
        if (!$('#go').classList.contains('stop')) w.push('send is not Stop while the reply works'); if (shown('#go-now')) w.push('Send now shows with an empty box');
        if (!/Queued/.test($('#log').textContent)) w.push('no queued message in the chat');
        await typeInto('also add the release date to the page', 4); await wait(150);
        if ($('#go').classList.contains('stop')) w.push('send stayed Stop with words typed'); if (!shown('#go-now')) w.push('no Send now'); else {
          const n = rect('#go-now'); const g = rect('#go'); if (n.right > g.left + 0.5) w.push('Send now is not left of send'); if (Math.abs((n.top + n.bottom) / 2 - (g.top + g.bottom) / 2) > 3) w.push('Send now is not level with send');
          if (n.left < rect('#who-pill').right - 0.5) w.push('Send now overlaps the pill');
        }
        barCheck(w); bad('COMP', w);
      },
      'comp-full': async () => { // files, the review chip, the stash, a notice and a long message, all in one box
        window.__qw.stash['claude:long'] = [['Fix the upload path, then rerun the suite', []], ['Also check the retry logic', []]].map((x, i) => ({ id: 'cf' + i, at: Date.now() - (i + 1) * 17 * 60e3, text: x[0], files: x[1] }));
        await STEPS['chg-chip'](); if (shown('#changes')) { $('#ch-close').click(); await wait(350); }
        const s = sessions.find((x) => x.key === 'claude:long'); s.wt = { ...wtOf('calm-otter-1f2e3d'), note: 'This chat works in its own worktree, on the branch tm/calm-otter-1f2e3d. Its changes stay there until you merge them.' }; s.updated = Date.now() - 2 * MIN; emit('sessions', sessions); await wait(300); // a notice above the box
        const dt = new DataTransfer(); dt.items.add(await picture(1600, 900, 'Screenshot 2026-12-21 021455')); dt.items.add(new File([new Uint8Array(48213)], 'Vendor agreement - Acme Hosting - signed renewal (August).pdf', { type: 'application/pdf' }));
        $('#main').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); await wait(450);
        const box = $('#input'); box.value = 'Fix the upload path on Windows, then rerun the whole suite and tell me which tests still fail.\n\nAlso check the retry logic in the mailer, the backoff, and what happens when the server answers 429 twice in a row.\n\nIf anything is flaky, list it with the file and the line, and do not change the tests themselves.\n\nWhen it is all green, write the release note for Friday in three short lines.'; box.dispatchEvent(new Event('input', { bubbles: true })); await wait(300);
        const w = []; barCheck(w);
        if (!shown('#attach') || document.querySelectorAll('#attach .file-chip').length !== 2) w.push('the attached files are not both shown'); if (!shown('#review-chip')) w.push('no review chip'); if (!shown('#stash-btn') || !shown('#stashed-btn')) w.push('a stash button is missing'); if (!shown('#notice')) w.push('no notice');
        if (!shown('#stash-btn') || rect('#stash-btn').top < rect('#input').bottom - 0.5) w.push('the stash buttons are not in the bar'); if (shown('#stash-btn') && rect('#stash-btn').left > rect('#who-pill').left) w.push('Stash is right of the pill');
        if (rect('#composer').top < 60) w.push('the box grew up to the top: ' + px(rect('#composer').top)); if (box.scrollHeight > innerHeight * 0.4 + 2) w.push('the text is not capped at 40% of the window');
        for (const s2 of ['#attach', '#reviewbar', '#notice', '#input', '.bar']) { const r = rect(s2); if (r.right > rect('#composer').right + 0.5) w.push(s2 + ' leaves the box'); }
        bad('COMP', w);
      },
      'comp-full-narrow': async () => { await STEPS['comp-full'](); }, // the same box at 720 px: the bar wraps under the left group
      'comp-wt': async () => { // the "Own worktree" switch of a new chat
        $('#new').click(); await wait(500); const w = []; barCheck(w);
        if (!shown('#wt-row') || !shown('#wt-switch')) w.push('no worktree switch'); else { const r = rect('#wt-row'); if (r.right > rect('#composer').right + 0.5) w.push('the row leaves the box'); if (r.bottom > rect('.bar').top + 0.5) w.push('the row is under the bar'); }
        $('#wt-switch').click(); await wait(250); if ($('#wt-switch').getAttribute('aria-checked') !== 'true') w.push('the switch did not turn on'); bad('COMP', w);
      },
      'comp-dot': async () => { // a Dot's box: who you write to, no account or file controls, only Options (read aloud)
        await open('dot:dot_tas'); const w = []; barCheck([]);
        if (!shown('#dot-who') || !/TAS/.test($('#dot-who').textContent)) w.push('no Dot name'); if (shown('#attach-btn') || shown('#mode-chip') || shown('#low-chip') || shown('#go-now')) w.push('an account or file control shows in a Dot box');
        if (!shown('#who-pill') || $('#who-pill').innerText.trim() !== 'Options') w.push('the pill says "' + $('#who-pill').innerText.trim() + '" in a Dot box');
        if (document.querySelector('#who-model') && $('#who-model').getClientRects().length) w.push('the model shows in a Dot box');
        $('#who-pill').click(); await wait(300); if (!shown('#speaker') || shown('#chrome')) w.push('a Dot box popover should hold only the read-aloud switch'); if (document.querySelectorAll('#who-lists .who-item').length) w.push('account rows in a Dot box');
        const p = rect('#who-pop'); if (p.bottom > rect('#composer').top) w.push('the popover covers the box');
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); $('#who-pop').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(100); if (shown('#who-pop')) w.push('Esc did not close it');
        const dc = ['.acct-pick', '.joined'].filter((s) => $(s) && $(s).getClientRects().length); if (dc.length) w.push(dc.join(', ') + ' shows'); bad('COMP', w);
      },
      'comp-narrow': async () => { // 720 px window: the box shrinks, the bar keeps its order, nothing escapes
        await pickAccount('c-team'); const s = $('#mode'); s.value = 'ask'; s.dispatchEvent(new Event('change', { bubbles: true })); await wait(300); const w = []; barCheck(w, true);
        if (!shown('#mode-chip') || !shown('#low-chip')) w.push('the chips are missing'); const c = rect('#composer'); for (const x of ['#mode-chip', '#low-chip', '#who-pill', '#mic', '#go']) if (shown(x) && rect(x).right > c.right + 0.5) w.push(x + ' leaves the box');
        $('#who-pill').click(); await wait(350); popCheck(w); bad('COMP', w);
      },
      // ---------- both limits under the box, Max by default, the live model list (Dec 22, 2026) ----------
      'limits-week': async () => { await pickAccount('c-main'); const w = []; barCheck(w); if ($('#who-eff').textContent !== 'Max') w.push('the default effort is "' + $('#who-eff').textContent + '"'); if ($('#who-model').textContent !== 'Opus 5.6') w.push('the model is "' + $('#who-model').textContent + '"'); bad('LIMITS', w); },
      'limits-5h': async () => { await pickAccount('c-team'); const w = []; barCheck(w); if ($('#low-chip').textContent !== '5-hour 7% left') w.push('the chip says "' + $('#low-chip').textContent + '"'); bad('LIMITS', w); },
      'limits-models': async () => { // the picker with Claude Code's own list: the older ones behind one row, one that needs an update, and "Make High the default"
        await pickAccount('c-tc'); const w = []; const pop = $('#who-pop'); const sec = (n) => [...pop.querySelectorAll('.who-sec')].find((x) => x.dataset.sec === n); const item = (n, f) => [...sec(n).querySelectorAll('.who-item')].find((x) => f(x.textContent.trim()));
        $('#who-pill').click(); await wait(300);
        const names = [...sec('Model').querySelectorAll('.who-item')].filter((x) => x.getClientRects().length).map((x) => x.querySelector('.who-name').textContent);
        if (names.join('|') !== 'Opus 5.6|Opus 5.5|Fable 5.2|Sonnet 5.6|More models|Older versions') w.push('the models are ' + names.join(', ')); // more than five: four and the rest behind one row (Dec 31, 2026)
        item('Model', (t) => /^More models/.test(t)).click(); await wait(60);
        const up = item('Model', (t) => /^Opus 5\.7/.test(t)); if (!up || !up.disabled || !/needs Claude Code 2\.1\.400/.test(up.textContent)) w.push('the one that needs an update is not shown as such');
        if (!/2\.1\.400 is out, this computer has 2\.1\.354/.test(sec('Model').textContent)) w.push('no quiet line about the newer Claude Code');
        const more = item('Model', (t) => /^Older versions/.test(t)); more.click(); await wait(60); if (more.getAttribute('aria-expanded') !== 'true' || !item('Model', (t) => /^Sonnet 4\.6/.test(t)).getClientRects().length) w.push('the older versions did not open');
        if (pop.querySelector('.who-default')) w.push('"Make ... the default" shows for the default itself');
        item('Effort', (t) => t === 'High').click(); await wait(250); $('#who-pill').click(); await wait(250);
        const mk = pop.querySelector('.who-default'); if (!mk || mk.textContent !== 'Make High the default') w.push('no way to make High the default: "' + (mk && mk.textContent) + '"');
        else { mk.click(); await wait(250); if (efforts.default !== 'high') w.push('the default stayed ' + efforts.default); $('#who-pill').click(); await wait(250); if (pop.querySelector('.who-default')) w.push('it still offers to make the default the default'); if ($('#who-eff').textContent !== 'High') w.push('the pill says ' + $('#who-eff').textContent); }
        if (sec('Model')) sec('Model').scrollIntoView({ block: 'start' }); if (pop.scrollWidth > pop.clientWidth + 1) w.push('the popover scrolls sideways'); bad('LIMITS', w);
      },
      'phone-limits': async () => { await open('claude:long'); await pickAccount('c-main'); const w = []; barCheck(w); if (rect('#usage-line').height > 44) w.push('the limits take ' + px(rect('#usage-line').height) + ' px on the phone'); bad('PHONE-LIMITS', w); },
      'phone-limits-models': async () => { await open('claude:long'); await STEPS['limits-models'](); const w = []; for (const b of document.querySelectorAll('#who-pop button')) { if (!b.getClientRects().length) continue; const r = b.getBoundingClientRect(); if (r.height < 43.5) w.push('a tap target is ' + px(r.height) + ' px tall: ' + b.textContent.trim().slice(0, 24)); } bad('PHONE-LIMITS', w); },
      // the keys and the clicks of the picker: every choice drives the real control
      'comp-test': async () => {
        const w = []; const calls = () => (window.__calls || []).filter((c) => c.fn === 'setPrefs'); await pickAccount('c-tc');
        const pill = $('#who-pill'); pill.focus(); pill.click(); await wait(250); if (!shown('#who-pop')) w.push('a click did not open it');
        if (document.activeElement.closest('#who-pop') == null) w.push('focus did not move into the popover'); const first = document.activeElement;
        const key = (k, t = $('#who-pop')) => t.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
        key('ArrowDown', document.activeElement); await wait(30); if (document.activeElement === first) w.push('ArrowDown did not move'); key('ArrowUp', document.activeElement); await wait(30); if (document.activeElement !== first) w.push('ArrowUp did not come back');
        key('End', document.activeElement); await wait(30); if (document.activeElement.closest('.who-sec')?.dataset.sec !== 'Mode' && !document.activeElement.closest('.who-switches, .who-sec')) w.push('End did not reach the last row');
        key('Escape'); await wait(100); if (shown('#who-pop')) w.push('Esc did not close it'); if (document.activeElement !== pill) w.push('focus did not go back to the pill');
        // a click outside closes it
        pill.click(); await wait(250); document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); $('#log').dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); await wait(100); if (shown('#who-pop')) w.push('a click outside did not close it');
        // a pick closes it and drives the real select (and the code reads it)
        const rowOf = (sec, f) => [...document.querySelectorAll('#who-pop .who-sec')].find((x) => x.dataset.sec === sec)?.querySelectorAll('.who-item') && [...[...document.querySelectorAll('#who-pop .who-sec')].find((x) => x.dataset.sec === sec).querySelectorAll('.who-item')].find(f);
        pill.click(); await wait(250); rowOf('Model', (r) => /Sonnet/.test(r.textContent))?.click(); await wait(300);
        if (shown('#who-pop')) w.push('a pick did not close it'); if ($('#model').value !== 'sonnet') w.push('the model select is "' + $('#model').value + '"'); if (!/Sonnet/.test($('#who-model').textContent)) w.push('the pill says "' + $('#who-model').textContent + '"');
        if (!calls().some((c) => c.args[1].model === 'sonnet')) w.push('the model was not saved');
        pill.click(); await wait(250); rowOf('Effort', (r) => /^Low$/.test(r.textContent.trim()))?.click(); await wait(300); if ($('#effort').value !== 'low') w.push('the effort select is "' + $('#effort').value + '"'); if ($('#who-eff').textContent !== 'Low') w.push('the pill says effort "' + $('#who-eff').textContent + '"');
        pill.click(); await wait(250); rowOf('Mode', (r) => /Edit files/.test(r.textContent))?.click(); await wait(300); if ($('#mode').value !== 'edit') w.push('the mode select is "' + $('#mode').value + '"'); if (!/Edit files/.test($('#mode-chip').textContent)) w.push('no mode chip after picking Edit files');
        pill.click(); await wait(250); rowOf('Mode', (r) => /Bypass/.test(r.textContent))?.click(); await wait(300); if (shown('#mode-chip')) w.push('the mode chip stays for the usual mode');
        pill.click(); await wait(250); rowOf('Account', (r) => /work@/.test(r.textContent) === false && /team@/.test(r.textContent))?.click(); await wait(400); if ($('#acct').value !== 'c-team') w.push('the account select is "' + $('#acct').value + '"'); if (!calls().some((c) => c.args[1].accountId === 'c-team')) w.push('the account was not saved');
        // the two switches click the real buttons
        pill.click(); await wait(250); const chromeBefore = $('#chrome').classList.contains('on'); document.querySelector('#who-pop .who-sw[data-sw="chrome"] .who-lab').click(); await wait(200); if ($('#chrome').classList.contains('on') === chromeBefore) w.push('the browser switch row did not toggle');
        $('#speaker').click(); await wait(150); if (!$('#speaker').classList.contains('on')) w.push('read aloud did not turn on'); $('#speaker').click(); await wait(100);
        // Esc: the box is where it was; Enter in the text still sends (a typed word enables send)
        key('Escape'); await wait(100); const box = $('#input'); box.focus(); box.value = 'hello'; box.dispatchEvent(new Event('input', { bubbles: true })); await wait(80); if ($('#go').disabled) w.push('send is off with a word typed');
        box.value = ''; box.dispatchEvent(new Event('input', { bubbles: true })); await pickAccount('c-tc'); bad('COMP', w);
      },
      // the phone: the same bar; the popover is a sheet; every tap target 44 px
      'phone-comp': async () => { await wait(350); await open('claude:long'); await pickAccount('c-tc'); const w = []; barCheck(w); if (shown('#who-pop')) w.push('the sheet is open'); for (const s of ['#who-pill', '#go', '#input']) if (rect(s).height < 43.5) w.push(s + ' is ' + px(rect(s).height) + ' px tall'); bad('PHONE-COMP', w); },
      'phone-comp-picker': async () => { await wait(350); await open('claude:long'); await pickAccount('c-tc'); $('#who-pill').click(); await wait(450); const w = []; barCheck(w); popCheck(w); if (!shown('#who-scrim')) w.push('no scrim behind the sheet'); bad('PHONE-COMP', w); },
    });
  }

  // ---------- round 2, the LIST: folder names switch, official logos, the filter's logo (Dec 21, 2026): its states go here (builder: r2-side) ----------
  // Each state checks itself and logs "LIST2-CHECK FAILED: ..." (the gallery counts that as a problem).
  {
    const bad = (list) => { if (list.length) console.error('LIST2-CHECK FAILED: ' + list.join('; ')); };
    const vis = (sel) => { const n = $(sel); return !!(n && !n.hidden && n.getClientRects().length); };
    const sx = (k) => sessions.find((x) => x.key === k);
    const cs = (n, p, pe) => getComputedStyle(n, pe)[p];
    const isPhoneNow = () => document.documentElement.classList.contains('phone');
    const reorg = () => emit('org', JSON.parse(JSON.stringify(org)));
    const rgb = (c) => { const t = document.createElement('span'); t.style.color = c; document.body.append(t); const v = getComputedStyle(t).color; t.remove(); return v; };
    const within = (root, w, what) => { const r = root.getBoundingClientRect(); for (const n of root.querySelectorAll('*')) { if (n.matches('.pick')) continue; const b = n.getBoundingClientRect(); if (!b.width) continue; if (b.right > r.right + 1 || b.left < r.left - 1) { w.push(what + ': ' + (n.className.baseVal ?? n.className) + ' sticks out'); break; } } };
    // every kind of card: a long title, working, done, a question waiting, a limit, a worktree branch, a draft, helpers, a star, an archived file; every engine
    const setCards2 = () => {
      org.pinOrder = []; org.folders = []; org.meta = { 'claude:long': { star: true }, 'claude:emoji': { star: true }, 'codex:g2': { star: true } };
      Object.assign(sx('claude:team'), { asking: true, askKind: 'question' }); Object.assign(sx('claude:err'), { limited: true });
      sx('claude:longword').wt = wtOf('browser-reconnect-window-auto-fill-1a2b3c'); sx('claude:pin1').wt = wtOf('status-page-v5-9f8e7d', true);
      sx('claude:long').agents = 2; sx('codex:arch').archivedFile = true;
      sx('claude:u1').title = 'A very long title that has to stay on one line however wide the sidebar is made, with a PR #1270 at the end';
      try { localStorage.setItem('tm-draft:claude:u1', 'ask Dana whether the profile numbers are final'); } catch { /* storage off */ }
      emit('sessions', sessions); reorg();
    };
    // the logo of one mark: a mask from a data URI, a flat colour, 12 to 14 px high, no box and no border (mixed: two logos, checked on its two pseudo elements)
    const markCheck = (n, w, what) => {
      const eng = ['claude', 'codex', 'antigravity', 'mixed', 'dot'].find((e) => n.classList.contains(e)); if (!eng) return;
      const r = n.getBoundingClientRect(); if (!r.width) return;
      if (r.height < 11.5 || r.height > 18.5) w.push(what + ' ' + eng + ' mark is ' + Math.round(r.height) + ' px high');
      if (cs(n, 'borderTopWidth') !== '0px') w.push(what + ' ' + eng + ' mark has a border');
      const masks = eng === 'mixed' ? [cs(n, 'webkitMaskImage', '::before'), cs(n, 'webkitMaskImage', '::after')] : [cs(n, 'webkitMaskImage')];
      if (!masks.every((m) => /^url\("data:image\/svg\+xml,/.test(m))) w.push(what + ' ' + eng + ' mark has no logo mask: ' + masks.join(' | ').slice(0, 40));
      const want = { claude: 'rgb(217, 119, 87)', antigravity: 'rgb(142, 117, 178)', codex: rgb('var(--fg)'), dot: rgb('var(--fg)') }[eng];
      if (want && cs(n, 'backgroundColor') !== want) w.push(what + ' ' + eng + ' mark is ' + cs(n, 'backgroundColor') + ', want ' + want);
      if (eng === 'mixed') { if (cs(n, 'backgroundColor', '::before') !== 'rgb(217, 119, 87)') w.push(what + ' mixed mark: Claude half is ' + cs(n, 'backgroundColor', '::before')); if (cs(n, 'backgroundColor', '::after') !== rgb('var(--fg)')) w.push(what + ' mixed mark: OpenAI half is ' + cs(n, 'backgroundColor', '::after')); }
    };
    const allMarks = (w, what, root = document) => { const ms = [...root.querySelectorAll('.emark')].filter((n) => n.getClientRects().length); for (const n of ms) markCheck(n, w, what); return ms; };
    const rows = () => [...document.querySelectorAll('#chats .chat')];
    // a card with the folder line gone: only a title line (title, status or time, then the logo) and a branch / helpers line when it has one
    const namesOffCheck = (w, compact) => {
      const rs = rows(); if (!rs.length) { w.push('no cards'); return rs; }
      if (document.querySelectorAll('#chats .proj, #chats .mono').length) w.push('a folder name or badge is still in the list');
      if ($('#chats').scrollWidth > $('#chats').clientWidth + 1) w.push('the list scrolls sideways');
      for (const r of rs) {
        const name = '"' + (r.querySelector('.tt')?.textContent || '').slice(0, 22) + '"';
        within(r, w, 'card ' + name);
        const tt = r.querySelector('.tt'); if (!tt || tt.getBoundingClientRect().height > 23) w.push('a title takes more than one line: ' + name);
        const mk = r.querySelector('.emark'); const right = r.querySelector('.right');
        if (!mk || !mk.getClientRects().length) { w.push('no logo on ' + name); continue; }
        const rt = tt.getBoundingClientRect(); const rm = mk.getBoundingClientRect(); const rr = right.getBoundingClientRect();
        if (!compact) { // the compact list keeps today's order: logo, title, status
          if (rr.left < rt.right - 1 && rr.width) w.push('the status overlaps the title on ' + name);
          if (rm.left < rr.right - 0.5 && rr.width) w.push('the logo is not after the status on ' + name);
          if (Math.abs((rm.top + rm.height / 2) - (rt.top + rt.height / 2)) > 3) w.push('the logo is not level with the title on ' + name);
        }
        if (!compact) {
          const h = r.getBoundingClientRect().height; const has3 = !!r.querySelector('.c3');
          if (!has3 && h > (isPhoneNow() ? 60 : 40)) w.push('a title-only card is ' + Math.round(h) + ' px tall: ' + name);
          if (has3 && h > (isPhoneNow() ? 84 : 62)) w.push('a card with a branch line is ' + Math.round(h) + ' px tall: ' + name);
          if (r.querySelector('.c1')) w.push('a folder line is still in ' + name);
        } else if (Math.round(r.getBoundingClientRect().height) !== 32) w.push('a compact row is ' + Math.round(r.getBoundingClientRect().height) + ' px tall: ' + name);
      }
      return rs;
    };
    const need = (w, sel, what) => { if (!document.querySelector('#chats .chat ' + sel)) w.push('no card shows ' + what); };
    const needAll = (w) => { need(w, '.eq', 'the working bars'); need(w, '.done-dot', 'the done dot'); need(w, '.ask-dot, .need-why', 'a question or a limit'); need(w, '.draft-mark', 'Draft'); need(w, '.wt-tag', 'a worktree branch'); need(w, '.ag-mark', 'helper agents'); need(w, '.star', 'a star'); };
    const turnNamesOff = async (viaMenu) => { // through the real settings switch on the desktop
      if (viaMenu) {
        $('#settings-btn').click(); await wait(250);
        const item = [...document.querySelectorAll('.cm [role="menuitemcheckbox"]')].find((i) => /Folder names/.test(i.textContent));
        if (!item) return 'no "Folder names" in the settings menu'; if (item.getAttribute('aria-checked') !== 'true') return 'Folder names is not on at first';
        item.click(); await wait(500);
      } else { org.folderNames = false; reorg(); await wait(400); }
      return '';
    };
    const pickFilter = async (f) => { $('#filter-btn').click(); await wait(250); $('#filter [data-f="' + f + '"]').click(); await wait(350); };
    const filterCase = async (f, eng, glyph, want) => {
      setCards2(); await wait(250); const w = []; const btn = $('#filter-btn');
      if (btn.querySelector('.f-brand') || btn.classList.contains('has')) w.push('the button shows a filter with All on');
      if (btn.getAttribute('aria-label') !== 'Filter the chats') w.push('aria-label with All: ' + btn.getAttribute('aria-label'));
      await pickFilter(f);
      const mk = btn.querySelector('.f-brand');
      if (!mk || !mk.getClientRects().length) w.push('the button shows no mark');
      else if (eng) { if (!mk.classList.contains(eng)) w.push('the button mark is ' + mk.className); markCheck(mk, w, 'the filter button'); const r = mk.getBoundingClientRect(); if (Math.abs(r.width - 16) > 0.6) w.push('button logo is ' + r.width + ' px wide'); }
      else if (!mk.querySelector('svg') || mk.getBoundingClientRect().width < 14) w.push('the button shows no ' + glyph + ' icon');
      if (btn.querySelector('.s-dot').getClientRects().length) w.push('the dot shows beside the logo');
      if (btn.querySelector('[data-sicon]').getClientRects().length) w.push('the plain filter icon shows beside the mark');
      if (!/Filter the chats/.test(btn.title) || !btn.title.includes(want) || btn.getAttribute('aria-label') !== btn.title) w.push('tooltip / aria-label: ' + btn.title + ' / ' + btn.getAttribute('aria-label'));
      const rs = rows(); if (!rs.length) w.push('the list is empty');
      const wrong = rs.filter((r) => { const s = sx(r.dataset.key); return f === 'star' ? !((org.meta[s.key] || {}).star || s.starred) : !(s.engine === f || (s.engine === 'mixed' && (s.engines || []).includes(f))); });
      if (wrong.length) w.push('the list shows other chats: ' + wrong.map((r) => r.dataset.key).join(','));
      const bw = btn.getBoundingClientRect(); if (bw.width < 27.5 || (isPhoneNow() ? bw.width < 43.5 : false)) w.push('the filter button is ' + bw.width + ' px wide');
      btn.click(); await wait(300); // the popover open for the picture: the logo on the button, the rows with theirs
      const pop = $('#filter-pop'); if (!vis('#filter-pop')) w.push('the popover did not open');
      else {
        for (const id of ['claude', 'codex', 'antigravity']) { const e = $('#filter [data-f="' + id + '"] .emark'); if (!e) w.push('no logo in the ' + id + ' row'); }
        for (const id of ['star', 'archived']) if (!$('#filter [data-f="' + id + '"] .ic')) w.push('no icon in the ' + id + ' row');
        allMarks(w, 'filter row', pop);
        if ($('#filter [data-f="' + f + '"]').getAttribute('class') && !$('#filter [data-f="' + f + '"]').classList.contains('on')) w.push('the chosen filter is not marked in the popover');
        const r = pop.getBoundingClientRect(); if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) w.push('the popover leaves the window');
      }
      return w;
    };
    Object.assign(STEPS, {
      // Folder names off, switched through the real settings menu: the list before and after
      'list2-names-off': async () => {
        setCards2(); await wait(300); const w = [];
        if (!document.querySelector('#chats .proj')) w.push('names are not shown at first (the default is on)');
        const err = await turnNamesOff(true); if (err) { bad([err]); return; }
        namesOffCheck(w, false); needAll(w); allMarks(w, 'a card');
        const longT = rows().find((r) => /A very long title/.test(r.textContent)); if (!longT) w.push('the long title is missing'); else if (longT.querySelector('.tt').scrollWidth <= longT.querySelector('.tt').clientWidth) w.push('the long title is not cut with an ellipsis');
        if (!(await new Promise((res) => { document.documentElement.classList.contains('compact-list') ? res(false) : res(true); }))) w.push('the list is compact');
        bad(w);
      },
      'list2-names-off-compact': async () => {
        setCards2(); org.compactList = true; org.folderNames = false; reorg(); await wait(500); const w = [];
        namesOffCheck(w, true); allMarks(w, 'a row');
        for (const sel of ['.eq', '.done-dot', '.draft-mark', '.ag-mark', '.star', '.wt-tag', '.need-why']) need(w, sel, sel);
        bad(w);
      },
      // names on again: the card is exactly what it was (folder line, then title)
      'list2-names-on': async () => {
        setCards2(); await wait(300); const w = []; org.folderNames = false; reorg(); await wait(300); org.folderNames = true; reorg(); await wait(400);
        const rs = rows(); if (!rs.length || rs.some((r) => !r.querySelector('.c1 .proj') || !r.querySelector('.c1 .mono'))) w.push('not every card has its folder line back');
        for (const r of rs) { const kids = [...r.querySelector('.c2').children].map((c) => c.className.split(' ')[0]); if (kids[0] !== 'emark' || kids[1] !== 'tt' || kids.length !== 2) w.push('the title line changed: ' + kids.join(',')); }
        allMarks(w, 'a card'); bad(w);
      },
      'list2-filter-claude': async () => { bad(await filterCase('claude', 'claude', null, 'Claude')); },
      'list2-filter-codex': async () => { bad(await filterCase('codex', 'codex', null, 'Codex')); },
      'list2-filter-gemini': async () => { bad(await filterCase('antigravity', 'antigravity', null, 'Gemini')); },
      'list2-filter-star': async () => { bad(await filterCase('star', null, 'starFill', 'Starred')); },
      // every engine's logo in the cards (Claude, Codex, Gemini, a mixed chat, a Dot) and in the heading of the multi-select menu
      'list2-logos': async () => {
        setCards2(); await wait(300); const w = [];
        const have = new Set(rows().map((r) => r.querySelector('.emark')?.className.replace('emark ', '')));
        for (const e of ['claude', 'codex', 'antigravity', 'mixed', 'dot']) if (!have.has(e)) w.push('no card with a ' + e + ' mark');
        const ms = allMarks(w, 'a card'); if (ms.length < 8) w.push('only ' + ms.length + ' marks');
        $('#filter-btn').click(); await wait(300); allMarks(w, 'filter row', $('#filter-pop'));
        bad(w);
      },
      // the same marks at 56 px: the shapes (Claude's spark, OpenAI's knot, Gemini's four-point star) can be read in the picture
      'list2-logos-big': async () => {
        await wait(300); const w = []; const box = document.createElement('div');
        box.style.cssText = 'position:fixed;left:24px;top:24px;right:24px;z-index:9999;display:flex;gap:28px;align-items:center;padding:24px;border-radius:12px;background:var(--raise);border:1px solid var(--line-2)';
        for (const e of ['claude', 'codex', 'antigravity', 'mixed', 'dot']) { const m = document.createElement('span'); m.className = 'emark ' + e; m.style.cssText = e === 'mixed' ? 'zoom:4' : 'width:56px;height:56px'; box.append(m); }
        document.body.append(box); await wait(100);
        for (const m of box.querySelectorAll('.emark')) { if (m.classList.contains('mixed')) continue; if (cs(m, 'webkitMaskImage') === 'none') w.push('a big mark has no mask'); }
        bad(w);
      },
      // the phone: names off at 360, 390 and 412
      'phone-list2-names-off': async () => {
        setCards2(); await wait(300); const w = []; if (!isPhoneNow()) w.push('not in phone mode');
        org.folderNames = false; reorg(); await wait(400);
        namesOffCheck(w, false); allMarks(w, 'a card');
        for (const r of rows()) { const h = r.getBoundingClientRect().height; if (h < 47.5) { w.push('a card is only ' + Math.round(h) + ' px tall to tap'); break; } }
        if (document.documentElement.scrollWidth > innerWidth + 1) w.push('the page scrolls sideways');
        bad(w);
      },
      // the phone's own settings sheet has the switch: Hide folder names takes the folder line off the cards, Show brings it back
      'phone-list2-settings': async () => {
        setCards2(); await wait(300); const w = []; if (!isPhoneNow()) w.push('not in phone mode');
        if (!document.querySelector('#chats .proj')) w.push('names are not shown at first');
        $('#phone-more').click(); await wait(500);
        const sw = [...document.querySelectorAll('[aria-label="Folder names on the chat cards"] button')]; if (sw.length !== 2) { bad(['the phone settings have no Folder names choice (' + sw.length + ')']); return; }
        for (const b of sw) if (b.getBoundingClientRect().height < 43.5) w.push('a choice is only ' + Math.round(b.getBoundingClientRect().height) + ' px to tap');
        if (sw[0].getAttribute('aria-checked') !== 'true') w.push('Show is not the chosen one at first');
        sw[1].click(); await wait(500);
        if (sw[1].getAttribute('aria-checked') !== 'true') w.push('Hide is not marked after the tap');
        if (org.folderNames !== false) w.push('the choice did not reach the app (org.folderNames=' + org.folderNames + ')');
        if (document.querySelectorAll('#chats .proj').length) w.push('the cards still show folder names behind the sheet');
        bad(w);
      },
      'phone-list2-filter': async () => {
        const w = await filterCase('claude', 'claude', null, 'Claude'); if (!isPhoneNow()) w.push('not in phone mode');
        for (const b of document.querySelectorAll('#filter [data-f]')) if (b.getBoundingClientRect().height < 47.5) { w.push('a filter row is ' + Math.round(b.getBoundingClientRect().height) + ' px'); break; }
        bad(w);
      },
    });
  }

  // ---------- round 2, the MESSAGE BOX: "/" anywhere, each engine's own commands (Dec 21, 2026): its states go here (builder: r2-composer) ----------
  {
    // The "/" menu: anywhere in the text, one list per engine. Every state checks itself and logs "SLASH2-CHECK FAILED: ...".
    const bad = (list) => { if (list.length) console.error('SLASH2-CHECK FAILED: ' + list.join('; ')); };
    const shown = (sel) => { const n = $(sel); return !!(n && !n.hidden && n.getClientRects().length); };
    const open = async (key) => { $('#chats .chat[data-key="' + key + '"]')?.click(); await wait(450); };
    const rows = () => [...document.querySelectorAll('#slash .slash-item')];
    const names = () => rows().map((r) => r.querySelector('.slash-name').textContent);
    const kinds = () => rows().map((r) => r.querySelector('.slash-kind').textContent);
    const fresh = async (key) => { await wait(350); await open(key); const b = $('#input'); b.value = ''; b.dispatchEvent(new Event('input', { bubbles: true })); return b; };
    const key = (b, k) => { b.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); };
    const type = async (b, text, caret) => { b.value = text; const c = caret == null ? text.length : caret; b.setSelectionRange(c, c); b.dispatchEvent(new Event('input', { bubbles: true })); await wait(130); };
    const insideBox = (w) => {
      const m = $('#slash').getBoundingClientRect(); const c = $('#composer').getBoundingClientRect();
      if (m.left < c.left - 1 || m.right > c.right + 1) w.push('the menu leaves the box: ' + Math.round(m.left) + '..' + Math.round(m.right) + ' vs ' + Math.round(c.left) + '..' + Math.round(c.right));
      if (m.top < 0) w.push('the menu leaves the top of the window');
      for (const n of document.querySelectorAll('#slash .slash-name, #slash .slash-desc, #slash .slash-note')) { const r = n.getBoundingClientRect(); if (r.width && r.right > m.right + 1) w.push('"' + n.textContent.slice(0, 30) + '" leaves the menu'); }
    };
    const phoneNow = () => document.documentElement.classList.contains('phone');
    const tall = (w) => { if (!phoneNow()) return; for (const r of rows()) if (r.getBoundingClientRect().height < 43.5) w.push('a row is ' + Math.round(r.getBoundingClientRect().height) + ' px tall'); };
    Object.assign(STEPS, {
      'slash2-mid': async () => { // Claude, "/" in the middle of a message: skills only, and the words around the pick stay
        const b = await fresh('claude:long'); const w = [];
        await type(b, 'check /un then deploy', 9);
        if (!shown('#slash')) w.push('no menu for a "/" in the middle'); else {
          if (kinds().some((k) => k !== 'skill')) w.push('a command is listed in the middle of a message: ' + names().join(','));
          if (!names().includes('/unslop-ui')) w.push('the skill is not listed: ' + names().join(','));
          if (!/only works at the start of a message/.test($('#slash .slash-note')?.textContent || '')) w.push('no note about commands that run only at the start');
        }
        key(b, 'Enter'); await wait(100);
        if (b.value !== 'check /unslop-ui then deploy') w.push('the pick left "' + b.value + '"');
        if (b.selectionStart !== 'check /unslop-ui '.length) w.push('the caret is at ' + b.selectionStart);
        if (shown('#slash')) w.push('the menu stayed open after the pick');
        await type(b, 'please run the review and then /un');
        if (!shown('#slash')) w.push('the menu did not open at the end of a message'); insideBox(w); bad(w);
      },
      'slash2-start': async () => { // Claude, at the start: skills and commands
        const b = await fresh('claude:long'); const w = []; await type(b, '/un');
        if (!shown('#slash')) w.push('no menu at the start'); else {
          if (!kinds().includes('skill') || !kinds().includes('command')) w.push('at the start both skills and commands are listed, got: ' + kinds().join(','));
          if ($('#slash .slash-note')) w.push('a note shows at the start');
        }
        key(b, 'Escape'); await wait(60); if (shown('#slash')) w.push('Esc did not close it');
        await type(b, '/un'); insideBox(w); bad(w);
      },
      'slash2-codex': async () => { // Codex: its skills ($name) and custom prompts (/prompts:name)
        const b = await fresh('codex:mail'); const w = [];
        if (!/\/ for skills and prompts/.test(b.placeholder)) w.push('the empty box does not say what works: "' + b.placeholder + '"');
        await type(b, '/');
        if (!shown('#slash')) w.push('no Codex menu'); else {
          if (names().some((n) => !/^(\$|\/prompts:)/.test(n))) w.push('a name is not written the way Codex takes it: ' + names().join(','));
          if (!kinds().includes('skill') || !kinds().includes('prompt')) w.push('skills and prompts are both expected: ' + kinds().join(','));
          if (names().some((n) => /unslop|reviewer/.test(n))) w.push("Claude's skills are listed in a Codex chat");
        }
        await type(b, 'then /');
        if (names().some((n) => /^\/prompts:/.test(n))) w.push('a prompt is listed in the middle of a message');
        if (!/at the start of a message/.test($('#slash .slash-note')?.textContent || '')) w.push('no note about prompts');
        await type(b, '/'); insideBox(w); bad(w);
      },
      'slash2-codex-expand': async () => { // a Codex prompt line: the full text it will be sent as is shown above the box
        const b = await fresh('codex:mail'); const w = [];
        await type(b, '/prompts:draftpr "the login page" FILE=src/login.js');
        const n = $('#slash-expand');
        if (!n || n.hidden) w.push('no preview of what will be sent'); else {
          if (!/Draft a pull request description for src\/login\.js\. Notes: "the login page" FILE=src\/login\.js/.test(n.textContent)) w.push('the preview says: ' + n.textContent);
          const r = n.getBoundingClientRect(); const c = $('#composer').getBoundingClientRect(); if (r.right > c.right + 1 || r.left < c.left - 1) w.push('the preview leaves the box');
        }
        await type(b, '/prompts:draftpr only the words');
        if (!$('#slash-expand').classList.contains('bad') || !/FILE=/.test($('#slash-expand').textContent)) w.push('a prompt missing its FILE is not flagged: ' + $('#slash-expand').textContent);
        await type(b, '/prompts:draftpr "the login page" FILE=src/login.js'); bad(w);
      },
      'slash2-gemini': async () => { // Gemini: its skills, written as a plain sentence
        const b = await fresh('antigravity:voice'); const w = [];
        if (!/\/ for skills/.test(b.placeholder)) w.push('the empty box does not say what works: "' + b.placeholder + '"');
        await type(b, 'please /');
        if (!shown('#slash')) w.push('no Gemini menu'); else {
          if (kinds().some((k) => k !== 'skill')) w.push('only skills are expected: ' + kinds().join(','));
          if (names().some((n) => /^[\/$]/.test(n))) w.push('a name has a slash or dollar the Gemini box does not use: ' + names().join(','));
          if (names().some((n) => /unslop|draftpr/.test(n))) w.push("another engine's items are listed: " + names().join(','));
        }
        key(b, 'Enter'); await wait(100);
        if (!/^please use the [\w-]+ skill $/.test(b.value)) w.push('the pick wrote "' + b.value + '"');
        await type(b, '/'); insideBox(w); bad(w);
      },
      'slash2-none': async () => { // nothing matches
        const b = await fresh('claude:long'); const w = []; await type(b, 'see /zzqx');
        if (!shown('#slash') || rows().length || !/No skill or command matches/.test($('#slash').textContent)) w.push('the empty menu says: ' + $('#slash').textContent);
        key(b, 'Escape'); await wait(60); if (shown('#slash')) w.push('Esc did not close the empty menu'); await type(b, 'see /zzqx');
        insideBox(w); bad(w);
      },
      'slash2-long': async () => { // a very long name and description stay inside the menu
        const b = await fresh('claude:long'); const w = []; await type(b, 'check /incident');
        if (!rows().length) w.push('the long skill is not listed'); insideBox(w); tall(w); bad(w);
      },
      'phone-slash2': async () => { // the phone: a "/" in the middle, big rows, inside the screen
        const b = await fresh('claude:long'); const w = []; await type(b, 'please use /un');
        if (!shown('#slash')) w.push('no menu on the phone'); const m = $('#slash').getBoundingClientRect(); if (m.right > innerWidth + 0.5 || m.left < -0.5) w.push('the menu leaves the screen'); insideBox(w); tall(w); bad(w);
      },
      'phone-slash2-codex': async () => { // the phone, a Codex chat
        const b = await fresh('codex:mail'); const w = []; await type(b, '/');
        if (!shown('#slash') || !rows().length) w.push('no Codex menu on the phone'); const m = $('#slash').getBoundingClientRect(); if (m.right > innerWidth + 0.5 || m.left < -0.5) w.push('the menu leaves the screen'); insideBox(w); tall(w); bad(w);
      },
    });
  }

  // ---------- round 2, SYNC with the CLIs: rewind and deleted messages (Dec 21, 2026): its states go here (builder: r2-sync) ----------
  // The dialog of "Rewind to here" with both kinds of "chat" (this chat goes back / a fork), and a window told by the hub that the chat
  // was rewound somewhere else (the follow loop sends the view again). Each state checks itself and logs "SYNC2-CHECK FAILED: ...".
  {
    const bad = (list) => { if (list.length) console.error('SYNC2-CHECK FAILED: ' + list.join('; ')); };
    const q = (s) => document.querySelector(s); const KEY = 'claude:long';
    const shown = (sel) => { const n = q(sel); return !!(n && !n.hidden && n.getClientRects().length); };
    const choice = (what) => q('#cpdlg .cp-choice[data-what="' + what + '"]');
    const isPhone = () => document.documentElement.classList.contains('phone');
    const btns = () => [...document.querySelectorAll('#log .user-wrap .cp-btn')];
    const openChat = async () => { q('#chats .chat[data-key="' + KEY + '"]')?.click(); await wait(550); };
    const fits = (w) => { const d = q('#cpdlg .dialog'); if (!d) { w.push('no dialog'); return; } const r = d.getBoundingClientRect(); if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.top < -0.5 || r.bottom > innerHeight + 0.5) w.push('the dialog leaves the window (' + Math.round(r.top) + '..' + Math.round(r.bottom) + ' of ' + innerHeight + ')'); if (d.scrollWidth > d.clientWidth + 1) w.push('the dialog scrolls sideways'); for (const c of document.querySelectorAll('#cpdlg .cp-choice')) { if (c.scrollWidth > c.clientWidth + 1) w.push(c.dataset.what + ' overflows its box'); } };
    const tall = (w) => { if (!isPhone()) return; for (const b of document.querySelectorAll('#cpdlg .cp-choice, #cpdlg .cp-cancel')) { if (b.getClientRects().length && b.getBoundingClientRect().height < 43.5) w.push((b.dataset.what || b.className) + ' is ' + Math.round(b.getBoundingClientRect().height) + ' px tall'); } };
    const dlg = async (refused) => { const cp = window.__cp; cp.calls.length = 0; cp.redo = null; cp.filesWhy = null; cp.fail = null; cp.chatWhy = refused ? 'This chat is working right now. Stop it, or wait for it to finish, then rewind it.' : null; cp.forkWhy = null; await openChat(); btns()[1].click(); await wait(350); };
    Object.assign(STEPS, {
      'sync-rewind-dialog': async () => {
        await dlg(false); const w = [];
        const want = ['files', 'chat', 'both', 'fork', 'forkboth']; const got = [...document.querySelectorAll('#cpdlg .cp-choice')].map((b) => b.dataset.what);
        if (got.join() !== want.join()) w.push('choices are ' + got.join() + ', want ' + want.join());
        const t = (x) => (choice(x) ? choice(x).textContent : '');
        if (!/gone here and in the terminal/.test(t('chat'))) w.push('Chat does not say the later messages are gone here and in the terminal: "' + t('chat') + '"');
        if (!/Fork from here/.test(t('fork')) || !/new chat without the later messages/.test(t('fork')) || !/original stays as it is/.test(t('fork'))) w.push('Fork does not say a new chat and the original stays: "' + t('fork') + '"');
        for (const x of want) if (choice(x) && choice(x).disabled) w.push(x + ' is off');
        fits(w); tall(w); bad(w);
      },
      'sync-rewind-refused': async () => {
        await dlg(true); const w = [];
        if (!choice('chat').disabled || !choice('both').disabled) w.push('Chat and Both are not off while the chat works');
        if (!/working right now/.test(choice('chat').textContent)) w.push('no reason on Chat');
        if (choice('fork').disabled || choice('forkboth').disabled) w.push('Fork is off though only Chat is refused');
        if (choice('files').disabled) w.push('Files is off'); fits(w); tall(w); bad(w);
      },
      'sync-rewind-click': async () => {
        await dlg(false); const w = []; const cp = window.__cp;
        choice('chat').click(); await wait(600);
        if (cp.calls.map((c) => c.join()).join('|') !== 'rewind,2,chat') w.push('Chat asked: ' + JSON.stringify(cp.calls)); if (shown('#cpdlg')) w.push('the dialog stayed after Chat');
        const toast = document.body.textContent; if (!/Took the chat back to before that message/.test(toast)) w.push('no toast saying the chat went back'); if (/Forked/.test(document.querySelector('.toast, #toast')?.textContent || '')) w.push('Chat said it forked');
        cp.calls.length = 0; cp.redo = null; btns()[1].click(); await wait(350); choice('fork').click(); await wait(600);
        if (cp.calls.map((c) => c.join()).join('|') !== 'rewind,2,fork') w.push('Fork asked: ' + JSON.stringify(cp.calls)); bad(w);
      },
      'sync-cli-rewound': async () => {
        await openChat(); const w = []; const log = () => q('#log').textContent;
        const send = (items) => emit('view', { key: KEY, engine: 'claude', cwd: HOME + '/code/app', title: 'Rewound in the terminal', items: items.slice(), more: false });
        send([...kept, ...gone]); await wait(400);
        if (!/rewound-away message/.test(log()) || !/kept message/.test(log())) w.push('the chat with all four messages did not show them');
        // the hub tells the window the chat was rewound in the terminal: the same chat again, with the later messages gone
        send(kept); await wait(400);
        if (/rewound-away/.test(log())) w.push('what was rewound away is still shown'); if (!/kept message/.test(log()) || !/A kept answer/.test(log())) w.push('the kept messages are gone');
        if (/Remember the word|Make the UI feel designed/.test(log())) w.push('the old chat is still under the new one');
        bad(w);
      },
    });
    Object.assign(STEPS, { 'phone-sync-rewind-dialog': async () => { await STEPS['sync-rewind-dialog'](); }, 'phone-sync-rewind-refused': async () => { await STEPS['sync-rewind-refused'](); }, 'phone-sync-cli-rewound': async () => { await STEPS['sync-cli-rewound'](); } });
    // a made-up chat: three exchanges, then the hub sends the chat again with the last two gone (what a rewind in the terminal does)
    const t0 = now - 90 * MIN;
    const kept = [{ role: 'user', text: 'First: a kept message', ts: new Date(t0).toISOString() }, { role: 'assistant', text: 'A kept answer.', ts: new Date(t0 + 1000).toISOString(), model: 'claude-opus-5-5' }];
    const gone = [{ role: 'user', text: 'Second: a rewound-away message', ts: new Date(t0 + 60000).toISOString() }, { role: 'assistant', text: 'A rewound-away answer.', ts: new Date(t0 + 61000).toISOString(), model: 'claude-opus-5-5' }];
  }

  // ---------- messages when you are away (Dec 18, 2026): Telegram and the phone's push, and the pairing check ----------
  {
    const bad = (name, list) => { if (list.length) console.error(name + '-CHECK FAILED: ' + list.join('; ')); };
    const shown = (sel) => { const n = document.querySelector(sel); return !!(n && !n.hidden && n.getClientRects().length); };
    const q = (s) => document.querySelector(s);
    const BOT = '@tasmeer_multi_bot'; const CODE = 'K7PX2M9Q';
    const S = {
      off: { state: 'off' },
      token: { state: 'token', bot: BOT }, expired: { state: 'expired', bot: BOT },
      waiting: () => ({ state: 'waiting', bot: BOT, code: CODE, command: '/start ' + CODE, expiresAt: Date.now() + 8 * 60e3 + 24e3 }),
      linked: { state: 'linked', bot: BOT, chat: 'Tasmeer Jamali', linkedAt: Date.now() - 3 * 3600e3 },
      blocked: { state: 'linked', bot: BOT, chat: 'Tasmeer Jamali', error: 'The bot cannot message you. Open the chat with the bot in Telegram and press Start, or unblock it.' },
      long: { state: 'linked', bot: '@a_very_long_bot_name_that_goes_on_and_on_bot', chat: 'Tasmeer Jamali-Khan of the Karachi Office and Friends Group Chat', error: 'This bot has a webhook set or is read by another program. Remove that, then try again. ' + 'More words to make this line long. '.repeat(3) },
    };
    let cur = { telegram: S.off, canPush: true }; const calls = []; window.__reachCalls = calls;
    const set = (t) => { cur = { telegram: typeof t === 'function' ? t() : t, canPush: true }; emit('reach', cur); return cur; };
    Object.assign(window.multi, {
      reachStatus: async () => cur,
      telegramToken: async (t) => { calls.push(['token', t]); if (!/^\d{5,15}:[A-Za-z0-9_-]{30,}$/.test(String(t))) return { error: 'That does not look like a bot token. It looks like 123456789:ABC... and BotFather sends it when you make the bot.' }; return set(S.waiting); },
      telegramLink: async () => { calls.push(['link']); return set(S.waiting); },
      telegramUnlink: async () => { calls.push(['unlink']); return set(S.token); },
      telegramForget: async () => { calls.push(['forget']); return set(S.off); },
      telegramTest: async () => { calls.push(['test']); return { ok: true }; },
      onReach: on('reach'),
    });
    let pushNow = 'off'; const pushCalls = [];
    if (phone) window.multi.push = { state: async () => pushNow, enable: async () => { pushCalls.push('on'); pushNow = 'on'; return { ok: true }; }, disable: async () => { pushCalls.push('off'); pushNow = 'off'; return { ok: true }; } };
    const open = async (t, p) => { if (p) pushNow = p; set(t); await window.openReach(); await wait(250); };
    const word = (sel) => (q(sel) || {}).textContent || '';
    const inside = (w) => {
      const d = q('#reachdlg .dialog').getBoundingClientRect();
      if (d.left < -0.5 || d.right > innerWidth + 0.5 || d.top < -0.5 || d.bottom > innerHeight + 0.5) w.push('the dialog leaves the window: ' + [d.left, d.top, d.right, d.bottom].map(Math.round));
      for (const n of document.querySelectorAll('#reachdlg .dialog *')) { if (n.closest('.rc-cmd')) continue; if (n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).overflow === 'visible' && n.children.length === 0 && n.clientWidth > 0) w.push('text sticks out of its box: ' + (n.className || n.tagName)); }
    };
    const small = (w) => { if (!phone) return; for (const b of document.querySelectorAll('#reachdlg button, #reachdlg input')) { const r = b.getBoundingClientRect(); if (r.height < 43.5 && r.width > 0) w.push('"' + (b.textContent || b.placeholder) + '" is ' + Math.round(r.height) + ' px tall'); } };
    const base = (name, t, words, p) => async () => {
      await open(t, p); const w = []; if (!shown('#reachdlg')) w.push('the dialog is not open');
      const got = word('#reachdlg .rc-sec .rc-state'); if (words && !words.test(got)) w.push('the first section says "' + got + '"');
      inside(w); small(w); bad(name, w);
    };
    const E = { off: /^Telegram is not set up\.$/, token: /^Your bot @tasmeer_multi_bot is ready, but it is not linked to your chat yet\.$/, waiting: /^Waiting for your message to @tasmeer_multi_bot\.\.\.$/, linked: /^Linked to Tasmeer Jamali through @tasmeer_multi_bot\./ };
    const PUSHW = { off: /^Off\. Turn it on/, on: /^On\. This phone gets a message/, blocked: /^Notifications are blocked/, unsupported: /^This browser cannot get messages/ };
    const pushLine = () => (q('#reachdlg .rc-sec:nth-of-type(2) .rc-state') || {}).textContent || '';
    const press = (label) => [...document.querySelectorAll('#reachdlg button')].find((b) => b.textContent === label);
    Object.assign(STEPS, {
      'reach-off': base('REACH', S.off, E.off),
      'reach-error': async () => { await open(S.off); window.__reach.say('Telegram does not know this token. Copy it again from BotFather.', true); await wait(150); const w = []; if (!/does not know this token/.test(word('#reachdlg .rc-msg'))) w.push('no error shown'); inside(w); bad('REACH', w); },
      'reach-ready': base('REACH', S.token, E.token), 'reach-waiting': base('REACH', S.waiting, E.waiting), 'reach-expired': base('REACH', S.expired, /^The code ran out\./),
      'reach-linked': base('REACH', S.linked, E.linked),
      'reach-blocked': async () => { await base('REACH', S.blocked, E.linked)(); const w = []; if (!/cannot message you/.test(word('#reachdlg .rc-err'))) w.push('the blocked-bot line is missing'); bad('REACH', w); },
      'reach-long': base('REACH', S.long, /^Linked to Tasmeer Jamali-Khan/),
      'reach-menu': async () => { const w = []; if (!shown('#settings-btn')) w.push('no settings button'); q('#settings-btn').click(); await wait(200); const rows = [...document.querySelectorAll('.cm [role^="menuitem"] .cm-lb')].map((x) => x.textContent); if (!rows.includes('Messages when you are away...')) w.push('the menu has: ' + rows.join(' | ')); bad('REACH', w); },
      'reach-test': async () => { // the whole way on the desktop: paste a token, link by /start, test, unlink, remove
        const w = []; await open(S.off);
        const input = q('#rc-token'); if (!input || input.type !== 'password') w.push('the token box is not a password field');
        input.value = 'nope'; q('#reachdlg form').requestSubmit(); await wait(200);
        if (!/does not look like a bot token/.test(word('#reachdlg .rc-msg'))) w.push('a bad token was not explained'); if (q('#rc-token') && q('#rc-token').value) w.push('the typed token stayed in the box');
        q('#rc-token').value = '123456789:AAFakeTokenForTestsOnly_abcdefghijklmnopq'; q('#reachdlg form').requestSubmit(); await wait(250);
        if (!E.waiting.test(word('#reachdlg .rc-state'))) w.push('no waiting state: ' + word('#reachdlg .rc-state')); if (word('#reachdlg .rc-cmd') !== '/start ' + CODE) w.push('the command is "' + word('#reachdlg .rc-cmd') + '"');
        if (document.body.innerHTML.includes('AAFakeToken')) w.push('the token is on the page after it was sent');
        set(S.linked); await wait(200); if (!E.linked.test(word('#reachdlg .rc-state'))) w.push('the dialog did not show the link made from the Telegram side');
        press('Send a test message').click(); await wait(200); if (!calls.some((c) => c[0] === 'test')) w.push('no test message asked'); if (!/Check Telegram/.test(word('#reachdlg .rc-msg'))) w.push('no "Sent" line');
        press('Unlink').click(); await wait(200); if (!E.token.test(word('#reachdlg .rc-state'))) w.push('unlink did not show the ready state');
        press('Link my chat').click(); await wait(200); if (!E.waiting.test(word('#reachdlg .rc-state'))) w.push('link again did not wait');
        press('Remove bot').click(); await wait(200); if (!E.off.test(word('#reachdlg .rc-state'))) w.push('remove did not go back to not set up');
        q('#reachdlg .rc-close').click(); if (shown('#reachdlg')) w.push('Close did not close'); bad('REACH', w);
      },
      // ---- the phone ----
      'phone-reach-off': base('PHONE-REACH', S.off, E.off, 'off'), 'phone-reach-error': async () => { await STEPS['reach-error'](); },
      'phone-reach-waiting': base('PHONE-REACH', S.waiting, E.waiting, 'off'), 'phone-reach-linked': base('PHONE-REACH', S.linked, E.linked, 'on'),
      'phone-reach-push-off': async () => { await base('PHONE-REACH', S.linked, E.linked, 'off')(); const w = []; if (!PUSHW.off.test(pushLine())) w.push('push says "' + pushLine() + '"'); bad('PHONE-REACH', w); },
      'phone-reach-push-on': async () => { await base('PHONE-REACH', S.linked, E.linked, 'on')(); const w = []; if (!PUSHW.on.test(pushLine())) w.push('push says "' + pushLine() + '"'); bad('PHONE-REACH', w); },
      'phone-reach-push-blocked': async () => { await base('PHONE-REACH', S.linked, E.linked, 'blocked')(); const w = []; if (!PUSHW.blocked.test(pushLine())) w.push('push says "' + pushLine() + '"'); if (document.querySelectorAll('#reachdlg .rc-sec:nth-of-type(2) button').length) w.push('a blocked phone has a button that cannot work'); bad('PHONE-REACH', w); },
      'phone-reach-push-unsupported': async () => { await base('PHONE-REACH', S.off, E.off, 'unsupported')(); const w = []; if (!PUSHW.unsupported.test(pushLine())) w.push('push says "' + pushLine() + '"'); bad('PHONE-REACH', w); },
      'phone-reach-long': base('PHONE-REACH', S.long, /^Linked to Tasmeer Jamali-Khan/, 'off'),
      'phone-reach-settings': async () => {
        q('#phone-more').click(); await wait(500); const b = [...document.querySelectorAll('.tm-body button')].find((x) => /Messages when you are away/.test(x.textContent)); const w = [];
        if (!b) w.push('the settings sheet has no Messages button'); else { const r = b.getBoundingClientRect(); if (r.height < 43.5) w.push('the button is ' + r.height + ' px tall'); if (r.right > innerWidth + 0.5) w.push('the button leaves the screen'); }
        bad('PHONE-REACH', w);
      },
      'phone-reach-test': async () => {
        const w = []; q('#phone-more').click(); await wait(450); [...document.querySelectorAll('.tm-body button')].find((x) => /Messages when you are away/.test(x.textContent)).click(); await wait(400);
        if (!shown('#reachdlg')) w.push('the dialog did not open from the sheet'); else { const z = document.elementFromPoint(innerWidth / 2, innerHeight / 2); if (!z || !z.closest('#reachdlg')) w.push('the dialog is under the sheet'); }
        const turn = press('Turn on'); if (!turn) w.push('no Turn on button (push is ' + pushNow + ')'); else { turn.click(); await wait(300); if (!pushCalls.includes('on') || !PUSHW.on.test(pushLine())) w.push('Turn on did not turn it on: ' + pushLine()); }
        const off = press('Turn off'); if (!off) w.push('no Turn off button'); else { off.click(); await wait(300); if (!PUSHW.off.test(pushLine())) w.push('Turn off did not turn it off'); }
        small(w); inside(w); bad('PHONE-REACH', w);
      },
      'phone-pair-check': async () => {
        window.tmUI.pairCheck('482 913', { onCancel() {} }); await wait(300); const w = []; const d = q('.tm-check');
        if (!d || d.textContent !== '482 913') w.push('no digits shown'); else { const r = d.getBoundingClientRect(); if (r.right > innerWidth + 0.5 || r.left < 0) w.push('the digits leave the screen'); }
        if (!/same six digits/.test(word('.tm-pair-card'))) w.push('no instruction'); bad('PHONE-PAIR', w);
      },
      'phone-pair-check-test': async () => {
        const w = []; let cancelled = 0; window.tmUI.pairCheck('482 913', { onCancel() { cancelled += 1; } }); window.tmUI.pairCheck('482 913'); await wait(200);
        if (document.querySelectorAll('.tm-check').length !== 1) w.push('shown twice'); const c = [...document.querySelectorAll('.tm-pair-card button')].find((b) => b.textContent === 'Cancel');
        if (!c) w.push('no Cancel'); else { if (c.getBoundingClientRect().height < 43.5) w.push('Cancel is small'); c.click(); } await wait(300);
        if (cancelled !== 1) w.push('Cancel was not told'); if (document.querySelector('.tm-check')) w.push('the check stayed after Cancel'); bad('PHONE-PAIR', w);
      },
    });
  }
  // ---------- checkpoints and rewind (Dec 18, 2026): "Rewind to here", its dialog, the redo strip, the setting ----------
  // Made-up data in this page only (window.__cp keeps what the window asked for). Every state checks itself and logs "<NAME>-CHECK FAILED: ...".
  {
    const bad = (name, list) => { if (list.length) console.error(name + '-CHECK FAILED: ' + list.join('; ')); };
    const shown = (sel) => { const n = document.querySelector(sel); return !!(n && !n.hidden && n.getClientRects().length); };
    const q = (s) => document.querySelector(s); const KEY = 'claude:long';
    const at = (ago) => now - ago - 900; // a copy is saved a moment before its message reaches the chat file
    const cp = { mode: 'each', calls: [], redo: null, filesWhy: null, chatWhy: null, fail: null, redoFail: null, items: [
      { n: 1, at: at(52 * MIN), text: 'Make the UI feel designed (inspiration attached), without removing any...', canChat: false },
      { n: 2, at: at(29 * MIN), text: 'ok and the done dot, does it keep pulsing? it should stop after a couple...', canChat: true },
      { n: 3, at: at(4 * MIN), text: '\u{1F389} emoji first, then a link that never ends: https://claude.ai/code/artifact/0123456789abcdef0123456789abcdef?with=a&very=long...', canChat: true },
    ] };
    window.__cp = cp;
    const FIRST = 'There is nothing in the chat before this message (it was the first one), so there is no earlier point to fork from.';
    const stateOf = (k) => (k === KEY ? { mode: cp.mode, count: cp.items.length + (cp.redo ? 1 : 0), items: cp.items.map((i) => ({ ...i })), redo: cp.redo, canFiles: true } : { mode: cp.mode, count: 0, items: [], redo: null, canFiles: true });
    const push = () => emit('checkpoints', { key: KEY, ...stateOf(KEY) });
    Object.assign(window.multi, {
      onCheckpoints: on('checkpoints'),
      checkpoints: async (k) => stateOf(k),
      checkpointInfo: async (_k, n) => { const c = cp.items.find((x) => x.n === n); await wait(60); return { at: c.at, text: c.text, files: { why: cp.filesWhy }, chat: { why: c.canChat ? cp.chatWhy : FIRST }, fork: { why: cp.forkWhy !== undefined ? cp.forkWhy : c.canChat ? cp.chatWhy : FIRST }, outside: 'Only the files in this folder are put back.' }; },
      rewind: async (_k, n, what) => {
        cp.calls.push(['rewind', n, what]); await wait(150); if (cp.fail) return { error: cp.fail };
        const c = cp.items.find((x) => x.n === n); const out = { ok: true, what };
        if (what !== 'chat' && what !== 'fork') { cp.redo = { at: Date.now(), toAt: c.at, text: c.text }; out.changed = { written: 4, removed: 1 }; out.verified = true; }
        if (what === 'fork' || what === 'forkboth') out.forkKey = 'claude:fork-demo'; else if (what === 'chat' || what === 'both') out.rewound = true;
        push(); return out;
      },
      rewindRedo: async () => { cp.calls.push(['redo']); await wait(120); if (cp.redoFail) return { error: cp.redoFail, stale: true }; cp.redo = null; push(); return { ok: true, changed: { written: 4, removed: 1 } }; },
      checkpointNow: async () => { cp.calls.push(['now']); return { ok: true }; },
      checkpointMode: async (m) => { cp.calls.push(['mode', m]); cp.mode = m; push(); return { ok: true, mode: m }; },
    });
    const open = async () => { q('#chats .chat[data-key="' + KEY + '"]')?.click(); await wait(550); };
    const btns = () => [...document.querySelectorAll('#log .user-wrap .cp-btn')];
    const showBtns = () => btns().forEach((b) => { b.style.opacity = '1'; }); // on the desktop they show on hover: a picture has no mouse
    const isPhone = () => document.documentElement.classList.contains('phone');
    const dlgOk = (w) => { const d = q('#cpdlg .dialog'); if (!d) { w.push('no dialog'); return; } const r = d.getBoundingClientRect(); if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.top < -0.5 || r.bottom > innerHeight + 0.5) w.push('the dialog leaves the window'); if (d.scrollWidth > d.clientWidth + 1) w.push('the dialog scrolls sideways'); };
    const small = (w) => { if (!isPhone()) return; for (const b of document.querySelectorAll('#cpdlg button, #cpstrip button, #log .cp-btn')) { if (!b.getClientRects().length) continue; const r = b.getBoundingClientRect(); if (r.height < 43.5) w.push((b.className || b.tagName) + ' is ' + Math.round(r.height) + ' px tall'); } };
    const choice = (what) => q('#cpdlg .cp-choice[data-what="' + what + '"]');
    const reset = () => { Object.assign(cp, { mode: 'each', calls: [], redo: null, filesWhy: null, chatWhy: null, forkWhy: undefined, fail: null, redoFail: null }); };
    const dialog = async (i) => { reset(); await open(); btns()[i].click(); await wait(300); };
    Object.assign(STEPS, {
      'cp-btn': async () => {
        reset(); await open(); showBtns(); const w = []; const b = btns();
        if (b.length < 3) w.push(b.length + ' Rewind buttons for 3 saved messages'); if (b.some((x) => x.textContent !== 'Rewind to here')) w.push('a button reads "' + (b.find((x) => x.textContent !== 'Rewind to here') || {}).textContent + '"');
        const log = q('#log').getBoundingClientRect(); for (const x of b) { const r = x.getBoundingClientRect(); if (r.right > log.right + 0.5 || r.left < log.left - 0.5) w.push('a button leaves the chat column'); }
        b[b.length - 1].scrollIntoView({ block: 'center' }); small(w); bad('CP', w);
      },
      'cp-dialog': async () => {
        await dialog(1); showBtns(); const w = []; if (!shown('#cpdlg')) w.push('the dialog did not open');
        if (!/^Your message at \d{1,2}:\d{2} (AM|PM): “ok and the done dot/.test(q('#cpdlg .cp-what').textContent)) w.push('what says "' + q('#cpdlg .cp-what').textContent + '"');
        for (const x of ['files', 'chat', 'both']) { const c = choice(x); if (!c) w.push('no ' + x + ' choice'); else if (c.disabled) w.push(x + ' is off'); }
        if (!/not undone/.test(q('#cpdlg .cp-note').textContent)) w.push('no note about what commands did outside the folder'); dlgOk(w); small(w); bad('CP', w);
      },
      'cp-dialog-refused': async () => {
        reset(); cp.filesWhy = 'Another chat ("Review the 17 PRs for comments nobody answered") is working in this same folder right now, so putting files back could undo its work. Wait for it, or stop it. A chat in its own worktree has its own folder and is not in the way.';
        await open(); btns()[1].click(); await wait(300); const w = [];
        if (!choice('files').disabled || !choice('both').disabled) w.push('Files and Both are not off'); if (choice('chat').disabled) w.push('Chat is off though it can be done');
        if (!/same folder/.test(choice('files').textContent)) w.push('no reason on Files'); dlgOk(w); small(w); bad('CP', w);
      },
      'cp-dialog-first': async () => {
        await dialog(0); const w = []; if (choice('files').disabled) w.push('Files is off for the first message'); if (!choice('chat').disabled || !choice('both').disabled) w.push('Chat and Both are not off');
        if (!/first one/.test(choice('chat').textContent)) w.push('no reason on Chat'); dlgOk(w); small(w); bad('CP', w);
      },
      'cp-dialog-notgit': async () => {
        reset(); cp.filesWhy = 'This folder is not a git repository, so there is nothing to put back.'; await open(); btns()[2].click(); await wait(300); const w = [];
        if (!choice('files').disabled || !/not a git repository/.test(choice('files').textContent)) w.push('no reason on Files'); if (choice('chat').disabled) w.push('Chat is off'); dlgOk(w); small(w); bad('CP', w);
      },
      'cp-dialog-error': async () => {
        await dialog(1); cp.fail = 'The folder as it is now could not be saved first, so nothing was changed. Git said: index file corrupt.'; choice('files').click(); await wait(500); const w = [];
        if (!shown('#cpdlg')) w.push('the dialog closed on an error'); const m = q('#cpdlg .cp-msg'); if (m.hidden || !/nothing was changed/.test(m.textContent) || !m.classList.contains('bad')) w.push('no error line: "' + m.textContent + '"');
        if (choice('files').disabled) w.push('the choices stayed off'); dlgOk(w); small(w); bad('CP', w);
      },
      'cp-strip': async () => {
        await dialog(1); choice('files').click(); await wait(600); const w = []; if (shown('#cpdlg')) w.push('the dialog stayed');
        if (!shown('#cpstrip')) w.push('no strip'); else {
          const t = q('#cps-text').textContent; if (!/^Rewound to \d{1,2}:\d{2} (AM|PM)\./.test(t)) w.push('strip says "' + t + '"'); if (q('#cps-act').textContent !== 'Redo') w.push('no Redo button');
          const r = q('#cpstrip').getBoundingClientRect(); if (r.right > innerWidth + 0.5) w.push('the strip leaves the window'); if (q('#cpstrip').scrollWidth > q('#cpstrip').clientWidth + 1) w.push('the strip scrolls sideways');
        }
        if (cp.calls.length !== 1 || cp.calls[0].join() !== 'rewind,2,files') w.push('asked: ' + JSON.stringify(cp.calls)); small(w); bad('CP', w);
      },
      'cp-strip-error': async () => {
        await STEPS['cp-strip'](); cp.redoFail = 'The folder changed after the rewind, so redoing it would overwrite newer work. Nothing was changed.'; q('#cps-act').click(); await wait(400); const w = [];
        if (!shown('#cpstrip') || !/overwrite newer work/.test(q('#cps-text').textContent) || q('#cps-act').textContent !== 'OK') w.push('the strip says "' + q('#cps-text').textContent + '" / ' + q('#cps-act').textContent); small(w); bad('CP', w);
      },
      'cp-test': async () => { // the whole way: the dialog, Files, the strip, Redo, a refused Redo, Both
        const w = []; await STEPS['cp-strip'](); q('#cps-act').click(); await wait(400);
        if (shown('#cpstrip')) w.push('the strip stayed after Redo'); if (cp.calls.map((c) => c[0]).join() !== 'rewind,redo') w.push('calls: ' + JSON.stringify(cp.calls));
        await STEPS['cp-strip-error'](); q('#cps-act').click(); await wait(300); if (shown('#cpstrip')) w.push('OK did not dismiss the error');
        reset(); await open(); btns()[2].click(); await wait(300); choice('both').click(); await wait(600);
        if (cp.calls.map((c) => c.join()).join('|') !== 'rewind,3,both') w.push('Both asked: ' + JSON.stringify(cp.calls)); if (shown('#cpdlg')) w.push('the dialog stayed after Both');
        btns()[1].click(); await wait(300); if (!shown('#cpdlg')) w.push('Rewind did not open the dialog again'); q('#cpdlg .cp-cancel').click(); if (shown('#cpdlg')) w.push('Cancel did not close'); bad('CP', w);
      },
      'cp-settings': async () => {
        reset(); await open(); q('#settings-btn').click(); await wait(200); const w = [];
        const cpItem = [...document.querySelectorAll('.cm .cm-it')].find((x) => x.textContent === 'Checkpoints'); if (cpItem) { cpItem.click(); await wait(250); } // a submenu in our own menu (Dec 20, 2026)
        const rows = [...document.querySelectorAll('.cm.sub [role="menuitemradio"]')]; if (rows.map((r) => r.textContent).join('|') !== 'Before each message|Also before risky commands|Only when I press "Checkpoint now"|Off') w.push('the menu has: ' + rows.map((r) => r.textContent).join('|'));
        if (rows[0] && rows[0].getAttribute('aria-checked') !== 'true') w.push('the default is not "Before each message"'); if (rows[3]) { rows[3].click(); await wait(200); if (cp.mode !== 'off') w.push('Off was not set'); } bad('CP', w);
      },
      'phone-cp-btn': async () => { await STEPS['cp-btn'](); },
      'phone-cp-dialog': async () => { await STEPS['cp-dialog'](); },
      'phone-cp-refused': async () => { await STEPS['cp-dialog-refused'](); },
      'phone-cp-first': async () => { await STEPS['cp-dialog-first'](); },
      'phone-cp-error': async () => { await STEPS['cp-dialog-error'](); },
      'phone-cp-strip': async () => { await STEPS['cp-strip'](); },
      'phone-cp-test': async () => { await STEPS['cp-test'](); },
      'phone-chg-last': async () => { await STEPS['chg-last'](); },
      'phone-cp-settings': async () => {
        reset(); await open(); q('#phone-more').click(); await wait(500); const w = []; const rows = [...document.querySelectorAll('.tm-radios .tm-radio')];
        if (rows.length !== 4) w.push(rows.length + ' choices in the sheet'); for (const r of rows) { const b = r.getBoundingClientRect(); if (b.height < 43.5) w.push('"' + r.textContent + '" is ' + Math.round(b.height) + ' px tall'); if (b.right > innerWidth + 0.5) w.push('a choice leaves the screen'); }
        if (rows[0] && !rows[0].classList.contains('on')) w.push('the default is not on'); if (rows[2]) { rows[2].click(); await wait(200); if (cp.mode !== 'manual') w.push('the choice was not sent: ' + cp.mode); if (!rows[2].classList.contains('on')) w.push('the choice did not light up'); } bad('PHONE-CP', w);
      },
    });
  }
  // ---------- the command palette, the shortcuts list and long chats (Dec 18, 2026) ----------
  // pal-*: the palette (empty box, results, many results, long titles, none, the shortcuts list, a keybindings.json with mistakes);
  // big-*: a chat of 5,000 items (open and scroll times; earlier messages loading, a reply streaming and a resize keep your place).
  // ?nocv=1 turns the long-chat speed-up off, to measure before and after.
  if (/^(pal-|phone-pal-|big-)/.test(asked || '') || /^(pal-|big-)/.test(state)) {
    const bad = (name, list) => { if (list.length) console.error(name + '-CHECK FAILED: ' + list.join('; ')); };
    const q1 = (s) => document.querySelector(s);
    const shown = (sel) => { const n = q1(sel); return !!(n && !n.hidden && n.getClientRects().length); };
    const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
    const frames = async (n) => { for (let i = 0; i < n; i += 1) await frame(); };
    const key = (k, o = {}) => document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o }));
    const palKey = (k, o = {}) => (q1('.pal-in') || document).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o }));
    const typeBox = (text) => { const i = q1('.pal-in'); i.value = text; i.dispatchEvent(new Event('input', { bubbles: true })); };
    const rows = () => [...document.querySelectorAll('.pal-item')];
    const titles = () => rows().map((r) => r.querySelector('.pal-title').textContent);
    if (q.get('nocv')) document.documentElement.classList.add('no-cv');

    // ---- what the hub would answer ----
    const acts = (window.__acts = []);
    const KB_FILE = HOME + '\\AppData\\Roaming\\Tasmeer Multi\\keybindings.json';
    const kbText = state === 'pal-keys-notes' ? '{ "palette": "Ctrl+Shift+O", "pin": "Ctrl+K", "theme": "x", "bogus": "F1", "fork": "Ctrl+C" }' : state === 'pal-rebound' ? '{ "palette": "Ctrl+Shift+O", "new-chat": null }' : null;
    const kbNow = () => { const r = window.TMKeys.parse(kbText); return { bindings: r.bindings, notes: r.notes, file: KB_FILE, exists: kbText != null, canOpen: !phone }; };
    const baseAct = {
      act: async (id, k, arg) => {
        acts.push([id, k == null || k === '' ? null : k, arg == null ? null : arg]);
        if (['pin', 'star', 'archive'].includes(id) && k) { const m = org.meta[k] || {}; window.multi.organise({ kind: id, key: k, on: !(id === 'pin' ? m.pin : id === 'star' ? m.star : m.archived) }); }
        return { ok: true };
      },
      keybindings: async () => kbNow(), keybindingsOpen: async () => (acts.push(['keybindings-open', null, null]), { ok: true }),
    };
    Object.assign(window.multi, baseAct);

    // ---- data: many chats, long titles, the long chat ----
    const LONGT = 'Migrate the whole customer billing pipeline from the old monthly invoice batch to event-driven charges, with backfill, idempotency keys, a dry run for every tenant and a rollback plan nobody has to read at night';
    if (/^(pal-many|pal-test)/.test(state)) {
      const words = ['invoice', 'upload', 'review', 'release', 'archive', 'search', 'webhook', 'report', 'migration', 'retry', 'parser', 'export'];
      for (let i = 0; i < 140; i += 1) sessions.push(S('claude:p' + i, 'Chat about ' + words[i % words.length] + ' number ' + (i + 1) + ' (' + words[(i * 5 + 3) % words.length] + ')', (10 + i) * MIN, HOME + '\\code\\proj-' + (i % 7)));
    }
    if (state === 'pal-long') {
      sessions.unshift(S('claude:pl1', LONGT, 4 * MIN, HOME + '\\code\\a-very-long-folder-name-that-goes-on-and-on-and-on\\and\\on\\too'), S('claude:pl2', 'Archived thing about the ' + 'incredibly-long-unbroken-token-'.repeat(8), 6 * MIN, HOME + '\\x'), S('claude:pl3', '\u{1F389} emoji first, then ' + LONGT, 8 * MIN, HOME));
      org.folders.push({ id: 'fl1', name: 'A folder whose name is also much too long for one line of any sensible palette box on a small screen', order: ['claude:pl1'] }, { id: 'fl2', name: 'Research', order: [] });
      org.meta['claude:pl2'] = { archived: true }; org.meta['claude:pl1'] = { pin: true }; org.pinOrder.push('claude:pl1');
    }
    if (/^pal-(open|results|keys|rebound|test)/.test(state) || /^phone-pal/.test(asked || '')) { // some history, so "Recent" has something in it
      const u = { theme: { n: 6, at: now - 2 * HOUR }, 'new-chat': { n: 3, at: now - 5 * HOUR }, 'chat:claude:long': { n: 2, at: now - 20 * MIN }, schedules: { n: 2, at: now - 3 * DAY }, 'folder:f1': { n: 1, at: now - 2 * DAY } };
      try { localStorage.setItem('tm.palette.usage', JSON.stringify(u)); } catch { /* none */ }
    }
    let BIG = null; let BIG_OLDER = null;
    const bigItems = (turns, startAgo) => {
      const out = []; const T = (i) => iso(startAgo - i * 90e3);
      for (let i = 0; i < turns; i += 1) {
        const n = i + 1;
        out.push({ role: 'user', text: 'Turn ' + n + ': ' + ['check the upload retry path', 'why does the banner flicker', 'run the tests for the parser', 'rename the helper and update the callers', 'explain the lock file change'][i % 5] + ' (' + n + ')', ts: T(i * 4), via: 'Tasmeer Multi' });
        out.push({ role: 'thinking', text: 'Looking at turn ' + n + '. The last change touched two files; read both before answering, then run the narrow test.', ts: T(i * 4 + 1) });
        out.push({ role: 'tool', name: 'Read', detail: HOME + '\\code\\app\\src\\module-' + (i % 40) + '.js', ts: T(i * 4 + 2) });
        out.push({ role: 'tool', name: 'Bash', detail: 'node --test test/module-' + (i % 40) + '.test.cjs', ts: T(i * 4 + 3) });
        out.push({ role: 'assistant', text: 'Done with turn ' + n + '. The change is small: **module-' + (i % 40) + '** now retries twice with a short pause, and the test for it passes.\n\n### What changed\n\n- first: `retry(2)` wraps the call\n- then: the pause is 200 ms\n- last: the error message names the file\n\n| file | change | tests |\n| --- | --- | --- |\n| src/module-' + (i % 40) + '.js | the retry wrapper | 4 pass |\n| test/module-' + (i % 40) + '.test.cjs | one new case | 1 pass |\n\n```js\nconst r = await retry(2, () => upload(file));\nif (!r.ok) {\n  log("upload failed: " + file);\n  throw new Error("upload failed: " + file);\n}\nreturn r.value;\n```\n\nIf you want, the same pause can go into the download path: it uses the same helper, so it is one more line and one more test.', ts: T(i * 4 + 3.5), model: 'claude-opus-5-5' });
      }
      return out;
    };
    if (/^big-/.test(state)) {
      BIG = bigItems(1000, 6000 * 90e3); // 1,000 turns of 5 items each: 5,000 items
      BIG_OLDER = bigItems(100, 7000 * 90e3).slice(0, 500);
      chats['claude:big'] = BIG; window.__bigOlder = BIG_OLDER;
      sessions.unshift(S('claude:big', 'A very long chat: 5,000 items, a thousand turns of small fixes', 30e3, HOME + '\\code\\app'));
      const baseOpen = window.multi.open; const baseMore = window.multi.more;
      window.multi.open = (k) => { if (k === 'claude:big') { view = { key: k, engine: 'claude' }; emit('view', { key: k, engine: 'claude', cwd: HOME + '\\code\\app', title: 'A very long chat', items: BIG.slice(), more: true }); emit('chat-prefs', { key: k, ...prefsFor(k, 'claude') }); emit('live', { key: k, live: null }); emit('queue', { key: k, items: [] }); return Promise.resolve(); } return baseOpen(k); };
      window.multi.more = () => { if (view && view.key === 'claude:big') { emit('prepend', { key: 'claude:big', items: BIG_OLDER.slice(), more: false }); return Promise.resolve(); } return baseMore(); };
    }
    const pct = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
    const LOG = () => q1('#log');
    const firstSeen = () => { const top = LOG().getBoundingClientRect().top; return [...LOG().querySelectorAll(':scope > .blk')].find((n) => n.getBoundingClientRect().bottom > top + 1); };
    const here = () => { const n = firstSeen(); return n ? { text: n.textContent.slice(0, 90), off: n.getBoundingClientRect().top - LOG().getBoundingClientRect().top } : null; };
    const openBig = async () => { const row = q1('#chats .chat[data-key="claude:big"]'); if (!row) return null; const t0 = performance.now(); row.click(); for (let i = 0; i < 600 && LOG().querySelectorAll(':scope > .blk').length < 2000; i += 1) await frame(); await frames(2); void LOG().scrollHeight; return performance.now() - t0; };
    const sweep = async (steps = 40) => { // top to bottom in equal steps, a frame each
      const l = LOG(); l.scrollTop = 0; await frames(2); const gaps = []; const total = l.scrollHeight - l.clientHeight; let last = performance.now(); const t0 = last;
      for (let i = 1; i <= steps; i += 1) { l.scrollTop = Math.round((total * i) / steps); void l.scrollHeight; await frame(); const t = performance.now(); gaps.push(t - last); last = t; }
      return { totalMs: performance.now() - t0, meanMs: gaps.reduce((a, b) => a + b, 0) / gaps.length, p95Ms: pct(gaps, 0.95), maxMs: Math.max(...gaps) };
    };
    const wheel = async (steps = 100) => { // a person scrolling: small steps from the middle, a frame each
      const l = LOG(); l.scrollTop = Math.round((l.scrollHeight - l.clientHeight) / 2); await frames(3); const gaps = []; let last = performance.now(); const t0 = last;
      for (let i = 0; i < steps; i += 1) { l.scrollTop += 90; void l.scrollHeight; await frame(); const t = performance.now(); gaps.push(t - last); last = t; }
      return { totalMs: performance.now() - t0, meanMs: gaps.reduce((a, b) => a + b, 0) / gaps.length, p95Ms: pct(gaps, 0.95), maxMs: Math.max(...gaps) };
    };
    const relayout = async () => { // the window gets narrower and wider (the chat's side padding changes): every turn must be laid out again; the median of 6 times
      const l = LOG(); const t = []; for (let i = 0; i < 6; i += 1) { l.style.paddingLeft = l.style.paddingRight = (i % 2 ? 24 : 160) + 'px'; const t0 = performance.now(); void l.scrollHeight; await frame(); t.push(performance.now() - t0); }
      l.style.paddingLeft = l.style.paddingRight = ''; return pct(t, 0.5);
    };
    const BIG_LIMITS = { open: 20000, sweepTotal: 30000 }; // generous: the point is to catch a 10x slowdown, not to time a PC

    Object.assign(STEPS, {
      // ---- the palette ----
      'pal-open': async () => {
        key('P', { ctrlKey: true, shiftKey: true }); await wait(300); const w = [];
        if (!shown('#palette')) w.push('Ctrl+Shift+P did not open it'); if (document.activeElement !== q1('.pal-in')) w.push('the box is not focused');
        const gs = [...document.querySelectorAll('.pal-group')].map((g) => g.textContent); if (gs[0] !== 'Recent') w.push('the groups are ' + gs.join(', '));
        if (titles()[0] !== 'Switch theme') w.push('the first row is "' + titles()[0] + '" (the most used, most recent action should lead)');
        const kb = rows().find((r) => r.querySelector('.pal-title').textContent === 'New chat'); if (!kb || kb.querySelectorAll('kbd').length < 2) w.push('New chat shows no shortcut');
        bad('PAL', w);
      },
      'pal-results': async () => {
        key('P', { ctrlKey: true, shiftKey: true }); await wait(250); typeBox('arch'); await wait(200); const w = [];
        const t = titles(); if (!t.length) w.push('no results'); else if (!/rchive/.test(t[0])) w.push('the first result is "' + t[0] + '"');
        if (!document.querySelector('.pal-title b')) w.push('no matched letters are marked'); if (!rows()[0].classList.contains('on')) w.push('the first row is not highlighted');
        bad('PAL', w);
      },
      'pal-many': async () => {
        key('P', { ctrlKey: true, shiftKey: true }); await wait(250); typeBox('e'); await wait(250); const w = [];
        if (rows().length !== 60) w.push(rows().length + ' rows (the list is capped at 60)'); if (!/^Showing 60 of \d+/.test((q1('.pal-foot') || {}).textContent || '')) w.push('no "Showing 60 of" line: ' + (q1('.pal-foot') || {}).textContent);
        const l = q1('.pal-list'); if (l.scrollHeight <= l.clientHeight) w.push('the list does not scroll'); const b = q1('.pal-box').getBoundingClientRect(); if (b.bottom > innerHeight + 0.5) w.push('the box leaves the window');
        palKey('End', { ctrlKey: true }); await wait(100); const on = q1('.pal-item.on'); const lr = l.getBoundingClientRect(); if (!on || on.getBoundingClientRect().bottom > lr.bottom + 1) w.push('the last row is not scrolled into view'); bad('PAL', w);
      },
      'pal-long': async () => {
        key('P', { ctrlKey: true, shiftKey: true }); await wait(250); typeBox('migrate'); await wait(250); const w = [];
        if (!rows().length) w.push('no result for the long title'); for (const r of rows()) { const b = r.getBoundingClientRect(); const p = q1('.pal-box').getBoundingClientRect(); if (b.right > p.right + 0.5 || b.left < p.left - 0.5) w.push('a row leaves the box'); const t = r.querySelector('.pal-title'); if (t.scrollWidth > t.clientWidth && getComputedStyle(t).textOverflow !== 'ellipsis') w.push('a title is cut with no ...'); }
        typeBox('folder'); await wait(200); if (!titles().some((t) => /^A folder whose name/.test(t))) w.push('the long folder name is not found'); typeBox('migrate'); await wait(150); bad('PAL', w);
      },
      'pal-none': async () => { key('P', { ctrlKey: true, shiftKey: true }); await wait(250); typeBox('zzqxj'); await wait(200); const w = []; if (!/^Nothing matches "zzqxj"/.test((q1('.pal-none') || {}).textContent || '')) w.push('no "Nothing matches" line'); if (rows().length) w.push(rows().length + ' rows for nonsense'); palKey('Enter'); await wait(100); if (!shown('#palette')) w.push('Enter with no result closed it'); bad('PAL', w); },
      'pal-keys': async () => {
        key('/', { ctrlKey: true }); await wait(300); const w = [];
        if (!shown('#keysdlg')) w.push('Ctrl+/ did not show the list'); const rs = document.querySelectorAll('#keysdlg .ks-row'); if (rs.length < 18) w.push(rs.length + ' rows'); if (!/keybindings\.json/.test((q1('.ks-file') || {}).textContent || '')) w.push('no word about keybindings.json');
        const d = q1('#keysdlg .dialog').getBoundingClientRect(); if (d.bottom > innerHeight + 0.5 || d.right > innerWidth + 0.5) w.push('the list leaves the window'); bad('PAL', w);
      },
      'pal-keys-notes': async () => {
        await wait(300); await window.TMPalette.loadKeys(); key('/', { ctrlKey: true }); await wait(300); const w = []; const n = [...document.querySelectorAll('.ks-notes p')].map((p) => p.textContent);
        if (n.length !== 4) w.push(n.length + ' notes: ' + n.join(' | ')); if (!n.some((x) => /"bogus" is not an action/.test(x))) w.push('no note for the unknown name'); if (!n.some((x) => /"theme": "x" was skipped/.test(x))) w.push('no note for a bad key');
        if (!n.some((x) => /Ctrl\+K" was given to both/.test(x))) w.push('no note for the clash'); bad('PAL', w);
      },
      'pal-rebound': async () => { // keybindings.json moved the palette to Ctrl+Shift+O and took New chat's key away
        await wait(300); await window.TMPalette.loadKeys(); const w = []; key('P', { ctrlKey: true, shiftKey: true }); await wait(150); if (shown('#palette')) w.push('the old key still opens it');
        key('O', { ctrlKey: true, shiftKey: true }); await wait(250); if (!shown('#palette')) w.push('the new key does not open it'); palKey('Escape'); await wait(100);
        const before = document.documentElement.dataset.theme; const ev = new KeyboardEvent('keydown', { key: 'n', ctrlKey: true, bubbles: true, cancelable: true }); document.dispatchEvent(ev); await wait(100); if (!ev.defaultPrevented) w.push('Ctrl+N (turned off) still reached the old handler'); void before; bad('PAL', w);
      },
      'pal-test': async () => {
        const w = []; const inp = q1('#input'); await wait(300); inp.focus();
        key('P', { ctrlKey: true, shiftKey: true }); await wait(200); if (!shown('#palette')) w.push('does not open'); palKey('Escape'); await wait(100); if (shown('#palette')) w.push('Esc did not close it'); if (document.activeElement !== inp) w.push('focus did not go back to the message box');
        key('P', { ctrlKey: true, shiftKey: true }); await wait(150); key('P', { ctrlKey: true, shiftKey: true }); await wait(100); if (shown('#palette')) w.push('the shortcut does not close it again');
        // arrows and Enter: "rename" is the chat menu's Rename, for the open chat, through the same hub call
        key('P', { ctrlKey: true, shiftKey: true }); await wait(150); typeBox('rename this'); await wait(120); palKey('ArrowDown'); palKey('ArrowUp'); await wait(50);
        if (titles()[0] !== 'Rename this chat') w.push('"rename this" gives "' + titles()[0] + '"'); palKey('Enter'); await wait(150);
        if (shown('#palette')) w.push('Enter did not close it'); const a1 = acts[acts.length - 1]; if (!a1 || a1[0] !== 'rename' || a1[1] !== 'claude:long') w.push('rename went to the hub as ' + JSON.stringify(a1));
        key('P', { ctrlKey: true, shiftKey: true }); await wait(150); typeBox('fork'); await wait(100); palKey('Enter'); await wait(150); const a2 = acts[acts.length - 1]; if (!a2 || a2[0] !== 'fork') w.push('fork went as ' + JSON.stringify(a2));
        key('P', { ctrlKey: true, shiftKey: true }); await wait(150); typeBox('side chat 2 hours'); await wait(100); palKey('Enter'); await wait(150); const a3 = acts[acts.length - 1]; if (!a3 || a3[0] !== 'side' || a3[2] !== 120) w.push('side chat went as ' + JSON.stringify(a3));
        const before = document.documentElement.dataset.theme; key('P', { ctrlKey: true, shiftKey: true }); await wait(150); typeBox('switch theme'); await wait(100); palKey('Enter'); await wait(200); if (document.documentElement.dataset.theme === before) w.push('Switch theme did not change the theme');
        key('P', { ctrlKey: true, shiftKey: true }); await wait(150); typeBox('settings'); await wait(100); if (titles()[0] !== 'Open Settings') w.push('"settings" gives "' + titles()[0] + '"'); palKey('Escape'); await wait(100);
        // the second time round, a used action comes first when nothing is typed
        key('P', { ctrlKey: true, shiftKey: true }); await wait(150); if (titles()[0] !== 'Switch theme' && titles()[0] !== 'Fork this chat') w.push('recent actions do not lead: ' + titles().slice(0, 3).join(' | ')); palKey('Escape'); await wait(100);
        // a chat: type a few letters of its title, Enter opens it
        key('P', { ctrlKey: true, shiftKey: true }); await wait(150); typeBox('release checklist'); await wait(100); palKey('Enter'); await wait(500); if (!/Release checklist/.test((q1('#title') || {}).textContent || '')) w.push('the chat did not open: ' + ((q1('#title') || {}).textContent || '').slice(0, 60));
        // F6: message box -> (side panel none) -> list -> chat -> message box
        inp.focus(); const seq = []; for (let i = 0; i < 3; i += 1) { key('F6'); await wait(60); const a = document.activeElement; seq.push(a === inp ? 'box' : a && a.id === 'log' ? 'chat' : a && a.closest && a.closest('#chats') ? 'list' : (a && (a.id || a.tagName))); }
        if (seq.join() !== 'list,chat,box') w.push('F6 went ' + seq.join(' > '));
        const s = q1('#search'); key('k', { ctrlKey: true }); await wait(60); if (document.activeElement !== s) w.push('Ctrl+K no longer focuses the search');
        key('/', { ctrlKey: true }); await wait(150); if (!shown('#keysdlg')) w.push('Ctrl+/ shows nothing'); key('Escape'); await wait(100); if (shown('#keysdlg')) w.push('Esc did not close the list');
        bad('PAL', w);
      },
      // ---- the phone ----
      'phone-pal-open': async () => { // from the phone's menu
        q1('#phone-more').click(); await wait(450); const b = [...document.querySelectorAll('.tm-body button')].find((x) => /Search and actions/.test(x.textContent)); const w = [];
        if (!b) w.push('the menu has no "Search and actions" button'); else { if (b.getBoundingClientRect().height < 43.5) w.push('the button is small'); b.click(); await wait(350); }
        if (!shown('#palette')) w.push('the palette did not open'); if (window.tmUI.layers() !== 0) w.push('the menu sheet stayed open under it');
        const i = q1('.pal-in').getBoundingClientRect(); if (i.height < 43.5) w.push('the box is ' + i.height + ' px tall'); if (parseFloat(getComputedStyle(q1('.pal-in')).fontSize) < 16) w.push('the box text is under 16 px (the phone would zoom)');
        const bx = q1('.pal-box').getBoundingClientRect(); if (bx.left < -0.5 || bx.right > innerWidth + 0.5 || bx.bottom > innerHeight + 0.5) w.push('the box leaves the screen'); for (const r of rows()) if (r.getBoundingClientRect().height < 47.5) { w.push('a row is ' + r.getBoundingClientRect().height + ' px tall'); break; }
        bad('PHONE-PAL', w);
      },
      'phone-pal-results': async () => { await STEPS['phone-pal-open'](); typeBox('sched'); await wait(250); const w = []; if (!titles().some((t) => /Schedule/.test(t))) w.push('no schedule result: ' + titles().join(' | ')); bad('PHONE-PAL', w); },
      'phone-pal-none': async () => { await STEPS['phone-pal-open'](); typeBox('zzqxj'); await wait(200); const w = []; if (!q1('.pal-none')) w.push('no "nothing" line'); bad('PHONE-PAL', w); },
      'phone-pal-keys': async () => {
        await STEPS['phone-pal-open'](); typeBox('shortcuts'); await wait(200); palKey('Enter'); await wait(400); const w = [];
        if (!shown('#keysdlg')) w.push('the list did not open'); const d = q1('#keysdlg .dialog').getBoundingClientRect(); if (d.left < -0.5 || d.right > innerWidth + 0.5 || d.bottom > innerHeight + 0.5) w.push('the list leaves the screen');
        for (const b of document.querySelectorAll('#keysdlg button')) if (b.getClientRects().length && b.getBoundingClientRect().height < 43.5) w.push('a button is small'); if (shown('.ks-open')) w.push('"Open keybindings.json" is shown on the phone'); bad('PHONE-PAL', w);
      },
      'phone-pal-run': async () => { // an action from the phone goes through the same hub call
        await STEPS['phone-pal-open'](); typeBox('archive'); await wait(200); palKey('Enter'); await wait(300); const a = acts[acts.length - 1]; const w = []; if (!a || a[0] !== 'archive') w.push('archive went as ' + JSON.stringify(a)); if (shown('#palette')) w.push('the palette stayed'); bad('PHONE-PAL', w);
      },
      // ---- long chats ----
      'big-open': async () => {
        const w = []; await wait(400); const ms = await openBig(); const blocks = LOG().querySelectorAll(':scope > .blk').length; const cv = LOG().querySelectorAll(':scope > .cv').length;
        const sw = await sweep(40); const wl = await wheel(100); const rl = await relayout(); const r = { items: BIG.length, blocks, cvBlocks: cv, domNodes: LOG().querySelectorAll('*').length, openMs: Math.round(ms), sweep: { totalMs: Math.round(sw.totalMs), meanMs: Math.round(sw.meanMs), p95Ms: Math.round(sw.p95Ms), maxMs: Math.round(sw.maxMs) }, relayoutMs: Math.round(rl), wheel: { meanMs: Math.round(wl.meanMs * 10) / 10, p95Ms: Math.round(wl.p95Ms), maxMs: Math.round(wl.maxMs) }, cv: !document.documentElement.classList.contains('no-cv') };
        window.__bigTimes = r; console.log('BIG ' + JSON.stringify(r));
        if (blocks < 2000) w.push('only ' + blocks + ' blocks'); if (ms == null || ms > BIG_LIMITS.open) w.push('opening took ' + Math.round(ms) + ' ms (limit ' + BIG_LIMITS.open + ')'); if (sw.totalMs > BIG_LIMITS.sweepTotal) w.push('the scroll sweep took ' + Math.round(sw.totalMs) + ' ms (limit ' + BIG_LIMITS.sweepTotal + ')');
        if (r.cv && cv < blocks / 2 - 10) w.push('only ' + cv + ' of ' + blocks + ' blocks are marked for the speed-up'); LOG().scrollTop = LOG().scrollHeight; await frames(3); bad('BIG', w);
      },
      'big-prepend': async () => { // "Load earlier messages": what you were reading stays where it was
        const w = []; await wait(400); await openBig(); const l = LOG(); l.scrollTop = 0; await frames(3); l.scrollTop = 120; await frames(3);
        const a = here(); const btn = l.querySelector('.load-more'); if (!btn) { w.push('no Load earlier button'); bad('BIG', w); return; }
        l.scrollTop = 0; await frames(2); const a0 = here(); btn.click(); await wait(250); await frames(6); const after = LOG().querySelectorAll(':scope > .blk').length;
        // the turn you were reading (by its words), wherever it is now: it must sit at the same distance from the top. (Earlier turns now fill the space above it.)
        const same = a0 && [...LOG().querySelectorAll(':scope > .blk')].find((n) => n.textContent.slice(0, 90) === a0.text); const b = same ? { text: a0.text, off: same.getBoundingClientRect().top - LOG().getBoundingClientRect().top } : null;
        if (after < 2200) w.push('earlier messages did not load: ' + after + ' blocks'); if (!a0 || !b) w.push('the turn you were reading (' + (a0 && a0.text) + ') is gone'); else if (Math.abs(a0.off - b.off) > 2) w.push('it moved ' + Math.round(b.off - a0.off) + ' px'); void a;
        window.__bigPrepend = { before: a0, after: b }; bad('BIG', w);
      },
      'big-stream': async () => { // a reply arriving while you read higher up must not move you; at the bottom you stay at the bottom
        const w = []; await wait(400); await openBig(); const l = LOG(); l.scrollTop = Math.round((l.scrollHeight - l.clientHeight) * 0.4); await frames(4); const a = here();
        const add = (n) => emit('append', { key: 'claude:big', items: [{ role: 'user', text: 'one more ' + n, ts: iso(1000), via: 'Tasmeer Multi' }, { role: 'assistant', text: 'Reply number ' + n + ' arriving in pieces.\n\n- one\n- two', ts: iso(900), model: 'claude-opus-5-5' }] });
        for (let i = 0; i < 6; i += 1) { add(i); await wait(120); } await frames(4); const b = here();
        if (!a || !b || a.text !== b.text || Math.abs(a.off - b.off) > 2) w.push('reading position moved: ' + JSON.stringify(a) + ' -> ' + JSON.stringify(b));
        l.scrollTop = l.scrollHeight; await frames(3); for (let i = 6; i < 10; i += 1) { add(i); await wait(120); } await frames(4); if (l.scrollHeight - l.scrollTop - l.clientHeight > 4) w.push('lost the bottom: ' + Math.round(l.scrollHeight - l.scrollTop - l.clientHeight) + ' px above it'); bad('BIG', w);
      },
      'big-resize': async () => { // the window gets narrower or wider: the same block stays in view
        const w = []; await wait(400); await openBig(); const l = LOG(); l.scrollTop = Math.round((l.scrollHeight - l.clientHeight) * 0.6); await frames(4); const a = here();
        q1('#side-toggle').click(); await wait(600); await frames(4); const b = here(); q1('#side-toggle').click(); await wait(600); await frames(4); const c = here();
        if (!a || !b || a.text !== b.text || Math.abs(a.off - b.off) > 3) w.push('after the list was hidden: ' + JSON.stringify(a) + ' -> ' + JSON.stringify(b)); if (!c || a.text !== c.text || Math.abs(a.off - c.off) > 3) w.push('after it came back: ' + JSON.stringify(c)); bad('BIG', w);
      },
    });
  }
  // ---------- memory and learning (Dec 18, 2026, package I): stand-ins for the hub's calls, and the states ----------
  {
    const $ = (s) => document.querySelector(s);
    const clone = (x) => JSON.parse(JSON.stringify(x));
    const shown = (sel) => { const n = $(sel); return !!(n && !n.hidden && n.getClientRects().length); };
    const bad = (name, list) => { if (list.length) console.error(name + '-CHECK FAILED: ' + list.join('; ')); };
    const fillIn = (n, v) => { n.value = v; n.dispatchEvent(new Event('input', { bubbles: true })); n.dispatchEvent(new Event('change', { bubbles: true })); };
    const press = (sel, label) => [...document.querySelectorAll(sel)].find((b) => (label instanceof RegExp ? label.test(b.textContent) : b.textContent === label));
    const MEM = { text: 'Call me Tas.\nAnswer in plain words, short sentences.\nDates in US format: Dec 18, 2026.', waiting: [], calls: [], learnMode: 'new' }; window.__mem = MEM;
    const ACCTS = [{ id: 'main-claude', label: 'tasmeer@example.com', engine: 'claude' }, { id: 'c-team', label: 'team.second.account.with.a.long.name@example-company.com', engine: 'claude' }, { id: 'main-codex', label: 'GPT (Codex)', engine: 'codex' }];
    const OPTS = { accounts: ACCTS, folders: [HOME + '\\code\\shop-api', HOME + '\\code\\site', HOME + '\\Documents\\notes'] };
    const R = (id, name, folder, o) => ({ id, name, folder, accountId: 'main-claude', accountText: 'tasmeer@example.com', model: '', effort: '', mode: 'edit', text: '', folderMissing: false, schedule: null, scheduleGone: false, ...o });
    const FEW = [
      R('r1', 'Weekly review', HOME + '\\code\\shop-api', { model: 'sonnet', effort: 'high', mode: 'ask', text: 'Review everything that changed this week and list what is left to do.', schedule: { id: 's1', text: 'On weekdays at 9:00 AM', on: true } }),
      R('r2', 'Fix a bug', HOME + '\\code\\site', { text: 'Find and fix the bug I describe next. Write a test first.' }),
      R('r3', 'Plain chat', HOME + '\\Documents\\notes', { accountId: 'main-codex', accountText: 'GPT (Codex)', mode: 'full' }),
      R('r4', 'An old one', 'D:\\gone\\folder', { folderMissing: true, scheduleGone: true, text: 'Run the nightly checks.' }),
    ];
    const LONG = R('rl', 'A recipe with a very long name that keeps going and going to see where the words end up on a narrow phone screen', HOME + '\\code\\a-very-long-folder-name\\with\\many\\parts\\that\\goes\\on', { accountId: 'c-team', accountText: 'team.second.account.with.a.long.name@example-company.com', model: 'claude-sonnet-4-5-20250929', effort: 'xhigh', text: 'Read the whole repository first, then write a long and detailed plan for everything that has to change and why, step by step, with the risks, before touching any file at all.' });
    const MANY = [...FEW, ...Array.from({ length: 14 }, (_, i) => R('m' + i, 'Recipe number ' + (i + 5), HOME + '\\code\\project-' + i, { text: 'Do the usual thing ' + i }))];
    const SKILL = { name: 'release-checklist', description: 'Run the release checks in order and tag the build. Use it when asked to ship.', body: '# Release checklist\n\n1. Run the whole test suite and wait for it to finish.\n2. Check the version in package.json.\n3. Tag the commit and push the tag.\n4. Post the notes in the team channel.\n\nPitfalls: the Windows build needs the lock first; never publish from a dirty folder.', hidden: false };
    const prevOf = (exists) => ({ path: HOME + '\\.claude\\skills\\release-checklist\\SKILL.md', exists, same: false, text: '', diff: exists ? [{ t: ' ', line: '---' }, { t: ' ', line: 'name: release-checklist' }, { t: ' ', line: '---' }, { t: ' ', line: '' }, { t: ' ', line: '# Release checklist' }, { t: ' ', line: '' }, { t: ' ', line: '1. Run the whole test suite and wait for it to finish.' }, { t: '-', line: '2. Tag the commit.' }, { t: '+', line: '2. Check the version in package.json.' }, { t: '+', line: '3. Tag the commit and push the tag.' }, { t: '+', line: '4. Post the notes in the team channel.' }, { t: '-', line: 'Pitfalls: none known.' }, { t: '+', line: 'Pitfalls: the Windows build needs the lock first; never publish from a dirty folder.' }] : null });
    let items = clone(FEW);
    const pushWaiting = () => emit('remember', { items: clone(MEM.waiting) });
    Object.assign(window.multi, {
      onRemember: on('remember'), onLearnOffer: on('learn-offer'),
      notes: async () => ({ text: MEM.text, max: 2000 }),
      notesSet: async (t) => { MEM.calls.push(['notesSet', t]); const n = String(t).trim(); if (n.length > 2000) return { error: `The notes are ${n.length} characters; the most is 2000. Shorten them by ${n.length - 2000}.` }; MEM.text = n; return { ok: true, text: n, max: 2000 }; },
      rememberList: async () => ({ items: clone(MEM.waiting) }),
      rememberAnswer: async (id, keep) => { MEM.calls.push(['remember', id, keep]); const w = MEM.waiting.find((x) => x.id === id); MEM.waiting = MEM.waiting.filter((x) => x.id !== id); if (keep && w) MEM.text = (MEM.text + '\n- ' + w.text).trim(); pushWaiting(); return { ok: true, kept: !!keep, text: MEM.text }; },
      learnSettings: async () => ({ auto: !!MEM.auto }), learnAuto: async (on_) => { MEM.auto = !!on_; MEM.calls.push(['auto', !!on_]); return { auto: MEM.auto }; },
      learnRun: async () => { MEM.calls.push(['learnRun']); if (MEM.learnMode === 'wait') return new Promise(() => {}); if (MEM.learnMode === 'error') return { error: 'The helper did not give a skill this time. Try again.' }; return { skill: clone(SKILL), preview: prevOf(MEM.learnMode === 'exists'), chat: 'Ship the Friday build' }; },
      learnPreview: async (s) => ({ preview: prevOf(MEM.learnMode === 'exists' && s.name === 'release-checklist') }),
      learnSave: async (s) => { MEM.calls.push(['learnSave', clone(s)]); return { ok: true, undoId: 'u1', path: HOME + '\\.claude\\skills\\' + s.name + '\\SKILL.md', replaced: MEM.learnMode === 'exists', bak: MEM.learnMode === 'exists' ? 'SKILL.md.bak' : null }; },
      learnUndo: async (id) => { MEM.calls.push(['learnUndo', id]); return { ok: true, note: MEM.learnMode === 'exists' ? 'Put the old version back.' : 'Removed the skill file.' }; },
      chatImportBundle: async (t) => { MEM.calls.push(['import', String(t).slice(0, 40)]); return /^\{"kind"/.test(String(t)) ? { ok: true, key: 'claude:imp', listed: true, folderMissing: false } : { error: 'This file is not a Tasmeer Multi chat bundle. Pick a file made by "Export chat bundle...".' }; },
      recipes: async () => ({ items: clone(items), options: OPTS }),
      recipeDefaults: async (k) => ({ name: k && k !== 'new' ? 'Ship the Friday build' : '', folder: HOME + '\\code\\shop-api', accountId: 'main-claude', model: 'sonnet', effort: 'high', mode: 'edit', text: '', items: clone(items), options: OPTS }),
      recipeSave: async (id, input) => {
        MEM.calls.push(['recipeSave', id, clone(input)]);
        if (!String(input.name || '').trim()) return { error: 'Give the recipe a name.' }; if (!String(input.folder || '').trim()) return { error: 'Pick a folder for the recipe.' };
        if (input.schedule && input.schedule.when && !String(input.text || '').trim()) return { error: 'A schedule needs a first message to send. Write one.' };
        const row = R(id || 'n' + Date.now(), input.name, input.folder, { accountId: input.accountId, accountText: (ACCTS.find((a) => a.id === input.accountId) || {}).label || '', model: input.model, effort: input.effort, mode: input.mode, text: input.text, schedule: input.schedule && input.schedule.when ? { id: 's9', text: input.schedule.when.kind === 'every' ? 'Every ' + input.schedule.when.hours + ' hours' : 'Every day at ' + input.schedule.when.time, on: true } : null });
        if (id) items = items.map((x) => (x.id === id ? { ...x, ...row, schedule: input.schedule === undefined ? x.schedule : row.schedule } : x)); else items.push(row);
        return { ok: true, id: row.id, items: clone(items), options: OPTS };
      },
      recipeDelete: async (id) => { MEM.calls.push(['recipeDelete', id]); const r = items.find((x) => x.id === id); items = items.filter((x) => x.id !== id); return { ok: true, scheduleKept: !!(r && r.schedule), items: clone(items), options: OPTS }; },
      recipeStart: async (id) => { MEM.calls.push(['recipeStart', id]); const r = items.find((x) => x.id === id); if (r && r.folderMissing) return { error: 'The folder is gone: ' + r.folder }; return { ok: true, key: 'claude:new1' }; },
      chatExportBundle: async () => ({ ok: true }), chatExportSafe: async () => ({ ok: true }),
    });
    const dlgBox = () => $('#memdlg .dialog');
    const fit = (w) => { // nothing leaves the dialog or the window; phone buttons are big enough
      const d = dlgBox(); if (!d) { w.push('no dialog'); return; } const r = d.getBoundingClientRect();
      if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.top < -0.5 || r.bottom > innerHeight + 0.5) w.push('the dialog leaves the window: ' + [r.left, r.top, r.right, r.bottom].map(Math.round));
      for (const n of d.querySelectorAll('*')) { if (n.closest('.mm-diff')) continue; const c = n.getBoundingClientRect(); if (c.width && (c.right > r.right + 1 || c.left < r.left - 1)) { w.push('a ' + n.tagName.toLowerCase() + ' ("' + (n.textContent || '').slice(0, 24) + '") leaves the dialog'); break; } }
      if (phone) for (const b of d.querySelectorAll('button, input:not([type=file]):not([type=checkbox]), select')) { const c = b.getBoundingClientRect(); if (c.width && c.height < 43.5) { w.push('a small target: ' + (b.textContent || b.tagName).slice(0, 20) + ' ' + Math.round(c.height)); break; } }
    };
    const cardsFit = (w) => { for (const c of document.querySelectorAll('#mm-cards .mm-card')) { const r = c.getBoundingClientRect(); if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) w.push('a card leaves the window'); } };
    const W = (id, text, title) => ({ id, text, title, at: Date.now() });
    const openAndWait = async (fn, ms = 300) => { await fn(); await wait(ms); };
    const learn = async (mode, go) => { MEM.learnMode = mode; await openAndWait(() => window.memUI.openLearn('claude:long', { title: 'Ship the Friday build', go }), go ? 500 : 300); };
    Object.assign(STEPS, {
      'notes': async () => { await openAndWait(() => window.memUI.openNotes()); const w = []; if (!/^Call me Tas\./.test($('#memdlg textarea').value)) w.push('the notes are not shown'); if (!/of 2,000 characters/.test($('.mm-count').textContent)) w.push('no counter: ' + $('.mm-count').textContent); if (!press('#memdlg .primary', 'Save').disabled) w.push('Save is on with nothing changed'); fit(w); bad('MEM', w); },
      'notes-empty': async () => { MEM.text = ''; await openAndWait(() => window.memUI.openNotes()); const w = []; if ($('#memdlg textarea').value !== '') w.push('not empty'); if (!/^0 of 2,000/.test($('.mm-count').textContent)) w.push('counter: ' + $('.mm-count').textContent); fit(w); bad('MEM', w); },
      'notes-over': async () => { MEM.text = ''; await openAndWait(() => window.memUI.openNotes()); fillIn($('#memdlg textarea'), 'Always answer in plain words. '.repeat(75)); await wait(100); const w = []; if (!$('.mm-count').classList.contains('over')) w.push('the counter does not warn'); if (!press('#memdlg .primary', 'Save').disabled) w.push('Save is on over the limit'); fit(w); bad('MEM', w); },
      'notes-test': async () => { await openAndWait(() => window.memUI.openNotes()); const w = []; const ta = $('#memdlg textarea'); fillIn(ta, ta.value + '\nNever use em dashes.'); await wait(80); const sv = press('#memdlg .primary', 'Save'); if (sv.disabled) w.push('Save stayed off after a change'); sv.click(); await wait(250);
        const c = MEM.calls.find((x) => x[0] === 'notesSet'); if (!c || !/Never use em dashes\.$/.test(c[1])) w.push('what was saved: ' + JSON.stringify(c)); if (!/^Saved\./.test(($('#memdlg .mm-msg') || {}).textContent || '')) w.push('no saved line'); bad('MEM', w); },
      'remember-card': async () => { MEM.waiting = [W('w1', 'Tasmeer prefers plain words and short sentences in every answer.', 'Fix the upload path on Windows')]; pushWaiting(); await wait(300); const w = []; const c = $('#mm-cards .mm-card[data-kind=remember]'); if (!c) { w.push('no card'); bad('MEM', w); return; } if (!/Claude wants to remember:/.test(c.textContent)) w.push('the card does not say who'); if (!press('#mm-cards button', 'Keep') || !press('#mm-cards button', 'Discard')) w.push('Keep or Discard missing'); cardsFit(w); bad('MEM', w); },
      'remember-many': async () => { MEM.waiting = Array.from({ length: 5 }, (_, i) => W('w' + i, i === 1 ? 'A much longer note that goes on and on so that the card has to wrap it over several lines and still stay inside the window, with a path like C:\\Users\\someone\\code\\a-very-long-folder-name\\file.js in it.' : 'Note number ' + (i + 1), 'A chat with a title')); pushWaiting(); await wait(300); const w = []; const n = document.querySelectorAll('#mm-cards .mm-card').length; if (n !== 3) w.push(n + ' cards, 3 expected'); if (!/2 more notes waiting/.test(($('#mm-cards .mm-more') || {}).textContent || '')) w.push('no "2 more" line'); cardsFit(w); bad('MEM', w); },
      'remember-test': async () => { MEM.waiting = [W('w1', 'Reply in plain words', 'Chat A'), W('w2', 'Use US dates', 'Chat B')]; pushWaiting(); await wait(250); const w = []; press('#mm-cards button', 'Discard').click(); await wait(250); if (document.querySelectorAll('#mm-cards .mm-card').length !== 1) w.push('Discard did not remove the card'); if (MEM.text.includes('Reply in plain words')) w.push('a discarded note was added'); press('#mm-cards button', 'Keep').click(); await wait(250); if (!MEM.text.includes('- Use US dates')) w.push('Keep did not add the note'); if (document.querySelectorAll('#mm-cards .mm-card').length) w.push('a card stayed'); bad('MEM', w); },
      'learn-intro': async () => { await learn('new', false); const w = []; if (!/costs one helper run/.test($('#memdlg').textContent)) w.push('the cost is not said'); if (!press('#memdlg .primary', 'Make a skill')) w.push('no start button'); if (!$('#memdlg input[type=checkbox]')) w.push('no auto switch'); else if ($('#memdlg input[type=checkbox]').checked) w.push('auto is on by default'); fit(w); bad('MEM', w); },
      'learn-working': async () => { await learn('wait', true); const w = []; if (!$('#memdlg [role=progressbar]')) w.push('no progress bar'); if (!/Reading "Ship the Friday build"/.test($('#memdlg').textContent)) w.push('does not say what it reads'); fit(w); bad('MEM', w); },
      'learn-proposal': async () => { await learn('new', true); const w = []; if ($('#memdlg input').value !== 'release-checklist') w.push('the name is not filled'); if (!/1\. Run the whole test suite/.test($('#memdlg textarea').value)) w.push('no instructions'); if (!press('#memdlg .primary', 'Save skill')) w.push('no Save skill'); if (shown('#memdlg .mm-diffbox')) w.push('a difference shows for a new skill'); if (!/Saved to .*SKILL\.md/.test($('#memdlg .mm-path').textContent)) w.push('no path'); fit(w); bad('MEM', w); },
      'learn-diff': async () => { await learn('exists', true); const w = []; if (!press('#memdlg .primary', 'Replace skill')) w.push('no Replace button'); if (!shown('#memdlg .mm-diffbox') || !/SKILL\.md\.bak/.test($('#memdlg .mm-diffbox').textContent)) w.push('the .bak is not said'); if (!document.querySelector('#memdlg .mm-dl.add') || !document.querySelector('#memdlg .mm-dl.del')) w.push('no added and removed lines'); fit(w); bad('MEM', w); },
      'learn-error': async () => { await learn('error', true); const w = []; if (!/did not give a skill/.test(($('#memdlg .mm-msg') || {}).textContent || '')) w.push('no error line'); if (!press('#memdlg .primary', /^Try again/)) w.push('no Try again'); fit(w); bad('MEM', w); },
      'learn-test': async () => { await learn('exists', true); const w = []; fillIn($('#memdlg textarea'), $('#memdlg textarea').value + '\n5. Close the ticket.'); press('#memdlg .primary', 'Replace skill').click(); await wait(300);
        const sv = MEM.calls.find((x) => x[0] === 'learnSave'); if (!sv || !/5\. Close the ticket\./.test(sv[1].body)) w.push('the edit was not saved: ' + JSON.stringify(sv && sv[1].body.slice(-40))); if (!/kept as SKILL\.md\.bak/.test($('#memdlg').textContent)) w.push('the .bak is not said after saving');
        press('#memdlg .primary', 'Undo').click(); await wait(250); if (!MEM.calls.some((x) => x[0] === 'learnUndo')) w.push('Undo did not call'); if (!/Put the old version back/.test(($('#memdlg .mm-msg') || {}).textContent || '')) w.push('no undone line'); if (press('#memdlg .primary', 'Undo')) w.push('Undo stayed after use'); bad('MEM', w); },
      'learn-saved': async () => { await learn('new', true); press('#memdlg .primary', 'Save skill').click(); await wait(300); const w = []; if (!/Saved to .*release-checklist/.test($('#memdlg').textContent)) w.push('no saved line'); if (!press('#memdlg .primary', 'Undo')) w.push('no Undo'); fit(w); bad('MEM', w); },
      'learn-offer': async () => { emit('learn-offer', { key: 'claude:long', title: 'Ship the Friday build', steps: 23 }); await wait(300); const w = []; const c = $('#mm-cards .mm-card[data-kind=learn]'); if (!c) { w.push('no card'); bad('MEM', w); return; } if (!/costs one helper run/.test(c.textContent)) w.push('the cost is not said'); if (!press('#mm-cards button', 'Not now')) w.push('no Not now'); cardsFit(w); bad('MEM', w); },
      'recipes-list': async () => { items = clone(FEW); await openAndWait(() => window.memUI.openRecipes()); const w = []; const n = document.querySelectorAll('#memdlg .mm-item').length; if (n !== 4) w.push(n + ' rows, 4 expected'); if (!/not on this PC any more/.test($('#memdlg').textContent)) w.push('the missing folder is not said'); if (!/On weekdays at 9:00 AM/.test($('#memdlg').textContent)) w.push('the schedule is not shown'); fit(w); bad('MEM', w); },
      'recipes-empty': async () => { items = []; await openAndWait(() => window.memUI.openRecipes()); const w = []; if (!/No recipes yet/.test(($('#memdlg .mm-empty') || {}).textContent || '')) w.push('no empty text'); fit(w); bad('MEM', w); },
      'recipes-many': async () => { items = clone(MANY); await openAndWait(() => window.memUI.openRecipes()); const w = []; if (document.querySelectorAll('#memdlg .mm-item').length !== 18) w.push('rows'); const d = dlgBox(); if (d.scrollHeight <= d.clientHeight) w.push('no scrolling inside the dialog'); fit(w); bad('MEM', w); },
      'recipes-long': async () => { items = [clone(LONG), ...clone(FEW).slice(0, 1)]; await openAndWait(() => window.memUI.openRecipes()); const w = []; fit(w); bad('MEM', w); },
      'recipe-edit': async () => { items = clone(FEW); await openAndWait(() => window.memUI.openRecipes()); [...document.querySelectorAll('#memdlg .mm-act button')].find((b) => b.textContent === 'Edit').click(); await wait(250); const w = []; if ($('#memdlg input').value !== 'Weekly review') w.push('the name is not filled in'); if (!press('#memdlg button', 'Save')) w.push('no Save'); if (![...document.querySelectorAll('#memdlg select')].some((s) => [...s.options].some((o) => /Keep its schedule/.test(o.textContent)))) w.push('no "Keep its schedule"'); fit(w); bad('MEM', w); },
      'recipe-edit-new': async () => { items = clone(FEW); await openAndWait(() => window.memUI.openRecipes()); press('#memdlg .primary', 'New recipe').click(); await wait(250); const w = []; if ($('#memdlg input').value !== '') w.push('the name is not empty'); const sc = [...document.querySelectorAll('#memdlg select')].pop(); sc.value = 'daily'; sc.dispatchEvent(new Event('change', { bubbles: true })); await wait(100); if (!$('#memdlg input[type=time]')) w.push('no time field'); fit(w); bad('MEM', w); },
      'recipe-error': async () => { items = clone(FEW); await openAndWait(() => window.memUI.openRecipes()); press('#memdlg .primary', 'New recipe').click(); await wait(250); press('#memdlg .primary', 'Save').click(); await wait(250); const w = []; if (!/Give the recipe a name/.test(($('#memdlg .mm-msg.err') || {}).textContent || '')) w.push('no name error'); fit(w); bad('MEM', w); },
      'recipe-from-chat': async () => { items = clone(FEW); emit('ask', { kind: 'recipe-chat', key: 'claude:long' }); await wait(500); const w = []; const ins = [...document.querySelectorAll('#memdlg input')]; if (!ins[0] || ins[0].value !== 'Ship the Friday build') w.push('the chat name is not filled: "' + (ins[0] && ins[0].value) + '"'); if (!ins[1] || !/code\\shop-api/.test(ins[1].value)) w.push('the chat folder is not filled'); fit(w); bad('MEM', w); },
      'recipes-test': async () => { items = clone(FEW); await openAndWait(() => window.memUI.openRecipes()); const w = []; // start, delete (asks once), create
        [...document.querySelectorAll('#memdlg .mm-item')][1].querySelectorAll('button')[2].click(); await wait(250); if (!MEM.calls.some((x) => x[0] === 'recipeStart' && x[1] === 'r2')) w.push('Start did not call'); if (shown('#memdlg')) w.push('the dialog stayed after starting');
        await window.memUI.openRecipes(); await wait(250); const row = () => [...document.querySelectorAll('#memdlg .mm-item')][1]; [...row().querySelectorAll('button')].find((b) => b.textContent === 'Delete').click(); await wait(120); if (!/Delete it\?/.test(row().textContent)) w.push('Delete did not ask once more'); [...row().querySelectorAll('button')].find((b) => b.textContent === 'Keep').click(); await wait(100); if (document.querySelectorAll('#memdlg .mm-item').length !== 4) w.push('Keep deleted it');
        [...row().querySelectorAll('button')].find((b) => b.textContent === 'Delete').click(); await wait(100); [...row().querySelectorAll('button')].find((b) => b.textContent === 'Delete').click(); await wait(250); if (document.querySelectorAll('#memdlg .mm-item').length !== 3) w.push('after delete: ' + document.querySelectorAll('#memdlg .mm-item').length);
        press('#memdlg .primary', 'New recipe').click(); await wait(200); fillIn($('#memdlg input'), 'Morning triage'); fillIn($('#memdlg textarea'), 'Look at the new issues.'); const sel = [...document.querySelectorAll('#memdlg select')].pop(); sel.value = 'weekdays'; sel.dispatchEvent(new Event('change', { bubbles: true })); await wait(80); fillIn($('#memdlg input[type=time]'), '08:30'); press('#memdlg .primary', 'Save').click(); await wait(300);
        const sv = MEM.calls.filter((x) => x[0] === 'recipeSave').pop(); if (!sv || sv[2].name !== 'Morning triage' || !sv[2].schedule || sv[2].schedule.when.time !== '08:30') w.push('what was saved: ' + JSON.stringify(sv)); if (document.querySelectorAll('#memdlg .mm-item').length !== 4) w.push('the new recipe is not in the list'); bad('MEM', w); },
      'recipes-new': async () => { items = clone(FEW); await wait(900); await window.memUI.refreshWelcome(); await wait(300); const w = []; const chips = document.querySelectorAll('#mm-welcome .mm-chip'); if (chips.length !== 4) w.push(chips.length + ' recipe buttons, 4 expected'); if (!/Save these settings as a recipe/.test(($('#mm-welcome') || {}).textContent || '')) w.push('no save link'); const r = ($('#mm-welcome') || { getBoundingClientRect: () => ({ left: 0, right: 0 }) }).getBoundingClientRect(); if (r.left < -0.5 || r.right > innerWidth + 0.5) w.push('the row leaves the window'); if (!shown('#welcome')) w.push('the new-chat screen is not showing'); bad('MEM', w); },
      'recipes-new-empty': async () => { items = []; await wait(900); await window.memUI.refreshWelcome(); await wait(300); const w = []; if (document.querySelectorAll('#mm-welcome .mm-chip').length) w.push('buttons with no recipes'); if (!/Save these settings as a recipe/.test(($('#mm-welcome') || {}).textContent || '')) w.push('no save link'); bad('MEM', w); },
      'import': async () => { await openAndWait(() => window.memUI.openImport()); const w = []; if (!press('#memdlg .primary', 'Choose a file...')) w.push('no Choose button'); if (!/Nothing you have is overwritten/.test($('#memdlg').textContent)) w.push('no promise'); fit(w); bad('MEM', w); },
      'import-test': async () => { await openAndWait(() => window.memUI.openImport()); const w = []; const set = async (text) => { const f = $('#memdlg input[type=file]'); const dt = new DataTransfer(); dt.items.add(new File([text], 'chat.chat.json', { type: 'application/json' })); f.files = dt.files; f.dispatchEvent(new Event('change', { bubbles: true })); await wait(300); };
        await set('this is not a bundle'); if (!/not a Tasmeer Multi chat bundle/.test(($('#memdlg .mm-msg.err') || {}).textContent || '')) w.push('junk was not refused in plain words'); await set('{"kind":"tasmeer-multi-chat"}'); if (!/Imported\. The chat is open now/.test(($('#memdlg .mm-msg.ok') || {}).textContent || '')) w.push('no imported line'); fit(w); bad('MEM', w); },
    });
    // the phone: the same states, and the settings sheet's Memory group
    STEPS['phone-settings-memory'] = async () => { $('#phone-more').click(); await wait(400); const w = []; const labels = [...document.querySelectorAll('.tm-layer .tm-label')].map((x) => x.textContent); for (const l of ['Notes for every chat', 'Recipes', 'Import chat bundle']) if (!labels.includes(l)) w.push('no "' + l + '" row'); bad('MEM', w); };
    for (const n of ['notes', 'notes-over', 'remember-card', 'remember-many', 'learn-intro', 'learn-proposal', 'learn-diff', 'learn-saved', 'learn-offer', 'recipes-list', 'recipes-long', 'recipe-edit', 'recipe-edit-new', 'recipe-error', 'import', 'notes-test', 'recipes-test', 'learn-test']) STEPS['phone-' + n] = async () => { await wait(350); await STEPS[n](); };
    STEPS['phone-recipes-new'] = async () => { $('#new').click(); await wait(450); await STEPS['recipes-new'](); }; // the phone opens on the list: New chat first
  }
  if (window.demoPlace) window.demoPlace({ emit, on, STEPS, wait, chats: () => sessions, now, prefsBy, sayPlace: (key, p) => { placeBy[key] = p; } }); // this PC or Claude's cloud (Dec 29, 2026): src/demo/place.js
  if (window.demoTalk && !phone && q.get('where') !== 'server') window.demoTalk({ emit, on, STEPS, wait, now }); // talk to type (Dec 30, 2026): src/demo/talk.js
  if (window.demoJam) window.demoJam({ emit, on, STEPS, wait, chats: () => sessions, now }); // a jam (Dec 31, 2026): src/demo/jam.js
  if (window.demoProjects) window.demoProjects({ emit, on, STEPS, wait, chats: () => sessions, now, prefsBy }); // projects (Dec 24, 2026): src/demo/projects.js
  window.addEventListener('load', () => setTimeout(async () => { try { await (STEPS[phone || state] || (() => {}))(); } catch (e) { console.error('demo step', e); } window.__demoReady = true; }, 350));
})();
