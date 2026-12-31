-- Jogos da Banda v2.29.0
-- Repair missing room discovery schema for existing Supabase projects.
-- Safe to run more than once.
create extension if not exists pgcrypto;

create table if not exists public.games (
  id text primary key,
  name text not null,
  description text,
  is_enabled boolean not null default false,
  rules_version text,
  created_at timestamptz not null default now()
);

insert into public.games (id,name,description,is_enabled) values
  ('nante','Nante','Jogo de tabuleiro angolano.',true),
  ('sueca','Sueca','Jogo de cartas para quatro jogadores.',true),
  ('burro','Burro','Jogo de cartas.',true),
  ('dama','Dama','Jogo de damas.',true),
  ('pesca','Pesca','Jogo tradicional de cartas.',true),
  ('queimess','Queimess','Jogo de cartas.',true)
on conflict (id) do nothing;

create table if not exists public.game_rooms (
  id uuid primary key default gen_random_uuid(),
  game_id text not null references public.games(id),
  created_by uuid not null references public.profiles(id) on delete cascade,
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

create index if not exists idx_rooms_status_game on public.game_rooms(status,game_id,created_at desc);
create index if not exists idx_players_user on public.game_players(user_id,joined_at desc);

alter table public.game_rooms enable row level security;
alter table public.game_players enable row level security;

drop policy if exists "Players read visible rooms" on public.game_rooms;
create policy "Players read visible rooms" on public.game_rooms
for select to authenticated using (
  visibility = 'public' or created_by = (select auth.uid())
  or exists (select 1 from public.game_players gp where gp.room_id = id and gp.user_id = (select auth.uid()))
  or public.is_admin()
);

drop policy if exists "Users create own rooms" on public.game_rooms;
create policy "Users create own rooms" on public.game_rooms
for insert to authenticated with check (created_by = (select auth.uid()) and status = 'waiting' and points_entry = 0);

drop policy if exists "Players read room membership" on public.game_players;
create policy "Players read room membership" on public.game_players
for select to authenticated using (
  user_id = (select auth.uid()) or exists (
    select 1 from public.game_rooms r where r.id = room_id and (r.visibility = 'public' or r.created_by = (select auth.uid()))
  ) or public.is_admin()
);

drop policy if exists "Users join room as themselves" on public.game_players;
create policy "Users join room as themselves" on public.game_players
for insert to authenticated with check (
  user_id = (select auth.uid()) and exists (
    select 1 from public.game_rooms r where r.id = room_id and r.status = 'waiting' and r.points_entry = 0
  )
);

grant select on public.games to authenticated;
grant select, insert on public.game_rooms to authenticated;
grant select, insert on public.game_players to authenticated;

-- Notify PostgREST to refresh its schema cache after creating the tables.
notify pgrst, 'reload schema';
