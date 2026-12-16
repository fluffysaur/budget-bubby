# Atomic Miles Transfers & Piggy-Bank Smashes

Status: implemented (2026-12-16).

## Goal

Eliminate partial-write failure modes in miles pool transfers and piggy-bank smashes by moving multi-table mutations into atomic `SECURITY INVOKER` PostgreSQL RPCs.

## Evidence

- `src/services/supabase/miles.ts:291-358` (`logMilesTransfer`): deducts the source pool balance, creates or credits the target pool balance, and inserts the `miles_transfers` audit row as separate sequential client-side queries with no transaction or rollback. A mid-flight failure leaves miles balances permanently desynced.
- `src/services/supabase/piggy.ts:235-254` (`smashPiggyBank`): inserts a `savings_goals` row before updating `smashed_at` on the piggy bank. A failure on the second query creates an orphan savings goal while leaving the piggy bank un-smashed.

## Steps

1. **Add a timestamped Supabase migration (`YYYYMMDDHHMMSS_atomic_miles_and_piggy_rpcs.sql`).**
   - Define `log_miles_transfer_atomic(...)` as `SECURITY INVOKER`:
     - Validate ownership/household access via existing RLS (`SECURITY INVOKER` enforces all table RLS policies automatically).
     - Lock source (and target if existing) `miles_pools` rows (`FOR UPDATE`), verify sufficient balance, deduct source, create or credit target pool, and insert the `miles_transfers` record in a single transaction.
   - Define `smash_piggy_bank_atomic(...)` as `SECURITY INVOKER`:
     - Lock the target piggy bank row (`FOR UPDATE`), guard against double-smash (`smashed_at IS NULL`), insert the resulting `savings_goals` row, and set `smashed_at` (and `goal_id` link if applicable) on the piggy bank in a single transaction.
   - Grant `EXECUTE` to `authenticated`.

2. **Follow additive live-DB rollout rules (`docs/agent-workflow.md` §F).**
   - Ship the migration and verify locally before applying to the live DB; apply the migration on the live DB before cutting over client calls (or support the RPC cleanly once applied).

3. **Update Supabase service callers.**
   - Update `src/services/supabase/miles.ts` (`logMilesTransfer`) to call `supabase.rpc("log_miles_transfer_atomic", ...)` and map the returned payload to existing TypeScript return types.
   - Update `src/services/supabase/piggy.ts` (`smashPiggyBank`) to call `supabase.rpc("smash_piggy_bank_atomic", ...)` and return the created goal / updated piggy state.

4. **Keep mock parity.**
   - Verify `src/services/mock/miles.ts` and `src/services/mock/piggy.ts` maintain identical semantics and return shapes.

## Files touched

- `supabase/migrations/<timestamp>_atomic_miles_and_piggy_rpcs.sql`
- `src/services/supabase/miles.ts`
- `src/services/supabase/piggy.ts`
- Relevant service unit tests and SQL/RLS tests

## Risks

- **Live DB daily usage:** Both partners use the live DB daily; per `AGENTS.md`, schema/RPC changes must go through a migration file reviewed and applied by the user (never via MCP). Deploying client code calling a new RPC before the migration is applied would break those two flows until the SQL runs.
- **RLS enforcement inside RPC:** Both functions must remain `SECURITY INVOKER` (never `SECURITY DEFINER` without explicit `auth.uid()` / household checks) so household isolation and row-level policies cannot be bypassed.
- **Concurrent double-smash / double-transfer:** Using `SELECT ... FOR UPDATE` inside the transaction prevents race conditions on rapid double-taps.

## Test plan

- Local Supabase SQL tests:
  - Miles transfer rolls back completely if target pool update or `miles_transfers` insert fails (source balance unchanged).
  - Piggy-bank smash rolls back completely if `smashed_at` update fails, and rejects smashing an already-smashed piggy bank.
  - Cross-household caller is rejected by RLS (`SECURITY INVOKER`).
- Unit tests mocking `supabase.rpc` in `miles.ts` and `piggy.ts`.
- `npm run check` (lint, build, unit tests).
