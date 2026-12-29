-- ==============================================================================
-- "Paying a card?": switch a captured item between a spend and a card payment
--
--   1. inbox_items.captured_kind    what the alert was read as, never changed
--      inbox_items.kind             can now be corrected by its owner
--   2. merchant_rules               remembers the answer per payee:
--        action 'card_payment'      always a card payment
--        is_spend                   always a spend, so stop asking
--
-- The app switches `kind` just before it confirms, so confirm_inbox_item(),
-- confirm_card_payment() and undo_inbox_item() stay as they are. The check
-- inbox_card_payment_no_expense still stops a card payment from having an
-- expense.
--
-- Additive and re-runnable. Until it is applied the app doesn't ask, because it
-- reads a missing `captured_kind` as "not yet".
-- ==============================================================================

-- 1. Inbox items -----------------------------------------------------------------
alter table public.inbox_items
    add column if not exists captured_kind text;
update public.inbox_items set captured_kind = kind where captured_kind is null;

create or replace function public.set_captured_kind()
returns trigger
language plpgsql
set search_path = public
as $$
begin
    new.captured_kind := new.kind;
    return new;
end;
$$;
drop trigger if exists set_captured_kind on public.inbox_items;
create trigger set_captured_kind before insert on public.inbox_items
for each row execute function public.set_captured_kind();

grant update (kind) on public.inbox_items to authenticated;

-- 2. Remembered answers ------------------------------------------------------------
alter table public.merchant_rules
    add column if not exists is_spend boolean not null default false;

alter table public.merchant_rules drop constraint if exists merchant_rules_action_check;
alter table public.merchant_rules
    add constraint merchant_rules_action_check
    check (action in ('categorise', 'ignore', 'card_payment'));

alter table public.merchant_rules drop constraint if exists merchant_rule_category_required;
alter table public.merchant_rules
    add constraint merchant_rule_category_required
    check (action <> 'categorise' or category_id is not null);

-- Refresh PostgREST's schema cache so the new columns are visible.
notify pgrst, 'reload schema';
