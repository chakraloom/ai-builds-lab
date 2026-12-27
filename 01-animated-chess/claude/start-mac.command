#!/bin/sh
cd "$(dirname "$0")"
if command -v node >/dev/null; then exec node server.cjs; fi
echo "Install Node.js from nodejs.org to invite friends. Opening the game for this computer only."
open index.html 2>/dev/null || xdg-open index.html
