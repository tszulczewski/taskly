// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Activity, type ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppHeader, type SignOutOtherDevicesResult } from "./app-header";
import { AppShell } from "./app-shell";
import { plAppHeaderText } from "./text";
import { ThemeToggle } from "./theme-toggle";

afterEach(cleanup);

describe("ThemeToggle", () => {
  it("reports the chosen theme", () => {
    const onValueChange = vi.fn();
    const { rerender } = render(<ThemeToggle value="dark" onValueChange={onValueChange} />);
    fireEvent.click(screen.getByRole("radio", { name: "Light" }));
    expect(onValueChange).toHaveBeenLastCalledWith("light");
    rerender(<ThemeToggle value="light" onValueChange={onValueChange} />);
    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    expect(onValueChange).toHaveBeenLastCalledWith("dark");
    expect(screen.getByRole("radiogroup", { name: "Theme" })).toBeTruthy();
  });
});

type Action = () => Promise<boolean>;
type OtherDevices = () => Promise<SignOutOtherDevicesResult>;

/** The shell on a page that Cache Components hide on navigation (React Activity). */
const shell = (
  onSignOut: Action,
  visible = true,
  onSignOutOtherDevices: OtherDevices = vi.fn(),
) => (
  <Activity mode={visible ? "visible" : "hidden"}>
    <AppShell
      theme="dark"
      onThemeChange={vi.fn()}
      onSignOut={onSignOut}
      onSignOutOtherDevices={onSignOutOtherDevices}
    >
      <h1>Tasks</h1>
    </AppShell>
  </Activity>
);

const renderShell = (onSignOut: Action, onSignOutOtherDevices?: OtherDevices) =>
  render(shell(onSignOut, true, onSignOutOtherDevices));

const trigger = () => screen.getByRole("button", { name: "Sign out" });
const openMenu = () => fireEvent.keyDown(trigger(), { key: "Enter" });
const choose = async (item: string) => {
  openMenu();
  await act(async () => {
    fireEvent.click(screen.getByRole("menuitem", { name: item }));
  });
};
const signOut = () => choose("Sign out of this device");
const signOutOtherDevices = () => choose("Sign out of other devices");

