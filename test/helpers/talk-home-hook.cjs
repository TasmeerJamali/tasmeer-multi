// Loaded into the app by test/desktop-talk.test.cjs: the app runs in a made-up home, but its listening process keeps the real one, because the
// graphics card remembers there how it prepared itself (without that every run takes half a minute longer).
const cp = require('child_process'); const real = JSON.parse(process.env.TM_REAL_HOME || '{}'); const fork = cp.fork;
cp.fork = (file, args, o) => fork(file, args, /dictation[\\/]worker\.js$/.test(String(file)) ? { ...o, env: { ...o.env, ...real } } : o);
