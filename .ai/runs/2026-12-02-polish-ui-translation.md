# Polish UI translation of version 1 (#111)

- **Date:** 2026-12-02
- **Spec:** none — the ticket (#111) and `.ai/docs/design-system.md` §Content are the authority (the ticket says so)
- **Source doc:** https://github.com/tszulczewski/taskly/issues/111
- **Outcome:** in progress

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

- [ ] 1.1 Polish plural helper and Polish text objects
- [ ] 1.2 Storybook stories use the exported Polish texts

### Phase 2: app locale

- [ ] 2.1 Locale from Accept-Language, proxy rewrite, routes under app/[lang]
- [ ] 2.2 App texts per locale, provider, server-message translation

### Phase 3: verification

- [ ] 3.1 Unit tests, Polish browser suite, full gate

## Steps taken

## Files changed

## Verification (commands run and results)

## Problems / open questions

## Lessons recorded (links into .ai/lessons.md)
