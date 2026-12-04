import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import {
  AppShell,
  EmptyState,
  plAppHeaderText,
  Surface,
  type AppShellProps,
} from "../../../../src";
import { DoDont } from "../../../blocks/Primitives";

const meta = {
  title: "Product/App shell/App shell",
  component: AppShell,
  parameters: { layout: "fullscreen" },
  args: {
    theme: "dark",
    onThemeChange: fn(),
    onSignOut: fn(async () => true) as AppShellProps["onSignOut"],
    onSignOutOtherDevices: fn(
      async () => "done" as const,
    ) as AppShellProps["onSignOutOtherDevices"],
    children: null,
  },
  argTypes: {
    children: { control: false },
    onSignOut: { control: false },
    onSignOutOtherDevices: { control: false },
  },
} satisfies Meta<typeof AppShell>;

export default meta;
type Story = StoryObj<typeof meta>;

const page = (
  <>
    <h1 className="text-heading font-strong">Bathroom</h1>
    <Surface>
      <EmptyState title="No tasks yet.">Add the first thing you need to do.</EmptyState>
    </Surface>
  </>
);

/** Opens the "Sign out" menu and picks an item; the menu renders in a portal, outside the canvas. */
async function choose(canvasElement: HTMLElement, item: string) {
  await userEvent.click(within(canvasElement).getByRole("button", { name: "Sign out" }));
  const menu = within(canvasElement.ownerDocument.body);
  await userEvent.click(await menu.findByRole("menuitem", { name: item }));
}

export const Playground: Story = {
  render: (args) => <AppShell {...args}>{page}</AppShell>,
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    const signOut = canvas.getByRole("button", { name: "Sign out" });
    await choose(canvasElement, "Sign out of this device");
    await expect(args.onSignOut).toHaveBeenCalledOnce();
    // Busy until the app navigates to /sign-in.
    await expect(signOut).toHaveAttribute("aria-busy", "true");
  },
};

export const SignOutFailed: Story = {
  args: { onSignOut: async () => false },
  render: (args) => <AppShell {...args}>{page}</AppShell>,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await choose(canvasElement, "Sign out of this device");
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      "Could not sign out. Try again.",
    );
    await expect(canvas.getByRole("button", { name: "Sign out" })).not.toHaveAttribute("aria-busy");
  },
};

export const SignOutOtherDevices: Story = {
  render: (args) => <AppShell {...args}>{page}</AppShell>,
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await choose(canvasElement, "Sign out of other devices");
    await expect(args.onSignOutOtherDevices).toHaveBeenCalledOnce();
    await expect(args.onSignOut).not.toHaveBeenCalled();
    // Success → nothing: no message, and the button works again.
    await expect(canvas.queryByRole("alert")).toBeNull();
    await expect(canvas.queryByRole("status")).toBeNull();
    await expect(canvas.getByRole("button", { name: "Sign out" })).not.toHaveAttribute("aria-busy");
  },
};

export const SignOutOtherDevicesFailed: Story = {
  args: { onSignOutOtherDevices: async () => "failed" as const },
  render: (args) => <AppShell {...args}>{page}</AppShell>,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await choose(canvasElement, "Sign out of other devices");
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      "Could not sign out other devices. Try again.",
    );
  },
};

export const SessionEnded: Story = {
  args: { onSignOutOtherDevices: async () => "sessionEnded" as const },
  render: (args) => <AppShell {...args}>{page}</AppShell>,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const signOut = canvas.getByRole("button", { name: "Sign out" });
    await choose(canvasElement, "Sign out of other devices");
    // Busy until the app navigates to /sign-in (a 401), as after "Sign out of this device".
    await expect(signOut).toHaveAttribute("aria-busy", "true");
    await expect(canvas.queryByRole("alert")).toBeNull();
    // A busy button takes no pointer events but stays focusable; Enter must open nothing either.
    signOut.focus();
    await userEvent.keyboard("{Enter}");
    await expect(within(canvasElement.ownerDocument.body).queryByRole("menu")).toBeNull();
  },
};

export const Polish: Story = {
  args: {
    text: plAppHeaderText,
  },
  render: (args) => <AppShell {...args}>{page}</AppShell>,
};

export const DoAndDont: Story = {
  parameters: { layout: "padded" },
  render: () => (
    <div className="bg-page p-inset">
      <DoDont
        good={{
          node: <p className="font-strong">Taskly</p>,
          why: "The bar holds the name, the links to the two pages, the theme switch and the Sign out menu; nothing else competes with the list.",
        }}
        bad={{
          node: (
            <p className="font-strong">
              Taskly · Inbox · Workspace · Favorites · Reports · Shopping · Share
            </p>
          ),
          why: "Navigation to places version 1 does not have (P03, R01.5, A03).",
        }}
      />
    </div>
  ),
};

/** Fixed to the screen's foot, the phone bar would cover the docs page; each renders in its frame. */
const framed = { docs: { story: { inline: false, height: "320px" } } };

/**
 * The two signed-in pages (#121): from 640px tab-style links in the top bar, the current one with
 * an accent underline; below 640px the same links in a bottom bar. Both carry `aria-current`.
 */
export const WithPages: Story = {
  args: { current: "shopping" },
  parameters: framed,
  render: (args) => <AppShell {...args}>{page}</AppShell>,
  play: async ({ canvasElement }) => {
    const current = [...canvasElement.querySelectorAll('nav a[aria-current="page"]')];
    await expect(current.map((link) => link.textContent)).toEqual(["Shopping", "Shopping"]);
    const tasks = [...canvasElement.querySelectorAll('nav a[href="/"]')];
    await expect(tasks.map((link) => link.getAttribute("aria-current"))).toEqual([null, null]);
  },
};

/** At 320px: the name, the theme switch and "Sign out" in one row; the pages in the bottom bar. */
export const WithPagesPolish: Story = {
  args: { current: "tasks", text: plAppHeaderText },
  globals: { viewport: { value: "mobile1" } },
  parameters: framed,
  render: (args) => <AppShell {...args}>{page}</AppShell>,
};
