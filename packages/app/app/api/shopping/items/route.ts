import { shoppingItemViewSchema } from "@taskly/core";
import { addShoppingItem, ensureShoppingList } from "@taskly/core/server";
import { getDb } from "@taskly/db";
import { apiHandler, readJson, requireUser } from "../../../../lib/api";

/** Adds an item on top of the session user's own list; the body never names a list. */
export const POST = apiHandler(
  async (req) => {
    const user = await requireUser(req);
    const input = await readJson(req);
    const db = getDb();
    return addShoppingItem(db, user.id, await ensureShoppingList(db, user.id), input);
  },
  { response: shoppingItemViewSchema },
);
