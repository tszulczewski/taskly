import { ConflictError, ForbiddenError, NotFoundError, TASK_COMPLETED_MESSAGE } from "@taskly/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getSessionUser = vi.fn();
const addPurchase = vi.fn();
vi.mock("@taskly/core/server", () => ({ getSessionUser, addPurchase }));
const db = { name: "db" };
vi.mock("@taskly/db", () => ({ getDb: () => db }));

const { POST } = await import("./route");

const TASK = "6f1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f";
const URL_ = `http://x/api/tasks/${TASK}/purchases`;
const CSRF = { "x-requested-with": "taskly" };
const ctx = { params: Promise.resolve({ taskId: TASK }) };
const answer = {
  item: {
    id: "7a1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f",
    title: "Klej",
    bought: false,
    boughtAt: null,
    position: "a0",
    link: { taskId: TASK, title: "Płytki" },
  },
  task: {
    id: TASK,
    title: "Płytki",
    description: null,
    estimate: null,
    completed: false,
    important: false,
    urgent: false,
    places: [],
    position: "a0",
    pendingPurchases: [{ id: "7a1c2d3e-4b5a-4c7d-8e9f-0a1b2c3d4e5f", title: "Klej" }],
    requiresPurchase: true,
    unestimatedSubtasks: 0,
    subtasks: [],
  },
};

const post = (body: string, headers: Record<string, string> = CSRF) =>
  POST(new Request(URL_, { method: "POST", headers, body }), ctx);

beforeEach(() => {
  vi.resetAllMocks();
  getSessionUser.mockResolvedValue({ id: "u1" });
});

describe("POST /api/tasks/[taskId]/purchases", () => {
  it("passes the task id and body to core and returns the item and the task", async () => {
    addPurchase.mockResolvedValue(answer);
    expect(await (await post(JSON.stringify({ title: "Klej" }))).json()).toEqual({
      ok: true,
      data: answer,
    });
    expect(addPurchase).toHaveBeenCalledExactlyOnceWith(db, "u1", TASK, { title: "Klej" });
  });

  it("maps 403, 404 and the completed 409 from core", async () => {
    addPurchase.mockRejectedValueOnce(new ForbiddenError());
    expect((await post(JSON.stringify({ title: "x" }))).status).toBe(403);
    addPurchase.mockRejectedValueOnce(new NotFoundError("Task"));
    expect((await post(JSON.stringify({ title: "x" }))).status).toBe(404);
    addPurchase.mockRejectedValueOnce(new ConflictError(TASK_COMPLETED_MESSAGE));
    expect(await (await post(JSON.stringify({ title: "x" }))).json()).toEqual({
      ok: false,
      error: { code: "conflict", message: TASK_COMPLETED_MESSAGE },
    });
  });

  it("answers 400 for a body that is not JSON and 403 without the CSRF header", async () => {
    expect((await post("title")).status).toBe(400);
    expect((await post("{}", {})).status).toBe(403);
    expect(addPurchase).not.toHaveBeenCalled();
  });
});
