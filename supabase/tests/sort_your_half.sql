-- pgTAP checks for sorting your half of shared spends (#514).
-- Run with `supabase test db` against a LOCAL stack only (never the live DB).
-- Everything runs in a transaction and rolls back.

begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Fixtures: Member A and partner P in one household, outsider B in another.
-- D was invited to B's household and hasn't signed in yet.
insert into auth.users (id, email, email_confirmed_at, aud, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@example.test', now(), 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c1', 'p@example.test', now(), 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b1', 'b@example.test', now(), 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000d1', 'd@example.test', now(), 'authenticated', 'authenticated');

insert into public.households (id, name) values
  ('10000000-0000-0000-0000-00000000000a', 'HH A'),
  ('10000000-0000-0000-0000-00000000000b', 'HH B');

insert into public.household_members (id, household_id, user_id, display_name, email, role) values
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'Member A', 'a@example.test', 'member'),
  ('20000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'Member P', 'p@example.test', 'member'),
  ('20000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1', 'Member B', 'b@example.test', 'member'),
  ('20000000-0000-0000-0000-00000000000d', '10000000-0000-0000-0000-00000000000b', null, 'Member D', 'd@example.test', 'member');

insert into public.categories (id, household_id, member_id, name, icon, color) values
  ('70000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', null, 'Food', 'tag', '#ffffff'),
  ('70000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', 'Fun', 'tag', '#ffffff'),
  ('70000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', 'Treats', 'tag', '#ffffff'),
  ('70000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-00000000000a', null, 'Buffer', 'tag', '#ffffff'),
  ('70000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000c', 'Hobbies', 'tag', '#ffffff'),
  ('70000000-0000-0000-0000-000000000006', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000c', 'Pets', 'tag', '#ffffff'),
  ('70000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', null, 'Food', 'tag', '#ffffff');

insert into public.savings_goals (id, household_id, title, target_amount, target_date) values
  ('80000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', 'Demo Goal', 1000, '2027-12-31');

insert into public.inbox_items (id, household_id, member_id, merchant, merchant_key, amount, captured_at, idempotency_key, kind) values
  ('60000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000c', 'Cafe', 'cafe', 12, now(), 'k1', 'expense');

-- Short names: who acts, one spend's My Category, and a shared spend P paid.
create function pg_temp.act_as(p_who text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', '00000000-0000-0000-0000-0000000000' || p_who || '1',
    'email', case p_who when 'c' then 'p' else p_who end || '@example.test',
    'role', 'authenticated')::text, true);
$$;
create function pg_temp.half(p_expense text) returns text language sql as $$
  select coalesce((select name from public.categories where id = e.partner_category_id), 'none')
         || ' / ' || coalesce(e.partner_category_origin, 'none')
    from public.expenses e where e.id = ('50000000-0000-0000-0000-0000000000' || p_expense)::uuid;
$$;
create function pg_temp.spend(
  p_expense text, p_category int default 5, p_partner_category int default null,
  p_shared boolean default true, p_goal uuid default null, p_payer text default 'c'
) returns void language sql as $$
  insert into public.expenses
    (id, household_id, payer_id, category_id, partner_category_id, date, item, amount, is_shared, goal_id)
  values (
    ('50000000-0000-0000-0000-0000000000' || p_expense)::uuid,
    '10000000-0000-0000-0000-00000000000a',
    ('20000000-0000-0000-0000-00000000000' || p_payer)::uuid,
    ('70000000-0000-0000-0000-00000000000' || p_category)::uuid,
    ('70000000-0000-0000-0000-00000000000' || p_partner_category)::uuid,
    (now() at time zone 'Asia/Singapore')::date, 'Demo', 30, p_shared, p_goal);
$$;

-- 1. From when to ask.
select is(
  (select count(*)::int from public.household_members where shared_sort_since = now()), 4,
  'everyone starts from now');
update public.household_members set shared_sort_since = '2026-01-01';
alter table public.household_members
  add column if not exists shared_sort_since timestamptz not null default now();
select is(
  (select count(*)::int from public.household_members where shared_sort_since = '2026-01-01'), 4,
  'applying it again doesn''t move that');

set local role authenticated;
select pg_temp.act_as('d');
select lives_ok($$ select public.claim_household_member_profile() $$, 'D signs in');
select is(
  (select shared_sort_since from public.household_members where id = '20000000-0000-0000-0000-00000000000d'),
  now(), 'and starts from that moment');
select pg_temp.act_as('a');
update public.household_members set shared_sort_since = '2020-01-01'
 where id = '20000000-0000-0000-0000-00000000000c';
select is(
  (select shared_sort_since from public.household_members where id = '20000000-0000-0000-0000-00000000000c'),
  '2026-01-01'::timestamptz, 'nobody changes another member''s');

-- 2. Sorting one. P paid.
select pg_temp.act_as('c');
select pg_temp.spend('01');
select is(pg_temp.half('01'), 'none / none', 'a new spend is unsorted');
create temp table before_sort as
  select to_jsonb(e) - 'partner_category_id' - 'partner_category_origin' as body
    from public.expenses e where id = '50000000-0000-0000-0000-000000000001';
select throws_ok(
  $$ select public.sort_shared_half('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000c', '70000000-0000-0000-0000-000000000006') $$,
  'P0001', 'no_half_to_sort', 'the payer has no half to sort');
select throws_ok(
  $$ select public.sort_shared_half('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-000000000002') $$,
  '42501', 'not_own_member', 'nor can they sort the other member''s');

select pg_temp.act_as('a');
select throws_ok(
  $$ select public.sort_shared_half('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-000000000006') $$,
  'P0001', 'category_not_yours', 'not into the partner''s category');
select throws_ok(
  $$ select public.sort_shared_half('50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-00000000000b') $$,
  'P0001', 'category_not_yours', 'nor another household''s');
select is(
  (select e.partner_category_id from public.sort_shared_half(
     '50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a',
     '70000000-0000-0000-0000-000000000002') e),
  '70000000-0000-0000-0000-000000000002'::uuid, 'A sorts it into Fun');
select is(pg_temp.half('01'), 'Fun / member', 'and it is A''s choice');
select is(
  (select to_jsonb(e) - 'partner_category_id' - 'partner_category_origin'
     from public.expenses e where id = '50000000-0000-0000-0000-000000000001'),
  (select body from before_sort), 'nothing else changed');

-- 3. The payer's later edits.
select pg_temp.act_as('c');
update public.expenses
   set amount = 50, category_id = '70000000-0000-0000-0000-000000000006', partner_category_id = null
 where id = '50000000-0000-0000-0000-000000000001';
select is(pg_temp.half('01'), 'Fun / member', 'an empty My Category from the payer''s screen is ignored');
select is(
  (select amount::int from public.expenses where id = '50000000-0000-0000-0000-000000000001'),
  50, 'while their own edit is saved');
update public.expenses set partner_category_id = '70000000-0000-0000-0000-000000000003'
 where id = '50000000-0000-0000-0000-000000000001';
select is(pg_temp.half('01'), 'Fun / member', 'so is an older one');
update public.expenses set is_shared = false where id = '50000000-0000-0000-0000-000000000001';
select is(pg_temp.half('01'), 'none / none', 'no longer shared: cleared');
update public.expenses set is_shared = true where id = '50000000-0000-0000-0000-000000000001';
select is(pg_temp.half('01'), 'none / none', 'shared again: unsorted');

select pg_temp.spend('02', p_partner_category => 3);
select is(pg_temp.half('02'), 'Treats / none', 'the payer can set it for A');
update public.expenses set partner_category_id = null where id = '50000000-0000-0000-0000-000000000002';
select is(pg_temp.half('02'), 'none / none', 'and change what they set');

select pg_temp.act_as('a');
update public.expenses set partner_category_id = '70000000-0000-0000-0000-000000000003'
 where id = '50000000-0000-0000-0000-000000000002';
select is(pg_temp.half('02'), 'Treats / member', 'My Category in the form counts as A''s choice');
select lives_ok(
  $$ select public.sort_shared_half('50000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-00000000000a', null) $$,
  'undo it');
select is(pg_temp.half('02'), 'none / none', 'unsorted again');
select lives_ok(
  $$ select public.sort_shared_half('50000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-000000000004') $$,
  'keep it in Buffer');
update public.expenses set payer_id = '20000000-0000-0000-0000-00000000000a'
 where id = '50000000-0000-0000-0000-000000000002';
select is(pg_temp.half('02'), 'none / none', 'A pays after all: A''s choice no longer applies');

-- 4. A remembered choice. 01 waits; 03 was kept in Buffer; 04 is older; 05 is in Pets.
update public.expenses set category_id = '70000000-0000-0000-0000-000000000005'
 where id = '50000000-0000-0000-0000-000000000001';
select pg_temp.spend('03');
select public.sort_shared_half('50000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-000000000004');
select pg_temp.spend('04');
select pg_temp.spend('05', 6);
update public.expenses set created_at = '2025-12-31' where id = '50000000-0000-0000-0000-000000000004';

select throws_ok(
  $$ insert into public.shared_category_rules (member_id, source_category_id, category_id, household_id)
     values ('20000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-000000000005', '70000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-00000000000a') $$,
  '42501', 'permission denied for table shared_category_rules', 'rules can''t be written directly');
select throws_ok(
  $$ select public.set_shared_category_rule('20000000-0000-0000-0000-00000000000c', '70000000-0000-0000-0000-000000000002', '70000000-0000-0000-0000-000000000006') $$,
  '42501', 'not_own_member', 'nor for the partner');
select throws_ok(
  $$ select public.set_shared_category_rule('20000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-000000000005', '70000000-0000-0000-0000-000000000006') $$,
  'P0001', 'category_not_yours', 'nor to the partner''s category');
select throws_ok(
  $$ select public.set_shared_category_rule('20000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-00000000000b', '70000000-0000-0000-0000-000000000002') $$,
  'P0002', 'category_not_found', 'nor for another household''s category');
select results_eq(
  $$ select public.set_shared_category_rule('20000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-000000000005', '70000000-0000-0000-0000-000000000002') $$,
  $$ values ('50000000-0000-0000-0000-000000000001'::uuid) $$,
  'always Fun for Hobbies: sorts the one waiting');
select is(pg_temp.half('01'), 'Fun / member', 'it is in Fun');
select is(pg_temp.half('03'), 'Buffer / member', 'one already sorted stays');
select is(pg_temp.half('04'), 'none / none', 'so does one from before');
select is(pg_temp.half('05'), 'none / none', 'and one in another category');

-- P can't see or clear it.
select pg_temp.act_as('c');
select is((select count(*)::int from public.shared_category_rules), 0, 'the partner can''t read it');
delete from public.shared_category_rules;
select pg_temp.act_as('a');
select is((select count(*)::int from public.shared_category_rules), 1, 'or delete it');

-- P's new spends use it.
select pg_temp.act_as('c');
select pg_temp.spend('11');
select is(pg_temp.half('11'), 'Fun / rule', 'a later spend uses it, even when the app sends null');
select pg_temp.spend('12', p_partner_category => 3);
select is(pg_temp.half('12'), 'Treats / none', 'not over one picked on purpose');
select pg_temp.spend('13', p_shared => false);
select is(pg_temp.half('13'), 'none / none', 'not when it isn''t shared');
select pg_temp.spend('14', p_goal => '80000000-0000-0000-0000-00000000000a');
select is(pg_temp.half('14'), 'none / none', 'not for a goal');
select pg_temp.spend('15', p_payer => 'a');
select is(pg_temp.half('15'), 'none / none', 'not when A paid');
update public.expenses set partner_category_id = null where id = '50000000-0000-0000-0000-000000000011';
select is(pg_temp.half('11'), 'Fun / rule', 'the payer''s next save doesn''t undo it');

-- It follows the spend's category.
select pg_temp.spend('16', 1);
update public.expenses set category_id = '70000000-0000-0000-0000-000000000005'
 where id = '50000000-0000-0000-0000-000000000016';
select is(pg_temp.half('16'), 'Fun / rule', 'moved into Hobbies: used');
update public.expenses set category_id = '70000000-0000-0000-0000-000000000001'
 where id = '50000000-0000-0000-0000-000000000016';
select is(pg_temp.half('16'), 'none / none', 'moved out to Food: dropped');

-- From Sort, and undoing that.
select lives_ok(
  $$ select public.confirm_inbox_item('60000000-0000-0000-0000-0000000000a1',
       '{"amount": 12, "category_id": "70000000-0000-0000-0000-000000000005", "is_shared": true}') $$,
  'P sorts a capture into Hobbies');
select is(
  (select e.partner_category_origin from public.expenses e
     join public.inbox_items i on i.expense_id = e.id
    where i.id = '60000000-0000-0000-0000-0000000000a1'),
  'rule', 'A''s half is filled in');
select lives_ok(
  $$ select public.undo_inbox_item('60000000-0000-0000-0000-0000000000a1') $$,
  'and isn''t taken for an edit when P undoes it');

-- The server, without a signed-in member.
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
insert into public.expenses (id, household_id, payer_id, category_id, date, item, amount, is_shared) values
  ('50000000-0000-0000-0000-000000000017', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000c', '70000000-0000-0000-0000-000000000005', current_date, 'Demo', 5, true);
reset role;
select is(pg_temp.half('17'), 'Fun / rule', 'an auto-logged spend uses it too');

-- Fun is archived: ask again. An archived choice can't be remembered either.
insert into public.category_archives (category_id, member_id, household_id, from_month) values
  ('70000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', '2020-01');
set local role authenticated;
select pg_temp.act_as('c');
select pg_temp.spend('18');
select is(pg_temp.half('18'), 'none / none', 'not while its category is archived');
select pg_temp.act_as('a');
select throws_ok(
  $$ select public.set_shared_category_rule('20000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-000000000006', '70000000-0000-0000-0000-000000000002') $$,
  'P0001', 'category_not_yours', 'nor can it be picked');
reset role;
delete from public.category_archives;
set local role authenticated;

-- 5. Change it, then delete the category: a rule isn't use.
select pg_temp.act_as('a');
update public.expenses set partner_category_id = null where partner_category_id = '70000000-0000-0000-0000-000000000003';
select lives_ok(
  $$ select public.set_shared_category_rule('20000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000003') $$,
  'remember Treats for a category A has');
select is(
  (select count(*)::int from public.expenses where partner_category_id = '70000000-0000-0000-0000-000000000003'),
  0, 'which sorts nothing, as A isn''t asked about it');
select ok(
  '70000000-0000-0000-0000-000000000003' in (select public.unused_category_ids()),
  'Treats still counts as never used');
select throws_ok(
  $$ select public.delete_unused_category('70000000-0000-0000-0000-000000000002') $$,
  'P0001', 'category_in_use', 'Fun doesn''t: a half is in it');
select lives_ok(
  $$ select public.delete_unused_category('70000000-0000-0000-0000-000000000003') $$,
  'delete Treats');
select results_eq(
  $$ select source_category_id from public.shared_category_rules $$,
  $$ values ('70000000-0000-0000-0000-000000000005'::uuid) $$,
  'only its rule goes with it');
delete from public.shared_category_rules where source_category_id = '70000000-0000-0000-0000-000000000005';
select is((select count(*)::int from public.shared_category_rules), 0, 'A can clear the other');
select is(pg_temp.half('11'), 'Fun / rule', 'what it sorted stays');

-- 6. Another household.
select pg_temp.act_as('b');
select throws_ok(
  $$ select public.sort_shared_half('50000000-0000-0000-0000-000000000011', '20000000-0000-0000-0000-00000000000b', '70000000-0000-0000-0000-00000000000b') $$,
  'P0002', 'expense_not_found', 'an outsider can''t sort');
select throws_ok(
  $$ select public.sort_shared_half('50000000-0000-0000-0000-000000000011', '20000000-0000-0000-0000-00000000000a', null) $$,
  '42501', 'not_own_member', 'or pose as A');
select throws_ok(
  $$ select public.member_has_category('20000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-000000000002', '2026-01') $$,
  '42501', 'permission denied for function member_has_category', 'or look at A''s categories');
reset role;

-- 7. Deleting the household, as the payer whose saves are held back above.
select pg_temp.act_as('c');
select lives_ok(
  $$ delete from public.households where id = '10000000-0000-0000-0000-00000000000a' $$,
  'a household still deletes');
select is(
  (select count(*)::int from public.expenses where household_id = '10000000-0000-0000-0000-00000000000a'),
  0, 'its spends included');

select * from finish();
rollback;
