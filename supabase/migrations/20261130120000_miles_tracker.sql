-- Miles Tracker, Transfer Log, and Miles Redemption Goals (#327, #329).
--
-- Safe for the live app: new tables only. Builds without them degrade
-- gracefully via isMissingRelationError() until this migration is applied.

create table if not exists public.miles_pools (
    id uuid primary key default gen_random_uuid(),
    household_id uuid not null references public.households(id) on delete cascade,
    owner_id uuid not null references public.household_members(id) on delete cascade,
    name text not null,
    kind text not null check (kind in ('bank_points', 'airline')),
    preset_key text,
    airline_code text,
    unit_label text not null default 'points',
    balance numeric not null default 0 check (balance >= 0),
    conversion_rules jsonb not null default '[]'::jsonb,
    never_expires boolean not null default false,
    next_expiry_date date,
    expiring_points numeric check (expiring_points is null or expiring_points >= 0),
    notes text,
    sort_order integer,
    updated_at timestamptz not null default now(),
    created_at timestamptz not null default now()
);

create index if not exists idx_miles_pools_household_owner
    on public.miles_pools(household_id, owner_id);

alter table public.miles_pools enable row level security;

drop policy if exists "Allow household access" on public.miles_pools;
create policy "Allow household access" on public.miles_pools for all
using (auth.uid() is not null and public.is_household_member(household_id))
with check (auth.uid() is not null and public.is_household_member(household_id));

drop trigger if exists same_household on public.miles_pools;
create trigger same_household before insert or update on public.miles_pools
for each row execute function public.assert_same_household('owner_id', 'household_members');

drop trigger if exists household_immutable on public.miles_pools;
create trigger household_immutable before update on public.miles_pools
for each row execute function public.forbid_household_change();

create table if not exists public.miles_transfers (
    id uuid primary key default gen_random_uuid(),
    household_id uuid not null references public.households(id) on delete cascade,
    source_pool_id uuid not null references public.miles_pools(id) on delete cascade,
    target_pool_id uuid references public.miles_pools(id) on delete set null,
    target_airline text not null,
    points_spent numeric not null check (points_spent > 0),
    miles_received numeric not null check (miles_received > 0),
    fee_sgd numeric not null default 0 check (fee_sgd >= 0),
    transferred_at date not null default current_date,
    notes text,
    created_at timestamptz not null default now()
);

create index if not exists idx_miles_transfers_source_pool
    on public.miles_transfers(source_pool_id);
create index if not exists idx_miles_transfers_target_pool
    on public.miles_transfers(target_pool_id);

alter table public.miles_transfers enable row level security;

drop policy if exists "Allow household access" on public.miles_transfers;
create policy "Allow household access" on public.miles_transfers for all
using (auth.uid() is not null and public.is_household_member(household_id))
with check (auth.uid() is not null and public.is_household_member(household_id));

drop trigger if exists same_household on public.miles_transfers;
create trigger same_household before insert or update on public.miles_transfers
for each row execute function public.assert_same_household(
    'source_pool_id', 'miles_pools',
    'target_pool_id', 'miles_pools'
);

create table if not exists public.miles_goals (
    id uuid primary key default gen_random_uuid(),
    household_id uuid not null references public.households(id) on delete cascade,
    owner_id uuid references public.household_members(id) on delete set null,
    name text not null,
    target_airline text not null,
    target_miles numeric not null check (target_miles > 0),
    target_date date,
    notes text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists idx_miles_goals_owner
    on public.miles_goals(owner_id);

alter table public.miles_goals enable row level security;

drop policy if exists "Allow household access" on public.miles_goals;
create policy "Allow household access" on public.miles_goals for all
using (auth.uid() is not null and public.is_household_member(household_id))
with check (auth.uid() is not null and public.is_household_member(household_id));

drop trigger if exists same_household on public.miles_goals;
create trigger same_household before insert or update on public.miles_goals
for each row execute function public.assert_same_household('owner_id', 'household_members');
