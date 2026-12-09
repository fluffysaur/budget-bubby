-- Household goals can be split unevenly between members (#390).
-- member_splits maps member id -> whole percent (sums to 100); null = even split.
-- Individual goals (owner_id set) keep it null.
alter table public.savings_goals
  add column if not exists member_splits jsonb default null;
