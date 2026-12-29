-- pgTAP checks for undoing Inbox confirms and replacing a logged duplicate.
-- Run with `supabase test db` against a LOCAL stack only (never the live DB).
-- Everything runs in a transaction and rolls back.

begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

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

insert into public.credit_cards (id, household_id, owner_id, name, bank, billing_day, due_day) values
  ('30000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', 'Demo Card', 'DBS', 12, 5);

insert into public.credit_card_statements (id, card_id, household_id, month, statement_amount, due_date, is_paid, amount_paid, paid_at) values
  ('40000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', '2026-10', 500, '2026-11-05', true, 100, '2026-11-01T00:00:00.123456Z');

insert into public.expenses (id, household_id, payer_id, date, item, amount, remarks, is_shared, split_ratio, settled, tags) values
  ('50000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', '2026-11-02', 'Typed lunch', 20, 'My note', true, 0.5, true, '{food}');

insert into public.inbox_items (id, household_id, member_id, merchant, merchant_key, amount, captured_at, idempotency_key, kind) values
  ('60000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', 'Cafe', 'cafe', 12, '2026-11-03T04:00:00Z', 'k1', 'expense'),
  ('60000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', 'Lunch Place', 'lunch place', 21.5, '2026-11-03T04:00:00Z', 'k2', 'expense'),
  ('60000000-0000-0000-0000-0000000000a3', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', 'DBS card', 'dbs card', 400, '2026-11-03T04:00:00Z', 'k3', 'card_payment'),
  ('60000000-0000-0000-0000-0000000000a4', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', 'DBS card', 'dbs card', 70, '2026-11-03T04:00:00Z', 'k4', 'card_payment'),
  ('60000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-00000000000b', 'Other', 'other', 9, '2026-11-03T04:00:00Z', 'k5', 'expense');

-- Act as user A.
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000000a1","email":"a@example.test","role":"authenticated"}',
  true
);

-- 1. Undoing a purchase deletes the expense it created.
select isnt(
  public.confirm_inbox_item('60000000-0000-0000-0000-0000000000a1',
    '{"item":"Coffee","amount":12,"is_shared":false}'),
  null, 'confirm creates an expense');
select lives_ok(
  $$ select public.undo_inbox_item('60000000-0000-0000-0000-0000000000a1') $$,
  'undo a purchase');
select is((select count(*)::int from public.expenses where item = 'Coffee'), 0,
  'the created expense is gone');
select is((select status from public.inbox_items where id = '60000000-0000-0000-0000-0000000000a1'),
  'pending', 'the item is pending again');
select lives_ok(
  $$ select public.undo_inbox_item('60000000-0000-0000-0000-0000000000a1') $$,
  'undo twice is harmless');

-- 2. A settled expense is not deleted.
select isnt(
  public.confirm_inbox_item('60000000-0000-0000-0000-0000000000a1',
    '{"item":"Coffee","amount":12,"is_shared":true}'),
  null, 'the item can be confirmed again');
update public.expenses set settled = true where item = 'Coffee';
select throws_ok(
  $$ select public.undo_inbox_item('60000000-0000-0000-0000-0000000000a1') $$,
  'P0001', 'undo_changed_since', 'a settled expense blocks undo');

-- Nor is one that was edited after it was saved.
update public.expenses set settled = false, remarks = 'Added later' where item = 'Coffee';
select throws_ok(
  $$ select public.undo_inbox_item('60000000-0000-0000-0000-0000000000a1') $$,
  'P0001', 'undo_changed_since', 'an edited expense blocks undo');
select is((select count(*)::int from public.expenses where item = 'Coffee'), 1,
  'the edited expense is still there');
update public.expenses set remarks = null where item = 'Coffee';
select lives_ok(
  $$ select public.undo_inbox_item('60000000-0000-0000-0000-0000000000a1') $$,
  'undo works again once the edit is taken back');
-- Confirmed before this migration: nothing to compare, so only settled blocks.
select public.confirm_inbox_item('60000000-0000-0000-0000-0000000000a1',
  '{"item":"Coffee","amount":12,"is_shared":false}');
update public.inbox_items set previous_state = null
 where id = '60000000-0000-0000-0000-0000000000a1';
select lives_ok(
  $$ select public.undo_inbox_item('60000000-0000-0000-0000-0000000000a1') $$,
  'an older confirm can still be undone');

-- 3. "Keep new" updates the logged expense and keeps the rest.
select is(
  public.replace_logged_expense('60000000-0000-0000-0000-0000000000a2',
    '50000000-0000-0000-0000-00000000000a',
    '{"item":"Lunch Place","amount":21.5,"date":"2026-11-03","time":"12:00"}'),
  '50000000-0000-0000-0000-00000000000a'::uuid, 'returns the logged expense');
select results_eq(
  $$ select item, amount, date, remarks, settled, tags, is_shared from public.expenses
      where id = '50000000-0000-0000-0000-00000000000a' $$,
  $$ values ('Lunch Place'::text, 21.5::numeric, '2026-11-03'::date, 'My note'::text, true, '{food}'::text[], true) $$,
  'name, amount and date change; note, tags, split and settled stay');
select lives_ok(
  $$ select public.undo_inbox_item('60000000-0000-0000-0000-0000000000a2') $$,
  'undo a replace');
select results_eq(
  $$ select item, amount, date, time from public.expenses
      where id = '50000000-0000-0000-0000-00000000000a' $$,
  $$ values ('Typed lunch'::text, 20::numeric, '2026-11-02'::date, null::time) $$,
  'the logged expense has its earlier values');

-- 4. Undo refuses to overwrite a later edit.
select isnt(
  public.replace_logged_expense('60000000-0000-0000-0000-0000000000a2',
    '50000000-0000-0000-0000-00000000000a', '{"item":"Lunch Place","amount":21.5}'),
  null, 'replace again');
update public.expenses set amount = 30 where id = '50000000-0000-0000-0000-00000000000a';
select throws_ok(
  $$ select public.undo_inbox_item('60000000-0000-0000-0000-0000000000a2') $$,
  'P0001', 'undo_changed_since', 'a later edit blocks undo');

-- 5. Undoing a card payment restores the part-paid statement exactly.
select isnt(
  public.confirm_card_payment('60000000-0000-0000-0000-0000000000a3',
    '30000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-00000000000a'),
  null, 'pay the rest of a part-paid statement');
select is((select amount_paid from public.credit_card_statements where id = '40000000-0000-0000-0000-00000000000a'),
  null::numeric, 'the statement is paid in full');
select lives_ok(
  $$ select public.undo_inbox_item('60000000-0000-0000-0000-0000000000a3') $$,
  'undo a card payment');
select results_eq(
  $$ select is_paid, amount_paid, paid_at from public.credit_card_statements
      where id = '40000000-0000-0000-0000-00000000000a' $$,
  $$ values (true, 100::numeric, '2026-11-01T00:00:00.123456Z'::timestamptz) $$,
  'the earlier part payment is back');

-- 6. A statement the payment created is removed.
select isnt(
  public.confirm_card_payment('60000000-0000-0000-0000-0000000000a4',
    '30000000-0000-0000-0000-00000000000a', null, '2026-11', '2026-12-05'),
  null, 'create a statement for the payment');
select lives_ok(
  $$ select public.undo_inbox_item('60000000-0000-0000-0000-0000000000a4') $$,
  'undo it');
select is((select count(*)::int from public.credit_card_statements where month = '2026-11'), 0,
  'the created statement is gone');

-- 7. "Keep both" can be saved, and another household's items stay out of reach.
select lives_ok(
  $$ update public.inbox_items set duplicate_dismissed = true
      where id = '60000000-0000-0000-0000-0000000000a4' $$,
  'keep both is saved');
select throws_ok(
  $$ select public.undo_inbox_item('60000000-0000-0000-0000-0000000000b1') $$,
  'P0002', 'inbox_item_not_found', 'cannot undo another household''s item');
select throws_ok(
  $$ select public.replace_logged_expense('60000000-0000-0000-0000-0000000000b1',
       '50000000-0000-0000-0000-00000000000a', '{}') $$,
  'P0002', 'inbox_item_not_found', 'cannot replace with another household''s item');

select * from finish();
rollback;
