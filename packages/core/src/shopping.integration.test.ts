import { schema } from "@taskly/db";
import { inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ConflictError, ForbiddenError, NotFoundError } from "./errors";
import { createList, ensureDefaultList, ensureShoppingList } from "./lists";
import { shoppingListViewSchema, taskListResponseSchema } from "./schemas";
import {
  addPurchase,
  addShoppingItem,
  deleteShoppingItem,
  listShoppingItems,
  updateShoppingItem,
} from "./shopping";
import { createTask, listTasks, setTaskCompleted } from "./tasks";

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
    /** An item on `listId` for `taskId`, written directly: `addPurchase` comes in step 12. */
    async function linked(listId: string, taskId: string, title: string, bought = false) {
      const [row] = await db
        .insert(schema.shoppingItems)
        .values({
          listId,
          taskId,
          title,
          position: `${Date.now()}${Math.random()}`,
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
      await setTaskCompleted(db, ids.ann, task.id, {
        completed: true,
        purchases: { action: "bought", ids: [item.id] },
      });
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
