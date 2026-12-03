import { schema } from "@taskly/db";
import { DrizzleQueryError } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";
import { requireRole } from "./access";
import { ensureShoppingList } from "./lists";
import { ConflictError, ForbiddenError, NotFoundError } from "./errors";
import { PURCHASE_LIMIT_MESSAGE, shoppingItemViewSchema } from "./schemas";
import {
  addPurchase,
  addShoppingItem,
  deleteShoppingItem,
  listShoppingItems,
  updateShoppingItem,
} from "./shopping";
import { requirePurchaseRoom, requireTaskRole, topLevelView } from "./tasks";
import type { Db } from "./types";

vi.mock("./access", () => ({ requireRole: vi.fn() }));
const mockedRequireRole = vi.mocked(requireRole);
vi.mock("./lists", () => ({ ensureShoppingList: vi.fn() }));
vi.mock("./tasks", () => ({
  requirePurchaseRoom: vi.fn(),
  requireTaskRole: vi.fn(),
  topLevelView: vi.fn(),
}));
const mockedRequirePurchaseRoom = vi.mocked(requirePurchaseRoom);
const mockedEnsure = vi.mocked(ensureShoppingList);
const mockedRequireTaskRole = vi.mocked(requireTaskRole);
const mockedTopLevelView = vi.mocked(topLevelView);

const userId = "u1";
const listId = "6f1c1d0e-8a39-4c52-9a4e-0d3f6b2a7e11";
const itemId = "0b7e3c52-5d1a-4f0e-8c6b-2a9d4e1f3c77";
const otherId = "11111111-1111-4111-8111-111111111111";
const boughtAt = "2026-12-02T10:00:00.000Z";

type Logged = { sql: string; params: unknown[] } | string;

/**
 * A real drizzle `Db` over a fake pg client (lesson 2026-10-29): SQL text and params are recorded;
 * each query takes the next reply, rows in array mode or a value to throw. `requireRole` is mocked
 * and logged as "requireRole <action>".
 */
function fakeDb(...replies: unknown[]) {
  const log: Logged[] = [];
  const client = {
    query: vi.fn(async (config: { text: string }, params: unknown[] = []) => {
      if (/^(begin|commit|rollback)$/.test(config.text)) {
        log.push(config.text);
        return { rows: [] };
      }
      log.push({ sql: config.text, params });
      if (replies.length === 0) throw new Error(`unexpected query: ${config.text}`);
      const reply = replies.shift();
      if (!Array.isArray(reply)) throw reply;
      return { rows: reply };
    }),
  };
  mockedRequireRole.mockImplementation(async (_tx, _user, _list, action) => {
    log.push(`requireRole ${action}`);
    return "owner";
  });
  mockedRequirePurchaseRoom.mockImplementation(async (_tx, topLevelId) => {
    log.push(`requirePurchaseRoom ${topLevelId}`);
  });
  const db = drizzle({ client: client as unknown as Pool, schema }) as unknown as Db;
  return { db, log };
}

const pgError = (code: string) =>
  Object.assign(new Error(`pg says ${code}`), {
    code,
    detail: "Key (list_id, position)=(…, a0) already exists.",
  });

/** The item's columns; the linked task's title is read only for a member of its list (`$n` = user). */
const columns = (n: number) =>
  `"id", "title", "checked", "checked_at", "position", "task_id", (select "link_task"."title" from "tasks" "link_task" where "link_task"."id" = "shopping_items"."task_id" and exists (select 1 from "list_members" "link_member" where "link_member"."list_id" = "link_task"."list_id" and "link_member"."user_id" = $${n}))`;
const taskId = "22222222-2222-4222-8222-222222222222";
const openRow = [itemId, "Klej", false, null, "a0", null, null];
const boughtRow = [otherId, "Fuga", true, boughtAt, "a1", null, null];
const openView = {
  id: itemId,
  title: "Klej",
  bought: false,
  boughtAt: null,
  position: "a0",
  link: null,
};
const boughtView = {
  id: otherId,
  title: "Fuga",
  bought: true,
  boughtAt,
  position: "a1",
  link: null,
};

const readListId = {
  sql: 'select "list_id" from "shopping_items" where "shopping_items"."id" = $1',
  params: [itemId],
};
const lockItem = {
  sql: `select ${columns(1)} from "shopping_items" where "shopping_items"."id" = $2 for update`,
  params: [userId, itemId],
};

beforeEach(() => {
  mockedRequireRole.mockReset();
});

