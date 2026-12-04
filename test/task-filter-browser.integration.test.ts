import { createPlace, createTask, listPlaces } from "@taskly/core/server";
import { schema } from "@taskly/db";
import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { useSignedInBrowserSuite } from "./browser-suite";

const run = `taskfilterbrowser${Date.now()}`;
const FILTER = '[data-slot="task-filter"]';
const SEARCH = `${FILTER} input[type="search"]`;

// Spec 2026-12-03 (#122) in the browser against the production build, sign-up closed: place chips
// and a title search that ignores Polish diacritics narrow the list together; a subtask counts
// with its task's places; a row whose place is unticked stays until the filter changes; moves
// pause while a filter is on and come back once it is cleared.
describe("filtering the task list in the browser (spec 2026-12-03, sign-up closed)", () => {
  const { app, browser, db, signIn } = useSignedInBrowserSuite({
    run,
    port: 3219,
    session: "taskly-task-filter-browser",
  });

  /**
   * "Remont łazienki" (Łazienka) with subtask "Wymienić rury" (no place), "Płytki w kuchni"
   * (Kuchnia) and "Malowanie"; then `/` opened, signed in.
   */
  async function openPlanned(slug: string) {
    const user = await signIn(slug);
    const places = await listPlaces(db, user.id);
    const placeId = (name: string) => places.find((place) => place.name === name)!.id;
    const bathroom = await createTask(db, user.id, user.listId, {
      title: "Remont łazienki",
      placeIds: [placeId("Łazienka")],
    });
    await createTask(db, user.id, user.listId, { title: "Wymienić rury", parentId: bathroom.id });
    await createTask(db, user.id, user.listId, {
      title: "Płytki w kuchni",
      placeIds: [placeId("Kuchnia")],
    });
    await createTask(db, user.id, user.listId, { title: "Malowanie" });
    browser.setSessionCookie(user.cookie, app().url);
    browser.open(`${app().url}/`);
    await browser.waitForHydrated('[role="checkbox"]');
    await browser.waitFor(
      () => browser.count(`${FILTER} [role="group"] button`) === 8,
      () => "the eight place chips",
    );
    return { ...user, bathroomId: bathroom.id };
  }

  /** Top-level titles in the order shown. */
  const shown = () =>
    browser.evaluate<string[]>(
      `[...document.querySelectorAll('ul[aria-label="Tasks"] > li')].map((li) => li.querySelector('[data-slot="task-title"]').textContent)`,
    );
  async function expectShown(titles: string[]) {
    await browser.waitFor(
      () => JSON.stringify(shown()) === JSON.stringify(titles),
      () => `rows ${JSON.stringify(titles)} (shown: ${JSON.stringify(shown())})`,
    );
  }
  const status = () =>
    browser.evaluate<string>(`document.querySelector('${FILTER} [aria-live]').textContent`);
  const pressed = (name: string) =>
    browser.evaluate<string | null>(
      `[...document.querySelectorAll('${FILTER} [role="group"] button')].find((b) => b.textContent === ${JSON.stringify(name)})?.getAttribute("aria-pressed") ?? null`,
    );
  const handles = () => browser.count('button[aria-label^="Move “"]');
  const subtasksOf = (title: string) =>
    browser.evaluate<string[]>(
      `[...document.querySelectorAll('ul[aria-label="Subtasks of “${title}”"] [data-slot="task-title"]')].map((t) => t.textContent)`,
    );

  it("narrows by place, by text without diacritics, and by both; a subtask counts with its task's place", async () => {
    await openPlanned("narrow");
    await expectShown(["Remont łazienki", "Płytki w kuchni", "Malowanie"]);

    browser.clickRole("button", "Łazienka");
    await expectShown(["Remont łazienki"]);
    expect(pressed("Łazienka")).toBe("true");
    expect(status()).toBe("Showing 1 of 3 tasks. The total covers the whole list.");

    browser.clickRole("button", "Łazienka");
    await browser.typeInto(SEARCH, "plytki");
    await expectShown(["Płytki w kuchni"]);

    await browser.retypeInto(SEARCH, "rury");
    browser.clickRole("button", "Łazienka");
    await expectShown(["Remont łazienki"]);
    await browser.waitForAnimations();
    browser.clickRole("button", "Remont łazienki");
    await browser.waitFor(
      () => JSON.stringify(subtasksOf("Remont łazienki")) === JSON.stringify(["Wymienić rury"]),
      () => `the matching subtask (shown: ${JSON.stringify(subtasksOf("Remont łazienki"))})`,
    );
  });

  it("keeps a shown row after its place is unticked, until the filter changes", async () => {
    const user = await openPlanned("keep");
    browser.clickRole("button", "Łazienka");
    await expectShown(["Remont łazienki"]);

    await browser.rowAction("Remont łazienki", "Places…");
    await browser.waitFor(
      () => browser.count('[data-slot="place-picker"]') === 1,
      () => "the place picker to open",
    );
    await browser.waitForSteady('[data-slot="place-picker"]');
    browser.click('[data-slot="place-picker"] [role="checkbox"][aria-checked="true"]');
    // The row's own tags (the picker's tags are inside the popover, not in the row).
    const rowTags = () =>
      browser.evaluate<number>(
        `[...document.querySelectorAll('ul[aria-label="Tasks"] > li [data-slot="task-row"] [data-slot="place-tag"]')].length`,
      );
    await browser.waitFor(
      () => rowTags() === 0,
      () => "the place to be unticked on the row",
    );
    await expectShown(["Remont łazienki"]);
    // The tick shows at once; the server's answer follows.
    await vi.waitFor(async () => expect(await storedPlaceCount(user.bathroomId)).toBe(0), {
      timeout: 10_000,
    });
    await expectShown(["Remont łazienki"]);

    browser.click("h1");
    await browser.waitFor(
      () => browser.count('[data-slot="place-picker"]') === 0,
      () => "the place picker to close",
    );
    browser.clickRole("button", "Łazienka");
    browser.clickRole("button", "Łazienka");
    await browser.waitForText("No task matches the filter.");
  });

  it("pauses reordering while a filter is on; “Clear filter” brings every row and the moves back", async () => {
    await openPlanned("moves");
    await browser.waitFor(
      () => handles() === 3,
      () => "three drag handles",
    );

    await browser.typeInto(SEARCH, "a");
    await browser.waitFor(
      () => handles() === 0,
      () => "no drag handles while filtered",
    );
    await browser.openRowMenu("Malowanie");
    const items = browser.evaluate<string[]>(
      `[...document.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent)`,
    );
    expect(items.some((item) => item.startsWith("Move"))).toBe(false);
    browser.press("Escape");

    browser.clickRole("button", "Clear filter");
    await expectShown(["Remont łazienki", "Płytki w kuchni", "Malowanie"]);
    await browser.waitFor(
      () => handles() === 3,
      () => "the drag handles back",
    );
    expect(browser.evaluate<boolean>(`document.activeElement?.matches('${SEARCH}')`)).toBe(true);
    expect(status()).toBe("");
  });

  it("keeps a maximum-length place chip inside a 320px viewport, including when pressed", async () => {
    const user = await signIn("longplace");
    const name = "W".repeat(30);
    await createPlace(db, user.id, { name });
    browser.setSessionCookie(user.cookie, app().url);
    browser.setViewport(320, 680);
    browser.open(`${app().url}/`);

    await browser.waitFor(
      () => pressed(name) === "false",
      () => "the long place chip",
    );
    const chipFits = () =>
      browser.evaluate<boolean>(`(() => {
        const chip = [...document.querySelectorAll('${FILTER} [role="group"] button')]
          .find((button) => button.textContent === ${JSON.stringify(name)});
        const { left, right, height } = chip.getBoundingClientRect();
        return left >= 0 && right <= document.documentElement.clientWidth &&
          height >= 44 && chip.scrollWidth <= chip.clientWidth;
      })()`);
    expect(chipFits()).toBe(true);
    browser.clickRole("button", name);
    await browser.waitFor(
      () => pressed(name) === "true",
      () => "the long chip to be pressed",
    );
    expect(chipFits()).toBe(true);
  });

  /** How many places the row has as stored. */
  async function storedPlaceCount(taskId: string) {
    const rows = await db
      .select({ placeId: schema.taskPlaces.placeId })
      .from(schema.taskPlaces)
      .where(eq(schema.taskPlaces.taskId, taskId));
    return rows.length;
  }
});
