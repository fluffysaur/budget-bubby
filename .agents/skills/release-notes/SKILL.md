---
name: release-notes
description: Use when drafting or updating What's New release notes for an upcoming release version or Release Please PR
---

# Release Notes

Draft and apply user-facing "What's new" entries in `src/data/releaseNotes.ts` for an upcoming release version, following `docs/agent-workflow.md` §I and `src/lib/__tests__/releaseNotes.test.ts`.

## Workflow

```mermaid
flowchart TD
    A[Start /release-notes] --> B[Detect Release PR or tag range]
    B --> C{On Release PR branch?}
    C -- No, clean tree --> D[Switch to Release PR branch]
    C -- No, dirty tree --> E[Ask user before switching]
    C -- Yes --> F[Gather feat/fix/perf changes]
    D --> F
    E --> F
    F --> G[Draft ReleaseNote entry & check <=120 chars]
    G --> H[Show draft & ask user confirmation]
    H --> I{Approved?}
    I -- No --> G
    I -- Yes --> J[Update src/data/releaseNotes.ts]
    J --> K[Run releaseNotes.test.ts & lint]
```

---

## Step 1: Detect Target Version & Branch

1. If the user passed a version or range (e.g. `/release-notes 0.8.1` or `/release-notes v0.8.0..HEAD`), use it.
2. Otherwise auto-detect the upcoming release:
   - Check for an open Release Please PR:
     ```bash
     gh pr list --head release-please--branches--main--components--budget-bubby --json number,title,headRefName,url
     ```
   - Check the current branch (`git branch --show-current`) and working tree (`git status --porcelain`).
   - If a Release PR branch exists and you are not on it:
     - If the working tree is clean, fetch and switch to it (`git fetch origin release-please--branches--main--components--budget-bubby && git checkout release-please--branches--main--components--budget-bubby`).
     - If the working tree is dirty, ask the user before stashing or switching.
   - If no Release PR exists, find the latest tag (`git describe --tags --abbrev=0`) and inspect `git log <last-tag>..HEAD --oneline`, then confirm the target SemVer version with the user.
3. Read `package.json` to confirm the target `version` (`X.Y.Z`, no leading `v`).
4. Check `src/data/releaseNotes.ts` to verify whether an entry for that version already exists.

---

## Step 2: Gather & Filter Changes

1. Inspect the Release PR's `CHANGELOG.md` diff or `git log <last-tag>..HEAD --oneline`:
   ```bash
   git show HEAD -- CHANGELOG.md
   # or, if not on a release-please commit:
   git log "$(git describe --tags --abbrev=0)"..HEAD --oneline
   ```
2. Keep only user-facing `feat`, `fix`, and `perf` changes. Inspect the underlying PR or commit diff when a commit subject is unclear.
3. Skip internal work (`chore`, `test`, `ci`, `docs`, `refactor`, `style`, lint/build tweaks).
4. If there are **no** user-facing changes, draft a silent release (`items: []`) so `releaseNotes.test.ts` passes without showing a popup.

---

## Step 3: Draft the `ReleaseNote` Entry

Read the top of `src/data/releaseNotes.ts` and `src/lib/releaseNotes.ts` to match existing tone, imports, and routes. Follow every invariant enforced by `src/lib/__tests__/releaseNotes.test.ts`:

| Field | Rule |
|---|---|
| `version` | Exact `"X.Y.Z"` matching `package.json` (no `v` prefix), newest first, unique |
| `date` | ISO date `"YYYY-MM-DD"` (today's date) |
| `headline` | Optional 2-3 word friendly title (omit for tiny/silent releases) |
| `items` | Array of `{ icon, tag, text, to? }`, or `[]` for silent releases |
| `icon` | Valid `lucide-react` icon (import only icons you use) |
| `tag` | `"new"` (new capability), `"better"` (improvement/perf), or `"fixed"` (bug fix) |
| `text` | One friendly plain-language sentence, **1 to 120 characters**, no internal jargon, no real names/balances/emails |
| `to` | Optional in-app route starting with `"/"` for "Try it" (e.g. `"/expenses"`, `"/goals"`) |

Order items `new` → `better` → `fixed`, combining closely related commits into one clear sentence when helpful.

---

## Step 4: Confirm Draft with User

Display the proposed TypeScript entry in chat (including the `text` character count for each item if near 120 chars) and ask the user to approve or edit it before modifying any file.

---

## Step 5: Apply & Verify

1. Once approved, insert the new `ReleaseNote` object at the top of `RELEASE_NOTES` in `src/data/releaseNotes.ts` (4-space indent, double quotes, semicolons, trailing commas).
2. Ensure all `lucide-react` imports in `src/data/releaseNotes.ts` are used (zero unused imports).
3. Run the targeted test and lint check:
   ```bash
   pnpm exec vitest run src/lib/__tests__/releaseNotes.test.ts && pnpm run lint
   ```
4. Leave changes uncommitted unless the user explicitly asks to commit or push (per `AGENTS.md`).
