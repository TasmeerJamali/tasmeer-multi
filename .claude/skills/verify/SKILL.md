---
name: verify
description: "Check a change to Tasmeer Multi by running it: the hub with a fake Claude Code, the window's demo screens in a real browser, and trying to break what changed. Use before every commit that changes what the app does, and whenever the user says verify. Not for docs or tests alone."
user-invocable: true
---

Work in your own worktree, never in the folder the running app uses. The user's app is open while you work: do not stop it, do not write to its data folder, open no window on their screen, and start nothing heavy with less than about 2 GB of memory free.

1. **What changed?** `git diff --stat origin/main...` and say in one line what a person will notice.
2. **The hub** (anything in `src/hub`, `src/*.js`, `src/mcp`): run the test files that touch it, then `node tools/test.cjs`. It runs a few at a time, waits for memory, and runs a failed one again alone. `test/hub-*.test.cjs` start the real hub with a fake Claude Code; copy one for a new behaviour.
3. **The window** (`src/app.*`, `src/ui`): every state has a demo, `src/app.html?demo=<state>&theme=dark|light`, and most check themselves. `node tools/demo-check.cjs '<pattern>'` runs them in a real browser and lists what complains. Something new gets its own states in `src/demo`, with ugly content on purpose: the longest word, an error, nothing at all, many of them, the phone sizes in `tools/shoot.cjs`. Look at the pictures yourself, dark and light.
4. **Nothing else may move:** `node tools/pixels.cjs` photographs every demo state so that two copies can be compared bit for bit.
5. **Try to break it:** the same thing twice, stop halfway, close and start the app in the middle, two chats at once, no network, a chat that is deleted meanwhile, a very long text, quotes and new lines, a phone that takes over.
6. **With real Claude**, when the change is about how chats run: a scratch project in Temp, the smallest model, a data folder of its own. Remove its chats afterwards; they show up in the user's list. Chats in Claude's cloud have a made-up cloud in `test/helpers/hub-cloud.cjs`; the real one lists a message the moment it is sent, before the answer to the last one, so let a test play the rows in every order.
7. **Say what you ran and what it showed,** and what you did not check. If something failed, show the message. A new test must have failed before the fix.
