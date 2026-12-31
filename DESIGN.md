# Tasmeer Multi's look: the seat token

Written Nov 24, 2026. Every visual choice traces back to this page, with its number and its reason.
A change that cannot point to a line here is a default; decide it and add it here, or remove it.

## Bottom line

- **What it is:** one quiet window over your Claude Code, Codex and Gemini chats, where any of your
  accounts can answer any chat. So it looks like a calm reading room (Antigravity's dark canvas was the
  brief), and the one loud thing is *who is answering*.
- **The signature, the seat token:** a small rounded square in the account's own colour with its
  initials, wrapped in a thin ring that shows how much of that account's 5-hour limit is left (real
  usage numbers). It appears wherever an account matters: the account picker in the message box, the
  "is working" line of a reply, the account list, and the new-chat picker. The brand mark is three
  tokens fanned out. Engines get a smaller sibling mark: a filled square (Claude), a hollow square
  (Codex), a diamond (Gemini), so they differ by shape as well as colour.
- **How every case is checked:** `node tools/shoot.cjs` photographs every demo state in dark and
  light and runs the fit check in each; `node tools/record.cjs` films a full exchange at 30 fps and
  writes contact sheets. Results land in `tools/shots/`.

## The brief (Nov 24)

Make the window feel designed, without removing any feature. Inspiration: an Antigravity window (dark canvas, quiet sidebar with relative times, breadcrumb
header, plain assistant text, "Worked for 15m" folds, centred dividers for events, one composer box
with the model picker inside and a white round send button). Earlier decisions that win over
the screenshot: no project groups in the chat list; Claude, Codex and Gemini must be told apart at a
glance; dark mode by default; nothing removed.

## What makes it feel alive (and what it never does)

1. **The seat token moves because something happened.** Switching accounts springs the new token in
   (scale 0.82 to 1, 0.40 s, bounce 0.12) and sweeps its ring from the old account's value to the new
   one's (0.50 s, bounce 0). A usage check that comes back with new numbers sweeps the ring too.
2. **A reply has a life:** your message lands (0.50 s, bounce 0.18), the working line shows the
   answering account's token with a turning arc segment (only while working), the reply fades in from
   a 6 px blur, and the chat's row in the sidebar morphs from working bars into a green dot that
   pulses twice and then rests.
3. **Real signals drive it:** ring = real 5-hour usage left; working = a real message written in the
   last 40 s (or Antigravity's own status); done = a run started here that finished while you were
   elsewhere.
4. **Restraint:** nothing loops at rest. The only loops are the working bars and arc (while something
   works) and the waiting dots (while a reply is pending). The done dot pulses 2 times, then rests.

## The parts and their states

| Part | State | Size | Corners | Shows |
|---|---|---|---|---|
| Sidebar | default | 300 px (200 to 640, drag) | none (frame) | brand, new chat, search, filters, chats, accounts |
| Chat row | rest / hover / selected | 32 px high | 7 px (control) | engine mark, title, star, time |
| Chat row | working | 32 px | 7 px | working bars replace the time |
| Chat row | done (unread) | 32 px | 7 px | green dot before the time, title in 600 |
| Account row | ok / low / failed / unknown | 46 px | 7 px | token with ring, email, usage bars, checked time |
| Header | chat / new | 44 px | none | sidebar button, project / title, last-reply model, folder, file |
| User message | sent / pending | text | 12 px (paper) | text, time and where it was sent from |
| Reply | done / live / error | text | none | markdown; "Worked for 15m" fold; time and copy |
| Note | summary, task, voice handoff | 1 line | none | centred label between two rules |
| Voice line | spoken reply | 1 to 3 lines | none | speaker icon and the line, muted |
| Composer | idle / typing / busy | min 96 px | 16 px (raised frame) | attachments, text, controls row |
| Popover | dropdown, slash, menu | content | 12 px, items 7 px (12 minus 5 inset) | items |

Rules for what the line above the composer says, in priority order: 1) the chat's file was archived,
2) something else wrote to this chat in the last minute, 3) talking: getting the engine, what is wrong with the microphone, a word it learned. Usage sits
under the composer, never inside it.

## The signature

| Size | Where | Corner | Ring gap / stroke | Initials |
|---|---|---|---|---|
| 16 px | reply working line | 4.5 px | 2 / 1.5 px | 7 px / 650 |
| 20 px | composer account picker | 6 px | 2 / 1.75 px | 8.5 px / 650 |
| 26 px | account list | 7.5 px | 2.5 / 2 px | 10.5 px / 650 |
| 44 px | new-chat picker | 12.5 px | 3 / 2.5 px | 16 px / 650 |

Ring colour is a state: `--fg-2` when more than 30% is left, `--warn` at 30% or less, `--err` at 10%
or less. Dashed when the numbers are stale (last check failed or skipped), absent when unknown.
Gemini (since Nov 24) shows Antigravity's own quota view (RetrieveUserQuotaSummary on its local
service, every 30 s): models share limits in groups, "Gemini models" and "Claude and GPT models",
each with a 5-hour and a weekly limit, shown under a small group heading like the Claude rows. Its
ring follows the Gemini group's 5-hour limit. (The per-model numbers in GetUserStatus lag behind
and are only a fallback for older Antigravity.) Fill is the account's hue; initials are `--token-ink` (contrast 6.3:1 or better, below).

## Motion

| Change | Spring (duration s, bounce) |
|---|---|
| something arrives (your message, a new token) | 0.50, 0.18 |
| light response (switch account) | 0.40, 0.12 |
| ring sweep, sidebar width, folds | 0.50 / 0.35 / 0.35, 0 |
| back to rest, collapsing | 0.42, 0 |

- Content in: 260 ms, from opacity 0, blur 6 px, 3 px up, scale 0.985, easing (0.23, 1, 0.32, 1). Only
  blocks that just arrived animate; opening a chat draws it at once.
- Popovers in: 160 ms from opacity 0, 4 px, scale 0.98; out at once.
- Hover: background 120 ms. Attention: the done dot pulses 2 times (600 ms each), then rests.
- Reduced motion (system setting): springs jump, fades shorten to 100 ms, no blur.

## Colour and type

| Token | Dark | Light | Job | Contrast (dark / light) |
|---|---|---|---|---|
| --bg | #070709 | #fcfcfb | reading canvas (sampled from the Antigravity shot) | |
| --side | #111114 | #f5f5f3 | sidebar | |
| --raise | #15151a | #ffffff | composer, popovers, inputs | |
| --bubble | #131317 | #f1f1ef | your messages | |
| --sel | #1f1f24 | #e8e8e5 | selected row | |
| --fg | #ececf1 | #1a1a1e | text | 17.1 / 16.9 on bg |
| --fg-2 | #a1a1ab | #55555f | secondary text, controls | 7.4 / 6.8 on side |
| --fg-3 | #84848f | #6b6b75 | times, meta | 4.9 / 5.3 on raise, 5.1 / 4.8 on side |
| --done | #3fb950 | #1a7f37 | finished, unread | 7.4 / 4.7 on side |
| --warn | #d29922 | #8f5f00 | low usage, stale numbers | 7.5 / 5.1 on side |
| --err | #f0605a | #cf222e | errors, limit reached | 5.7 / 5.4 on raise |
| --eng-claude | #d97757 | #b8502f | Claude mark and token family | 6.0 / 4.6 on side |
| --eng-codex | #a8a4f8 | #5b54d6 | Codex | 8.4 / 5.2 |
| --eng-gemini | #5aa9e6 | #1f6fb2 | Gemini | 7.4 / 4.8 |
| --token-ink | #0b0b0d | #ffffff | initials on a token | 6.3+ / 5.0+ |
| --invert | #ffffff | #1a1a1e | the one filled button: send | 20.1 / 17.4 |

