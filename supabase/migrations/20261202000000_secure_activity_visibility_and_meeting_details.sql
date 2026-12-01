alter table public.activities
  add column if not exists meeting_details text;

do $$
declare
  constraint_record record;
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.activities'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%meeting_details%'
      and pg_get_constraintdef(oid) ilike '%1000%'
  ) then
    alter table public.activities
      add constraint activities_meeting_details_length_check
      check (
        meeting_details is null
        or char_length(btrim(meeting_details)) <= 1000
      ) not valid;
  end if;

  for constraint_record in
    select conname
    from pg_constraint
    where conrelid = 'public.activities'::regclass
      and contype = 'c'
      and not convalidated
      and pg_get_constraintdef(oid) ilike '%meeting_details%'
      and pg_get_constraintdef(oid) ilike '%1000%'
  loop
    execute format(
      'alter table public.activities validate constraint %I',
      constraint_record.conname
    );
  end loop;
end;
$$;

revoke all on table public.activities from anon, authenticated;

grant select (
  id, host_id, title, description, category, starts_at, duration_minutes,
  city, approximate_area, max_participants, activity_format, join_policy,
  skill_level, status, created_at, updated_at
) on public.activities to authenticated;

grant insert (
  host_id, title, description, category, starts_at, duration_minutes,
  meeting_details, city, approximate_area, max_participants, activity_format,
  join_policy, skill_level, status
) on public.activities to authenticated;

grant update (
  title, description, category, starts_at, duration_minutes, meeting_details,
  city, approximate_area, max_participants, activity_format, join_policy,
  skill_level, status
) on public.activities to authenticated;

alter policy "Users can discover published future activities"
  on public.activities
  using (
    (
      status = 'published'
      and starts_at > now()
      and exists (
        select 1
        from public.profile_preferences as preferences
        where preferences.user_id = (select auth.uid())
          and preferences.adult_confirmed_at is not null
          and preferences.onboarding_completed_at is not null
      )
      and exists (
        select 1
        from public.profiles as host_profile
        where host_profile.id = host_id
          and host_profile.profile_visibility = true
      )
    )
    or host_id = (select auth.uid())
  );

notify pgrst, 'reload schema';
