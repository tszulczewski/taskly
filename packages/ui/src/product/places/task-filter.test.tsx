// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TaskFilter, type TaskFilterProps } from "./task-filter";
import { plTaskFilterText } from "./text";
import type { Place } from "./types";

afterEach(cleanup);

const places: Place[] = [
  { id: "p1", name: "Łazienka", color: 1 },
  { id: "p2", name: "Kuchnia", color: 2 },
];

function renderFilter(props: Partial<TaskFilterProps> = {}) {
  const handlers = {
    onPlacesChange: vi.fn(),
    onQueryChange: vi.fn(),
    onClear: vi.fn(),
  };
  render(
    <TaskFilter places={places} selected={[]} query="" shown={null} {...handlers} {...props} />,
  );
  return handlers;
}

/** The filter with its own state, as the app holds it. */
function Stateful({ initialQuery = "", initialSelected = [] as string[] }) {
  const [selected, setSelected] = useState(initialSelected);
  const [query, setQuery] = useState(initialQuery);
  return (
    <TaskFilter
      places={places}
      selected={selected}
      query={query}
      onPlacesChange={setSelected}
      onQueryChange={setQuery}
      onClear={() => {
        setSelected([]);
        setQuery("");
      }}
      shown={null}
    />
  );
}

const search = () => screen.getByLabelText<HTMLInputElement>("Search titles");

describe("TaskFilter", () => {
  it("shows one chip per place in the places' order, none pressed, tinted with its colour", () => {
    renderFilter();
    const group = screen.getByRole("group", { name: "Filter by place" });
    const chips = within(group).getAllByRole("button");
    expect(chips.map((chip) => chip.textContent)).toEqual(["Łazienka", "Kuchnia"]);
    for (const chip of chips) expect(chip.getAttribute("aria-pressed")).toBe("false");
    expect(chips[0]!.className).toContain("border-place-1");
    expect(chips[0]!.className).toContain("font-regular");
    expect(chips[0]!.classList.contains("bg-place-fill-1")).toBe(true);
    expect(chips[1]!.className).toContain("border-place-2");
    expect(chips[1]!.classList.contains("bg-place-fill-2")).toBe(true);
  });

  it("adds a place to the selection and removes it again", () => {
    const first = renderFilter({ selected: ["p2"] });
    fireEvent.click(screen.getByRole("button", { name: "Łazienka" }));
    expect(first.onPlacesChange).toHaveBeenLastCalledWith(["p2", "p1"]);
    fireEvent.click(screen.getByRole("button", { name: "Kuchnia" }));
    expect(first.onPlacesChange).toHaveBeenLastCalledWith([]);
  });

  it("marks a pressed chip with a thicker border, a check and strong text, not colour alone", () => {
    renderFilter({ selected: ["p1"] });
    const chip = screen.getByRole("button", { name: "Łazienka" });
    expect(chip.getAttribute("aria-pressed")).toBe("true");
    expect(chip.className).toContain("pressed-frame");
    // `cn` must keep the place colour next to the thicker frame (tailwind-merge drops a second
    // `border-*` class it reads as a colour).
    expect(chip.className).toContain("border-place-1");
    expect(chip.className).toContain("font-strong");
    expect(chip.classList.contains("bg-place-fill-pressed-1")).toBe(true);
    expect(chip.classList.contains("bg-place-fill-1")).toBe(false);
    expect(chip.querySelector("svg")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Kuchnia" }).querySelector("svg")).toBeNull();
  });

  it("passes every keystroke on", () => {
    const { onQueryChange } = renderFilter();
    expect(search().getAttribute("type")).toBe("search");
    expect(search().getAttribute("enterkeyhint")).toBe("search");
    fireEvent.change(search(), { target: { value: "rury" } });
    expect(onQueryChange).toHaveBeenCalledWith("rury");
  });

  it("clears the text with ✕ and keeps focus in the field", () => {
    render(<Stateful initialQuery="rury" />);
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(search().value).toBe("");
    expect(document.activeElement).toBe(search());
    expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
  });

  it("clears the text with Escape and ignores Escape and other keys otherwise", () => {
    render(<Stateful initialQuery="rury" />);
    search().focus();
    fireEvent.keyDown(search(), { key: "a" });
    expect(search().value).toBe("rury");
    expect(fireEvent.keyDown(search(), { key: "Escape" })).toBe(false);
    expect(search().value).toBe("");
    expect(document.activeElement).toBe(search());
    expect(fireEvent.keyDown(search(), { key: "Escape" })).toBe(true);
  });

  it("clears chips and text with “Clear filter” and moves focus to the field", () => {
    render(<Stateful initialQuery="rury" initialSelected={["p1"]} />);
    const group = screen.getByRole("group", { name: "Filter by place" });
    fireEvent.click(screen.getByRole("button", { name: "Clear filter" }));
    expect(search().value).toBe("");
    expect(document.activeElement).toBe(search());
    for (const chip of within(group).getAllByRole("button")) {
      expect(chip.getAttribute("aria-pressed")).toBe("false");
    }
    expect(screen.queryByRole("button", { name: "Clear filter" })).toBeNull();
  });

  it("offers “Clear filter” only while a filter is on; blank text is no filter", () => {
    renderFilter({ query: "   " });
    expect(screen.queryByRole("button", { name: "Clear filter" })).toBeNull();
    cleanup();
    renderFilter({ selected: ["p1"] });
    expect(screen.getByRole("button", { name: "Clear filter" })).toBeTruthy();
  });

  it("shows only the search field without places, with “Clear filter” under it", () => {
    const { onClear } = renderFilter({ places: [], query: "rury" });
    expect(screen.queryByRole("group")).toBeNull();
    expect(search()).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear filter" }));
    expect(onClear).toHaveBeenCalledOnce();
  });

  it("says how many tasks are shown in a polite live region", () => {
    renderFilter({ selected: ["p1"], shown: { tasks: 5, total: 12 } });
    const status = screen.getByText("Showing 5 of 12 tasks. The total covers the whole list.");
    expect(status.getAttribute("aria-live")).toBe("polite");
  });

  it("keeps the live region empty while no filter is on", () => {
    const { container } = render(
      <TaskFilter
        places={places}
        selected={[]}
        query=""
        shown={null}
        onPlacesChange={vi.fn()}
        onQueryChange={vi.fn()}
        onClear={vi.fn()}
      />,
    );
    expect(container.querySelector("[aria-live]")?.textContent).toBe("");
  });

  it("speaks Polish", () => {
    renderFilter({ text: plTaskFilterText, selected: ["p1"], query: "rury" });
    expect(screen.getByRole("group", { name: "Filtruj według miejsc" })).toBeTruthy();
    expect((screen.getByLabelText("Szukaj w tytułach") as HTMLInputElement).value).toBe("rury");
    expect(screen.getByRole("button", { name: "Wyczyść wyszukiwanie" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Wyczyść filtr" })).toBeTruthy();
  });
});
