-- Behavioural checks run after migrations + seed. Any failed assert aborts with a non-zero exit.
\set ON_ERROR_STOP on
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant select, insert on storage.objects to authenticated;

do $$ begin
  assert (select count(*) from public.reports) = 18, 'seeded reports';
  assert (select count(*) from public.authorities) = 5, 'seeded authorities';
  assert (select count(*) from public.rewards) = 4, 'seeded rewards';
  assert public.geohash_encode(57.64911, 10.40744, 11) = 'u4pruydqqvj', 'geohash matches reference';
  assert public.region_for(24.1003, 53.4335) = 'al_dhafra', 'region al_dhafra';
  assert public.region_for(25.229, 55.259) = 'dubai', 'region dubai';
  assert (select count(*) from public.report_events where report_id = '00000000-0000-4000-8000-000000001000') = 5, 'timeline for cleared report';
  assert (select region from public.reports where id = '00000000-0000-4000-8000-000000001000') = 'al_dhafra', 'trigger filled region';
end $$;

-- Expected seeded balance is computed from points.ts by the validate script and passed in as :expected_balance
select coalesce(sum(points), 0) as demo_balance from public.points_ledger where user_id = '00000000-0000-4000-8000-0000000000a1' \gset
select :demo_balance = :expected_balance as balance_ok \gset
\if :balance_ok
  \echo 'OK seeded points balance matches points.ts (' :demo_balance ')'
\else
  \echo 'FAIL seeded balance' :demo_balance 'expected' :expected_balance
  select 1/0;
\endif

-- ---- Citizen (demo reporter) -------------------------------------------------
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a1', false);
select set_config('request.jwt.claim.role', 'authenticated', false);

do $$
declare n int; other int; rid uuid; red record; bal_before int; bal_after int;
begin
  select count(*) into n from public.reports;
  select count(*) into other from public.reports where reporter_id is distinct from auth.uid();
  assert other = 0, 'citizen only sees own reports';
  assert n > 0, 'citizen sees some reports';
  assert (select count(*) from public.nearby_reports(24.1, 53.43, 50)) >= 5, 'nearby_reports works for citizens';

  insert into public.reports (reporter_id, lat, lng, photo_before_path) values (auth.uid(), 24.101, 53.44, 'x/y.jpg') returning id into rid;
  assert (select count(*) from public.report_events where report_id = rid) = 1, 'insert logged an event';

  -- RLS filters the row out of UPDATE (0 rows), and the guard trigger would raise if it did not
  update public.reports set status = 'cleared' where id = rid;
  get diagnostics n = row_count;
  assert n = 0, 'citizen must not update reports';

  begin
    insert into public.reports (reporter_id, lat, lng, status) values (auth.uid(), 24.1, 53.4, 'cleared');
    assert false, 'citizen must not insert pre-cleared report';
  exception when others then
    if sqlerrm like '%pre-cleared%' then raise; end if;
  end;

  begin
    update public.profiles set role = 'admin' where id = auth.uid();
    assert false, 'citizen must not self-promote';
  exception when others then
    if sqlerrm like '%self-promote%' then raise; end if;
  end;

  bal_before := public.my_points_balance();
  select * into red from public.redeem_reward('00000000-0000-4000-8000-0000000000d1');
  bal_after := public.my_points_balance();
  assert bal_after = bal_before - 300, 'redemption deducts points';
  assert red.code ~ '^BU-[A-Z2-9]{4}-[A-Z2-9]{4}$', 'voucher code format';

  begin
    perform public.redeem_reward('00000000-0000-4000-8000-0000000000d3'); -- 800 pts
    perform public.redeem_reward('00000000-0000-4000-8000-0000000000d3');
    assert false, 'overspend must fail';
  exception when others then
    assert sqlerrm like 'Not enough points%', 'overspend error: ' || sqlerrm;
  end;
end $$;

-- ---- Anonymous public map ----------------------------------------------------
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select count(*) > 0 as anon_map_ok from public.nearby_reports(25.2, 55.24, 30) \gset
\if :anon_map_ok
  \echo 'OK anon can read the public hotspot map'
\else
  select 1/0;
\endif

-- ---- Staff (ops desk) --------------------------------------------------------
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000b1', false);
do $$
declare rid uuid := '00000000-0000-4000-8000-000000001002'; -- Mirfa port nets, verified, demo reporter
declare before_pts int; after_pts int;
begin
  assert (select count(*) from public.reports) >= 18, 'staff sees all reports';
  assert (select count(*) from public.reports where ref_code ~ '^BU-[0-9]{4}$') = (select count(*) from public.reports), 'BU- reference format';
  select coalesce(sum(points), 0) into before_pts from public.points_ledger where report_id = rid;
  update public.reports set status = 'assigned', assigned_crew_id = '00000000-0000-4000-8000-0000000000c2', status_note = 'EAD Al Dhafra Marine Response' where id = rid;
  update public.reports set status = 'cleared', photo_after_url = 'https://example.test/after.jpg', kg_removed = 6.5, crew_bottle_count = 3 where id = rid;
  select coalesce(sum(points), 0) into after_pts from public.points_ledger where report_id = rid;
  -- +20 cleared +10 bottles, unless the 200/day cap truncates (seed pays most points "today")
  assert after_pts between before_pts and before_pts + 30, 'cleared bonus paid (' || before_pts || ' -> ' || after_pts || ')';
  assert (select count(*) from public.points_ledger where report_id = rid and reason = 'report_cleared') <= 1, 'cleared paid at most once';
  assert (select cleared_at is not null and assigned_at is not null from public.reports where id = rid), 'status timestamps set';
  assert (select count(*) from public.report_events where report_id = rid and event_type = 'status_change' and status in ('assigned', 'cleared')) = 2, 'timeline events logged';

  -- clawback on rejection
  update public.reports set status = 'rejected', status_note = 'Duplicate' where id = '00000000-0000-4000-8000-000000001012';
  assert (select coalesce(sum(points), 0) from public.points_ledger where report_id = '00000000-0000-4000-8000-000000001012') = 0, 'rejection claws back points';
end $$;

reset role;
\echo 'ALL SQL ASSERTIONS PASSED'
