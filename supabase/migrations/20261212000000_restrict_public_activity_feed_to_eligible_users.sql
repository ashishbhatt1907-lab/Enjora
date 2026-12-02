create or replace function public.list_public_activities(
  p_limit integer default 24,
  p_offset integer default 0,
  p_activity_id uuid default null
)
returns table (
  id uuid,
  title text,
  description text,
  category text,
  starts_at timestamptz,
  duration_minutes smallint,
  city text,
  approximate_area text,
  max_participants smallint,
  participant_count integer,
  cover_image_path text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    activity.id,
    activity.title,
    activity.description,
    activity.category,
    activity.starts_at,
    activity.duration_minutes,
    activity.city,
    activity.approximate_area,
    activity.max_participants,
    (1 + count(member.id) filter (where member.status = 'accepted'))::integer,
    activity.cover_image_path
  from public.activities as activity
  left join public.activity_members as member
    on member.activity_id = activity.id
  where activity.status = 'published'
    and activity.starts_at > now()
    and exists (
      select 1
      from public.profile_preferences as preferences
      where preferences.user_id = (select auth.uid())
        and preferences.adult_confirmed_at is not null
        and preferences.onboarding_completed_at is not null
    )
    and (p_activity_id is null or activity.id = p_activity_id)
  group by activity.id
  order by activity.starts_at asc, activity.id
  limit greatest(1, least(coalesce(p_limit, 24), 100))
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke all on function public.list_public_activities(integer, integer, uuid)
  from public, anon, authenticated;
grant execute on function public.list_public_activities(integer, integer, uuid)
  to authenticated;

create or replace function public.can_read_activity_cover(p_object_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.activities as activity
    where activity.cover_image_path = p_object_path
      and activity.id::text = (storage.foldername(p_object_path))[1]
      and (
        activity.host_id = (select auth.uid())
        or (
          activity.status = 'published'
          and activity.starts_at > now()
          and exists (
            select 1
            from public.profile_preferences as preferences
            where preferences.user_id = (select auth.uid())
              and preferences.adult_confirmed_at is not null
              and preferences.onboarding_completed_at is not null
          )
        )
      )
  );
$$;

revoke all on function public.can_read_activity_cover(text)
  from public, anon, authenticated;
grant execute on function public.can_read_activity_cover(text)
  to authenticated;

drop policy if exists "Public and authorized members can read activity covers"
  on storage.objects;
drop policy if exists "Eligible users can read activity covers"
  on storage.objects;
create policy "Eligible users can read activity covers"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'enjora-activity-covers'
    and public.can_read_activity_cover(name)
  );

notify pgrst, 'reload schema';
