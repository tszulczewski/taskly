import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const rawHtmlMessage = "Raw HTML is an XSS sink (threat T-07). Build nodes and set textContent.";
// `document.write` through `document`, `window.document` or `el.ownerDocument`. Other `write`
// calls stay allowed: Node streams have one.
const documentWrite = {
  selector:
    "MemberExpression[property.name=/^(write|writeln)$/]:matches([object.name='document'], [object.property.name=/^(document|ownerDocument)$/])",
  message: rawHtmlMessage,
};
const fetchCall = {
  selector: "CallExpression[callee.name='fetch']",
  message: "Use apiCall from lib/api-client.ts.",
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "no-console": ["error", { allow: ["warn", "error"] }],
    },
  },
  // Layering (see .ai/docs/engineering-standards.md §1)
  {
    files: ["packages/ui/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["@taskly/*"], message: "ui must not import other workspace packages." },
          ],
        },
      ],
    },
  },
  {
    files: ["packages/core/**/*.{ts,tsx}"],
    ignores: ["packages/core/src/auth.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["next", "next/*", "react", "react-dom", "@taskly/app", "@taskly/ui"],
              message: "core must stay framework-free.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["packages/db/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@taskly/core", "@taskly/core/*", "@taskly/app", "@taskly/ui"],
              message: "db must not import upper layers.",
            },
          ],
        },
      ],
    },
  },
  {
    // Client code must not pull server-only modules into the browser bundle.
    files: ["packages/app/**/*.{ts,tsx}"],
    ignores: [
      "packages/app/app/api/**",
      "packages/app/lib/api.ts",
      "packages/app/lib/session.ts",
      "packages/app/lib/default-list.ts",
      "packages/app/lib/log-error.ts",
      "packages/app/components/auth/auth-gates.tsx",
      "packages/app/app/**/route.ts",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@taskly/db", "@taskly/core/server"],
              message: "Import server-only code from Route Handlers or server modules only.",
            },
          ],
        },
      ],
    },
  },
  {
    // Raw HTML is an XSS sink the CSP cannot stop: it allows inline `<script>` and `javascript:`
    // URLs (threat T-07). The static theme script is the one allowed use. `"*"` also checks the
    // prop on custom components, which may pass it on to a DOM element.
    ignores: ["packages/app/components/shell/theme-script.tsx"],
    rules: { "react/no-danger": ["error", { customComponentNames: ["*"] }] },
  },
  {
    // The DOM's raw-HTML sinks, for the same reason. Tests may use them to build fixtures.
    ignores: ["**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-properties": [
        "error",
        ...[
          "innerHTML",
          "outerHTML",
          "insertAdjacentHTML",
          "setHTMLUnsafe",
          "parseHTMLUnsafe",
          "createContextualFragment",
        ].map((property) => ({ property, message: rawHtmlMessage })),
        // Catches `document["write"]` and `const { write } = document`, which the selector misses.
        ...["write", "writeln"].map((property) => ({
          object: "document",
          property,
          message: rawHtmlMessage,
        })),
      ],
      "no-restricted-syntax": ["error", documentWrite],
    },
  },
  {
    files: ["packages/app/**/*.{ts,tsx}"],
    ignores: ["packages/app/lib/api-client.ts"],
    // These options replace the block above for app code, so they repeat documentWrite.
    rules: { "no-restricted-syntax": ["error", fetchCall, documentWrite] },
  },
  {
    files: ["packages/app/**/*.test.{ts,tsx}"],
    rules: { "no-restricted-syntax": ["error", fetchCall] },
  },
  { settings: { next: { rootDir: "packages/app" } } },
  {
    // The rule matches hrefs against the app's routes, and every one-segment path matches
    // `app/[lang]`. The design system cannot import `next/link` (see above), so it does not apply.
    files: ["packages/ui/**/*.{ts,tsx}"],
    rules: { "@next/next/no-html-link-for-pages": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    "**/.next/**",
    "coverage/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "**/storybook-static/**",
    // Lesson materials and copied prototypes, not product code:
    "packages/ui/.storybook/public/prototypes/**",
    "lekcja-07/**",
    // Installed skills, kept as upstream ships them (hashed in skills-lock.json):
    ".agents/skills/**",
  ]),
]);

export default eslintConfig;
