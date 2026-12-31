# Tasmeer Multi

One desktop window over the Claude Code, Codex and Gemini (Antigravity) chats already on your PC, and your
Dots in ChatGPT. Any of your accounts can answer any chat: when one account runs out of usage, pick another
and the same chat carries on.

![A chat at work: its steps, what it is doing right now, and messages waiting](docs/screenshot.png)

> Windows only for now. An independent project, not affiliated with Anthropic, OpenAI or Google.

## What's new

**December 31, 2026**

- **[A jam](#a-jam-several-chats-one-page).** Put Claude, GPT and Gemini chats on one job, as many as you like, new ones or chats you already have. They
  work as equals and talk on one shared page that you see live and write on too. You see every chat beside it, each with its own model,
  effort and speed, and they go on until the job is done.
- **GPT can be joined while it works.** A message you send during a GPT reply now goes into it, as with Claude, instead of waiting for its end. That makes
  Codex's **Persistent** mode usable here: it works on for hours, rests, wakes itself, and wakes at once when you write.
- **[Levels and speeds](#the-message-box-one-bar-one-pill) come from the CLIs themselves.** Whatever Claude Code or Codex offers for a model (Max, Ultra, Persistent,
  Fast, and whatever comes next) shows in the picker by itself.
- **[Side chats](#side-chats) may do what their main chat may.** Next to a chat on Bypass a side chat works without asking you, too. Until now it always
  started in Ask, and Bypass could not be picked there.

**December 30, 2026**

- **[Talk instead of typing](#talk-instead-of-typing).** Double-click the message box and talk: the words appear at the cursor while you speak, with the names
  from your own chats spelled your way. It runs on this PC and nothing you say leaves it. It takes the place of Windows' voice typing.

**December 29, 2026**

- **[Any chat to Claude's cloud, and back](#any-chat-to-claudes-cloud-and-back),** with a switch in its message box. The chat goes on there with its words and its
  project exactly as they are, works there instead of in this PC's memory, and goes on when the PC is off. Click again and it is back, with the
  files it changed. When memory runs low on the PC, a line says so and offers the move.

**December 26, 2026**

- **Your GPT chats are [the ones ChatGPT shows](#staying-in-step-with-the-clis),** with the same names and times. Some were missing: a chat that
  another ChatGPT chat had started, one you spoke instead of typed, and older chats that Codex had packed away. A chat you archive in ChatGPT is
  archived here too, and just opening a chat there no longer makes it look new here.

**December 24, 2026**

- **[Projects](#projects-one-lead-chat-many-workers).** Talk to one lead chat; it splits the work into tasks and gives each one to a worker: a
  full chat of its own, on this PC or in Claude's cloud. One panel shows what waits for you, what is ready and what is working, and a
  worker can change places at any time.

**December 20 to 22, 2026**

- **A clean new layout.** The chat list owns the sidebar, the header is bare, and what used to crowd it sits in one
  [details card](#the-header-and-the-details-card). Account, model, effort and mode are one button in the
  [message box](#the-message-box-one-bar-one-pill). Every button that was there is still there.
- **Both limits in sight.** The 5-hour and the weekly limit, by name, right under the message box, amber when one runs low.
- **New models show up by themselves,** read from each provider's own list, and Claude chats start on **Max** effort.
- **Claude Code and Codex [stay up to date by themselves](#claude-code-and-codex-stay-up-to-date-by-themselves):** the app downloads a
  new version in the background, tests it, and switches to it without stopping a chat.
- **Official logos** for Claude, OpenAI and Gemini in the list and the filter, and a switch that hides the
  [folder names](#the-sidebar-a-list-of-cards-and-everything-else-one-click-away).
- **"/" anywhere in a message,** with Codex's and Gemini's own skills too.
- **Rewind that the terminal agrees with:** take a chat back here and `claude --resume` or `codex exec resume` has gone back
  as well, [and the other way round](#staying-in-step-with-the-clis).
- **Our own [right-click menu](#the-right-click-menu-and-several-chats-at-once),** and several chats archived, moved or deleted at once.

**December 18 and 19, 2026:** a [terminal](#a-terminal-for-each-chat) and a [Changes panel](#review-the-changes-commit-and-open-a-pull-request)
for each chat, [worktrees](#a-worktree-for-each-chat), [search inside messages](#search-the-words-inside-every-chat), the
[command palette](#keyboard-first-and-fast-with-long-chats), [schedules](#schedules-unattended-runs-and-continue-at-reset),
[checkpoints](#checkpoints-and-rewind), [notes and recipes](#memory-and-learning), and
[messages when you are away](#reach-you-away-from-the-desk).

## What it does

### All your agent chats in one list

It reads the history that Claude Code (`~/.claude/projects`), Codex (`~/.codex/sessions`) and
Antigravity already keep, so chats started in a terminal, an IDE or the vendors' own apps show up too. Your
Dots (OpenAI's agent in ChatGPT) are read from ChatGPT itself (see [Dot](#dot-chatgpt)). The app keeps no chats
of its own (only a search index of their words, see below). The list is in your order: drag a chat above or below another, pin
it, or put it in a folder; activity never reshuffles it.

A rename, an archive, a star or a delete made here is made where the chat lives, so every app shows the
same: the Claude desktop app's own record of a chat (its name, archive and star) and Claude Code's transcript,
Codex's own rename, archive and delete, and Antigravity's own notes. The Archive view lists the chats any of
them archived. Only what no app keeps stays in this list: the archive or star of a chat only Claude Code has,
a star on a Codex or Gemini chat, and a Dot's rename, archive and star (they are not written back to ChatGPT). While the Claude desktop app is open it may write its old copy of a chat
back over a change; the app writes the change again until the Claude app has been closed with it in place.

### The sidebar: a list of cards, and everything else one click away

The chat list owns the sidebar (the layout follows T3 Code's, MIT; see DESIGN.md "The clean layout"). From the top:

<img src="docs/list-cards.png" width="270" alt="The chat list as cards: project, title, engine logo, and a status only when there is one"> <img src="docs/list-names-off.png" width="270" alt="The same list with Folder names off: one line per chat"> <img src="docs/list-filter.png" width="270" alt="The filter: Claude, Codex and Gemini with their logos, Starred and Archived">

- **Top row** (level with the header): the app name and the hide button (Ctrl+B).
- **Search row:** the search box (Ctrl+K), then three small buttons: **Filter** (All, Claude, Codex, Gemini, Starred, Archived in a
  popover, each engine row with its logo; while a filter is on, the button shows that filter's logo, Claude's, OpenAI's for Codex or
  Gemini's, or the star or archive icon, and its tooltip says which filter it is), **New folder**, and **New chat** (Ctrl+N; a dot on it while the
  new chat holds an unsent draft).
- **The chats as cards.** Line 1: the project's two-letter badge and name, and at the right the status (working bars, a green
  "Done", a "?" when it asks you something, "Limit", "Draft", a star, the archived mark) or the time. Line 2: the title and the
  engine's mark. Line 3 only when there is something to say: the worktree's branch, or helper agents working. Right-click a card for
  everything else (pin, star, rename, folders, delete); Ctrl or Shift and click pick several.
- **Compact list:** Settings (the gear at the bottom) > Compact list brings back one-line rows, with the same marks. It is remembered.
- **Folder names:** Settings (the gear) > Folder names, on by default. Off takes the folder line (badge and name) off every card: a card
  is then the title line (the title, the status or the time, then the engine's logo) and, only when there is one, the branch and
  helpers line. It works with Compact list too and is remembered. The header still shows the project of the open chat. On the phone:
  the three dots > Settings > Chat list > Show or Hide folder names.
- **Engine logos:** every engine mark is the official logo, drawn in one place (`src/ui/brand.css`): Claude in
  its orange, OpenAI (Codex, Dot) in the text colour (black in the light theme, white in the dark one), Gemini in its purple, a chat
  Claude and GPT share shows both. Source: Simple Icons, CC0-1.0 (the file's header names versions, colours and trademark owners).
- **Group headers** (Needs you, Pinned, your folders, Chats with Sort by newest, Show more) are 32 px rows with the count and a
  chevron at the right; dragging a chat onto them still works.
- **The bottom bar:** Settings (gear), Theme, **Browsers** (the globe, with how many are plugged in; opens the Browsers panel above
  the bar) and your **accounts** as small seat tokens with their usage rings (up to six, then +n). Click the tokens to open the
  Accounts panel above the bar: every account with its usage bars, when each was checked, reset chips, Check usage now, Add an
  account, and the right-click and double-click menus. Esc or a click outside closes a panel. On the phone the same bar sits under the
  list, and Accounts opens as a sheet, as before.

### The right-click menu, and several chats at once

Right-click a chat (or press the ... button in its header, or long-press it on the phone) for its menu. The app draws
its own menu, not Windows' plain one: each item has an icon, the ones with a key show it (Rename F2, Delete Del), the
three exports sit together under Export, and the one item that destroys the chat is red and last. Start typing while a
menu is open and it finds the item by name, submenus included ("markd" finds Export, Export as Markdown); the arrows,
Enter and Esc work throughout. The settings, folder, account and side chat menus, and the spelling, cut, copy and paste
menu of the message box, look and work the same way. On the phone the same menus open as a sheet from the bottom.

<img src="docs/menu.png" width="300" alt="The chat menu: icons, the keys, Export as one submenu, Delete in red">

Several chats at once: Ctrl+click picks a chat (or takes it out again), Shift+click picks every chat in between, and
Select in a chat's menu starts picking (the phone's way). While chats are picked a click picks too, every row shows
its box, and a bar under the list archives or deletes them together or opens their menu (also a right-click on a
picked chat): archive, move to a folder, pin, delete. Delete asks once, naming them, and keeps any chat that is working
right now; archive, move and pin come with one Undo for all of them. Esc lets go, and the Delete key deletes the
picked chats (it asks first).

<img src="docs/many.png" width="320" alt="Three chats picked: their menu, and the bar under the list">

### Any account answers any chat, Claude or GPT

Add as many Claude Code and Codex logins as you have. Each gets its own login folder, linked to your one
shared history, so a chat started on one account resumes on another.

**It switches accounts by itself near a limit, without stopping anything.** Before a message goes, a chat whose
account has 2% or less left of its 5-hour or weekly limit moves to the account of the same kind (Claude to
Claude, Codex to Codex) with the most room, and says so above the reply: "Moved here from ...: it has 2% left of
its weekly limit". While the chat's agents are still working between turns (and the account is not used up), a
message goes straight into that run instead (nothing waits, no agent is stopped) and the move comes with the first
message after it; a run that is only idling after its turn does not count. If a reply runs out of usage anyway
(any of Claude Code's or Codex's stops for it, including "You've hit your org's monthly spend limit"), the chat
moves the same way and goes on by itself: a reply that had done nothing yet is sent again, one that did some work
is told to carry on from where it stopped, so nothing is done twice. Agents still at
work on the old account are never stopped; that carry-on waits for them, which is seconds once that account is
out. A passing rate limit (an API 429) moves nothing, and an account you pick yourself always wins. New chats and
helpers start on the new account too. It never moves a chat to an account that uses your own API key (that is
billed per message) and stays put when no other account has room.

**Set it in the account picker.** Open the pill in the [message box](#the-message-box-one-bar-one-pill) (the account, model and effort): under the accounts, "Auto-switch"
shows the picked account's rule in one line and opens to it. Two sliders set how much may be left before its
chats move: of the 5-hour limit (0 to 50%) and of the week (0 to 25%), 2% each until you change them (0 waits until
the account is out). Below them, where its chats move: an account you pick, or the one with the most room (a pick
that is out of usage itself, or signed out, gives way to the one with the most room). Each account keeps its own
rule. The switch on that line turns auto-switch off or on for every chat (also in any Claude or Codex account's
right-click menu).

A running Claude Code or Codex process is signed in as one account, so a reply cannot change accounts in the
middle of a step: the switch happens between steps of the conversation, as above. Like any change to the app, it
starts working once the app restarts: "Update ready" waits until no chat is working before it restarts.

<img src="docs/auto-switch.png" width="690" alt="The account picker with Auto-switch open: when main@ has 10% of its 5-hour or 2% of its week left, its chats move to work@">

<img src="docs/auto-switch-note.png" width="710" alt="A chat that moved by itself: &quot;Moved here from ...: it has 2% left of its weekly limit, which resets in 17h 30m&quot;">

A chat you start in the app can even switch between Claude and GPT (Codex) from one message to the next:
each engine keeps its own session for the chat, and the one that answers is first told what the other
did. Claude can also put GPT to work as [helpers](#claude-orchestrates-gpt-helpers-work-side-by-side).

<img src="docs/pick-who-answers.png" width="710" alt="Starting a new chat: every account with its 5-hour and weekly usage left and when each resets">

<img src="docs/mixed-chat.png" width="880" alt="A chat Claude and GPT share: Claude fixes a test, GPT reviews the fix, Claude applies what GPT found, each reply under its own name and account">

### Your own API key, any model

No subscription needed: add an account with your own API key instead ("Add an account", then "Or use your own
API key, with any model"). It works like any other account: same chats, side chats, helpers, the phone.

- **OpenRouter:** one key for hundreds of models (Claude, GPT, Gemini, Grok, DeepSeek, Llama, Qwen and more),
  run through Claude Code or Codex, your choice.
- **Anthropic** (Claude Code) or **OpenAI** (Codex), with your key from their consoles.
- **Any other service** with an Anthropic-style API (Claude Code) or an OpenAI-style Responses API (Codex), by its
  address, including a model running on your own computer.

"List models" asks the service with your key, which also shows the key works. The key stays in that account's own
folder on the computer that runs the agent: it is handed to Claude Code or Codex in their environment, never put
on a command line, never sent to the window or a phone, and left out of exports. Usage is billed by your
provider, so these accounts show their model instead of plan limits. As with any API key you give Claude Code,
programs it runs for you (its shell, MCP servers) can read the key from their environment; Codex keeps variables
named like keys out of its shell.

### Claude orchestrates, GPT helpers work side by side

In a Claude chat, ask Claude to hand parts of a job to helpers: GPT (Codex), or Claude on another of
your accounts. Claude sends up to three self-contained tasks in one go and they run at the same time, in
the same folder. While they work, each helper has its own line under Claude's: its task, then the step
it is on, then done (the details card lists the helpers at work, with their engine and time). Every answer goes back to Claude, which checks the work and carries on.

Helpers never get more permission than the chat (read-only when asked), see none of the conversation,
and save no chats of their own: what they report back stays in Claude's chat.

<img src="docs/helpers.png" width="710" alt="Claude with three GPT helpers at work: one done, one running the avatar test, one editing the banner code">

### Projects: one lead chat, many workers

Give a big job to one chat and let it run the others. The **lead** splits what you ask into tasks and gives each task to a **worker**: not
a hidden helper but a chat of its own, with its own history, that you can open and write to.

<img src="docs/projects.png" width="820" alt="A lead chat with its Tasks panel: two tasks wait for the user, two are ready for review, two are working, two are queued">

- **Start one** with **Start a project** on the new-chat screen, from the command palette, or with **Lead a project with it...** in the
  right-click menu of any Claude chat. A project has a name, a goal and a folder. Then say what you want done, as to a colleague.
- **The Tasks panel** beside the lead chat sorts by what you have to do: **Waiting on you**, **Ready for review**, **Working**, **Queued**,
  **Done**. In the chat list the lead shows the same in one line, and moves to **Needs you** when a worker does. Workers do not fill the list.
- **One task:** its state, a short note in plain words, the question it has for you, its steps, what it made (pull requests with their
  checks, files), and a box to write to that worker. **Verify** makes a worker check its own work end to end: run it, try to break it, fix
  what it finds. When you merge its pull request on GitHub, the task finishes by itself. The app itself never merges anything.

<img src="docs/project-task.png" width="820" alt="One task: waiting on you, its note, the question with a Reply button, eight steps done, three outputs, and a box to write to the worker">

- **Two places, and a switch between them.** *This PC:* the worker has your files, browsers, skills and logins, works in a
  [worktree](#a-worktree-for-each-chat) of its own, and takes the Claude account with the most room left (or GPT, if you ask the lead for
  it); when that account runs out, it goes on with another one. *Claude's cloud:* it goes on when the PC is off, on a fresh copy of the project from GitHub. **Go on in Claude's cloud**
  commits and pushes the worker's branch after your yes and hands its work over; **Bring it to this PC** brings the whole conversation back.
  **Stop** ends a worker on this PC; a cloud one is no longer watched, and its own page can stop it. What you wrote to a worker is never
  lost: if it could not be sent, the task shows it, and **Send it** tries again.
  This uses Claude Code's own `--cloud` and `--teleport`, so it needs a Claude plan with cloud sessions, and your organization may have them
  switched off.
- **It watches the PC.** Two workers at once on this PC (one to three, in **Context**), and none is started with less than 1.5 GB of memory
  free; the others wait their turn and say why. Four at once in the cloud (up to eight).
- **It remembers.** A rule you state once ("always target main") goes into the project, and every later worker gets it. See, add or remove
  them in **Context**.
- **It cannot run away.** On this PC a worker never has more rights than the lead. In the cloud it runs commands without asking, on Claude's
  machine and a copy of the project, so a lead that is not on Full asks you once per project first. A lead in Ask mode starts nothing, and after
  twelve tasks without a word from you it stops and asks.

A project uses your plan faster than one chat does: each worker is a full chat, and the lead reads what they report. A cloud worker is looked
at every few minutes with a tiny run on the smallest model (about 3,000 tokens), because Claude Code has no free way to ask.

### A jam: several chats, one page

Four chats on one job, and nobody is the boss: each has its own model and its own strengths, they split the work, check each other and join the
result. They talk on **one shared page**, and you read along.

<img src="docs/jam.png" width="820" alt="A jam: the shared page with one coloured lane for each of four chats, and beside it three of the chats, live">

- **Start one** with **Start a jam** on the new-chat screen, from the command palette, or by picking several chats in the list and
  **Start a jam with 3 chats...** in their right-click menu. Say how many of Claude, GPT and Gemini you want, pick account, model, effort, speed and mode for each, and add
  chats you already have: they come with everything they know. Several chats of one maker are spread over your accounts, so that they do not eat one plan's limit.
- **The page** is the open chat. Write your job into the message box, with pictures and files, and all of them get it at once. Every chat has a lane
  at the left edge with its logo; a line shows whom a message calls, your own words cross all the lanes. **To everyone** beside the box picks one or
  some of them instead, and so does a message that begins with `@` and a name.
- **The chats beside it** are the real ones, live, with their steps and their questions. Show or hide each with a click on its logo above the page. The
  end of the page says who works at what right now.
- **They wake each other.** When a chat calls another one, the app starts it, or gives it the words in the middle of its work. Nobody has to look at the page
  for news. When all of them say they are done, the first one writes the **Result** for you: what was made, what was checked, what is open. If they get stuck, the jam says
  who waits for whom, and if they only chat with each other, it stops them.
- **Until it is done, or one answer each.** A switch in the jam: on, they go on by themselves for as long as it takes; off, each one answers what you write, once.
- **Your files are safe from the crowd.** In a git project each new chat gets [a copy of its own](#a-worktree-for-each-chat), and the plan says who joins the branches. The page is a plain Markdown file
  with its pictures beside it (**Show the page file** in the jam's menu); only the app writes it, so two chats never write over each other.
- **It watches the PC.** A chat starts only when there is memory for it; the others wait their turn and say why. Heavy runs (a whole test suite, a build, a
  browser) go one at a time for all of them.
- **Take one out or add one** at any time. The chats are ordinary chats: open one on its own and write to it there, and it still knows the jam. What you
  write there stays between you and that chat, also in the middle of its work. Deleting the jam keeps the chats.

<img src="docs/jam-new.png" width="560" alt="New jam: how many of Claude, GPT and Gemini, and account, model, effort, speed and mode for each of them">

A jam uses your plans faster than one chat does: every chat in it is a full one, on the account you gave it. **Stop all** ends every turn at once, and
**Go on** lets them carry on from there.

### Any chat to Claude's cloud, and back

<img src="docs/cloud-move.png" width="820" alt="The panel of the switch: this conversation and the project shop-api with its 3 changed files go along; browsers, logins and other folders stay; one button moves the chat">

Every Claude chat has a switch at the left of its message box: **This PC** or **Claude's cloud**. The PC is short of memory, or you want to close
it? Click, and the chat goes on in a cloud session of the same Claude account. Its programs on this PC end and their memory is free: a chat with its
tool servers takes about 700 MB. It works in the middle of a reply too: the reply stops here and carries on there.

- **Only you see it.** A chat on this PC is on this PC only. A chat in the cloud is on claude.ai for everyone who signs in with its login. So the first time you
  name the one login that nobody else uses; every chat goes with that one, whoever answers it here, and never with another. Until you name one, nothing goes,
  no worker of a project either. Back here the chat goes on with the login it had.
- **What goes along:** the conversation, with your `CLAUDE.md` and notes, and one project exactly as it is at that moment: the same branch, the
  changes you have not committed, new files. The app looks at the chat's own steps to see which project it really works on; pick another one, another
  folder, or none. Your folder is only read: nothing is committed, pushed or changed in it.
- **What stays on this PC:** your browsers and logins, your own skills, other folders, files git ignores, and files that seem to hold keys or a login
  (by their name, like `.env`, `token.txt` or `cookies.txt`; a new document also by what stands in it): the chat names them. When a step needs the PC,
  Claude says so.
- **A folder with the work of months** that git was never told about (more than 5,000 new files): the new files this chat worked on go along, with what lies
  beside them, and the panel and the chat say that the rest stays. Git projects inside the project stay too.
- **Meanwhile it is the same chat.** Write to it, also while it works; read its steps and answers in full; change the model or the effort; press Stop
  (it is asked to stop, and does so after the step it is on); get the same notices. It goes on when the app is closed or the PC is off, and the next
  start shows what happened. The same session is on claude.ai and in the Claude app on your phone; what you write there shows up here.
- **It says when something is wrong.** Before the move the panel names what the chat lately used that stays here (GitHub with your login, a second project, a
  local server). And when a session says nothing for long, or waits for an OK that only its page on claude.ai can give, the chat says so instead of
  "Thinking", and one click brings it back with the message it never read.
- **Back at any time.** The files it changed are written into the project's folder, byte for byte, without GitHub. A file that changed here too in the
  meantime is left alone, and Claude merges it with your next message. Who answers here next, Claude or GPT, is told what happened there. A copy of
  the changed files also comes to this PC by itself once the chat has rested for a few minutes, because a cloud machine that rests for long can be
  taken away together with files that are only there. That is one short turn of the chat, at most every 20 minutes; a large change waits for an hour
  of rest.
- **When memory runs low,** a line above the message box says how much is free and moves this chat, or all that work here, with one click.
- **New chats can start there,** one or every one. For several chats at once: select them in the list and right-click.

<img src="docs/cloud-chat.png" width="820" alt="A chat at work in Claude's cloud: the switch says Claude's cloud, its row in the list has a cloud, and its steps show as always">

It uses Claude Code's own `--cloud`, so it needs a Claude plan with cloud sessions (your organization may have them switched off), and it counts
against the same limits. Up to 90 MB of a project go along. A bigger one goes without its history, then without its largest pictures, videos and other
files of that kind until it fits; code and text always go, and the panel says how many files stay. Pictures and large files cannot be attached from
here, small text files can. A chat that leads a project stays on the PC, because its workers need it, and so do chats that only GPT or Gemini answer. To see
what a session wrote, the app looks every 12 to 90 seconds while it works: a run of two seconds on the smallest model, about 3,000 tokens and up to
170 MB of memory for those two seconds.

### The message box: one bar, one pill

The message box is 736 px wide, centred, with one bar under the text. At the left: **attach** (the paperclip; paste or
drop works too), [where the chat runs](#any-chat-to-claudes-cloud-and-back) (**This PC** or **Claude's cloud**) and, once you type, **Stash** and **Stashed (n)**. At the right, in this order: the **mode** as a
small chip, only when it is not the usual "Bypass (auto)" (a pencil and "Edit files", or a shield and "Ask only"; a
click opens the pill's popover); a red chip that names a limit with 10% or less left, such as "5-hour 7% left"; the
**who-answers pill**; the **mic** ([talk instead of typing](#talk-instead-of-typing), or double-click the
box); and **send** (a round button; the square **Stop** while a reply works; **Send now** beside it when a reply
runs and you typed something).

The **pill** shows the account's seat token (with its usage ring), the model and the effort word. One click (or
Enter, Space or the down arrow on it) opens ONE popover above the box, in sections: **Account** (every account with
its seat token, name and both limits by name, "5h 85%  week 22%"; "Auto-switch near a limit" under the list), **Model**,
**Effort**, **Speed** (only for a model whose maker offers a faster one; the faster one can cost extra, and the row says so), **Mode**, and two switches, **Browser in this chat** (or "Claude in Chrome" before any browser is plugged in)
and **Read replies aloud** (right-click its switch to read the last reply now). A pick closes it; so do Esc and a click outside. The arrow keys move through the rows, Enter picks. On the
phone the popover is a sheet from the bottom with 44 px rows; the browser and read-aloud switches are not on the
phone, as before. A Dot's box has no account, model or files; its pill says "Options" and holds only Read replies
aloud.

<img src="docs/picker.png" width="690" alt="The one button of the message box, open: every account with both of its limits by name, the models Claude Code offers, effort and mode">

**Both limits, right under the box.** The line under the message box says, for the account that answers, each
limit by name with a small bar, what is left and when it resets: "5-hour 85% left, resets in 2h 12m (4:26 AM)   Weekly 22%
left, resets Fri 11:50 PM   checked 3m ago". The one you are getting close to turns amber at 30% and red at 10%. On the phone it is one short
row; the tight limit also says when it resets.

<img src="docs/limits.png" width="690" alt="Under the message box: 5-hour 85% left, and Weekly 22% left in amber with the time it resets">

**Max by default.** A Claude chat where you picked no effort runs on **Max**. Claude Code never keeps Max as a
default itself ("Claude Code applies max to the current session only", code.claude.com/docs/en/model-config) and, from Opus 5.5
on, ignores an `effortLevel` in your own settings file, so this app holds the default. To change it, pick another effort, open the pill again and
press **Make High the default** beside "Effort": it goes for new chats and for every chat where you picked none. Codex keeps
the default of its config.toml until you set one the same way. An account on your own API key is left alone (each reply is
paid for), and so are helper agents, which keep the login's own setting.

**New models show up by themselves.** The model lists come from the providers, not from this app:
- **Claude:** Claude Code's own list for each login, asked at start, every hour, and when a run shows that Claude Code was
  updated (its `initialize` answer: under a second, no model is called, only the models and the version are kept, in
  `claude-models.json`). Every name carries its version ("Opus 5.6"), on every account, the default included. When Claude Code
  cannot reach its online list at that moment (a sign-in that just ran out, no network) it answers with a short one: the app then
  keeps the full list it has and asks again by itself a minute later. Older versions are behind one row. A model that needs a
  newer Claude Code is shown, greyed, with the version it needs.
- **Codex:** the list Codex keeps fresh for your plan. It leaves out models that need a newer Codex.
- **Gemini:** Antigravity's own list, read again when it is older than 6 hours (its service is started hidden for that, never
  its window).
A new model often needs a newer Claude Code or Codex. The app takes care of that too (next part).

### Talk instead of typing

Double-click the message box, or press the microphone, and talk. The words appear at the cursor about twice a second and are put right while you go
on. **Enter** sends, **Esc** or the tick keeps the words, the cross throws them away. It listens until you are done: a pause to think does not end the
sentence, and it only stops by itself after a minute and a half of silence.

<img src="docs/talk.png" width="760" alt="The message box while someone talks: the words so far, and under them a trace of the voice, white where it is written down and grey where it is still listened to, with the time, a cross, a tick and send">

While you talk, the bar under the text is your voice: grey as long as it is only heard, in ink as soon as it is written down.

- **On this PC.** The speech model runs on your graphics card, or on the processor where there is none. Nothing you say leaves the PC, it works without
  internet and costs nothing. It comes once, 356 MB, the first time you talk.
- **Your names, your spelling.** The people, projects and tools you write about in your chats are known to it (from the open chat and the search index, on this PC), so
  "superbase" becomes Supabase and "git hub" becomes GitHub. An ordinary word is never turned into a name.
- **It learns.** Put a wrong word right before you send, and it writes that word right from then on (an ordinary word after the second time). It says
  so, with **Undo**.
- **Say it again.** Double-click a wrong word inside the text and say it once more: what you say takes its place.
- **You can type meanwhile.** Before the words, behind them or into them: what you typed stays, and what you say next goes behind it. No "um", no "the the".
- **Light.** A quarter to a half of one processor thread while you talk, nothing while you are silent, and three minutes after the last word it is gone
  from memory.

Right-click the microphone to pick another one, to make it forget a word, to go back to Windows' voice typing, or to remove the engine. English only for
now. On the phone the keyboard's own microphone does this.

The engine is [transcribe.cpp](https://github.com/handy-computer/transcribe.cpp) (MIT), the model Cohere's
[Transcribe 2.0 nano](https://huggingface.co/handy-computer/cohere-transcribe-2.0-nano-gguf) (Apache 2.0), the ear for pauses
[Silero VAD](https://github.com/snakers4/silero-vad) (MIT). None of it is in this repository; each file is fetched from its own home and checked against
a checksum in [`src/dictation/kit.js`](src/dictation/kit.js).

### Claude Code and Codex stay up to date by themselves

The desktop app looks for new versions of Claude Code and Codex every 3 hours (npm's public registry; nothing about you is sent)
and puts them in by itself. One at a time, in the background, at low priority:

1. npm downloads the new version into a folder of its own beside the one you use. Nothing you use changes.
2. The new one is tested: it must start, say the right version, know every option this app uses, and (Claude Code) answer the
   question this app asks it. No login is touched and no model is called.
3. It takes the old one's place, and is asked once more. If anything is wrong, the old one goes back.
4. A chat at work keeps running on the old Claude Code until it ends; its next message starts the new one. Codex goes in between
   two Codex replies. The old copy is deleted once nothing uses it. Then every account's model list is asked again.

One quiet line under the models says what is happening: "Getting Claude Code 2.1.360...", then for a day "Claude Code was updated to
2.1.360 by itself (before: 2.1.354)", or why it did not go in. A version that is no good is tried three times, then left until the next
one. The updater waits while the PC has less than about 2 GB of memory or 3 GB of disk free. `cli-updates.log` in the data folder lists
what was done.

**Off switch:** Settings (the gear at the bottom of the sidebar) > **Update Claude Code and Codex by itself**, on by default. Off, the
line only says that a newer version is out. It works for copies installed with `npm install -g`, the ones your terminal uses too; a
native install updates itself. The phone server's copies are updated with the server.

**"/" anywhere.** Type `/` at the start of any word (at the start of the box, after a space or on a
new line) and the menu opens with what the engine that answers next can do there; keep typing to narrow it, Up and Down
move, Enter or Tab picks, Esc (or a space) closes it. A pick replaces only that word and keeps the rest of your text and the
caret. A `/` inside a path, a link or a date (`src/app.js`, `12/21`) never opens it.

<img src="docs/slash.png" width="690" alt="&quot;/&quot; in the middle of a message: the skills that match, and a note about commands that only work at the start">

- **Claude.** At the very start: your skills and Claude Code's commands. In the middle of a message: skills only, because
  Claude Code runs a built-in or custom slash command (such as `/compact`) only at the start of a message; the menu says so
  at its foot. Checked on Dec 21, 2026 with a throwaway skill: `claude -p "hello, please use /pong-test now"` ran the skill.
- **Codex.** Its skills (from `~/.codex/skills` and `~/.agents/skills`), written `$name` (checked with codex-cli 0.155.0:
  `codex exec` ran a skill named as `$pong-test` in the middle of a message), and its custom prompts
  (`~/.codex/prompts/*.md`), at the start: `/prompts:name arguments`. `codex exec` does not expand slash commands (a
  `/skills` message arrived as plain text), so this app does it before sending, with the rules of OpenAI's custom-prompts page
  (`$1` to `$9`, `$ARGUMENTS`, `$NAME` given as `NAME=value`, `$$`) and shows the full text it will send above the box. A
  prompt that needs a `NAME=` you did not give is not sent. OpenAI marks custom prompts as deprecated in favour of skills
  (learn.chatgpt.com/docs/custom-prompts, read Dec 21, 2026); they are listed because they still work in Codex. Codex's own
  built-in commands (`/model`, `/status`...) are menus of its terminal and are not listed.
- **Gemini (Antigravity).** Its skills (from `~/.gemini/config/skills` and the installed plugins). A pick writes the plain
  sentence "use the NAME skill" into the box, which the model acts on: it is not known that Antigravity's service
  (`agentapi`) expands `/name` the way its own window does, so nothing relies on that. Old-style workflow files are not
  listed (Antigravity marks them as replaced by skills).
The box's empty text says what works for the answering engine ("..., / for skills" or "..., / for skills and prompts"), and is
blank of it when that engine has nothing to list. The lists are read from the folders every 20 seconds (read-only), so a
prompt or skill you add shows up without a restart, on the phone too.

### Usage for every account

5-hour and weekly limits with live reset countdowns, for Claude Code, Codex and Gemini (Antigravity's
model groups), refreshed on their own. The account that answers has both limits right under the message box; every account
is in the Accounts panel (click the account tokens in the sidebar's bottom bar) and, by name, in the pill's popover. Two logins
reporting identical numbers get a warning: probably the same account signed in twice.

<img src="docs/usage.png" width="330" alt="The Accounts panel: every account with its limits by name, the resets it holds, a Codex login flagged as a likely duplicate, and Gemini's two model groups">

### Limit resets

Some plans hand out resets: one use clears a limit early (Claude's 5-hour and weekly limits, Codex's
limits). An account's row shows how many it holds, amber when one ends within a week and red
within two days, dimmed while none can be used (for a moment after a use the others cool down). Click it, or Resets... in the account's menu, to see each one: what it clears, how many are left
and the date it must be used by. Use asks once more right there; nothing is used without that second
click. Claude's are read with the account's own sign-in (kept in memory, never shown or saved), Codex's
through Codex itself. Gemini and accounts on your own API key have none.

<img src="docs/resets.png" width="470" alt="A Claude account's resets: a full reset that ends in two days, and two Fable resets, one of them cooling down">

### Runs you can follow

A reply in progress is one block: everything it did so far, in order, and a last line that always says
what it is doing (thinking with its own words, writing a step, running a command, a helper agent's
current step, writing the answer). Type while it works and your message goes into that reply: Claude or GPT
reads it after the step it is on (with a setting changed since the reply started, it waits in a queue, top
picture). **Send now** (Ctrl+Enter) makes Claude stop that step and read it at once. A GPT reply can also
rest and look again later: its last line says when, and writing to it wakes it.

When Claude starts helper agents, a box at the end of the run lists each one with its task, its current
step and how long it has run, and marks one that failed or went quiet; the chat's row in the list says how
many are working. A message you send while they work goes into the same run, so they keep working (if you
changed the chat's account, model, effort or the like since, it waits for them instead).

<img src="docs/agents.png" width="710" alt="Three of Claude's helper agents at work, each with its task, its current step and its time, and a fourth that failed">

### It can ask you things

Questions, permission prompts and plan approvals from Claude Code appear as cards in the chat; answer
with a click.

<img src="docs/questions.png" width="710" alt="Claude asking two questions as a card: pick options or type your own answer">

### Search the words inside every chat

The search box in the sidebar's top row still filters chats by title (the Filter button beside it narrows by engine, stars and archive). Type two letters or more and an **In messages**
part appears under the matching titles: the chat's title, who said it (you or the assistant), when, and a short
snippet with your words marked. Click a result, or press Enter, and that chat opens (Enter opens the first
chat shown: a title match, else the first message match). Put words in "quotes" to find them together, as
written; without quotes every word must be in the message, and the word you are still typing matches as a start.
Results are ranked by how well they fit, with a small lift for recent messages, at most four from one chat, and
at most 50 in all. A pasted key, token or password is hidden in the snippet.

<img src="docs/search.png" width="270" alt="Searching the words inside chats: titles first, then messages with the words marked">

What is searched: what you wrote and what Claude, Codex and Gemini answered, in Claude Code chats, Codex chats,
mixed chats (through their parts) and Gemini chats. Not searched: tool output, thinking, and ChatGPT Dots (not in
this version). A message is read up to 4,000 characters.

- **First build:** after start-up the app reads every chat once, in the background, gently (a separate
  low-priority process with a small memory cap; it never holds the window up). While it runs, "Indexing chats:
  1,234 of 5,678" shows under the box, and a search still works but says older chats may be missing.
- **After that:** each chat file is remembered by its size, modified time and the place read up to; after each
  list refresh only the new end of a changed file is read. A file that got shorter is read again from the start.
- **Needs Node.js 22.5 or newer on the PC** (the app runs the index with the system Node.js, because the Node.js
  inside Electron has no `node:sqlite`). Without it the box says "Search needs Node.js 22.5 or newer on this
  PC" and titles still filter. The phone server runs the same code and says the same if its Node.js is too old.
- **The index** is `search.db` in the data folder (next to `prefs.json`). It holds the text of your chats on this
  PC only, and can always be rebuilt: delete it and the app makes it again.
- **Claude can search too:** the chat tool `search_chats` (query, limit) returns chat keys, titles, dates and
  redacted snippets, so a chat can find "what we decided in March", then read that chat with `read_chat`.

### Chats can talk to each other

A Claude chat can list your chats, read one, send one a message (that chat's own account answers it
there, or the Dot itself in a Dot's chat) or start a new chat for a side task, and get the reply back. This mirrors what the Claude desktop
app gives its sessions.

<img src="docs/chats-talk.png" width="710" alt="A chat handing work to another chat, starting a new one, and getting the reply back">

### The header and the details card

The bar over a chat is bare (48 px, no fill, no line): the show-sidebar button (only while the sidebar is hidden), the
project's badge (two letters of the folder's name, one of eight muted colours, the same badge as in the chat list), the
project, "/", and the chat's title. At the right, small buttons: the context chip when it matters, **Changes** (with the
lines added and removed, "+12 -3", once known: otherwise the number of files), **Terminal**, **Side chat**, **Details**
(the right-panel icon) and the chat's menu (the three dots). On the phone the bar keeps the back arrow, the badge and
title, Details and the menu; Changes, Terminal and Side chat are rows of the details sheet.

**Details** opens a 280 px card at the top right. While it is open the conversation and the message box move aside, so it
covers nothing (in a narrow window it floats over them). It is remembered (open or shut, per window) and
Esc closes it; on the phone it is a sheet from the bottom that you close by tapping outside it. Everything that used to
crowd the header is a row of it:

- the chat's **folder** (it is also where a new chat picks its folder: click the path; clicking the project in the bar does the same),
- the **history file** (Show: opens it in the file manager; the desktop only),
- the **model** that wrote the last reply, as a quiet line,
- the **worktree** and its branch when the chat has its own (click it for the chat's menu: Show folder, Remove worktree),
- **Changes** (+n -n), **Terminal** and **Side chat**: each does exactly what its header button does,
- **Helpers**: each helper at work (Claude's background agents and run_agent's GPT or Gemini helpers) with its engine's
  logo, its task and how long it has been going.

![The bare header and the details card beside the conversation: folder, model, branch, changes, terminal, side chat, and three helpers at work](docs/details.png)

The "+12 -3" comes from the hub's change count, checked every 6 seconds for the open chat: the same lines the
Uncommitted view adds up (new files included, a binary file adds none). A new file is read again only when it changes.

The conversation is a 736 px column in the middle. Your messages are a bubble (16 px corners, up to 80% wide) with the
time and a Copy button under it on hover (always on the phone); the work folds, tool lines and the working line are
13 px grey; helpers, chats talking to each other, queued messages, questions, plans, files and pictures are drawn on
the same scale.

### Side chats

Open a side chat from any Claude or GPT chat (the Side chat button in the header, its row in the details card, or Side chat in the chat's menu): a
copy of that chat, up to its last finished reply, in a panel beside it (a screen of its own on the phone). Ask it
anything while the chat keeps working. When you open it you pick how long to keep it: 30 minutes, 2 hours, 1 day
or 1 week. Then it is deleted for good, unless you keep it as a normal chat from its menu. It may do what its main
chat may: a chat on Bypass gets a side chat on Bypass, which works without asking you. Its own picker changes that to Edit or Ask. Deleting a side chat removes the
conversation, not the changes it made to files. The chat it came from is never touched.

A side chat takes screenshots and files like the main box: paste a screenshot into its box, drop files on the
side panel, or use its own paperclip. They show as chips, go with your message (words optional), and stay with
that side chat until you send them. A file dropped on the side panel goes to the side chat, not to the chat beside it.

![A side chat beside its chat on the desktop, answering while the chat stays as it was](docs/side-chat.png)

<img src="docs/side-chat-files.png" width="380" alt="A side chat's box with a pasted screenshot and a PDF ready to send, and its own paperclip">

<img src="docs/phone-side-chat.png" width="260" alt="A side chat on the phone: a screen of its own over the chat, with Back to the chat">

### Fork a chat

Fork in a chat's menu (right-click it, or long-press on the phone) makes a copy of the chat up to its last finished
reply: a new chat in the list named "<name> (fork)", opened at once, that you carry on separately. It keeps the
chat's account, model and folder, and the original is never touched. A Claude chat is copied the way the Claude
app's own fork does (Claude Code then resumes the copy like any chat); Codex copies a GPT chat itself, and the copy
shows under its fork name in Codex too. A chat that mixes Claude and GPT forks both parts. Unlike a side chat, a
fork stays until you delete it.

### Undo, stash, awake and context

**Undo.** After you archive, unarchive, pin, unpin, star, unstar, move a chat to a folder (or back to its project),
rename it, or press "mark all read", a toast says what happened for 6 seconds, for example
*Archived "Fix the upload path". Undo.* Undo puts the chat back exactly as it was: its place among the pins, its
folder and its place in the folder, its title and its archive state. Where the change was written into the chat's
own app (the Claude app's records, Codex's own archive and rename, Antigravity), Undo writes the old value there
too, through the same path. One toast at a time: a new action replaces the old toast and its Undo. Delete
permanently keeps its question and has no Undo, and sending has none either.

<img src="docs/undo-toast.png" width="690" alt="The undo toast above the message box after archiving a chat">

**Stash.** Parks what is in the message box, words and attached files, for that chat, and empties the box: press
**Ctrl+Shift+S** or use the Stash button at the left of the bar (it shows when there is something to park). A small
**Stashed (n)** button lists what is parked for the chat; picking one puts it back above anything you have typed
since (its files come back too) and removes it from the list. It is kept in your settings, so it survives a
restart, up to 20 per chat. It works the same on the phone.

<img src="docs/stash-list.png" width="690" alt="The Stashed list above the message box">

**Keep the PC awake while chats work.** While any reply or helper agent is working, the desktop app asks Windows not
to suspend the PC (Electron's `prevent-app-suspension`), and lets go when everything is idle. The switch is in the
settings menu (the gear at the bottom of the sidebar), on by default. The phone server's computer is not yours to
manage, so it ignores this.

**Context nearly full.** From 80% a quiet chip in the chat header says how full the chat's context is ("Context
86% full"); from 90% it turns amber and, for Claude, has a **Compact** button that sends `/compact` as the next
message. The numbers are the CLI's own, never our guess: for Claude, the latest reply's input, cache-read and
cache-creation tokens against the model's window (200,000, or 1,000,000 for a model whose name ends "[1m]"); for
Codex, its own `token_count` events, which carry the window. An idle chat shows it as soon as you open it. Codex has
no compact command this app sends, so for Codex the chip warns without the
button; Compact waits while a reply is running.

<img src="docs/context-warn.png" width="880" alt="The amber context chip with Compact, in the header">

### A worktree for each chat

Two chats working in the same project folder can overwrite each other's files. Start a new chat in a folder that is a
git repository and an **Own worktree** switch appears above the message box (on the phone too). It is off at first and
remembered for each project. With it on, the app makes a fresh worktree and branch before your first message runs:
`git worktree add <project>/.claude/worktrees/<name> -b tm/<name>` from the project's current HEAD, the same place Claude
Code's own worktrees go. `<name>` is the first few words of your message and a short id. The chat then runs in that
folder, so Claude Code and Codex record the chat there. If git does not already ignore the folder, the app adds it to
`.git/info/exclude` (a private list, so nothing to commit). Chats you already have are never moved: Claude Code ties a
chat's history to its folder.

- **Setup script.** If the project has `.tasmeer/setup.ps1` or `.tasmeer/setup.cmd` (Windows) or `.tasmeer/setup.sh`
  (Linux), it runs in the new worktree first, and the chat says "Setting up the worktree...". The message waits for it.
  If it fails, the message is not sent, you get it back in the box, and the end of the script's output is shown. The
  worktree it made is taken away again. The script is code from the project, so the app asks before it runs the first
  time (showing how it starts) and again whenever it changes; Cancel sends nothing.
- **Ports.** Each worktree gets a block of 10 free ports. The first one is the environment variable `TM_PORT_BASE`, set
  for the setup script and for every run of that chat, so two chats can each run a dev server.
- **Remove worktree...** (in the chat's menu, worktree chats only) asks once. Then it saves what is not committed to a
  hidden ref (`refs/tasmeer/removed/<name>`; with no changes it records the HEAD), unlinks every junction and symlink
  inside the folder first (`git worktree remove` follows them and would delete what they point to), and removes the
  folder. The branch is kept, and so is the chat: it says its folder is gone and how to bring it back
  (`git worktree add <folder> <branch>`; your saved changes come back with `git stash apply <ref>`). **Show worktree
  folder** opens it in Explorer, and a small tag on the chat's row names its branch.
- **Errors, in plain words:** not a git repository, git missing, branch already exists, no commits yet, a folder git
  cannot remove. Uncommitted changes in the project itself are not copied into a new worktree (it starts from the last
  commit), and the chat says so.

### Review the changes, commit and open a pull request

For a chat whose folder is in a git repository, a **Changes** button (it shows "+12 -3", or the number of files, when there are some; its tooltip says "3 files changed") sits in
the chat's header, and the details card has a Changes row. It opens a panel beside the chat (a screen of its own on the phone). All git work runs through `git` with
plain argument lists, never a shell.

![The Changes panel beside a chat: a file's changes, and a comment being written on a line](docs/changes.png)

- **Three views.** *Uncommitted* is the working folder and the index against the last commit, new (untracked) files
  included. *This branch* is everything since the branch started: for a chat with its own worktree, its recorded start
  commit; for any other chat, the point where it left the project's main branch. *Last reply* is exact when the app saved a
  copy of the folder just before your last message (see Checkpoints and rewind): it shows what changed in the folder since
  that copy, and says so ("Exact: compared with the copy saved at 3:41 PM ..."). With no copy (the setting is off, or the
  folder is not a git repository) it falls back to the files the last reply edited, with their changes as they are now.
- **Files.** Each file folds open and shut, with + and - lines and line numbers. A very long file is cut, with **Show all**.
  Binary files and renamed files are named as such. With nothing changed, outside a repository, or with git missing, the
  panel says so in words.
- **Review comments.** Click a line to write a comment on it. The comments collect in one chip above the message box ("3
  review comments"; click it to see or remove them). On your next message they go in first, as a list (file and line, the
  line's text, your comment), then what you typed. They stay when you close the panel, and they are kept for each chat.
- **Commit... , Push, Open PR.** *Commit...* asks for a message (the **Write it for me** button has a quick one-off helper
  on the chat's own account write it from the diff) and commits all files or just the ticked ones. *Push* runs
  `git push -u origin <branch>`. *Open PR* uses your own GitHub CLI (`gh pr create`) and shows the link. The app never
  merges. Committing or pushing on `main` or `master` asks an extra question first. If `gh` is missing or not signed in,
  it says so and what to run (`gh auth login`).
- **Watch this PR.** For a chat with an open pull request, the **Watch this PR** switch makes the app read `gh pr checks`
  and the new review comments every 2 minutes. A new failed check or new comment sends the chat one message ("PR #12: the
  test job failed: ... Please fix it."), once per failure or comment (comments already there when you switched it on are
  not sent). It stops by itself after 3 wake-ups in a row that held only comments, or when the pull request is merged or
  closed. The header shows "Watching PR #12" with **Stop**. The watch is kept across restarts.

### A terminal for each chat

A **Terminal** button (a small window with a prompt) sits in the chat's header (and a Terminal row in the details card). It opens a panel beside the chat (a screen
of its own on the phone) where you run commands in the chat's folder: its worktree when it has one. The header button shows
a green dot while a command is running, even with the panel closed.

![A terminal beside a chat: the tests ran, with their colours](docs/terminal.png)

**What works, and what does not.** There is no real terminal behind it (no PTY): each command is run by your shell with its
output, errors and input on pipes. Ordinary commands, builds, tests, installs and dev servers work. **Programs that draw on
the whole screen or read single keys do not work: vim, nano, top, htop, less, man, tmux, an ssh or sudo password prompt,
anything that asks you to press arrow keys in a menu.** They see no terminal and either refuse to start or print garbage.
For those, use your own terminal window. The panel says this in one line at the top.

- **Your shell.** PowerShell on Windows (a menu in the panel switches new terminals to Command Prompt), bash on Linux. Each
  command is a fresh shell in the terminal's folder. A `cd` is remembered for the next command; variables you set
  (`$env:X = ...`, `export X=...`) are not. Colours work (the tools are told to use them), and a chat's `TM_PORT_BASE` is set
  when it has a worktree.
- **Running commands.** Type in the line at the bottom and press Enter. Up and Down walk the history of that chat (kept
  while the app runs, 200 commands). The output streams in with colours and bold; a progress bar that rewrites its line
  with `\r` ends as one line; errors and normal output come in the order they were written, as far as pipes allow. The last
  5,000 lines are kept, with a note when older lines were dropped. **Ctrl+C** (or the **Stop** button, which the phone
  needs) ends the running command and everything it started. While a command runs, the line sends your text to it, for a
  "y/n?" question; Ctrl+D ends its input. **Ctrl+L** clears the output.
- **Several terminals.** Up to 4 per chat, as tabs. A tab says "running" while its command runs. A long-running process, such
  as a dev server, keeps running while you use the chat and when you hide the panel. Closing a tab with a command running
  asks first ("Stop it and close" or "Keep it running"). Terminals live only while the app runs: they are gone after a
  restart, and a deleted chat takes its terminals with it.
- **Copy and Send to chat.** **Select lines** lets you tap or click lines (Shift+click for a range; *Last command*, *All*).
  **Copy** puts them on the clipboard as plain text. **Send to chat** puts them in your message box as a fenced code block
  ("Output of `npm test`:" and the lines), after what you already typed, so Claude can see the error.
- **Safety.** A terminal runs with your rights: anything you could type in your own terminal. It is for your own hands only:
  it is started only by the panel's own buttons, never by a chat's tool, a schedule, a recipe or the palette (the palette
  only opens the panel). Commands and output are kept in memory in the panel and nowhere else: no log, no settings file.
  On the phone's server it is **off by default**: run `tasmeer-multi-server terminal on` on the server to allow it (and
  `terminal off` to stop it; the app reads the setting on every call). Until then the phone's panel says how to turn it on.

### Staying in step with the CLIs

You chat here and also resume the same chats in the terminal (`claude --resume`, `codex resume`). What each tool shows must be the same.
Measured on this PC with throwaway chats (Claude Code 2.1.331, Codex 0.155.0):

- **Claude.** A history file is a tree (every line has `uuid` and `parentUuid`). Going back in the terminal (Esc Esc, /rewind) writes the next message
  as a child of an older line, so the file keeps the old branch AND the new one, and `claude --resume` follows only the newest. The window used
  to show both. `src/branch.js` now reads the chain (an index of uuid -> parent per file, built once, extended as the file grows) and the readers in
  `src/history.js` drop the abandoned branch; a window that is open reloads the chat when it was rewound elsewhere. Compaction boundaries
  (`logicalParentUuid`), tool steps and side-chain lines behave as before. Files over 600 MB are shown as before (not filtered).
- **Rewind here = the same chat, in the terminal too.** `src/rewind.js` runs `claude -p --resume <id> --resume-session-at <message> /context tm-rewind`
  (`engine.rewindClaude`): /context is a local command, so no model is called and nothing is billed, and Claude Code writes its lines as children of
  that message, in the same file. Nothing is deleted (the later messages stay in the file as an abandoned branch, like after Esc Esc); a line of our own
  appended to the file does NOT move where Claude Code continues, which is why the command is used. Refused while the chat works or has helpers running.
- **Codex.** `thread/resume` then `thread/revert { threadId, beforeTurnId }` on `codex app-server` (`src/codexrewind.js`). It leaves the old rollout file alone and
  starts a second one for the thread whose first line says `history_base: { end_ordinal_exclusive, ... }`; `src/codexsegs.js` composes the chat from them
  (the old file up to that ordinal, then the new one), which is what `codex exec resume` knows. `thread/rollback` is not used (deprecated, and refused for these chats).
- **Codex and ChatGPT, the list.** The words and times come from the chat files, and the rest from Codex itself: `thread/list` on `codex app-server` is the very
  list ChatGPT shows, read from Codex's index alone (0.2 s, a quarter second of CPU, no chat is opened; measured on 0.180.0). `src/codexlist.js` asks at
  the start, when you come back to the window, and at most once a minute after that, each time only if Codex's own files changed. From it come names, the
  chats you archived there, and **packed chats**: Codex turns a chat nobody used for a while into `.jsonl.zst`. Opening one here unpacks it into a copy in
  the app's data folder (`src/packed.js`; the last three are kept, Codex's file is not touched). That needs Node.js 22.15 or newer; without it the
  chat is listed and says so. Without Codex the list is what the files say. A message to a packed chat works too: Codex unpacks
  the chat itself. The other way round there is a gap: a GPT chat you *start* here is marked as started by a program (`exec`), and `thread/list` leaves those out.
- **Gemini / Antigravity.** Chats are Antigravity's own SQLite files; the app re-reads them when they change. There is no rewind here: Files only.
- **Deleting a chat** removes the history file, its side folder, the Claude app's record and now Claude Code's `session-env` / `file-history` folders; a Codex chat
  is deleted by Codex itself (all its files); a chat Claude and GPT share does that for each part. **Archive** is app-only for a chat Claude and GPT share
  (the menu says so); for a Claude chat known to the Claude app, a Codex chat and an Antigravity chat it is the tool's own archive. **Rename** is written to
  each tool's own record.

### Checkpoints and rewind

For a chat whose folder is in a git repository, the app saves a copy of the folder just before each message goes out (from
you, a schedule or another chat). The copy holds tracked changes **and** new files, as a hidden git commit under
`refs/tasmeer/checkpoints/<chat>/<n>` (it does not touch your branches, your index or your files), plus a record in
`checkpoints.json` in the app's data folder: the message's first words, the time, and where in the chat it started. It is
saved beside the send, never in front of it: if saving fails for any reason the message goes anyway and one quiet line goes
to `errors.log`.

- **Rewind to here.** On each of your messages that has a copy, a small **Rewind to here** button (always shown on the phone;
  on the desktop it shows when you point at the message). Five choices: **Files** puts the folder back as it was just
  before that message (the folder as it is now is saved first, so the rewind can be undone); **Chat** takes THIS chat back to just
  before that message, the way the terminal's rewind does: the later messages are gone here and in `claude --resume` / `codex resume`
  (see Staying in step with the CLIs); **Both** does both; **Fork from here** is what Chat did before: a new chat without the later
  messages, the original stays as it is; **Fork and files** does that and puts the files back. Chat works in Claude and Codex chats,
  and in chats Claude and GPT share when GPT did not answer from that message on (a GPT conversation cannot be cut in the middle;
  Fork from here has the same limit). The dialog always says what commands did outside the folder (databases, installs, pushes) is not
  undone, and git history (commits, branches) is not changed.

  <img src="docs/rewind.png" width="490" alt="Rewind to here: Files, Chat, Both, Fork from here, or Fork and files, each saying what it does">

- **When it says no.** Files is refused, in words, while this chat is working, while another chat is working in the same
  folder (a chat in its own worktree has its own folder and is not in the way), and when the folder is not a git
  repository. Chat is refused for the first message (nothing is before it). A refusal changes nothing.
- **Undo and redo.** After a files rewind a strip under the header says "Rewound to 3:41 PM." with **Redo**, which puts
  back the state from before the rewind. Redo only works while the folder is still as the rewind left it (it will not
  overwrite newer work). Your next message makes the rewind final; the saved copy from before it is kept for 14 days.
- **How often** (Settings menu, "Checkpoints"; the phone's settings sheet has the same four choices): *Before each
  message* (the default), *Also before risky commands* (a shell step that deletes, resets, rebases, cleans or force-pushes
  saves a copy first, at most one every 20 seconds, and only when the folder changed), *Only when I press "Checkpoint
  now"* (in the chat's menu), or *Off*.
- **Kept small.** Each chat keeps its newest 50 copies and anything newer than 14 days (never more than 200 per chat); a
  timer (hourly, and 30 seconds after start) deletes the older refs from git and from the list. A chat that is gone from
  the list keeps only what is under 14 days. **Delete checkpoints (N)...** in the chat's menu deletes them all for that
  chat, after asking. A copy git has already cleaned up cannot be rewound to, and the dialog says so.
- **What is not copied.** Files git ignores (`node_modules`, build folders) are neither saved nor touched. File changes
  are matched by content, so a rewind makes the folder the same as the copy, not just similar (it checks the result and
  notes in the usage log if a file could not be put back exactly).

### Needs you

A section at the top of the chat list, with counts, shows the chats waiting for you: a question, a permission or a plan
card open, and chats stopped by a usage limit. Each row says which. A chat leaves the section when you answer it, or
(for a limit) when you write to it again, and it is listed there and nowhere else meanwhile. The phone has it too.

### Schedules, unattended runs and continue at reset

Open **Schedules** from the settings menu (the gear at the bottom of the sidebar; on the phone, Settings, then
Schedules), or from a chat's menu with **Schedule a message...** (it opens with that chat chosen). The phone has the same
screen.

- **A schedule** has a name, a time, a target, the message, an on/off switch, and shows its last and next run. The next
  run is shown in your own local time. Choose when in plain words: once at a date and time, every day at a time, on
  weekdays at a time, every N hours, or after the next limit reset of the chat's account (a minute after it). An
  advanced cron line (five parts, like `0 9 * * 1-5`) is there if you want it. The target is an existing chat, or a new
  chat each time in a folder you pick, on the account you pick. Daily and weekday times follow the clock of the PC that
  runs the app, and a daylight-saving change keeps them at the same clock time (a time that does not exist that day runs
  just after the jump; one that happens twice runs once). Edit, pause, resume or delete a schedule on its row. They are
  kept in `schedules.json` in the app's data folder.
- **It sends like a message you typed.** A timer in the app checks every 20 seconds and sends what is due through the
  normal send path; a busy chat queues it ("Scheduled: <name>. Goes when this chat is free."). The chat shows the
  message marked **Scheduled: <name>**, and the run's finish notifies as usual.
- **While the PC was off or asleep:** when the app starts (or wakes), a run that was due within the last 12 hours goes
  once, even if several were missed; an older one is skipped, and the row says so. The same run is never sent twice (it is
  written down before it is sent). Pausing and resuming never makes up what was missed.
- **Claude can schedule for you.** The chat tool `schedule_message` (create, list, delete) is answered by the app. A run
  that a schedule started cannot create schedules (it says why, in plain words), so a schedule can never multiply itself;
  the same goes for a run another chat or "Continue at reset" started. A chat in "Ask only" may not schedule.
- **Unattended runs** are runs nobody started at the screen: a schedule's, another chat's (`send_message`, `start_chat`),
  and a continue at reset. Settings: **Unattended runs...** in the same menu (and the Schedules screen).
  - A permission or question nobody answers for **N minutes (default 10)** is answered No, and the chat gets a note (it
    is shown again whenever you open the chat). A plan card is never answered for you. A run you started yourself is never
    answered for you.
  - A **never-allow list** is handed to Claude Code as `--disallowedTools` for these runs. Claude Code checks deny rules
    before everything else, so it holds on Full access (Bypass) too. Defaults: `git push` to main or master, force pushes,
    `rm -rf` on a drive root or the home folder, formatting or wiping a disk, and piping a download into a shell (`curl ... | sh`).
    View, remove, add (for example `Bash(git reset --hard *)`) or go back to the defaults in Settings.
  - **What is and is not enforced, plainly.** Claude: the rules match the *text* of the command (Claude Code's own
    `Bash(git push *)` pattern syntax), so they stop the usual spellings, not every way to write one: `git -C . push` and a
    script that pushes are covered only where a rule names them. The defaults include the common variants; it is a safety net,
    not a wall. This relies on Claude Code's documented behavior (deny rules come first, also in Bypass mode); it was checked
    against the 2.1.331 command line and docs, not with a live paid run. Codex: `codex exec` has no deny list, but
    it has a sandbox choice: an unattended run on **Full access** is started in the `workspace-write` sandbox instead of
    with approvals and sandbox switched off (it cannot write outside its folder or reach the network); Edit and Ask runs
    already use their sandboxes. Gemini (Antigravity) runs are not changed by any of this.
- **Continue at reset.** A chat that a usage limit stopped, where no other account of its kind had room, can carry on by
  itself: **Continue at reset** on its row in "Needs you" and in a bar above the message box (it is opt-in for each chat;
  Unattended runs has a default for chats stopped from now on, off at first). The row then says **Continues at 3:40 PM**
  with a Cancel. A minute after the account's reset the app sends `continue`, or the message that was stopped if none of
  it ran. It never sends if you wrote to the chat yourself since (here or in another app), and it gives up after three
  tries in a row that hit the limit again. The reset time is the one the app already keeps for the account (under
  Accounts); if it is not known yet the row says so.
### Memory and learning

Four things that make the chats remember, and let you take a chat with you:

- **Notes for every chat.** Open the settings menu (on the phone: Settings, Memory) and choose **Notes...**. Write a few
  lines that every Claude and GPT chat should know: your name, how you like answers, rules that always hold. The most is
  2,000 characters; the counter turns red past that and Save stays off. The notes live in `notes.md` in the app's data
  folder, and every run gets them from then on, in every folder. Claude gets them as one extra file
  (`--append-system-prompt-file`: the run note, then your notes), never as text on the command line. GPT (Codex) gets them
  as `developer_instructions` through `-c`; the text is written so that only letters, digits, spaces and `. , ; : / _ - ?`
  are plain and everything else is a `\u` escape, so nothing in it can break the command line. (Notes so long that the
  escaped text would pass the command line limit go in front of the message instead.) Claude can **propose** a note with
  the chat tool `remember`. A card shows "Claude wants to remember: ..." with **Keep** and **Discard**; nothing is added
  without Keep, and if the notes are full or the note is already there it says so. A run that nobody watches (a schedule,
  another chat, a continue at a limit reset) can read the notes but its `remember` is refused.
- **Learn from this chat.** In a chat's menu choose **Learn from this chat...**. A cheap helper run on the chat's own account
  reads the chat (what `read_chat` gives, with secrets hidden) and suggests ONE reusable skill: a name, a description and the
  instructions. Each suggestion costs one helper run, and the dialog says so. You can edit all three, save it, or discard it.
  A saved skill goes to `~/.claude/skills/<name>/SKILL.md`, which Claude Code reads in new chats. If a skill of that name
  exists, the dialog shows what changes line by line, and saving keeps the old one as `SKILL.md.bak`. **Undo** (in the
  dialog after saving) removes a new skill, or puts the old one back; it refuses if you changed the file since. Optional and
  **off by default**: switch on "offer to make a skill after a chat with 15 or more steps goes quiet" in the same dialog; a
  small card then asks "Make a skill from this chat?" once per chat, and nothing is written without you.
- **Export and import a chat.** In a chat's menu: **Export chat bundle...** saves one JSON file with the chat's own history
  file, its engine (Claude or Codex), its folder and its title. **Export as Markdown (secrets hidden)...** sits next to
  the plain Markdown export and hides keys, tokens and passwords the way search does. **Import chat bundle...** (settings
  menu; on the phone Settings, Memory) writes the history under a NEW chat id, where its engine looks for it
  (`~/.claude/projects/<the folder's encoded name>/<id>.jsonl` for Claude, `~/.codex/sessions/YYYY/MM/DD/` for Codex), and
  opens it. It never overwrites a file, and a file that is not a bundle is refused in plain words. If the folder the chat
  ran in is not on this PC, it says so: pick another folder before you send a message.
- **Recipes.** **Save as recipe...** (a chat's menu, or the link on the new-chat screen) keeps a name, a folder, an
  account, a model, an effort, a mode, a first message and, if you like, a schedule that starts a new chat from the recipe
  by itself (made through the Schedules code, so it also shows under Schedules; a scheduled new chat uses the folder,
  account and first message, not the model, effort or mode). The new-chat screen shows your recipes as buttons, and
  **Recipes...** in the settings menu lists them with **New chat from it**, Edit and Delete. A recipe with a first message
  starts at once; one without only sets up the new-chat screen. Deleting a recipe leaves its schedule, and says so.

Not built: a skill proposal never edits other skills' files, a bundle holds one chat (not a Gemini, mixed or Dot chat), and
`notes.md` is not synced between PCs.

### Reach you away from the desk

Four things, so you do not have to sit and watch:

- **Telegram messages.** In the settings menu, "Messages when you are away..." (on the phone too). Make a bot with
  BotFather, paste its token, and the app checks it. The app shows a code: send `/start <code>` to your bot. The app
  reads the bot's messages only until that exact message arrives, and links only that one chat. You can unlink and link
  again. After that the bot messages you when a chat finished while you were away, needs your answer (a question, a
  permission or a plan), or hit a usage limit. Each message names the chat. A burst of events becomes one message
  ("3 chats need you"), and at most six messages go out a minute. The desktop and the server both send. The token is
  kept in `telegram.json` in the data folder (owner only), never shown again, never sent to the window or the phone,
  and left out of exports. Scheduled runs call the same hook (`notify`, in `src/reach.js`).
- **Messages to a closed phone app.** Allow notifications on the phone (Messages when you are away, "Turn on") and the
  server pushes the same events to it, even with the app closed. A tap opens that chat. It is built on Node's own
  crypto (VAPID, RFC 8292, and the aes128gcm coding of RFC 8291), no extra package. A phone that is unpaired, or that
  the push service says is gone, is dropped.
- **Catch-up after a dropped link.** The server numbers what it sends each phone. A phone that reconnects says the last
  number it saw and gets only what it missed, from the last 500 events or 10 minutes. Past that, it gets the full
  refresh as before.
- **Pairing check.** When you pair a phone, both the phone and the server's terminal show the same six digits, made from
  a random value from each side. Confirm that they match (`tasmeer-multi-server pair` asks, `devices confirm <id>`
  does it later). If they do not, answer no: that phone is removed. A phone left unconfirmed is dropped after 5
  minutes.

**Local servers: the audit (Dec 18, 2026, after Vibe Kanban's Dec 5 fixes).** Each local server was checked for the
address it binds, a key on every request, Origin and Host, path traversal, reflected content and errors that leak.
- Fine already: the phone server binds 127.0.0.1 (Tailscale serves it) and every call needs a paired device's proof;
  its socket refuses a wrong Origin; its RPC list is an allowlist; static files are served only from a list made at
  start (no path from the URL reaches the disk), with a Host check and a strict security policy; the browsers'
  extension server binds 127.0.0.1 on ports 47835-47839 and only takes the extension's own origin with its pairing key;
  the phone server proxies nothing.
- Fixed, each with a test (`test/security-audit.test.cjs`): the chat-tool bridge now refuses a web page (any Origin) or
  a foreign Host, and its key file is owner-only; the browsers' profile keys are saved owner-only; a pairing body that
  was JSON but not an object gave a server error, now a plain refusal; the new Telegram and push files are on the
  export's never-copy list.

### Keyboard first, and fast with long chats

**The command palette.** Press **Ctrl+Shift+P** (on the phone: the menu, then "Search and actions...") and type. One box finds
chats by title (Enter opens it), your folders (opens the folder and brings it into view) and actions: new chat, search chats,
Settings, Schedules, Unattended runs, Messages when you are away, switch theme, mark all chats as read, check usage now,
show or hide the chat list, and, for the chat that is open, rename, pin, star, archive, fork, side chat (for how long to
keep it), schedule a message, export, stash and Open Changes. Letters only have to appear in order ("rvw" finds "Review the
PR"), every word you type must match, and the matched letters are underlined. With nothing typed, what you use most and
most recently comes first. Use only breaks near ties: a clearly better match is never pushed down by habit. Each row shows its
shortcut. Arrows move, Enter runs, Esc closes (and puts the cursor back where it was). **Ctrl+K stays the chat search.**
The actions are not copies: the ones in the chat menu and the settings menu call the same functions the menus click
(`act` in `src/hub/index.js`, which both use), and the others press the same button you would. `test/hub-palette.test.cjs`
replaces each of those functions with a spy, clicks the menu item, runs the palette action and checks they called the same
thing with the same arguments.

<img src="docs/palette.png" width="620" alt="The command palette: chats, folders and actions that match, each with its shortcut">

**Keys.** **F6** moves the focus: chat list, chat, message box, then the Changes or side chat panel when one is open, then
round again (a quick ring shows where it went). **Ctrl+/** lists every shortcut, with the name each has in `keybindings.json`.
Built in: Ctrl+Shift+P palette, Ctrl+K search chats, Ctrl+/ shortcuts, Ctrl+N new chat, Ctrl+B chat list, F6 focus,
Ctrl+, Settings, Ctrl+Shift+L theme, Ctrl+Shift+S stash, Ctrl+Shift+G Changes, F2 rename.

**Change them: `keybindings.json`** in the app's data folder (Settings > Ctrl+/ > "Open keybindings.json" makes an empty one and opens it):

```json
{
  "palette": "Ctrl+Shift+O",
  "theme": null,
  "pin": "Alt+P"
}
```

The name is the action's (see Ctrl+/); the value is a key like `Ctrl+Shift+O`, `Alt+ArrowUp` or `F6` (`Mod` means Ctrl), or
`null` to give the action no shortcut. Any action in the list can be given one, the ones with none built in too. The file is
read again when you come back to the window. Anything wrong is **skipped, with a plain note in the Ctrl+/ list**, and the
rest still works: a name that is not an action; a key it cannot read; Ctrl+C, Ctrl+V and the other keys kept for typing and
copying; a plain letter with no Ctrl or Alt (it would stop you typing); two actions on one key (the one you wrote keeps it);
a file that is not JSON (the built-in keys are used).

**Long chats stay fast.** Measured in the demo, a chat of 5,000 items (1,000 turns), in headless Chromium on this PC
(`test/long-chat.test.cjs`, run with `TM_E2E=1`, prints them; `?demo=big-open` is the chat, add `&nocv=1` to turn the
speed-up off):

| 5,000 items, 2,000 turn blocks, 48,000 page nodes | without the speed-up | with it |
| --- | --- | --- |
| Open the chat (click to drawn) | 964 ms | 554 ms |
| The window or the chat list changes width (all turns laid out again) | 234 ms | 29 ms |
| Scroll like a wheel (100 steps of 90 px): average and slowest 1 in 20 frame | 9.5 ms and 20 ms | 11.5 ms and 26 ms |
| Jump a fortieth of the chat each frame (dragging the scroll bar), per jump | 18 ms | 38 ms |

(Medians of 3 runs each, taken in turns, so a busy PC hurts both the same.) So the trade: opening is 43 % faster and a
re-flow about 8 times faster, and the price is that a far jump costs more, because the turns you land on are drawn then.
Slow scrolling stays under a frame on average either way. Those are this PC's numbers in headless Chromium; the test only
asks that they stay within generous limits.

The speed-up is CSS only: finished assistant turns, all but the last six, get `content-visibility: auto` with a remembered
height (`contain-intrinsic-block-size: auto 220px`), so the browser does not lay out or paint the ones far off the screen. They
stay in the page, so copying still works (the test selects a skipped turn and copies it) and a phone browser's own "find in page" is meant to open them (Chromium documents that). That last part could not be checked by a machine here: a script's `window.find` does not reach a skipped turn in headless Chromium (it finds a drawn one), so try find in page by hand on the phone. In the desktop app Ctrl+F is the chat search, not the browser's. Chats under 40 turns are drawn as
before. No virtual list was needed at 5,000 items; if a chat ever grows past what this handles, that is the next step.
Your place holds still: while "Load earlier messages" loads, the turn you were reading stays where it was (it is found
again after the rebuild and put back at the same distance from the top, for a few frames while estimated heights turn real);
while a reply streams in above or below, nothing moves; and when the window or the chat list changes width, the same turn
stays in view (or the bottom, if you were there).

### Dot (ChatGPT)

A Dot is OpenAI's own agent in ChatGPT: it writes to you by itself (a check-in, a reminder) and answers when you
write. Each Dot of a Codex account signed in with ChatGPT shows in the list as a chat, with OpenAI's logo, named as in
ChatGPT. Open it to read its messages; new ones show while it is open. A message you send goes at once, and the chat
shows "Waiting for <name>" until the Dot has answered and gone quiet (it may answer in several messages, later, or
not at all; its answer always shows when it comes). A message it sends by itself marks its chat and tells you, once;
one you already read in ChatGPT does not, and one you read here is read in ChatGPT too. Its chat has nothing to pick
(the Dot answers as itself) and takes no files (it cannot open files on your PC). Other chats can read it and write
to it like any chat. Its messages live in ChatGPT, so there is no history file and no delete here.

![A Dot's chat: its check-ins and answers, a message just sent, and "Waiting for TAS"](docs/dot.png)

### Your own browsers, in any chat

The Browsers panel (the globe in the sidebar's bottom bar) lists every Chrome, Edge and Brave profile on your PC. Plug one in once (Connect, then
Developer mode and Load unpacked in that browser: browsers never let an app install an extension by itself)
and any Claude or GPT chat can use it: list its tabs, open a page, read it, take a screenshot, click, type,
press keys, scroll, close a tab. Tabs a chat opens go in a "Tasmeer Multi" tab group. Each browser has a switch
for whether chats may use it, each chat has its own on/off ("Browser in this chat", a switch in the pill's popover of the message box), the browser shows its debugging bar
while a chat acts, and the extension's button has Disconnect. You can watch it work: a pointer tagged Claude or
GPT glides to each spot before it clicks or types, and a chat waits for pages and scrolls the pane it points at.

Browser tools 1.2: a chat can do a whole form in two calls (one read, then a batch of steps ending in a read),
find things by their words, hover, right-click, double-click, drag, pick from dropdowns, upload files, go back and
forward, answer dialogs, see inside web components and frames, read the page's console and network, and run
JavaScript (asked every time). It skips the boxes it recognises as password, one-time code or card boxes (a
heuristic: a box named otpcode or cardcvv with no autocomplete hint can be missed), asks before it uses a new
site, shows a Stop pill on the page, and works in the background: its tabs do not take your screen, and covered or
background windows work. A minimized window can fail: its screenshot can hit the 8 s limit (seen in about 2 of 6
real runs). After updating, click Reload on the extension (the Browsers panel says when).

![A chat using your own Chrome: it lists your browsers, opens the supplier's portal, finds the order and reads its status](docs/browsers.png)

A new site, the first time a chat wants it (allowed sites show under the browser in the panel, where × removes one):

<img src="docs/browser-ask.png" width="710" alt="A chat asking before it uses a new site in your Chrome: Don't allow, Allow for this chat, or Always allow">

Plugging a profile in, once:

<img src="docs/browser-setup.png" width="450" alt="Plugging Chrome in: three steps, the extension's folder already copied, and the app waiting for the extension to connect">

The extension talks only to the app on your PC (127.0.0.1). Each profile gets its own key, which never leaves
the PC's files: the extension and the app each prove they hold it before anything happens, so neither a web
page nor another program can drive your browser through them. It never types into or reads a password field.

### The rest

Files a run shows you as cards, model and effort pickers per chat (in the message box's pill), slash commands and skills,
attachments by paste or drop, read-aloud, and dark and light themes.

![The light theme](docs/light.png)

## Use it from your phone

Run the same engine on an always-on Linux computer of your own (a small VPS, a mini PC, or Oracle's free tier),
and your phone opens it as an app on its home screen. Your Claude Code and Codex accounts, chats and repos keep
working with your PC off. You can start chats, watch them work, answer their questions, use Send now and Stop,
follow a [project](#projects-one-lead-chat-many-workers), and rename, archive or delete. It is private: Tailscale links the phone and the server, nothing is open to the
internet, and each phone is paired with a one-time code.

<img src="docs/phone-list.png" width="260" alt="The phone app: the chat list"> <img src="docs/phone-chat.png" width="260" alt="The phone app: a chat with its message box"> <img src="docs/project-phone.png" width="260" alt="The phone app: one task of a project, with the question it has for you">

A Dot shows there too when a Codex account on the server is signed in with ChatGPT (not tried on a server yet).

- [Run your own server](docs/server.md): install, Tailscale, pairing, accounts, folders, updates, backups.
- A terminal for each chat works on the phone too, but only when you turn it on at the server (`tasmeer-multi-server terminal on`): see "A terminal for each chat".
- [A free server on Oracle Cloud](docs/oracle-free-tier.md).

## Requirements

- Windows 10 or 11
- [Node.js](https://nodejs.org/) 20 or newer
- At least one of: [Claude Code](https://docs.anthropic.com/en/docs/claude-code) (`claude`) or the
  [Codex CLI](https://github.com/openai/codex) (`codex`), installed and signed in.
  Gemini chats need Google's Antigravity installed and signed in once. It does not have to be open: when
  it is not running, the app starts Antigravity's local service on its own, hidden (no Antigravity window),
  and stops it after 10 minutes with nothing at work. Gemini usage shows while that service or Antigravity runs.
  The Gemini model picker is Antigravity's own list, with its names; a Gemini chat keeps the model it started with.
- Dot chats need a Codex account signed in with ChatGPT (not an API key), on a ChatGPT plan that has Dot.

## Install and run

```powershell
git clone https://github.com/TasmeerJamali/tasmeer-multi.git
cd tasmeer-multi
npm install
npm start
```

`npm run dist` builds a portable, unsigned `.exe` into `dist\` (Windows SmartScreen will warn about it). It fetches electron-builder
the first time (about 440 MB, some minutes), so a normal install does not carry it.

To add an account: click the account tokens at the bottom of the sidebar, then **+**, pick Claude Code or Codex, give it a name. A console opens; sign in
there (your browser handles the password, the app never sees it).

## How it works

- **History:** read straight from the vendors' own files, from the end (some are gigabytes). An open
  chat follows its file, so work done elsewhere appears live.
- **Search:** `src/search.js` (the app's side) starts `src/search-child.cjs` under system Node, which keeps an SQLite
  FTS5 index (`src/search-core.cjs`, ranking with bm25 and a small recency boost) in `search.db`. The hub hands it the chat files
  after each list refresh (`searchSync` in `src/hub/index.js`) and asks it for matches (`search-chats`, `search_chats`).
- **Talking:** the window records (`src/ui/talk.js`, 16,000 numbers a second, in pieces of 60 ms) and hands the sound to one process of its own
  (`src/dictation/worker.js`, under system Node where there is one). A voice detector says where someone speaks, `src/dictation/take.js` decides when the
  model looks and where a sentence ends, `src/dictation/words.js` puts names right and learns from corrections. The names come from the search index;
  names and learned words are kept in `talk-words.json`, the engine and its model in the folder `talk` beside it.
- **Accounts:** every extra login lives in `%APPDATA%\Tasmeer Multi\accounts\<engine>\<id>`. Inside it,
  links point back to your normal `~/.claude` or `~/.codex` (history, skills, settings); only the login
  file is per account. A Claude chat continues on any Claude account, a Codex chat on any Codex account.
- **Runs:** each message starts `claude -p` with `--resume` (or `codex app-server`, one process for the turn, so
  a message can join it; `codex exec` for one-off helpers and an older Codex). For Claude the app keeps
  a two-way channel open (`--input-format stream-json --permission-prompt-tool stdio`), which is how
  questions, permissions and plans reach the window, and asks for thinking summaries
  (`--thinking-display summarized`).
- **The app's own tools:** each Claude run gets a small MCP server (`src/mcp/tm-tools.cjs`) with
  `send_user_file`, `list_chats`, `search_chats`, `read_chat`, `send_message`, `start_chat` and `run_agent` (helpers).
  The chat tools are answered by the app through a local bridge on `127.0.0.1`, with a key per run that
  stops working when the run ends.
- **Helpers:** `run_agent` takes one task or up to three in `tasks`. Claude Code runs a tool's calls one
  after another unless the tool changes nothing, so the app starts a call's tasks together itself, as
  one-off `codex exec --ephemeral` or `claude -p --no-session-persistence` runs, and answers with every
  result.
- **Models:** each Claude login's list is Claude Code's own answer to the `initialize` request of its stream-json mode
  (`probeClaudeModels` in `src/engine.js`; no model is called), kept in `claude-models.json`; Codex's is its own
  `models_cache.json`; Gemini's comes from Antigravity's service. `src/models.js` puts them in order, names the default and
  holds the default effort.
- **Usage:** Claude Code's `/usage`, the limits Claude Code reports during runs, Codex's own app server
  (`account/rateLimits/read`, once a minute), and Antigravity's local quota service.
- **Limit resets:** Claude's are read from Anthropic's usage service with the account's own sign-in and used
  there (as Claude Code's `/limit-reset` does); Codex's come from the same app-server answer and are used
  through it (`account/rateLimitResetCredit/consume`). Nothing is used without your second click.
- **Auto-switch:** `src/autoswitch.js` decides from those same numbers, so it is as fresh as the account
  list (checked every few minutes, after each reply and live during runs). The 5-hour and the weekly
  limit count; a one-model weekly limit (such as Fable's) does not. A window whose reset time has passed
  counts as full again. Each move is written to `usage.log`.
- **Fork:** a Claude chat's history file is copied beside it under a new id (each line's chat id changed, the
  fork's name first and last), so Claude Code resumes the copy like any chat; Codex forks a GPT chat itself.
- **Dot:** `src/dots.js` makes the same ChatGPT calls Codex's own Dot view makes, with the ChatGPT sign-in in
  the Codex account's `auth.json` (read for each call, never copied). The list is asked for once a minute, in
  two calls (the Dots, and every room's newest message), an open Dot chat every 10 s (2.5 s while it waits
  for an answer). A message is sent once (one id as its request and idempotency id); the Dot's messages after
  it are its answer, until it has been quiet for 8 s.

### Light on the PC

What the app does by itself, and how it keeps that small (measured Dec 22, 2026 on a 16-core PC with a 120 Hz screen):

- **Limits:** asked with Claude Code's own `get_usage` request: half a second and about 1 s of CPU. `/usage`, used before, also adds up the
  whole local history each time (7 to 88 s, about 15 s of CPU), so it is only the fallback.
- **The "+12 -3" counter:** git runs once or twice, only when something in the folder or in git changed (and every 2 minutes all the same), and
  a folder where it takes long is counted seldom (at least 15 times as long a pause as the count took). Never while the window is minimized.
  While it is followed, Windows does not let a folder above the project be renamed.
- **The chat list:** Windows says when a chat file comes or goes (`src/treewatch.js`, `src/chatfiles.js`), so the folders are not searched for
  chats every 3 s. The files themselves are still asked for their size each time, because a program that keeps its file open is told about
  late. The folders are searched again every 2 minutes, and at once after anything you do.
- **A streaming reply:** only its words are drawn; the list, the accounts and the header are built again only when they change.
- **Talking:** the engine starts with the first word and ends three minutes after the last one. While someone talks (measured Dec 30, 2026): a quarter to a half of
  one processor thread, 220 to 260 MB of memory, the graphics card 15% busy; while it is silent: nothing (`src/dictation`).
- **Motion:** the working bars and rings follow the same curves in steps of at most a pixel (30 to 60 a second), not at the screen's own
  120 (`src/ui/motion.css`, written by `tools/motion-steps.cjs`).

## Privacy

Everything stays on your PC. The search index (`search.db`) is a copy of your chats' words kept on this PC only. The app reads your local history files and talks to the CLIs it starts, to
Antigravity's local service, and to its own browser extension in the browsers you plug in (on 127.0.0.1); the
CLIs talk to their vendors as they always do. The app itself talks to two services, each with the sign-in your
own login already has, read when needed and never shown, copied or saved: Anthropic, to read and use a Claude
account's limit resets, and ChatGPT (chatgpt.com), for your Dots: to list them, read their messages and send yours.
What you say to the message box is written down on this PC and is never recorded, saved or sent; only the engine for that is fetched once, the first
time you talk, from npm, Hugging Face and GitHub.
Every 3 hours it also asks npm's public registry for the newest version numbers of Claude Code and Codex, and downloads a new one
from there unless you switched that off, with no sign-in and
nothing about you. Telegram and phone messages go out only if you set them up.

## Before you rely on it

- **Permissions:** new chats start in **Full access** (Claude Code's `bypassPermissions`) because that
  is how its author works. Switch to Edit files or Ask only in the pill's popover (Mode) if you want prompts.
- **Chats messaging chats:** one chat can set another to work, with that chat's permissions. Chats in
  Ask only cannot; a loop of chats messaging each other stops after 6 in a row.
- **Helpers:** a helper works in the chat's folder with the chat's permissions, so in a Full access chat
  it has full access too. At most three run at once.
- **Fragile by nature:** it relies on file formats and local interfaces of Claude Code, Codex and
  Antigravity that are not public contracts. An update to any of them can break a part of this app. Dot chats
  use the ChatGPT calls Codex's own Dot view makes, which are not a public API either.
- **Terms:** using several accounts is your responsibility; check each provider's terms.

## Developing

Plain JavaScript on Electron, no framework. `src/hub/index.js` is the app's brain (chats, runs, accounts,
usage, the bridge), with no Electron in it: `src/main.js` gives it the desktop window, and `server/` gives it the
phone. `src/engine.js` starts the CLIs and reads their output, `src/history.js` reads chats, `src/dots.js`
talks to ChatGPT for Dots, and `src/app.js` is the window (the phone uses the same one).
[DESIGN.md](DESIGN.md) records every design decision with its numbers.

Tests: `node --test --test-concurrency=1 test/*.test.cjs`. Most run anywhere with stand-ins for the CLIs and
services (no account needed); with `TM_E2E=1` the ones that start the real app and real browsers run too.

The window has a demo mode with made-up data (`src/demo/mock.js`), used by the test tools, which need
no account:

- `npx electron tools/shoot.cjs [state ...]` photographs demo states in dark and light into
  `tools/shots/` and checks that no text or control leaves its box.
- `npx electron tools/probe.cjs <state> dark "<js>"` loads one state offscreen and prints what the
  expression returns; the window's own tests run this way (for example `live-test`, with its results
  in `window.__liveResult`).
- `node tools/test.cjs [pattern]` runs the test files a few at a time, waits for memory, and leaves nothing behind in Temp;
  `node tools/demo-check.cjs '<pattern>'` runs the demo screens' own checks in a real browser and lists those that complain.
- `node tools/pixels.cjs <folder with a copy of the project> <out>` photographs every demo state on a virtual clock (fixed date, timers run as
  fast as the PC can), so the same code gives the same picture bit for bit; `--compare <out A> <out B>` says which of the 1,440 differ, by how
  many pixels, and whether any endless motion changed. For any change that must not be seen.
- `node tools/perf-hub.cjs <project> 30 big` measures what the app's brain costs on your real chat list with nothing touched (strictly read
  only: writes, program starts and the network are blocked and counted); `node tools/perf-stream.cjs <project>` what a streaming reply costs.
- `node tools/readme-images.cjs [name ...]` takes the pictures in this README from the demo, at twice the size, each cut
  around the parts it shows.

## License

[MIT](LICENSE)
