-- Disposable database only: exercise the anonymous build gate against the
-- actual migration. All inserts roll back.
begin;
do $$
begin
  if has_schema_privilege('anon', 'openflow_internal', 'USAGE')
     or has_schema_privilege('authenticated', 'openflow_internal', 'USAGE')
     or has_schema_privilege('anon', 'openflow_release', 'CREATE')
     or has_schema_privilege('authenticated', 'openflow_release', 'USAGE')
     or has_any_column_privilege('anon', 'openflow_internal.practice_answer_catalog', 'SELECT,INSERT,UPDATE')
     or has_table_privilege('anon', 'openflow_internal.practice_answer_catalog', 'DELETE,TRUNCATE')
     or has_function_privilege('anon', 'openflow_internal.validate_practice_answer()', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.practice_catalog_release_ready(jsonb)', 'EXECUTE')
     or not has_function_privilege('anon', 'public.practice_catalog_release_ready(jsonb)', 'EXECUTE') then
    raise exception 'Catalogue gate weakened registry or learner isolation';
  end if;
  if (select prosecdef from pg_proc where oid='public.practice_catalog_release_ready(jsonb)'::regprocedure) then
    raise exception 'Public wrapper must be security invoker';
  end if;
end $$;

set local role anon;
do $$
begin
  if public.practice_catalog_release_ready('{"pair-budget":"drill","sql-null":"quiz","concept-index":"assessment"}') is distinct from true
     or public.practice_catalog_release_ready('{"concept-index":"quiz"}') is distinct from false
     or public.practice_catalog_release_ready('{"pair-budget":"quiz"}') is distinct from false
     or public.practice_catalog_release_ready('{"openflow-ci-catalog-release-fixture":"quiz"}') is distinct from false
     or public.practice_catalog_release_ready('{"pair-budget":null}') is distinct from false
     or public.practice_catalog_release_ready('{}') is distinct from false
     or public.practice_catalog_release_ready('[]') is distinct from false
     or public.practice_catalog_release_ready(null) is distinct from false then
    raise exception 'Catalogue readiness did not fail closed for missing or incompatible content';
  end if;
  begin
    perform 1 from openflow_internal.practice_answer_catalog;
    raise exception 'Guest can read private catalogue directly';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

insert into openflow_internal.practice_answer_catalog values ('openflow-ci-catalog-release-fixture','quiz');
set local role anon;
do $$
begin
  if public.practice_catalog_release_ready('{"pair-budget":"drill","openflow-ci-catalog-release-fixture":"quiz"}') is distinct from true
     or public.practice_catalog_release_ready('{"openflow-ci-catalog-release-fixture":"drill"}') is distinct from false then
    raise exception 'Gate failed to reflect synchronized IDs and kinds';
  end if;
end $$;
reset role;
rollback;
select 'PASS: catalog_release_check.sql' as result;
