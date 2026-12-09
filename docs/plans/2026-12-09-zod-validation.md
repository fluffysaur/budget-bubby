# Zod validation sweep

Decided in a grill session on 2026-12-09. Adopt Zod at every input boundary so bad data is caught at runtime, ahead of planned file imports, cross-field form rules and more external payloads.

## Decisions

- **Library:** full `zod` (v4), in the main bundle (~13 KB gzipped accepted). Not `zod/mini`.
- **Scope:** all form validation, bulk-add rows, `localStorage` reads that parse JSON, edge function request bodies, and future imports.
- **Out of scope:** Supabase query results. Keep the generated types. Zod there adds no security (RLS and `CHECK` constraints are the guard) and would turn live schema drift into broken screens.
- **Location:** `src/lib/schemas/`, one file per domain. Pure `.ts`, importable from `src/server/`.
- **Error copy:** lives in the schema (`z.number().positive("Add amount")`) and follows the copy rules in `docs/agent-ui-reference.md`.
- **capture-expense:** keep the control-char JSON repair, then a lenient schema. Optional fields use `.catch()` fallbacks so one bad field never drops a capture.
- **Stale `localStorage`:** a record that fails its schema is treated as absent (defaults). No versioned migrations.
- **Tests:** one unit test file per schema (valid, invalid, message). Existing unit and e2e tests must pass unchanged.
- **Delivery:** two PRs, below.

## Prerequisite (needs user approval)

- `npm install zod` (pin the current major). AGENTS.md forbids adding dependencies without asking.
- Edge functions need no import map change: `vite.functions.config.ts` bundles `src/server/` and its imports into `supabase/functions/_shared/dist/`, so Zod is inlined. Check with `npm run build:functions` that the output has no bare `zod` import.

## PR 1: Zod sweep (no visible change)

Branch `refactor/zod-validation` in worktree `../bb-zod-validation`, off `origin/main`.

### 1. Foundation

- `src/lib/schemas/shared.ts`: reusable pieces: `amountSchema` (positive, 2 dp), `currencySchema`, `dayOfMonthSchema` (1-31), `nonEmptyName(msg)`, `isoDateSchema`.
- `src/lib/schemas/issues.ts`: `toFieldErrors(result)` turns a `SafeParseResult` into `Record<field, string>`, and `firstIssue(errors, order)` returns the single message the modals show today. PR 2 uses `toFieldErrors` directly.
- `src/lib/schemas/storage.ts`: `readJson(key, schema, fallback)` does getItem, parse and `safeParse`, and returns `fallback` on any failure (and removes the bad key).

### 2. Forms (convert `if` chains in the submit handler to `schema.safeParse`, then `firstIssue`)

One schema file per domain, each with `*.test.ts`:

| Schema file | Forms |
|---|---|
| `recurring.ts` | `recurring/AddRecurringModal.tsx` |
| `accounts.ts` | `accounts/AddAccountModal.tsx`, `EditAccountModal.tsx`, `UpdateBalanceModal.tsx`, `MarkCardPaidModal.tsx`, `StatementPaidModal.tsx`, `SnapshotHistoryList.tsx` |
| `creditCards.ts` | `accounts/AddEditCreditCardModal.tsx` (7 rules, includes statement/due day cross-field) |
| `miles.ts` | `accounts/miles/AddEditMilesPoolModal.tsx`, `AddEditMilesGoalModal.tsx`, `LogMilesTransferModal.tsx`, `UpdateMilesBalancesModal.tsx` |
| `expenses.ts` | `expenses/ExpenseFormModal.tsx` |
| `budget.ts` | `budget/BudgetEditorModal.tsx` (allocation totals: cross-field) |
| `goals.ts` | `goals/AddEditGoalModal.tsx`, `roadmap/HaircutSettingsModal.tsx` |
| `piggy.ts` | `piggy/AddEditPiggyModal.tsx`, `DropCoinModal.tsx` |
| `categories.ts` | `categories/ManageCategoriesModal.tsx` |
| `bonus.ts` | `bonus/BonusFormModal.tsx` |

Before converting each form, read its whole submit path. The list came from grepping `setError`, and some calls report mutation failures, not validation: leave those alone. Also look for rules hidden in `disabled=` conditions on submit buttons and move them into the schema, keeping the button logic as `!schema.safeParse(form).success`.

