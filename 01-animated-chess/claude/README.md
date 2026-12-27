# Regicide

Battle chess in 3D. Every capture is a fight to the death, and each piece kills in its own way. Built by Claude.

## Run it

You need [Node.js](https://nodejs.org) 18 or newer. There is nothing to install.

| System | Start |
|---|---|
| Windows | Double-click `start-windows.bat` |
| Mac | `./start-mac.command` |
| Linux | `./start-linux.sh` |
| Any | `node server.cjs` |

The game opens at `http://localhost:7464`. If that port is busy it uses the next free one and prints the address.

Without Node.js, open `index.html` in a browser. Everything works except inviting friends.

## What is in it

- **Play the computer** at easy, medium or hard, with or without a clock.
- **Invite a friend** with a link or QR code. You both need to be on the same network. Includes clocks, draw offers, rematches, reconnecting and spectators.
- **Two players, one screen.**
- **Watch the duels:** pick any attacker and victim.
- Full chess rules: castling, en passant, promotion, stalemate, threefold repetition, the fifty-move rule and insufficient material.

## Controls

- Click or drag a piece to move it. Arrow keys and Enter also work.
- Drag the background to turn the view, and scroll to zoom.
- Space skips a duel. Duels can also be set to quick or off.

## Privacy

The game loads nothing from the internet and sends nothing to it. The server answers private network addresses only. To allow only your own computer, run `node server.cjs --only-me`. If your firewall asks, a friend can join only if you allow private networks.

## Source

`index.html` and `server.cjs` are built from `source/`:

```
cd source
npm install
npm run build     writes source/dist/
npm test          checks the chess rules
```

The browser tests in `source/test/` also need Playwright.

Three.js, ws, qrcode-generator and two open fonts are bundled. See `THIRD_PARTY_LICENSES.txt`.

## How it was built

The game is exactly as delivered for the challenge. For this repo, the notes were rewritten as this README, player names in one test were made generic, package details were tidied and the licence file was added.
