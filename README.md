# Jogos da Banda

**Version 2.0.0 — mobile-first app redesign**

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
- PWA manifest, service worker and install metadata.
- Vercel configuration and `.env.example`.

## Important scope and status

This is a deployable **project foundation**, not a completed commercial gaming service. The exact rules for Nante, Sueca, Pesca and Dama have not yet been confirmed. Therefore, the four game modules are explicit integration points and the UI marks games as being prepared; no unverified rules or scoring have been invented.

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
