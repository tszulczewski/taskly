# Locale rewrites in Next 16.4: not from the proxy, ordered rules, no constants from "use client"

- **Date:** 2026-12-02
- **Trigger:** run
- **Related:** #111, `.ai/runs/2026-12-02-polish-ui-translation.md`, `packages/app/proxy.ts`, `packages/app/next.config.ts`

## Context
Serving `app/[lang]` for the browser's language without changing URLs. Three things broke along the way.

## Finding
1. `NextResponse.rewrite` from `proxy.ts` looped on a server bound to `127.0.0.1` (dev and standalone alike): Next builds the proxy's `request.url` with `localhost`, so the rewrite target's origin differs from the server's, the rewrite counts as external, and it is fetched back through the proxy (`/pl/pl/pl/…`) until the request times out.
2. `beforeFiles` rewrites chain: a rewritten path is matched against the later rules, so `/` → `/pl` was rewritten again by `/:path+` → `/pl/pl` (404).
3. A constant exported from a `"use client"` module is a client reference on the server: reading `appName` from it in `generateMetadata` gave `undefined` ("Taskly" became "undefined" in the title) without any error.

## Resolution
The proxy only sets an `x-taskly-locale` request header (dropping a client-sent one); `next.config.ts` `beforeFiles` rewrites with `has` on that header serve `/{lang}/…`, `/:path+` before `/`. The design system's text objects moved to plain `text.ts` modules. An unknown path lands on `app/[lang]/[...rest]` (`notFound()`), so the 404 renders in the root layout.

## Rule going forward
Rewrite in `next.config.ts` keyed on a header the proxy sets, never from the proxy itself; order chained rewrite rules so no output matches a later rule; keep any value a Server Component reads out of `"use client"` files.
