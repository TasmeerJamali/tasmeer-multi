// One line-icon set for the whole app: 16 px grid, 1.5 px stroke, round ends, coloured like its text.
// Replaces the emoji and glyphs (pin, folder, mic, speaker, star, sun, moon...) that stood in for icons.
(function () {
  const P = {
    plus: '<path d="M8 3.25v9.5M3.25 8h9.5"/>',
    search: '<circle cx="7.1" cy="7.1" r="4.35"/><path d="M10.4 10.4l3.1 3.1"/>',
    sidebar: '<rect x="2.25" y="3" width="11.5" height="10" rx="2"/><path d="M6.25 3v10"/>',
    changes: '<rect x="2.25" y="2.5" width="11.5" height="11" rx="2"/><path d="M5.25 6h3M6.75 4.5v3M9 10.5h2.75"/>', // a file with a plus and a minus: what changed
    terminal: '<rect x="2.25" y="3" width="11.5" height="10" rx="2"/><path d="M5 6.5L7 8l-2 1.5M8.75 10h2.5"/>', // a window with a prompt: the terminal
    sidechat: '<rect x="2.25" y="3" width="11.5" height="10" rx="2"/><path d="M9.75 3v10"/><path d="M11.75 6.25h-0.01M11.75 8h-0.01"/>', // the sidebar, on the right: a side chat
    pin: '<path d="M6 2.5h4M6.75 2.5l-.35 3.6L4.25 8.5h7.5L9.6 6.1 9.25 2.5M8 8.5v5"/>',
    folder: '<path d="M2.25 5A1.5 1.5 0 0 1 3.75 3.5h2.3l1.5 1.5h4.7A1.5 1.5 0 0 1 13.75 6.5v5a1.5 1.5 0 0 1-1.5 1.5h-8.5a1.5 1.5 0 0 1-1.5-1.5z"/>',
    star: '<path d="M8 2.6l1.65 3.4 3.75.5-2.73 2.6.68 3.7L8 11l-3.35 1.8.68-3.7L2.6 6.5l3.75-.5z"/>',
    starFill: '<path fill="currentColor" d="M8 2.6l1.65 3.4 3.75.5-2.73 2.6.68 3.7L8 11l-3.35 1.8.68-3.7L2.6 6.5l3.75-.5z"/>',
    archive: '<rect x="2.25" y="3" width="11.5" height="3" rx="1"/><path d="M3.25 6v6a1 1 0 0 0 1 1h7.5a1 1 0 0 0 1-1V6M6.5 8.75h3"/>',
    refresh: '<path d="M13 7.5A5 5 0 1 1 11.5 4M13 2.75V5.5h-2.75"/>',
    sun: '<circle cx="8" cy="8" r="2.75"/><path d="M8 1.75v1.5M8 12.75v1.5M1.75 8h1.5M12.75 8h1.5M3.6 3.6l1.05 1.05M11.35 11.35l1.05 1.05M3.6 12.4l1.05-1.05M11.35 4.65l1.05-1.05"/>',
    moon: '<path d="M13.25 9.6A5.5 5.5 0 0 1 6.4 2.75a5.5 5.5 0 1 0 6.85 6.85z"/>',
    system: '<circle cx="8" cy="8" r="5.5"/><path fill="currentColor" stroke="none" d="M8 2.5a5.5 5.5 0 0 1 0 11z"/>',
    chevronDown: '<path d="M4.5 6.25L8 9.75l3.5-3.5"/>',
    chevronRight: '<path d="M6.25 4.5L9.75 8l-3.5 3.5"/>',
    chevronLeft: '<path d="M9.75 4.5L6.25 8l3.5 3.5"/>',
    copy: '<rect x="5.25" y="5.25" width="8.5" height="8.5" rx="1.75"/><path d="M10.75 5.25V4a1.75 1.75 0 0 0-1.75-1.75H4A1.75 1.75 0 0 0 2.25 4v5A1.75 1.75 0 0 0 4 10.75h1.25"/>',
    bolt: '<path fill="currentColor" d="M8.75 1.75L3.5 9h3.75L7 14.25 12.5 7H8.75z"/>', // a speed is on (Dec 31, 2026)
    check: '<path d="M3.5 8.5l3 3 6-7"/>',
    clip: '<path d="M11.5 7.25L7.1 11.65a2.4 2.4 0 0 1-3.4-3.4l4.9-4.9a1.6 1.6 0 0 1 2.25 2.25L6.1 10.35a.8.8 0 0 1-1.15-1.15l4.15-4.15"/>',
    mic: '<rect x="5.75" y="2" width="4.5" height="7.5" rx="2.25"/><path d="M3.5 7.75a4.5 4.5 0 0 0 9 0M8 12.25V14"/>',
    speaker: '<path d="M2.5 6.1h2.4L8 3.25v9.5L4.9 9.9H2.5z"/><path d="M10.6 5.6a3.4 3.4 0 0 1 0 4.8M12.3 3.9a5.8 5.8 0 0 1 0 8.2"/>',
    speakerOff: '<path d="M2.5 6.1h2.4L8 3.25v9.5L4.9 9.9H2.5z"/><path d="M10.5 6.25l3 3.5M13.5 6.25l-3 3.5"/>',
    globe: '<circle cx="8" cy="8" r="5.75"/><path d="M2.25 8h11.5M8 2.25c1.6 1.6 2.4 3.5 2.4 5.75S9.6 12.15 8 13.75C6.4 12.15 5.6 10.25 5.6 8S6.4 3.85 8 2.25z"/>',
    file: '<path d="M4 2.25h4.75L12 5.5v8.25H4z"/><path d="M8.75 2.25V5.5H12"/>',
    send: '<path d="M8 12.75V3.5M3.75 7.5L8 3.25l4.25 4.25" stroke-width="1.9"/>',
    stop: '<rect x="4.5" y="4.5" width="7" height="7" rx="1.5" fill="currentColor" stroke="none"/>',
    close: '<path d="M4.25 4.25l7.5 7.5M11.75 4.25l-7.5 7.5"/>',
    more: '<circle cx="3.75" cy="8" r=".9" fill="currentColor"/><circle cx="8" cy="8" r=".9" fill="currentColor"/><circle cx="12.25" cy="8" r=".9" fill="currentColor"/>',
    wave: '<path d="M2.5 8h1.2M5.2 5.75v4.5M7.6 3.75v8.5M10 5.75v4.5M12.4 7.25v1.5"/>',
    alert: '<path d="M8 2.5l6 10.5H2z"/><path d="M8 6.5v3M8 11.25v.01"/>',
    // a message going to another chat, and one coming from another chat
    forward: '<path d="M2.75 12.5v-1.25A3.75 3.75 0 0 1 6.5 7.5h6.25M9.75 4.5l3 3-3 3"/>',
    clock: '<circle cx="8" cy="8" r="5.5"/><path d="M8 4.75V8l2.25 1.5"/>', // a scheduled message (Dec 18, 2026)
    incoming: '<path d="M13.25 12.5v-1.25A3.75 3.75 0 0 0 9.5 7.5H3.25M6.25 4.5l-3 3 3 3"/>',
    // our own menu (Dec 20, 2026): one icon per kind of action, so the eye finds the item before reading it
    open: '<path d="M9.5 2.75h3.75V6.5M13.25 2.75L7.75 8.25"/><path d="M11.25 9.5v2.75a1 1 0 0 1-1 1h-6.5a1 1 0 0 1-1-1v-6.5a1 1 0 0 1 1-1H6.5"/>', // out of the list, into the chat
    fork: '<circle cx="4.75" cy="3.75" r="1.5"/><circle cx="4.75" cy="12.25" r="1.5"/><circle cx="11.25" cy="5.25" r="1.5"/><path d="M4.75 5.25v5.5M11.25 6.75c0 2.75-6.5 1.25-6.5 4"/>', // a branch: a copy that goes its own way
    edit: '<path d="M10.75 2.75l2.5 2.5-7.5 7.5H3.25v-2.5z"/><path d="M9.25 4.25l2.5 2.5"/>', // rename
    trash: '<path d="M3 4.5h10M6.25 4.5V3.25h3.5V4.5M4.25 4.5l.6 8.1a1 1 0 0 0 1 .9h4.3a1 1 0 0 0 1-.9l.6-8.1M6.75 7v4M9.25 7v4"/>', // delete
    export: '<path d="M8 10V2.75M5.25 5.5L8 2.75l2.75 2.75"/><path d="M3 9.5v2.75a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V9.5"/>', // out of the app, to a file
    import: '<path d="M8 2.75V10M5.25 7.25L8 10l2.75-2.75"/><path d="M3 9.5v2.75a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V9.5"/>', // into the app, from a file
    select: '<rect x="2.75" y="2.75" width="10.5" height="10.5" rx="2.5"/><path d="M5.5 8.25l1.75 1.75 3.25-3.5"/>', // pick several chats
    bookmark: '<path d="M4.25 2.75h7.5v10.5L8 10.5l-3.75 2.75z"/>', // a recipe: kept to start again
    spark: '<path d="M7.25 2.5c.4 2.6 1.4 3.6 4 4-2.6.4-3.6 1.4-4 4-.4-2.6-1.4-3.6-4-4 2.6-.4 3.6-1.4 4-4z"/><path d="M12.25 10.25v3M10.75 11.75h3"/>', // learn: a lesson drawn out of a chat
    flag: '<path d="M3.75 13.5V2.75M3.75 3.25h7.75l-1.75 2.5 1.75 2.5H3.75"/>', // a checkpoint: a mark to come back to
    cut: '<circle cx="4.5" cy="11.25" r="1.75"/><circle cx="11.5" cy="11.25" r="1.75"/><path d="M5.6 9.9L11.5 2.75M10.4 9.9L4.5 2.75"/>',
    paste: '<rect x="3.25" y="3.5" width="9.5" height="10" rx="1.5"/><path d="M6 3.5V2.5h4v1M6 3.5v1.25h4V3.5"/>',
    shield: '<path d="M8 2.5l4.75 1.75v3.5c0 3-2.1 4.9-4.75 5.75-2.65-.85-4.75-2.75-4.75-5.75v-3.5z"/>', // unattended runs: what they may do
    bell: '<path d="M4.25 11V7.25a3.75 3.75 0 0 1 7.5 0V11l1 1.25H3.25zM6.75 13.75h2.5"/>', // messages when you are away
    note: '<path d="M3.75 2.75h6l2.5 2.5v8h-8.5z"/><path d="M6 7.5h4M6 10h4"/>', // notes given to every chat
    arrowUp: '<path d="M8 13V3.25M4.25 7L8 3.25 11.75 7"/>',
    arrowDown: '<path d="M8 3v9.75M4.25 9L8 12.75 11.75 9"/>',
    // projects (Dec 24, 2026): the list of tasks, where one runs, a pull request, and the four states a task can rest in
    tasks: '<path d="M2.5 4.4l1.2 1.2 2-2.3M8.25 4.5h5.25M2.5 10.9l1.2 1.2 2-2.3M8.25 11h5.25"/>',
    jam: '<path d="M3.25 2.5v11M8 2.5v11M12.75 2.5v11M3.25 5.25c0 3.2 9.5 1.4 9.5 5.2"/>', // three lanes and a call from one to another: a jam (Dec 31, 2026)
    play: '<path d="M5.25 3.4l7 4.6-7 4.6z"/>',
    cloud: '<path d="M4.9 12.5a2.9 2.9 0 0 1-.35-5.78 3.75 3.75 0 0 1 7.2 1.03 2.4 2.4 0 0 1-.4 4.75z"/>',
    pc: '<rect x="2.25" y="3" width="11.5" height="7.75" rx="1.5"/><path d="M8 10.75v2.5M5.75 13.25h4.5"/>',
    pr: '<circle cx="4.5" cy="3.9" r="1.5"/><circle cx="4.5" cy="12.1" r="1.5"/><circle cx="11.5" cy="12.1" r="1.5"/><path d="M4.5 5.4v5.2M11.5 10.6V6.4a1.75 1.75 0 0 0-1.75-1.75H7.75M9.4 2.9L7.65 4.65 9.4 6.4"/>',
    chevronUp: '<path d="M4.5 9.75L8 6.25l3.5 3.5"/>',
    stWaiting: '<circle cx="8" cy="8" r="5.5"/><path fill="currentColor" stroke="none" d="M8 4.75a3.25 3.25 0 0 1 0 6.5z"/>',
    stReview: '<circle cx="8" cy="8" r="5.5"/><circle cx="8" cy="8" r="2.25" fill="currentColor" stroke="none"/>',
    stQueued: '<circle cx="8" cy="8" r="5.5" stroke-dasharray="1.75 1.7"/>',
    stDone: '<circle cx="8" cy="8" r="6" fill="currentColor" stroke="none"/><path d="M5.5 8.2l1.75 1.75 3.25-3.7" stroke="var(--bg)"/>',
    key: '<circle cx="5.5" cy="10.5" r="2.75"/><path d="M7.5 8.5l5.25-5.25M10.75 5.25l1.5 1.5"/>', // sign in, a key or a model
  };
  const svg = (name, size = 16, cls = '') => `<svg class="ic${cls ? ' ' + cls : ''}" viewBox="0 0 16 16" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
  window.icon = svg;
  window.iconEl = (name, size, cls) => { const t = document.createElement('template'); t.innerHTML = svg(name, size, cls); return t.content.firstElementChild; };
  // fill every [data-icon] placeholder in the static page
  window.paintIcons = (root = document) => { for (const n of root.querySelectorAll('[data-icon]')) { n.innerHTML = svg(n.dataset.icon, Number(n.dataset.size) || 16); } };
})();
