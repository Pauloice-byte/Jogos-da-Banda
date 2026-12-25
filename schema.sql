-- ============================================================
-- JOGOS DA BANDA — initial Supabase schema
-- Run in a NEW Supabase project via SQL Editor.
-- Real-money wallets, deposits and withdrawals are intentionally
-- NOT created or enabled by this migration.
-- ============================================================

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Jogador' check (char_length(display_name) between 1 and 40),
  avatar_url text,
  preferred_language text not null default 'pt' check (preferred_language in ('pt','en')),
  membership_tier text not null default 'free' check (membership_tier in ('free','premium')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.games (
  id text primary key check (id ~ '^[a-z0-9-]+$'),
  name text not null,
  description text,
  is_enabled boolean not null default false,
  rules_version text,
  created_at timestamptz not null default now()
);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_code text not null default 'premium-monthly',
  status text not null default 'pending' check (status in ('pending','active','expired','cancelled','failed')),
  starts_at timestamptz,
  ends_at timestamptz,
  provider text,
  provider_reference text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.game_rooms (
  id uuid primary key default gen_random_uuid(),
  game_id text not null references public.games(id),
  created_by uuid not null references public.profiles(id),
  room_code text not null unique,
  visibility text not null default 'private' check (visibility in ('public','private')),
  status text not null default 'waiting' check (status in ('waiting','active','completed','cancelled')),
  max_players smallint not null check (max_players between 2 and 8),
  is_ranked boolean not null default false,
  points_entry integer not null default 0 check (points_entry >= 0),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz
);

create table if not exists public.game_players (
  room_id uuid not null references public.game_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  seat smallint not null check (seat between 1 and 8),
  team smallint,
  status text not null default 'joined' check (status in ('joined','ready','disconnected','left')),
  joined_at timestamptz not null default now(),
  primary key (room_id,user_id),
  unique (room_id,seat)
);

create table if not exists public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null unique references public.game_rooms(id) on delete cascade,
  game_id text not null references public.games(id),
  state jsonb not null default '{}'::jsonb,
  state_version bigint not null default 0,
  current_turn_user_id uuid references public.profiles(id),
  status text not null default 'created' check (status in ('created','active','completed','abandoned')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.game_events (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.game_sessions(id) on delete cascade,
  actor_user_id uuid references public.profiles(id),
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  state_version bigint not null,
  created_at timestamptz not null default now(),
  unique (session_id,state_version)
);

create table if not exists public.match_results (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null unique references public.game_rooms(id),
  game_id text not null references public.games(id),
  winner_user_id uuid references public.profiles(id),
  scores jsonb not null default '{}'::jsonb,
  result_data jsonb not null default '{}'::jsonb,
  validated_by text not null default 'server' check (validated_by in ('server','admin')),
  completed_at timestamptz not null default now()
);

create table if not exists public.admin_roles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner','admin','moderator')),
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_user_id uuid references public.profiles(id),
  action text not null,
  target_type text,
  target_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_rooms_status_game on public.game_rooms(status,game_id,created_at desc);
create index if not exists idx_rooms_creator on public.game_rooms(created_by,created_at desc);
create index if not exists idx_players_user on public.game_players(user_id,joined_at desc);
create index if not exists idx_sessions_room on public.game_sessions(room_id);
create index if not exists idx_events_session on public.game_events(session_id,state_version);
create index if not exists idx_subscriptions_user_status on public.subscriptions(user_id,status,ends_at desc);
create index if not exists idx_audit_created on public.audit_logs(created_at desc);

-- Automatically create a profile for each new Auth user.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(nullif(left(new.raw_user_meta_data ->> 'display_name', 40), ''), 'Jogador')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_roles
    where user_id = (select auth.uid())
  );
$$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at before update on public.profiles
for each row execute procedure public.touch_updated_at();

-- A user must never be able to grant themselves Premium by editing their profile.
create or replace function public.protect_membership_tier()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.membership_tier is distinct from old.membership_tier
     and not public.is_admin() then
    raise exception 'Membership tier can only be changed by an authorised administrator or trusted billing process.';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_membership_tier on public.profiles;
create trigger profiles_protect_membership_tier
before update on public.profiles
for each row execute procedure public.protect_membership_tier();

drop trigger if exists subscriptions_touch_updated_at on public.subscriptions;
create trigger subscriptions_touch_updated_at before update on public.subscriptions
for each row execute procedure public.touch_updated_at();

drop trigger if exists sessions_touch_updated_at on public.game_sessions;
create trigger sessions_touch_updated_at before update on public.game_sessions
for each row execute procedure public.touch_updated_at();

alter table public.profiles enable row level security;
alter table public.games enable row level security;
alter table public.subscriptions enable row level security;
alter table public.game_rooms enable row level security;
alter table public.game_players enable row level security;
alter table public.game_sessions enable row level security;
alter table public.game_events enable row level security;
alter table public.match_results enable row level security;
alter table public.admin_roles enable row level security;
alter table public.audit_logs enable row level security;

-- Profiles: authenticated users can read public player profiles; users edit only themselves.
drop policy if exists "Profiles are readable by authenticated users" on public.profiles;
create policy "Profiles are readable by authenticated users" on public.profiles
for select to authenticated using (true);
drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles
for update to authenticated using (id = (select auth.uid()))
with check (id = (select auth.uid()));
drop policy if exists "Admins manage profiles" on public.profiles;
create policy "Admins manage profiles" on public.profiles
for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Game catalogue is publicly readable; only admins can modify it.
drop policy if exists "Game catalogue readable" on public.games;
create policy "Game catalogue readable" on public.games
for select to anon, authenticated using (true);
drop policy if exists "Admins manage games" on public.games;
create policy "Admins manage games" on public.games
for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Subscriptions are private to their owner and administrators.
drop policy if exists "Users read own subscriptions" on public.subscriptions;
create policy "Users read own subscriptions" on public.subscriptions
for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
drop policy if exists "Admins manage subscriptions" on public.subscriptions;
create policy "Admins manage subscriptions" on public.subscriptions
for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Rooms: authenticated users can view public rooms and rooms they joined.
drop policy if exists "Players read visible rooms" on public.game_rooms;
create policy "Players read visible rooms" on public.game_rooms
for select to authenticated using (
  visibility = 'public'
  or created_by = (select auth.uid())
  or exists (select 1 from public.game_players gp where gp.room_id = id and gp.user_id = (select auth.uid()))
  or public.is_admin()
);
-- Room creation and state changes should move to trusted server functions before production.
drop policy if exists "Users create own rooms" on public.game_rooms;
create policy "Users create own rooms" on public.game_rooms
for insert to authenticated with check (created_by = (select auth.uid()) and status = 'waiting' and points_entry = 0);
drop policy if exists "Admins manage rooms" on public.game_rooms;
create policy "Admins manage rooms" on public.game_rooms
for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Players read room membership" on public.game_players;
create policy "Players read room membership" on public.game_players
for select to authenticated using (
  user_id = (select auth.uid())
  or exists (select 1 from public.game_rooms r where r.id = room_id and (r.visibility = 'public' or r.created_by = (select auth.uid())))
  or public.is_admin()
);
drop policy if exists "Users join room as themselves" on public.game_players;
create policy "Users join room as themselves" on public.game_players
for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.game_rooms r where r.id = room_id and r.status = 'waiting' and r.points_entry = 0)
);
drop policy if exists "Users update own player presence" on public.game_players;
create policy "Users update own player presence" on public.game_players
for update to authenticated using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));
drop policy if exists "Admins manage room players" on public.game_players;
create policy "Admins manage room players" on public.game_players
for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Session and event writes are admin-only in this starter: clients cannot declare winners or forge state.
drop policy if exists "Room participants read sessions" on public.game_sessions;
create policy "Room participants read sessions" on public.game_sessions
for select to authenticated using (
  exists (select 1 from public.game_players gp where gp.room_id = game_sessions.room_id and gp.user_id = (select auth.uid()))
  or public.is_admin()
);
drop policy if exists "Admins manage sessions" on public.game_sessions;
create policy "Admins manage sessions" on public.game_sessions
for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Participants read game events" on public.game_events;
create policy "Participants read game events" on public.game_events
for select to authenticated using (
  exists (
    select 1 from public.game_sessions s
    join public.game_players gp on gp.room_id = s.room_id
    where s.id = session_id and gp.user_id = (select auth.uid())
  ) or public.is_admin()
);
drop policy if exists "Admins manage game events" on public.game_events;
create policy "Admins manage game events" on public.game_events
for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Participants read match results" on public.match_results;
create policy "Participants read match results" on public.match_results
for select to authenticated using (
  exists (select 1 from public.game_players gp where gp.room_id = match_results.room_id and gp.user_id = (select auth.uid()))
  or public.is_admin()
);
drop policy if exists "Admins manage match results" on public.match_results;
create policy "Admins manage match results" on public.match_results
for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admins read roles" on public.admin_roles;
create policy "Admins read roles" on public.admin_roles
for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
drop policy if exists "Admins manage roles" on public.admin_roles;
create policy "Admins manage roles" on public.admin_roles
for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admins read audit logs" on public.audit_logs;
create policy "Admins read audit logs" on public.audit_logs
for select to authenticated using (public.is_admin());
drop policy if exists "Admins write audit logs" on public.audit_logs;
create policy "Admins write audit logs" on public.audit_logs
for insert to authenticated with check (public.is_admin() and actor_user_id = (select auth.uid()));

-- Seed the initial catalogue. Games remain disabled until each engine/rule set is verified.
insert into public.games (id,name,description,is_enabled,rules_version) values
('nante','Nante','Jogo de tabuleiro angolano. Regras por confirmar.',false,null),
('sueca','Sueca','Jogo de cartas para quatro jogadores. Regras por confirmar.',false,null),
('pesca','Pesca','Jogo tradicional de cartas. Variações locais por confirmar.',false,null),
('dama','Dama','Jogo de damas. Tabuleiro e regras por confirmar.',false,null)
on conflict (id) do update set name = excluded.name, description = excluded.description;

-- Enable realtime for room and player presence discovery if not already included.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'game_rooms'
  ) then
    alter publication supabase_realtime add table public.game_rooms;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'game_players'
  ) then
    alter publication supabase_realtime add table public.game_players;
  end if;
end $$;

-- IMPORTANT: Do not create a client-editable wallet balance or enable cash play.
-- Real-money features require separate legal, compliance, provider and security design.
