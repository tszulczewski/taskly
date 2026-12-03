// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Locale } from "../../lib/locale";
import { appText } from "../../lib/text";
import { LocaleProvider } from "../locale-provider";

const requireSessionUser = vi.fn();
vi.mock("../../lib/session", () => ({ requireSessionUser }));
const page = vi.hoisted(() => ({ locale: "en" as Locale }));
vi.mock("../../lib/server-text", () => ({ getAppText: async () => appText[page.locale] }));
vi.mock("../auth/use-sign-out", () => ({
  useSignOut: () => vi.fn(),
  useSignOutOtherDevices: () => vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
// The screen loads the list through TanStack Query; its own tests cover it.
vi.mock("./shopping-screen", () => ({ ShoppingScreen: () => <div data-slot="shopping-screen" /> }));

const { ShoppingPage } = await import("./shopping-page");

afterEach(() => {
  cleanup();
  requireSessionUser.mockReset();
  page.locale = "en";
});

describe("ShoppingPage", () => {
  it("sends a visitor without a session to /sign-in", async () => {
    const redirect = new Error("NEXT_REDIRECT /sign-in");
    requireSessionUser.mockRejectedValueOnce(redirect);
    await expect(ShoppingPage()).rejects.toBe(redirect);
  });

  it.each([
    ["en", "Shopping list", "Shopping"],
    ["pl", "Lista zakupów", "Zakupy"],
  ] as const)(
    "shows the %s heading, the screen and the current page link",
    async (locale, heading, link) => {
      page.locale = locale;
      requireSessionUser.mockResolvedValueOnce({ id: "u1" });
      render(<LocaleProvider locale={locale}>{await ShoppingPage()}</LocaleProvider>);
      const main = screen.getByRole("main");
      expect(within(main).getByRole("heading", { level: 1 }).textContent).toBe(heading);
      expect(main.querySelector('[data-slot="shopping-screen"]')).toBeTruthy();
      const links = screen.getAllByRole("link", { name: link });
      expect(links.map((each) => each.getAttribute("aria-current"))).toEqual(["page", "page"]);
    },
  );
});
