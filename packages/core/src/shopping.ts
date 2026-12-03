import { schema } from "@taskly/db";
import { asc, desc, DrizzleQueryError, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { requireRole } from "./access";
import { ensureShoppingList } from "./lists";
import type { Action } from "./authorization";
import { ConflictError, NotFoundError } from "./errors";
import { positionBetween } from "./position";
import {
  addPurchaseInput,
  type AddPurchaseResponse,
  shoppingItemInput,
  shoppingItemPatch,
  type ShoppingItemView,
  type ShoppingListView,
  TASK_COMPLETED_MESSAGE,
} from "./schemas";
import { requirePurchaseRoom, requireTaskRole, topLevelView } from "./tasks";
import type { Db, Tx } from "./types";

const { shoppingItems, tasks } = schema;
const uuid = z.uuid();

/**
 * The columns a `ShoppingItemView` is built from. The linked task's title only when `userId` is a
 * member of its list, else null, so a title never leaks (spec E04, A3).
 */
const itemColumns = (userId: string) => ({
  id: shoppingItems.id,
  title: shoppingItems.title,
  checked: shoppingItems.checked,
  checkedAt: shoppingItems.checkedAt,
  position: shoppingItems.position,
  taskId: shoppingItems.taskId,
  // Aliased and fully qualified: drizzle drops table names in a one-table query, which would turn
  // the membership check into `list_id = list_id` (always true) and leak the title.
  linkTitle: sql<
    string | null
  >`(select "link_task"."title" from "tasks" "link_task" where "link_task"."id" = "shopping_items"."task_id" and exists (select 1 from "list_members" "link_member" where "link_member"."list_id" = "link_task"."list_id" and "link_member"."user_id" = ${userId}))`,
});
type ItemRow = {
  id: string;
  title: string;
  checked: boolean;
  checkedAt: Date | null;
  position: string;
  taskId: string | null;
  linkTitle: string | null;
};

/** Open items' order: fractional keys compare bytewise, whatever the column collation. */
const byPosition = sql`${shoppingItems.position} COLLATE "C"`;

function itemView(row: ItemRow): ShoppingItemView {
  return {
    id: row.id,
    title: row.title,
    bought: row.checked,
    boughtAt: row.checkedAt?.toISOString() ?? null,
    position: row.position,
    link:
      row.taskId !== null && row.linkTitle !== null
        ? { taskId: row.taskId, title: row.linkTitle }
        : null,
  };
}

/**
 * Two adds that picked the same top key (`shopping_items_list_position_uq`) → 409, as for tasks.
 * The new error carries no pg detail: that holds the row values.
 */
async function inTransaction<T>(db: Db, work: (tx: Tx) => Promise<T>): Promise<T> {
  try {
    return await db.transaction(work);
  } catch (error) {
    const cause = error instanceof DrizzleQueryError ? error.cause : error;
    const code = typeof cause === "object" && cause !== null && "code" in cause ? cause.code : null;
    throw code === "23505" ? new ConflictError("Please try again") : error;
  }
}

/**
 * Authorizes `action` on the item's list and returns the item locked `FOR UPDATE`. Lock order as in
 * `requireTaskRole`: membership first, then the row. An unknown or malformed id, a list the user is
 * not a member of, or an item deleted meanwhile → NotFoundError("Shopping item").
 */
async function requireItemRole(
  tx: Tx,
  userId: string,
  itemId: string,
  action: Action,
): Promise<ItemRow> {
  if (!uuid.safeParse(itemId).success) throw new NotFoundError("Shopping item");
  // Unlocked: list_id never changes, and locking the item here would precede the membership.
  const [ref] = await tx
    .select({ listId: shoppingItems.listId })
    .from(shoppingItems)
    .where(eq(shoppingItems.id, itemId));
  if (!ref) throw new NotFoundError("Shopping item");
  try {
    await requireRole(tx, userId, ref.listId, action);
  } catch (error) {
    throw error instanceof NotFoundError ? new NotFoundError("Shopping item") : error;
  }
  const [item] = await tx
    .select(itemColumns(userId))
    .from(shoppingItems)
    .where(eq(shoppingItems.id, itemId))
    .for("update");
  if (!item) throw new NotFoundError("Shopping item");
  return item;
}

/** The list's open items in list order, and its bought ones newest first (spec E04). */
export async function listShoppingItems(
  db: Db,
  userId: string,
  listId: string,
): Promise<ShoppingListView> {
  return inTransaction(db, async (tx) => {
    await requireRole(tx, userId, listId, "read");
    // `desc` puts NULLs first: the open items, in list order, then the bought ones, newest first.
    const rows = await tx
      .select(itemColumns(userId))
      .from(shoppingItems)
      .where(eq(shoppingItems.listId, listId))
      .orderBy(desc(shoppingItems.checkedAt), byPosition, asc(shoppingItems.id));
    return {
      open: rows.filter((row) => !row.checked).map(itemView),
      bought: rows.filter((row) => row.checked).map(itemView),
    };
  });
}

/**
 * Adds an item above the list's first one (A6), so it shows next to the add field. Not under a
 * list lock: two adds that pick the same key end with one 409 (unique position, spec Edge Cases),
 * and the client sends its own adds one at a time.
 */
export async function addShoppingItem(
  db: Db,
  userId: string,
  listId: string,
  input: unknown,
): Promise<ShoppingItemView> {
  const { title } = shoppingItemInput.parse(input);
  return inTransaction(db, async (tx) => {
    await requireRole(tx, userId, listId, "write");
    return insertOnTop(tx, userId, { listId, title, taskId: null });
  });
}

/** Inserts an item above the list's first one and returns its view. */
async function insertOnTop(
  tx: Tx,
  userId: string,
  { listId, title, taskId }: { listId: string; title: string; taskId: string | null },
): Promise<ShoppingItemView> {
  const [first] = await tx
    .select({ position: shoppingItems.position })
    .from(shoppingItems)
    .where(eq(shoppingItems.listId, listId))
    .orderBy(byPosition)
    .limit(1);
  const [row] = await tx
    .insert(shoppingItems)
    .values({ listId, taskId, title, position: positionBetween(null, first?.position ?? null) })
    .returning(itemColumns(userId));
  return itemView(row!);
}

/**
 * "Add purchase" on a task or subtask the user can edit (spec E04, Phase 2): an item on the
 * **actor's own** shopping list (A3), linked to that row, and the top-level task's view with its
 * marker. Lock order: the task's membership, then the row `FOR UPDATE` (`requireTaskRole`), then the
 * shopping list's membership. A completed row → 409 (A8). A completion or delete racing this either
 * waits for it, and then sees the item (its set no longer matches: 409), or wins, and this finds the
 * row completed (409) or gone (404). The add never locks the parent, so no cycle. A tree already
 * holding `PURCHASE_LIMIT` unbought purchases → 409 (`requirePurchaseRoom`).
 */
export async function addPurchase(
  db: Db,
  userId: string,
  taskId: string,
  input: unknown,
): Promise<AddPurchaseResponse> {
  const { title } = addPurchaseInput.parse(input);
  const listId = await ensureShoppingList(db, userId);
  return inTransaction(db, async (tx) => {
    const task = await requireTaskRole(tx, userId, taskId, "write");
    if (task.status === "done") throw new ConflictError(TASK_COMPLETED_MESSAGE);
    await requireRole(tx, userId, listId, "write");
    const topLevelId = task.parentId ?? task.id;
    await requirePurchaseRoom(tx, topLevelId);
    const item = await insertOnTop(tx, userId, { listId, title, taskId: task.id });
    return { item, task: await topLevelView(tx, userId, topLevelId) };
  });
}

/**
 * Changes an item's text and/or marks it bought or open again. The position is never written, so
 * an undo puts the item back where it was. Marking it in the state it already has keeps its time.
 * Un-ticking a linked purchase counts against its task's `PURCHASE_LIMIT` (409 when full).
 */
export async function updateShoppingItem(
  db: Db,
  userId: string,
  itemId: string,
  input: unknown,
): Promise<ShoppingItemView> {
  const { title, bought } = shoppingItemPatch.parse(input);
  return inTransaction(db, async (tx) => {
    const item = await requireItemRole(tx, userId, itemId, "write");
    const changes: Partial<typeof shoppingItems.$inferInsert> = {};
    if (title !== undefined) changes.title = title;
    if (bought !== undefined && bought !== item.checked) {
      if (!bought && item.taskId !== null)
        await requirePurchaseRoom(tx, await topLevelOf(tx, item.taskId));
      changes.checked = bought;
      changes.checkedAt = bought ? new Date() : null;
    }
    if (Object.keys(changes).length === 0) return itemView(item);
    const [row] = await tx
      .update(shoppingItems)
      .set(changes)
      .where(eq(shoppingItems.id, item.id))
      .returning(itemColumns(userId));
    return itemView(row!);
  });
}

/** The top-level task of a task or subtask that a linked item still points to. */
async function topLevelOf(tx: Tx, taskId: string): Promise<string> {
  // Unlocked: parent_id never changes, and the item's FK holds the row while the item is locked.
  const [row] = await tx
    .select({ id: tasks.id, parentId: tasks.parentId })
    .from(tasks)
    .where(eq(tasks.id, taskId));
  return row!.parentId ?? row!.id;
}

/** Deletes an item, with no confirmation (spec E04). */
export async function deleteShoppingItem(db: Db, userId: string, itemId: string): Promise<null> {
  return inTransaction(db, async (tx) => {
    const item = await requireItemRole(tx, userId, itemId, "write");
    await tx.delete(shoppingItems).where(eq(shoppingItems.id, item.id));
    return null;
  });
}
