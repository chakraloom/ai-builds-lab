// Chess rules on a 0x88 board. Shared by the browser, the AI worker and the local server.
export const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
export const WHITE = 0, BLACK = 1;
export const LETTER = ['', 'p', 'n', 'b', 'r', 'q', 'k'];
export const typeOf = (p) => p & 7;
export const colorOf = (p) => p >> 3;
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const CAP = 1, EP = 2, DBL = 4, CASTLE = 8;
// move = from | to<<7 | promo<<14 | flags<<17
export const from = (m) => m & 127;
export const to = (m) => (m >> 7) & 127;
export const promo = (m) => (m >> 14) & 7;
export const flags = (m) => (m >> 17) & 15;
const mk = (f, t, p, fl) => f | (t << 7) | (p << 14) | (fl << 17);

export const name = (s) => 'abcdefgh'[s & 7] + ((s >> 4) + 1);
export const parse = (n) => (n.charCodeAt(0) - 97) | ((n.charCodeAt(1) - 49) << 4);
export const uci = (m) => name(from(m)) + name(to(m)) + (promo(m) ? LETTER[promo(m)] : '');

const KN = [-33, -31, -18, -14, 14, 18, 31, 33];
const DI = [-17, -15, 15, 17];
const OR = [-16, -1, 1, 16];
const ALL = [...DI, ...OR];

// Zobrist keys (deterministic xorshift)
let seed = 0x9e3779b9;
const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };
const ZL = new Int32Array(16 * 128), ZH = new Int32Array(16 * 128);
for (let i = 0; i < ZL.length; i++) { ZL[i] = rnd(); ZH[i] = rnd(); }
const CL = new Int32Array(16), CH = new Int32Array(16), EL = new Int32Array(8), EH = new Int32Array(8);
for (let i = 0; i < 16; i++) { CL[i] = rnd(); CH[i] = rnd(); }
for (let i = 0; i < 8; i++) { EL[i] = rnd(); EH[i] = rnd(); }
const SL = rnd(), SH = rnd();

const RIGHTS = new Uint8Array(128).fill(15);
RIGHTS[0x00] = 13; RIGHTS[0x07] = 14; RIGHTS[0x04] = 12;
RIGHTS[0x70] = 7; RIGHTS[0x77] = 11; RIGHTS[0x74] = 3;

export class Chess {
  constructor(fen = START) { this.load(fen); }

  load(fen) {
    const [pos, stm, cr, ep, half, full] = fen.split(' ');
    this.b = new Uint8Array(128);
    this.king = [0, 0];
    let r = 7, f = 0;
    for (const c of pos) {
      if (c === '/') { r--; f = 0; } else if (c >= '1' && c <= '8') f += +c;
      else {
        const t = LETTER.indexOf(c.toLowerCase()), col = c === c.toLowerCase() ? 1 : 0;
        this.b[r * 16 + f] = t | (col << 3);
        if (t === K) this.king[col] = r * 16 + f;
        f++;
      }
    }
    this.side = stm === 'b' ? 1 : 0;
    this.cr = 0;
    for (const c of cr || '-') { const i = 'KQkq'.indexOf(c); if (i >= 0) this.cr |= 1 << i; }
    this.ep = ep && ep !== '-' ? parse(ep) : -1;
    this.half = +(half || 0); this.full = +(full || 1);
    this.st = [];
    this.lo = 0; this.hi = 0;
    for (let s = 0; s < 128; s++) if (!(s & 0x88) && this.b[s]) this.tog(this.b[s], s);
    this.lo ^= CL[this.cr]; this.hi ^= CH[this.cr];
    if (this.ep >= 0 && !this.epUseful(this.ep, this.side)) this.ep = -1;
    if (this.ep >= 0) { this.lo ^= EL[this.ep & 7]; this.hi ^= EH[this.ep & 7]; }
    if (this.side) { this.lo ^= SL; this.hi ^= SH; }
  }

  fen() {
    let s = '';
    for (let r = 7; r >= 0; r--) {
      let e = 0;
      for (let f = 0; f < 8; f++) {
        const p = this.b[r * 16 + f];
        if (!p) { e++; continue; }
        if (e) { s += e; e = 0; }
        s += colorOf(p) ? LETTER[typeOf(p)] : LETTER[typeOf(p)].toUpperCase();
      }
      if (e) s += e;
      if (r) s += '/';
    }
    let c = ''; for (let i = 0; i < 4; i++) if (this.cr & (1 << i)) c += 'KQkq'[i];
    return `${s} ${this.side ? 'b' : 'w'} ${c || '-'} ${this.ep >= 0 ? name(this.ep) : '-'} ${this.half} ${this.full}`;
  }

  tog(p, s) { const i = (p << 7) | s; this.lo ^= ZL[i]; this.hi ^= ZH[i]; }

