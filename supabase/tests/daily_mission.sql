-- Run after every migration on a disposable database. All learner data rolls back.
begin;
insert into auth.users(id) values
  ('f0230000-0000-4000-8000-000000000001'),
  ('f0230000-0000-4000-8000-000000000002');
set local role authenticated;
select set_config('request.jwt.claim.sub', 'f0230000-0000-4000-8000-000000000001', true);
insert into public.study_items(item_key, payload)
  values ('mission', '{"day":"2026-12-28","ids":["pair-budget","sql-null"],"done":0,"history":[]}');

do $$
declare
  previous_revision uuid;
  next_revision uuid;
  good jsonb := '{"day":"2026-12-28","ids":["pair-budget","sql-null"],"done":1,"history":[]}';
  invalid jsonb;
begin
  select revision into strict previous_revision from public.study_items where item_key='mission';
  update public.study_items set payload=good where item_key='mission' and revision=previous_revision
    returning revision into next_revision;
  if next_revision is null or next_revision=previous_revision then
    raise exception 'Mission update failed to advance revision';
  end if;
  update public.study_items set payload=good where item_key='mission' and revision=previous_revision;
  if found then raise exception 'Stale device changed mission'; end if;
  for invalid in select value from (values
    (good - 'day'), (good - 'history'), (good || '{"day":"tomorrow"}'),
    (good || '{"done":-1}'), (good || '{"done":"1"}'), (good || '{"done":3}'),
    (good || '{"ids":[]}'),
    (good || jsonb_build_object('ids', (select jsonb_agg(i) from generate_series(1,11) i))),
    (good || jsonb_build_object('history', (select jsonb_agg('2026-12-28'::text) from generate_series(1,8))))
  ) as cases(value)
  loop
    begin
      update public.study_items set payload=invalid where item_key='mission';
      raise exception 'Invalid mission accepted: %', invalid;
    exception when check_violation then null;
    end;
  end loop;
  if not exists(select from public.study_items where item_key='mission'
      and revision=next_revision and payload=good) then
    raise exception 'Invalid writes changed valid saved mission';
  end if;
  begin
    insert into public.study_items(item_key,payload) values ('mission', good);
    raise exception 'Duplicate mission accepted';
  exception when unique_violation then null;
  end;
  begin
    insert into public.study_items(learner_id,item_key,payload)
      values ('f0230000-0000-4000-8000-000000000002','mission',good);
    raise exception 'Cross-learner mission write accepted';
  exception when insufficient_privilege then null;
  end;
  update public.study_items set payload=good || '{"done":2,"history":["2026-12-28"]}'
    where item_key='mission' and revision=next_revision;
  if not found then raise exception 'Valid mission completion failed'; end if;
end $$;

select set_config('request.jwt.claim.sub','f0230000-0000-4000-8000-000000000002',true);
do $$
begin
  if exists(select from public.study_items where item_key='mission') then
    raise exception 'Cross-learner mission read';
  end if;
  update public.study_items set payload=payload where item_key='mission';
  if found then raise exception 'Cross-learner mission update'; end if;
  delete from public.study_items where item_key='mission';
  if found then raise exception 'Cross-learner mission delete'; end if;
  begin
    insert into public.study_items(item_key,payload)
      values ('mission','{"day":"2026-12-28","ids":[],"done":0,"history":[]}');
    raise exception 'Invalid initial mission accepted';
  exception when check_violation then null;
  end;
  insert into public.study_items(item_key,payload)
    values ('mission','{"day":"2026-12-28","ids":["sql-null"],"done":0,"history":[]}');
  if (select count(*) from public.study_items where item_key='mission') <> 1 then
    raise exception 'Second learner cannot access own mission';
  end if;
end $$;

reset role;
do $$
begin
  if (select count(*) from public.study_items where item_key='mission'
      and learner_id in ('f0230000-0000-4000-8000-000000000001','f0230000-0000-4000-8000-000000000002')) <> 2
    or not exists(select from public.study_items where learner_id='f0230000-0000-4000-8000-000000000001'
      and item_key='mission' and payload->'done'='2'::jsonb and payload->'history'='["2026-12-28"]'::jsonb) then
    raise exception 'Stored mission changed or ownership isolation failed';
  end if;
end $$;

set local role anon;
select set_config('request.jwt.claim.sub','',true);
do $$
begin
  begin
    perform 1 from public.study_items;
    raise exception 'Guest can read missions';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.study_items(learner_id,item_key,payload)
      values ('f0230000-0000-4000-8000-000000000001','mission','{"day":"2026-12-28","ids":["pair-budget"],"done":0,"history":[]}');
    raise exception 'Guest can write missions';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
rollback;
select 'PASS: daily_mission.sql' as result;
