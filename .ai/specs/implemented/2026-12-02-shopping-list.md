# Shopping list linked to tasks (E04)

- **Date:** 2026-12-02
- **Status:** implemented (PR #120, 2026-12-02)
- **Epic:** #113 (stories #114 E04-S01, #115 E04-S02)
- **Brief:** [`briefs/2026-12-02-shopping-list.md`](../briefs/2026-12-02-shopping-list.md) (om-brainstorm with the owner, 2026-12-02). Its Resolved-unknowns table is binding here.
- **Depends on:** #111 (Polish UI translation), merged in #119. The new screens follow its language setup from the start (UI/UX, Language).

Extends: `.ai/specs/implemented/2026-10-16-tasks-and-subtasks.md` — delete confirmation
Extends: `.ai/specs/implemented/2026-11-03-completion-and-future-expenses.md` — completion dialog (#20 AC8)

## 📝 TLDR

**Proposed (not built yet).** The owner gets one open shopping list in Taskly (`/shopping`, one tap from the top bar), with a quick add field for phones. Items are text only, can be marked bought (with undo), edited and deleted. **Add purchase** on a task or subtask creates an item linked to it. Until that item is bought, the row shows **requires purchase**, and the task's delete and complete confirmations also cover its unbought purchases. Today, things to buy are lost because the app the owner opens every evening has nowhere to put them, and nothing shows which task is blocked by a missing purchase.

## 📝 Problem Statement

A thing to buy comes to mind at home and is written down nowhere. The next day the owner knows something was forgotten and only remembers it once back home. Phone notes cover one shop and one trip. The owner opens Taskly every day to choose the evening's job, and a missing purchase is exactly what makes a job impossible after work (owner, 2026-12-02). Earlier evidence: forgotten small purchases (door lock, glue, grass fertilizer twice), `[INTERVIEW]` `research/interviews/2026-10-15-owner-renovating.md`.

"Build nothing" (phone notes, Keep) was weighed and rejected in the brief: those apps can't show which task waits for a purchase.

## 📝 Proposed Solution

Two phases, one per story. Each can ship alone.

1. **The list (#114).** Reuse the storage that already exists: the `shopping` list kind, the per-user default list (`lists.default_for_user_id`) and `shopping_items`. Implement the stubbed core services (`ensureShoppingList`, `shopping.ts`). Add a `/shopping` page, Route Handlers and a `Link` in the top bar. Bought items keep their row (`checked = true`) and move into a collapsed **Kupione (n)** section, where undo is one tap.
2. **Links to tasks (#115).** Add a nullable `task_id` to `shopping_items`. **Add purchase** in the row menu opens the existing inline `QuickAdd` under the row. The view of a task gains its unbought purchases and a `requiresPurchase` flag, computed in core. The delete and complete requests carry the purchase ids the user confirmed. The server compares them with the current set under row locks and refuses with 409 on a mismatch, so a dialog never acts on purchases it didn't show.

Alternatives considered:

- **A separate `purchases` table on tasks, with no list:** rejected. The brief makes the shopping list the one place to read; two stores would need syncing.
- **Items owned by a user (`user_id`) instead of a list:** rejected. The `lists` + `list_members` model already lets E05 share the list through invitations without a migration, and `requireRole` already authorizes it.
- **Applying the completion choice to whatever is pending at commit time:** rejected. It would mark bought (or delete) an item the dialog never named, for example one added from the phone while the dialog was open on the laptop.

### Research (market leaders)

- **Google Keep / Todoist / AnyList:** add at the top of the list with the field kept focused, a checked item drops into a collapsed "checked" group, and unchecking is the undo. This spec copies that. It skips their categories, quantities and per-shop lists (brief non-goals).
- **Todoist task ↔ sub-item links / Trello checklists:** they link the other way, a checklist inside the task. Here the purchase lives on the shared list and the task shows only a marker, because the list is what gets read in the shop.
- **Bring!/AnyList sharing:** a list-level membership model. Keeping items in a `lists` row leaves that path open for E05.

## 📝 Delta

### Capability: shopping-list

#### ADDED Requirement: Quick add to the shopping list
The system SHALL add a text-only item to the top of the user's shopping list and keep the add field focused and empty for the next item.

##### Scenario: Add an item
- WHEN the owner types "Klej do płytek" in the add field on `/shopping` and presses Enter
- THEN "Klej do płytek" appears first among open items, and the field is empty and focused

##### Scenario: Blank text
- WHEN the owner submits an empty or whitespace-only text
- THEN nothing is added and the field shows "Wpisz nazwę."

#### ADDED Requirement: Mark bought and undo
The system SHALL move a bought item out of the open items into the collapsed bought section, and SHALL return an unmarked item to the open items at its previous place.

##### Scenario: Mark bought
- WHEN the owner checks "Fuga szara"
- THEN it leaves the open items and the bought section's count goes up by one

##### Scenario: Undo
- WHEN the owner unchecks "Fuga szara" in the bought section
- THEN it returns to the open items where it was

#### ADDED Requirement: Edit and delete an item
The system SHALL let the owner change an item's text and delete an item, without a confirmation for the delete.

##### Scenario: Delete
- WHEN the owner picks Delete in an item's menu
- THEN the item is gone from the list

#### ADDED Requirement: Owner-only shopping items
The system SHALL let only members of a shopping list read or change its items, and SHALL answer 404 to anyone else.

##### Scenario: Another user
- WHEN user B requests, changes or deletes an item of user A's list
- THEN the server answers 404 and nothing changes

#### ADDED Requirement: Add purchase from a task
The system SHALL create, from a task or subtask the user can edit, a shopping item in the user's own list linked to that row, and SHALL show on the list what the item is for.

##### Scenario: Add from a task
- WHEN the owner picks "Dodaj zakup" on the task "Płytki" and adds "Klej do płytek"
- THEN the list shows "Klej do płytek · Płytki"

##### Scenario: Viewer
- WHEN a viewer of the task's list adds a purchase to its task
- THEN the server answers 403 and nothing is created

##### Scenario: Completed row
- WHEN the owner adds a purchase to a completed task or subtask
- THEN the server answers 409 "Task is completed" and nothing is created

#### ADDED Requirement: Requires purchase marker
The system SHALL show "requires purchase" on an open task or subtask that has an unbought linked item, and on an open task when one of its open subtasks has one.

##### Scenario: Last item bought
- WHEN the only unbought item linked to "Płytki" is marked bought or deleted
- THEN "Płytki" no longer shows the marker

##### Scenario: Subtask purchase
- WHEN the open subtask "Fugowanie" of "Łazienka" has an unbought linked item
- THEN both "Fugowanie" and "Łazienka" show the marker

### Capability: task-deletion

#### MODIFIED Requirement: Delete confirmation
The system SHALL ask before deleting a task or subtask, naming the subtasks that go with it and the unbought purchases linked to the row or its subtasks, and SHALL delete those purchases with it. Bought linked items stay on the list without their link.

##### Scenario: Task with purchases
- WHEN the owner deletes "Płytki", which has 2 unbought purchases "Klej", "Fuga"
- THEN the dialog says it also deletes "2 niekupione zakupy: Klej, Fuga", and confirming removes the task and both items

##### Scenario: Purchases changed while open
- WHEN another device adds a purchase to "Płytki" after the dialog opened, and the owner confirms
- THEN the server answers 409, nothing is deleted, and the dialog shows the current purchases with "Zakupy się zmieniły. Sprawdź i potwierdź ponownie."

Frozen by: `packages/ui/src/product/tasks/tasks.test.tsx` (delete dialog title) and `packages/core/src/tasks.integration.test.ts` (deleteTask)

### Capability: task-completion

#### MODIFIED Requirement: Completion confirmation
The system SHALL complete a task or subtask at once when it has no open subtasks and no unbought linked purchases. Otherwise it SHALL ask once, in one dialog that names the open subtasks (completed with it, R09) and lists the unbought purchases of the row and its subtasks, with a choice between "Oznacz jako kupione" and "Usuń z listy" applied to all of them, and "Anuluj", which changes nothing.

##### Scenario: Purchases only
- WHEN the owner checks "Płytki", which has no subtasks and 1 unbought purchase
- THEN the dialog lists that purchase. Confirming with "Oznacz jako kupione" completes the task and moves the item to the bought section

##### Scenario: Subtasks and purchases
- WHEN the owner checks "Łazienka", which has 2 open subtasks and 1 unbought purchase on one of them
- THEN one dialog names both; confirming with "Usuń z listy" completes the task and its subtasks and deletes the item

##### Scenario: Reopen
- WHEN the owner reopens a task completed with "Oznacz jako kupione"
- THEN its items stay bought and the marker does not come back

Frozen by: `packages/ui/src/product/tasks/tasks.test.tsx` (complete dialog) and `packages/core/src/tasks.integration.test.ts` (setTaskCompleted)

## 📝 Architecture

| Layer | Change |
| --- | --- |
| `db` | Migration on `shopping_items` (Data Model). No new table. |
| `core` (isomorphic) | Zod: `shoppingItemInput`, `shoppingItemPatch`, `shoppingItemViewSchema`, `shoppingListViewSchema`, `addPurchaseInput`; `completionInput` + optional `purchases`; new `deleteTaskInput`; `taskViewSchema` + `pendingPurchases`, `requiresPurchase`; `PURCHASES_CHANGED_MESSAGE`. |
| `core/server` | `ensureShoppingList` (mirror of `ensureDefaultList`, kind `shopping`); `shopping.ts`: `listShoppingItems`, `addShoppingItem`, `updateShoppingItem`, `deleteShoppingItem`, `addPurchase`; `tasks.ts`: `lockTaskTree`, purchase-aware `deleteTask` and `setTaskCompleted`; `readPurchases` added to the view builders. |
| `app` | `app/[lang]/shopping/page.tsx` (served at `/shopping`; the URL carries no language, #111 L3); Route Handlers below; the page's texts in `lib/text.ts` (`appText`, Polish and English); `PURCHASES_CHANGED_MESSAGE` translated at this edge (`translateMessage` / `translateResult`), never in core; `use-shopping.ts` (TanStack Query, optimistic add/check/edit/delete); task hooks pass purchase ids; header `Link`s. |
| `ui` | `product/shopping/`: `ShoppingList`, `ShoppingItemRow` (existing `Checkbox` + `Label`, N5), `text.ts` (`defaultShoppingText` + `plShoppingText`, bundled in `uiText`; the new marker, menu item and dialog texts extend the existing `pl…` / `default…` objects); `QuickAdd` reused; `Markers` gains `requiresPurchase`; `TaskRow` menu gains "Dodaj zakup"; `DeleteTaskDialog` and `CompleteTaskDialog` gain a purchases list (the latter a `RadioGroup` in its description); `AppHeader` gains nav links. Storybook stories for each. |

Authorization stays in core. Shopping item services resolve the item's `list_id` and call `requireRole` (`read` / `write`). `addPurchase` calls `requireTaskRole(task, "write")` for the task, then `ensureShoppingList(actor)` and `requireRole(shoppingList, "write")`. The item always goes into the **actor's** list, which in E05 means an editor's purchase lands on the editor's own list.

**Lock order** (extends the comments in `tasks.ts`): membership → list row (`withListLock`) → the row's task → **its subtasks `FOR UPDATE`, by id** (`lockTaskTree`, new) → linked shopping items `FOR UPDATE`. `deleteTask` and `setTaskCompleted(completed: true)` take the whole chain before they read the pending purchases. `addPurchase` locks only the target row (`requireTaskRole`) and inserts. A concurrent add to a subtask either commits first, and then the purchase set no longer matches (409), or it waits and then finds the row completed (409) or deleted (404). No cycle: the add never locks the parent.

SSE stays out of scope: `events.ts` is still a stub, and with one user (D02) TanStack Query's refetch on focus and on mount covers a second device. Every mutation that changes items invalidates both the `shopping` and the affected `tasks` query keys.

## 📝 Data Model

Migration `NNNN_shopping_items_task_link` (existing table, so far always empty because its services are stubs):

| Column / constraint | Change | Why |
| --- | --- | --- |
| `task_id uuid NULL REFERENCES tasks(id) ON DELETE SET NULL` | add | The link (at most one row, AC2). `SET NULL` keeps bought history when a task goes. Unbought items are deleted by the service before the task (AC4). |
| `checked_at timestamptz NULL` | add | Orders the bought section (newest first). |
| `CHECK (checked = (checked_at IS NOT NULL))` | add | One source of truth for "bought". |
| `UNIQUE (list_id, position)` | add | Concurrent top-inserts can't collide silently; a clash → 409 "Please try again" (as for tasks). |
| `INDEX (task_id) WHERE task_id IS NOT NULL` | add | Pending-purchase lookups and the FK action. |

The DB column stays `checked`; core maps it to `bought` in every view. No data to backfill. Rollback: drop the two columns and the constraints.

```mermaid
flowchart LR
    classDef newEntity fill:#2f6feb,color:#fff,stroke:#1b4fb0
    classDef existingEntity fill:#e5e7eb,color:#111,stroke:#9ca3af

    entity_1["shopping_items (+ task_id, checked_at)"]:::newEntity
    entity_2["lists (kind = shopping, default_for_user_id)"]:::existingEntity
    entity_3["tasks"]:::existingEntity
    entity_4["list_members"]:::existingEntity
    entity_5["user"]:::existingEntity

    entity_1 -->|n-1, cascade| entity_2
    entity_1 -->|n-0..1, set null| entity_3
    entity_2 -->|1-n| entity_4
    entity_4 -->|n-1| entity_5
    entity_2 -->|0..1-1 default list| entity_5
```

Takeaway: the only new relation is the optional item → task link. Ownership and later sharing ride on the existing list membership.

## 📝 API Contracts

All routes are wrapped in `apiHandler`, use `requireUser`, return the standard envelope, and validate input and output with core Zod schemas. All changes are additive (`BACKWARD_COMPATIBILITY.md`, HTTP API).

`ShoppingItemView = { id, title, bought: boolean, boughtAt: string | null, position, link: { taskId, title } | null }`. `link` is set only when the reader is a member of the task's list. Otherwise it is `null`, so a title never leaks. Title: trimmed, 1..`TITLE_MAX`.

| Route | Input | Output | Notes |
| --- | --- | --- | --- |
| `GET /api/shopping` | none | `{ open: ShoppingItemView[], bought: ShoppingItemView[] }` | Calls `ensureShoppingList`. Open items by `position COLLATE "C"`, bought by `checked_at desc`. |
| `POST /api/shopping/items` | `{ title }` | `ShoppingItemView` | Key before the first open item (top). |
| `PATCH /api/shopping/items/[itemId]` | `{ title? , bought? }` (at least one) | `ShoppingItemView` | `bought` sets or clears `checked_at`; position is untouched, so undo returns the item to its place. |
| `DELETE /api/shopping/items/[itemId]` | none | `null` | |
| `POST /api/tasks/[taskId]/purchases` (Phase 2) | `{ title }` | `{ item: ShoppingItemView, task: TaskView }` | `task` is the top-level view, so the marker updates. 409 `TASK_COMPLETED_MESSAGE` on a completed row. |
| `PUT /api/tasks/[taskId]/completion` (Phase 2) | `{ completed, purchases?: { action: "bought" \| "removed", ids: uuid[] } }` | `TaskView` | On complete: the pending set of the row and its subtasks must equal `ids` (absent = empty) → otherwise 409 `PURCHASES_CHANGED_MESSAGE`. `action` applies to all of them in the same transaction. |
| `DELETE /api/tasks/[taskId]` (Phase 2) | optional body `{ purchaseIds: uuid[] }` | unchanged | Same set check, then delete the pending items, then the task. |

`TaskView` / `SubtaskView` gain `pendingPurchases: { id, title }[]` (the row's own unbought items, oldest first) and `requiresPurchase: boolean`. `requiresPurchase` is computed in core: an open row with own pending items, or an open task whose open subtask has some. The dialogs read the union of the row's and its subtasks' `pendingPurchases` through an isomorphic core helper, `purchasesToSettle(task)`.

## 📝 UI/UX

**Language.** The copy below is the Polish text, written first. As #111 set up, every new string also gets its English counterpart, and the browser's language picks one on each request with no switch (decision L3, design-system Language). Polish: lowercase, **ty** form, no exclamation marks (design-system language rules). Glossary additions: shopping list → lista zakupów, purchase → zakup, bought → kupione.

- **Navigation.** The top bar gets two `Link`s, **Zadania** (`/`) and **Zakupy** (`/shopping`), with `aria-current` on the active one. They fit in one row at 320 px, next to the theme switch and the menu. No tabs and no bottom navigation (design system P4, E1).
- **`/shopping`.** One `Surface`: `QuickAdd` (text only, placeholder "Dodaj zakup…", `enterKeyHint="done"`, stays focused after Enter, no description toggle). Below it the open items. Each row is a `Checkbox` with a visible `Label` (N5), then the link as muted text "· Płytki", then a "…" `Menu` with Edytuj and Usuń. Edytuj turns the label into an inline `Input`, as `TaskForm` does for a title. Under the open items, a `Collapsible` "Kupione (n)", collapsed by default and hidden when n = 0. Empty state: "Lista zakupów jest pusta. Dodaj pierwszą rzecz powyżej." Touch targets are 44 px on phones (V1). First load: `Skeleton`; a failed load: `ErrorState` with "Spróbuj ponownie".
- **Task row (Phase 2).** Its menu gains "Dodaj zakup" after "Dodaj podzadanie", hidden on completed rows. It opens `QuickAdd` inline under the row, as "Add subtask" does: it adds, clears and stays open, and Escape or "Gotowe" closes it. Focus returns to the row's "…". The meta line's `Markers` gains a "Do kupienia" marker (cart icon + text, `aria-label` "Wymaga zakupu: Klej, Fuga"). It isn't interactive.
- **Delete dialog.** The title is unchanged. A description is added when purchases exist: "Usunie też 2 niekupione zakupy: Klej, Fuga." After 3 names: "…i 2 inne."
- **Complete dialog.** It opens when the row has open subtasks **or** purchases to settle, as one dialog (AC6). Its description holds the existing subtask sentence when open subtasks exist, the purchase names, and a `RadioGroup` "Co z zakupami?": **Oznacz jako kupione** (default) or **Usuń z listy**. Buttons: **Ukończ** and **Anuluj**. A subtask with purchases gets the same dialog without the subtask sentence. On a 409 `PURCHASES_CHANGED_MESSAGE` the dialog stays open, refetches, shows the new list and the inline error "Zakupy się zmieniły. Sprawdź i potwierdź ponownie."

Proposed mockups (illustrative, not accepted designs): see the PR evidence comment; sources in `../assets/shopping-list/`.

## 📝 Edge Cases & Failure Scenarios

| Case | Behavior |
| --- | --- |
| Item text over `TITLE_MAX` or blank | 400 with field error; the field shows it, nothing is added. |
| Two quick adds racing (two devices) | Unique `(list_id, position)` → one gets 409 "Please try again"; the optimistic row rolls back with an inline error, and the text stays in the field. |
| Add / check / edit fails (offline, 500) | Optimistic change rolls back. The row shows "Nie udało się zapisać." No offline queue (non-goal). |
| Item deleted on another device, then checked here | 404 → the row disappears after refetch. |
| Undo of a bought item linked to a task completed meanwhile | Allowed. The item is open again with its link. The completed task shows no marker (only open rows do). |
| Bought linked item, then the task is deleted | The item stays in the bought section without a link (`SET NULL`). Undo makes it an unlinked open item. |
| Project list deleted (core `deleteList`; no UI yet) | Tasks cascade, and linked items become unlinked (`SET NULL`), not deleted. Revisit when list deletion gets a UI. |
| Purchase added on phone while the complete or delete dialog is open on laptop | 409 `PURCHASES_CHANGED_MESSAGE`; dialog refreshes (Delta scenarios). |
| Item marked bought on phone while the complete dialog is open | The set no longer matches → 409 → the dialog refreshes and may close by itself when nothing is left to settle and no subtask is open. |
| Old cached client (service worker) completes a task that has purchases | No `purchases` field → empty set ≠ pending → 409. An old client can't create purchases, so this only happens after a new client added some. The user reloads. |
| Reader isn't a member of the linked task's list (E05) | `link: null`; the item still shows. |
| Unbounded bought history | The list returns every item. Hundreds of rows over a renovation are fine on the 1 GB VPS. Add paging or clearing only if real data says so. |

## 📝 Risks & Impact Review

- **Schema (risk-high):** additive columns on an empty table. Rollback is a down-migration. The `SET NULL` / service-delete split is the part that's hard to reverse, because history kept now can't be recreated later.
- **Changed flows of existing data:** delete and complete get a new 409 path. They're covered by characterization tests first (Delta) and by concurrency integration tests.
- **API:** additive only. The new optional fields keep the previous request shapes valid.
- **Design system:** no new component. A `RadioGroup` inside `ConfirmDialog`'s description, a new marker variant, nav `Link`s in `AppHeader`. The design-system doc's tables gain rows for the shopping components and the Markers or Complete dialog usage.
- **Threat model:** new routes and a new owner-scoped resource. Update `.ai/docs/security/threat-model.md` (isolation per list membership, no title leak through `link`).
- **Product direction (owner):** the owner moved the shopping list from "Later" into the current scope on 2026-12-02 (`product-brief.md` D28, Scope).

## 📝 Decisions in play

- **D01** — the shopping list comes after the task list. Version 1 is done, so it's now in scope (owner, 2026-12-02), recorded as **D28** in `product-brief.md`.
- **D02** — single user first. Sharing (E05) is not built, but the list-membership model keeps it possible.
- **R09, R11** — the completion cascade covers subtasks' purchases, and reopening restores nothing.
- **N02** — no sharing or invitations.
- Design system **P4, E1** (no tabs or bottom navigation), **N5** (Checkbox for non-task lists), **V1** (targets).

## Resolved assumptions (autonomous defaults)

The brief and the owner's answers in #113–#115 already settle scope, the content of an item, link cardinality, the delete and complete behavior, reopening, offline and language. The defaults below cover only what they left open.

| # | Question | Default chosen | Rationale |
| --- | --- | --- | --- |
| A1 | One spec, or one spec per story? | One spec, two phases (one per story), each shippable alone | The owner decided "both in E04, as separate stories" (brief). Phases keep separate PRs possible. |
| A2 | What happens to bought purchases when their task is deleted? (brief question) | They stay on the list's bought section, unlinked (`ON DELETE SET NULL`) | Most reversible: history kept can be cleaned later, history deleted can't come back. AC4 only covers unbought items. Confirmed by the owner, 2026-12-02. |
| A3 | Whose list gets a purchase added from a task, and who sees the link? (brief question) | The actor's own list. The link title shows only to members of the task's list | Fits "the owner's own list" (brief) and fails closed for E05. |
| A4 | Purchases changed while a dialog is open? (brief question) | The client sends the ids it showed. The server compares them under row locks and answers 409 on a mismatch, and the dialog refreshes | Never acts on an item the user didn't see. Reuses the existing 409 pattern. |
| A5 | The three choices of #115 AC5 in the design system | One `ConfirmDialog`: a `RadioGroup` (Oznacz jako kupione, the default / Usuń z listy) + Ukończ / Anuluj | No new component or `ConfirmDialog` prop; the design system forbids a general-purpose Dialog. It costs one extra tap compared with three buttons. |
| A6 | Where new items go, and is there reordering? | Top of the open items; no reordering in E04 | Keeps a just-added item next to the field on a phone (Keep / Todoist pattern). `position` keeps a later reorder possible. Confirmed by the owner, 2026-12-02. |
| A7 | Does the completion dialog also apply to a subtask completed alone? | Yes, the same dialog without the subtask sentence | #115 AC4 says "same for a subtask" for delete. Consistent behavior. |
| A8 | Can a purchase be added to a completed row? | No (409 `TASK_COMPLETED_MESSAGE`; menu item hidden) | Matches "no subtask under a completed task" (E03 Q3). A completed task has nothing to block. |
| A9 | Navigation to the list | Two `Link`s in the top bar (Zadania / Zakupy) | The design system forbids tabs and bottom navigation; AC5 of #114 asks for one tap. |
| A10 | Live updates (SSE) | Out of scope; refetch on focus and invalidation | `events.ts` is a stub. One user (D02). |
| A11 | Is the requires-purchase marker interactive? | No; text + `aria-label` with the names | Smallest surface. A jump to the list can follow if asked for. |
| A12 | Does a task's member see and settle a purchase on another member's shopping list? (PR #120 review) | No. A purchase is shared the way its shopping list is, like a task list: the task view, the marker and a delete or completion include only purchases on lists the user is a member of; the others stay on their list (unlinked after a delete); one the user may only read → 403 | Owner decision, 2026-12-03 ("lista zakupów jest udostępniana tak jak lista zadań"). |
| A13 | How many unbought purchases may a task tree hold? (PR #120 review) | 500 across the task and its subtasks; an add or an untick beyond → 409, so the confirmation's id list always fits | Owner decision, 2026-12-03. |

None needs human confirmation before merge: each is reversible without a data loss.

## 📋 Phasing

- **Phase 1 — the list (#114):** storage completion, core services, routes, `/shopping` page, nav. Ships alone: a usable shopping list with no task links.
- **Phase 2 — links to tasks (#115):** `task_id`, Add purchase, marker, purchase-aware delete and complete. Needs Phase 1.

## 📋 Implementation Plan

### Phase 1: the list (#114)

1. **Migration and schema.** Add `checked_at`, the check, and `UNIQUE (list_id, position)` to `shopping_items` (`packages/db/src/schema.ts`, `npm run db:generate`). `task_id` waits for Phase 2. Integration test: the constraints reject bad rows.
2. **Core schemas.** `shoppingItemInput`, `shoppingItemPatch` (refine: at least one field), `shoppingItemViewSchema`, `shoppingListViewSchema` in `schemas.ts`, exported from `@taskly/core`. Unit tests.
3. **`ensureShoppingList`.** Mirrors `ensureDefaultList` (kind `shopping`, the same partial unique index, an owner membership). `ensureDefaultList` already filters `kind = project`; add a test that the shopping list never becomes the default task list. Replace the stub tests. Integration: concurrent first calls return one list.
4. **Shopping services.** `listShoppingItems`, `addShoppingItem` (top key via `positionBetween(null, first)`), `updateShoppingItem`, `deleteShoppingItem`, all through `requireRole` on the item's list. 23505 → 409. Unit + integration tests: success, non-member 404, a viewer's write 403 (membership row set by hand), concurrent adds.
5. **Route Handlers.** `GET /api/shopping`, `POST /api/shopping/items`, `PATCH|DELETE /api/shopping/items/[itemId]`, with route unit tests.
6. **UI components.** `packages/ui/src/product/shopping/`: `ShoppingList`, `ShoppingItemRow`, `text.ts` (English default + Polish, added to `uiText`), stories (both themes, a "Polish" story, axe, play tests for add-keeps-focus, check → bought section, undo, edit, delete). `AppHeader` nav links + story.
7. **App wiring.** `app/[lang]/shopping/page.tsx` (texts from `getAppText()` / `useAppText()`; partially prerendered as the other pages, CSP nonce), `use-shopping.ts` with optimistic add, check, edit and delete and rollback, query keys, shell nav. Unit tests.
8. **Browser test.** `test/shopping-browser.integration.test.ts`: add three items at 390 px with the field keeping focus, check one, undo, edit, delete, blank refusal, a refused save rolling back, and user isolation (second account sees an empty list). Update the threat model and the design-system doc. Full gate. Manual check on a phone (PWA).

### Phase 2: links to tasks (#115)

9. **Characterize** delete and complete. Pin today's delete dialog title and `deleteTask`, plus the complete dialog and `setTaskCompleted`, in `packages/ui/src/product/tasks/tasks.test.tsx` and `packages/core/src/tasks.integration.test.ts`. Run green on unchanged code and commit alone.
10. **Migration.** `task_id` FK `ON DELETE SET NULL` + partial index. Integration test: deleting a task nulls a bought item's link.
11. **Views.** `readPurchases` in the task view builders, plus `pendingPurchases` and `requiresPurchase` on `TaskView` and `SubtaskView`. Add `purchasesToSettle` to core (isomorphic). `link` on `ShoppingItemView` with the membership-filtered title. Unit + integration tests, including a completed subtask's pending item not raising the parent's marker.
12. **`addPurchase` + route.** `POST /api/tasks/[taskId]/purchases`: viewer 403, non-member 404, completed 409, success returns item + top-level view.
13. **Purchase-aware delete and complete.** `lockTaskTree`, the `purchases` / `purchaseIds` inputs, the set check → `PURCHASES_CHANGED_MESSAGE`, applying bought or removed, deleting pending items before the task. Update the step-9 tests to the new scenarios. Concurrency integration tests: an add to a subtask racing a parent completion, and a check on the list racing a completion with removal.
14. **UI.** `Markers` "Do kupienia", `TaskRow` "Dodaj zakup" with inline `QuickAdd`, the purchase list in `DeleteTaskDialog`, and `CompleteTaskDialog` with the `RadioGroup` and the combined subtasks + purchases text. Stories and play tests.
15. **App wiring.** Task hooks open the right dialog from `purchasesToSettle`, send ids, handle 409 (refetch, keep the dialog open, inline error), and invalidate `shopping` and `tasks` together. While a purchase add for that row is still saving, its checkbox and Delete wait (the temporary row has no server id; lesson 2026-11-04).
16. **Browser test.** `test/purchases-browser.integration.test.ts`: add a purchase from a task and a subtask, the marker on both, buying it on the list clears the marker, delete with purchases, complete with "Oznacz jako kupione" and with "Usuń z listy", the combined dialog, reopen restores nothing, and the 409 refresh path (purchase added through the API while the dialog is open). Full gate, manual check.
17. **Archive the Delta.** Write `.ai/specs/capabilities/shopping-list.md`, `task-deletion.md` and `task-completion.md` from the Delta. Update the design-system doc and `backlog.md` notes. Move this spec to `specs/implemented/` and grep for its filename (lesson 2026-10-29).
