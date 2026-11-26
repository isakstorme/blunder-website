# Blunder King

Today's worst blunders by GMs, IMs, WGMs and WIMs in finished classical games broadcast on Lichess.

## Quick start

There are two versions. Pick one.

**Option 1: Standalone** (nothing to install)

```bash
bash standalone/start.sh
```

Then open http://localhost:8001. The analysis runs in your browser and results appear as games are analysed.

**Option 2: Server + client** (stronger analysis, can be hosted as a website)

```bash
bash install.sh      # once: installs chess.js and downloads Stockfish
bash run.sh          # serves the site, analyses today's games now and then every 5 hours
```

Then open http://localhost:8000. Blunders appear as games are analysed (the page updates every minute; a run takes at most 45 minutes, `MAX_MINUTES=10 bash run.sh` for a quicker first try).

Stop either one with **Ctrl+C**. Both only serve on your own computer: nobody else on your network or the internet can open them.

## Which option should I use?

| | Option 1: Standalone | Option 2: Server + client |
|---|---|---|
| Where the analysis runs | In your browser (Stockfish in WebAssembly) | On your computer or a server (native Stockfish, much stronger) |
| What you need | A browser, Python 3, an internet connection | Node.js 18+, npm, Python 3, curl, tar |
| Install step | None | `bash install.sh` |
| Results appear | Live, one by one, while the tab is open | When a run finishes; the page then loads instantly |
| When it analyses | When you open it; an earlier day only when you click it | Every 5 hours, by itself |
| Past days | Up to 6 days back (buttons under the title), saved in your browser | Every analysed day is stored in `data/days/` and never analysed again (buttons under the title) |
| Can be a public website | No, it's for yourself | Yes (GitHub Pages or your own server, see below) |

## Replaying games

Both versions let you click any analysed game to play through it:

- **Blunder cards:** click the board or **▶ Replay game**. The game opens just before the blunder, with the move played (red arrow) and the engine's choice (green arrow).
- **All games:** the list under the blunders has every analysed game, grouped by tournament and round, with a search box. Games with a blunder are marked **??**.

In the viewer, use **← →** to step through the moves, **Home / End** to jump to the start or end, **F** to flip the board and **Esc** to close. You can also click a move in the list, or a point on the evaluation graph. The **??** button jumps to the blunder.

## What's in the folder

```
install.sh                    Option 2: installs chess.js (node_modules/) and Stockfish (stockfish/). Safe to run again.
run.sh                        Option 2: analyses today's games and serves the site on http://localhost:8000
index.html                    Option 2, client: the website, shows data/latest.json
server/analyze.mjs            Option 2, server: the analysis run (Node.js + native Stockfish)
server/core.mjs               the chess rules: reading games, what counts as a blunder, transmission-error flags
server/uci.mjs                talks to the Stockfish program
data/latest.json              today's results (written by the analysis)
data/days/<date>.json         one archive file per day
data/state/<date>.json        progress, so each run only analyses newly finished games
.github/workflows/update.yml  GitHub: runs the analysis every 5 hours and saves the results

standalone/index.html         Option 1: the whole app in one page
standalone/start.sh           Option 1: serves that page on http://localhost:8001
standalone/game-viewer.js     the game viewer (board, moves, eval graph). Used by both options.
```

# Option 1: Standalone

```bash
bash standalone/start.sh             # http://localhost:8001 (opens in your browser if possible)
PORT=9000 bash standalone/start.sh   # use another port
```

The page downloads today's broadcasts from Lichess and analyses them with Stockfish in your browser. Blunders appear as they are found, and it checks for newly finished games every 5 minutes while the tab is open. Earlier days (up to 6 back) are only analysed when you click their button; the results are then saved in your browser, so that day opens instantly the next time.

There's nothing to install: the page loads chess.js and Stockfish from public CDNs when it opens. `start.sh` only serves the page on your own computer; any static web server works too.

# Option 2: Server + client

The server part analyses the day's games with native Stockfish and saves the results to `data/latest.json`. The website (`index.html`) only displays that file, so it loads instantly and does no chess analysis in the visitor's browser.

## 1. Install (once)

```bash
bash install.sh             # install what's missing
bash install.sh --update    # also replace Stockfish with the newest official release
```

It checks that Node.js 18+, npm, Python 3, curl and tar are installed (and tells you how to install any that are missing), installs `chess.js` into `node_modules/`, and downloads the latest official Stockfish for Linux into `stockfish/`. On Ubuntu/Debian the tools come from `sudo apt install nodejs npm python3 curl tar`.

## 2. Run on your own computer

```bash
bash run.sh                    # serve http://localhost:8000; analyse now and then every 5 hours (stop with Ctrl+C)
bash run.sh --once             # analyse once, then just keep serving the site
MAX_MINUTES=10 bash run.sh     # shorter first try
PORT=9000 bash run.sh          # use another port
```

If something is missing, `run.sh` runs `install.sh` for you first.

