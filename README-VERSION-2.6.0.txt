JOGOS DA BANDA — VERSION 2.6.0

Added:
- Dama playable as a two-side checkers game: Cuca (red) vs Eka (gold).
- 8x8 board, 12 pieces per side, diagonal movement, mandatory captures, multi-capture turns, king promotion and win detection.
- Captured pieces are collected in the capturing player's tray.
- Bottle-cap-inspired pieces carry CUCA/EKA labels and the requested colours/edge accents.
- Dama runs locally against a computer opponent; no online multiplayer yet.
- Burro and Queimess are now visible in the game catalogue as rule-pending card games. Their rule engines are intentionally not implemented until their local rules are confirmed.

Changed files:
index.html
css/styles.css
js/app.js
js/games/engines/dama.js
js/games/registry.js
sw.js
README.md

No Supabase schema or credentials changes.
