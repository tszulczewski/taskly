# Capability: task-completion

The owner completes a task or subtask, asked once when open subtasks or unbought purchases are involved.

## Requirement: Completion confirmation
The system SHALL complete a task or subtask at once when it has no open subtasks and no unbought linked purchases. Otherwise it SHALL ask once, in one dialog that names the open subtasks (completed with it, R09) and lists the unbought purchases of the row and its subtasks that the user may see (shopping-list: Purchases follow their shopping list), with a choice between "Oznacz jako kupione" and "Usuń z listy" applied to all of them, and "Anuluj", which changes nothing.

### Scenario: Purchases only
- WHEN the owner checks "Płytki", which has no subtasks and 1 unbought purchase
- THEN the dialog lists that purchase. Confirming with "Oznacz jako kupione" completes the task and moves the item to the bought section

### Scenario: Subtasks and purchases
- WHEN the owner checks "Łazienka", which has 2 open subtasks and 1 unbought purchase on one of them
- THEN one dialog names both; confirming with "Usuń z listy" completes the task and its subtasks and deletes the item

### Scenario: Reopen
- WHEN the owner reopens a task completed with "Oznacz jako kupione"
- THEN its items stay bought and the marker does not come back

Source: .ai/specs/implemented/2026-12-02-shopping-list.md
