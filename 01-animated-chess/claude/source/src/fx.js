import * as THREE from 'three';
import { TEAM } from './figures.js';
import { ease } from './world.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), R = (a = 1) => (Math.random() - 0.5) * 2 * a;
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

class Swarm { // pooled instanced particles
  constructor(scene, geo, mat, n) { this.m = new THREE.InstancedMesh(geo, mat, n); this.m.frustumCulled = false; this.n = n; this.i = 0; this.p = Array.from({ length: n }, () => null); for (let i = 0; i < n; i++) { this.m.setMatrixAt(i, HIDE); this.m.setColorAt(i, new THREE.Color(1, 1, 1)); } scene.add(this.m); }
  spawn(o) { const i = this.i; this.i = (i + 1) % this.n; this.p[i] = o; this.m.setColorAt(i, o.c); this.m.instanceColor.needsUpdate = true; }
  clear() { this.p.fill(null); for (let i = 0; i < this.n; i++) this.m.setMatrixAt(i, HIDE); this.m.instanceMatrix.needsUpdate = true; }
}

export class FX {
  constructor(world) {
    this.w = world; const s = (this.s = world.scene);
    this.chips = new Swarm(s, new THREE.TetrahedronGeometry(1), new THREE.MeshStandardMaterial({ roughness: 0.7, flatShading: true }), 420); this.chips.m.castShadow = true;
    this.sparks = new Swarm(s, new THREE.BoxGeometry(0.22, 0.22, 1), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), 160);
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.75)'); gr.addColorStop(0.5, 'rgba(255,255,255,.28)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    this.soft = new THREE.CanvasTexture(c); this.puffs = []; this.debris = []; this.temp = new Set();
    for (let i = 0; i < 46; i++) { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.soft, transparent: true, depthWrite: false, opacity: 0 })); p.visible = false; s.add(p); this.puffs.push({ p, l: 0 }); }
    this.pi = 0; this.q = new THREE.Quaternion(); this.mat = new THREE.Matrix4(); this.sc = V(1, 1, 1);
  }
  clear() { this.chips.clear(); this.sparks.clear(); for (const p of this.puffs) { p.l = 0; p.p.visible = false; } for (const d of this.debris) this.s.remove(d.o); this.debris = []; for (const o of this.temp) this.s.remove(o); this.temp.clear(); this.w.flash.intensity = 0; }

  chip(at, team, n, pow = 1, size = 1, dir = V(0, 0, 0)) {
    const c = new THREE.Color(TEAM[team].chip), d = new THREE.Color(TEAM[team].shade);
    for (let i = 0; i < n; i++) this.chips.spawn({ p: at.clone().add(V(R(0.08), R(0.1), R(0.08))), v: V(R(1.5), 0.8 + Math.random() * 2.4, R(1.5)).multiplyScalar(pow).add(dir), w: V(R(14), R(14), R(14)), e: new THREE.Euler(R(3), R(3), R(3)), s: (0.012 + Math.random() ** 2 * 0.042) * size, l: 1.3 + Math.random() * 1.1, c: Math.random() < 0.3 ? d : c });
  }
  spark(at, n = 16, col = '#ffd27a', pow = 1) { const c = new THREE.Color(col); for (let i = 0; i < n; i++) this.sparks.spawn({ p: at.clone(), v: V(R(3.2), R(2.4) + 1.2, R(3.2)).multiplyScalar(pow), s: 0.045 + Math.random() * 0.05, l: 0.18 + Math.random() * 0.28, c }); this.flash(at, col, 5 * pow, 0.16); }
  flash(at, col, i, dur) { const f = this.w.flash; f.color.set(col); f.position.copy(at).add(V(0, 0.25, 0)); this.w.clock.tween(dur, (k) => (f.intensity = i * (1 - k)), ease.out); }
  dust(at, n = 6, col = '#d9d3bd', size = 1, spread = 0.25, up = 0.35) { for (let i = 0; i < n; i++) { const u = this.puffs[this.pi]; this.pi = (this.pi + 1) % this.puffs.length; u.p.position.copy(at).add(V(R(spread), Math.random() * 0.08, R(spread))); u.v = V(R(0.8), up * (0.4 + Math.random()), R(0.8)); u.l = u.L = 0.7 + Math.random() * 0.7; u.z = (0.25 + Math.random() * 0.35) * size; u.p.material.color.set(col); u.p.visible = true; } }

  temporary(o, dur, fn, e = ease.lin) { this.s.add(o); this.temp.add(o); return this.w.clock.tween(dur, (k) => fn(k, o), e).then(() => { this.s.remove(o); this.temp.delete(o); }); }
  ring(at, col = '#ffe2a0', r = 1.3, dur = 0.5) { const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 56), new THREE.MeshBasicMaterial({ color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: 2, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.position.copy(at); m.position.y = 0.03; return this.temporary(m, dur, (k) => { m.scale.setScalar(0.1 + r * ease.out3(k)); m.material.opacity = (1 - k) * 0.85; }); }
  // A crescent left by a blade.
  slash(at, yaw, tilt, r = 0.6, col = '#fff6da', dur = 0.28) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.62, 1, 40, 1, 0, Math.PI * 1.15), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: 2, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, c: { value: new THREE.Color(col) } }, vertexShader: 'varying vec2 q; void main(){ q = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: 'varying vec2 q; uniform float k; uniform vec3 c; void main(){ float a = atan(q.y,q.x); if (a < -.5) a += 6.2832; a /= 3.61; float r = (length(q) - .62) / .38; float head = k * 1.5; float s = smoothstep(head - .75, head, a) * step(a, head) * pow(r, 1.6) * smoothstep(1., .9, r) * (1. - k * k); gl_FragColor = vec4(c, s); }' }));
    m.position.copy(at); m.rotation.set(-Math.PI / 2 + tilt, 0, yaw, 'YXZ'); m.scale.setScalar(r); return this.temporary(m, dur, (k) => (m.material.uniforms.k.value = k));
  }
  // The same crescent stood on edge, for an overhead blow along dir.
  chop(at, d, r = 0.7) { const p = this.slash(at, 0, 0, r), m = [...this.temp].pop(); m.rotation.set(0, Math.atan2(-d.z, d.x), -0.75); m.scale.x = -r; return p; }
  // Column of light with a turning seal beneath it.
  pillar(at, col, dur, r = 0.46) {
    const u = { k: { value: 0 }, t: { value: 0 }, c: { value: new THREE.Color(col) } }, vs = 'varying vec2 u2; varying vec3 q; void main(){ u2 = uv; q = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }';
    const add = { transparent: true, depthWrite: false, side: 2, blending: THREE.AdditiveBlending, uniforms: u, vertexShader: vs };
    const g = new THREE.Group(), b = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 5, 40, 1, true), new THREE.ShaderMaterial({ ...add, fragmentShader: 'varying vec2 u2; uniform float k,t; uniform vec3 c; void main(){ float e = smoothstep(0.,.18,k) * smoothstep(1.,.8,k); float s = .55 + .45 * sin(u2.x * 75. + t * 5.) * sin(u2.x * 31. - t * 3.); float f = pow(1. - u2.y, 2.2); gl_FragColor = vec4(c, e * f * s * .5); }' })); b.position.y = 2.5;
    const f = new THREE.Mesh(new THREE.CircleGeometry(r * 1.55, 64), new THREE.ShaderMaterial({ ...add, fragmentShader: `varying vec3 q; uniform float k,t; uniform vec3 c; float ln(float d,float w){ return smoothstep(w,0.,abs(d)); }
      void main(){ vec2 p = q.xy / ${(r * 1.55).toFixed(3)}; float l = length(p), a = atan(p.y,p.x) + t * .9; float e = smoothstep(0.,.12,k) * smoothstep(1.,.85,k); float s = ln(l-.95,.03) + ln(l-.74,.022) + ln(l-.3,.022);
      float n = floor(a / .5236), w = fract(a / .5236); s += step(.77,l) * step(l,.92) * step(.3,w) * step(w,.7) * step(.35, fract(sin(n * 12.9 + floor(l * 36.) * 7.) * 437.5)); float b = -t * .9 * 1.7; mat2 R = mat2(cos(b),-sin(b),sin(b),cos(b)); vec2 v = R * p; s += (ln(v.x,.03) + ln(v.y,.03)) * step(l,.74) * step(.3,l); gl_FragColor = vec4(c, clamp(s,0.,1.) * e * .95 + e * .12 * (1. - l)); }` })); f.rotation.x = -Math.PI / 2; f.position.y = 0.012;
    g.add(b, f); g.position.set(at.x, 0, at.z); return this.temporary(g, dur, (k) => { u.k.value = k; u.t.value = this.w.clock.t; });
  }

  // Take a joint off its figure and hand it to physics.
  sever(mesh, vel, spin, life = 2.4) {
    mesh.updateWorldMatrix(true, true); const g = new THREE.Group(), sp = new THREE.Box3().setFromObject(mesh, true), c = sp.getCenter(V(0, 0, 0)), sz = sp.getSize(V(0, 0, 0));
    g.position.copy(c); this.s.add(g); g.attach(mesh);
    const d = { o: g, v: vel, w: spin, l: life, L: life, r: Math.min(sz.x, sz.y, sz.z) * 0.42 }; this.debris.push(d); return d;
  }
  // Break a whole figure into its carved parts.
  shatter(fig, dir = V(0, 0, 0), pow = 1, life = 2) {
    const ms = []; fig.root.updateWorldMatrix(true, true); fig.root.traverse((o) => o.isMesh && ms.push(o)); fig.alive = 0; const mid = V(0, 0, 0);
    // children first, so a severed arm does not drag its hand along twice
    for (const m of ms.reverse()) {
      const kids = m.children.filter((k) => !k.isMesh || true); for (const k of [...kids]) m.parent.attach(k);
      const d = this.sever(m, V(0, 0, 0), V(R(7), R(7), R(7)), life * (0.75 + Math.random() * 0.5)); d.v.set(R(0.9), 0.5 + Math.random() * 1.7, R(0.9)).multiplyScalar(pow).add(dir); mid.add(d.o.position);
    }
    mid.divideScalar(ms.length || 1); this.chip(mid, fig.team, fig.type === 'r' ? 70 : 44, pow * 0.95, fig.type === 'r' ? 1.7 : 1.1, dir); this.dust(V(mid.x, 0.1, mid.z), 9, fig.team ? '#c98c7a' : '#e6dcc0', 1.15);
  }

  step(dt) {
    const g = -7.5;
    for (const S of [this.chips, this.sparks]) {
      const sp = S === this.sparks; let any = false;
      for (let i = 0; i < S.n; i++) {
        const o = S.p[i]; if (!o) continue; any = true; o.l -= dt; if (o.l <= 0) { S.p[i] = null; S.m.setMatrixAt(i, HIDE); continue; }
        o.v.y += g * dt * (sp ? 0.6 : 1); o.p.addScaledVector(o.v, dt);
        if (!sp) { if (o.p.y < o.s * 0.5) { o.p.y = o.s * 0.5; o.v.y *= -0.35; o.v.x *= 0.6; o.v.z *= 0.6; o.w.multiplyScalar(0.5); } o.e.x += o.w.x * dt; o.e.y += o.w.y * dt; this.q.setFromEuler(o.e); this.sc.setScalar(o.s * Math.min(1, o.l * 3)); }
        else { this.q.setFromUnitVectors(V(0, 0, 1), o.v.clone().normalize()); this.sc.set(o.s, o.s, o.s * (1 + o.v.length() * 0.6)); }
        S.m.setMatrixAt(i, this.mat.compose(o.p, this.q, this.sc));
      }
      if (any || S.was) S.m.instanceMatrix.needsUpdate = true; S.was = any;
    }
    for (const u of this.puffs) { if (u.l <= 0) continue; u.l -= dt; const k = 1 - u.l / u.L; u.p.position.addScaledVector(u.v, dt * (1 - k)); u.p.scale.setScalar(u.z * (0.5 + 1.8 * ease.out(k))); u.p.material.opacity = 0.5 * (1 - k) ** 1.4; if (u.l <= 0) u.p.visible = false; }
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i], o = d.o; d.l -= dt; if (d.l <= 0) { this.s.remove(o); this.debris.splice(i, 1); continue; }
      if (!d.rest) { d.v.y += g * dt; o.position.addScaledVector(d.v, dt); const w = d.w.length(); if (w > 0.01) o.quaternion.premultiply(this.q.setFromAxisAngle(d.w.clone().divideScalar(w), w * dt)); if (o.position.y < d.r) { o.position.y = d.r; if (d.onHit && d.v.y < -0.8) d.onHit(); d.v.y *= -0.32; d.v.x *= 0.72; d.v.z *= 0.72; d.w.multiplyScalar(0.62); if (Math.abs(d.v.y) < 0.12 && d.v.length() < 0.2) d.rest = true; } }
      if (d.l < 0.45) o.scale.setScalar(Math.max(0.001, d.l / 0.45));
    }
  }
}
