# Tasmeer Multi on your phone: run your own server

Tasmeer Multi's server runs the same engine as the desktop app on an always-on Linux computer: your Claude Code
and Codex accounts, your chats and your repos, working while your PC is off. Your phone opens it as an app on its
home screen. Each person runs their own server; nothing goes through anyone else's.

What you need:

- **An always-on Linux computer**, x64 or arm64, with 2 GB of memory or more (4 GB or more is better). A small VPS,
  a mini PC at home, or Oracle's free tier ([step-by-step guide](oracle-free-tier.md)).
- **A Tailscale account** (free for personal use). It links your phone and the server privately; nothing is opened
  to the internet.
- **Your phone**: Chrome on Android, or Safari on an iPhone.

## 1. Install

On the server:

```sh
curl -fsSL https://raw.githubusercontent.com/TasmeerJamali/tasmeer-multi/main/server/install.sh | sh
```

It puts everything in `~/.tasmeer-multi`:

- Node.js;
- the app (the newest release);
- Claude Code, Codex and the GitHub CLI, at the versions the app was tested with (`server/pins.json`).

Every download is checked against the checksum list published with it, which catches a broken or swapped download (it is not a signature check). It also installs the command `tasmeer-multi-server` in `~/.local/bin`: open a new terminal to use it by name. Then it runs `tasmeer-multi-server setup`, which:

- installs a service that starts on boot and comes back after a crash or an update;
- puts Tailscale in front of it;
- prints your first pairing code.

Run the same line again any time to update. It builds the new version beside the running one, swaps it in only once it is ready (a failed update leaves the running app as it was), installs any new Node.js or CLI version the release names, and restarts the service.

To see what setup would do without changing anything: `tasmeer-multi-server setup --dry-run`.

## 2. Tailscale

If setup says Tailscale is not set up yet:

1. On the server: `curl -fsSL https://tailscale.com/install.sh | sh`, then `sudo tailscale up` and sign in.
2. On your phone: install the Tailscale app and sign in with the same account.
3. On the server: `tasmeer-multi-server setup` again.

The server then answers at `https://<your server's name>.<your tailnet>.ts.net`, with a real certificate, and
only your own devices on your tailnet can reach it.

## 3. Pair your phone

Setup prints a pairing code and a link, and `tasmeer-multi-server pair` makes a new one any time. A code works
once, for 10 minutes. Open the link on your phone, or open the address and type the code.

- **Android:** after pairing, Chrome's menu, then "Add to Home screen" (or "Install app").
- **iPhone:** first Share, then "Add to Home Screen", then open the app from the Home Screen and pair *inside it*.
  An app on the iPhone's Home Screen keeps its own storage, apart from Safari's.

Each device gets a key of its own, which it never sends again: every connection proves it by signing a fresh
challenge. `tasmeer-multi-server devices` lists the paired devices, and `devices remove <id>` cuts one off at
once (Settings in the app can do the same).

## 4. Add your accounts from the phone

Tap the account token at the top of the chat list, then +.

- **Claude:** "Open the sign-in page", sign in with the account you want, then paste the code it shows you.
- **Codex:** a device code: open the page and type the code there.
- **Your own API key, any model:** "Or use your own API key, with any model": OpenRouter (hundreds of models),
  Anthropic, OpenAI, or any compatible service by its address. Paste the key, pick the model ("List models" asks
  the service and shows the key works).

The sign-in (or the key) stays in that account's own folder on the server and never reaches your phone, and the
export leaves it out. To sign in your
main Claude and Codex accounts, use "Sign in again" in their menu (long-press the account).

## 5. Folders, repos and GitHub

A new chat runs in a folder on the server. Tap the folder at the top of a new chat to:

- pick a folder in `~/code`;
- make a new one;
- clone a repo (`owner/repo` for GitHub, or an `https://` link).

To let chats push and open pull requests, sign in to GitHub from the same sheet. It uses the GitHub CLI's
device code.

## Every day

| Command | What it does |
|---|---|
| `tasmeer-multi-server status` | the service, the address, devices, accounts, CLI versions |
| `tasmeer-multi-server update` | the same as running the install line again, for the newest release (`--main` for the latest code); phones pick up the new version on their next open |
| `tasmeer-multi-server export` | one file with your chats and settings, never a sign-in, readable only by you; copy it to your computer with `scp`, then delete it from the server |
| `tasmeer-multi-server pair` | a new pairing code |
| `tasmeer-multi-server devices` | the paired devices; `devices remove <id>` unpairs one |

## How it keeps your things private

- The server listens on 127.0.0.1 only. Tailscale serve gives it https on your private network; it never has a
  public port.
- A pairing code works once, for 10 minutes, and is stored only as a hash. Five wrong codes lock pairing for 15
  minutes.
- Each device proves its key on every connection; twenty failed proofs shut proofs for a minute.
- The app never sends your phone a sign-in, an `.env` file or another device's key.
- One device acts at a time: if you open the app on a second device, the first one says so and offers "Use here".
- A paired device is as powerful as a terminal on the server. Chats run as your user, so a chat can read anything
  your user can, including the accounts' sign-ins and the server's own data folder (with the other devices' keys),
  and show it in the chat if asked to. Pair only your own devices, and remove a lost one at once
  (`devices remove`, or Settings).

## A terminal from the phone (off unless you turn it on)

The app has a terminal panel for each chat (see "A terminal for each chat" in the README). On the server it is **off**:
every terminal call from a phone is refused, and the panel says how to turn it on. It runs commands as your user on the
server, so a paired phone then has the same power as a shell there. Turn it on or off on the server:

    tasmeer-multi-server terminal on
    tasmeer-multi-server terminal off
    tasmeer-multi-server terminal         # says which it is now

The switch is the file `server-settings.json` in the data folder (`{ "terminal": true }`). The server reads it on every
call, so there is no restart. It is a pipe-based terminal: vim, top, less and password prompts do not work. Commands and
output are kept in memory only and are gone when the server restarts.

## Not on the server yet

These come in later phases:

- Gemini (Antigravity);
- the browser tools;
- talking instead of typing (the phone's keyboard has a microphone of its own);
- attaching files and photos from the phone;
- notifications when the app is closed;
- your PC's own chats.

A Docker image is not provided yet.

## Uninstall

```sh
sudo systemctl disable --now tasmeer-multi
sudo rm /etc/systemd/system/tasmeer-multi.service
sudo tailscale serve --https=443 off
rm -rf ~/.tasmeer-multi ~/.local/bin/tasmeer-multi-server
```

Your chats stay in `~/.claude` and `~/.codex` until you remove them too.

## For maintainers

The CLI versions in `server/pins.json` move forward only in a pull request where CI (Linux x64 and arm64) and
the opt-in live checks pass on the new versions. CI also runs the installer in a fresh Ubuntu container on both
processors.
