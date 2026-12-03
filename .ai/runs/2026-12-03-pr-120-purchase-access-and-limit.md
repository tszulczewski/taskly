# PR #120: purchase access follows the shopping list, and the 500-purchase limit

- **Date:** 2026-12-03
- **Spec:** .ai/specs/implemented/2026-12-02-shopping-list.md (decisions A12, A13 added)
- **Outcome:** success (merge readiness: see Verification)

## Goal

Fix the two findings of the independent re-review of PR #120 at `e7922d1` (`om-auto-fix-pr 120`):

- Blocker: task membership granted access to purchases on another member's private shopping list (task view, completion, deletion).
- Major: a task tree could collect more than 500 unbought purchases, which the delete and completion confirmations (max 500 ids) could then never settle.

Owner decisions, 2026-12-03: "lista zakupów jest udostępniana tak jak lista zadań" (a purchase is shared through its shopping list's membership, never through the task), and cap the tree at 500 (the recommended option).

## Steps taken

1. Claimed PR #120 (atomic lock `refs/om-locks/pr-120`, `in-progress`). Base `main` (9f90ab6) was already merged into the head; no base merge needed.
2. `core/tasks.ts`: `readPurchases` and `settlePurchases` join `list_members` on the item's list for the actor (an inner join, so drizzle qualifies every column; see the 2026-12-02 lesson). Views, markers and the settle set include only purchases the actor may see; a readable but not writable one → 403. `topLevelView` takes the user id.
3. `requirePurchaseRoom` (`core/tasks.ts`): a transaction-level advisory lock per top-level task, then a count of the tree's unbought purchases on every list; 500 → 409 `PURCHASE_LIMIT_MESSAGE`. Called by `addPurchase` and by `updateShoppingItem` when it unticks a linked item. No row lock on the parent: that would deadlock against a completion.
4. App: Polish text for the new 409; a refused untick shows the 409's reason in the row instead of "save failed".
5. Tests: unit (SQL of both reads, 403, the room check, add and untick paths, the untick message in Polish); integration (cross-list read, completion and delete for a non-member, 403 for a read-only member, the 500 boundary over task and subtask, a held-open race, untick at the limit, settling all 500). The race test was checked against a mutant without the lock (fails) and passes with it.
6. Specs: capability `shopping-list` (new requirement "Purchases follow their shopping list", scenario "Purchase limit"), `task-deletion`, `task-completion`; decisions A12, A13 in the implemented spec; threat-model route rows.

## Files changed

- `packages/core/src/tasks.ts`, `shopping.ts`, `schemas.ts` and their unit and integration tests
- `packages/app/lib/text.ts`, `packages/app/components/shopping/shopping-screen.tsx` (+ test)
- `.ai/specs/capabilities/{shopping-list,task-deletion,task-completion}.md`, `.ai/specs/implemented/2026-12-02-shopping-list.md`, `.ai/docs/security/threat-model.md`, `.ai/lessons.md`

## Verification (commands run and results)

| Command | Result |
| --- | --- |
| `npm run format:check` | passed |
| `npm run lint` | passed |
| `npm run check:agents` | passed |
| `npm run test:env-scripts` | passed |
| `npm run typecheck` | passed |
| `npm test` | passed, 1,546 tests, coverage thresholds (100%) met |
| `npm run build` | passed |
| `npm run audit` | passed (configured threshold) |
| `npm run test:integration` | passed against the local PostgreSQL 16 (`TEST_DATABASE_URL`; no Docker here). First run: every `packages/**` suite passed, but all browser suites failed to start ("Failed to create socket directory: Permission denied", agent-browser's default under `/run/user/1000`). Re-run of `test/` with `AGENT_BROWSER_SOCKET_DIR=/tmp/…`: 20 files, 141 tests passed. 7 migration tests skipped, as in every local run |

## Problems / open questions

- The `taskly` role cannot create databases, so integration tests ran against the local dev database (`TEST_DATABASE_URL`, as in the 2026-10-15 lesson); the tests use run-scoped users and clean up.
- Still owed before merge (unchanged by this run): an independent re-review of the new head, the owner's phone QA (`needs-qa`), and the maintainer's sign-off.

## Lessons recorded (links into .ai/lessons.md)

- 2026-12-03 — prove a race test against a mutant without the lock; hold the race open instead of `Promise.allSettled`; write valid fractional keys in test helpers.
