import { existsSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { LOCALE_HEADER } from "./lib/locale";
import { securityHeaders } from "./lib/security-headers";

const localeHeader = [{ type: "header" as const, key: LOCALE_HEADER, value: "(?<locale>pl|en)" }];

const repoRoot = path.join(import.meta.dirname, "../..");

const nextConfig: NextConfig = {
  output: "standalone",
  // Repository root, so workspace packages are included in the standalone trace.
  outputFileTracingRoot: repoRoot,
  transpilePackages: ["@taskly/core", "@taskly/db", "@taskly/ui"],
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default function config(phase: string): NextConfig {
  // `next dev` runs in packages/app and reads only that directory's `.env`; the dev `.env`
  // lives at the repo root. Already-set variables win. Builds and the standalone server
  // get their environment from the caller (CI, systemd), never from a file.
  const devEnv = path.join(repoRoot, ".env");
  const dev = phase === PHASE_DEVELOPMENT_SERVER;
  if (dev && existsSync(devEnv)) {
    process.loadEnvFile(devEnv);
  }
  return {
    ...nextConfig,
    // Every response, page and API alike (threat T-07); `proxy.ts` adds the per-request CSP.
    headers: async () => [{ source: "/:path*", headers: securityHeaders() }],
    // A page in the language `proxy.ts` picked (decision L3), served from `app/[lang]` with the
    // address unchanged. Only the proxy sets the header, and only on pages.
    rewrites: async () => ({
      beforeFiles: [
        // In this order: a rewritten path is matched against the later rules too, so `/` first would
        // become `/pl` and then `/pl/pl`.
        { source: "/:path+", has: localeHeader, destination: "/:locale/:path+" },
        { source: "/", has: localeHeader, destination: "/:locale" },
      ],
      afterFiles: [],
      fallback: [],
    }),
  };
}
