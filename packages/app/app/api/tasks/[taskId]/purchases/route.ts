import { addPurchaseResponseSchema } from "@taskly/core";
import { addPurchase } from "@taskly/core/server";
import { getDb } from "@taskly/db";
import { apiHandler, readJson, requireUser } from "../../../../../lib/api";

type Ctx = RouteContext<"/api/tasks/[taskId]/purchases">;

/** "Add purchase" on a task or subtask (spec E04, Phase 2): an item on the user's own list. */
export const POST = apiHandler(
  async (req, ctx: Ctx) => {
    const { taskId } = await ctx.params;
    const user = await requireUser(req);
    return addPurchase(getDb(), user.id, taskId, await readJson(req));
  },
  { response: addPurchaseResponseSchema },
);
