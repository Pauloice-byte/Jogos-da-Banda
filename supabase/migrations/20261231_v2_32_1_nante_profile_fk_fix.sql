-- Jogos da Banda v2.32.1 — repair Nante joins for older authenticated accounts.
-- game_players.user_id references public.profiles(id), not auth.users(id).
-- Some accounts created before the profile trigger was installed may have an
-- auth.users row but no matching public.profiles row. Create that profile only
-- when the inserted player is the currently authenticated user.

begin;

create or replace function public.ensure_game_player_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.user_id = (select auth.uid()) then
    insert into public.profiles (id, display_name)
    select
      u.id,
      coalesce(
        nullif(left(u.raw_user_meta_data ->> 'display_name', 40), ''),
        nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
        'Jogador'
      )
    from auth.users as u
    where u.id = new.user_id
    on conflict (id) do nothing;
  end if;

  return new;
end;
$function$;

revoke all on function public.ensure_game_player_profile() from public, anon, authenticated;

drop trigger if exists ensure_game_player_profile_before_write on public.game_players;
create trigger ensure_game_player_profile_before_write
before insert or update of user_id on public.game_players
for each row
execute function public.ensure_game_player_profile();

notify pgrst, 'reload schema';

commit;
