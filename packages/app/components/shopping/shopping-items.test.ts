import type { ShoppingItemView } from "@taskly/core";
import { describe, expect, it } from "vitest";
import { isPending, PENDING_PREFIX, ticked, toRows, withItem, withoutItem } from "./shopping-items";

const item = (id: string, extra: Partial<ShoppingItemView> = {}): ShoppingItemView => ({
  id,
  title: id,
  bought: false,
  boughtAt: null,
  position: "a0",
  link: null,
  ...extra,
});
const a = item("a", { position: "a0" });
const c = item("c", { position: "a2" });
const old = item("old", { bought: true, boughtAt: "2026-12-01T10:00:00.000Z" });
const recent = item("recent", { bought: true, boughtAt: "2026-12-02T10:00:00.000Z" });

describe("withItem / withoutItem", () => {
  it("puts an open item in list order, a pending one first, and a bought one newest first", () => {
    const list = { open: [a, c], bought: [old] };
    expect(withItem(list, item("b", { position: "a1" })).open.map((i) => i.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(withItem(list, item("p", { position: "" })).open.map((i) => i.id)).toEqual([
      "p",
      "a",
      "c",
    ]);
    expect(withItem(list, recent).bought.map((i) => i.id)).toEqual(["recent", "old"]);
    expect(withItem({ open: [], bought: [recent] }, old).bought.map((i) => i.id)).toEqual([
      "recent",
      "old",
    ]);
  });

  it("moves an item between the parts, and replaces a pending row", () => {
    const moved = withItem({ open: [a, c], bought: [] }, { ...a, bought: true, boughtAt: "x" });
    expect(moved).toEqual({ open: [c], bought: [{ ...a, bought: true, boughtAt: "x" }] });
    const replaced = withItem({ open: [item("tmp", { position: "" }), c], bought: [] }, a, "tmp");
    expect(replaced.open.map((i) => i.id)).toEqual(["a", "c"]);
    expect(withItem({ open: [a, a, c], bought: [] }, a).open).toHaveLength(2);
    expect(withoutItem({ open: [a, c], bought: [old] }, "old")).toEqual({
      open: [a, c],
      bought: [],
    });
  });

  it("orders equal keys stably", () => {
    const same = item("same", { position: "a0" });
    expect(withItem({ open: [a], bought: [] }, same).open.map((i) => i.id)).toEqual(["a", "same"]);
  });
});

describe("ticked", () => {
  it("sets the bought time now, or clears it", () => {
    const now = new Date("2026-12-02T12:00:00.000Z");
    expect(ticked(a, true, now)).toEqual({ ...a, bought: true, boughtAt: now.toISOString() });
    expect(ticked(recent, false, now)).toEqual({ ...recent, bought: false, boughtAt: null });
  });
});

describe("toRows", () => {
  it("marks pending adds and deletes, and shows a refusal in its row", () => {
    const pending = item(`${PENDING_PREFIX}1`);
    expect(isPending(pending.id)).toBe(true);
    expect(isPending("a")).toBe(false);
    expect(
      toRows([pending, a, { ...c, link: { taskId: "t", title: "Płytki" } }], new Set(["c"]), {
        id: "a",
        text: "Could not save.",
      }),
    ).toEqual([
      { id: pending.id, title: pending.title, bought: false, link: null, pending: true },
      { id: "a", title: "a", bought: false, link: null, pending: false, error: "Could not save." },
      { id: "c", title: "c", bought: false, link: "Płytki", pending: true },
    ]);
  });
});
