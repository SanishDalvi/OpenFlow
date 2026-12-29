-- Disposable database only: assessment identifiers are registered, but
-- direct or RPC writes must not create practice or derived evidence.
begin;
insert into auth.users(id) values ('f0512200-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'f0512200-0000-4000-8000-000000000001', true);
do $$
declare
  me uuid := auth.uid();
begin
  begin
    insert into public.practice_answers (exercise_id, answer) values ('concept-index', '1');
    raise exception 'Assessment answer accepted';
  exception when check_violation then null;
  end;
  begin
    perform public.record_practice_quiz(me, 'concept-index', 1, true);
    raise exception 'Assessment accepted by practice RPC';
  exception when check_violation then null;
  end;
  begin
    insert into public.practice_reviews (learner_id, exercise_id, due_date, streak)
      values (me, 'concept-index', current_date, 0);
    raise exception 'Direct assessment review accepted';
  exception when check_violation then null;
  end;
  if exists (select from public.practice_answers where exercise_id = 'concept-index')
     or exists (select from public.practice_reviews where exercise_id = 'concept-index')
     or exists (select from public.achievement_evidence where exercise_id = 'concept-index') then
    raise exception 'Rejected assessment produced derived progress';
  end if;
end $$;
reset role;
rollback;
select 'PASS: assessment_visibility.sql' as result;
