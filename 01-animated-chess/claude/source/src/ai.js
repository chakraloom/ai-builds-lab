import { Chess, P, N, B, R, Q, K, from, to, promo, flags, CAP, uci } from './chess.js';

const VAL = [0, 100, 320, 330, 500, 900, 0];
// Piece-square tables, rank 8 first, from White's side.
const T = {
  [P]: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
  [N]: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
  [B]: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
  [R]: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
  [Q]: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
  [K]: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
};
const KE = [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50];
const PASSED = [0, 5, 10, 20, 40, 70, 120, 0];
const PHASE = [0, 0, 1, 1, 2, 4, 0];

function evaluate(g) {
  const b = g.b; let s = 0, ph = 0, bish = [0, 0];
  const pf = [new Int8Array(10).fill(-1), new Int8Array(10).fill(-1)]; // rearmost pawn per file, own perspective
  const front = [new Int8Array(10).fill(-1), new Int8Array(10).fill(-1)];
  const pawns = [];
  for (let q = 0; q < 120; q++) {
    if (q & 0x88) { q += 7; continue; }
    const p = b[q]; if (!p) continue;
    const t = p & 7, c = p >> 3, r = q >> 4, f = q & 7;
    if (t === K) continue;
    ph += PHASE[t];
    let v = VAL[t] + T[t][(c ? r : 7 - r) * 8 + f];
    if (t === P) { const own = c ? 7 - r : r; if (front[c][f + 1] >= 0) v -= 12; front[c][f + 1] = Math.max(front[c][f + 1], own); pawns.push(c, f, own); }
    if (t === B) bish[c]++;
    s += c ? -v : v;
  }
  for (let i = 0; i < pawns.length; i += 3) {
    const c = pawns[i], f = pawns[i + 1], own = pawns[i + 2]; let pass = true;
    for (let j = 0; j < pawns.length; j += 3) if (pawns[j] !== c && Math.abs(pawns[j + 1] - f) < 2 && 7 - pawns[j + 2] > own) { pass = false; break; }
    if (pass) s += c ? -PASSED[own] : PASSED[own];
  }
  for (let c = 0; c < 2; c++) {
    if (bish[c] > 1) s += c ? -30 : 30;
    const q = g.king[c], i = (c ? q >> 4 : 7 - (q >> 4)) * 8 + (q & 7), e = Math.min(24, ph);
    let v = (T[K][i] * e + KE[i] * (24 - e)) / 24;
    if (e > 10) for (let f = Math.max(0, (q & 7) - 1); f <= Math.min(7, (q & 7) + 1); f++) if (front[c][f + 1] < 0) v -= 14;
    s += c ? -v : v;
  }
  return Math.round(g.side ? -s : s) + 8;
}

const TT = 1 << 20;
const kl = new Int32Array(TT), kh = new Int32Array(TT), mv = new Int32Array(TT), sc = new Int16Array(TT), dp = new Int8Array(TT), bd = new Uint8Array(TT);
const MATE = 30000;
let nodes, stop, deadline, killers, hist;

function order(g, ms, tt, ply) {
  const w = ms.map((m) => {
    if (m === tt) return 1e9;
    if (flags(m) & CAP) return 1e7 + VAL[g.b[to(m)] & 7 || P] * 16 - VAL[g.b[from(m)] & 7];
    if (promo(m) === Q) return 9e6;
    if (killers[ply] && (killers[ply][0] === m || killers[ply][1] === m)) return 8e6;
    return hist[(g.b[from(m)] << 7) | to(m)];
  });
  const idx = ms.map((_, i) => i).sort((a, c) => w[c] - w[a]);
  return idx.map((i) => ms[i]);
}

function quiesce(g, a, b, ply) {
  if ((++nodes & 1023) === 0 && Date.now() > deadline) stop = true;
  const e = evaluate(g);
  if (e >= b || stop || ply > 60) return e;
  if (e > a) a = e;
  for (const m of order(g, g.gen(true), 0, 99)) {
    if (!promo(m) && e + VAL[g.b[to(m)] & 7 || P] + 200 < a) continue;
    if (!g.make(m)) continue;
    const v = -quiesce(g, -b, -a, ply + 1);
    g.undo();
    if (stop) return a;
    if (v >= b) return v;
    if (v > a) a = v;
  }
  return a;
}

