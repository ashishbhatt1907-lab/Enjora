create table public.activity_chat_messages (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null
    references public.activities (id) on delete cascade,
  sender_id uuid not null default auth.uid()
    references public.profiles (id) on delete cascade,
  message text not null
    check (char_length(btrim(message)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index activity_chat_messages_activity_created_idx
  on public.activity_chat_messages (activity_id, created_at, id);
create index activity_chat_messages_sender_idx
  on public.activity_chat_messages (sender_id);

alter table public.activity_chat_messages enable row level security;

create or replace function public.can_access_activity_chat(p_activity_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.activities as activity
      where activity.id = p_activity_id
        and (
          activity.host_id = auth.uid()
          or exists (
            select 1
            from public.activity_members as member
            where member.activity_id = activity.id
              and member.user_id = auth.uid()
              and member.status = 'accepted'
          )
        )
    )
$$;

revoke all on function public.can_access_activity_chat(uuid)
  from public, anon, authenticated;
grant execute on function public.can_access_activity_chat(uuid)
  to authenticated;

create policy "Activity hosts and accepted participants can read chat"
  on public.activity_chat_messages for select to authenticated
  using (public.can_access_activity_chat(activity_id));

create policy "Activity hosts and accepted participants can send chat messages"
  on public.activity_chat_messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and public.can_access_activity_chat(activity_id)
  );

revoke all on public.activity_chat_messages from anon, authenticated;
grant select on public.activity_chat_messages to authenticated;
grant insert (activity_id, message)
  on public.activity_chat_messages to authenticated;

create or replace function public.get_activity_chat_context(p_activity_id uuid)
returns table (
  activity_id uuid,
  activity_title text,
  host_id uuid,
  host_name text,
  participant_id uuid,
  participant_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication is required';
  end if;

  if not public.can_access_activity_chat(p_activity_id) then
    raise exception 'Only the activity host and accepted participants can access this chat';
  end if;

  return query
  select
    activity.id,
    activity.title,
    activity.host_id,
    host_profile.full_name,
    host_profile.id,
    host_profile.full_name
  from public.activities as activity
  join public.profiles as host_profile on host_profile.id = activity.host_id
  where activity.id = p_activity_id

  union all

  select
    activity.id,
    activity.title,
    activity.host_id,
    host_profile.full_name,
    member_profile.id,
    member_profile.full_name
  from public.activities as activity
  join public.profiles as host_profile on host_profile.id = activity.host_id
  join public.activity_members as member
    on member.activity_id = activity.id
   and member.status = 'accepted'
  join public.profiles as member_profile on member_profile.id = member.user_id
  where activity.id = p_activity_id;
end;
$$;

revoke all on function public.get_activity_chat_context(uuid)
  from public, anon, authenticated;
grant execute on function public.get_activity_chat_context(uuid)
  to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) then
    raise exception 'Supabase Realtime publication is not available';
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'activity_chat_messages'
  ) then
    alter publication supabase_realtime
      add table public.activity_chat_messages;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'activity_members'
  ) then
    alter publication supabase_realtime
      add table public.activity_members;
  end if;
end;
$$;
