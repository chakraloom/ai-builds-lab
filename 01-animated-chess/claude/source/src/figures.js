// Carved warriors, built from primitives. Each joint is one merged mesh so 32 figures stay cheap.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Lathe profiles must climb for their surface to face outward.
const V2 = (a) => (a[0][1] > a[a.length - 1][1] ? [...a].reverse() : a).map(([x, y]) => new THREE.Vector2(x, y));
const lathe = (pts, seg = 20) => new THREE.LatheGeometry(V2(pts), seg);
const sph = (r, a = 16, b = 12) => new THREE.SphereGeometry(r, a, b);
const cyl = (a, b, h, s = 12) => new THREE.CylinderGeometry(a, b, h, s);
const cone = (r, h, s = 12) => new THREE.ConeGeometry(r, h, s);
const box = (x, y, z, r = 0.012) => new RoundedBoxGeometry(x, y, z, 1, Math.min(r, x / 2.1, y / 2.1, z / 2.1));
const caps = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);
const tor = (r, t, a = 24, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 8, a, arc);

// A lathe whose hem ripples into folds.
function robe(pts, folds, amp) {
  const g = new THREE.LatheGeometry(V2(pts), 72), p = g.attributes.position;
  const top = Math.max(...pts.map((q) => q[1])), bot = Math.min(...pts.map((q) => q[1]));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), k = (top - p.getY(i)) / (top - bot), a = Math.atan2(z, x);
    const f = 1 + amp * k * Math.cos(a * folds);
    p.setX(i, x * f); p.setZ(i, z * f);
  }
  g.computeVertexNormals(); return g;
}
// A tapered blade: diamond cross-section, pointing up from the grip.
function blade(len, w, t, tip = 0.16) {
  const s = [[-1, 0], [0, 1], [1, 0], [0, -1]], v = [], q = (a, b, c) => v.push(...a, ...b, ...c);
  const ring = (y, k) => s.map(([x, z]) => [x * w * k, y, z * t * k]);
  const a = ring(0, 1), b = ring(len * (1 - tip), 0.82), c = [0, len, 0];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; q(a[i], a[j], b[j]); q(a[i], b[j], b[i]); q(b[i], b[j], c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2));
  // winding outward
  const p = g.attributes.position.array; for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { const x = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = x; }
  g.computeVertexNormals(); return g;
}

export const TEAM = [
  { body: '#dccba4', shade: '#a98c5f', pale: '#efe2c4', gold: '#c4933a', steel: '#aab4b6', dark: '#2c2118', eye: '#241a12', cloth: '#c3ab7d', chip: '#e6d7b4' },
  { body: '#8d2a22', shade: '#571713', pale: '#b24a39', gold: '#b98a35', steel: '#8d979b', dark: '#1d0a08', eye: '#f1dfb8', cloth: '#6f1d18', chip: '#a13327' },
];
const METAL = { gold: 1, steel: 1 };

const D = Math.PI / 180;
class Joint {
  constructor(name, parent, pos) { this.name = name; this.parent = parent; this.pos = pos; this.parts = []; }
  add(geo, col, p = [0, 0, 0], r = [0, 0, 0], s = 1) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0] * D, r[1] * D, r[2] * D)), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
    const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(m);
    if (m.determinant() < 0) { const a = g.attributes; for (const k of ['position', 'normal']) { const x = a[k].array; for (let i = 0; i < x.length; i += 9) for (let j = 0; j < 3; j++) { const t = x[i + 3 + j]; x[i + 3 + j] = x[i + 6 + j]; x[i + 6 + j] = t; } } }
    this.parts.push([g, col]); return this;
  }
  bake(team) {
    if (!this.parts.length) return null;
    const out = this.parts.map(([g, col]) => {
      const n = g.attributes.position.count, c = new THREE.Color(TEAM[team][col]), ca = new Float32Array(n * 3), ma = new Float32Array(n).fill(METAL[col] || 0);
      for (let i = 0; i < n; i++) ca.set([c.r, c.g, c.b], i * 3);
      const h = new THREE.BufferGeometry();
      h.setAttribute('position', g.attributes.position); h.setAttribute('normal', g.attributes.normal);
      h.setAttribute('color', new THREE.BufferAttribute(ca, 3)); h.setAttribute('aMetal', new THREE.BufferAttribute(ma, 1));
      return h;
    });
    const g = mergeGeometries(out); g.computeBoundingSphere(); return g;
  }
}

