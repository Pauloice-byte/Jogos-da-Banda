-- Jogos da Banda v2.24.1
-- Compatibility and lifecycle fix for the current profile.js admin interface.
-- Run in Supabase SQL Editor. This does not process payments.

BEGIN;

ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS amount_kz integer NOT NULL DEFAULT 1000;

CREATE OR REPLACE FUNCTION public.admin_search_users(p_search text DEFAULT '')
RETURNS TABLE (
  id uuid,
  display_name text,
  username text,
  email text,
  membership_tier text,
  membership_status text,
  ends_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Acesso reservado a administradores.';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.display_name,
    p.username,
    u.email::text,
    CASE
      WHEN p.membership_tier = 'premium'
       AND s.status = 'active'
       AND s.ends_at > now()
       AND s.starts_at <= now() THEN 'premium'
      ELSE 'free'
    END,
    COALESCE(s.status, CASE WHEN p.membership_tier = 'premium' THEN 'active' ELSE 'free' END),
    s.ends_at
  FROM public.profiles AS p
  JOIN auth.users AS u ON u.id = p.id
  LEFT JOIN LATERAL (
    SELECT sub.status, sub.starts_at, sub.ends_at
    FROM public.subscriptions AS sub
    WHERE sub.user_id = p.id
    ORDER BY sub.created_at DESC, sub.id DESC
    LIMIT 1
  ) AS s ON true
  WHERE COALESCE(p_search, '') = ''
     OR p.display_name ILIKE '%' || p_search || '%'
     OR COALESCE(p.username, '') ILIKE '%' || p_search || '%'
     OR COALESCE(u.email, '') ILIKE '%' || p_search || '%'
  ORDER BY p.created_at DESC
  LIMIT 100;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_search_users(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_search_users(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_membership(
  p_user_id uuid,
  p_tier text,
  p_status text,
  p_starts_at timestamptz DEFAULT now(),
  p_ends_at timestamptz DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_effective_tier text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Acesso reservado a administradores.';
  END IF;

  IF p_tier NOT IN ('free', 'premium') THEN
    RAISE EXCEPTION 'Nível de membership inválido.';
  END IF;

  IF p_status NOT IN ('active', 'expired', 'cancelled') THEN
    RAISE EXCEPTION 'Estado de membership inválido.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'Utilizador não encontrado.';
  END IF;

  IF p_tier = 'premium' AND p_status = 'active' AND (
    p_starts_at IS NULL OR p_ends_at IS NULL OR p_ends_at <= p_starts_at
  ) THEN
    RAISE EXCEPTION 'Define datas válidas de início e expiração.';
  END IF;

  IF p_tier = 'free' THEN
    v_effective_tier := 'free';
    UPDATE public.subscriptions
       SET status = 'cancelled', updated_at = now()
     WHERE user_id = p_user_id AND status IN ('pending', 'active');
  ELSE
    v_effective_tier := CASE
      WHEN p_status = 'active'
       AND p_starts_at <= now()
       AND p_ends_at > now() THEN 'premium'
      ELSE 'free'
    END;

    INSERT INTO public.subscriptions (
      user_id, plan_code, status, starts_at, ends_at, amount_kz, provider
    ) VALUES (
      p_user_id, 'premium-monthly', p_status, p_starts_at, p_ends_at, 1000, 'manual-admin'
    );
  END IF;

  UPDATE public.profiles
     SET membership_tier = v_effective_tier,
         updated_at = now()
   WHERE id = p_user_id;

  INSERT INTO public.audit_logs (
    actor_user_id, action, target_type, target_id, metadata
  ) VALUES (
    (SELECT auth.uid()),
    'membership.updated',
    'profile',
    p_user_id::text,
    jsonb_build_object(
      'requested_tier', p_tier,
      'effective_tier', v_effective_tier,
      'status', p_status,
      'amount_kz', 1000,
      'starts_at', p_starts_at,
      'ends_at', p_ends_at
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_membership(
  uuid, text, text, timestamptz, timestamptz
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_membership(
  uuid, text, text, timestamptz, timestamptz
) TO authenticated;

COMMIT;
