# Issue #112: "Add places" on a task row as a framed chip

- **Date:** 2026-12-02
- **Spec:** none (the issue says it is too small for a spec; extends #90 and E02-S03, `.ai/specs/implemented/2026-11-03-order-markers-and-spaces.md`)
- **Outcome:** success

## Goal

Make the row's "Add places" (#90) read as a control at a glance: a small outlined chip with "+" before the text, the height of a `PlaceTag`, after the tags. Behaviour stays: same popover, `aria-*`, focus return, disabled while pending.

Scope: `TextAction` gets `variant="chip"` (frame on an inner span, so the button keeps its whole touch target); `TaskRow`'s "Add places" uses it. Stories, docs (TextAction, TaskRow), `packages/ui/POSTEP.md`.

Non-goals: "Places…" in the "…" menu and in `QuickAdd`, `PlacePicker`, place tags (stay a dot and a name, owner 2026-12-02), wording (#111), any API or data change.

## Implementation Plan

### Phase 1: Chip

- 1.1 `TextAction variant="chip"`: outlined inner frame, hover and focus on the frame, unit tests.
- 1.2 `TaskRow` "Add places" uses the chip with "+"; unit tests updated.
- 1.3 Storybook stories and docs, `POSTEP.md` decision.

Risks: the button's box is unchanged (still `min-h-touch`), so the places browser tests (focus return, #107) should be unaffected; re-run them.

## Progress

PR: #117

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles.

### Phase 1: Chip

- [x] 1.1 TextAction chip variant — c5c5311
- [x] 1.2 TaskRow Add places uses the chip — c5c5311
- [x] 1.3 Stories, docs and POSTEP decision — c5c5311

## Steps taken

- Claimed #112 (atomic lock `refs/om-locks/issue-112`), opened draft PR #117.
- No spec: the owner's issue says it is too small for one, and the owner asked for no unrequested specs. The feature route's spec step was skipped for that reason.
- `TextAction variant="chip"`: the frame is an inner span, so the button keeps `min-h-touch` and the popover anchor, `aria-*`, focus return and pending state stay as they were. A text "+" (aria-hidden), because the 20px icon token is too big for 13px meta text.
- Issue numbers such as `#112` in Storybook/src are read as hex colours by `check:tokens`, so docs cite "decision X1" (POSTEP.md) instead.

## Files changed

`packages/ui/src/components/ui/text-action.tsx` (+ test), `packages/ui/src/product/tasks/task-row.tsx`, `tasks.test.tsx`, `test/places-browser.integration.test.ts` (meta text now "+Add places"), Storybook: `TextActionAndLink.stories.tsx`/`.mdx`, `TaskRow.stories.tsx`/`.mdx`, `packages/ui/POSTEP.md` (Etap 12, decision X1).

## Verification (commands run and results)

- format:check, lint, check:agents, test:env-scripts, typecheck, check:tokens: pass.
- `npm test`: pass, 100% statements/branches/functions/lines.
- `npm run test:storybook`: 120 files, 954 tests pass (axe in both themes).
- `npm run build-storybook`, `npm run build`: pass. Generated CSS checked: `group-hover/chip` etc. compile with the Storybook preview-state variants.
- `npm run audit`: pass (4 moderate, already there, drizzle-kit/esbuild; below the high threshold).
- `npm run test:integration` (TMPDIR=/tmp/x112): 25 files, 319 tests pass, including the places browser test (focus return, #107).
- Screenshots from Storybook at 390 px, 320 px and 1280 px, light and dark: the chip lines up with the tags, wraps cleanly and has the same height as a tag.

## Problems / open questions

- Phone QA on a real device was not done (the owner does it).

## Lessons recorded (links into .ai/lessons.md)

- 2026-12-02: `check:tokens` flags `#` + 3 or 6 hex digits (for example `#112`) as a literal colour, also in comments and MDX.
