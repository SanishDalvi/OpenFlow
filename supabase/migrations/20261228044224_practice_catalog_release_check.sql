-- A production build may check the public exercise catalogue without privileged
-- credentials. Keep the existing registry and all learner tables private.
create schema openflow_release;
revoke all on schema openflow_release from public, anon, authenticated;
grant usage on schema openflow_release to anon;

-- The only elevated operation is a fixed, read-only comparison of public
-- exercise IDs and answer kinds. No inputs are executed as SQL, and no data
-- from the registry (or any learner table) is returned to the caller.
create function openflow_release.catalog_ready(expected_catalog jsonb)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if jsonb_typeof(expected_catalog) is distinct from 'object'
     or expected_catalog = '{}'::jsonb
     or octet_length(expected_catalog::text) > 1048576 then
    return false;
  end if;
  return not exists (
    select 1
    from jsonb_each_text(expected_catalog) as expected(exercise_id, answer_kind)
    left join openflow_internal.practice_answer_catalog as registered
      on registered.exercise_id = expected.exercise_id
    where registered.exercise_id is null
       or expected.answer_kind is null
       or registered.answer_kind is distinct from expected.answer_kind
  );
end;
$$;
revoke all on function openflow_release.catalog_ready(jsonb) from public, anon, authenticated;
grant execute on function openflow_release.catalog_ready(jsonb) to anon;

-- Only the invoker wrapper is exposed through PostgREST. openflow_release
-- must remain outside the API's exposed schemas, like openflow_internal.
create function public.practice_catalog_release_ready(expected_catalog jsonb)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select openflow_release.catalog_ready(expected_catalog);
$$;
revoke all on function public.practice_catalog_release_ready(jsonb) from public, anon, authenticated;
grant execute on function public.practice_catalog_release_ready(jsonb) to anon;
