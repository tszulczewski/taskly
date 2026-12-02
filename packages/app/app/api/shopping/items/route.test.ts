import { ConflictError, ForbiddenError, shoppingItemInput } from "@taskly/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getSessionUser = vi.fn();
const ensureShoppingList = vi.fn();
const addShoppingItem = vi.fn();
vi.mock("@taskly/core/server", () => ({ getSessionUser, ensureShoppingList, addShoppingItem }));
const db = { name: "db" };
vi.mock("@taskly/db", () => ({ getDb: () => db }));

const { POST } = await import("./route");

const URL_ = "http://x/api/shopping/items";
const CSRF = { "x-requested-with": "taskly" };
const ctx = { params: Promise.resolve({}) };
const LIST = "6f1c1d0e-8a39-4c52-9a4e-0d3f6b2a7e11";
const item = {
  id: "6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f",
  title: "Klej",
  bought: false,
  boughtAt: null,
  position: "a0",
  link: null,
};

const post = (body: string, headers: Record<string, string> = CSRF) =>
  POST(new Request(URL_, { method: "POST", headers, body }), ctx);

beforeEach(() => {
  vi.resetAllMocks();
  getSessionUser.mockResolvedValue({ id: "u1" });
  ensureShoppingList.mockResolvedValue(LIST);
});

describe("POST /api/shopping/items", () => {
  it("adds the body as sent to the session user's own list", async () => {
    addShoppingItem.mockResolvedValue(item);
    const res = await post(JSON.stringify({ title: "Klej", listId: "other" }));
    expect(await res.json()).toEqual({ ok: true, data: item });
    expect(addShoppingItem).toHaveBeenCalledExactlyOnceWith(db, "u1", LIST, {
      title: "Klej",
      listId: "other",
    });
  });

  it("answers 400 for a blank text with the rule's message, and for a body that is not JSON", async () => {
    addShoppingItem.mockImplementation(async (_db, _user, _list, input: unknown) => {
      throw shoppingItemInput.safeParse(input).error;
    });
    const res = await post(JSON.stringify({ title: " " }));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      error: { code: "validation_error", fieldErrors: { title: ["Enter a name."] } },
    });
    expect((await post("title=x")).status).toBe(400);
    expect(ensureShoppingList).toHaveBeenCalledTimes(1);
  });

  it("maps 409 and 403 from core, and 403 without the CSRF header before the session", async () => {
    addShoppingItem.mockRejectedValueOnce(new ConflictError("Please try again"));
    expect((await post(JSON.stringify({ title: "x" }))).status).toBe(409);
    addShoppingItem.mockRejectedValueOnce(new ForbiddenError());
    expect((await post(JSON.stringify({ title: "x" }))).status).toBe(403);
    getSessionUser.mockClear();
    expect((await post(JSON.stringify({ title: "x" }), {})).status).toBe(403);
    expect(getSessionUser).not.toHaveBeenCalled();
  });
});
