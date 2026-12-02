#!/bin/sh
# Install the Tasmeer Multi server on a Linux computer (x64 or arm64), or update it: run it again any time.
#   curl -fsSL https://raw.githubusercontent.com/TasmeerJamali/tasmeer-multi/main/server/install.sh | sh
# Everything goes into ~/.tasmeer-multi (TM_HOME to change it):
#   node/  Node.js, the pinned version, checked against the checksum list published with it
#   app/   this app: the newest release tag (TM_REF to pick one; TM_REPO for a fork). A new version is built in
#          app-next/ and swapped in only once it is ready, so a failed update leaves the running app as it was.
#   cli/   Claude Code, Codex and the GitHub CLI, at the versions server/pins.json names
#   data/  your settings, paired devices and each account's sign-in (never in a backup)
# It also writes the command ~/.local/bin/tasmeer-multi-server, then runs `tasmeer-multi-server setup` (the
# service, Tailscale, the first pairing code). Containers and CI: TM_SKIP_SYSTEMD=1 TM_SKIP_TAILSCALE=1;
# TM_APP_DIR=<a checkout> uses that checkout as the app.
# The whole script is one function, called on the last line: with `curl ... | sh` the shell has read all of it
# before anything runs, and no command can eat the rest of the script from the pipe (each gets /dev/null).
set -eu

say() { printf '%s\n' "$*"; }
die() { printf 'tasmeer-multi install: %s\n' "$*" >&2; exit 1; }
need() { command -v "$1" >/dev/null 2>&1; }
as_root() { if [ "$(id -u)" -eq 0 ]; then "$@"; else sudo "$@"; fi; }

# a download checked against the checksum list published beside it (catches a broken or swapped download)
fetch_checked() { # url sums_url file dir
  curl -fsSL "$1" -o "$4/$3" </dev/null
  curl -fsSL "$2" -o "$4/sums.txt" </dev/null
  ( cd "$4" && grep " $3\$" sums.txt | sha256sum -c - >/dev/null ) || die "$3 did not match its published checksum."
}

