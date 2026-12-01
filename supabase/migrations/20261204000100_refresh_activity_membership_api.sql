do $$
declare
  missing_objects text[] := array[]::text[];
begin
  if to_regclass('public.activity_members') is null then
    missing_objects := array_append(missing_objects, 'public.activity_members');
  end if;

  if to_regprocedure('public.request_activity_join(uuid)') is null then
    missing_objects := array_append(missing_objects, 'public.request_activity_join(uuid)');
  end if;
  if to_regprocedure('public.leave_activity(uuid)') is null then
    missing_objects := array_append(missing_objects, 'public.leave_activity(uuid)');
  end if;
  if to_regprocedure('public.get_activity_summary(uuid[])') is null then
    missing_objects := array_append(missing_objects, 'public.get_activity_summary(uuid[])');
  end if;
  if to_regprocedure('public.respond_to_activity_request(uuid, uuid, boolean)') is null then
    missing_objects := array_append(missing_objects, 'public.respond_to_activity_request(uuid, uuid, boolean)');
  end if;
  if cardinality(missing_objects) > 0 then
    raise exception 'Activity membership migration is incomplete: %',
      array_to_string(missing_objects, ', ')
      using hint = 'Apply the reviewed activity membership migration before refreshing the PostgREST schema cache.';
  end if;

  if not coalesce(
    (select relation.relrowsecurity
     from pg_class as relation
     where relation.oid = to_regclass('public.activity_members')),
    false
  ) then
    raise exception 'Row Level Security is not enabled on public.activity_members';
  end if;

  if not has_function_privilege(
    'authenticated',
    to_regprocedure('public.request_activity_join(uuid)'),
    'EXECUTE'
  ) or not has_function_privilege(
    'authenticated',
    to_regprocedure('public.leave_activity(uuid)'),
    'EXECUTE'
  ) or not has_function_privilege(
    'authenticated',
    to_regprocedure('public.get_activity_summary(uuid[])'),
    'EXECUTE'
  ) or not has_function_privilege(
    'authenticated',
    to_regprocedure('public.respond_to_activity_request(uuid, uuid, boolean)'),
    'EXECUTE'
  ) then
    raise exception 'Authenticated role is missing activity membership RPC permissions';
  end if;
end;
$$;

notify pgrst, 'reload schema';
