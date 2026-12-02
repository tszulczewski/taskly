import { describe, expect, it } from "vitest";
import { isLocale, pickLocale } from "./locale";

describe("pickLocale", () => {
  it.each([
    ["pl-PL,pl;q=0.9,en-US;q=0.8,en;q=0.7", "pl"],
    ["en-US,en;q=0.9,pl;q=0.8", "en"],
    ["en-GB", "en"],
    ["EN", "en"],
    ["de-DE,de;q=0.9,en;q=0.5,pl;q=0.4", "en"],
    // By q, not by order.
    ["en;q=0.3, pl;q=0.8", "pl"],
    // Equal q: the browser's order decides.
    ["en;q=0.5,pl;q=0.5", "en"],
    // q=0 means "not this one".
    ["en;q=0,de", "pl"],
    ["fr-FR,de", "pl"],
    ["*", "pl"],
    ["", "pl"],
    ["en;q=abc", "pl"],
  ])("%s → %s", (header, locale) => {
    expect(pickLocale(header)).toBe(locale);
  });

  it("is Polish, the main language, without the header", () => {
    expect(pickLocale(null)).toBe("pl");
  });
});

describe("isLocale", () => {
  it("knows only the app's two languages", () => {
    expect(["pl", "en", "de", "PL", ""].filter(isLocale)).toEqual(["pl", "en"]);
  });
});