// ---------- parts ----------
function face(j, y, r, o = {}) {
  j.add(sph(r, 20, 16), 'pale', [0, y, 0], [0, 0, 0], [0.92, 1.12, 0.95]);
  j.add(cone(r * 0.2, r * 0.62, 8), 'pale', [0, y - r * 0.02, r * 0.95], [-14, 0, 0]);
  for (const s of [-1, 1]) {
    // The wide, startled eyes of old walrus-ivory chessmen.
    j.add(sph(r * 0.23, 10, 8), 'pale', [s * r * 0.38, y + r * 0.2, r * 0.8]);
    j.add(sph(r * 0.12, 8, 6), 'eye', [s * r * 0.38, y + r * 0.2, r * 0.97]);
    j.add(box(r * 0.5, r * 0.11, r * 0.16), 'shade', [s * r * 0.4, y + r * 0.5, r * 0.84], [0, 0, s * (o.brow ?? -12)]);
    if (o.ears !== false) j.add(sph(r * 0.2, 8, 6), 'pale', [s * r * 0.95, y, 0], [0, 0, 0], [0.5, 1, 0.8]);
  }
  j.add(box(r * 0.46, r * 0.1, r * 0.1), 'dark', [0, y - r * 0.52, r * 0.83]);
  if (o.beard) {
    j.add(lathe([[0, -o.beard], [r * 0.3, -o.beard * 0.8], [r * 0.66, -r * 0.1], [r * 0.78, r * 0.35], [r * 0.6, r * 0.5]], 14), 'shade', [0, y - r * 0.72, r * 0.36], [-8, 0, 0], [1, 1, 0.75]);
    for (let i = -2; i <= 2; i++) j.add(caps(r * 0.09, o.beard * 0.55), 'body', [i * r * 0.24, y - r * 0.9 - o.beard * 0.3, r * 0.82 - Math.abs(i) * r * 0.1], [-10, 0, i * 7]);
  }
  if (o.tache) for (const s of [-1, 1]) j.add(caps(r * 0.12, r * 0.42), 'shade', [s * r * 0.3, y - r * 0.36, r * 0.9], [0, 0, s * 66]);
}
const arm = (j, r, l, col = 'body') => j.add(caps(r, l), col, [0, -l / 2, 0]).add(sph(r * 1.35, 10, 8), 'shade', [0, 0, 0]);
const hand = (j, r, l) => j.add(caps(r, l - 0.02), 'body', [0, -l / 2, 0]).add(cyl(r * 1.25, r * 1.4, l * 0.42, 10), 'gold', [0, -l * 0.5, 0]).add(sph(r * 1.35, 10, 8), 'pale', [0, -l, 0]);
const leg = (j, r, l) => j.add(caps(r, l), 'shade', [0, -l / 2, 0]);
const shin = (j, r, l) => j.add(caps(r, l - 0.02), 'body', [0, -l / 2, 0]).add(box(r * 2.3, 0.04, r * 3.8, 0.016), 'dark', [0, -l + 0.005, r * 0.9]);

const swordParts = (j, len, w = 0.028, col = 'steel') => j
  .add(blade(len, w, 0.009), col, [0, 0.05, 0]).add(box(w * 6.4, 0.022, 0.026), 'gold', [0, 0.045, 0])
  .add(cyl(0.012, 0.012, 0.1, 8), 'dark', [0, -0.005, 0]).add(sph(0.022, 10, 8), 'gold', [0, -0.06, 0]);

const spearParts = (j, up, down, tip = 0.15) => j
  .add(cyl(0.011, 0.012, up + down, 8), 'dark', [0, (up - down) / 2, 0])
  .add(blade(tip, 0.03, 0.01, 0.62), 'steel', [0, up - 0.01, 0]).add(cyl(0.017, 0.014, 0.05, 8), 'gold', [0, up - 0.01, 0]);

function base(j, r = 0.36) {
  j.add(lathe([[0, 0], [r, 0], [r, 0.022], [r * 0.95, 0.034], [r * 0.9, 0.05], [0, 0.05]], 40), 'shade');
  j.add(tor(r * 0.955, 0.0075, 44), 'gold', [0, 0.034, 0], [90, 0, 0]);
}

// Shared human skeleton. o: hip, scale handled by caller.
function human(J, o) {
  const { hip, sw = 0.15, up = 0.13, fo = 0.13, ar = 0.032 } = o;
  const root = o.parent || 'body';
  J('hips', root, o.hipsAt || [0, hip, 0]);
  const t = J('torso', 'hips', [0, 0, 0]);
  const w = o.waist || 0.115, c = o.chest || 0.15;
  t.add(lathe([[0, -0.03], [w, -0.03], [w * 0.98, 0.04], [c, 0.18], [c * 0.94, 0.25], [c * 0.55, 0.3], [0.045, 0.325], [0, 0.33]], 24), 'body', [0, 0, 0], [0, 0, 0], [1, 1, 0.8]);
  t.add(tor(w * 1.02, 0.014, 28), 'gold', [0, 0.01, 0], [90, 0, 0], [1, 0.82, 1]);
  J('head', 'torso', [0, 0.315, 0]);
  J('armR', 'torso', [-sw, 0.245, 0]); J('foreR', 'armR', [0, -up, 0]); J('weapon', 'foreR', [0, -fo, 0]);
  J('armL', 'torso', [sw, 0.245, 0]); J('foreL', 'armL', [0, -up, 0]); J('off', 'foreL', [0, -fo, 0]);
  arm(J.armR, ar, up); arm(J.armL, ar, up); hand(J.foreR, ar * 0.9, fo); hand(J.foreL, ar * 0.9, fo);
  if (o.legs) {
    const l = hip / 2;
    J('legL', 'hips', [0.062, 0, 0]); J('shinL', 'legL', [0, -l, 0]); J('legR', 'hips', [-0.062, 0, 0]); J('shinR', 'legR', [0, -l, 0]);
    for (const s of ['L', 'R']) { leg(J['leg' + s], 0.042, l); shin(J['shin' + s], 0.036, l); }
  }
  return t;
}

