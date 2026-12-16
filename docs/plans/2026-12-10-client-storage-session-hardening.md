# Client Storage & Session Hardening

Status: implemented (2026-12-16).

## Goal

Ensure third-party BYOK AI keys, OAuth PKCE verifiers, and persisted financial query caches are never left behind in plaintext `localStorage` after sign-out or session expiration.

## Evidence

- `src/services/ai/providers/index.ts:37-39,210-230`: persists provider API keys under `budget_bubby_ai_key_<provider>` in `localStorage`.
- `src/services/ai/openrouterAuth.ts:16,171-172`: stores the OpenRouter PKCE verifier in `localStorage`.
- `src/services/ai/providers/anthropic.ts:26`: enables `anthropic-dangerous-direct-browser-access: true` for direct browser requests using client-held keys.
- `src/lib/queryPersistence.ts:16-19,105-175`: persists the full TanStack Query cache (accounts, balances, expenses, goals) to `localStorage` for 24 hours.
- `src/context/AuthContext.tsx:99-144,265-284`: `clearPersistedQueryCache()` runs only when `onAuthStateChange` fires `event === "SIGNED_OUT"` (lines 129-131), not when `getSession()` returns `null` or a session expires silently without `SIGNED_OUT`, and `signOut` (lines 265-284) never clears AI keys or PKCE state.

## Steps

1. **Clear AI provider keys & PKCE state on sign-out and unauthenticated boot.**
   - Extract a shared helper (e.g., `clearClientAuthSensitiveStorage()` or via existing AI provider storage helpers) that removes all `budget_bubby_ai_key_*` keys and any OpenRouter PKCE state.
   - Invoke it inside `AuthContext` `signOut()` and on `SIGNED_OUT` / `null` session detection during initial `getSession()` hydration (when not in demo/mock mode).

2. **Clear persisted TanStack Query cache on expired or missing sessions.**
   - In `AuthContext.tsx`, when `supabase.auth.getSession()` resolves with `session === null` (or when token refresh fails and transitions to unauthenticated), call `clearPersistedQueryCache()` immediately rather than waiting for an explicit `SIGNED_OUT` event or 24-hour TTL expiry.
   - Ensure mock/demo mode (`isMockMode`) does not wipe demo caches unnecessarily if demo mode uses separate keys or intentionally persists offline demo state.

3. **Move short-lived PKCE verifier to `sessionStorage`.**
   - Update `src/services/ai/openrouterAuth.ts` to store the OAuth PKCE code verifier in `sessionStorage` instead of `localStorage` so it does not survive tab/browser closure and is scoped to the active browsing session.

4. **Session-only option / documentation for BYOK AI keys.**
   - Review whether BYOK AI keys should default to `sessionStorage` (with an optional explicit opt-in for `localStorage` persistence on personal devices) and document the client-side key risk alongside `anthropic-dangerous-direct-browser-access: true`.

## Files touched

- `src/context/AuthContext.tsx`
- `src/lib/queryPersistence.ts`
- `src/services/ai/providers/index.ts`
- `src/services/ai/openrouterAuth.ts`
- `src/services/ai/providers/anthropic.ts` (documentation/comment if needed)
- Unit tests for `AuthContext`, `queryPersistence`, and `openrouterAuth`

## Risks

- **Offline UX while signed in vs expired session:** While offline with a valid local Supabase session (even if access token is past `expires_at` and waiting to refresh once online), clearing the query cache prematurely could blank offline views. Distinguish "no session at all (`session === null`)" and explicit `SIGNED_OUT` / invalid refresh token from temporary network offline state.
- **UX friction on explicit sign-out:** Clearing BYOK AI keys on sign-out means a user who signs out and back in will need to re-enter their AI key (unless an explicit opt-in or session-scoped storage policy is chosen).

## Test plan

- Unit test `AuthContext`:
  - `getSession()` returning `null` in Supabase mode invokes `clearPersistedQueryCache()` and clears AI key/PKCE storage.
  - `signOut()` clears persisted query cache, `budget_bubby_ai_key_*` entries, and PKCE state.
- Unit test `openrouterAuth`: PKCE verifier is written to and read/removed from `sessionStorage`, not `localStorage`.
- Run `npm run check` (lint, build, unit tests).
