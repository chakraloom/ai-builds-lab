# Battle Chess Arena 3D (Antigravity Build)

A 100% local, real-time multiplayer 3D chess game powered by **Three.js (WebGL)**, **Express**, **WebSockets (`ws`)**, and **`chess.js`**—built with sculpted PBR 3D pieces, procedural marble & walnut textures, dynamic low-angle capture cameras, articulated 3D weapon duels, bouncing 3D debris physics, and offline Web Audio API sound effects.

## Main Features

- **True WebGL 3D Chess Arena:** Sculpted volumetric PBR chess pieces (**Gilded Ivory** vs **Royal Obsidian**), procedurally generated veined alabaster/obsidian marble tiles, carved walnut frame with gold trim and coordinate labels, soft PCF shadows, and `RoomEnvironment` studio reflections—all served locally with zero external CDN dependencies.
- **6 Piece-Specific 3D Capture Duels:** Every capture swoops the 3D camera down to a dramatic low-angle close-up, deploys articulated 3D weapons, physically recoils/launches the defender, and shatters it into real bouncing 3D gravity debris:
  - **Knight (`Lance Impale`):** Galloping stride, 44° warhorse rear-up, 3D jousting lance lunge, and knockback shatter.
  - **Rook (`Turret Cannon`):** Rising/spinning battlements deploying a twin-barrel 3D brass cannon firing a solid shell with recoil.
  - **Bishop (`Crystal Cage`):** Levitates while 4 translucent 3D crystal obelisks erupt from the board, hoist the defender into mid-air, and shatter.
  - **Queen (`Blade Waltz`):** Orbits overhead while 6 floating 3D metallic crescent blades strike and converge simultaneously.
  - **King (`Greatsword`):** Marches face-to-face and brings down a colossal forged 3D greatsword cleave.
  - **Pawn (`Spear Vault`):** Shield bash stagger followed by a leaping 3D spear vault.
- **One-Click 3D Combat Duel Lab:** Preview any of the 6 capture duels immediately from the sidebar, or run **Watch All 6 3D Combat Duels** from the lobby.
- **3 Play Modes:**
  - **Play a Friend (Local / LAN WebSockets):** Create a private room with a 6-character code, shareable `localhost` and same-Wi-Fi LAN invite links, spectator support, automatic reconnection, room chat with quick emotes, draw offers, resign, and rematch with color swap.
  - **Play vs AI:** Built-in alpha-beta minimax opponent (`Easy`, `Medium`, `Hard`).
  - **Pass & Play:** Two-player local tabletop match with optional automatic 3D camera swing after each turn.
- **Full Chess Rules & Clocks:** Server-authoritative `chess.js` validation (castling, en passant, pawn promotion picker, check/checkmate, stalemate, threefold repetition, insufficient material, 50-move draw) and optional clocks (`Unlimited`, `3+2`, `5+0`, `10+0`).
- **Offline Synthesized Audio:** Web Audio API sound engine for moves, castles, checks, promotions, duel cut-ins, and piece-specific weapon impacts (toggleable in the top bar).

## Requirements

- **Node.js** v18+ (tested on Node.js v22)
- **npm**

## Install & Run (From a Fresh Clone)

```bash
cd 01-animated-chess/antigravity
npm install
npm start
```

By default, the server starts on port **`3456`** (you can override with `PORT=<port>`):

- **Local URL:** `http://localhost:3456`
- **LAN URL:** Printed in the terminal on startup so another device on the same Wi-Fi network can join via your invite link.

## Controls

- **Left-click piece:** Select and levitate piece in 3D, highlighting legal destinations (emerald dots) and capture targets (pulsing crimson rings).
- **Left-click highlighted square:** Move piece (smooth 3D glide, parabolic 3D Knight jump, or full 3D capture duel).
- **Right-drag / Middle-drag:** Orbit the 3D camera freely around the board.
- **Mouse wheel:** Zoom in and out.
- **Header & Sidebar Controls:**
  - **3D Camera / Top-Down:** Toggle between angled 3D perspective and overhead tactical view.
  - **Reset View:** Smoothly fly the camera back to the default angle.
  - **Duel FX (`Cinematic` / `Snappy` / `Off`):** Adjust capture duel pacing or disable capture cinematics.
  - **Sound button:** Mute or unmute synthesized sound effects.
  - **Flip / Undo / Draw / Resign:** Standard match controls.
