-- ================================================================
-- ENJORA DATABASE SETUP — Run this in Supabase SQL Editor
-- This is idempotent: safe to run even if some parts already exist.
-- ================================================================

-- If you've already run migrations 1 and 2, skip to MIGRATION 3 below.
-- If starting fresh, run everything.

-- ================================================================
-- CHECK: What already exists? Run this first to see current state.
-- ================================================================
/*
SELECT 
  schemaname, tablename 
FROM pg_tables 
WHERE schemaname = 'public' 
ORDER BY tablename;

SELECT routine_name 
FROM information_schema.routines 
WHERE routine_schema = 'public' 
ORDER BY routine_name;
*/

-- ================================================================
-- MIGRATION 3 ONLY (run this if migrations 1 & 2 are already done)
-- ================================================================
-- =============================================================
-- Migration 3: Fix grants, add public feed RPC, diagnostics
-- Safe to re-run (uses CREATE OR REPLACE / IF NOT EXISTS)
-- =============================================================

-- â”€â”€ 1. Ensure profiles table grants are correct â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- (idempotent â€” re-applying grants is safe)
grant select on public.profiles to authenticated;
grant update (
  full_name, username, avatar_path, bio, city, approximate_area,
  profile_visibility
) on public.profiles to authenticated;

-- â”€â”€ 2. Ensure profile_preferences grants are correct â”€â”€â”€â”€â”€â”€â”€â”€â”€
grant select on public.profile_preferences to authenticated;
grant update (
  interests, preferred_activities, availability,
  discovery_radius_miles, group_size_preference
) on public.profile_preferences to authenticated;

-- â”€â”€ 3. Re-apply full activities INSERT grant (idempotent) â”€â”€â”€â”€â”€
-- Migration 1 granted all core columns; migration 2 added meeting_details.
-- Re-stating both together ensures they are in place.
grant select on public.activities to authenticated;
grant insert (
  host_id, title, description, category, starts_at, duration_minutes,
  meeting_details,
  city, approximate_area, max_participants, activity_format, join_policy,
  skill_level, status
) on public.activities to authenticated;
grant update (
  title, description, category, starts_at, duration_minutes,
  meeting_details,
  city, approximate_area, max_participants, activity_format, join_policy,
  skill_level, status
) on public.activities to authenticated;

-- â”€â”€ 4. Ensure activity_members grants are correct â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
grant select on public.activity_members to authenticated;

-- â”€â”€ 5. Public activity feed via security-definer function â”€â”€â”€â”€
-- Allows the anon role to read published, public activities
-- without direct table access.
create or replace function public.list_public_activities(
  p_limit integer default 6
)
returns table (
  id uuid,
  title text,
  description text,
  category text,
  starts_at timestamptz,
  city text,
  approximate_area text,
  max_participants smallint,
  status text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    a.id,
    a.title,
    a.description,
    a.category,
    a.starts_at,
    a.city,
    a.approximate_area,
    a.max_participants,
    a.status
  from public.activities a
  join public.profiles p on p.id = a.host_id
  where a.status = 'published'
    and a.starts_at > now()
    and p.profile_visibility = true
  order by a.starts_at asc
  limit coalesce(p_limit, 6);
$$;

-- Grant anon AND authenticated to call this
revoke all on function public.list_public_activities(integer) from public;
grant execute on function public.list_public_activities(integer) to anon, authenticated;

-- â”€â”€ 6. Helper: check if current user can create activities â”€â”€â”€
create or replace function public.can_create_activity()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profile_preferences as pp
    where pp.user_id = auth.uid()
      and pp.adult_confirmed_at is not null
      and pp.onboarding_completed_at is not null
  );
$$;

revoke all on function public.can_create_activity() from public, anon;
grant execute on function public.can_create_activity() to authenticated;

-- â”€â”€ 7. Diagnostic: get current user's profile row â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
-- Returns whether profiles and profile_preferences rows exist
-- for the current user, and their onboarding state.
create or replace function public.get_my_account_state()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  has_profile boolean;
  has_prefs boolean;
  adult_ok boolean;
  onboard_ok boolean;
begin
  if uid is null then
    return jsonb_build_object('error', 'not_authenticated');
  end if;

  select exists(select 1 from public.profiles where id = uid) into has_profile;
  select exists(select 1 from public.profile_preferences where user_id = uid) into has_prefs;

  if has_prefs then
    select
      adult_confirmed_at is not null,
      onboarding_completed_at is not null
    into adult_ok, onboard_ok
    from public.profile_preferences
    where user_id = uid;
  else
    adult_ok := false;
    onboard_ok := false;
  end if;

  return jsonb_build_object(
    'user_id', uid,
    'has_profile', has_profile,
    'has_prefs', has_prefs,
    'adult_confirmed', adult_ok,
    'onboarding_complete', onboard_ok,
    'can_create_activity', (has_profile and adult_ok and onboard_ok)
  );
end;
$$;

revoke all on function public.get_my_account_state() from public, anon;
grant execute on function public.get_my_account_state() to authenticated;

-- â”€â”€ 8. Ensure function grants from migration 2 are intact â”€â”€â”€â”€
grant execute on function public.request_activity_join(uuid) to authenticated;
grant execute on function public.leave_activity(uuid) to authenticated;
grant execute on function public.respond_to_activity_request(uuid, uuid, boolean) to authenticated;
grant execute on function public.get_activity_summary(uuid[]) to authenticated;
grant execute on function public.list_activity_members(uuid) to authenticated;
grant execute on function public.get_activity_meeting_details(uuid) to authenticated;
grant execute on function public.save_my_profile(text, text, text, text, text, boolean, text[], text[], text[], smallint, text, boolean, boolean) to authenticated;
