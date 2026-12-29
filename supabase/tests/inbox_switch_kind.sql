-- pgTAP checks for switching a captured item between a spend and a card payment.
-- Run with `supabase test db` against a LOCAL stack only (never the live DB).
-- Everything runs in a transaction and rolls back.

begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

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

insert into public.categories (id, household_id, name, icon, color) values
  ('70000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', 'Food', 'utensils', '#ffffff');

insert into public.credit_cards (id, household_id, owner_id, name, bank, billing_day, due_day) values
  ('30000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', 'Demo Card', 'DBS', 12, 5);

insert into public.credit_card_statements (id, card_id, household_id, month, statement_amount, due_date, is_paid) values
  ('40000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', '2026-10', 500, '2026-11-05', false);

insert into public.inbox_items (id, household_id, member_id, merchant, merchant_key, amount, captured_at, idempotency_key, kind) values
  ('60000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', 'DBS Bank', 'dbs bank', 500, '2026-11-03T04:00:00Z', 'k1', 'expense'),
  ('60000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', 'DBS card', 'dbs card', 70, '2026-11-03T04:00:00Z', 'k2', 'card_payment'),
  ('60000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-00000000000b', 'Other', 'other', 9, '2026-11-03T04:00:00Z', 'k3', 'expense');

select results_eq(
  $$ select captured_kind from public.inbox_items
      where household_id = '10000000-0000-0000-0000-00000000000a' order by id $$,
  $$ values ('expense'::text), ('card_payment'::text) $$,
  'a new item records what it was captured as');

-- Act as user A.
set local role authenticated;
select set_config(
  'request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-0000000000a1","email":"a@example.test","role":"authenticated"}',
  true
);

-- 1. A spend that is a card payment.
select throws_ok(
  $$ select public.confirm_card_payment('60000000-0000-0000-0000-0000000000a1',
       '30000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-00000000000a') $$,
  'P0001', 'not_a_card_payment', 'a spend can''t pay a statement');
select lives_ok(
  $$ update public.inbox_items set kind = 'card_payment'
      where id = '60000000-0000-0000-0000-0000000000a1' $$,
  'switch it to a card payment');
select is((select captured_kind from public.inbox_items where id = '60000000-0000-0000-0000-0000000000a1'),
  'expense', 'what it was captured as stays');
select isnt(
  public.confirm_card_payment('60000000-0000-0000-0000-0000000000a1',
    '30000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-00000000000a'),
  null, 'now it pays the statement');
select is((select is_paid from public.credit_card_statements where id = '40000000-0000-0000-0000-00000000000a'),
  true, 'the statement is paid');
select is((select count(*)::int from public.expenses), 0, 'and no expense is made');
select lives_ok(
  $$ select public.undo_inbox_item('60000000-0000-0000-0000-0000000000a1') $$,
  'undo it');
select is((select is_paid from public.credit_card_statements where id = '40000000-0000-0000-0000-00000000000a'),
  false, 'the statement is unpaid again');

-- 2. A card payment that is a spend.
select throws_ok(
  $$ select public.confirm_inbox_item('60000000-0000-0000-0000-0000000000a2',
       '{"item":"Lunch","amount":70,"is_shared":false}') $$,
  '23514',
  'new row for relation "inbox_items" violates check constraint "inbox_card_payment_no_expense"',
  'a card payment can''t become an expense');
select lives_ok(
  $$ update public.inbox_items set kind = 'expense'
      where id = '60000000-0000-0000-0000-0000000000a2' $$,
  'switch it to a spend');
select isnt(
  public.confirm_inbox_item('60000000-0000-0000-0000-0000000000a2',
    '{"item":"Lunch","amount":70,"is_shared":false}'),
  null, 'now it makes an expense');
select lives_ok(
  $$ select public.undo_inbox_item('60000000-0000-0000-0000-0000000000a2') $$,
  'undo that too');

-- 3. Limits.
select throws_ok(
  $$ update public.inbox_items set kind = 'other'
      where id = '60000000-0000-0000-0000-0000000000a1' $$,
  '23514',
  'new row for relation "inbox_items" violates check constraint "inbox_items_kind_check"',
  'no other kinds');
select throws_ok(
  $$ update public.inbox_items set captured_kind = 'card_payment'
      where id = '60000000-0000-0000-0000-0000000000a1' $$,
  '42501', 'permission denied for table inbox_items',
  'what it was captured as can''t be edited');
update public.inbox_items set kind = 'card_payment'
 where id = '60000000-0000-0000-0000-0000000000b1';
reset role;
select is((select kind from public.inbox_items where id = '60000000-0000-0000-0000-0000000000b1'),
  'expense', 'another household''s item stays as it is');
set local role authenticated;

-- 4. Remembered answers.
select lives_ok(
  $$ insert into public.merchant_rules (household_id, merchant_key, action)
     values ('10000000-0000-0000-0000-00000000000a', 'dbs bank', 'card_payment') $$,
  'remember a payee as a card payment, without a category');
select throws_ok(
  $$ insert into public.merchant_rules (household_id, merchant_key, action)
     values ('10000000-0000-0000-0000-00000000000a', 'cafe', 'categorise') $$,
  '23514',
  'new row for relation "merchant_rules" violates check constraint "merchant_rule_category_required"',
  'a remembered category still needs one');
select lives_ok(
  $$ insert into public.merchant_rules (household_id, merchant_key, action, category_id, is_spend)
     values ('10000000-0000-0000-0000-00000000000a', 'dbs bank', 'categorise',
             '70000000-0000-0000-0000-00000000000a', true)
     on conflict (household_id, merchant_key) do update
       set action = excluded.action, category_id = excluded.category_id,
           is_spend = excluded.is_spend $$,
  'change the answer to a spend');
select is((select is_spend from public.merchant_rules where merchant_key = 'dbs bank'),
  true, 'the new answer is kept');

select * from finish();
rollback;
