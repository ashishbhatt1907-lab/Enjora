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
            from public.profiles as host_profile
            where host_profile.id = activity.host_id
              and host_profile.profile_visibility = true
          )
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
               from public.profiles as host_profile
               where host_profile.id = activity.host_id
                 and host_profile.profile_visibility = true
             )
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

create or replace function public.request_activity_join(p_activity_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  target_activity public.activities%rowtype;
  existing_status text;
  next_status text;
  accepted_count integer;
begin
  if current_user_id is null then
    raise exception 'Authentication is required';
  end if;

  select *
  into target_activity
  from public.activities
  where id = p_activity_id
  for update;

  if not found or target_activity.status <> 'published'
      or target_activity.starts_at <= now() then
    raise exception 'This activity is not available to join';
  end if;

  if not exists (
    select 1
    from public.profiles as host_profile
    where host_profile.id = target_activity.host_id
      and host_profile.profile_visibility = true
  ) then
    raise exception 'This activity is not available to join';
  end if;

  if target_activity.host_id = current_user_id then
    raise exception 'You cannot join your own activity';
  end if;

  if not exists (
    select 1
    from public.profile_preferences as preferences
    where preferences.user_id = current_user_id
      and preferences.adult_confirmed_at is not null
      and preferences.onboarding_completed_at is not null
  ) then
    raise exception 'Complete adult confirmation and onboarding before joining';
  end if;

  select member.status
  into existing_status
  from public.activity_members as member
  where member.activity_id = p_activity_id
    and member.user_id = current_user_id;

  if existing_status in ('pending', 'accepted') then
    return existing_status;
  end if;

  if target_activity.join_policy = 'open' then
    select count(*)
    into accepted_count
    from public.activity_members as member
    where member.activity_id = p_activity_id
      and member.status = 'accepted';

    if accepted_count + 1 >= target_activity.max_participants then
      raise exception 'This activity is full';
    end if;

    next_status := 'accepted';
  else
    next_status := 'pending';
  end if;

  insert into public.activity_members (
    activity_id, user_id, status, responded_at
  )
  values (
    p_activity_id,
    current_user_id,
    next_status,
    case when next_status = 'accepted' then now() else null end
  )
  on conflict (activity_id, user_id) do update
  set status = excluded.status,
      updated_at = now(),
      responded_at = excluded.responded_at
  where public.activity_members.status in ('rejected', 'left');

  return next_status;
end;
$$;

revoke all on function public.request_activity_join(uuid) from public, anon;
grant execute on function public.request_activity_join(uuid) to authenticated;

create or replace function public.respond_to_activity_request(
  p_activity_id uuid,
  p_user_id uuid,
  p_approve boolean
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  target_activity public.activities%rowtype;
  request_status text;
  accepted_count integer;
  next_status text;
begin
  if current_user_id is null then
    raise exception 'Authentication is required';
  end if;

  select *
  into target_activity
  from public.activities
  where id = p_activity_id
  for update;

  if not found or target_activity.host_id <> current_user_id then
    raise exception 'Only the activity host can respond to requests';
  end if;

  if p_approve and (
    target_activity.status <> 'published'
    or target_activity.starts_at <= now()
    or not exists (
      select 1
      from public.profiles as host_profile
      where host_profile.id = target_activity.host_id
        and host_profile.profile_visibility = true
    )
  ) then
    raise exception 'This activity is not available for approval';
  end if;

  select member.status
  into request_status
  from public.activity_members as member
  where member.activity_id = p_activity_id
    and member.user_id = p_user_id
  for update;

  if request_status is distinct from 'pending' then
    raise exception 'This join request is no longer pending';
  end if;

  if p_approve then
    select count(*)
    into accepted_count
    from public.activity_members as member
    where member.activity_id = p_activity_id
      and member.status = 'accepted';

    if accepted_count + 1 >= target_activity.max_participants then
      raise exception 'This activity is full';
    end if;

    next_status := 'accepted';
  else
    next_status := 'rejected';
  end if;

  update public.activity_members
  set status = next_status,
      updated_at = now(),
      responded_at = now()
  where activity_id = p_activity_id
    and user_id = p_user_id;

  return next_status;
end;
$$;

revoke all on function public.respond_to_activity_request(uuid, uuid, boolean)
  from public, anon;
grant execute on function public.respond_to_activity_request(uuid, uuid, boolean)
  to authenticated;

notify pgrst, 'reload schema';
