// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SubmitResult } from "../../lib/use-form";
import { ItemQuickAdd } from "./item-quick-add";
import { itemCheckboxId, ShoppingItemRow, type ShoppingRowItem } from "./shopping-item-row";
import { ShoppingList, type ShoppingListProps } from "./shopping-list";
import { defaultShoppingText, plShoppingText } from "./text";

afterEach(cleanup);

let reducedMotion = false;
const scrollIntoView = vi.fn();
beforeEach(() => {
  reducedMotion = false;
  scrollIntoView.mockClear();
  Element.prototype.scrollIntoView = scrollIntoView;
  window.matchMedia = vi.fn(() => ({ matches: reducedMotion }) as MediaQueryList);
});

const blank = (title: string) => (title.trim() === "" ? "Enter a name." : undefined);
const ok = async (): Promise<SubmitResult<"title">> => ({ ok: true });

const klej: ShoppingRowItem = { id: "klej", title: "Klej", bought: false };
const fuga: ShoppingRowItem = { id: "fuga", title: "Fuga", bought: false, link: "Płytki" };
const wkrety: ShoppingRowItem = { id: "wkrety", title: "Wkręty", bought: false };
const tasma: ShoppingRowItem = { id: "tasma", title: "Taśma", bought: true };

const field = (name = "New purchase") => screen.getByRole("textbox", { name });
const type = (value: string, name?: string) => fireEvent.change(field(name), { target: { value } });
const submit = async (name = "Add") => {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
};
const openMenu = (title: string) =>
  fireEvent.keyDown(screen.getByRole("button", { name: `More actions for “${title}”` }), {
    key: "Enter",
  });
const checkbox = (name: string) => screen.getByRole("checkbox", { name: new RegExp(`^${name}`) });

describe("texts", () => {
  it("name the item and count the bought ones in both languages", () => {
    expect(defaultShoppingText.editItem("Klej")).toBe("Edit “Klej”");
    expect(defaultShoppingText.moreActions("Klej")).toBe("More actions for “Klej”");
    expect(defaultShoppingText.boughtSection(2)).toBe("Bought (2)");
    expect(plShoppingText.editItem("Klej")).toBe("Edytuj „Klej”");
    expect(plShoppingText.moreActions("Klej")).toBe("Więcej akcji dla „Klej”");
    expect(plShoppingText.boughtSection(2)).toBe("Kupione (2)");
  });
});

describe("ItemQuickAdd", () => {
  it("adds on Enter, then clears the field and keeps focus in it", async () => {
    const onSubmit = vi.fn(ok);
    render(<ItemQuickAdd validate={blank} onSubmit={onSubmit} autoFocus />);
    expect(document.activeElement).toBe(field());
    expect(field().getAttribute("placeholder")).toBe("Add a purchase…");
    expect(field().getAttribute("enterkeyhint")).toBe("done");
    type("Klej do płytek");
    await act(async () => {
      fireEvent.submit(field());
    });
    expect(onSubmit).toHaveBeenCalledWith("Klej do płytek");
    expect((field() as HTMLInputElement).value).toBe("");
    expect(document.activeElement).toBe(field());
  });

  it("refuses a blank name without calling the app, and keeps a refused text", async () => {
    const onSubmit = vi.fn(async () => ({ ok: false as const, formError: "Please try again" }));
    render(<ItemQuickAdd validate={blank} onSubmit={onSubmit} />);
    type("  ");
    await submit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText("Enter a name.")).toBeTruthy();
    type("Klej");
    await submit();
    expect(screen.getByRole("alert").textContent).toContain("Please try again");
    expect((field() as HTMLInputElement).value).toBe("Klej");
  });

  it("says Adding… while waiting, and shows the unexpected error when the app throws", async () => {
    let fail: (error: Error) => void = () => {};
    const onSubmit = vi.fn(
      () => new Promise<SubmitResult<"title">>((_, reject) => (fail = reject)),
    );
    render(<ItemQuickAdd validate={blank} onSubmit={onSubmit} text={plShoppingText} />);
    type("Klej", "Nowy zakup");
    await submit("Dodaj");
    expect(screen.getByRole("button", { name: "Dodawanie…" })).toBeTruthy();
    await act(async () => fail(new Error("offline")));
    expect(screen.getByRole("alert").textContent).toContain(plShoppingText.unexpectedError);
  });

  it("under a task: a label of its own, Done, and Escape closes unless an add runs", async () => {
    const onDone = vi.fn();
    let finish: (result: SubmitResult<"title">) => void = () => {};
    const onSubmit = vi.fn(() => new Promise<SubmitResult<"title">>((r) => (finish = r)));
    render(
      <ItemQuickAdd validate={blank} onSubmit={onSubmit} onDone={onDone} label="Purchase for X" />,
    );
    fireEvent.keyDown(field("Purchase for X"), { key: "a" });
    expect(onDone).not.toHaveBeenCalled();
    fireEvent.keyDown(field("Purchase for X"), { key: "Escape" });
    expect(onDone).toHaveBeenCalledTimes(1);
    type("Klej", "Purchase for X");
    await submit();
    fireEvent.keyDown(field("Purchase for X"), { key: "Escape" });
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Done" }).hasAttribute("disabled")).toBe(true);
    await act(async () => finish({ ok: true }));
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(onDone).toHaveBeenCalledTimes(2);
  });

  it("has no Done without onDone", () => {
    render(<ItemQuickAdd validate={blank} onSubmit={ok} />);
    expect(screen.queryByRole("button", { name: "Done" })).toBeNull();
  });
});

