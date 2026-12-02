import { NextRequest, NextResponse } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LOCALE_HEADER } from "./lib/locale";
import { config, proxy } from "./proxy";

const nonceOf = (policy: string | null) => policy?.match(/'nonce-([^']+)'/)?.[1];
// The request headers the proxy hands to `NextResponse.next`, which forwards them to the routing
// and the render. Read from the call rather than from Next's internal encoding on the response.
const forwarded = (name: string) => {
  const [init] = vi.mocked(NextResponse.next).mock.lastCall ?? [];
  return new Headers(init?.request?.headers).get(name);
};
const request = (path: string, headers: Record<string, string> = {}) => {
  vi.spyOn(NextResponse, "next");
  return proxy(new NextRequest(`http://localhost${path}`, { headers }));
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("proxy", () => {
  it("sends the same nonce CSP to the render and to the browser", () => {
    const response = request("/sign-in");
    const policy = response.headers.get("Content-Security-Policy");

    expect(policy).toMatch(/script-src 'self' 'nonce-[^']+'/);
    expect(policy).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(NextResponse.next).toHaveBeenCalledOnce();
    expect(forwarded("content-security-policy")).toBe(policy);
  });

  it("keeps the request's own headers", () => {
    request("/", { cookie: "a=b" });

    expect(forwarded("cookie")).toBe("a=b");
  });

  it.each([
    ["/", "pl-PL,pl;q=0.9,en;q=0.8", "pl"],
    ["/sign-in", "en-GB,en;q=0.9", "en"],
    ["/sign-up", "de-DE,en;q=0.5", "en"],
    ["/missing/page", undefined, "pl"],
  ])("tells the rewrite to render %s for Accept-Language %s in %s", (path, language, locale) => {
    const response = request(path, language === undefined ? {} : { "accept-language": language });

    expect(forwarded(LOCALE_HEADER)).toBe(locale);
    expect(response.headers.get("Vary")).toContain("Accept-Language");
    expect(response.headers.get("Location")).toBeNull();
  });

  it("ignores a language the browser sends itself", () => {
    request("/", { [LOCALE_HEADER]: "en", "accept-language": "pl" });
    expect(forwarded(LOCALE_HEADER)).toBe("pl");

    request("/api/places", { [LOCALE_HEADER]: "en" });
    expect(forwarded(LOCALE_HEADER)).toBeNull();
  });

  it.each(["/api/places", "/api", "/next.svg", "/_next/webpack-hmr"])(
    "passes %s on in no language, with the CSP",
    (path) => {
      const response = request(path, { "accept-language": "en" });

      expect(forwarded(LOCALE_HEADER)).toBeNull();
      expect(response.headers.get("Vary")).toBeNull();
      expect(response.headers.get("Content-Security-Policy")).toMatch(/'nonce-/);
    },
  );

  it("uses a fresh nonce for every request", () => {
    const policy = () =>
      proxy(new NextRequest("http://localhost/")).headers.get("Content-Security-Policy");

    expect(nonceOf(policy())).not.toBe(nonceOf(policy()));
  });

  it("allows eval only under next dev", () => {
    const policy = () =>
      proxy(new NextRequest("http://localhost/")).headers.get("Content-Security-Policy");

    vi.stubEnv("NODE_ENV", "production");
    expect(policy()).not.toContain("'unsafe-eval'");
    vi.stubEnv("NODE_ENV", "development");
    expect(policy()).toContain("'unsafe-eval'");
  });

  it("runs on pages and the API, not on build output or the favicon", () => {
    const [source] = config.matcher;
    const matches = (path: string) => new RegExp(`^${source}$`).test(path);

    expect(["/", "/sign-in", "/api/auth/ok", "/missing"].filter(matches)).toHaveLength(4);
    expect(["/_next/static/chunks/a.js", "/_next/image", "/favicon.ico"].some(matches)).toBe(false);
  });
});
