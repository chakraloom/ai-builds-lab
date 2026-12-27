// The place: a stone board on a tidal flat, ringed by standing stones in sea mist.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export const ease = {
  lin: (t) => t, in: (t) => t * t, in3: (t) => t * t * t, out: (t) => 1 - (1 - t) * (1 - t), out3: (t) => 1 - (1 - t) ** 3,
  io: (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2), back: (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2,
};

// All choreography runs on this clock, so slow motion and skipping are just a change of rate.
export class Clock {
  constructor() { this.t = 0; this.rate = 1; this.boost = 1; this.turbo = 1; this.jobs = []; }
  reset() { this.jobs = []; this.rate = 1; this.boost = 1; }
  tween(dur, fn, e = ease.io) { return new Promise((res) => { this.jobs.push({ t: 0, dur: Math.max(dur, 1e-4), fn, e, res }); }); }
  wait(s) { return this.tween(s, () => {}, ease.lin); }
  step(real) {
    const dt = Math.min(real, 0.05) * this.rate * this.boost * this.turbo; this.t += dt;
    const js = this.jobs; this.jobs = [];
    const keep = [];
    for (const j of js) { j.t += dt; const k = Math.min(1, j.t / j.dur); j.fn(j.e(k)); if (k < 1) keep.push(j); else j.res(); }
    this.jobs = keep.concat(this.jobs);
    return dt;
  }
}

const NOISE = `
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
  float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
  float fbm(vec2 p){ return n2(p)*.5 + n2(p*2.1+7.)*.27 + n2(p*4.3+3.)*.15 + n2(p*9.1)*.08; }`;
