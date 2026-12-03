import { ForbiddenError, NotFoundError } from "@taskly/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getSessionUser = vi.fn();
const updateShoppingItem = vi.fn();
const deleteShoppingItem = vi.fn();
vi.mock("@taskly/core/server", () => ({ getSessionUser, updateShoppingItem, deleteShoppingItem }));
const db = { name: "db" };
vi.mock("@taskly/db", () => ({ getDb: () => db }));

const { PATCH, DELETE } = await import("./route");

const ITEM = "6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f";
const URL_ = `http://x/api/shopping/items/${ITEM}`;
const CSRF = { "x-requested-with": "taskly" };
const ctx = { params: Promise.resolve({ itemId: ITEM }) };
const bought = {
  id: ITEM,
  title: "Klej",
  bought: true,
  boughtAt: "2026-12-02T10:00:00.000Z",
  position: "a0",
  link: null,
};

const patch = (body: string, headers: Record<string, string> = CSRF) =>
  PATCH(new Request(URL_, { method: "PATCH", headers, body }), ctx);
const remove = (headers: Record<string, string> = CSRF) =>
  DELETE(new Request(URL_, { method: "DELETE", headers }), ctx);

beforeEach(() => {
  vi.resetAllMocks();
  getSessionUser.mockResolvedValue({ id: "u1" });
});

describe("PATCH /api/shopping/items/[itemId]", () => {
  it("passes the id and body to core and returns the item", async () => {
    updateShoppingItem.mockResolvedValue(bought);
    expect(await (await patch(JSON.stringify({ bought: true }))).json()).toEqual({
      ok: true,
      data: bought,
    });
    expect(updateShoppingItem).toHaveBeenCalledExactlyOnceWith(db, "u1", ITEM, { bought: true });
  });

  it("maps 404 and 403 from core, and answers 400 and 403 itself", async () => {
    updateShoppingItem.mockRejectedValueOnce(new NotFoundError("Shopping item"));
    expect((await patch(JSON.stringify({ bought: true }))).status).toBe(404);
    updateShoppingItem.mockRejectedValueOnce(new ForbiddenError());
    expect((await patch(JSON.stringify({ bought: true }))).status).toBe(403);
    expect((await patch("bought")).status).toBe(400);
    expect((await patch("{}", {})).status).toBe(403);
    expect(updateShoppingItem).toHaveBeenCalledTimes(2);
  });
});

describe("DELETE /api/shopping/items/[itemId]", () => {
  it("deletes through core and answers null", async () => {
    deleteShoppingItem.mockResolvedValue(null);
    expect(await (await remove()).json()).toEqual({ ok: true, data: null });
    expect(deleteShoppingItem).toHaveBeenCalledExactlyOnceWith(db, "u1", ITEM);
  });

  it("maps 404 from core and refuses a request without the CSRF header", async () => {
    deleteShoppingItem.mockRejectedValueOnce(new NotFoundError("Shopping item"));
    expect((await remove()).status).toBe(404);
    expect((await remove({})).status).toBe(403);
    expect(deleteShoppingItem).toHaveBeenCalledTimes(1);
  });
});
