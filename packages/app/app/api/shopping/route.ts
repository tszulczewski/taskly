import { shoppingListViewSchema } from "@taskly/core";
import { ensureShoppingList, listShoppingItems } from "@taskly/core/server";
import { getDb } from "@taskly/db";
import { apiHandler, requireUser } from "../../../lib/api";

/** The session user's shopping list, created on first use (spec E04). */
export const GET = apiHandler(
  async (req) => {
    const user = await requireUser(req);
    const db = getDb();
    return listShoppingItems(db, user.id, await ensureShoppingList(db, user.id));
  },
  { response: shoppingListViewSchema },
);
