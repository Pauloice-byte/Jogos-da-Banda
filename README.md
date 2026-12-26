# Jogos da Banda

**Version 2.9.0 — Nante visual rebuild**

The app shell now uses five persistent destinations (Home, Games, Play, Rewards and Profile), an app-style bottom navigation, a shared visual stage for every game, responsive touch-friendly controls, and a refreshed dark graphite / citrus palette. The supplied Supabase project URL and publishable key are present in the root `config.js`.

A modular, responsive web/PWA foundation for an Angolan games platform.

## Included in this delivery

- Mobile-first app interface with a Portuguese / English toggle, five-tab bottom navigation, touch-friendly screens and responsive desktop layout.
- Shared game artwork and game-detail stage so all titles feel like part of one product.
- Refreshed visual identity, app-style profile and rewards screens, and a clearer Premium presentation.
- Supabase email/password authentication and profile loading.
- Game catalogue for Nante, Sueca, Pesca and Dama.
- Modular game-engine registry and shared game-screen contract.
- Local demo mode so the interface can be explored before Supabase is configured.
- Supabase SQL schema, indexes, Row Level Security policies, helper functions and seed game catalogue.
- PWA manifest, early service-worker registration, and a persistent in-app Install action that invokes the browser-native installation prompt when the browser exposes it. Android/desktop fallback instructions are shown only when a native prompt is unavailable; iOS uses Safari Add to Home Screen instructions.
- Vercel configuration and `.env.example`.

## Important scope and status

This release includes playable Nante, Sueca and Dama games. Nante reproduces the rules and board geometry in the original Pauloice-byte/Nante project: four local players (Blue, Green, Yellow and Red), three pieces per player, an 80-cell circuit on the original 23×23 board grid, two dice per turn, first-six entry of two pieces, optional individual or combined dice movement, safe-space capacity of two, captures with a 20-space bonus, optional entry to a nine-space finish lane, and victory when all three pieces reach FICHA. Sueca is a local single-player table against three computer-controlled opponents. Sueca uses the rules confirmed by the project owner: 40 cards, four players in two fixed partnerships, the dealer’s bottom card reveals the trunfo, the dealer’s right-hand player leads, any card may be played, one game point per round won, and the first team to four game points wins. Nante is currently local hot-seat multiplayer on one device; online multiplayer, Supabase Realtime matchmaking, server-authoritative validation and persistent match history are not included yet. Dama is local against a computer opponent.

The initial version does not implement cash wagering, deposits, withdrawals, a redeemable wallet, or real-money prizes. Do not enable those features without qualified Angolan legal advice, all required licences/approvals, and written payment-provider approval. Premium payments are also not connected to a provider in this starter.

The included multiplayer database model is a foundation only. Authoritative game-state validation, production matchmaking, anti-cheat controls, rate limiting, moderation workflows, observability, and load/security testing are still required before public production launch.

## 1. Requirements

- Node.js 20+ (for local static server tooling; the app itself is static).
- A Supabase project.
- GitHub account.
- Vercel account.

## 2. Configure Supabase

1. Create a new Supabase project.
2. Open **SQL Editor**.
3. Run `supabase/schema.sql` in its entirety.
4. In **Authentication → URL Configuration**, set your production Site URL and add your local and Vercel preview URLs to Redirect URLs.
5. In **Project Settings → API**, copy the Project URL and anon/public key.
6. Put them in `.env` for local development or in Vercel Environment Variables:

```env
SUPABASE_URL=https://YOUR-PROJECT.supabase.co
SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

The browser app only uses the public anon key. Never put a service-role key in this project or in browser code.

### Create the first administrator

The schema intentionally does not expose public administrator self-registration. After registering your own account, obtain its UUID from **Authentication → Users**, then run this SQL as the project owner:

```sql
insert into public.admin_roles (user_id, role)
values ('YOUR-AUTH-USER-UUID', 'owner')
on conflict (user_id) do update set role = excluded.role;
```

Keep this operation restricted to trusted project owners.

## 3. Run locally

The frontend reads environment variables from `config.js`. For a quick local setup, copy `config.example.js` to `config.js` and fill in your Supabase URL and anon key.

You can serve the folder using any static server, for example:

```bash
npx serve .
```

Open the local URL printed by the server. Opening `index.html` directly may prevent service-worker/PWA features from working.

## 4. Deploy to GitHub and Vercel

1. Create a **new** GitHub repository named `Jogos-da-Banda`. Do not reuse or overwrite the old Nante repository.
2. Upload the contents of this folder to the repository root.
3. In Vercel, import the new repository.
4. Framework Preset: **Other**.
5. Build Command: leave blank.
6. Output Directory: `.` (project root).
7. Add `SUPABASE_URL` and `SUPABASE_ANON_KEY` to Vercel Environment Variables.
8. Deploy.
9. Configure Supabase Auth redirect URLs for the deployed domain.

Vercel serves static files; no build step is needed.

## 5. Project structure

```text
Jogos-da-Banda/
├── index.html
├── manifest.webmanifest
├── sw.js
├── vercel.json
├── .env.example
├── config.example.js
├── assets/
│   └── icon.svg
├── css/
│   └── styles.css
├── js/
│   ├── app.js
│   ├── config.js
│   ├── i18n.js
│   ├── supabase-client.js
│   ├── auth.js
│   ├── state.js
│   ├── games/
│   │   ├── registry.js
│   │   ├── game-shell.js
│   │   └── engines/
│   │       ├── nante.js
│   │       ├── sueca.js
│   │       ├── pesca.js
│   │       └── dama.js
│   └── ui/
│       ├── navigation.js
│       └── notifications.js
└── supabase/
    └── schema.sql
