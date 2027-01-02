-- ==============================================================================
-- Close accounts and credit cards without losing history (#512)
--
--   1. accounts.closed_at, credit_cards.closed_at   the day it was closed
--   2. close_account()                              close, and move what's left
--
-- A closed account keeps its snapshots, so past net worth stays the same. A
-- closed card keeps its statements, so an unpaid bill is still owed.
--
-- Additive and re-runnable. The app hides Close until the columns exist.
-- Nothing existing is closed, so no total changes on applying it.
-- ==============================================================================

-- 1. Columns ---------------------------------------------------------------------
alter table public.accounts add column if not exists closed_at date;
alter table public.credit_cards add column if not exists closed_at date;

-- A closed account is hidden from everyday lists, so it can't hold money that
-- still counts towards net worth.
alter table public.accounts drop constraint if exists accounts_closed_is_empty;
alter table public.accounts
    add constraint accounts_closed_is_empty
    check (closed_at is null or balance = 0);

alter table public.credit_cards drop constraint if exists credit_cards_closed_is_inactive;
alter table public.credit_cards
    add constraint credit_cards_closed_is_inactive
    check (closed_at is null or not is_active);

-- 2. Close an account ------------------------------------------------------------
-- In one step: takes the account to 0 with a snapshot for that day, adds what
-- was left to p_move_to (balance and that day's snapshot), and marks it closed.
-- p_move_to null means the money was spent, or is already in another balance.
--
-- p_closed_on is the caller's local date, so it may be a day either side of the
-- server's. No other date is accepted.
--
-- security invoker: RLS on accounts / account_snapshots limits both accounts to
-- the caller's household. Either member may close any of its accounts.
create or replace function public.close_account(
    p_account_id uuid,
    p_move_to uuid default null,
    p_closed_on date default current_date
)
returns public.accounts
language plpgsql
security invoker
set search_path = public
as $$
declare
    v_account public.accounts;
    v_target public.accounts;
    v_closed_on date;
    v_entry record;
begin
    if p_closed_on is null or abs(p_closed_on - current_date) > 1 then
        raise exception 'close_date_invalid' using errcode = '22023';
    end if;

    -- Always in the same order, so two closes can't block each other
    perform 1 from accounts
      where id in (p_account_id, p_move_to)
      order by id
        for update;

    select * into v_account from accounts where id = p_account_id;
    if not found then
        raise exception 'account_not_found' using errcode = 'P0002';
    end if;
    if v_account.closed_at is not null then
        raise exception 'account_closed' using errcode = 'P0001';
    end if;

    if p_move_to is not null then
        select * into v_target from accounts
         where id = p_move_to
           and id <> v_account.id
           and household_id = v_account.household_id
           and closed_at is null;
        if not found then
            raise exception 'move_target_invalid' using errcode = 'P0001';
        end if;
        if v_target.currency <> v_account.currency then
            raise exception 'move_target_currency' using errcode = 'P0001';
        end if;
    end if;

    -- The newest snapshot is the live balance, so never write behind it
    select greatest(p_closed_on, max(snapshot_date)) into v_closed_on
      from account_snapshots
     where account_id in (p_account_id, p_move_to);
    if v_closed_on > current_date + 1 then
        raise exception 'future_balance' using errcode = 'P0001';
    end if;

    -- One snapshot per account per day: update that day's row, else insert
    for v_entry in
        select t.account_id, t.balance
          from (values
              (v_account.id, 0::numeric),
              (v_target.id, v_target.balance + v_account.balance)
          ) as t(account_id, balance)
         where t.account_id = v_account.id
            or (t.account_id is not null and v_account.balance <> 0)
    loop
        update account_snapshots
           set balance = v_entry.balance
         where account_id = v_entry.account_id
           and snapshot_date = v_closed_on;
        if not found then
            insert into account_snapshots
                (account_id, household_id, balance, snapshot_date)
            values
                (v_entry.account_id, v_account.household_id, v_entry.balance, v_closed_on);
        end if;
    end loop;

    if v_target.id is not null and v_account.balance <> 0 then
        update accounts
           set balance = balance + v_account.balance, updated_at = now()
         where id = v_target.id;
    end if;

    update accounts
       set balance = 0, closed_at = v_closed_on, updated_at = now()
     where id = v_account.id
    returning * into v_account;

    return v_account;
end;
$$;

revoke all on function public.close_account(uuid, uuid, date) from public, anon;
grant execute on function public.close_account(uuid, uuid, date) to authenticated;

-- PostgREST picks up the new columns and function
notify pgrst, 'reload schema';
