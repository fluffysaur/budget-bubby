-- pgTAP checks for archiving, restoring and deleting budget categories (#513).
-- Run with `supabase test db` against a LOCAL stack only (never the live DB).
-- Everything runs in a transaction and rolls back.

begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- Fixtures: Member A and partner P in one household, outsider B in another.
insert into auth.users (id, email, email_confirmed_at, aud, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@example.test', now(), 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c1', 'p@example.test', now(), 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b1', 'b@example.test', now(), 'authenticated', 'authenticated');

insert into public.households (id, name) values
  ('10000000-0000-0000-0000-00000000000a', 'HH A'),
  ('10000000-0000-0000-0000-00000000000b', 'HH B');

insert into public.household_members (id, household_id, user_id, display_name, email, role) values
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'Member A', 'a@example.test', 'member'),
  ('20000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c1', 'Member P', 'p@example.test', 'member'),
  ('20000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1', 'Member B', 'b@example.test', 'member');

-- This household's months, as the functions see them.
create temp table months as
  select public.household_month('10000000-0000-0000-0000-00000000000a') as this_month;
alter table months add column last_month text, add column next_month text, add column locked_month text;
update months set
  last_month = to_char((this_month || '-01')::date - interval '1 month', 'YYYY-MM'),
  next_month = to_char((this_month || '-01')::date + interval '1 month', 'YYYY-MM'),
  locked_month = to_char((this_month || '-01')::date + interval '2 months', 'YYYY-MM');
grant select on months to authenticated;

insert into public.categories (id, household_id, member_id, name, icon, color) values
  ('70000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', null, 'Food', 'tag', '#ffffff'),
  ('70000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-00000000000a', null, 'Fun', 'tag', '#ffffff'),
  ('70000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-00000000000a', null, 'Bills', 'tag', '#ffffff'),
  ('70000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-00000000000a', null, 'Buffer', 'tag', '#ffffff'),
  ('70000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000c', 'Pets', 'tag', '#ffffff'),
  ('70000000-0000-0000-0000-000000000006', '10000000-0000-0000-0000-00000000000a', null, 'New', 'tag', '#ffffff'),
  ('70000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-00000000000b', null, 'Food', 'tag', '#ffffff');

insert into public.base_budget_profiles (id, household_id, owner_id, gross_salary) values
  ('80000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000a', 5000),
  ('80000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-00000000000a', '20000000-0000-0000-0000-00000000000c', 5000);
insert into public.base_profile_allocations (profile_id, category_id, target_percentage) values
  ('80000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-000000000001', 0.3),
  ('80000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-000000000002', 0.2),
  ('80000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-000000000003', 0.2),
  ('80000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-000000000004', 0.3),
  ('80000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-000000000006', 0),
  ('80000000-0000-0000-0000-00000000000c', '70000000-0000-0000-0000-000000000002', 0.5),
  ('80000000-0000-0000-0000-00000000000c', '70000000-0000-0000-0000-000000000004', 0.5);

insert into public.monthly_budgets (id, household_id, owner_id, month, gross_salary, after_deductions, is_locked)
select v.id::uuid, '10000000-0000-0000-0000-00000000000a', v.owner::uuid, v.month, 5000, 4000, v.locked
  from months m, lateral (values
    ('90000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', m.last_month, false),
    ('90000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-00000000000a', m.this_month, false),
    ('90000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-00000000000a', m.next_month, false),
    ('90000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-00000000000a', m.locked_month, true),
    ('90000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-00000000000c', m.this_month, false)
  ) as v(id, owner, month, locked);
insert into public.monthly_budget_categories (monthly_budget_id, category_id, percentage, allocated_amount)
select b.id, c.id::uuid, c.share, c.share * 4000
  from public.monthly_budgets b, (values
    ('70000000-0000-0000-0000-000000000002', 0.2),
    ('70000000-0000-0000-0000-000000000003', 0.2),
    ('70000000-0000-0000-0000-000000000004', 0.6)
  ) as c(id, share)
 where b.household_id = '10000000-0000-0000-0000-00000000000a';

-- A used Fun last month and Bills this month. P's own Fun this month isn't A's.
insert into public.expenses (household_id, payer_id, category_id, date, item, amount, is_shared)
select '10000000-0000-0000-0000-00000000000a', v.payer::uuid, v.category::uuid, (v.month || '-02')::date, 'Demo', 10, v.shared
  from months m, lateral (values
    ('20000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-000000000002', m.last_month, false),
    ('20000000-0000-0000-0000-00000000000c', '70000000-0000-0000-0000-000000000002', m.this_month, false),
    ('20000000-0000-0000-0000-00000000000c', '70000000-0000-0000-0000-000000000003', m.this_month, true)
  ) as v(payer, category, month, shared);

insert into public.recurring_items (id, household_id, owner_id, type, name, amount, frequency, monthly_amortized_amount, due_day, category_id, end_date)
select v.id::uuid, '10000000-0000-0000-0000-00000000000a', v.owner::uuid, 'subscription', v.name, 20, 'monthly', 20, 5,
       '70000000-0000-0000-0000-000000000002', v.ends
  from months m, lateral (values
    ('a0000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', 'Own', null::date),
    ('a0000000-0000-0000-0000-000000000002', null, 'Joint', null),
    ('a0000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-00000000000c', 'Partner', null),
    ('a0000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-00000000000a', 'Ended', (m.last_month || '-20')::date)
  ) as v(id, owner, name, ends);
-- "Own" moved to Fun once before.
insert into public.recurring_past_categories (recurring_item_id, household_id, category_id, before_month) values
  ('a0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-000000000003', '2020-06');

-- Act as A.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","email":"a@example.test","role":"authenticated"}', true);

-- 1. Refusals.
select throws_ok(
  $$ select public.archive_category('70000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-00000000000a') $$,
  'P0001', 'buffer_category', 'Buffer can''t be archived');
select throws_ok(
  $$ select public.archive_category('70000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-00000000000a') $$,
  '42501', 'category_not_yours', 'nor a partner''s own category');
select throws_ok(
  $$ select public.archive_category('70000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-00000000000c') $$,
  '42501', 'not_own_member', 'nor for the partner');
select throws_ok(
  $$ select public.archive_category('70000000-0000-0000-0000-00000000000b', '20000000-0000-0000-0000-00000000000a') $$,
  'P0002', 'category_not_found', 'nor another household''s category');
select throws_ok(
  $$ select public.archive_category('70000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-00000000000a') $$,
  'P0001', 'replacement_required', 'running items need another category first');
select throws_ok(
  $$ select public.archive_category('70000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-000000000002') $$,
  'P0001', 'replacement_invalid', 'not the same one');
select throws_ok(
  $$ select public.archive_category('70000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-00000000000a', '70000000-0000-0000-0000-000000000005') $$,
  'P0001', 'replacement_invalid', 'and not the partner''s');
select throws_ok(
  $$ insert into public.category_archives (category_id, member_id, household_id, from_month)
     values ('70000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-00000000000a', '2026-01') $$,
  '42501', 'permission denied for table category_archives', 'archives can''t be written directly');
select is((select count(*)::int from public.category_archives), 0, 'nothing changed so far');

-- 2. Nothing spent this month: it leaves now.
select is(
  (select a.from_month from public.archive_category(
     '70000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-00000000000a',
     '70000000-0000-0000-0000-000000000001') a),
  (select this_month from months), 'Fun leaves this month');
select is(
  (select percentage from public.category_archives where category_id = '70000000-0000-0000-0000-000000000002'),
  0.2, 'the share it had is noted');
select results_eq(
  $$ select category_id::text, target_percentage::numeric(5, 2) from public.base_profile_allocations
      where profile_id = '80000000-0000-0000-0000-00000000000a' order by 1 $$,
  $$ values ('70000000-0000-0000-0000-000000000001'::text, 0.3::numeric(5, 2)),
            ('70000000-0000-0000-0000-000000000003', 0.2),
            ('70000000-0000-0000-0000-000000000004', 0.5),
            ('70000000-0000-0000-0000-000000000006', 0) $$,
  'the plan gives its share to Buffer');
select results_eq(
  $$ select right(b.id::text, 1), c.allocated_amount::int
       from public.monthly_budget_categories c
       join public.monthly_budgets b on b.id = c.monthly_budget_id
      where c.category_id = '70000000-0000-0000-0000-000000000002' order by 1 $$,
  $$ values ('1'::text, 800), ('4', 800), ('5', 800) $$,
  'last month, the locked month and the partner''s month keep it');
select results_eq(
  $$ select right(b.id::text, 1), c.allocated_amount::int
       from public.monthly_budget_categories c
       join public.monthly_budgets b on b.id = c.monthly_budget_id
      where c.category_id = '70000000-0000-0000-0000-000000000004' order by 1 $$,
  $$ values ('1'::text, 2400), ('2', 3200), ('3', 3200), ('4', 2400), ('5', 2400) $$,
  'Buffer takes the amount where it left');
select is(
  (select target_percentage::numeric(5, 2) from public.base_profile_allocations
    where profile_id = '80000000-0000-0000-0000-00000000000c' and category_id = '70000000-0000-0000-0000-000000000002'),
  0.5::numeric(5, 2), 'the partner''s plan is unchanged');

-- 3. Recurring items.
select results_eq(
  $$ select name, right(category_id::text, 1) from public.recurring_items order by name $$,
  $$ values ('Ended'::text, '2'::text), ('Joint', '2'), ('Own', '1'), ('Partner', '2') $$,
  'only A''s running item moves');
select results_eq(
  $$ select right(category_id::text, 1), before_month from public.recurring_past_categories order by before_month $$,
  $$ select * from (values ('3'::text, '2020-06'::text), ('2', (select this_month from months))) v $$,
  'past months keep what it was under, earlier changes included');
select lives_ok(
  $$ update public.recurring_items set category_id = '70000000-0000-0000-0000-000000000004'
      where id = 'a0000000-0000-0000-0000-000000000001' $$,
  'change it again this month');
select is((select count(*)::int from public.recurring_past_categories), 2,
  'a second change in a month adds nothing');

-- 4. Used this month: it leaves next month.
select is(
  (select a.from_month from public.archive_category(
     '70000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-00000000000a') a),
  (select next_month from months), 'a shared spend this month keeps Bills until next month');
select results_eq(
  $$ select right(b.id::text, 1)
       from public.monthly_budget_categories c
       join public.monthly_budgets b on b.id = c.monthly_budget_id
      where c.category_id = '70000000-0000-0000-0000-000000000003' order by 1 $$,
  $$ values ('1'::text), ('2'), ('4'), ('5') $$,
  'only next month loses its row');
select is(
  (select a.from_month from public.archive_category(
     '70000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-00000000000a') a),
  (select next_month from months), 'archiving again changes nothing');
select is((select count(*)::int from public.category_archives), 2, 'and adds nothing');

-- 5. Restore.
select lives_ok(
  $$ select public.restore_category('70000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-00000000000a') $$,
  'restore one that hasn''t started');
select is(
  (select count(*)::int from public.category_archives where category_id = '70000000-0000-0000-0000-000000000003'),
  0, 'leaves no trace');
reset role;
update public.category_archives set from_month = (select last_month from months);
set local role authenticated;
select lives_ok(
  $$ select public.restore_category('70000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-00000000000a') $$,
  'restore one from last month');
select is((select restored_month from public.category_archives), (select this_month from months),
  'keeps the months between');
select results_eq(
  $$ select right(b.id::text, 1), c.allocated_amount::int
       from public.monthly_budget_categories c
       join public.monthly_budgets b on b.id = c.monthly_budget_id
      where c.category_id = '70000000-0000-0000-0000-000000000002' order by 1 $$,
  $$ values ('1'::text, 800), ('2', 0), ('3', 0), ('4', 800), ('5', 800) $$,
  'and it is back at 0 from this month');

-- 6. Delete, only if never used.
select results_eq(
  $$ select id::text from public.unused_category_ids() as id $$,
  $$ values ('70000000-0000-0000-0000-000000000006'::text) $$,
  'only New was never used, its 0% row aside');
select throws_ok(
  $$ select public.delete_unused_category('70000000-0000-0000-0000-000000000002') $$,
  'P0001', 'category_in_use', 'a used one stays');
select throws_ok(
  $$ select public.delete_unused_category('70000000-0000-0000-0000-000000000004') $$,
  'P0001', 'buffer_category', 'Buffer stays');
select throws_ok(
  $$ select public.delete_unused_category('70000000-0000-0000-0000-000000000005') $$,
  '42501', 'category_not_yours', 'the partner''s stays');
select throws_ok(
  $$ delete from public.categories where id = '70000000-0000-0000-0000-000000000006' $$,
  '42501', 'permission denied for table categories', 'no deleting around the check');
select lives_ok(
  $$ select public.delete_unused_category('70000000-0000-0000-0000-000000000006') $$,
  'delete New');
select is(
  (select count(*)::int from public.categories where id = '70000000-0000-0000-0000-000000000006'),
  0, 'it is gone');

-- 7. Another household.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","email":"b@example.test","role":"authenticated"}', true);
select throws_ok(
  $$ select public.archive_category('70000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a') $$,
  '42501', 'not_own_member', 'an outsider can''t archive');
select throws_ok(
  $$ select public.restore_category('70000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-00000000000a') $$,
  '42501', 'not_own_member', 'or restore');
select throws_ok(
  $$ select public.delete_unused_category('70000000-0000-0000-0000-000000000005') $$,
  'P0002', 'category_not_found', 'or delete');
select is((select count(*)::int from public.category_archives), 0, 'or see archives');
reset role;

-- 8. Deleting the household isn't held back by any of this.
select lives_ok(
  $$ delete from public.households where id = '10000000-0000-0000-0000-00000000000a' $$,
  'a household still deletes');
select is((select count(*)::int from public.recurring_past_categories), 0, 'history included');

select * from finish();
rollback;