const BUILD = {
  p(J) {
    const t = human(J, { hip: 0.27, legs: true });
    t.add(robe([[0.115, 0.02], [0.13, -0.05], [0.155, -0.13]], 10, 0.05), 'cloth', [0, 0, 0], [0, 0, 0], [1, 1, 0.86]);
    for (let i = 0; i < 3; i++) t.add(tor(0.128 + i * 0.012, 0.006, 26), 'shade', [0, 0.075 + i * 0.045, 0], [90, 0, 0], [1, 0.8, 1]);
    const h = J.head; face(h, 0.1, 0.098, { tache: true, ears: false });
    h.add(lathe([[0.112, 0], [0.108, 0.04], [0.082, 0.1], [0.04, 0.15], [0, 0.185]], 20), 'steel', [0, 0.125, -0.005]);
    h.add(tor(0.111, 0.011, 26), 'gold', [0, 0.128, -0.005], [90, 0, 0]);
    h.add(box(0.024, 0.09, 0.018), 'steel', [0, 0.1, 0.111]);
    spearParts(J.weapon, 0.5, 0.34);
    const s = J.off;
    s.add(lathe([[0, 0.022], [0.06, 0.018], [0.135, 0], [0.135, -0.012], [0, 0.004]], 26), 'cloth', [0.035, 0.05, 0], [0, 0, -90]);
    s.add(tor(0.134, 0.009, 30), 'gold', [0.035, 0.05, 0], [0, 90, 0]).add(sph(0.034, 12, 8), 'steel', [0.055, 0.05, 0], [0, 0, 0], [0.7, 1, 1]);
    for (let i = 0; i < 4; i++) s.add(box(0.008, 0.2, 0.014), 'shade', [0.049, 0.05, 0], [i * 45, 0, 0]);
  },

  r(J) {
    J('hips', 'body', [0, 0.12, 0]);
    const t = J('torso', 'hips', [0, 0, 0]);
    t.add(cyl(0.225, 0.285, 0.56, 10), 'body', [0, 0.28, 0], [0, 18, 0]);
    t.add(cyl(0.3, 0.305, 0.06, 10), 'shade', [0, 0.02, 0], [0, 18, 0]);
    // courses of blocks
    for (let k = 0; k < 5; k++) for (let i = 0; i < 10; i++) {
      if ((i * 7 + k * 5) % 4 === 0) continue;
      const a = ((i + (k % 2) * 0.5) * 36 + 18) * D, r = 0.277 - k * 0.0115;
      if (k < 3 && Math.cos(a) > 0.78) continue;
      t.add(box(0.125 - k * 0.004, 0.082, 0.035, 0.012), (i + k) % 3 ? 'body' : 'cloth', [Math.sin(a) * r, 0.1 + k * 0.098, Math.cos(a) * r], [0, a / D, 0]);
    }
    // portcullis mouth
    t.add(box(0.17, 0.2, 0.03, 0.01), 'dark', [0, 0.155, 0.262], [-6, 0, 0]).add(cyl(0.085, 0.085, 0.03, 18), 'dark', [0, 0.255, 0.252], [84, 0, 0]);
    for (let i = -2; i <= 2; i++) t.add(cyl(0.007, 0.007, 0.26, 6), 'steel', [i * 0.034, 0.18, 0.277], [-6, 0, 0]);
    for (let i = 0; i < 3; i++) t.add(cyl(0.006, 0.006, 0.17, 6), 'steel', [0, 0.1 + i * 0.07, 0.284 - i * 0.007], [0, 0, 90]);
    const h = J('head', 'torso', [0, 0.56, 0]);
    h.add(lathe([[0, 0], [0.23, 0], [0.29, 0.07], [0.295, 0.16], [0.235, 0.16], [0.225, 0.1], [0, 0.1]], 10), 'body', [0, 0, 0], [0, 18, 0]);
    for (let i = 0; i < 5; i++) { const a = i * 72 * D; h.add(box(0.17, 0.12, 0.075, 0.014), 'pale', [Math.sin(a) * 0.255, 0.2, Math.cos(a) * 0.255], [0, a / D, 0]); }
    h.add(tor(0.288, 0.012, 30), 'gold', [0, 0.078, 0], [90, 0, 0]);
    for (const s of [-1, 1]) h.add(box(0.075, 0.032, 0.05, 0.008), 'dark', [s * 0.075, -0.045, 0.215], [0, s * 18, s * -14]).add(sph(0.017, 10, 8), 'gold', [s * 0.075, -0.046, 0.243]);
    J('armR', 'torso', [-0.29, 0.43, 0]); J('foreR', 'armR', [0, -0.2, 0]); J('weapon', 'foreR', [0, -0.18, 0]);
    J('armL', 'torso', [0.29, 0.43, 0]); J('foreL', 'armL', [0, -0.2, 0]); J('off', 'foreL', [0, -0.18, 0]);
    for (const s of ['R', 'L']) {
      J['arm' + s].add(sph(0.075, 10, 8), 'shade').add(box(0.095, 0.17, 0.1, 0.02), 'cloth', [0, -0.1, 0]);
      J['fore' + s].add(box(0.115, 0.15, 0.12, 0.024), 'body', [0, -0.075, 0]).add(box(0.125, 0.03, 0.13), 'gold', [0, -0.06, 0]);
      J['fore' + s].add(box(0.15, 0.13, 0.15, 0.03), 'pale', [0, -0.19, 0]);
      for (let i = 0; i < 3; i++) J['fore' + s].add(box(0.042, 0.045, 0.03, 0.01), 'shade', [-0.046 + i * 0.046, -0.225, 0.07]);
    }
    J('legL', 'hips', [0.12, 0.02, 0]); J('shinL', 'legL', [0, -0.05, 0]); J('legR', 'hips', [-0.12, 0.02, 0]); J('shinR', 'legR', [0, -0.05, 0]);
    for (const s of ['L', 'R']) { J['leg' + s].add(cyl(0.085, 0.09, 0.09, 8), 'shade', [0, -0.03, 0]); J['shin' + s].add(box(0.17, 0.08, 0.22, 0.025), 'body', [0, -0.055, 0.03]); }
  },

  n(J) {
    const PZ = -0.2; // rearing pivot
    const H = J('horse', 'body', [0, 0.4, PZ]), at = (x, y, z) => [x, y - 0.4, z - PZ];
    H.add(caps(0.125, 0.3), 'body', at(0, 0.44, 0), [90, 0, 0], [0.95, 1, 1.08]);
    H.add(sph(0.145, 16, 12), 'body', at(0, 0.45, -0.17), [0, 0, 0], [0.95, 1, 1]).add(sph(0.14, 16, 12), 'body', at(0, 0.45, 0.17), [0, 0, 0], [0.9, 1.05, 1]);
    H.add(robe([[0.142, 0.03], [0.165, -0.06], [0.185, -0.17]], 14, 0.05), 'cloth', at(0, 0.47, 0), [0, 0, 0], [0.98, 1, 1.75]);
    H.add(tor(0.185, 0.008, 40), 'gold', at(0, 0.305, 0), [90, 0, 0], [0.98, 1.75, 1]);
    H.add(box(0.2, 0.05, 0.22, 0.02), 'shade', at(0, 0.585, -0.02)).add(box(0.17, 0.09, 0.035, 0.015), 'gold', at(0, 0.625, -0.12), [-10, 0, 0]);
    const N = J('neck', 'horse', at(0, 0.5, 0.21));
    N.add(cyl(0.068, 0.118, 0.32, 14), 'body', [0, 0.12, 0.055], [26, 0, 0], [0.8, 1, 1.15]);
    for (let i = 0; i < 6; i++) N.add(sph(0.038, 8, 6), 'shade', [0, 0.02 + i * 0.056, -0.052 + i * 0.027], [0, 0, 0], [0.55, 1.1, 1]);
    const h = J('mask', 'neck', [0, 0.27, 0.135]);
    h.add(cyl(0.042, 0.075, 0.25, 12), 'body', [0, -0.03, 0.095], [116, 0, 0], [0.82, 1, 1]).add(sph(0.074, 14, 10), 'body', [0, 0.015, 0.005], [0, 0, 0], [0.85, 1, 1]);
    h.add(sph(0.047, 12, 8), 'pale', [0, -0.088, 0.2], [0, 0, 0], [0.86, 0.9, 1]).add(box(0.07, 0.012, 0.19, 0.005), 'steel', [0, 0.018, 0.11], [25, 0, 0]);
    for (const s of [-1, 1]) h.add(cone(0.02, 0.085, 8), 'body', [s * 0.036, 0.1, -0.015], [-8, 0, s * -12]).add(sph(0.016, 8, 6), 'eye', [s * 0.058, 0.01, 0.055]).add(sph(0.009, 6, 5), 'dark', [s * 0.024, -0.075, 0.24]);
    h.add(tor(0.058, 0.006, 20), 'gold', [0, -0.045, 0.13], [26, 0, 0]);
    const T = J('tail', 'horse', at(0, 0.5, -0.31)); T.add(lathe([[0, 0.02], [0.03, 0], [0.045, -0.12], [0.03, -0.26], [0, -0.32]], 10), 'shade', [0, 0, 0], [12, 0, 0]);
    const L = (n, x, z) => {
      J(n, 'horse', at(x, 0.4, z)).add(caps(0.043, 0.13), 'body', [0, -0.09, 0]);
      J(n + 'k', n, [0, -0.19, 0]).add(caps(0.027, 0.15), 'body', [0, -0.09, 0]).add(cyl(0.034, 0.044, 0.05, 10), 'dark', [0, -0.185, 0.004]);
    };
    L('fl', 0.072, 0.18); L('fr', -0.072, 0.18); L('bl', 0.072, -0.2); L('br', -0.072, -0.2);
    const t = human(J, { hip: 0, parent: 'horse', hipsAt: at(0, 0.625, -0.02), waist: 0.09, chest: 0.12, sw: 0.125, up: 0.11, fo: 0.11, ar: 0.028 });
    J('legL', 'hips', [0.075, 0, 0.02]); J('legR', 'hips', [-0.075, 0, 0.02]);
    for (const [n, s] of [['legL', 1], ['legR', -1]]) J[n].add(caps(0.04, 0.12), 'shade', [s * 0.04, -0.045, 0.05], [-50, 0, s * 38]).add(caps(0.032, 0.13), 'steel', [s * 0.09, -0.15, 0.09], [6, 0, 0]).add(box(0.05, 0.03, 0.1, 0.012), 'dark', [s * 0.09, -0.235, 0.115]);
    t.add(lathe([[0.1, -0.02], [0.115, 0.1], [0.126, 0.19], [0.1, 0.25]], 22), 'steel', [0, 0, 0.004], [0, 0, 0], [1, 1, 0.84]);
    const k = J.head;
    k.add(lathe([[0, -0.01], [0.075, 0], [0.086, 0.06], [0.086, 0.13], [0.06, 0.185], [0, 0.205]], 18), 'steel', [0, 0.01, 0]);
    k.add(box(0.12, 0.018, 0.03, 0.005), 'dark', [0, 0.115, 0.073]).add(box(0.018, 0.13, 0.02, 0.005), 'gold', [0, 0.08, 0.084]);
    for (let i = 0; i < 5; i++) k.add(sph(0.03, 8, 6), 'pale', [0, 0.225 + Math.sin(i * 0.7) * 0.022, 0.05 - i * 0.034], [0, 0, 0], [0.6, 1, 1]);
    const W = J.weapon; W.add(cyl(0.009, 0.02, 0.86, 10), 'pale', [0, 0.27, 0]).add(cone(0.045, 0.07, 14), 'gold', [0, 0.05, 0], [180, 0, 0]).add(blade(0.13, 0.024, 0.012, 0.7), 'steel', [0, 0.69, 0]);
    const s = J.off, sh = new THREE.Shape(); sh.moveTo(0, -0.19); sh.quadraticCurveTo(0.1, -0.04, 0.095, 0.07); sh.quadraticCurveTo(0, 0.12, -0.095, 0.07); sh.quadraticCurveTo(-0.1, -0.04, 0, -0.19);
    const sg = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 10 });
    s.add(sg, 'cloth', [0.03, 0.04, 0], [0, 90, 0]).add(box(0.012, 0.22, 0.02, 0.004), 'gold', [0.052, 0.02, 0]).add(box(0.012, 0.02, 0.15, 0.004), 'gold', [0.052, 0.06, 0]);
  },

  b(J) {
    const t = human(J, { hip: 0.42, waist: 0.105, chest: 0.13, sw: 0.13, up: 0.14, fo: 0.14 });
    J.hips.add(robe([[0.108, 0.03], [0.13, -0.08], [0.165, -0.24], [0.21, -0.37]], 9, 0.09), 'body').add(cyl(0.2, 0.2, 0.006, 24), 'dark', [0, -0.362, 0]);
    J.hips.add(robe([[0.112, 0.02], [0.142, -0.1], [0.176, -0.25]], 9, 0.09), 'cloth', [0, 0.002, 0], [0, 20, 0], [1.02, 1, 1.02]);
    t.add(robe([[0.05, 0.31], [0.12, 0.27], [0.185, 0.16], [0.21, 0.06]], 8, 0.05), 'cloth', [0, 0, 0], [0, 0, 0], [1, 1, 0.9]);
    t.add(box(0.05, 0.26, 0.014), 'gold', [0, 0.13, 0.168], [-18, 0, 0]).add(box(0.036, 0.36, 0.012), 'gold', [0, -0.18, 0.166], [-11, 0, 0]);
    const h = J.head; face(h, 0.1, 0.095, { beard: 0.1 });
    const s = new THREE.Shape(); s.moveTo(-0.092, 0); s.quadraticCurveTo(-0.125, 0.12, 0, 0.29); s.quadraticCurveTo(0.125, 0.12, 0.092, 0); s.closePath();
    const m = new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 12 });
    h.add(m, 'pale', [0, 0.155, 0.035], [-10, 0, 0]).add(m, 'body', [0, 0.155, -0.075], [10, 0, 0]);
    h.add(lathe([[0.1, 0], [0.104, 0.025], [0.1, 0.05], [0.06, 0.09]], 22), 'gold', [0, 0.14, 0]);
    h.add(box(0.02, 0.15, 0.012, 0.004), 'gold', [0, 0.28, 0.086], [-10, 0, 0]).add(box(0.09, 0.02, 0.012, 0.004), 'gold', [0, 0.3, 0.084], [-10, 0, 0]);
    const W = J.weapon; W.add(cyl(0.012, 0.012, 0.96, 8), 'dark', [0, 0.06, 0]).add(tor(0.062, 0.013, 24, Math.PI * 1.55), 'gold', [0, 0.59, 0.03], [0, 90, 0]).add(sph(0.024, 10, 8), 'gold', [0, 0.545, 0]).add(sph(0.022, 10, 8), 'pale', [0, 0.59, 0.03]);
  },

  q(J) {
    const t = human(J, { hip: 0.5, waist: 0.078, chest: 0.112, sw: 0.115, up: 0.15, fo: 0.14, ar: 0.026 });
    J.hips.add(robe([[0.08, 0.04], [0.105, -0.05], [0.14, -0.22], [0.235, -0.45]], 13, 0.11), 'body').add(cyl(0.218, 0.218, 0.006, 24), 'dark', [0, -0.44, 0]);
    J.hips.add(robe([[0.084, 0.03], [0.118, -0.08], [0.15, -0.23]], 13, 0.08), 'cloth', [0, 0, 0], [0, 12, 0]);
    J.hips.add(tor(0.222, 0.008, 52), 'gold', [0, -0.42, 0], [90, 0, 0]);
    for (const s of [-1, 1]) t.add(sph(0.05, 12, 8), 'gold', [s * 0.115, 0.255, 0], [0, 0, 0], [1, 0.72, 1]);
    t.add(lathe([[0.083, 0.02], [0.09, 0.1], [0.116, 0.19], [0.1, 0.235]], 22), 'steel', [0, 0, 0.004], [0, 0, 0], [1, 1, 0.84]);
    const h = J.head; face(h, 0.1, 0.086, { brow: 14 });
    h.add(sph(0.098, 18, 14), 'shade', [0, 0.115, -0.02], [0, 0, 0], [0.98, 1.05, 0.98]);
    h.add(lathe([[0.09, 0.02], [0.1, -0.08], [0.115, -0.2], [0.09, -0.3], [0.04, -0.33]], 16), 'cloth', [0, 0.1, -0.05], [6, 0, 0], [0.92, 1, 0.55]);
    h.add(lathe([[0.088, 0], [0.098, 0.03], [0.108, 0.07], [0.1, 0.07], [0.09, 0.03], [0.08, 0]], 24), 'gold', [0, 0.165, -0.01]);
    for (let i = 0; i < 9; i++) { const a = i * 40 * D; h.add(cone(0.017, i % 9 ? 0.105 : 0.15, 6), 'gold', [Math.sin(a) * 0.106, 0.27 + (i ? 0 : 0.02), Math.cos(a) * 0.106 - 0.01], [12 * Math.cos(a), 0, -12 * Math.sin(a)]).add(sph(0.0145, 8, 6), 'pale', [Math.sin(a) * 0.118, 0.325 + (i ? 0 : 0.04), Math.cos(a) * 0.118 - 0.01]); }
    swordParts(J.weapon, 0.46, 0.02); swordParts(J.off, 0.3, 0.018);
  },

  k(J) {
    const t = human(J, { hip: 0.5, waist: 0.125, chest: 0.165, sw: 0.165, up: 0.16, fo: 0.15, ar: 0.036 });
    J.hips.add(robe([[0.128, 0.03], [0.15, -0.1], [0.18, -0.28], [0.225, -0.45]], 8, 0.08), 'body').add(cyl(0.22, 0.22, 0.006, 24), 'dark', [0, -0.44, 0]);
    J.hips.add(robe([[0.12, 0.06], [0.175, -0.02], [0.2, -0.2], [0.245, -0.44]], 7, 0.07), 'cloth', [0, 0, -0.03], [0, 0, 0], [0.98, 1, 0.92]);
    t.add(robe([[0.06, 0.325], [0.16, 0.285], [0.205, 0.17], [0.2, 0.0]], 8, 0.04), 'cloth', [0, 0, -0.018], [0, 0, 0], [1, 1, 0.84]);
    t.add(box(0.13, 0.27, 0.05, 0.02), 'steel', [0, 0.13, 0.145], [-6, 0, 0]).add(box(0.022, 0.22, 0.02), 'gold', [0, 0.13, 0.175], [-6, 0, 0]).add(box(0.11, 0.022, 0.02), 'gold', [0, 0.18, 0.17], [-6, 0, 0]);
    for (let i = 0; i < 12; i++) { const a = i * 30 * D; t.add(sph(0.036, 8, 6), 'pale', [Math.sin(a) * 0.12, 0.3 - Math.cos(a) * 0.022, Math.cos(a) * 0.1]); }
    const h = J.head; face(h, 0.11, 0.105, { beard: 0.17, tache: true });
    h.add(sph(0.112, 18, 14), 'shade', [0, 0.125, -0.028]).add(lathe([[0.1, 0.02], [0.115, -0.1], [0.09, -0.17]], 14), 'shade', [0, 0.1, -0.045], [0, 0, 0], [0.95, 1, 0.6]);
    h.add(lathe([[0.104, 0], [0.108, 0.05], [0.122, 0.09], [0.112, 0.09], [0.098, 0.05], [0.095, 0]], 28), 'gold', [0, 0.185, -0.012]);
    for (let i = 0; i < 6; i++) { const a = i * 60 * D, x = Math.sin(a) * 0.116, z = Math.cos(a) * 0.116 - 0.012; h.add(box(0.05, 0.062, 0.016, 0.006), 'gold', [x, 0.292, z], [0, a / D, 45]).add(sph(0.012, 8, 6), 'dark', [Math.sin(a) * 0.118, 0.222, Math.cos(a) * 0.118 - 0.012]); }
    h.add(sph(0.098, 18, 10), 'cloth', [0, 0.245, -0.012], [0, 0, 0], [1, 0.75, 1]).add(box(0.026, 0.15, 0.026, 0.006), 'gold', [0, 0.38, -0.012]).add(box(0.1, 0.026, 0.026, 0.006), 'gold', [0, 0.395, -0.012]);
    swordParts(J.weapon, 0.66, 0.036);
  },
};
const SCALE = { p: 0.95, n: 0.98, b: 1.06, r: 1.12, q: 1.1, k: 1.13 };
export const HEIGHT = { p: 0.88, n: 1.18, b: 1.3, r: 1.05, q: 1.4, k: 1.5 };

