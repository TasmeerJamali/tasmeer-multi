// "Messages when you are away" (Dec 18, 2026): the settings screen for Telegram and, on the phone, push to a closed app.
// One dialog for the desktop and the phone. Every state is said in plain words (see `words` below, which the demo and the
// tests read too). The bot token is typed once into a password field, goes to the app that runs the chats, and never comes
// back: this screen only ever receives the state (off, ready, waiting, linked) and the bot's @name.
(function () {
  const root = () => document.getElementById('reachdlg');
  const M = () => window.multi || {};
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const btn = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; if (fn) b.onclick = fn; return b; };

  // Telegram's state -> what the person reads
  const TG = {
    off: 'Telegram is not set up.',
    token: (s) => `Your bot ${s.bot} is ready, but it is not linked to your chat yet.`,
    waiting: (s) => `Waiting for your message to ${s.bot}...`,
    expired: (s) => `The code ran out. Make a new one to link ${s.bot}.`,
    linked: (s) => `Linked to ${s.chat} through ${s.bot}. You get a message here when a chat finishes while you are away, needs your answer, or hits a usage limit.`,
  };
  const PUSH = {
    unsupported: 'This browser cannot get messages for a closed app. On an iPhone, add Tasmeer Multi to the Home Screen first, then open it from there.',
    blocked: 'Notifications are blocked for this app. Allow them in the phone settings for this site, then come back.',
    off: 'Off. Turn it on to get a message on this phone even when the app is closed.',
    on: 'On. This phone gets a message when a chat finishes while you are away, needs your answer, or hits a usage limit. Tap it to open the chat.',
  };
  const words = { tg: (s) => { const f = TG[s.state]; return typeof f === 'function' ? f(s) : f || TG.off; }, push: (p) => PUSH[p] || PUSH.unsupported };

  let st = { telegram: { state: 'off' }, canPush: false }; let pushState = 'unsupported'; let msg = { text: '', bad: false }; let busy = false; let tick = null;

  const say = (text, bad) => { msg = { text: text || '', bad: !!bad }; draw(); };
  async function act(fn, ok) {
    if (busy) return; busy = true; draw();
    try { const r = await fn(); if (r && r.error) say(r.error, true); else { if (r && r.telegram) st = r; msg = { text: ok || '', bad: false }; } }
    catch (e) { msg = { text: 'That did not work: ' + String((e && e.message) || e).slice(0, 120), bad: true }; }
    busy = false; draw();
  }
  const mmss = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  function draw() {
    const box = root(); if (!box || box.hidden) return;
    const body = box.querySelector('.rc-body'); body.replaceChildren();
    const t = st.telegram || { state: 'off' };
    const sec = el('section', 'rc-sec'); sec.dataset.state = t.state;
    sec.append(el('h3', 'rc-h', 'Telegram'), el('p', 'rc-state', words.tg(t)));
    if (t.error) { const e = el('p', 'rc-err', t.error); e.setAttribute('role', 'alert'); sec.append(e); }
    if (t.state === 'off') {
      sec.append(el('ol', 'rc-steps'));
      for (const x of ['In Telegram, open @BotFather and send /newbot.', 'Choose a name. BotFather then sends you a token.', 'Copy the token and paste it here.']) sec.lastChild.append(el('li', null, x));
      const f = el('form', 'rc-row'); f.autocomplete = 'off';
      const i = el('input', 'rc-in'); i.type = 'password'; i.id = 'rc-token'; i.name = 'token'; i.placeholder = 'Bot token'; i.spellcheck = false; i.autocomplete = 'off'; i.setAttribute('aria-label', 'Bot token');
      const go = btn('primary', busy ? 'Checking...' : 'Check token'); go.type = 'submit'; go.disabled = busy;
      f.append(i, go);
      f.onsubmit = (e) => { e.preventDefault(); const v = i.value; i.value = ''; act(() => M().telegramToken(v), 'The token works.'); };
      sec.append(f, el('p', 'rc-fine', 'The token stays on the computer that runs your chats. It is not shown again and not included in exports.'));
    } else if (t.state === 'token' || t.state === 'expired') {
      const r = el('div', 'rc-row'); r.append(btn('primary', 'Link my chat', () => act(() => M().telegramLink())), btn('ghost-btn', 'Remove bot', () => act(() => M().telegramForget(), 'The bot was removed.')));
      sec.append(r);
    } else if (t.state === 'waiting') {
      const code = el('div', 'rc-code'); code.append(el('span', 'rc-cmd', t.command), btn('ghost-btn', 'Copy', async () => { try { await navigator.clipboard.writeText(t.command); say('Copied. Paste it to your bot in Telegram.'); } catch { say('Could not copy. Type it by hand.', true); } }));
      const left = el('p', 'rc-fine'); left.id = 'rc-left';
      const setLeft = () => { left.textContent = 'Open your bot in Telegram, press Start if it asks, and send this exact message. The code works for ' + mmss(t.expiresAt - Date.now()) + ' more.'; };
      setLeft(); clearInterval(tick); tick = setInterval(() => { if (!document.getElementById('rc-left')) { clearInterval(tick); return; } setLeft(); }, 1000);
      const r = el('div', 'rc-row'); r.append(btn('ghost-btn', 'New code', () => act(() => M().telegramLink())), btn('ghost-btn', 'Cancel', () => act(() => M().telegramUnlink())), btn('ghost-btn', 'Remove bot', () => act(() => M().telegramForget(), 'The bot was removed.')));
      sec.append(el('p', 'rc-say', 'Send this to your bot:'), code, left, r);
    } else if (t.state === 'linked') {
      const r = el('div', 'rc-row'); r.append(btn('primary', 'Send a test message', () => act(() => M().telegramTest(), 'Sent. Check Telegram.')), btn('ghost-btn', 'Unlink', () => act(() => M().telegramUnlink(), 'Unlinked. Your bot is still saved: link again any time.')), btn('ghost-btn', 'Remove bot', () => act(() => M().telegramForget(), 'The bot was removed.')));
      sec.append(r);
    }
    body.append(sec);

    if (M().push) { // the phone's own: a message even when the app is closed
      const p = el('section', 'rc-sec'); p.dataset.state = pushState;
      p.append(el('h3', 'rc-h', 'This phone'), el('p', 'rc-state', words.push(pushState)));
      if (pushState === 'off' || pushState === 'on') {
        const r = el('div', 'rc-row');
        r.append(pushState === 'off' ? btn('primary', 'Turn on', async () => { await act(() => M().push.enable(), 'Messages are on for this phone.'); await refreshPush(); })
          : btn('ghost-btn', 'Turn off', async () => { await act(() => M().push.disable(), 'Messages are off for this phone.'); await refreshPush(); }));
        p.append(r);
      }
      body.append(p);
    }
    const m = box.querySelector('.rc-msg'); m.textContent = msg.text; m.className = 'rc-msg' + (msg.bad ? ' bad' : ''); m.hidden = !msg.text;
    box.querySelector('.rc-lead').textContent = 'Get a short message when a chat finishes while you are away, needs your answer, or hits a usage limit. Each message names the chat.';
    const fine = box.querySelector('.rc-note'); fine.textContent = 'Several chats at once become one message, and at most six messages a minute are sent.';
  }
  async function refreshPush() { try { pushState = M().push ? await M().push.state() : 'unsupported'; } catch { pushState = 'unsupported'; } draw(); }

  async function open() {
    const box = root(); if (!box) return;
    box.hidden = false; msg = { text: '', bad: false }; draw();
    try { const r = await M().reachStatus(); if (r && r.telegram) st = r; } catch { /* shown as it was */ }
    await refreshPush(); draw();
    setTimeout(() => { const f = box.querySelector('#rc-token') || box.querySelector('button.primary') || box.querySelector('.rc-close'); if (f) f.focus(); }, 30);
  }
  function close() { clearInterval(tick); const box = root(); if (box) box.hidden = true; }

  document.addEventListener('DOMContentLoaded', () => {
    const box = root(); if (!box) return;
    box.querySelector('.rc-close').addEventListener('click', close);
    box.addEventListener('mousedown', (e) => { if (e.target === box) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !box.hidden) { close(); e.stopPropagation(); } }, true);
    if (M().onReach) M().onReach((s) => { if (s && s.telegram) { st = s; draw(); } }); // linked from Telegram's side, or the code ran out
  });
  window.openReach = open; window.reachWords = words;
  window.__reach = { set: (s, p) => { st = s; if (p) pushState = p; msg = { text: '', bad: false }; const box = root(); if (box) { box.hidden = false; draw(); } }, say, close }; // the demo gallery's way in
})();
