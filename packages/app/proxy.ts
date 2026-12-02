import { type NextRequest, NextResponse } from "next/server";
import { contentSecurityPolicy, createNonce } from "./lib/content-security-policy";
import { LOCALE_HEADER, pickLocale } from "./lib/locale";

/** A page, not the API, Next's own paths or a file such as `/next.svg`. */
const isPage = (pathname: string) =>
  !/^\/(api|_next)(\/|$)/.test(pathname) && !/\.[^/]*$/.test(pathname);

/**
 * A per-request nonce CSP on every response (threat T-07). The policy goes on the request too:
 * Next reads the nonce from there and adds it to the inline scripts it renders.
 *
 * A page is rendered in the browser's language (decision L3): the language goes on the request as
 * `LOCALE_HEADER`, and the `beforeFiles` rewrite in `next.config.ts` serves `app/[lang]` for it, so
 * the address stays the same and there is no language in it to change. Not a rewrite from here:
 * Next builds this request's URL with `localhost`, so a rewrite to it from a server bound to
 * 127.0.0.1 counts as external and is fetched back through this proxy, endlessly.
 */
export function proxy(request: NextRequest) {
  const policy = contentSecurityPolicy({
    dev: process.env.NODE_ENV === "development",
    nonce: createNonce(),
  });
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("Content-Security-Policy", policy);
  // Only the proxy sets the language: a value sent by the client never reaches the rewrite.
  requestHeaders.delete(LOCALE_HEADER);
  const page = isPage(request.nextUrl.pathname);
  if (page) {
    requestHeaders.set(LOCALE_HEADER, pickLocale(request.headers.get("accept-language")));
  }
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  if (page) response.headers.append("Vary", "Accept-Language");
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  // Build output and the favicon are files, not documents: a CSP there protects nothing.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
