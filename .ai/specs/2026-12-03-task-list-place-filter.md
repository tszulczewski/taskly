# Filter the task list by places

- **Date:** 2026-12-03
- **Status:** draft
- **Issue:** #122 (filed 2026-12-03 from the owner's comparison with prototype R02; the navigation part is #121)
- **Design reference:** R02, `.ai/design/reference/R02-prototype.html` (`filterBar()`, `.chip`, `.btn-chip`)

Extends: `.ai/specs/implemented/2026-11-03-order-markers-and-spaces.md` (places on tasks and subtasks, reordering)

## 📝 TLDR

Today the owner sees every task of every place on `/` and cannot narrow the list to one room. This spec proposes a row of place chips above the task list: tapping one or more chips shows only the tasks of those places, until "Clear filter". Each chip has a border and a colour dot, as in prototype R02. The filter is client-side over the already-loaded list: no API, schema or total changes. Reordering pauses while a filter is on.

## 📝 Problem Statement

The owner compared the app with prototype R02 on 2026-12-03. The visual difference they felt came from the missing room filter, not from buttons or cards (#121, owner comment). With places assigned (D09, D21, D26), a list of many small jobs across rooms has to be scanned in full to pick the next job for one room. That is the brief's core problem: choosing the next task from many small ones (R02.1 rationale). Evidence is the owner's own use; no other user was asked.

## 📝 Proposed Solution

- A `PlaceFilter` row between quick add and the task list, one toggle chip per place of the owner, in the places' order. It is shown only once places are loaded and at least one exists.
- Selecting chips filters the rows on the client. **Any** selected place matches (OR).
  - A task that matches shows with all its subtasks.
  - A task that does not match, but has a matching subtask, shows with only its matching subtasks, so the subtask keeps its context.
- A row shown under the current filter **stays shown** until the filter changes, even if its places change or it is added while filtering. Rows never vanish under the user's hands, for example while the place picker is open in that row.
- **Future expenses** and the unestimated list keep covering the whole list. While a filter is on, a muted line under the chips says so.
- **Reordering pauses** while a filter is on: `TaskList` gets no `onMove`, exactly as during a pending add (P1, P10).
- The selection lives in screen state. It is not saved and not in the URL, and a reload clears it.

Alternatives considered:
- **All selected places (AND):** rejected for now. Rooms are mostly disjoint, so AND usually shows nothing. The prototype's any/all switch adds a control the design system does not have.
- **Filtering future expenses too:** rejected. Totals are computed server-side in grosze (standards §6), so a filtered total needs a new API parameter. A total that changes with a view filter also blurs what "future expenses" means (D19).
- **Hiding rows the moment they stop matching:** rejected. The place picker is anchored in the row (#90), so a toggle would unmount its own popover and lose focus (lesson 2026-11-05).
- **Server-side filtering (`GET /api/tasks?place=`):** rejected. The list is already fully loaded for one owner, so it would add a contract and a cache key per filter for no gain.

### Research (market leaders)

- **Trello (labels filter), Todoist (filter by label), Things (tag bar):** a single tap on a label narrows the list, and several labels default to "any". Trello offers an any/all switch; this spec copies the default and skips the switch.
- **Linear (filter chips):** shows active filters as removable chips with a "Clear" action, and keeps the totals of the whole view separate from the filter. This spec copies "Clear filter" and the unchanged total.
- **Google Keep (labels):** filtering pauses manual reordering of pinned notes. This matches pausing moves here.

## 📝 Delta

### Capability: task-filtering

#### ADDED Requirement: Filter tasks by places
The system SHALL show, while at least one place chip is selected, only the tasks that have any selected place, plus the tasks that have a subtask with one; a matching task shows all its subtasks and a non-matching parent shows only its matching subtasks.

##### Scenario: One place
- WHEN the owner selects the chip "Łazienka"
- THEN only tasks with Łazienka and tasks with a Łazienka subtask are listed, in list order, and "Wyczyść filtr" is shown

##### Scenario: Matching subtask only
- WHEN a task without Łazienka has subtasks A (Łazienka) and B (no place) and the owner selects "Łazienka"
- THEN the task is listed with subtask A only

##### Scenario: Clear
- WHEN the owner taps "Wyczyść filtr"
- THEN every task is listed again in the same order and no chip is pressed

##### Scenario: Nothing matches
- WHEN no task or subtask has a selected place
- THEN the list area shows an empty state with "Wyczyść filtr"

#### ADDED Requirement: Rows stay while the filter is unchanged
The system SHALL keep a row that was shown under the current selection on screen until the selection changes, including a task added or a row whose places changed meanwhile.

##### Scenario: Place removed from a shown row
- WHEN the filter shows "Łazienka" tasks and the owner unticks Łazienka on one of them
- THEN that row stays listed until the owner changes the selection

##### Scenario: Task added while filtered
- WHEN the owner adds a task without places while the filter is on
- THEN the new task is listed and highlighted as usual

#### ADDED Requirement: Totals ignore the filter
The system SHALL keep future expenses and the unestimated list computed over the whole list while a filter is on, and SHALL say so under the chips.

##### Scenario: Filter on
- WHEN any chip is selected
- THEN the future expenses total is unchanged and the line "Suma obejmuje całą listę." is shown

### Capability: task-ordering

#### MODIFIED Requirement: Reorder tasks and subtasks
The system SHALL let the owner move an open task or subtask by drag, keyboard or "Move up / Move down" only while no quick add is saving and no place filter is on; otherwise it shows no drag handles and no move items.

##### Scenario: Filter on
- WHEN any place chip is selected
- THEN no row shows a drag handle and no row menu offers "Przesuń w górę" / "Przesuń w dół"

##### Scenario: Filter cleared
- WHEN the filter is cleared
- THEN drag handles and move items are back

Frozen by: `packages/app/components/tasks/task-list-screen.test.tsx` (a new characterization test, written first, that asserts drag handles and move items exist with no add pending)

## 📝 Architecture

- **`@taskly/ui`, new `PlaceFilter`** (`packages/ui/src/product/places/place-filter.tsx`). Presentational: `places: Place[]`, `selected: string[]`, `onChange(ids)`, `onClear()` and `text`. It renders a `role="group"` of toggle buttons (`aria-pressed`) with the "Wyczyść filtr" `TextAction`. No fetch and no rules (P1).
- **`@taskly/app`, pure filter** `filterByPlaces(views, selected, keep)` in `packages/app/components/tasks/task-items.ts`, next to `toTaskItem`. It returns the views to show, and the screen holds `keep: Set<string>` (ids shown under the current selection, reset when the selection changes).
- **`task-list-screen.tsx`** holds `selected` and `keep`, renders `PlaceFilter` between `QuickAdd` and the alerts, passes the filtered views to `TaskList` and sets `onMove={adding || filtering ? undefined : move}`. `FutureExpenses` is untouched.
- No change to `@taskly/core`, `@taskly/db`, API routes or query keys. The filter is view state over the `tasks` and `places` queries already loaded (`use-tasks.ts`, `use-places.ts`).

## 📝 Data Model

None. The selection is component state. A place id that no longer exists in the places query (deleted elsewhere) is dropped from `selected` on the next render.

## 📝 API Contracts

None.

## 📝 UI/UX

- **Placement:** under quick add, above the list, `gap-between-groups` like the other blocks. Hidden while places load, on a places error (the place picker reports that one) and when the owner has no places.
- **Chip:** a toggle button with a 1 px border in the place colour, a `size-dot` dot in the place colour, and the place name in the neutral text colour (Q3: the name carries the meaning). There is no tinted fill (A02 "pastel pills").
  - Pressed state: a 2 px border, a `Check` icon before the dot and `font-strong`, so the state does not rely on colour alone.
  - Height is `min-h-touch` on phones and `min-h-control` from 640 px (V1), with `rounded-control`, `focus-visible:focus-ring`, and both themes.
  - Chips wrap onto more lines (up to 20 places, D26).
  - New tokens: border colours `border-place-1…10` mapped to the existing `--color-place-N`, as `placeBorderClass` beside `placeDotClass`. Each must reach 3:1 against `bg-list` in both themes (WCAG 1.4.11, control boundary), checked by a unit test over the token values; a failing colour uses its existing `-deep` raw value.
- **Group label:** visible "Miejsca" heading text is not needed; `aria-label="Filtruj według miejsc"` / "Filter by place".
- **Clear:** `TextAction` "Wyczyść filtr" / "Clear filter" at the end of the row, only while something is selected. After it, focus goes to the first chip (lesson 2026-11-05).
- **Status line** (muted, under the chips, while filtering): "Pokazane: 5 z 12 zadań. Suma obejmuje całą listę." / "Showing 5 of 12 tasks. The total covers the whole list." Counts are top-level tasks. It is a polite live region, so a screen reader hears the result of a toggle.
- **Empty result:** `EmptyState` "Żadne zadanie nie ma wybranych miejsc." with a "Wyczyść filtr" button.
- **Reordering paused:** handles and move items disappear, as during a pending add. There is no extra message; the status line explains the filter.
- **Texts:** in `plTaskText` / `defaultTaskText` (or a `placeFilterText` pair), Polish with the *ty* form (L3).

Proposal mockups (illustrative, not accepted): [`assets/task-list-place-filter/mockup-01-desktop-light.png`](assets/task-list-place-filter/mockup-01-desktop-light.png) (from 640 px, light theme, "Łazienka" selected) and [`assets/task-list-place-filter/mockup-02-phone-dark.png`](assets/task-list-place-filter/mockup-02-phone-dark.png) (390 px, dark theme). Both show a non-matching parent ("Instalacja elektryczna") with only its matching subtask.

Prototype: none accepted. R02 is a reference (`.ai/design/reference.md` R02.3): this spec takes its bordered chip with a dot, per the owner on 2026-12-03, and drops the tinted fill.

## 📝 Edge Cases & Failure Scenarios

- **Place deleted while selected** (here or in another tab): it leaves `selected`. If nothing is left selected, the filter is off and moves return.
- **Place renamed or recoloured:** the chip follows the places query, and the selection is kept by id.
- **Tasks refetch fails while filtering:** the existing error handling is unchanged; the filter applies to whatever `TaskList` shows.
- **A shown row completed:** it moves to the end of the list as today and stays shown (the keep rule).
- **A subtask added under a shown task:** shown, because the parent matched or was kept, and its subtasks are filtered only when the parent does not match. A new subtask of a non-matching parent is kept by the keep rule.
- **Delete while filtering:** unchanged; the row disappears after the dialog.
- **Notice or row error on a hidden row** (for example a refused save after a filter change): the message is not visible. This is accepted for version 1 and noted as a risk.

## 📝 Risks & Impact Review

- **Design decisions superseded, owner-requested 2026-12-03 (#122):**
  - P4 "a list with filters" was not built; record a dated POSTEP entry.
  - Q3/R02.3 say a place is a dot with neutral text; the new bordered chip is for the filter only, and row `PlaceTag`s stay as they are.
  - Update `.ai/docs/design-system.md` (Components table, "Not built on purpose") and `.ai/design/reference.md`.
- **No hard-to-reverse surfaces:** no schema, API, URL or stored state. Removing the feature means deleting one component and one function.
- **Hidden-row messages:** see Edge Cases. Low impact for one owner.

## 📝 Decisions in play

- Relies on D09, D21 (places on tasks and subtasks), D26 (places per owner, colours), D19 (future expenses is the one summary), R10/R12 (total rules, unchanged), D25 (reordering rules, paused under a filter).
- Supersedes, for the filter only: design system P4 ("list with filters") and an extension of Q3 (bordered chip). The owner must approve; the request in #122 is the evidence.

## 📋 Phasing

- **Phase 1:** `PlaceFilter` in `@taskly/ui` with tokens, stories and tests. Shippable on its own; nothing uses it yet.
- **Phase 2:** filtering on `/` with the keep rule, the status line, paused reordering, browser tests and docs.

## 📋 Implementation Plan

### Phase 1 — PlaceFilter component

1. Add `border-place-1…10` theme tokens on the existing place colours and `placeBorderClass` in `packages/ui/src/product/places/types.ts`. Add a unit test checking 3:1 against `bg-list` for both themes, and switch any failing colour to its `-deep` value. `npm run check:tokens` stays green.
2. Build `PlaceFilter` (`place-filter.tsx`) with the props above, a `text` default in English and a Polish text set. Add unit tests for toggle, clear (with focus on the first chip), the pressed state and hidden-when-empty, at 100% coverage.
3. Add stories: default, several selected, 20 places wrapping, and Polish. Run axe in both themes with a `play` test of keyboard toggling (`npm run test:storybook`). Add `PlaceFilter` to the `@taskly/ui` barrel.

### Phase 2 — Filtering on the task list

4. **Characterize:** in `task-list-screen.test.tsx`, add a test asserting that drag handles and the move menu items are present with no add pending. Run it green on unchanged code and commit it alone.
5. Add `filterByPlaces(views, selected, keep)` to `task-items.ts`, with unit tests for: a matching task with all its subtasks; a non-matching parent with only its matching subtasks; nothing matching; kept ids; empty selection returning all.
6. Wire it in `task-list-screen.tsx`: `selected` and `keep` state (reset `keep` on a selection change, add the shown ids each render, drop deleted place ids), `PlaceFilter`, the status line and empty state, and `onMove` undefined while filtering. Update the step-4 test to the new scenarios (moves hidden while filtering, back after clear).
7. Add a browser integration test `test/place-filter-browser.integration.test.ts`: select a place, check the rows; untick a place in a shown row and see it stay; clear; reorder is unavailable while filtered. Use `browser.rowAction` for row menus (lesson 2026-11-24) and run the whole browser suite (lesson 2026-11-23, taller layout).
8. Docs: a dated `packages/ui/POSTEP.md` entry (P4 superseded for the place filter, bordered chip). Update the `.ai/docs/design-system.md` Components table and the "Not built on purpose" line, and the `.ai/design/reference.md` conflicts table.
9. **Archive the Delta** into `.ai/specs/capabilities/task-filtering.md` and `.ai/specs/capabilities/task-ordering.md`.

## Resolved assumptions (autonomous defaults)

| # | Question | Chosen answer | Rationale |
|---|---|---|---|
| Q1 | Several places: any (OR) or all (AND)? | Any (OR), no switch | Rooms rarely overlap, so AND mostly shows nothing; no new control (P4). |
| Q2 | Future expenses while filtered? | Whole list, unchanged, with a line saying so | No API change; totals stay server-side (standards §6) and keep D19's meaning. |
| Q3 | Reorder while filtered? | Paused (no `onMove`) | Reuses the existing pause; positions relative to hidden siblings would be ambiguous. |
| Q4 | Chip tint, and do row tags change too? | Border + dot, no tint; row `PlaceTag`s unchanged | Closest to the owner's words and to Q3/A02; smallest surface. |
| Q5 | Keep the filter across reloads (URL)? | No, screen state only | No new contract; easy to add later. |
| Q6 | Rows whose places change, or new tasks, while filtering? | Stay shown until the selection changes | Avoids unmounting the row's open place picker and losing focus. |
