// Window checks for tools/probe.cjs: PROBE_CHECK=<name> runs one of these against the loaded demo state, prints PASS or
// FAIL per line and exits 1 if anything failed. Each returns [label, ok, detail] rows.
//   agents       the 'agents' state: a run going with three agents working and one that failed
//   agents-after the 'agents-after' state: the turn is over, two agents still working, one done
//   agents-quiet the 'agents-quiet' state: one working, one nobody has heard from for 25 minutes (quiet), one done
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (win, fn, ...args) => win.webContents.executeJavaScript(`(${fn.toString()})(...${JSON.stringify(args)})`);

// geometry of the strip and its lines, in the page
function strip() {
  const box = (e) => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
  const s = document.querySelector('#log .agents'); if (!s) return null;
  const sb = box(s); const lines = [...s.querySelectorAll('.ag-line')].map((l) => {
    const lb = box(l); const kids = [...l.children].map((c) => ({ cls: c.className, b: box(c), clipped: c.scrollWidth > c.clientWidth + 1 && !/ag-desc/.test(c.className) }));
    return { cls: l.className, text: l.innerText.replace(/\s+/g, ' ').trim(), lb, kids };
  });
  const log = document.querySelector('#log').getBoundingClientRect(); const act = document.querySelector('#log .activity');
  return { head: s.querySelector('.ag-head').innerText.replace(/\s+/g, ' ').trim(), sb, lines, logR: log.right, logL: log.left, actB: act ? act.getBoundingClientRect().bottom : null, headMark: !!s.querySelector('.ag-head .live-mark'), spin: s.querySelectorAll('.ag-spin').length };
}
// the chat's row in the left list: its "N agents" mark, the title's room, the pulse animation
function sideRow(key) {
  const row = document.querySelector('.chat[data-key="' + key + '"]'); if (!row) return null;
  const rb = row.getBoundingClientRect(); const m = row.querySelector('.ag-mark'); const tt = row.querySelector('.tt'); const dot = row.querySelector('.ag-pulse');
  const mb = m ? m.getBoundingClientRect() : null;
  return { text: m ? m.innerText.replace(/\s+/g, ' ').trim() : null, inside: !!mb && mb.left >= rb.left && mb.right <= rb.right + 0.5 && mb.top >= rb.top - 0.5 && mb.bottom <= rb.bottom + 0.5, ttW: tt ? tt.getBoundingClientRect().width : 0, rowH: rb.height, anim: dot ? getComputedStyle(dot).animationName : null, rowW: rb.width, dup: row.querySelectorAll('.ag-mark').length };
}
// the send / stop button
function goBtn() { const g = document.querySelector('#go'); return { stop: g.classList.contains('stop'), title: g.title, disabled: g.disabled, label: g.getAttribute('aria-label') }; }
// the live step lines under the running agents
function steps() {
  const s = document.querySelector('#log .agents'); if (!s) return [];
  const sb = s.getBoundingClientRect();
  return [...s.querySelectorAll('.ag-step')].map((e) => { const b = e.getBoundingClientRect(); const prev = e.previousElementSibling; return { text: e.innerText, inside: b.left >= sb.left && b.right <= sb.right + 0.5, h: b.height, prev: prev ? prev.className : '', prevText: prev ? prev.innerText.replace(/\s+/g, ' ').trim() : '', below: prev ? b.top >= prev.getBoundingClientRect().bottom - 1 : false }; });
}
// geometry of the working line
function working() {
  const a = document.querySelector('#log .activity'); if (!a) return null;
  const b = a.getBoundingClientRect(); const mark = a.querySelector('.live-mark'); const t = a.querySelector('.act-time');
  const cs = (e, k) => getComputedStyle(e)[k];
  const kids = [...a.children].map((c) => { const r = c.getBoundingClientRect(); return { cls: c.className, l: r.left, r: r.right, t: r.top, b: r.bottom }; });
  return { text: a.innerText.replace(/\s+/g, ' ').trim(), box: { l: b.left, r: b.right, t: b.top, b: b.bottom, h: b.height }, kids, mark: !!mark, core: mark && cs(mark.querySelector('.lm-core'), 'animationName'), ring: mark && cs(mark.querySelector('.lm-ring'), 'animationName'), ringShown: mark && cs(mark.querySelector('.lm-ring'), 'display'), coreAnim: mark && cs(mark.querySelector('.lm-core'), 'animationName'), clock: t ? t.textContent : null, timeBox: t ? { l: t.getBoundingClientRect().left, w: t.getBoundingClientRect().width } : null, verbX: (a.querySelector('.act-verb') || {}).getBoundingClientRect ? a.querySelector('.act-verb').getBoundingClientRect().left : null };
}

