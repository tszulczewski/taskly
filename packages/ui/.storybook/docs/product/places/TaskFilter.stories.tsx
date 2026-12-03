import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import {
  TaskFilter,
  defaultTaskFilterText,
  plTaskFilterText,
  type Place,
  type TaskFilterText,
} from "../../../../src";
import { withDocFrame } from "../../../blocks/DocFrame";
import { Narrow } from "../../../blocks/Primitives";
import { bathroom, kitchen, predefinedPlaces, twentyPlaces } from "../../../blocks/place-data";

const TOTAL = 12;

interface DemoProps {
  places: Place[];
  initialSelected?: string[];
  initialQuery?: string;
  text?: TaskFilterText;
}

/** The filter with the state the app holds; the counts are a stand-in for the filtered list (P1). */
function TaskFilterDemo({
  places,
  initialSelected = [],
  initialQuery = "",
  text = defaultTaskFilterText,
}: DemoProps) {
  const [selected, setSelected] = useState(initialSelected);
  const [query, setQuery] = useState(initialQuery);
  const filtering = selected.length > 0 || query.trim() !== "";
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
      shown={
        filtering ? { tasks: Math.max(1, TOTAL - 4 * selected.length - 3), total: TOTAL } : null
      }
      text={text}
    />
  );
}

/** The task list's filter on `/` (spec 2026-12-03): place chips, then a live search over titles. */
const meta = {
  title: "Product/Places/Task filter",
  component: TaskFilterDemo,
  decorators: [withDocFrame],
  args: { places: predefinedPlaces },
  argTypes: {
    places: { control: false },
    initialSelected: { control: false },
    initialQuery: { control: false },
    text: { control: false },
  },
} satisfies Meta<typeof TaskFilterDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Nothing selected: every task is listed, no status line, no "Clear filter". */
export const NoneSelected: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const chips = within(canvas.getByRole("group", { name: "Filter by place" })).getAllByRole(
      "button",
    );
    await expect(chips).toHaveLength(predefinedPlaces.length);
    for (const chip of chips) await expect(chip).toHaveAttribute("aria-pressed", "false");
    await expect(canvas.queryByRole("button", { name: "Clear filter" })).toBeNull();
  },
};

/** Keyboard only: Tab to a chip, Space presses it, type, Escape clears the text, "Clear filter". */
export const Keyboard: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const salon = canvas.getByRole("button", { name: "Salon" });
    await userEvent.tab();
    await expect(salon).toHaveFocus();
    await userEvent.keyboard(" ");
    await expect(salon).toHaveAttribute("aria-pressed", "true");
    // The pressed chip says so without colour: a check icon and strong text (WCAG 1.4.1).
    await expect(salon.querySelector("svg")).not.toBeNull();
    await expect(canvas.getByText(/^Showing \d+ of 12 tasks\./)).toBeVisible();

    const search = canvas.getByLabelText("Search titles");
    await userEvent.click(search);
    await userEvent.keyboard("rury");
    await expect(search).toHaveValue("rury");
    await userEvent.keyboard("{Escape}");
    await expect(search).toHaveValue("");
    await expect(search).toHaveFocus();

    await userEvent.type(search, "rury");
    await userEvent.click(canvas.getByRole("button", { name: "Clear search" }));
    await expect(search).toHaveValue("");
    await expect(search).toHaveFocus();

    await userEvent.click(canvas.getByRole("button", { name: "Clear filter" }));
    await expect(salon).toHaveAttribute("aria-pressed", "false");
    await expect(search).toHaveFocus();
  },
};

/** Two places and a search text: rows must have either place and contain "rury". */
export const ChipsAndText: Story = {
  args: { initialSelected: [bathroom.id, kitchen.id], initialQuery: "rury" },
};

/** The most places an owner can have (D26): the chips wrap; nothing scrolls sideways. */
export const TwentyPlaces: Story = {
  args: { places: twentyPlaces, initialSelected: [twentyPlaces[4]!.id] },
};

export const Narrow320: Story = {
  globals: { viewport: { value: "phone320", isRotated: false } },
  args: { initialSelected: [bathroom.id] },
  render: (args) => (
    <Narrow>
      <TaskFilterDemo {...args} />
    </Narrow>
  ),
};

/** No places yet: only the search field (Q12); "Clear filter" sits under it. */
export const NoPlaces: Story = {
  args: { places: [], initialQuery: "płytki" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("group")).toBeNull();
    await expect(canvas.getByRole("button", { name: "Clear filter" })).toBeVisible();
  },
};

export const Polish: Story = {
  args: { text: plTaskFilterText, initialSelected: [bathroom.id], initialQuery: "rury" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("group", { name: "Filtruj według miejsc" })).toBeVisible();
    await expect(canvas.getByText(/^Pokazane: \d+ z 12 zadań\./)).toBeVisible();
  },
};
