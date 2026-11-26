#!/usr/bin/env bash
# Blunder King: run the server version locally with one command.
#   bash run.sh            install what's missing (via install.sh), serve the site on http://localhost:8000,
#                          and analyse today's games now and then every 5 hours (stop with Ctrl+C)
#   bash run.sh --once     analyse once, then keep serving the site without re-analysing
# Every day's results are kept in data/days/, so finished days are never analysed again.
# Extra settings can be passed as environment variables, e.g.  MAX_MINUTES=15 bash run.sh
set -euo pipefail
cd "$(dirname "$0")"
PORT="${PORT:-8000}"
export TZ="${TZ:-Europe/Stockholm}"

# 1. Installed parts (chess.js + Stockfish): run install.sh if anything is missing
find_sf(){ [ -d stockfish ] || return 0; find stockfish -maxdepth 4 -type f -name 'stockfish*' ! -name '*.*' -printf '%s %p\n' 2>/dev/null | sort -rn | head -n1 | cut -d' ' -f2-; }
SF="${STOCKFISH_PATH:-$(find_sf)}"
if [ ! -d node_modules/chess.js ] || [ -z "$SF" ]; then
  echo "Some parts are missing, running install.sh first…"
  bash install.sh
  SF="$(find_sf)"
fi
case "$SF" in /*) ;; *) SF="$PWD/${SF#./}" ;; esac
export STOCKFISH_PATH="$SF"
SFV="$("$SF" <<< "quit" 2>/dev/null || true)"
echo "Engine: ${SFV%%$'\n'*}"

# 2. Website (in the background while the analysis runs)
python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1 &
SERVER=$!
sleep 1
if kill -0 "$SERVER" 2>/dev/null; then
  trap 'kill $SERVER 2>/dev/null' EXIT
else
  SERVER=""
  echo "Port $PORT is already in use. If that's your own server for this folder, that's fine."
fi
echo "Website: http://localhost:$PORT  (results appear as games are analysed; the page updates every minute)"

# 3. Analysis
while true; do
  node server/analyze.mjs || echo "Analysis run failed (see above); the site still shows the last results."
  if [ "${1:-}" = "--once" ]; then break; fi
  echo "Next analysis in 5 hours ($(date -d '+5 hours' +%H:%M 2>/dev/null || echo later)). Stop with Ctrl+C."
  sleep 18000
done

if [ -n "$SERVER" ]; then
  echo "Done. The site keeps running at http://localhost:$PORT. Stop with Ctrl+C."
  wait "$SERVER"
else
  echo "Done. Open http://localhost:$PORT"
fi
