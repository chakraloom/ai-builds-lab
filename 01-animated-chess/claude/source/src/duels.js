// Choreography. Every attacker has its own way of killing; every victim its own way of dying.
import * as THREE from 'three';
import { ease, World } from './world.js';
import { sfx } from './sound.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z), D = Math.PI / 180;
const yawOf = (d) => Math.atan2(d.x, d.z);
const SPEED = { p: 1.9, n: 4.2, b: 2, r: 1.5, q: 2.3, k: 1.5 };

export class Director {
  constructor(world, fx) { this.w = world; this.fx = fx; this.c = world.clock; this.camera = true; this.figs = () => []; }

  // ---------- body language ----------
  pose(f, to, dur = 0.3, e = ease.io) { const a = {}, p = f.pose; for (const k in to) a[k] = p[k]; const id = (f.pid = (f.pid || 0) + 1); f.own ||= {}; for (const k in to) f.own[k] = id; return this.c.tween(dur, (t) => { for (const k in to) if (f.own[k] === id) p[k] = a[k] + (to[k] - a[k]) * t; }, e); }
  relax(f, dur = 0.35) { const t = {}; for (const k in f.pose) t[k] = f.rest[k] || 0; return this.pose(f, t, dur); }
  turn(f, yaw, dur = 0.2) { const a = f.root.rotation.y; let d = (yaw - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return Math.abs(d) < 0.01 ? Promise.resolve() : this.c.tween(dur, (k) => (f.root.rotation.y = a + d * k)); }
  slide(f, to, dur, e = ease.io) { const a = f.pos.clone(); return this.c.tween(dur, (k) => { f.pos.x = a.x + (to.x - a.x) * k; f.pos.z = a.z + (to.z - a.z) * k; }, e); }
  async walk(f, to, { speed = SPEED[f.type], max = 1.15, hop = 0 } = {}) {
    const a = f.pos.clone(), L = a.distanceTo(to); if (L < 0.02) return; const dur = Math.min(max, Math.max(0.28, L / speed));
    const rate = f.type === 'n' ? 5.2 : f.type === 'r' ? 6.6 : 11; let foot = Math.floor(f.stride / Math.PI), last = 0;
    await this.c.tween(dur, (k) => {
      const e = ease.io(k); f.pos.lerpVectors(a, to, e); f.pos.y = hop * Math.sin(Math.PI * k); f.stride += (e - last) * L * rate; last = e; f.walk = Math.min(1, Math.sin(Math.PI * k) * 2.2);
      if (hop) f.pose.hp = -26 * Math.cos(Math.PI * k) * Math.min(1, Math.sin(Math.PI * k) * 3);
      const n = Math.floor(f.stride / Math.PI); if (n !== foot && !hop) { foot = n; sfx(f.type === 'n' ? 'hoof' : f.type === 'r' ? 'stomp' : 'step'); if (f.type === 'r') { this.w.shake = Math.max(this.w.shake, 0.03); this.fx.dust(v3(f.pos.x, 0.03, f.pos.z), 2, '#d9d3bd', 0.6, 0.3, 0.15); } }
    }, ease.lin);
    f.walk = 0; f.pos.y = 0; if (hop) { f.pose.hp = 0; sfx('hoof'); this.fx.dust(v3(to.x, 0.03, to.z), 4, '#d9d3bd', 0.7); }
  }
  async slow(rate, dur) { this.c.rate = rate; await this.c.wait(dur * rate); this.c.rate = 1; }
  hit(at, V, pow = 1) { this.fx.chip(at, V.team, Math.round(20 * pow), pow, 0.9); this.w.shake = Math.max(this.w.shake, 0.09 * pow); }
  clash(at, pow = 1) { sfx('clash'); this.fx.spark(at, 18, '#ffd992', pow); this.w.shake = Math.max(this.w.shake, 0.05); }

  // ---------- ordinary moves ----------
  async travel(f, sq) {
    const to = World.at(sq), d = to.clone().sub(f.pos); if (d.length() < 0.02) return;
    await this.turn(f, yawOf(d), 0.14);
    if (f.type === 'n') { this.pose(f, { fl: -40, flk: 70, fr: -50, frk: 80 }, 0.2).then(() => this.pose(f, { fl: 0, flk: 0, fr: 0, frk: 0 }, 0.3)); await this.walk(f, to, { hop: 0.95, speed: 3.6 }); } else await this.walk(f, to);
    sfx('set'); await this.turn(f, f.home, 0.18);
  }
  async castle(k, kt, r, rt) {
    await this.travel(k, kt); const a = r.pos.clone(), b = World.at(rt); sfx('whoosh');
    await this.pose(r, { sq: 0.14 }, 0.12); this.pose(r, { sq: -0.08 }, 0.15);
    await this.c.tween(0.5, (t) => { r.pos.lerpVectors(a, b, t); r.pos.y = Math.sin(Math.PI * t) * 1.9; }, ease.lin);
    r.pos.y = 0; sfx('smash'); this.w.shake = 0.12; this.fx.ring(b, '#ffe2a0', 0.9); this.fx.dust(b, 8); await this.pose(r, { sq: 0.2 }, 0.07); await this.pose(r, { sq: 0 }, 0.2, ease.back);
  }
  async promote(old, neu, add, remove) {
    const at = old.pos.clone(); sfx('holy'); const p = this.fx.pillar(at, '#ffd98a', 1.7, 0.42); this.pose(old, { ax: -170, ae: 0, wp: 0, hx: -25 }, 0.4); await this.c.tween(0.6, (k) => (old.pos.y = k * 0.35));
    this.fx.flash(at, '#fff0c0', 14, 0.5); this.fx.chip(v3(at.x, 0.7, at.z), old.team, 30, 0.8); remove(old); neu.pos.copy(at); neu.root.rotation.y = neu.home; add(neu); const s = neu.root.scale.x;
    await this.c.tween(0.55, (k) => { neu.root.scale.setScalar(s * Math.max(0.01, k)); neu.pos.y = 0.35 * (1 - k); }, ease.back); neu.root.scale.setScalar(s); neu.pos.y = 0; sfx('drum'); await p;
  }

  // ---------- staging ----------
  frame(A, V) {
    const o = V.pos.clone(), d = o.clone().sub(A.pos).setY(0).normalize(), s = v3(d.z, 0, -d.x), asp = this.w.camera.aspect, far = Math.max(1, (1.25 / asp) ** 0.8) * 1.05;
    const pt = (sd, al, sv, h) => o.clone().addScaledVector(d, al).addScaledVector(s, sv * sd).setY(h);
    const others = this.figs().filter((f) => f !== A && f !== V), a0 = A.pos.clone();
    const seg = (p, a, b) => { const ab = b.clone().sub(a).setY(0), t = Math.max(0, Math.min(1, p.clone().sub(a).setY(0).dot(ab) / ab.lengthSq())); return Math.hypot(p.x - a.x - ab.x * t, p.z - a.z - ab.z * t); };
    // Clear everything between the fighters and any spot the camera will use.
    const inWay = (sd) => { const cams = [[-0.5, 2.9], [0.1, 3.3], [-0.45, 1.9], [-1.4, 2.2]].map(([al, sv]) => pt(sd, al, sv * far, 0)), aims = [pt(sd, -0.95, 0, 0), o, pt(sd, 0.5, 0, 0)]; return others.filter((f) => seg(f.pos, a0, pt(sd, 1.25, 0, 0)) < 0.72 || cams.some((c) => aims.some((t) => seg(f.pos, c, t) < (f.type === 'n' ? 0.68 : 0.56)))); };
    const n1 = inWay(1), n2 = inWay(-1), near = (sd) => pt(sd, 0, 3, 1).distanceTo(this.w.camera.position); const sd = n1.length - n2.length + (near(1) - near(-1)) * 0.25 < 0 ? 1 : -1;
    const shot = (al, sv, h, tal, th, dur, e) => { if (!this.camera) return Promise.resolve(); this.w.cine = true; return this.w.moveCam(pt(sd, al, sv * far, h * (0.5 + far * 0.5)), pt(sd, tal, 0, th), dur, e); };
    return { o, d, s: s.clone().multiplyScalar(sd), sd, yaw: yawOf(d), shot, pt: (al, sv, h) => pt(sd, al, sv, h), tuck: this.camera ? (sd > 0 ? n1 : n2) : others.filter((f) => seg(f.pos, pt(sd, -1, 0, 0), pt(sd, 1, 0, 0)) < 0.62) };
  }
  sink(list, down) { if (!list.length) return Promise.resolve(); sfx('grind'); return Promise.all(list.map((f, i) => this.c.wait(i * 0.02).then(() => this.c.tween(0.38, (k) => { f.pos.y = down ? -2.1 * k : -2.1 * (1 - k); f.root.visible = f.pos.y > -2.05; }, down ? ease.in : ease.out)))); }

  async duel(A, V, sq, variant = 0) {
    const F = this.frame(A, V); this.w.orbit.enabled = false; if (this.camera) document.body.classList.add('cine');
    const back = F.yaw + Math.PI; sfx('drum');
    F.shot(-0.75, 3.3, 1.35, -0.42, 0.55, 0.65); await Promise.all([this.sink(F.tuck, true), this.turn(A, F.yaw, 0.35), this.turn(V, back, 0.45)]);
    await this[A.type](A, V, F, variant);
    A.pos.y = 0; this.relax(A, 0.4); await this.c.wait(0.25);
    if (this.camera) this.w.goHome(); document.body.classList.remove('cine');
    const to = World.at(sq), d = to.clone().sub(A.pos).setY(0); await Promise.all([this.sink(F.tuck, false), d.length() > 0.05 ? this.turn(A, yawOf(d), 0.14).then(() => this.walk(A, to)).then(() => this.turn(A, A.home, 0.2)) : this.turn(A, A.home, 0.25)]);
    A.pos.copy(to); A.root.rotation.y = A.home; sfx('set');
  }
  chest(V, k = 0.5) { const h = { p: 0.46, n: 0.86, b: 0.68, r: 0.6, q: 0.76, k: 0.8 }[V.type]; return v3(V.pos.x, h * (k * 2), V.pos.z); }
  die(V, dir, pow = 1, life = 2) { V.dead = true; this.fx.shatter(V, dir, pow, life); sfx(V.type === 'r' ? 'smash' : 'crumble'); }

  // ---------- how victims act ----------
  guard(V) {
    const t = V.type; if (t === 'n') { sfx('neigh'); return this.pose(V, { hp: -36, fl: -55, flk: 85, fr: -30, frk: 95, nk: -14, tx: 10, wp: 60 }, 0.32, ease.out); }
    if (t === 'r') return this.pose(V, { ax: -100, ay: 28, ae: -50, bx: -100, by: 28, be: -50, px: -6 }, 0.3, ease.out);
    if (t === 'p') return this.pose(V, { bx: -78, by: 30, be: -30, ax: -25, ae: -65, wp: 72, ty: -22, tx: 6 }, 0.26, ease.out);
    if (t === 'b') return this.pose(V, { ax: -78, ay: 30, ae: -26, wp: 18, wz: 34, bx: -70, by: 25, be: -40, tx: -5 }, 0.28, ease.out);
    return this.pose(V, { ax: -74, ay: 30, ae: -30, wp: 22, wz: 30, bx: -70, by: 28, be: -36, op: 24, oz: -30 }, 0.26, ease.out);
  }
  wound(V, dur = 0.12) {
    if (V.type === 'n') return this.pose(V, { hp: -44, nk: -28, tx: 24, hx: 20, fl: -70, flk: 60, fr: -50, frk: 100 }, dur + 0.1, ease.out);
    if (V.type === 'r') return this.pose(V, { px: -13, ax: 30, bx: 30, az: 50, bz: 50 }, dur, ease.out);
    sfx('groan', V.type === 'q' ? 1.9 : V.type === 'p' ? 1.25 : 0.95);
    return this.pose(V, { tx: 36, hx: 26, z: -0.07, ax: -42, ay: 45, ae: -78, bx: -46, by: 45, be: -78, wp: 150, op: 150, ty: 0, wz: 0, oz: 0 }, dur, ease.out);
  }
  kneel(V, dur = 0.38) { return this.pose(V, V.type === 'p' ? { y: -0.13, lx: 4, lk: 92, rx: -6, rk: 98, tx: 18, hx: 22 } : { y: -0.24, tx: 20, hx: 24 }, dur, ease.in); }
  // Rider torn from the saddle; horse goes down on its side.
  async unhorse(V, F) {
    sfx('neigh'); await this.pose(V, { hp: -58, nk: -30, fl: -85, flk: 50, fr: -60, frk: 100, tx: -20, bx: -120, be: 0 }, 0.34, ease.out);
    const h = V.j.hips; V.root.attach(h); V.thrown = true; const p0 = h.position.clone(), q0 = h.quaternion.clone(), side = Math.sign(F.s.dot(v3(Math.cos(V.root.rotation.y), 0, -Math.sin(V.root.rotation.y)))) || 1, p1 = v3(side * 0.42, 0.085, -0.42), q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(-82 * D, side * 24 * D, 0, 'YXZ'));
    this.pose(V, { ax: -150, az: 40, ae: -20, bx: -140, bz: 40, be: -10 }, 0.25);
    this.pose(V, { pz: side * 84, y: 0.1, x: -side * 0.22, hp: -12, nk: 24, fl: -30, flk: 40, fr: -60, frk: 60, bl: 20, blk: 30, br: 40, brk: 20 }, 0.55, ease.in3).then(() => { sfx('smash'); this.w.shake = 0.12; this.fx.dust(V.pos, 9); });
    await this.c.tween(0.55, (k) => { h.position.lerpVectors(p0, p1, k); h.position.y += Math.sin(Math.PI * k) * 0.35; h.quaternion.slerpQuaternions(q0, q1, k); }, ease.lin); this.fx.dust(h.getWorldPosition(v3(0, 0, 0)), 5); sfx('set');
    // He raises a hand. It does not help.
    this.pose(V, { bx: -118, by: 12, bz: 0, be: -12, ax: 10, az: 40, ae: -20, hx: 34, tx: 22 }, 0.3); return h.getWorldPosition(v3(0, 0, 0));
  }
  async behead(V, F, pow = 1) {
    if (V.type === 'r') { const m = V.cut('head'); this.fx.sever(m, F.d.clone().multiplyScalar(1.1).setY(2), v3(2, 1, 3), 2.6).onHit = () => sfx('stomp'); return; }
    const m = V.cut('head'), side = F.s.clone().multiplyScalar(0.9); this.hit(m.getWorldPosition(v3(0, 0, 0)), V, 0.9);
    this.fx.sever(m, F.d.clone().multiplyScalar(0.5 * pow).add(side).setY(2.5), v3(5, 2, 7), 3).onHit = () => sfx('step');
  }
  async crumbleTower(V, F) { for (let i = 0; i < 3; i++) { sfx('crumble'); this.hit(this.chest(V, 0.35 + i * 0.16), V, 0.6); await this.pose(V, { pz: (i % 2 ? 1 : -1) * (4 + i * 2), sq: 0.03 * i }, 0.13); } this.behead(V, F); await this.c.wait(0.12); this.die(V, F.d.clone().multiplyScalar(0.7), 1.05); this.w.shake = 0.2; this.fx.dust(V.pos, 12, '#d9d3bd', 1.7, 0.4); }

