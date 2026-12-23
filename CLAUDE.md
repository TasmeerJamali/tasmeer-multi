# Working on Tasmeer Multi

A desktop window over the user's Claude Code, Codex and Gemini chats, on any of their accounts. Electron and plain JavaScript, no build step.

- What it is for and what it never does: [docs/PRODUCT.md](docs/PRODUCT.md). How it looks and why, with numbers: [DESIGN.md](DESIGN.md). What we protect against, and what we do not: [docs/SECURITY.md](docs/SECURITY.md). Read the one your change touches first.
- Check your work with the `verify` skill before you commit.
- Changes go to a branch and a pull request. Only the user merges. Nothing personal goes into code, tests, pictures or pull requests: this repository is public.
- Tests come first: see the new one fail, then make it pass, and add it to the list in `.github/workflows/ci.yml` when it can run on Linux.
- Comments say why, with the date. Words the user reads are short and plain, with ordinary hyphens.
- `src/hub/index.js` is the app's brain (no Electron in it: the phone server runs it too), `src/app.js` and `src/ui` the window, `src/demo` made-up data for every screen, `docs/` and `README.md` for people.
