import { deleteShoppingItemResponseSchema, shoppingItemViewSchema } from "@taskly/core";
import { deleteShoppingItem, updateShoppingItem } from "@taskly/core/server";
import { getDb } from "@taskly/db";
import { apiHandler, readJson, requireUser } from "../../../../../lib/api";

type Ctx = RouteContext<"/api/shopping/items/[itemId]">;

export const PATCH = apiHandler(
  async (req, ctx: Ctx) => {
    const { itemId } = await ctx.params;
    const user = await requireUser(req);
    return updateShoppingItem(getDb(), user.id, itemId, await readJson(req));
  },
  { response: shoppingItemViewSchema },
);

export const DELETE = apiHandler(
  async (req, ctx: Ctx) => {
    const { itemId } = await ctx.params;
    const user = await requireUser(req);
    return deleteShoppingItem(getDb(), user.id, itemId);
  },
  { response: deleteShoppingItemResponseSchema },
);