// Rest poses. wp / op: world pitch of right / left weapon (0 up, 90 forward, 180 down).
const REST = {
  p: { ax: -12, az: 16, ae: -72, bx: -18, bz: 14, be: -62, wp: 4, op: 0 },
  n: { ax: -8, az: 14, ae: -78, bx: -25, bz: 12, be: -55, wp: 8, op: 0 },
  b: { ax: -22, az: 20, ae: -66, bx: -30, bz: 6, be: -80, wp: 2, op: 0 },
  r: { ax: -8, az: 7, ae: -14, bx: -8, bz: 7, be: -14, wp: 0, op: 0 },
  q: { ax: 8, az: 22, ae: -24, bx: 8, bz: 22, be: -24, wp: 158, op: 158 },
  k: { ax: -30, ay: 38, az: 4, ae: -52, bx: -30, by: 38, bz: 4, be: -52, wp: 178, op: 0 },
};
const KEYS = ['px', 'py', 'pz', 'y', 'z', 'x', 'tx', 'ty', 'tz', 'hx', 'hy', 'hz', 'ax', 'ay', 'az', 'ae', 'bx', 'by', 'bz', 'be', 'lx', 'lk', 'rx', 'rk', 'wp', 'wz', 'op', 'oz', 'hp', 'nk', 'fl', 'flk', 'fr', 'frk', 'bl', 'blk', 'br', 'brk', 'sx', 'sy', 'sz', 'spx', 'spz', 'sq'];

