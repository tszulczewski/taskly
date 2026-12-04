# Filter the task list by places and search

- **Date:** 2026-12-03
- **Status:** implemented (PR #124, 2026-12-03; all open questions answered by the owner on 2026-12-03)
- **Issue:** #122 (filed 2026-12-03 from the owner's comparison with prototype R02; the navigation part is #121)
- **Design reference:** R02, `.ai/design/reference/R02-prototype.html` (`filterBar()`, `.chip`, `.btn-chip`, `.search`)

Extends: `.ai/specs/implemented/2026-11-03-order-markers-and-spaces.md` (places on tasks and subtasks, reordering)

## 📝 TLDR

Today the owner sees every task of every place on `/`. There is no way to narrow the list to one room or find a task by name. This spec proposes a filter block above quick add: a row of place chips, and under it a search field over task and subtask titles. Both narrow the list together, live, on the client. Each chip has a border and a colour dot as in prototype R02. The filter needs no API, schema or total changes, and reordering pauses while it is on.

## 📝 Problem Statement

The owner compared the app with prototype R02 on 2026-12-03. The difference they felt came from the missing room filter, not from buttons or cards (#121, owner comment). Later that day they asked for a title search under the places as well. Once places are assigned (D09, D21, D26), a list of many small jobs across rooms has to be scanned in full to pick the next job for one room, or to find a remembered one. That is the brief's core problem: choosing the next task from many small ones (R02.1 rationale). The evidence is the owner's own use; no other user was asked.

## 📝 Proposed Solution

- **A filter block** between future expenses and quick add (owner, 2026-12-03). It has two parts:
  - A row of toggle chips, one per place of the owner, in the places' order. The row is shown only when at least one place exists.
  - Under it, a search field, always shown, even with no places.
- **Places:** any selected place matches (OR).
- **Search:** it matches task and subtask **titles** only. Matching is a substring match that ignores letter case and Polish diacritics, so "lazienka", "ŁAZIENKA" and "łazienka" all find "Łazienka" (owner). It filters live on every keystroke, and a ✕ button clears it.
- **Places and search together:** a row must meet **both** (AND, owner). An empty part does not filter.
- **Tree rule** (one predicate, `matches(row)` = place condition AND text condition). For the place condition, a subtask counts with its own places plus its parent's, because subtasks often have no place of their own and "Łazienka" + "rury" must still find "Wymienić rury" under a Łazienka task.:
  - A task that matches shows with all its subtasks.
  - A task that does not match, but has a matching subtask, shows with only its matching subtasks.
- **Keep rule:** a row shown under the current filter stays shown until the filter (selection or text) changes, even if its places or title change or it is added meanwhile. Rows never vanish under the user's hands, for example while the place picker is open in that row.
- **Future expenses** and the unestimated list keep covering the whole list, and a line under the filter says so (owner).
- **Reordering pauses** while any chip is selected or the search text is not blank: `TaskList` gets no `onMove`, exactly as during a pending add (P1, P10, owner).
- **No persistence:** the filter is screen state, not in the URL, and a reload clears it (owner).

Alternatives considered:
- **All selected places (AND between chips):** rejected by the owner. Rooms rarely overlap, and a switch would be one more control.
- **Search in descriptions too:** rejected by the owner. Long texts give more accidental hits.
- **Search on Enter:** rejected by the owner. Live filtering is cheap on a list that is already loaded.
- **Filtering future expenses too:** rejected by the owner. Totals are server-side in grosze (standards §6), and the total would no longer mean D19's future expenses.
- **Hiding rows the moment they stop matching:** rejected. The place picker is anchored in the row (#90), so a toggle would unmount its own popover and lose focus (lesson 2026-11-05).
- **Server-side filtering (`GET /api/tasks?place=&q=`):** rejected. The whole list of one owner is already loaded, so it would add a contract and a cache key per filter for no gain.

### Research (market leaders)

- **Trello (labels filter + keyword), Todoist (filter by label, search), Things (tag bar + quick find):** one tap on a label narrows the list, several labels default to "any", and keyword and label combine with AND. This spec copies that.
- **Linear (filter chips):** a "Clear" action, and totals that stay for the whole view. Both are copied here.
- **Google Keep:** search ignores case and diacritics and filters live. Manual reordering pauses while a filter is on. Both are copied here.

## 📝 Delta

### Capability: task-filtering

#### ADDED Requirement: Filter tasks by places
The system SHALL show, while at least one place chip is selected, only rows that have any selected place, plus the parents of such subtasks; a matching task shows all its subtasks and a non-matching parent shows only its matching subtasks.

##### Scenario: One place
- WHEN the owner selects the chip "Łazienka"
- THEN only tasks with Łazienka and tasks with a Łazienka subtask are listed, in list order

##### Scenario: Matching subtask only
- WHEN a task without Łazienka has subtasks A (Łazienka) and B (no place) and the owner selects "Łazienka"
- THEN the task is listed with subtask A only

#### ADDED Requirement: Search tasks by title
The system SHALL show, while the search text is not blank, only rows whose title contains the text ignoring letter case and Polish diacritics, plus the parents of such subtasks, under the same tree rule, updating on every keystroke.

##### Scenario: Without diacritics
- WHEN the owner types "plytki"
- THEN tasks and subtasks titled with "płytki" are listed, with their parents

##### Scenario: Places and text together
- WHEN "Łazienka" is selected and the owner types "rury"
- THEN only rows that have Łazienka (a subtask also through its parent) and a title containing "rury" are listed, with their parents

##### Scenario: Subtask without its own place
- WHEN task "Remont łazienki" (Łazienka) has subtask "Wymienić rury" (no place), "Łazienka" is selected and the owner types "rury"
- THEN "Remont łazienki" is listed with "Wymienić rury" only

##### Scenario: Clear search
- WHEN the owner taps ✕ in the search field
- THEN the text is empty, the field keeps focus, and only the place selection (if any) filters the list

#### ADDED Requirement: Clear the whole filter
The system SHALL offer "Wyczyść filtr" while any chip is selected or the text is not blank, and it SHALL clear both; when nothing matches it SHALL show an empty state with the same action.

##### Scenario: Clear
- WHEN the owner taps "Wyczyść filtr"
- THEN no chip is pressed, the search text is empty and every task is listed in the same order

##### Scenario: Nothing matches
- WHEN no row meets the filter
- THEN the list area shows "Żadne zadanie nie pasuje do filtra." with "Wyczyść filtr"

#### ADDED Requirement: Rows stay while the filter is unchanged
The system SHALL keep a row that was shown under the current filter on screen until the selection or the search text changes, including a task added or a row whose places or title changed meanwhile.

##### Scenario: Place removed from a shown row
- WHEN the filter shows "Łazienka" tasks and the owner unticks Łazienka on one of them
- THEN that row stays listed until the owner changes the filter

##### Scenario: Task added while filtered
- WHEN the owner adds a task that does not match while the filter is on
- THEN the new task is listed and highlighted as usual

#### ADDED Requirement: Totals ignore the filter
The system SHALL keep future expenses and the unestimated list computed over the whole list while a filter is on, and SHALL say so under the filter.

##### Scenario: Filter on
- WHEN any chip is selected or the search text is not blank
- THEN the future expenses total is unchanged and the line "Pokazane: N z M zadań. Suma obejmuje całą listę." is shown

### Capability: task-ordering

#### MODIFIED Requirement: Reorder tasks and subtasks
The system SHALL let the owner move an open task or subtask by drag, keyboard or "Move up / Move down" only while no quick add is saving and no filter is on (no chip selected, blank search text); otherwise it shows no drag handles and no move items.

##### Scenario: Filter on
- WHEN any place chip is selected or the search text is not blank
- THEN no row shows a drag handle and no row menu offers "Przesuń w górę" / "Przesuń w dół"

##### Scenario: Filter cleared
- WHEN the filter is cleared
- THEN drag handles and move items are back

Frozen by: `packages/app/components/tasks/task-list-screen.test.tsx` (a new characterization test, written first, that asserts drag handles and move items exist with no add pending)

## 📝 Architecture

- **`@taskly/ui`, new `TaskFilter`** (`packages/ui/src/product/places/task-filter.tsx`). Presentational, with props:
  - `places: Place[]`, `selected: string[]`, `query: string`
  - `onPlacesChange(ids)`, `onQueryChange(text)`, `onClear()`
  - `shown: { tasks: number; total: number } | null`, `text`

  It renders the chip group (`role="group"`, toggle buttons with `aria-pressed`), the labelled search `Input` with its clear button, "Wyczyść filtr" (`TextAction`) and the status line. It has no fetch and no rules (P1).
- **`@taskly/core` (isomorphic), `foldSearchText(text)`** next to the place-name helpers in `place-rules.ts`: `NFD`, strip combining marks, map `ł`/`Ł` to `l` (they do not decompose), lower-case. It is the same family as the place-name key, which already folds case (`toLowerCase`).
- **`@taskly/app`, pure `filterTasks(views, { placeIds, query }, keep)`** in `packages/app/components/tasks/task-items.ts`, next to `toTaskItem`. It returns the views to show and the counts for the status line. The screen holds `keep: Set<string>`: ids shown under the current filter, reset when the selection or text changes.
- **`task-list-screen.tsx`:**
  - holds `selected`, `query` and `keep`
  - renders `TaskFilter` between `FutureExpenses` and `QuickAdd`
  - passes the filtered views to `TaskList`
  - sets `onMove={adding || filtering ? undefined : move}`

  `FutureExpenses` is untouched.
- No change to `@taskly/db`, API routes or query keys. The filter is view state over the `tasks` and `places` queries already loaded (`use-tasks.ts`, `use-places.ts`).

## 📝 Data Model

None. The selection and the text are component state. A place id that no longer exists in the places query (deleted elsewhere) is dropped from `selected` on the next render.

## 📝 API Contracts

None.

## 📝 UI/UX

- **Order on `/`:** heading, future expenses, **filter block**, quick add, list, all `gap-between-groups` apart.
- **Chip row:** shown when the owner has at least one place. It is hidden while places load or on a places error (the place picker reports that one). Chips wrap onto more lines (up to 20 places, D26).
- **Chip:** a toggle button with a 1 px border in the place colour, a `size-dot` dot in the place colour, and the name in the neutral text colour (Q3: the name carries the meaning). ~~There is no tinted fill (A02 "pastel pills"; owner).~~ **Changed by the owner on 2026-12-04 (PR #124 review):** the chip is filled with a tint of the place colour as in R02: 15% at rest, 40% when pressed (R02 `.chip`, `.btn-chip.on`); the chip text keeps 4.5:1 on both fills.
  - Pressed state: a 2 px border, a `Check` icon before the dot and `font-strong`, so the state does not rely on colour alone.
  - Height is `min-h-touch` on phones and `min-h-control` from 640 px (V1), with `rounded-control`, `focus-visible:focus-ring`, and both themes.
  - New tokens: border colours `border-place-1…10` mapped to the existing `--color-place-N`, as `placeBorderClass` beside `placeDotClass`. Each must reach 3:1 against `bg-list` in both themes (WCAG 1.4.11, control boundary), checked by a unit test over the token values; a failing colour uses its existing `-deep` raw value.
- **Search field:** under the chips, full width of the column. It has a visible `Label` "Szukaj w tytułach" / "Search titles" (the design system forbids an `Input` without a visible label), `type="search"` and `enterKeyHint="search"`, and a leading search icon.
  - While there is text, a ✕ icon button "Wyczyść wyszukiwanie" / "Clear search" (with `Tooltip`, N4) clears it and keeps focus in the field. Escape does the same.
  - Live filtering on every keystroke. The list is at most a few hundred rows, so there is no debounce.
- **Group label:** the chips' `role="group"` has `aria-label="Filtruj według miejsc"` / "Filter by place".
- **Clear:** `TextAction` "Wyczyść filtr" / "Clear filter" at the end of the chip row (or under the field when there are no places), only while a filter is on. It clears chips and text, and focus goes to the search field (lesson 2026-11-05).
- **Status line** (muted, under the field, only while a filter is on): "Pokazane: 5 z 12 zadań. Suma obejmuje całą listę." / "Showing 5 of 12 tasks. The total covers the whole list."
  - Counts are top-level tasks.
  - It is a polite live region, so a screen reader hears the result of a toggle or of typing.
- **Empty result:** `EmptyState` "Żadne zadanie nie pasuje do filtra." with a "Wyczyść filtr" button.
- **Reordering paused:** handles and move items disappear, as during a pending add. There is no extra message; the status line shows that a filter is on.
- **Texts:** a `taskFilterText` pair (`plTaskFilterText` / `defaultTaskFilterText`) in `uiText`, Polish with the *ty* form (L3).

Proposal mockups (illustrative, not accepted): [`assets/task-list-place-filter/mockup-01-desktop-light.png`](../assets/task-list-place-filter/mockup-01-desktop-light.png) (from 640 px, light theme, "Łazienka" selected, search "rury") and [`assets/task-list-place-filter/mockup-02-phone-dark.png`](../assets/task-list-place-filter/mockup-02-phone-dark.png) (390 px, dark theme, "Łazienka" selected, no text).

Prototype: none accepted. R02 is a reference (`.ai/design/reference.md` R02.3). This spec takes its bordered chip with a dot and its search field (owner, 2026-12-03), and, since 2026-12-04 (owner), its tinted fill too.

## 📝 Edge Cases & Failure Scenarios

- **Place deleted while selected** (here or in another tab): it leaves `selected`. If no chip and no text are left, the filter is off and moves return.
- **Last place deleted:** the chip row disappears and the search stays (owner).
- **Place renamed or recoloured:** the chip follows the places query, and the selection is kept by id.
- **Whitespace-only text:** it counts as blank, so there is no filter. Leading and trailing spaces are ignored and inner spaces are kept.
- **Text with "ł" / "Ł":** folded to "l" both ways, because NFD does not decompose them (a unit test pins it).
- **Tasks refetch fails while filtering:** the existing error handling is unchanged; the filter applies to whatever `TaskList` shows.
- **A shown row completed:** it moves to the end of the list as today and stays shown (keep rule).
- **A subtask added under a shown task:** shown, because the parent matched or was kept. A new subtask of a non-matching parent is kept by the keep rule.
- **Delete while filtering:** unchanged; the row disappears after the dialog.
- **Notice or row error on a hidden row** (for example a refused save after a filter change): the message is not visible. This is accepted for version 1 and noted as a risk.

## 📝 Risks & Impact Review

- **Design decisions superseded, owner-requested 2026-12-03 (#122):**
  - P4 "a list with filters" was not built; record a dated POSTEP entry.
  - Q3/R02.3 say a place is a dot with neutral text; the new bordered chip is for the filter only, and row `PlaceTag`s stay as they are.
  - Update `.ai/docs/design-system.md` (Components table, "Not built on purpose") and `.ai/design/reference.md`.
- **No hard-to-reverse surfaces:** no schema, API, URL or stored state. Removing the feature means deleting one component and two functions.
- **Hidden-row messages:** see Edge Cases. Low impact for one owner.

## 📝 Decisions in play

- Relies on D09, D21 (places on tasks and subtasks), D26 (places per owner, colours), D19 (future expenses is the one summary), R10/R12 (total rules, unchanged), D25 (reordering rules, paused under a filter).
- Supersedes, for the filter only: design system P4 ("list with filters") and an extension of Q3 (bordered chip). Approved by the owner on 2026-12-03 in #122 and PR #123.

## 📋 Phasing

- **Phase 1:** `TaskFilter` in `@taskly/ui` with tokens, stories and tests, plus `foldSearchText` in `@taskly/core`. Shippable on its own; nothing uses it yet.
- **Phase 2:** filtering on `/` with the keep rule, the status line, paused reordering, browser tests and docs.

## 📋 Implementation Plan

### Phase 1 — TaskFilter component and text folding

1. Add `foldSearchText` to `packages/core/src/place-rules.ts`, exported from `@taskly/core`. Unit-test case, diacritics (ą ć ę ł ń ó ś ź ż and capitals) and whitespace.
2. Add `border-place-1…10` theme tokens on the existing place colours and `placeBorderClass` in `packages/ui/src/product/places/types.ts`. Add a unit test checking 3:1 against `bg-list` for both themes, and switch any failing colour to its `-deep` value. `npm run check:tokens` stays green.
3. Build `TaskFilter` (`task-filter.tsx`) with the props above, an English default text and a Polish text set. Add unit tests for: toggling a chip; typing; ✕ and Escape clearing the text with focus kept; "Wyczyść filtr" clearing both with focus to the field; no chip row without places; the status line; the pressed state. Coverage must be 100%.
4. Add stories: none selected, chips + text, 20 places wrapping, no places, and Polish. Run axe in both themes with a `play` test of keyboard use (`npm run test:storybook`). Add `TaskFilter` to the `@taskly/ui` barrel.

### Phase 2 — Filtering on the task list

5. **Characterize:** in `task-list-screen.test.tsx`, add a test asserting that drag handles and the move menu items are present with no add pending. Run it green on unchanged code and commit it alone.
6. Add `filterTasks(views, { placeIds, query }, keep)` to `task-items.ts`, with unit tests for:
   - places only, text only, and both (AND)
   - a subtask without places matching through its parent's place
   - a matching task with all its subtasks, and a non-matching parent with only its matching subtasks
   - nothing matching, kept ids, an empty filter returning all, and the counts
7. Wire it in `task-list-screen.tsx`:
   - `selected`, `query` and `keep` state: reset `keep` on any filter change, add the shown ids each render, drop deleted place ids
   - `TaskFilter` between `FutureExpenses` and `QuickAdd`, plus the empty state
   - `onMove` undefined while filtering

   Update the step-5 test to the new scenarios (moves hidden while filtering, back after clear).
8. Add a browser integration test `test/task-filter-browser.integration.test.ts`:
   - select a place and check the rows; type without diacritics and check the rows; combine both
   - untick a place in a shown row and see it stay
   - clear the filter; reorder is unavailable while filtered

   Use `browser.rowAction` for row menus (lesson 2026-11-24) and `typeInto` for the field (lesson 2026-11-17). Run the whole browser suite (lesson 2026-11-23, taller layout).
9. Docs: a dated `packages/ui/POSTEP.md` entry (P4 superseded for the task filter, bordered chip). Update the `.ai/docs/design-system.md` Components table and the "Not built on purpose" line, and the `.ai/design/reference.md` conflicts table.
10. **Archive the Delta** into `.ai/specs/capabilities/task-filtering.md` and `.ai/specs/capabilities/task-ordering.md`.

## Owner decisions (2026-12-03)

These replace the autonomous defaults of the first version of this spec.

| # | Question | Answer |
|---|---|---|
| Q1 | Several places: any or all? | Any (OR), no switch |
| Q2 | Future expenses while filtered? | Whole list, unchanged, with a line saying so |
| Q3 | Reorder while filtered? | Paused |
| Q4 | Chip tint; do row tags change? | Border + dot, no tint; row tags unchanged (2026-12-04, owner: tinted fill as R02) |
| Q5 | Keep the filter across reloads? | No |
| Q6 | Rows that change or are added while filtered? | Stay shown until the filter changes (default, not questioned) |
| Q7 | Where is the filter? | Above quick add, search field under the places |
| Q8 | What does search match? | Titles of tasks and subtasks |
| Q9 | Places + search? | Both must match (AND) |
| Q10 | When does the list narrow? | Live, on every keystroke |
| Q11 | Case and Polish letters? | Ignored ("lazienka" finds "Łazienka") |
| Q12 | No places yet? | Only the search field is shown |
| Q13 | Does a subtask without the place match through its parent? | Yes, for the place condition a subtask counts with its parent's places (found while drawing the mockup; confirmed by the owner) |
