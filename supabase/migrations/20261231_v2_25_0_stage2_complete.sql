-- Jogos da Banda v2.25.0 — consolidated Stage 2 hardening and completion.
-- Run once in Supabase SQL Editor. Safe for existing profiles and admin_roles.
-- Does not enable or simulate payment processing; Premium remains admin-managed.

BEGIN;

-- Core columns and tables (preserve existing records).
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS membership_tier text NOT NULL DEFAULT 'free',
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_membership_tier_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_membership_tier_check
  CHECK (membership_tier IN ('free','premium'));

CREATE TABLE IF NOT EXISTS public.subscriptions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_code text NOT NULL DEFAULT 'premium-monthly',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','expired','cancelled','failed')),
  starts_at timestamptz,
  ends_at timestamptz,
  amount_kz integer NOT NULL DEFAULT 1000 CHECK (amount_kz >= 0),
  provider text NOT NULL DEFAULT 'manual-admin',
  provider_reference text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS amount_kz integer NOT NULL DEFAULT 1000;
ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS provider_reference text;
ALTER TABLE public.subscriptions ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS subscriptions_user_created_idx ON public.subscriptions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS subscriptions_active_expiry_idx ON public.subscriptions(ends_at) WHERE status = 'active';

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_type text,
  target_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.game_activity (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  game_id text NOT NULL CHECK (game_id ~ '^[a-z0-9-]+$'),
  played_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS game_activity_user_date_idx ON public.game_activity(user_id, played_at DESC);

-- Admin check is evaluated against the signed-in Supabase user.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.admin_roles ar
    WHERE ar.user_id = (SELECT auth.uid())
  );
$$;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- Block self-service membership changes through the profile table.
CREATE OR REPLACE FUNCTION public.protect_membership_tier()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NEW.membership_tier IS DISTINCT FROM OLD.membership_tier
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can change membership tier';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS protect_membership_tier_trigger ON public.profiles;
CREATE TRIGGER protect_membership_tier_trigger
BEFORE UPDATE OF membership_tier ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_membership_tier();

-- RLS: account owners see their own rows; administrative access uses is_admin().
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_activity ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own profile" ON public.profiles;
CREATE POLICY "Users read own profile" ON public.profiles FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR public.is_admin());
DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()) OR public.is_admin())
  WITH CHECK (id = (SELECT auth.uid()) OR public.is_admin());

DROP POLICY IF EXISTS "Users read own subscriptions" ON public.subscriptions;
CREATE POLICY "Users read own subscriptions" ON public.subscriptions FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_admin());
DROP POLICY IF EXISTS "Admins manage subscriptions" ON public.subscriptions;
CREATE POLICY "Admins manage subscriptions" ON public.subscriptions FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins read audit logs" ON public.audit_logs;
CREATE POLICY "Admins read audit logs" ON public.audit_logs FOR SELECT TO authenticated
  USING (public.is_admin());
