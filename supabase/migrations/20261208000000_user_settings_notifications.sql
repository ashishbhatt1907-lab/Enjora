create table if not exists public.user_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  theme text not null default 'dark'
    check (theme in ('dark', 'light')),
  notify_join_requests boolean not null default true,
  notify_membership_updates boolean not null default true,
  notify_activity_updates boolean not null default true,
  updated_at timestamptz not null default now()
);

create or replace function public.set_user_settings_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists user_settings_set_updated_at
  on public.user_settings;
create trigger user_settings_set_updated_at
before update on public.user_settings
for each row execute function public.set_user_settings_updated_at();

alter table public.user_settings enable row level security;

drop policy if exists "Users can read their own settings"
  on public.user_settings;
create policy "Users can read their own settings"
  on public.user_settings for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users can insert their own settings"
  on public.user_settings;
create policy "Users can insert their own settings"
  on public.user_settings for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Users can update their own settings"
  on public.user_settings;
create policy "Users can update their own settings"
  on public.user_settings for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on table public.user_settings from anon, authenticated;
grant select, insert, update on table public.user_settings to authenticated;

create table if not exists public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  activity_id uuid references public.activities (id) on delete set null,
  type text not null
    check (type in ('join_request', 'membership_update', 'activity_update')),
  title text not null check (char_length(title) between 1 and 100),
  body text not null check (char_length(body) between 1 and 300),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists user_notifications_recipient_created_idx
  on public.user_notifications (recipient_id, created_at desc);
create index if not exists user_notifications_unread_idx
  on public.user_notifications (recipient_id, created_at desc)
  where read_at is null;

alter table public.user_notifications enable row level security;

drop policy if exists "Users can read their own notifications"
  on public.user_notifications;
create policy "Users can read their own notifications"
  on public.user_notifications for select to authenticated
  using (recipient_id = (select auth.uid()));

drop policy if exists "Users can mark their own notifications as read"
  on public.user_notifications;
create policy "Users can mark their own notifications as read"
  on public.user_notifications for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

revoke all on table public.user_notifications from anon, authenticated;
grant select on table public.user_notifications to authenticated;
grant update (read_at) on table public.user_notifications to authenticated;

create or replace function public.enqueue_user_notification(
  p_recipient_id uuid,
  p_actor_id uuid,
  p_activity_id uuid,
  p_type text,
  p_title text,
  p_body text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  should_notify boolean := true;
begin
  if p_recipient_id is null or p_recipient_id = p_actor_id then
    return;
  end if;

  select case p_type
    when 'join_request' then settings.notify_join_requests
    when 'membership_update' then settings.notify_membership_updates
    when 'activity_update' then settings.notify_activity_updates
    else false
  end
  into should_notify
  from public.user_settings as settings
  where settings.user_id = p_recipient_id;

  if not found then
    should_notify := true;
  end if;
  if not should_notify then
    return;
  end if;

  insert into public.user_notifications (
    recipient_id, actor_id, activity_id, type, title, body
  )
  values (
    p_recipient_id, p_actor_id, p_activity_id, p_type, p_title, p_body
  );
end;
$$;

revoke all on function public.enqueue_user_notification(
  uuid, uuid, uuid, text, text, text
) from public, anon, authenticated;

create or replace function public.notify_activity_membership_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  activity_host_id uuid;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return new;
  end if;

  select activity.host_id
  into activity_host_id
  from public.activities as activity
  where activity.id = new.activity_id;

  if not found then
    return new;
  end if;

  if new.status = 'pending'
      and (tg_op = 'INSERT' or old.status is distinct from 'pending') then
    perform public.enqueue_user_notification(
      activity_host_id,
      new.user_id,
      new.activity_id,
      'join_request',
      'New join request',
      'Someone requested to join an activity you host.'
    );
  elsif new.status = 'accepted' and tg_op = 'INSERT' then
    perform public.enqueue_user_notification(
      activity_host_id,
      new.user_id,
      new.activity_id,
      'membership_update',
      'New participant',
      'Someone joined an activity you host.'
    );
  elsif new.status = 'accepted' and old.status = 'pending' then
    perform public.enqueue_user_notification(
      new.user_id,
      activity_host_id,
      new.activity_id,
      'membership_update',
      'Request approved',
      'Your request to join an activity was approved.'
    );
  elsif new.status = 'rejected' and old.status = 'pending' then
    perform public.enqueue_user_notification(
      new.user_id,
      activity_host_id,
      new.activity_id,
      'membership_update',
      'Request declined',
      'Your request to join an activity was declined.'
    );
  elsif new.status = 'left'
      and old.status in ('pending', 'accepted') then
    perform public.enqueue_user_notification(
      activity_host_id,
      new.user_id,
      new.activity_id,
      'membership_update',
      'Membership changed',
      'A participant withdrew a request or left an activity you host.'
    );
  end if;

  return new;
end;
$$;

revoke all on function public.notify_activity_membership_change()
  from public, anon, authenticated;

drop trigger if exists activity_members_notify_change
  on public.activity_members;
create trigger activity_members_notify_change
after insert or update on public.activity_members
for each row execute function public.notify_activity_membership_change();

create or replace function public.notify_activity_members_of_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  member record;
  notification_title text;
  notification_body text;
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    notification_title := 'Activity cancelled';
    notification_body := 'An activity you joined has been cancelled by its host.';
  elsif new.status = 'published'
      and (
        old.status is distinct from new.status
        or old.title is distinct from new.title
        or old.description is distinct from new.description
        or old.category is distinct from new.category
        or old.starts_at is distinct from new.starts_at
        or old.duration_minutes is distinct from new.duration_minutes
        or old.city is distinct from new.city
        or old.approximate_area is distinct from new.approximate_area
        or old.max_participants is distinct from new.max_participants
        or old.activity_format is distinct from new.activity_format
        or old.join_policy is distinct from new.join_policy
        or old.skill_level is distinct from new.skill_level
        or old.cover_image_path is distinct from new.cover_image_path
      ) then
    notification_title := 'Activity updated';
    notification_body := 'An activity you joined has been updated by its host.';
  else
    return new;
  end if;

  for member in
    select membership.user_id
    from public.activity_members as membership
    where membership.activity_id = new.id
      and membership.status in ('pending', 'accepted')
  loop
    perform public.enqueue_user_notification(
      member.user_id,
      new.host_id,
      new.id,
      'activity_update',
      notification_title,
      notification_body
    );
  end loop;

  return new;
end;
$$;

revoke all on function public.notify_activity_members_of_update()
  from public, anon, authenticated;

drop trigger if exists activities_notify_members_of_update
  on public.activities;
create trigger activities_notify_members_of_update
after update on public.activities
for each row execute function public.notify_activity_members_of_update();
