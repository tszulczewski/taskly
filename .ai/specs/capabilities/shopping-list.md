# Capability: shopping-list

The owner keeps one shopping list: adds items by name, ticks them off and undoes a tick, edits and deletes them, and adds a purchase from a task, which then shows "requires purchase".

## Requirement: Quick add to the shopping list
The system SHALL add a text-only item to the top of the user's shopping list and keep the add field focused and empty for the next item.

### Scenario: Add an item
- WHEN the owner types "Klej do płytek" in the add field on `/shopping` and presses Enter
- THEN "Klej do płytek" appears first among open items, and the field is empty and focused

### Scenario: Blank text
- WHEN the owner submits an empty or whitespace-only text
- THEN nothing is added and the field shows "Wpisz nazwę."

Source: .ai/specs/implemented/2026-12-02-shopping-list.md

## Requirement: Mark bought and undo
The system SHALL move a bought item out of the open items into the collapsed bought section, and SHALL return an unmarked item to the open items at its previous place.

### Scenario: Mark bought
- WHEN the owner checks "Fuga szara"
- THEN it leaves the open items and the bought section's count goes up by one

### Scenario: Undo
- WHEN the owner unchecks "Fuga szara" in the bought section
- THEN it returns to the open items where it was

Source: .ai/specs/implemented/2026-12-02-shopping-list.md

## Requirement: Edit and delete an item
The system SHALL let the owner change an item's text and delete an item, without a confirmation for the delete.

### Scenario: Delete
- WHEN the owner picks Delete in an item's menu
- THEN the item is gone from the list

Source: .ai/specs/implemented/2026-12-02-shopping-list.md

## Requirement: Owner-only shopping items
The system SHALL let only members of a shopping list read or change its items, and SHALL answer 404 to anyone else.

### Scenario: Another user
- WHEN user B requests, changes or deletes an item of user A's list
- THEN the server answers 404 and nothing changes

Source: .ai/specs/implemented/2026-12-02-shopping-list.md

## Requirement: Add purchase from a task
The system SHALL create, from a task or subtask the user can edit, a shopping item in the user's own list linked to that row, and SHALL show on the list what the item is for.

### Scenario: Add from a task
- WHEN the owner picks "Dodaj zakup" on the task "Płytki" and adds "Klej do płytek"
- THEN the list shows "Klej do płytek · Płytki"

### Scenario: Viewer
- WHEN a viewer of the task's list adds a purchase to its task
- THEN the server answers 403 and nothing is created

### Scenario: Completed row
- WHEN the owner adds a purchase to a completed task or subtask
- THEN the server answers 409 "Task is completed" and nothing is created

### Scenario: Purchase limit
- WHEN a task and its subtasks already have 500 unbought purchases, and the owner adds one more or unticks a bought one linked to them
- THEN the server answers 409 "To zadanie ma już 500 zakupów do kupienia." and nothing changes

Source: .ai/specs/implemented/2026-12-02-shopping-list.md; purchase limit: owner decision 2026-12-03 (PR #120 review)

## Requirement: Purchases follow their shopping list
The system SHALL share a linked purchase the way its shopping list is shared, never through the task: a task's purchases, its "requires purchase" marker and the purchases a delete or a completion settles include only those on shopping lists the user is a member of. A completion leaves the others as they are; a delete leaves them on their list without their link. A purchase the user may only read answers 403 to a delete or a completion that would settle it.

### Scenario: Another member's purchase
- WHEN Bob, an editor of Ann's project, adds "Klej" to the task "Płytki", and Ann completes or deletes "Płytki"
- THEN Ann's dialog does not list "Klej", and "Klej" stays unbought on Bob's list (after a delete, without "· Płytki")

Source: owner decision 2026-12-03 (PR #120 review)

## Requirement: Requires purchase marker
The system SHALL show "requires purchase" on an open task or subtask that has an unbought linked item, and on an open task when one of its open subtasks has one.

### Scenario: Last item bought
- WHEN the only unbought item linked to "Płytki" is marked bought or deleted
- THEN "Płytki" no longer shows the marker

### Scenario: Subtask purchase
- WHEN the open subtask "Fugowanie" of "Łazienka" has an unbought linked item
- THEN both "Fugowanie" and "Łazienka" show the marker

Source: .ai/specs/implemented/2026-12-02-shopping-list.md
