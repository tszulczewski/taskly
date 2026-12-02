import { beforeEach, describe, expect, it, vi } from "vitest";

const lang = vi.fn<() => Promise<string>>();
const notFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});
vi.mock("next/root-params", () => ({ lang }));
vi.mock("next/navigation", () => ({ notFound }));

const { getAppText, getLocale } = await import("./server-text");
const { appText } = await import("./text");

beforeEach(() => vi.clearAllMocks());

describe("getLocale", () => {
  it.each(["pl", "en"])("reads %s from the [lang] segment", async (value) => {
    lang.mockResolvedValueOnce(value);
    expect(await getLocale()).toBe(value);
  });

  it("is no page for any other segment", async () => {
    lang.mockResolvedValueOnce("de");
    await expect(getLocale()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(notFound).toHaveBeenCalledOnce();
  });
});

describe("getAppText", () => {
  it("gives the texts of the request's language", async () => {
    lang.mockResolvedValueOnce("pl");
    expect(await getAppText()).toBe(appText.pl);
  });
});
