// The Changes panel, review comments and the PR watch strip, the window's side (Dec 18, 2026; ideas from T3 Code, Conductor, Paradev and
// Vibe Kanban). The desktop shows the panel beside the chat (the side chat's place); the phone shows it as a screen of its own. The hub's
// side is src/reviewhub.js; the git work is src/changes.js. This file draws and asks: it keeps nothing the hub does not.
//   header:   #changes-btn  "3 files changed" (opens the panel)
//   strip:    #prw          "Watching PR #12" with Stop (or why a watch stopped)
//   composer: #reviewbar    one chip "3 review comments" -> a list where each can be removed
//   panel:    #changes      three views, collapsible files with +/- lines and line numbers, a comment on any line, Commit / Push / Open PR
(function () {
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const M = window.multi;
  if (!M || !M.changes) return; // an older preload: nothing to draw
  const phone = () => M.where === 'server' && matchMedia('(max-width: 600px)').matches;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
  const VIEWS = [['uncommitted', 'Uncommitted'], ['branch', 'This branch'], ['last', 'Last reply']];
  const HELP = { uncommitted: 'Everything not committed yet: files you changed, files you added (untracked too) and files you removed, against the last commit.',
    branch: 'Everything this branch changed since it started, committed or not.', last: 'What changed in this folder since the copy saved just before your last message. With no copy: the files the last reply edited, as they are now.' };

  const S = { key: null, cwd: '', open: false, view: 'uncommitted', data: null, loading: false, token: 0, openFiles: {}, edit: null, pr: null, prFor: null, busy: '', msg: null };
  const counts = {}; const reviews = {}; const watches = {};
  let rows = new Map(); // "file\0side\0line" -> the line's row in the panel (for comments)

  // ---------- header, strip, chip ----------
  const repoKey = () => (S.key && S.key !== 'new' ? S.key : null);
  function renderHeader() {
    const k = repoKey(); const c = k && counts[k]; const btn = $('#changes-btn'); if (!btn) return;
    btn.hidden = !(c && c.repo);
    if (btn.hidden) { if (S.open) close(); renderStrip(); renderChip(); return; }
    const n = c.files || 0;
    btn.classList.toggle('on', S.open); btn.classList.toggle('has', n > 0);
    $('#changes-long').textContent = n ? `${plural(n, 'file')} changed` : 'Changes'; $('#changes-short').textContent = n ? String(n) : '';
    btn.title = n ? `${plural(n, 'file')} changed in this folder: open the Changes panel` : 'Changes: nothing is changed in this folder right now';
    btn.setAttribute('aria-label', btn.title); btn.setAttribute('aria-expanded', String(S.open));
    renderStrip(); renderChip();
  }
  function renderStrip() {
    const k = repoKey(); const w = k && watches[k]; const bar = $('#prw'); if (!bar) return;
    bar.hidden = !w; if (!w) return;
    bar.classList.toggle('ended', !w.on); bar.classList.toggle('err', !!(w.on && w.lastError));
    const text = $('#prw-text'); const act = $('#prw-act');
    if (w.on) { text.textContent = `Watching PR #${w.number}` + (w.lastError ? ': could not read it just now' : ''); text.title = w.lastError ? w.lastError : `Reads the checks and comments of PR #${w.number} every 2 minutes and tells this chat about new failures and comments.`; act.textContent = 'Stop'; act.title = 'Stop watching this pull request'; }
    else { text.textContent = w.ended ? w.ended.text : `Stopped watching PR #${w.number}.`; text.title = text.textContent; act.textContent = 'OK'; act.title = 'Dismiss this'; }
  }
  $('#prw-act') && $('#prw-act').addEventListener('click', async () => {
    const k = repoKey(); const w = k && watches[k]; if (!w) return;
    try { if (w.on) await M.prWatch(k, false); else await M.prWatchDismiss(k); } catch (e) { flash('Could not do that: ' + String((e && e.message) || e)); }
  });

  // review comments: one chip above the message box; its list removes them one by one
  function renderChip() {
    const k = repoKey(); const list = (k && reviews[k]) || []; const bar = $('#reviewbar'); if (!bar) return;
    bar.hidden = !list.length; if (!list.length) { closeList(); return; }
    const b = $('#review-chip'); b.textContent = `${plural(list.length, 'review comment')}`; b.title = 'Review comments from the Changes panel. They go into your next message. Click to see or remove them.';
    if (!$('#reviewlist').hidden) fillList();
  }
  function closeList() { const l = $('#reviewlist'); if (l) l.hidden = true; const b = $('#review-chip'); if (b) b.setAttribute('aria-expanded', 'false'); }
  function fillList() {
    const k = repoKey(); const list = (k && reviews[k]) || []; const box = $('#reviewlist'); box.textContent = '';
    for (const c of list) {
      const row = el('div', 'rv-item');
      const txt = el('button', 'rv-text'); txt.type = 'button'; txt.title = 'Show it in the Changes panel';
      txt.append(el('span', 'rv-where', `${c.file}:${c.line}`), el('span', 'rv-comment', c.comment));
      txt.onclick = () => { closeList(); openPanel(); };
      const x = el('button', 'rv-x'); x.type = 'button'; x.title = 'Remove this comment'; x.setAttribute('aria-label', `Remove the comment on ${c.file} line ${c.line}`); x.append(window.iconEl('close', 13));
      x.onclick = () => M.reviewRemove(k, c.id).catch(() => {});
      row.append(txt, x); box.append(row);
    }
    const all = el('button', 'rv-all', 'Remove all'); all.type = 'button'; all.onclick = () => { closeList(); M.reviewClear(k).catch(() => {}); };
    box.append(all);
  }
  $('#review-chip') && $('#review-chip').addEventListener('click', () => { const l = $('#reviewlist'); if (!l.hidden) { closeList(); return; } fillList(); l.hidden = false; $('#review-chip').setAttribute('aria-expanded', 'true'); });
  document.addEventListener('pointerdown', (e) => { const l = $('#reviewlist'); if (l && !l.hidden && !e.target.closest('#reviewlist, #review-chip')) closeList(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { const l = $('#reviewlist'); if (l && !l.hidden) closeList(); } });

  // ---------- opening and closing ----------
  function openPanel() {
    const k = repoKey(); if (!k) return;
    if (window.closeSidePanel && document.querySelector('#sidechat:not([hidden])')) window.closeSidePanel(true); // the same place: one at a time
    if (window.TMTerm && window.TMTerm.isOpen()) window.TMTerm.close(); // the terminal has the same place (Dec 19, 2026)
    if (window.TMProjects && window.TMProjects.isOpen()) window.TMProjects.close(); // and a project's tasks (Dec 24, 2026)
    S.open = true; $('#changes').hidden = false; $('#shell').classList.add('ch-on');
    if (phone()) window.showScreen('changes');
    renderHeader(); load(); loadPr();
  }
  function close() {
    if (!S.open) return;
    S.open = false; S.edit = null; $('#changes').hidden = true; $('#shell').classList.remove('ch-on'); closeDlg(true);
    if (phone() && document.documentElement.dataset.screen === 'changes') document.documentElement.dataset.screen = 'chat';
    renderHeader();
  }
  $('#changes-btn') && $('#changes-btn').addEventListener('click', () => { if (S.open) { if (phone() && document.documentElement.dataset.screen !== 'changes') { window.showScreen('changes'); return; } close(); } else openPanel(); });
  $('#ch-close') && $('#ch-close').addEventListener('click', () => { if (phone() && document.documentElement.dataset.screen === 'changes') history.back(); else close(); });
  // This file loads before app.js, whose own tm-back handler (chat -> list) must see the screen as it was: close one tick later (Dec 18, 2026).
  window.addEventListener('tm-back', () => { if (phone() && document.documentElement.dataset.screen === 'changes') setTimeout(close, 0); });
  $('#ch-refresh') && $('#ch-refresh').addEventListener('click', () => { load(true); loadPr(); });
  for (const [v] of VIEWS) $(`#ch-view-${v}`).addEventListener('click', () => { if (S.view === v) return; S.view = v; S.edit = null; renderViews(); load(); });
  function renderViews() { for (const [v] of VIEWS) { const b = $(`#ch-view-${v}`); b.classList.toggle('on', S.view === v); b.setAttribute('aria-selected', String(S.view === v)); } $('#ch-help').textContent = HELP[S.view]; }

  // ---------- loading ----------
  async function load(force) {
    const k = repoKey(); if (!k || !S.open) return;
    const tok = ++S.token; S.loading = true; if (force || !S.data) renderBody();
    let r; try { r = await M.changes(k, S.view); } catch (e) { r = { ok: false, state: 'error', message: 'Could not read the changes: ' + String((e && e.message) || e) }; }
    if (tok !== S.token || k !== repoKey()) return;
    S.loading = false; S.data = r; renderViews(); renderBody(); renderFoot();
  }
  async function loadPr() {
    const k = repoKey(); if (!k || !S.open) return;
    let r; try { r = await M.changesPr(k); } catch { r = { none: true }; }
    if (k !== repoKey()) return;
    S.pr = r && r.pr ? r.pr : null; S.prFor = k; S.prError = r && r.error ? r.error : ''; renderFoot();
  }

  // ---------- the body ----------
  const msgCard = (title, text) => { const c = el('div', 'ch-empty'); c.append(el('div', 'ch-empty-t', title), el('p', null, text)); return c; };
  function renderBody() {
    const body = $('#ch-body'); body.textContent = ''; rows = new Map(); const r = S.data;
    if (S.loading && !r) { body.append(el('p', 'ch-loading', 'Reading the changes...')); renderSum(); return; }
    if (!r) { renderSum(); return; }
    if (!r.ok) {
      const t = { 'no-repo': 'Not a git repository', 'no-git': 'Git is not installed', 'no-folder': 'No folder', error: 'Git had a problem' }[r.state] || 'Cannot show changes';
      body.append(msgCard(t, r.message || '')); renderSum(); renderSub(); return;
    }
    renderSub();
    if (r.note) { const n = el('p', 'ch-note' + (r.exact ? ' exact' : ''), r.note); body.append(n); } // r.exact: the copy saved before the last message (checkpoints, Dec 18, 2026)
    if (r.outside && r.outside.length) body.append(el('p', 'ch-note', `${plural(r.outside.length, 'file')} outside this project ${r.outside.length === 1 ? 'was' : 'were'} edited too and ${r.outside.length === 1 ? 'is' : 'are'} not shown.`));
    if (!r.files.length && !r.note) body.append(msgCard('No changes', S.view === 'uncommitted' ? 'Nothing is changed in this folder since the last commit.' : S.view === 'branch' ? 'This branch has not changed anything yet.' : 'The last reply did not change any file.'));
    const open = openSet();
    const list = el('div', 'ch-files');
    r.files.forEach((f, i) => list.append(fileNode(f, i, open)));
    body.append(list);
    if (r.moreUntracked) body.append(el('p', 'ch-note', `${plural(r.moreUntracked, 'more new file')} not in git yet ${r.moreUntracked === 1 ? 'is' : 'are'} not listed. Add a .gitignore for build or download folders.`));
    if (r.truncatedFiles) body.append(el('p', 'ch-note', `${plural(r.truncatedFiles, 'more changed file')} ${r.truncatedFiles === 1 ? 'is' : 'are'} not listed here.`));
    renderSum(); placeComments();
  }
  const openSet = () => { const k = S.key + '|' + S.view; if (!S.openFiles[k]) { const set = new Set(); (S.data && S.data.files || []).slice(0, 8).forEach((f) => set.add(f.path)); if ((S.data && S.data.files || []).length > 8) { set.clear(); (S.data.files || []).slice(0, 3).forEach((f) => set.add(f.path)); } S.openFiles[k] = set; } return S.openFiles[k]; };
  function renderSum() {
    const sum = $('#ch-sum'); const r = S.data; sum.textContent = '';
    if (!r || !r.ok || !r.files.length) { sum.hidden = true; return; }
    sum.hidden = false;
    const t = el('span', 'ch-sum-t'); t.append(plural(r.stats.files, 'file') + ' changed ', el('span', 'ch-add', '+' + r.stats.add), ' ', el('span', 'ch-del', '-' + r.stats.del));
    const all = el('button', 'ch-link', openSet().size >= r.files.length ? 'Collapse all' : 'Expand all'); all.type = 'button';
    all.onclick = () => { const set = openSet(); if (set.size >= r.files.length) set.clear(); else r.files.forEach((f) => set.add(f.path)); renderBody(); };
    sum.append(t, all);
  }
  function renderSub() {
    const r = S.data; const sub = $('#ch-sub'); if (!r || !r.repo) { sub.textContent = S.cwd || ''; return; }
    const rp = r.repo; const bits = [rp.detached ? 'no branch (detached)' : rp.branch || 'no commits yet'];
    if (rp.upstream) bits.push(rp.ahead ? `${plural(rp.ahead, 'commit')} not pushed` : rp.behind ? `${rp.behind} behind ${rp.upstream}` : 'pushed'); else if (rp.hasCommits && !rp.detached) bits.push('not pushed yet');
    sub.textContent = bits.join(' · '); sub.title = bits.join(' · ');
  }
  const statusLabel = (f) => (f.untracked ? 'new' : { M: 'edited', A: 'new', D: 'removed', R: 'renamed', T: 'mode', same: 'no change', gone: 'gone' }[f.status] || f.status);
  function fileNode(f, i, open) {
    const isOpen = open.has(f.path);
    const sec = el('section', 'ch-file'); sec.dataset.path = f.path;
    const head = el('button', 'ch-fhead'); head.type = 'button'; head.setAttribute('aria-expanded', String(isOpen));
    const chev = el('span', 'ch-chev'); chev.append(window.iconEl(isOpen ? 'chevronDown' : 'chevronRight', 14));
    const st = el('span', 'ch-st st-' + (f.untracked ? 'A' : f.status), statusLabel(f));
    const name = el('span', 'ch-fname'); const slash = f.path.lastIndexOf('/');
    if (slash >= 0) name.append(el('span', 'ch-dir', f.path.slice(0, slash + 1))); name.append(el('span', 'ch-base', f.path.slice(slash + 1)));
    name.title = f.path + (f.oldPath ? ` (was ${f.oldPath})` : '');
    const nums = el('span', 'ch-nums');
    if (f.binary) nums.append(el('span', 'ch-bin', 'binary')); else { if (f.add) nums.append(el('span', 'ch-add', '+' + f.add)); if (f.del) nums.append(el('span', 'ch-del', '-' + f.del)); }
    head.append(chev, st, name, nums);
    sec.append(head);
    if (f.oldPath) sec.append(el('div', 'ch-was', 'Renamed from ' + f.oldPath));
    const bodyBox = el('div', 'ch-fbody'); bodyBox.hidden = !isOpen; sec.append(bodyBox);
    const fill = () => { if (!bodyBox.dataset.done) { bodyBox.dataset.done = '1'; fillFile(bodyBox, f); placeComments(); } };
    if (isOpen) fill();
    head.onclick = () => { const o = bodyBox.hidden; bodyBox.hidden = !o; head.setAttribute('aria-expanded', String(o)); chev.textContent = ''; chev.append(window.iconEl(o ? 'chevronDown' : 'chevronRight', 14)); const set = openSet(); if (o) { set.add(f.path); fill(); } else set.delete(f.path); renderSum(); };
    return sec;
  }
  function fillFile(box, f) {
    box.textContent = '';
    if (f.lazy) { const p = el('p', 'ch-loading', 'Loading this file...'); box.append(p); loadFile(f, box); return; }
    if (f.binary) { box.append(el('p', 'ch-note', 'A binary file: there are no lines to show.' + (f.size ? ` (${humanSize(f.size)})` : ''))); return; }
    if (f.note && !f.hunks.length) { box.append(el('p', 'ch-note', f.note)); return; }
    if (f.note) box.append(el('p', 'ch-note', f.note));
    if (!f.hunks.length) { box.append(el('p', 'ch-note', 'No lines to show.')); return; }
    const frag = document.createDocumentFragment(); const diff = el('div', 'ch-diff');
    for (const h of f.hunks) {
      if (h.ctx) diff.append(el('div', 'ch-hunk', h.ctx));
      for (const [t, o, n, text] of h.lines) {
        if (t === '\\') { diff.append(el('div', 'ch-ln nonl', '\\ ' + text)); continue; }
        const side = t === '-' ? 'old' : 'new'; const no = t === '-' ? o : n;
        const row = el('div', 'ch-ln ' + (t === '+' ? 'add' : t === '-' ? 'del' : 'same'));
        row.dataset.file = f.path; row.dataset.side = side; row.dataset.line = String(no);
        row.append(el('span', 'ln-o', o == null ? '' : String(o)), el('span', 'ln-n', n == null ? '' : String(n)), el('span', 'ln-s', t === ' ' ? '' : t), el('span', 'ln-t', text.replace(/\r$/, '') || ' '));
        row.title = 'Click to write a review comment on this line';
        rows.set(f.path + '\0' + side + '\0' + no, row); diff.append(row);
      }
    }
    frag.append(diff); box.append(frag);
    if (f.cut) {
      const more = el('div', 'ch-cut'); more.append(el('span', null, `${plural(f.cut, 'more line')} ${f.cut === 1 ? 'is' : 'are'} hidden. `));
      const b = el('button', 'ch-link', 'Show all'); b.type = 'button'; b.onclick = () => loadFile(f, box); more.append(b); box.append(more);
    }
  }
  const humanSize = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n > 1024 ? Math.round(n / 1024) + ' KB' : n + ' bytes');
  async function loadFile(f, box) {
    const k = repoKey(); const tok = S.token;
    let r; try { r = await M.changesFile(k, S.view === 'branch' ? 'branch' : S.view === 'last' ? 'last' : 'uncommitted', f.path, f.oldPath); } catch (e) { r = { ok: false, message: String((e && e.message) || e) }; }
    if (tok !== S.token || k !== repoKey()) return;
    if (!r.ok) { box.textContent = ''; box.append(el('p', 'ch-note', r.message || 'Could not load this file.')); return; }
    Object.assign(f, r.file, { lazy: false, cut: r.file.cut || 0 }); if (!r.file.cut) delete f.cut;
    box.textContent = ''; fillFile(box, f); placeComments();
  }

  // ---------- review comments on lines ----------
  function placeComments() {
    for (const n of document.querySelectorAll('#ch-body .ch-cmts')) n.remove();
    const k = repoKey(); const list = (k && reviews[k]) || [];
    const by = new Map();
    for (const c of list) { const row = rows.get(c.file + '\0' + c.side + '\0' + c.line); if (row) (by.get(row) || by.set(row, []).get(row)).push(c); }
    for (const [row, cs] of by) {
      const box = el('div', 'ch-cmts');
      for (const c of cs) {
        const n = el('div', 'ch-cmt'); n.append(el('span', 'ch-cmt-t', c.comment));
        const x = el('button', 'ch-cmt-x'); x.type = 'button'; x.title = 'Remove this comment'; x.setAttribute('aria-label', 'Remove this comment'); x.append(window.iconEl('close', 12)); x.onclick = (e) => { e.stopPropagation(); M.reviewRemove(k, c.id).catch(() => {}); };
        n.append(x); box.append(n);
      }
      row.after(box);
    }
    if (S.edit && rows.has(S.edit.id)) showEditor(rows.get(S.edit.id));
  }
  function showEditor(row) {
    for (const n of document.querySelectorAll('#ch-body .ch-edit')) n.remove();
    const f = row.dataset.file; const line = Number(row.dataset.line); const side = row.dataset.side;
    const box = el('div', 'ch-edit'); const ta = el('textarea'); ta.rows = 2; ta.placeholder = `Your comment on ${f.split('/').pop()}:${line}`; ta.spellcheck = true; ta.value = S.edit && S.edit.text || '';
    ta.setAttribute('aria-label', `Comment on line ${line} of ${f}`);
    const bar = el('div', 'ch-edit-bar'); const cancel = el('button', 'ghost-btn', 'Cancel'); cancel.type = 'button'; const add = el('button', 'primary', 'Add comment'); add.type = 'button';
    const done = () => { S.edit = null; box.remove(); };
    cancel.onclick = done;
    const submit = async () => {
      const comment = ta.value.trim(); if (!comment) { ta.focus(); return; }
      add.disabled = true; const text = (row.querySelector('.ln-t') || {}).textContent || ''; const was = S.edit;
      done(); // the box goes first: the hub's answer redraws the comments, and an open box would come back with it
      try { const id = await M.reviewAdd(repoKey(), { file: f, line, side, text: text.trim(), comment }); if (!id) flash('That comment could not be kept.', 'err'); } catch (e) { flash('Could not add the comment: ' + String((e && e.message) || e), 'err'); S.edit = was ? { ...was, text: comment } : null; if (rows.has(row.dataset.file + '\0' + side + '\0' + line)) showEditor(row); }
    };
    add.onclick = submit; ta.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); submit(); } else if (e.key === 'Escape') { e.stopPropagation(); done(); } });
    ta.addEventListener('input', () => { if (S.edit) S.edit.text = ta.value; });
    bar.append(cancel, add); box.append(ta, bar);
    const after = row.nextElementSibling && row.nextElementSibling.classList.contains('ch-cmts') ? row.nextElementSibling : row; after.after(box);
    ta.focus({ preventScroll: false });
  }
  document.addEventListener('click', (e) => {
    const row = e.target.closest && e.target.closest('#ch-body .ch-ln:not(.nonl)'); if (!row) return;
    if (String(window.getSelection && window.getSelection()) !== '') return; // selecting words to copy is not a click on the line
    const id = row.dataset.file + '\0' + row.dataset.side + '\0' + row.dataset.line; S.edit = { id, text: '' }; showEditor(row);
  });

  // ---------- footer: the pull request, the three buttons, messages ----------
  function flash(text, kind) { S.msg = { text, kind: kind || 'info', at: Date.now() }; renderMsg(); }
  function renderMsg() {
    const m = $('#ch-msg'); m.textContent = ''; if (!S.msg) { m.hidden = true; return; }
    m.hidden = false; m.dataset.kind = S.msg.kind;
    m.append(el('span', null, S.msg.text));
    if (S.msg.link) { const a = linkEl(S.msg.link, S.msg.linkText || 'Open it'); m.append(' ', a); }
  }
  function linkEl(url, text) {
    const a = el('a', 'ch-a', text); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    a.addEventListener('click', (e) => { if (!phone() && M.openExternal) { e.preventDefault(); M.openExternal(url); } });
    return a;
  }
  function renderFoot() {
    const k = repoKey(); const r = S.data; const info = r && r.ok ? r.repo : null; const c = k && counts[k];
    // the pull request row
    const pr = $('#ch-pr'); pr.textContent = '';
    const w = k && watches[k]; const hasPr = !!(S.pr && S.prFor === k);
    if (hasPr) {
      const label = el('span', 'ch-prl'); label.append('Pull request ', linkEl(S.pr.url, '#' + S.pr.number), ` · ${String(S.pr.state || 'open').toLowerCase()}${S.pr.draft ? ', draft' : ''}`);
      pr.append(label);
      const sw = el('label', 'ch-watch'); const b = el('button', 'switch'); b.type = 'button'; b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(!!(w && w.on)));
      b.title = 'Every 2 minutes it reads the checks and new comments of this pull request, and tells this chat when a check fails or a comment arrives.';
      const txt = el('span', null, 'Watch this PR'); sw.append(b, txt);
      b.disabled = String(S.pr.state || 'OPEN').toUpperCase() !== 'OPEN';
      b.onclick = async () => {
        const on = b.getAttribute('aria-checked') !== 'true'; b.disabled = true;
        try { const res = await M.prWatch(k, on); if (res && res.error) flash(res.error, 'err'); } catch (e) { flash('Could not change the watch: ' + String((e && e.message) || e), 'err'); }
        b.disabled = false; renderFoot();
      };
      pr.append(sw); pr.hidden = false;
    } else { pr.hidden = !S.prError; if (S.prError) pr.append(el('span', 'ch-prl', S.prError)); }
    // the buttons
    const files = c ? c.files : 0; const ahead = info ? info.ahead : 0;
    const commit = $('#ch-commit'); commit.disabled = !info || !files || !!S.busy; commit.title = !files ? 'There is nothing to commit' : 'Commit the changes: all of them, or the files you tick';
    const push = $('#ch-push'); push.disabled = !info || info.detached || !info.hasCommits || !!S.busy;
    push.textContent = ahead ? `Push (${ahead})` : 'Push'; push.title = info && info.upstream ? `git push to ${info.upstream}` : 'git push -u origin ' + ((info && info.branch) || 'the branch');
    const open = $('#ch-open'); open.hidden = hasPr; open.disabled = !info || info.detached || !info.hasCommits || !!S.busy; open.title = 'Open a pull request on GitHub with your own GitHub CLI (gh)';
    renderMsg();
  }
  $('#ch-commit') && $('#ch-commit').addEventListener('click', () => commitDialog());
  $('#ch-push') && $('#ch-push').addEventListener('click', () => doPush(false));
  $('#ch-open') && $('#ch-open').addEventListener('click', () => prDialog());

  // ---------- dialogs inside the panel ----------
  function closeDlg() { const d = $('#ch-dlg'); if (!d) return; d.hidden = true; d.textContent = ''; }
  function card(title, sub) { const d = $('#ch-dlg'); d.textContent = ''; d.hidden = false; const c = el('form', 'ch-card'); c.setAttribute('role', 'dialog'); c.setAttribute('aria-modal', 'true'); c.dataset.fit = ''; c.append(el('h3', null, title)); if (sub) c.append(el('p', 'ch-card-sub', sub)); c.onsubmit = (e) => e.preventDefault(); d.append(c); return c; }
  const field = (label, node) => { const l = el('label', 'ch-field'); l.append(el('span', null, label), node); return l; };
  async function draftFor(kind, subject, bodyBox, btn, errBox) {
    const k = repoKey(); btn.disabled = true; const was = btn.textContent; btn.textContent = 'Writing...'; errBox.textContent = '';
    try { const r = await M.changesDraft(k, kind); if (r.error) errBox.textContent = r.error; else { subject.value = r.subject; bodyBox.value = r.body || ''; } } catch (e) { errBox.textContent = 'Could not ask the helper: ' + String((e && e.message) || e); }
    btn.disabled = false; btn.textContent = was;
  }
  async function commitDialog() {
    const k = repoKey(); if (!k) return;
    let list = S.data && S.data.ok && S.view === 'uncommitted' ? S.data.files : null;
    if (!list) { try { const r = await M.changes(k, 'uncommitted'); list = r.ok ? r.files : []; } catch { list = []; } }
    const info = S.data && S.data.ok ? S.data.repo : null;
    const c = card('Commit changes', info && info.branch ? `On branch ${info.branch}` : '');
    const subject = el('input'); subject.type = 'text'; subject.placeholder = 'Short summary of the change'; subject.spellcheck = true; subject.setAttribute('autocomplete', 'off'); subject.maxLength = 200;
    const body = el('textarea'); body.rows = 4; body.placeholder = 'More detail (optional)'; body.spellcheck = true;
    const err = el('p', 'ch-err'); err.setAttribute('role', 'alert');
    const write = el('button', 'ghost-btn ch-write', 'Write it for me'); write.type = 'button'; write.title = 'A quick helper on this chat\'s own account reads the changes and writes the message. You can edit it.';
    write.onclick = () => draftFor('commit', subject, body, write, err);
    c.append(field('Message', subject), field('Details', body), write);
    // the files
    const ticked = new Set(list.map((f) => f.path)); const head = el('div', 'ch-pick-h'); const lab = el('span', null, ''); const tog = el('button', 'ch-link', 'None'); tog.type = 'button';
    const filesBox = el('div', 'ch-pick'); filesBox.setAttribute('role', 'group'); filesBox.setAttribute('aria-label', 'Files to commit');
    const go = el('button', 'primary', 'Commit'); go.type = 'submit';
    const sync = () => { lab.textContent = `Files (${ticked.size} of ${list.length})`; go.textContent = ticked.size === list.length ? `Commit all ${list.length}` : `Commit ${plural(ticked.size, 'file')}`; go.disabled = !ticked.size; tog.textContent = ticked.size === list.length ? 'None' : 'All'; };
    for (const f of list) {
      const row = el('label', 'ch-pick-r'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = true;
      cb.onchange = () => { if (cb.checked) ticked.add(f.path); else ticked.delete(f.path); sync(); };
      const nm = el('span', 'ch-pick-n', f.path); nm.title = f.path + (f.oldPath ? ' (was ' + f.oldPath + ')' : '');
      row.append(cb, el('span', 'ch-st st-' + (f.untracked ? 'A' : f.status), statusLabel(f)), nm); filesBox.append(row);
    }
    tog.onclick = () => { const all = ticked.size !== list.length; ticked.clear(); if (all) list.forEach((f) => ticked.add(f.path)); filesBox.querySelectorAll('input').forEach((i) => { i.checked = all; }); sync(); };
    head.append(lab, tog); c.append(head, filesBox, err);
    const bar = el('div', 'ch-card-bar'); const cancel = el('button', 'ghost-btn', 'Cancel'); cancel.type = 'button'; cancel.onclick = () => closeDlg(); bar.append(cancel, go); c.append(bar);
    sync(); subject.focus();
    c.onsubmit = async (e) => {
      e.preventDefault(); const message = (subject.value.trim() + (body.value.trim() ? '\n\n' + body.value.trim() : '')).trim();
      if (!subject.value.trim()) { err.textContent = 'Write a short summary first.'; subject.focus(); return; }
      const files = ticked.size === list.length ? null : [...ticked].flatMap((p) => { const f = list.find((x) => x.path === p); return f && f.oldPath ? [p, f.oldPath] : [p]; });
      await attempt(go, err, (confirmMain) => M.changesCommit(k, { message, files, confirmMain }), (r) => { closeDlg(); flash(`Committed ${r.sha}: ${r.subject}`, 'ok'); afterGit(); }, 'Commit on main anyway');
    };
  }
  // Runs a git call from a dialog. The main branch answers with a question first: asked once, in words, then the same call with the yes.
  async function attempt(btn, err, call, ok, mainLabel) {
    const label = btn.textContent; btn.disabled = true; btn.textContent = 'Working...'; err.textContent = '';
    let r; try { r = await call(false); } catch (e) { r = { error: 'It did not work: ' + String((e && e.message) || e) }; }
    btn.disabled = false; btn.textContent = label;
    if (r && r.needsConfirm) return confirmMain(r, call, ok, mainLabel);
    if (r && r.error) { err.textContent = r.error; return; }
    ok(r);
  }
  function confirmMain(r, call, ok, mainLabel) {
    const c = card(`You are on ${r.branch}`, r.message);
    const err = el('p', 'ch-err'); err.setAttribute('role', 'alert'); const bar = el('div', 'ch-card-bar');
    const no = el('button', 'primary', 'No, cancel'); no.type = 'button'; no.onclick = () => closeDlg();
    const yes = el('button', 'ghost-btn warn', mainLabel); yes.type = 'button';
    yes.onclick = async () => { yes.disabled = true; let x; try { x = await call(true); } catch (e) { x = { error: String((e && e.message) || e) }; } if (x && x.error) { err.textContent = x.error; yes.disabled = false; return; } ok(x); };
    bar.append(yes, no); c.append(err, bar); no.focus();
  }
  async function doPush(confirmed) {
    const k = repoKey(); if (!k || S.busy) return;
    S.busy = 'push'; const b = $('#ch-push'); b.disabled = true; const was = b.textContent; b.textContent = 'Pushing...'; flash('Pushing...', 'info');
    let r; try { r = await M.changesPush(k, { confirmMain: confirmed }); } catch (e) { r = { error: 'It did not work: ' + String((e && e.message) || e) }; }
    S.busy = ''; b.textContent = was;
    if (r.needsConfirm) { flash(''); S.msg = null; renderMsg(); confirmMain(r, (yes) => M.changesPush(k, { confirmMain: yes }), (x) => { closeDlg(); flash(`Pushed ${x.branch}.`, 'ok'); afterGit(); }, 'Push to main anyway'); renderFoot(); return; }
    if (r.error) flash(r.error, 'err'); else { flash(`Pushed ${r.branch} to origin.`, 'ok'); afterGit(); }
    renderFoot();
  }
  async function prDialog() {
    const k = repoKey(); if (!k) return;
    const info = S.data && S.data.ok ? S.data.repo : null;
    const c = card('Open a pull request', info && info.branch ? `From ${info.branch}. It uses your own GitHub CLI (gh). Nothing is merged.` : 'It uses your own GitHub CLI (gh). Nothing is merged.');
    const title = el('input'); title.type = 'text'; title.placeholder = 'Pull request title'; title.spellcheck = true; title.maxLength = 250; title.setAttribute('autocomplete', 'off');
    const body = el('textarea'); body.rows = 6; body.placeholder = 'What changed and why (optional)'; body.spellcheck = true;
    const err = el('p', 'ch-err'); err.setAttribute('role', 'alert');
    const write = el('button', 'ghost-btn ch-write', 'Write it for me'); write.type = 'button'; write.onclick = () => draftFor('pr', title, body, write, err);
    const bar = el('div', 'ch-card-bar'); const cancel = el('button', 'ghost-btn', 'Cancel'); cancel.type = 'button'; cancel.onclick = () => closeDlg(); const go = el('button', 'primary', 'Open pull request'); go.type = 'submit'; bar.append(cancel, go);
    c.append(field('Title', title), field('Description', body), write, err, bar); title.focus();
    c.onsubmit = async (e) => {
      e.preventDefault(); if (!title.value.trim()) { err.textContent = 'Write a title first.'; title.focus(); return; }
      await attempt(go, err, () => M.changesPrCreate(k, { title: title.value.trim(), body: body.value.trim() }), (r) => {
        closeDlg(); S.pr = { number: r.number, url: r.url, state: 'OPEN', title: title.value.trim(), branch: info && info.branch }; S.prFor = k;
        S.msg = { text: r.existed ? `This branch already had PR #${r.number}.` : `Opened PR #${r.number}.`, kind: 'ok', link: r.url, linkText: 'Open it on GitHub' }; renderFoot();
      }, 'Open it anyway');
    };
  }
  function afterGit() { load(true); loadPr(); try { M.changesRefresh(repoKey()); } catch { /* the next check */ } }

  // ---------- events from the hub ----------
  if (M.onChangesCount) M.onChangesCount((c) => {
    const was = counts[c.key]; counts[c.key] = c;
    if (c.key !== repoKey()) return;
    renderHeader();
    if (S.open && (!was || was.files !== c.files || was.ahead !== c.ahead || was.branch !== c.branch) && !S.busy && !document.querySelector('#ch-body .ch-edit') && $('#ch-dlg').hidden) { load(); }
    else if (S.open) renderFoot();
  });
  if (M.onReview) M.onReview((d) => { reviews[d.key] = d.items || []; if (d.key === repoKey()) { renderChip(); if (S.open) placeComments(); } });
  if (M.onPrWatch) M.onPrWatch((d) => { if (d.watch) watches[d.key] = d.watch; else delete watches[d.key]; if (d.key === repoKey()) { renderStrip(); if (S.open) renderFoot(); } });
  M.onView && M.onView((v) => {
    const was = S.key; S.key = v.key; S.cwd = v.cwd || '';
    if (was !== v.key) { S.data = null; S.pr = null; S.prFor = null; S.prError = ''; S.msg = null; S.edit = null; S.token += 1; closeDlg(true); closeList(); if (S.open) { if (repoKey()) { renderBody(); load(true); loadPr(); } else close(); } }
    renderHeader();
  });

  // what app.js needs to know
  window.TMChanges = {
    count: (k) => ((k && reviews[k]) || []).length,        // review comments waiting for this chat (they count as something to send)
    open: openPanel, close, isOpen: () => S.open,
  };
  renderViews();
})();