describe("listShoppingItems", () => {
  it("reads the list once, open items first in list order, then bought ones newest first", async () => {
    const { db, log } = fakeDb([openRow, boughtRow]);
    const view = await listShoppingItems(db, userId, listId);
    expect(view).toEqual({ open: [openView], bought: [boughtView] });
    expect(log).toEqual([
      "begin",
      "requireRole read",
      {
        sql: `select ${columns(1)} from "shopping_items" where "shopping_items"."list_id" = $2 order by "shopping_items"."checked_at" desc, "shopping_items"."position" COLLATE "C", "shopping_items"."id" asc`,
        params: [userId, listId],
      },
      "commit",
    ]);
    expect(mockedRequireRole).toHaveBeenCalledWith(expect.anything(), userId, listId, "read");
  });

  it("passes a non-member's refusal through, before any read", async () => {
    const { db, log } = fakeDb();
    mockedRequireRole.mockImplementation(async () => {
      throw new NotFoundError("List");
    });
    await expect(listShoppingItems(db, userId, listId)).rejects.toEqual(new NotFoundError("List"));
    expect(log).toEqual(["begin", "rollback"]);
  });
});

describe("an item's link (spec E04, Phase 2)", () => {
  it("names the task only when the reader can see it", async () => {
    const { db } = fakeDb([
      [itemId, "Klej", false, null, "a0", taskId, "Płytki"],
      [otherId, "Fuga", false, null, "a1", taskId, null],
    ]);
    const { open } = await listShoppingItems(db, userId, listId);
    expect(open.map((item) => item.link)).toEqual([{ taskId, title: "Płytki" }, null]);
  });
});

describe("addShoppingItem", () => {
  const firstKey = {
    sql: 'select "position" from "shopping_items" where "shopping_items"."list_id" = $1 order by "shopping_items"."position" COLLATE "C" limit $2',
    params: [listId, 1],
  };
  const insertSql = `insert into "shopping_items" ("id", "list_id", "title", "task_id", "checked", "checked_at", "position", "created_at") values (default, $1, $2, $3, default, default, $4, default) returning ${columns(5)}`;

  it("inserts the trimmed text above the first item, as a writer", async () => {
    const { db, log } = fakeDb([["a0"]], [[itemId, "Klej", false, null, "Zz", null, null]]);
    expect(await addShoppingItem(db, userId, listId, { title: " Klej ", position: "x" })).toEqual({
      ...openView,
      position: "Zz",
    });
    expect(log).toEqual([
      "begin",
      "requireRole write",
      firstKey,
      { sql: insertSql, params: [listId, "Klej", null, "Zz", userId] },
      "commit",
    ]);
  });

  it("starts an empty list at the middle key", async () => {
    const { db, log } = fakeDb([], [openRow]);
    await addShoppingItem(db, userId, listId, { title: "Klej" });
    expect(log[3]).toEqual({ sql: insertSql, params: [listId, "Klej", null, "a0", userId] });
  });

  it("refuses a blank text before any query", async () => {
    const { db, log } = fakeDb();
    await expect(addShoppingItem(db, userId, listId, { title: " " })).rejects.toBeInstanceOf(
      ZodError,
    );
    expect(log).toEqual([]);
  });

  it("turns a clash of two top keys into 409 without the pg detail", async () => {
    const { db } = fakeDb([["a0"]], pgError("23505"));
    const error = await addShoppingItem(db, userId, listId, { title: "Klej" }).catch((e) => e);
    expect(error).toEqual(new ConflictError("Please try again"));
    expect(JSON.stringify(error)).not.toContain("already exists");
  });

  it("passes other errors through, a viewer's refusal included", async () => {
    const failing = fakeDb([["a0"]], pgError("57014"));
    const error = await addShoppingItem(failing.db, userId, listId, { title: "K" }).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(DrizzleQueryError);
    expect((error as DrizzleQueryError).cause).toMatchObject({ code: "57014" });
    const viewer = fakeDb();
    mockedRequireRole.mockImplementation(async () => {
      throw new ForbiddenError();
    });
    await expect(addShoppingItem(viewer.db, userId, listId, { title: "K" })).rejects.toEqual(
      new ForbiddenError(),
    );
    const thrown = fakeDb();
    mockedRequireRole.mockImplementation(async () => {
      throw "not an error";
    });
    await expect(addShoppingItem(thrown.db, userId, listId, { title: "K" })).rejects.toBe(
      "not an error",
    );
  });
});

