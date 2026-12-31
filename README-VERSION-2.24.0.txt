JOGOS DA BANDA — VERSION 2.24.0
User Profiles and Membership Management

Included in this change set:
- Editable display name, unique username and avatar URL.
- Account creation date, email and membership overview.
- FREE/PREMIUM membership presentation, lifecycle status and expiry dates.
- Game-start activity tracking for the account dashboard.
- Administrator-only user search and manual membership management.
- Incremental Supabase migration with RLS, admin-only RPCs and audit logging.
- No payment processing; Premium price is 1,000 Kz/month for future integration.

Deployment notes:
1. Apply supabase/migrations/20261231_v2_24_0_user_profiles_membership.sql in Supabase SQL Editor.
2. Ensure the first trusted administrator has an entry in public.admin_roles, created by the project owner.
3. Deploy the changed frontend files and clear/reload the PWA cache if needed.
4. Test with a normal account and an administrator account.

This delivery was validated locally for JavaScript syntax, HTML parsing and ZIP integrity.
It was not tested against the live Supabase project.
