-- Allocation funding nudge (#317).
-- Additive only: the app treats missing columns as their defaults, so the
-- deployed frontend keeps working before and after this runs.

-- Allocation categories the funding nudge checks. Savings is covered by the
-- "Sweep the surplus" quest, so it starts untracked.
alter table categories
    add column if not exists track_funding boolean not null default true;
update categories set track_funding = false where name ilike '%saving%';

-- Per-member toggle and timing: nudge payday + offset days, then a final
-- nudge 3 days before month end while allocations are still unfunded.
alter table notification_preferences
    add column if not exists allocation_funding_alerts boolean not null default true,
    add column if not exists payday_day integer not null default 15
        check (payday_day between 1 and 31),
    add column if not exists funding_nudge_offset_days integer not null default 3
        check (funding_nudge_offset_days between 0 and 14);
