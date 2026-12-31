-- Jogos da Banda v2.30.0
-- Fixes infinite RLS recursion between game_rooms and game_players.
-- Safe to run more than once. Replaces policies on these two room-system tables.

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
  ('queimess','Queimess','Jogo de cartas tradicional.',true)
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

-- Remove all earlier policies, including differently named recursive policies.
do $$
declare p record;
begin
  for p in select schemaname, tablename, policyname
           from pg_policies
           where schemaname = 'public' and tablename in ('game_rooms','game_players')
  loop
    execute format('drop policy if exists %I on %I.%I', p.policyname, p.schemaname, p.tablename);
  end loop;
end $$;

-- Critical: this policy does NOT query game_players. That breaks the RLS cycle.
create policy game_rooms_select_safe on public.game_rooms
for select to authenticated
using (visibility = 'public' or created_by = (select auth.uid()) or public.is_admin());

create policy game_rooms_insert_owner on public.game_rooms
for insert to authenticated
with check (created_by = (select auth.uid()) and status = 'waiting' and points_entry = 0);

-- game_players may query game_rooms because game_rooms no longer queries game_players.
create policy game_players_select_safe on public.game_players
for select to authenticated
using (
  user_id = (select auth.uid())
  or public.is_admin()
  or exists (
    select 1 from public.game_rooms r
    where r.id = game_players.room_id
      and (r.visibility = 'public' or r.created_by = (select auth.uid()))
  )
);

create policy game_players_insert_self_waiting on public.game_players
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.game_rooms r
    where r.id = game_players.room_id
      and r.status = 'waiting'
      and r.points_entry = 0
      and (r.visibility = 'public' or r.created_by = (select auth.uid()))
  )
);

grant select on public.games to authenticated;
grant select, insert on public.game_rooms to authenticated;
grant select, insert on public.game_players to authenticated;

notify pgrst, 'reload schema';
