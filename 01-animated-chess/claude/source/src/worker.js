import { think } from './ai.js';
onmessage = (e) => { const { id, fen, moves, level } = e.data; postMessage({ id, move: think(fen, moves, level) }); };
