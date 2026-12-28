-- Allocation percentages kept 4 decimals (0.01% steps), so a typed amount could
-- come back up to S$0.25 off on a S$5,000 budget (#434). 8 decimals keeps cents exact.
-- Widening only: existing values are unchanged and the app works before and after.
alter table public.base_profile_allocations
    alter column target_percentage type numeric(9, 8);

alter table public.monthly_budget_categories
    alter column percentage type numeric(9, 8);
