// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AUTH_TIMEOUT_MS } from "../../lib/api-client";
import { AppShell } from "./app-shell";
import { THEME_STORAGE_KEY } from "./theme-script";

const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const fetchMock = vi.fn<(path: string, init: RequestInit) => Promise<Response>>();
let client: QueryClient;

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  client = new QueryClient();
  client.setQueryData(["tasks"], ["Plaster the wall"]);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  fetchMock.mockReset();
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
});

const shell = () => (
  <QueryClientProvider client={client}>
    <AppShell current="tasks">
      <h1>Your tasks</h1>
    </AppShell>
  </QueryClientProvider>
);

describe("page links (spec E04)", () => {
  it("links both pages through the router in both bars and marks the current one", () => {
    render(shell());
    // The top bar's links from 640px and the bottom bar's below it (#121); CSS shows one.
    const tasks = screen.getAllByRole("link", { name: "Tasks" });
    expect(tasks.map((link) => link.getAttribute("aria-current"))).toEqual(["page", "page"]);
    const shopping = screen.getAllByRole("link", { name: "Shopping" });
    expect(shopping.map((link) => link.getAttribute("href"))).toEqual(["/shopping", "/shopping"]);
  });
});

const choose = async (item: string) => {
  fireEvent.keyDown(screen.getByRole("button", { name: "Sign out" }), { key: "Enter" });
  await act(async () => {
    fireEvent.click(screen.getByRole("menuitem", { name: item }));
  });
};
const signOut = () => choose("Sign out of this device");
const signOutOtherDevices = () => choose("Sign out of other devices");

describe("AppShell (app) sign-out", () => {
  it("renders the page in the main landmark", () => {
    render(shell());
    expect(screen.getByRole("main").textContent).toBe("Your tasks");
  });

  it("clears the cache and goes to /sign-in only after the server confirmed", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    const clear = vi.spyOn(client, "clear");
    render(shell());
    await signOut();
    const [path, init] = fetchMock.mock.calls[0]!;
    expect(path).toBe("/api/auth/sign-out");
    expect(init.method).toBe("POST");
    expect(clear).toHaveBeenCalledOnce();
    expect(client.getQueryData(["tasks"])).toBeUndefined();
    expect(router.replace).toHaveBeenCalledWith("/sign-in");
    expect(router.refresh).toHaveBeenCalledOnce();
    expect(clear.mock.invocationCallOrder[0]).toBeLessThan(
      router.replace.mock.invocationCallOrder[0]!,
    );
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: "Sign out" }).getAttribute("aria-busy")).toBe("true");
  });

  it.each([
    ["the network fails", () => fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"))],
    [
      "it is rate limited",
      () => fetchMock.mockResolvedValueOnce(new Response(null, { status: 429 })),
    ],
  ])("stays on the page when %s, and a retry completes sign-out", async (_, fail) => {
    fail();
    const clear = vi.spyOn(client, "clear");
    render(shell());
    await signOut();
    expect(screen.getByRole("alert").textContent).toBe("Could not sign out. Try again.");
    expect(clear).not.toHaveBeenCalled();
    expect(client.getQueryData(["tasks"])).toEqual(["Plaster the wall"]);
    expect(router.replace).not.toHaveBeenCalled();
    expect(router.refresh).not.toHaveBeenCalled();
    const button = screen.getByRole("button", { name: "Sign out" });
    expect(button.getAttribute("aria-busy")).toBeNull();
    expect(button.getAttribute("aria-disabled")).toBeNull();

    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 200 }));
    await signOut();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(clear).toHaveBeenCalledOnce();
    expect(router.replace).toHaveBeenCalledWith("/sign-in");
    expect(router.refresh).toHaveBeenCalledOnce();
  });
});

