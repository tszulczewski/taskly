import { schema } from "@taskly/db";
import { eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ConflictError, ForbiddenError, NotFoundError } from "./errors";
import { createList, ensureDefaultList, ensureShoppingList } from "./lists";
import { positionBetween } from "./position";
import {
  PURCHASE_LIMIT,
  PURCHASE_LIMIT_MESSAGE,
  PURCHASES_CHANGED_MESSAGE,
  shoppingListViewSchema,
  taskListResponseSchema,
} from "./schemas";
import {
  addPurchase,
  addShoppingItem,
  deleteShoppingItem,
  listShoppingItems,
  updateShoppingItem,
} from "./shopping";
import { createTask, deleteTask, listTasks, requirePurchaseRoom, setTaskCompleted } from "./tasks";

const url = process.env.DATABASE_URL;
const run = `shop${Date.now()}`;
const ids = { ann: `${run}-ann`, bob: `${run}-bob`, vi: `${run}-vi` };

describe.skipIf(!url)("shopping service (real PostgreSQL, spec E04)", () => {
  const pool = new Pool({ connectionString: url, max: 3 });
  const db = drizzle(pool, { schema });
  let annList: string;

  beforeAll(async () => {
    await db
      .insert(schema.user)
      .values(Object.values(ids).map((id) => ({ id, name: id, email: `${id}@example.test` })));
    annList = await ensureShoppingList(db, ids.ann);
    // A viewer of Ann's list, set by hand: no screen shares a shopping list yet (E05).
    await db.insert(schema.listMembers).values({ listId: annList, userId: ids.vi, role: "viewer" });
  });

  afterAll(async () => {
    // Default lists (and their items) go with their users.
    await db.delete(schema.user).where(inArray(schema.user.id, Object.values(ids)));
    await pool.end();
  });

  const titles = async (userId: string, listId: string) => {
    const view = shoppingListViewSchema.parse(await listShoppingItems(db, userId, listId));
    return { open: view.open.map((i) => i.title), bought: view.bought.map((i) => i.title) };
  };

  it("adds on top, marks bought (newest first), undoes to the old place, renames and deletes", async () => {
    const klej = await addShoppingItem(db, ids.ann, annList, { title: "Klej" });
    const fuga = await addShoppingItem(db, ids.ann, annList, { title: "Fuga" });
    const wkrety = await addShoppingItem(db, ids.ann, annList, { title: "Wkręty" });
    expect(await titles(ids.ann, annList)).toEqual({
      open: ["Wkręty", "Fuga", "Klej"],
      bought: [],
    });

    const bought = await updateShoppingItem(db, ids.ann, fuga.id, { bought: true });
    expect(bought).toMatchObject({ bought: true, position: fuga.position });
    expect(Date.parse(bought.boughtAt!)).not.toBeNaN();
    await updateShoppingItem(db, ids.ann, klej.id, { bought: true });
    expect(await titles(ids.ann, annList)).toEqual({ open: ["Wkręty"], bought: ["Klej", "Fuga"] });

    expect(await updateShoppingItem(db, ids.ann, fuga.id, { bought: false })).toMatchObject({
      bought: false,
      boughtAt: null,
    });
    expect(await titles(ids.ann, annList)).toEqual({ open: ["Wkręty", "Fuga"], bought: ["Klej"] });

    await updateShoppingItem(db, ids.ann, wkrety.id, { title: "Wkręty 4x40" });
    await deleteShoppingItem(db, ids.ann, klej.id);
    expect(await titles(ids.ann, annList)).toEqual({ open: ["Wkręty 4x40", "Fuga"], bought: [] });
  });

  it("answers 404 to another user for the list and for each item, and changes nothing", async () => {
    const item = await addShoppingItem(db, ids.ann, annList, { title: "Silikon" });
    const before = await titles(ids.ann, annList);
    await expect(listShoppingItems(db, ids.bob, annList)).rejects.toEqual(
      new NotFoundError("List"),
    );
    await expect(addShoppingItem(db, ids.bob, annList, { title: "x" })).rejects.toEqual(
      new NotFoundError("List"),
    );
    await expect(updateShoppingItem(db, ids.bob, item.id, { bought: true })).rejects.toEqual(
      new NotFoundError("Shopping item"),
    );
    await expect(deleteShoppingItem(db, ids.bob, item.id)).rejects.toEqual(
      new NotFoundError("Shopping item"),
    );
    expect(await titles(ids.ann, annList)).toEqual(before);
    // Bob's own list is separate and empty.
    const bobList = await ensureShoppingList(db, ids.bob);
    expect(await titles(ids.bob, bobList)).toEqual({ open: [], bought: [] });
  });

  it("lets a viewer read but answers 403 to each write", async () => {
    const item = await addShoppingItem(db, ids.ann, annList, { title: "Taśma" });
    expect((await titles(ids.vi, annList)).open).toContain("Taśma");
    await expect(addShoppingItem(db, ids.vi, annList, { title: "x" })).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(updateShoppingItem(db, ids.vi, item.id, { title: "x" })).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    await expect(deleteShoppingItem(db, ids.vi, item.id)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("answers 404 for an item deleted meanwhile", async () => {
    const item = await addShoppingItem(db, ids.ann, annList, { title: "Pędzel" });
    await deleteShoppingItem(db, ids.ann, item.id);
    await expect(updateShoppingItem(db, ids.ann, item.id, { bought: true })).rejects.toEqual(
      new NotFoundError("Shopping item"),
    );
  });

  describe("purchases linked to tasks (Phase 2)", () => {
    /**
     * `n` valid order keys above the list's first item, top first, so a later add on top still
     * finds a key to go before.
     */
    async function topKeys(listId: string, n: number) {
      const [first] = await db
        .select({ position: schema.shoppingItems.position })
        .from(schema.shoppingItems)
        .where(eq(schema.shoppingItems.listId, listId))
        .orderBy(sql`${schema.shoppingItems.position} COLLATE "C"`)
        .limit(1);
      const keys: string[] = [];
      let next = first?.position ?? null;
      for (let i = 0; i < n; i++) keys.unshift((next = positionBetween(null, next)));
      return keys;
    }

    /** An item on `listId` for `taskId`, written directly: `addPurchase` comes in step 12. */
    async function linked(listId: string, taskId: string, title: string, bought = false) {
      const [position] = await topKeys(listId, 1);
      const [row] = await db
        .insert(schema.shoppingItems)
        .values({
          listId,
          taskId,
          title,
          position: position!,
          checked: bought,
          checkedAt: bought ? new Date() : null,
        })
        .returning({ id: schema.shoppingItems.id });
      return row!.id;
    }

    it("addPurchase: the actor's list, the link and the marker; 403 for a viewer, 404 for a stranger, 409 when completed", async () => {
      // A shared project list: Ann owns it, Bob edits it, Vi only reads it.
      const { id: shared } = await createList(db, ids.ann, { name: "Shared" });
      await db.insert(schema.listMembers).values([
        { listId: shared, userId: ids.bob, role: "editor" },
        { listId: shared, userId: ids.vi, role: "viewer" },
      ]);
      const task = await createTask(db, ids.ann, shared, { title: "Płytki" });

      const { item, task: view } = await addPurchase(db, ids.bob, task.id, { title: "Klej" });
      expect(item.link).toEqual({ taskId: task.id, title: "Płytki" });
      expect(view).toMatchObject({ requiresPurchase: true, pendingPurchases: [{ id: item.id }] });
      // On Bob's own list, not Ann's (A3).
      const bobList = await ensureShoppingList(db, ids.bob);
      expect((await listShoppingItems(db, ids.bob, bobList)).open.map((i) => i.id)).toContain(
        item.id,
      );
      expect((await listShoppingItems(db, ids.ann, annList)).open.map((i) => i.id)).not.toContain(
        item.id,
      );

      const before = await db.select().from(schema.shoppingItems);
      await expect(addPurchase(db, ids.vi, task.id, { title: "x" })).rejects.toBeInstanceOf(
        ForbiddenError,
      );
      const stranger = `${run}-stranger`;
      await db
        .insert(schema.user)
        .values({ id: stranger, name: stranger, email: `${stranger}@example.test` });
      try {
        await expect(addPurchase(db, stranger, task.id, { title: "x" })).rejects.toEqual(
          new NotFoundError("Task"),
        );
      } finally {
        await db.delete(schema.user).where(inArray(schema.user.id, [stranger]));
      }
      // Bob's purchase is on Bob's shopping list, which Ann is no member of: she completes the task
      // with nothing to settle, and the purchase stays on Bob's list, unbought.
      await setTaskCompleted(db, ids.ann, task.id, { completed: true });
      expect((await listShoppingItems(db, ids.bob, bobList)).open.map((i) => i.id)).toContain(
        item.id,
      );
      await expect(addPurchase(db, ids.ann, task.id, { title: "x" })).rejects.toEqual(
        new ConflictError("Task is completed"),
      );
      expect(await db.select().from(schema.shoppingItems)).toHaveLength(before.length);
      await db.delete(schema.lists).where(inArray(schema.lists.id, [shared]));
    });

    it("names the task for a member of its list and hides it from anyone else", async () => {
      const projectList = await ensureDefaultList(db, ids.ann);
      const task = await createTask(db, ids.ann, projectList, { title: "Płytki" });
      const itemId = await linked(annList, task.id, "Klej do płytek");
      const forAnn = await listShoppingItems(db, ids.ann, annList);
      expect(forAnn.open.find((item) => item.id === itemId)?.link).toEqual({
        taskId: task.id,
        title: "Płytki",
      });
      // Vi reads Ann's shopping list but is no member of the task's list.
      const forVi = await listShoppingItems(db, ids.vi, annList);
      expect(forVi.open.find((item) => item.id === itemId)?.link).toBeNull();
    });

    it("a purchase is seen and settled only through its shopping list, never through the task", async () => {
      // A shared project: Ann owns it, Bob and Vi edit it. Vi only reads Ann's shopping list.
      const { id: shared } = await createList(db, ids.ann, { name: "Shared purchases" });
      await db.insert(schema.listMembers).values([
        { listId: shared, userId: ids.bob, role: "editor" },
        { listId: shared, userId: ids.vi, role: "editor" },
      ]);
      const bobList = await ensureShoppingList(db, ids.bob);
      const open = async (userId: string, listId: string) =>
        (await listShoppingItems(db, userId, listId)).open.map((i) => i.id);
      const pendingFor = async (userId: string, taskId: string) =>
        taskListResponseSchema
          .parse(await listTasks(db, userId, shared))
          .find((task) => task.id === taskId)!;
      try {
        const tiles = await createTask(db, ids.ann, shared, { title: "Płytki" });
        const { item: bobs } = await addPurchase(db, ids.bob, tiles.id, { title: "Klej" });
        const { item: anns } = await addPurchase(db, ids.ann, tiles.id, { title: "Fuga" });

        // Read: each member sees only the purchases on a shopping list they are a member of.
        expect(await pendingFor(ids.ann, tiles.id)).toMatchObject({
          pendingPurchases: [{ id: anns.id }],
          requiresPurchase: true,
        });
        expect(await pendingFor(ids.bob, tiles.id)).toMatchObject({
          pendingPurchases: [{ id: bobs.id }],
        });

        // Completion: Bob's purchase cannot be confirmed by Ann, and is left alone.
        await expect(
          setTaskCompleted(db, ids.ann, tiles.id, {
            completed: true,
            purchases: { action: "bought", ids: [anns.id, bobs.id] },
          }),
        ).rejects.toEqual(new ConflictError(PURCHASES_CHANGED_MESSAGE));
        await setTaskCompleted(db, ids.ann, tiles.id, {
          completed: true,
          purchases: { action: "bought", ids: [anns.id] },
        });
        expect(await open(ids.bob, bobList)).toContain(bobs.id);
        expect(await open(ids.ann, annList)).not.toContain(anns.id);

        // Delete: Ann's purchase goes with the task, Bob's stays on his list without its link.
        const grout = await createTask(db, ids.ann, shared, { title: "Fugowanie" });
        const { item: bobs2 } = await addPurchase(db, ids.bob, grout.id, { title: "Silikon" });
        const { item: anns2 } = await addPurchase(db, ids.ann, grout.id, { title: "Taśma" });
        await expect(
          deleteTask(db, ids.ann, grout.id, { purchaseIds: [anns2.id, bobs2.id] }),
        ).rejects.toEqual(new ConflictError(PURCHASES_CHANGED_MESSAGE));
        await deleteTask(db, ids.ann, grout.id, { purchaseIds: [anns2.id] });
        expect(await open(ids.ann, annList)).not.toContain(anns2.id);
        const kept = (await listShoppingItems(db, ids.bob, bobList)).open.find(
          (i) => i.id === bobs2.id,
        );
        expect(kept).toMatchObject({ bought: false, link: null });

        // A purchase the task's editor can only read (Vi on Ann's shopping list): 403, nothing
        // changes, for both a completion and a delete.
        const sealing = await createTask(db, ids.ann, shared, { title: "Silikonowanie" });
        const { item: readOnly } = await addPurchase(db, ids.ann, sealing.id, { title: "Silikon" });
        expect(await pendingFor(ids.vi, sealing.id)).toMatchObject({
          pendingPurchases: [{ id: readOnly.id }],
        });
        await expect(
          setTaskCompleted(db, ids.vi, sealing.id, {
            completed: true,
            purchases: { action: "removed", ids: [readOnly.id] },
          }),
        ).rejects.toBeInstanceOf(ForbiddenError);
        await expect(
          deleteTask(db, ids.vi, sealing.id, { purchaseIds: [readOnly.id] }),
        ).rejects.toBeInstanceOf(ForbiddenError);
        expect(await open(ids.ann, annList)).toContain(readOnly.id);
        expect(await pendingFor(ids.ann, sealing.id)).toMatchObject({ completed: false });
      } finally {
        await db.delete(schema.lists).where(inArray(schema.lists.id, [shared]));
      }
    });

    it("caps a task tree at the purchase limit, so its delete and completion always fit", async () => {
      const projectList = await ensureDefaultList(db, ids.ann);
      const bathroom = await createTask(db, ids.ann, projectList, { title: "Limit" });
      const grout = await createTask(db, ids.ann, projectList, {
        title: "Limit grout",
        parentId: bathroom.id,
      });
      const subtaskId = grout.subtasks[0]!.id;
      // One short of the limit, spread over the task and its subtask, written directly.
      const keys = await topKeys(annList, PURCHASE_LIMIT - 1);
      await db.insert(schema.shoppingItems).values(
        keys.map((position, i) => ({
          listId: annList,
          taskId: i % 2 === 0 ? bathroom.id : subtaskId,
          title: `p${i}`,
          position,
        })),
      );
      const full = new ConflictError(PURCHASE_LIMIT_MESSAGE);
      // A concurrent add at 499: one transaction takes the 500th place and stays open; an add to
      // the subtask meanwhile waits for it, then finds the tree full. The held item goes to the
      // bottom of the list, so the add's top key never waits on it: only the tree lock can.
      const [bottom] = await db
        .select({ position: schema.shoppingItems.position })
        .from(schema.shoppingItems)
        .where(eq(schema.shoppingItems.listId, annList))
        .orderBy(sql`${schema.shoppingItems.position} COLLATE "C" desc`)
        .limit(1);
      const last = positionBetween(bottom!.position, null);
      let release!: () => void;
      const held = new Promise<void>((resolve) => (release = resolve));
      let locked!: () => void;
      const lockTaken = new Promise<void>((resolve) => (locked = resolve));
      const holder = db.transaction(async (tx) => {
        await requirePurchaseRoom(tx, bathroom.id);
        await tx
          .insert(schema.shoppingItems)
          .values({ listId: annList, taskId: bathroom.id, title: "a", position: last });
        locked();
        await held;
      });
      await lockTaken;
      let settled = false;
      const second = addPurchase(db, ids.ann, subtaskId, { title: "b" }).finally(() => {
        settled = true;
      });
      second.catch(() => {});
      try {
        await new Promise((resolve) => setTimeout(resolve, 300));
        expect(settled).toBe(false);
      } finally {
        release();
        await holder;
      }
      await expect(second).rejects.toEqual(full);
      await expect(addPurchase(db, ids.ann, bathroom.id, { title: "c" })).rejects.toEqual(full);

      // Bought, then un-ticked while another took its place: the un-tick is refused.
      const pending = async () =>
        taskListResponseSchema
          .parse(await listTasks(db, ids.ann, projectList))
          .find((task) => task.id === bathroom.id)!;
      const first = (await pending()).pendingPurchases[0]!;
      await updateShoppingItem(db, ids.ann, first.id, { bought: true });
      await addPurchase(db, ids.ann, bathroom.id, { title: "d" });
      await expect(updateShoppingItem(db, ids.ann, first.id, { bought: false })).rejects.toEqual(
        full,
      );

      // All 500 fit the confirmation: the completion settles every one of them.
      const view = await pending();
      const shown = [view, ...view.subtasks].flatMap((row) =>
        row.pendingPurchases.map((p) => p.id),
      );
      expect(shown).toHaveLength(PURCHASE_LIMIT);
      await setTaskCompleted(db, ids.ann, bathroom.id, {
        completed: true,
        purchases: { action: "removed", ids: shown },
      });
      expect(await pending()).toMatchObject({ completed: true, pendingPurchases: [] });
      await db.delete(schema.tasks).where(inArray(schema.tasks.id, [bathroom.id]));
    });

    it("shows a row's unbought purchases and the marker on open rows only", async () => {
      const projectList = await ensureDefaultList(db, ids.ann);
      const bathroom = await createTask(db, ids.ann, projectList, { title: "Łazienka" });
      const grout = await createTask(db, ids.ann, projectList, {
        title: "Fugowanie",
        parentId: bathroom.id,
      });
      const subtaskId = grout.subtasks[0]!.id;
      const sealing = await createTask(db, ids.ann, projectList, {
        title: "Silikonowanie",
        parentId: bathroom.id,
      });
      const doneId = sealing.subtasks[1]!.id;
      await setTaskCompleted(db, ids.ann, doneId, { completed: true });
      const fuga = await linked(annList, subtaskId, "Fuga");
      await linked(annList, subtaskId, "Kupiona", true);
      // An undo on the list can leave an unbought item on a completed row (spec E04, Edge cases).
      const late = await linked(annList, doneId, "Silikon");
      const view = async () =>
        taskListResponseSchema
          .parse(await listTasks(db, ids.ann, projectList))
          .find((task) => task.id === bathroom.id)!;

      expect(await view()).toMatchObject({
        pendingPurchases: [],
        requiresPurchase: true,
        subtasks: [
          { pendingPurchases: [{ id: fuga, title: "Fuga" }], requiresPurchase: true },
          { pendingPurchases: [{ id: late, title: "Silikon" }], requiresPurchase: false },
        ],
      });
      await updateShoppingItem(db, ids.ann, fuga, { bought: true });
      // Only the completed subtask's item is left: it raises no marker (spec E04, Delta).
      expect(await view()).toMatchObject({
        requiresPurchase: false,
        subtasks: [{ pendingPurchases: [] }, { pendingPurchases: [{ id: late }] }],
      });
    });
  });

  it("refuses one of two concurrent adds with 409 when both pick the same top key", async () => {
    const listId = await ensureShoppingList(db, ids.bob);
    await addShoppingItem(db, ids.bob, listId, { title: "first" });
    const before = (await titles(ids.bob, listId)).open.length;
    const results = await Promise.allSettled(
      Array.from({ length: 6 }, (_, i) => addShoppingItem(db, ids.bob, listId, { title: `${i}` })),
    );
    const refused = results.filter((r) => r.status === "rejected");
    for (const r of refused) expect(r.reason).toEqual(new ConflictError("Please try again"));
    const { open } = await titles(ids.bob, listId);
    expect(open).toHaveLength(before + results.length - refused.length);
  });
});
