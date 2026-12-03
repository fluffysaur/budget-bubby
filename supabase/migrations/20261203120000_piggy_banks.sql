-- Additive migration for Piggy Bank savings jars (#361).
-- Owner-only adding and smashing is enforced in the app, not by these policies.

create table if not exists public.piggy_banks (
    id uuid primary key default gen_random_uuid(),
    household_id uuid not null references public.households(id) on delete cascade,
    -- null = shared with the household
    owner_id uuid references public.household_members(id) on delete cascade,
    name text not null check (char_length(name) between 1 and 40),
    target_amount numeric(14, 2) not null check (target_amount > 0),
    smashed_at timestamptz,
    smashed_by uuid references public.household_members(id) on delete set null,
    created_at timestamptz not null default now()
);

create table if not exists public.piggy_coins (
    id uuid primary key default gen_random_uuid(),
    household_id uuid not null references public.households(id) on delete cascade,
    piggy_id uuid not null references public.piggy_banks(id) on delete cascade,
    member_id uuid references public.household_members(id) on delete set null,
    amount numeric(14, 2) not null check (amount > 0),
    note text check (char_length(note) <= 80),
    created_at timestamptz not null default now()
);

create index if not exists idx_piggy_banks_household on public.piggy_banks(household_id);
create index if not exists idx_piggy_banks_owner on public.piggy_banks(owner_id);
create index if not exists idx_piggy_banks_smashed_by on public.piggy_banks(smashed_by);
create index if not exists idx_piggy_coins_household on public.piggy_coins(household_id);
create index if not exists idx_piggy_coins_piggy on public.piggy_coins(piggy_id);
create index if not exists idx_piggy_coins_member on public.piggy_coins(member_id);

alter table public.piggy_banks enable row level security;
alter table public.piggy_coins enable row level security;

drop policy if exists "Allow household access" on public.piggy_banks;
create policy "Allow household access" on public.piggy_banks for all
using (auth.uid() is not null and public.is_household_member(household_id))
with check (auth.uid() is not null and public.is_household_member(household_id));

drop policy if exists "Allow household access" on public.piggy_coins;
create policy "Allow household access" on public.piggy_coins for all
using (auth.uid() is not null and public.is_household_member(household_id))
with check (auth.uid() is not null and public.is_household_member(household_id));

grant select, insert, update, delete on public.piggy_banks, public.piggy_coins to authenticated;

drop trigger if exists same_household on public.piggy_banks;
create trigger same_household before insert or update on public.piggy_banks
for each row execute function public.assert_same_household(
    'owner_id', 'household_members', 'smashed_by', 'household_members');

drop trigger if exists same_household on public.piggy_coins;
create trigger same_household before insert or update on public.piggy_coins
for each row execute function public.assert_same_household(
    'piggy_id', 'piggy_banks', 'member_id', 'household_members');
