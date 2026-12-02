# New E04 shopping list: brainstorm and backlog

- **Date:** 2026-12-02
- **Spec:** none (brief `.ai/specs/briefs/2026-12-02-shopping-list.md`; the E04 spec waits for the owner's decision)
- **Outcome:** success

## Goal
Re-scope the parked E04 with the owner: what goes into the next epic, what stays parked.

## Steps taken
1. Reviewed the tracker: E01–E03 closed, only the parked E04 #14 open.
2. om-brainstorm with the owner (Polish). Gaps after daily use: the shopping list, a Polish UI, a more visible "Add places". Challenger pass done inline (no review agent, per AGENTS.md); its two warnings (offline in shops, order with the translation) were answered by the owner.
3. Wrote the brief; filed via om-prepare-issue: #111 Polish UI translation, #112 "Add places" chip, epic #113 E04 with stories #114 and #115 (labels with rationale in the bodies).
4. Renumbered #14 to E05 — Later (parked); removed the shopping list from it.
5. Updated `backlog.md` (E04/E05 rows and a dated note).

## Files changed
- `.ai/specs/briefs/2026-12-02-shopping-list.md` (new)
- `.ai/specs/backlog.md`
- `.ai/runs/2026-12-02-e04-shopping-list-backlog.md` (this log)

## Verification (commands run and results)
- `npm run format:check`: pass. `npm run check:agents`: pass (30 routed paths).
- Docs only; no code, so the rest of the gate does not apply.

## Problems / open questions
- `product-brief.md` is not updated yet (Scope "Later" still lists the shopping list); left for the owner, since it holds decisions that need their approval.
- The untracked local run log `2026-11-24-changelog-v0-1-0.md` stays in the main checkout (it calls itself a local record).

## Follow-up (same day)
- Owner answered the three questions: #111 Polish main with English from the browser (L3); #112 frame only the "Add places" button; #115 the dialogs cover the subtasks' purchases too. Recorded in the issue bodies.
- Local `main` cleaned: stale staged `CHANGELOG.md` draft dropped (superseded by #110), brief copy removed, fast-forwarded to `origin/main`.

## Lessons recorded (links into .ai/lessons.md)
None.
