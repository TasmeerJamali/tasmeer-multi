# What we protect against

Tasmeer Multi runs on your own PC, as you. Claude Code, Codex and Gemini do the work, with the rights you give each chat (Ask, Edit, Full). This page says where the app itself has to be careful, so that a change neither opens a hole nor adds a wall nobody needs.

## Worth protecting
Your logins, API keys, chats and code, and what your accounts may do (a pull request, a message, a usage limit).

## Who could do harm, and what stops them
| From where | What could happen | What the app does |
|---|---|---|
| Text a model read somewhere (a web page, an issue, another chat, a cloud worker's answer) | It tells a chat to do something you did not ask for | Such text is passed on as quoted text, never as your words. A chat another chat started never has more rights than that chat, and your never-allow list applies to it |
| The same text on the screen | It runs as code in the window | Answers are drawn by `src/markdown.js`, which makes every tag itself; the page's policy forbids inline code; only `http(s)` links open, in your browser |
| A web page in your browser | It calls the app's local helper | The helper answers on 127.0.0.1 only, to a key made for one run, and refuses calls with an Origin or another Host |
| Another person on the phone server's machine or network | They read or steer your chats | Each phone is paired with a code and a check you confirm on the server; it signs in with its own key; it may call only the names listed in `server/rpc.js` |
| Code in a project you downloaded | Its setup script runs | A project's setup script runs only after you said yes to exactly that script |
| A file a worker says it made | A click on it runs a program, or sends your Windows login to a server | A program or script is shown in its folder, never opened; a network path is not listed |
| What a chat in Claude's cloud wrote | It poses as you, or as Claude Code, when it is passed on to the chat here | Its rows are told apart by the reader, not by their words; it is passed on as what another Claude said; marks of Claude Code in it stay disarmed |
| Someone who shares the login of an account | They read a chat that went to Claude's cloud | A cloud session is on claude.ai for everyone with that login, so chats and workers go there only with the one login the user named as used by nobody else. Until then nothing goes, and no other login is ever taken (tested). A chat that went with another login before says who can still open it, and where to delete it. A chat on this PC is never there |
| Files a cloud session hands back | They overwrite newer work, or are not what it had | They count only when git gives them the same id on both sides; a file that changed here meanwhile is left alone and the other version is put beside it, also when it is a file git does not see; a copy of the folder is saved first (unless checkpoints are switched off) |
| A project on its way to the cloud | Keys go along | Files git ignores never go; a new or changed file whose name says that it holds keys or a login (`.env`, `*.pem`, `token.txt`, `cookies.txt`, `GITHUB_TOKENS.md`, and so on) stays here, and so does a new document or data file (up to 1 MB) with something in it that only a key looks like; the chat names them; keys and passwords in the conversation are hidden; a password in the address of the project is taken out. A key in code, or in the last commit, does go along, as with any upload |
| Another account's login | A run uses the wrong one, or a key leaks | Each account has a settings folder of its own; keys go in by the environment only, are never shown again and never written to a log |

| Somebody who changes a file the app fetches (the engine for talking, its model) | A foreign program runs on your PC | It is fetched only when you ask for it, from a fixed address and version, and every file must match the size and the checksum written in `src/dictation/kit.js`; anything else is thrown away unopened. It runs as a process of its own that gets sound and gives words |
| The microphone | Somebody listens in | It is on only between your double-click and your "done", and the bar shows it all that time; it is off the moment you end, open another chat or stay silent for a minute and a half. The sound goes from the window to one process on this PC. It is never written to a file and never sent (a test reads the code for that) |

## Questions that are always yours
Whether a chat goes to Claude's cloud: the panel says what goes along (and, for a chat that asks before commands here, that nobody is asked there), and its button is the yes. (Claude Code then asks to trust and to upload a folder: it is a copy the app has just made for this, never your own folder, so the app answers that itself.) Claude Code's "Trust this folder?" and "Upload this repository?" (a project's cloud worker); once per project, whether its workers may run in the cloud, where nobody is asked before a command (not asked when its lead has full rights here anyway); a permission or a question in a chat you started; a push the app makes (the Changes panel, moving a worker to the cloud); a merge; deleting a chat. A worker with full rights may push its own branch and open a pull request, as any chat with full rights can.

## Not protected against
Someone who already works on your PC as you, a chat you gave full rights and told to do something harmful, and the services themselves (Anthropic, OpenAI, Google, GitHub), whose own rules apply to what your accounts send them.
