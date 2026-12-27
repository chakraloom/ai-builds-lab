const { chromium } = require('playwright'); const S = process.argv[2];
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
(async () => { const b = await chromium.launch({ args }); const p = await b.newPage({ viewport: { width: 160, height: 110 } }); let errs = 0; p.on('pageerror', (e) => { errs++; console.log('ERR', e.stack.slice(0, 600)); }); p.on('console', (m) => m.type() === 'error' && console.log('CON', m.text()));
 await p.goto('http://localhost:7464/'); await p.evaluate(() => (regicide.world.clock.turbo = 12));
 // the opera game in the menu

 await p.click('#two', { force: true }).catch(() => p.evaluate(() => document.querySelector('#two').click())); await p.evaluate(() => document.querySelector('#go').click());
 const seen = { cap: 0, ep: 0, castle: 0, promo: 0 };
 for (let game = 0; game < 3; game++) { const r = await p.evaluate(async (game) => { const R = regicide; R.begin({ mode: 'local', g: new R.G.g.constructor(['r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1','4k3/pppppppp/8/PPPPPPPP/8/8/8/4K3 b - - 0 1','r3k2r/8/8/8/pppppppp/8/PPPPPPPP/R3K2R w KQkq - 0 1'][game]) }); const G = R.G; const seen = { cap: 0, ep: 0, castle: 0, promo: 0 }; let bad = null; const from = (m) => m & 127, L = 'xpnbrqk'; const uc = (m) => 'abcdefgh'[m & 7] + (((m & 127) >> 4) + 1) + 'abcdefgh'[(m >> 7) & 7] + ((((m >> 7) & 127) >> 4) + 1) + ((m >> 14) & 7 ? L[(m >> 14) & 7] : '');
   for (let i = 0; i < [16,24,44][game] && !G.over; i++) { const l = G.g.legal(); const sp = l.filter((m) => (m >> 17) & 10 || (m >> 14) & 7); const pw = l.filter((m) => (G.g.b[from(m)] & 7) === 1); const m = sp.length ? sp[(Math.random() * sp.length) | 0] : pw.length && Math.random() < (game ? 0.9 : 0) ? pw[(Math.random() * pw.length) | 0] : l[(Math.random() * l.length) | 0]; const f = (m >> 17) & 15; if (f & 1) seen.cap++; if (f & 2) seen.ep++; if (f & 8) seen.castle++; if ((m >> 14) & 7) seen.promo++;
     R.commit(uc(m)); const t0 = Date.now(); while (G.busy) { await new Promise((r) => setTimeout(r, 4)); if (Date.now() - t0 > 40000) { return { bad: 'stuck on ' + uc(m) + ' ' + G.g.fen(), seen }; } }
     const err = !G.over && R.check(); if (err) { bad = err + ' after ' + uc(m); break; } }
   return { bad, seen, plies: G.log.length, over: G.over }; }, game); console.log(JSON.stringify(r)); }
 console.log('errors', errs); await b.close(); })();