Each run only analyses games that finished since the last run, and every day's results stay in `data/days/<date>.json`: a stored day is never analysed again, and the buttons under the title show it instantly. A run first finishes yesterday if yesterday's last run was before midnight, so games that ended late in the evening are included too. More settings are listed under [Server settings](#server-settings-option-2-environment-variables).

## 3. Host it as a website (optional)

### Free on GitHub

1. Push this folder to a GitHub repository.
2. **Settings → Pages:** "Deploy from a branch", branch `main`, folder `/ (root)`. The site appears at `https://<you>.github.io/<repo>/`.
3. **Settings → Actions → General → Workflow permissions:** choose "Read and write permissions", so the workflow can save results.
4. **Actions → Update blunders → Run workflow** to run it once now. After that it runs by itself every 5 hours.

Each run installs Node.js, `chess.js` and the latest Stockfish, analyses newly finished games, and commits `data/` back to the repository, which updates the site. GitHub's free runners have 4 CPU cores, which is plenty.

The site only becomes public in step 2. Until then the workflow just saves results in the repository.

### On your own server (VPS)

```bash
# once
cd ~/blundersite && bash install.sh

# every 5 hours (crontab -e)
17 */5 * * *  cd ~/blundersite && TZ=Europe/Stockholm STOCKFISH_PATH="$(ls ~/blundersite/stockfish/*/stockfish-*)" node server/analyze.mjs >> analyze.log 2>&1
```

Then serve the folder with any web server (nginx or Caddy).

## Troubleshooting

- **"No results yet" on http://localhost:8000:** the first analysis hasn't finished. Watch the terminal, and refresh when it says `Done`.
- **"Port 8000 is already in use":** another copy is running. Stop it with Ctrl+C, or pick another port with `PORT=9000 bash run.sh`.
- **Stockfish download fails:** check your internet connection and run `bash install.sh` again. You can also install Stockfish yourself and point to it with `STOCKFISH_PATH=/path/to/stockfish bash run.sh`.
- **The standalone page stays on "Loading Stockfish…":** it needs an internet connection to load Stockfish from the CDN. Reload the page; if it still hangs, try another browser.

# Which games and moves count

Both options use the same rules. The standalone page searches less deeply than the server, so its evaluations are a little rougher.

1. **Broadcasts.** The official Lichess broadcasts that started today, or are live now.
   - "Today" uses the `TZ` time zone, which the workflow sets to Europe/Stockholm.
   - Rounds that haven't started yet are skipped.
2. **Serious games only.** Classical games only. If there are none today, rapid games are used instead. Blitz and armageddon are never included.
3. **Finished games only.** Only games with a result (`1-0`, `0-1` or `1/2-1/2`) are analysed. In live games, the electronic board sometimes sends wrong moves that Lichess corrects later.
   - Only the main line of each game is read: side lines in brackets `( … )`, comments `{ … }` and annotations are skipped.
   - At least one of the players must be a GM, IM, WGM or WIM.
4. **The blunder rule.** A move by a GM, IM, WGM or WIM counts as a blunder when all of these hold:
   - It loses at least 0.30 of the player's *winning chances* (`BLUNDER_WC`). This is the scale Lichess uses for its `??` marks: `wc = 2 / (1 + exp(-0.00368208 * cp)) - 1`, with cp capped at ±1000 and mate counted as ±1.
   - Before the move, the player was at most 1 pawn worse (`MAX_WORSE_BEFORE`, −1.00).
   - After the move, the player is no longer winning: below +1.00 (`STILL_WINNING`). So +6 → +3 doesn't count, but +3 → +0.5 and +3 → −3 do.
   - It isn't the move Stockfish itself would have played.

   Every position gets a first pass (depth 18). Suspected blunders are re-checked deeper (depth 26), and only the deeper result decides.
5. **One per game.** If a game has several blunders, only the worst one is shown.
6. **Possible transmission errors** are flagged (with the reasons) but not hidden. A blunder is flagged when:
   - the opponent didn't take advantage, so the evaluation went straight back after their reply
   - the player who blundered still won, despite being at −3 or worse
   - the game was drawn within 6 plies of the blunder, despite a −5 position
   - the clock times don't add up, in a game that has clock times on most moves:
     - there's no clock time on the move or the reply
     - a clock went up by more than the increment
     - a clock didn't change at all, not even by the increment. This often means moves were sent after the game was over.

## Lichess API rules

The script follows the [Lichess API](https://lichess.org/api) rules:
- It makes only one request at a time, at most one per second.
- After an HTTP 429 it waits a full minute before making any other request.
- It identifies itself with a `User-Agent` header. To add a way for Lichess to contact you, set `LICHESS_CONTACT`, for example to your repository URL.

A run makes about 3 requests plus one per round that is still in progress. Finished rounds whose games have all been analysed aren't downloaded again.

## Server settings (Option 2, environment variables)

| Variable | Default | Meaning |
|---|---|---|
| `STOCKFISH_PATH` | `stockfish` | Stockfish binary |
| `THREADS` | all cores | Engine threads |
| `HASH_MB` | `256` | Engine hash |
| `QUICK_DEPTH` / `QUICK_MS` | `18` / `400` | First pass over every position (stops at whichever limit comes first) |
| `DEEP_DEPTH` / `DEEP_MS` | `26` / `8000` | Re-check of suspected blunders |
| `MAX_MINUTES` | `45` | Stop analysing after this long; the next run continues where it stopped |
| `TZ` | system | Time zone that decides what "today" is |
| `LICHESS_CONTACT` | – | Optional contact (URL or e-mail) included in the User-Agent |

The blunder rules are constants at the top of `server/core.mjs`.

## Credits

All game and tournament data comes from [Lichess.org](https://lichess.org), the free, open-source chess server, through its [public API](https://lichess.org/api). The live [broadcasts](https://lichess.org/broadcast) are made possible by Lichess, its volunteers and the tournament organisers. The site credits Lichess in its header and footer. Blunder King is an independent fan project and is not affiliated with or endorsed by Lichess.

Analysis by [Stockfish](https://stockfishchess.org) (GPLv3). Move handling by [chess.js](https://github.com/jhlywa/chess.js).
