// The browser tools a chat gets (Nov 30, 2026): the user's own Chrome, Edge or Brave profiles, plugged into
// Tasmeer Multi with the app's extension. Listed by the app's MCP server (src/mcp/tm-tools.cjs) and answered
// by the app (src/browsers/tools.js). In a run their names are mcp__tasmeer_multi__<name>.
const BROWSER = { type: 'string', description: "Which browser, when more than one is connected: a name from browser_list, like Chrome 'Personal'." };
const TAB = { type: 'number', description: 'Tab id from browser_list or browser_open. Default: the tab this chat used last in that browser, else its active tab.' };
const NAME = { type: 'string', description: 'Or the name of the thing, as browser_read shows it ("Save"): exact (case and spaces ignored), else the one that contains it. If several fit, the answer lists them with numbers.' };
const READ = { type: 'boolean', description: 'true: wait for the page to settle after this and answer with the fresh page as browser_read would (add it when you want to see the result; saves a call).' };
const obj = (properties, required) => ({ type: 'object', properties, ...(required ? { required } : {}) });

const BROWSER_TOOLS = [{
  name: 'browser_list',
  description: "The user's own browsers plugged into Tasmeer Multi on this PC and the tabs open in each; use these tools for any browser work. To do several things in a row, give them to browser_batch in one call.",
  inputSchema: obj({ browser: BROWSER }),
}, {
  name: 'browser_open',
  description: 'Opens a page in a new tab (in the "Tasmeer Multi" tab group), or in the given tab, and waits for it to load. It works in the background and never takes the screen from the user; give "show" only when the user wants to watch.',
  inputSchema: obj({
    url: { type: 'string', description: 'The address to open, like https://example.com.' },
    tab: { type: 'number', description: 'Open it in this tab (an id from browser_list) instead of a new one.' },
    show: { type: 'boolean', description: 'true brings the tab to the front, for when the user wants to watch. Default: the tab stays in the background.' },
    browser: BROWSER,
  }, ['url']),
}, {
  name: 'browser_read',
  description: 'The page\'s text and a numbered list of the things on it you can click or type into. When you already know the words on a thing, name it ("name") instead of reading first.',
  inputSchema: obj({ tab: TAB, browser: BROWSER }),
}, {
  name: 'browser_screenshot',
  description: 'A picture of what the tab shows now, saved as a JPEG file. Give "zoom" (a box in pixels of the last screenshot) or "element" to see a part of the page bigger (up to 2x); click points stay in the whole-screen screenshot.',
  inputSchema: obj({
    zoom: obj({
      x: { type: 'number', description: 'Pixels from the left of the last screenshot.' },
      y: { type: 'number', description: 'Pixels from the top of the last screenshot.' },
      width: { type: 'number', description: 'Width of the box, in pixels of the last screenshot.' },
      height: { type: 'number', description: 'Height of the box, in pixels of the last screenshot.' },
    }, ['x', 'y', 'width', 'height']),
    element: { type: 'number', description: 'Or zoom on this element (a number from browser_read).' },
    tab: TAB, browser: BROWSER,
  }),
}, {
  name: 'browser_click',
  description: "Clicks like a person, by element number or by point: left, right (the page's own menu, if it has one) or middle button, once, twice or three times, with keys like ctrl or shift held.",
  inputSchema: obj({
    element: { type: 'number', description: 'The number of the thing to click, from browser_read or browser_find.' },
    name: NAME,
    x: { type: 'number', description: 'Or a point: pixels from the left of the last screenshot.' },
    y: { type: 'number', description: 'Pixels from the top of the last screenshot.' },
    button: { type: 'string', enum: ['left', 'right', 'middle'], description: 'Which button. Default: left.' },
    count: { type: 'number', description: '1, 2 (double click) or 3 (triple click). Default: 1.' },
    modifiers: { type: 'string', description: 'Keys held during the click: "ctrl", "shift", "alt", "meta", or several like "ctrl+shift".' },
    read: READ,
    tab: TAB, browser: BROWSER,
  }),
}, {
  name: 'browser_hover',
  description: 'Moves the pointer over a thing and leaves it there, so menus and tips that open on hover show (then browser_read or browser_screenshot).',
  inputSchema: obj({
    element: { type: 'number', description: 'The number of the thing to hover over, from browser_read or browser_find.' },
    name: NAME,
    x: { type: 'number', description: 'Or a point: pixels from the left of the last screenshot.' },
    y: { type: 'number', description: 'Pixels from the top of the last screenshot.' },
    read: READ,
    tab: TAB, browser: BROWSER,
  }),
}, {
  name: 'browser_drag',
  description: 'Drags from one spot to another with the mouse: a slider handle, a card into a column, a file onto a drop zone. Pages with HTML drag and drop work too.',
  inputSchema: obj({
    from: obj({
      element: { type: 'number', description: 'The number of the thing to pick up, from browser_read or browser_find.' },
      name: NAME,
      x: { type: 'number', description: 'Or a point: pixels from the left of the last screenshot.' },
      y: { type: 'number', description: 'Pixels from the top of the last screenshot.' },
    }),
    to: obj({
      element: { type: 'number', description: 'The number of the thing to drop on, from browser_read or browser_find.' },
      name: NAME,
      x: { type: 'number', description: 'Or a point: pixels from the left of the last screenshot.' },
      y: { type: 'number', description: 'Pixels from the top of the last screenshot.' },
    }),
    read: READ,
    tab: TAB, browser: BROWSER,
  }, ['from', 'to']),
}, {
  name: 'browser_type',
  description: 'Types into an element, or into the focused one, key by key like a person; never into password, one-time code or card fields.',
  inputSchema: obj({
    text: { type: 'string', description: 'What to type.' },
    element: { type: 'number', description: 'The number of the box to type into, from browser_read or browser_find. Default: the focused one.' },
    name: NAME,
    clear: { type: 'boolean', description: 'true: replace what the box holds. Default: add to it.' },
    submit: { type: 'boolean', description: 'true: press Enter after typing.' },
    read: READ,
    tab: TAB, browser: BROWSER,
  }, ['text']),
}, {
  name: 'browser_keys',
  description: 'Presses keys.',
  inputSchema: obj({
    keys: { type: 'string', description: 'Keys to press, one after another, separated by spaces, like "Enter", "ctrl+a" or "Tab Tab Enter".' },
    repeat: { type: 'number', description: 'Press the whole sequence this many times, 1 to 50 (like "ArrowDown" 3 times). Default: 1.' },
    read: READ,
    tab: TAB, browser: BROWSER,
  }, ['keys']),
}, {
  name: 'browser_scroll',
  description: 'Scrolls like a mouse wheel over a spot: an element, a point, else where the pointer last was. Use an element or point inside a pane (a log, a list) to scroll that pane.',
  inputSchema: obj({
    direction: { type: 'string', enum: ['up', 'down', 'left', 'right'], description: 'up, down, left or right (left and right move a wide board or table sideways).' },
    amount: { type: 'number', description: 'How far, in pixels. Default: about one screen.' },
    element: { type: 'number', description: 'Scroll over this element (a number from browser_read or browser_find).' },
    name: NAME,
    x: { type: 'number', description: 'Or over a point: pixels from the left of the last screenshot.' },
    y: { type: 'number', description: 'Pixels from the top of the last screenshot.' },
    tab: TAB, browser: BROWSER,
  }, ['direction']),
}, {
  name: 'browser_wait',
  description: 'Waits until the page has loaded and stopped changing for half a second and, if you give text, until that text is on it (or, with gone, until it is not), up to a number of seconds (default 10, at most 30). Give the text you expect when you know it. Use this instead of waiting in a shell.',
  inputSchema: obj({
    text: { type: 'string', description: 'Wait until this text is on the page.' },
    gone: { type: 'string', description: 'Or wait until this text is no longer on the page (a "Loading..." note).' },
    seconds: { type: 'number', description: 'Longest wait, in seconds (default 10, at most 30).' },
    tab: TAB, browser: BROWSER,
  }),
}, {
  name: 'browser_find',
  description: 'Looks for words on the page, also inside web components: the things to click or type into that match (up to 20, with numbers for browser_click and browser_type) and the text lines that match (up to 10). Use it on big pages, where browser_read lists only the first 300 things.',
  inputSchema: obj({
    text: { type: 'string', description: 'The words to look for (all of them must match, in any case).' },
    kind: { type: 'string', description: 'Only this kind of thing: button, link, text box, text area, select, checkbox, radio, tab, menu item, summary, clickable, editable.' },
    tab: TAB, browser: BROWSER,
  }, ['text']),
}, {
  name: 'browser_select',
  description: 'Chooses from a native dropdown (a select box, also one that lets you pick several) by the words an option shows. A dropdown the page draws itself is not native: click it, then click the option.',
  inputSchema: obj({
    options: { type: 'array', items: { type: 'string' }, description: 'The option to choose, as it reads (several only for a box that takes several). Exact words, else the one option that contains them, else its value.' },
    element: { type: 'number', description: 'The number of the dropdown, from browser_read or browser_find.' },
    name: NAME,
    read: READ,
    tab: TAB, browser: BROWSER,
  }, ['options']),
}, {
  name: 'browser_upload',
  description: "Attaches files through the page's own upload button, like a person choosing them in the file window. Whole paths to real files only (each up to 100 MB; secrets files such as .env or keys are refused).",
  inputSchema: obj({
    files: { type: 'array', items: { type: 'string' }, description: 'Whole paths, like C:\\Users\\you\\file.pdf.' },
    element: { type: 'number', description: "The number of the page's upload button, from browser_read or browser_find." },
    name: NAME,
    tab: TAB, browser: BROWSER,
  }, ['files']),
}, {
  name: 'browser_nav',
  description: "The browser's own back, forward and reload for a tab; the answer says which page it landed on.",
  inputSchema: obj({
    go: { type: 'string', enum: ['back', 'forward', 'reload'], description: 'back, forward or reload.' },
    read: READ,
    tab: TAB, browser: BROWSER,
  }, ['go']),
}, {
  name: 'browser_dialog',
  description: 'Answers the JavaScript dialog open on a tab: an alert, a confirm, a prompt, or a "Leave site?" question. A click, key press or back that opens one says so in its answer; until it is answered the page is stuck and other browser tools say what the dialog says.',
  inputSchema: obj({
    accept: { type: 'boolean', description: 'true: OK, Yes or Leave. false: Cancel or Stay.' },
    text: { type: 'string', description: 'For a prompt: the text to type into it before accepting.' },
    tab: TAB, browser: BROWSER,
  }, ['accept']),
}, {
  name: 'browser_console',
  description: "The page's console messages (errors, warnings, logs) since the first time you asked for this tab; the first ask only starts capturing, so reload the page (browser_nav, go: reload) and ask again. Keeps the last 300; secrets such as tokens and passwords are hidden.",
  inputSchema: obj({
    errors_only: { type: 'boolean', description: 'Only errors.' },
    match: { type: 'string', description: 'Only messages that contain these words.' },
    clear: { type: 'boolean', description: 'Empty the list after answering.' },
    tab: TAB, browser: BROWSER,
  }),
}, {
  name: 'browser_network',
  description: "The page's network requests (method, address, status, type, size, time) since the first time you asked for this tab; the first ask only starts capturing, so reload the page (browser_nav, go: reload) and ask again. Keeps the last 300; never headers or bodies; secrets in addresses are hidden.",
  inputSchema: obj({
    failed_only: { type: 'boolean', description: 'Only requests that failed or answered with an error status (400 and up).' },
    match: { type: 'string', description: 'Only requests whose address contains these words.' },
    clear: { type: 'boolean', description: 'Empty the list after answering.' },
    tab: TAB, browser: BROWSER,
  }),
}, {
  name: 'browser_js',
  description: "Runs JavaScript in the page itself (top frame only) and answers with what the code returns, as JSON cut at 10,000 characters, or the error it threw; secrets such as passwords and tokens in the answer are hidden. It works on the sites this chat may use, like the other browser tools (where the browser asks before new sites, a new site is asked about once first); the code stops after 10 s. Top-level await works, and a value you want back must be what the code ends with, like document.title. Prefer the other browser tools for reading and clicking; use this only when they cannot do it.",
  inputSchema: obj({
    code: { type: 'string', description: 'The JavaScript to run. Its last expression is the answer.' },
    tab: TAB, browser: BROWSER,
  }, ['code']),
}, {
  name: 'browser_close',
  description: 'Closes a tab.',
  inputSchema: obj({ tab: { type: 'number', description: 'The tab to close (an id from browser_list or browser_open).' }, browser: BROWSER }, ['tab']),
}];
// browser_batch comes last so the tools it may run (every one but browser_list and itself) are all listed before it
const STEP_NAMES = BROWSER_TOOLS.map((t) => t.name).filter((n) => n !== 'browser_list');
const STEP_ENUM = [...STEP_NAMES, ...STEP_NAMES.map((n) => n.slice('browser_'.length))]; // the browser_ prefix is optional
BROWSER_TOOLS.push({
  name: 'browser_batch',
  description: 'Runs several browser steps in one call, in order, and answers one line per step; it stops at the first step that fails and says which were not run. Use it whenever you know the next steps (click, type, press keys, scroll, wait), and end with browser_read or a screenshot to see the result. At most 25 steps and 120 s; no browser_list.',
  inputSchema: obj({
    steps: {
      type: 'array',
      description: 'The steps, in order: each { tool, args } with the arguments that tool takes, like { "tool": "browser_click", "args": { "name": "Save" } }.',
      items: obj({
        tool: { type: 'string', enum: STEP_ENUM, description: 'Which browser tool to run, with or without the browser_ prefix.' },
        args: { type: 'object', description: "That tool's arguments (a step's browser is the batch's unless it names its own)." },
      }, ['tool']),
    },
    browser: BROWSER,
  }, ['steps']),
});
const BROWSER_TOOL_NAMES = BROWSER_TOOLS.map((t) => t.name);

module.exports = { BROWSER_TOOLS, BROWSER_TOOL_NAMES };
