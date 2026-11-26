/* Blunder King — game viewer. Shared by the standalone page (standalone/index.html) and the server page (index.html).
 *
 *   GameViewer.open(game, { ply })
 *
 * game: { white, black, wTitle, bTitle, wElo, bElo, result, tour, round, url,
 *         startFen?            FEN of the first position (omit for the normal start)
 *         moves                SAN moves, as an array or one space-separated string
 *         evals?               White-relative eval (centipawns, mate = ±100000 − n) of every position: moves.length + 1 numbers
 *         blunderPly?          index of the blunder in moves (null = no blunder)
 *         bestUci?, bestSan?   the engine's preferred move instead of the blunder }
 * opts.ply: which position to open at (0 = start). Default: just before the blunder, else the start.
 *
 * Keys: ← → step, Home / End jump, F flip the board, Esc close. chess.js is loaded from the CDN if the page hasn't.
 */
(function(){
  "use strict";
  const MATE = 100000, CAP = 1000;
  const CHESS_JS = "https://cdnjs.cloudflare.com/ajax/libs/chess.js/0.10.3/chess.min.js";
  const GLYPH = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const clampCap = v => Math.max(-CAP, Math.min(CAP, v));
  const wc = w => Math.abs(w) > MATE - 1000 ? Math.sign(w) : 2 / (1 + Math.exp(-0.00368208 * clampCap(w))) - 1;
  function fmtEval(w){
    if (w == null) return "–";
    if (Math.abs(w) > MATE - 1000){ const n = MATE - Math.abs(w); return n === 0 ? (w > 0 ? "1-0" : "0-1") : (w > 0 ? "#" : "#-") + n; }
    const p = w / 100; return (p > 0 ? "+" : p < 0 ? "−" : "") + Math.abs(p).toFixed(1);
  }

  const CSS = `
  .gv-back{position:fixed;inset:0;z-index:1000;background:rgba(8,6,5,.78);display:flex;align-items:flex-start;justify-content:center;padding:4vh 16px;overflow:auto}
  .gv{--gvb:min(440px,calc(100vw - 72px));background:var(--panel,#1d1916);color:var(--ink,#f1e9df);border:1px solid var(--line,#3a3128);border-radius:14px;box-shadow:0 20px 60px rgba(0,0,0,.6);width:min(940px,100%);font-family:Inter,system-ui,sans-serif}
  .gv-head{display:flex;gap:12px;align-items:flex-start;padding:16px 18px;border-bottom:1px solid var(--line,#3a3128)}
  .gv-title{flex:1;min-width:0}
  .gv-players{font-weight:600;font-size:17px}
  .gv-players .t{color:var(--gold,#d9a441);font-weight:700;margin-right:3px}
  .gv-players .elo{color:var(--dim,#77695b);font-weight:500;font-size:13px}
  .gv-players .vs{color:var(--dim,#77695b);margin:0 6px;font-weight:400}
  .gv-event{color:var(--muted,#a69888);font-size:13px;margin-top:3px}
  .gv-x{background:none;border:0;color:var(--muted,#a69888);font-size:28px;line-height:1;cursor:pointer;padding:0 4px}
  .gv-x:hover{color:var(--ink,#f1e9df)}
  .gv-body{display:flex;flex-wrap:wrap;gap:20px;padding:18px}
  .gv-left{flex:0 0 auto;display:flex;flex-direction:column;gap:10px}
  .gv-bw{display:flex;gap:8px}
  .gv-evbar{width:12px;border-radius:4px;overflow:hidden;background:#1a1512;position:relative;border:1px solid var(--line,#3a3128)}
  .gv-evbar i{position:absolute;left:0;right:0;background:#eee;transition:height .2s}
  .gv-board{position:relative;width:var(--gvb);height:var(--gvb);border-radius:6px;overflow:hidden;display:grid;grid-template-columns:repeat(8,1fr);grid-template-rows:repeat(8,1fr);box-shadow:0 6px 18px rgba(0,0,0,.4)}
  .gv-sq{position:relative;display:flex;align-items:center;justify-content:center}
  .gv-sq.l{background:var(--light,#e8d6b5)} .gv-sq.d{background:var(--dark,#b2875f)}
  .gv-sq.hl::after{content:"";position:absolute;inset:0;background:rgba(217,164,65,.38)}
  .gv-sq.hb::after{content:"";position:absolute;inset:0;background:rgba(229,83,61,.45)}
  .gv-pc{position:relative;z-index:1;font-size:calc(var(--gvb)/8*.8);line-height:1;font-family:"Segoe UI Symbol","Noto Sans Symbols 2","DejaVu Sans","Arial Unicode MS",serif}
  .gv-pc.w{color:#fbf7f0;-webkit-text-stroke:1.2px #2a2018;text-shadow:0 1px 1px rgba(0,0,0,.35)}
  .gv-pc.b{color:#1e1813;text-shadow:0 1px 0 rgba(255,255,255,.15)}
  .gv-co{position:absolute;font:600 10px Inter,sans-serif;z-index:2;opacity:.75}
  .gv-co.f{right:2px;bottom:1px} .gv-co.r{left:2px;top:1px}
  .gv-sq.l .gv-co{color:var(--dark,#b2875f)} .gv-sq.d .gv-co{color:var(--light,#e8d6b5)}
  .gv-board svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3}
  .gv-ctrls{display:flex;gap:6px;justify-content:center}
  .gv-ctrls button{font:600 15px Inter,sans-serif;min-width:44px;padding:8px 10px;border-radius:8px;cursor:pointer;border:1px solid var(--line,#3a3128);background:var(--panel2,#262019);color:var(--ink,#f1e9df)}
  .gv-ctrls button:hover:not(:disabled){border-color:var(--dim,#77695b)}
  .gv-ctrls button:disabled{opacity:.4;cursor:default}
  .gv-now{font-size:14px;color:var(--muted,#a69888);text-align:center;min-height:40px;max-width:calc(var(--gvb) + 20px)}
  .gv-now b{color:var(--ink,#f1e9df);font-family:"JetBrains Mono",monospace}
  .gv-now .bad{color:#ff8a76;font-weight:700} .gv-now .good{color:#8fe0a7;font-weight:700}
  .gv-right{flex:1 1 260px;min-width:0;display:flex;flex-direction:column;gap:10px}
  .gv-graph{width:100%;height:84px;border-radius:6px;cursor:pointer;display:block;border:1px solid var(--line,#3a3128)}
  .gv-moves{flex:1;max-height:calc(var(--gvb) - 70px);min-height:160px;overflow:auto;border:1px solid var(--line,#3a3128);border-radius:8px;background:var(--panel2,#262019);display:grid;grid-template-columns:44px 1fr 1fr;align-content:start;font:500 14px "JetBrains Mono",monospace}
  .gv-moves .n{color:var(--dim,#77695b);padding:4px 8px;text-align:right;background:rgba(0,0,0,.15)}
  .gv-moves button{all:unset;cursor:pointer;padding:4px 10px;border-radius:4px;color:var(--ink,#f1e9df)}
  .gv-moves button:hover{background:rgba(255,255,255,.06)}
  .gv-moves button:focus-visible{outline:2px solid var(--gold,#d9a441)}
  .gv-moves button.on{background:var(--gold,#d9a441);color:#1d1916}
  .gv-moves button.bad{color:#ff8a76;font-weight:700}
  .gv-moves button.bad.on{background:var(--bad,#e5533d);color:#fff}
  .gv-moves .res{grid-column:1/-1;text-align:center;padding:8px;color:var(--muted,#a69888);font-weight:700}
  .gv-foot{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:12px;color:var(--dim,#77695b)}
  .gv-foot a{font:600 14px Inter,sans-serif;color:var(--gold,#d9a441);text-decoration:none}
  .gv-foot a:hover{text-decoration:underline}
  .gv-err{padding:30px;text-align:center;color:var(--muted,#a69888)}
  @media (max-width:560px){.gv-back{padding:0}.gv{border-radius:0;min-height:100%;--gvb:calc(100vw - 52px)}.gv-body{padding:12px}}`;

  let chessLoading = null;
  function ensureChess(){
    if (typeof Chess !== "undefined") return Promise.resolve();
    if (!chessLoading) chessLoading = new Promise((res, rej) => {
      const s = document.createElement("script"); s.src = CHESS_JS;
      s.onload = () => res(); s.onerror = () => { chessLoading = null; rej(new Error("chess.js could not be loaded — check your internet connection.")); };
      document.head.appendChild(s);
    });
    return chessLoading;
  }

  /** Replay the moves: positions[k] is the FEN after k moves; plies[k] the k-th move. */
  function replay(game){
    const sans = Array.isArray(game.moves) ? game.moves : String(game.moves || "").split(/\s+/).filter(Boolean);
    const c = game.startFen ? new Chess(game.startFen) : new Chess();
    const parts = c.fen().split(" ");
    const startBlack = parts[1] === "b", startMove = +parts[5] || 1;
    const positions = [c.fen()], plies = [];
    for (const san of sans){
      const m = c.move(san, { sloppy: true });
      if (!m) break;
      plies.push({ san: m.san, from: m.from, to: m.to, color: m.color });
      positions.push(c.fen());
    }
    plies.forEach((p, i) => { p.num = Math.floor((i + (startBlack ? 1 : 0)) / 2) + startMove; p.label = p.num + (p.color === "w" ? ". " : "… ") + p.san; });
    return { positions, plies, startBlack };
  }

  function boardHTML(fen, flip, hl, arrows){
    const rows = fen.split(" ")[0].split("/").map(row => {
      const out = []; for (const ch of row){ if (/\d/.test(ch)) for (let k = 0; k < +ch; k++) out.push(null); else out.push({ t: ch.toLowerCase(), c: ch === ch.toUpperCase() ? "w" : "b" }); }
      return out;
    });
    let html = "";
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++){
      const rr = flip ? 7 - r : r, ff = flip ? 7 - f : f, name = "abcdefgh"[ff] + (8 - rr), p = rows[rr] && rows[rr][ff];
      html += `<div class="gv-sq ${(rr + ff) % 2 ? "d" : "l"}${hl[name] ? " " + hl[name] : ""}">` +
        (p ? `<span class="gv-pc ${p.c}">${GLYPH[p.t]}︎</span>` : "") +
        (r === 7 ? `<span class="gv-co f">${"abcdefgh"[ff]}</span>` : "") + (f === 0 ? `<span class="gv-co r">${8 - rr}</span>` : "") + `</div>`;
    }
    const xy = s => { let f = "abcdefgh".indexOf(s[0]), r = 8 - +s[1]; if (flip){ f = 7 - f; r = 7 - r; } return [f + .5, r + .5]; };
    let svg = `<svg viewBox="0 0 8 8"><defs>
      <marker id="gv-mr" markerWidth="3" markerHeight="3" refX="1.2" refY="1.5" orient="auto"><path d="M0,0 L3,1.5 L0,3 z" fill="#d8402a"/></marker>
      <marker id="gv-mg" markerWidth="3" markerHeight="3" refX="1.2" refY="1.5" orient="auto"><path d="M0,0 L3,1.5 L0,3 z" fill="#3e9d5c"/></marker></defs>`;
    for (const a of arrows){
      const [x1, y1] = xy(a.from), [x2, y2] = xy(a.to), L = Math.hypot(x2 - x1, y2 - y1), k = (L - .32) / L;
      svg += `<line x1="${x1}" y1="${y1}" x2="${x1 + (x2 - x1) * k}" y2="${y1 + (y2 - y1) * k}" stroke="${a.red ? "#d8402a" : "#3e9d5c"}" stroke-width=".16" stroke-linecap="round" opacity=".9" marker-end="url(#${a.red ? "gv-mr" : "gv-mg"})"/>`;
    }
    return html + svg + `</svg>`;
  }

  function graphSVG(evals, blunderPly){
    const n = evals.length - 1; if (n < 1) return "";
    const y = w => (50 - 48 * wc(w)).toFixed(2);
    let d = `M0,100 L0,${y(evals[0])}`;
    evals.forEach((w, i) => { d += ` L${i},${y(w)}`; });
    d += ` L${n},100 Z`;
    const mark = blunderPly != null ? `<line x1="${blunderPly + 1}" x2="${blunderPly + 1}" y1="0" y2="100" stroke="#e5533d" stroke-width="2" vector-effect="non-scaling-stroke"/>` : "";
    return `<svg class="gv-graph" viewBox="0 0 ${n} 100" preserveAspectRatio="none" role="img" aria-label="Evaluation over the game. Click to jump to a move.">
      <rect width="${n}" height="100" fill="#2b2520"/><path d="${d}" fill="#e9e2d6"/>
      <line x1="0" x2="${n}" y1="50" y2="50" stroke="#77695b" stroke-width="1" vector-effect="non-scaling-stroke" stroke-dasharray="3 3"/>
      ${mark}<line class="gv-cur" x1="0" x2="0" y1="0" y2="100" stroke="#d9a441" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
  }

  let current = null;   // the open viewer (only one at a time)

  async function open(game, opts = {}){
    close();
    if (!document.getElementById("gv-style")){ const st = document.createElement("style"); st.id = "gv-style"; st.textContent = CSS; document.head.appendChild(st); }
    const back = document.createElement("div");
    back.className = "gv-back";
    back.innerHTML = `<div class="gv" role="dialog" aria-modal="true" aria-label="Game: ${esc(game.white)} vs ${esc(game.black)}"><div class="gv-err">Loading game…</div></div>`;
    document.body.appendChild(back);
    const prevFocus = document.activeElement, prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const V = current = { back, game, prevFocus, prevOverflow, p: 0, flip: false };
    back.addEventListener("click", e => { if (e.target === back) close(); });
    document.addEventListener("keydown", onKey);

    try { await ensureChess(); }
    catch (e){ back.querySelector(".gv").innerHTML = `<div class="gv-err">${esc(e.message)}</div>`; return; }
    if (current !== V) return;
    Object.assign(V, replay(game));
    const nPly = V.plies.length;
    const bp = game.blunderPly != null && game.blunderPly < nPly ? game.blunderPly : null;
    V.bp = bp;
    V.evals = Array.isArray(game.evals) && game.evals.length === nPly + 1 ? game.evals : null;
    V.flip = bp != null ? V.plies[bp].color === "b" : false;
    V.p = Math.max(0, Math.min(nPly, opts.ply != null ? opts.ply : (bp != null ? bp : 0)));

    const pl = (t, n, e) => `<span>${t ? `<span class="t">${esc(t)}</span>` : ""}${esc(n)}</span>${e ? ` <span class="elo">${esc(e)}</span>` : ""}`;
    let moves = "";
    V.plies.forEach((p, i) => {
      if (p.color === "w" || i === 0) moves += `<span class="n">${p.num}.</span>`;
      if (p.color === "b" && i === 0) moves += `<span></span>`;
      moves += `<button type="button" data-p="${i + 1}" class="${i === bp ? "bad" : ""}" title="${esc(p.label)}">${esc(p.san)}${i === bp ? "??" : ""}</button>`;
    });
    if (game.result && game.result !== "*") moves += `<div class="res">${esc(game.result)}</div>`;

    back.querySelector(".gv").innerHTML = `
      <div class="gv-head"><div class="gv-title">
        <div class="gv-players">${pl(game.wTitle, game.white, game.wElo)}<span class="vs">vs</span>${pl(game.bTitle, game.black, game.bElo)}</div>
        <div class="gv-event">${esc(game.tour || "")}${game.round ? " · " + esc(game.round) : ""}${game.result ? " · " + esc(game.result) : ""}</div>
      </div><button type="button" class="gv-x" aria-label="Close">×</button></div>
      <div class="gv-body">
        <div class="gv-left">
          <div class="gv-bw">${V.evals ? `<div class="gv-evbar" aria-hidden="true"><i></i></div>` : ""}<div class="gv-board"></div></div>
          <div class="gv-ctrls">
            <button type="button" data-go="start" aria-label="First position">⏮</button>
            <button type="button" data-go="prev" aria-label="Previous move">◀</button>
            <button type="button" data-go="next" aria-label="Next move">▶</button>
            <button type="button" data-go="end" aria-label="Last position">⏭</button>
            <button type="button" data-go="flip" aria-label="Flip board">⇅</button>
            ${bp != null ? `<button type="button" data-go="blunder" aria-label="Go to the blunder" style="color:#ff8a76">??</button>` : ""}
          </div>
          <div class="gv-now" aria-live="polite"></div>
        </div>
        <div class="gv-right">
          ${V.evals ? graphSVG(V.evals, bp) : ""}
          <div class="gv-moves">${moves || `<div class="res">No moves</div>`}</div>
          <div class="gv-foot"><span>← → step · Home/End · F flip · Esc close</span>${game.url ? `<a href="${esc(game.url)}" target="_blank" rel="noopener">Open on Lichess ↗</a>` : ""}</div>
        </div>
      </div>`;

    back.querySelector(".gv-x").addEventListener("click", close);
    back.querySelector(".gv-ctrls").addEventListener("click", e => { const b = e.target.closest("button"); if (b) act(b.dataset.go); });
    back.querySelector(".gv-moves").addEventListener("click", e => { const b = e.target.closest("button[data-p]"); if (b) go(+b.dataset.p); });
    const graph = back.querySelector(".gv-graph");
    if (graph) graph.addEventListener("click", e => { const r = graph.getBoundingClientRect(); go(Math.round((e.clientX - r.left) / r.width * nPly)); });
    draw(true);
    back.querySelector(".gv-x").focus({ preventScroll: true });
  }

  function act(what){
    const V = current; if (!V || !V.plies) return;
    if (what === "start") go(0);
    else if (what === "prev") go(V.p - 1);
    else if (what === "next") go(V.p + 1);
    else if (what === "end") go(V.plies.length);
    else if (what === "blunder" && V.bp != null) go(V.bp);
    else if (what === "flip"){ V.flip = !V.flip; draw(); }
  }
  function go(p){ const V = current; if (!V || !V.plies) return; V.p = Math.max(0, Math.min(V.plies.length, p)); draw(true); }

  function draw(scroll){
    const V = current, root = V.back, n = V.plies.length, p = V.p, g = V.game;
    const last = p > 0 ? V.plies[p - 1] : null;
    const hl = {};
    if (last){ const cls = p - 1 === V.bp ? "hb" : "hl"; hl[last.from] = cls; hl[last.to] = cls; }
    const arrows = [];
    let note;
    if (p === V.bp){
      // Just before the blunder: show the move that was played (red) and the engine's choice (green).
      const b = V.plies[p];
      if (g.bestUci && g.bestUci !== b.from + b.to) arrows.push({ from: g.bestUci.slice(0, 2), to: g.bestUci.slice(2, 4) });
      arrows.push({ from: b.from, to: b.to, red: true });
      note = `Next: <span class="bad">${esc(b.label)}??</span>${g.bestSan ? ` · engine preferred <span class="good">${esc(g.bestSan)}</span>` : ""}`;
    } else if (!last) note = "Starting position";
    else note = `After ${p - 1 === V.bp ? `<span class="bad">${esc(last.label)}??</span>` : esc(last.label)}`;
    if (V.evals) note += ` · eval <b>${fmtEval(V.evals[p])}</b>`;
    if (p === n && n && g.result && g.result !== "*") note += ` · ${esc(g.result)}`;
    root.querySelector(".gv-board").innerHTML = boardHTML(V.positions[p], V.flip, hl, arrows);
    root.querySelector(".gv-now").innerHTML = note;
    const bar = root.querySelector(".gv-evbar i");
    if (bar){ const white = (1 + wc(V.evals[p])) / 2 * 100; bar.style.height = white + "%"; bar.style.top = V.flip ? "0" : ""; bar.style.bottom = V.flip ? "" : "0"; }
    const cur = root.querySelector(".gv-cur"); if (cur){ cur.setAttribute("x1", p); cur.setAttribute("x2", p); }
    root.querySelectorAll(".gv-moves button.on").forEach(b => b.classList.remove("on"));
    const on = root.querySelector(`.gv-moves button[data-p="${p}"]`);
    if (on){ on.classList.add("on"); if (scroll){ const box = root.querySelector(".gv-moves"); const t = on.offsetTop - box.offsetTop; if (t < box.scrollTop || t > box.scrollTop + box.clientHeight - 30) box.scrollTop = t - box.clientHeight / 2; } }
    else if (p === 0 && scroll) root.querySelector(".gv-moves").scrollTop = 0;
    const ctl = root.querySelector(".gv-ctrls");
    ctl.querySelector('[data-go="start"]').disabled = ctl.querySelector('[data-go="prev"]').disabled = p === 0;
    ctl.querySelector('[data-go="end"]').disabled = ctl.querySelector('[data-go="next"]').disabled = p === n;
  }

  function onKey(e){
    if (!current) return;
    if (e.key === "Escape"){ e.preventDefault(); close(); return; }
    if (!current.plies || e.altKey || e.ctrlKey || e.metaKey) return;
    const map = { ArrowLeft: "prev", ArrowRight: "next", Home: "start", End: "end", f: "flip", F: "flip" };
    if (map[e.key]){ e.preventDefault(); act(map[e.key]); }
  }

  function close(){
    const V = current; if (!V) return;
    current = null;
    document.removeEventListener("keydown", onKey);
    V.back.remove();
    document.body.style.overflow = V.prevOverflow;
    if (V.prevFocus && V.prevFocus.focus) V.prevFocus.focus({ preventScroll: true });
  }

  window.GameViewer = { open, close };
})();
