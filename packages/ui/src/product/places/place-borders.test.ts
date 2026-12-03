import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { placeBorderClass, placeColors } from "./types";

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

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

describe("place border colours", () => {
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
