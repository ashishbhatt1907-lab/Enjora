create or replace function public.get_activity_meeting_details(
  p_activity_id uuid
)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  activity_host_id uuid;
  activity_status text;
  activity_starts_at timestamptz;
  host_is_visible boolean;
  can_view boolean := false;
  private_details text;
begin
  if current_user_id is null then
    raise exception 'Authentication is required';
  end if;

  select activity.host_id, activity.status, activity.starts_at,
         host_profile.profile_visibility
  into activity_host_id, activity_status, activity_starts_at, host_is_visible
  from public.activities as activity
  join public.profiles as host_profile
    on host_profile.id = activity.host_id
  where activity.id = p_activity_id;

  if not found then
    raise exception 'Activity not found';
  end if;

  if activity_host_id = current_user_id then
    can_view := true;
  else
    select exists (
      select 1
      from public.activity_members as member
      where member.activity_id = p_activity_id
        and member.user_id = current_user_id
        and member.status = 'accepted'
        and activity_status = 'published'
        and activity_starts_at > now()
        and host_is_visible = true
    )
    into can_view;
  end if;

  if not can_view then
    raise exception 'Private meeting details are only available to the host and current accepted participants';
  end if;

  select activity.meeting_details
  into private_details
  from public.activities as activity
  where activity.id = p_activity_id;

  return private_details;
end;
$$;

revoke all on function public.get_activity_meeting_details(uuid)
  from public, anon;
grant execute on function public.get_activity_meeting_details(uuid)
  to authenticated;

create or replace function public.list_activity_members(p_activity_id uuid)
returns table (
  user_id uuid,
  full_name text,
  username text,
  avatar_path text,
  status text,
  requested_at timestamptz,
  responded_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  activity_host_id uuid;
  activity_status text;
  activity_starts_at timestamptz;
  host_is_visible boolean;
  can_view boolean := false;
begin
  if current_user_id is null then
    raise exception 'Authentication is required';
  end if;

  select activity.host_id, activity.status, activity.starts_at,
         host_profile.profile_visibility
  into activity_host_id, activity_status, activity_starts_at, host_is_visible
  from public.activities as activity
  join public.profiles as host_profile
    on host_profile.id = activity.host_id
  where activity.id = p_activity_id;

  if not found then
    raise exception 'Activity not found';
  end if;

  if activity_host_id = current_user_id then
    can_view := true;
  else
    select exists (
      select 1
      from public.activity_members as member
      where member.activity_id = p_activity_id
        and member.user_id = current_user_id
        and member.status = 'accepted'
        and activity_status = 'published'
        and activity_starts_at > now()
        and host_is_visible = true
    )
    into can_view;
  end if;

  if not can_view then
    raise exception 'Only the host and current accepted participants can view members';
  end if;

  return query
  select
    member.user_id,
    profile.full_name,
    profile.username,
    profile.avatar_path,
    member.status,
    member.created_at,
    member.responded_at
  from public.activity_members as member
  join public.profiles as profile
    on profile.id = member.user_id
  where member.activity_id = p_activity_id
    and member.status in ('pending', 'accepted')
    and (
      current_user_id = activity_host_id
      or (
        member.status = 'accepted'
        and activity_status = 'published'
        and activity_starts_at > now()
        and host_is_visible = true
      )
    )
  order by case when member.status = 'pending' then 0 else 1 end,
           member.created_at;
end;
$$;

revoke all on function public.list_activity_members(uuid)
  from public, anon;
grant execute on function public.list_activity_members(uuid)
  to authenticated;

notify pgrst, 'reload schema';
