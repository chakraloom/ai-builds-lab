import express from 'express';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import { Chess } from 'chess.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3456;
const HOST = '0.0.0.0';

const app = express();
app.use(express.static(path.join(__dirname, 'public')));
app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules', 'three')));
app.get('/vendor/chess.js', (_req, res) => {
  res.type('application/javascript');
  res.sendFile(path.join(__dirname, 'node_modules', 'chess.js', 'dist', 'esm', 'chess.js'));
});

function getLocalLanUrls() {
  const urls = [];
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        urls.push(`http://${iface.address}:${PORT}`);
      }
    }
  }
  return urls;
}

app.get('/api/info', (_req, res) => {
  res.json({
    port: PORT,
    localhost: `http://localhost:${PORT}`,
    lanUrls: getLocalLanUrls(),
    activeRooms: rooms.size,
  });
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// ---------------------------------------------------------------------------
// Room State Management
// ---------------------------------------------------------------------------
const rooms = new Map();
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_IDLE_TTL_MS = 2 * 60 * 60 * 1000;

function generateRoomCode() {
  let code = '';
  do {
    code = '';
    for (let i = 0; i < 6; i++) {
      code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
    }
  } while (rooms.has(code));
  return code;
}

function getGameOverInfo(chess) {
  if (chess.isCheckmate()) {
    const winner = chess.turn() === 'w' ? 'b' : 'w';
    return { over: true, reason: 'checkmate', winner };
  }
  if (chess.isStalemate()) {
    return { over: true, reason: 'stalemate', winner: null };
  }
  if (chess.isThreefoldRepetition()) {
    return { over: true, reason: 'repetition', winner: null };
  }
  if (chess.isInsufficientMaterial()) {
    return { over: true, reason: 'insufficient_material', winner: null };
  }
  if (chess.isDraw()) {
    return { over: true, reason: 'draw', winner: null };
  }
  return { over: false, reason: null, winner: null };
}

function serializeRoom(room) {
  const clocks = {
    w: room.clocks.w,
    b: room.clocks.b,
  };
  if (room.timeControl.initialMs > 0 && room.clockRunning && !room.result.over && room.lastTickAt) {
    const elapsed = Math.max(0, Date.now() - room.lastTickAt);
    const activeTurn = room.chess.turn();
    clocks[activeTurn] = Math.max(0, clocks[activeTurn] - elapsed);
  }

  return {
    code: room.code,
    fen: room.chess.fen(),
    turn: room.chess.turn(),
    inCheck: room.chess.isCheck(),
    history: room.chess.history({ verbose: true }),
    timeControl: room.timeControl,
    clocks,
    clockRunning: room.clockRunning,
    result: room.result,
    lastMove: room.lastMove,
    drawOffer: room.drawOffer,
    rematchOffer: room.rematchOffer,
    players: {
      w: room.seats.w
        ? { name: room.seats.w.name, connected: room.seats.w.connected }
        : null,
      b: room.seats.b
        ? { name: room.seats.b.name, connected: room.seats.b.connected }
        : null,
    },
    spectatorCount: [...room.clients].filter((c) => c.role === 'spectator').length,
    lanUrls: getLocalLanUrls(),
    port: PORT,
  };
}

function sendJson(ws, payload) {
  if (ws && ws.readyState === 1) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room, extraEvent = null) {
  const state = serializeRoom(room);
  for (const client of room.clients) {
    sendJson(client, {
      type: 'room_state',
      role: client.role,
      state,
      ...(extraEvent ? { event: extraEvent } : {}),
    });
  }
}

function settleClock(room) {
  if (room.timeControl.initialMs <= 0 || !room.clockRunning || room.result.over) return;
  const now = Date.now();
  if (room.lastTickAt) {
    const elapsed = Math.max(0, now - room.lastTickAt);
    const activeTurn = room.chess.turn();
    room.clocks[activeTurn] = Math.max(0, room.clocks[activeTurn] - elapsed);
    if (room.clocks[activeTurn] <= 0) {
      room.clockRunning = false;
      room.result = {
        over: true,
        reason: 'timeout',
        winner: activeTurn === 'w' ? 'b' : 'w',
      };
    }
  }
  room.lastTickAt = now;
}

function createRoom({ timeMinutes = 0, incrementSec = 0, creatorName = 'Player 1', colorPref = 'w', clientId }) {
  const code = generateRoomCode();
  const initialMs = Math.max(0, Number(timeMinutes) || 0) * 60 * 1000;
  const incrementMs = Math.max(0, Number(incrementSec) || 0) * 1000;

  const assignedColor =
    colorPref === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorPref === 'b' ? 'b' : 'w';

  const room = {
    code,
    chess: new Chess(),
    seats: { w: null, b: null },
    clients: new Set(),
    timeControl: { initialMs, incrementMs, label: initialMs > 0 ? `${timeMinutes}+${incrementSec}` : 'Unlimited' },
    clocks: { w: initialMs, b: initialMs },
    clockRunning: false,
    lastTickAt: null,
    result: { over: false, reason: null, winner: null },
    lastMove: null,
    drawOffer: null,
    rematchOffer: null,
    updatedAt: Date.now(),
  };

  room.seats[assignedColor] = {
    clientId,
    name: sanitizeName(creatorName, assignedColor === 'w' ? 'White Knight' : 'Black Knight'),
    connected: true,
  };

  rooms.set(code, room);
  return { room, assignedColor };
}

function sanitizeName(name, fallback) {
  const trimmed = String(name || '').trim().slice(0, 20);
  return trimmed || fallback;
}

function detachClientFromRoom(ws) {
  if (!ws.roomCode) return;
  const room = rooms.get(ws.roomCode);
  if (!room) {
    ws.roomCode = null;
    ws.role = null;
    return;
  }
  room.clients.delete(ws);
  if ((ws.role === 'w' || ws.role === 'b') && room.seats[ws.role]?.clientId === ws.clientId) {
    room.seats[ws.role].connected = false;
  }
  room.updatedAt = Date.now();
  broadcastRoom(room);
  ws.roomCode = null;
  ws.role = null;
}

// Global 250ms clock check for timed rooms + idle room cleanup
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    if (room.clockRunning && !room.result.over && room.timeControl.initialMs > 0) {
      const prevOver = room.result.over;
      settleClock(room);
      if (!prevOver && room.result.over) {
        broadcastRoom(room, { kind: 'timeout', winner: room.result.winner });
      }
    }
    if (room.clients.size === 0 && now - room.updatedAt > ROOM_IDLE_TTL_MS) {
      rooms.delete(code);
    }
  }
}, 250);

