-- Bubby snack collection, shared by the household.
--
-- Until now each device kept its own snacks in localStorage (bb_bubby_v2), so
-- partners' collections drifted apart. One row per household per week; the
-- welcome snack from hatching uses week = 'onboarding'.
--
-- Safe for the live app: a new table only. Builds without it keep using
-- localStorage, and newer builds fall back to localStorage until this is
-- applied, then upload each device's local snacks (duplicates are ignored).

create table if not exists public.bubby_snacks (
    id uuid primary key default gen_random_uuid(),
    household_id uuid not null references public.households(id) on delete cascade,
    snack_id text not null,
    -- Monday (YYYY-MM-DD) of the week it was earned, or 'onboarding'
    week text not null,
    -- SGT date it was earned; null for snacks from before this table
    earned_at date,
    -- Ids of the quests that earned it; empty for older snacks
    quests text[] not null default '{}',
    -- Member whose device awarded it; null for older snacks
    earned_by uuid references public.household_members(id) on delete set null,
    created_at timestamptz not null default now(),
    constraint bubby_snacks_household_week unique (household_id, week)
);

create index if not exists idx_bubby_snacks_earned_by on public.bubby_snacks(earned_by);

alter table public.bubby_snacks enable row level security;

drop policy if exists "Allow household access" on public.bubby_snacks;
create policy "Allow household access" on public.bubby_snacks for all
using (
    auth.uid() is not null
    and public.is_household_member(household_id)
)
with check (
    auth.uid() is not null
    and public.is_household_member(household_id)
);

-- earned_by must be a member of the same household (#272)
drop trigger if exists same_household on public.bubby_snacks;
create trigger same_household before insert or update on public.bubby_snacks
for each row execute function public.assert_same_household('earned_by', 'household_members');
