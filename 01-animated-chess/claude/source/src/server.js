// Regicide local server. Serves the game and referees online matches. Only private-network addresses are answered.
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { randomBytes, randomInt } from 'node:crypto'; import { spawn } from 'node:child_process';
import { WebSocketServer } from 'ws'; import { Chess, flags, CAP } from './chess.js';

const args = process.argv.slice(2), solo = args.includes('--only-me'), quiet = args.includes('--no-open'); let port = +(args.find((a) => /^\d+$/.test(a)) || 7464);
const page = fs.readFileSync(path.join(__dirname, 'index.html'));
const isLocal = (ip = '') => { ip = ip.replace(/^::ffff:/, ''); return ip === '::1' || /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip) || /^f[cde]/i.test(ip); };
const FAKE = /virtual|vmware|vbox|vethernet|wsl|docker|hyper-v|loopback|tailscale|zerotier|vpn|^br-|^veth|^utun/i;
function urls() { if (solo) return [`http://localhost:${port}`]; const a = []; for (const [n, l] of Object.entries(os.networkInterfaces())) for (const i of l) if (i.family === 'IPv4' && !i.internal && isLocal(i.address) && !i.address.startsWith('169.254')) a.push([FAKE.test(n) || i.address.startsWith('192.168.56.') ? 1 : 0, i.address]); a.sort((x, y) => x[0] - y[0]); return a.length ? a.slice(0, 3).map((x) => `http://${x[1]}:${port}`) : [`http://localhost:${port}`]; }

