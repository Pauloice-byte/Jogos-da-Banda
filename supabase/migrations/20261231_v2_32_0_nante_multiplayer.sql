-- Jogos da Banda v2.32.0 — Nante live multiplayer with AI seat replacement.
-- Run once in Supabase SQL Editor after v2.30.0.

create table if not exists public.nante_match_state (
  room_id uuid primary key references public.game_rooms(id) on delete cascade,
  state jsonb not null,
  revision bigint not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.nante_match_state enable row level security;
drop policy if exists nante_match_state_public_read on public.nante_match_state;
create policy nante_match_state_public_read on public.nante_match_state
for select to authenticated using (
  exists (
    select 1 from public.game_rooms r
    where r.id = nante_match_state.room_id and r.visibility = 'public'
  )
);
grant select on public.nante_match_state to authenticated;

create or replace function public.nante_create_match(p_room_id uuid, p_state jsonb)
returns jsonb
language plpgsql security definer set search_path = public, auth
as $$
declare v_revision bigint;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not exists (
    select 1 from public.game_rooms r
    where r.id=p_room_id and r.game_id='nante' and r.created_by=auth.uid()
  ) then raise exception 'Only the room creator can initialise this Nante match'; end if;
  if not exists (select 1 from public.game_players gp where gp.room_id=p_room_id and gp.user_id=auth.uid() and gp.seat=1 and gp.status <> 'left') then
    raise exception 'Room creator must occupy seat 1';
  end if;
  if jsonb_typeof(p_state) <> 'object' or jsonb_typeof(p_state->'players') <> 'array' then
    raise exception 'Invalid Nante state';
  end if;
  insert into public.nante_match_state(room_id,state,revision)
  values(p_room_id,p_state,1)
  on conflict(room_id) do nothing;
  select revision into v_revision from public.nante_match_state where room_id=p_room_id;
  update public.game_rooms set status='active',started_at=coalesce(started_at,now()) where id=p_room_id;
  return (select jsonb_build_object('state',state,'revision',revision) from public.nante_match_state where room_id=p_room_id);
end;
$$;

create or replace function public.nante_join_match(p_room_id uuid)
returns jsonb
language plpgsql security definer set search_path = public, auth
as $$
declare
  v_state jsonb;
  v_revision bigint;
  v_seat smallint;
  v_colour text;
  v_existing smallint;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  perform 1 from public.game_rooms where id=p_room_id and game_id='nante' and visibility='public' and status='active' for update;
  if not found then raise exception 'Nante match is not available'; end if;
  select seat into v_existing from public.game_players where room_id=p_room_id and user_id=auth.uid() and status <> 'left';
  select state,revision into v_state,v_revision from public.nante_match_state where room_id=p_room_id for update;
  if not found then raise exception 'Nante match state is missing'; end if;
  if v_existing is not null then
    return jsonb_build_object('seat',v_existing,'state',v_state,'revision',v_revision);
  end if;
  select seats.seat into v_seat
  from generate_series(1,4) as seats(seat)
  where not exists (select 1 from public.game_players gp where gp.room_id=p_room_id and gp.seat=seats.seat)
  order by random() limit 1;
  if v_seat is null then raise exception 'All Nante player seats are occupied'; end if;
  v_colour := case v_seat when 1 then 'blue' when 2 then 'green' when 3 then 'yellow' when 4 then 'red' end;
  insert into public.game_players(room_id,user_id,seat,status) values(p_room_id,auth.uid(),v_seat,'joined');
  v_state := jsonb_set(v_state, array['humanSeats',v_colour], to_jsonb(auth.uid()::text), true);
  update public.nante_match_state set state=v_state,revision=revision+1,updated_at=now() where room_id=p_room_id returning revision into v_revision;
  return jsonb_build_object('seat',v_seat,'state',v_state,'revision',v_revision);
end;
$$;

create or replace function public.nante_save_match(p_room_id uuid,p_expected_revision bigint,p_state jsonb)
returns jsonb
language plpgsql security definer set search_path = public, auth
as $$
declare
  v_current jsonb;
  v_revision bigint;
  v_turn_index integer;
  v_turn_colour text;
  v_expected_user text;
  v_next jsonb;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if not exists (select 1 from public.game_players gp where gp.room_id=p_room_id and gp.user_id=auth.uid() and gp.status <> 'left') then
    raise exception 'Only players at this table may update the match';
  end if;
  select state,revision into v_current,v_revision from public.nante_match_state where room_id=p_room_id for update;
  if not found then raise exception 'Nante match state is missing'; end if;
  if v_revision <> p_expected_revision then
    return jsonb_build_object('ok',false,'revision',v_revision);
  end if;
  v_turn_index := coalesce((v_current->>'currentPlayerIndex')::integer,0);
  v_turn_colour := v_current->'players'->v_turn_index->>'id';
  v_expected_user := v_current->'humanSeats'->>v_turn_colour;
  if v_expected_user is not null and v_expected_user <> auth.uid()::text then
    raise exception 'It is not your turn';
  end if;
  if jsonb_typeof(p_state) <> 'object' or jsonb_typeof(p_state->'players') <> 'array' then
    raise exception 'Invalid Nante state';
  end if;
  -- Keep seat ownership authoritative on the server; clients cannot claim another seat.
  v_next := jsonb_set(p_state,'{humanSeats}',coalesce(v_current->'humanSeats','{}'::jsonb),true);
  update public.nante_match_state set state=v_next,revision=revision+1,updated_at=now()
  where room_id=p_room_id returning revision into v_revision;
  if v_next->>'phase'='finished' then
    update public.game_rooms set status='completed',completed_at=now() where id=p_room_id;
  end if;
  return jsonb_build_object('ok',true,'revision',v_revision);
end;
$$;

revoke all on function public.nante_create_match(uuid,jsonb) from public, anon;
revoke all on function public.nante_join_match(uuid) from public, anon;
revoke all on function public.nante_save_match(uuid,bigint,jsonb) from public, anon;
grant execute on function public.nante_create_match(uuid,jsonb) to authenticated;
grant execute on function public.nante_join_match(uuid) to authenticated;
grant execute on function public.nante_save_match(uuid,bigint,jsonb) to authenticated;

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='nante_match_state') then
    alter publication supabase_realtime add table public.nante_match_state;
  end if;
end $$;

notify pgrst,'reload schema';