  // ---------- killers ----------
  // Pawn: a scrappy spear fight. Blocked, feint, then the point goes in.
  async p(A, V, F, vr) {
    this.pose(A, { ax: 20, ae: -84, wp: 84, ty: -20, bx: -60, by: 24, be: -40 }, 0.3); await this.walk(A, F.pt(-0.98, 0, 0), { speed: 2.4 });
    this.guard(V); F.shot(-0.55, 2.3, 0.85, -0.35, 0.5, 0.55); await this.c.wait(0.22);
    sfx('whoosh'); await this.pose(A, { ax: -80, ae: -8, wp: 86, ty: 24, tx: 12, z: 0.03 }, 0.1, ease.in); this.clash(this.chest(V).addScaledVector(F.d, -0.3)); this.pose(V, { z: -0.05 }, 0.08);
    await this.pose(A, { ax: 34, ae: -98, wp: 92, ty: -36, tx: 4, z: -0.12 }, 0.26, ease.out);
    if (V.type === 'r') { // up to the eye-slit
      await this.pose(V, { ax: -160, ay: 0, ae: -20, bx: -160, by: 0, be: -20 }, 0.24); sfx('whoosh'); const a = A.pos.clone(), side = F.pt(-0.86, 0.42, 0);
      this.pose(V, { ax: -30, ae: -5, bx: -30, be: -5, px: 16 }, 0.17, ease.in).then(() => { sfx('smash'); this.w.shake = 0.16; this.fx.dust(F.pt(-0.7, 0, 0), 8); }); await this.c.tween(0.24, (k) => { A.pos.lerpVectors(a, side, k); A.pos.y = Math.sin(Math.PI * k) * 0.3; });
      await this.turn(A, yawOf(F.o.clone().sub(A.pos)), 0.1); const b = A.pos.clone(), up = F.pt(-0.6, 0.2, 0); this.c.tween(0.3, (k) => { A.pos.lerpVectors(b, up, k); A.pos.y = 0.42 * k; }, ease.out); await this.pose(A, { ax: -150, ae: -30, wp: 70 }, 0.28);
      sfx('stab'); await this.pose(A, { ax: -92, ae: -4, wp: 94, ty: 30, tx: 20 }, 0.08, ease.in); this.hit(this.chest(V, 0.8).addScaledVector(F.d, -0.25), V, 1.1); this.fx.spark(this.chest(V, 0.8).addScaledVector(F.d, -0.25), 14, '#ffb648'); await this.slow(0.22, 0.45);
      const c = A.pos.clone(), dn = F.pt(-1.05, 0.2, 0); this.c.tween(0.28, (k) => { A.pos.x = c.x + (dn.x - c.x) * k; A.pos.z = c.z + (dn.z - c.z) * k; A.pos.y = 0.42 * (1 - k * k); }); await this.crumbleTower(V, F); await this.c.wait(0.45); return;
    }
    await this.c.wait(0.08); sfx('whoosh'); this.pose(A, { ax: -84, ae: -2, wp: 90, ty: 34, tx: 20, z: 0.14, lx: -34, lk: 24, rx: 28 }, 0.09, ease.in3); await this.c.wait(0.075);
    sfx('stab'); this.hit(this.chest(V), V, 1.25); this.wound(V, 0.1); F.shot(-0.4, 1.75, 0.7, -0.25, 0.52, 0.5, ease.out); await this.slow(0.16, 0.75);
    if (V.type === 'n') { this.pose(A, { ax: 10, ae: -70, z: 0 }, 0.2); sfx('pull'); F.shot(-0.2, 2.7, 1.25, 0.1, 0.35, 0.6); const at = await this.unhorse(V, F); await this.finish(A, V, F, at); return; }
    // twist, wrench free, then down through the back
    await this.pose(A, { wz: 60, tx: 26 }, 0.14); this.hit(this.chest(V), V, 0.5); sfx('wring'); await this.c.wait(0.1);
    sfx('pull'); this.pose(A, { ax: 24, ae: -80, z: -0.05, ty: -20, tx: 0, wz: 0, lx: 0, lk: 0, rx: 0 }, 0.18, ease.out); this.hit(this.chest(V).addScaledVector(F.d, -0.15), V, 0.7); await this.pose(V, { z: 0.03 }, 0.16); await this.kneel(V, 0.34); sfx('set');
    if (vr % 2) { this.pose(A, { ax: -150, ae: -34, wp: 128, tx: -8 }, 0.26, ease.out); await this.c.wait(0.34); sfx('whoosh'); await this.pose(A, { ax: -78, ae: -8, wp: 138, tx: 26 }, 0.09, ease.in3); sfx('stab'); this.hit(this.chest(V, 0.42), V, 1.2); await this.slow(0.25, 0.35); }
    else { await this.c.wait(0.12); await this.pose(A, { lx: -70, lk: 60, tx: -8 }, 0.18); sfx('whoosh'); await this.pose(A, { lx: -88, lk: 0 }, 0.07, ease.in); sfx('drum'); this.hit(this.chest(V, 0.4), V, 0.6); }
    this.pose(A, { lx: 0, lk: 0 }, 0.3); await this.pose(V, vr % 2 ? { px: 82, y: 0.06 } : { px: -84, y: 0.09, ax: -120, bx: -130, ae: -10, be: -10 }, 0.32, ease.in3); this.w.shake = 0.1; this.die(V, F.d.clone().multiplyScalar(0.5), 0.75);
    this.pose(A, { ax: -165, ae: -8, wp: 0, tx: -8, hx: -14 }, 0.28, ease.back); await this.c.wait(0.62);
  }
  // Walk to a fallen rider and end it.
  async finish(A, V, F, at) {
    const d = at.clone().sub(A.pos).setY(0), L = d.length(), n = d.clone().normalize(); await this.turn(A, yawOf(d), 0.16); await this.walk(A, A.pos.clone().addScaledVector(n, Math.max(0, L - 0.5)), { speed: 2 });
    F.shot(0.15, 1.9, 0.95, 0.3, 0.3, 0.45); await this.pose(A, { ax: -158, ay: 14, ae: -30, wp: 176, bx: -150, by: 14, be: -34, tx: -12, hx: 16, ty: 0 }, 0.34, ease.out); await this.c.wait(0.2);
    sfx('whoosh'); await this.pose(A, { ax: -62, ae: -14, wp: 172, bx: -62, be: -14, tx: 34 }, 0.09, ease.in3); sfx('stab'); const p = at.clone().setY(0.2); this.hit(p, V, 1.5); this.pose(V, { bx: -60, be: -90, hx: -20, ax: -60 }, 0.08); this.w.shake = 0.13; await this.slow(0.15, 0.7);
    await this.pose(A, { wz: 45 }, 0.13); sfx('wring'); this.pose(V, { bx: 10, bz: 70, be: 0, hy: 50 }, 0.25); await this.c.wait(0.2); sfx('pull'); this.pose(A, { ax: -120, ae: -20, wp: 120, tx: 0, wz: 0 }, 0.25); this.die(V, v3(0, 0, 0), 0.8); await this.c.wait(0.6);
  }

