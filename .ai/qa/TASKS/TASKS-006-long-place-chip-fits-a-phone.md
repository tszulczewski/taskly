# TASKS-006 — A long place chip fits a phone

| Field | Value |
| --- | --- |
| Implementation | [`test/task-filter-browser.integration.test.ts`](../../../test/task-filter-browser.integration.test.ts) › `keeps a maximum-length place chip inside a 320px viewport, including when pressed` |
| Category | TASKS |
| Priority | Medium |
| Type | UI |
| Source requirement | `.ai/specs/implemented/2026-12-03-task-list-place-filter.md`, UI/UX (wrapping chips and phone touch targets) |
| Prerequisites | The test creates a signed-in owner with a 30-character place name. |

## Scenario

Given a 320px viewport and a maximum-length place name with no spaces, when the owner opens the task list and presses the place chip, then the whole chip fits within the viewport and keeps its phone touch target.

## Steps

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Open the task list at 320px. | The long place chip is visible, fits horizontally and is at least 44px tall. |
| 2 | Press the chip. | The chip reports its pressed state and still meets both size constraints. |
