-- Link piggy bank coin drops to expenses so each coin deducts from a budget category.
-- Nullable for backwards compatibility with existing coin rows.
-- ON DELETE CASCADE removes the coin if its linked expense is deleted.

alter table public.piggy_coins
    add column if not exists expense_id uuid references public.expenses(id) on delete cascade;

create index if not exists idx_piggy_coins_expense on public.piggy_coins(expense_id);

drop trigger if exists same_household on public.piggy_coins;
create trigger same_household before insert or update on public.piggy_coins
for each row execute function public.assert_same_household(
    'piggy_id', 'piggy_banks', 'member_id', 'household_members', 'expense_id', 'expenses');

