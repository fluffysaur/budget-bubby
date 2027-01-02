-- ==============================================================================
-- Sort your half of shared spends into your own category (#514)
--
--   1. household_members.shared_sort_since    only spends logged from then on are asked about
--   2. expenses.partner_category_origin       who set My Category
--   3. shared_category_rules                  "Always use Fun for Hobbies", per member
--   4. trigger set_partner_category           fills in remembered choices, keeps your choice
--   5. sort_shared_half, set_shared_category_rule      what Sort calls
--
-- Needs 20270104090000_category_archives.sql first. Additive and re-runnable:
-- no existing spend changes on applying it, and running it again doesn't move
-- shared_sort_since. The app hides these cards until that column exists.
--
-- "My Category" is expenses.partner_category_id: where a shared spend counts
-- for the member who didn't pay.
-- ==============================================================================

do $$
begin
    if to_regclass('public.category_archives') is null then
        raise exception 'Apply 20270104090000_category_archives.sql first';
    end if;
end;
$$;

-- 1. From when to ask ------------------------------------------------------------
-- Today's members get the time this runs, later ones the time they join.
alter table public.household_members
    add column if not exists shared_sort_since timestamptz not null default now();

-- An invited member's row exists before they sign in, so joining is the moment
-- it is linked to them.
create or replace function public.start_shared_sort()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.shared_sort_since := now();
    return new;
end;
$$;
revoke all on function public.start_shared_sort() from public, anon, authenticated;

drop trigger if exists start_shared_sort on public.household_members;
create trigger start_shared_sort before update of user_id on public.household_members
for each row when (old.user_id is null and new.user_id is not null)
execute function public.start_shared_sort();

-- 2. Who set My Category -----------------------------------------------------------
-- 'member': the member it belongs to. 'rule': their remembered choice.
-- Null: the payer, or set before this. Only the trigger below writes it.
alter table public.expenses
    add column if not exists partner_category_origin text
        check (partner_category_origin in ('member', 'rule'));

-- 3. Remembered choices ------------------------------------------------------------
create table if not exists public.shared_category_rules (
    member_id uuid not null references public.household_members(id) on delete cascade,
    source_category_id uuid not null references public.categories(id) on delete cascade,
    category_id uuid not null references public.categories(id) on delete cascade,
    household_id uuid not null references public.households(id) on delete cascade,
    updated_at timestamptz not null default now(),
    primary key (member_id, source_category_id)
);

create index if not exists idx_shared_category_rules_household_id
    on public.shared_category_rules(household_id);
create index if not exists idx_shared_category_rules_source_category_id
    on public.shared_category_rules(source_category_id);
create index if not exists idx_shared_category_rules_category_id
    on public.shared_category_rules(category_id);

alter table public.shared_category_rules enable row level security;
drop policy if exists "Own rules" on public.shared_category_rules;
create policy "Own rules" on public.shared_category_rules for all
using (
    auth.uid() is not null
    and public.is_household_member(household_id)
    and public.is_own_member(member_id)
)
with check (
    auth.uid() is not null
    and public.is_household_member(household_id)
    and public.is_own_member(member_id)
);

-- Added and changed only by set_shared_category_rule, which checks the categories.
revoke all on public.shared_category_rules from anon, authenticated;
grant select, delete on public.shared_category_rules to authenticated;

drop trigger if exists same_household on public.shared_category_rules;
create trigger same_household before insert or update on public.shared_category_rules
for each row execute function public.assert_same_household(
    'member_id', 'household_members',
    'source_category_id', 'categories',
    'category_id', 'categories');

-- 4. Filling in and keeping My Category --------------------------------------------
-- True when the member has the category in that month ('YYYY-MM'): shared or
-- their own, and not archived by them. Same as hasCategory in
-- src/lib/inbox/yourHalf.ts.
create or replace function public.member_has_category(
    p_member_id uuid,
    p_category_id uuid,
    p_month text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
          from public.categories c
          join public.household_members m
            on m.id = p_member_id and m.household_id = c.household_id
         where c.id = p_category_id
           and (c.member_id is null or c.member_id = m.id)
           and not exists (
                select 1 from public.category_archives a
                 where a.category_id = c.id
                   and a.member_id = m.id
                   and a.from_month <= p_month
                   and (a.restored_month is null or p_month < a.restored_month)));
$$;
revoke all on function public.member_has_category(uuid, uuid, text) from public, anon, authenticated;

-- Runs on every write, so it also covers bulk adds, Sort, auto-logged and
-- offline spends, and apps still open on the old version. Same as
-- resolvePartnerCategory in src/lib/inbox/yourHalf.ts.
create or replace function public.set_partner_category()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_actor_id uuid;
    v_month text;
    v_may_fill boolean := true;
begin
    -- Nobody else's half: not shared, or paid from a goal.
    if new.is_shared is not true or new.goal_id is not null then
        new.partner_category_id := null;
        new.partner_category_origin := null;
        return new;
    end if;

    -- Null for the server and the SQL editor.
    select m.id into v_actor_id
      from public.household_members m
     where m.user_id = auth.uid() and m.household_id = new.household_id;

    if tg_op = 'INSERT' then
        new.partner_category_origin := case
            when new.partner_category_id is not null and v_actor_id <> new.payer_id
            then 'member' end;
    else
        -- The payer's screen can be older than your choice, so their save never
        -- replaces it. A category being deleted still clears it.
        if old.partner_category_origin is not null
            and new.partner_category_id is distinct from old.partner_category_id
            and v_actor_id = new.payer_id
            and new.payer_id = old.payer_id
            and exists (select 1 from public.categories c where c.id = old.partner_category_id) then
            new.partner_category_id := old.partner_category_id;
        end if;

        if new.partner_category_id is distinct from old.partner_category_id then
            new.partner_category_origin := case
                when new.partner_category_id is not null and v_actor_id <> new.payer_id
                then 'member' end;
        elsif old.partner_category_origin is not null and new.payer_id <> old.payer_id
            or old.partner_category_origin = 'rule' and new.category_id is distinct from old.category_id then
            -- Whoever chose it pays now, or the rule was for another category.
            new.partner_category_id := null;
            new.partner_category_origin := null;
        else
            new.partner_category_origin := old.partner_category_origin;
        end if;

        -- Not on other edits: undoing a choice has to leave it unsorted.
        v_may_fill := new.category_id is distinct from old.category_id
            or new.payer_id <> old.payer_id
            or old.is_shared is not true
            or old.goal_id is not null;
    end if;

    -- Their remembered choice, only where Sort would ask them.
    if new.partner_category_id is null and v_may_fill then
        v_month := to_char(new.date, 'YYYY-MM');
        select r.category_id, 'rule'
          into new.partner_category_id, new.partner_category_origin
          from public.shared_category_rules r
         where r.household_id = new.household_id
           and r.source_category_id = new.category_id
           and r.member_id <> new.payer_id
           and not public.member_has_category(r.member_id, r.source_category_id, v_month)
           and public.member_has_category(r.member_id, r.category_id, v_month)
         limit 1;
    end if;
    return new;
end;
$$;
revoke all on function public.set_partner_category() from public, anon, authenticated;

-- Triggers run by name: after same_household has checked what was sent.
drop trigger if exists set_partner_category on public.expenses;
create trigger set_partner_category
before insert or update of
    payer_id, category_id, is_shared, goal_id, partner_category_id, partner_category_origin
on public.expenses
for each row execute function public.set_partner_category();

-- 5. What Sort calls ---------------------------------------------------------------
-- Security definer, so each checks that the member is the signed-in user.
-- Problems are raised as short codes the app turns into words
-- (src/lib/inbox/yourHalf.ts).

-- Files your half under one of your categories (Buffer for "Keep in Buffer"),
-- or null to leave it unsorted again. Changes nothing else on the spend.
create or replace function public.sort_shared_half(
    p_expense_id uuid,
    p_member_id uuid,
    p_category_id uuid default null
)
returns public.expenses
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_expense public.expenses;
begin
    if not public.is_own_member(p_member_id) then
        raise exception 'not_own_member' using errcode = '42501';
    end if;

    select e.* into v_expense
      from public.expenses e
      join public.household_members m
        on m.id = p_member_id and m.household_id = e.household_id
     where e.id = p_expense_id
       for update of e;
    if not found then
        raise exception 'expense_not_found' using errcode = 'P0002';
    end if;
    if v_expense.is_shared is not true
        or v_expense.goal_id is not null
        or v_expense.payer_id = p_member_id then
        raise exception 'no_half_to_sort' using errcode = 'P0001';
    end if;
    if p_category_id is not null
        and not public.member_has_category(
            p_member_id, p_category_id, to_char(v_expense.date, 'YYYY-MM')) then
        raise exception 'category_not_yours' using errcode = 'P0001';
    end if;

    update public.expenses e
       set partner_category_id = p_category_id
     where e.id = v_expense.id
    returning * into v_expense;
    return v_expense;
end;
$$;
revoke all on function public.sort_shared_half(uuid, uuid, uuid) from public, anon;
grant execute on function public.sort_shared_half(uuid, uuid, uuid) to authenticated;

-- Remembers a category for later spends, and sorts the ones still waiting in
-- the same category. Returns the ids of those, so they can be undone.
create or replace function public.set_shared_category_rule(
    p_member_id uuid,
    p_source_category_id uuid,
    p_category_id uuid
)
returns setof uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_member public.household_members;
begin
    select * into v_member
      from public.household_members m
     where m.id = p_member_id and m.user_id = auth.uid();
    if not found then
        raise exception 'not_own_member' using errcode = '42501';
    end if;
    if not exists (
        select 1 from public.categories c
         where c.id = p_source_category_id and c.household_id = v_member.household_id
    ) then
        raise exception 'category_not_found' using errcode = 'P0002';
    end if;
    if p_category_id = p_source_category_id
        or not public.member_has_category(
            p_member_id, p_category_id, public.household_month(v_member.household_id))
        or exists (
            select 1 from public.category_archives a
             where a.category_id = p_category_id
               and a.member_id = p_member_id
               and a.restored_month is null
        ) then
        raise exception 'category_not_yours' using errcode = 'P0001';
    end if;

    insert into public.shared_category_rules
        (member_id, source_category_id, category_id, household_id)
    values (p_member_id, p_source_category_id, p_category_id, v_member.household_id)
    on conflict (member_id, source_category_id) do update
        set category_id = excluded.category_id, updated_at = now();

    return query
    update public.expenses e
       set partner_category_id = p_category_id
     where e.household_id = v_member.household_id
       and e.category_id = p_source_category_id
       and e.is_shared
       and e.payer_id <> p_member_id
       and e.goal_id is null
       and e.partner_category_id is null
       and e.created_at >= v_member.shared_sort_since
       and not public.member_has_category(p_member_id, e.category_id, to_char(e.date, 'YYYY-MM'))
       and public.member_has_category(p_member_id, p_category_id, to_char(e.date, 'YYYY-MM'))
    returning e.id;
end;
$$;
revoke all on function public.set_shared_category_rule(uuid, uuid, uuid) from public, anon;
grant execute on function public.set_shared_category_rule(uuid, uuid, uuid) to authenticated;

-- A remembered choice doesn't count as using a category, like a remembered
-- shop: deleting a never-used category removes it. A spend's My Category does
-- count (category_was_used already checks it).

-- Refresh PostgREST's schema cache so the new column and functions are visible.
notify pgrst, 'reload schema';
