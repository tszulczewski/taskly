import { NotFoundError, type ShoppingItemView } from "@taskly/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getSessionUser = vi.fn();
const ensureShoppingList = vi.fn();
const listShoppingItems = vi.fn();
vi.mock("@taskly/core/server", () => ({ getSessionUser, ensureShoppingList, listShoppingItems }));
const db = { name: "db" };
vi.mock("@taskly/db", () => ({ getDb: () => db }));

const { GET } = await import("./route");

const URL_ = "http://x/api/shopping";
const ctx = { params: Promise.resolve({}) };
const LIST = "6f1c1d0e-8a39-4c52-9a4e-0d3f6b2a7e11";
const item: ShoppingItemView = {
  id: "6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f",
  title: "Klej",
  bought: false,
  boughtAt: null,
  position: "a0",
  link: null,
};

beforeEach(() => {
  vi.resetAllMocks();
  getSessionUser.mockResolvedValue({ id: "u1" });
  ensureShoppingList.mockResolvedValue(LIST);
});

describe("GET /api/shopping", () => {
  it("returns the session user's own list", async () => {
    listShoppingItems.mockResolvedValue({ open: [item], bought: [] });
    const res = await GET(new Request(URL_), ctx);
    expect(await res.json()).toEqual({ ok: true, data: { open: [item], bought: [] } });
    expect(ensureShoppingList).toHaveBeenCalledExactlyOnceWith(db, "u1");
    expect(listShoppingItems).toHaveBeenCalledExactlyOnceWith(db, "u1", LIST);
  });

  it("answers 401 without a session and never calls core", async () => {
    getSessionUser.mockResolvedValue(null);
    expect((await GET(new Request(URL_), ctx)).status).toBe(401);
    expect(ensureShoppingList).not.toHaveBeenCalled();
  });

  it("maps 404 from core and turns a malformed item into the generic 500", async () => {
    listShoppingItems.mockRejectedValueOnce(new NotFoundError("List"));
    expect((await GET(new Request(URL_), ctx)).status).toBe(404);
    vi.spyOn(console, "error").mockImplementation(() => {});
    listShoppingItems.mockResolvedValueOnce({ open: [{ ...item, title: "" }], bought: [] });
    expect((await GET(new Request(URL_), ctx)).status).toBe(500);
  });
});
