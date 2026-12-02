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
- To confirm with the owner before implementation: #111 keep English as the browser-picked second language (L3) or Polish only; #112 frame only "Add places" or the place tags too; #115 completion/deletion of a main task covering its subtasks' purchases (assumption from R09).
- `product-brief.md` is not updated yet (Scope "Later" still lists the shopping list); left for the owner, since it holds decisions that need their approval.
- The local `main` checkout has a stale staged `CHANGELOG.md` draft (superseded by #110) and an untracked run log `2026-11-24-changelog-v0-1-0.md`; left untouched.

## Lessons recorded (links into .ai/lessons.md)
None.
