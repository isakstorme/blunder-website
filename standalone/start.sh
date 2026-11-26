#!/usr/bin/env bash
# Blunder King, standalone: everything runs in your browser (Lichess download + Stockfish analysis).
# Nothing to install except Python 3, which only serves this one page on your own computer.
#   bash standalone/start.sh            then open http://localhost:8001 (opened for you if possible)
#   PORT=9000 bash standalone/start.sh  use another port
set -euo pipefail
cd "$(dirname "$0")"
PORT="${PORT:-8001}"
URL="http://localhost:$PORT/"
echo "Blunder King (standalone) at $URL  (stop with Ctrl+C)"
( sleep 1; command -v xdg-open >/dev/null && xdg-open "$URL" >/dev/null 2>&1 || command -v open >/dev/null && open "$URL" ) &
exec python3 -m http.server "$PORT" --bind 127.0.0.1
