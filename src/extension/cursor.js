// The pointer a chat moves in this page (Dec 1, 2026): what the chat does, you can watch. It glides to each spot
// before the real click or wheel lands there, shows a ring on a click, a caret while typing, and a tag saying who
// is acting (Claude or GPT). It is drawn by Tasmeer Multi's extension (the real mouse never moves), sits in the
// page's top layer (above modal dialogs), lets every click through, hides for screenshots, and fades when the
// chat goes quiet. While a chat works in the tab it also shows a pill at the bottom centre ("Claude is working
// here" and a Stop button, like Claude's own extension) and a thin glow round the page in the chat's colour; both
// stay for 6 s after the last command, hide for screenshots with the pointer, and take no mouse while the
// extension sends its own input (a chat's click under the pill must land on the page). Stop counts only for a
// real click (event.isTrusted): a script on the page cannot press it. Injected into the extension's isolated world only when a page has none yet or an older one: it
// carries a version stamp (the extension's version) and redefines itself when the stamp differs.
(() => {
  const V = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getManifest && chrome.runtime.getManifest().version) || 'plain';
  if (globalThis.__tmCursor && globalThis.__tmCursor.v === V) return;
  const INK = '#0b0b0d';
  let host = null; let root = null; let pos = null; let fadeTimer = null; let idleTimer = null; let inputOn = false;
  let who = { name: 'Tasmeer Multi', color: '#9aa0a6' };
  // page CSS can target the tag name; inline !important beats it
  const hard = (el, styles) => { for (const [k, v] of Object.entries(styles)) el.style.setProperty(k, v, 'important'); };
  const at = (p) => `translate(${p.x - 2}px, ${p.y - 2}px)`; // the arrow's tip is at (2, 2) of its drawing
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  function build() {
    if (host && host.isConnected) return;
    for (const old of document.querySelectorAll('tm-pointer')) old.remove(); // one left by an older version of this script
    host = document.createElement('tm-pointer');
    hard(host, { all: 'initial', display: 'block', position: 'fixed', inset: 'auto', left: '0px', top: '0px', width: '0px', height: '0px',
      margin: '0px', padding: '0px', border: '0px', background: 'transparent', overflow: 'visible', 'pointer-events': 'none',
      'z-index': '2147483647', opacity: '1', visibility: 'visible', contain: 'layout style' });
    if ('popover' in HTMLElement.prototype) host.setAttribute('popover', 'manual');
    root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
      .p { position: absolute; left: 0; top: 0; pointer-events: none; transition: opacity 300ms ease; will-change: transform; }
      .arrow { display: block; width: 22px; height: 26px; filter: drop-shadow(0 1px 2px rgba(0, 0, 0, .45)); transform-origin: 2px 2px; }
      .tag { position: absolute; left: 17px; top: 21px; padding: 2px 7px; border-radius: 6px; white-space: nowrap;
        font: 600 12px/16px system-ui, "Segoe UI", sans-serif; color: ${INK}; box-shadow: 0 1px 3px rgba(0, 0, 0, .35); }
      .caret { display: inline-block; width: 1.5px; height: 12px; margin-left: 4px; vertical-align: -2px; background: ${INK}; animation: blink 1s steps(1) infinite; }
      .caret[hidden] { display: none; }
      .ring { position: absolute; left: -12px; top: -12px; width: 24px; height: 24px; border-radius: 50%; border: 2px solid; opacity: 0; box-sizing: border-box; }
      .glow { position: absolute; left: 0; top: 0; width: 100vw; height: 100vh; box-sizing: border-box; pointer-events: none; opacity: .75; transition: opacity 300ms ease; }
      .pill { position: absolute; left: 50vw; top: calc(100vh - 52px); transform: translateX(-50%); display: flex; align-items: center; gap: 8px;
        padding: 4px 4px 4px 12px; border-radius: 999px; white-space: nowrap; font: 600 12px/16px system-ui, "Segoe UI", sans-serif; color: ${INK};
        box-shadow: 0 1px 3px rgba(0, 0, 0, .35); pointer-events: auto; }
      .pill[hidden], .glow[hidden] { display: none; }
      .stop { font: inherit; color: #fff; background: ${INK}; border: 0; border-radius: 999px; padding: 2px 10px; cursor: pointer; }
      @keyframes blink { 50% { opacity: 0; } }
    </style>
    <div class="glow" hidden></div>
    <div class="pill" hidden><span class="say"></span><button class="stop" type="button" tabindex="-1">Stop</button></div>
    <div class="p"><div class="ring"></div>
      <svg class="arrow" viewBox="0 0 22 26" aria-hidden="true"><path d="M2 2 L2 21 L7 16.5 L10.5 24 L14 22.5 L10.5 15 L17 15 Z" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>
      <div class="tag"><span class="name"></span><span class="caret" hidden></span></div></div>`;
    root.querySelector('.stop').addEventListener('click', (e) => {
      if (!e.isTrusted || e.detail === 0) return; // not a script on the page, and not a key press (Tab, then Enter or Space, from a chat's keys): only a real mouse click
      try { chrome.runtime.sendMessage({ type: 'tm-stop' }); } catch { /* the extension was reloaded */ }
      off();
    });
    document.documentElement.appendChild(host);
    part('.p').style.opacity = '0'; // the pointer shows when it first moves
    paint();
  }
  const part = (s) => root.querySelector(s);
  function paint() {
    if (!root) return;
    part('.arrow path').setAttribute('fill', who.color);
    part('.tag').style.background = who.color;
    part('.ring').style.borderColor = who.color;
    part('.name').textContent = who.name;
    part('.glow').style.boxShadow = `inset 0 0 0 2px ${who.color}, inset 0 0 22px ${who.color}`;
    part('.pill').style.background = who.color;
    part('.say').textContent = `${who.name} is working here`;
    part('.pill').style.pointerEvents = inputOn ? 'none' : 'auto';
  }
  const shown = (on) => { if (!root) return; part('.pill').hidden = !on; part('.glow').hidden = !on; };
  function off() { // Stop, or the end of a chat's work: pointer, pill and glow all go
    clearTimeout(idleTimer); clearTimeout(fadeTimer);
    if (root) { part('.p').style.opacity = '0'; shown(false); }
  }
  function toTop() { // last into the top layer = drawn over everything there (a dialog opened since, say)
    if (!host.matches || !('popover' in HTMLElement.prototype)) return;
    try { if (host.matches(':popover-open')) host.hidePopover(); host.showPopover(); } catch { /* not allowed here: z-index still holds */ }
  }
  function wake() { clearTimeout(fadeTimer); part('.p').style.opacity = '1'; }

  async function moveTo(x, y) {
    build(); toTop(); wake();
    const p = part('.p'); const to = { x, y };
    const from = pos || { x: x - 90, y: y + 60 };
    const ms = Math.max(140, Math.min(380, 100 + 0.35 * Math.hypot(x - from.x, y - from.y))); // 140-380 ms by distance
    p.style.transform = at(to);
    pos = to;
    const anim = p.animate([{ transform: at(from) }, { transform: at(to) }], { duration: ms, easing: 'cubic-bezier(.2,.7,.2,1)' });
    await Promise.race([anim.finished.catch(() => {}), wait(ms + 150)]); // a hidden tab may never finish it
  }
  globalThis.__tmCursor = {
    v: V,
    show(w) {
      if (w && w.name) who = { name: String(w.name), color: String(w.color || who.color) };
      build(); paint(); toTop(); wake();
      if (pos) part('.p').style.transform = at(pos);
    },
    moveTo,
    // show, move and start the fade timer in one call; resolves when the glide ends
    async glide(w, x, y) {
      this.show(w);
      await moveTo(x, y);
      this.fadeSoon();
    },
    // keys: the pointer stays where it is, if it was shown; its tag and fade timer are renewed (false: no pointer yet)
    keep(w) { if (!pos) return false; this.show(w); this.fadeSoon(); return true; },
    press() {
      if (!root) return;
      part('.ring').animate([{ transform: 'scale(.4)', opacity: 0.75 }, { transform: 'scale(1.7)', opacity: 0 }], { duration: 420, easing: 'ease-out' });
      part('.arrow').animate([{ transform: 'scale(1)' }, { transform: 'scale(.86)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'ease-out' });
    },
    // a command began in this tab: the pill and the glow show (a chat that never ends is let go of after 60 s)
    working(w) {
      if (w && w.name) who = { name: String(w.name), color: String(w.color || who.color) };
      build(); paint(); toTop(); clearTimeout(idleTimer); shown(true);
      idleTimer = setTimeout(off, 60000);
    },
    idle() { clearTimeout(idleTimer); if (root) idleTimer = setTimeout(() => shown(false), 6000); }, // 6 s after the last command
    inputBusy(on) { inputOn = !!on; if (root) part('.pill').style.pointerEvents = inputOn ? 'none' : 'auto'; },
    off,
    typing(on) { if (root) part('.caret').hidden = !on; },
    async hide() { // for a screenshot: gone from the next frame on
      if (!host || !host.isConnected) return;
      hard(host, { visibility: 'hidden' });
      await Promise.race([new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), wait(120)]);
    },
    unhide() { if (host && host.isConnected) hard(host, { visibility: 'visible' }); },
    fadeSoon() { clearTimeout(fadeTimer); fadeTimer = setTimeout(() => { if (root) part('.p').style.opacity = '0'; }, 6000); },
    where() { return pos ? { ...pos } : null; },
  };
})();
