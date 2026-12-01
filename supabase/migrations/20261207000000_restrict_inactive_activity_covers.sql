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
    join public.profiles as host_profile
      on host_profile.id = activity.host_id
    where activity.cover_image_path = p_object_path
      and activity.id::text = (storage.foldername(p_object_path))[1]
      and (
        (
          activity.status = 'published'
          and activity.starts_at > now()
          and host_profile.profile_visibility = true
        )
        or activity.host_id = (select auth.uid())
        or (
          activity.status = 'published'
          and activity.starts_at > now()
          and host_profile.profile_visibility = true
          and exists (
            select 1
            from public.activity_members as member
            where member.activity_id = activity.id
              and member.user_id = (select auth.uid())
              and member.status = 'accepted'
          )
        )
      )
  );
$$;

revoke all on function public.can_read_activity_cover(text)
  from public, anon, authenticated;
grant execute on function public.can_read_activity_cover(text)
  to anon, authenticated;
