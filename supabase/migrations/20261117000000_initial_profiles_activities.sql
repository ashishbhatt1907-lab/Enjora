create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 1 and 80),
  username text not null
    check (username ~ '^[A-Za-z0-9_]{3,24}$'),
  avatar_path text
    check (
      avatar_path is null
      or avatar_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9-]+\.(jpg|png|webp)$'
    ),
  bio text not null default '' check (char_length(bio) <= 180),
  city text check (city is null or char_length(city) <= 80),
  approximate_area text
    check (approximate_area is null or char_length(approximate_area) <= 100),
  profile_visibility boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index profiles_username_lower_idx
  on public.profiles (lower(username));

create table public.profile_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  interests text[] not null default '{}'
    check (
      cardinality(interests) <= 20
      and interests <@ array[
        'Coffee', 'Sports', 'Study', 'Movies', 'Music',
        'Photography', 'Food', 'Exploring', 'Other hobbies'
      ]::text[]
    ),
  preferred_activities text[] not null default '{}'
    check (
      cardinality(preferred_activities) <= 20
      and preferred_activities <@ array[
        'Coffee', 'Sports', 'Study', 'Movies', 'Music',
        'Photography', 'Food', 'Exploring', 'Other hobbies'
      ]::text[]
    ),
  availability text[] not null default '{}'
    check (
      cardinality(availability) <= 14
      and availability <@ array[
        'Weekday mornings', 'Weekday evenings', 'Weekends', 'Flexible'
      ]::text[]
    ),
  discovery_radius_miles smallint not null default 10
    check (discovery_radius_miles between 1 and 100),
  group_size_preference text not null default 'any'
    check (group_size_preference in ('any', 'small', 'group')),
  adult_confirmed_at timestamptz,
  onboarding_completed_at timestamptz,
  updated_at timestamptz not null default now()
);

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 5 and 80),
  description text not null check (char_length(btrim(description)) between 20 and 600),
  category text not null check (
    category in (
      'Coffee', 'Sports', 'Study', 'Movies', 'Music',
      'Photography', 'Food', 'Exploring', 'Other hobbies'
    )
  ),
  starts_at timestamptz not null,
  duration_minutes smallint not null
    check (duration_minutes between 15 and 720),
  city text not null check (char_length(btrim(city)) between 1 and 80),
  approximate_area text not null
    check (char_length(btrim(approximate_area)) between 1 and 100),
  max_participants smallint not null
    check (max_participants between 2 and 20),
  activity_format text not null default 'group'
    check (activity_format in ('one_to_one', 'group')),
  join_policy text not null default 'approval'
    check (join_policy in ('open', 'approval')),
  skill_level text
    check (skill_level is null or skill_level in (
      'Beginner friendly', 'Some experience', 'Experienced'
    )),
  status text not null default 'published'
    check (status in ('published', 'cancelled')),
  check (activity_format <> 'one_to_one' or max_participants = 2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index activities_published_starts_at_idx
  on public.activities (starts_at)
  where status = 'published';
create index activities_host_starts_at_idx
  on public.activities (host_id, starts_at desc);
create index activities_category_starts_at_idx
  on public.activities (category, starts_at)
  where status = 'published';

insert into storage.buckets (
  id, name, public, file_size_limit, allowed_mime_types
)
values (
  'enjora-avatars',
  'enjora-avatars',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Users can read visible profile avatars"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'enjora-avatars'
    and exists (
      select 1
      from public.profiles as profile
      where profile.id::text = (storage.foldername(name))[1]
        and (
          profile.id = (select auth.uid())
          or (
            profile.profile_visibility
            and exists (
              select 1
              from public.profile_preferences as preferences
              where preferences.user_id = (select auth.uid())
                and preferences.adult_confirmed_at is not null
                and preferences.onboarding_completed_at is not null
            )
          )
        )
    )
  );

create policy "Users can upload their own profile avatars"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'enjora-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can replace their own profile avatars"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'enjora-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'enjora-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can delete their own profile avatars"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'enjora-avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger profile_preferences_set_updated_at
before update on public.profile_preferences
for each row execute function public.set_updated_at();

create trigger activities_set_updated_at
before update on public.activities
for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_username text;
  requested_name text;
  confirmed_adult boolean;
begin
  requested_username := nullif(btrim(new.raw_user_meta_data ->> 'username'), '');
  requested_name := nullif(btrim(new.raw_user_meta_data ->> 'full_name'), '');
  confirmed_adult := coalesce(
    (new.raw_user_meta_data ->> 'adult_confirmed') = 'true',
    false
  );

  if requested_username is null then
    requested_username := 'member_' || left(replace(new.id::text, '-', ''), 12);
  elsif requested_username !~ '^[A-Za-z0-9_]{3,24}$' then
    raise exception 'Username must be 3-24 letters, numbers, or underscores';
  end if;

  insert into public.profiles (id, full_name, username)
  values (
    new.id,
    coalesce(requested_name, 'New Enjora member'),
    requested_username
  );

  insert into public.profile_preferences (user_id, adult_confirmed_at)
  values (
    new.id,
    case when confirmed_adult then now() else null end
  );

  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.validate_activity_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'published' and new.starts_at <= now() then
    raise exception 'Published activities must start in the future';
  end if;
  return new;
end;
$$;

create trigger activities_validate_write
before insert or update on public.activities
for each row execute function public.validate_activity_write();

alter table public.profiles enable row level security;
alter table public.profile_preferences enable row level security;
alter table public.activities enable row level security;

create policy "Users can read visible profiles"
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or (
      profile_visibility
      and exists (
        select 1
        from public.profile_preferences as preferences
        where preferences.user_id = (select auth.uid())
          and preferences.adult_confirmed_at is not null
          and preferences.onboarding_completed_at is not null
      )
    )
  );

