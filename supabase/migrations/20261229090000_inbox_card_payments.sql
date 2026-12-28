-- ==============================================================================
-- Credit card bill payments in the capture Inbox (#426)
--
--   1. inbox_items.kind ('expense' | 'card_payment'), card_id, statement_id
--   2. same-household checks for the two new references
--   3. confirm_card_payment(): atomic confirm (statement paid + resolve)
--
-- A card payment is never spend: confirming it marks a credit card statement
-- paid (or part-paid via amount_paid) and never creates an expense. The check
-- constraint below also stops confirm_inbox_item() from attaching an expense to
-- a card payment.
--
-- Additive and re-runnable. Run before `npm run deploy:functions`: the new
-- capture-expense function writes `kind`. Until then the app reads a missing
-- `kind` as 'expense'.
-- ==============================================================================

-- 1. Columns ---------------------------------------------------------------------
alter table public.inbox_items
    add column if not exists kind text not null default 'expense',
    add column if not exists card_id uuid references public.credit_cards(id) on delete set null,
    add column if not exists statement_id uuid references public.credit_card_statements(id) on delete set null;

alter table public.inbox_items drop constraint if exists inbox_items_kind_check;
alter table public.inbox_items
    add constraint inbox_items_kind_check check (kind in ('expense', 'card_payment'));

alter table public.inbox_items drop constraint if exists inbox_card_payment_no_expense;
alter table public.inbox_items
    add constraint inbox_card_payment_no_expense
    check (kind = 'expense' or expense_id is null);

grant update (status, resolved_at, resolved_by, expense_id, card_id, statement_id)
    on public.inbox_items to authenticated;

-- 2. Same-household references (see 20261126120000_same_household_refs.sql) ------
drop trigger if exists same_household on public.inbox_items;
create trigger same_household before insert or update on public.inbox_items
for each row execute function public.assert_same_household(
    'member_id', 'household_members',
    'resolved_by', 'household_members',
    'suggested_category_id', 'categories',
    'expense_id', 'expenses',
    'likely_duplicate_of', 'expenses',
    'token_id', 'capture_tokens',
    'card_id', 'credit_cards',
    'statement_id', 'credit_card_statements');

-- 3. Atomic, idempotent confirm ------------------------------------------------
-- security invoker: RLS on inbox_items / credit_cards / credit_card_statements
-- still applies.
--
-- Pass p_statement_id to pay an existing unpaid or part-paid statement, or p_new_month
-- ('YYYY-MM') and p_new_due_date to create one for the payment amount.
-- Less than what is still owed -> part-paid (amount_paid, added to any earlier
-- part payment). A null amount_paid means paid in full. The rest of an
-- overpayment is not carried to the next statement.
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
    v_statement_id uuid;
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
         where id = v_statement.id;
        v_statement_id := v_statement.id;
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
        ) returning id into v_statement_id;
    end if;

    select id into v_resolver from household_members
     where user_id = auth.uid() and household_id = v_item.household_id;

    update inbox_items
       set status = 'confirmed', card_id = v_card.id,
           statement_id = v_statement_id,
           resolved_at = now(), resolved_by = v_resolver
     where id = p_item_id;

    return v_statement_id;
end;
$$;
revoke all on function public.confirm_card_payment(uuid, uuid, uuid, text, date) from public, anon;
grant execute on function public.confirm_card_payment(uuid, uuid, uuid, text, date) to authenticated;

-- Refresh PostgREST's schema cache so the new columns and function are visible.
notify pgrst, 'reload schema';
