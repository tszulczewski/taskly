import { describe, expect, it } from "vitest";
import { purchasesToSettle } from "./purchases";
import type { SubtaskView, TaskView } from "./schemas";

const row = (id: string, titles: string[]): SubtaskView => ({
  id,
  title: id,
  description: null,
  estimate: null,
  completed: false,
  important: false,
  urgent: false,
  places: [],
  position: "a0",
  pendingPurchases: titles.map((title) => ({ id: `${id}-${title}`, title })),
  requiresPurchase: titles.length > 0,
});

describe("purchasesToSettle (spec E04)", () => {
  it("takes a task's own purchases, then those of every subtask, open or completed", () => {
    const task: TaskView = {
      ...row("bathroom", ["Klej"]),
      unestimatedSubtasks: 0,
      subtasks: [row("grout", ["Fuga"]), { ...row("seal", ["Silikon"]), completed: true }],
    };
    expect(purchasesToSettle(task).map((p) => p.title)).toEqual(["Klej", "Fuga", "Silikon"]);
  });

  it("takes only a subtask's own", () => {
    expect(purchasesToSettle(row("grout", ["Fuga"])).map((p) => p.title)).toEqual(["Fuga"]);
    expect(purchasesToSettle(row("grout", []))).toEqual([]);
  });
});
