# Shopping list linked to tasks (new E04)

- Date: 2026-12-02
- Category: feature
- Priority signal: medium — the owner's first-named gap after daily use of version 1; built after the Polish translation and the "Add places" fix
- Risk signal: high — new table and routes, a link to tasks, and changes to the delete and complete flows
- Routing: Next: om-prepare-issue "E04 — Shopping list linked to tasks — brief: .ai/specs/briefs/2026-12-02-shopping-list.md"

## Problem

A thing to buy comes to mind at home (on the couch, watching a series). The owner thinks "I could write it down in the app I use", but writes it nowhere; the next day they know they forgot something and only remember it once back home. Phone notes serve only one shop's list for one trip. The owner opens Taskly every day to decide what to do at home that evening, and a missing purchase is exactly what makes a task impossible after work. Earlier evidence: forgotten small purchases (door lock, glue, grass fertilizer twice) in `interviews/2026-10-15-owner-renovating.md`.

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
| Deleting a task with linked items | Deletes its unbought linked items; the existing delete confirmation names them ("also deletes 2 unbought purchases: …"). No "keep purchases" option. Same for a subtask. |
| Completing a task with unbought linked items | A dialog, only when such items exist: "Mark as bought" / "Remove from list" / "Cancel", applied to all of that task's items at once and listing them. When the task also has open subtasks, one combined dialog, not two. |
| Reopening a completed task | Does not restore its purchases; bought items stay bought (undo stays available on the list). |
| Offline use | Not needed: the owner has never been in a shop without signal and buys mostly online. |
| Language | The Polish UI translation ships before E04, so the new screens are built in Polish directly. |
| Whose list | The owner's own, not attached to a task list. Sharing stays in E05, but the data model must not block it. |

## Non-goals

- Linking an existing list item to a task from the list (deferred).
- Quantity, price, place or shop on an item.
- Offline support.
- Sharing the list (E05).
- Real cost or incurred expenses from purchases (E05).

## Affected areas (if known)

- Task delete confirmation: `packages/ui/src/product/tasks/delete-task-dialog.tsx`.
- Completion confirmation for a task with open subtasks (E03-S01 AC8, #20).