function stony(mat, scale, lo, hi) {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      vec4 wq = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        wq = instanceMatrix * wq;
      #endif
      vW = (modelMatrix * wq).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;' + NOISE).replace('#include <color_fragment>', `#include <color_fragment>
      vec2 sp = vW.xz * ${scale.toFixed(2)} + vW.y * ${(scale * 0.8).toFixed(2)};
      float st = fbm(sp) * .7 + n2(sp * 14.) * .3;
      diffuseColor.rgb *= mix(${lo.toFixed(2)}, ${hi.toFixed(2)}, st);`);
  };
  return mat;
}

const SIZE = 9.8, HALF = SIZE / 2;
function frameTexture() {
  const N = 2048, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), u = N / SIZE;
  g.fillStyle = '#3a332a'; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '12,9,6' : '150,128,96'},${Math.random() * 0.08})`; const h = Math.random() < 0.5; g.fillRect(Math.random() * N, Math.random() * N, h ? 90 : 2, h ? 2 : 90); }
  // Three-strand plait along each side.
  const strand = (off, side) => {
    const L = N, step = 5, amp = 0.115 * u, mid = 0.5 * u, per = 0.98 * u, pt = (d, k) => mid + amp * Math.sin((d / per) * Math.PI * 2 + (k * Math.PI * 2) / 3);
    const at = (d, k) => { const e = pt(d, k); return side === 0 ? [d, e] : side === 1 ? [d, N - e] : side === 2 ? [e, d] : [N - e, d]; };
    for (let d = off; d < L - off; d += step) {
      const ks = [0, 1, 2].sort((a, b) => Math.cos((d / per) * Math.PI * 2 + (a * Math.PI * 2) / 3) - Math.cos((d / per) * Math.PI * 2 + (b * Math.PI * 2) / 3));
      for (const k of ks) for (const [w, col] of [[0.098, '#1a150f'], [0.062, '#8d7448'], [0.024, '#cbb27a']]) { g.strokeStyle = col; g.lineWidth = w * u; g.lineCap = 'butt'; g.beginPath(); g.moveTo(...at(d - 1, k)); g.lineTo(...at(d + step + 1, k)); g.stroke(); }
    }
  };
  for (let s = 0; s < 4; s++) strand(0.92 * u, s);
  for (const [x, y] of [[0.46, 0.46], [SIZE - 0.46, 0.46], [0.46, SIZE - 0.46], [SIZE - 0.46, SIZE - 0.46]]) for (const [r, w, col] of [[0.3, 0.1, '#1a150f'], [0.3, 0.06, '#8d7448'], [0.3, 0.02, '#cbb27a'], [0.14, 0.09, '#1a150f'], [0.14, 0.05, '#cbb27a']]) { g.strokeStyle = col; g.lineWidth = w * u; g.beginPath(); g.arc(x * u, y * u, r * u, 0, 7); g.stroke(); }
  g.strokeStyle = '#b08d4c'; g.lineWidth = 0.022 * u; g.strokeRect(0.86 * u, 0.86 * u, 8.08 * u, 8.08 * u); g.strokeRect(0.1 * u, 0.1 * u, 9.6 * u, 9.6 * u);
  g.fillStyle = '#e8d6a6'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 ${0.2 * u}px Grenze, serif`;
  for (let i = 0; i < 8; i++) {
    const p = (1.4 + i) * u, put = (t, x, y, r) => { g.save(); g.translate(x, y); g.rotate(r); g.fillText(t, 0, 0); g.restore(); };
    put('abcdefgh'[i], p, N - 0.75 * u, 0); put('abcdefgh'[i], p, 0.75 * u, Math.PI); put(8 - i, 0.75 * u, p, 0); put(8 - i, N - 0.75 * u, p, Math.PI);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export class World {
  constructor(canvas) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    this.dpr = Math.min(devicePixelRatio || 1, 2); r.setPixelRatio(this.dpr);
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.14;
    const s = (this.scene = new THREE.Scene()), fog = new THREE.Color('#93aaa6');
    s.background = fog; s.fog = new THREE.Fog(fog, 13, 40);
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 90);
    this.clock = new Clock(); this.shake = 0; this.cine = false; this.frame = 0; this.slow = 0; this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.sky(); this.lights(); this.ground(); this.board(); this.marks();
    const o = (this.orbit = new OrbitControls(this.camera, canvas));
    o.enableDamping = true; o.enablePan = false; o.minDistance = 5; o.maxDistance = 24; o.minPolarAngle = 0.02; o.maxPolarAngle = 1.36; o.target.set(0, 0, 0); o.rotateSpeed = 0.7;
    this.side = 0; this.top = false; this.resize(); this.goHome(true);
    addEventListener('resize', () => this.resize());
  }

  sky() {
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `varying vec3 d; ${NOISE} void main(){ vec3 v = normalize(d); float h = clamp(v.y, 0., 1.);
        vec3 low = vec3(.575,.665,.65), high = vec3(.17,.29,.32); float sun = pow(max(dot(normalize(vec3(v.x, 0., v.z)), normalize(vec3(-.8,0.,-.6))), 0.), 5.) * exp(-h * 5.);
        vec3 c = mix(low, high, pow(h, .55)); c = mix(c, vec3(.95,.78,.53), sun * .75);
        float cl = fbm(v.xz / (h + .16) * 1.4); c = mix(c, c * 1.22 + .02, smoothstep(.42, .75, cl) * smoothstep(0., .25, h) * .7);
        gl_FragColor = vec4(c, 1.); }` });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(60, 32, 20), m); this.scene.add(dome);
    // Reflections for metal come from a tiny copy of the same light.
    const env = new THREE.Scene(); env.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: `varying vec3 d; void main(){ vec3 v = normalize(d); vec3 c = mix(vec3(.13,.12,.1), vec3(.5,.62,.64), smoothstep(-.15,.25,v.y)); c += vec3(3.4,2.4,1.3) * pow(max(dot(v, normalize(vec3(-.7,.45,-.35))),0.), 26.); c += vec3(.9,1.,1.) * pow(max(dot(v, normalize(vec3(.6,.7,.7))),0.), 10.); gl_FragColor = vec4(c,1.); }` })));
    const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromScene(env, 0.03).texture; this.scene.environmentIntensity = 0.6;
  }

  lights() {
    this.scene.add(new THREE.HemisphereLight('#cfe0df', '#4a4030', 0.5));
    const k = (this.sun = new THREE.DirectionalLight('#ffd59a', 3.5)); k.position.set(-7.5, 8.5, 1.5); k.castShadow = true;
    k.shadow.mapSize.set(2048, 2048); Object.assign(k.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 24 }); k.shadow.bias = -0.0006; k.shadow.normalBias = 0.022;
    this.scene.add(k);
    const f = new THREE.DirectionalLight('#a9cbd0', 0.85); f.position.set(6, 5, 6); this.scene.add(f);
    this.flash = new THREE.PointLight('#ffd98a', 0, 6, 1.6); this.scene.add(this.flash);
  }

  ground() {
    const m = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, near: { value: 13 }, fogC: { value: this.scene.fog.color } }, vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position,1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `varying vec3 w; uniform float t, near; uniform vec3 fogC; ${NOISE} void main(){
        float d = length(w.xz), pool = smoothstep(.47, .56, fbm(w.xz * .23 + 4.));
        float rip = n2(vec2(w.x * 1.3 + fbm(w.xz * .5) * 5., w.z * 5.2));
        vec3 sand = mix(vec3(.27,.27,.215), vec3(.43,.42,.34), rip * .6 + n2(w.xz * 20.) * .25);
        vec3 v = normalize(cameraPosition - w); vec2 q = w.xz * 2.4; float a = n2(q + t * .35) - n2(q - t * .3 + 9.);
        float fr = pow(1. - max(v.y + a * .06, 0.), 3.); vec3 wat = mix(vec3(.13,.2,.2), vec3(.62,.7,.67), clamp(fr + .12, 0., 1.)) + smoothstep(.36,.6,a) * .1;
        vec3 c = mix(sand, wat, pool); c *= mix(.55, 1., smoothstep(6., 10., d));
        c = mix(c, fogC, smoothstep(near, near + 25., length(cameraPosition - w))); gl_FragColor = vec4(c, 1.); #include <colorspace_fragment>
      }`.replace('#include', '\n#include') });
    this.tide = m; const g = new THREE.Mesh(new THREE.CircleGeometry(58, 64), m); g.rotation.x = -Math.PI / 2; g.position.y = -0.95; this.scene.add(g);
    // slab
    const sh = new THREE.CylinderGeometry(6.9, 7.5, 0.8, 26, 3), p = sh.attributes.position; const wob = (x, z) => 1 + 0.045 * Math.sin(Math.atan2(z, x) * 5 + 1) + 0.03 * Math.sin(Math.atan2(z, x) * 11);
    for (let i = 0; i < p.count; i++) { const k = wob(p.getX(i), p.getZ(i)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } sh.computeVertexNormals();
    const rock = stony(new THREE.MeshStandardMaterial({ color: '#565c54', roughness: 0.95, flatShading: true }), 1.1, 0.5, 1.25);
    const slab = new THREE.Mesh(sh, rock); slab.position.y = -0.72; slab.receiveShadow = true; this.scene.add(slab);
    const menhir = stony(new THREE.MeshStandardMaterial({ color: '#83948f', roughness: 1 }), 0.8, 0.6, 1.2);
    let k = 3; const rn = () => { k = (k * 16807) % 2147483647; return k / 2147483647; };
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * Math.PI * 2 + rn() * 0.2, d = 14.5 + rn() * 4.5, h = 3.4 + rn() * 3.6, g2 = new THREE.BoxGeometry(1.1 + rn() * 0.7, h, 0.5 + rn() * 0.35, 3, 9, 3), q = g2.attributes.position;
      for (let j = 0; j < q.count; j++) { const y = q.getY(j) / h + 0.5, n = Math.sin(q.getX(j) * 5 + y * 7 + i) * 0.07 + Math.sin(q.getZ(j) * 9 + y * 23 + i * 3) * 0.05, tp = (1 - y * 0.3) * (1 - 0.35 * y ** 8); q.setX(j, q.getX(j) * tp + n); q.setZ(j, q.getZ(j) * tp + n * 0.6); if (y > 0.95) q.setY(j, q.getY(j) + q.getX(j) * (rn() * 0.3 + 0.35)); }
      g2.computeVertexNormals(); const st = new THREE.Mesh(g2, menhir); st.position.set(Math.cos(a) * d, h / 2 - 1.1, Math.sin(a) * d); st.rotation.set((rn() - 0.5) * 0.14, -a + Math.PI / 2 + (rn() - 0.5) * 0.6, (rn() - 0.5) * 0.16); this.scene.add(st);
    }
  }

  board() {
    const g = new THREE.BoxGeometry(0.986, 0.3, 0.986), m = stony(new THREE.MeshStandardMaterial({ roughness: 0.78 }), 2.4, 0.66, 1.26);
    const t = (this.tiles = new THREE.InstancedMesh(g, m, 64)), M = new THREE.Matrix4(), c = new THREE.Color();
    for (let i = 0; i < 64; i++) { const f = i & 7, r = i >> 3, light = (f + r) & 1; M.setPosition(f - 3.5, -0.15, 3.5 - r); t.setMatrixAt(i, M); c.set(light ? '#8f957f' : '#2f4c4c'); const k = 0.94 + Math.random() * 0.12; c.multiplyScalar(k); t.setColorAt(i, c); }
    t.receiveShadow = true; this.scene.add(t);
    const bed = new THREE.Mesh(new THREE.BoxGeometry(8.1, 0.2, 8.1), new THREE.MeshStandardMaterial({ color: '#15110c' })); bed.position.y = -0.14; this.scene.add(bed);
    const sh = new THREE.Shape(); sh.moveTo(-HALF, -HALF); sh.lineTo(HALF, -HALF); sh.lineTo(HALF, HALF); sh.lineTo(-HALF, HALF); sh.closePath();
    const h = new THREE.Path(); h.moveTo(-4.02, -4.02); h.lineTo(-4.02, 4.02); h.lineTo(4.02, 4.02); h.lineTo(4.02, -4.02); h.closePath(); sh.holes.push(h);
    const e = new THREE.ExtrudeGeometry(sh, { depth: 0.36, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }), uv = e.attributes.uv, p = e.attributes.position;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / SIZE + 0.5, p.getY(i) / SIZE + 0.5);
    this.frameTex = frameTexture(); const fr = new THREE.Mesh(e, new THREE.MeshStandardMaterial({ map: this.frameTex, bumpMap: this.frameTex, bumpScale: 2.2, roughness: 0.6 }));
    fr.rotation.x = -Math.PI / 2; fr.position.y = -0.355; fr.castShadow = fr.receiveShadow = true; this.scene.add(fr); this.frameMesh = fr;
  }
  redrawFrame() { const t = frameTexture(); this.frameMesh.material.map = this.frameMesh.material.bumpMap = t; this.frameTex.dispose(); this.frameTex = t; }

  // Square markers: selection, moves, last move, check, hover.
  marks() {
    const mk = (geo, col, op) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.rotation.x = -Math.PI / 2; m.visible = false; this.scene.add(m); return m; };
    const sq = new THREE.PlaneGeometry(0.985, 0.985), fr = new THREE.Shape(); const q = 0.49, w = 0.435; fr.moveTo(-q, -q); fr.lineTo(q, -q); fr.lineTo(q, q); fr.lineTo(-q, q); fr.closePath(); const ho = new THREE.Path(); ho.moveTo(-w, -w); ho.lineTo(-w, w); ho.lineTo(w, w); ho.lineTo(w, -w); ho.closePath(); fr.holes.push(ho); const fg = new THREE.ShapeGeometry(fr);
    this.m = { last: [mk(sq, '#e0b04a', 0.3), mk(sq, '#e0b04a', 0.42)], sel: mk(sq, '#f3cf6b', 0.55), hover: mk(fg, '#fff3cf', 0.95), check: mk(sq, '#d8301f', 0.62), dots: [], caps: [] };
    for (let i = 0; i < 28; i++) this.m.dots.push(mk(new THREE.CircleGeometry(0.13, 24), '#f7d774', 0.92));
    for (let i = 0; i < 12; i++) this.m.caps.push(mk(new THREE.RingGeometry(0.4, 0.48, 40), '#ff4a2e', 0.95));
  }
  put(m, sq, y = 0.004) { if (sq == null || sq < 0) { m.visible = false; return; } const v = World.at(sq); m.position.set(v.x, y, v.z); m.visible = true; }
  showMoves(list) { this.m.dots.forEach((d) => (d.visible = false)); this.m.caps.forEach((d) => (d.visible = false)); let a = 0, b = 0; for (const [sq, cap] of list) this.put(cap ? this.m.caps[b++] : this.m.dots[a++], sq, 0.008); }
  static at(sq) { return new THREE.Vector3((sq & 7) - 3.5, 0, 3.5 - (sq >> 4)); }

  resize() {
    const w = innerWidth, h = innerHeight; this.renderer.setSize(w, h, false); this.camera.aspect = w / h;
    this.camera.fov = 36; this.camera.updateProjectionMatrix(); if (this.orbit && !this.cine) this.goHome(true);
  }
  homeCam() {
    // Fit the board to the free part of the window; the side panel shifts the centre.
    const menu = document.body.classList.contains('menu'), wide = innerWidth > 900, pan = wide ? (menu ? -Math.min(440, innerWidth * 0.36) : 316) : 0, asp = (innerWidth - Math.abs(pan)) / innerHeight;
    const d = asp > 1.35 ? 14.6 : asp > 1 ? 15.6 : Math.min(27, 16.4 / asp ** 0.92);
    this.orbit.maxDistance = Math.max(24, d * 1.3);
    if (pan) this.camera.setViewOffset(innerWidth, innerHeight, pan / 2, 0, innerWidth, innerHeight); else if (menu && !wide) this.camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.31, innerWidth, innerHeight); else this.camera.clearViewOffset();
    const el = this.top ? 1.565 : asp < 1 ? 1.08 : 0.8, s = this.side ? -1 : 1;
    return { p: new THREE.Vector3(0, Math.sin(el) * d, Math.cos(el) * d * s), t: new THREE.Vector3(0, 0, this.top ? 0 : s * 0.25) };
  }
  goHome(now) {
    const h = this.homeCam(), o = this.orbit, c = this.camera; this.cine = false;
    if (now) { c.position.copy(h.p); o.target.copy(h.t); o.enabled = true; o.update(); return Promise.resolve(); }
    return this.moveCam(h.p, h.t, 0.85).then(() => { o.enabled = true; });
  }
  // Swing around the board centre rather than through it.
  moveCam(p, t, dur, e = ease.io) {
    const c = this.camera, o = this.orbit, p0 = c.position.clone(), t0 = o.target.clone(); o.enabled = false; this.camJob = (this.camJob || 0) + 1; const id = this.camJob;
    const a = p0.clone().sub(t0), b = p.clone().sub(t), sa = new THREE.Spherical().setFromVector3(a), sb = new THREE.Spherical().setFromVector3(b); let dth = sb.theta - sa.theta; while (dth > Math.PI) dth -= 2 * Math.PI; while (dth < -Math.PI) dth += 2 * Math.PI;
    return this.clock.tween(dur, (k) => { if (id !== this.camJob) return; o.target.lerpVectors(t0, t, k); const s = new THREE.Spherical(sa.radius + (sb.radius - sa.radius) * k, sa.phi + (sb.phi - sa.phi) * k, sa.theta + dth * k); c.position.setFromSpherical(s).add(o.target); c.lookAt(o.target); }, e);
  }

  render(real) {
    const dt = this.clock.step(real); this.frame++; this.tide.uniforms.t.value += real;
    if (this.orbit.enabled) this.orbit.update();
    // Mist starts beyond the board, however far back the camera stands.
    const near = Math.max(13, this.camera.position.length() + 1.5); this.scene.fog.near = near; this.scene.fog.far = near + 27; this.tide.uniforms.near.value = near;
    const c = this.camera, sv = c.position.clone();
    if (this.calm) this.shake = 0; if (this.shake > 0.001) { c.position.x += (Math.random() - 0.5) * this.shake; c.position.y += (Math.random() - 0.5) * this.shake; c.position.z += (Math.random() - 0.5) * this.shake; this.shake *= Math.exp(-7 * real); }
    this.renderer.shadowMap.needsUpdate = this.clock.jobs.length > 0 || this.frame % 3 === 0;
    this.renderer.render(this.scene, c); c.position.copy(sv);
    // Drop resolution on slow graphics cards instead of dropping frames.
    if (!document.hidden && real < 0.4) { this.slow = this.slow * 0.96 + real * 0.04; if (this.frame % 90 === 0 && this.frame > 120) { if (this.slow > 0.03 && this.dpr > 0.7) this.dpr = Math.max(0.7, this.dpr * 0.82); else return dt; this.renderer.setPixelRatio(this.dpr); this.renderer.setSize(innerWidth, innerHeight, false); } }
    return dt;
  }
}
