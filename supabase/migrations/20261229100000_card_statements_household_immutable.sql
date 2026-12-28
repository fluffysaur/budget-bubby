-- A credit card statement cannot change household (#426).
--
-- inbox_items.statement_id (20261229090000) made credit_card_statements a
-- referenced table, so it needs the same guard as the other referenced tables
-- in 20261126120000_same_household_refs.sql.
--
-- Safe for the live app: no column or data changes, and re-runnable.
drop trigger if exists household_immutable on public.credit_card_statements;
create trigger household_immutable before update on public.credit_card_statements
for each row execute function public.forbid_household_change();
