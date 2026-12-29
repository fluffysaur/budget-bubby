-- ==============================================================================
-- Undo and duplicate choices in the capture Inbox
--
--   1. inbox_items.duplicate_dismissed   "Keep both" was chosen, stop flagging it
--      inbox_items.previous_state        what a confirm overwrote, for undo
--   2. confirm_inbox_item()              also records the expense it wrote
--   3. confirm_card_payment()            also records the statement's earlier state
--   4. replace_logged_expense()          "Keep new": update the logged expense
--   5. undo_inbox_item()                 reverse a confirm, atomically
--
-- Additive and re-runnable. Until it is applied the app offers Undo for
-- discards only, because it reads a missing `duplicate_dismissed` as "not yet".
--
-- Undo never reverses the daily check-in or the remembered merchant category.
-- ==============================================================================

-- 1. Columns ---------------------------------------------------------------------
alter table public.inbox_items
    add column if not exists duplicate_dismissed boolean not null default false,
    -- {"action": "create" | "card_payment" | "replace", ...}. Null on a
    -- purchase confirmed before this migration.
    add column if not exists previous_state jsonb;

grant update (duplicate_dismissed, previous_state)
    on public.inbox_items to authenticated;

-- 2. Purchase confirm, now undoable -----------------------------------------------
-- Everything a person can edit on an expense, so undo can tell if they did.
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
         'goal_id', 'original_amount', 'original_currency', 'exchange_rate'
     );
$$;
revoke all on function public.expense_editable_fields(public.expenses) from public, anon;
grant execute on function public.expense_editable_fields(public.expenses) to authenticated;

-- Same as 20261107110000 except for `previous_state`.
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
        original_amount, original_currency, exchange_rate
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
        (p_expense->>'exchange_rate')::numeric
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

-- 3. Card payment confirm, now undoable ------------------------------------------
-- Same as 20261229090000 except for `previous_state`.
create or replace function public.confirm_card_payment(
    p_item_id uuid,
    p_card_id uuid,
    p_statement_id uuid default null,
    p_new_month text default null,
    p_new_due_date date default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
    v_item inbox_items;
    v_card credit_cards;
    v_statement credit_card_statements;
    v_after credit_card_statements;
    v_previous jsonb;
    v_paid numeric;
    v_resolver uuid;
begin
    select * into v_item from inbox_items where id = p_item_id for update;
    if not found then
        raise exception 'inbox_item_not_found' using errcode = 'P0002';
    end if;
    if v_item.kind <> 'card_payment' then
        raise exception 'not_a_card_payment' using errcode = 'P0001';
    end if;
    if v_item.status = 'confirmed' then
        return v_item.statement_id;           -- replay-safe
    end if;
    if v_item.status <> 'pending' then
        raise exception 'inbox_item_resolved' using errcode = 'P0001';
    end if;
    if v_item.currency <> 'SGD' then
        raise exception 'card_payment_currency' using errcode = 'P0001';
    end if;

    select * into v_card from credit_cards
     where id = p_card_id and household_id = v_item.household_id;
    if not found then
        raise exception 'card_not_found' using errcode = 'P0002';
    end if;

    if p_statement_id is not null then
        select * into v_statement from credit_card_statements
         where id = p_statement_id and card_id = v_card.id
         for update;
        if not found then
            raise exception 'statement_not_found' using errcode = 'P0002';
        end if;
        -- Part-paid statements have is_paid set and an amount_paid.
        if v_statement.is_paid and v_statement.amount_paid is null then
            raise exception 'statement_already_paid' using errcode = 'P0001';
        end if;

        v_paid := coalesce(v_statement.amount_paid, 0) + v_item.amount;

        update credit_card_statements
           set is_paid = true,
               paid_at = now(),
               amount_paid = case
                   when v_paid < v_statement.statement_amount then v_paid
                   else null
               end
         where id = v_statement.id
        returning * into v_after;

        v_previous := jsonb_build_object(
            'action', 'card_payment',
            'created', false,
            'is_paid', v_statement.is_paid,
            'paid_at', v_statement.paid_at,
            'amount_paid', v_statement.amount_paid
        );
    else
        if p_new_month is null or p_new_month !~ '^\d{4}-(0[1-9]|1[0-2])$'
           or p_new_due_date is null then
            raise exception 'statement_required' using errcode = 'P0001';
        end if;

        insert into credit_card_statements (
            card_id, household_id, month, statement_amount, due_date,
            is_paid, paid_at, amount_paid
        ) values (
            v_card.id, v_item.household_id, p_new_month, v_item.amount,
            p_new_due_date, true, now(), null
        ) returning * into v_after;

        v_previous := jsonb_build_object(
            'action', 'card_payment', 'created', true
        );
    end if;

    -- What this confirm wrote, so undo can tell if the statement changed since.
    v_previous := v_previous || jsonb_build_object(
        'after', jsonb_build_object(
            'statement_amount', v_after.statement_amount,
            'paid_at', v_after.paid_at,
            'amount_paid', v_after.amount_paid
        )
    );

    select id into v_resolver from household_members
     where user_id = auth.uid() and household_id = v_item.household_id;

    update inbox_items
       set status = 'confirmed', card_id = v_card.id,
           statement_id = v_after.id, previous_state = v_previous,
           resolved_at = now(), resolved_by = v_resolver
     where id = p_item_id;

    return v_after.id;
end;
$$;
revoke all on function public.confirm_card_payment(uuid, uuid, uuid, text, date) from public, anon;
grant execute on function public.confirm_card_payment(uuid, uuid, uuid, text, date) to authenticated;

-- 4. "Keep new" ------------------------------------------------------------------
-- The capture duplicates an expense someone typed in. Writes the capture's
-- name, amount, date, time and category onto that expense. Notes, tags, split,
-- payer and settled status stay. Nothing is created or deleted.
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
           exchange_rate = (p_expense->>'exchange_rate')::numeric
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
                   'exchange_rate', v_old.exchange_rate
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

-- 5. Undo ------------------------------------------------------------------------
-- Puts a resolved item back to pending and reverses what its confirm wrote:
--   purchase      -> deletes the expense the confirm created
--   "Keep new"    -> restores the logged expense's earlier values
--   card payment  -> restores the statement, or deletes the one it created
-- Refuses when someone changed or settled the row since, rather than
-- overwriting their edit.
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
                   exchange_rate = (v_old->>'exchange_rate')::numeric
             where id = v_expense.id;
            update piggy_coins
               set amount = greatest(0.01, (v_old->>'amount')::numeric)
             where expense_id = v_expense.id;
        elsif found then
            if v_expense.settled
               or (v_item.previous_state is not null
                   and v_item.previous_state->'after' is distinct from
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

-- Refresh PostgREST's schema cache so the new columns and functions are visible.
notify pgrst, 'reload schema';
