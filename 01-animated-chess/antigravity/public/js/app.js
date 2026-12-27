import { Chess } from '/vendor/chess.js';
import { getPieceSvg, PIECE_SYMBOLS, PIECE_VALUES } from './pieces.js';
import { soundEngine } from './audio.js';
import { ChessScene3D } from './scene3d.js';
import { chooseAiMove } from './ai.js';

// ---------------------------------------------------------------------------
// DOM References
// ---------------------------------------------------------------------------
const $ = (id) => document.getElementById(id);

const els = {
  brandHome: $('brandHome'),
  modeBadge: $('modeBadge'),
  camPresetBtn: $('camPresetBtn'),
  resetCamBtn: $('resetCamBtn'),
  animSpeedSelect: $('animSpeedSelect'),
  soundToggleBtn: $('soundToggleBtn'),
  soundIcon: $('soundIcon'),
  lobbyBtn: $('lobbyBtn'),

  viewport3d: $('viewport3d'),
  fxCutin: $('fxCutin'),
  fxCutinKicker: $('fxCutinKicker'),
  fxCutinTitle: $('fxCutinTitle'),
  fxCutinSub: $('fxCutinSub'),
  fxBanner: $('fxBanner'),
  boardCallout: $('boardCallout'),

  topPlayerBar: $('topPlayerBar'),
  topAvatar: $('topAvatar'),
  topConnDot: $('topConnDot'),
  topPlayerName: $('topPlayerName'),
  topCaptured: $('topCaptured'),
  topClock: $('topClock'),

  bottomPlayerBar: $('bottomPlayerBar'),
  bottomAvatar: $('bottomAvatar'),
  bottomConnDot: $('bottomConnDot'),
  bottomPlayerName: $('bottomPlayerName'),
  bottomCaptured: $('bottomCaptured'),
  bottomClock: $('bottomClock'),

  promoModal: $('promoModal'),
  promoGrid: $('promoGrid'),
  waitingBanner: $('waitingBanner'),
  waitingCopyBtn: $('waitingCopyBtn'),
  gameOverModal: $('gameOverModal'),
  gameOverIcon: $('gameOverIcon'),
  gameOverTitle: $('gameOverTitle'),
  gameOverReason: $('gameOverReason'),
  rematchBtn: $('rematchBtn'),
  gameOverLobbyBtn: $('gameOverLobbyBtn'),
  rematchNote: $('rematchNote'),

  roomPanel: $('roomPanel'),
  roomCodeDisplay: $('roomCodeDisplay'),
  copyCodeBtn: $('copyCodeBtn'),
  inviteLinkInput: $('inviteLinkInput'),
  copyInviteBtn: $('copyInviteBtn'),
  lanHint: $('lanHint'),
  copyLanBtn: $('copyLanBtn'),
  spectatorLine: $('spectatorLine'),

  flipBtn: $('flipBtn'),
  undoBtn: $('undoBtn'),
  drawBtn: $('drawBtn'),
  resignBtn: $('resignBtn'),
  drawPrompt: $('drawPrompt'),
  acceptDrawBtn: $('acceptDrawBtn'),
  declineDrawBtn: $('declineDrawBtn'),

  finisherGrid: $('finisherGrid'),
  movesList: $('movesList'),
  moveCountLabel: $('moveCountLabel'),

  chatPanel: $('chatPanel'),
  chatLog: $('chatLog'),
  chatForm: $('chatForm'),
  chatInput: $('chatInput'),

  lobbyModal: $('lobbyModal'),
  playerNameInput: $('playerNameInput'),
  timeControlSelect: $('timeControlSelect'),
  hostColorSelect: $('hostColorSelect'),
  createRoomBtn: $('createRoomBtn'),
  joinRoomForm: $('joinRoomForm'),
  joinCodeInput: $('joinCodeInput'),
  aiDifficultySelect: $('aiDifficultySelect'),
  aiColorSelect: $('aiColorSelect'),
  startAiBtn: $('startAiBtn'),
  autoFlipCheck: $('autoFlipCheck'),
  startLocalBtn: $('startLocalBtn'),
  demoShowcaseBtn: $('demoShowcaseBtn'),
  toastStack: $('toastStack'),
};

// ---------------------------------------------------------------------------
// Persistent Preferences & Identity
// ---------------------------------------------------------------------------
function getClientId() {
  let id = localStorage.getItem('bca_client_id');
  if (!id) {
    id = 'c_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem('bca_client_id', id);
  }
  return id;
}

const CLIENT_ID = getClientId();
els.playerNameInput.value = localStorage.getItem('bca_name') || '';

if (localStorage.getItem('bca_sound') === 'off') {
  soundEngine.setEnabled(false);
  els.soundIcon.textContent = '🔇';
}

