JOGOS DA BANDA — VERSION 2.10.0
NANTE BOARD SCALE, DICE AND PACING

This release fixes the actual size of the playable track spaces. The Nante board is now a large, square, scrollable play surface with a 1,260px minimum width on phones and a responsive maximum width of 1,920px. The game area is allowed to extend beyond the viewport instead of shrinking its cells to fit. The FICHA spaces numbered 1, 2, 3, etc. are enlarged, not merely their labels.

The dice are larger, rounded six-faced cubes with deep bevels, clear pips, a longer tumble and bounce, and a settled final face. Game pacing is slower: human and AI dice rolls take about 2.1 seconds, AI thinking pauses are longer, and AI movement intervals are slower. Pieces animate square-by-square along the 80-space track and finish lane.

Nante's existing rules and mechanics remain unchanged: three pieces per player, two dice, first-six entry, individual and combined dice use, safe spaces, captures, +20 capture bonuses, finish lanes and exact finish. The player still chooses a colour and plays against three AI opponents.

Files changed in this release: css/styles.css, js/app.js, sw.js, README.md, README-VERSION-2.10.0.txt. No Supabase SQL or credential changes. Preserve config.js.