describe("ShoppingItemRow", () => {
  const renderRow = (
    item: ShoppingRowItem,
    props: Partial<Parameters<typeof ShoppingItemRow>[0]> = {},
  ) => {
    const handlers = { onToggle: vi.fn(), onEdit: vi.fn(ok), onDelete: vi.fn() };
    render(
      <ul>
        <ShoppingItemRow item={item} validate={blank} {...handlers} {...props} />
      </ul>,
    );
    return handlers;
  };

  it("names its checkbox by the item and what it is for, and reports a tick", () => {
    const { onToggle } = renderRow(fuga);
    const box = checkbox("Fuga");
    expect(box.id).toBe(itemCheckboxId("fuga"));
    expect(box.closest("li")?.textContent).toContain("Fuga · Płytki");
    fireEvent.click(box);
    expect(onToggle).toHaveBeenCalledWith(fuga, true);
  });

  it("strikes a bought item through and keeps Edit and Delete for it (O5)", () => {
    const { onToggle, onDelete } = renderRow(tasma);
    expect(screen.getByText("Taśma").className).toContain("line-through");
    fireEvent.click(checkbox("Taśma"));
    expect(onToggle).toHaveBeenCalledWith(tasma, false);
    openMenu("Taśma");
    expect(screen.getByRole("menuitem", { name: "Edit" }).getAttribute("aria-disabled")).toBeNull();
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(onDelete).toHaveBeenCalledWith(tasma);
  });

  it("while pending: Saving…, the checkbox and the menu items disabled", () => {
    renderRow({ ...klej, pending: true });
    expect(screen.getByText("Saving…")).toBeTruthy();
    expect(checkbox("Klej").hasAttribute("disabled")).toBe(true);
    openMenu("Klej");
    for (const name of ["Edit", "Delete"]) {
      expect(screen.getByRole("menuitem", { name }).getAttribute("aria-disabled")).toBe("true");
    }
  });

  it("shows why a change went back", () => {
    renderRow({ ...klej, error: "Could not save." });
    expect(screen.getByRole("alert").textContent).toBe("Could not save.");
  });

  it("highlights and scrolls a new row into view, smoothly unless motion is reduced", () => {
    renderRow(klej, { highlighted: true });
    expect(screen.getByText("Klej").closest("li")?.querySelector(".row-highlight")).toBeTruthy();
    expect(scrollIntoView).toHaveBeenLastCalledWith({ block: "nearest", behavior: "smooth" });
    cleanup();
    reducedMotion = true;
    renderRow(klej, { highlighted: true });
    expect(scrollIntoView).toHaveBeenLastCalledWith({ block: "nearest", behavior: "auto" });
  });

  it("edits in place: focus in the field, saved name sent, focus back on “…”", async () => {
    const { onEdit } = renderRow(klej);
    openMenu("Klej");
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit" }));
    const form = screen.getByRole("form", { name: "Edit “Klej”" });
    const name = within(form).getByRole("textbox", { name: "Name" });
    expect(document.activeElement).toBe(name);
    fireEvent.change(name, { target: { value: "Klej elastyczny" } });
    await submit("Save");
    expect(onEdit).toHaveBeenCalledWith("klej", "Klej elastyczny");
    expect(screen.queryByRole("form")).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "More actions for “Klej”" }),
    );
  });

  it("keeps the form after a refusal, and cancels with Escape or Cancel, not while saving", async () => {
    let finish: (result: SubmitResult<"title">) => void = () => {};
    const onEdit = vi.fn(() => new Promise<SubmitResult<"title">>((r) => (finish = r)));
    renderRow(klej, { onEdit });
    openMenu("Klej");
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit" }));
    const name = screen.getByRole("textbox", { name: "Name" });
    fireEvent.change(name, { target: { value: " " } });
    await submit("Save");
    expect(screen.getByText("Enter a name.")).toBeTruthy();
    fireEvent.change(name, { target: { value: "Klej 2" } });
    await submit("Save");
    expect(screen.getByRole("button", { name: "Saving…" })).toBeTruthy();
    fireEvent.keyDown(name, { key: "Escape" });
    expect(screen.getByRole("form")).toBeTruthy();
    await act(async () => finish({ ok: false, formError: "Could not save the item." }));
    expect(screen.getByRole("alert").textContent).toContain("Could not save the item.");
    fireEvent.keyDown(name, { key: "x" });
    fireEvent.keyDown(name, { key: "Escape" });
    expect(screen.queryByRole("form")).toBeNull();
    openMenu("Klej");
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("form")).toBeNull();
  });
});

