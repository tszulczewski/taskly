# Fix PR #118 again after #111 merged: align the spec with the language setup

- **Date:** 2026-12-02
- **Spec:** .ai/specs/2026-12-02-shopping-list.md
- **Outcome:** success

## Goal

Second `om-auto-fix-pr` pass on spec PR #118. `main` advanced with #119 (Polish UI, #111), which the spec depends on. Merge it, check the spec against what #111 actually shipped, get CI green and hand the PR back to the owner. Never merge.

## Steps taken

- Acquired lock `refs/om-locks/pr-118` (run `omfix-118-9c4ed69235844789b3f6920402687bf9`), posted the claim comment and applied `in-progress`.
- Merged `origin/main` (3b1654f) into `spec/shopping-list`. No conflicts.
- Review against the new base found one actionable finding. The spec was written before #111 landed. It said "All copy is Polish" and placed the page at `/shopping`, but #111 shipped a bilingual UI: the browser's language picks Polish or English (L3), pages live under `app/[lang]`, every text object has a `default…` and a `pl…` variant bundled in `uiText`, app texts live in `lib/text.ts`, and core messages are translated at the app edge, never in core (`packages/app/AGENTS.md`, design-system Language).
- Aligned the spec's technical notes with that setup. No product decision changed: the Polish copy stays as written, and English counterparts follow the existing convention. Edited the Depends-on line, the `app` and `ui` architecture rows, the UI/UX language line (plus glossary additions), and implementation steps 6 and 7.
- Re-checked the spec's other code references on the merged base: `ensureShoppingList`, `shopping_items`, `default_for_user_id`, `TASK_COMPLETED_MESSAGE`, `Markers`, `ConfirmDialog`, `AppHeader`, `QuickAdd`, `RadioGroup`, `Collapsible`, `translateMessage`, `useAppText`. All of them exist.
- UI QA: n/a, because the change is docs and spec only.

## Files changed

- `.ai/specs/2026-12-02-shopping-list.md` (language alignment, 6 lines)
- `.ai/runs/2026-12-02-fix-pr-118-locale-alignment.md` (this log)

## Verification (commands run and results)

- `npm run format:check`: pass
- `npm run check:agents`: pass (30 routed paths)
- `npm run lint`: pass
- The other gate commands were not run locally. The PR changes no code, and CI runs them.

## Problems / open questions

- The language edit is a technical alignment with the merged #111. The owner should still confirm it in review (AGENTS.md: spec requirements change only with the user's approval).
- The nit from the first pass still stands: step 17 creates `.ai/specs/capabilities/`, which has no repo convention yet.

## Lessons recorded (links into .ai/lessons.md)

- None. Re-checking a spec against a dependency once that dependency merges is already part of this skill's base-first loop.
