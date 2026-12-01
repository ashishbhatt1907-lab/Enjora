alter table public.activities
  add column if not exists cover_image_path text;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.activities'::regclass
      and conname = 'activities_cover_image_path_check'
  ) then
    alter table public.activities
      add constraint activities_cover_image_path_check
      check (
        cover_image_path is null
        or cover_image_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9-]+\.(jpg|png|webp)$'
      );
  end if;
end;
$$;

grant select (cover_image_path)
  on public.activities to authenticated;
grant update (cover_image_path)
  on public.activities to authenticated;

insert into storage.buckets (
  id, name, public, file_size_limit, allowed_mime_types
)
values (
  'enjora-activity-covers',
  'enjora-activity-covers',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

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
        or exists (
          select 1
          from public.activity_members as member
          where member.activity_id = activity.id
            and member.user_id = (select auth.uid())
            and member.status = 'accepted'
        )
      )
  );
$$;

revoke all on function public.can_read_activity_cover(text)
  from public, anon, authenticated;
grant execute on function public.can_read_activity_cover(text)
  to anon, authenticated;

drop policy if exists "Public and authorized members can read activity covers"
  on storage.objects;
create policy "Public and authorized members can read activity covers"
  on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'enjora-activity-covers'
    and public.can_read_activity_cover(name)
  );

drop policy if exists "Hosts can upload activity covers" on storage.objects;
create policy "Hosts can upload activity covers"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'enjora-activity-covers'
    and exists (
      select 1
      from public.activities as activity
      where activity.id::text = (storage.foldername(name))[1]
        and activity.host_id = (select auth.uid())
    )
  );

drop policy if exists "Hosts can delete activity covers" on storage.objects;
create policy "Hosts can delete activity covers"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'enjora-activity-covers'
    and exists (
      select 1
      from public.activities as activity
      where activity.id::text = (storage.foldername(name))[1]
        and activity.host_id = (select auth.uid())
    )
  );

drop function if exists public.list_public_activities(integer, integer, uuid);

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
  join public.profiles as host_profile
    on host_profile.id = activity.host_id
  left join public.activity_members as member
    on member.activity_id = activity.id
  where activity.status = 'published'
    and activity.starts_at > now()
    and host_profile.profile_visibility = true
    and (p_activity_id is null or activity.id = p_activity_id)
  group by activity.id
  order by activity.starts_at asc, activity.id
  limit greatest(1, least(coalesce(p_limit, 24), 100))
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke all on function public.list_public_activities(integer, integer, uuid)
  from public;
grant execute on function public.list_public_activities(integer, integer, uuid)
  to anon, authenticated;

notify pgrst, 'reload schema';
