# Capability: task-ordering

Lets the owner put tasks and subtasks in their own order.

## Requirement: Reorder tasks and subtasks
The system SHALL let the owner move an open task or subtask by drag, keyboard or "Move up / Move down" only while no quick add is saving and no filter is on (no chip selected, blank search text); otherwise it shows no drag handles and no move items.

### Scenario: Filter on
- WHEN any place chip is selected or the search text is not blank
- THEN no row shows a drag handle and no row menu offers "Przesuń w górę" / "Przesuń w dół"

### Scenario: Filter cleared
- WHEN the filter is cleared
- THEN drag handles and move items are back

Source: .ai/specs/implemented/2026-12-03-task-list-place-filter.md
