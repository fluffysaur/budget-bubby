-- ==============================================================================
-- Link a spend to the recurring item it pays (#508)
--
--   1. expenses.recurring_item_id, recurring_due_on   what a spend pays for
--   2. merchant_rules.recurring_item_id               a shop's item, for Sort
--   3. same_household triggers                        cover both new references
--   4. Inbox functions                                carry the two new columns
--
-- Additive and re-runnable. The app hides linking until expenses has the new
-- columns. Nothing existing is linked, so no total changes on applying it.
-- ==============================================================================

-- 1 and 2. Columns ---------------------------------------------------------------
-- Deleting an item keeps its spends, as normal ones.
alter table public.expenses
    add column if not exists recurring_item_id uuid
        references public.recurring_items(id) on delete set null,
    -- The due date this pays. Fixed, even if the item's due day changes later.
    add column if not exists recurring_due_on date;

-- Goal spending comes out of savings, so it can't also pay a recurring item.
alter table public.expenses drop constraint if exists expenses_goal_or_recurring;
alter table public.expenses
    add constraint expenses_goal_or_recurring
    check (goal_id is null or recurring_item_id is null);

create index if not exists idx_expenses_recurring_item
    on public.expenses(recurring_item_id, recurring_due_on)
    where recurring_item_id is not null;

alter table public.merchant_rules
    add column if not exists recurring_item_id uuid
        references public.recurring_items(id) on delete set null;

-- 3. Household guard -------------------------------------------------------------
drop trigger if exists same_household on public.expenses;
create trigger same_household before insert or update on public.expenses
for each row execute function public.assert_same_household(
    'payer_id', 'household_members',
    'category_id', 'categories',
    'partner_category_id', 'categories',
    'goal_id', 'savings_goals',
    'recurring_item_id', 'recurring_items');

drop trigger if exists same_household on public.merchant_rules;
create trigger same_household before insert or update on public.merchant_rules
for each row execute function public.assert_same_household(
    'category_id', 'categories',
    'recurring_item_id', 'recurring_items');

-- A referenced row can't change household.
drop trigger if exists household_immutable on public.recurring_items;
create trigger household_immutable before update on public.recurring_items
for each row execute function public.forbid_household_change();

-- 4. Inbox functions -------------------------------------------------------------
-- Each is the same as in 20261230090000 except for the two new columns.
create or replace function public.expense_editable_fields(p_expense public.expenses)
returns jsonb
language sql
immutable
set search_path = public
as $$
    select jsonb_object_agg(key, value)
      from jsonb_each(to_jsonb(p_expense))
     where key in (
         'item', 'amount', 'date', 'time', 'category_id', 'payer_id',
         'remarks', 'tags', 'is_shared', 'split_ratio', 'partner_category_id',
         'goal_id', 'original_amount', 'original_currency', 'exchange_rate',
         'recurring_item_id', 'recurring_due_on'
     );
$$;
revoke all on function public.expense_editable_fields(public.expenses) from public, anon;
grant execute on function public.expense_editable_fields(public.expenses) to authenticated;

create or replace function public.confirm_inbox_item(p_item_id uuid, p_expense jsonb)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
    v_item inbox_items;
    v_expense expenses;
    v_payer uuid;
    v_date date;
    v_resolver uuid;
begin
    select * into v_item from inbox_items where id = p_item_id for update;
    if not found then
        raise exception 'inbox_item_not_found' using errcode = 'P0002';
    end if;
    if v_item.status = 'confirmed' then
        return v_item.expense_id;            -- replay-safe
    end if;
    if v_item.status <> 'pending' then
        raise exception 'inbox_item_resolved' using errcode = 'P0001';
    end if;

    v_payer := coalesce((p_expense->>'payer_id')::uuid, v_item.member_id);
    v_date  := coalesce((p_expense->>'date')::date,
                        (v_item.captured_at at time zone 'Asia/Singapore')::date);

    insert into expenses (
        household_id, payer_id, category_id, date, time, item, amount, remarks,
        is_shared, split_ratio, settled, tags, goal_id,
        original_amount, original_currency, exchange_rate,
        recurring_item_id, recurring_due_on
    ) values (
        v_item.household_id,
        v_payer,
        (p_expense->>'category_id')::uuid,
        v_date,
        coalesce((p_expense->>'time')::time,
                 (v_item.captured_at at time zone 'Asia/Singapore')::time),
        coalesce(nullif(p_expense->>'item', ''), v_item.merchant),
        (p_expense->>'amount')::numeric,          -- SGD, computed by the client
        nullif(p_expense->>'remarks', ''),
        coalesce((p_expense->>'is_shared')::boolean, false),
        coalesce((p_expense->>'split_ratio')::numeric, 0.5),
        false,
        coalesce(array(select jsonb_array_elements_text(p_expense->'tags')), '{}'),
        (p_expense->>'goal_id')::uuid,
        (p_expense->>'original_amount')::numeric,
        coalesce(p_expense->>'original_currency', 'SGD'),
        (p_expense->>'exchange_rate')::numeric,
        (p_expense->>'recurring_item_id')::uuid,
        (p_expense->>'recurring_due_on')::date
    ) returning * into v_expense;

    select id into v_resolver from household_members
     where user_id = auth.uid() and household_id = v_item.household_id;

    update inbox_items
       set status = 'confirmed', expense_id = v_expense.id,
           previous_state = jsonb_build_object(
               'action', 'create',
               'after', public.expense_editable_fields(v_expense)
           ),
           resolved_at = now(), resolved_by = v_resolver
     where id = p_item_id;

    -- Confirming counts as logging the purchase date (not today)
    insert into daily_checkins (household_id, member_id, checkin_date, type)
    values (v_item.household_id, v_payer, v_date, 'expense')
    on conflict (member_id, checkin_date) do nothing;

    return v_expense.id;
end;
$$;
revoke all on function public.confirm_inbox_item(uuid, jsonb) from public, anon;
grant execute on function public.confirm_inbox_item(uuid, jsonb) to authenticated;

create or replace function public.replace_logged_expense(
    p_item_id uuid,
    p_expense_id uuid,
    p_expense jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
    v_item inbox_items;
    v_old expenses;
    v_new expenses;
    v_resolver uuid;
    v_links boolean;
begin
    select * into v_item from inbox_items where id = p_item_id for update;
    if not found then
        raise exception 'inbox_item_not_found' using errcode = 'P0002';
    end if;
    if v_item.kind <> 'expense' then
        raise exception 'not_an_expense' using errcode = 'P0001';
    end if;
    if v_item.status = 'confirmed' and v_item.expense_id = p_expense_id then
        return v_item.expense_id;             -- replay-safe
    end if;
    if v_item.status <> 'pending' then
        raise exception 'inbox_item_resolved' using errcode = 'P0001';
    end if;

    select * into v_old from expenses
     where id = p_expense_id and household_id = v_item.household_id
     for update;
    if not found then
        raise exception 'expense_not_found' using errcode = 'P0002';
    end if;

    -- A goal-funded expense can't pay a recurring item
    v_links := v_old.goal_id is null
        and (p_expense->>'recurring_item_id') is not null;

    update expenses
       set item = coalesce(nullif(p_expense->>'item', ''), v_old.item),
           amount = coalesce((p_expense->>'amount')::numeric, v_old.amount),
           date = coalesce((p_expense->>'date')::date, v_old.date),
           time = coalesce((p_expense->>'time')::time, v_old.time),
           -- A goal-funded expense has no category
           category_id = case
               when v_old.goal_id is not null then v_old.category_id
               else coalesce((p_expense->>'category_id')::uuid, v_old.category_id)
           end,
           original_amount = (p_expense->>'original_amount')::numeric,
           original_currency = coalesce(p_expense->>'original_currency', 'SGD'),
           exchange_rate = (p_expense->>'exchange_rate')::numeric,
           -- Keeps its own link unless the capture brings one
           recurring_item_id = case when v_links
               then (p_expense->>'recurring_item_id')::uuid
               else v_old.recurring_item_id end,
           recurring_due_on = case when v_links
               then (p_expense->>'recurring_due_on')::date
               else v_old.recurring_due_on end
     where id = v_old.id
    returning * into v_new;

    -- A piggy bank coin mirrors the amount of the expense it came from
    update piggy_coins set amount = greatest(0.01, v_new.amount)
     where expense_id = v_old.id;

    select id into v_resolver from household_members
     where user_id = auth.uid() and household_id = v_item.household_id;

    update inbox_items
       set status = 'confirmed', expense_id = v_old.id,
           previous_state = jsonb_build_object(
               'action', 'replace',
               'expense', jsonb_build_object(
                   'item', v_old.item, 'amount', v_old.amount,
                   'date', v_old.date, 'time', v_old.time,
                   'category_id', v_old.category_id,
                   'original_amount', v_old.original_amount,
                   'original_currency', v_old.original_currency,
                   'exchange_rate', v_old.exchange_rate,
                   'recurring_item_id', v_old.recurring_item_id,
                   'recurring_due_on', v_old.recurring_due_on
               ),
               'after', jsonb_build_object(
                   'item', v_new.item, 'amount', v_new.amount,
                   'date', v_new.date, 'category_id', v_new.category_id
               )
           ),
           resolved_at = now(), resolved_by = v_resolver
     where id = p_item_id;

    return v_old.id;
end;
$$;
revoke all on function public.replace_logged_expense(uuid, uuid, jsonb) from public, anon;
grant execute on function public.replace_logged_expense(uuid, uuid, jsonb) to authenticated;

create or replace function public.undo_inbox_item(p_item_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
    v_item inbox_items;
    v_expense expenses;
    v_statement credit_card_statements;
    v_old jsonb;
    v_after jsonb;
begin
    select * into v_item from inbox_items where id = p_item_id for update;
    if not found then
        raise exception 'inbox_item_not_found' using errcode = 'P0002';
    end if;
    if v_item.status = 'pending' then
        return;                               -- replay-safe
    end if;

    if v_item.status = 'confirmed' and v_item.kind = 'card_payment' then
        -- Confirmed before this migration: the earlier values are unknown
        if v_item.previous_state is null then
            raise exception 'undo_unavailable' using errcode = 'P0001';
        end if;
        v_after := v_item.previous_state->'after';

        select * into v_statement from credit_card_statements
         where id = v_item.statement_id for update;
        if found then
            if v_statement.paid_at is distinct from (v_after->>'paid_at')::timestamptz
               or v_statement.amount_paid is distinct from (v_after->>'amount_paid')::numeric
               or v_statement.statement_amount is distinct from (v_after->>'statement_amount')::numeric then
                raise exception 'undo_changed_since' using errcode = 'P0001';
            end if;
            if (v_item.previous_state->>'created')::boolean then
                delete from credit_card_statements where id = v_statement.id;
            else
                update credit_card_statements
                   set is_paid = (v_item.previous_state->>'is_paid')::boolean,
                       paid_at = (v_item.previous_state->>'paid_at')::timestamptz,
                       amount_paid = (v_item.previous_state->>'amount_paid')::numeric
                 where id = v_statement.id;
            end if;
        end if;
    elsif v_item.status = 'confirmed' and v_item.expense_id is not null then
        select * into v_expense from expenses
         where id = v_item.expense_id for update;
        if found and v_item.previous_state->>'action' = 'replace' then
            v_old := v_item.previous_state->'expense';
            v_after := v_item.previous_state->'after';
            if v_expense.item is distinct from v_after->>'item'
               or v_expense.amount is distinct from (v_after->>'amount')::numeric
               or v_expense.date is distinct from (v_after->>'date')::date
               or v_expense.category_id is distinct from (v_after->>'category_id')::uuid then
                raise exception 'undo_changed_since' using errcode = 'P0001';
            end if;
            update expenses
               set item = v_old->>'item',
                   amount = (v_old->>'amount')::numeric,
                   date = (v_old->>'date')::date,
                   time = (v_old->>'time')::time,
                   category_id = (v_old->>'category_id')::uuid,
                   original_amount = (v_old->>'original_amount')::numeric,
                   original_currency = v_old->>'original_currency',
                   exchange_rate = (v_old->>'exchange_rate')::numeric,
                   -- Replaced before this migration: no link was recorded.
                   -- An item deleted since can't be linked again.
                   recurring_item_id = case when v_old ? 'recurring_item_id'
                       then (select r.id from recurring_items r
                              where r.id = (v_old->>'recurring_item_id')::uuid)
                       else v_expense.recurring_item_id end,
                   recurring_due_on = case when v_old ? 'recurring_due_on'
                       then (v_old->>'recurring_due_on')::date
                       else v_expense.recurring_due_on end
             where id = v_expense.id;
            update piggy_coins
               set amount = greatest(0.01, (v_old->>'amount')::numeric)
             where expense_id = v_expense.id;
        elsif found then
            if v_expense.settled
               or (v_item.previous_state is not null
                   -- Confirmed before this migration: no link was recorded
                   and jsonb_build_object(
                           'recurring_item_id', null,
                           'recurring_due_on', null
                       ) || (v_item.previous_state->'after') is distinct from
                       public.expense_editable_fields(v_expense)) then
                raise exception 'undo_changed_since' using errcode = 'P0001';
            end if;
            delete from expenses where id = v_expense.id;
        end if;
    end if;

    update inbox_items
       set status = 'pending', expense_id = null, card_id = null,
           statement_id = null, previous_state = null,
           resolved_at = null, resolved_by = null
     where id = p_item_id;
end;
$$;
revoke all on function public.undo_inbox_item(uuid) from public, anon;
grant execute on function public.undo_inbox_item(uuid) to authenticated;

-- Refresh PostgREST's schema cache so the new columns are visible.
notify pgrst, 'reload schema';