create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "Users can read their own preferences"
  on public.profile_preferences for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Users can update their own preferences"
  on public.profile_preferences for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users can discover published future activities"
  on public.activities for select to authenticated
  using (
    (
      status = 'published'
      and starts_at > now()
      and exists (
        select 1
        from public.profile_preferences as preferences
        where preferences.user_id = (select auth.uid())
          and preferences.adult_confirmed_at is not null
          and preferences.onboarding_completed_at is not null
      )
    )
    or host_id = (select auth.uid())
  );

create policy "Users can create activities as themselves"
  on public.activities for insert to authenticated
  with check (
    host_id = (select auth.uid())
    and status = 'published'
    and starts_at > now()
    and exists (
      select 1
      from public.profile_preferences as preferences
      where preferences.user_id = (select auth.uid())
        and preferences.adult_confirmed_at is not null
        and preferences.onboarding_completed_at is not null
    )
  );

create policy "Hosts can edit their own activities"
  on public.activities for update to authenticated
  using (host_id = (select auth.uid()))
  with check (host_id = (select auth.uid()));

revoke all on public.profiles from anon, authenticated;
revoke all on public.profile_preferences from anon, authenticated;
revoke all on public.activities from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (
  full_name, username, avatar_path, bio, city, approximate_area,
  profile_visibility
) on public.profiles to authenticated;

grant select on public.profile_preferences to authenticated;
grant update (
  interests, preferred_activities, availability,
  discovery_radius_miles, group_size_preference
) on public.profile_preferences to authenticated;

grant select on public.activities to authenticated;
grant insert (
  host_id, title, description, category, starts_at, duration_minutes,
  city, approximate_area, max_participants, activity_format, join_policy,
  skill_level, status
) on public.activities to authenticated;
grant update (
  title, description, category, starts_at, duration_minutes,
  city, approximate_area, max_participants, activity_format, join_policy,
  skill_level, status
) on public.activities to authenticated;

create or replace function public.save_my_profile(
  p_full_name text,
  p_username text,
  p_bio text,
  p_city text,
  p_approximate_area text,
  p_profile_visibility boolean,
  p_interests text[],
  p_preferred_activities text[],
  p_availability text[],
  p_discovery_radius_miles smallint,
  p_group_size_preference text,
  p_adult_confirmed boolean,
  p_onboarding_completed boolean
)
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

  if p_adult_confirmed is not true then
    raise exception 'Adults 18 or older must confirm eligibility';
  end if;

  if p_onboarding_completed is true and p_adult_confirmed is not true then
    raise exception 'Adults 18 or older must confirm eligibility';
  end if;

  if p_onboarding_completed is true and (
    coalesce(cardinality(p_interests), 0) = 0
    or coalesce(cardinality(p_preferred_activities), 0) = 0
  ) then
    raise exception 'Choose at least one interest and preferred activity';
  end if;

  update public.profiles
  set full_name = btrim(p_full_name),
      username = btrim(p_username),
      bio = coalesce(p_bio, ''),
      city = nullif(btrim(coalesce(p_city, '')), ''),
      approximate_area = nullif(btrim(coalesce(p_approximate_area, '')), ''),
      profile_visibility = coalesce(p_profile_visibility, false)
  where id = current_user_id;

  if not found then
    raise exception 'Profile not found';
  end if;

  update public.profile_preferences
  set interests = coalesce(p_interests, '{}'::text[]),
      preferred_activities = coalesce(p_preferred_activities, '{}'::text[]),
      availability = coalesce(p_availability, '{}'::text[]),
      discovery_radius_miles = coalesce(p_discovery_radius_miles, 10),
      group_size_preference = coalesce(p_group_size_preference, 'any'),
      adult_confirmed_at = coalesce(adult_confirmed_at, now()),
      onboarding_completed_at = case
        when p_onboarding_completed
          then coalesce(onboarding_completed_at, now())
        else onboarding_completed_at
      end
  where user_id = current_user_id;

  if not found then
    raise exception 'Profile preferences not found';
  end if;
end;
$$;

revoke all on function public.save_my_profile(
  text, text, text, text, text, boolean, text[], text[], text[],
  smallint, text, boolean, boolean
) from public, anon;
grant execute on function public.save_my_profile(
  text, text, text, text, text, boolean, text[], text[], text[],
  smallint, text, boolean, boolean
) to authenticated;

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.validate_activity_write() from public, anon, authenticated;
