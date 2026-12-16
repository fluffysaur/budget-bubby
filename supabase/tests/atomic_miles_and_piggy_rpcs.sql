-- pgTAP checks for atomic miles transfers & piggy-bank smashes.
-- Run with `supabase test db` against a LOCAL stack only (never the live DB).
-- Everything runs in a transaction and rolls back.

begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Fixtures: two households with one member each.
insert into auth.users (id, email, email_confirmed_at, aud, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@example.test', now(), 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b1', 'b@example.test', now(), 'authenticated', 'authenticated');

insert into public.households (id, name) values
  ('10000000-0000-0000-0000-00000000000a', 'HH A'),
  ('10000000-0000-0000-0000-00000000000b', 'HH B');

insert into public.household_members (id, household_id, user_id, display_name, email, role) values
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'Member A', 'a@example.test', 'member'),
  ('20000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1', 'Member B', 'b@example.test', 'member');

insert into public.miles_pools (id, household_id, owner_id, name, kind, airline_code, unit_label, balance) values
  ('30000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', 'Bank Points A', 'bank_points', null, 'points', 10000),
  ('30000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', 'KrisFlyer A', 'airline', 'SQ', 'miles', 2000),
  ('30000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-00000000000b', 'KrisFlyer B', 'airline', 'SQ', 'miles', 5000);

insert into public.piggy_banks (id, household_id, owner_id, name, target_amount) values
  ('40000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', 'Matcha Jar', 200),
  ('40000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', null, 'Empty Jar', 100);

insert into public.piggy_coins (household_id, piggy_id, member_id, amount) values
  ('10000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-00000000000a', 85.50);

-- Act as user A.
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000000a1","email":"a@example.test","role":"authenticated"}',
  true
);

-- 1. Transfer to existing target pool updates both pools and inserts transfer row.
select is(
  (public.log_miles_transfer_atomic(
    p_source_pool_id => '30000000-0000-0000-0000-0000000000a1',
    p_target_airline => 'SQ',
    p_points_spent => 2500,
    p_miles_received => 1000,
    p_target_pool_id => '30000000-0000-0000-0000-0000000000a2'
  )).miles_received,
  1000::numeric,
  'log_miles_transfer_atomic returns inserted transfer row'
);

select is(
  (select balance from public.miles_pools where id = '30000000-0000-0000-0000-0000000000a1'),
  7500::numeric,
  'source pool balance is deducted atomically'
);

select is(
  (select balance from public.miles_pools where id = '30000000-0000-0000-0000-0000000000a2'),
  3000::numeric,
  'target pool balance is credited atomically'
);

-- 2. Auto-create new airline pool when p_create_target_pool is true.
select is(
  (public.log_miles_transfer_atomic(
    p_source_pool_id => '30000000-0000-0000-0000-0000000000a1',
    p_target_airline => 'CX',
    p_points_spent => 1000,
    p_miles_received => 400,
    p_create_target_pool => true,
    p_target_pool_name => 'Asia Miles',
    p_target_preset_key => 'airline_cx',
    p_target_unit_label => 'miles',
    p_target_never_expires => false
  )).target_airline,
  'CX',
  'log_miles_transfer_atomic creates missing airline pool when requested'
);

select is(
  (select balance from public.miles_pools
    where household_id = '10000000-0000-0000-0000-00000000000a'
      and airline_code = 'CX'),
  400::numeric,
  'newly created airline pool starts with received miles'
);

-- 3. Insufficient points rejects and leaves balances intact.
select throws_ok(
  $$select public.log_miles_transfer_atomic(
    p_source_pool_id => '30000000-0000-0000-0000-0000000000a1',
    p_target_airline => 'SQ',
    p_points_spent => 999999,
    p_miles_received => 100,
    p_target_pool_id => '30000000-0000-0000-0000-0000000000a2'
  )$$,
  '22023',
  'Insufficient points in source pool',
  'insufficient balance raises 22023'
);

-- 4. Cross-household target pool is rejected by RLS inside SECURITY INVOKER.
select throws_ok(
  $$select public.log_miles_transfer_atomic(
    p_source_pool_id => '30000000-0000-0000-0000-0000000000a1',
    p_target_airline => 'SQ',
    p_points_spent => 500,
    p_miles_received => 200,
    p_target_pool_id => '30000000-0000-0000-0000-0000000000b1'
  )$$,
  'P0002',
  'Target miles pool not found',
  'cross-household target pool cannot be credited'
);

-- 5. Smash funded piggy creates goal and sets smashed_at.
select is(
  (public.smash_piggy_bank_atomic(
    '40000000-0000-0000-0000-0000000000a1',
    '20000000-0000-0000-0000-00000000000a',
    date '2026-12-16'
  ) -> 'goal' ->> 'target_amount')::numeric,
  85.50::numeric,
  'smash_piggy_bank_atomic creates savings_goals row with coin total'
);

-- 6. Double-smash is rejected.
select throws_ok(
  $$select public.smash_piggy_bank_atomic(
    '40000000-0000-0000-0000-0000000000a1',
    '20000000-0000-0000-0000-00000000000a',
    date '2026-12-16'
  )$$,
  '22023',
  'Piggy bank is already smashed',
  'double-smash is rejected'
);

-- 7. Empty piggy smashes cleanly with null goal.
select ok(
  (public.smash_piggy_bank_atomic(
    '40000000-0000-0000-0000-0000000000a2',
    '20000000-0000-0000-0000-00000000000a',
    date '2026-12-16'
  ) ->> 'goal') is null,
  'empty piggy smash returns null goal'
);

-- 8. Cross-household smash fails for user B.
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000000b1","email":"b@example.test","role":"authenticated"}',
  true
);

select throws_ok(
  $$select public.smash_piggy_bank_atomic(
    '40000000-0000-0000-0000-0000000000a1',
    '20000000-0000-0000-0000-00000000000b',
    date '2026-12-16'
  )$$,
  'P0002',
  'Piggy bank not found',
  'user B cannot smash household A piggy bank'
);

select throws_ok(
  $$select public.log_miles_transfer_atomic(
    p_source_pool_id => '30000000-0000-0000-0000-0000000000a1',
    p_target_airline => 'SQ',
    p_points_spent => 500,
    p_miles_received => 200
  )$$,
  'P0002',
  'Source miles pool not found',
  'user B cannot transfer from household A miles pool'
);

reset role;
select * from finish();
rollback;
