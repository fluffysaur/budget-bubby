-- Support piggy bank withdrawals/spends and smash-to-buffer reallocations:
-- 1) Allow negative amounts on piggy_coins (amount <> 0) for withdrawals and Buffer shifts.
-- 2) Link spend expenses back to their funding piggy via expenses.piggy_id.

alter table public.piggy_coins
    drop constraint if exists piggy_coins_amount_check;

alter table public.piggy_coins
    add constraint piggy_coins_amount_nonzero check (amount <> 0);

alter table public.expenses
    add column if not exists piggy_id uuid references public.piggy_banks(id) on delete set null;

create index if not exists idx_expenses_piggy on public.expenses(piggy_id);

drop trigger if exists same_household on public.expenses;
create trigger same_household before insert or update on public.expenses
for each row execute function public.assert_same_household(
    'payer_id', 'household_members',
    'category_id', 'categories',
    'partner_category_id', 'categories',
    'goal_id', 'savings_goals',
    'piggy_id', 'piggy_banks');
