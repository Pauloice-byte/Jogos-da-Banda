JOGOS DA BANDA — VERSION 2.11.0
NANTE: PLAYER-FACING BOARD, ROUTE CHOICE AND DICE

1. The selected colour is always seated at the bottom/south side of the board, facing the player. The other three colours are shuffled among the other three seats. Each colour's home, start position and Roman-numeral finish lane stay together.
2. When a selected move reaches or crosses the FICHA after a full circuit, the player is shown two choices: enter the Roman-numeral finish lane (when the roll fits within IX), or continue around the main circuit. If the roll overshoots IX, the finish choice remains visible but disabled.
3. The dice use six correctly oriented cube faces. A result-directed 3D tumble and bounce settles on the actual randomly generated value, 1–6. Human and AI turns share the same animation.
4. The real track squares and finish spaces are enlarged on a 2,400px minimum square board. The wide board scrolls horizontally on smaller screens rather than compressing the playable spaces.

Existing Nante rules are preserved: three pieces per player, two dice, first-six entry, individual and combined dice, safe spaces, captures, +20 capture bonuses and exact finish. No Supabase SQL or credentials changed. Preserve config.js.

Files changed: js/app.js, js/games/engines/nante.js, css/styles.css, sw.js, README.md, README-VERSION-2.11.0.txt.
