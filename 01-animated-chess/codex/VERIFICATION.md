# Verification record

Completed locally on 27 December 2026 using Node.js 22.14.0 and a Chromium-based browser.

## Automated: 35 checks passed

**19 rules and AI checks**, run with `node tests.mjs`:

- Starting-position move-tree counts: 20, 400, 8,902, and 197,281 at depths 1–4.
- Kiwipete counts: 48, 2,039, and 97,862 at depths 1–3.
- Rook/pawn ending counts: 14, 191, 2,812, and 43,238 at depths 1–4.
- Promotion/castling stress position: 6, 264, and 9,467 at depths 1–3.
- FEN round trip; pinned-piece king safety; king/rook castling movement and rights; castling through check rejected.
- En passant removal and illegal en passant that exposes a rook check.
- Four promotion choices; Fool's Mate and refusal of moves after game end.
- Stalemate, insufficient material, fifty-move draw, and threefold repetition.
- Legal computer moves at all three levels; mate-in-one found; 60-ply legal self-play with both kings preserved.

**16 HTTP and multiplayer checks**, run with `node server-tests.mjs`:

- Health endpoint, local asset delivery, Host/Origin restrictions, and private-file exclusion.
- Separate invitation seats; invalid seat, invalid room, malformed JSON, illegal move, wrong turn, and stale revision rejection.
- Two SSE connections; identical white moves, black replies, and capture state on both streams.
- Reconnect recovery; synchronized resignation; refusal of post-result moves.

## Browser checks completed

- Initial board, original piece SVGs, legal destination markers, SAN move history, capture trays, and status labels rendered.
- Solo ivory move and computer reply; undo restored the entire turn.
- Solo ink mode opened with a legal computer move and a correctly flipped board.
- Mouse drag-and-drop completed e2–e4 and the computer replied.
- Keyboard selection preserved focus; arrow keys and Enter completed e2–e4.
- Castling through actual opening moves placed the king on g1 and rook on f1 and recorded O-O.
- En passant through actual moves removed the d5 pawn and put the capturing pawn on d6.
- A pawn promotion sequence opened all four choices; knight underpromotion placed a knight on a8 and recorded bxa8=N.
- Fool's Mate displayed a checkmate result and the winning ink ensemble.
- Six preview cast buttons displayed distinct scenes; an actual pawn capture opened its automatic scene and returned to the board.
- Two browser seats synchronized e4, d5, and exd5; an out-of-turn attempt was ignored; refreshing the ink seat recovered the position.
- Refreshing a room does not replay an old capture.
- Desktop layout checked at approximately 1265 × 720; full board remains visible in the compact-height layout.
- Narrow layout checked at 390 × 844 with no horizontal page overflow and the board before the settings panels.
- No console errors or warnings observed in the final checked browser sessions.

## Scope and limitations

These are functional and visual checks, not an exhaustive proof of every possible chess position or a cross-browser certification. Reduced-motion behavior is implemented in CSS but was not tested with an operating-system preference change. No audio is generated. Games are untimed. The computer is intended for casual play. Friend invitations are intentionally limited to browser windows on this PC, and rooms do not survive server restarts.