// ---------------------------------------------------------------------------
// Game State & 3D WebGL Scene
// ---------------------------------------------------------------------------
const state = {
  mode: 'lobby', // 'lobby' | 'online' | 'ai' | 'local'
  chess: new Chess(),
  flipped: false,
  selectedSq: null,
  legalTargets: [],
  lastMove: null,
  animating: false,
  pendingPromotion: null,

  playerColor: 'w',
  aiDifficulty: 'medium',
  autoFlip: false,
  localResult: { over: false, reason: null, winner: null },
  timeControl: { initialMs: 0, incrementMs: 0 },
  clocks: { w: 0, b: 0 },
  clockRunning: false,
  lastClockTick: null,

  ws: null,
  roomCode: null,
  roomRole: null,
  roomData: null,
};

const scene3d = new ChessScene3D(els.viewport3d, {
  onSquareClick: (sq) => handleSquareClick(sq),
  bannerEl: els.fxBanner,
  cutinEls: {
    cutin: els.fxCutin,
    kicker: els.fxCutinKicker,
    title: els.fxCutinTitle,
    sub: els.fxCutinSub,
  },
});

const savedSpeed = localStorage.getItem('bca_speed');
if (savedSpeed) {
  els.animSpeedSelect.value = savedSpeed;
  scene3d.setSpeed(savedSpeed);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function toast(message, isError = false) {
  const div = document.createElement('div');
  div.className = 'toast' + (isError ? ' error' : '');
  div.textContent = message;
  els.toastStack.appendChild(div);
  setTimeout(() => div.remove(), 3200);
}

function showCallout(text) {
  els.boardCallout.textContent = text;
  els.boardCallout.classList.remove('hidden');
  els.boardCallout.style.animation = 'none';
  void els.boardCallout.offsetWidth;
  els.boardCallout.style.animation = '';
  clearTimeout(showCallout._timer);
  showCallout._timer = setTimeout(() => els.boardCallout.classList.add('hidden'), 920);
}

function formatClock(ms) {
  if (!ms && ms !== 0) return '--:--';
  const totalSec = Math.ceil(Math.max(0, ms) / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function parseTimeControl() {
  const [m, inc] = els.timeControlSelect.value.split('-').map(Number);
  return {
    minutes: m || 0,
    incrementSec: inc || 0,
    initialMs: (m || 0) * 60 * 1000,
    incrementMs: (inc || 0) * 1000,
  };
}

function getPlayerName() {
  const name = els.playerNameInput.value.trim() || 'Commander';
  localStorage.setItem('bca_name', name);
  return name;
}

function copyText(text, label = 'Copied!') {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(
      () => toast(label),
      () => fallbackCopy(text, label)
    );
  } else {
    fallbackCopy(text, label);
  }
}

function fallbackCopy(text, label) {
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
  toast(label);
}

function computeCaptured() {
  const initial = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const counts = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  for (const row of state.chess.board()) {
    for (const sq of row) {
      if (sq && sq.type !== 'k') counts[sq.color][sq.type]++;
    }
  }
  const capturedByWhite = [];
  const capturedByBlack = [];
  let matW = 0;
  let matB = 0;
  for (const t of ['q', 'r', 'b', 'n', 'p']) {
    for (let i = 0; i < Math.max(0, initial[t] - counts.b[t]); i++) capturedByWhite.push(t);
    for (let i = 0; i < Math.max(0, initial[t] - counts.w[t]); i++) capturedByBlack.push(t);
    matW += counts.w[t] * PIECE_VALUES[t];
    matB += counts.b[t] * PIECE_VALUES[t];
  }
  return { capturedByWhite, capturedByBlack, diff: matW - matB };
}

function getCurrentResult() {
  return state.mode === 'online'
    ? state.roomData?.result || { over: false, reason: null, winner: null }
    : state.localResult;
}

function checkLocalGameOver() {
  if (state.chess.isCheckmate()) {
    return { over: true, reason: 'checkmate', winner: state.chess.turn() === 'w' ? 'b' : 'w' };
  }
  if (state.chess.isStalemate()) return { over: true, reason: 'stalemate', winner: null };
  if (state.chess.isThreefoldRepetition()) return { over: true, reason: 'repetition', winner: null };
  if (state.chess.isInsufficientMaterial()) return { over: true, reason: 'insufficient_material', winner: null };
  if (state.chess.isDraw()) return { over: true, reason: 'draw', winner: null };
  return { over: false, reason: null, winner: null };
}

function canMoveColor(color) {
  if (state.animating || scene3d.busy) return false;
  if (getCurrentResult().over) return false;
  if (state.chess.turn() !== color) return false;
  if (state.mode === 'online') {
    if (state.roomRole !== color) return false;
    return Boolean(state.roomData?.players?.w && state.roomData?.players?.b);
  }
  if (state.mode === 'ai') return color === state.playerColor;
  if (state.mode === 'local') return true;
  return false;
}

// ---------------------------------------------------------------------------
// Sync 3D Scene & Sidebar HUD
// ---------------------------------------------------------------------------
function renderAll(rebuildPieces = true) {
  if (rebuildPieces) {
    scene3d.syncFromChess(state.chess, {
      selectedSq: state.selectedSq,
      legalMoves: state.legalTargets,
      lastMove: state.lastMove,
    });
  } else {
    scene3d.updateHighlights(state.chess, {
      selectedSq: state.selectedSq,
      legalMoves: state.legalTargets,
      lastMove: state.lastMove,
    });
  }
  renderPlayerBars();
  renderMoves();
  renderControlsState();
}

function renderPlayerBars() {
  const topColor = state.flipped ? 'w' : 'b';
  const bottomColor = state.flipped ? 'b' : 'w';
  const turn = state.chess.turn();
  const result = getCurrentResult();
  const { capturedByWhite, capturedByBlack, diff } = computeCaptured();

  const playerInfo = (color) => {
    if (state.mode === 'online' && state.roomData) {
      const p = state.roomData.players[color];
      return { name: p ? p.name : 'Waiting…', conn: p ? (p.connected ? 'online' : 'offline') : '' };
    }
    if (state.mode === 'ai') {
      if (color === state.playerColor) return { name: getPlayerName(), conn: 'online' };
      const label = state.aiDifficulty.charAt(0).toUpperCase() + state.aiDifficulty.slice(1);
      return { name: `Arena AI (${label})`, conn: 'online' };
    }
    return { name: color === 'w' ? 'White Player' : 'Black Player', conn: 'online' };
  };

  const applyBar = (color, barEl, avatarEl, dotEl, nameEl, capEl, clockEl) => {
    const info = playerInfo(color);
    const active = !result.over && turn === color;
    barEl.classList.toggle('active-turn', active);
    avatarEl.textContent = PIECE_SYMBOLS[color].k;
    avatarEl.classList.toggle('gold', color === 'w');
    dotEl.className = `conn-dot ${info.conn}`;
    nameEl.textContent = `${info.name}${color === 'w' ? ' (White)' : ' (Black)'}`;

    const caps = color === 'w' ? capturedByWhite : capturedByBlack;
    const victimColor = color === 'w' ? 'b' : 'w';
    const adv = color === 'w' ? diff : -diff;
    capEl.innerHTML =
      caps.map((t) => `<span>${PIECE_SYMBOLS[victimColor][t]}</span>`).join('') +
      (adv > 0 ? `<span class="mat-adv">+${adv}</span>` : '');

    const hasClock =
      state.mode === 'online'
        ? (state.roomData?.timeControl?.initialMs || 0) > 0
        : state.timeControl.initialMs > 0;
    const ms = state.mode === 'online' ? state.roomData?.clocks?.[color] : state.clocks[color];
    clockEl.textContent = hasClock ? formatClock(ms) : '--:--';
    clockEl.classList.toggle('low-time', hasClock && ms > 0 && ms < 20000);
  };

  applyBar(topColor, els.topPlayerBar, els.topAvatar, els.topConnDot, els.topPlayerName, els.topCaptured, els.topClock);
  applyBar(bottomColor, els.bottomPlayerBar, els.bottomAvatar, els.bottomConnDot, els.bottomPlayerName, els.bottomCaptured, els.bottomClock);

  const bottomChip = els.bottomPlayerBar.querySelector('.turn-chip');
  const topChip = els.topPlayerBar.querySelector('.turn-chip');
  if (state.mode === 'online') {
    bottomChip.textContent = state.roomRole === bottomColor ? 'YOUR TURN' : 'TURN';
    topChip.textContent = state.roomRole === topColor ? 'YOUR TURN' : 'OPPONENT';
  } else if (state.mode === 'ai') {
    bottomChip.textContent = bottomColor === state.playerColor ? 'YOUR TURN' : 'THINKING';
    topChip.textContent = topColor === state.playerColor ? 'YOUR TURN' : 'THINKING';
  } else {
    bottomChip.textContent = 'MOVE';
    topChip.textContent = 'MOVE';
  }
}

function renderMoves() {
  const history = state.chess.history({ verbose: true });
  els.moveCountLabel.textContent = `${history.length} move${history.length === 1 ? '' : 's'}`;
  if (!history.length) {
    els.movesList.innerHTML = '<div class="empty-state">Make the opening move to begin the battle.</div>';
    return;
  }
  let rows = '';
  for (let i = 0; i < history.length; i += 2) {
    const w = history[i];
    const b = history[i + 1];
    const wCls = ['move-san', w.captured ? 'capture' : '', i === history.length - 1 ? 'latest' : ''].join(' ');
    const bCls = b ? ['move-san', b.captured ? 'capture' : '', i + 1 === history.length - 1 ? 'latest' : ''].join(' ') : '';
    rows += `<tr><td class="move-num">${Math.floor(i / 2) + 1}.</td><td class="${wCls}">${w.san}</td><td class="${bCls}">${b ? b.san : ''}</td></tr>`;
  }
  els.movesList.innerHTML = `<table class="moves-table">${rows}</table>`;
  els.movesList.scrollTop = els.movesList.scrollHeight;
}

function renderControlsState() {
  const result = getCurrentResult();
  const isOnline = state.mode === 'online';
  const isSpectator = isOnline && state.roomRole === 'spectator';

  els.roomPanel.classList.toggle('hidden', !isOnline);
  els.chatPanel.classList.toggle('hidden', !isOnline);

  els.undoBtn.disabled = isOnline || state.chess.history().length === 0 || result.over;
  els.drawBtn.disabled = !isOnline || isSpectator || result.over || !state.roomData?.players?.w || !state.roomData?.players?.b;
  els.resignBtn.disabled = result.over || isSpectator || state.mode === 'lobby';

  const drawOffer = state.roomData?.drawOffer;
  els.drawPrompt.classList.toggle('hidden', !(isOnline && drawOffer && drawOffer !== state.roomRole && !isSpectator && !result.over));

  const waiting = isOnline && (!state.roomData?.players?.w || !state.roomData?.players?.b);
  els.waitingBanner.classList.toggle('hidden', !waiting);

  const labels = {
    lobby: 'Lobby',
    online: `Room ${state.roomCode || ''}`,
    ai: `vs AI • ${state.aiDifficulty}`,
    local: 'Pass & Play',
  };
  els.modeBadge.textContent = labels[state.mode] || 'Arena';

  if (result.over && state.mode !== 'lobby') {
    const reasonMap = {
      checkmate: 'By Checkmate',
      stalemate: 'Stalemate — Draw',
      repetition: 'Threefold Repetition',
      insufficient_material: 'Insufficient Material',
      draw: '50-Move Rule Draw',
      agreement: 'Draw by Agreement',
      resign: 'By Resignation',
      timeout: 'Time Expired',
    };
    if (!result.winner) {
      els.gameOverIcon.textContent = '🤝';
      els.gameOverTitle.textContent = 'Draw!';
    } else if (state.mode === 'online' && state.roomRole !== 'spectator') {
      const won = result.winner === state.roomRole;
      els.gameOverIcon.textContent = won ? '👑' : '💀';
      els.gameOverTitle.textContent = won ? 'Victory!' : 'Defeat';
    } else if (state.mode === 'ai') {
      const won = result.winner === state.playerColor;
      els.gameOverIcon.textContent = won ? '👑' : '🤖';
      els.gameOverTitle.textContent = won ? 'Victory!' : 'AI Wins';
    } else {
      els.gameOverIcon.textContent = '👑';
      els.gameOverTitle.textContent = `${result.winner === 'w' ? 'White' : 'Black'} Wins!`;
    }
    els.gameOverReason.textContent = reasonMap[result.reason] || result.reason;
    els.rematchBtn.disabled = isSpectator;
    if (isOnline && state.roomData?.rematchOffer) {
      els.rematchNote.classList.remove('hidden');
      els.rematchNote.textContent =
        state.roomData.rematchOffer === state.roomRole
          ? 'Waiting for opponent to accept rematch…'
          : 'Opponent wants a rematch!';
    } else {
      els.rematchNote.classList.add('hidden');
    }
    els.gameOverModal.classList.remove('hidden');
  } else {
    els.gameOverModal.classList.add('hidden');
  }
}

// ---------------------------------------------------------------------------
// Move Selection & 3D Execution
// ---------------------------------------------------------------------------
function clearSelection() {
  state.selectedSq = null;
  state.legalTargets = [];
}

function handleSquareClick(sqName) {
  soundEngine.unlock();
  if (state.animating || scene3d.busy || getCurrentResult().over) return;

  // Clicking a highlighted legal destination executes the move
  if (state.selectedSq && state.legalTargets.some((m) => m.to === sqName)) {
    attemptMove(state.selectedSq, sqName);
    return;
  }

  const piece = state.chess.get(sqName);
  if (!piece || !canMoveColor(piece.color)) {
    clearSelection();
    renderAll(false);
    return;
  }

  state.selectedSq = sqName;
  state.legalTargets = state.chess.moves({ square: sqName, verbose: true });
  renderAll(false);
}

function isPromotionMove(from, to) {
  const piece = state.chess.get(from);
  if (!piece || piece.type !== 'p') return false;
  return (piece.color === 'w' && to[1] === '8') || (piece.color === 'b' && to[1] === '1');
}

function openPromotionPicker(color, from, to) {
  state.pendingPromotion = { from, to };
  els.promoGrid.innerHTML = '';
  for (const t of ['q', 'r', 'b', 'n']) {
    const btn = document.createElement('button');
    btn.className = 'promo-choice';
    btn.innerHTML = getPieceSvg(t, color);
    btn.addEventListener('click', () => {
      els.promoModal.classList.add('hidden');
      const req = state.pendingPromotion;
      state.pendingPromotion = null;
      if (req) submitMove(req.from, req.to, t);
    });
    els.promoGrid.appendChild(btn);
  }
  els.promoModal.classList.remove('hidden');
}

function attemptMove(from, to) {
  const legal = state.legalTargets.find((m) => m.from === from && m.to === to);
  if (!legal) return false;
  if (isPromotionMove(from, to)) {
    openPromotionPicker(legal.color, from, to);
    return true;
  }
  submitMove(from, to, 'q');
  return true;
}

async function animateMoveOn3D(moveObj, onComplete) {
  state.animating = true;
  clearSelection();
  renderAll(false);

  if (moveObj.captured) {
    await scene3d.playCapture3D({
      attackerType: moveObj.piece,
      attackerColor: moveObj.color,
      victimType: moveObj.captured,
      victimColor: moveObj.color === 'w' ? 'b' : 'w',
      fromSq: moveObj.from,
      toSq: moveObj.to,
    });
  } else {
    if (moveObj.flags?.includes('k') || moveObj.flags?.includes('q')) soundEngine.playCastle();
    else if (moveObj.promotion) soundEngine.playPromote();
    else soundEngine.playMove();
    await scene3d.animateNormalMove(moveObj);
  }

  state.animating = false;
  onComplete();
}

function submitMove(from, to, promotion = 'q') {
  clearSelection();
  if (state.mode === 'online') {
    if (!state.ws || state.ws.readyState !== 1) return toast('Reconnecting to room…', true);
    state.ws.send(JSON.stringify({ type: 'move', clientId: CLIENT_ID, from, to, promotion }));
    return;
  }

  const moveObj = state.chess.move({ from, to, promotion });
  if (!moveObj) return;

  if (state.timeControl.initialMs > 0) {
    if (state.clockRunning) state.clocks[moveObj.color] += state.timeControl.incrementMs;
    state.clockRunning = true;
    state.lastClockTick = Date.now();
  }

  animateMoveOn3D(moveObj, () => {
    state.lastMove = moveObj;
    state.localResult = checkLocalGameOver();
    if (state.localResult.over) state.clockRunning = false;

    if (state.mode === 'local' && state.autoFlip && !state.localResult.over) {
      state.flipped = state.chess.turn() === 'b';
      scene3d.setFlipped(state.flipped);
    }
    renderAll(true);
    triggerEndOrCheckFeedback(state.localResult);

    if (state.mode === 'ai' && !state.localResult.over && state.chess.turn() !== state.playerColor) {
      setTimeout(runAiTurn, 280);
    }
  });
}

function triggerEndOrCheckFeedback(result) {
  if (result?.over) {
    if (!result.winner) return;
    if (state.mode === 'online' && state.roomRole !== 'spectator') {
      if (result.winner === state.roomRole) soundEngine.playVictory();
      else soundEngine.playDefeat();
    } else if (state.mode === 'ai') {
      if (result.winner === state.playerColor) soundEngine.playVictory();
      else soundEngine.playDefeat();
    } else {
      soundEngine.playVictory();
    }
  } else if (state.chess.isCheck()) {
    soundEngine.playCheck();
    showCallout('CHECK!');
  }
}

function runAiTurn() {
  if (state.mode !== 'ai' || getCurrentResult().over || state.chess.turn() === state.playerColor) return;
  if (state.animating || scene3d.busy) {
    setTimeout(runAiTurn, 200);
    return;
  }
  const aiMove = chooseAiMove(state.chess, state.aiDifficulty);
  if (!aiMove) return;

  const executed = state.chess.move(aiMove);
  if (!executed) return;

  animateMoveOn3D(executed, () => {
    state.lastMove = executed;
    state.localResult = checkLocalGameOver();
    if (state.localResult.over) state.clockRunning = false;
    renderAll(true);
    triggerEndOrCheckFeedback(state.localResult);
  });
}

// ---------------------------------------------------------------------------
// Clock Ticker
// ---------------------------------------------------------------------------
setInterval(() => {
  if (state.mode === 'online') {
    if (state.roomData?.clockRunning && state.roomData.timeControl.initialMs > 0 && !state.roomData.result.over) {
      const turn = state.roomData.turn;
      state.roomData.clocks[turn] = Math.max(0, state.roomData.clocks[turn] - 200);
      renderPlayerBars();
    }
    return;
  }
  if ((state.mode === 'local' || state.mode === 'ai') && state.clockRunning && state.timeControl.initialMs > 0 && !state.localResult.over) {
    const now = Date.now();
    const dt = now - (state.lastClockTick || now);
    state.lastClockTick = now;
    const turn = state.chess.turn();
    state.clocks[turn] = Math.max(0, state.clocks[turn] - dt);
    if (state.clocks[turn] <= 0) {
      state.clockRunning = false;
      state.localResult = { over: true, reason: 'timeout', winner: turn === 'w' ? 'b' : 'w' };
      renderAll(false);
      triggerEndOrCheckFeedback(state.localResult);
    } else {
      renderPlayerBars();
    }
  }
}, 200);

// ---------------------------------------------------------------------------
// WebSocket Multiplayer Client
// ---------------------------------------------------------------------------
function ensureSocket() {
  return new Promise((resolve, reject) => {
    if (state.ws && state.ws.readyState === 1) return resolve(state.ws);
    if (state.ws && state.ws.readyState === 0) {
      state.ws.addEventListener('open', () => resolve(state.ws), { once: true });
      state.ws.addEventListener('error', reject, { once: true });
      return;
    }

    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}`);
    state.ws = ws;

    ws.addEventListener('open', () => resolve(ws));
    ws.addEventListener('error', reject);
    ws.addEventListener('message', (ev) => {
      try {
        handleServerMessage(JSON.parse(ev.data));
      } catch {
        // ignore
      }
    });
    ws.addEventListener('close', () => {
      if (state.mode === 'online' && state.roomCode) {
        toast('Connection lost. Attempting to reconnect…', true);
        setTimeout(() => {
          if (state.mode === 'online' && state.roomCode) {
            ensureSocket()
              .then((s) =>
                s.send(JSON.stringify({ type: 'join_room', clientId: CLIENT_ID, code: state.roomCode, name: getPlayerName() }))
              )
              .catch(() => {});
          }
        }, 1400);
      }
    });
  });
}

function updateRoomInviteUi(roomData) {
  els.roomCodeDisplay.textContent = roomData.code;
  const inviteUrl = `${location.origin}/?room=${roomData.code}`;
  els.inviteLinkInput.value = inviteUrl;
  history.replaceState(null, '', `/?room=${roomData.code}`);

  if (roomData.lanUrls?.length) {
    const lanInvite = `${roomData.lanUrls[0]}/?room=${roomData.code}`;
    els.lanHint.classList.remove('hidden');
    els.copyLanBtn.textContent = lanInvite;
    els.copyLanBtn.onclick = () => copyText(lanInvite, 'LAN invite link copied!');
  } else {
    els.lanHint.classList.add('hidden');
  }

  if (roomData.spectatorCount > 0) {
    els.spectatorLine.classList.remove('hidden');
    els.spectatorLine.textContent = `👁 ${roomData.spectatorCount} spectator${roomData.spectatorCount > 1 ? 's' : ''} watching`;
  } else {
    els.spectatorLine.classList.add('hidden');
  }
}

function handleServerMessage(msg) {
  if (msg.type === 'error') return toast(msg.message, true);

  if (msg.type === 'chat') {
    const div = document.createElement('div');
    div.className = 'chat-msg';
    const strong = document.createElement('strong');
    strong.textContent = msg.from + ':';
    div.appendChild(strong);
    div.appendChild(document.createTextNode(' ' + msg.text));
    els.chatLog.appendChild(div);
    els.chatLog.scrollTop = els.chatLog.scrollHeight;
    soundEngine.playChat();
    return;
  }

  if (msg.type === 'room_state') {
    const data = msg.state;
    const prevMode = state.mode;
    state.mode = 'online';
    state.roomCode = data.code;
    state.roomRole = msg.role;
    state.roomData = data;
    els.lobbyModal.classList.add('hidden');
    updateRoomInviteUi(data);

    if (prevMode !== 'online' && (msg.role === 'b' || msg.role === 'w')) {
      state.flipped = msg.role === 'b';
      scene3d.setFlipped(state.flipped);
    }
    if (msg.event?.kind === 'rematch_started') {
      state.flipped = msg.role === 'b';
      scene3d.setFlipped(state.flipped);
      toast('Rematch started! Colors swapped.');
    } else if (msg.event?.kind === 'room_created') {
      toast(`Room ${data.code} created! Share the invite link.`);
    } else if (msg.event?.kind === 'player_joined' && msg.event.color !== msg.role) {
      toast(`${msg.event.name} joined the 3D arena!`);
    } else if (msg.event?.kind === 'draw_offer' && msg.event.color !== msg.role) {
      toast('Opponent offered a draw.');
    } else if (msg.event?.kind === 'draw_declined') {
      toast('Draw offer declined.');
    }

    const applyLatest = () => {
      if (data.history?.length) {
        const rebuilt = new Chess();
        try {
          for (const h of data.history) rebuilt.move({ from: h.from, to: h.to, promotion: h.promotion || 'q' });
          state.chess = rebuilt;
        } catch {
          state.chess = new Chess(data.fen);
        }
      } else {
        state.chess = new Chess(data.fen);
      }
      state.lastMove = data.lastMove;
      clearSelection();
      renderAll(true);
      if (msg.event?.kind === 'move' || data.result.over) {
        triggerEndOrCheckFeedback(data.result);
      }
    };

    if (msg.event?.kind === 'move' && msg.event.move) {
      animateMoveOn3D(msg.event.move, applyLatest);
    } else {
      applyLatest();
    }
  }
}

// ---------------------------------------------------------------------------
// Mode Launchers
// ---------------------------------------------------------------------------
async function createOnlineRoom() {
  soundEngine.unlock();
  const tc = parseTimeControl();
  try {
    const ws = await ensureSocket();
    els.chatLog.innerHTML = '';
    ws.send(
      JSON.stringify({
        type: 'create_room',
        clientId: CLIENT_ID,
        name: getPlayerName(),
        colorPref: els.hostColorSelect.value,
        timeMinutes: tc.minutes,
        incrementSec: tc.incrementSec,
      })
    );
  } catch {
    toast('Could not connect to local server.', true);
  }
}

async function joinOnlineRoom(codeRaw) {
  soundEngine.unlock();
  const code = String(codeRaw || '').trim().toUpperCase();
  if (!code) return toast('Enter a 6-character room code.', true);
  try {
    const ws = await ensureSocket();
    els.chatLog.innerHTML = '';
    ws.send(JSON.stringify({ type: 'join_room', clientId: CLIENT_ID, code, name: getPlayerName() }));
  } catch {
    toast('Could not connect to local server.', true);
  }
}

function startAiMatch() {
  soundEngine.unlock();
  const tc = parseTimeControl();
  const pref = els.aiColorSelect.value;
  const color = pref === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : pref;

  leaveOnlineIfNeeded();
  state.mode = 'ai';
  state.chess = new Chess();
  state.playerColor = color;
  state.aiDifficulty = els.aiDifficultySelect.value;
  state.flipped = color === 'b';
  state.lastMove = null;
  state.localResult = { over: false, reason: null, winner: null };
  state.timeControl = tc;
  state.clocks = { w: tc.initialMs, b: tc.initialMs };
  state.clockRunning = false;
  clearSelection();
  els.lobbyModal.classList.add('hidden');
  history.replaceState(null, '', '/');
  scene3d.setFlipped(state.flipped);
  renderAll(true);

  if (color === 'b') setTimeout(runAiTurn, 420);
}

function startLocalMatch() {
  soundEngine.unlock();
  const tc = parseTimeControl();
  leaveOnlineIfNeeded();
  state.mode = 'local';
  state.chess = new Chess();
  state.flipped = false;
  state.autoFlip = els.autoFlipCheck.checked;
  state.lastMove = null;
  state.localResult = { over: false, reason: null, winner: null };
  state.timeControl = tc;
  state.clocks = { w: tc.initialMs, b: tc.initialMs };
  state.clockRunning = false;
  clearSelection();
  els.lobbyModal.classList.add('hidden');
  history.replaceState(null, '', '/');
  scene3d.setFlipped(false);
  renderAll(true);
}

function leaveOnlineIfNeeded() {
  if (state.ws && state.ws.readyState === 1 && state.roomCode) {
    state.ws.send(JSON.stringify({ type: 'leave_room', clientId: CLIENT_ID }));
  }
  state.roomCode = null;
  state.roomRole = null;
  state.roomData = null;
}

function openLobby() {
  els.lobbyModal.classList.remove('hidden');
}

// ---------------------------------------------------------------------------
// 3D Combat Finisher Demo Lab
// ---------------------------------------------------------------------------
async function previewFinisher(attackerType) {
  soundEngine.unlock();
  if (state.animating || scene3d.busy) return;
  state.animating = true;
  const victimMap = { n: 'q', r: 'b', b: 'n', q: 'r', k: 'q', p: 'k' };
  const fromMap = { n: 'c3', r: 'b5', b: 'c3', q: 'd3', k: 'd4', p: 'd4' };
  await scene3d.playCapture3D({
    attackerType,
    attackerColor: 'w',
    victimType: victimMap[attackerType] || 'n',
    victimColor: 'b',
    fromSq: fromMap[attackerType] || 'c3',
    toSq: 'e5',
    isDemo: true,
  });
  state.animating = false;
}

async function runFullShowcase() {
  els.lobbyModal.classList.add('hidden');
  if (state.mode === 'lobby') {
    state.mode = 'local';
    renderAll(true);
  }
  for (const t of ['n', 'r', 'b', 'q', 'k', 'p']) {
    await previewFinisher(t);
    await new Promise((r) => setTimeout(r, 250));
  }
  toast('All 6 3D combat duels complete!');
}

// ---------------------------------------------------------------------------
// Event Wiring
// ---------------------------------------------------------------------------
els.createRoomBtn.addEventListener('click', createOnlineRoom);
els.joinRoomForm.addEventListener('submit', (e) => {
  e.preventDefault();
  joinOnlineRoom(els.joinCodeInput.value);
});
els.startAiBtn.addEventListener('click', startAiMatch);
els.startLocalBtn.addEventListener('click', startLocalMatch);
els.demoShowcaseBtn.addEventListener('click', runFullShowcase);

els.lobbyBtn.addEventListener('click', openLobby);
els.brandHome.addEventListener('click', openLobby);
els.gameOverLobbyBtn.addEventListener('click', openLobby);

els.rematchBtn.addEventListener('click', () => {
  if (state.mode === 'online') state.ws?.send(JSON.stringify({ type: 'request_rematch', clientId: CLIENT_ID }));
  else if (state.mode === 'ai') startAiMatch();
  else startLocalMatch();
});

els.flipBtn.addEventListener('click', () => {
  state.flipped = !state.flipped;
  scene3d.setFlipped(state.flipped);
  renderPlayerBars();
});

els.camPresetBtn.addEventListener('click', () => {
  const next = scene3d.cameraPreset === '3d' ? 'top' : '3d';
  scene3d.setCameraPreset(next);
  els.camPresetBtn.textContent = next === '3d' ? '3D Camera' : 'Top-Down';
});

els.resetCamBtn.addEventListener('click', () => scene3d.resetCamera());

els.undoBtn.addEventListener('click', () => {
  if (state.mode === 'online' || getCurrentResult().over) return;
  if (state.mode === 'ai') {
    state.chess.undo();
    if (state.chess.turn() !== state.playerColor) state.chess.undo();
  } else {
    state.chess.undo();
  }
  const hist = state.chess.history({ verbose: true });
  state.lastMove = hist[hist.length - 1] || null;
  clearSelection();
  renderAll(true);
});

els.drawBtn.addEventListener('click', () => {
  if (state.mode === 'online') {
    state.ws?.send(JSON.stringify({ type: 'offer_draw', clientId: CLIENT_ID }));
    toast('Draw offer sent.');
  }
});
els.acceptDrawBtn.addEventListener('click', () => {
  state.ws?.send(JSON.stringify({ type: 'respond_draw', clientId: CLIENT_ID, accept: true }));
});
els.declineDrawBtn.addEventListener('click', () => {
  state.ws?.send(JSON.stringify({ type: 'respond_draw', clientId: CLIENT_ID, accept: false }));
});

els.resignBtn.addEventListener('click', () => {
  if (getCurrentResult().over) return;
  if (state.mode === 'online') {
    state.ws?.send(JSON.stringify({ type: 'resign', clientId: CLIENT_ID }));
  } else {
    state.clockRunning = false;
    state.localResult = {
      over: true,
      reason: 'resign',
      winner: state.chess.turn() === 'w' ? 'b' : 'w',
    };
    renderAll(false);
    triggerEndOrCheckFeedback(state.localResult);
  }
});

els.copyCodeBtn.addEventListener('click', () => copyText(els.roomCodeDisplay.textContent, 'Room code copied!'));
els.copyInviteBtn.addEventListener('click', () => copyText(els.inviteLinkInput.value, 'Invite link copied!'));
els.waitingCopyBtn.addEventListener('click', () => copyText(els.inviteLinkInput.value, 'Invite link copied!'));

els.animSpeedSelect.addEventListener('change', () => {
  scene3d.setSpeed(els.animSpeedSelect.value);
  localStorage.setItem('bca_speed', els.animSpeedSelect.value);
});

els.soundToggleBtn.addEventListener('click', () => {
  const next = !soundEngine.enabled;
  soundEngine.setEnabled(next);
  els.soundIcon.textContent = next ? '🔊' : '🔇';
  localStorage.setItem('bca_sound', next ? 'on' : 'off');
});

els.finisherGrid.querySelectorAll('.finisher-btn').forEach((btn) => {
  btn.addEventListener('click', () => previewFinisher(btn.dataset.piece));
});

document.querySelectorAll('.emote-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (state.mode === 'online' && state.ws?.readyState === 1) {
      state.ws.send(JSON.stringify({ type: 'chat', clientId: CLIENT_ID, text: btn.dataset.msg }));
    }
  });
});

els.chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = els.chatInput.value.trim();
  if (!text) return;
  if (state.mode === 'online' && state.ws?.readyState === 1) {
    state.ws.send(JSON.stringify({ type: 'chat', clientId: CLIENT_ID, text }));
    els.chatInput.value = '';
  }
});

// ---------------------------------------------------------------------------
// Initial Boot + Auto-Join via ?room=XXXXXX Invite Link
// ---------------------------------------------------------------------------
renderAll(true);

const params = new URLSearchParams(location.search);
const roomFromUrl = params.get('room');
if (roomFromUrl) {
  els.joinCodeInput.value = roomFromUrl.toUpperCase();
  joinOnlineRoom(roomFromUrl);
}