function search(g, d, a, b, ply, nul) {
  if (stop) return 0;
  if (ply && (g.half >= 100 || g.reps() > 1 || g.dead())) return 0;
  const chk = g.inCheck();
  if (chk) d++;
  if (d <= 0) return quiesce(g, a, b, ply);
  if ((++nodes & 1023) === 0 && Date.now() > deadline) { stop = true; return 0; }
  const i = g.lo & (TT - 1); let tt = 0;
  if (kl[i] === g.lo && kh[i] === g.hi) {
    tt = mv[i];
    if (ply && dp[i] >= d) {
      let s = sc[i]; if (s > MATE - 200) s -= ply; else if (s < -MATE + 200) s += ply;
      if (bd[i] === 0 || (bd[i] === 1 && s >= b) || (bd[i] === 2 && s <= a)) return s;
    }
  }
  if (nul && !chk && d >= 3 && ply && g.canMate(g.side) && evaluate(g) >= b) {
    let big = false; for (let s = 0; s < 120; s++) if (!(s & 0x88)) { const p = g.b[s]; if (p && p >> 3 === g.side && (p & 7) > P && (p & 7) < K) { big = true; break; } }
    if (big) { g.makeNull(); const v = -search(g, d - 3, -b, -b + 1, ply + 1, false); g.undoNull(); if (stop) return 0; if (v >= b) return b; }
  }
  let best = -MATE * 2, bm = 0, n = 0; const a0 = a;
  for (const m of order(g, g.gen(), tt, ply)) {
    if (!g.make(m)) continue;
    n++;
    const quiet = !(flags(m) & CAP) && !promo(m); let v;
    if (n === 1) v = -search(g, d - 1, -b, -a, ply + 1, true);
    else {
      const red = d >= 3 && n > 4 && quiet && !chk ? (n > 12 ? 2 : 1) : 0;
      v = -search(g, d - 1 - red, -a - 1, -a, ply + 1, true);
      if (v > a && (red || v < b)) v = -search(g, d - 1, -b, -a, ply + 1, true);
    }
    g.undo();
    if (stop) return 0;
    if (v > best) { best = v; bm = m; }
    if (v > a) a = v;
    if (a >= b) {
      if (quiet) { const k = (killers[ply] ||= [0, 0]); if (k[0] !== m) { k[1] = k[0]; k[0] = m; } hist[(g.b[from(m)] << 7) | to(m)] += d * d; }
      break;
    }
  }
  if (!n) return chk ? -MATE + ply : 0;
  let s = best; if (s > MATE - 200) s += ply; else if (s < -MATE + 200) s -= ply;
  kl[i] = g.lo; kh[i] = g.hi; mv[i] = bm; sc[i] = s; dp[i] = d; bd[i] = best <= a0 ? 2 : best >= b ? 1 : 0;
  return best;
}

export const LEVELS = {
  easy: { depth: 2, ms: 400, noise: 160 },
  medium: { depth: 4, ms: 900, noise: 30 },
  hard: { depth: 30, ms: 1800, noise: 0 },
};

export function think(fen, moves, level, info) {
  const L = LEVELS[level] || LEVELS.medium, g = new Chess(fen);
  for (const u of moves) g.make(g.find(u));
  nodes = 0; stop = false; deadline = Date.now() + L.ms; killers = []; hist = new Int32Array(16 * 128);
  const roots = g.legal(); if (!roots.length) return null;
  if (L.noise) {
    // Weaker levels score every move, then blur the scores.
    let best = null, bs = -Infinity;
    for (const m of roots) {
      g.make(m); const v = -search(g, L.depth - 1, -MATE * 2, MATE * 2, 1, false); g.undo();
      const s = (stop ? -5000 : v) + (Math.random() - 0.5) * 2 * L.noise;
      if (s > bs) { bs = s; best = m; }
    }
    return uci(best);
  }
  let best = roots[0], depth = 0;
  for (let d = 1; d <= L.depth; d++) {
    const v = search(g, d, -MATE * 2, MATE * 2, 0, false);
    if (stop) break;
    const i = g.lo & (TT - 1);
    if (kl[i] === g.lo && kh[i] === g.hi && roots.includes(mv[i])) best = mv[i];
    depth = d;
    if (Math.abs(v) > MATE - 200) break;
  }
  if (info) Object.assign(info, { depth, nodes });
  return uci(best);
}
