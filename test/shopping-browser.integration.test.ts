import { addShoppingItem, ensureShoppingList } from "@taskly/core/server";
import { describe, expect, it } from "vitest";
import { useSignedInBrowserSuite } from "./browser-suite";

const run = `shoppingbrowser${Date.now()}`;

const FIELD = '[data-slot="item-quick-add"] input';

// #114 (E04-S01) in the browser against the production build, sign-up closed: quick add on a
// phone keeping focus, tick into "Bought (n)" and undo to the old place, rename, delete, a blank
// name refused, a refused tick rolled back with its row message, the top bar's page links, and one
// user's list never shown to another.
describe("the shopping list in the browser (#114, sign-up closed)", () => {
  const { app, browser, db, signIn } = useSignedInBrowserSuite({
    run,
    port: 3217,
    session: "taskly-shopping-browser",
  });

  async function openShopping(slug: string) {
    const user = await signIn(slug);
    browser.setSessionCookie(user.cookie, app().url);
    browser.open(`${app().url}/shopping`);
    await browser.waitForHydrated(FIELD);
    return user;
  }

  /** The items to buy, top first, and the bought ones (only while their section is open). */
  const shown = () =>
    browser.evaluate<{ open: string[]; bought: string[] }>(`(() => {
      const titles = (name) => [...(document.querySelector('ul[aria-label="' + name + '"]')?.querySelectorAll('[data-slot="shopping-item"] label > span:first-child') ?? [])].map((e) => e.textContent);
      return { open: titles("Things to buy"), bought: titles("Bought") };
    })()`);
  async function expectShown(expected: { open: string[]; bought?: string[] }) {
    await browser.waitFor(
      () => {
        const now = shown();
        return (
          JSON.stringify(now.open) === JSON.stringify(expected.open) &&
          (expected.bought === undefined ||
            JSON.stringify(now.bought) === JSON.stringify(expected.bought))
        );
      },
      () => `items ${JSON.stringify(expected)} (shown: ${JSON.stringify(shown())})`,
    );
  }
  const settled = () =>
    browser.waitFor(
      () => browser.count("[data-pending]") === 0,
      () => "the pending rows to be confirmed",
    );
  const fieldState = () =>
    browser.evaluate<{ value: string; focused: boolean }>(`(() => {
      const field = document.querySelector(${JSON.stringify(FIELD)});
      return { value: field.value, focused: document.activeElement === field };
    })()`);

  /**
   * The top bar's controls: whether they share one line without wrapping, whether any two overlap
   * (a link hidden under the theme switch, QA of #120), and whether the page scrolls sideways.
   */
  const topBar = () =>
    browser.evaluate<{ oneRow: boolean; overlap: boolean; overflow: boolean }>(`(() => {
      const bar = document.querySelector('[data-slot="app-header"] > div > div');
      const boxes = [...bar.querySelectorAll("p, nav a, [role=radiogroup], button[aria-haspopup=menu]")]
        .map((e) => e.getBoundingClientRect())
        .filter((b) => b.width > 0);
      const tops = boxes.map((b) => Math.round(b.top));
      const overlap = boxes.some((a, i) => boxes.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1));
      return {
        oneRow: Math.max(...tops) - Math.min(...tops) < 20 && boxes.every((b) => b.height <= 48),
        overlap,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    })()`);

  /**
   * Which bar shows the page links, the current one, the targets' smallest height, and whether the
   * column's end clears the bottom bar once scrolled to the foot (#121).
   */
  const pageLinks = () =>
    browser.evaluate<{
      shown: string[];
      current: string[];
      minHeight: number;
      clear: boolean;
    }>(`(() => {
      const navs = [...document.querySelectorAll("nav[data-placement]")].filter((n) => n.getClientRects().length > 0);
      const links = navs.flatMap((n) => [...n.querySelectorAll("a")]);
      window.scrollTo(0, document.documentElement.scrollHeight);
      const bottom = navs.find((n) => n.dataset.placement === "bottom");
      const last = document.querySelector("main").lastElementChild.getBoundingClientRect();
      return {
        shown: navs.map((n) => n.dataset.placement),
        current: links.filter((a) => a.getAttribute("aria-current") === "page").map((a) => a.textContent),
        minHeight: Math.min(...links.map((a) => Math.round(a.getBoundingClientRect().height))),
        clear: !bottom || last.bottom <= bottom.getBoundingClientRect().top,
      };
    })()`);

  async function add(title: string) {
    browser.typeInto(FIELD, title);
    browser.press("Enter");
    await browser.waitFor(
      () => fieldState().value === "" && browser.count("[data-pending]") === 0,
      () => `“${title}” to be added (field: ${JSON.stringify(fieldState())})`,
    );
  }

  /** Clicks the checkbox whose label starts with `title`. */
  async function tick(title: string) {
    await browser.waitForAnimations();
    browser.click(`button[role="checkbox"][id="${await idOf(title)}"]`);
  }
  async function idOf(title: string) {
    return browser.evaluate<string>(`(() => {
      const label = [...document.querySelectorAll('[data-slot="shopping-item"] label')]
        .find((l) => l.querySelector("span").textContent === ${JSON.stringify(title)});
      return label.getAttribute("for");
    })()`);
  }

  it("adds three items on a phone: each on top, the field empty and focused after each", async () => {
    browser.setViewport(390, 844);
    await openShopping("add");
    await browser.waitForText("The shopping list is empty.");
    for (const title of ["Klej", "Fuga", "Wkręty"]) {
      await add(title);
      expect(fieldState()).toEqual({ value: "", focused: true });
    }
    await expectShown({ open: ["Wkręty", "Fuga", "Klej"] });
    // The top bar's name, theme switch and "Sign out" in one row, with no sideways scrolling,
    // down to 320px (spec E04, UI/UX); the page links in the bottom bar, clear of the list (#121).
    for (const width of [390, 320]) {
      browser.setViewport(width, 844);
      expect(topBar(), `at ${width}px`).toEqual({ oneRow: true, overlap: false, overflow: false });
      const { minHeight, ...links } = pageLinks();
      expect(links, `at ${width}px`).toEqual({
        shown: ["bottom"],
        current: ["Shopping"],
        clear: true,
      });
      expect(minHeight, `at ${width}px`).toBeGreaterThanOrEqual(44);
    }
    browser.reload();
    await browser.waitForHydrated(FIELD);
    await expectShown({ open: ["Wkręty", "Fuga", "Klej"] });
  });

  it("keeps the sticky header controls inside the top safe area on a phone", async () => {
    browser.setViewport(390, 600);
    await openShopping("safearea");
    const layout = browser.evaluate<{ cover: boolean; controlsClear: boolean }>(`(() => {
      const root = document.documentElement;
      const inset = 59;
      root.style.setProperty("--safe-area-top", inset + "px");
      const header = document.querySelector('[data-slot="app-header"]');
      const controls = [...header.querySelectorAll("p, [role=radiogroup], button[aria-haspopup=menu]")];
      return {
        cover: document.querySelector('meta[name="viewport"]').content.includes("viewport-fit=cover"),
        controlsClear: controls.length === 3 && controls.every((control) => control.getBoundingClientRect().top >= inset),
      };
    })()`);
    expect(layout).toEqual({ cover: true, controlsClear: true });
  });

  it("keeps shopping row focus between the sticky bars when tabbing on a phone", async () => {
    browser.setViewport(390, 600);
    const user = await signIn("focus");
    const listId = await ensureShoppingList(db, user.id);
    for (let item = 1; item <= 16; item++) {
      await addShoppingItem(db, user.id, listId, { title: `Focus item ${item}` });
    }
    browser.setSessionCookie(user.cookie, app().url);
    browser.open(`${app().url}/shopping`);
    await browser.waitForHydrated(FIELD);
    browser.waitForText("Focus item 16");
    browser.evaluate(`document.querySelector(${JSON.stringify(FIELD)}).focus()`);

    for (const direction of ["Tab", "Shift+Tab"]) {
      let focusedRows = 0;
      for (let step = 0; step < 32; step++) {
        browser.press(direction);
        const focus = browser.evaluate<{
          inRow: boolean;
          visible: boolean;
          label: string;
        }>(`(() => {
          const active = document.activeElement;
          const target = active.getBoundingClientRect();
          const header = document.querySelector('[data-slot="app-header"]').getBoundingClientRect();
          const navigation = document.querySelector('nav[data-placement="bottom"]').getBoundingClientRect();
          return {
            inRow: Boolean(active.closest('[data-slot="shopping-item"]')),
            visible: target.bottom > header.bottom && target.top < navigation.top,
            label: active.getAttribute("aria-label") ?? active.id,
          };
        })()`);
        if (focus.inRow) {
          expect(focus.visible, `${direction}: ${focus.label}`).toBe(true);
          focusedRows++;
        }
      }
      expect(focusedRows, direction).toBeGreaterThan(20);
    }
  });

  it("ticks into Bought (n), undoes to the old place, renames and deletes", async () => {
    await openShopping("tick");
    for (const title of ["Klej", "Fuga", "Wkręty"]) await add(title);
    await tick("Fuga");
    await browser.waitForText("Bought (1)");
    await expectShown({ open: ["Wkręty", "Klej"] });
    await settled();
    browser.clickRole("button", "Bought (1)");
    await expectShown({ open: ["Wkręty", "Klej"], bought: ["Fuga"] });
    await tick("Fuga");
    await expectShown({ open: ["Wkręty", "Fuga", "Klej"], bought: [] });
    await settled();

    await browser.rowAction("Klej", "Edit");
    browser.retypeInto('form[aria-label="Edit “Klej”"] input', "Klej do płytek");
    browser.press("Enter");
    await expectShown({ open: ["Wkręty", "Fuga", "Klej do płytek"] });

    await browser.rowAction("Wkręty", "Delete");
    await expectShown({ open: ["Fuga", "Klej do płytek"] });
    browser.reload();
    await browser.waitForHydrated(FIELD);
    await expectShown({ open: ["Fuga", "Klej do płytek"] });
  });

  it("refuses a blank name without a request", async () => {
    await openShopping("blank");
    browser.clearRequests();
    browser.focus(FIELD);
    browser.press("Enter");
    await browser.waitForText("Enter a name.");
    expect(browser.requests("/api/shopping/items").filter((r) => r.method === "POST")).toEqual([]);
  });

  it("a refused tick goes back and says so in its row", async () => {
    await openShopping("refused");
    await add("Silikon");
    browser.abortRequests("**/api/shopping/items/*");
    try {
      await tick("Silikon");
      await browser.waitFor(
        () => browser.alerts().includes("Could not save."),
        () => `the row message (alerts: ${JSON.stringify(browser.alerts())})`,
      );
      await expectShown({ open: ["Silikon"] });
    } finally {
      browser.unroute("**/api/shopping/items/*");
    }
  });

  it("keeps the Polish top bar in one row at 320px, sign-out as an icon", async () => {
    browser.setLanguage("pl-PL,pl;q=0.9");
    try {
      await openShopping("polish");
      browser.setViewport(320, 640);
      await browser.waitForText("Lista zakupów");
      expect(topBar()).toEqual({ oneRow: true, overlap: false, overflow: false });
      expect(
        browser.evaluate<string | null>(
          `document.querySelector('button[aria-haspopup=menu]').getAttribute("aria-label")`,
        ),
      ).toBe("Wyloguj się");
    } finally {
      browser.clearHeaders();
      browser.setViewport(1280, 577);
    }
  });

  it("links the two pages in the top bar from 640px", async () => {
    await openShopping("nav");
    expect(topBar()).toEqual({ oneRow: true, overlap: false, overflow: false });
    const links = pageLinks();
    expect([links.shown, links.current]).toEqual([["top"], ["Shopping"]]);
    expect(links.minHeight).toBeGreaterThanOrEqual(36);
    browser.clickRole("link", "Tasks");
    await browser.waitForPath("/");
    await browser.waitForHydrated('[data-slot="quick-add"] input');
    browser.clickRole("link", "Shopping");
    await browser.waitForPath("/shopping");
    await browser.waitForHydrated(FIELD);
    expect(
      browser.evaluate<string | null>(
        `document.querySelector('nav a[aria-current="page"]')?.textContent ?? null`,
      ),
    ).toBe("Shopping");
  });

  it("never shows one user's items to another, nor lets them change one", async () => {
    await openShopping("owner");
    await add("Zamek do drzwi");
    const itemId = (await idOf("Zamek do drzwi")).replace("shopping-item-", "");
    const other = await openShopping("other");
    await browser.waitForText("The shopping list is empty.");
    const res = await fetch(`${app().url}/api/shopping/items/${itemId}`, {
      method: "PATCH",
      headers: {
        cookie: other.cookie,
        "content-type": "application/json",
        "x-requested-with": "taskly",
      },
      body: JSON.stringify({ bought: true }),
    });
    expect(res.status).toBe(404);
  });
});