module.exports = {
  async agents(win) {
    const rows = []; const ok = (l, c, d) => rows.push([l, !!c, d === undefined ? '' : String(d)]);
    const s = await win.webContents.executeJavaScript(`(${strip.toString()})()`);
    ok('the strip is on the page', s);
    if (!s) return rows;
    ok('it says "3 agents working"', /^3 agents working/.test(s.head), s.head);
    ok('one line per agent (4: 3 running, 1 failed)', s.lines.length === 4, s.lines.length);
    ok('three small spinners, one per running agent', s.spin === 3, s.spin);
    ok('the failed one says failed', s.lines.some((l) => /failed/.test(l.cls) && /Write the release notes draft.*failed/.test(l.text)), s.lines.map((l) => l.cls).join(' / '));
    ok('every line has its running time', s.lines.every((l) => /\d+m \d\d s|\d+s|\d+m \d\dm?s?/.test(l.text) || /\d[ms]/.test(l.text)), s.lines.map((l) => l.text).join(' / '));
    ok('every line sits inside the strip', s.lines.every((l) => l.lb.x >= s.sb.x && l.lb.r <= s.sb.r + 0.5 && l.lb.y >= s.sb.y && l.lb.b <= s.sb.b), '');
    ok('every part of a line sits inside its line, none clipped except the description', s.lines.every((l) => l.kids.every((k) => k.b.x >= l.lb.x - 0.5 && k.b.r <= l.lb.r + 0.5 && !k.clipped)), '');
    ok('lines do not overlap each other', s.lines.every((l, i) => i === 0 || l.lb.y >= s.lines[i - 1].lb.b - 0.5), '');
    ok('the strip stays inside the chat column', s.sb.x >= s.logL && s.sb.r <= s.logR, `${s.sb.x}-${s.sb.r} in ${s.logL}-${s.logR}`);
    ok('it sits below the working line', s.actB !== null && s.sb.y >= s.actB - 0.5, `${s.sb.y} vs ${s.actB}`);
    const st = await win.webContents.executeJavaScript(`(${steps.toString()})()`);
    ok('two agents show a live step line, the third (no live data) keeps the old display', st.length === 2, st.length);
    ok('a step line says what it is doing and the tool-use count', st[0] && /^Running npm test.*5 tool uses$/.test(st[0].text), st[0] && st[0].text);
    ok('each step line sits right under its own agent line, inside the strip', st.every((x) => x.below && x.inside && /ag-line running/.test(x.prev)), JSON.stringify(st.map((x) => [x.below, x.inside, x.prev])));
    ok('a step line is one line high (long text is cut with an ellipsis, not wrapped)', st.every((x) => x.h < 20), st.map((x) => x.h).join(','));
    const sr = await win.webContents.executeJavaScript(`(${sideRow.toString()})("claude:desk")`);
    ok('the left list row says "3 agents", inside its row, once', sr && sr.text === '3 agents' && sr.inside && sr.dup === 1, JSON.stringify(sr));
    ok('the title still has room (at least 60 px)', sr && sr.ttW >= 60, sr && sr.ttW);
    ok('the mark pulses gently', sr && sr.anim === 'ag-pulse', sr && sr.anim);
    const w = await win.webContents.executeJavaScript(`(${working.toString()})()`);
    ok('the working line is there', w);
    if (!w) return rows;
    ok('it shows the animated mark, in the engine colour animation', w.mark && w.core === 'lm-breathe' && w.ring === 'lm-ring', `${w.core}/${w.ring}`);
    ok('it says what it is doing in words ("Running Bash npm test")', /^Running Bash npm test/.test(w.text), w.text);
    ok('it shows the turn clock ("2m 1x s")', /\b2m \d\ds$/.test(w.text), w.text);
    ok('it is one 22 px line', Math.abs(w.box.h - 22) < 0.5, w.box.h);
    ok('nothing on it leaves its box', w.kids.every((k) => k.l >= w.box.l - 0.5 && k.r <= w.box.r + 0.5 && k.t >= w.box.t - 1 && k.b <= w.box.b + 1), '');
    await sleep(2300);
    const w2 = await win.webContents.executeJavaScript(`(${working.toString()})()`);
    ok('the clock moved on', w2.clock !== w.clock, `${w.clock} -> ${w2.clock}`);
    ok('no layout jump while it ticks (verb x, clock box, line height unchanged)', w2.verbX === w.verbX && Math.abs(w2.timeBox.w - w.timeBox.w) < 0.5 && Math.abs(w2.timeBox.l - w.timeBox.l) < 0.5 && w2.box.h === w.box.h, '');
    // reduced motion: a still mark, no ring
    const dbg = win.webContents.debugger; dbg.attach('1.3');
    await dbg.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await sleep(300);
    const rm = await win.webContents.executeJavaScript(`(${working.toString()})()`);
    ok('reduced motion: the mark is still (no ring, core not animated)', rm.ringShown === 'none' && rm.coreAnim === 'none', `${rm.ringShown}/${rm.coreAnim}`);
    const rs = await win.webContents.executeJavaScript(`(${sideRow.toString()})("claude:desk")`);
    ok('reduced motion: the agents mark in the list does not pulse', rs && rs.anim === 'none', rs && rs.anim);
    await dbg.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    dbg.detach();
    return rows;
  },
  async 'agents-after'(win) {
    const rows = []; const ok = (l, c, d) => rows.push([l, !!c, d === undefined ? '' : String(d)]);
    const s = await win.webContents.executeJavaScript(`(${strip.toString()})()`);
    ok('the strip is on the page with no run going', s);
    if (!s) return rows;
    ok('it says "2 agents working"', /^2 agents working/.test(s.head), s.head);
    ok('3 lines: 2 running and 1 done', s.lines.length === 3 && s.lines.filter((l) => /running/.test(l.cls)).length === 2 && s.lines.filter((l) => /done/.test(l.cls)).length === 1, s.lines.map((l) => l.cls).join(' / '));
    ok('no working line (the turn is over)', s.actB === null, s.actB);
    ok('lines fit inside the strip', s.lines.every((l) => l.lb.x >= s.sb.x && l.lb.r <= s.sb.r + 0.5 && l.kids.every((k) => !k.clipped)), '');
    const w = await win.webContents.executeJavaScript(`(${working.toString()})()`);
    ok('no "is working" line', !w);
    const st = await win.webContents.executeJavaScript(`(${steps.toString()})()`);
    ok('both running agents show their live step', st.length === 2 && /^Running Sleep for 30 seconds, 4 tool uses$/.test(st[0].text) && /^Reading test\/banner.test.js, 1 tool use$/.test(st[1].text), JSON.stringify(st.map((x) => x.text)));
    ok('step lines sit under their own agent line, inside the strip', st.every((x) => x.below && x.inside && /ag-line running/.test(x.prev)), '');
    const sr = await win.webContents.executeJavaScript(`(${sideRow.toString()})("claude:long")`);
    ok('the left list row says "2 agents", inside its row', sr && sr.text === '2 agents' && sr.inside && sr.dup === 1, JSON.stringify(sr));
    ok('the title still has room (at least 60 px)', sr && sr.ttW >= 60, sr && sr.ttW);
    const g = await win.webContents.executeJavaScript(`(${goBtn.toString()})()`);
    ok('no reply runs but 2 agents work: the button is Stop, enabled, "Stop the 2 helper agents"', g.stop && !g.disabled && g.title === 'Stop the 2 helper agents', JSON.stringify(g));
    await win.webContents.executeJavaScript(`document.querySelector('#go').click(), 0`);
    await sleep(200);
    const stopped = await win.webContents.executeJavaScript('window.__stopped || []');
    ok('pressing it calls stop for this chat', stopped.includes('claude:long'), JSON.stringify(stopped));
    await win.webContents.executeJavaScript(`(() => { const i = document.querySelector('#input'); i.value = 'hello'; i.dispatchEvent(new Event('input')); })()`);
    await sleep(100);
    const g2 = await win.webContents.executeJavaScript(`(${goBtn.toString()})()`);
    ok('typing turns it back into Send', !g2.stop && !g2.disabled && /^Send/.test(g2.title), JSON.stringify(g2));
    return rows;
  },
  async 'agents-quiet'(win) {
    const rows = []; const ok = (l, c, d) => rows.push([l, !!c, d === undefined ? '' : String(d)]);
    await sleep(600); // the first liveness answer
    const s = await win.webContents.executeJavaScript(`(${strip.toString()})()`);
    ok('the strip is on the page', s);
    if (!s) return rows;
    ok('it says "1 agent working" and "1 quiet"', /^1 agent working 1 quiet/.test(s.head), s.head);
    ok('3 lines: running, quiet, done', s.lines.map((l) => l.cls.replace('ag-line ', '').split(' ')[0]).join(',') === 'running,quiet,done', s.lines.map((l) => l.cls).join(' / '));
    ok('only the running one spins', s.spin === 1, s.spin);
    const q = s.lines.find((l) => /quiet/.test(l.cls));
    ok('the quiet one says "no word for 25m"', q && /no word for 2[56]m/.test(q.text), q && q.text);
    ok('the quiet one is muted and has no spinner', q && q.kids.some((k) => /ag-ic/.test(k.cls)), '');
    ok('lines fit inside the strip', s.lines.every((l) => l.lb.x >= s.sb.x && l.lb.r <= s.sb.r + 0.5 && l.kids.every((k) => !k.clipped && k.b.r <= l.lb.r + 0.5)), '');
    const st = await win.webContents.executeJavaScript(`(${steps.toString()})()`);
    ok('no live data in this chat: no step lines, the old display', st.length === 0, st.length);
    const sr = await win.webContents.executeJavaScript(`(${sideRow.toString()})("claude:long")`);
    ok('the left list row says "1 agent"', sr && sr.text === '1 agent' && sr.inside, JSON.stringify(sr));
    const g = await win.webContents.executeJavaScript(`(${goBtn.toString()})()`);
    ok('the button says "Stop the 1 helper agent"', g.stop && g.title === 'Stop the 1 helper agent', JSON.stringify(g));
    return rows;
  },
};
