-- ==============================================================================
-- Archive budget categories, keeping past months unchanged (#513)
--
--   1. category_archives             the months a member doesn't use a category
--   2. recurring_past_categories     what a recurring item was under before
--   3. archive_category, restore_category      one member, in one transaction
--   4. unused_category_ids, delete_unused_category
--
-- Additive and re-runnable: no existing row changes on applying it. The app
-- hides archiving until the tables exist. From then on a category can only be
-- deleted through delete_unused_category; an app still open on the old version
-- gets an error instead of deleting past budgets.
-- ==============================================================================

-- 1. Archives --------------------------------------------------------------------
-- A member is without the category from from_month until restored_month. Kept
-- after a restore, so the months in between don't change either.
create table if not exists public.category_archives (
    category_id uuid not null references public.categories(id) on delete cascade,
    member_id uuid not null references public.household_members(id) on delete cascade,
    household_id uuid not null references public.households(id) on delete cascade,
    from_month text not null check (from_month ~ '^\d{4}-\d{2}$'),
    restored_month text check (restored_month ~ '^\d{4}-\d{2}$' and restored_month > from_month),
    -- Its share of the plan before, for earlier months without a saved budget
    percentage numeric(9, 8) not null default 0,
    created_at timestamptz not null default now(),
    primary key (category_id, member_id, from_month)
);

create unique index if not exists idx_category_archives_active
    on public.category_archives(category_id, member_id)
    where restored_month is null;
create index if not exists idx_category_archives_household_id
    on public.category_archives(household_id);
create index if not exists idx_category_archives_member_id
    on public.category_archives(member_id);

alter table public.category_archives enable row level security;
drop policy if exists "Allow household read" on public.category_archives;
create policy "Allow household read" on public.category_archives for select
using (auth.uid() is not null and public.is_household_member(household_id));

-- Written only by the functions below, which check whose category it is.
revoke all on public.category_archives from anon, authenticated;
grant select on public.category_archives to authenticated;
grant select on public.category_archives to service_role;

drop trigger if exists same_household on public.category_archives;
create trigger same_household before insert or update on public.category_archives
for each row execute function public.assert_same_household(
    'category_id', 'categories',
    'member_id', 'household_members');

-- 2. Past categories of recurring items ------------------------------------------
-- The item was under category_id in the months before before_month, back to the
-- previous row. Null is uncategorised.
create table if not exists public.recurring_past_categories (
    recurring_item_id uuid not null references public.recurring_items(id) on delete cascade,
    household_id uuid not null references public.households(id) on delete cascade,
    category_id uuid references public.categories(id) on delete cascade,
    before_month text not null check (before_month ~ '^\d{4}-\d{2}$'),
    created_at timestamptz not null default now(),
    primary key (recurring_item_id, before_month)
);

create index if not exists idx_recurring_past_categories_household_id
    on public.recurring_past_categories(household_id);
create index if not exists idx_recurring_past_categories_category_id
    on public.recurring_past_categories(category_id);

alter table public.recurring_past_categories enable row level security;
drop policy if exists "Allow household read" on public.recurring_past_categories;
create policy "Allow household read" on public.recurring_past_categories for select
using (auth.uid() is not null and public.is_household_member(household_id));

revoke all on public.recurring_past_categories from anon, authenticated;
grant select on public.recurring_past_categories to authenticated;
grant select on public.recurring_past_categories to service_role;

drop trigger if exists same_household on public.recurring_past_categories;
create trigger same_household before insert or update on public.recurring_past_categories
for each row execute function public.assert_same_household(
    'recurring_item_id', 'recurring_items',
    'category_id', 'categories');

-- The household's current month, 'YYYY-MM'. Reads timezone through jsonb, so it
-- also works where that column isn't there yet.
create or replace function public.household_month(p_household_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
    select to_char(
               now() at time zone coalesce(nullif(to_jsonb(h) ->> 'timezone', ''), 'Asia/Singapore'),
               'YYYY-MM')
      from public.households h
     where h.id = p_household_id;
$$;
revoke all on function public.household_month(uuid) from public, anon, authenticated;

-- Changing an item's category keeps the old one for the months before this one,
-- or before the month archive_category sets.
create or replace function public.keep_past_recurring_category()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_from text;
begin
    -- "on delete set null", not a choice: the category, or the whole household,
    -- is being deleted. Nothing to keep, and a new row would block it.
    if old.category_id is not null
        and not exists (select 1 from public.categories c where c.id = old.category_id) then
        return null;
    end if;

    v_from := coalesce(
        nullif(current_setting('budget_bubby.category_from_month', true), ''),
        public.household_month(new.household_id));
    if v_from is null then
        return null;
    end if;

    -- A later row already says what these months had.
    insert into public.recurring_past_categories
        (recurring_item_id, household_id, category_id, before_month)
    select new.id, new.household_id, old.category_id, v_from
     where not exists (
        select 1 from public.recurring_past_categories p
         where p.recurring_item_id = new.id and p.before_month >= v_from);
    return null;
end;
$$;
revoke all on function public.keep_past_recurring_category() from public, anon, authenticated;

drop trigger if exists keep_past_category on public.recurring_items;
create trigger keep_past_category after update of category_id on public.recurring_items
for each row when (old.category_id is distinct from new.category_id)
execute function public.keep_past_recurring_category();

-- 3. Archive and restore ---------------------------------------------------------
-- Security definer because nobody may write the two tables directly, so each
-- checks that the member is the signed-in user. Problems are raised as short
-- codes the app turns into words (src/lib/categoryArchivePlan.ts).

-- Locks the category, if this signed-in member may archive it.
create or replace function public.own_category_for_update(p_category_id uuid, p_member_id uuid)
returns public.categories
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_household_id uuid;
    v_category public.categories;
begin
    select hm.household_id into v_household_id
      from public.household_members hm
     where hm.id = p_member_id and hm.user_id = auth.uid();
    if not found then
        raise exception 'not_own_member' using errcode = '42501';
    end if;

    select * into v_category
      from public.categories c
     where c.id = p_category_id and c.household_id = v_household_id
       for update;
    if not found then
        raise exception 'category_not_found' using errcode = 'P0002';
    end if;
    if v_category.member_id is not null and v_category.member_id <> p_member_id then
        raise exception 'category_not_yours' using errcode = '42501';
    end if;
    return v_category;
end;
$$;
revoke all on function public.own_category_for_update(uuid, uuid) from public, anon, authenticated;

create or replace function public.archive_category(
    p_category_id uuid,
    p_member_id uuid,
    p_replacement_id uuid default null
)
returns public.category_archives
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_category public.categories;
    v_archive public.category_archives;
    v_buffer_id uuid;
    v_month text;
    v_month_start date;
    v_from text;
    v_profile_id uuid;
    v_share numeric;
begin
    select * into v_category
      from public.own_category_for_update(p_category_id, p_member_id);

    select * into v_archive
      from public.category_archives a
     where a.category_id = v_category.id
       and a.member_id = p_member_id
       and a.restored_month is null;
    if found then
        return v_archive;                    -- replay-safe
    end if;

    if lower(btrim(v_category.name)) = 'buffer' then
        raise exception 'buffer_category' using errcode = 'P0001';
    end if;

    select c.id into v_buffer_id
      from public.categories c
     where c.household_id = v_category.household_id
       and lower(btrim(c.name)) = 'buffer'
       and (c.member_id is null or c.member_id = p_member_id)
     order by c.member_id nulls last
     limit 1;
    if v_buffer_id is null then
        raise exception 'buffer_missing' using errcode = 'P0001';
    end if;

    -- This month if they have nothing in it, else next month.
    v_month := public.household_month(v_category.household_id);
    v_month_start := (v_month || '-01')::date;
    v_from := v_month;
    if exists (
        select 1 from public.expenses e
         where e.household_id = v_category.household_id
           and e.date >= v_month_start
           and e.date < v_month_start + interval '1 month'
           and ((e.payer_id = p_member_id and e.category_id = v_category.id)
                or (e.is_shared and e.payer_id <> p_member_id
                    and coalesce(e.partner_category_id, e.category_id) = v_category.id))
    ) or exists (
        select 1 from public.monthly_budgets b
         where b.owner_id = p_member_id and b.month = v_month and b.is_locked
    ) then
        v_from := to_char(v_month_start + interval '1 month', 'YYYY-MM');
    end if;

    -- Their own running items move first. Joint and partner items stay.
    if exists (
        select 1 from public.recurring_items r
         where r.owner_id = p_member_id
           and r.category_id = v_category.id
           and r.type not in ('insurance', 'tax')
           and (r.end_date is null or to_char(r.end_date, 'YYYY-MM') >= v_from)
    ) then
        if p_replacement_id is null then
            raise exception 'replacement_required' using errcode = 'P0001';
        end if;
        if not exists (
            select 1 from public.categories c
             where c.id = p_replacement_id
               and c.id <> v_category.id
               and c.household_id = v_category.household_id
               and (c.member_id is null or c.member_id = p_member_id)
               and not exists (
                    select 1 from public.category_archives a
                     where a.category_id = c.id
                       and a.member_id = p_member_id
                       and a.restored_month is null)
        ) then
            raise exception 'replacement_invalid' using errcode = 'P0001';
        end if;
        perform set_config('budget_bubby.category_from_month', v_from, true);
        update public.recurring_items r
           set category_id = p_replacement_id
         where r.owner_id = p_member_id
           and r.category_id = v_category.id
           and r.type not in ('insurance', 'tax')
           and (r.end_date is null or to_char(r.end_date, 'YYYY-MM') >= v_from);
        perform set_config('budget_bubby.category_from_month', '', true);
    end if;

    -- The plan drops it right away and Buffer takes its share.
    select p.id into v_profile_id
      from public.base_budget_profiles p
     where p.household_id = v_category.household_id and p.owner_id = p_member_id;
    delete from public.base_profile_allocations a
     where a.profile_id = v_profile_id and a.category_id = v_category.id
    returning a.target_percentage into v_share;
    v_share := coalesce(v_share, 0);
    if v_share > 0 then
        insert into public.base_profile_allocations as a
            (profile_id, category_id, target_percentage)
        values (v_profile_id, v_buffer_id, v_share)
        on conflict (profile_id, category_id) do update
            set target_percentage = a.target_percentage + excluded.target_percentage;
    end if;

    -- So do the saved months it is out of. Earlier and locked months stay.
    with moved as (
        delete from public.monthly_budget_categories c
         using public.monthly_budgets b
         where c.monthly_budget_id = b.id
           and c.category_id = v_category.id
           and b.owner_id = p_member_id
           and b.month >= v_from
           and not b.is_locked
        returning c.monthly_budget_id, c.percentage, c.allocated_amount
    )
    insert into public.monthly_budget_categories as c
        (monthly_budget_id, category_id, percentage, allocated_amount)
    select m.monthly_budget_id, v_buffer_id, m.percentage, m.allocated_amount
      from moved m
     where m.percentage <> 0 or m.allocated_amount <> 0
    on conflict (monthly_budget_id, category_id) do update
        set percentage = c.percentage + excluded.percentage,
            allocated_amount = c.allocated_amount + excluded.allocated_amount;

    insert into public.category_archives
        (category_id, member_id, household_id, from_month, percentage)
    values (v_category.id, p_member_id, v_category.household_id, v_from, v_share)
    returning * into v_archive;
    return v_archive;
end;
$$;
revoke all on function public.archive_category(uuid, uuid, uuid) from public, anon;
grant execute on function public.archive_category(uuid, uuid, uuid) to authenticated;

-- Back from this month on, at 0%. Recurring items stay where they moved.
create or replace function public.restore_category(p_category_id uuid, p_member_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_category public.categories;
    v_month text;
begin
    select * into v_category
      from public.own_category_for_update(p_category_id, p_member_id);
    v_month := public.household_month(v_category.household_id);

    delete from public.category_archives a
     where a.category_id = v_category.id
       and a.member_id = p_member_id
       and a.restored_month is null
       and a.from_month >= v_month;
    if not found then
        update public.category_archives a
           set restored_month = v_month
         where a.category_id = v_category.id
           and a.member_id = p_member_id
           and a.restored_month is null;
        if not found then
            return;                          -- replay-safe
        end if;
    end if;

    -- Only where there is a plan: one row on its own would pass for one.
    insert into public.base_profile_allocations (profile_id, category_id, target_percentage)
    select p.id, v_category.id, 0
      from public.base_budget_profiles p
     where p.household_id = v_category.household_id
       and p.owner_id = p_member_id
       and exists (select 1 from public.base_profile_allocations a where a.profile_id = p.id)
    on conflict (profile_id, category_id) do nothing;

    insert into public.monthly_budget_categories
        (monthly_budget_id, category_id, percentage, allocated_amount)
    select b.id, v_category.id, 0, 0
      from public.monthly_budgets b
     where b.owner_id = p_member_id
       and b.month >= v_month
       and not b.is_locked
       and exists (select 1 from public.monthly_budget_categories c where c.monthly_budget_id = b.id)
    on conflict (monthly_budget_id, category_id) do nothing;
end;
$$;
revoke all on function public.restore_category(uuid, uuid) from public, anon;
grant execute on function public.restore_category(uuid, uuid) to authenticated;

-- 4. Delete, only if never used --------------------------------------------------
-- By either member. Rows at 0 don't count: every saved plan writes one for each
-- category. Remembered shops and inbox guesses don't count either.
create or replace function public.category_was_used(p_category_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (select 1 from public.expenses e
                    where e.category_id = p_category_id
                       or e.partner_category_id = p_category_id)
        or exists (select 1 from public.recurring_items r
                    where r.category_id = p_category_id)
        or exists (select 1 from public.recurring_past_categories p
                    where p.category_id = p_category_id)
        or exists (select 1 from public.base_profile_allocations a
                    where a.category_id = p_category_id and a.target_percentage <> 0)
        or exists (select 1 from public.monthly_budget_categories c
                    where c.category_id = p_category_id
                      and (c.percentage <> 0 or c.allocated_amount <> 0))
        or exists (select 1 from public.category_archives a
                    where a.category_id = p_category_id and a.percentage <> 0);
$$;
revoke all on function public.category_was_used(uuid) from public, anon, authenticated;

create or replace function public.unused_category_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
    select c.id
      from public.categories c
     where public.is_household_member(c.household_id)
       and (c.member_id is null or public.is_own_member(c.member_id))
       and lower(btrim(c.name)) <> 'buffer'
       and not public.category_was_used(c.id);
$$;
revoke all on function public.unused_category_ids() from public, anon;
grant execute on function public.unused_category_ids() to authenticated;

create or replace function public.delete_unused_category(p_category_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_category public.categories;
begin
    -- The lock also holds back a new spend in this category until this is done.
    select * into v_category
      from public.categories c
     where c.id = p_category_id and public.is_household_member(c.household_id)
       for update;
    if not found then
        raise exception 'category_not_found' using errcode = 'P0002';
    end if;
    if v_category.member_id is not null and not public.is_own_member(v_category.member_id) then
        raise exception 'category_not_yours' using errcode = '42501';
    end if;
    if lower(btrim(v_category.name)) = 'buffer' then
        raise exception 'buffer_category' using errcode = 'P0001';
    end if;
    if public.category_was_used(v_category.id) then
        raise exception 'category_in_use' using errcode = 'P0001';
    end if;
    delete from public.categories c where c.id = v_category.id;
end;
$$;
revoke all on function public.delete_unused_category(uuid) from public, anon;
grant execute on function public.delete_unused_category(uuid) to authenticated;

-- The function is the only way to delete one. Deleting a household still
-- removes its categories: cascades don't use the caller's privileges.
revoke delete on public.categories from anon, authenticated;
