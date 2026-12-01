alter table public.activities
  add column meeting_details text
    check (
      meeting_details is null
      or char_length(btrim(meeting_details)) <= 1000
    );

create table public.activity_members (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'rejected', 'left')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (activity_id, user_id)
);

create index activity_members_activity_status_idx
  on public.activity_members (activity_id, status, created_at);
create index activity_members_user_status_idx
  on public.activity_members (user_id, status);

create trigger activity_members_set_updated_at
before update on public.activity_members
for each row execute function public.set_updated_at();

alter table public.activity_members enable row level security;

create policy "Users can read their own activity membership"
  on public.activity_members for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1
      from public.activities as activity
      where activity.id = activity_id
        and activity.host_id = (select auth.uid())
    )
  );

revoke all on public.activity_members from anon, authenticated;
grant select on public.activity_members to authenticated;

revoke select on public.activities from authenticated;
grant select (
  id, host_id, title, description, category, starts_at, duration_minutes,
  city, approximate_area, max_participants, activity_format, join_policy,
  skill_level, status, created_at, updated_at
) on public.activities to authenticated;
grant insert (meeting_details) on public.activities to authenticated;
grant update (meeting_details) on public.activities to authenticated;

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

create or replace function public.leave_activity(p_activity_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Authentication is required';
  end if;

  perform 1
  from public.activities
  where id = p_activity_id
  for update;

  if not found then
    raise exception 'Activity not found';
  end if;

  update public.activity_members
  set status = 'left',
      updated_at = now(),
      responded_at = now()
  where activity_id = p_activity_id
    and user_id = current_user_id
    and status in ('pending', 'accepted');

  if not found then
    raise exception 'You do not have an active request or membership for this activity';
  end if;
end;
$$;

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

create or replace function public.get_activity_summary(p_activity_ids uuid[])
returns table (
  activity_id uuid,
  participant_count integer,
  my_status text,
  is_full boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    activity.id,
    (1 + count(member.id) filter (where member.status = 'accepted'))::integer,
    (
      select own_member.status
      from public.activity_members as own_member
      where own_member.activity_id = activity.id
        and own_member.user_id = auth.uid()
    ),
    (1 + count(member.id) filter (where member.status = 'accepted'))
      >= activity.max_participants
  from public.activities as activity
  left join public.activity_members as member
    on member.activity_id = activity.id
  where activity.id = any(coalesce(p_activity_ids, '{}'::uuid[]))
    and (
      activity.host_id = auth.uid()
      or (
        activity.status = 'published'
        and activity.starts_at > now()
        and exists (
          select 1
          from public.profile_preferences as preferences
          where preferences.user_id = auth.uid()
            and preferences.adult_confirmed_at is not null
            and preferences.onboarding_completed_at is not null
        )
      )
    )
  group by activity.id
$$;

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

  if activity_host_id <> current_user_id
      and not exists (
        select 1
        from public.activity_members as own_member
        where own_member.activity_id = p_activity_id
          and own_member.user_id = current_user_id
          and own_member.status = 'accepted'
      ) then
    raise exception 'Only the host and accepted participants can view members';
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
  join public.profiles as profile on profile.id = member.user_id
  where member.activity_id = p_activity_id
    and member.status in ('pending', 'accepted')
    and (activity_host_id = current_user_id or member.status = 'accepted')
  order by case when member.status = 'pending' then 0 else 1 end,
           member.created_at;
end;
$$;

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
begin
  if current_user_id is null then
    raise exception 'Authentication is required';
  end if;

  select activity.meeting_details
  into private_details
  from public.activities as activity
  where activity.id = p_activity_id
    and (
      activity.host_id = current_user_id
      or exists (
        select 1
        from public.activity_members as member
        where member.activity_id = activity.id
          and member.user_id = current_user_id
          and member.status = 'accepted'
      )
    );

  if not found then
    raise exception 'Private meeting details are only available to the host and accepted participants';
  end if;

  return private_details;
end;
$$;

revoke all on function public.request_activity_join(uuid) from public, anon;
revoke all on function public.leave_activity(uuid) from public, anon;
revoke all on function public.respond_to_activity_request(uuid, uuid, boolean)
  from public, anon;
revoke all on function public.get_activity_summary(uuid[]) from public, anon;
revoke all on function public.list_activity_members(uuid) from public, anon;
revoke all on function public.get_activity_meeting_details(uuid) from public, anon;

grant execute on function public.request_activity_join(uuid) to authenticated;
grant execute on function public.leave_activity(uuid) to authenticated;
grant execute on function public.respond_to_activity_request(uuid, uuid, boolean)
  to authenticated;
grant execute on function public.get_activity_summary(uuid[]) to authenticated;
grant execute on function public.list_activity_members(uuid) to authenticated;
grant execute on function public.get_activity_meeting_details(uuid) to authenticated;
