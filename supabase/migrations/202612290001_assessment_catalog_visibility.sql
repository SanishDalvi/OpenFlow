-- Assessment MCQs share the trusted ID registry but must never create
-- practice answers, review records, mission credit or achievement evidence.
-- The existing release RPC already compares the registered kind verbatim.
alter table openflow_internal.practice_answer_catalog
  drop constraint practice_answer_catalog_answer_kind_check;
alter table openflow_internal.practice_answer_catalog
  add constraint practice_answer_catalog_answer_kind_check
  check (answer_kind in ('drill', 'quiz', 'assessment'));

create or replace function openflow_internal.validate_practice_answer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  kind text;
begin
  if tg_relid <> 'public.practice_answers'::regclass then
    raise exception 'Unexpected practice answer validation target';
  end if;
  select answer_kind into kind
  from openflow_internal.practice_answer_catalog
  where exercise_id = new.exercise_id;
  if kind is null or kind = 'assessment' then
    raise exception 'Unknown exercise ID' using errcode = '23514';
  end if;
  if (kind = 'drill' and new.answer is distinct from 'true'::jsonb)
     or (kind = 'quiz' and (
       new.answer is null or new.answer not in ('0'::jsonb, '1'::jsonb, '2'::jsonb, '3'::jsonb)
     )) then
    raise exception 'Answer does not match exercise kind' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function openflow_internal.validate_practice_answer() from public, anon, authenticated;

-- Also reject direct writes of registered assessment IDs to personal review
-- reminders. Keep the historical handling of all other review IDs unchanged.
create function openflow_internal.reject_assessment_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_relid <> 'public.practice_reviews'::regclass then
    raise exception 'Unexpected assessment review validation target';
  end if;
  if exists (
    select 1 from openflow_internal.practice_answer_catalog
    where exercise_id = new.exercise_id and answer_kind = 'assessment'
  ) then
    raise exception 'Assessment question cannot create a practice review' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function openflow_internal.reject_assessment_review() from public, anon, authenticated;
create trigger reject_assessment_review
before insert or update on public.practice_reviews
for each row execute function openflow_internal.reject_assessment_review();
