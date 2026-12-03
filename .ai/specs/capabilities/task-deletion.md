# Capability: task-deletion

The owner deletes a task or subtask after one question that names what goes with it.

## Requirement: Delete confirmation
The system SHALL ask before deleting a task or subtask, naming the subtasks that go with it and the unbought purchases linked to the row or its subtasks that the user may see (shopping-list: Purchases follow their shopping list), and SHALL delete those purchases with it. Bought linked items, and those on a shopping list the user is no member of, stay on their list without their link.

### Scenario: Task with purchases
- WHEN the owner deletes "Płytki", which has 2 unbought purchases "Klej", "Fuga"
- THEN the dialog says it also deletes "2 niekupione zakupy: Klej, Fuga", and confirming removes the task and both items

### Scenario: Purchases changed while open
- WHEN another device adds a purchase to "Płytki" after the dialog opened, and the owner confirms
- THEN the server answers 409, nothing is deleted, and the dialog shows the current purchases with "Zakupy się zmieniły. Sprawdź i potwierdź ponownie."

Source: .ai/specs/implemented/2026-12-02-shopping-list.md