  // Knight: the full gallop. The lance lifts them off the ground.
  async n(A, V, F) {
    sfx('neigh'); await this.pose(A, { hp: -40, fl: -60, flk: 85, fr: -35, frk: 95, nk: -10 }, 0.3, ease.out); this.guard(V); await this.c.wait(0.12);
    this.pose(A, { hp: 0, fl: 0, flk: 0, fr: 0, frk: 0, nk: 14, ax: -34, ae: -52, wp: 89, tx: 18, hx: -10 }, 0.26, ease.in);
    F.shot(-0.65, 2.5, 0.75, -0.2, 0.6, 0.6); const joust = V.type === 'n', a = A.pos.clone(), hitAt = F.pt(-1.02, 0, 0), L = a.distanceTo(hitAt); let foot = 0;
    const dash = Math.max(0.34, L / 4.6); if (joust) this.c.wait(dash * 0.5).then(() => this.pose(V, { hp: 0, fl: 0, flk: 0, fr: 0, frk: 0, wp: 88, ax: -34, ae: -50 }, 0.18));
    let last = 0; await this.c.tween(dash, (k) => { A.pos.lerpVectors(a, hitAt, k); A.walk = Math.min(1, k * 4); A.stride += (k - last) * Math.max(L, 1) * 5; last = k; const n = Math.floor(A.stride / 1.7); if (n !== foot) { foot = n; sfx('hoof'); this.fx.dust(v3(A.pos.x, 0.03, A.pos.z), 2, '#d9d3bd', 0.6, 0.2, 0.2); } }, ease.in);
    sfx('stab'); sfx('clash'); this.hit(this.chest(V), V, 1.7); this.fx.spark(this.chest(V).addScaledVector(F.d, -0.2), 14); this.w.shake = 0.16;
    if (joust) {
      const fly = V.cut('hips'); this.fx.sever(fly, F.d.clone().multiplyScalar(2.3).addScaledVector(F.s, 0.5).setY(3.1), v3(6, 1, 2), 2.4).onHit = () => sfx('crumble'); sfx('neigh'); this.pose(V, { hp: -62, nk: -34, fl: -90, flk: 40, fr: -60, frk: 90 }, 0.2, ease.out);
      F.shot(0, 2.5, 0.9, 0.35, 0.7, 0.5, ease.out); await this.slow(0.2, 0.8); this.halt(A, F, 0.3); await this.c.wait(0.3); await this.pose(V, { pz: F.sd * 84, y: 0.1, nk: 20, hp: -10 }, 0.36, ease.in3); sfx('smash'); this.w.shake = 0.15; this.fx.dust(V.pos, 8); this.die(V, F.d.clone().multiplyScalar(0.3), 0.75); await this.c.wait(0.55); return;
    }
    if (V.type === 'r') { F.shot(-0.2, 2.6, 1, 0.1, 0.6, 0.5, ease.out); this.pose(V, { px: -20 }, 0.2, ease.out); await this.slow(0.2, 0.6); this.halt(A, F, 0.12); await this.pose(V, { px: -58, y: 0.05 }, 0.42, ease.in3); this.behead(V, F); this.die(V, F.d.clone().multiplyScalar(1.7), 1.1); this.w.shake = 0.24; this.fx.dust(F.pt(0.5, 0, 0), 12, '#d9d3bd', 1.7, 0.5); await this.c.wait(0.75); return; }
    // Skewered: carried forward on the point, held aloft, then flung.
    sfx('groan', V.type === 'q' ? 1.9 : 1); this.pose(V, { px: -14, tx: 42, hx: 30, ax: -70, bx: -76, ae: -30, be: -30, wp: 150, lx: -26, rx: -44, lk: 30, rk: 20 }, 0.1, ease.out); F.shot(0.05, 2.2, 0.7, 0.1, 0.72, 0.6, ease.out); this.c.rate = 0.18; await this.c.wait(0.09); this.c.rate = 0.75;
    const a0 = A.pos.clone(), base = V.j.base, tip = v3(0, 0, 0), h = this.chest(V).y; base.visible = false;
    // The victim rides on the lance point, wherever the rider takes it.
    let hang = true; const v0 = V.pos.clone(); let grip = 0; this.c.tween(9, () => { if (!hang) return; grip = Math.min(1, grip + 0.12); tip.set(0, 0.6, 0); A.j.weapon.localToWorld(tip); tip.y -= h * 0.92; tip.lerpVectors(v0, tip, grip); V.pos.copy(tip); });
    F.shot(0.1, 3.3, 0.85, 0.05, 0.95, 0.8, ease.out); this.pose(A, { wp: 56, ax: -62, tx: 4, hp: -6 }, 0.6, ease.out);
    await this.c.tween(0.62, (k) => { A.pos.copy(a0).addScaledVector(F.d, 0.45 * k); A.walk = 1 - k; A.stride += 0.14; }, ease.out); this.c.rate = 1;
    sfx('neigh'); await this.pose(A, { hp: -40, fl: -70, flk: 70, fr: -40, frk: 95, wp: 42 }, 0.34, ease.out); await this.c.wait(0.24); hang = false;
    sfx('whoosh'); this.pose(A, { hp: 0, fl: 0, flk: 0, fr: 0, frk: 0, wp: 104, ax: -44, tx: 26 }, 0.17, ease.in); const f0 = V.pos.clone(), f1 = F.pt(1.45, 0.35, 0); this.pose(V, { px: -170, tx: -10, ax: -140, bx: -140 }, 0.4, ease.lin);
    await this.c.tween(0.36, (k) => { V.pos.lerpVectors(f0, f1, k); V.pos.y = f0.y + 0.3 * Math.sin(Math.PI * k) - (f0.y - 0.45) * k * k; }, ease.lin); this.w.shake = 0.2; this.fx.ring(f1, '#ffe2a0', 0.8, 0.4); sfx('smash'); this.die(V, F.d.clone().multiplyScalar(0.8), 1); await this.c.wait(0.6);
  }
  async halt(A, F, d) { const a = A.pos.clone(); await this.c.tween(0.3, (k) => { A.pos.copy(a).addScaledVector(F.d, d * k); A.walk = 1 - k; A.stride += 0.12; }, ease.out); sfx('neigh'); await this.pose(A, { hp: -38, fl: -60, flk: 80, fr: -30, frk: 95, wp: 20, tx: 0 }, 0.28, ease.out); await this.c.wait(0.2); await this.pose(A, { hp: 0, fl: 0, flk: 0, fr: 0, frk: 0 }, 0.2, ease.in); sfx('hoof'); }

