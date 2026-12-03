# Shopping list linked to tasks (E04) — implementation run

- **Date:** 2026-12-02
- **Spec:** .ai/specs/2026-12-02-shopping-list.md
- **Outcome:** success (PR #120 ready; awaiting independent re-review, manual QA and maintainer sign-off)

Source doc: .ai/specs/2026-12-02-shopping-list.md
Engine: om-auto-create-pr (steps: 17, --loop: no)

## Goal

Ship the spec's two phases: a per-user shopping list at `/shopping` (#114), and purchases linked to tasks with the "requires purchase" marker and purchase-aware delete/complete dialogs (#115).

## Scope

`db` (two migrations on `shopping_items`), `core` (schemas, `ensureShoppingList`, shopping services, purchase-aware task services), `app` (`/shopping` page, Route Handlers, hooks, header nav), `ui` (shopping components, markers, task-row menu, dialogs), browser integration tests, threat model, design-system doc, Delta archive into `.ai/specs/capabilities/`.

**Non-goals** (from the spec and brief): categories, quantities, per-shop lists, reordering items, offline queue, SSE live updates, sharing (E05), list deletion UI.

## Implementation Plan

Phases and Steps mirror the spec's Implementation Plan (steps 1–17); see the spec for each step's detail.

## Risks

- Schema change (risk-high per spec): additive, on a table that is empty in production.
- New 409 paths on delete and complete; characterized first (step 9), covered by concurrency integration tests.
- Browser tests are timing-sensitive (see `.ai/lessons.md`); reuse `test/helpers.ts` waits.

## Progress

PR: #120

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles.

### Phase 1: the list (#114)

- [x] 1.1 Migration and schema — 093f34d
- [x] 1.2 Core schemas — 4a2bf17
- [x] 1.3 ensureShoppingList — 6d463e8
- [x] 1.4 Shopping services — 0e5daf4
- [x] 1.5 Route Handlers — 9497194
- [x] 1.6 UI components — f1f731e
- [x] 1.7 App wiring — 6a62447
- [x] 1.8 Browser test, threat model, design-system doc — 8d6a85c

### Phase 2: links to tasks (#115)

- [x] 2.1 Characterize delete and complete — a4fdccc
- [x] 2.2 Migration task_id — 768defc
- [x] 2.3 Views with purchases — 5f7d929, b874454
- [x] 2.4 addPurchase and route — f1fd88d
- [x] 2.5 Purchase-aware delete and complete — 743be83
- [x] 2.6 UI for purchases — 02416e4
- [x] 2.7 App wiring for purchases — 1be7261
- [x] 2.8 Browser test for purchases — 443c442
- [x] 2.9 Archive the Delta — bfa80b4

## Steps taken

- 1.1 Migration `0004_shopping_items_bought_at`: `checked_at`, `shopping_items_checked_at_chk`, `shopping_items_list_position_uq`. The 0003 rollback test now migrates only up to 0003 (drizzle never applies a migration older than the newest applied one, so re-applying 0003 under 0004 was a no-op).

  Down SQL (tested in `migrations.integration.test.ts`):

  ```sql
  ALTER TABLE "shopping_items" DROP CONSTRAINT "shopping_items_checked_at_chk";
  ALTER TABLE "shopping_items" DROP CONSTRAINT "shopping_items_list_position_uq";
  ALTER TABLE "shopping_items" DROP COLUMN "checked_at";
  DELETE FROM "drizzle"."__drizzle_migrations" WHERE "hash" = '<sha256 of 0004_shopping_items_bought_at.sql>';
  ```

- 2.2 Migration `0005_shopping_items_task_link`: `task_id` (FK `ON DELETE SET NULL`) and the partial index `shopping_items_task_idx`.

  Down SQL (tested in `migrations.integration.test.ts`):

  ```sql
  DROP INDEX "shopping_items_task_idx";
  ALTER TABLE "shopping_items" DROP CONSTRAINT "shopping_items_task_id_tasks_id_fk";
  ALTER TABLE "shopping_items" DROP COLUMN "task_id";
  DELETE FROM "drizzle"."__drizzle_migrations" WHERE "hash" = '<sha256 of 0005_shopping_items_task_link.sql>';
  ```

- 2.5 Deviation from the spec's lock order: `deleteTask` does not take the list row lock (`withListLock`), as before this change; the completion does. The purchase check needs only row → subtasks → purchases, because a concurrent `addPurchase` locks its target row first. With the list lock, four existing concurrency tests (subtask add vs. delete) deadlocked on their staged holders, and a delete would wait for every append to the list. The race tests from step 13 (an add to a subtask racing a completion; a tick racing a completion with removal) pass, and they give 409 whichever side wins.
- 2.5 A completion of a row that is already completed settles no purchases (a retry stays harmless); a reopen restores nothing (R11).
- 1.4 `addShoppingItem` takes no list lock, as the spec's Edge Cases say: two adds that pick the same key end with one 409. The client sends its shopping changes through one TanStack Query `scope`, so one device never races itself.
- 1.6 Built from the design system's recipes for a list that is not tasks (Patterns › List, Quick capture, Inline edit) instead of `QuickAdd`/`TaskRow`, which the design system forbids for such a list ("never … with parts that do not apply"). `ItemQuickAdd` is the name-only quick add decision N3 left to this spec; Phase 2 reuses it under a task row. Three spec decisions override the recipes' defaults, and the component docs say so: a new item goes on top (A6), an undo returns the item where it was, and Delete asks nothing (Delta).
- 1.6 The top bar's page links: below 640px the app name is hidden while the links show, so the bar stays one row at 320px (to verify on a phone in 1.8).

## Verification

Final head `8a34465` (after the review fixes): `format:check`, `lint`, `check:agents`, `typecheck`, `audit` and `build` pass. `test`: 1540 tests, 100% statements, branches, functions and lines. `test:integration`: 29 files, 356 tests. `test:env-scripts` passed on `767438e` (no script changed since). Storybook (`check:tokens`, `test:storybook` with 1000 story tests in both themes, `build-storybook`) passed on `5bb69ca`; only the AppShell docs page changed after that.

- The first full gate run (head `2ebee64`…`767438e`) failed three things, all fixed: `format:check` (one test file), branch coverage at 99.94% (the delete dialog's fallback row: the fixture `paint` held `sealBath` as a subtask), and `subtasks-browser` AC4 (the subtask menu now lists "Add purchase", as the spec wants). The Storybook run failed the Components catalog check (no entry for the new page), now added.
- Review (`om-auto-review-pr --autofix`, same session, so not independent): APPROVED with two minors, both fixed in `8a34465`: a stale optimistic completion refused with the purchases-changed 409 now shows that reason; the header's page-link rule is documented in AppShell.
- Not done here: a manual check on a phone (PWA) and the browser QA screenshots (`om-auto-qa-pr`).

## Problems / open questions

- Paused 2026-12-02 by the owner (no internet) during 2.3, resumed the same day; the rest of 2.3 is done. Done in 2.3 (WIP commit): `pendingPurchases` / `requiresPurchase` on task views, `purchasesToSettle`, `link` on `ShoppingItemView`; core and app unit tests green. Still to do in 2.3: an integration test that a non-member reader gets `link: null`, `ShoppingItemRow` showing the link (the app already maps it), then the full step 2.3 checks. Commits after 768defc are local only (not pushed).
- Found in 2.3: drizzle drops table names in a one-table query, so a raw `sql` subquery that interpolates columns (`${tasks.listId}`) lost its qualifiers and the membership check became `list_id = list_id` (a title leak). The subquery now uses explicit aliases; a lesson to record.

## Lessons recorded

- `.ai/lessons.md` 2026-12-02: Vitest runs a function returned from `beforeEach` as teardown (`beforeEach(() => mock.mockReset())`); drizzle's migrator never applies a migration older than the newest applied one.
- `.ai/lessons.md` 2026-12-02: drizzle drops table names in a one-table query, also inside raw `sql` fragments, which turned a membership check into `list_id = list_id`.
