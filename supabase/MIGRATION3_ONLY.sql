-- =============================================================
-- Migration 3: Fix grants, add public feed RPC, diagnostics
-- Safe to re-run (uses CREATE OR REPLACE)
-- Apply this in: Supabase Dashboard > SQL Editor > New query
-- Project: https://supabase.com/dashboard/project/aljysnqxkmqvdsfgrnbu/sql
-- =============================================================

-- 1. Re-apply profiles table grants (idempotent)
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (
  full_name, username, avatar_path, bio, city, approximate_area,
  profile_visibility
) ON public.profiles TO authenticated;

-- 2. Re-apply profile_preferences grants (idempotent)
GRANT SELECT ON public.profile_preferences TO authenticated;
GRANT UPDATE (
  interests, preferred_activities, availability,
  discovery_radius_miles, group_size_preference
) ON public.profile_preferences TO authenticated;

-- 3. Re-apply activities grants including meeting_details (idempotent)
GRANT SELECT ON public.activities TO authenticated;
GRANT INSERT (
  host_id, title, description, category, starts_at, duration_minutes,
  meeting_details,
  city, approximate_area, max_participants, activity_format, join_policy,
  skill_level, status
) ON public.activities TO authenticated;
GRANT UPDATE (
  title, description, category, starts_at, duration_minutes,
  meeting_details,
  city, approximate_area, max_participants, activity_format, join_policy,
  skill_level, status
) ON public.activities TO authenticated;

-- 4. Re-apply activity_members grants (idempotent)
GRANT SELECT ON public.activity_members TO authenticated;

-- 5. Public activity feed function (anon-accessible via security definer)
CREATE OR REPLACE FUNCTION public.list_public_activities(
  p_limit integer DEFAULT 6
)
RETURNS TABLE (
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
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    a.id,
    a.title,
    a.description,
    a.category,
    a.starts_at,
    a.city,
    a.approximate_area,
    a.max_participants,
    a.status
  FROM public.activities a
  JOIN public.profiles p ON p.id = a.host_id
  WHERE a.status = 'published'
    AND a.starts_at > now()
    AND p.profile_visibility = true
  ORDER BY a.starts_at ASC
  LIMIT COALESCE(p_limit, 6);
$$;

REVOKE ALL ON FUNCTION public.list_public_activities(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_public_activities(integer) TO anon, authenticated;

-- 6. Preflight check: can current user create activities?
CREATE OR REPLACE FUNCTION public.can_create_activity()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profile_preferences AS pp
    WHERE pp.user_id = auth.uid()
      AND pp.adult_confirmed_at IS NOT NULL
      AND pp.onboarding_completed_at IS NOT NULL
  );
$$;

REVOKE ALL ON FUNCTION public.can_create_activity() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_create_activity() TO authenticated;

-- 7. Diagnostic: full account state for current user
CREATE OR REPLACE FUNCTION public.get_my_account_state()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  uid uuid := auth.uid();
  has_profile boolean;
  has_prefs boolean;
  adult_ok boolean;
  onboard_ok boolean;
BEGIN
  IF uid IS NULL THEN
    RETURN jsonb_build_object('error', 'not_authenticated');
  END IF;

  SELECT EXISTS(SELECT 1 FROM public.profiles WHERE id = uid) INTO has_profile;
  SELECT EXISTS(SELECT 1 FROM public.profile_preferences WHERE user_id = uid) INTO has_prefs;

  IF has_prefs THEN
    SELECT
      adult_confirmed_at IS NOT NULL,
      onboarding_completed_at IS NOT NULL
    INTO adult_ok, onboard_ok
    FROM public.profile_preferences
    WHERE user_id = uid;
  ELSE
    adult_ok := false;
    onboard_ok := false;
  END IF;

  RETURN jsonb_build_object(
    'user_id', uid,
    'has_profile', has_profile,
    'has_prefs', has_prefs,
    'adult_confirmed', adult_ok,
    'onboarding_complete', onboard_ok,
    'can_create_activity', (has_profile AND adult_ok AND onboard_ok)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_account_state() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_account_state() TO authenticated;

-- 8. Re-apply function grants from migration 2 (idempotent)
GRANT EXECUTE ON FUNCTION public.request_activity_join(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.leave_activity(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.respond_to_activity_request(uuid, uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_activity_summary(uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_activity_members(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_activity_meeting_details(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_my_profile(text, text, text, text, text, boolean, text[], text[], text[], smallint, text, boolean, boolean) TO authenticated;

-- 9. Verify (run this after the above to confirm everything worked)
-- SELECT routine_name FROM information_schema.routines
-- WHERE routine_schema = 'public' ORDER BY routine_name;