  // Bishop: never touches them.
  async b(A, V, F) {
    const col = A.team ? '#ff7a4a' : '#ffe3a0'; await this.walk(A, F.pt(-1.12, 0, 0), { max: 0.8 }); this.guard(V); F.shot(-0.7, 2.9, 0.8, -0.4, 0.75, 0.7);
    await this.pose(A, { ax: -160, ae: -10, wp: 0, y: 0.05, bx: -20, hx: -16 }, 0.36, ease.out); sfx('whoosh'); await this.pose(A, { ax: -52, ae: -42, y: 0, tx: 10, hx: 0 }, 0.11, ease.in3); sfx('drum'); sfx('holy'); this.w.shake = 0.1; this.fx.ring(A.pos, col, 1.6, 0.6); this.fx.spark(F.pt(-1, 0, 0.1), 12, col);
    this.fx.pillar(V.pos, col, 2.5, V.type === 'n' ? 0.55 : 0.44); this.pose(A, { bx: -96, by: -4, bz: 4, be: -6 }, 0.4); await this.c.wait(0.18);
    // hoisted into the light
    this.c.tween(2, () => { const f = this.w.flash; f.color.set(col); f.position.copy(V.pos).setY(1); f.intensity = 5; }, ease.lin).then(() => (this.w.flash.intensity = 0)); sfx('groan', V.type === 'q' ? 1.9 : 1.1); F.shot(-0.45, 2.7, 0.55, -0.3, 0.95, 1.1);
    const up = V.type === 'n' ? { hp: -14, fl: -40, flk: 60, fr: -60, frk: 40, bl: 30, blk: 30, br: 10, brk: 50, nk: -30, tx: -24, ax: -120, bx: -120, az: 40, bz: 40 } : V.type === 'r' ? { ax: -30, bx: -30, az: 80, bz: 80, ae: 0, be: 0, lx: 20, rx: -20 } : { tx: -26, hx: -34, ax: -20, bx: -20, ay: 0, by: 0, az: 84, bz: 84, ae: -10, be: -10, wp: 150, op: 150, lx: 14, rx: -8, lk: 26, rk: 14, wz: 0, oz: 0 };
    this.pose(V, up, 0.5, ease.out); const y = V.pos.y; await this.c.tween(0.95, (k) => { V.pos.y = y + 0.72 * k; V.root.rotation.y += 0.012; }, ease.io);
    // the hand closes
    await this.pose(A, { be: -70, bx: -70 }, 0.16); for (let i = 0; i < 3; i++) { sfx('wring'); this.hit(this.chest(V).setY(this.chest(V).y + V.pos.y), V, 0.5); await this.pose(V, { ty: (i % 2 ? -1 : 1) * (40 + i * 25), tz: (i % 2 ? 1 : -1) * 16, hy: (i % 2 ? 1 : -1) * 50, sq: -0.05 * i }, 0.12); }
    await this.c.wait(0.1); this.pose(A, { bx: -150, be: -10 }, 0.12); await this.c.tween(0.12, (k) => (V.pos.y = y + 0.72 + 0.2 * k)); sfx('whoosh'); this.pose(A, { bx: -28, be: -8, tx: 24 }, 0.11, ease.in3); await this.c.tween(0.12, (k) => (V.pos.y = y + 0.92 * (1 - k)), ease.in);
    sfx('smash'); this.w.shake = 0.22; this.fx.ring(V.pos, col, 1.8, 0.6); this.fx.spark(V.pos.clone().setY(0.2), 28, col, 1.5); this.die(V, v3(0, 0, 0), 1.25); await this.slow(0.3, 0.4); this.pose(A, { tx: 6, bx: -70, by: 40, be: -80, hx: 18 }, 0.4); await this.c.wait(0.65);
  }

