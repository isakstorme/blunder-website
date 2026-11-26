#!/usr/bin/env bash
# Blunder King: run everything locally with one command.
#   bash run.sh            set up what's missing, analyse today's games, then serve the site on http://localhost:8000
#   bash run.sh --watch    same, but re-analyse every 2 hours while it keeps running (stop with Ctrl+C)
# Extra settings can be passed as environment variables, e.g.  MAX_MINUTES=15 bash run.sh
set -euo pipefail
cd "$(dirname "$0")"
PORT="${PORT:-8000}"
export TZ="${TZ:-Europe/Stockholm}"

# 1. Node.js + chess.js
if ! command -v node >/dev/null; then
  echo "Node.js is not installed. Install it first, for example:  nvm install 20   (or: sudo apt install nodejs npm)"; exit 1
fi
[ -d node_modules/chess.js ] || npm install --no-audit --no-fund

# 2. Stockfish (downloaded once from the official GitHub releases)
# The engine binary: the largest file named stockfish* without a file extension inside stockfish/
find_sf(){ [ -d stockfish ] || return 0; find stockfish -maxdepth 4 -type f -name 'stockfish*' ! -name '*.*' -printf '%s %p\n' 2>/dev/null | sort -rn | head -n1 | cut -d' ' -f2-; }
SF="${STOCKFISH_PATH:-$(find_sf)}"
if [ -z "$SF" ]; then
  echo "Downloading the latest Stockfish…"
  URL="$(curl -fsSL https://api.github.com/repos/official-stockfish/Stockfish/releases/latest | python3 -c '
import json, sys
urls = [a["browser_download_url"] for a in json.load(sys.stdin).get("assets", [])]
linux = [u for u in urls if ("linux" in u.lower() or "ubuntu" in u.lower()) and "x86-64" in u and u.endswith((".tar", ".tar.gz", ".tgz"))]
# New releases (Stockfish 19+) ship one universal binary that picks the best CPU features itself;
# older ones ship one build per CPU type, where avx2 suits almost every machine.
special = ("avx512", "vnni", "bmi2", "sse41", "avxvnni", "avx2")
pick = [u for u in linux if "universal" in u] + [u for u in linux if "avx2" in u and "512" not in u] \
     + [u for u in linux if not any(k in u for k in special)] + linux
print(pick[0] if pick else "")
')"
  [ -n "$URL" ] || { echo "Could not find a Linux Stockfish download on GitHub."; exit 1; }
  echo "  $URL"
  rm -rf sf.tar sf.tar.gz stockfish
  ARCHIVE="sf.tar"; case "$URL" in *.gz|*.tgz) ARCHIVE="sf.tar.gz" ;; esac
  curl -fL -o "$ARCHIVE" "$URL"
  mkdir -p stockfish && tar -xf "$ARCHIVE" -C stockfish
  SF="$(find_sf)"
  [ -n "$SF" ] || { echo "Downloaded Stockfish, but couldn't find the engine inside the archive."; exit 1; }
fi
chmod +x "$SF"
case "$SF" in /*) ;; *) SF="$PWD/${SF#./}" ;; esac
export STOCKFISH_PATH="$SF"
SFV="$("$SF" <<< "quit" 2>/dev/null || true)"
echo "Engine: ${SFV%%$'\n'*}"

# 3. Website (in the background while the analysis runs)
python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1 &
SERVER=$!
sleep 1
if kill -0 "$SERVER" 2>/dev/null; then
  trap 'kill $SERVER 2>/dev/null' EXIT
else
  SERVER=""
  echo "Port $PORT is already in use. If that's your own server for this folder, that's fine."
fi
echo "Website: http://localhost:$PORT  (refresh after the analysis finishes)"

# 4. Analysis
while true; do
  node server/analyze.mjs || echo "Analysis run failed (see above); the site still shows the last results."
  if [ "${1:-}" != "--watch" ]; then break; fi
  echo "Next analysis in 2 hours. Stop with Ctrl+C."
  sleep 7200
done

if [ -n "$SERVER" ]; then
  echo "Done. The site keeps running at http://localhost:$PORT. Stop with Ctrl+C."
  wait "$SERVER"
else
  echo "Done. Open http://localhost:$PORT"
fi