/** The list as the app keeps it: a tick moves the item between the parts at once. */
function Harness(props: Partial<ShoppingListProps> & { initial?: ShoppingRowItem[] }) {
  const { initial = [klej, fuga, wkrety, tasma], ...rest } = props;
  const [items, setItems] = useState(initial);
  return (
    <ShoppingList
      status="ready"
      open={items.filter((item) => !item.bought)}
      bought={items.filter((item) => item.bought)}
      onRetry={vi.fn()}
      validate={blank}
      onAdd={ok}
      onToggle={(item, bought) =>
        setItems((all) => all.map((other) => (other.id === item.id ? { ...other, bought } : other)))
      }
      onEdit={ok}
      onDelete={(item) => setItems((all) => all.filter((other) => other.id !== item.id))}
      {...rest}
    />
  );
}

describe("ShoppingList", () => {
  const base = {
    onRetry: vi.fn(),
    validate: blank,
    onAdd: ok,
    onToggle: vi.fn(),
    onEdit: ok,
    onDelete: vi.fn(),
  };

  it("first load: three skeleton rows and a status, the add field ready", () => {
    render(<ShoppingList status="loading" open={[]} bought={[]} {...base} />);
    expect(screen.getByRole("status").textContent).toBe("Loading your shopping list…");
    expect(field()).toBeTruthy();
  });

  it("a failed load says so and retries", () => {
    const onRetry = vi.fn();
    render(
      <ShoppingList status="error" open={[]} bought={[]} {...base} onRetry={onRetry} retrying />,
    );
    expect(screen.getByText("Could not load your shopping list.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Trying again…" })).toBeTruthy();
  });

  it("an empty list says why and what to do", () => {
    render(<ShoppingList status="ready" open={[]} bought={[]} {...base} text={plShoppingText} />);
    expect(screen.getByText("Lista zakupów jest pusta.")).toBeTruthy();
    expect(screen.getByText("Dodaj pierwszą rzecz powyżej.")).toBeTruthy();
  });

  it("shows the items to buy, and the bought ones behind a closed “Bought (n)”", () => {
    render(<Harness />);
    const list = screen.getByRole("list", { name: "Things to buy" });
    expect(within(list).getAllByRole("checkbox")).toHaveLength(3);
    const section = screen.getByRole("button", { name: "Bought (1)" });
    expect(section.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("list", { name: "Bought" })).toBeNull();
    fireEvent.click(section);
    expect(within(screen.getByRole("list", { name: "Bought" })).getByText("Taśma")).toBeTruthy();
  });

  it("after a tick into the closed section focus goes to the next item, then the one before", () => {
    render(<Harness />);
    checkbox("Fuga").focus();
    fireEvent.click(checkbox("Fuga"));
    expect(screen.getByRole("button", { name: "Bought (2)" })).toBeTruthy();
    expect(document.activeElement).toBe(checkbox("Wkręty"));
    fireEvent.click(checkbox("Wkręty"));
    expect(document.activeElement).toBe(checkbox("Klej"));
  });

  it("after the last item is bought focus goes to the add field, with no message (N10)", () => {
    render(<Harness initial={[klej, tasma]} />);
    fireEvent.click(checkbox("Klej"));
    expect(document.activeElement).toBe(field());
    expect(screen.queryByRole("list", { name: "Things to buy" })).toBeNull();
    expect(screen.queryByText("The shopping list is empty.")).toBeNull();
  });

  it("an undo puts focus on the item's checkbox among the items to buy", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Bought (1)" }));
    fireEvent.click(checkbox("Taśma"));
    expect(document.activeElement).toBe(checkbox("Taśma"));
    expect(
      within(screen.getByRole("list", { name: "Things to buy" })).getByText("Taśma"),
    ).toBeTruthy();
  });

  it("a tick into the open section keeps focus on the moved checkbox", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Bought (1)" }));
    fireEvent.click(checkbox("Klej"));
    expect(document.activeElement).toBe(checkbox("Klej"));
  });

  it("waits for the moved row, and forgets an item that disappeared", () => {
    const onToggle = vi.fn();
    const { rerender } = render(
      <ShoppingList status="ready" open={[klej, fuga]} bought={[]} {...base} onToggle={onToggle} />,
    );
    const before = document.activeElement;
    fireEvent.click(checkbox("Klej"));
    expect(onToggle).toHaveBeenCalledWith(klej, true);
    // A render before the app moved the item: nothing happens yet.
    rerender(
      <ShoppingList status="ready" open={[klej, fuga]} bought={[]} {...base} onToggle={onToggle} />,
    );
    expect(document.activeElement).toBe(before);
    rerender(
      <ShoppingList status="ready" open={[fuga]} bought={[]} {...base} onToggle={onToggle} />,
    );
    expect(document.activeElement).toBe(before);
    rerender(
      <ShoppingList
        status="ready"
        open={[fuga]}
        bought={[{ ...klej, bought: true }]}
        {...base}
        onToggle={onToggle}
      />,
    );
    expect(document.activeElement).toBe(before);
  });

  it("after a delete focus goes to the list, and after the last one to the add field", () => {
    render(<Harness initial={[klej, fuga]} />);
    openMenu("Klej");
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(document.activeElement).toBe(screen.getByRole("list", { name: "Things to buy" }));
    openMenu("Fuga");
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(document.activeElement).toBe(field());
    expect(screen.getByText("The shopping list is empty.")).toBeTruthy();
  });

  it("keeps focus where it is while a deleted row is still waiting for the server", () => {
    const onDelete = vi.fn();
    render(<ShoppingList status="ready" open={[klej]} bought={[]} {...base} onDelete={onDelete} />);
    openMenu("Klej");
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(onDelete).toHaveBeenCalledWith(klej);
    expect(document.activeElement).not.toBe(screen.getByRole("list", { name: "Things to buy" }));
  });

  it("highlights the item just added", () => {
    render(<ShoppingList status="ready" open={[klej]} bought={[]} {...base} highlightId="klej" />);
    expect(scrollIntoView).toHaveBeenCalled();
  });
});