  // Rook: takes the blow, does not care, brings both fists down.
  async r(A, V, F) {
    await this.walk(A, F.pt(-0.92, 0, 0), { speed: 1.9, max: 1 }); this.guard(V); F.shot(-0.6, 2.7, 0.62, -0.35, 0.65, 0.6); await this.c.wait(0.26);
    if (V.type === 'n') await this.pose(V, { hp: 4, fl: 0, flk: 0, fr: 0, frk: 0, wp: 92, ax: -60, ae: -10 }, 0.12, ease.in); else if (V.type === 'r') await this.pose(V, { ax: -92, ae: 0, ty: 30, z: 0.05 }, 0.12, ease.in); else await this.pose(V, { ax: -84, ay: 0, ae: -4, wp: 88, ty: 26, tx: 12, wz: 0 }, 0.12, ease.in);
    this.clash(F.pt(-0.6, 0.1, 0.55), 1.3); this.pose(A, { px: -4 }, 0.06).then(() => this.pose(A, { px: 0 }, 0.12)); await this.c.wait(0.25);
    this.pose(A, { hx: 12, hy: 14 }, 0.15); await this.pose(V, { z: -0.08, tx: -8, hx: -18, wp: 40 }, 0.24); this.pose(A, { hy: 0 }, 0.15);
    sfx('grind'); F.shot(-0.4, 2.35, 0.45, -0.3, 0.8, 0.5); await this.pose(A, { ax: -172, ay: 6, az: 0, ae: -12, bx: -172, by: 6, bz: 0, be: -12, px: -12, y: 0.04 }, 0.42, ease.out); if (V.human) this.pose(V, { bx: -150, by: 20, be: -40, ax: -150, ay: 20, ae: -40, tx: -10, y: -0.05 }, 0.2); await this.c.wait(0.22); sfx('whoosh');
    await this.pose(A, { ax: -48, ae: -4, bx: -48, be: -4, px: 20, y: 0, z: 0.1 }, 0.1, ease.in3); sfx('smash'); this.w.shake = 0.3; this.hit(this.chest(V, 0.35), V, 1.8); this.fx.ring(V.pos, '#ffe2a0', 1.5, 0.5); this.fx.dust(V.pos, 14, '#d9d3bd', 1.5, 0.5);
    V.thrown = false; await this.pose(V, { sq: 0.84 }, 0.05, ease.out); await this.slow(0.22, 0.6); await this.pose(A, { ax: -120, bx: -120, px: 4 }, 0.26); await this.pose(A, { ax: -40, bx: -40, px: 22 }, 0.09, ease.in3); this.w.shake = 0.2; this.die(V, v3(0, 0, 0), 1.35); this.fx.dust(V.pos, 8);
    await this.c.wait(0.3); this.pose(A, { px: 0, ax: -20, ae: -100, bx: -20, be: -100 }, 0.2); await this.c.wait(0.2); sfx('stomp'); await this.pose(A, { ax: -30, ay: 30, bx: -30, by: 30 }, 0.1); sfx('stomp'); await this.c.wait(0.4);
  }

