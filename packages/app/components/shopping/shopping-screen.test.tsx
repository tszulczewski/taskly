// @vitest-environment jsdom
import { PURCHASE_LIMIT_MESSAGE, type ShoppingItemView } from "@taskly/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Activity } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../lib/api-client";
import type { Locale } from "../../lib/locale";
import { queryKeys } from "../../lib/query-keys";
import { LocaleProvider } from "../locale-provider";
import { itemSubmitError } from "./shopping-items";
import { ShoppingScreen } from "./shopping-screen";

const LIST_URL = "/api/shopping";
const ADD_URL = "/api/shopping/items";
const itemUrl = (id: string) => `/api/shopping/items/${id}`;

const item = (title: string, extra: Partial<ShoppingItemView> = {}): ShoppingItemView => ({
  id: crypto.randomUUID(),
  title,
  bought: false,
  boughtAt: null,
  position: "a0",
  link: null,
  ...extra,
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const ok = (data: unknown) => json({ ok: true, data });
const fail = (status: number, code: string, message: string, fieldErrors?: unknown) =>
  json(
    { ok: false, error: { code, message, ...(fieldErrors !== undefined && { fieldErrors }) } },
    status,
  );

function gate() {
  let open!: (res: Response) => void;
  const promise = new Promise<Response>((resolve) => (open = resolve));
  return { promise, open };
}

type Handler = (body: unknown) => Response | Promise<Response>;
let handlers: Map<string, Handler>;
let open: ShoppingItemView[];
let bought: ShoppingItemView[];
const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
  const key = `${init.method ?? "GET"} ${url}`;
  const handler = handlers.get(key);
  if (!handler) throw new Error(`Unexpected ${key}`);
  return handler(init.body === undefined ? undefined : JSON.parse(String(init.body)));
});
const calls = (method: string, url: string) =>
  fetchMock.mock.calls.filter(([u, init]) => (init?.method ?? "GET") === method && u === url);

let client: QueryClient;
const klej = item("Klej", { position: "a1" });
const fuga = item("Fuga", { position: "a2" });
const tasma = item("Taśma", { bought: true, boughtAt: "2026-12-02T10:00:00.000Z" });

