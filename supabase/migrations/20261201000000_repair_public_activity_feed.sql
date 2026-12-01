alter table public.activities
  add column if not exists meeting_details text;

do $$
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
end;
$$;

grant insert (meeting_details) on public.activities to authenticated;
grant update (meeting_details) on public.activities to authenticated;

create or replace function public.get_activity_summary(p_activity_ids uuid[])
returns table (
  activity_id uuid,
  participant_count integer,
  my_status text,
  is_full boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Authentication is required';
  end if;

  if to_regclass('public.activity_members') is null then
    return query
    select
      activity.id,
      1::integer,
      null::text,
      1 >= activity.max_participants
    from public.activities as activity
    where activity.id = any(coalesce(p_activity_ids, '{}'::uuid[]))
      and (
        activity.host_id = current_user_id
        or (
          activity.status = 'published'
          and activity.starts_at > now()
          and exists (
            select 1
            from public.profile_preferences as preferences
            where preferences.user_id = current_user_id
              and preferences.adult_confirmed_at is not null
              and preferences.onboarding_completed_at is not null
          )
        )
      );
  else
    return query execute
      'select
         activity.id,
         (1 + count(member.id) filter (where member.status = ''accepted''))::integer,
         (
           select own_member.status
           from public.activity_members as own_member
           where own_member.activity_id = activity.id
             and own_member.user_id = $2
         ),
         (1 + count(member.id) filter (where member.status = ''accepted''))
           >= activity.max_participants
       from public.activities as activity
       left join public.activity_members as member
         on member.activity_id = activity.id
       where activity.id = any($1)
         and (
           activity.host_id = $2
           or (
             activity.status = ''published''
             and activity.starts_at > now()
             and exists (
               select 1
               from public.profile_preferences as preferences
               where preferences.user_id = $2
                 and preferences.adult_confirmed_at is not null
                 and preferences.onboarding_completed_at is not null
             )
           )
         )
       group by activity.id'
      using coalesce(p_activity_ids, '{}'::uuid[]), current_user_id;
  end if;
end;
$$;

revoke all on function public.get_activity_summary(uuid[]) from public, anon;
grant execute on function public.get_activity_summary(uuid[]) to authenticated;

create or replace function public.get_activity_meeting_details(p_activity_id uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  private_details text;
  can_view boolean;
begin
  if current_user_id is null then
    raise exception 'Authentication is required';
  end if;

  if to_regclass('public.activity_members') is null then
    select exists (
      select 1
      from public.activities as activity
      where activity.id = p_activity_id
        and activity.host_id = current_user_id
    )
    into can_view;
  else
    execute
      'select exists (
         select 1
         from public.activities as activity
         where activity.id = $1
           and (
             activity.host_id = $2
             or exists (
               select 1
               from public.activity_members as member
               where member.activity_id = activity.id
                 and member.user_id = $2
                 and member.status = ''accepted''
             )
           )
       )'
      into can_view
      using p_activity_id, current_user_id;
  end if;

  if not can_view then
    raise exception 'Private meeting details are only available to the host and accepted participants';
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
  can_view boolean;
begin
  if current_user_id is null then
    raise exception 'Authentication is required';
  end if;

  select activity.host_id
  into activity_host_id
  from public.activities as activity
  where activity.id = p_activity_id;

  if not found then
    raise exception 'Activity not found';
  end if;

  if activity_host_id <> current_user_id then
    if to_regclass('public.activity_members') is null then
      raise exception 'Only the host and accepted participants can view members';
    end if;

    execute
      'select exists (
         select 1
         from public.activity_members as member
         where member.activity_id = $1
           and member.user_id = $2
           and member.status = ''accepted''
       )'
      into can_view
      using p_activity_id, current_user_id;

    if not can_view then
      raise exception 'Only the host and accepted participants can view members';
    end if;
  end if;

  if to_regclass('public.activity_members') is null then
    return;
  end if;

  return query execute
    'select
       member.user_id,
       profile.full_name,
       profile.username,
       profile.avatar_path,
       member.status,
       member.created_at,
       member.responded_at
     from public.activity_members as member
     join public.profiles as profile on profile.id = member.user_id
     where member.activity_id = $1
       and member.status in (''pending'', ''accepted'')
       and ($2 = $3 or member.status = ''accepted'')
     order by case when member.status = ''pending'' then 0 else 1 end,
              member.created_at'
    using p_activity_id, activity_host_id, current_user_id;
end;
$$;

revoke all on function public.list_activity_members(uuid) from public, anon;
grant execute on function public.list_activity_members(uuid) to authenticated;

drop function if exists public.list_public_activities(integer, integer, uuid);
drop function if exists public.list_public_activities(integer);

create function public.list_public_activities(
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
  participant_count integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  safe_limit integer := greatest(1, least(coalesce(p_limit, 24), 100));
  safe_offset integer := greatest(coalesce(p_offset, 0), 0);
begin
  if to_regclass('public.activity_members') is null then
    return query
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
      1::integer
    from public.activities as activity
    join public.profiles as profile on profile.id = activity.host_id
    where activity.status = 'published'
      and activity.starts_at > now()
      and profile.profile_visibility = true
      and (p_activity_id is null or activity.id = p_activity_id)
    order by activity.starts_at asc, activity.id
    limit safe_limit
    offset safe_offset;
  else
    return query execute
      'select
         activity.id,
         activity.title,
         activity.description,
         activity.category,
         activity.starts_at,
         activity.duration_minutes,
         activity.city,
         activity.approximate_area,
         activity.max_participants,
         (1 + count(member.id) filter (where member.status = ''accepted''))::integer
       from public.activities as activity
       join public.profiles as profile on profile.id = activity.host_id
       left join public.activity_members as member
         on member.activity_id = activity.id
       where activity.status = ''published''
         and activity.starts_at > now()
         and profile.profile_visibility = true
         and ($1::uuid is null or activity.id = $1)
       group by activity.id
       order by activity.starts_at asc, activity.id
       limit $2
       offset $3'
      using p_activity_id, safe_limit, safe_offset;
  end if;
end;
$$;

revoke all on function public.list_public_activities(integer, integer, uuid)
  from public;
grant execute on function public.list_public_activities(integer, integer, uuid)
  to anon, authenticated;

create or replace function public.get_my_account_state()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  has_profile boolean;
  has_preferences boolean;
  adult_confirmed boolean := false;
  onboarding_complete boolean := false;
begin
  if current_user_id is null then
    raise exception 'Authentication is required';
  end if;

  select exists (
    select 1
    from public.profiles as profile
    where profile.id = current_user_id
  )
  into has_profile;

  select exists (
    select 1
    from public.profile_preferences as preferences
    where preferences.user_id = current_user_id
  )
  into has_preferences;

  if has_preferences then
    select
      preferences.adult_confirmed_at is not null,
      preferences.onboarding_completed_at is not null
    into adult_confirmed, onboarding_complete
    from public.profile_preferences as preferences
    where preferences.user_id = current_user_id;
  end if;

  return jsonb_build_object(
    'user_id', current_user_id,
    'has_profile', has_profile,
    'has_prefs', has_preferences,
    'adult_confirmed', adult_confirmed,
    'onboarding_complete', onboarding_complete,
    'can_create_activity',
      has_profile and adult_confirmed and onboarding_complete
  );
end;
$$;

revoke all on function public.get_my_account_state() from public, anon;
grant execute on function public.get_my_account_state() to authenticated;

notify pgrst, 'reload schema';
