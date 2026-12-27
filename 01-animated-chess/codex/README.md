# Checkmate Theatre

An original, local-only chess playhouse. Expressive ivory and ink pieces perform six different theatrical captures on a spotlight stage. A knight laughs and leaps, a bishop makes its opponent disappear, a rook delivers a wallop, a queen pirouettes, a king issues a decree, and a pawn finally gets its big moment.

## Launch on Windows

1. Double-click **Start Chess.cmd**.
2. The game opens at **http://127.0.0.1:38471**.
3. Keep the server window open while playing. Press **Ctrl+C** in that window to stop it.

Requires Node.js 18 or newer and a modern browser. Node.js 22 was used for verification. No npm install, build step, account, or internet connection is needed once Node is installed. The launcher detects an already-running copy and opens it.

If the port is occupied by another application, open PowerShell in this folder and run:

```powershell
$env:PORT='38472'
node server.mjs
```

Then open http://127.0.0.1:38472. The server always binds to **127.0.0.1**, even when the port changes. No LAN access, tunnel, public deployment, remote fonts, CDN, analytics, or remote assets are used.

## Play

- **Solo performance:** choose an ivory or ink seat and one of three computer levels, then start a new performance. The computer thinks in a background worker. It is a casual original chess engine, not a rated tournament engine.
- **Invite a friend:** select this mode, then create the invitation. You get ivory. Click **Open second window** for the ink seat, or copy the link into another browser window on this same PC. Both windows receive authoritative server updates immediately. A refresh restores the current room. The seat links grant control of their respective pieces.
- **Pass & play:** two people take turns on one board.
- **Move:** click a piece and then a highlighted square, or drag it. Keyboard users can focus the board, use arrow keys, and select with Enter or Space. Escape clears selection.
- **Capture theatre:** the prominent preview button lets you select and replay all six performances without changing your game. Actual captures open a brief scene automatically; close it or let it finish. Disable automatic scenes with the Capture animations switch. Reduced-motion browser preferences are honored. The scenes are intentionally silent.
- **Undo:** solo mode takes back your complete turn; pass-and-play takes back one move. Undo is unavailable in friend games and its stack resets after a page reload.
- **Flip**, **Resign**, and **Export** are available beneath or beside the board. Export downloads standard PGN move notation.

## Chess rules and persistence

Legal moves enforce king safety, castling rights and attacked transit squares, en passant, and all four promotion choices. Check, checkmate, stalemate, insufficient material, threefold repetition, and the fifty-move rule are recognized. Repetition and fifty-move draws are automatic rather than requiring a claim.

Solo and pass-and-play positions are saved in this browser's local storage. Friend rooms are stored in server memory and disappear when the server stops; unused rooms expire after 24 hours. There are no clocks, accounts, chat, matchmaking, online remote play, or saved friend-room recovery across server restarts. If a room disappears, create a fresh invitation. Use a new invitation for a rematch.

## Source and tests

- `server.mjs`: loopback HTTP server, room ownership, move validation, revisions, and server-sent events.
- `public/engine.js`: chess rules, SAN/PGN move notation, position counting, and computer search.
- `public/ai.js`: background computer-player worker.
- `public/app.js`: board interaction, local saves, multiplayer, and capture theatre.
- `public/pieces.js`: original inline SVG illustrations and six capture personalities.
- `public/styles.css` and `public/index.html`: responsive interface and animations.

From this directory:

```powershell
node tests.mjs
node server-tests.mjs
```

The first command runs 19 rules/AI checks without a server. The second runs 16 server/multiplayer checks against the running default server, creating isolated test rooms. For another port, set `CHESS_TEST_URL` to the corresponding loopback URL first. See `VERIFICATION.md` for the completed checks.

All artwork, copy, animations, and application source are included. The app has no third-party runtime dependencies.