```

## 6. Game implementation process

For each game, confirm and document:

- Board/deck composition and setup.
- Number of players and team structure.
- Legal moves and turn order.
- Round/game end conditions.
- Scoring and tie-breaking.
- Variations used in Angola.
- Disconnect, timeout and abandoned-match rules.

Then implement the rules as a pure engine with deterministic state transitions and unit tests. The server must validate every action before broadcasting an updated state. Never trust a client-submitted winner or score.

## 7. Before public launch

- Complete and independently test each game's rules engine.
- Add server-authoritative multiplayer actions (Edge Functions or a dedicated game server).
- Add robust invitation/matchmaking and reconnect flows.
- Add rate limiting, abuse controls and audit monitoring.
- Complete privacy policy, terms, moderation and support processes.
- Perform security review, backup/restore test and real-device testing.
- Connect a payment provider only after verifying its support and written approval for the exact intended use.

## 8. Supabase notes

`supabase/schema.sql` creates the initial application tables and RLS policies. Run it in a new project. Review and adapt the policies before production. Re-running the script is designed to be safe for the objects it creates, but review any changes before applying future migrations.

## Install Jogos da Banda on a phone

The app now includes an **Install** action on the Home screen and under Profile → Install app. It uses the browser's native PWA install prompt when the browser makes that prompt available. If the browser does not expose a native prompt, the app shows the correct manual instructions.

- **Android (Chrome):** open the deployed HTTPS site, tap Install in the app, and confirm. If no native prompt is available, use Chrome's ⋮ menu → Install app / Add to Home screen.
- **iPhone/iPad (Safari):** open the deployed HTTPS site, tap Share → Add to Home Screen → Add. iOS does not expose the same JavaScript install prompt as Android, so the app displays these steps.
- **Already installed:** the in-app install actions are hidden when the app is running in standalone mode.

The PWA requires HTTPS (Vercel provides this), a valid web manifest, a registered service worker and the supplied PNG app icons. After deployment, open the site once online before installing.


## 6. Install directly from the browser

On supported Android browsers (including Chrome), open the deployed HTTPS site and tap **Instalar** in the app header, or use the install card on Home. When the browser has made the PWA install prompt available, this action opens the browser's native confirmation sheet. After accepting, the app is added to the device.

The native prompt is controlled by the browser and is not available on every browser or on every first visit. The browser must accept the web app manifest and service worker as installable. If Chrome has not offered the native prompt yet, use Chrome's menu → **Install app** / **Add to Home screen**. On iPhone/iPad, use Safari → Share → **Add to Home Screen** because iOS does not expose the Android-style `beforeinstallprompt` event.

For a fresh deployment, allow the service worker to install and activate, then reload the site once before testing installation. The site must be served over HTTPS (Vercel provides this automatically).


## Sueca rules implemented (v2.4.0)

- Four seats: the human player and their opposite-seat partner form one team; the other two seats form the opposing team.
- 40 cards: 2–7, Dama, Jota, Rei and As in Copas, Ouros, Paus and Espadas.
- Card points: As 11, 7 10, Rei 4, Jota 3, Dama 2; all other cards 0 (120 total).
- Card strength: As, 7, Rei, Jota, Dama, 6, 5, 4, 3, 2.
- The last/bottom card in the dealer’s hand is revealed as the trunfo indicator and remains in the dealer’s hand.
- The player to the dealer’s right leads. Players may play any card; no follow-suit obligation.
- The highest trunfo wins; if no trunfo is played, the highest card of the led suit wins.
- Ten tricks per round. The team with more than 60 card points wins one game point; a 60–60 draw awards no game point.
- The first team to four game points wins. The dealer rotates each round.

The three computer opponents use a basic heuristic, not advanced competitive strategy. This implementation is single-device only and does not yet synchronise online matches.


## Sueca visual and interaction upgrade (v2.4.0)

- Rebuilt the Sueca table as a full-screen, touch-first experience.
- Standard playing-card face notation is used on the cards: A, K, Q, J and number cards.
- Player seats follow clockwise order around the table (bottom, left, top, right).
- Initial deal now shows a shuffle animation followed by a 40-card animated dealing sequence.
- Computer opponents wait approximately two seconds between moves.
- Player hand cards are larger, overlap while the hand is full, and progressively spread out as cards are played.
- Added synthesized shuffle, deal and card-play sounds using the Web Audio API; sound begins after the player's interaction with the game.
- No sound files or third-party libraries are required.


### Sueca v2.5.0 rule and card corrections
- Hearts and diamonds render red; clubs and spades render black.
- Players must follow the led suit whenever they hold at least one card of that suit.
- Legal cards are highlighted on the human player's turn; illegal cards are dimmed and cannot be selected.
- AI card selection uses the same legal-card rule.
- Deck construction validates exactly 40 unique rank/suit combinations.
- Existing cards in the hand do not replay entrance animations after each move; only the newly played trick card animates.


## Version 2.6.0
- Added Burro and Queimess to the catalogue as rule-pending card games.
- Activated Dama with standard 8x8 checkers rules, Cuca red pieces and Eka golden pieces.
- Dama supports legal move highlighting, mandatory captures, multi-captures, kings, captured-piece collection and a computer opponent.
- Dama is a local single-player game against the computer; online multiplayer is not included.


## Version 2.7.0 — Nante

- Activated Nante in the catalogue and Play screen.
- Implemented the original 23×23 board geometry, 80-cell circuit, four nine-cell finish lanes, four home areas, FICHA squares and eight safe squares.
- Implemented four local players in the original turn order: Azul, Verde, Amarelo, Vermelho. Each player has three pieces.
- Implemented the first-six rule (two pieces enter), two dice, individual dice use, combined dice, blocked moves, safe-space capacity, captures, +20 capture bonuses, repeated bonus captures, finish-lane route choice, exact finish and win detection.
- Added responsive full-screen Nante table, player indicators, animated dice and token movement feedback, piece-choice and route-choice dialogs, restart and Portuguese/English labels.
- No Supabase schema or credentials were changed. No online multiplayer or AI players were added to Nante in this release.

The Nante rules and board coordinates were ported from the original project source: https://github.com/Pauloice-byte/Nante.


## Version 2.8.0 — Nante table and gameplay refinement

- Expanded and centred the Nante board/table for desktop and mobile.
- Widened the inner finish lanes and increased track/home-space legibility.
- Added colour selection before starting; the selected colour is controlled by the player, with three computer opponents.
- Replaced flat dice with animated 3D-style dice and generated roll/move/capture sounds (enabled by default).
- Reworked turn interaction: legal pieces illuminate, selecting a piece previews its possible destination(s), and tapping a destination completes the move.
- Added Ludo-inspired pawn silhouettes and move/highlight animations.
- Existing Sueca, Dama, Supabase credentials and schema remain unchanged.


## v2.9.0 — Nante visual rebuild
- Rebuilt the Nante dice as a six-sided 3D cube with independently rendered faces, rolling tumble and bounce.
- Replaced circular tokens with high-contrast, solid-colour 3D pawn/cone pieces.
- Enlarged board labels, safe/FICHA markers, Roman finish numerals, home labels and central area.
- Increased the board presentation size and refined responsive sizing.
- Added FLIP-based piece travel animation between actual board positions.
- Kept Nante rules, two-dice logic, player selection, AI opponents, capture bonus and Supabase configuration unchanged.


## v2.10.0 — Nante board scale, dice and pacing
- Rebuilt the Nante table as a wide, scrollable play surface instead of shrinking the board to fit small screens.
- Increased the actual outer track spaces (the FICHA positions numbered 1, 2, 3, etc.), not just their labels. The square board has a 1,260px minimum width on phones and scales up to 1,920px on larger screens; scrolling is available rather than shrinking its spaces to fit.
- Enlarged the track labels, FICHA/safe markers, finish numerals, bases, pawns and dice to match the larger play area.
- Refined the dice as large rounded six-faced cubes with deeper bevels, high-contrast pips, a longer tumble and bounce, and a settled face orientation.
- Slowed dice rolls to about 2.1 seconds, added a longer AI thinking pause, and slowed AI movement intervals.
- Changed on-track movement to animate square-by-square along the 80-space circuit and finish lane, rather than jumping diagonally across the board.
- Kept Nante's existing rules, two-dice system, combined-dice option, capture bonus, player colour selection, AI opponents and Supabase configuration unchanged.


## Version 2.11.0 — Nante orientation, route choice and dice

- The selected colour is always placed in the south-facing seat, directly in front of the player. The other three colours are shuffled among the remaining seats; each colour's home and Roman-numeral finish lane move together.
- When a move reaches or crosses the FICHA after a full circuit, the human player is offered both choices: enter the Roman-numeral finish lane (when the roll fits) or continue around the main circuit. If the roll overshoots IX, the finish choice is shown but disabled.
- Corrected the 3D cube face orientations and replaced the endless CSS spin with a result-directed 3D tumble and bounce that settles on the actual random value from 1 to 6. Human and AI use the same dice animation.
- Enlarged the actual board track spaces and finishing spaces. The board is intentionally wide and horizontally scrollable on smaller screens rather than shrinking its cells.
- Nante movement, first-six entry, two dice, combined dice, safe spaces, capture and +20 bonus rules remain intact. No Supabase schema or credentials changed.
