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
| Another account's login | A run uses the wrong one, or a key leaks | Each account has a settings folder of its own; keys go in by the environment only, are never shown again and never written to a log |

## Questions that are always yours
Claude Code's "Trust this folder?" and "Upload this repository?" (a project's cloud worker), a permission or a question in a chat you started, a push to GitHub, a merge, deleting a chat.

## Not protected against
Someone who already works on your PC as you, a chat you gave full rights and told to do something harmful, and the services themselves (Anthropic, OpenAI, Google, GitHub), whose own rules apply to what your accounts send them.
