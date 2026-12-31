-- Jogos da Banda v2.24.0 — incremental migration. Safe for existing installations.
-- Apply in Supabase SQL Editor after inspecting existing objects. No service-role key is used.

alter table public.profiles add column if not exists username text;
alter table public.profiles add column if not exists avatar_url text;
alter table public.profiles add column if not exists membership_tier text not null default 'free';
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

-- Backfill stable unique usernames for existing accounts.
update public.profiles p set username = lower(regexp_replace(coalesce(nullif(p.display_name,''),'jogador') || '_' || left(replace(p.id::text,'-',''),6),'[^a-zA-Z0-9_]','','g')) where p.username is null or btrim(p.username)='';
create unique index if not exists profiles_username_unique on public.profiles (lower(username)) where username is not null;
alter table public.profiles drop constraint if exists profiles_username_format;
alter table public.profiles add constraint profiles_username_format check (username is null or username ~ '^[a-zA-Z0-9_]{3,24}$');
alter table public.profiles drop constraint if exists profiles_membership_tier_check;
alter table public.profiles add constraint profiles_membership_tier_check check (membership_tier in ('free','premium'));

create table if not exists public.game_activity (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  game_id text not null check (game_id ~ '^[a-z0-9-]+$'),
  played_at timestamptz not null default now()
);
create index if not exists game_activity_user_date_idx on public.game_activity(user_id, played_at desc);
alter table public.game_activity enable row level security;
drop policy if exists "Users read own game activity" on public.game_activity;
create policy "Users read own game activity" on public.game_activity for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
drop policy if exists "Users record own game activity" on public.game_activity;
create policy "Users record own game activity" on public.game_activity for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "Admins manage game activity" on public.game_activity;
create policy "Admins manage game activity" on public.game_activity for all to authenticated using (public.is_admin()) with check (public.is_admin());


-- Keep future sign-ups compatible with the new unique username field.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  base_name text;
begin
  base_name := lower(regexp_replace(coalesce(nullif(new.raw_user_meta_data ->> 'username',''),split_part(coalesce(new.email,''),'@',1),'jogador'),'[^a-zA-Z0-9_]','','g'));
  base_name := left(coalesce(nullif(base_name,''),'jogador'),15) || '_' || left(replace(new.id::text,'-',''),6);
  insert into public.profiles(id,display_name,username)
  values(new.id,coalesce(nullif(left(new.raw_user_meta_data ->> 'display_name',40),''),'Jogador'),base_name)
  on conflict(id) do nothing;
  return new;
end;
$$;

-- Do not trust profile metadata for privileges. Membership tier is protected by the
-- existing protect_membership_tier trigger; subscriptions are writable only by admins.
-- Ensure a user's own profile update cannot alter their membership tier.
drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile" on public.profiles for update to authenticated
using (id = (select auth.uid())) with check (id = (select auth.uid()));

create or replace function public.admin_search_users(p_search text default '')
returns table(id uuid, display_name text, username text, email text, membership_tier text, membership_status text, ends_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Acesso reservado a administradores.'; end if;
  return query
  select p.id,p.display_name,p.username,u.email,p.membership_tier,
    coalesce(s.status,case when p.membership_tier='premium' then 'active' else 'free' end),s.ends_at
  from public.profiles p join auth.users u on u.id=p.id
  left join lateral (select sub.status,sub.ends_at from public.subscriptions sub where sub.user_id=p.id order by sub.created_at desc limit 1) s on true
  where coalesce(p_search,'')='' or p.display_name ilike '%'||p_search||'%' or p.username ilike '%'||p_search||'%' or u.email ilike '%'||p_search||'%'
  order by p.created_at desc limit 100;
end;
$$;
revoke all on function public.admin_search_users(text) from public, anon;
grant execute on function public.admin_search_users(text) to authenticated;

create or replace function public.admin_set_membership(p_user_id uuid,p_tier text,p_status text,p_starts_at timestamptz default now(),p_ends_at timestamptz default null)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Acesso reservado a administradores.'; end if;
  if p_tier not in ('free','premium') then raise exception 'Nível inválido.'; end if;
  if p_tier='premium' and p_status not in ('active','expired','cancelled') then raise exception 'Estado inválido.'; end if;
  if p_tier='premium' and p_status='active' and (p_starts_at is null or p_ends_at is null or p_ends_at<=p_starts_at) then raise exception 'Define datas de início e expiração válidas.'; end if;
  if not exists(select 1 from public.profiles where id=p_user_id) then raise exception 'Utilizador não encontrado.'; end if;
  if p_tier='free' then
    update public.profiles set membership_tier='free' where id=p_user_id;
    update public.subscriptions set status='cancelled',updated_at=now() where user_id=p_user_id and status in ('pending','active');
  else
    update public.profiles set membership_tier='premium' where id=p_user_id;
    insert into public.subscriptions(user_id,plan_code,status,starts_at,ends_at,provider)
    values(p_user_id,'premium-monthly',p_status,p_starts_at,p_ends_at,'manual-admin');
  end if;
  insert into public.audit_logs(actor_user_id,action,target_type,target_id,metadata)
  values((select auth.uid()),'membership.updated','profile',p_user_id::text,jsonb_build_object('tier',p_tier,'status',p_status,'starts_at',p_starts_at,'ends_at',p_ends_at));
end;
$$;
revoke all on function public.admin_set_membership(uuid,text,text,timestamptz,timestamptz) from public, anon;
grant execute on function public.admin_set_membership(uuid,text,text,timestamptz,timestamptz) to authenticated;

comment on table public.game_activity is 'Game launch activity for account dashboard; no match result or score is implied.';
comment on table public.subscriptions is 'Membership lifecycle and future payment-provider reference; no payment processing is enabled.';
