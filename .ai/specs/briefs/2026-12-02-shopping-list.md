# Shopping list linked to tasks (new E04)

- Date: 2026-12-02
- Category: feature
- Priority signal: medium — the owner's first-named gap after daily use of version 1; built after the Polish translation and the "Add places" fix
- Risk signal: high — new routes, owner-level data isolation, a migration to link purchases to tasks, and changes to the delete and complete flows
- Backlog: [E04 #113](https://github.com/tszulczewski/taskly/issues/113), with [quick add #114](https://github.com/tszulczewski/taskly/issues/114) followed by [task-linked purchases #115](https://github.com/tszulczewski/taskly/issues/115). The owner decides when to start the feature spec.

## Problem

A thing to buy comes to mind at home (on the couch, watching a series). The owner thinks "I could write it down in the app I use", but writes it nowhere; the next day they know they forgot something and only remember it once back home. Phone notes serve only one shop's list for one trip. The owner opens Taskly every day to decide what to do at home that evening, and a missing purchase is exactly what makes a task impossible after work. Earlier evidence: forgotten small purchases (door lock, glue, grass fertilizer twice) in the [owner interview](../research/interviews/2026-10-15-owner-renovating.md).

## Agreed direction

One open list of "what needs buying": not per shop, not per renovation, not necessarily for now. Two stories, both in E04:

- **Story A — the list.** Quick add of a text-only item, comfortable on a phone (PWA). Mark an item bought; bought items leave the main view but can be undone.
- **Story B — link to tasks.** "Add purchase" on a task or subtask creates an item already linked to it. A task or subtask with an unbought linked item shows "requires purchase"; a main task shows it too when one of its subtasks has an unbought item. On the list a linked item shows what it is for (e.g. "Klej do płytek · Płytki").

Rejected: "build nothing" (phone notes / Keep) — they cover capture and reading but cannot tell which task is blocked by a purchase, which is the reason to use Taskly. Linking an existing list item to a task from the list (a task picker on the list item) is deferred: the heaviest part on a phone and rarely needed given the two entry points.

## Resolved unknowns

| Question | Answer (from the conversation) |
|----------|--------------------------------|
| Which items stay in E04? | Only the phone-friendly quick shopping list, extended with the link to tasks. All other parked items move to a new parked epic E05. |
| A and B together or A first? | Both in E04, as separate stories. |
| What does an item hold? | Text only at the start. |
| How are items linked? | Quick add on the list creates an unlinked item; "Add purchase" on a task/subtask creates a linked one. Linking an existing item later is deferred. |
| How many tasks per item? | At most one task or subtask. |
| Deleting a task with linked items | The existing delete confirmation names the unbought purchases linked to the task and, for a main task, its subtasks. Confirming deletes those purchases too. The choices are Delete and Cancel (AC4 in #115). |
| Completing a task with unbought linked items | When the task or any of its subtasks has an unbought linked purchase, list those purchases and offer "Mark as bought", "Remove from list", or "Cancel". Apply the choice to all listed purchases. Use one combined dialog when the task also has open subtasks (AC5–AC6 in #115). |
| Reopening a completed task | Does not restore its purchases; bought items stay bought (undo stays available on the list). |
| Offline use | Not needed: the owner has never been in a shop without signal and buys mostly online. |
| Language | Follow [#111](https://github.com/tszulczewski/taskly/issues/111) (L3). Polish is the main language and English is the second. The app uses the browser language on the first visit. |
| Whose list | The owner's own, not attached to a task list. Sharing stays in E05, but the data model must not block it. |

## Non-goals

- Linking an existing list item to a task from the list (deferred).
- Quantity, price, place or shop on an item.
- Offline support.
- Sharing the list (E05).
- Real cost or incurred expenses from purchases (E05).

## Affected areas (if known)

- Storage: `packages/db/src/schema.ts` already defines `shopping_items` and supports a default shopping list per user. Reuse that storage and design the optional task link in the feature spec.
- Core: `ensureShoppingList` in `packages/core/src/lists.ts` and the shopping-item functions in `packages/core/src/shopping.ts` are stubs.
- Task delete and completion confirmations: `delete-task-dialog.tsx` and `complete-task-dialog.tsx` under `packages/ui/src/product/tasks/` (E03-S01 AC8, #20).

## Questions for the feature spec

- What happens to bought purchase history when the linked task is deleted?
- How do shopping-list ownership and task permissions apply when creating a linked purchase or showing its details?
- How should the server handle a linked purchase that changes while a delete or completion confirmation is open?
