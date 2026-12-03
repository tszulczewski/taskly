# Bottom navigation on phones and tab-style top-bar links (#121)

- **Date:** 2026-12-03
- **Spec:** none (the owner's rule is "no spec unless asked"; the design authority is the issue body, `.ai/design/reference.md` R02.3/R02.11/Q4/P07/P12 and `packages/ui/POSTEP.md` P4/E1)
- **Outcome:** success

## Goal

Issue #121 (`om-auto-fix-issue 121`, feature route): below 640 px the page links (Zadania, Zakupy) go into a bottom bar with icon, label, accent bar and `aria-current`; from 640 px they are tab-style links in the top bar (icon, label, 3 px accent underline). The top bar is sticky, and the content clears the bottom bar and the iOS home indicator. Both themes, one font. Buttons and cards are out of scope.

## Steps taken

1. Classified the issue as a feature (`feature` label). FR triage: no bottom nav existed (`app-header.tsx` had inline `Link`s only), no open PR referenced #121, and no Definition of Ready gaps (the owner answered every question on 2026-12-03). Claimed the issue (assignee, `in-progress`, comment).
2. Deviation from the skill's feature route: it would author a spec PR first (`om-auto-write-spec`). The issue states there is no covering spec and the owner's binding rule is "no spec unless asked", so the issue itself served as the plan and the work went onto one implementation PR.
3. Tokens: `--nav-indicator-size` (3 px), `--bottom-nav-height` (56 px), `--safe-area-bottom/left/right` (`env()`), `--layer-bar`; Tailwind names in `theme.css` (`h-indicator`, `h-bottom-nav`, `pb-safe-bottom`, `pl-safe-left`, `pr-safe-right`, `pb-clear-bottom-nav`, `z-bar`).
4. New `PageNav` (`page-nav.tsx`, `placement="top" | "bottom"`). `AppHeader` is sticky, shows the name at every width and the top nav from 640 px. `AppShell` is `isolate`, renders the bottom nav when `current` is set, and pads `<main>` above the bar. `viewport-fit=cover` in the root layout so that `env(safe-area-inset-*)` works on iOS.
5. Stacking: the shell is `isolate`, so the bars (`z-bar`) sit above the page while the portalled overlays (menus, tooltips, popovers, dialogs, all without a `z-index`) still paint above the shell. No overlay component changed.
6. Tests: shell unit tests (both navs, `aria-current`, width classes, column padding, Polish, router link), app tests updated for the two navs, Storybook stories (`WithPages` play, framed in docs), and browser tests (`shopping-browser`): one bar per width, targets ≥ 44 px / ≥ 36 px, and the column clears the bottom bar.
7. Docs: `POSTEP.md` stage 13 (decision Y1, superseding E1, E04 A9 on phones and P4's bottom-nav line), `design-system.md`, `reference.md` R02.11, Storybook MDX (App shell, What is missing, How to choose, Spacing and layout, E04, Sign in) and the catalog.

## Files changed

`packages/ui/src/product/shell/{page-nav.tsx (new), app-header.tsx, app-shell.tsx, shell.test.tsx}`, `packages/ui/src/styles/{tokens.css, theme.css}`, `packages/app/app/[lang]/layout.tsx`, `packages/app/components/{shell/app-shell.test.tsx, shopping/shopping-page.test.tsx}`, `test/shopping-browser.integration.test.ts`, the Storybook stories, MDX and catalog, `packages/ui/POSTEP.md`, `.ai/docs/design-system.md`, `.ai/design/reference.md`, `.ai/lessons.md`.

## Verification (commands run and results)

- `format:check`, `lint`, `check:agents`, `test:env-scripts`, `typecheck`, `build`, `audit`, `check:tokens`, `build-storybook`: pass.
- `npm test`: 1548/1548, coverage at 100% (the first run failed 3 app tests that expected a single page link; fixed with `getAllByRole`).
- `npm run test:storybook`: 1000/1000 (axe, both themes).
- `shopping-browser` + `purchases-browser` integration: 12/12 (needs `XDG_RUNTIME_DIR` set to a writable directory for agent-browser in cezar sessions).
- Full `test:integration` (local dev database): 351/352. `auth-http` "accepts it after the window" got 429 instead of 200, also when run alone. This diff does not touch auth; `main` CI (d3d2ee9) passes it under Testcontainers. A local A/B on `main` was not possible, because Turbopack refuses symlinked `node_modules`.
- Manual: screenshots of `/` and `/shopping`, before (main on :3000) and after (this branch, standalone on :3410), dark and light, 390 and 1280 px; checked visually. Throwaway QA users were deleted from the dev database afterwards.
- Automated review (`om-auto-review-pr`) was skipped because the owner reviews PRs personally (memory). PR #125.

## Problems / open questions

- `check:tokens` flags `#121` as a hex colour (`literal-colour`) in `packages/ui` code and MDX; it is written as "issue 121" there.
- Docker is not available in this WSL session, so `test-env-up.sh` failed. Integration tests ran with `TEST_DATABASE_URL` on the local dev database (lesson 2026-10-15).
- Non-blocking, from the issue: open-item counts next to the labels; the default is no counts, as implemented.

## Lessons recorded (links into .ai/lessons.md)

- 2026-12-03: `check:tokens` reads `#121` as a colour; agent-browser needs a writable `XDG_RUNTIME_DIR` under cezar; and `isolate` on the shell keeps the sticky bars below portalled overlays without giving each overlay a `z-index`.
