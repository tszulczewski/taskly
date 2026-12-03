import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import {
  plShoppingText,
  ShoppingList,
  type ShoppingListProps,
  type ShoppingRowItem,
} from "../../../../src";
import { withDocFrame } from "../../../blocks/DocFrame";

/** Materials from the owner's renovation (decision O7). */
const klej: ShoppingRowItem = { id: "klej", title: "Tile adhesive", bought: false };
const fuga: ShoppingRowItem = { id: "fuga", title: "Grey grout", bought: false, link: "Tiles" };
const silikon: ShoppingRowItem = { id: "silikon", title: "Bath silicone", bought: false };
const lock: ShoppingRowItem = { id: "lock", title: "Door lock", bought: true };

const validate = (title: string) => (title.trim() === "" ? "Enter a name." : undefined);
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let next = 0;

/** The list as the app keeps it: an add waits for a short "server"; a tick moves at once. */
function Demo(props: ShoppingListProps) {
  const [items, setItems] = useState([...props.open, ...props.bought]);
  const [highlightId, setHighlightId] = useState<string>();
  return (
    <ShoppingList
      {...props}
      open={items.filter((item) => !item.bought)}
      bought={items.filter((item) => item.bought)}
      highlightId={highlightId}
      onAdd={async (title) => {
        const id = `new-${(next += 1)}`;
        setItems((all) => [{ id, title, bought: false, pending: true }, ...all]);
        await wait(300);
        setItems((all) => all.map((item) => (item.id === id ? { ...item, pending: false } : item)));
        setHighlightId(id);
        return props.onAdd(title);
      }}
      onToggle={(item, bought) => {
        props.onToggle(item, bought);
        setItems((all) =>
          all.map((other) => (other.id === item.id ? { ...other, bought } : other)),
        );
      }}
      onEdit={async (id, title) => {
        const result = await props.onEdit(id, title);
        if (result.ok) {
          setItems((all) => all.map((item) => (item.id === id ? { ...item, title } : item)));
        }
        return result;
      }}
      onDelete={(item) => {
        props.onDelete(item);
        setItems((all) => all.filter((other) => other.id !== item.id));
      }}
    />
  );
}

const meta = {
  title: "Product/Shopping/Shopping list",
  component: ShoppingList,
  decorators: [withDocFrame],
  parameters: { a11y: { context: "body" } },
  render: (args) => <Demo {...args} />,
  args: {
    status: "ready",
    open: [klej, fuga, silikon],
    bought: [lock],
    validate,
    onRetry: fn(),
    onAdd: fn(async () => ({ ok: true as const })),
    onToggle: fn(),
    onEdit: fn(async () => ({ ok: true as const })),
    onDelete: fn(),
  },
  argTypes: {
    open: { control: "object" },
    bought: { control: "object" },
    validate: { control: false },
    onAdd: { control: false },
    onEdit: { control: false },
    text: { control: false },
  },
} satisfies Meta<typeof ShoppingList>;

export default meta;
type Story = StoryObj<typeof meta>;

const body = (canvasElement: HTMLElement) => within(canvasElement.ownerDocument.body);

export const Ready: Story = {};

export const FirstLoad: Story = { args: { status: "loading", open: [], bought: [] } };

export const LoadFailed: Story = { args: { status: "error", open: [], bought: [] } };

export const Empty: Story = { args: { open: [], bought: [] } };

/** Everything bought: no message, the rows say it (decision N10). */
export const AllBought: Story = { args: { open: [], bought: [{ ...klej, bought: true }, lock] } };

export const PendingAndRefused: Story = {
  args: {
    open: [
      { ...klej, pending: true },
      { ...fuga, error: "Could not save." },
    ],
  },
};

/** Type, Enter, type the next one: the field clears and keeps focus after each add. */
export const AddKeepsFocus: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const field = canvas.getByRole("textbox", { name: "New purchase" });
    await userEvent.type(field, "Primer{Enter}");
    await waitFor(() => expect(field).toHaveValue(""));
    await expect(field).toHaveFocus();
    await expect(args.onAdd).toHaveBeenCalledWith("Primer");
    const list = within(canvas.getByRole("list", { name: "Things to buy" }));
    await expect(list.getAllByRole("checkbox")[0]).toHaveAccessibleName("Primer");
  },
};

/** A tick moves the item into "Bought (n)"; unchecking it there is the undo. */
export const CheckAndUndo: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("checkbox", { name: "Tile adhesive" }));
    await expect(canvas.getByRole("checkbox", { name: /^Grey grout/ })).toHaveFocus();
    const section = canvas.getByRole("button", { name: "Bought (2)" });
    await userEvent.click(section);
    const bought = within(await canvas.findByRole("list", { name: "Bought" }));
    await userEvent.click(bought.getByRole("checkbox", { name: "Tile adhesive" }));
    const open = within(canvas.getByRole("list", { name: "Things to buy" }));
    await expect(open.getByRole("checkbox", { name: "Tile adhesive" })).toHaveFocus();
  },
};

export const EditAndDelete: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "More actions for “Bath silicone”" }));
    await userEvent.click(await body(canvasElement).findByRole("menuitem", { name: "Edit" }));
    const name = await canvas.findByRole("textbox", { name: "Name" });
    await userEvent.clear(name);
    await userEvent.type(name, "White bath silicone{Enter}");
    await expect(await canvas.findByText("White bath silicone")).toBeVisible();
    await userEvent.click(
      canvas.getByRole("button", { name: "More actions for “White bath silicone”" }),
    );
    await userEvent.click(await body(canvasElement).findByRole("menuitem", { name: "Delete" }));
    await expect(args.onDelete).toHaveBeenCalledOnce();
    await waitFor(() => expect(canvas.queryByText("White bath silicone")).toBeNull());
    await expect(canvas.getByRole("list", { name: "Things to buy" })).toHaveFocus();
  },
};

export const Polish: Story = {
  args: {
    text: plShoppingText,
    open: [
      { id: "klej", title: "Klej do płytek", bought: false, link: "Płytki" },
      { id: "fuga", title: "Fuga szara", bought: false },
    ],
    bought: [{ id: "zamek", title: "Zamek do drzwi", bought: true }],
  },
};
