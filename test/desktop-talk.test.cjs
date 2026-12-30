// Talk to type in the real window with the real engine (Dec 30, 2026): Electron starts src/main.js in a made-up home, a recording plays as the
// microphone (Kennedy's eleven seconds, voice.wav of the engine's own folder), and the words must be in the box while he speaks and right at the end.
// It needs the engine: TM_E2E=1 and TM_TALK=<a folder with it, such as <data folder>/talk>.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, execFile } = require('node:child_process');

const ROOT = path.join(__dirname, '..'); const KIT = process.env.TM_TALK || ''; const on = process.env.TM_E2E && KIT && fs.existsSync(path.join(KIT, 'model.gguf'));

test('a double-click, eleven seconds of a real voice, and the right words are in the box', { skip: !on && 'set TM_E2E=1 and TM_TALK=<folder with the voice engine>', timeout: 90000 }, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tm-talkwin-')); const home = path.join(tmp, 'home'); const data = path.join(tmp, 'data'); for (const d of [data, path.join(home, 'AppData', 'Roaming'), path.join(home, 'AppData', 'Local')]) fs.mkdirSync(d, { recursive: true });
  const link = path.join(data, 'talk'); fs.symlinkSync(KIT, link, 'junction');
  const page = `(async () => { const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const i = document.querySelector('#input'); const seen = []; i.focus(); const t = performance.now(); i.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    const bar = document.querySelector('#talkbar'); while (bar.dataset.state !== 'on' && performance.now() - t < 8000) await wait(5); const opened = Math.round(performance.now() - t); const t1 = performance.now(); while (performance.now() - t1 < 12500) { if (i.value && i.value !== seen.at(-1)) seen.push(i.value); await wait(60); }
    const t2 = performance.now(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); while (!bar.hidden && performance.now() - t2 < 20000) await wait(5);
    return { opened, looks: seen.length, ended: Math.round(performance.now() - t2), text: i.value, note: document.querySelector('#voice-hint').textContent }; })()`;
  const { USERPROFILE, LOCALAPPDATA, APPDATA } = process.env; const hook = path.join(__dirname, 'helpers', 'talk-home-hook.cjs').replace(/\\/g, '/');
  const env = { ...process.env, CLAUDE_MULTI_DATA: data, HOME: home, USERPROFILE: home, APPDATA: path.join(home, 'AppData', 'Roaming'), LOCALAPPDATA: path.join(home, 'AppData', 'Local'), TM_REAL_HOME: JSON.stringify({ USERPROFILE, LOCALAPPDATA, APPDATA }), NODE_OPTIONS: `--require "${hook}"`,
    TM_CLAUDE_EXE: `node "${path.join(__dirname, 'fixtures', 'fake-claude.cjs')}"`, TM_FAKE_HOME_WRITE: '1', CLAUDE_MULTI_SHOT: `${path.join(tmp, 'shot.png')}|120000`, CLAUDE_MULTI_STEPS: ["window.multi.open('new').then(() => 'open')", page].join('||') }; delete env.ELECTRON_RUN_AS_NODE;
  const app = spawn(require('electron'), ['.', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${path.join(KIT, 'voice.wav')}%noloop`], { cwd: ROOT, env, windowsHide: true }); let out = '';
  try {
    const line = await new Promise((ok) => { const late = setTimeout(() => ok(null), 75000); const take = (d) => { out += d; const m = /^STEP 1 (.*)$/m.exec(out); if (m) { clearTimeout(late); ok(m[1]); } }; app.stdout.on('data', take); app.stderr.on('data', take); }); assert.ok(line, 'no answer from the window: ' + out.slice(-600));
    const r = JSON.parse(line); console.log(`listening after ${r.opened} ms, ${r.looks} looks while he spoke, the last word ${r.ended} ms after "done"`); assert.match(r.text, /ask not what your country can do for you/i, JSON.stringify(r)); assert.ok(r.looks >= 5, 'the words come while he speaks: ' + r.looks); assert.ok(r.opened < 2500 && r.ended < 8000, JSON.stringify(r)); assert.equal(r.note, ''); assert.doesNotMatch(out, /RENDERER-ERROR/);
  } finally {
    await new Promise((r) => execFile('taskkill', ['/PID', String(app.pid), '/T', '/F'], () => r())); try { fs.rmdirSync(link); } catch { /* the link only, never what it points to */ } await new Promise((r) => setTimeout(r, 600)); if (!fs.existsSync(link)) try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* a process may still hold a file: Temp keeps it */ }
  }
});