  // Queen: three cuts, one breath, and she has already turned away.
  async q(A, V, F) {
    this.pose(A, { ax: 24, az: 44, ae: -8, wp: 132, bx: 24, bz: 44, be: -8, op: 132, tx: 8 }, 0.4); await this.walk(A, F.pt(-1.06, 0, 0), { speed: 3, max: 0.7 }); this.guard(V); F.shot(-0.3, 2.6, 0.85, -0.1, 0.68, 0.55); await this.c.wait(0.24);
    const w = V.type === 'n' ? { hp: 0, fl: 0, flk: 0, fr: 0, frk: 0, ax: -70, ae: -6, wp: 98 } : V.type === 'r' ? { ax: -92, ay: -10, ae: 0, ty: 34 } : { ax: -86, ay: 0, ae: -4, wp: 90, wz: 0, ty: 28, tx: 14 }; this.pose(V, w, 0.16, ease.in); sfx('whoosh');
    const cut = async (to, tilt, spin, up) => { const a = A.pos.clone(), y0 = A.root.rotation.y; sfx('slice'); this.fx.slash(v3(V.pos.x, up, V.pos.z), F.yaw + spin, tilt, 0.78); this.pose(A, { ax: -90, ay: -50, ae: 0, wp: 92, bx: -80, by: -60, be: 0, op: 90 }, 0.08); await this.c.tween(0.17, (k) => { A.pos.lerpVectors(a, to, k); A.root.rotation.y = y0 + Math.PI * 2 * k; }, ease.out); this.hit(v3(V.pos.x, up, V.pos.z), V, 0.55); };
    const h = this.chest(V).y; await cut(F.pt(0.1, 0.72, 0), 0.5, 0.4, h); await cut(F.pt(-0.72, -0.3, 0), -0.6, 2.4, h * 1.15); this.wound(V, 0.12); await this.turn(A, F.yaw, 0.08); await this.pose(A, { ax: -20, ay: 60, ae: -60, wp: 100, bx: -20, by: 60, be: -60, op: 100, tx: 18 }, 0.14);
    this.c.rate = 0.4; await cut(F.pt(1.02, 0.1, 0), 0.08, 1.2, h * 1.35); this.c.rate = 1; await this.turn(A, F.yaw, 0.05);
    // Silence.
    F.shot(2.1, 1.5, 0.95, 0.3, 0.76, 0.85, ease.out); this.pose(A, { ax: 12, ay: 0, az: 40, ae: -6, wp: 140, bx: 12, by: 0, bz: 40, be: -6, op: 140, tx: 0, hx: 12 }, 0.45); this.pose(V, { tx: 6, hx: 0, z: 0 }, 0.5); await this.c.wait(0.95); sfx('tick');
    if (V.type === 'r') { await this.crumbleTower(V, F); await this.c.wait(0.4); return; }
    sfx('slice'); if (V.type === 'n') this.pose(V, { fl: 40, flk: 100, fr: 36, frk: 104, hp: 26, nk: 30, y: -0.03 }, 0.5, ease.in); await this.behead(V, F, 0.7); if (V.human) await this.kneel(V, 0.42); else await this.c.wait(0.4); await this.pose(V, V.human ? { px: 84, y: 0.05 } : { pz: 70, y: 0.08 }, 0.36, ease.in3); this.w.shake = 0.08; this.die(V, F.d.clone().multiplyScalar(-0.3), 0.7, 1.7);
    this.pose(A, { ax: -60, ae: -30, wp: 60, wz: 40 }, 0.12).then(() => { sfx('pull'); return this.pose(A, { ax: 10, ae: -10, wp: 150, wz: 0 }, 0.14); }); await this.c.wait(0.7);
  }