  // Only record en passant when a pawn could take, so repetition counts correctly.
  epUseful(sq, by) {
    const d = by ? 16 : -16, pawn = P | (by << 3);
    const a = sq + d - 1, c = sq + d + 1;
    return (!(a & 0x88) && this.b[a] === pawn) || (!(c & 0x88) && this.b[c] === pawn);
  }

  attacked(sq, by) {
    const b = this.b, c = by << 3;
    const d = by ? 16 : -16;
    let s = sq + d - 1; if (!(s & 0x88) && b[s] === (P | c)) return true;
    s = sq + d + 1; if (!(s & 0x88) && b[s] === (P | c)) return true;
    for (let i = 0; i < 8; i++) { s = sq + KN[i]; if (!(s & 0x88) && b[s] === (N | c)) return true; }
    for (let i = 0; i < 8; i++) { s = sq + ALL[i]; if (!(s & 0x88) && b[s] === (K | c)) return true; }
    for (let i = 0; i < 4; i++) {
      s = sq + DI[i]; while (!(s & 0x88)) { const p = b[s]; if (p) { if (p === (B | c) || p === (Q | c)) return true; break; } s += DI[i]; }
      s = sq + OR[i]; while (!(s & 0x88)) { const p = b[s]; if (p) { if (p === (R | c) || p === (Q | c)) return true; break; } s += OR[i]; }
    }
    return false;
  }
  inCheck(c = this.side) { return this.attacked(this.king[c], c ^ 1); }

