-- Jogos da Banda v2.25.0 — post-migration verification
WITH required_tables(table_name) AS (
  VALUES ('profiles'),('admin_roles'),('subscriptions'),('audit_logs'),('game_activity')
), table_checks AS (
  SELECT 'TABLE ' || r.table_name AS component,
         CASE WHEN c.oid IS NULL THEN 'MISSING'
              WHEN c.relrowsecurity THEN 'OK — EXISTS, RLS ENABLED'
              ELSE 'WARNING — EXISTS, RLS DISABLED' END AS status
  FROM required_tables r
  LEFT JOIN pg_namespace n ON n.nspname = 'public'
  LEFT JOIN pg_class c ON c.relnamespace = n.oid AND c.relname = r.table_name
), function_checks AS (
  SELECT 'FUNCTION public.is_admin()' AS component,
         CASE WHEN to_regprocedure('public.is_admin()') IS NOT NULL THEN 'OK' ELSE 'MISSING' END AS status
  UNION ALL SELECT 'FUNCTION public.admin_search_users(text)',
         CASE WHEN to_regprocedure('public.admin_search_users(text)') IS NOT NULL THEN 'OK' ELSE 'MISSING' END
  UNION ALL SELECT 'FUNCTION public.admin_set_membership(uuid,text,text,timestamptz,timestamptz)',
         CASE WHEN to_regprocedure('public.admin_set_membership(uuid,text,text,timestamptz,timestamptz)') IS NOT NULL THEN 'OK' ELSE 'MISSING' END
  UNION ALL SELECT 'FUNCTION public.get_my_membership()',
         CASE WHEN to_regprocedure('public.get_my_membership()') IS NOT NULL THEN 'OK' ELSE 'MISSING' END
  UNION ALL SELECT 'FUNCTION public.expire_memberships()',
         CASE WHEN to_regprocedure('public.expire_memberships()') IS NOT NULL THEN 'OK' ELSE 'MISSING' END
  UNION ALL SELECT 'FUNCTION public.membership_expiry_schedule_status()',
         CASE WHEN to_regprocedure('public.membership_expiry_schedule_status()') IS NOT NULL THEN 'OK' ELSE 'MISSING' END
), other_checks AS (
  SELECT 'TRIGGER protect_membership_tier_trigger' AS component,
         CASE WHEN EXISTS (
           SELECT 1 FROM information_schema.triggers
           WHERE trigger_schema='public' AND event_object_table='profiles'
             AND trigger_name='protect_membership_tier_trigger'
         ) THEN 'OK' ELSE 'MISSING' END AS status
  UNION ALL SELECT 'OWNER ROLE RECORD',
         CASE WHEN EXISTS (SELECT 1 FROM public.admin_roles WHERE role='owner')
              THEN 'OK — OWNER RECORD EXISTS' ELSE 'MISSING — NO OWNER RECORD' END
  UNION ALL SELECT 'pg_cron expiry job',
         COALESCE((SELECT public.membership_expiry_schedule_status()), 'STATUS FUNCTION MISSING')
  UNION ALL SELECT 'anon cannot execute admin_set_membership',
         CASE WHEN to_regprocedure('public.admin_set_membership(uuid,text,text,timestamptz,timestamptz)') IS NULL THEN 'CANNOT CHECK'
              WHEN has_function_privilege('anon','public.admin_set_membership(uuid,text,text,timestamptz,timestamptz)','EXECUTE') THEN 'WARNING — PERMISSION GRANTED'
              ELSE 'OK — DENIED' END
)
SELECT component, status FROM table_checks
UNION ALL SELECT component, status FROM function_checks
UNION ALL SELECT component, status FROM other_checks
ORDER BY component;
