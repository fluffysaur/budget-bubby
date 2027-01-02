-- pgTAP checks for closing accounts and credit cards (#512).
-- Run with `supabase test db` against a LOCAL stack only (never the live DB).
-- Everything runs in a transaction and rolls back.

begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

-- Fixtures: household A with two members, household B with one.
insert into auth.users (id, email, email_confirmed_at, aud, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@example.test', now(), 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a2', 'a2@example.test', now(), 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b1', 'b@example.test', now(), 'authenticated', 'authenticated');

insert into public.households (id, name) values
  ('10000000-0000-0000-0000-00000000000a', 'HH A'),
  ('10000000-0000-0000-0000-00000000000b', 'HH B');

insert into public.household_members (id, household_id, user_id, display_name, email, role) values
  ('20000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'Member A', 'a@example.test', 'member'),
  ('20000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a2', 'Member A2', 'a2@example.test', 'member'),
  ('20000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1', 'Member B', 'b@example.test', 'member');

insert into public.accounts (id, household_id, owner_id, name, type, balance, currency, is_joint) values
  ('30000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-0000000000a1', 'Old', 'Cash', 1000.50, 'SGD', false),
  ('30000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-0000000000a1', 'New', 'Cash', 500, 'SGD', false),
  ('30000000-0000-0000-0000-0000000000a3', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-0000000000a1', 'Foreign', 'Cash', 20, 'USD', false),
  ('30000000-0000-0000-0000-0000000000a4', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-0000000000a2', 'Joint', 'Cash', 80, 'SGD', true),
  ('30000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-0000000000b1', 'Theirs', 'Cash', 70, 'SGD', false);

insert into public.account_snapshots (account_id, household_id, balance, snapshot_date) values
  ('30000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', 900, current_date - 40),
  ('30000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 400, current_date - 40),
  -- Already updated today: the move changes this row
  ('30000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', 500, current_date);

insert into public.credit_cards (id, household_id, owner_id, name, bank, billing_day, due_day) values
  ('40000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-0000000000a1', 'Demo Card', 'DBS', 12, 5);

-- Act as user A.
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000000a1","email":"a@example.test","role":"authenticated"}',
  true
);

-- 1. Refused closes save nothing.
select throws_ok(
  $$ select public.close_account('30000000-0000-0000-0000-0000000000a1', '30000000-0000-0000-0000-0000000000a1') $$,
  'P0001', 'move_target_invalid', 'can''t move money to itself');
select throws_ok(
  $$ select public.close_account('30000000-0000-0000-0000-0000000000a1', '30000000-0000-0000-0000-0000000000b1') $$,
  'P0001', 'move_target_invalid', 'can''t move money to another household');
select throws_ok(
  $$ select public.close_account('30000000-0000-0000-0000-0000000000a1', '30000000-0000-0000-0000-0000000000a3') $$,
  'P0001', 'move_target_currency', 'can''t move money to another currency');
select throws_ok(
  $$ select public.close_account('30000000-0000-0000-0000-0000000000a1', null, current_date - 7) $$,
  '22023', 'close_date_invalid', 'can''t backdate');
select throws_ok(
  $$ select public.close_account('30000000-0000-0000-0000-0000000000b1') $$,
  'P0002', 'account_not_found', 'can''t close another household''s account');
select is((select balance from public.accounts where id = '30000000-0000-0000-0000-0000000000a1'),
  1000.50::numeric, 'the balance is still there');
select is((select count(*)::int from public.account_snapshots), 3, 'and no snapshot was written');

-- 2. Close and move the balance.
select is(
  (public.close_account('30000000-0000-0000-0000-0000000000a1', '30000000-0000-0000-0000-0000000000a2')).closed_at,
  current_date, 'close it, moving the balance');
select is((select balance from public.accounts where id = '30000000-0000-0000-0000-0000000000a1'),
  0::numeric, 'the closed account is empty');
select is((select balance from public.accounts where id = '30000000-0000-0000-0000-0000000000a2'),
  1500.50::numeric, 'the other account has the money');
select results_eq(
  $$ select balance from public.account_snapshots
      where account_id = '30000000-0000-0000-0000-0000000000a1' order by snapshot_date $$,
  $$ values (900::numeric), (0::numeric) $$,
  'the closed account keeps its history and ends at 0');
select results_eq(
  $$ select balance from public.account_snapshots
      where account_id = '30000000-0000-0000-0000-0000000000a2' order by snapshot_date $$,
  $$ values (400::numeric), (1500.50::numeric) $$,
  'today''s row of the other account is updated, not added to');

-- 3. A closed account stays empty.
select throws_ok(
  $$ select public.close_account('30000000-0000-0000-0000-0000000000a1') $$,
  'P0001', 'account_closed', 'can''t close it twice');
select throws_ok(
  $$ select public.close_account('30000000-0000-0000-0000-0000000000a2', '30000000-0000-0000-0000-0000000000a1') $$,
  'P0001', 'move_target_invalid', 'can''t move money to a closed account');
select throws_ok(
  $$ update public.accounts set balance = 5 where id = '30000000-0000-0000-0000-0000000000a1' $$,
  '23514',
  'new row for relation "accounts" violates check constraint "accounts_closed_is_empty"',
  'can''t put money on a closed account');
select lives_ok(
  $$ update public.accounts set closed_at = null where id = '30000000-0000-0000-0000-0000000000a1' $$,
  'reopen it');
select lives_ok(
  $$ update public.accounts set balance = 5 where id = '30000000-0000-0000-0000-0000000000a1' $$,
  'then it takes a balance again');

-- 4. A joint account the partner added, with the money already elsewhere.
select is(
  (public.close_account('30000000-0000-0000-0000-0000000000a4')).balance,
  0::numeric, 'either member can close a joint account');
select is((select balance from public.accounts where id = '30000000-0000-0000-0000-0000000000a2'),
  1500.50::numeric, 'no other balance changes');
select is((select count(*)::int from public.account_snapshots
            where account_id = '30000000-0000-0000-0000-0000000000a4'
              and snapshot_date = current_date and balance = 0),
  1, 'and it ends at 0');

-- 5. Cards.
select throws_ok(
  $$ update public.credit_cards set closed_at = current_date
      where id = '40000000-0000-0000-0000-0000000000a1' $$,
  '23514',
  'new row for relation "credit_cards" violates check constraint "credit_cards_closed_is_inactive"',
  'a closed card can''t stay active');
select lives_ok(
  $$ update public.credit_cards set closed_at = current_date, is_active = false
      where id = '40000000-0000-0000-0000-0000000000a1' $$,
  'close a card');
select lives_ok(
  $$ update public.credit_cards set closed_at = null, is_active = true
      where id = '40000000-0000-0000-0000-0000000000a1' $$,
  'reopen a card');

-- 6. Signed-out callers.
reset role;
select is(has_function_privilege('anon', 'public.close_account(uuid, uuid, date)', 'execute'),
  false, 'signed-out callers can''t close accounts');
select is((select balance from public.accounts where id = '30000000-0000-0000-0000-0000000000b1'),
  70::numeric, 'the other household is untouched');

select * from finish();
rollback;