export const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
material.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aMetal; varying float vMetal; varying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMetal = aMetal; vObj = position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
    varying float vMetal; varying vec3 vObj;
    float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
    float n3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
    float grain = n3(vObj * vec3(46., 13., 46.)) * .6 + n3(vObj * vec3(150., 40., 150.)) * .4;
    diffuseColor.rgb *= mix(mix(.74, 1.12, grain), 1., vMetal * .7);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness + (grain - .5) * .25, .34, vMetal);')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMetal * .92;');
};

const cache = {};
function template(type, team) {
  const key = type + team; if (cache[key]) return cache[key];
  const list = [], J = (n, par, pos) => { const j = new Joint(n, par, pos); J[n] = j; list.push(j); return j; };
  J('base', null, [0, 0, 0]); base(J.base, type === 'n' ? 0.4 : type === 'r' ? 0.39 : type === 'p' ? 0.31 : 0.355);
  J('body', null, [0, 0.05, 0]);
  BUILD[type](J);
  return (cache[key] = list.map((j) => ({ name: j.name, parent: j.parent, pos: j.pos, geo: j.bake(team) })));
}

export class Figure {
  constructor(type, team) {
    this.type = type; this.team = team; this.home = team ? 0 : Math.PI;
    this.root = new THREE.Group(); this.root.scale.setScalar(SCALE[type]); this.root.userData.fig = this;
    this.j = {};
    for (const t of template(type, team)) {
      const g = t.geo ? new THREE.Mesh(t.geo, material) : new THREE.Group();
      if (t.geo) { g.castShadow = true; g.receiveShadow = true; }
      g.position.set(...t.pos); g.userData.rest = t.pos; this.j[t.name] = g;
      (t.parent ? this.j[t.parent] : this.root).add(g);
    }
    for (const n of ['armR', 'armL']) this.j[n].rotation.order = 'YZX';
    this.j.torso.rotation.order = 'YXZ'; this.j.body.rotation.order = 'YXZ';
    this.rest = REST[type]; this.pose = {}; for (const k of KEYS) this.pose[k] = this.rest[k] || 0;
    this.walk = 0; this.stride = 0; this.seed = Math.random() * 10; this.alive = 1; this.root.rotation.y = this.home;
    this.update(0);
  }
  get pos() { return this.root.position; }
  get human() { return this.type !== 'r' && this.type !== 'n'; }

