import { addPurchase, createTask, ensureShoppingList } from "@taskly/core/server";
import { schema } from "@taskly/db";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { useSignedInBrowserSuite } from "./browser-suite";

const run = `purchasesbrowser${Date.now()}`;

// #115 (E04-S02) in the browser against the production build, sign-up closed: "Add purchase" on a
// task and a subtask, the "To buy" marker on both, buying it on the list clears it, delete and
// complete with purchases ("Mark as bought", "Remove from the list", the combined question),
// reopening restores nothing, and the 409 refresh when a purchase is added while a dialog is open.
describe("purchases linked to tasks in the browser (#115, sign-up closed)", () => {
  const { app, browser, db, signIn } = useSignedInBrowserSuite({
    run,
    port: 3218,
    session: "taskly-purchases-browser",
  });

  /** "Bathroom" with the open subtask "Grout", and "Tiles"; then `/` opened, signed in. */
  async function openPlanned(slug: string) {
    const user = await signIn(slug);
    const bathroom = await createTask(db, user.id, user.listId, { title: "Bathroom" });
    const parent = await createTask(db, user.id, user.listId, {
      title: "Grout",
      parentId: bathroom.id,
    });
    const tiles = await createTask(db, user.id, user.listId, { title: "Tiles" });
    browser.setSessionCookie(user.cookie, app().url);
    browser.open(`${app().url}/`);
    await browser.waitForHydrated('[role="checkbox"]');
    return { user, bathroom: bathroom.id, grout: parent.subtasks[0]!.id, tiles: tiles.id };
  }

  /** Whether each row (by title) shows "To buy" on its own meta line. */
  const markers = () =>
    browser.evaluate<Record<string, boolean>>(`(() => {
      const rows = [...document.querySelectorAll('[data-slot="task-row"]')];
      return Object.fromEntries(rows.map((row) => [
        row.querySelector('[data-slot="task-title"]').textContent,
        [...row.querySelectorAll('[data-slot="marker"]')]
          .some((m) => m.closest('[data-slot="task-row"]') === row && m.textContent.includes("To buy")),
      ]));
    })()`);
  async function expectMarkers(expected: Record<string, boolean>) {
    await browser.waitFor(
      () => {
        const now = markers();
        return Object.entries(expected).every(([title, on]) => (now[title] ?? false) === on);
      },
      () => `markers ${JSON.stringify(expected)} (shown: ${JSON.stringify(markers())})`,
    );
  }
  async function expand(title: string) {
    await browser.waitForAnimations();
    const open = browser.evaluate<boolean>(
      `[...document.querySelectorAll('[data-slot="task-title"]')].some((e) => e.textContent === ${JSON.stringify(title)} && e.getAttribute("aria-expanded") === "true")`,
    );
    if (!open) browser.clickRole("button", title);
    await browser.waitForAnimations();
  }
  /** "…" → "Add purchase" on a row, type the name, Enter, wait until saved, then "Done". */
  async function addPurchaseTo(title: string, name: string) {
    await browser.rowAction(title, "Add purchase");
    const field = '[data-slot="item-quick-add"] input';
    await browser.waitForHydrated(field);
    browser.typeInto(field, name);
    browser.press("Enter");
    await browser.waitFor(
      () =>
        browser.evaluate<string>(
          `document.querySelector('[data-slot="item-quick-add"] input').value`,
        ) === "",
      () => `“${name}” to be saved`,
    );
    browser.clickRole("button", "Done");
    await browser.waitFor(
      () => browser.count('[data-slot="item-quick-add"]') === 0,
      () => "the purchase form to close",
    );
  }
  const dialogText = () =>
    browser.evaluate<string>(`document.querySelector('[role="alertdialog"]')?.textContent ?? ""`);
  const dialogClosed = () =>
    browser.waitFor(
      () => browser.count('[role="alertdialog"]') === 0,
      () => "the question to close",
    );
  async function tick(title: string) {
    await browser.waitForAnimations();
    browser.clickRole("checkbox", `Complete “${title}”`);
  }
  const items = async (taskId: string) =>
    db
      .select({ title: schema.shoppingItems.title, checked: schema.shoppingItems.checked })
      .from(schema.shoppingItems)
      .where(eq(schema.shoppingItems.taskId, taskId));

  it("adds purchases to a task and a subtask; the marker shows, and buying on the list clears it", async () => {
    const { bathroom, grout } = await openPlanned("add");
    await addPurchaseTo("Tiles", "Tile adhesive");
    await expectMarkers({ Tiles: true, Bathroom: false });
    await expand("Bathroom");
    await addPurchaseTo("Grout", "Grey grout");
    await expectMarkers({ Tiles: true, Bathroom: true, Grout: true });
    expect(await items(grout)).toEqual([{ title: "Grey grout", checked: false }]);
    expect(await items(bathroom)).toEqual([]);

    browser.clickRole("link", "Shopping");
    await browser.waitForPath("/shopping");
    await browser.waitForText("Grey grout · Grout");
    const box = browser.evaluate<string>(
      `[...document.querySelectorAll('[data-slot="shopping-item"] label')].find((l) => l.textContent.startsWith("Grey grout")).getAttribute("for")`,
    );
    browser.click(`button[id="${box}"]`);
    await browser.waitForText("Bought (1)");
    await browser.waitFor(
      () => browser.count("[data-pending]") === 0,
      () => "the tick to be saved",
    );
    browser.clickRole("link", "Tasks");
    await browser.waitForPath("/");
    await expectMarkers({ Tiles: true, Bathroom: false });
  });

  it("deletes a task with its purchase, named in the question", async () => {
    const { user, tiles } = await openPlanned("delete");
    await addPurchase(db, user.id, tiles, { title: "Tile adhesive" });
    browser.reload();
    await browser.waitForHydrated('[role="checkbox"]');
    await browser.rowAction("Tiles", "Delete");
    await browser.waitFor(
      () => dialogText().includes("It also deletes 1 unbought purchase: Tile adhesive."),
      () => `the purchase in the question (${dialogText()})`,
    );
    browser.clickRole("button", "Delete task");
    await dialogClosed();
    expect(await items(tiles)).toEqual([]);
    const shopping = await ensureShoppingList(db, user.id);
    expect(
      await db.select().from(schema.shoppingItems).where(eq(schema.shoppingItems.listId, shopping)),
    ).toEqual([]);
  });

  it("completes with “Mark as bought”, then reopening restores nothing", async () => {
    const { user, tiles } = await openPlanned("bought");
    await addPurchase(db, user.id, tiles, { title: "Tile adhesive" });
    browser.reload();
    await browser.waitForHydrated('[role="checkbox"]');
    await tick("Tiles");
    await browser.waitForText("Unbought purchase: Tile adhesive.");
    browser.clickRole("button", "Complete task");
    await dialogClosed();
    expect(await items(tiles)).toEqual([{ title: "Tile adhesive", checked: true }]);
    await tick("Tiles");
    await expectMarkers({ Tiles: false });
    expect(await items(tiles)).toEqual([{ title: "Tile adhesive", checked: true }]);
  });

  it("asks once about open subtasks and purchases; “Remove from the list” deletes them", async () => {
    const { user, grout } = await openPlanned("removed");
    await addPurchase(db, user.id, grout, { title: "Grey grout" });
    browser.reload();
    await browser.waitForHydrated('[role="checkbox"]');
    await tick("Bathroom");
    await browser.waitFor(
      () =>
        dialogText().includes("Reopening the task later does not reopen its subtasks.") &&
        dialogText().includes("Unbought purchase: Grey grout."),
      () => `the combined question (${dialogText()})`,
    );
    browser.clickRole("radio", "Remove from the list");
    browser.clickRole("button", "Complete task");
    await dialogClosed();
    expect(await items(grout)).toEqual([]);
  });

  it("refreshes the question with 409 when a purchase was added elsewhere while it was open", async () => {
    const { user, tiles } = await openPlanned("changed");
    await addPurchase(db, user.id, tiles, { title: "Tile adhesive" });
    browser.reload();
    await browser.waitForHydrated('[role="checkbox"]');
    await tick("Tiles");
    await browser.waitForText("Unbought purchase: Tile adhesive.");
    // Another device adds a purchase while the question is open.
    await addPurchase(db, user.id, tiles, { title: "Spacers" });
    browser.clickRole("button", "Complete task");
    await browser.waitForText("The purchases changed. Check and confirm again.");
    await browser.waitForText("Tile adhesive, Spacers");
    expect(await items(tiles)).toHaveLength(2);
    browser.clickRole("button", "Complete task");
    await dialogClosed();
    expect((await items(tiles)).map((item) => item.checked)).toEqual([true, true]);
  });
});
