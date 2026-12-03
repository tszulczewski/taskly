# Capability: task-filtering

Lets the owner narrow the task list by places and by a search over titles.

## Requirement: Filter tasks by places
The system SHALL show, while at least one place chip is selected, only rows that have any selected place, plus the parents of such subtasks; a matching task shows all its subtasks and a non-matching parent shows only its matching subtasks.

### Scenario: One place
- WHEN the owner selects the chip "Łazienka"
- THEN only tasks with Łazienka and tasks with a Łazienka subtask are listed, in list order

### Scenario: Matching subtask only
- WHEN a task without Łazienka has subtasks A (Łazienka) and B (no place) and the owner selects "Łazienka"
- THEN the task is listed with subtask A only

Source: .ai/specs/implemented/2026-12-03-task-list-place-filter.md

## Requirement: Search tasks by title
The system SHALL show, while the search text is not blank, only rows whose title contains the text ignoring letter case and Polish diacritics, plus the parents of such subtasks, under the same tree rule, updating on every keystroke.

### Scenario: Without diacritics
- WHEN the owner types "plytki"
- THEN tasks and subtasks titled with "płytki" are listed, with their parents

### Scenario: Places and text together
- WHEN "Łazienka" is selected and the owner types "rury"
- THEN only rows that have Łazienka (a subtask also through its parent) and a title containing "rury" are listed, with their parents

### Scenario: Subtask without its own place
- WHEN task "Remont łazienki" (Łazienka) has subtask "Wymienić rury" (no place), "Łazienka" is selected and the owner types "rury"
- THEN "Remont łazienki" is listed with "Wymienić rury" only

### Scenario: Clear search
- WHEN the owner taps ✕ in the search field
- THEN the text is empty, the field keeps focus, and only the place selection (if any) filters the list

Source: .ai/specs/implemented/2026-12-03-task-list-place-filter.md

## Requirement: Clear the whole filter
The system SHALL offer "Wyczyść filtr" while any chip is selected or the text is not blank, and it SHALL clear both; when nothing matches it SHALL show an empty state with the same action.

### Scenario: Clear
- WHEN the owner taps "Wyczyść filtr"
- THEN no chip is pressed, the search text is empty and every task is listed in the same order

### Scenario: Nothing matches
- WHEN no row meets the filter
- THEN the list area shows "Żadne zadanie nie pasuje do filtra." with "Wyczyść filtr"

Source: .ai/specs/implemented/2026-12-03-task-list-place-filter.md

## Requirement: Rows stay while the filter is unchanged
The system SHALL keep a row that was shown under the current filter on screen until the selection or the search text changes, including a task added or a row whose places or title changed meanwhile.

### Scenario: Place removed from a shown row
- WHEN the filter shows "Łazienka" tasks and the owner unticks Łazienka on one of them
- THEN that row stays listed until the owner changes the filter

### Scenario: Task added while filtered
- WHEN the owner adds a task that does not match while the filter is on
- THEN the new task is listed and highlighted as usual

Source: .ai/specs/implemented/2026-12-03-task-list-place-filter.md

## Requirement: Totals ignore the filter
The system SHALL keep future expenses and the unestimated list computed over the whole list while a filter is on, and SHALL say so under the filter.

### Scenario: Filter on
- WHEN any chip is selected or the search text is not blank
- THEN the future expenses total is unchanged and the line "Pokazane: N z M zadań. Suma obejmuje całą listę." is shown

Source: .ai/specs/implemented/2026-12-03-task-list-place-filter.md
