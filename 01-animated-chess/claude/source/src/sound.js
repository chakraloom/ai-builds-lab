// Every sound is synthesised, so there is nothing to download.
let A, out, noise; export const snd = { on: true };
function ctx() {
  if (!A) { A = new (window.AudioContext || window.webkitAudioContext)(); out = A.createDynamicsCompressor(); const g = A.createGain(); g.gain.value = 0.7; out.connect(g).connect(A.destination); noise = A.createBuffer(1, A.sampleRate * 2, A.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  if (A.state === 'suspended') A.resume(); return A;
}
export const wake = () => { try { ctx(); } catch {} };
const env = (g, t, a, v, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
function hiss(f, q, v, d, { a = 0.002, type = 'bandpass', to, at = 0 } = {}) { const t = A.currentTime + at, s = A.createBufferSource(), b = A.createBiquadFilter(), g = A.createGain(); s.buffer = noise; b.type = type; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + d); b.Q.value = q; env(g, t, a, v, d); s.connect(b).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + a + d + 0.05); }
function tone(f, v, d, { a = 0.002, type = 'sine', to, at = 0, vib } = {}) { const t = A.currentTime + at, o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); if (vib) { const l = A.createOscillator(), lg = A.createGain(); l.frequency.value = vib[0]; lg.gain.value = vib[1]; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + a + d); } env(g, t, a, v, d); o.connect(g).connect(out); o.start(t); o.stop(t + a + d + 0.05); }
const S = {
  step: () => { hiss(420, 1, 0.13, 0.05); tone(130, 0.08, 0.05, { to: 70 }); },
  hoof: () => { hiss(900, 3, 0.22, 0.035); tone(210, 0.16, 0.06, { to: 90 }); },
  stomp: () => { tone(80, 0.5, 0.22, { to: 34 }); hiss(300, 0.8, 0.22, 0.12); },
  set: () => { tone(320, 0.14, 0.05, { to: 150 }); hiss(1600, 1.5, 0.1, 0.03); },
  whoosh: () => hiss(500, 1.2, 0.26, 0.2, { a: 0.07, to: 2400 }),
  clash: () => { for (const [f, v] of [[1870, 0.13], [2793, 0.1], [4120, 0.07], [5533, 0.05]]) tone(f * (0.96 + Math.random() * 0.08), v, 0.5 + Math.random() * 0.3, { type: 'triangle' }); hiss(5200, 1, 0.3, 0.05); },
  stab: () => { hiss(2600, 0.8, 0.45, 0.07, { to: 500 }); tone(150, 0.45, 0.16, { to: 48 }); hiss(700, 1.4, 0.3, 0.16, { at: 0.03 }); },
  pull: () => hiss(900, 2, 0.2, 0.16, { a: 0.05, to: 3200 }),
  slice: () => { hiss(3400, 1.4, 0.4, 0.13, { to: 7000 }); tone(3100, 0.05, 0.35, { type: 'triangle' }); },
  crumble: () => { for (let i = 0; i < 13; i++) hiss(280 + Math.random() * 1500, 2.4, 0.26 * (1 - i / 16), 0.07, { at: i * 0.045 + Math.random() * 0.03 }); tone(66, 0.4, 0.45, { to: 30 }); },
  smash: () => { tone(110, 0.95, 0.5, { to: 26 }); hiss(420, 0.6, 0.65, 0.3, { type: 'lowpass' }); S.crumble(); },
  grind: () => hiss(190, 2, 0.13, 0.4, { a: 0.08 }),
  neigh: () => { tone(980, 0.13, 0.75, { type: 'sawtooth', to: 430, a: 0.05, vib: [13, 90] }); hiss(1800, 3, 0.09, 0.6, { a: 0.05, to: 800 }); },
  groan: (p = 1) => { tone(190 * p, 0.17, 0.42, { type: 'sawtooth', to: 88 * p, a: 0.03, vib: [7, 9] }); hiss(620, 3, 0.1, 0.36); },
  holy: () => { for (const f of [261.6, 392, 523.3, 659.3, 784]) tone(f, 0.075, 2.1, { a: 0.5, vib: [5, 3] }); hiss(3000, 1, 0.05, 2, { a: 0.5, to: 7000 }); },
  wring: () => { for (let i = 0; i < 5; i++) hiss(900 + i * 260, 6, 0.3, 0.05, { at: i * 0.07 }); },
  drum: () => { tone(92, 0.7, 0.36, { to: 44 }); hiss(200, 0.8, 0.2, 0.06); },
  check: () => { tone(440, 0.13, 0.5, { type: 'triangle' }); tone(466, 0.13, 0.5, { type: 'triangle' }); S.drum(); },
  horn: () => { for (const [f, at] of [[146.8, 0], [220, 0.38], [293.7, 0.76]]) for (const m of [1, 2, 3]) tone(f * m, 0.17 / m, 0.75, { type: 'sawtooth', a: 0.06, at }); },
  knell: () => { for (const [m, v] of [[1, 0.3], [2.01, 0.16], [2.76, 0.12], [5.4, 0.05]]) tone(131 * m, v, 2.6); },
  tick: () => tone(1400, 0.1, 0.03),
  crown: () => { for (let i = 0; i < 6; i++) tone(1500 + Math.random() * 1700, 0.1 * (1 - i / 7), 0.18, { type: 'triangle', at: i * i * 0.028 }); },
};
export function sfx(n, ...a) { if (!snd.on || !A) return; try { S[n](...a); } catch {} }
