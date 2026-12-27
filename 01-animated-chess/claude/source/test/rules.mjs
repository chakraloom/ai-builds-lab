import { Chess, uci } from '../src/chess.js';
import { think } from '../src/ai.js';
let bad = 0; const ok = (c, n) => { console.log(c ? 'ok  ' : 'FAIL', n); if (!c) bad++; };
const perft = (g, d) => { let n = 0; for (const m of g.gen()) if (g.make(m)) { n += d > 1 ? perft(g, d - 1) : 1; g.undo(); } return n; };
for (const [n, f, d, e] of [
  ['start', undefined, 5, 4865609],
  ['kiwipete', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 4, 4085603],
  ['pos3', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 5, 674624],
  ['pos4', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 4, 422333],
  ['pos5', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 4, 2103487],
]) { const g = new Chess(f), h = [g.lo, g.hi, g.fen()].join(); const r = perft(g, d); ok(r === e, `perft ${n} depth ${d}: ${r}`); ok(h === [g.lo, g.hi, g.fen()].join(), `${n} undo restores state`); }
// incremental hash equals fresh hash over random games
{ let same = true; for (let k = 0; k < 60; k++) { const g = new Chess(); for (let i = 0; i < 120; i++) { const l = g.legal(); if (!l.length) break; g.make(l[Math.random() * l.length | 0]); const f = new Chess(g.fen()); if (f.lo !== g.lo || f.hi !== g.hi) same = false; } } ok(same, 'incremental hash'); }
const play = (s, f) => { const g = new Chess(f); for (const u of s.split(' ')) { const m = g.find(u); if (!m) throw Error('illegal ' + u); g.make(m); } return g; };
ok(play('f2f3 e7e5 g2g4 d8h4').result()?.reason === 'checkmate', "fool's mate");
ok(play('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8').result()?.reason === 'repetition', 'threefold');
ok(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').result()?.reason === 'stalemate', 'stalemate');
ok(new Chess('8/8/4k3/8/8/3NK3/8/8 w - - 0 1').result()?.reason === 'material', 'K+N v K');
ok(new Chess('8/8/4k3/8/8/3RK3/8/8 w - - 100 90').result()?.reason === 'fifty', 'fifty moves');
{ const g = new Chess('k7/8/8/8/8/8/8/KN3N2 w - - 0 1'); ok(g.san(g.find('b1d2')) === 'Nbd2', 'SAN disambiguation'); }
const t = Date.now(), info = {};
ok(think('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', [], 'hard') === 'd1d8', 'finds mate in one');
ok(think('r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1', [], 'medium') === 'h5f7', "medium finds scholar's mate");
think('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [], 'hard', info); console.log('    hard search', info);
// hard beats easy
{ const g = new Chess(), ms = []; while (!g.result() && ms.length < 160) { const u = think(undefined, ms, g.side ? 'easy' : 'medium'); g.make(g.find(u)); ms.push(u); } console.log('    medium v easy:', JSON.stringify(g.result()), ms.length, 'plies'); }
process.exit(bad ? 1 : 0);