  // Pseudo-legal moves; capsOnly also yields queen promotions.
  gen(capsOnly = false, out = []) {
    const b = this.b, us = this.side, them = us ^ 1;
    const up = us ? -16 : 16, last = us ? 0 : 7, home = us ? 6 : 1;
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = b[s]; if (!p || p >> 3 !== us) continue;
      const t = p & 7;
      if (t === P) {
        const one = s + up;
        if (!b[one]) {
          if (one >> 4 === last) { out.push(mk(s, one, Q, 0)); if (!capsOnly) out.push(mk(s, one, N, 0), mk(s, one, R, 0), mk(s, one, B, 0)); }
          else if (!capsOnly) { out.push(mk(s, one, 0, 0)); if (s >> 4 === home && !b[one + up]) out.push(mk(s, one + up, 0, DBL)); }
        }
        for (let d = -1; d < 2; d += 2) {
          const c = one + d; if (c & 0x88) continue;
          if (b[c] && b[c] >> 3 === them) {
            if (c >> 4 === last) { out.push(mk(s, c, Q, CAP)); if (!capsOnly) out.push(mk(s, c, N, CAP), mk(s, c, R, CAP), mk(s, c, B, CAP)); }
            else out.push(mk(s, c, 0, CAP));
          } else if (c === this.ep) out.push(mk(s, c, 0, CAP | EP));
        }
      } else {
        const dirs = t === N ? KN : t === B ? DI : t === R ? OR : ALL, slide = t === B || t === R || t === Q;
        for (let i = 0; i < dirs.length; i++) {
          let c = s + dirs[i];
          while (!(c & 0x88)) {
            const q = b[c];
            if (q) { if (q >> 3 === them) out.push(mk(s, c, 0, CAP)); break; }
            if (!capsOnly) out.push(mk(s, c, 0, 0));
            if (!slide) break;
            c += dirs[i];
          }
        }
        if (t === K && !capsOnly) {
          const kr = us ? 4 : 1, qr = us ? 8 : 2;
          if (this.cr & kr && !b[s + 1] && !b[s + 2] && !this.attacked(s, them) && !this.attacked(s + 1, them)) out.push(mk(s, s + 2, 0, CASTLE));
          if (this.cr & qr && !b[s - 1] && !b[s - 2] && !b[s - 3] && !this.attacked(s, them) && !this.attacked(s - 1, them)) out.push(mk(s, s - 2, 0, CASTLE));
        }
      }
    }
    return out;
  }

  // Returns false (and undoes itself) when the move leaves the mover's king in check.
  make(m) {
    const b = this.b, f = from(m), t = to(m), fl = flags(m), us = this.side, p = b[f];
    const capSq = fl & EP ? t + (us ? 16 : -16) : t, cap = b[capSq];
    this.st.push(m, cap, this.cr, this.ep, this.half, this.lo, this.hi);
    if (cap) { this.tog(cap, capSq); b[capSq] = 0; }
    this.tog(p, f); b[f] = 0;
    const np = promo(m) ? promo(m) | (us << 3) : p;
    b[t] = np; this.tog(np, t);
    if ((p & 7) === K) {
      this.king[us] = t;
      if (fl & CASTLE) {
        const rf = t > f ? f + 3 : f - 4, rt = t > f ? f + 1 : f - 1, rk = b[rf];
        b[rf] = 0; b[rt] = rk; this.tog(rk, rf); this.tog(rk, rt);
      }
    }
    this.lo ^= CL[this.cr]; this.hi ^= CH[this.cr];
    this.cr &= RIGHTS[f] & RIGHTS[t];
    this.lo ^= CL[this.cr]; this.hi ^= CH[this.cr];
    if (this.ep >= 0) { this.lo ^= EL[this.ep & 7]; this.hi ^= EH[this.ep & 7]; }
    this.ep = -1;
    this.side = us ^ 1; this.lo ^= SL; this.hi ^= SH;
    if (fl & DBL) {
      const e = (f + t) >> 1;
      if (this.epUseful(e, this.side)) { this.ep = e; this.lo ^= EL[e & 7]; this.hi ^= EH[e & 7]; }
    }
    this.half = cap || (p & 7) === P ? 0 : this.half + 1;
    if (us) this.full++;
    if (this.attacked(this.king[us], us ^ 1)) { this.undo(); return false; }
    return true;
  }

  undo() {
    const st = this.st, b = this.b;
    this.hi = st.pop(); this.lo = st.pop(); this.half = st.pop(); this.ep = st.pop(); this.cr = st.pop();
    const cap = st.pop(), m = st.pop();
    const us = (this.side ^= 1), f = from(m), t = to(m), fl = flags(m);
    if (us) this.full--;
    const p = promo(m) ? P | (us << 3) : b[t];
    b[t] = 0; b[f] = p;
    if (cap) b[fl & EP ? t + (us ? 16 : -16) : t] = cap;
    if ((p & 7) === K) {
      this.king[us] = f;
      if (fl & CASTLE) { const rf = t > f ? f + 3 : f - 4, rt = t > f ? f + 1 : f - 1; b[rf] = b[rt]; b[rt] = 0; }
    }
  }

  makeNull() { this.st.push(0, 0, this.cr, this.ep, this.half, this.lo, this.hi); if (this.ep >= 0) { this.lo ^= EL[this.ep & 7]; this.hi ^= EH[this.ep & 7]; } this.ep = -1; this.half++; this.side ^= 1; this.lo ^= SL; this.hi ^= SH; }
  undoNull() { const s = this.st; this.hi = s.pop(); this.lo = s.pop(); this.half = s.pop(); this.ep = s.pop(); this.cr = s.pop(); s.pop(); s.pop(); this.side ^= 1; }

  legal() { return this.gen().filter((m) => { if (!this.make(m)) return false; this.undo(); return true; }); }

  find(u) { return this.legal().find((m) => uci(m) === u) || 0; }

  reps() {
    let n = 1; const s = this.st;
    for (let i = s.length - 7, k = 1; i >= 0 && k <= this.half; i -= 7, k++) if (s[i + 5] === this.lo && s[i + 6] === this.hi) n++;
    return n;
  }

  // Can this side ever mate, given its own material?
  canMate(c) {
    let minor = 0;
    for (let s = 0; s < 128; s++) if (!(s & 0x88)) {
      const p = this.b[s]; if (!p || p >> 3 !== c) continue;
      const t = p & 7; if (t === P || t === R || t === Q) return true;
      if (t !== K) minor++;
    }
    return minor > 1;
  }

  dead() {
    let n = 0, bi = [0, 0];
    for (let s = 0; s < 128; s++) if (!(s & 0x88)) {
      const t = this.b[s] & 7; if (!t || t === K) continue;
      if (t === P || t === R || t === Q) return false;
      if (t === N) n++; else bi[((s >> 4) + s) & 1]++;
    }
    return n + bi[0] + bi[1] <= 1 || (n === 0 && (!bi[0] || !bi[1]));
  }

  // null while play continues, else { winner: 0|1|null, reason }
  result() {
    if (!this.legal().length) return this.inCheck() ? { winner: this.side ^ 1, reason: 'checkmate' } : { winner: null, reason: 'stalemate' };
    if (this.dead()) return { winner: null, reason: 'material' };
    if (this.half >= 100) return { winner: null, reason: 'fifty' };
    if (this.reps() >= 3) return { winner: null, reason: 'repetition' };
    return null;
  }

  // Call before making the move.
  san(m) {
    const f = from(m), t = to(m), fl = flags(m), ty = this.b[f] & 7;
    let s;
    if (fl & CASTLE) s = t > f ? 'O-O' : 'O-O-O';
    else if (ty === P) s = (fl & CAP ? name(f)[0] + 'x' : '') + name(t) + (promo(m) ? '=' + LETTER[promo(m)].toUpperCase() : '');
    else {
      const twins = this.legal().filter((x) => x !== m && to(x) === t && from(x) !== f && (this.b[from(x)] & 7) === ty);
      let d = '';
      if (twins.length) d = !twins.some((x) => (from(x) & 7) === (f & 7)) ? name(f)[0] : !twins.some((x) => from(x) >> 4 === f >> 4) ? name(f)[1] : name(f);
      s = LETTER[ty].toUpperCase() + d + (fl & CAP ? 'x' : '') + name(t);
    }
    this.make(m);
    if (this.inCheck()) s += this.legal().length ? '+' : '#';
    this.undo();
    return s;
  }
}
