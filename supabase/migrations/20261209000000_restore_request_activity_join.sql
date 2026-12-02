begin;

do $$
begin
  if to_regclass('public.activities') is null
      or to_regclass('public.activity_members') is null
      or to_regclass('public.profile_preferences') is null
      or to_regclass('public.profiles') is null then
    raise exception
      'Activity join RPC prerequisites are missing; apply the activity schema migrations first';
  end if;
end;
$$;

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
  where public.activity_members.status in ('rejected', 'left')
  returning status into next_status;

  if not found then
    raise exception 'This activity request could not be updated';
  end if;

  return next_status;
end;
$$;

revoke all on function public.request_activity_join(uuid) from public, anon;
grant execute on function public.request_activity_join(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