Measured with `node tools/contrast.cjs`. Each hue has one meaning everywhere: green finished, amber
low or stale, red error, engine hues only on engine marks and tokens, and blue (`--drop`, #4b8dff
dark / #1f66e5 light) only for drag and drop: the 2 px line above or below the row a dragged chat
will land on, and the outline of a group or target it will go into. No glows, no gradients, no
glass; shadows only on what floats (popovers, dialogs).

Type: Segoe UI Variable (Windows' own face, sharp at small sizes) for everything; Cascadia Mono for
code and paths. Weights 400, 500, 600. Sizes: 11 meta, 12 secondary, 13 controls and rows, 14.5 / 1.65
chat text, 15 the message box, 20 / 600 the new-chat title.

## Hard content rules

- A word longer than its box breaks (`overflow-wrap: anywhere`) in messages; titles truncate with an
  ellipsis in one line (rows, header), and the full title is in the tooltip.
- Numbers, amounts and percentages stay on one line in tables (`white-space: nowrap` only for
  short numeric cells); tables scroll sideways inside their own box.
- Long paths in tool steps keep their start and their end (the file name) and are cut in the middle
  (`midClip`, 96 characters, 80 in a fold's one-line summary); the full text is in the tooltip.
- Long emails in the composer's account picker truncate at 220 px; when the box is narrow the email
  shortens first (to 64 px), model and effort keep their names, and the controls wrap to a second row.
- Usage rows share one grid in every account at any sidebar width (label 56 px, bar takes the rest,
  "% left" 46 px, time until it resets 58 px: "49m", "3h 10m", "2d 20h"; the exact date and time in
  the tooltip), so all bars line up; the engine name sits beside the email to make room. A window
  name longer than 56 px trims, full text in the tooltip. The new-chat cards show the 5-hour and
  weekly windows the same way. Countdowns and "checked 12s ago" tick every second in place (seconds
  shown in the last hour: "4m 04s"); the numbers refresh on their own every 3 minutes, when the
  window comes back into focus, right after a limit resets, after each reply, and live from the
  limits Claude Code reports during a run. A check cannot run every second: each one is a whole
  Claude Code session (about 25 s on this PC while memory is short), and none runs under 0.8 GB free.
- A chat's time is its last real message (user or assistant line), never the file's modified time;
  Gemini chats use Antigravity's own last_modified_time.
- A tool's name in a fold never trims; names get a 46 px column so the details line up.

## How every case is checked

Run each from the repo folder with `npx electron` (or `node_modules\.bin\electron.cmd`).
The demo data (`src/demo/mock.js`) only switches on for `app.html?demo=<state>` opened outside the app.

| Check | Run | What it proves |
|---|---|---|
| State gallery | `electron tools/shoot.cjs [state ...]` | 15 demo states, hard content, dark and light, offscreen |
| Fit check | same run, `tools/fitcheck.js` in every state | no word or control escapes its box; trims listed in `tools/shots/fit.json` |
| Motion | `electron tools/record.cjs [dark\|light]` | a whole exchange filmed at 30 fps; contact sheets per moment; frames kept |
| Close-up | `electron tools/zoom.cjs <frames> <first> <last> <x> <y> <w> <h> <scale> <out>` | a tiny motion (ring, arc, dot) enlarged frame by frame |
| One value | `electron tools/probe.cjs <state> <theme> "<js>"` | computed styles or state in a demo page |
| Slop audit | `node tools/audit.cjs` (before: `tools/audit-before.txt`, after: `tools/audit-after.txt`) | glows, gradients, pills, stripes, loops, glyph icons |
| Contrast | `node tools/contrast.cjs` | every token pair above, WCAG ratio |

Demo states: chat-long, chat-working, new, slash, menu, modal, empty, narrow (720 px), voice, error,
attach, hidden (sidebar), tucked (accounts), fold (steps open), accounts (Codex accounts, same-login
warning), dnd (a chat held over the Pin target), run-think and run-agent (a run thinking, a helper
agent at work, with queued messages), relay (messages between chats), plus `live-test` (a run as one
unit, the queue; results in `window.__liveResult`), `cycle` for the recording and `dnd-test` (pin,
new folder, unpin, a list update mid-drag, a file dropped on the sidebar; results in
`window.__dndResult`, read with `tools/probe.cjs dnd-test dark "window.__dndResult"`).

## Results (Nov 24, 2026)

- **Gallery:** 30 frames (15 states, dark and light): 0 words or controls escaping, 0 console errors.
  Every trim on the list was read and is on purpose (titles, emails, file names, a long usage label).
- **Motion, read from the contact sheets and close-ups** (`tools/shots/motion/`, video
  `exchange-dark.mp4`):
  - switching account changes the face in one frame and the ring follows;
  - your message lands over about 3 frames, then the reply box fades in from the blur;
  - streamed words never blink: at a step and at the end they pass straight from the live box into
    the saved reply, no empty frame between;
  - usage coming back sweeps the ring from 79% to 70% over about 6 frames, no jump;
  - the busy arc turns about 11 degrees a frame and keeps its phase through redraws every 90 ms;
  - a chat finishing elsewhere: bars become the dot in about 130 ms, two pulses (about +0.9 s and
    +1.5 s), then rest; the title turns 600;
  - the sidebar slides out and back in about 0.3 s with no bounce.
- **Slop audit, before and after:** glyph icons 20 to 0, pill radii 9 to 3 (the done dot, the waiting
  dots, the round send button from the reference), one-sided stripes 5 to 1 (markdown quotes),
  box-shadows 9 to 3 (floating things only), uppercase labels 4 to 0, display serif 2 to 0, gradients
  1 to 0, glows 0. Loops: 4, each running only while something works (bars, arc, waiting dots, the
  usage check). CSS 353 to 402 lines, one layer instead of 19 patches.
- **Contrast:** every pair in the table is AA (`tools/contrast.cjs`).

## Lessons from this build (traps a screenshot hides)

1. A hidden Electron window never advances CSS transitions: the first capture showed every colour
   frozen halfway between themes. Shots and recordings render offscreen, and the page keeps all
   transitions off (`.still`) until the saved theme is applied, which also removes a real startup fade.
2. Hiding a grid child (`display: none` on the resizer) re-flowed the main column into the resizer's
   0 px track: 1,230 escapes in one frame. Grid children are now placed by column.
3. Initials from a whole email ("tom@example.com" and "tara@example.com") both read "TE"; they now come
   from the part before the @.
4. Loops rebuilt on every redraw restart from frame 0 and stutter; they share one clock (`inPhase`).
5. A run lets go of its streamed words before the chat file has them; without holding them (`held`)
   the reply blinked out and back in.
6. Growing the message box (attachments) pushed the newest message out of view; the chat now stays
   pinned to the bottom when you were at the bottom.
7. At 720 px the composer squeezed the account, model and effort names to bare arrows while the
   permission picker kept its width; the controls now wrap, and the email shortens first.
8. (Nov 24: chat times looked wrong) The list dated chats by the file's modified
   time, but the Claude desktop app appends bookkeeping lines (cost-state, artifact-comment-monitor,
   last-prompt) to many chats in the same second: old chats read "2m" and jumped to the top (37 of 84
   files were more than 10 minutes off). Times now come from the last real message; the cached list
   carries a version so old entries are re-read once.
9. (Nov 24: drag and drop did nothing) With nothing pinned and no folders there was nowhere to drop a
   chat, and the list redrew every few seconds, throwing a drag away. Now a Pin / New folder bar shows
   at the top while dragging, redraws wait until the drop, dropping on the plain list unpins, files
   dropped anywhere in the window attach (the sidebar used to let Electron open the file in place of
   the app), and the window refuses to navigate away. Checked by the `dnd-test` demo state (10 steps).
10. (Nov 24: a run looked stuck for half an hour) A slash command is saved as Claude
   Code's markup (`<command-name>/my-skill</command-name><command-args>...`), which the reader threw
   away as noise, so the "just sent" bubble never matched a saved message and stayed pinned under 30
   minutes of the run's output, over a box of waiting dots. Now commands read back as typed, the bubble
   goes the moment the chat file has it or anything newer, and a long run shows its elapsed time, step
   count and current step (`live.startedAt / steps / step` from main.js). Checked by `pending-test`.
11. (Nov 24: a long skill run could not ask anything) A long skill run
   inside the app hit three walls the Claude app does not have: Artifact and SendUserFile were
   "switched off in this session", Playwright refused a screenshot "outside allowed roots", and
   AskUserQuestion did not exist at all (a headless run falls back to asking in plain text). See
   "When a run needs you" above for what changed. Artifact publishing itself cannot be given to a run
   started here; runs now say so and hand the page over instead of failing.
12. (Nov 24: chats could not be dragged above or below each other)
   The main list was always newest first, so a chat dropped on another chat there had no order to
   change. Now every row takes a drop: a blue line shows above or below it (the half the pointer is
   over) and the chat lands exactly there. The main list then keeps your order ("Chats, in your
   order", saved as `listOrder`; new chats still appear on top) until "Newest first" puts it back.
   Pinned and folders use the same line. The dragged row fades only after the drag picture is taken.
13. (Nov 24, a Codex chat refused with "thread-store conflict ... already has an active writer") Codex
   lets one program write to a chat at a time, and the Codex app had the chat open. The refusal now
   reads in plain words (the raw text on hover) and your message goes back into the box.
14. (Nov 24: the list should be your own order, never by recency) Lesson 12 kept your order only after a first drag, and new activity could still
   lift chats. Now the list is always yours: the first time it freezes the order of that moment (after
   Gemini's list is in), activity never moves a chat, a brand-new chat appears once at the top, an old
   one that shows up late goes to the bottom, and "Sort by newest" is a one-time tidy. Rules unit
   tested against main.js's `keepListOrder`.
15. (Nov 24: Antigravity has weekly limits too) It does: RetrieveUserQuotaSummary gives a 5-hour
   and a weekly limit per model group; the first version read only the per-model 5-hour numbers.
16. (Nov 24: the working line sometimes hid what Claude was doing, and steps landed above it) The
   same step was drawn twice: once as a finished-looking reply above the "is
   working" line (as soon as the chat file had it) and once under it, so the line sat between its own
   steps; and the line hid the step once Claude had written a word. A run is now one unit (see "A run,
   as one unit" below). `live-test` checks it: nothing of the run above its line, the running step
   shown once, the reply staying in place when the run ends.
17. (same day) A headless run gets its thinking with no words (0 characters in the stream); Claude
   Code only sends them with `--thinking-display summarized` (229 characters on the same prompt).
   Every Claude run started here now asks for them.
18. (same day) The run's own items are found by time, with 0.25 s of slack. With 3 s, a queued message
   (sent 0.3 s after the last reply ended) pulled that reply into its own box for a moment; and "continue"
   sent twice must match the new message, not the older one with the same words.
22. (Nov 25) Attached files showed as the app's own path list ("Attached file (open from these paths): -
   C:\...\pasted.png") in the message, and as a 36 px crop in the message box. The paths still go to the
   agent (it opens files by path), but the window now reads them back out of the message: pictures show
   whole above your words (up to 320 x 240, their own shape), other files as cards, a click opens either, a
   deleted picture falls back to a card, and a message of only files drops the app's "Look at the attached
   file." In the message box a picture shows whole at 64 px tall. Window test: `files-test`.
21. (Nov 25) A background agent's "finished" notice showed as the user's own message: Claude Code saves it
   as a queued_command like a message typed mid-reply, marked commandMode "task-notification". Now a note.
20. (Nov 25) Codex turns failed with no model picked: config.toml named gpt-6.1-sol, which a ChatGPT
   login is refused, and Codex's own model list cannot be trusted to say so (it flipped between 8 and 12
   models in two minutes and listed the refused one). Codex now gets the newest model that really
   answered in this login's chats, and a refusal is retried once with the next one, unseen.
   The first version learned gpt-6.2-astra, which was refused too: it had only ever answered in the Codex
   desktop app, a newer client (0.171) than the CLI this app runs (0.155), and the model a login may use
   depends on the client. So only the CLI's own chats count (each chat file's first line names the
   program that wrote it), a refusal Codex wrote into a chat counts for 3 days, refusals are also kept in
   `<data>/codex-refused.json` so a restart never pays for the same refused try again, and the model
   picker's "default" names the model a run will really get.
19. (Nov 25: a way to send without waiting in the queue) Tested on Claude Code 2.1.331 before building:
   a message written to a running reply is read at its next step, inside the same reply; one written
   while Claude writes its last words waits and is answered as a next turn in the same process, so the
   run ends only once every message sent into it was taken. Such a message is saved as a
   `queued_command` note, not a message, so the chat never showed messages typed mid-reply (here or in
   the Claude app) until history.js read those notes.

## Sources (read Nov 24, 2026)

- The inspiration, an Antigravity screenshot, pixels sampled with `tools/sample-colors.cjs` (canvas #070709,
  sidebar #111114, selected row #1f1f24, composer #15151a, bubble #131317, rule #19191b).
- Spring numbers: the unslop-ui skill's numbers.md (WWDC23 "Animate with springs" mapping).
- WCAG 2.1 contrast formula.

## When a run needs you (Nov 24, 2026)

A Claude run started here talks both ways with the app (`--input-format stream-json
--permission-prompt-tool stdio`, plus `CLAUDE_CODE_ENABLE_ASK_USER_QUESTION_TOOL=1`, the switch the
Claude app sets for its own sessions). Everything that needs you arrives as a card in the live reply:

| What | Card | Your options |
|---|---|---|
| A question (AskUserQuestion) | header, question, options (radio or checkbox), "own answer" box | one click answers a single question; Send answers; Skip |
| A permission (Edit / Ask modes) | "Wants to use Bash" + the command | Allow; Deny with an optional reason |
| A plan (ExitPlanMode) | the plan, rendered | Approve plan; Keep planning with what to change |

- While a card waits, the reply line reads "is asking you" in amber, the busy arc stops, the chat's
  row in the list shows an amber "?", the window title counts it, and you get a notification if you
  are elsewhere. The card is kept across redraws, so a half-typed answer survives.
- The reply sent to Claude Code is built in the main process from the stored request; the window only
  says what you chose.
- In the chat history, a question shows with the answer you gave, a plan as a "Proposed a plan" fold,
  and files a run showed you (`send_user_file` here, SendUserFile in the Claude app) as file cards:
  images preview, any file opens or shows in its folder (programs and scripts only show in their folder).
- Each run gets the app's own tool server (`src/mcp/tm-tools.cjs`: `send_user_file` and the chat
  tools below), a short note of what differs from the Claude app (`src/mcp/run-note.txt`: no Artifact,
  no SendUserFile, the chat tools instead of SendMessage / start_session, so it saves the page and
  says to publish from the Claude app instead of failing), thinking in words
  (`--thinking-display summarized`), and, for a chat in a worktree, the repo folder as an extra
  allowed folder.
- Stop asks Claude Code to interrupt, then closes its input; a run that lingers is ended after 4 s.
- An update to the app's own files shows "Update ready / Restart" under the app name; Restart waits
  until no chat is running and reopens the chat you were in. Drafts are kept per chat.

Checked: a real Haiku run through `engine.run` (question asked, "Blue" sent back, `send_user_file`
called, process gone after the reply); a hidden copy of the whole app (card appeared, the click
went through, history shows the question with "Blue"); `ask-test` (one-click answer, two questions
with a multi-select and a typed answer that survives a redraw, a permission denied with a reason);
Stop (process gone within 5 s).

## A run, as one unit (Nov 24, 2026)

From top to bottom while a chat works: your message; the answering account's token with "is working",
its clock and step count (both tick every second); everything the run did so far, in order, exactly as
it will read once finished (folds, words, files, messages to other chats); then the activity line,
which is always there while it works and says what it is doing right now:

| Phase | Activity line | From |
|---|---|---|
| starting | "Starting" | the run began, nothing streamed yet |
| thinking | "Thinking" + its newest words, two lines at most, cut at the start | thinking deltas; also between steps |
| writing a step | "Writing a step" + the tool | a step's input streaming (a long file edit) |
| running | "Running" + tool + its detail + "+2 more" + the step's own clock (after 3 s) | the step started, until its result |
| a helper agent | a second line, "↳" + the helper's own step + "23 steps inside" | Agent steps |
| writing | the reply's words stream above the line; the line says "Writing" | text deltas |
| asking | the question, permission or plan card instead of the line | see "When a run needs you" |

- The step that is running shows only on the activity line; it joins its fold once it finishes, so no
  step is ever drawn twice.
- When the run ends, the line and the header go and the rest stays exactly where it was (no
  re-entrance animation), now with its time and copy button.
- Thinking in the history folds in with the steps around it ("Worked for 5m, 4 steps"; a stretch of
  only thinking reads "Thought for 8s"); inside a fold it is muted italic, four lines, "Show all".
- The dots on the activity line are the waiting dots from "Motion"; nothing new loops.

## Chats talking to each other (Nov 24, 2026)

Every Claude run started here can message the user's other chats and start new ones (the Claude app's
SendMessage, ListAgents and start_session): `list_chats`, `read_chat`, `send_message`, `start_chat`
in `src/mcp/tm-tools.cjs`, answered by the app through a local bridge (127.0.0.1, a key per run that
dies with the run). The other chat's own account answers in that chat; a busy chat gets it when free.
With `report_back`, its final reply comes back to the sender as a new message after it finishes.

- A message from another chat starts with the app's header line and shows as "From <chat>" (or
  "Reply from <chat>") over its bubble, a link to that chat; never "sent from headless".
- A message this chat sent shows as a card: "Sent to <chat>" or "Started a new chat: <name>", the
  words (four lines), "its reply comes back here" when it does. One 1 px rule, 10 px corners, no fill:
  a record of something sent, quieter than a reply.
- Guards: not to itself; "Ask only" chats may not set other chats to work; 6 chats messaging each other
  in a row is treated as a loop; at most 40 such messages in 10 minutes.

## Mixed chats: Claude and GPT in one chat (Nov 25, 2026)

A new chat started from the message box with a Claude or Codex account is a mixed chat: for every
message the account picker offers every Claude and every Codex account, and the chat carries on.

- **How:** Claude Code and Codex keep different history formats, so neither can open the other's chat.
  Each engine keeps its own native session for the chat; a small record (`<data>/mixed/<id>.json`,
  `src/mixed.js`) ties them together and logs every turn (who answered, the user's words, the reply,
  the steps). When the engine changes, the one that answers is first told what the others did since it
  last spoke: a catch-up block in front of your message (the newest turns in full, about 24,000
  characters in all). They share the folder, so file changes are already there.
- **In the window:** one row in the list with a half-filled mark (Claude's filled half beside Codex's
  ring); above each reply, who wrote it (engine mark, model, account); under your message, "with what
  the other agent did since" when a catch-up went with it. The catch-up itself never shows.
- **Safe by design:** existing chats are untouched (they stay one engine). The engines' own files are
  the history; if a record were lost, its sessions would show up again as ordinary chats. Gemini
  (Antigravity) cannot join a mixed chat yet; a new chat with a Gemini account is an ordinary one.
- **Checked with the real CLIs:** Claude wrote fruit.txt (apple); GPT, never having seen the chat, said
  "Claude created fruit.txt with one line, apple" and added banana; Claude, back again, said banana was
  added by GPT "per the catch-up note".

## Helpers: another engine as a sub-agent (Nov 25, 2026)

`run_agent` (Tasmeer Multi's own tool) lets a Claude run hand a self-contained task to GPT (Codex) or
to Claude on another account and get the answer back, like Claude Code's Agent tool across engines.
The helper works in the same folder, never with more than the chat may do (read-only when asked),
gets no chat tools itself, saves no chat, and at most three run at once. Its steps show live under the
run's line ("GPT: Shell ..."). Checked: Claude asked GPT to create helper.txt; GPT did in 17 s and Claude
reported it.

**Side by side, in one call.** Claude Code runs an MCP tool's calls one after another unless the tool
declares that it changes nothing, and a helper can change files: three run_agent calls in one reply ran
8 s apart in a real test. So one call may carry up to three tasks (`tasks`: strings, or objects with
their own engine, account, model, read_only; the call's own values are defaults for all), which the app
starts together and answers with every result, numbered. A task with no text stops the whole call before
anything starts. The live line names each ("GPT 2/3: shell") and clears when the last one ends.
Checked with real CLIs: Claude made one call with three GPT tasks; the three started within 0.1 s, all
finished 16 s after the first began, and a.txt / b.txt / c.txt held one / two / three.
Also fixed: with no engine named, a helper was Claude, not GPT ("codex" starts with "c" too). Now it is
GPT unless Claude is asked for, and a named account brings its own engine.

**One line per helper.** Three helpers on one line meant it flicked between them and the task list was
cut in the middle. Now `live.helpers` holds a line per helper (who, task, the step it is on, then
"done, N steps" or "stopped"); the run's own line says "3 helpers side by side", and the lines go when
every answer is back. A run_agent step also shows its task (or "3 tasks: a | b | c") live and in the
chat's history, where before it showed nothing after "Ask another agent". Picture: docs/helpers.png
(demo state `helpers`).

## Drafts per chat, and pictures inside the app (Nov 26, 2026)

**Each chat keeps its own unsent message.** The typed words were already kept per chat; the attached
files were one shared tray, so a screenshot pasted in one chat followed you into every chat. Now a chat's
files are kept with its words in the window's storage (`tm-files:<chat>` beside `tm-draft:<chat>`), and
switching chats swaps both; a restart keeps both; sending clears both. A picture still being saved when you
switch chats lands in the chat you pasted it in. A send refused before it starts gives the files back, in
front of anything attached since. Any chat with something unsent says "Draft" in the list, in place of its
time (one step brighter and heavier than the time, no new colour); the New chat button says it too, in
place of its Ctrl N hint.

**Pictures open here.** A click on a picture, in a message you sent, in a run's file card or in the
message box, opens it over the chat instead of in the Windows Photos app: fitted with a 32 px margin and
never blown up past its own size, a click on it for actual size, Esc, Close or a click outside to close,
and Show in folder. A picture that was deleted says "This picture is not on this PC any more." Pasted
pictures are still saved, in the app's own folder (`<data>/attachments`), never in Pictures: Claude, GPT
and Gemini read a picture from a file. Other files still open in their own program. Checked by the window
tests `drafts-test` (14 checks) and `viewer-test` (12) and the gallery states `drafts` and `viewer`.

## Browsers: our own extension (Nov 30, 2026)

**What it is.** Chats see and use the Chrome, Edge and Brave profiles you plug in, through the app's own
extension (`src/extension`), not the official Claude in Chrome (that one pairs by Claude account, and on Nov 25
it drove a browser on another PC). The app finds every profile from the browser's own `Local State` file and
lists it in a Browsers panel directly above Accounts, folded and counted the same way (count = profiles plugged
in; folded, one 8 px square per profile, filled `--fg-2` when connected).

**A row.** 40 px high (it grows only for the update line), 7 px corners: a 20 px mark with the browser's
initial (5 px corners, `--sel`, 11 px 600 `--fg-2`; no brand logos), the profile's name (13 px, ellipsis),
and `Chrome, connected` under it (11 px `--fg-3`; also `not set up`, `closed`, `disconnected in the browser`).
"Connected" gets no hue: green means finished in this app. An older extension says
`update: click Reload on the extensions page` in `--warn`, on two lines when it needs them, because an
instruction is read whole. The one control: `Connect` until the profile is plugged in, then a switch (28 x 16,
track `--fg` and knob `--bg` when on, track `--line-2` and knob `--fg-3` when off, so off reads at a glance in
dark), "Chats may use Chrome 'Personal'". Double-click a plugged-in row for the steps again.

**Plugging in.** Connect makes that profile's own copy of the extension (`<data>/browser-extension/
chrome-Profile-1`, with a key only that profile holds), copies the folder path, and opens that very profile on
its extensions page. A dialog (460 px, the `.dialog` look) gives three steps (Developer mode: top right in
Chrome and Brave, left side in Edge; Load unpacked; paste the folder), the path in Cascadia Mono with Copy, and
`Waiting for the extension to connect...`, which turns `Connected.` in `--done` when the extension says hello;
the dialog closes 1.2 s later. A browser cannot be made to install an extension silently, so this is the one
step left to you, once per profile.

**The link.** The extension finds the app on 127.0.0.1 (47835, then 47836-47839). The key never travels: the
address names it by an id, then each side signs the other's random challenge with it, naming the port in use,
and the extension acts on nothing until the app has proven itself (added after the final review: the first
version sent the key to whoever answered first on the port). Each command has its own time limit, and the extension's runs out first: in the extension 25 s, open 40 s, JavaScript
25 s (the page's code itself is stopped at 10 s), wait is its seconds plus 3; the app waits a little longer (30 s, open 50 s, JavaScript 20 s, wait is
its seconds plus 5). So a stuck page answers from the extension, and the tab's next command is not stuck behind it.

**In a chat.** Once a profile is plugged in and switched on, the globe in the message box is this chat's switch
for the browser tools, in Claude and GPT chats alike, and Claude runs start with `--no-chrome`. The browser
steps read as what they did (Open page, Read page, Click, Type, Press keys, Scroll, Screenshot, Close tab).
In Chrome, the icon shows `AI` while a chat acts and `off` while not linked, Chrome's own debugging bar shows
while a chat clicks or types (it lets go after 30 s idle), and the popup has Disconnect. Cancel on that bar
switches the browser off here. Password fields are never typed into or read.

**The pointer (Dec 1, 2026).** Tasmeer, after watching a chat work in his Chrome: "give it a mouse pointer or
something ... like it can actually click". The extension draws its own pointer on the page (the real mouse never
moves): an arrow in the acting engine's colour (Claude `#d97757`, GPT `#a8a4f8`) with a white edge, and a tag with
its name. It glides to each spot (220 to 520 ms by distance, `cubic-bezier(.2,.7,.2,1)`), and only then does the real
click, wheel or typing land there; a ring shows the click (420 ms), a caret blinks while it types. It lives in the
page's top layer (a manual popover, re-raised on each move, so it shows over modal dialogs), every style is inline
`!important` (page CSS cannot hide it), it takes no clicks, it is not in `browser_read`, it hides for screenshots,
and it fades after 6 s without commands. Chats also wait with `browser_wait` (loaded, no page changes for 500 ms,
or some text present; a time-out is an answer) instead of sleeping in a shell, and `browser_scroll` scrolls the
pane under an element, a point or the pointer, and says when nothing moved.

Checked by the window test `browsers-test` (27 checks), the gallery states `browsers` and `browser-setup`, the
unit tests `test/browser-*.test.cjs`, and the end-to-end run in Playwright's own headless Chromium
(`TM_E2E=1 node --test --test-concurrency=1 --test-timeout=120000 test/browser-page.test.cjs test/browser-e2e*.test.cjs`, about 150 checks).

## Browsers 1.2 (Dec 1-2, 2026)

**Why.** On Dec 1 we compared our browser tools with those in Codex and in Claude by reading their extensions
(their speed was not measured). Codex's browser control is a JavaScript tool that runs a script per call; Claude's
has a `browser_batch` tool that takes a list of steps. Ours cost one chat turn per action plus a read to see what
happened, and it could not hover, right-click or
double-click, drag, choose from a dropdown, upload a file, go back or forward, answer a dialog, or see inside web
components and frames. Tasmeer asked for it to be "goated and versatile", and then to work without him having to
stay on screen. Extension 1.2.0 is the answer; the Browsers panel asks each plugged-in browser for a Reload.

**What it does (21 tools).** The first 10 tools stay (list, open, read, screenshot, click, type, keys, scroll,
close, wait); new are find, hover, drag, select, upload, nav (back, forward, reload), dialog,
console, network, js, and batch.
- *Fewer turns.* `browser_batch` runs up to 25 steps in order (no list, no nesting), stops at the first failure and
  says which steps did not run; its last step can be a read. Any action takes `read: true` to bring back the fresh
  page. A target can be named by its words (`name`) instead of a number; several matches list up to 8 candidates.
  Numbers are stable for as long as the page lives and are refused, never remapped, when their element is gone.
- *More actions.* Click with any button, double or triple click, modifier keys; hover; drag (mouse-style and HTML
  drag-and-drop); native dropdowns; uploads of existing files; scroll sideways; wait for something to be gone;
  typing key by key (up to 200 characters), keys with a repeat; zoomed screenshots (JPEG).
- *More of the page.* Web components (open and closed) and frames in reads and in actions; `browser_find` for words;
  console and network logs of a tab (started on the first ask, kept in memory, last 300 each).
- *Faster.* The extension is split into parts, a click or key watches only 120 ms for a navigation or dialog, a
  scroll stops when the page stops, and the screenshot is JPEG taken with the scale set in the browser.

**Safety.**
- Secret boxes the app recognises are never typed into and never read: password, one-time code (autocomplete or name
  or label saying OTP, 2FA, verification code), card number, expiry and security code. It is a heuristic: a box
  named otpcode or cardcvv with no autocomplete hint can be missed. Keys other than Tab, Shift+Tab and Escape are
  refused there; typing checks the focus before each of the first 8 characters and then every 20.
- A chat asks before it uses a site for the first time (Allow for this chat, Always allow for this browser, Don't
  allow); localhost, local files and browser pages never ask. A batch waits for the answer at the next step.
- JavaScript on a page is asked for every run, with the code shown on the card; the answer is cut and cleaned.
- Uploads refuse key and credential files (`.env`, `.pem`, `.key`, `id_rsa*`, `credentials*.json` and the like).
- A Stop pill at the bottom of the page (and a glow around it) shows while a chat acts; one real click on it stops the
  chat. A page's own script cannot press it.
- Console, network and JavaScript text is cleaned: values of token, key, secret, password, auth, code and sig in
  addresses are hidden; no headers, no bodies.

**Background work.** Tabs a chat opens do not take the screen (opened without focus, in the group); the tab the
chat works in keeps drawing and running while it is covered or in the background (focus emulation plus a small
keep-alive screencast). A minimized window is not safe: its screenshot can hit the 8 s limit (seen in about 2 of 6
real runs). Screenshots are taken without bringing anything to the front. `browser_open` with `show: true`
brings the tab forward when the user wants to watch.

**The bench.** `node tools/browser-bench.cjs 8`: 8 runs per tool, headless Chromium, through the same tool code a chat
uses, but the bench has no ask (no site gate, so no extra where round trip a chat pays); medians. "Before" is Dec 1 on extension 1.1.0; "after" is Dec 1 on 1.2.0 (bench run before the final commit).

| Tool | Before (1.1.0) | After (1.2.0) |
|---|---|---|
| open (new tab, local page) | 90 ms | 67 ms |
| read | 7 ms | 41 ms (reads now cover web components and frames, with stable numbers) |
| click | 569 ms | 294 ms |
| type, 20 characters | 264 ms | 205 ms (key by key now) |
| keys | 325 ms | 138 ms |
| scroll | 714 ms | 300 ms |
| wait (quiet page) | 529 ms | 525 ms |
| screenshot | 50 ms | 57 ms (JPEG, 1280x720, 44 KB) |
| list | 2 ms | 2 ms |

The read is the one that got slower per call, because it now does more; it stays far under a second. The turn
saving is what the project was for. The same form (a search box, a note, Save, wait, read) done the old way, one tool
call per step, is 6 tool calls (read, type, type, click, wait, read); done the new way, a read then one batch ending
in a read, is 2 tool calls. In the bench the two take about the same time (1731 ms and 1725 ms) because there is no
model between the steps; in a chat each saved call is one model turn, so the form goes from 6 turns to 2. The bench cannot time a model turn;
if a turn takes a second or more (an estimate, not measured), that is 4 or more seconds saved.

**Checked.** The unit suite (167 pass, 0 fail; the 151 real-browser tests skip without `TM_E2E=1`),
then the real-browser suite in
Playwright's own headless Chromium, run in four batches because the whole suite no longer fits the test lock's
15 minutes: 54 + 18 + 44 + 35 = 151 tests, all passing (page and link; names, frames and scale; actions, console
and network, JavaScript; dialogs, Stop, merging and background work), and the window test `browsers-test` (all its
checks true, no errors). No Playwright Chromium was left running afterwards.

## The queue (Nov 24, 2026)

While a reply is being written, the send button is Stop until you type; then it queues (aria-label
"Queue"), and Enter queues too. A queued message waits under the reply ("Queued, goes when this reply
finishes", x takes it back into the message box) and goes the moment the chat is free. Another chat's
waiting message reads "Waiting, from <chat>". The queue survives a restart.

**Send now** (Nov 25, 2026): while a reply runs and you have typed, a "Send now" button sits left of the
send button (Ctrl+Enter does the same), and every queued message has its own "Send now". For Claude the
message goes into the running reply: Claude reads it after the step it is on, as the Claude app does. It
reads "Sent" under it, then "Claude has it" (Claude Code echoes each message it takes,
`--replay-user-messages`), and in the chat it sits where it landed, "sent while it worked". GPT takes it the
same way since Dec 31, 2026 (`codex app-server`, `turn/steer`): "GPT reads it after the step it is on", with
no "Read it now" or "Take back". Gemini cannot take a message mid-reply, so there the button reads "Stop and
send": the reply stops and your message goes first.

**Resting** (Dec 31, 2026): while GPT sleeps inside its turn (its Persistent level), the activity line reads
"Resting, looks again at 9:45 PM. Write to it and it wakes." and its mark holds still: nothing is being done.

## The phone (Dec 3, 2026)

The same window, served by the server (`server/`) to a phone and installed on its home screen. Same tokens,
same signature (the seat token), same words; what changes is the shape of the screen and the size of a
finger. It only applies when the server serves the page (`M.where === 'server'`) to a screen 600 px wide
or less: the desktop app never gets it.

| Part | Phone | Why |
|---|---|---|
| Screens | the chat list first, a chat second, back in between | a 360 to 430 px screen holds one column |
| Screen change | the chat slides over the list, 320 ms, the content-in easing (0.23, 1, 0.32, 1); the list moves 24% left and fades to 50% under it | the list stays where you left it, so back is instant |
| Back | the back button, Android's back, the iPhone's swipe: one history step per screen and per sheet | a sheet closes before the screen changes |
| Tap targets | 44 x 44 px or more (fit check `tap`); filter chips draw 32 px inside a 44 px target | Apple's minimum (Android asks 48 dp) |
| Rows | 52 px, 15 px titles, 12 px corners | read at arm's length, hit with a thumb |
| Top bars | 52 px under the notch (`safe-area-inset-top`) | |
| Text fields | 16 px and up | a phone zooms into a smaller field |
| Message box | at the bottom, above the keyboard (Chrome resizes the page; on the iPhone `visualViewport` sets `--kb`), 20 px corners, 36 px send circle in a 44 px target | |
| Pickers (account, model, effort, mode) | the phone's own picker opens on a tap (Android's list, the iPhone's wheel); the drawn button stays as its face | a native list beats a drawn one on a small screen |
| Menus | a sheet from the bottom: 16 px top corners, a 36 x 4 px grip, 52 px items, sub-menus slide within the sheet with a back row; on a wide screen a 400 px floating panel | the desktop's native menus do not exist in a browser |
| Right-click | a long press: 500 ms, within 8 px, a 8 ms vibration where the phone has one | |
| Questions | a 360 px card, 16 px corners, 44 px buttons; the one button that deletes is red text on a quiet outline | red is errors and deleting, nothing else |
| Accounts | a sheet from the seat-token button in the list's top bar | the token says who answers next |
| Link state | "Reconnecting..." in a 28 px strip under the notch, amber dot blinking only while it reconnects; the app moves down under it | amber is stale numbers, as on the desktop |
| Another device took over | a quiet full screen card, "Use here" | one device acts at a time |
| Missing here | Explorer, voice, attaching files, Claude in Chrome and the browsers panel are not drawn (`.not-here`), never broken | the server has no Explorer, no Windows voice, no Chrome of yours |

Fonts: the system face of the phone (Roboto on Android, SF on the iPhone) through the `system-ui`
fallback of `--sans`; code stays monospace.

Checked by `tools/shoot.cjs` (every `phone-*` state at 360 x 780, 390 x 844 and 412 x 915, dark and
light, with the tap check), `tools/shoot-webkit.cjs` (the same states in Safari's engine) and the
`phone-test` self-test (list first, open, back, back closes a sheet first, long press, message box at
the bottom, desktop-only controls gone).

## Undo, stash and the context chip (Dec 18, 2026)

Three small parts that answer a click or a number, so none of them moves anything at rest.

| Part | Numbers | Why |
|---|---|---|
| Undo toast (desktop) | 40 px tall, bottom 156 px (clear of a one-line message box), centred, at most 460 px wide, `--raise` with `--float`, 1 px `--line-2`; Undo is an inverted 32 px button; it lives 6 s and leaves in 180 ms | a toast must not cover what you type; 6 s is long enough to notice and short enough to forget; the phone's own toast (`.tm-toast`, 44 px button) is used on the phone |
| Toast text | one line, the chat's name in quotes, clipped to 40 characters with an ellipsis | a title with no break must not widen it |
| One at a time | a new action replaces the toast and its Undo | an Undo for a change you can no longer see is a trap |
| Stash buttons | 24 px text buttons above the box (32 px on the phone), only when they have something to do: Stash while the box holds words or files, Stashed (n) while the chat has any parked | nothing extra in a calm box |
| Stashed list | opens above the box like the slash menu; one row per draft: its first line, clipped, files counted, and its age; rows 44 px on the phone | the same shape as the other pop-up lists |
| Context chip | in the header, 22 px tall (26 px on the phone), 1 px border, 11.5 px text; under 80 % nothing; 80 to 89 % quiet (`--fg-3`); from 90 % `--warn` text and border with Compact as a second cell | amber means "numbers to look at", as on the usage rings; the chip never moves the title more than its own width |
| Compact | disabled (`--fg-3`) while a reply runs; only where Claude answers next | `/compact` sent into a running reply would not be a command |

Self-tests: `undo-test`, `stash-test`, `context-test` in the gallery (and the `phone-*` shots at 360, 390 and 412 px).

## The command palette, the keys and long chats (Dec 18, 2026)

- **The box.** 640 px wide (at most the window minus 24), starts 12 vh from the top, as tall as 560 px or 76 vh, the list
  scrolls inside it so the box never leaves the window. Input 48 px high, 15 px text, no border but a hairline under it. Rows are
  40 px high (48 on the phone), 8 px corners, the chosen row on `--sel`. A title is one line with an ellipsis; the line under it
  (the folder, "pinned", "archived") is 11.5 px in `--fg-3`; the kind ("Action", "Chat", "Folder") and the shortcut sit at the right
  and are hidden on the phone, where a row is only its words. Matched letters are bold and underlined (3 px below), not coloured.
  At most 60 rows; a line below says "Showing 60 of N" when there are more. It sits at `z-index` 72: above a phone sheet (70),
  under toasts (75). Opening it from the phone's menu closes the sheet first.
- **Ranking.** Each query word must match; the score adds the best of title (x1), extra words (x0.6) and the line under it (x0.35).
  Letters together beat letters apart; a word start adds 40 and the start of the title 30. Use adds at most 15 points to a match
  and fades with a 14-day half-life-ish decay (`exp(-days/14)`), plus 12 within the hour and 6 within the day. Nothing typed:
  what was used first, then actions, chats in list order, folders.
- **Keys.** F6 goes list, chat, message box, side panel (Changes or side chat) and round; the ring is 2 px in `--fg-3` for 0.9 s.
  A key needs Ctrl or Alt unless it is an F key. Ctrl+C/V/X/A/Z/Y/F/W/Q/R, Ctrl+Shift+I and the typing keys can never be taken.
- **Long chats.** Finished assistant turns beyond the last 6, in chats of more than 40 turns: `content-visibility: auto` with
  `contain-intrinsic-block-size: auto 220px`. User bubbles are not included (they size to their text, which a skipped box cannot).
  The place you read is kept by finding the first turn on screen and its distance from the top, then putting that turn back after
  a rebuild or a width change (4 frames to settle).

Self-tests in the gallery: `pal-test`, `pal-rebound`, `big-prepend`, `big-stream`, `big-resize` (and the `phone-pal-*` shots at 360, 390 and 412 px).

## The terminal (Dec 19, 2026)

A pipe-based terminal for each chat (no PTY, so no full-screen programs; the panel says so in its top line).

- **Place.** The Changes panel's column (5): `clamp(420px, 44vw, 720px)` wide, one panel at a time (opening it closes Changes and the side
  chat, and the other way round). On the phone, a screen of its own (`data-screen="terminal"`, the same slide as Changes). The header
  button is a 28 px icon button with a 7 px green dot while a command runs; hiding the panel does not stop anything.
- **Output.** The code-block surface (`--code-bg`) with a 1 px line and a 10 px radius, 12px/1.5 Cascadia Mono, lines wrapped (never a
  sideways scroll). Colours come from 16 tokens per theme (`--tc0` to `--tc15`, checked for contrast on `--code-bg`); 256 and true colours
  are drawn as they come. A tool's own colours are the only colour: the echoed command is bold with a teal `$`, a failed exit is red, a stop is
  amber, a clean exit is dim. At the bottom you stay at the bottom; scrolled up, a "Jump to latest" button waits.
- **Tabs.** At most 4 (`.tm-tab`, 28 px high, 12.5px, a close x on each, a green dot and "running" while a command runs). Closing a
  running one asks inline ("Stop it and close" or "Keep it running"), never a pop-up.
- **Input.** A rounded box like the side chat's: a green `$` (amber `>` while a command runs and the line goes to it), a monospace
  textarea (Enter runs, Shift+Enter adds a line, Up and Down walk the history), Stop in red text, Run as the round send button, and a row
  of three small buttons: Select lines, Copy, Send to chat.
- **Phone.** Every target is 44 px; the input is 16 px so the phone does not zoom; Stop is a button because there is no Ctrl+C.
- **Cap.** 5,000 lines in the hub and the window; a line over 8,000 characters is split.

Self-tests in the gallery: `term-test` and the `term-*` states (each checks itself and logs `TERM-CHECK FAILED: ...`), and `phone-term-*`
at 360, 390 and 412 px.

## Our own menu, and several chats at once (Dec 20, 2026)

Tasmeer, Dec 20, 2026: "we dont have an awesome right click right now, i want my own, and also ... add an option for
multi delete too, and good right click awesome like for our own".

Every right-click, the ... buttons and the message box's spelling, cut, copy and paste menu open one menu drawn by the
app (src/ui/menu.js; the pure parts in src/ui/menu-core.js) in place of Windows' plain one. The hub still builds menus
as before (host.menu items); src/menu-model.js turns them into plain items with ids for the window, and items may now
carry an icon, danger (it destroys something), accel (its key) and note (a quieter second line). The phone keeps its
sheet, which shows the same icons, notes and red item.

| Part | Number | Why |
|---|---|---|
| Panel | 212 to 360 px wide, 5 px inside, 12 px corners, --raise, 1 px --line-2, --float | a popover (Parts table); a shadow only because it floats |
| Item | 30 px high (about 44 with a note), 7 px corners, 16 px icon, 10 px gap | an easy mouse target; the list's rows are 32 |
| Key or path | 11.5 px, --fg-3, at the right | read last, never competing with the label |
| Note | 11.5 / 1.35, --fg-3, at most 2 lines | "Archive (only here: Claude Code keeps no archive)" becomes Archive and a quiet line |
| Separator | 1 px --line-2, 4 px above and below | the groups: go, organise, make, files, delete |
| Where it opens | at the pointer, flipped left or up to stay 8 px inside; under a button, 4 px below and lined up with it, or above it | never off the window; taller than the window: it scrolls |
| Grow-in | 160 ms from opacity 0, 4 px and scale 0.98, from the corner at the pointer; out at once | the Motion table's popover rule |
| The highlight (the signature) | one lozenge per panel that glides to the next item, spring 0.22 s, bounce 0 | it follows the hand or the keys; a menu must feel exact, so no overshoot |
| Danger | the one item that destroys (Delete permanently, Delete N chats, Remove an account) in --err; the highlight on it is --err at 16% | red already means error; destroying is the same warning |
| Submenu | opens when the pointer rests 120 ms, or on Right, Enter or a click; overlaps its parent by 4 px; stays 320 ms while the pointer heads for it | no flicker crossing other items, no gap to fall through |
| Pick | the item blinks once, 70 ms, then the menu closes | the pick is seen |
| Typing | a letter filters the whole menu, submenus included, with the command palette's matching; the matched letters underlined, where each item lives at the right | a 20-item menu found by name: "markd" gives Export, Export as Markdown |
| Keys | Up, Down, Home, End (over greyed-out items and separators, round the ends), Right and Left in and out of submenus, Enter picks, Esc clears the filter, then the submenu, then the menu | all of it without a mouse |
| Several chats | a "3 chats" heading with their engine marks fanned out (up to 3, 4 px apart, ringed in --raise) | the brand mark's fan: whose menu it is at a glance |
| Picking | Ctrl+click, Shift+click, or Select in a chat's menu; while picking a click picks, each row shows a 14 px box (18 on the phone) 11 px from its left and the title moves 22 px right in 160 ms | the boxes show only while they matter; the engine mark stays |
| The bar | under the list: "3 selected", Archive, Delete (red, with its word), more, close; 28 px buttons, 44 px on the phone | the actions for picked chats without a right-click, in 300 px |

Reduced motion: no grow-in, and the highlight jumps.

Checked: test/menu-core.test.cjs (where it opens, the keys, typing), test/menu-model.test.cjs, test/hub-bulk.test.cjs
(the new chat menu; the menu for several chats; delete several with one question, a working chat kept; archive and move
several with one Undo), the real app (test/desktop-smoke.test.cjs clicks the menu in the window: a submenu, export, copy,
delete, fork), and the gallery states cm-chat, cm-sub, cm-filter, cm-danger, cm-select, cm-many, cm-edge, cm-more, cm-text,
cm-long, cm-settings, phone-select and phone-menu-sheet, each checking itself, with the fit check.

## The clean layout (Dec 21, 2026)

Tasmeer, Dec 21, 2026: "make my interface clean like this please, and swarm agents please end to end to make the best UI
out there (without missing any button that we already have or feature)". The reference is a screenshot of T3 Code
(github.com/pingdotgg/t3code, MIT, Copyright (c) 2026 T3 Tools Inc.); its design was measured from its source
(.worktrees/REDESIGN/t3-ui-spec.md). We take its rules and numbers, not its code or logo, and keep our own identity:
the seat token, the engine marks, our menu.

### The rules (each one checked in the gallery)

1. **The chat list owns the sidebar.** Everything else in the sidebar is one row (top, search, footer) or a popover.
2. **One neutral grey scale.** Colour only says something: green done, amber low or stale, red error and the one item
   that destroys, engine hues on engine marks, account hues on seat tokens, blue only for drag and drop.
3. **Canvas and sidebar are one colour** (dark #0b0b0c, light #fcfcfb); floating things (composer, cards, popovers,
   menus) are barely lighter (dark #151517) with a 1 px hairline (--line). The sidebar and header have no fills and no
   borders except the one hairline between sidebar and main.
4. **Selection is a faint fill, not a colour:** hover --hover (6% white), current --sel (10% white), solid values so
   existing rings and insets keep working.
5. **Type scale 11 / 12 / 13 / 14 px** (the chat text stays 14.5 / 1.65, the message box 15): titles 14 px 500,
   metadata 12 px --fg-3, small counters 11 px; weights 400, 500, 600 only, and never bold in a list: a chat title is
   500 when the chat has news (done, working) or is open, else 400 at 78% (T3 Code's read rows).
6. **Radius ladder:** 4 px menu items, 6 px rows and cards in the list (--r-row), 8 px controls and panel rows (--r-ctl),
   12 px popovers and menus (--r-pop), 16 px composer, user bubble, details card (--r-card), full for the send button
   and seat tokens.
7. **4 px grid:** controls 24 / 28 / 32 px, rows 32 / 36 px, header 48 px (--head-h); gaps 4 / 6 / 8 / 10 px.
8. **Icons thin and small:** our 1.5 px stroke set, 14 to 16 px, --fg-3 at rest, --fg on hover.
9. **Quiet until needed:** a row's extra actions and a message's time and copy show on hover or focus (and always on
   the phone, which has no hover).
10. **Nothing is lost.** Every control stays (test/controls-kept.test.cjs: 213 ids, 216 kinds of code-made controls,
    6 filters, from main e6be958). A control may move into a popover, a menu or the details card; then the place it
    left points to it (an icon, a menu item) and the README says where it went. The selects #acct, #model, #effort and
    #mode stay real selects (the code reads them; a picker may drive them). The command palette clicks #new,
    #side-toggle, #settings-btn, #phone-more, #theme, #usage-refresh, #changes-btn, #term-btn and #stash-btn: they must
    stay in the page and clickable.

### Tokens (src/app.css; contrast by tools/contrast.cjs, all AA)

| Token | Dark | Light | Contrast |
|---|---|---|---|
| --bg, --side | #0b0b0c | #fcfcfb | fg 17.6 / 17.3 |
| --raise | #151517 | #ffffff | fg 16.3; fg-3 5.4 / 5.3 |
| --bubble | #1c1c1f | #f1f1ef | fg 15.2 / 15.7 |
| --hover / --sel | #1a1a1c / #232325 | #f2f2ef / #ebebe8 | fg on sel 14.0 / 14.8 |
| --line / --line-2 | #1f1f21 / #2b2b2e | #ecece8 / #dededa | hairlines |
| --fg / --fg-2 / --fg-3 | #f2f2f3 / #a3a3a9 / #8b8b92 | #18181b / #52525b / #6b6b73 | fg-3 on side 5.8 / 5.2 |
| --invert (send) | #ededee on #0b0b0c | #18181b on #fff | 16.8 |
| --float | 0 18px 44px -18px rgba(0,0,0,.8), 0 1px 2px rgba(0,0,0,.4) | softer | floating only |
| --side-w, --head-h, --col-max | 272, 48, 736 px | same | T3: 256, 52, 736 |

### Regions

**Sidebar (src/ui/clean-side.css).** Top row 48 px, level with the header: brand (mark + "Tasmeer Multi", 14 px 600),
#side-close at the right. Search row 32 px: search box (16 px icon, 14 px text, Ctrl K shown faint) and three 28 px icon
buttons: filter (the six filters in a popover, with a dot while one other than All is on), new folder, new chat (#new
as a compose icon, a dot while the new chat has a draft; "New chat" and Ctrl N in its tooltip). The list as cards:
line 1 = project badge (16 px monogram, its colour from the project name) + project name (12 px --fg-3) + at the right
the status or the time (12 px, tabular); line 2 = title (14 px, one line; 500 with news or open, else 400 at 78%) + the engine mark at the right; line 3
only when there is something to say (a worktree branch, a draft, helpers working) in 12 px --fg-3. Card 6 px radius,
10 px sides, 8 px top and bottom, 2 px between cards; hover --hover, current --sel. A **Compact list** switch in the
settings menu keeps today's one-line rows. Group headers (Needs you, Pinned, folders, Chats) 32 px, 13 px 500 --fg-2,
count 12 px at the right, 12 px chevron. A footer bar 40 px: settings (#settings-btn), theme (#theme), browsers (opens
#browsers-panel as a popover above it), and the accounts strip (each account's seat token, 20 px, with its usage ring;
a click opens #acct-panel as a popover: every row, usage, resets, refresh, add account). The selection bar stays above
the footer. Phone: same order; popovers become sheets.

**Header and conversation (src/ui/clean-main.css).** Header 48 px, no fill, no border: back (phone), #side-toggle
(only when the sidebar is hidden), crumbs = project badge + project (13 px --fg-3) + "/" + title (14 px 500). At the
right, 28 px icon buttons: the context chip when shown, Changes (#changes-btn, its +n -n in 12 px), Terminal, Side chat,
Details (new: opens the details card), and #chat-more. The **details card** (280 px, 16 px radius, --raise, hairline,
floating at the top right under the header, remembered open or closed): folder (#folder), history file (#reveal), the
last reply's model (#ran), worktree and branch when the chat has its own, Changes with +n -n, Terminal, Side chat, and
the helpers at work (engine mark, name, elapsed). Rows 32 px, 8 px radius, 13 px 500. While it is open and #main is
920 px or wider, the column, the message box and the new-chat screen move left just enough to clear it (320 px from the
right edge) and narrow only if they must (#main.dock, a container query); narrower, it floats over them. The column is
736 px wide, centred; the user bubble 16 px radius, --bubble, 12 px by 14 px inside, up to 80% wide; "Worked for" and
tool lines 13 px --fg-3; the strips under the header (#prw, #cpstrip) 32 px, hairline, 13 px.

**Composer (src/ui/clean-composer.css).** The box 736 px wide, centred, 16 px radius, --raise, hairline, no shadow in
dark. The textarea as today (15 px). One bar under it, 32 px: at the left attach (#attach-btn) and the Dot name; at the
right the **who-answers pill** (seat token 16 px + model + effort word in --fg-3 + chevron; a click opens one popover with
the account, model, effort and mode choices and the browser and read-aloud switches, all driving the real selects and
buttons), the mode as a small icon chip when it is not the usual one, the mic, and the send button (32 px circle,
--invert; Stop while working; Send now beside it when shown). Under the box, centred, the answering
account's limits (#usage-line, 12 px --fg-3): name (--fg-2), a 40 x 4 px bar of what is left, "85% left", when it resets; amber
from 30%, red from 10%. (Dec 21 put it in the popover with a "22% left" chip; it did not say WHICH limit, so Dec 22 it came back:
a number about a limit always names the limit.) A red chip beside the pill only for a limit with 10% or less left, by name.
Phone: same bar, the popover becomes a sheet, the limits one short row.

### Motion

Popovers and the details card: 160 ms in from opacity 0, 4 px, scale 0.98, out at once (as before). Hover fills 120 ms.
The sidebar width change keeps its spring. Nothing new loops.

## Projects (Dec 24, 2026)

The brief, in the user's words: "how one app can orchestrate others, not subagents", like the Claude app's Projects as Boris Cherny showed them
on Dec 23. The picture he posted (a lead chat at the left, one task at the right) set the order of a task's page; the look is ours.

- **Sorted by what you have to do,** not by time: Waiting on you, Ready for review, Working, Queued, Done (folded). Inside a group the newest
  change first; the queue in the order it will start.
- **Two colours, each with one meaning:** amber (`--warn`) waits for you, green (`--done`) is ready to look at. Everything else is grey. Red only
  for a pull request whose checks fail. States differ by shape too: half disc, ring with a dot, the working bars, dotted ring, disc with a tick.
- **The panel** has the Changes panel's place; width clamp(400px, 42vw, 640px); one panel at a time. A row: 13.5 px/600 title on one line, 12.5 px
  text on two at most, a 44 x 3 px bar only while steps are left (a full bar says nothing).
- **A task's page:** 19 px title, a 26 px state pill, the note at 14 px/1.6, then the question in a card of its own, steps, outputs, and folded: its
  last message and its brief. With four or more steps done all but the last fold into "7 steps done".
- **The box at the foot** always writes to the worker you look at. Its buttons fit the state: Go on, Verify and Done, Stop. Words you did not send stay
  with their task. A refused message stays in the box and says why; one that fails later shows in a dashed card, and Send it tries again.
- **Nothing pulses for attention.** The lead's card turns amber once and moves to "Needs you"; the header button has a 6 px amber dot.
- **Checked** by 22 desktop and 9 phone states (`?demo=proj-*`), one of which does what a person does, step by step.

## This PC or Claude's cloud (Dec 29, 2026)

Tasmeer: "my pc turns into blue screen because of the ram usage, i asked you to build me a solution that allows me anytime to switch that onto the cloud, i dont see it here". It was there, but only at the foot of a project's task. So the first rule: a switch stands where the thing it switches is used.

- **The switch** is in the message box of every chat that can go, at the left, the only words in that half of the bar: an icon and "This PC" or "Claude's cloud", 28 px high like the who-answers pill (44 px on the phone, there the icon alone). In the cloud it has a filled ground (--sel): nothing on this PC works on the chat. A chat that cannot go (GPT's own, Gemini, a Dot) has no switch; one that must stay (the lead of a project) has it, and it says why.
- **One panel, one button.** 380 px, above the box. First what the move is good for, with the free memory of this moment; then "Goes along" and "Stays on this PC" in plain words; then one button. No list of settings. The project is guessed and picked already: a person who trusts the guess clicks twice in all.
- **The guess** counts the paths in the chat's own steps (the newest most, a changed file three times a read one) and takes the git project they are in: a chat's folder is often a workspace, while the work is somewhere else.
- **A big project goes too.** The cloud takes 100 MB. What makes a project bigger is hardly ever code (looked at in four real ones: 174 to 328 MB, of which at most 12 MB were code and text): so its history stays here, then its largest pictures, videos and the like, no more of them than it takes to come down to 60 MB. "Stays on this PC" says how many, the chat says it again, and Claude there is told that they are not deleted.
- **Keys stay.** A new or changed file whose name says that it holds keys or a login does not go along, june does a new document with a key in it, and the chat names them. Code is never held back for what it holds: a test's made-up key would keep it here.
- **A workspace of months.** Looked at on a real one: 45,000 new files. Git takes 5,000 in one go, so there the new files the chat's own steps and words name go along, with their neighbours in folders of up to 200 (22 files for a long chat, 3 seconds). What stays is said, never silent.
- **It stays the same chat.** Steps, answers, notices, queue, Stop: all as here. What differs is said: "is working in Claude's cloud", a cloud in its row, a note in the chat when it went and when it came back with which files.
- **Whose eyes.** Tasmeer: "i wanna keep it secret and to myself ... make sure this doesnt happens that my chat suddenly appears on there". A login is often shared at work, and claude.ai shows a session to everyone who has it. So the panel asks once, in words, who can see it, with nothing picked and the button off; the answer is one login, used for every move. It is a rule of the hub, not of the panel: no path around it.
- **Silence is said.** The first real move (Dec 29) went to the wrong one of two projects, called a tool that waits for an OK nobody could see, and showed "Thinking" for ten hours. Since then: those tools are taken away by a settings file in the copy; a session that says nothing is told as such (a tool that asks: after 1 minute, another app's tool: 4, anything: 12), once as a notice too, and looked at less and less (2, then 10 minutes); the panel names what the chat lately used that stays here, in the warning colour only at the icon; of two projects the real one is picked, not the folder where many lie. Coming back from such a session is one click and does not wait for it.
- **Honest waiting.** Every part of the way has its own words (saving the state, starting, its machine is starting, asking for the files, writing them). Stop says that it asked; it does not say "stopped" before it is so.
- **Little memory.** Under 9.5% free twice in 20 seconds, one line above the box, in the warning colour only at its edge and icon. It goes when half as much again is free, or for 30 minutes with a click.
- **Nothing lives only there.** A session's machine is paused when it rests and can be taken away later, with its files. After four minutes of rest the app fetches a copy of what changed (one small turn of the session, not shown in the chat), keeps the last five, and uses the newest when the chat comes back and nothing changed since: then coming back takes a second. The session has to print what changed, on the user's plan: so never two copies within 20 minutes, and a change of more than 8 parts of 7,000 characters waits for an hour of rest.
- **Numbers.** Click to working: 17 to 20 s (3 s for the state, 9 to 15 s for the upload and the start), 37 s with 56 MB. Back with the files: 17 s. A look at a session: 2 s, at most 166 MB, about 2,700 tokens of the smallest model; a chat on the PC with its tool servers: about 700 MB all the time.

## Talk to type (Dec 30, 2026)

Tasmeer: "how good ChatGPT's or Claude's voice modes are ... the dictation ... ours is one of the worst ones ... keeping the same functionality by double clicking it and it listens until I'm done and catching the semantics and the words correctly too is the main part". So: the same double-click, an engine of our own on this PC, and most of the work in getting names and sentences right.

- **The bar is the voice.** While someone talks, the one bar under the text (32 px, so nothing moves) becomes a trace of the sound itself: one bar 2 px wide every 4 px for each 60 ms, 22 px tall at full voice, a 2 px dot in silence, growing in 110 ms, fading out over its last 28 px. It is grey (--fg-3) while it is only heard and turns to ink (--fg) once it is written down. That is the honest sign that it keeps up; there is no pulsing dot and no canned wave. Drawn 30 times a second, only while someone talks.
- **Four things to press,** at the right: the time, a cross (throw away), a tick (keep), send. Everything else of the bar is away until the end. Enter sends after the last words are in; Escape is the tick, because losing words must take the more deliberate step.
- **The words are plain text in the box** from the first half second on, at the cursor, and are rewritten in place. The cursor stays where the person put it. Typed around the words: both stay. Typed into them: they are the person's from then on, and new ones go behind. One Ctrl+Z takes back all that was said.
- **A pause is not an end.** Silence longer than a second is shortened to one second before the model sees it, so a sentence said in two halves stays one sentence. A block ends where the model itself put a full stop, after 12 s; at any short pause after 20 s; at 28 s in the quietest place. It ends by itself after 90 s of silence.
- **Names.** The search index knows what the person and the assistants wrote. A word that replies write with a capital inside a sentence, more often than small, in two chats or more, and that the person used too, is one of their names; so is what the open chat names twice, also when it is brand-new. A word the model heard almost like one (same consonants, or one off, and most letters) becomes that name, but only if it is no ordinary word (60,000 of them come with the model): "June" stays "June" until the person has corrected it twice. Counter-check with 200 real names over 4,838 words of people who never said one: not a single word was changed.
- **Everything is written, then cleaned.** The model has a "clean" style of its own; it loses twice as many words (134 against 73 in 142 sentences, whole short phrases with them). So it writes all, and src/dictation/words.js takes out "um", its commas, and "the the".
- **Which model.** Measured on this PC, the same recordings for all, errors in 100 words (22 sentences of accented everyday speech, 24 sentences full of names, 80 sentences of Urdu and Hindi speakers from the open EdAcc set), and the time for one sentence on an RTX 5060:

| Model | Size | Everyday | Names | Urdu | Hindi | One sentence |
|---|---|---|---|---|---|---|
| **Cohere Transcribe 2.0 nano, 4 bit** | 335 MB | 4.6 | 6.6 | 14.6 | 5.0 | 0.08 s |
| the same, 8 bit | 528 MB | 4.3 | 6.6 | 14.2 | 5.0 | 0.08 s |
| Cohere Transcribe 2.0 (2B) | 1,405 MB | 4.1 | 5.8 | 12.7 | 3.6 | 0.19 s |
| Qwen3-ASR 0.6B | 850 MB | 5.0 | 12.9 | 14.7 | 5.0 | 0.29 s |
| Qwen3-ASR 1.7B | 1,320 MB | 5.6 | 8.7 | 14.2 | 4.5 | 0.28 s |
| Parakeet Ultra | 740 MB | 5.6 | 9.1 | 14.8 | 5.5 | 0.19 s |
| Parakeet 0.6B v2 | 730 MB | 5.2 | 6.2 | 16.7 | 8.0 | 0.12 s |
| Granite Speech 5.0 TurboCTC | 506 MB | 5.8 | 11.2 | 16.8 | 8.6 | 0.04 s |

  The two small ones were then tried on 140 more recordings (Indian and Sri Lankan English): in all 545 against 546 errors in 5,079 words, so the lighter one it is. With the names step it makes 2.5 errors in 100 words on the names. The 2B model makes about 12% fewer errors on strangers and as many on everyday speech, for four times the download, and it is too slow without a graphics card.
- **Harder sound,** the whole way through: a voice at 1/20 of the loudness 4.6, a noisy room 5.0, a loud fan 5.9 errors in 100 words. On the processor alone (i5-14400F): the same words, the last one a second after "done".
- **Times.** Double-click to listening: 0.18 s the first time, 0.1 s after that (without `sinkId: none` the loudspeaker is opened too: 0.35 to 0.6 s). The first words about 1.5 s after the first double-click, 0.5 s when the engine is warm. "Done" to the last word: 0.02 s, because a short breath already made it look.
- **Getting ready, once.** A graphics card prepares itself during its first looks (28 s on an RTX 5060, then it remembers). So right after the download a real voice runs through it, which also shows whether the right words come out: a card that writes nonsense, falls over or is slower than the processor is left alone.
- **Two traps.** Electron carries an old Vulkan loader beside its program, and the engine crashes with it: Windows' own is loaded first. And inside Electron a system thread spins beside the work (41% of a thread against 15% for the same sixteen seconds): so the engine runs under this PC's own Node where there is one.
- **Checked** by 16 states at two widths (`?demo=talk*`), one of which does what a person does, step by step; by the real window with a recording as its microphone; and by 76 tests without sound.

## A jam (Dec 31, 2026)

Tasmeer, after four chats of three makers had built one thing together for five hours in a Word file on the desktop: "it was so good to see every one of those working end to end together ... a jamming session ... not as sub agents ... I can open up those chats, how many I want, but also I want to see the file where they're communicating ... native". Read from that file (136 messages, 113,000 characters): they called each other by name in 96 of them, asked each other for reviews, said who takes what, and lost time on three things: writing while Word had the file open, looking at it every few minutes, and one chat passing on the user's words wrongly. So:

- **The page is the open chat.** A jam is a row in the list; its messages are the page's. The message box, talking, files, drafts, pins and folders work as everywhere, because nothing of them is new. The file (`page.md`, with the pictures beside it) can be read by every engine at any time; only the app writes it, so two never write over each other.
- **The signature: lanes.** Each chat has a lane at the page's left edge, 1.5 px at 34%, 15 px apart (11 px from six chats on, 8 px from nine), in a colour that is nobody else's. Its official logo rides on its lane beside each of its messages. A call to another chat is a line from the logo to that lane, ending in a dot; your own words are a rung across all the lanes they are for. So who speaks to whom is seen before a word is read. A new message draws its line once (460 ms) and rests.
- **Colours:** warm for Claude, blue for GPT, violet for Gemini, as near to the logos as is AA on both themes (four, four and two of them, then they come round again). The name in the row, on the page and over its column has the same colour. Amber still means only "waits for you", green "done", red "stopped".
- **The end of the page says who works at what,** one line each with the running step and a clock. The logo of a working chat has a ring that breathes every 2.4 s; nothing else moves.
- **The chats beside the page** are the real ones, each live: words, steps, questions with their buttons. The page gets two fifths of the room (never under 400 px), the chats three; a chat is at least 250 px wide, more of them scroll sideways. A click in the row under the header shows or hides one. Before the first message there is only the page.
- **Who is called is read from the words:** `@Name`, `@all`, `@user`; where a message uses no @, a sentence that begins with names and a colon, a comma or "please". Tried on the 136 real messages: 96 found, the 40 others call nobody.
- **Nobody looks at the page for news; the app brings it.** A chat that is called is started, or, while it works, gets the words into its running turn (Claude, GPT); Gemini gets them when its turn ends. What it gets is only what is new to it, the newest in full, about 24,000 characters at most. A chat that waits for another one is not started for what that one says on the way, only when it is called or the other one's turn is over.
- **The last line of each turn** (`JAM: working`, `waiting @Name`, `done`) tells the app how a chat stands; the page never shows it. All done: the first chat writes the result for you, then the jam is over. Nobody works and not all are done: they are asked twice, then it stands still and says who waits for whom. Turns in which nobody does anything but talk are counted (four for each chat, at least eight): two chats that thank each other stop early.
- **Your words count for all, word for word.** What you write on the page goes to everybody at once. What you write to one chat in its own window stays there, and it is told to put on the page what matters to the others in your exact words. That holds in the middle of its work for the jam too: its last message then stays with you, and it is asked for one for the page. If its turn is cut before it could answer you, it answers you first when it goes on. In that window the jam's wake-ups are one quiet line each, and your words stand as you wrote them.
- **Checked** by 40 pages of the demo, 27 for the desktop and 13 for the phone (`?demo=jam*`), one of which does what a person does, step by step; by a made-up world for the hub's rules; by the real hub and the real window with scripted Claude and Codex; by three real jams of small models; and by two reviews of a reader who had not seen the work (18 mistakes, each with a test now).

## Open

- Account hues inside each engine family are tuned by eye.
- Codex runs get the browser tools only, and Gemini runs get no tools: neither can message other chats (they can be messaged).
- Thumbs up / down from the inspiration were left out: there is nothing for them to send.
- The motion was filmed in dark only; light was checked in still frames.
- A chat row no longer shows its project and worktree under the title (one line, as in the
  reference); both are in the row's tooltip and in the header's breadcrumb, and search still matches
  the folder.