describe("updateShoppingItem", () => {
  const updateSql = (set: string) => {
    const n = set.split("$").length;
    return `update "shopping_items" set ${set} where "shopping_items"."id" = $${n} returning ${columns(n + 1)}`;
  };

  it("marks an open item bought now, after locking it as a writer", async () => {
    vi.useFakeTimers({ now: new Date(boughtAt), toFake: ["Date"] });
    try {
      const { db, log } = fakeDb(
        [[listId]],
        [openRow],
        [[itemId, "Klej", true, boughtAt, "a0", null, null]],
      );
      const view = await updateShoppingItem(db, userId, itemId, { bought: true });
      expect(view).toEqual({ ...openView, bought: true, boughtAt });
      expect(shoppingItemViewSchema.parse(view)).toEqual(view);
      expect(log).toEqual([
        "begin",
        readListId,
        "requireRole write",
        lockItem,
        {
          sql: updateSql('"checked" = $1, "checked_at" = $2'),
          params: [true, boughtAt, itemId, userId],
        },
        "commit",
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("opens a bought item again without touching its position, and renames it", async () => {
    const { db, log } = fakeDb([[listId]], [boughtRow.with(0, itemId)], [openRow]);
    await updateShoppingItem(db, userId, itemId, { bought: false, title: " Klej " });
    expect(log[4]).toEqual({
      sql: updateSql('"title" = $1, "checked" = $2, "checked_at" = $3'),
      params: ["Klej", false, null, itemId, userId],
    });
  });

  it("counts an un-ticked linked purchase against its task tree's limit, from a subtask too", async () => {
    const parent = "44444444-4444-4444-8444-444444444444";
    const linkedRow = [itemId, "Klej", true, boughtAt, "a0", taskId, "Fugowanie"];
    const readTask = {
      sql: 'select "id", "parent_id" from "tasks" where "tasks"."id" = $1',
      params: [taskId],
    };
    const subtask = fakeDb([[listId]], [linkedRow], [[taskId, parent]], [linkedRow.with(2, false)]);
    await updateShoppingItem(subtask.db, userId, itemId, { bought: false });
    expect(subtask.log.slice(4, 6)).toEqual([readTask, `requirePurchaseRoom ${parent}`]);

    const task = fakeDb([[listId]], [linkedRow], [[taskId, null]]);
    mockedRequirePurchaseRoom.mockRejectedValue(new ConflictError(PURCHASE_LIMIT_MESSAGE));
    await expect(updateShoppingItem(task.db, userId, itemId, { bought: false })).rejects.toEqual(
      new ConflictError(PURCHASE_LIMIT_MESSAGE),
    );
    expect(mockedRequirePurchaseRoom).toHaveBeenLastCalledWith(expect.anything(), taskId);
    expect(task.log.at(-1)).toBe("rollback");
  });

  it("writes nothing when the item already has the state asked for", async () => {
    const { db, log } = fakeDb([[listId]], [boughtRow.with(0, itemId)]);
    expect(await updateShoppingItem(db, userId, itemId, { bought: true })).toEqual({
      ...boughtView,
      id: itemId,
    });
    expect(log).toEqual(["begin", readListId, "requireRole write", lockItem, "commit"]);
  });

  it("answers 404 for a malformed id, an unknown item and one deleted meanwhile", async () => {
    const malformed = fakeDb();
    await expect(updateShoppingItem(malformed.db, userId, "x", { bought: true })).rejects.toEqual(
      new NotFoundError("Shopping item"),
    );
    expect(malformed.log).toEqual(["begin", "rollback"]);
    const unknown = fakeDb([]);
    await expect(updateShoppingItem(unknown.db, userId, itemId, { bought: true })).rejects.toEqual(
      new NotFoundError("Shopping item"),
    );
    const gone = fakeDb([[listId]], []);
    await expect(updateShoppingItem(gone.db, userId, itemId, { bought: true })).rejects.toEqual(
      new NotFoundError("Shopping item"),
    );
  });

  it("hides another user's list as a missing item and passes a viewer's 403 through", async () => {
    const stranger = fakeDb([[listId]]);
    mockedRequireRole.mockImplementation(async () => {
      throw new NotFoundError("List");
    });
    await expect(updateShoppingItem(stranger.db, userId, itemId, { bought: true })).rejects.toEqual(
      new NotFoundError("Shopping item"),
    );
    expect(stranger.log).toEqual(["begin", readListId, "rollback"]);
    const viewer = fakeDb([[listId]]);
    mockedRequireRole.mockImplementation(async () => {
      throw new ForbiddenError();
    });
    await expect(updateShoppingItem(viewer.db, userId, itemId, { title: "K" })).rejects.toEqual(
      new ForbiddenError(),
    );
  });

  it("refuses an empty patch before any query", async () => {
    const { db, log } = fakeDb();
    await expect(updateShoppingItem(db, userId, itemId, {})).rejects.toBeInstanceOf(ZodError);
    expect(log).toEqual([]);
  });
});

describe("deleteShoppingItem", () => {
  it("deletes the locked item as a writer", async () => {
    const { db, log } = fakeDb([[listId]], [openRow], []);
    expect(await deleteShoppingItem(db, userId, itemId)).toBeNull();
    expect(log).toEqual([
      "begin",
      readListId,
      "requireRole write",
      lockItem,
      {
        sql: 'delete from "shopping_items" where "shopping_items"."id" = $1',
        params: [itemId],
      },
      "commit",
    ]);
  });

  it("answers 404 for an item of another user's list and writes nothing", async () => {
    const { db, log } = fakeDb([[listId]]);
    mockedRequireRole.mockImplementation(async () => {
      throw new NotFoundError("List");
    });
    await expect(deleteShoppingItem(db, userId, itemId)).rejects.toEqual(
      new NotFoundError("Shopping item"),
    );
    expect(log).toEqual(["begin", readListId, "rollback"]);
  });
});

describe("addPurchase (spec E04, Phase 2)", () => {
  const listOf = "33333333-3333-4333-8333-333333333333";
  const row = (status: "todo" | "done", parentId: string | null = null) =>
    ({ id: taskId, listId: listOf, parentId, status }) as Awaited<
      ReturnType<typeof requireTaskRole>
    >;
  const view = { id: taskId } as Awaited<ReturnType<typeof topLevelView>>;
  const insertSql = `insert into "shopping_items" ("id", "list_id", "title", "task_id", "checked", "checked_at", "position", "created_at") values (default, $1, $2, $3, default, default, $4, default) returning ${columns(5)}`;

  beforeEach(() => {
    mockedEnsure.mockResolvedValue(listId);
    mockedTopLevelView.mockResolvedValue(view);
  });

  it("puts the item on the actor's own list, linked to the row, and returns the task's view", async () => {
    const { db, log } = fakeDb([["a0"]], [[itemId, "Klej", false, null, "Zz", taskId, "Płytki"]]);
    mockedRequireTaskRole.mockImplementation(async () => {
      log.push("requireTaskRole write");
      return row("todo");
    });
    const result = await addPurchase(db, userId, taskId, { title: " Klej " });
    expect(result).toEqual({
      item: { ...openView, position: "Zz", link: { taskId, title: "Płytki" } },
      task: view,
    });
    expect(mockedEnsure).toHaveBeenCalledWith(db, userId);
    expect(mockedRequireTaskRole).toHaveBeenCalledWith(expect.anything(), userId, taskId, "write");
    expect(mockedRequireRole).toHaveBeenCalledWith(expect.anything(), userId, listId, "write");
    expect(log).toEqual([
      "begin",
      "requireTaskRole write",
      "requireRole write",
      `requirePurchaseRoom ${taskId}`,
      expect.objectContaining({ params: [listId, 1] }),
      { sql: insertSql, params: [listId, "Klej", taskId, "Zz", userId] },
      "commit",
    ]);
  });

  it("returns the parent's view for a subtask", async () => {
    const parent = "44444444-4444-4444-8444-444444444444";
    const { db } = fakeDb([], [[itemId, "Klej", false, null, "a0", taskId, "Fugowanie"]]);
    mockedRequireTaskRole.mockResolvedValue(row("todo", parent));
    await addPurchase(db, userId, taskId, { title: "Klej" });
    expect(mockedTopLevelView).toHaveBeenCalledWith(expect.anything(), userId, parent);
    expect(mockedRequirePurchaseRoom).toHaveBeenCalledWith(expect.anything(), parent);
  });

  it("refuses a completed row with 409 and a blank name before any write", async () => {
    const { db, log } = fakeDb();
    mockedRequireTaskRole.mockResolvedValue(row("done"));
    await expect(addPurchase(db, userId, taskId, { title: "Klej" })).rejects.toEqual(
      new ConflictError("Task is completed"),
    );
    expect(log).toEqual(["begin", "rollback"]);
    await expect(addPurchase(db, userId, taskId, { title: " " })).rejects.toBeInstanceOf(ZodError);
  });

  it("refuses with 409 a task whose tree is at the purchase limit, and inserts nothing", async () => {
    const { db, log } = fakeDb();
    mockedRequireTaskRole.mockResolvedValue(row("todo"));
    mockedRequirePurchaseRoom.mockRejectedValue(new ConflictError(PURCHASE_LIMIT_MESSAGE));
    await expect(addPurchase(db, userId, taskId, { title: "Klej" })).rejects.toEqual(
      new ConflictError(PURCHASE_LIMIT_MESSAGE),
    );
    expect(log).toEqual(["begin", "requireRole write", "rollback"]);
  });

  it("passes a viewer's 403 through and writes nothing", async () => {
    const { db, log } = fakeDb();
    mockedRequireTaskRole.mockRejectedValue(new ForbiddenError());
    await expect(addPurchase(db, userId, taskId, { title: "Klej" })).rejects.toEqual(
      new ForbiddenError(),
    );
    expect(log).toEqual(["begin", "rollback"]);
  });
});
