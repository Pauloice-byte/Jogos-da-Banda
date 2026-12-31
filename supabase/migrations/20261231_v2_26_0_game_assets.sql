-- Jogos da Banda v2.26.0 — admin-managed game artwork
begin;

create table if not exists public.game_assets (
  game_id text primary key check (game_id in ('nante','sueca','pesca','dama','burro','queimess')),
  storage_path text not null,
  public_url text not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.game_assets enable row level security;
drop policy if exists "game assets are readable by everyone" on public.game_assets;
create policy "game assets are readable by everyone" on public.game_assets
  for select to anon, authenticated using (true);
drop policy if exists "admins manage game assets" on public.game_assets;
create policy "admins manage game assets" on public.game_assets
  for all to authenticated using ((select public.is_admin()))
  with check ((select public.is_admin()));
grant select on public.game_assets to anon, authenticated;
grant insert, update, delete on public.game_assets to authenticated;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('game-art','game-art',true,5242880,array['image/png','image/jpeg','image/webp','image/avif'])
on conflict (id) do update set public=true,file_size_limit=5242880,
  allowed_mime_types=array['image/png','image/jpeg','image/webp','image/avif'];

drop policy if exists "public can view game artwork" on storage.objects;
create policy "public can view game artwork" on storage.objects
  for select to anon,authenticated using (bucket_id='game-art');
drop policy if exists "admins upload game artwork" on storage.objects;
create policy "admins upload game artwork" on storage.objects
  for insert to authenticated with check (bucket_id='game-art' and (select public.is_admin()));
drop policy if exists "admins update game artwork" on storage.objects;
create policy "admins update game artwork" on storage.objects
  for update to authenticated using (bucket_id='game-art' and (select public.is_admin()))
  with check (bucket_id='game-art' and (select public.is_admin()));
drop policy if exists "admins delete game artwork" on storage.objects;
create policy "admins delete game artwork" on storage.objects
  for delete to authenticated using (bucket_id='game-art' and (select public.is_admin()));

commit;