// ---------------------------------------------------------------------------
// WebSocket Protocol
// ---------------------------------------------------------------------------
wss.on('connection', (ws) => {
  ws.clientId = null;
  ws.roomCode = null;
  ws.role = null;

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return sendJson(ws, { type: 'error', message: 'Invalid JSON payload.' });
    }

    if (msg.clientId && typeof msg.clientId === 'string') {
      ws.clientId = msg.clientId.slice(0, 64);
    }
    if (!ws.clientId) {
      ws.clientId = Math.random().toString(36).slice(2) + Date.now().toString(36);
    }

    switch (msg.type) {
      case 'create_room': {
        detachClientFromRoom(ws);
        const { room, assignedColor } = createRoom({
          timeMinutes: msg.timeMinutes,
          incrementSec: msg.incrementSec,
          creatorName: msg.name,
          colorPref: msg.colorPref,
          clientId: ws.clientId,
        });
        ws.roomCode = room.code;
        ws.role = assignedColor;
        room.clients.add(ws);
        room.updatedAt = Date.now();
        broadcastRoom(room, { kind: 'room_created' });
        break;
      }

      case 'join_room': {
        const code = String(msg.code || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          return sendJson(ws, { type: 'error', message: `Room "${code}" not found.` });
        }

        detachClientFromRoom(ws);

        let role = 'spectator';
        const playerName = sanitizeName(msg.name, 'Challenger');

        // Reconnect existing seat
        if (room.seats.w?.clientId === ws.clientId) {
          role = 'w';
          room.seats.w.connected = true;
          if (msg.name) room.seats.w.name = playerName;
        } else if (room.seats.b?.clientId === ws.clientId) {
          role = 'b';
          room.seats.b.connected = true;
          if (msg.name) room.seats.b.name = playerName;
        } else if (!room.seats.w) {
          role = 'w';
          room.seats.w = { clientId: ws.clientId, name: playerName, connected: true };
        } else if (!room.seats.b) {
          role = 'b';
          room.seats.b = { clientId: ws.clientId, name: playerName, connected: true };
        }

        ws.roomCode = room.code;
        ws.role = role;
        room.clients.add(ws);
        room.updatedAt = Date.now();

        const bothSeated = Boolean(room.seats.w && room.seats.b);
        broadcastRoom(room, {
          kind: role === 'spectator' ? 'spectator_joined' : 'player_joined',
          color: role,
          name: playerName,
          ready: bothSeated,
        });
        break;
      }

      case 'leave_room': {
        detachClientFromRoom(ws);
        sendJson(ws, { type: 'left_room' });
        break;
      }

      case 'move': {
        const room = ws.roomCode ? rooms.get(ws.roomCode) : null;
        if (!room) return sendJson(ws, { type: 'error', message: 'Not in a room.' });
        if (room.result.over) return sendJson(ws, { type: 'error', message: 'Game is already over.' });
        if (ws.role !== 'w' && ws.role !== 'b') {
          return sendJson(ws, { type: 'error', message: 'Spectators cannot make moves.' });
        }
        if (!room.seats.w || !room.seats.b) {
          return sendJson(ws, { type: 'error', message: 'Waiting for opponent to join.' });
        }
        if (room.chess.turn() !== ws.role) {
          return sendJson(ws, { type: 'error', message: 'Not your turn.' });
        }

        settleClock(room);
        if (room.result.over) {
          return broadcastRoom(room, { kind: 'timeout', winner: room.result.winner });
        }

        let moveResult = null;
        try {
          moveResult = room.chess.move({
            from: msg.from,
            to: msg.to,
            promotion: msg.promotion || 'q',
          });
        } catch {
          moveResult = null;
        }

        if (!moveResult) {
          return sendJson(ws, { type: 'error', message: 'Illegal move.' });
        }

        // Apply increment after move and start clock on first move
        if (room.timeControl.initialMs > 0) {
          if (room.clockRunning) {
            room.clocks[ws.role] += room.timeControl.incrementMs;
          }
          room.clockRunning = true;
          room.lastTickAt = Date.now();
        }

        room.lastMove = moveResult;
        room.drawOffer = null;
        room.result = getGameOverInfo(room.chess);
        if (room.result.over) {
          room.clockRunning = false;
        }
        room.updatedAt = Date.now();

        broadcastRoom(room, {
          kind: 'move',
          move: moveResult,
        });
        break;
      }

      case 'resign': {
        const room = ws.roomCode ? rooms.get(ws.roomCode) : null;
        if (!room || room.result.over) return;
        if (ws.role !== 'w' && ws.role !== 'b') return;
        room.clockRunning = false;
        room.result = {
          over: true,
          reason: 'resign',
          winner: ws.role === 'w' ? 'b' : 'w',
        };
        room.updatedAt = Date.now();
        broadcastRoom(room, { kind: 'resign', color: ws.role });
        break;
      }

      case 'offer_draw': {
        const room = ws.roomCode ? rooms.get(ws.roomCode) : null;
        if (!room || room.result.over) return;
        if (ws.role !== 'w' && ws.role !== 'b') return;
        room.drawOffer = ws.role;
        room.updatedAt = Date.now();
        broadcastRoom(room, { kind: 'draw_offer', color: ws.role });
        break;
      }

      case 'respond_draw': {
        const room = ws.roomCode ? rooms.get(ws.roomCode) : null;
        if (!room || room.result.over || !room.drawOffer) return;
        if (ws.role !== 'w' && ws.role !== 'b') return;
        if (room.drawOffer === ws.role) return;

        if (msg.accept) {
          room.clockRunning = false;
          room.result = { over: true, reason: 'agreement', winner: null };
          room.drawOffer = null;
          broadcastRoom(room, { kind: 'draw_accepted' });
        } else {
          room.drawOffer = null;
          broadcastRoom(room, { kind: 'draw_declined', color: ws.role });
        }
        room.updatedAt = Date.now();
        break;
      }

      case 'request_rematch': {
        const room = ws.roomCode ? rooms.get(ws.roomCode) : null;
        if (!room || !room.result.over) return;
        if (ws.role !== 'w' && ws.role !== 'b') return;

        if (room.rematchOffer && room.rematchOffer !== ws.role) {
          // Both players want rematch! Swap colors cleanly.
          const oldW = room.seats.w;
          const oldB = room.seats.b;
          room.seats.w = oldB;
          room.seats.b = oldW;

          for (const client of room.clients) {
            if (room.seats.w?.clientId === client.clientId) client.role = 'w';
            else if (room.seats.b?.clientId === client.clientId) client.role = 'b';
          }

          room.chess = new Chess();
          room.clocks = { w: room.timeControl.initialMs, b: room.timeControl.initialMs };
          room.clockRunning = false;
          room.lastTickAt = null;
          room.result = { over: false, reason: null, winner: null };
          room.lastMove = null;
          room.drawOffer = null;
          room.rematchOffer = null;
          room.updatedAt = Date.now();
          broadcastRoom(room, { kind: 'rematch_started' });
        } else {
          room.rematchOffer = ws.role;
          room.updatedAt = Date.now();
          broadcastRoom(room, { kind: 'rematch_offered', color: ws.role });
        }
        break;
      }

      case 'chat': {
        const room = ws.roomCode ? rooms.get(ws.roomCode) : null;
        if (!room) return;
        const text = String(msg.text || '').trim().slice(0, 140);
        if (!text) return;
        const sender =
          ws.role === 'w'
            ? room.seats.w?.name || 'White'
            : ws.role === 'b'
              ? room.seats.b?.name || 'Black'
              : 'Spectator';
        for (const client of room.clients) {
          sendJson(client, {
            type: 'chat',
            from: sender,
            role: ws.role,
            text,
            at: Date.now(),
          });
        }
        break;
      }

      default:
        sendJson(ws, { type: 'error', message: `Unknown message type: ${msg.type}` });
    }
  });

  ws.on('close', () => {
    detachClientFromRoom(ws);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`\n⚔️  Battle Chess Arena is live!`);
  console.log(`   Local:   http://localhost:${PORT}`);
  for (const url of getLocalLanUrls()) {
    console.log(`   LAN:     ${url}`);
  }
  console.log('');
});
