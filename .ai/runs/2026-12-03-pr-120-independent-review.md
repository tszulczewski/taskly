# Re-review and completion-dialog fix for PR #120

- **Date:** 2026-12-03
- **Spec:** .ai/specs/implemented/2026-12-02-shopping-list.md
- **Outcome:** changes requested on the reviewed head, followed by a validated fix

## Goal

Review the shopping-list implementation at `e9592f3`, including the two previous findings, and publish a SHA-pinned verdict.

## Steps taken

- Claimed PR #120 and fetched its exact head into an isolated worktree.
- Confirmed the newer head is mergeable and all seven reported GitHub checks passed. Compared all 37 commits with the PR base and found no equivalent commits there.
- Rechecked the shopping-list membership and purchase limit findings from the previous review against the owner decisions and real PostgreSQL integration coverage.
- Reproduced a new completion-dialog defect in a targeted Vitest probe. After the first dialog auto-closes during a refetch, confirming a second task sends `action: "removed"` instead of the expected `"bought"`.
- Ran all seven migration tests in the temporary PostgreSQL 16 cluster, covering upgrade, rollback and reapplication.
- Posted the changes-requested review for `e9592f3` and reset the completion dialog state by keying it to the active task. Added the verified regression to the existing task-list tests.

## Files changed

- `packages/ui/src/product/tasks/task-list.tsx` keys the dialog to the current confirmation.
- `packages/ui/src/product/tasks/tasks.test.tsx` verifies the next confirmation submits `bought` after a refresh closes an earlier dialog with `removed` selected.
- `.ai/lessons.md` records the dialog lifecycle pitfall.

## Verification

| Command | Reviewed head | Follow-up |
| --- | --- | --- |
| `npm run format:check` | Passed | Passed |
| `npm run lint` | Passed | Passed |
| `npm run check:agents` | Passed | Passed |
| `npm run test:env-scripts` | Passed | Passed |
| `npm run typecheck` | Passed | Passed |
| `npm test` | 1,546 passed, 100% in all coverage measures | 1,547 passed, 100% in all coverage measures |
| `npm run build` | Passed | Passed |
| `npm run audit` | Passed at the high threshold | Passed at the high threshold |
| `npm run test:integration` | 352 passed | 352 passed |
| Migration tests on temporary PostgreSQL 16 | 7 passed separately | 7 passed separately |
| `npm run check:tokens` | Passed | Passed |
| `npm run test:storybook` | GitHub check passed | 1,000 passed across both themes |
| `npm run build-storybook` | GitHub check passed | Passed |

## Problems / open questions

The follow-up requires a fresh independent review, phone QA and maintainer sign-off.

## Lessons recorded

- [Dialog state after a refetch](../lessons.md), entry for 2026-12-03.