DROP POLICY IF EXISTS "Admins insert audit logs" ON public.audit_logs;
CREATE POLICY "Admins insert audit logs" ON public.audit_logs FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Users read own game activity" ON public.game_activity;
CREATE POLICY "Users read own game activity" ON public.game_activity FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_admin());
DROP POLICY IF EXISTS "Users record own game activity" ON public.game_activity;
CREATE POLICY "Users record own game activity" ON public.game_activity FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "Admins manage game activity" ON public.game_activity;
CREATE POLICY "Admins manage game activity" ON public.game_activity FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Effective membership is calculated from the latest subscription, so access
-- expires correctly even if the scheduled expiry job has not run yet.
CREATE OR REPLACE FUNCTION public.get_my_membership()
RETURNS TABLE(membership_tier text, status text, starts_at timestamptz, ends_at timestamptz, amount_kz integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  RETURN QUERY
  SELECT
    CASE WHEN s.status = 'active' AND s.starts_at <= now() AND s.ends_at > now()
         THEN 'premium'::text ELSE 'free'::text END,
    CASE WHEN s.id IS NULL THEN 'free'::text
         WHEN s.status = 'active' AND s.ends_at <= now() THEN 'expired'::text
         WHEN s.status = 'active' AND s.starts_at > now() THEN 'pending'::text
         ELSE s.status::text END,
    s.starts_at, s.ends_at, COALESCE(s.amount_kz, 1000)
  FROM (SELECT 1) seed
  LEFT JOIN LATERAL (
    SELECT sub.id, sub.status, sub.starts_at, sub.ends_at, sub.amount_kz
    FROM public.subscriptions sub
    WHERE sub.user_id = (SELECT auth.uid())
    ORDER BY sub.created_at DESC, sub.id DESC
    LIMIT 1
  ) s ON true;
END;
$$;
REVOKE ALL ON FUNCTION public.get_my_membership() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_membership() TO authenticated;

-- Admin search returns effective, not stale, membership state.
CREATE OR REPLACE FUNCTION public.admin_search_users(p_search text DEFAULT '')
RETURNS TABLE(id uuid, display_name text, username text, email text,
              membership_tier text, membership_status text, ends_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Acesso reservado a administradores.'; END IF;
  RETURN QUERY
  SELECT p.id, p.display_name, p.username, u.email::text,
    CASE WHEN s.status = 'active' AND s.starts_at <= now() AND s.ends_at > now()
         THEN 'premium'::text ELSE 'free'::text END,
    CASE WHEN s.id IS NULL THEN 'free'::text
         WHEN s.status = 'active' AND s.ends_at <= now() THEN 'expired'::text
         WHEN s.status = 'active' AND s.starts_at > now() THEN 'pending'::text
         ELSE s.status::text END,
    s.ends_at
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  LEFT JOIN LATERAL (
    SELECT sub.id, sub.status, sub.starts_at, sub.ends_at
    FROM public.subscriptions sub WHERE sub.user_id = p.id
    ORDER BY sub.created_at DESC, sub.id DESC LIMIT 1
  ) s ON true
  WHERE COALESCE(p_search, '') = ''
     OR p.display_name ILIKE '%' || p_search || '%'
     OR COALESCE(p.username, '') ILIKE '%' || p_search || '%'
     OR COALESCE(u.email, '') ILIKE '%' || p_search || '%'
  ORDER BY p.created_at DESC LIMIT 100;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_search_users(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_search_users(text) TO authenticated;

-- Only an administrator can grant/revoke Premium. Free cancels current active/pending rows.
CREATE OR REPLACE FUNCTION public.admin_set_membership(
  p_user_id uuid, p_tier text, p_status text,
  p_starts_at timestamptz DEFAULT now(), p_ends_at timestamptz DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_effective_tier text;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Acesso reservado a administradores.'; END IF;
  IF p_tier NOT IN ('free','premium') THEN RAISE EXCEPTION 'Nível inválido.'; END IF;
  IF p_tier = 'premium' AND p_status NOT IN ('active','expired','cancelled') THEN
    RAISE EXCEPTION 'Estado inválido.';
  END IF;
  IF p_tier = 'premium' AND p_status = 'active' AND
     (p_starts_at IS NULL OR p_ends_at IS NULL OR p_ends_at <= p_starts_at) THEN
    RAISE EXCEPTION 'Define datas de início e expiração válidas.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = p_user_id) THEN
    RAISE EXCEPTION 'Utilizador não encontrado.';
  END IF;

  IF p_tier = 'free' THEN
    v_effective_tier := 'free';
    UPDATE public.subscriptions SET status = 'cancelled', updated_at = now()
      WHERE user_id = p_user_id AND status IN ('pending','active');
    UPDATE public.profiles SET membership_tier = 'free', updated_at = now() WHERE id = p_user_id;
  ELSE
    v_effective_tier := CASE WHEN p_status = 'active' AND p_starts_at <= now() AND p_ends_at > now()
                             THEN 'premium' ELSE 'free' END;
    INSERT INTO public.subscriptions(user_id,plan_code,status,starts_at,ends_at,amount_kz,provider)
      VALUES(p_user_id,'premium-monthly',p_status,p_starts_at,p_ends_at,1000,'manual-admin');
    UPDATE public.profiles SET membership_tier = v_effective_tier, updated_at = now() WHERE id = p_user_id;
  END IF;

  INSERT INTO public.audit_logs(actor_user_id,action,target_type,target_id,metadata)
  VALUES((SELECT auth.uid()),'membership.updated','profile',p_user_id::text,
    jsonb_build_object('tier',p_tier,'effective_tier',v_effective_tier,'status',p_status,
                       'starts_at',p_starts_at,'ends_at',p_ends_at,'amount_kz',1000));
END;
$$;
REVOKE ALL ON FUNCTION public.admin_set_membership(uuid,text,text,timestamptz,timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_membership(uuid,text,text,timestamptz,timestamptz) TO authenticated;

-- Expiry worker: marks elapsed active subscriptions as expired. Effective access
-- already resolves to FREE via get_my_membership() even before this job executes.
CREATE OR REPLACE FUNCTION public.expire_memberships()
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_count integer;
BEGIN
  UPDATE public.subscriptions
    SET status = 'expired', updated_at = now()
    WHERE status = 'active' AND ends_at IS NOT NULL AND ends_at <= now();
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count > 0 THEN
    INSERT INTO public.audit_logs(actor_user_id,action,target_type,target_id,metadata)
    VALUES(NULL,'membership.auto_expired','subscription','batch',jsonb_build_object('count',v_count));
  END IF;
  RETURN v_count;
END;
$$;
REVOKE ALL ON FUNCTION public.expire_memberships() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.expire_memberships() TO service_role;

-- Schedule expiry every 15 minutes when Supabase pg_cron is available.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron')
     AND EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                 WHERE n.nspname = 'cron' AND p.proname = 'schedule' AND p.pronargs = 3) THEN
    BEGIN
      EXECUTE 'SELECT cron.schedule($1,$2,$3)'
        USING 'jdb-expire-memberships','*/15 * * * *','SELECT public.expire_memberships();';
    EXCEPTION WHEN OTHERS THEN
      -- Existing job or unavailable scheduler must not roll back the migration.
      NULL;
    END;
  END IF;
END;
$$;

-- Read-only scheduler diagnostic used by the bundled verification query.
CREATE OR REPLACE FUNCTION public.membership_expiry_schedule_status()
RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE v_scheduled boolean;
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RETURN 'NOT INSTALLED — effective expiry is still enforced by get_my_membership()';
  END IF;
  EXECUTE 'SELECT EXISTS (SELECT 1 FROM cron.job WHERE jobname = $1 AND active = true)'
    INTO v_scheduled USING 'jdb-expire-memberships';
  IF v_scheduled THEN RETURN 'SCHEDULED — every 15 minutes'; END IF;
  RETURN 'AVAILABLE BUT NOT SCHEDULED — enable pg_cron or schedule the expiry job';
END;
$$;
REVOKE ALL ON FUNCTION public.membership_expiry_schedule_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.membership_expiry_schedule_status() TO authenticated;

COMMENT ON TABLE public.subscriptions IS 'Membership lifecycle and future payment-provider reference; no payment processing is enabled.';
COMMENT ON TABLE public.audit_logs IS 'Administrative audit trail for membership and account operations.';
COMMENT ON TABLE public.game_activity IS 'Game launch activity for account dashboard; no score or match result is implied.';

COMMIT;
