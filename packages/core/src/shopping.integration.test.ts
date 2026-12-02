import { schema } from "@taskly/db";
import { inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ConflictError, ForbiddenError, NotFoundError } from "./errors";
import { ensureShoppingList } from "./lists";
import { shoppingListViewSchema } from "./schemas";
import {
  addShoppingItem,
  deleteShoppingItem,
  listShoppingItems,
  updateShoppingItem,
} from "./shopping";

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

  it("refuses one of two concurrent adds with 409 when both pick the same top key", async () => {
    const listId = await ensureShoppingList(db, ids.bob);
    await addShoppingItem(db, ids.bob, listId, { title: "first" });
    const results = await Promise.allSettled(
      Array.from({ length: 6 }, (_, i) => addShoppingItem(db, ids.bob, listId, { title: `${i}` })),
    );
    const refused = results.filter((r) => r.status === "rejected");
    for (const r of refused) expect(r.reason).toEqual(new ConflictError("Please try again"));
    const { open } = await titles(ids.bob, listId);
    expect(open).toHaveLength(1 + results.length - refused.length);
  });
});
