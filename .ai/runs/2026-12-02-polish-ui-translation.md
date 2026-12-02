# Polish UI translation of version 1 (#111)

- **Date:** 2026-12-02
- **Spec:** none — the ticket (#111) and `.ai/docs/design-system.md` §Content are the authority (the ticket says so)
- **Source doc:** https://github.com/tszulczewski/taskly/issues/111
- **Outcome:** done — PR against `main`, `Closes #111`

## Goal

With a Polish browser every version 1 screen shows Polish only and `<html lang="pl">`; English stays as the second language, picked from `Accept-Language` on each request with no switch (decision L3). Polish plurals are right (1 zadanie / 2 zadania / 5 zadań). Money is unchanged ("1 500–2 700 zł").

## Scope

- `packages/ui`: complete Polish text objects next to the English defaults (tasks, places, expenses, sign-in, sign-up, sign-up closed, header and theme), a Polish plural helper, one `uiText` bundle per locale; Storybook stories use them.
- `packages/app`: the routes move under `app/[lang]` (Next's i18n layout; `next/root-params` gives server components the language), and `proxy.ts` rewrites, not redirects, each document request to `/{lang}/…` from `Accept-Language`, so URLs do not change. Client components read the locale from a provider. App texts (screen messages, auth messages, page titles, metadata) per locale; core and server messages are translated at the UI edge through one table, never in `core`.
- Non-goals: the owner's data (task titles, place names), new features, a language switch, translating `core`, the stored default list name (only the heading is UI text).

## Implementation Plan

### Phase 1: design system texts
- 1.1 Polish plural helper and Polish text objects in `packages/ui` with a `uiText` bundle; unit tests call every Polish function.
- 1.2 Storybook stories use the exported Polish texts instead of local proposals.

### Phase 2: app locale
- 2.1 `pickLocale` from `Accept-Language`, proxy rewrite to `/{lang}`, routes under `app/[lang]`, `<html lang>` and metadata per locale.
- 2.2 App texts per locale, the client locale provider, server-message translation; every screen wired.

### Phase 3: verification
- 3.1 Unit tests at 100 %, a Polish browser integration suite, the full validation gate.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles.

### Phase 1: design system texts

- [x] 1.1 Polish plural helper and Polish text objects — 6d97988
- [x] 1.2 Storybook stories use the exported Polish texts — 6d97988

### Phase 2: app locale

- [x] 2.1 Locale from Accept-Language, proxy rewrite, routes under app/[lang]
- [x] 2.2 App texts per locale, provider, server-message translation

### Phase 3: verification

- [x] 3.1 Unit tests, Polish browser suite, full gate

## Steps taken

- Claimed #111 (atomic lock `refs/om-locks/issue-111`, claim comment, `in-progress`). No spec route: the ticket says it is the authority, and the owner asked not to write unrequested specs.
- `packages/ui`: `polishPlural` / `polishCount` (`Intl.PluralRules("pl")`), complete Polish text objects next to the English defaults (tasks, task fields, places, expenses, sign-in, sign-up, sign-up closed, header, theme) and `uiText[locale]`. `SignUpClosed` takes `text` like the other product components. Storybook's Polish stories now import the shipped objects (the old local "proposal" texts are gone); "Bez szacunku" follows Storybook's Content page.
- `packages/app`: pages moved to `app/[lang]` (Next 16.4's i18n layout); `next/root-params` gives Server Components the language (`lib/server-text.ts`), `LocaleProvider` / `useAppText` give it to client ones. `proxy.ts` picks the language for page requests (not `/api`, `/_next` or files) from `Accept-Language` (`lib/locale.ts`, Polish by default), passes it as the `x-taskly-locale` request header (a client-sent one is dropped) with `Vary: Accept-Language`, and `next.config.ts` `beforeFiles` rewrites serve `/{pl|en}/…` from it; no redirect, so URLs do not change. `lib/text.ts` holds the app's texts per locale and the Polish table for `core`/server messages (`translateMessage`, `translateResult`); `core` is untouched apart from one comment. `authCall` takes the page's auth texts.
- The page heading "My renovation" is UI text (the stored list name is not shown), so it is translated ("Mój remont").
- ESLint's `no-html-link-for-pages` now matches every one-segment path against `app/[lang]`; turned off for `packages/ui` only, which cannot import `next/link`.

- The design system's text objects moved from `"use client"` component files to plain `text.ts` modules (`tasks/`, `shell/`, `sign-in/`): read from a Server Component (page titles) a client module's constant is a client reference, and the title said "undefined".
- An unknown path is rewritten to `/{lang}/…` like any page, so `app/[lang]/[...rest]/page.tsx` calls `notFound()` and `app/[lang]/not-found.tsx` shows a translated 404 inside the root layout (`lang`, nonce).
- `auth-http.integration.test.ts`'s session-renewal test now asks for English: Node's `fetch` sends no `Accept-Language`, and a request without one is Polish.

## Files changed

- `packages/ui`: `lib/polish-plural.ts`, `locale.ts`, `product/{tasks,shell,sign-in}/text.ts`, `product/places/text.ts`, `product/expenses/text.ts`, the components that took their texts from them, Storybook stories and `docs/system/Content.mdx`.
- `packages/app`: `app/[lang]/` (layout, page, `(auth)`, `[...rest]`, `not-found.tsx`), `proxy.ts`, `next.config.ts`, `lib/{locale,text,server-text}.ts`, `lib/api-client.ts`, `components/locale-provider.tsx`, the auth, shell and task components, their tests.
- `test/`: `polish-browser.integration.test.ts`, `helpers.ts` (`setLanguage`, `openRowMenu` name), `auth-http.integration.test.ts`.
- Docs: `AGENTS.md`, `packages/app/AGENTS.md`, `.ai/docs/design-system.md`, `.ai/docs/security/threat-model.md`, `eslint.config.mjs`, `vitest.config.mts`.

## Verification (commands run and results)

- `npm run format:check`, `lint`, `check:agents`, `typecheck`, `test:env-scripts`: pass.
- `npm test`: 96 files, 1397 tests, coverage 100 % statements / branches / functions / lines.
- `npm run build`: pass; `/pl` and `/en` shells for every page, `[...rest]` included.
- `npm run audit`: pass (4 moderate pre-existing `drizzle-kit` dev-tool advisories, below the `high` gate).
- `npm run test:integration` (Docker): 322 of 324 passed on the first full run. The 2 failures were test-side: the renewal test expected English without asking for it, and the Polish suite expected a non-breaking space in "Wpisz kwotę, np. 1 500,50". After fixing them, both files re-run green (19/19).
- Manual (dev server, `curl` with `Accept-Language`): `/`, `/sign-in`, `/sign-up` → 200 with `lang="pl"` / `lang="en"` and translated titles; `/missing` → 404 "Nie znaleziono strony · Taskly"; `/pl/sign-in` typed directly → 404; `/api/places` unaffected (401).
- Storybook: `check:tokens` pass (after "#111" in `Content.mdx` was read as a colour literal and reworded), `test:storybook` 120 files / 954 tests pass, `build-storybook` pass.

## Problems / open questions

- `NextResponse.rewrite` from the proxy looped (`/pl/pl/pl/…`) on a server bound to 127.0.0.1, because Next gives the proxy a `localhost` URL, so the rewrite counts as external. Replaced it with a header the proxy sets plus `next.config.ts` `beforeFiles` rewrites.
- `beforeFiles` rewrites chain: `/` → `/pl` was matched again by `/:path+`. Fixed by putting `/:path+` first.

## Lessons recorded (links into .ai/lessons.md)

- [2026-12-02 locale rewrite and client constants](../lessons/2026-12-02-locale-rewrite-and-client-constants.md)