beforeEach(() => {
  open = [klej, fuga];
  bought = [tasma];
  handlers = new Map<string, Handler>([[`GET ${LIST_URL}`, () => ok({ open, bought })]]);
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia = vi.fn(() => ({ matches: true }) as MediaQueryList);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const screenFor = (locale: Locale = "en", visible = true) => (
  <QueryClientProvider client={client}>
    <LocaleProvider locale={locale}>
      <Activity mode={visible ? "visible" : "hidden"}>
        <ShoppingScreen />
      </Activity>
    </LocaleProvider>
  </QueryClientProvider>
);
const renderScreen = async (locale: Locale = "en") => {
  const result = render(screenFor(locale));
  await screen.findByRole("list", {
    name: locale === "en" ? "Things to buy" : "Rzeczy do kupienia",
  });
  return result;
};

const field = (name = "New purchase") => screen.getByRole("textbox", { name });
const add = async (title: string, name?: string) => {
  fireEvent.change(field(name), { target: { value: title } });
  await act(async () => {
    fireEvent.submit(field(name));
  });
};
const box = (name: string) => screen.getByRole("checkbox", { name: new RegExp(`^${name}`) });
const openList = () => within(screen.getByRole("list", { name: "Things to buy" }));
const titles = () =>
  openList()
    .getAllByRole("checkbox")
    .map((c) => c.getAttribute("id") && c.closest("li")!.textContent);
const choose = async (title: string, action: string) => {
  fireEvent.keyDown(screen.getByRole("button", { name: `More actions for “${title}”` }), {
    key: "Enter",
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("menuitem", { name: action }));
  });
};

describe("itemSubmitError", () => {
  it("puts a 409 above the field, a 400 under it, and anything else as the fallback", () => {
    expect(itemSubmitError(new ApiError(409, "conflict", "Please try again"), "x")).toEqual({
      ok: false,
      formError: "Please try again",
    });
    expect(
      itemSubmitError(
        new ApiError(400, "validation_error", "bad", { title: ["Enter a name."] }),
        "x",
      ),
    ).toEqual({ ok: false, fieldErrors: { title: "Enter a name." } });
    expect(itemSubmitError(new ApiError(400, "validation_error", "bad"), "x")).toEqual({
      ok: false,
      formError: "x",
    });
    expect(itemSubmitError(new TypeError("offline"), "x")).toEqual({ ok: false, formError: "x" });
  });
});

describe("ShoppingScreen", () => {
  it("loads the list: skeleton first, then the items and the closed bought section", async () => {
    render(screenFor());
    expect(screen.getByRole("status").textContent).toBe("Loading your shopping list…");
    await screen.findByRole("list", { name: "Things to buy" });
    expect(titles()).toEqual(["Klej", "Fuga"]);
    expect(screen.getByRole("button", { name: "Bought (1)" })).toBeTruthy();
  });

  it("says a failed load, retries with Trying again…, then shows the list", async () => {
    const answer = gate();
    handlers.set(`GET ${LIST_URL}`, () => fail(500, "internal", "boom"));
    render(screenFor());
    await screen.findByText("Could not load your shopping list.");
    handlers.set(`GET ${LIST_URL}`, () => answer.promise);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByRole("button", { name: "Trying again…" })).toBeTruthy();
    await act(async () => answer.open(ok({ open, bought })));
    await screen.findByRole("list", { name: "Things to buy" });
  });

  it("adds on top: a pending row at once, then the server's item, highlighted", async () => {
    const created = item("Silikon", { position: "a0" });
    const answer = gate();
    handlers.set(`POST ${ADD_URL}`, () => answer.promise);
    await renderScreen();
    await add("Silikon");
    await waitFor(() => expect(titles()[0]).toContain("Silikon"));
    expect(openList().getAllByRole("checkbox")[0]!.hasAttribute("disabled")).toBe(true);
    open = [created, ...open];
    await act(async () => answer.open(ok(created)));
    await waitFor(() => expect(box("Silikon").id).toBe(`shopping-item-${created.id}`));
    expect(box("Silikon").hasAttribute("disabled")).toBe(false);
    expect((field() as HTMLInputElement).value).toBe("");
    expect(calls("POST", ADD_URL)[0]![1]?.body).toBe(JSON.stringify({ title: "Silikon" }));
    expect(box("Silikon").closest("li")!.querySelector(".row-highlight")).toBeTruthy();
  });

  it("refuses a blank name in Polish without a request", async () => {
    await renderScreen("pl");
    await add("  ", "Nowy zakup");
    expect(screen.getByText("Wpisz nazwę.")).toBeTruthy();
    expect(calls("POST", ADD_URL)).toHaveLength(0);
  });

  it.each([
    [() => fail(409, "conflict", "Please try again"), "Spróbuj ponownie."],
    [() => fail(500, "internal", "boom"), "Nie udało się dodać. Spróbuj ponownie."],
  ])(
    "a refused add removes its row and keeps the text, with the reason in Polish",
    async (answer, message) => {
      handlers.set(`POST ${ADD_URL}`, answer);
      await renderScreen("pl");
      await add("Silikon", "Nowy zakup");
      expect(await screen.findByRole("alert")).toHaveProperty(
        "textContent",
        expect.stringContaining(message),
      );
      expect((field("Nowy zakup") as HTMLInputElement).value).toBe("Silikon");
      expect(screen.queryByText("Silikon", { selector: "span" })).toBeNull();
    },
  );

  it("a server field error goes under the field", async () => {
    handlers.set(`POST ${ADD_URL}`, () =>
      fail(400, "validation_error", "Invalid input", { title: ["Enter at most 200 characters."] }),
    );
    await renderScreen();
    await add("x");
    expect(await screen.findByText("Enter at most 200 characters.")).toBeTruthy();
  });

  it("an add before the list loaded waits for it and appears with it", async () => {
    const list = gate();
    const created = item("Silikon", { position: "a0" });
    handlers.set(`GET ${LIST_URL}`, () => list.promise);
    handlers.set(`POST ${ADD_URL}`, () => ok(created));
    render(screenFor());
    // The add cancels the first load; the refetch after it brings the list with the new item.
    handlers.set(`GET ${LIST_URL}`, () => ok({ open: [created, ...open], bought }));
    await add("Silikon");
    await act(async () => list.open(ok({ open, bought })));
    await waitFor(() => expect(titles()).toEqual(["Silikon", "Klej", "Fuga"]));
  });

  it("an add and a tick share one queue: the tick is sent after the add answered, and no refetch drops it", async () => {
    const added = gate();
    const tickAnswer = gate();
    handlers.set(`POST ${ADD_URL}`, () => added.promise);
    handlers.set(`PATCH ${itemUrl(klej.id)}`, () => tickAnswer.promise);
    await renderScreen();
    await add("A");
    await waitFor(() => expect(titles()[0]).toContain("A"));
    fireEvent.click(box("Klej"));
    await waitFor(() => expect(screen.getByRole("button", { name: "Bought (2)" })).toBeTruthy());
    expect(calls("PATCH", itemUrl(klej.id))).toHaveLength(0);
    const a = item("A", { position: "a0" });
    await act(async () => added.open(ok(a)));
    await waitFor(() => expect(calls("PATCH", itemUrl(klej.id))).toHaveLength(1));
    expect(calls("GET", LIST_URL)).toHaveLength(1);
    expect(titles()).toEqual(["A", "Fuga"]);
    open = [a, fuga];
    bought = [{ ...klej, bought: true, boughtAt: "2026-12-02T11:00:00.000Z" }, tasma];
    await act(async () => tickAnswer.open(ok(bought[0])));
    await waitFor(() => expect(calls("GET", LIST_URL)).toHaveLength(2));
    expect(screen.getByRole("button", { name: "Bought (2)" })).toBeTruthy();
  });

  it("a tick moves the item into Bought at once and sends { bought }", async () => {
    const answer = gate();
    handlers.set(`PATCH ${itemUrl(klej.id)}`, () => answer.promise);
    await renderScreen();
    fireEvent.click(box("Klej"));
    await waitFor(() => expect(screen.getByRole("button", { name: "Bought (2)" })).toBeTruthy());
    await waitFor(() => expect(calls("PATCH", itemUrl(klej.id))).toHaveLength(1));
    expect(calls("PATCH", itemUrl(klej.id))[0]![1]?.body).toBe(JSON.stringify({ bought: true }));
    await act(async () =>
      answer.open(ok({ ...klej, bought: true, boughtAt: "2026-12-02T11:00:00.000Z" })),
    );
    expect(screen.getByRole("button", { name: "Bought (2)" })).toBeTruthy();
  });

  it("an undo returns the item to where it was", async () => {
    const undone = { ...tasma, bought: false, boughtAt: null, position: "a15" };
    handlers.set(`PATCH ${itemUrl(tasma.id)}`, () => ok(undone));
    await renderScreen();
    open = [klej, undone, fuga];
    bought = [];
    fireEvent.click(screen.getByRole("button", { name: "Bought (1)" }));
    fireEvent.click(box("Taśma"));
    await waitFor(() => expect(titles()).toEqual(["Klej", "Taśma", "Fuga"]));
  });

  it("a refused tick goes back and says so in the row, in Polish", async () => {
    handlers.set(`PATCH ${itemUrl(klej.id)}`, () => fail(500, "internal", "boom"));
    await renderScreen("pl");
    fireEvent.click(box("Klej"));
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "Nie udało się zapisać.",
    );
    expect(box("Klej").getAttribute("aria-checked")).toBe("false");
  });

  it("a refused un-tick past the task's purchase limit says why in the row, in Polish", async () => {
    handlers.set(`PATCH ${itemUrl(tasma.id)}`, () => fail(409, "conflict", PURCHASE_LIMIT_MESSAGE));
    await renderScreen("pl");
    fireEvent.click(screen.getByRole("button", { name: "Kupione (1)" }));
    fireEvent.click(box("Taśma"));
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "To zadanie ma już 500 zakupów do kupienia.",
    );
    expect(box("Taśma").getAttribute("aria-checked")).toBe("true");
  });

  it("a tick of an item deleted elsewhere drops its row, with no message", async () => {
    handlers.set(`PATCH ${itemUrl(klej.id)}`, () =>
      fail(404, "not_found", "Shopping item not found"),
    );
    await renderScreen();
    open = [fuga];
    fireEvent.click(box("Klej"));
    await waitFor(() => expect(screen.queryByText("Klej")).toBeNull());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("an edit waits for the server and then shows the new name", async () => {
    handlers.set(`PATCH ${itemUrl(fuga.id)}`, (body) => ok({ ...fuga, ...(body as object) }));
    await renderScreen();
    open = [klej, { ...fuga, title: "Fuga szara" }];
    await choose("Fuga", "Edit");
    fireEvent.change(screen.getByRole("textbox", { name: "Name" }), {
      target: { value: "Fuga szara" },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
    });
    expect(await screen.findByText("Fuga szara")).toBeTruthy();
    expect(screen.queryByRole("form")).toBeNull();
  });

  it("a refused edit keeps the form; an edit of an item deleted elsewhere drops the row", async () => {
    handlers.set(`PATCH ${itemUrl(fuga.id)}`, () => fail(500, "internal", "boom"));
    await renderScreen();
    await choose("Fuga", "Edit");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
    });
    expect(screen.getByRole("form").textContent).toContain("Could not save.");
    handlers.set(`PATCH ${itemUrl(fuga.id)}`, () =>
      fail(404, "not_found", "Shopping item not found"),
    );
    open = [klej];
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
    });
    await waitFor(() => expect(screen.queryByText("Fuga")).toBeNull());
  });

  it("a delete keeps the row pending until the server confirmed, then drops it", async () => {
    const answer = gate();
    handlers.set(`DELETE ${itemUrl(klej.id)}`, () => answer.promise);
    await renderScreen();
    await choose("Klej", "Delete");
    await waitFor(() => expect(box("Klej").hasAttribute("disabled")).toBe(true));
    open = [fuga];
    await act(async () => answer.open(ok(null)));
    await waitFor(() => expect(screen.queryByText("Klej")).toBeNull());
  });

  it("a delete of an item already gone is done; a refused one says so in the row", async () => {
    handlers.set(`DELETE ${itemUrl(klej.id)}`, () =>
      fail(404, "not_found", "Shopping item not found"),
    );
    handlers.set(`DELETE ${itemUrl(fuga.id)}`, () => fail(500, "internal", "boom"));
    await renderScreen();
    open = [fuga];
    await choose("Klej", "Delete");
    await waitFor(() => expect(screen.queryByText("Klej")).toBeNull());
    await choose("Fuga", "Delete");
    expect(await screen.findByRole("alert")).toHaveProperty(
      "textContent",
      "Could not delete. Try again.",
    );
    expect(box("Fuga").hasAttribute("disabled")).toBe(false);
  });

  it("comes back without the highlight or a message after its page was hidden", async () => {
    handlers.set(`PATCH ${itemUrl(klej.id)}`, () => fail(500, "internal", "boom"));
    const { rerender } = await renderScreen();
    fireEvent.click(box("Klej"));
    await screen.findByRole("alert");
    rerender(screenFor("en", false));
    rerender(screenFor("en", true));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(client.getQueryData(queryKeys.shopping())).toBeDefined();
  });
});