  // King: an execution, conducted in person.
  async k(A, V, F) {
    this.pose(A, { ax: -40, ay: 20, ae: -50, wp: 30, bx: -40, by: 30, be: -60 }, 0.4); await this.walk(A, F.pt(-0.95, 0, 0), { max: 0.95 }); this.guard(V); F.shot(-0.5, 2.6, 0.9, -0.35, 0.72, 0.55); await this.c.wait(0.2);
    const sw = async (ay, to, wz) => { await this.pose(A, { ax: -96, ay, ae: -14, wp: 60, wz: 0, ty: ay * 0.4, bx: -80, by: 40 }, 0.19, ease.out); sfx('whoosh'); await this.pose(A, { ay: to, ty: -to * 0.3, wp: 92, wz, z: 0.05 }, 0.1, ease.in); this.clash(F.pt(-0.42, 0, this.chest(V, 0.56).y), 1.1); };
    await sw(-60, 22, 0); this.pose(V, { z: -0.05, ty: 18, tx: -6 }, 0.08); await this.c.wait(0.14); await sw(64, -10, 0); this.pose(V, { z: -0.1, ty: -22, tx: -10 }, 0.08); await this.c.wait(0.12);
    // pommel to the face
    await this.pose(A, { ax: -60, ay: 10, ae: -96, wp: -20, ty: -24 }, 0.17); await this.pose(A, { ax: -92, ae: -20, wp: -60, ty: 26, z: 0.18 }, 0.08, ease.in); sfx('drum'); this.hit(this.chest(V, 0.66).addScaledVector(F.d, -0.1), V, 0.9);
    if (V.type === 'n') { this.pose(A, { z: 0 }, 0.2); F.shot(-0.2, 2.8, 1.3, 0.1, 0.4, 0.6); const at = await this.unhorse(V, F); await this.finish(A, V, F, at); return; }
    if (V.type === 'r') { await this.pose(A, { ax: -168, ay: 6, ae: -30, wp: -30, bx: -160, by: 16, be: -40, tx: -14, z: 0, ty: 0 }, 0.4, ease.out); await this.c.wait(0.2); sfx('whoosh'); await this.pose(A, { ax: -58, ae: -6, wp: 112, bx: -58, tx: 28 }, 0.1, ease.in3); sfx('smash'); sfx('clash'); this.fx.chop(F.pt(-0.7, 0, 0.8), F.d, 0.8); this.hit(this.chest(V, 0.7), V, 1.6); await this.slow(0.18, 0.7); await this.crumbleTower(V, F); await this.c.wait(0.4); return; }
    this.wound(V, 0.14); await this.c.wait(0.16); this.pose(A, { ax: -70, ae: -30, wp: 100, z: 0, ty: 0, tx: 0 }, 0.35); await this.kneel(V, 0.36); sfx('set'); this.pose(V, { hx: 40, tx: 36, ax: 10, ay: 0, ae: -10, bx: 10, by: 0, be: -10, wp: 170 }, 0.35);
    F.shot(-0.45, 2.05, 0.42, -0.3, 0.72, 0.75); await this.pose(A, { ax: -172, ay: 8, az: -6, ae: -26, wp: -38, bx: -168, by: 14, be: -34, tx: -12, hx: 14 }, 0.62, ease.out); sfx('knell'); await this.c.wait(0.5); sfx('whoosh');
    this.pose(A, { ax: -50, ae: -4, wp: 122, bx: -52, be: -8, tx: 34, z: 0.05 }, 0.11, ease.in3); await this.c.wait(0.075); sfx('slice'); this.fx.chop(F.pt(-0.75, 0, 0.75), F.d, 0.8); this.behead(V, F, 1.3); this.w.shake = 0.14; await this.slow(0.14, 0.85); sfx('stab');
    await this.c.wait(0.18); await this.pose(V, { px: 84, y: 0.05 }, 0.34, ease.in3); this.w.shake = 0.08; this.die(V, F.d.clone().multiplyScalar(-0.3), 0.7); this.pose(A, { ax: -40, ay: 30, ae: -50, wp: 178, bx: -40, by: 38, be: -50, tx: 0, hx: 0 }, 0.4); await this.c.wait(0.7);
  }