  // Swap a joint for an empty one so physics can own the mesh.
  cut(n) { const m = this.j[n]; m.updateWorldMatrix(true, true); const g = new THREE.Group(); g.userData = m.userData; this.j[n] = g; return m; }

  update(t) {
    if (this.dead) return;
    const p = this.pose, j = this.j, D2 = D, a = this.alive, br = Math.sin(t * 1.7 + this.seed) * a, sw = Math.sin(t * 0.6 + this.seed * 2) * a;
    const w = this.walk, s = Math.sin(this.stride), c = Math.cos(this.stride);
    const robed = this.type === 'b' || this.type === 'q' || this.type === 'k', rook = this.type === 'r', horse = this.type === 'n';
    const b = j.body;
    b.position.set(p.x, 0.05 + p.y + (horse ? Math.abs(s) * 0.07 : Math.abs(s) * (rook ? 0.05 : 0.028)) * w, p.z);
    b.rotation.set(p.px * D2, p.py * D2, (p.pz + (rook ? s * 7 : robed ? s * 2.2 : 0) * w) * D2);
    b.scale.set(1 + p.sq * 0.75, 1 - p.sq, 1 + p.sq * 0.75);
    const tx = p.tx + (horse ? -c * 6 * w + 4 * w : 6 * w);
    j.torso.rotation.set((tx + br * 0.5) * D2, (p.ty + s * 6 * w * (horse ? 0 : 1)) * D2, p.tz * D2);
    j.head.rotation.set((p.hx + br * 0.8 - 3 * w) * D2, (p.hy + sw * (rook ? 3 : 9) * (1 - w)) * D2, p.hz * D2);
    const swing = horse ? 0 : rook ? 26 : robed ? 6 : 14, ax = p.ax + s * swing * w + br * 0.8, bx = p.bx - s * swing * w - br * 0.8;
    j.armR.rotation.set(ax * D2, p.ay * D2, -p.az * D2); j.foreR.rotation.set(p.ae * D2, 0, 0);
    j.armL.rotation.set(bx * D2, -p.by * D2, p.bz * D2); j.foreL.rotation.set(p.be * D2, 0, 0);
    j.weapon.rotation.set((p.wp - tx - ax - p.ae) * D2, 0, p.wz * D2);
    if (this.type === 'q') j.off.rotation.set((p.op - tx - bx - p.be) * D2, 0, p.oz * D2);
    if (horse) {
      const hp = p.hp - s * 5 * w; j.horse.rotation.x = hp * D2;
      j.neck.rotation.x = (p.nk + c * 9 * w + br * 1.5) * D2; j.tail.rotation.x = (14 + sw * 8 + 42 * w) * D2; j.tail.rotation.z = sw * 8 * D2;
      const leg = (n, ph, b0) => { const q = Math.sin(this.stride + ph); j[n].rotation.x = (p[n] - q * 40 * w + b0) * D2; j[n + 'k'].rotation.x = (p[n + 'k'] + Math.max(0, Math.cos(this.stride + ph)) * 62 * w) * D2; };
      leg('fl', 0, 0); leg('fr', 0.7, 0); leg('bl', 2.6, -hp); leg('br', 3.2, -hp);
      if (!this.thrown) { const r = j.hips.userData.rest; j.hips.position.set(r[0] + p.sx, r[1] + p.sy, r[2] + p.sz); j.hips.rotation.set((p.spx - hp * 0.7) * D2, 0, p.spz * D2); }
    } else if (!robed) {
      const A = rook ? 24 : 36;
      j.legL.rotation.x = (p.lx - s * A * w) * D2; j.legR.rotation.x = (p.rx + s * A * w) * D2;
      j.shinL.rotation.x = (p.lk + (rook ? 0 : Math.max(0, c) * 50 * w)) * D2; j.shinR.rotation.x = (p.rk + (rook ? 0 : Math.max(0, -c) * 50 * w)) * D2;
    }
  }
}
