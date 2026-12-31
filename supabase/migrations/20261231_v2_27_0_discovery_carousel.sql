-- Jogos da Banda v2.27.0 — game previews and managed homepage carousel
begin;

create table if not exists public.game_previews (
  game_id text primary key check (game_id in ('nante','sueca','pesca','dama','burro','queimess')),
  storage_path text not null,
  preview_url text not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.game_previews enable row level security;
drop policy if exists "public read game previews" on public.game_previews;
create policy "public read game previews" on public.game_previews for select to anon,authenticated using (true);
drop policy if exists "admins manage game previews" on public.game_previews;
create policy "admins manage game previews" on public.game_previews for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
grant select on public.game_previews to anon,authenticated;
grant insert,update,delete on public.game_previews to authenticated;

create table if not exists public.home_carousel_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  caption text not null default '',
  media_url text not null,
  storage_path text not null,
  media_type text not null check (media_type in ('image','video')),
  sort_order integer not null default 1,
  display_seconds smallint not null default 2 check (display_seconds between 2 and 30),
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists idx_home_carousel_active_order on public.home_carousel_items(is_active,sort_order,created_at);
alter table public.home_carousel_items enable row level security;
drop policy if exists "public read active carousel items" on public.home_carousel_items;
create policy "public read active carousel items" on public.home_carousel_items for select to anon,authenticated using (is_active or (select public.is_admin()));
drop policy if exists "admins manage carousel items" on public.home_carousel_items;
create policy "admins manage carousel items" on public.home_carousel_items for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
grant select on public.home_carousel_items to anon,authenticated;
grant insert,update,delete on public.home_carousel_items to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('game-art','game-art',true,26214400,array['image/png','image/jpeg','image/webp','image/avif','video/mp4','video/webm','video/quicktime'])
on conflict(id) do update set public=true,file_size_limit=26214400,allowed_mime_types=excluded.allowed_mime_types;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('home-carousel','home-carousel',true,36700160,array['image/png','image/jpeg','image/webp','image/avif','video/mp4','video/webm','video/quicktime'])
on conflict(id) do update set public=true,file_size_limit=36700160,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "public read home carousel media" on storage.objects;
create policy "public read home carousel media" on storage.objects for select to anon,authenticated using (bucket_id='home-carousel');
drop policy if exists "admins upload home carousel media" on storage.objects;
create policy "admins upload home carousel media" on storage.objects for insert to authenticated with check (bucket_id='home-carousel' and (select public.is_admin()));
drop policy if exists "admins update home carousel media" on storage.objects;
create policy "admins update home carousel media" on storage.objects for update to authenticated using (bucket_id='home-carousel' and (select public.is_admin())) with check (bucket_id='home-carousel' and (select public.is_admin()));
drop policy if exists "admins delete home carousel media" on storage.objects;
create policy "admins delete home carousel media" on storage.objects for delete to authenticated using (bucket_id='home-carousel' and (select public.is_admin()));

-- Keep the existing game-art policies; expand write policies to admin only and public reads.
drop policy if exists "public can view game artwork" on storage.objects;
create policy "public can view game artwork" on storage.objects for select to anon,authenticated using (bucket_id='game-art');
drop policy if exists "admins upload game artwork" on storage.objects;
create policy "admins upload game artwork" on storage.objects for insert to authenticated with check (bucket_id='game-art' and (select public.is_admin()));
drop policy if exists "admins update game artwork" on storage.objects;
create policy "admins update game artwork" on storage.objects for update to authenticated using (bucket_id='game-art' and (select public.is_admin())) with check (bucket_id='game-art' and (select public.is_admin()));
drop policy if exists "admins delete game artwork" on storage.objects;
create policy "admins delete game artwork" on storage.objects for delete to authenticated using (bucket_id='game-art' and (select public.is_admin()));

commit;
