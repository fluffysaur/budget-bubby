-- Clean up direct piggy-spend columns/constraints now that smashing converts
-- a piggy bank into a SavingsGoal instead of spending directly from piggy_banks.

drop trigger if exists same_household on public.expenses;
create trigger same_household before insert or update on public.expenses
for each row execute function public.assert_same_household(
    'payer_id', 'household_members',
    'category_id', 'categories',
    'partner_category_id', 'categories',
    'goal_id', 'savings_goals');

drop index if exists public.idx_expenses_piggy;

alter table public.expenses
    drop column if exists piggy_id;

alter table public.piggy_coins
    drop constraint if exists piggy_coins_amount_nonzero;

alter table public.piggy_coins
    drop constraint if exists piggy_coins_amount_check;

alter table public.piggy_coins
    add constraint piggy_coins_amount_check check (amount > 0);
