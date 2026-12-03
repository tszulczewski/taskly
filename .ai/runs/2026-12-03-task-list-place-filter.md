# Filter the task list by places and search — implementation run

- **Date:** 2026-12-03
- **Spec:** .ai/specs/implemented/2026-12-03-task-list-place-filter.md (spec PR #123, merged; issue #122)
- **Outcome:** in progress

Source doc: .ai/specs/implemented/2026-12-03-task-list-place-filter.md

## Goal

The owner can narrow the task list on `/` by place chips (OR) and a live title search that ignores case and Polish diacritics (AND between the two), with the keep rule, an unchanged future-expenses total, and reordering paused while a filter is on.

## Scope

- `@taskly/core`: `foldSearchText` in `place-rules.ts`.
- `@taskly/ui`: `border-place-1…10` tokens, `placeBorderClass`, `TaskFilter` + texts + stories.
- `@taskly/app`: `filterTasks` in `task-items.ts`, wiring in `task-list-screen.tsx`, browser integration test.
- Docs: POSTEP entry, design-system.md, design reference conflicts table, capability specs (Delta archive).

## Non-goals

- No API, schema, query-key or total changes; no URL persistence; row `PlaceTag`s unchanged; no filtering of future expenses.

## Implementation Plan

Phases and steps follow the spec's Implementation Plan one-to-one (steps 1–10).

## Risks

- New border tokens may miss 3:1 against `bg-list` in one theme; the spec allows the `-deep` value then.
- Browser tests on a taller layout (lessons 2026-11-23/24): use `browser.rowAction` and `typeInto`, run the whole suite.
- Messages on hidden rows are not visible (accepted for v1 by the spec).

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles.

### Phase 1: TaskFilter component and text folding

- [x] 1.1 Add foldSearchText to core — acff1b6
- [x] 1.2 Add place border tokens and placeBorderClass with a contrast test — b8d0af0
- [x] 1.3 Build TaskFilter with texts and unit tests — 396e866
- [x] 1.4 Add TaskFilter stories and export it from the barrel — ea05756

### Phase 2: Filtering on the task list

- [ ] 2.1 Characterize reordering controls on the task list screen
- [ ] 2.2 Add filterTasks with unit tests
- [ ] 2.3 Wire the filter into the task list screen
- [ ] 2.4 Add the task filter browser integration test
- [ ] 2.5 Update design docs
- [ ] 2.6 Archive the spec Delta into capability specs

## Steps taken

## Files changed

## Verification (commands run and results)

## Problems / open questions

## Lessons recorded (links into .ai/lessons.md)