const srv = http.createServer((q, r) => {
  if (!isLocal(q.socket.remoteAddress)) { q.socket.destroy(); return; } const p = q.url.split(/[?#]/)[0];
  if (p !== '/' && p !== '/index.html') { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; connect-src 'self' ws:; base-uri 'none'; form-action 'none'" }); r.end(page);
});

const rooms = new Map(), ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', GRACE = { cap: 7500, move: 1300 }; // time given back for watching the animation
const wss = new WebSocketServer({ noServer: true, maxPayload: 2048 });
srv.on('upgrade', (q, s, h) => { let same = false; try { same = new URL(q.headers.origin).host === q.headers.host; } catch {} if (!isLocal(s.remoteAddress) || !same || q.url !== '/ws' || wss.clients.size > 64) { s.destroy(); return; } wss.handleUpgrade(q, s, h, (w) => wss.emit('connection', w)); });

const clean = (n) => String(n ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 18) || 'Player';
const running = (r) => (r.min && !r.over && r.moves.length ? r.g.side : null);
function spent(r) { return Math.max(0, Date.now() - r.at - r.grace); }
function state(r, i, bad) { const c = r.min ? [...r.clocks] : null, k = running(r); if (k != null) c[k] -= spent(r); return { t: 'state', game: r.game, code: r.code, you: i, ready: r.seats.every(Boolean), names: r.seats.map((s, j) => s?.name || ['Ivory', 'Madder'][j]), here: r.seats.map((s) => !!s?.ws), min: r.min, moves: r.moves, clocks: c, running: k, lag: k == null ? 0 : Math.max(0, r.at + r.grace - Date.now()), draw: r.draw, over: r.over, rematch: r.rematch, urls: urls(), bad }; }
const send = (w, o) => w?.readyState === 1 && w.send(JSON.stringify(o));
function cast(r) { r.seats.forEach((s, i) => s && send(s.ws, state(r, i))); for (const w of r.watch) send(w, state(r, null)); r.touch = Date.now(); }
function arm(r) { clearTimeout(r.timer); const k = running(r); if (k == null) return; r.timer = setTimeout(() => { end(r, r.g.canMate(k ^ 1) ? { winner: k ^ 1, reason: 'time' } : { winner: null, reason: 'material' }, k); }, Math.max(0, r.clocks[k] - spent(r) + Math.max(0, r.at + r.grace - Date.now())) + 30); }
function end(r, res, flag) { if (r.over) return; const k = running(r); if (k != null) r.clocks[k] = flag === k ? 0 : Math.max(0, r.clocks[k] - spent(r)); r.over = res; r.draw = null; clearTimeout(r.timer); cast(r); }
function fresh(r) { clearTimeout(r.timer); Object.assign(r, { g: new Chess(), moves: [], clocks: [r.min * 6e4, r.min * 6e4], over: null, draw: null, rematch: null, at: Date.now(), grace: 0, game: (r.game || 0) + 1 }); }

wss.on('connection', (w) => {
  let r = null, me = null; w.alive = true; w.on('pong', () => (w.alive = true)); w.on('error', () => {});
  const sit = (room, i, s) => { r = room; me = s; if (s.ws && s.ws !== w) { s.ws.replaced = true; s.ws.close(); } s.ws = w; send(w, { t: 'seat', code: r.code, token: s.token }); cast(r); };
  const idx = () => r.seats.indexOf(me);
  w.on('message', (d) => {
    let m; try { m = JSON.parse(d); } catch { return; } if (!m || typeof m !== 'object') return;
    if (!r) {
      if (m.t === 'create') { if (rooms.size > 200) return send(w, { t: 'error', m: 'Too many tables are open. Restart the server.' }); let c; do c = Array.from({ length: 5 }, () => ABC[randomInt(ABC.length)]).join(''); while (rooms.has(c)); const i = m.side === '0' ? 0 : m.side === '1' ? 1 : randomInt(2), room = { code: c, seats: [null, null], watch: new Set(), min: [0, 3, 5, 10, 15].includes(m.min) ? m.min : 0 }; fresh(room); rooms.set(c, room); const s = { name: clean(m.name), token: randomBytes(16).toString('hex') }; room.seats[i] = s; return sit(room, i, s); }
      const room = rooms.get(String(m.code || '').toUpperCase()); if (!room) return send(w, { t: 'error', m: 'That table is closed. Ask your friend for a new link.' });
      if (m.t === 'resume') { const s = room.seats.find((x) => x && x.token === m.token); return s ? sit(room, 0, s) : send(w, { t: 'error', m: 'That seat is no longer yours.' }); }
      if (m.t === 'join') { const i = room.seats.indexOf(null); if (i >= 0) { const s = { name: clean(m.name), token: randomBytes(16).toString('hex') }; room.seats[i] = s; return sit(room, i, s); } r = room; r.watch.add(w); return send(w, state(r, null)); } return;
    }
    if (!me) return; const i = idx(); r.touch = Date.now(); if (i < 0 || !r.seats.every(Boolean)) return;
    if (m.t === 'move' && !r.over) { const x = r.g.side === i && m.n === r.moves.length && typeof m.u === 'string' ? r.g.find(m.u) : 0; if (!x) return send(w, state(r, i, true)); const k = running(r); if (k != null) { const s = spent(r); if (s >= r.clocks[k]) return; r.clocks[k] -= s; } r.g.make(x); r.moves.push(m.u); r.draw = null; r.at = Date.now(); r.grace = flags(x) & CAP ? GRACE.cap : GRACE.move; const res = r.g.result(); if (res) { r.over = res; clearTimeout(r.timer); } else arm(r); cast(r); }
    else if (m.t === 'resign') end(r, { winner: i ^ 1, reason: 'resign' });
    else if (m.t === 'draw' && !r.over) { if (r.draw === (i ^ 1)) end(r, { winner: null, reason: 'agreed' }); else { r.draw = i; cast(r); } }
    else if (m.t === 'rematch' && r.over) { if (r.rematch === (i ^ 1)) { r.seats.reverse(); fresh(r); } else r.rematch = i; cast(r); }
    else if (m.t === 'say' && Number.isInteger(m.i) && m.i >= 0 && m.i < 6 && Date.now() - (me.said || 0) > 700) { me.said = Date.now(); for (const x of [...r.seats.map((s) => s?.ws), ...r.watch]) send(x, { t: 'say', i: m.i, name: me.name }); }
  });
  w.on('close', () => { if (!r) return; r.watch.delete(w); if (me && me.ws === w) { me.ws = null; cast(r); } });
});
setInterval(() => { for (const w of wss.clients) { if (!w.alive) { w.terminate(); continue; } w.alive = false; w.ping(); } for (const [c, r] of rooms) if (!r.seats.some((s) => s?.ws) && Date.now() - r.touch > 36e5) { clearTimeout(r.timer); rooms.delete(c); } }, 15000);

let left = 10; srv.on('error', (e) => { if (e.code === 'EADDRINUSE' && left--) { port++; srv.listen(port, solo ? '127.0.0.1' : '0.0.0.0'); } else { console.error(e.message); process.exit(1); } });
srv.on('listening', () => { const me = `http://localhost:${port}`; console.log(`\n  Regicide is running on this computer.\n\n  Play here:            ${me}\n${solo ? '' : urls().map((u) => `  Friends on your Wi-Fi: ${u}`).join('\n') + '\n'}\n  Keep this window open while you play. Press Ctrl+C to stop.\n`); if (!quiet) { const [c, a] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', me]] : process.platform === 'darwin' ? ['open', [me]] : ['xdg-open', [me]]; spawn(c, a, { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); } });
srv.listen(port, solo ? '127.0.0.1' : '0.0.0.0');
