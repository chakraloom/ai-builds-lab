import * as THREE from 'three';
import qrcode from 'qrcode-generator';
import { Chess, uci, from, to, promo, flags, name, CAP, EP, CASTLE, LETTER, typeOf, colorOf, Q } from './chess.js';
import { Figure, HEIGHT } from './figures.js';
import { World, ease } from './world.js';
import { FX } from './fx.js';
import { Director } from './duels.js';
import { sfx, snd, wake } from './sound.js';

const $ = (s) => document.querySelector(s), el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const ARMY = ['Ivory', 'Madder'], FULL = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'], WORTH = [0, 1, 3, 3, 5, 9, 0];
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('regicide.' + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('regicide.' + k, JSON.stringify(v)); } catch {} } };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const opt = Object.assign({ duel: calm ? 'quick' : 'full', sound: true, sym: false }, store.get('opt', {}));

const world = new World($('#scene')), fx = new FX(world), dir = new Director(world, fx);
dir.figs = () => [...figs.values()];
let figs = new Map(), heads = [], G = null, gen = 0;

// ---------- pieces on the board ----------
const glyph = {}; const symbol = (t, c) => (glyph[t + c] ||= (() => { const k = document.createElement('canvas'); k.width = k.height = 96; const g = k.getContext('2d'); g.fillStyle = c ? '#7d231b' : '#f3e6c6'; g.strokeStyle = c ? '#f3dcb8' : '#23180e'; g.lineWidth = 5; g.beginPath(); g.arc(48, 48, 42, 0, 7); g.fill(); g.stroke(); g.fillStyle = g.strokeStyle; g.font = '62px "Segoe UI Symbol","Apple Symbols","Noto Sans Symbols2",serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('♟♞♝♜♛♚'['pnbrqk'.indexOf(t)] + '\ufe0e', 48, 52); const x = new THREE.CanvasTexture(k); x.colorSpace = THREE.SRGBColorSpace; return new THREE.SpriteMaterial({ map: x, depthTest: false, transparent: true, toneMapped: false }); })());
function addFig(p, sq) { const t = LETTER[typeOf(p)], f = new Figure(t, colorOf(p)); f.pos.copy(World.at(sq)); f.sprite = new THREE.Sprite(symbol(t, f.team)); f.sprite.scale.setScalar(0.34); f.sprite.position.y = HEIGHT[t] / f.root.scale.x + 0.24; f.sprite.renderOrder = 9; f.sprite.visible = opt.sym; f.root.add(f.sprite); world.scene.add(f.root); figs.set(sq, f); return f; }
const drop = (f) => world.scene.remove(f.root);
function trophy(p, quiet) {
  const team = colorOf(p), t = LETTER[typeOf(p)], n = heads.filter((h) => h.team === team).length, src = new Figure(t, team), h = src.j[t === 'n' ? 'neck' : 'head'], g = new THREE.Group();
  h.rotation.set(0, 0, 0); h.position.set(0, t === 'n' ? 0.06 : 0, 0); h.traverse((o) => { if (o.name === 'mask') o.position.y = 0; }); g.add(h); const s = src.root.scale.x * (t === 'r' ? 0.62 : t === 'n' ? 0.72 : 0.95), sd = team ? 1 : -1;
  g.position.set(sd * 4.42, 0.03, 3.85 - n * 0.52); g.rotation.y = -sd * Math.PI / 2 + (Math.random() - 0.5) * 0.7; g.scale.setScalar(s); world.scene.add(g); heads.push({ g, team, p });
  if (!quiet) world.clock.tween(0.4, (k) => g.scale.setScalar(s * Math.max(0.01, k)), ease.back);
}
function lay(g, lost = []) { fx.clear(); for (const f of figs.values()) drop(f); figs = new Map(); for (const h of heads) world.scene.remove(h.g); heads = []; for (let s = 0; s < 120; s++) if (!(s & 0x88) && g.b[s]) addFig(g.b[s], s); for (const p of lost) trophy(p, true); }

// ---------- a game ----------
function begin(o) {
  gen++; world.clock.reset(); document.body.classList.remove('cine'); $('#end').hidden = $('#promo').hidden = true; if (G?.worker) G.worker.terminate();
  G = Object.assign({ mode: 'local', g: new Chess(), log: [], queue: [], busy: false, over: null, you: null, names: [...ARMY], sel: -1, cur: -1, clocks: null, minutes: 0 }, o);
  if (G.minutes && G.mode !== 'online') G.clocks = [G.minutes * 6e4, G.minutes * 6e4];
  lay(G.g); world.side = G.you === 1 ? 1 : 0; $('#oFlip').checked = false; marks(); panel(); snd.on = opt.sound && G.mode !== 'attract'; world.goHome(true); world.orbit.autoRotate = G.mode === 'attract' && !calm; world.orbit.autoRotateSpeed = 0.5;
}
const toMove = () => G && !G.over && !G.busy && !G.queue.length && (G.mode === 'local' || ((G.mode === 'ai' || G.mode === 'online') && G.g.side === G.you && G.ready !== false));

function commit(m) {
  const g = G.g, f = from(m), t = to(m), cs = flags(m) & EP ? t + (g.side ? 16 : -16) : t, it = { m, side: g.side, piece: g.b[f], cap: flags(m) & CAP ? g.b[cs] : 0, cs, san: g.san(m) };
  g.make(m); it.res = g.result(); it.chk = g.inCheck(); it.n = G.log.length; G.log.push(it); G.queue.push(it); G.sel = -1; pump();
}
async function pump() {
  if (G.busy) return; G.busy = true; const my = gen; marks(); world.showMoves([]); world.put(world.m.hover, -1); cv.style.cursor = '';
  while (G.queue.length) { const it = G.queue.shift(); world.clock.boost = G.queue.length ? 14 : 1; await act(it); if (my !== gen) return; G.shown = it; marks(); listMoves(); $('#live').textContent = `${ARMY[it.side]}: ${it.san}`; if (it.chk && !it.res) sfx('check'); }
  world.clock.boost = 1; G.busy = false; const last = G.log.at(-1);
  if (last?.res && !G.over) { if (last.res.reason === 'checkmate') { G.busy = true; await mate(last.res); if (my !== gen) return; G.busy = false; } if (G.mode !== 'online') finish(last.res); else if (G.pendingEnd) finish(G.pendingEnd); }
  else if (G.pendingEnd) finish(G.pendingEnd);
  marks(); panel(); next();
}
async function mate(r) { const k = figs.get(G.g.king[r.winner ^ 1]); if (opt.duel === 'off' && G.mode !== 'attract') { await dir.kneel(k); await dir.pose(k, { px: 85, y: 0.07 }, 0.4, ease.in3); sfx('smash'); return; } await dir.mate(k, () => [...figs.values()].filter((f) => f.team === r.winner)); }
async function act(it) {
  const f = from(it.m), t = to(it.m), A = figs.get(f), my = gen; figs.delete(f); const mode = G.mode === 'attract' || G.mode === 'arena' ? 'full' : opt.duel;
  if (it.cap) {
    const V = figs.get(it.cs); V.sprite.visible = false; A.sprite.visible = false; figs.delete(it.cs); figs.set(-1, V); figs.set(-2, A); dir.camera = mode === 'full' && !(calm && G.mode === 'attract');
    if (mode === 'off') { await dir.turn(A, Math.atan2(V.pos.x - A.pos.x, V.pos.z - A.pos.z), 0.12); await dir.walk(A, World.at(it.cs).lerp(A.pos, 0.3), { max: 0.5 }); if (my !== gen) return; sfx('stab'); dir.die(V, V.pos.clone().sub(A.pos).normalize(), 0.9); await dir.travel(A, t); }
    else { if (mode === 'quick') world.clock.boost = Math.max(world.clock.boost, 1.7); await dir.duel(A, V, t, it.n ?? 0); }
    if (my !== gen) return; figs.delete(-1); figs.delete(-2); drop(V); trophy(it.cap); A.sprite.visible = opt.sym;
  } else if (flags(it.m) & CASTLE) { const rf = t > f ? f + 3 : f - 4, rt = t > f ? f + 1 : f - 1, r = figs.get(rf); figs.delete(rf); figs.set(rt, r); figs.set(t, A); await dir.castle(A, t, r, rt); }
  else { figs.set(t, A); await dir.travel(A, t); }
  if (my !== gen) return; figs.set(t, A);
  if (promo(it.m)) { const N = addFig(promo(it.m) | (it.side << 3), t); N.root.visible = false; await dir.promote(A, N, () => (N.root.visible = true), drop); }
}
function finish(r) { if (G.over) return; G.over = r; if (G.mode === 'attract') { const my = gen; setTimeout(() => my === gen && attract(), 5000); return; } marks(); panel(); ending(); if (r.reason !== 'checkmate') sfx(r.winner == null ? 'knell' : 'horn'); }

let think = null;
function next() {
  if (G.over || G.busy) return;
  if (G.mode === 'attract') { const my = gen, u = OPERA[G.log.length]; if (u) world.clock.wait(0.7).then(() => my === gen && commit(G.g.find(u))); return; }
  if (G.mode === 'ai' && G.g.side !== G.you) {
    G.worker ||= new Worker(URL.createObjectURL(new Blob([__WORKER__], { type: 'text/javascript' }))); const my = gen, n = G.log.length, t0 = performance.now();
    G.worker.onmessage = (e) => { if (my !== gen || e.data.id !== n) return; setTimeout(() => { if (my === gen && !G.over && G.log.length === n) commit(G.g.find(e.data.move)); }, Math.max(0, 450 - (performance.now() - t0))); };
    G.worker.postMessage({ id: n, moves: G.log.map((i) => uci(i.m)), level: G.level }); panel();
  }
  document.title = toMove() && G.mode === 'online' ? 'Your move | Regicide' : 'Regicide';
}
function takeBack() {
  if (G.busy || !G.log.length) return; let n = G.mode === 'ai' ? (G.g.side === G.you || G.over ? 2 : 1) : 1; if (G.mode === 'ai' && G.over && G.g.side !== G.you) n = 1; if (G.log.length < n) return;
  gen++; world.clock.reset(); if (G.worker) { G.worker.terminate(); G.worker = null; } for (; n; n--) { G.g.undo(); G.log.pop(); } G.over = null; G.queue = []; G.sel = -1; G.shown = G.log.at(-1); $('#end').hidden = true; lay(G.g, G.log.filter((i) => i.cap).map((i) => i.cap)); world.goHome(true); marks(); listMoves(); panel(); next();
}

// ---------- marks and input ----------
const targets = () => (G.sel < 0 ? [] : G.g.legal().filter((m) => from(m) === G.sel));
function marks() {
  const m = world.m, l = G?.shown, live = G && G.mode !== 'attract' && G.mode !== 'arena'; world.put(m.last[0], live && l && !G.busy ? from(l.m) : -1, 0.003); world.put(m.last[1], live && l && !G.busy ? to(l.m) : -1, 0.003);
  world.put(m.check, live && !G.busy && !G.over && G.g.inCheck() ? G.g.king[G.g.side] : -1, 0.005); world.put(m.sel, G?.sel ?? -1, 0.006); if (G) world.showMoves(targets().filter((x) => !promo(x) || promo(x) === Q).map((x) => [to(x), flags(x) & CAP]));
}
const ray = new THREE.Raycaster(), pt = new THREE.Vector2(), flat = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitP = new THREE.Vector3(), capsule = new THREE.Box3();
function under(e) {
  pt.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2); ray.setFromCamera(pt, world.camera); const c = [];
  for (const [s, f] of figs) { if (s < 0) continue; const w = f.type === 'r' ? 0.33 : 0.24; capsule.min.set(f.pos.x - w, 0, f.pos.z - w); capsule.max.set(f.pos.x + w, HEIGHT[f.type], f.pos.z + w); const h = ray.ray.intersectBox(capsule, hitP); if (h) c.push([h.distanceTo(ray.ray.origin), s]); }
  c.sort((a, b) => a[0] - b[0]); const o = c.map((x) => x[1]); if (ray.ray.intersectPlane(flat, hitP)) { const f = Math.floor(hitP.x + 4), r = Math.floor(4 - hitP.z); if (f >= 0 && f < 8 && r >= 0 && r < 8) o.push((r << 4) | f); }
  const tg = new Set(targets().map(to)), mine = (s) => G.g.b[s] && colorOf(G.g.b[s]) === G.g.side; // a tall piece never hides the square you mean
  if (G.freeAt !== G.log.length) { G.freeAt = G.log.length; G.free = new Set(G.g.legal().map(from)); }
  return o.find((s) => tg.has(s)) ?? o.find((s) => G.free.has(s)) ?? o.find(mine) ?? o.at(-1) ?? -1;
}
function choose(sq) {
  if (!toMove() || !$('#promo').hidden) return; const ms = sq < 0 ? [] : targets().filter((m) => to(m) === sq);
  if (ms.length) { if (promo(ms[0])) { G.promo = ms; $('#promo').hidden = false; $('#promo button').focus(); } else play(ms[0]); return; }
  G.sel = sq >= 0 && sq !== G.sel && G.g.b[sq] && colorOf(G.g.b[sq]) === G.g.side ? sq : -1; if (G.sel >= 0) { sfx('tick'); const f = figs.get(sq); dir.pose(f, { y: 0.07 }, 0.1).then(() => dir.pose(f, { y: 0 }, 0.12)); } marks();
}
function play(m) { if (G.mode === 'online') net({ t: 'move', n: G.log.length, u: uci(m) }); commit(m); }
$('#promo').onclick = (e) => { const p = +e.target.dataset.p; if (!p) return; $('#promo').hidden = true; const m = G.promo.find((x) => promo(x) === p); if (toMove()) play(m); };
const cv = $('#scene'); let down = null;
cv.addEventListener('pointerdown', (e) => { wake(); if (!e.isPrimary) { down = null; return; } const s = toMove() ? under(e) : -1, own = s >= 0 && G.g.b[s] && colorOf(G.g.b[s]) === G.g.side; down = { x: e.clientX, y: e.clientY, s, own }; if (own && world.orbit.enabled) { world.orbit.enabled = false; down.lock = true; if (G.sel !== s) { choose(s); down.fresh = true; } } }, true);
addEventListener('pointermove', (e) => { if (e.target !== cv && !down) return; const ok = toMove(); const s = ok ? under(e) : -1; world.put(world.m.hover, ok && s >= 0 && (targets().some((m) => to(m) === s) || (G.g.b[s] && colorOf(G.g.b[s]) === G.g.side)) ? s : -1, 0.01); cv.style.cursor = world.m.hover.visible ? 'pointer' : ''; });
addEventListener('pointerup', (e) => { if (!down) return; const d = down, far = Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8; down = null; if (d.lock) world.orbit.enabled = true; if (!toMove()) return; if (d.own) { const s = under(e); if (far) { if (s !== d.s && targets().some((m) => to(m) === s)) choose(s); } else if (!d.fresh) choose(d.s); } else if (!far) choose(under(e)); });
addEventListener('pointercancel', () => { if (down?.lock) world.orbit.enabled = true; down = null; });
const skip = () => { if (document.body.classList.contains('cine')) { const my = gen; world.clock.boost = 14; const w = () => my !== gen || !document.body.classList.contains('cine') ? (world.clock.boost = 1) : requestAnimationFrame(w); w(); } };
$('#skip').onclick = skip;
addEventListener('keydown', (e) => {
  if (e.key === ' ' && document.body.classList.contains('cine')) { e.preventDefault(); skip(); return; } if (document.activeElement !== cv || !G || !toMove()) return;
  const v = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
  if (v) { e.preventDefault(); const s = world.side ? -1 : 1; if (G.cur < 0) G.cur = G.g.king[G.g.side]; else { const f = (G.cur & 7) + v[0] * s, r = (G.cur >> 4) + v[1] * s; if (f >= 0 && f < 8 && r >= 0 && r < 8) G.cur = (r << 4) | f; } world.put(world.m.hover, G.cur, 0.01); const p = G.g.b[G.cur]; $('#live').textContent = name(G.cur) + (p ? `, ${ARMY[colorOf(p)]} ${FULL[typeOf(p)]}` : ', empty'); }
  else if (e.key === 'Enter' && G.cur >= 0) { e.preventDefault(); choose(G.cur); } else if (e.key === 'Escape') { G.sel = -1; marks(); }
});

// ---------- side panel ----------
const WHY = { checkmate: 'Checkmate', stalemate: 'Stalemate', material: 'Neither side can give mate', fifty: 'Fifty moves without a capture or pawn move', repetition: 'The same position came up three times', time: 'Time ran out', resign: 'Resignation', agreed: 'Draw agreed' };
const clockText = (ms) => { ms = Math.max(0, ms); const s = Math.ceil(ms / 1000); return ms < 10000 ? (ms / 1000).toFixed(1) : `${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`; };
function listMoves() { const o = $('#moves'); if (!G.log.length) { o.innerHTML = `<li class="none">${G.mode === 'online' && G.ready === false ? 'Waiting for your friend.' : 'Ivory moves first. Select a piece to see where it can go.'}</li>`; return; } const n = G.log.indexOf(G.shown); let h = ''; for (let i = 0; i <= n; i += 2) h += `<li><span>${i / 2 + 1}</span>${[i, i + 1].map((k) => (k <= n ? `<b${k === n ? ' class="now"' : ''}>${G.log[k].san}</b>` : '')).join('')}</li>`; o.innerHTML = h; o.scrollTop = 1e6; }
function panel() {
  const on = G.mode === 'ai' || G.mode === 'local' || G.mode === 'online'; $('#panel').hidden = !on; if (!on) return; const near = world.side; let bal = 0; for (let i = 0; i < 128; i++) if (!(i & 0x88) && G.g.b[i]) bal += WORTH[typeOf(G.g.b[i])] * (colorOf(G.g.b[i]) ? -1 : 1);
  for (const [id, c] of [['#me', near], ['#foe', near ^ 1]]) { const w = $(id), lead = c ? -bal : bal; w.className = `who ${c ? 'madder' : 'ivory'}${!G.over && G.ready !== false && G.g.side === c ? ' turn' : ''}`; w.children[1].textContent = G.names[c]; const st = G.mode === 'online' && G.here && !G.here[c] && G.ready !== false ? 'Disconnected, waiting' : G.mode === 'ai' && c !== G.you && G.g.side === c && !G.over && !G.busy ? 'Thinking' : G.names[c] === ARMY[c] ? (!G.over && G.g.side === c ? 'To move' : 'Waiting') : ARMY[c]; w.children[3].textContent = st + (lead > 0 ? `${st ? ', ahead' : 'Ahead'} by ${lead}` : ''); }
  drawClocks(); listMoves();
  const a = $('#acts'); a.innerHTML = ''; const b = (t, f, off, c = '') => { const x = el(`<button class="${c}">${t}</button>`); x.disabled = !!off; x.onclick = f; a.append(x); };
  if (G.mode === 'online' && G.you != null) { const oth = G.draw === (G.you ^ 1); b(oth ? 'Accept draw' : G.draw === G.you ? 'Draw offered' : 'Offer draw', () => net({ t: 'draw' }), G.over || G.ready === false || G.draw === G.you, oth ? 'main' : ''); b('Resign', sure(() => net({ t: 'resign' })), G.over || G.ready === false); const s = el('<select class="wide" aria-label="Say something"><option value="">Say something</option></select>'); SAY.forEach((t, i) => s.append(new Option(t, i))); s.onchange = () => { if (s.value) net({ t: 'say', i: +s.value }); s.value = ''; }; a.append(s); b('Leave game', sure(leave), false, 'wide'); }
  else if (G.mode === 'online') b('Stop watching', leave, false, 'wide');
  else { b('Take back', takeBack, G.busy || G.log.length < (G.mode === 'ai' ? 2 : 1) || G.clocks); b('Resign', sure(() => finish({ winner: (G.mode === 'ai' ? G.you : G.g.side) ^ 1, reason: 'resign' })), G.over || G.busy || !G.log.length); b('Leave game', sure(leave), false, 'wide'); }
}
// Two taps for anything that ends the game.
const sure = (f) => (e) => { const b = e.currentTarget; if (b.dataset.y || G.over || !G.log.length) return f(); b.dataset.y = 1; const t = b.textContent; b.textContent = 'Tap again to confirm'; setTimeout(() => { if (b.isConnected) { b.textContent = t; delete b.dataset.y; } }, 2600); };
function drawClocks() { if (!G || $('#panel').hidden) return; for (const [id, c] of [['#me', world.side], ['#foe', world.side ^ 1]]) { const w = $(id), v = G.clocks ? clockText(G.clocks[c]) : ''; if (w.children[2].textContent !== v) w.children[2].textContent = v; w.classList.toggle('low', !!G.clocks && G.clocks[c] < 20000); } }
function ending() {
  const r = G.over, me = G.you; $('#endT').textContent = r.winner == null ? 'A draw' : me == null || G.mode === 'local' ? `${ARMY[r.winner]} wins` : r.winner === me ? 'You win' : 'You lose'; $('#endP').textContent = `${WHY[r.reason]}${r.reason === 'checkmate' ? ` in ${Math.ceil(G.log.length / 2)} move${G.log.length > 2 ? 's' : ''}` : ''}.`; const b = $('#endB'); b.innerHTML = ''; const add = (t, f, c = '') => { const x = el(`<button class="${c}">${t}</button>`); x.onclick = () => f(x); b.append(x); };
  if (G.mode === 'online') { if (me != null) add('Rematch', (x) => { x.disabled = true; x.textContent = 'Waiting for your friend'; net({ t: 'rematch' }); }, 'main'); } else add('Play again', () => begin({ mode: G.mode, level: G.level, you: G.mode === 'ai' ? G.you ^ 1 : null, minutes: G.minutes, names: G.mode === 'ai' ? [G.names[1], G.names[0]] : [...ARMY] }), 'main'), next0();
  add('Look at the board', () => ($('#end').hidden = true)); add('Menu', leave); $('#end').hidden = false; $('#endB button').focus({ preventScroll: true });
}
const next0 = () => { const b = $('#endB button'), f = b.onclick; b.onclick = () => { f(); next(); }; };
function leave() { if (ws) { const w = ws; ws = null; w.close(); } try { sessionStorage.removeItem('regicide.seat'); } catch {} if (location.hash) history.replaceState(null, '', location.pathname); home(); }

// ---------- options ----------
const save = () => store.set('opt', opt); $('#oDuel').value = opt.duel; $('#oSound').checked = opt.sound; $('#oSym').checked = opt.sym;
$('#oDuel').onchange = (e) => { opt.duel = e.target.value; save(); }; $('#oSound').onchange = (e) => { snd.on = opt.sound = e.target.checked; wake(); save(); }; $('#oSym').onchange = (e) => { opt.sym = e.target.checked; for (const f of figs.values()) f.sprite.visible = opt.sym; save(); };
$('#oTop').onchange = (e) => { world.top = e.target.checked; if (!world.cine) world.goHome(); }; $('#oFlip').onchange = () => { world.side ^= 1; if (!world.cine) world.goHome(); panel(); };

// ---------- menu ----------
const OPERA = 'e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5 c3b5 c6b5 c4b5 b8d7 e1c1 a8d8 d1d7 d8d7 h1d1 e7e6 b5d7 f6d7 b3b8 d7b8 d1d8'.split(' ');
const menu = $('#menu'); const view = (h) => { menu.innerHTML = h; menu.hidden = false; menu.scrollTop = 0; document.body.classList.add('menu'); };
const seg = (n, title, opts, v) => `<fieldset><legend>${title}</legend><div class="seg">${opts.map(([k, t]) => `<label><input type="radio" name="${n}" value="${k}"${String(k) === String(v) ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div></fieldset>`;
const val = (n) => menu.querySelector(`[name=${n}]:checked`).value, back = '<button class="plain" id="back">Back to menu</button>';
const SIDES = [['0', 'Ivory, first'], ['1', 'Madder'], ['r', 'Random']], CLOCK = [[0, 'None'], [3, '3 min'], [5, '5 min'], [10, '10 min'], [15, '15 min']];
const start = (o) => { menu.hidden = true; document.body.classList.remove('menu'); begin(o); next(); cv.focus({ preventScroll: true }); };
function attract() { begin({ mode: 'attract' }); world.clock.wait(1.2).then(next); }
function home() {
  view(`<h1>Regicide</h1><p class="lead">Chess where every capture is a fight to the death.</p><div class="stack"><button class="pick main" id="ai">Play the computer<small>Three strengths, with or without a clock</small></button><button class="pick" id="net">Invite a friend<small>They join from their own phone or laptop, live</small></button><button class="pick" id="two">Two players, one screen<small>Take turns on this device</small></button><button class="pick" id="arena">Watch the duels<small>Pick who kills whom</small></button></div>`);
  if (G?.mode !== 'attract') attract(); $('#ai').onclick = () => { wake(); setupAI(); }; $('#two').onclick = () => { wake(); setupTwo(); }; $('#net').onclick = () => { wake(); setupNet(); }; $('#arena').onclick = () => { wake(); arena(); };
}
const goBack = () => ($('#back').onclick = home);
function setupAI() { const p = store.get('ai', { level: 'medium', side: '0', min: 0 }); view(`<h2>Play the computer</h2>${seg('level', 'Strength', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], p.level)}${seg('side', 'Your army', SIDES, p.side)}${seg('min', 'Clock', CLOCK, p.min)}<button class="main" id="go">Start game</button>${back}`); goBack(); $('#go').onclick = () => { const s = val('side'), you = s === 'r' ? (Math.random() * 2) | 0 : +s, level = val('level'); store.set('ai', { level, side: s, min: +val('min') }); const names = ['', '']; names[you] = 'You'; names[you ^ 1] = `Computer (${level})`; start({ mode: 'ai', you, level, minutes: +val('min'), names }); }; }
function setupTwo() { view(`<h2>Two players, one screen</h2><p>Ivory sits at the near side. Pass the device after each move.</p>${seg('min', 'Clock', CLOCK, 0)}<button class="main" id="go">Start game</button>${back}`); goBack(); $('#go').onclick = () => start({ mode: 'local', minutes: +val('min') }); }
function arena() {
  const P = [['p', 'Pawn'], ['n', 'Knight'], ['b', 'Bishop'], ['r', 'Rook'], ['q', 'Queen'], ['k', 'King']]; view(`<h2>Watch the duels</h2><p>Each piece kills in its own way, and each dies in its own way.</p>${seg('a', 'Attacker', P, 'n')}${seg('v', 'Victim', P.slice(0, 5), 'n')}<button class="main" id="go">Fight</button>${back}`); goBack(); let k = 0;
  const set = () => { const a = LETTER.indexOf(val('a')), v = LETTER.indexOf(val('v')), g = new Chess('8/8/8/8/8/8/8/8 w - - 0 1'), f = a === 2 ? 0x22 : 0x23, t = a === 1 ? 0x34 : a === 2 ? 0x43 : a === 3 || a === 5 ? 0x45 : 0x43; g.b[f] = a; g.b[t] = v | 8; begin({ mode: 'arena', g }); snd.on = opt.sound; return [f, t, a, v]; };
  set(); menu.querySelectorAll('input').forEach((i) => (i.onchange = set)); $('#go').onclick = async () => { const [f, t, a, v] = set(), my = gen, b = $('#go'); b.textContent = 'Fight again'; G.busy = true; await act({ m: f | (t << 7) | (CAP << 17), side: 0, piece: a, cap: v | 8, cs: t, n: k++ }); if (my === gen) G.busy = false; };
}

// ---------- playing over the local network ----------
const SAY = ['Good luck!', 'Nice move.', 'Ouch.', 'That was brutal.', 'Take your time.', 'Good game.']; let ws = null, tries = 0;
const net = (o) => ws?.readyState === 1 && ws.send(JSON.stringify(o)), served = location.protocol.startsWith('http');
function setupNet(err) {
  if (!served) { view(`<h2>Invite a friend</h2><p>This page was opened as a file, so no one else can reach it. Close it, then open <b>start-windows.bat</b> (or start-mac.command, start-linux.sh) in the same folder. The game will reopen with invites switched on.</p>${back}`); goBack(); return; }
  view(`<h2>Invite a friend</h2><p>You both need to be on the same Wi-Fi or network. Nothing goes over the internet.</p>${err ? `<p class="err">${esc(err)}</p>` : ''}<div><label class="f" for="nm">Your name</label><input type="text" id="nm" maxlength="18" value="${esc(store.get('name', ''))}" placeholder="Player 1"></div>${seg('side', 'Your army', SIDES, 'r')}${seg('min', 'Clock', CLOCK, 10)}<button class="main" id="go">Create invite</button><div><label class="f" for="code">Or join with a code</label><div class="row"><input type="text" id="code" maxlength="5" style="flex:1;width:0" autocapitalize="characters" placeholder="ABCDE"><button id="join">Join</button></div></div>${back}`); goBack();
  const nm = () => { const n = $('#nm').value.trim(); store.set('name', n); return n; }; $('#go').onclick = () => connect({ t: 'create', name: nm() || 'Player 1', side: val('side'), min: +val('min') }); $('#join').onclick = () => { const c = $('#code').value.trim().toUpperCase(); if (c) connect({ t: 'join', code: c, name: nm() || 'Player 2' }); };
}
function joinView(code) { view(`<h2>You have been challenged</h2><p>Enter your name to sit down at table ${esc(code)}.</p><div><label class="f" for="nm">Your name</label><input type="text" id="nm" maxlength="18" value="${esc(store.get('name', ''))}" placeholder="Player 2"></div><button class="main" id="go">Join game</button>${back}`); attract(); $('#back').onclick = leave; $('#go').onclick = () => { wake(); const n = $('#nm').value.trim(); store.set('name', n); connect({ t: 'join', code, name: n || 'Player 2' }); }; }
function connect(hello) {
  const w = (ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`)); w.onopen = () => { tries = 0; w.send(JSON.stringify(hello)); }; w.onmessage = (e) => w === ws && heard(JSON.parse(e.data));
  w.onclose = () => { if (w !== ws) return; let seat = null; try { seat = JSON.parse(sessionStorage.getItem('regicide.seat')); } catch {} if (!seat) { ws = null; setupNet('Could not reach the game server. Check that its window is still open.'); return; } if (tries++ === 0) say('Connection lost. Reconnecting.'); setTimeout(() => w === ws && connect({ t: 'resume', ...seat }), Math.min(4000, 500 * tries)); };
}
function say(t, who) { const p = el(`<p>${who ? `<b>${esc(who)}:</b> ` : ''}${esc(t)}</p>`); $('#says').append(p); while ($('#says').children.length > 2) $('#says').firstChild.remove(); setTimeout(() => p.remove(), 6000); }
function heard(m) {
  if (m.t === 'error') { try { sessionStorage.removeItem('regicide.seat'); } catch {} const w = ws; ws = null; w?.close(); if (location.hash) history.replaceState(null, '', location.pathname); if (G.mode === 'online') home(); setupNet(m.m); return; }
  if (m.t === 'seat') { try { sessionStorage.setItem('regicide.seat', JSON.stringify({ code: m.code, token: m.token })); } catch {} history.replaceState(null, '', '#' + m.code); return; }
  if (m.t === 'say') { say(SAY[m.i], m.name); return; } if (m.t !== 'state') return;
  if (!m.ready && !m.moves.length) { invite(m); return; }
  if (G.mode !== 'online' || G.game !== m.game) { start({ mode: 'online', game: m.game, you: m.you, minutes: m.min, names: m.names, ready: true }); for (const u of m.moves) { const g = G.g, x = g.find(u), f = from(x), t = to(x), cs = flags(x) & EP ? t + (g.side ? 16 : -16) : t, it = { m: x, side: g.side, cap: flags(x) & CAP ? g.b[cs] : 0, cs, san: g.san(x) }; g.make(x); G.log.push(it); } if (G.log.length) { G.shown = G.log.at(-1); lay(G.g, G.log.filter((i) => i.cap).map((i) => i.cap)); } sfx('horn'); }
  const mine = G.log.map((i) => uci(i.m)); if (mine.some((u, i) => i < m.moves.length && u !== m.moves[i]) || mine.length > m.moves.length + 1 || (mine.length > m.moves.length && m.bad)) { G.game = null; heard(m); return; }
  Object.assign(G, { names: m.names, here: m.here, draw: m.draw, clocks: m.clocks && [...m.clocks], lag: m.lag, running: m.running }); for (const u of m.moves.slice(mine.length)) commit(G.g.find(u));
  if (m.draw === (G.you ^ 1) && G.you != null && !G.asked) say('offers a draw.', G.names[m.draw]); G.asked = m.draw === (G.you ^ 1);
  if (m.over && !G.over) { G.pendingEnd = m.over; if (!G.busy) finish(m.over); } if (m.over && m.rematch != null && m.rematch !== G.you && G.you != null && !$('#end').hidden) $('#endP').textContent = `${G.names[m.rematch]} wants a rematch.`; panel(); if (!G.busy) next();
}
function invite(m) {
  const urls = m.urls.map((u) => `${u}/#${m.code}`), q = qrcode(0, 'M'); q.addData(urls[0]); q.make();
  view(`<h2>Waiting for your friend</h2><p>Send them this link, or let them scan the code. They must be on the same network as you.</p><div class="link">${esc(urls[0])}</div><div class="row"><button class="main" id="copy">Copy link</button><span>Table code <b>${m.code}</b></span></div><div class="qr">${q.createSvgTag({ scalable: true, margin: 0 })}</div>${urls.length > 1 ? `<p>If that link does not open for them, try ${urls.slice(1).map((u) => `<b>${esc(u)}</b>`).join(' or ')}.</p>` : ''}<button class="plain" id="back">Cancel invite</button>`); if (G?.mode !== 'attract') attract(); $('#back').onclick = leave;
  $('#copy').onclick = async (e) => { const b = e.target; try { await navigator.clipboard.writeText(urls[0]); } catch { const r = document.createRange(); r.selectNode($('.link')); getSelection().removeAllRanges(); getSelection().addRange(r); document.execCommand('copy'); } b.textContent = 'Link copied'; };
}

