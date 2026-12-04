# Filter the task list by places and search — implementation run

- **Date:** 2026-12-03
- **Spec:** .ai/specs/implemented/2026-12-03-task-list-place-filter.md (spec PR #123, merged; issue #122)
- **Outcome:** success (awaiting the owner's review and phone QA)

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

PR: #124

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles.

### Phase 1: TaskFilter component and text folding

- [x] 1.1 Add foldSearchText to core — acff1b6
- [x] 1.2 Add place border tokens and placeBorderClass with a contrast test — b8d0af0
- [x] 1.3 Build TaskFilter with texts and unit tests — 396e866
- [x] 1.4 Add TaskFilter stories and export it from the barrel — ea05756

### Phase 2: Filtering on the task list

- [x] 2.1 Characterize reordering controls on the task list screen — 486db4b
- [x] 2.2 Add filterTasks with unit tests — ac41349
- [x] 2.3 Wire the filter into the task list screen — 8b1c5b7
- [x] 2.4 Add the task filter browser integration test — ece419f
- [x] 2.5 Update design docs — 60886c9, 3f8fbdf
- [x] 2.6 Archive the spec Delta into capability specs — e011621

### Phase 3: Owner review fixes (2026-12-04)

- [x] 3.1 Fill the place chips with a tint of their colour as in R02 — ace93e6

## Steps taken

- Worktree `/var/www/taskly-worktrees/task-list-place-filter` off `origin/main` (d3d2ee9), `npm ci`; draft PR #124 opened after the plan commit.
- Phase 1: `foldSearchText` (NFD, marks dropped, ł/Ł → l, lower-case, trimmed). All ten place colours already reach ≥3.5:1 on `bg-list` in both themes (dark 3.55–6.46, light 3.62–4.88), so `border-place-N` maps straight to `color-place-N`; no `-deep` switch was needed. The pressed chip's 2px border needed a token (`--border-width-pressed`; `border-2` is not in the theme and `check:tokens` refuses it) and a `pressed-frame` utility (not `border-*`: tailwind-merge would read it as a border colour and drop the place colour) whose negative margin keeps neighbours from shifting. New POSTEP decision id **X2** (X1 was the last).
- Phase 2: characterization test committed alone (486db4b), then rewritten into the filter scenario in 8b1c5b7. Keep rule: the screen holds `keep` (rows shown under the current filter) and `seen` (rows as last rendered); rows that appear since the last render (a quick add's pending row and its saved id, a new subtask) join `keep`, so they stay listed. State is adjusted during render (guarded, settles in one extra pass); a filter change empties `keep`. A selected place that leaves the places query drops out of the effective selection.
- Spec moved to `implemented/` with the Delta archived to `capabilities/task-filtering.md` and `capabilities/task-ordering.md` (new files).

## Files changed

- core: `place-rules.ts` (+test). ui: `task-filter.tsx` (+test), `places/text.ts`, `places/types.ts`, `place-borders.test.ts`, `locale.ts` (+test), `index.ts`, `styles/{tokens,theme,base}.css`, Storybook `TaskFilter.{stories.tsx,mdx}`, catalog, StartHere, WhatIsMissing, PlaceTag/PlacePicker MDX, `POSTEP.md`. app: `task-items.ts` (+test), `task-list-screen.tsx` (+test). test: `task-filter-browser.integration.test.ts`. docs: `.ai/docs/design-system.md`, `.ai/design/reference.md`, capability specs, spec move.

## Verification (commands run and results)

- `format:check`, `lint`, `check:agents`, `test:env-scripts`, `typecheck`: pass.
- `npm test`: 108 files, 1585 tests, 100% statements/branches/functions/lines (first run failed: the contrast test read `theme.css` as text and Prettier had wrapped a declaration with a trailing comment; comment moved to its own line).
- `npm run build`: pass. `npm run audit` (`--audit-level=high`): pass; 4 moderate advisories pre-exist, no dependency changed.
- `packages/ui`: `check:tokens` pass; `test:storybook` 124 files / 1014 tests in both themes, axe included (first run failed the Components catalog check: a new page must be listed in `blocks/catalog.ts`; fixed in 3f8fbdf); `build-storybook` pass.
- `test:integration`: no Docker on this machine, so it ran against a throwaway `embedded-postgres` 16 in the scratchpad via `TEST_DATABASE_URL`, with a short `TMPDIR`. New suite 3/3 (first run caught a DB check made before the optimistic untick reached the server; now polled).
- Full `test:integration`, first run: 3 failures. Two were `subtasks-browser` AC2/AC4, where the row menu item was "outside the viewport". A probe showed a 361px menu placed above a trigger at y≈306 in the 577px window (top −59). The filter block had moved the list down, and `MenuContent` had no height cap. Fixed in the primitive (`max-h-overlay` + `overflow-y-auto`, an extension of D3), not in the test helper; the subtasks suite then passed 6/6. The third was `auth-http` "refuses even the right password while limited and accepts it after the window" (429 after the `X-Retry-After` wait). It fails the same way on a build of `origin/main` against the same local database, so it is environmental, not this change. Final full run: 354 passed, 7 skipped, 1 failed (that auth test). CI runs the suite on Testcontainers.
- QA screenshots (temporary, uncommitted harness on the same build) showed pressed chips with a white border: `cn` (tailwind-merge) dropped `border-place-N` next to the `border-pressed` utility. Renamed it to `pressed-frame` and added a unit assertion (657ecf0). After that the gate was re-run: format, lint, check:agents, typecheck, `npm test` (1585, 100%), check:tokens, `test:storybook` (1014), build, build-storybook, and the task-filter + places browser suites (14/14) all pass.
- Step 10 (`om-auto-review-pr`) was not run: the owner reviews PRs themselves and asked not to start review agents (memory, AGENTS.md).

## Problems / open questions

- Rows hidden by the filter unmount, so an expanded task that is filtered out and shown again comes back collapsed (expansion lives in `TaskRow`). Not covered by the spec; noted for the owner.
- Messages on hidden rows are not visible (accepted by the spec for version 1).

## Lessons recorded (links into .ai/lessons.md)

- 2026-12-03 — Storybook catalog entry for a new component page; CSS-as-text tests vs Prettier wrapping.
- 2026-12-03 — Integration tests without Docker on a throwaway `embedded-postgres`.
- 2026-12-03 — Custom utilities named `border-*` lose to tailwind-merge next to a colour class.

## Resume 2026-12-04: chip fill (owner review)

- Owner on PR #124: the place filter chips should be filled with their colour, as in the R02 prototype. This reverses X2's "no tinted fill" for the filter chip only; row `PlaceTag`s stay a dot and a name (A02).
- R02 code: `.chip` background `color-mix(var(--c) 15%, surface)`, `.btn-chip.on` 40% with a full-colour border. Built as tokens `--place-chip-fill` (15%) and `--place-chip-fill-pressed` (40%), utilities `bg-place-fill-N` / `bg-place-fill-pressed-N` mixing with `transparent` (so the tint lies on whatever surface the chip sits on), maps `placeFillClass` / `placeFillPressedClass`. Full-colour border and the pressed frame, check and strong text unchanged.
- New unit test: chip text ≥ 4.5:1 on both fills over `bg-page` and `bg-list` in both themes — all pass, no colour change needed.
- Docs: spec (amendment marked, owner 2026-12-04), `POSTEP.md` (X2 change), `TaskFilter.mdx`, `.ai/design/reference.md`.
- Verification (worktree with its own `npm ci`; the first typecheck failed because `@taskly/*` resolved to the main checkout's stale `node_modules`): format:check, lint, check:agents, test:env-scripts, typecheck pass; `npm test` 1593 tests, 100% coverage; build, audit pass; `packages/ui` check:tokens, test:storybook (1014, both themes, axe), build-storybook pass; `test:integration` on a throwaway `embedded-postgres` 16: 358 passed, 7 skipped, 0 failed.
- Screenshots of the Task filter stories (light and dark) taken from the built Storybook for the PR.
- `om-auto-review-pr` not run: the owner reviews PRs themselves (no review agents).


## Resume 2026-12-04: `om-auto-fix-pr` (owner-invoked)

- The owner ran `/om-auto-fix-pr 124`. Main was already merged in (`28c7103`), and the PR had no conflicts.
- `om-auto-review-pr --autofix` re-reviewed the changes since the last approved head `1b63566` (chip fill, `ace93e6`, `7516e85`). It found no blockers, majors or minors, and no reviewer asks were left open. One nit was declined with a reason: Tailwind adds an opaque `var(--color-place-N)` fallback for browsers without `color-mix`. Every browser Tailwind v4 supports has `color-mix`, so that fallback never applies.
- Local gate at `7516e85`: format:check, lint, check:agents, test:env-scripts, typecheck, `npm test` (1593 tests, 100%), build and audit all passed. The built CSS has `bg-place-fill-N` behind `@supports (color: color-mix(...))`. `test:integration` was skipped locally (no Docker); CI's Testcontainers job passed it on `7516e85`.
- CI: every GitHub Actions job passed on `7516e85`. The SonarCloud automatic analysis failed on SonarCloud's side: check conclusion `cancelled`, quality gate OK, 0 issues. GitHub returns 404 when anyone but the SonarCloud app re-requests its check. This commit re-triggers the analysis.
