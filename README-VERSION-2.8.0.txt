JOGOS DA BANDA — VERSION 2.8.0
NANTE TABLE & GAMEPLAY REFINEMENT

CHANGED FILES
1. index.html
2. css/styles.css
3. js/app.js
4. sw.js
5. README.md

WHAT CHANGED
- Expanded and centred the Nante table for desktop and mobile layouts.
- Increased track-space scale and widened the inner Roman-numeral finish lanes.
- Added a pre-game colour selector. The selected colour is the human player; the other three colours are computer opponents.
- Replaced the flat dice with animated 3D-style dice cubes with pips and a rolling animation.
- Added default generated sound effects for dice rolls, moves and captures (sound starts after the player's first interaction, as required by browsers).
- Replaced the piece-selection list with direct board interaction: legal pieces illuminate, tapping a piece previews its destination(s), and tapping a highlighted destination moves it.
- Added raised, Ludo-inspired pawn shapes and movement/highlight animations.
- Updated the service-worker cache to jogos-da-banda-shell-v10.

PRESERVED
- Existing Nante game engine and rule configuration.
- Sueca and Dama implementations.
- Supabase configuration, credentials and database schema.

TESTING
- JavaScript syntax checks passed.
- Nante engine simulation passed with four players and three pieces each.
- Full interactive browser testing could not be completed in this environment. Please test the deployed game on desktop and mobile after updating GitHub.

INSTALL
Replace the five changed files in the existing GitHub repository. Do not replace config.js or run any Supabase SQL for this release. Vercel should deploy automatically.