// ---------- loop ----------
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const real = Math.min(1, (now - last) / 1000); last = now; fx.step(world.render(real)); const t = world.clock.t; for (const f of figs.values()) f.update(t);
  if (G?.clocks && !G.over) { if (G.mode === 'online') { if (G.running != null) { const lag = Math.max(0, (G.lag || 0) - real * 1000), used = real * 1000 - ((G.lag || 0) - lag); G.lag = lag; G.clocks[G.running] -= used; } } else if (G.log.length && !G.busy) { G.clocks[G.g.side] -= real * 1000; if (G.clocks[G.g.side] <= 0) finish(G.g.canMate(G.g.side ^ 1) ? { winner: G.g.side ^ 1, reason: 'time' } : { winner: null, reason: 'material' }); } drawClocks(); }
}
window.regicide = { get G() { return G; }, world, commit: (u) => commit(G.g.find(u)), choose, begin, next,
  check() { let n = 0; for (let s = 0; s < 120; s++) if (!(s & 0x88)) { const p = G.g.b[s], f = figs.get(s); if (!p !== !f || (p && (LETTER[typeOf(p)] !== f.type || colorOf(p) !== f.team || f.pos.distanceTo(World.at(s)) > 0.02 || !f.root.visible || Math.abs(Math.sin((f.root.rotation.y - f.home) / 2)) > 0.05))) return 'mismatch at ' + name(s); if (p) n++; } return figs.size !== n ? 'extra figures' : null; } }; // handy in the console
document.fonts.load('600 20px Grenze').then(() => world.redrawFrame()).catch(() => {});
let seat = null; try { seat = JSON.parse(sessionStorage.getItem('regicide.seat')); } catch {} const code = location.hash.slice(1).toUpperCase();
if (served && seat && (!code || code === seat.code)) { home(); connect({ t: 'resume', ...seat }); } else if (served && /^[A-Z2-9]{5}$/.test(code)) joinView(code); else home();
requestAnimationFrame(loop);
