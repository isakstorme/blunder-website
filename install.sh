#!/usr/bin/env bash
# Blunder King: install everything the server version needs (Option 2). Safe to run again.
#   bash install.sh            install what's missing
#   bash install.sh --update   also replace Stockfish with the newest official release
#
# What it does:
#   1. checks that Node.js 18+, npm, Python 3, curl and tar are installed
#   2. installs chess.js into node_modules/
#   3. downloads the latest official Stockfish into stockfish/ (the archive is deleted afterwards)
# The standalone version (Option 1) needs none of this: it loads everything in the browser.
set -euo pipefail
cd "$(dirname "$0")"

ok(){ echo "  ✓ $*"; }
fail(){ echo "  ✗ $*"; exit 1; }

echo "1. Checking tools"
command -v node >/dev/null || fail "Node.js is not installed. Install it first, for example: sudo apt install nodejs npm  (or: nvm install 20)"
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 18 ] || fail "Node.js $(node --version) is too old; version 18 or newer is needed."
ok "Node.js $(node --version)"
command -v npm >/dev/null || fail "npm is not installed (it usually comes with Node.js): sudo apt install npm"
ok "npm $(npm --version)"
command -v python3 >/dev/null || fail "Python 3 is not installed: sudo apt install python3"
ok "$(python3 --version)"
for t in curl tar; do command -v "$t" >/dev/null || fail "$t is not installed: sudo apt install $t"; done
ok "curl and tar"

echo "2. Installing chess.js"
if [ -d node_modules/chess.js ]; then ok "already installed"
else npm install --no-audit --no-fund >/dev/null && ok "installed"; fi

echo "3. Installing Stockfish"
# The engine binary: the largest file named stockfish* without a file extension inside stockfish/
find_sf(){ [ -d stockfish ] || return 0; find stockfish -maxdepth 4 -type f -name 'stockfish*' ! -name '*.*' -printf '%s %p\n' 2>/dev/null | sort -rn | head -n1 | cut -d' ' -f2-; }
SF="$(find_sf)"
if [ -n "$SF" ] && [ "${1:-}" != "--update" ]; then
  ok "already installed: $SF  (run with --update for the newest version)"
else
  echo "  Finding the latest release on GitHub…"
  URL="$(curl -fsSL https://api.github.com/repos/official-stockfish/Stockfish/releases/latest | python3 -c '
import json, sys
urls = [a["browser_download_url"] for a in json.load(sys.stdin).get("assets", [])]
linux = [u for u in urls if ("linux" in u.lower() or "ubuntu" in u.lower()) and "x86-64" in u and u.endswith((".tar", ".tar.gz", ".tgz"))]
# Stockfish 19+ ships one universal binary that picks the best CPU features itself;
# older releases ship one build per CPU type, where avx2 suits almost every machine.
special = ("avx512", "vnni", "bmi2", "sse41", "avxvnni", "avx2")
pick = [u for u in linux if "universal" in u] + [u for u in linux if "avx2" in u and "512" not in u] \
     + [u for u in linux if not any(k in u for k in special)] + linux
print(pick[0] if pick else "")
')" || true
  [ -n "$URL" ] || fail "Could not find a Linux Stockfish download on GitHub. Check your internet connection, or install Stockfish yourself and set STOCKFISH_PATH."
  echo "  Downloading $URL"
  ARCHIVE="sf.tar"; case "$URL" in *.gz|*.tgz) ARCHIVE="sf.tar.gz" ;; esac
  rm -f sf.tar sf.tar.gz
  curl -fL --progress-bar -o "$ARCHIVE" "$URL" || fail "Download failed."
  rm -rf stockfish && mkdir -p stockfish && tar -xf "$ARCHIVE" -C stockfish
  rm -f "$ARCHIVE"
  SF="$(find_sf)"
  [ -n "$SF" ] || fail "Downloaded Stockfish, but couldn't find the engine inside the archive."
  chmod +x "$SF"
  ok "installed: $SF"
fi
SFV="$("$SF" <<< "quit" 2>/dev/null || true)"
ok "${SFV%%$'\n'*}"

echo
echo "All set. Start the server version with:  bash run.sh"
