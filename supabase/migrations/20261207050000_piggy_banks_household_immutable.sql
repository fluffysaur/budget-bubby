-- piggy_banks is referenced by piggy_coins.piggy_id, so its household_id must be
-- immutable like every other referenced table (see 20261126120000_same_household_refs).
drop trigger if exists household_immutable on public.piggy_banks;
create trigger household_immutable before update on public.piggy_banks
for each row execute function public.forbid_household_change();