  // ---------- the end ----------
  async mate(K, winners) {
    const o = K.pos.clone(), at = o.clone().setY(0.62), fw = v3(Math.sin(K.home), 0, Math.cos(K.home)), sd = o.x > 0 ? -1 : 1, far = Math.max(1, 1.1 / this.w.camera.aspect); this.w.orbit.enabled = false;
    const cam = o.clone().addScaledVector(fw, 2.7 * far).add(v3(sd * 1.5 * far, 1.35 * far, 0)), gap = (f) => { const ab = cam.clone().sub(o).setY(0), q = f.pos.clone().sub(o).setY(0), t = Math.max(0, Math.min(1, q.dot(ab) / ab.lengthSq())); return q.addScaledVector(ab, -t).length(); };
    if (this.camera) { this.w.cine = true; document.body.classList.add('cine'); this.w.moveCam(cam, at, 1.1); }
    const near = this.figs().filter((f) => f !== K && ((this.camera && gap(f) < 0.85) || f.pos.distanceTo(o.clone().addScaledVector(fw, 0.9)) < 0.8)); this.sink(near, true); await this.c.wait(0.8); sfx('knell');
    for (const f of winners()) this.turn(f, yawOf(o.clone().sub(f.pos)), 0.5); await this.pose(K, { hy: 50, hx: 10 }, 0.4); await this.pose(K, { hy: -50 }, 0.55); await this.pose(K, { hy: 0, hx: 30, ax: -14, ae: -20 }, 0.35);
    const s = K.cut('weapon'); this.fx.sever(s, v3(0.2, 0.4, 0.1), v3(1, 0.4, 2), 9).onHit = () => sfx('clash'); await this.c.wait(0.5); await this.kneel(K, 0.6); sfx('set'); sfx('groan', 0.8); await this.c.wait(0.45); await this.pose(K, { px: 85, y: 0.07, ax: -150, bx: -140 }, 0.62, ease.in3); this.w.shake = 0.16; sfx('smash'); sfx('crown'); this.fx.dust(o, 12, '#e6dcc0', 1.3, 0.4); this.hit(o.clone().setY(0.2), K, 0.8); K.alive = 0;
    await this.c.wait(0.5); sfx('horn'); this.sink(near, false); if (this.camera) this.w.goHome(); document.body.classList.remove('cine');
    winners().forEach((f, i) => this.c.wait(0.25 + (i % 5) * 0.09).then(() => this.cheer(f))); await this.c.wait(1.1);
  }
  async cheer(f) { for (let i = 0; i < 3; i++) { await this.pose(f, f.type === 'n' ? { hp: -30, fl: -50, flk: 80, fr: -30, frk: 90, wp: 0, ax: -150 } : { ax: -165, ae: -8, wp: 0, y: 0.09, bx: f.type === 'r' ? -165 : -40 }, 0.2, ease.out); await this.pose(f, f.type === 'n' ? { hp: 0, fl: 0, flk: 0, fr: 0, frk: 0 } : { ax: -135, y: 0 }, 0.18, ease.in); } await this.relax(f, 0.4); this.turn(f, f.home, 0.4); }
}