describe("AppShell", () => {
  it("puts the page in the main landmark under the header", () => {
    renderShell(vi.fn());
    expect(screen.getByRole("banner").textContent).toContain("Taskly");
    expect(screen.getByRole("main").textContent).toBe("Tasks");
  });

  it("offers both sign-outs in the Sign out menu", () => {
    renderShell(vi.fn());
    expect(trigger().getAttribute("aria-haspopup")).toBe("menu");
    openMenu();
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      "Sign out of this device",
      "Sign out of other devices",
    ]);
  });

  it("stays busy after a confirmed sign-out and opens no menu meanwhile", async () => {
    renderShell(async () => true);
    await signOut();
    expect(trigger().getAttribute("aria-busy")).toBe("true");
    expect(screen.queryByRole("alert")).toBeNull();
    openMenu();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("is ready to sign out again when its page comes back after a confirmed sign-out", async () => {
    const onSignOut = vi.fn(async () => true);
    const { rerender } = renderShell(onSignOut);
    await signOut();
    rerender(shell(onSignOut, false));
    rerender(shell(onSignOut, true));
    expect(trigger().getAttribute("aria-busy")).toBeNull();
    await signOut();
    expect(onSignOut).toHaveBeenCalledTimes(2);
  });

  it("drops an old failure message when its page is hidden and shown again", async () => {
    const onSignOut = vi.fn(async () => false);
    const { rerender } = renderShell(onSignOut);
    await signOut();
    expect(screen.getByRole("alert")).toBeTruthy();
    rerender(shell(onSignOut, false));
    rerender(shell(onSignOut, true));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says when sign-out failed and allows a retry", async () => {
    const onSignOut = vi
      .fn()
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error("offline"));
    renderShell(onSignOut);
    await signOut();
    expect(screen.getByRole("alert").textContent).toContain("Could not sign out. Try again.");
    expect(trigger().getAttribute("aria-busy")).toBeNull();
    await signOut();
    expect(onSignOut).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("alert")).toBeTruthy();
  });

  it("says nothing when other devices are signed out, and stays ready", async () => {
    const onSignOut = vi.fn();
    const onSignOutOtherDevices = vi.fn(async () => "done" as const);
    renderShell(onSignOut, onSignOutOtherDevices);
    await signOutOtherDevices();
    expect(onSignOutOtherDevices).toHaveBeenCalledOnce();
    expect(onSignOut).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    expect(trigger().getAttribute("aria-busy")).toBeNull();
    openMenu();
    expect(screen.getByRole("menu")).toBeTruthy();
  });

  it.each([
    ["resolves failed", () => Promise.resolve("failed" as const)],
    ["rejects", () => Promise.reject(new Error("offline"))],
  ])(
    "says when signing out other devices %s, and a retry drops the message",
    async (_, fail: OtherDevices) => {
      const onSignOutOtherDevices = vi
        .fn<OtherDevices>()
        .mockImplementationOnce(fail)
        .mockResolvedValueOnce("done");
      renderShell(vi.fn(), onSignOutOtherDevices);
      await signOutOtherDevices();
      expect(screen.getByRole("alert").textContent).toContain(
        "Could not sign out other devices. Try again.",
      );
      expect(trigger().getAttribute("aria-busy")).toBeNull();
      await signOutOtherDevices();
      expect(onSignOutOtherDevices).toHaveBeenCalledTimes(2);
      expect(screen.queryByRole("alert")).toBeNull();
    },
  );

  it("stays busy when this session already ended, until its page is hidden", async () => {
    const onSignOut = vi.fn();
    const onSignOutOtherDevices = vi.fn(async () => "sessionEnded" as const);
    const { rerender } = renderShell(onSignOut, onSignOutOtherDevices);
    await signOutOtherDevices();
    expect(trigger().getAttribute("aria-busy")).toBe("true");
    expect(screen.queryByRole("alert")).toBeNull();
    openMenu();
    expect(screen.queryByRole("menu")).toBeNull();
    rerender(shell(onSignOut, false, onSignOutOtherDevices));
    rerender(shell(onSignOut, true, onSignOutOtherDevices));
    expect(trigger().getAttribute("aria-busy")).toBeNull();
  });

  it("is busy while other devices are signed out, and drops an old failure when its page is hidden", async () => {
    let finish: (result: SignOutOtherDevicesResult) => void = () => {};
    const onSignOutOtherDevices = vi.fn(
      () => new Promise<SignOutOtherDevicesResult>((resolve) => (finish = resolve)),
    );
    const onSignOut = vi.fn();
    const { rerender } = renderShell(onSignOut, onSignOutOtherDevices);
    await signOutOtherDevices();
    expect(trigger().getAttribute("aria-busy")).toBe("true");
    await act(async () => finish("failed"));
    expect(screen.getByRole("alert")).toBeTruthy();
    rerender(shell(onSignOut, false, onSignOutOtherDevices));
    rerender(shell(onSignOut, true, onSignOutOtherDevices));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("page links (spec E04, issue 121)", () => {
  const props = {
    theme: "dark" as const,
    onThemeChange: vi.fn(),
    onSignOut: vi.fn(),
    onSignOutOtherDevices: vi.fn(),
  };
  const navs = () => screen.queryAllByRole("navigation");
  const placement = (nav: HTMLElement) => nav.dataset.placement;

  it("shows no page links without a current page", () => {
    render(
      <AppShell {...props}>
        <h1>Tasks</h1>
      </AppShell>,
    );
    expect(navs()).toEqual([]);
    expect(screen.getByText("Taskly").className).not.toContain("hidden");
    expect(screen.getByRole("main").className).toContain("pb-section");
    expect(screen.getByRole("main").className).not.toContain("pb-clear-bottom-nav");
  });

  it("puts the links in the top bar from 640px and in a bottom bar below it", () => {
    render(
      <AppShell {...props} current="shopping">
        <h1>Shopping</h1>
      </AppShell>,
    );
    const [top, bottom] = navs() as [HTMLElement, HTMLElement];
    expect(top.closest("header")).toBeTruthy();
    expect(placement(top)).toBe("top");
    expect(top.className).toContain("hidden");
    expect(top.className).toContain("wide:flex");
    expect(bottom.closest("header")).toBeNull();
    expect(placement(bottom)).toBe("bottom");
    expect(bottom.className).toContain("wide:hidden");
    expect(bottom.className).toContain("pb-safe-bottom");
    // The column ends above the bottom bar on phones, as usual from 640px.
    expect(screen.getByRole("main").className).toContain("pb-clear-bottom-nav wide:pb-section");
    // The app name stays in the bar at every width.
    expect(screen.getByText("Taskly").className).not.toContain("hidden");
    for (const nav of [top, bottom]) {
      expect(nav.getAttribute("aria-label")).toBe("Pages");
      const tasks = within(nav).getByRole("link", { name: "Tasks" });
      const shopping = within(nav).getByRole("link", { name: "Shopping" });
      expect(tasks.getAttribute("href")).toBe("/");
      expect(tasks.getAttribute("aria-current")).toBeNull();
      expect(tasks.className).toContain("text-muted");
      expect(shopping.getAttribute("href")).toBe("/shopping");
      // Marked without colour too: the accent line and aria-current.
      expect(shopping.getAttribute("aria-current")).toBe("page");
      expect(shopping.className).toContain("after:bg-action");
      expect(shopping.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    }
  });

  it("renders the app's router link and the Polish names in both bars", () => {
    const RouterLink = ({ href, ...rest }: ComponentProps<"a">) => (
      <a data-router="yes" href={href} {...rest} />
    );
    render(
      <AppShell {...props} current="tasks" linkComponent={RouterLink} text={plAppHeaderText}>
        <h1>Zadania</h1>
      </AppShell>,
    );
    const links = screen.getAllByRole("link", { name: "Zadania" });
    expect(links).toHaveLength(2);
    for (const link of links) {
      expect(link.dataset.router).toBe("yes");
      expect(link.getAttribute("aria-current")).toBe("page");
    }
    expect(screen.getAllByRole("navigation", { name: "Strony" })).toHaveLength(2);
    expect(screen.getAllByRole("link", { name: "Zakupy" })).toHaveLength(2);
  });

  it("links the pages in a header used on its own, from 640px", () => {
    render(<AppHeader {...props} current="tasks" />);
    expect(navs().map(placement)).toEqual(["top"]);
    expect(screen.getByRole("link", { name: "Tasks" }).getAttribute("aria-current")).toBe("page");
  });
});
