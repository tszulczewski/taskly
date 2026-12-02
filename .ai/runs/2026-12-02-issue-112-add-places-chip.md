# Issue #112: "Add places" on a task row as a framed chip

- **Date:** 2026-12-02
- **Spec:** none (the issue says it is too small for a spec; extends #90 and E02-S03, `.ai/specs/implemented/2026-11-03-order-markers-and-spaces.md`)
- **Outcome:** in progress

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

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles.

### Phase 1: Chip

- [ ] 1.1 TextAction chip variant
- [ ] 1.2 TaskRow Add places uses the chip
- [ ] 1.3 Stories, docs and POSTEP decision

## Steps taken

## Files changed

## Verification (commands run and results)

## Problems / open questions

## Lessons recorded (links into .ai/lessons.md)