Messages must match today's strings exactly, so existing tests and e2e assertions keep passing.

### 3. Bulk-add

- `src/lib/schemas/bulkAdd.ts`: row schema built with a factory `makeBulkRowSchema({ rateOverrides })` (the rate rule needs context). Blank rows stay skipped before parsing.
- `src/lib/bulkAddRows.ts`: `validateRow` becomes a thin wrapper that returns the same `RowErrors` shape, so `BulkRowCard`, `BulkRowLine`, `BulkRowTableRow` and `useBulkAddSubmit` don't change.

### 4. localStorage reads

Replace raw `JSON.parse` plus cast with `readJson(key, schema, fallback)`. Schemas go in `src/lib/schemas/storage/<name>.ts` or alongside in `storage.ts` if small:

- `src/lib/expenseFormDraft.ts`, `src/lib/currencyConverter.ts`, `src/lib/webauthnBiometrics.ts` (4 parse sites), `src/lib/notificationScheduler.ts`, `src/lib/homeAlerts.ts`, `src/lib/onboarding.ts`, `src/lib/piggyBank.ts`, `src/lib/haptics.ts`, `src/lib/soundEffects.ts`, `src/lib/bubby/storage.ts`, `src/hooks/useBubby.ts`
- `src/services/offlineSyncQueue.ts` (queued mutations: drop only invalid entries, keep valid ones), `src/services/localNotificationLog.ts`, `src/services/supabase/notifications.ts`
- Skip demo-only stores (`src/services/mock/*`, `src/services/inbox/mockInboxStore.ts`) unless trivial.

`webauthnBiometrics.ts:60` parses a WebAuthn `clientDataJSON` value, not storage. Give it its own schema, and on failure throw the same way it does today (treating it as absent would be wrong for an auth flow).

### 5. Edge functions

- `src/lib/schemas/capture.ts`: lenient body schema for `src/server/captureExpense.ts`. Fields: `raw_text`, `title`, `sender`, `app`, `currency`, `amount` (string or number, passed to the existing `parseCapturedAmount`), `merchant`, `occurred_at` / `timestamp`, `source`, `card`. Each optional field uses `.catch(undefined)`. Keep `escapeRawControlCharsInJsonStrings`, `resolveCapturedAt`, length caps and `cleanMerchant` as they are. The schema replaces only the `typeof` checks.
- `src/server/sendReminders.ts` / `supabase/functions/send-reminders/index.ts`: `{ dryRun?: boolean }` with `.catch({})`.
- The existing `captureExpense` tests are the contract: they must pass unmodified.

### 6. Docs

- `docs/agent-ui-reference.md`: add "Validation: schemas in `src/lib/schemas/`, messages in the schema, never hand-rolled `if` chains in forms".
- `AGENTS.md`: one line under Shared utils pointing to `src/lib/schemas/`.

### Gate

`npm run check`, `npm run test:e2e`, `npm run build:functions`. Compare the bundle size before and after (`vite build` output) and note the delta in the PR body. No screenshots: nothing visible changes.

## PR 2: per-field errors

Branch `feat/inline-field-errors`, after PR 1 merges.

- Read `docs/agent-ui-reference.md` first. Check whether `Input` / `Select` in `src/components/ui/` already accept an `error` prop; if not, add one there (`aria-invalid`, `aria-describedby`, small message under the field), never ad hoc per form.
- Each form keeps `fieldErrors` state from `toFieldErrors`. Show errors after submit is attempted, then clear each field's error as it is edited (the `visibleErrors` pattern bulk-add already uses).
- Remove the single top-of-modal validation `Alert` where every rule now maps to a field. Keep `Alert` for mutation failures.
- Cross-field rules (budget totals, card days) attach to the field the user would fix, set via the schema's `path`.
- Check every form at 360px with long values (memory: mockups-at-360px). Capture before/after demo screenshots for each form per `docs/agent-workflow.md` §G.
- Update e2e assertions that look for the old single message.

## Risks

- **Message drift in PR 1:** schema messages must match the old strings exactly. The unit tests assert them.
- **Silent behaviour change:** Zod's `number()` rejects `NaN` and `coerce` accepts `""` as 0. Parse form strings with the existing amount helpers, never `z.coerce.number()`.
- **Offline queue:** a too-strict schema would drop queued writes. Make it match exactly what the code enqueues today, and add a test that round-trips each queued mutation type.
