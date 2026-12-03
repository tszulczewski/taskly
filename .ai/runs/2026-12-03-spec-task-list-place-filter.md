# Spec: filter the task list by places (#122)

- **Date:** 2026-12-03
- **Spec:** .ai/specs/2026-12-03-task-list-place-filter.md
- **Outcome:** success

## Goal

The owner asked for this run: use `om-auto-write-spec` on issue #122, a place filter on `/` with bordered chips like prototype R02. Deliver the spec on a ready PR.

## Steps taken

1. Claimed #122: the atomic lock `refs/om-locks/issue-122`, a claim comment, an assignee and `in-progress`.
2. Created worktree `.ai/tmp/om-auto-write-spec/task-list-place-filter-*` on `spec/task-list-place-filter` from `origin/main` (16efaa3).
3. Ran `om-spec-writing --autonomous` and resolved six Open Questions with reversible defaults (none flagged `⚠`).
4. Drew two static mockups (desktop light, phone dark) and rendered them with agent-browser.
5. Opened PR #123 (ready) with labels `review`, `documentation`, `skip-qa`, `priority-medium` and `risk-low`. Posted the label rationale, the assumptions (also on #122), the evidence and a summary.
6. Released the claim: label, assignee, comment `released`, then deleted the lock ref.

## Files changed

- `.ai/specs/2026-12-03-task-list-place-filter.md`
- `.ai/specs/assets/task-list-place-filter/mockup-0{1,2}-*.{html,png}`
- this log

## Verification (commands run and results)

- `npx prettier --check` on the spec: pass.
- Names cited in the spec were grepped in the code: `onMove` pause in `task-list-screen.tsx`, `moveUp`/`moveDown` Polish texts, `placeDotClass`, `browser.rowAction`, `--spacing-touch`.
- Mockup PNGs opened and inspected; the evidence raw URL returns 200.
- Code gates were not run: the PR is docs only.

## Problems / open questions

- **Current-app screenshots skipped.** `test-env-up.sh` needs Docker, which is not available in this WSL, and the local dev app needs the owner's sign-in.
- **agent-browser failed** with "Failed to create socket directory: Permission denied" under the sandbox. It worked with `XDG_RUNTIME_DIR` and `TMPDIR` set to a writable short directory.
- **Step 8's fresh-context scope review was not delegated to a subagent.** AGENTS.md says not to launch review agents without asking, so the author did the review.
- **PR opened inline** rather than through `om-open-pr`, because this run already held the issue claim. It used the same labels and comments.

## Lessons recorded (links into .ai/lessons.md)

None. The agent-browser socket issue is environment-specific (sandbox), not a project convention.