describe("AppShell (app) sign out of other devices", () => {
  it("posts to Better Auth's revoke-other-sessions and keeps the cache and the page", async () => {
    fetchMock.mockResolvedValue(new Response('{"status":true}', { status: 200 }));
    const clear = vi.spyOn(client, "clear");
    render(shell());
    await signOutOtherDevices();
    const [path, init] = fetchMock.mock.calls[0]!;
    expect(path).toBe("/api/auth/revoke-other-sessions");
    expect(init.method).toBe("POST");
    expect(init.body).toBe("{}");
    expect(clear).not.toHaveBeenCalled();
    expect(client.getQueryData(["tasks"])).toEqual(["Plaster the wall"]);
    expect(router.replace).not.toHaveBeenCalled();
    expect(router.refresh).not.toHaveBeenCalled();
    // Design system: success → nothing.
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("button", { name: "Sign out" }).getAttribute("aria-busy")).toBeNull();
  });

  it.each([
    ["the network fails", () => fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"))],
    [
      "it is rate limited",
      () => fetchMock.mockResolvedValueOnce(new Response(null, { status: 429 })),
    ],
  ])("says so when %s, keeps the page, and a retry completes", async (_, fail) => {
    fail();
    const clear = vi.spyOn(client, "clear");
    render(shell());
    await signOutOtherDevices();
    expect(screen.getByRole("alert").textContent).toBe(
      "Could not sign out other devices. Try again.",
    );
    expect(clear).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(new Response('{"status":true}', { status: 200 }));
    await signOutOtherDevices();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("clears the cache and goes to /sign-in when this session is already gone (401)", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('{"code":"UNAUTHORIZED","message":"Unauthorized"}', { status: 401 }),
    );
    const clear = vi.spyOn(client, "clear");
    render(shell());
    await signOutOtherDevices();
    expect(clear).toHaveBeenCalledOnce();
    expect(client.getQueryData(["tasks"])).toBeUndefined();
    expect(router.replace).toHaveBeenCalledWith("/sign-in");
    expect(router.refresh).toHaveBeenCalledOnce();
    expect(clear.mock.invocationCallOrder[0]).toBeLessThan(
      router.replace.mock.invocationCallOrder[0]!,
    );
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: "Sign out" }).getAttribute("aria-busy")).toBe("true");
  });
});

describe("AppShell (app) sign-out deadline", () => {
  it("fails a sign-out that never answers, keeps the cache and page, and a retry completes", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    // Like the browser's fetch, the hung request rejects once its signal aborts.
    fetchMock.mockImplementationOnce(
      (_path, init) =>
        new Promise((_resolve, reject) =>
          init.signal?.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError")),
          ),
        ),
    );
    const clear = vi.spyOn(client, "clear");
    render(shell());
    await signOut();
    expect(screen.getByRole("button", { name: "Sign out" }).getAttribute("aria-busy")).toBe("true");
    expect(screen.queryByRole("alert")).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTH_TIMEOUT_MS);
    });
    expect(screen.getByRole("alert").textContent).toBe("Could not sign out. Try again.");
    expect(clear).not.toHaveBeenCalled();
    expect(client.getQueryData(["tasks"])).toEqual(["Plaster the wall"]);
    expect(router.replace).not.toHaveBeenCalled();
    expect(router.refresh).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Sign out" }).getAttribute("aria-busy")).toBeNull();

    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 200 }));
    await signOut();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(clear).toHaveBeenCalledOnce();
    expect(router.replace).toHaveBeenCalledWith("/sign-in");
    expect(router.refresh).toHaveBeenCalledOnce();
  });
});

const checked = (name: string) =>
  screen.getByRole("radio", { name }).getAttribute("aria-checked") === "true";

describe("AppShell (app) theme", () => {
  it("renders the dark default on the server", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "light");
    const html = renderToString(shell());
    expect(html).toMatch(/aria-checked="true"[^>]*value="dark"/);
  });

  it("starts dark and applies it to the root element", () => {
    render(shell());
    expect(checked("Dark")).toBe(true);
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("restores the stored theme", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "light");
    render(shell());
    expect(checked("Light")).toBe(true);
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("keeps the theme the script applied while hydrating", async () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "light");
    const container = document.createElement("div");
    container.innerHTML = renderToString(shell());
    document.body.append(container);
    document.documentElement.dataset.theme = "light";
    // Every value the attribute held: each change records the value it replaced.
    const held: (string | null)[] = [];
    const observer = new MutationObserver((records) =>
      held.push(...records.map((record) => record.oldValue)),
    );
    observer.observe(document.documentElement, {
      attributeFilter: ["data-theme"],
      attributeOldValue: true,
    });

    const root = await act(async () => hydrateRoot(container, shell()));
    await act(async () => {});
    held.push(...observer.takeRecords().map((record) => record.oldValue));
    observer.disconnect();
    held.push(document.documentElement.dataset.theme ?? null);

    expect(checked("Light")).toBe(true);
    expect(held.filter((theme) => theme !== "light")).toEqual([]);
    act(() => root.unmount());
    container.remove();
  });

  it("applies and stores a new choice", () => {
    render(shell());
    fireEvent.click(screen.getByRole("radio", { name: "Light" }));
    expect(checked("Light")).toBe(true);
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
  });

  it("still switches when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    render(shell());
    expect(checked("Dark")).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: "Light" }));
    expect(document.documentElement.dataset.theme).toBe("light");
  });
});