main() {
  [ "$(uname -s)" = "Linux" ] || die "this installs on Linux only."
  case "$(uname -m)" in
    x86_64|amd64) ARCH=x64; GHARCH=amd64 ;;
    aarch64|arm64) ARCH=arm64; GHARCH=arm64 ;;
    *) die "this processor ($(uname -m)) is not supported: x86_64 or aarch64 only." ;;
  esac
  ROOT="${TM_HOME:-$HOME/.tasmeer-multi}"
  REPO="${TM_REPO:-https://github.com/TasmeerJamali/tasmeer-multi}"
  mkdir -p "$ROOT"

  # the few system tools it needs, installed only when missing (it says which first)
  missing=""
  for t in curl tar git xz sha256sum; do need "$t" || missing="$missing $t"; done
  if [ -n "$missing" ]; then
    say "Installing the missing tools:$missing"
    if need apt-get; then
      pkgs=""; for t in $missing; do case "$t" in xz) pkgs="$pkgs xz-utils" ;; sha256sum) pkgs="$pkgs coreutils" ;; *) pkgs="$pkgs $t" ;; esac; done
      as_root apt-get update -qq </dev/null
      # shellcheck disable=SC2086 # one word per package
      as_root env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq ca-certificates $pkgs </dev/null
    elif need dnf; then
      pkgs=""; for t in $missing; do case "$t" in sha256sum) pkgs="$pkgs coreutils" ;; *) pkgs="$pkgs $t" ;; esac; done
      # shellcheck disable=SC2086 # one word per package
      as_root dnf install -y -q $pkgs </dev/null
    else
      die "please install these first:$missing"
    fi
  fi

  # the app: a fresh copy of the chosen release beside the running one (its pins.json names everything else)
  if [ -n "${TM_APP_DIR:-}" ]; then
    APP="$TM_APP_DIR"; NEXT=""; REF="(checkout)"
  else
    REF="${TM_REF:-}"
    if [ -z "$REF" ]; then # the newest release, never a pre-release (v1.3.0-rc1)
      REF="$(git ls-remote --tags --refs "$REPO" 'v*' </dev/null 2>/dev/null | sed 's#.*refs/tags/##' | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | sort -V | tail -n 1 || true)"
    fi
    [ -n "$REF" ] || REF=main
    NEXT="$ROOT/app-next"; rm -rf "$NEXT"
    git clone -q --depth 1 --branch "$REF" "$REPO" "$NEXT" </dev/null
    APP="$NEXT"
  fi
  pin() { sed -n "s/.*\"$1\": *\"\([^\"]*\)\".*/\1/p" "$APP/server/pins.json"; }
  NODE_V="$(pin node)"; CLAUDE_V="$(pin claudeCode)"; CODEX_V="$(pin codex)"; GH_V="$(pin gh)"
  if [ -z "$NODE_V" ] || [ -z "$CLAUDE_V" ] || [ -z "$CODEX_V" ] || [ -z "$GH_V" ]; then die "server/pins.json is missing a version."; fi

  # Node.js
  NODE_DIR="$ROOT/node"
  if [ "$("$NODE_DIR/bin/node" --version 2>/dev/null || true)" != "v$NODE_V" ]; then
    say "Installing Node.js $NODE_V"
    tmp="$(mktemp -d)"
    file="node-v$NODE_V-linux-$ARCH.tar.xz"
    fetch_checked "https://nodejs.org/dist/v$NODE_V/$file" "https://nodejs.org/dist/v$NODE_V/SHASUMS256.txt" "$file" "$tmp"
    rm -rf "$NODE_DIR"; mkdir -p "$NODE_DIR"
    tar -xJf "$tmp/$file" -C "$NODE_DIR" --strip-components=1 </dev/null
    rm -rf "$tmp"
  fi
  CLI="$ROOT/cli"
  PATH="$NODE_DIR/bin:$CLI/bin:$PATH"; export PATH

  # the app's own packages (no build step, nothing for the desktop app)
  ( cd "$APP" && npm ci --omit=dev --no-audit --no-fund --loglevel=error </dev/null )

  # Claude Code and Codex, at their pins, in their own folder
  say "Installing Claude Code $CLAUDE_V and Codex $CODEX_V"
  npm i -g --prefix "$CLI" --no-audit --no-fund --loglevel=error "@anthropic-ai/claude-code@$CLAUDE_V" "@openai/codex@$CODEX_V" </dev/null

  # the GitHub CLI, at its pin
  if [ "$("$CLI/bin/gh" --version 2>/dev/null | sed -n 's/^gh version \([^ ]*\).*/\1/p' || true)" != "$GH_V" ]; then
    say "Installing the GitHub CLI $GH_V"
    tmp="$(mktemp -d)"
    file="gh_${GH_V}_linux_${GHARCH}.tar.gz"
    fetch_checked "https://github.com/cli/cli/releases/download/v$GH_V/$file" "https://github.com/cli/cli/releases/download/v$GH_V/gh_${GH_V}_checksums.txt" "$file" "$tmp"
    tar -xzf "$tmp/$file" -C "$tmp" </dev/null
    mkdir -p "$CLI/bin"; cp "$tmp/gh_${GH_V}_linux_${GHARCH}/bin/gh" "$CLI/bin/gh"; chmod +x "$CLI/bin/gh"
    rm -rf "$tmp"
  fi

  # everything is ready: the new app takes the place of the old one
  if [ -n "$NEXT" ]; then
    rm -rf "$ROOT/app-prev"
    if [ -d "$ROOT/app" ]; then mv "$ROOT/app" "$ROOT/app-prev"; fi
    mv "$NEXT" "$ROOT/app"; APP="$ROOT/app"
  fi

  # the command, on the PATH a login shell already has (Ubuntu adds ~/.local/bin when it exists)
  mkdir -p "$HOME/.local/bin"
  # shellcheck disable=SC2016 # $PATH and $@ are meant for the command, not for now
  {
    printf '#!/bin/sh\n# tasmeer-multi-server: written by install.sh\n'
    printf 'PATH="%s/bin:%s/bin:$PATH"; export PATH\n' "$NODE_DIR" "$CLI"
    printf 'exec "%s/bin/node" "%s/server/cli.js" "$@"\n' "$NODE_DIR" "$APP"
  } > "$HOME/.local/bin/tasmeer-multi-server"
  chmod +x "$HOME/.local/bin/tasmeer-multi-server"

  say "Installed: Node.js $NODE_V, Claude Code $CLAUDE_V, Codex $CODEX_V, GitHub CLI $GH_V, the app ($REF)."
  case ":$PATH:" in
    *":$HOME/.local/bin:"*) ;;
    *) say "The command is ~/.local/bin/tasmeer-multi-server: open a new terminal (or run: export PATH=\"\$HOME/.local/bin:\$PATH\") to use it by name." ;;
  esac
  "$NODE_DIR/bin/node" "$APP/server/cli.js" setup </dev/null
}

main "$@"
