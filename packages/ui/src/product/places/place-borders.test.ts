import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { placeBorderClass, placeColors, placeFillClass, placeFillPressedClass } from "./types";

const styles = new URL("../../styles/", import.meta.url);
const tokens = readFileSync(new URL("tokens.css", styles), "utf8");
const theme = readFileSync(new URL("theme.css", styles), "utf8");

/** The declarations of the first block whose selector list starts with `selector`. */
function block(selector: string): Map<string, string> {
  const start = tokens.indexOf(`${selector}`);
  const body = tokens.slice(tokens.indexOf("{", start) + 1, tokens.indexOf("}", start));
  return new Map(
    [...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name!, value!.trim()]),
  );
}

const raw = block(":root {");

/** A semantic token's hex value in a theme block, through its `var(--raw-…)`. */
function hex(themeBlock: Map<string, string>, token: string): string {
  const name = /^var\((--[\w-]+)\)$/.exec(themeBlock.get(token) ?? "")?.[1];
  const value = raw.get(name ?? "");
  if (!value || !/^#[0-9a-f]{6}$/i.test(value)) throw new Error(`${token} has no hex value`);
  return value;
}

function luminance(color: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(color.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** `color-mix(in srgb, top share%, transparent)` painted over `base`, as the browser composites it. */
function over(top: string, share: number, base: string): string {
  return `#${[1, 3, 5]
    .map((i) => {
      const [t, b] = [top, base].map((color) => Number.parseInt(color.slice(i, i + 2), 16));
      return Math.round(t! * share + b! * (1 - share))
        .toString(16)
        .padStart(2, "0");
    })
    .join("")}`;
}

/** A component token's percentage from the `:root` component block, as a share. */
function share(token: string): number {
  const value = new RegExp(`${token}:\\s*(\\d+)%;`).exec(tokens)?.[1];
  if (!value) throw new Error(`${token} has no percentage`);
  return Number(value) / 100;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe("place chip colours", () => {
  it.each([
    ["dark", ':root,\n[data-theme="dark"]'],
    ["light", '[data-theme="light"]'],
  ])("reach 3:1 against bg-list in the %s theme (WCAG 1.4.11)", (_name, selector) => {
    const themeBlock = block(selector);
    const list = hex(themeBlock, "--color-surface-list");
    for (const color of placeColors) {
      expect(contrast(hex(themeBlock, `--color-place-${color}`), list)).toBeGreaterThanOrEqual(3);
    }
  });

  it.each([
    ["dark", ':root,\n[data-theme="dark"]'],
    ["light", '[data-theme="light"]'],
  ])(
    "leave chip text at 4.5:1 on both fills, over the page and the list, in the %s theme (WCAG 1.4.3)",
    (_name, selector) => {
      const themeBlock = block(selector);
      const text = hex(themeBlock, "--color-text-primary");
      for (const surface of ["--color-surface-page", "--color-surface-list"]) {
        const base = hex(themeBlock, surface);
        for (const color of placeColors) {
          const place = hex(themeBlock, `--color-place-${color}`);
          for (const token of ["--place-chip-fill", "--place-chip-fill-pressed"]) {
            expect(contrast(text, over(place, share(token), base))).toBeGreaterThanOrEqual(4.5);
          }
        }
      }
    },
  );

  it("map every fill class to its place colour and fill token", () => {
    for (const color of placeColors) {
      expect(placeFillClass[color]).toBe(`bg-place-fill-${color}`);
      expect(placeFillPressedClass[color]).toBe(`bg-place-fill-pressed-${color}`);
      for (const [name, token] of [
        [`fill-${color}`, "fill"],
        [`fill-pressed-${color}`, "fill-pressed"],
      ]) {
        expect(theme).toMatch(
          new RegExp(
            `--background-color-place-${name}: color-mix\\(\\s*in srgb,\\s*var\\(--color-place-${color}\\) var\\(--place-chip-${token}\\),\\s*transparent\\s*\\);`,
          ),
        );
      }
    }
  });

  it("fail loudly on a fill token without a percentage", () => {
    expect(() => share("--missing")).toThrow("no percentage");
  });

  it("map every border class to its place colour", () => {
    for (const color of placeColors) {
      expect(placeBorderClass[color]).toBe(`border-place-${color}`);
      expect(theme).toContain(`--border-color-place-${color}: var(--color-place-${color});`);
    }
  });

  it("fail loudly on a token without a hex value", () => {
    expect(() => hex(new Map(), "--color-surface-list")).toThrow("no hex value");
  });
});
