// @vitest-environment jsdom
import { futureExpenses, type PlaceView, type SubtaskView, type TaskView } from "@taskly/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Activity } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "../../lib/query-keys";
import { TaskListScreen } from "./task-list-screen";

const LIST = crypto.randomUUID();
const TASKS_URL = `/api/lists/${LIST}/tasks`;
const EXPENSES_URL = `/api/lists/${LIST}/future-expenses`;
const taskUrl = (id: string) => `/api/tasks/${id}`;
const NBSP = String.fromCharCode(0xa0);
const pln = (text: string) => text.replaceAll("_", NBSP);

function view(title: string, extra: Partial<TaskView> = {}): TaskView {
  return {
    id: crypto.randomUUID(),
    title,
    description: null,
    estimate: null,
    completed: false,
    important: false,
    urgent: false,
    places: [],
    pendingPurchases: [],
    requiresPurchase: false,
    position: "a0",
    unestimatedSubtasks: 0,
    subtasks: [],
    ...extra,
  };
}

const tile = view("Tile the wall", {
  description: "White, 20 × 20.",
  estimate: { minGrosze: 150_000, maxGrosze: 200_000 },
});
const seal = view("Seal the bath", { estimate: { minGrosze: 50_000, maxGrosze: 50_000 } });

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const ok = (data: unknown) => json({ ok: true, data });
const fail = (status: number, code: string, message: string, fieldErrors?: object) =>
  json({ ok: false, error: { code, message, ...(fieldErrors && { fieldErrors }) } }, status);

function gate() {
  let open!: (res: Response) => void;
  const promise = new Promise<Response>((resolve) => {
    open = resolve;
  });
  return { promise, open };
}

type Handler = (body: unknown) => Response | Promise<Response>;
let handlers: Map<string, Handler>;
let serverTasks: TaskView[];
let serverPlaces: PlaceView[];
const fetchMock = vi.fn(async (url: string, init: RequestInit = {}) => {
  const key = `${init.method ?? "GET"} ${url}`;
  const handler = handlers.get(key);
  if (!handler) throw new Error(`Unexpected ${key}`);
  return handler(init.body === undefined ? undefined : JSON.parse(String(init.body)));
});
const calls = (method: string, url: string) =>
  fetchMock.mock.calls.filter(([u, init]) => (init?.method ?? "GET") === method && u === url);
/** The body of the only `method url` request so far. */
const sent = (method: string, url: string) => {
  const [call] = calls(method, url);
  return call?.[1]?.body === undefined ? undefined : JSON.parse(String(call[1].body));
};

/** The server keeps what it confirmed, so the refetch after a change agrees with it. */
const created = (task: TaskView) => {
  serverTasks = [...serverTasks, task];
  return ok(task);
};
const saved = (task: TaskView) => {
  serverTasks = serverTasks.map((current) => (current.id === task.id ? task : current));
  return ok(task);
};

const scrollIntoView = vi.fn();
let reducedMotion = false;

beforeEach(() => {
  serverTasks = [tile, seal];
  serverPlaces = [];
  handlers = new Map([
    [`GET ${TASKS_URL}`, () => ok(serverTasks)],
    ["GET /api/places", () => ok(serverPlaces)],
    // The server's total over what it holds (the real rule from core).
    [`GET ${EXPENSES_URL}`, () => ok(futureExpenses(serverTasks))],
  ]);
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  scrollIntoView.mockClear();
  reducedMotion = false;
  Element.prototype.scrollIntoView = scrollIntoView;
  window.matchMedia = vi.fn(() => ({ matches: reducedMotion }) as MediaQueryList);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderScreen({ visible = true } = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const ui = (shown: boolean) => (
    <QueryClientProvider client={client}>
      <button type="button">Elsewhere</button>
      <Activity mode={shown ? "visible" : "hidden"}>
        <TaskListScreen listId={LIST} />
      </Activity>
    </QueryClientProvider>
  );
  const utils = render(ui(visible));
  const cached = () => client.getQueryData<TaskView[]>(queryKeys.tasks(LIST));
  return { client, cached, show: (shown: boolean) => utils.rerender(ui(shown)) };
}

async function renderLoaded() {
  const harness = renderScreen();
  await screen.findByText("Tile the wall");
  return harness;
}

const quickAdd = () => within(document.querySelector<HTMLElement>('[data-slot="quick-add"]')!);
const titleField = () => quickAdd().getByRole("textbox", { name: "New task" }) as HTMLInputElement;
// jsdom drops the space before the "(optional)" marker in the accessible name.
const amountField = (scope = quickAdd()) =>
  scope.getByRole("textbox", { name: /^Amount/ }) as HTMLInputElement;
const upToField = (scope = quickAdd()) =>
  scope.getByRole("textbox", { name: /^up to/ }) as HTMLInputElement;
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });
const click = async (element: HTMLElement) => {
  await act(async () => {
    fireEvent.click(element);
  });
};
/** A row's estimate, exactly as shown (the Testing Library text matchers fold NBSP into spaces). */
const estimateOf = (row: HTMLElement | undefined) =>
  row?.querySelector('[data-slot="estimate-range"]')?.textContent;
// By selector: an open dialog hides the rest of the page from role queries (aria-hidden).
const list = () => document.querySelector<HTMLElement>('ul[aria-label="Tasks"]');
const rows = () => Array.from(document.querySelectorAll<HTMLElement>('[data-slot="task-row"]'));
const emptyState = () =>
  document.querySelector<HTMLElement>('[data-slot="surface"][tabindex="-1"]');
const openMenu = (title: string) =>
  fireEvent.keyDown(screen.getByRole("button", { name: `More actions for “${title}”` }), {
    key: "Enter",
  });
const choose = (item: string) => click(screen.getByRole("menuitem", { name: item }));
const editForm = (title: string) => screen.getByRole("form", { name: `Edit “${title}”` });

async function startEdit(title: string) {
  openMenu(title);
  await choose("Edit");
  return within(editForm(title));
}

describe("TaskListScreen states", () => {
  it("shows a skeleton while the list loads, then the rows", async () => {
    const get = gate();
    handlers.set(`GET ${TASKS_URL}`, () => get.promise);
    renderScreen();
    expect(screen.getAllByRole("status").map((region) => region.textContent)).toContain(
      "Loading tasks…",
    );
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(titleField()).toBeDefined();
    get.open(ok(serverTasks));
    await screen.findByText("Tile the wall");
    expect(rows().map((row) => row.querySelector('[data-slot="task-title"]')?.textContent)).toEqual(
      ["Tile the wall", "Seal the bath"],
    );
    expect(
      document.querySelector('[data-slot="task-list-screen"]')?.getAttribute("data-list-id"),
    ).toBe(LIST);
  });

  it("shows the estimate or No estimate, and the description only in the opened row", async () => {
    serverTasks = [tile, seal, view("Paint")];
    await renderLoaded();
    const [tileRow, sealRow, paintRow] = rows();
    expect(estimateOf(tileRow)).toBe(pln("1_500–2_000_zł"));
    expect(estimateOf(sealRow)).toBe(pln("500_zł"));
    expect(within(paintRow!).getByText("No estimate").className).toContain("text-muted");
    expect(screen.queryByText("White, 20 × 20.")).toBeNull();
    await click(screen.getByRole("button", { name: "Tile the wall" }));
    expect(screen.getByText("White, 20 × 20.")).toBeDefined();
  });

  it("offers Add subtask, Edit and Delete in a task's menu", async () => {
    await renderLoaded();
    openMenu("Seal the bath");
    expect(screen.getByRole("menuitem", { name: "Add subtask" })).toBeDefined();
    expect(screen.getByRole("menuitem", { name: "Edit" })).toBeDefined();
    expect(screen.getByRole("menuitem", { name: "Delete" })).toBeDefined();
  });

  it("shows the empty state with focus in the quick-add title", async () => {
    serverTasks = [];
    renderScreen();
    const empty = await screen.findByText("No tasks yet.");
    expect(empty.parentElement?.textContent).toContain("Add the first thing you need to do.");
    expect(document.activeElement).toBe(titleField());
  });

  it("leaves focus where the user moved it while the empty list was loading", async () => {
    serverTasks = [];
    const get = gate();
    handlers.set(`GET ${TASKS_URL}`, () => get.promise);
    renderScreen();
    const elsewhere = screen.getByRole("button", { name: "Elsewhere" });
    elsewhere.focus();
    get.open(ok([]));
    await screen.findByText("No tasks yet.");
    expect(document.activeElement).toBe(elsewhere);
  });

  it("does not move focus to quick add when the list becomes empty later", async () => {
    serverTasks = [seal];
    handlers.set(`DELETE ${taskUrl(seal.id)}`, () => ok(null));
    renderScreen();
    await screen.findByText("Seal the bath");
    openMenu("Seal the bath");
    await choose("Delete");
    serverTasks = [];
    await click(await screen.findByRole("button", { name: "Delete task" }));
    await screen.findByText("No tasks yet.");
    await waitFor(() => expect(document.activeElement).toBe(emptyState()));
    expect(document.activeElement).not.toBe(titleField());
  });

  it("shows a load failure with Try again, which loads the list", async () => {
    handlers.set(`GET ${TASKS_URL}`, () => fail(500, "internal_error", "Something went wrong"));
    renderScreen();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Could not load your tasks.");
    const get = gate();
    handlers.set(`GET ${TASKS_URL}`, () => get.promise);
    await click(within(alert).getByRole("button", { name: "Try again" }));
    expect(within(alert).getByRole("button", { name: "Trying again…" })).toBeDefined();
    get.open(ok(serverTasks));
    expect(await screen.findByText("Tile the wall")).toBeDefined();
  });

  it("treats a malformed list as a load failure and caches nothing", async () => {
    handlers.set(`GET ${TASKS_URL}`, () => ok([{ ...tile, subtasks: undefined }]));
    const { cached } = renderScreen();
    expect((await screen.findByRole("alert")).textContent).toContain("Could not load your tasks.");
    expect(cached()).toBeUndefined();
  });
});

describe("TaskListScreen quick add", () => {
  it("shows a pending row at once and the confirmed row scrolled into view and highlighted", async () => {
    const post = gate();
    handlers.set(`POST ${TASKS_URL}`, () => post.promise);
    await renderLoaded();
    type(titleField(), "Fit the mirror");
    type(amountField(), "1 500");
    type(upToField(), "2 000");
    await click(quickAdd().getByRole("button", { name: "Add" }));

    expect(sent("POST", TASKS_URL)).toEqual({
      title: "Fit the mirror",
      description: null,
      estimate: { minGrosze: 150_000, maxGrosze: 200_000 },
      parentId: null,
      placeIds: [],
    });
    await waitFor(() => expect(rows()).toHaveLength(3));
    const pending = rows()[2]!;
    expect(pending.querySelector("[data-pending]")).not.toBeNull();
    expect(within(pending).getByText("Saving…")).toBeDefined();
    expect(quickAdd().getByRole("button", { name: "Adding…" })).toBeDefined();
    // Nothing can be sent with the temporary id.
    openMenu("Fit the mirror");
    expect(screen.getByRole("menuitem", { name: "Edit" }).getAttribute("aria-disabled")).toBe(
      "true",
    );
    expect(screen.getByRole("menuitem", { name: "Delete" }).getAttribute("aria-disabled")).toBe(
      "true",
    );
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });

    const mirror = view("Fit the mirror", { estimate: { minGrosze: 150_000, maxGrosze: 200_000 } });
    post.open(created(mirror));
    await waitFor(() => expect(document.querySelector("[data-pending]")).toBeNull());

    const added = rows()[2]!;
    expect(added.querySelector("[data-pending]")).toBeNull();
    expect(estimateOf(added)).toBe(pln("1_500–2_000_zł"));
    expect(added.querySelector(".row-highlight")).not.toBeNull();
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", behavior: "smooth" });
    expect(added.contains(scrollIntoView.mock.contexts.at(-1) as Node)).toBe(true);
    expect(document.activeElement).toBe(titleField());
    expect(titleField().value).toBe("");
    expect(amountField().value).toBe("");
    expect(upToField().value).toBe("");
    openMenu("Fit the mirror");
    expect(screen.getByRole("menuitem", { name: "Edit" }).getAttribute("aria-disabled")).toBeNull();
    await waitFor(() => expect(calls("GET", TASKS_URL)).toHaveLength(2));
  });

  it("scrolls without animation under reduced motion", async () => {
    reducedMotion = true;
    const mirror = view("Fit the mirror");
    handlers.set(`POST ${TASKS_URL}`, () => created(mirror));
    await renderLoaded();
    type(titleField(), "Fit the mirror");
    await click(quickAdd().getByRole("button", { name: "Add" }));
    await waitFor(() =>
      expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", behavior: "auto" }),
    );
  });

  it.each([
    ["only Amount", { amount: "500" }, { minGrosze: 50_000, maxGrosze: 50_000 }, "500_zł"],
    ["only up to", { upTo: "500" }, { minGrosze: 50_000, maxGrosze: 50_000 }, "500_zł"],
    ["both", { amount: "12,5", upTo: "20" }, { minGrosze: 1_250, maxGrosze: 2_000 }, "12,50–20_zł"],
    ["no amounts", {}, null, "No estimate"],
  ])("adds with %s", async (_label, amounts, estimate, shown) => {
    handlers.set(`POST ${TASKS_URL}`, (body) =>
      created(
        view("Fit the mirror", { estimate: (body as { estimate: TaskView["estimate"] }).estimate }),
      ),
    );
    await renderLoaded();
    type(titleField(), "Fit the mirror");
    if ("amount" in amounts) type(amountField(), amounts.amount);
    if ("upTo" in amounts) type(upToField(), amounts.upTo);
    await click(quickAdd().getByRole("button", { name: "Add" }));
    expect(sent("POST", TASKS_URL)).toEqual({
      title: "Fit the mirror",
      description: null,
      estimate,
      parentId: null,
      placeIds: [],
    });
    await waitFor(() => expect(estimateOf(rows()[2])).toBe(pln(shown)));
    expect(rows()[2]?.querySelector("[data-pending]")).toBeNull();
  });

  it("refuses Amount above up to on the client, under up to", async () => {
    await renderLoaded();
    type(titleField(), "Fit the mirror");
    type(amountField(), "2 000");
    type(upToField(), "1 500");
    await click(quickAdd().getByRole("button", { name: "Add" }));
    expect(quickAdd().getByText("“Up to” must not be less than the amount.")).toBeDefined();
    expect(upToField().getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(upToField());
    expect(calls("POST", TASKS_URL)).toHaveLength(0);
    expect(rows()).toHaveLength(2);
  });

  it("collapses and clears the description toggle after an add", async () => {
    handlers.set(`POST ${TASKS_URL}`, () =>
      created(view("Fit the mirror", { description: "Oval" })),
    );
    await renderLoaded();
    type(titleField(), "Fit the mirror");
    const toggle = quickAdd().getByRole("button", { name: "Description" });
    await click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    type(quickAdd().getByRole("textbox", { name: /^Description/ }), "Oval");
    await click(quickAdd().getByRole("button", { name: "Add" }));
    expect(sent("POST", TASKS_URL)).toMatchObject({ description: "Oval" });
    await waitFor(() => expect(toggle.getAttribute("aria-expanded")).toBe("false"));
    await click(toggle);
    expect(
      (quickAdd().getByRole("textbox", { name: /^Description/ }) as HTMLTextAreaElement).value,
    ).toBe("");
  });

  it("shows the server's message on a 409, rolls the row back and keeps the text", async () => {
    handlers.set(`POST ${TASKS_URL}`, () => fail(409, "conflict", "Please try again"));
    const { cached } = await renderLoaded();
    type(titleField(), "Fit the mirror");
    type(amountField(), "500");
    await click(quickAdd().getByRole("button", { name: "Add" }));
    expect((await quickAdd().findByRole("alert")).textContent).toBe("Please try again");
    expect(titleField().value).toBe("Fit the mirror");
    expect(amountField().value).toBe("500");
    expect(rows()).toHaveLength(2);
    expect(cached()).toEqual([tile, seal]);
  });

  it("puts server field errors under the field that holds the amount", async () => {
    handlers.set(`POST ${TASKS_URL}`, () =>
      fail(400, "validation_error", "Invalid input", {
        "estimate.minGrosze": ["Enter at most 10 000 000 zł"],
        "estimate.maxGrosze": ["Enter at most 10 000 000 zł"],
      }),
    );
    await renderLoaded();
    type(titleField(), "Fit the mirror");
    type(upToField(), "500");
    await click(quickAdd().getByRole("button", { name: "Add" }));
    expect(await quickAdd().findByText("Enter at most 10 000 000 zł")).toBeDefined();
    expect(upToField().getAttribute("aria-invalid")).toBe("true");
    expect(amountField().getAttribute("aria-invalid")).not.toBe("true");
    expect(rows()).toHaveLength(2);
  });

  it.each([
    ["a network failure", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["a malformed response", () => ok({ ...view("Fit the mirror"), subtasks: undefined })],
    ["a server error", () => fail(500, "internal_error", "Something went wrong")],
  ])(
    "shows the generic add error on %s and lets nothing invalid into the cache",
    async (_l, reply) => {
      handlers.set(`POST ${TASKS_URL}`, reply);
      const { cached } = await renderLoaded();
      type(titleField(), "Fit the mirror");
      await click(quickAdd().getByRole("button", { name: "Add" }));
      expect((await quickAdd().findByRole("alert")).textContent).toBe(
        "Could not add the task. Try again.",
      );
      expect(titleField().value).toBe("Fit the mirror");
      expect(cached()).toEqual([tile, seal]);
      expect(rows()).toHaveLength(2);
    },
  );

  it("comes back without the last add's highlight after the page was hidden", async () => {
    handlers.set(`POST ${TASKS_URL}`, () => created(view("Fit the mirror")));
    const { show } = await renderLoaded();
    type(titleField(), "Fit the mirror");
    await click(quickAdd().getByRole("button", { name: "Add" }));
    await waitFor(() => expect(document.querySelector(".row-highlight")).not.toBeNull());
    act(() => show(false));
    act(() => show(true));
    expect(document.querySelector(".row-highlight")).toBeNull();
  });
});

describe("TaskListScreen edit", () => {
  it("prefills an exact price in Amount only and opens the description when there is one", async () => {
    await renderLoaded();
    const sealForm = await startEdit("Seal the bath");
    expect(amountField(sealForm).value).toBe("500");
    expect(upToField(sealForm).value).toBe("");
    expect(sealForm.queryByRole("textbox", { name: /^Description/ })).toBeNull();
    await click(sealForm.getByRole("button", { name: "Cancel" }));
    const tileForm = await startEdit("Tile the wall");
    expect(amountField(tileForm).value).toBe(pln("1_500"));
    expect(upToField(tileForm).value).toBe(pln("2_000"));
    expect(
      (tileForm.getByRole("textbox", { name: /^Description/ }) as HTMLTextAreaElement).value,
    ).toBe("White, 20 × 20.");
  });

  it("sends only the changed title and changes the row only after the server confirms", async () => {
    const patch = gate();
    handlers.set(`PATCH ${taskUrl(seal.id)}`, () => patch.promise);
    const { cached } = await renderLoaded();
    const form = await startEdit("Seal the bath");
    type(form.getByRole("textbox", { name: "Title" }), "Seal the shower");
    await click(form.getByRole("button", { name: "Save" }));
    expect(sent("PATCH", taskUrl(seal.id))).toEqual({ title: "Seal the shower" });
    expect(form.getByRole("button", { name: "Saving…" })).toBeDefined();
    expect(cached()?.[1]?.title).toBe("Seal the bath");
    expect(screen.queryByText("Seal the shower")).toBeNull();

    patch.open(saved({ ...seal, title: "Seal the shower" }));
    expect(await within(rows()[1]!).findByText("Seal the shower")).toBeDefined();
    expect(screen.queryByRole("form", { name: "Edit “Seal the bath”" })).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "More actions for “Seal the shower”" }),
    );
  });

  it("removes the estimate when both amounts are cleared", async () => {
    handlers.set(`PATCH ${taskUrl(seal.id)}`, () => saved({ ...seal, estimate: null }));
    await renderLoaded();
    const form = await startEdit("Seal the bath");
    type(amountField(form), "");
    await click(form.getByRole("button", { name: "Save" }));
    expect(sent("PATCH", taskUrl(seal.id))).toEqual({ estimate: null });
    await waitFor(() => expect(estimateOf(rows()[1])).toBe("No estimate"));
  });

  it("closes without a request when nothing changed", async () => {
    await renderLoaded();
    const form = await startEdit("Seal the bath");
    await click(form.getByRole("button", { name: "Save" }));
    expect(screen.queryByRole("form", { name: "Edit “Seal the bath”" })).toBeNull();
    expect(calls("PATCH", taskUrl(seal.id))).toHaveLength(0);
  });

  it("keeps the form open with the server's message on a 409", async () => {
    handlers.set(`PATCH ${taskUrl(seal.id)}`, () =>
      fail(409, "conflict", "A task with subtasks takes its estimate from them"),
    );
    await renderLoaded();
    const form = await startEdit("Seal the bath");
    type(amountField(form), "600");
    await click(form.getByRole("button", { name: "Save" }));
    expect((await form.findByRole("alert")).textContent).toBe(
      "A task with subtasks takes its estimate from them",
    );
    expect(amountField(form).value).toBe("600");
  });

  it("puts a server field error under the title", async () => {
    handlers.set(`PATCH ${taskUrl(seal.id)}`, () =>
      fail(400, "validation_error", "Invalid input", { title: ["Enter a title."] }),
    );
    await renderLoaded();
    const form = await startEdit("Seal the bath");
    type(form.getByRole("textbox", { name: "Title" }), "Seal it");
    await click(form.getByRole("button", { name: "Save" }));
    expect(await form.findByText("Enter a title.")).toBeDefined();
  });

  it.each([
    ["a server error", () => fail(500, "internal_error", "Something went wrong")],
    ["a malformed response", () => ok({ ...seal, title: "" })],
  ])("keeps the form open with the generic message on %s", async (_label, reply) => {
    handlers.set(`PATCH ${taskUrl(seal.id)}`, reply);
    const { cached } = await renderLoaded();
    const form = await startEdit("Seal the bath");
    type(form.getByRole("textbox", { name: "Title" }), "Seal the shower");
    await click(form.getByRole("button", { name: "Save" }));
    expect((await form.findByRole("alert")).textContent).toBe(
      "Could not save the task. Try again.",
    );
    expect(cached()?.[1]).toEqual(seal);
    await click(form.getByRole("button", { name: "Cancel" }));
    expect(within(rows()[1]!).getByText("Seal the bath")).toBeDefined();
  });

  it("on a 404 shows the deleted-task message, refetches and moves focus to the list", async () => {
    handlers.set(`PATCH ${taskUrl(seal.id)}`, () => fail(404, "not_found", "Task not found"));
    await renderLoaded();
    const get = gate();
    handlers.set(`GET ${TASKS_URL}`, () => get.promise);
    const form = await startEdit("Seal the bath");
    type(form.getByRole("textbox", { name: "Title" }), "Seal the shower");
    await click(form.getByRole("button", { name: "Save" }));
    const deleted = "This task was deleted. The list has been refreshed.";
    expect((await form.findByRole("alert")).textContent).toBe(deleted);
    expect(calls("GET", TASKS_URL)).toHaveLength(2);

    get.open(ok([tile]));
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(screen.getByRole("alert").textContent).toBe(deleted);
    expect(document.activeElement).toBe(list());

    // The message lasts until the next change.
    handlers.set(`GET ${TASKS_URL}`, () => ok([tile]));
    handlers.set(`POST ${TASKS_URL}`, () => fail(409, "conflict", "Please try again"));
    type(titleField(), "Fit the mirror");
    await click(quickAdd().getByRole("button", { name: "Add" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Please try again");
  });

  it("on a 404 for the last task moves focus to the empty state", async () => {
    serverTasks = [seal];
    handlers.set(`PATCH ${taskUrl(seal.id)}`, () => {
      serverTasks = [];
      return fail(404, "not_found", "Task not found");
    });
    renderScreen();
    await screen.findByText("Seal the bath");
    const form = await startEdit("Seal the bath");
    type(form.getByRole("textbox", { name: "Title" }), "Seal the shower");
    await click(form.getByRole("button", { name: "Save" }));
    await screen.findByText("No tasks yet.");
    expect(screen.getByRole("alert").textContent).toBe(
      "This task was deleted. The list has been refreshed.",
    );
    expect(document.activeElement).toBe(emptyState());
  });
});

describe("TaskListScreen delete", () => {
  async function askToDelete(title: string) {
    openMenu(title);
    await choose("Delete");
    return screen.findByRole("alertdialog", { name: `Delete “${title}”?` });
  }

  it("asks first and removes the row only after the server confirms", async () => {
    const del = gate();
    handlers.set(`DELETE ${taskUrl(seal.id)}`, () => del.promise);
    await renderLoaded();
    const dialog = await askToDelete("Seal the bath");
    await click(within(dialog).getByRole("button", { name: "Delete task" }));
    expect(calls("DELETE", taskUrl(seal.id))).toHaveLength(1);
    expect(within(dialog).getByRole("button", { name: "Deleting…" })).toBeDefined();
    expect(rows()).toHaveLength(2);

    serverTasks = [tile];
    del.open(ok(null));
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(list()));
  });

  it("keeps the dialog open with the failure when the delete fails", async () => {
    handlers.set(`DELETE ${taskUrl(seal.id)}`, () =>
      fail(500, "internal_error", "Something went wrong"),
    );
    await renderLoaded();
    const dialog = await askToDelete("Seal the bath");
    await click(within(dialog).getByRole("button", { name: "Delete task" }));
    expect(await within(dialog).findByText("Could not delete the task. Try again.")).toBeDefined();
    expect(screen.getByRole("alertdialog")).toBe(dialog);
    expect(rows()).toHaveLength(2);
  });

  it("treats a 404 as deleted elsewhere: the dialog closes and the refetch removes the row", async () => {
    handlers.set(`DELETE ${taskUrl(seal.id)}`, () => fail(404, "not_found", "Task not found"));
    await renderLoaded();
    const dialog = await askToDelete("Seal the bath");
    serverTasks = [tile];
    await click(within(dialog).getByRole("button", { name: "Delete task" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await waitFor(() => expect(rows()).toHaveLength(1));
  });
});

describe("TaskListScreen subtasks", () => {
  const own = { minGrosze: 100_000, maxGrosze: 200_000 };
  const bath = view("Bathroom", { estimate: own });
  const subtask = (
    title: string,
    estimate: SubtaskView["estimate"] = null,
    description: string | null = null,
  ): SubtaskView => ({
    id: crypto.randomUUID(),
    title,
    description,
    estimate,
    completed: false,
    important: false,
    urgent: false,
    places: [],
    pendingPurchases: [],
    requiresPurchase: false,
    position: "a0",
  });
  const range = (min: number, max = min) => ({ minGrosze: min * 100, maxGrosze: max * 100 });
  const prime = subtask("Prime", range(300, 400));
  const grout = subtask("Grout", range(500));
  /** The server's parent: the sum of its subtasks' estimates and the count of those without. */
  const withSubtasks = (
    parent: TaskView,
    subtasks: SubtaskView[],
    estimate: TaskView["estimate"],
  ): TaskView => ({
    ...parent,
    estimate: subtasks.length === 0 ? parent.estimate : estimate,
    unestimatedSubtasks: subtasks.filter((item) => item.estimate === null).length,
    subtasks,
  });

  /** The row of a task or subtask by its title (a task's row also holds its subtasks). */
  const rowOf = (title: string) =>
    rows().find((row) => row.querySelector('[data-slot="task-title"]')?.textContent === title);
  const subtaskList = (title: string) =>
    screen.getByRole("list", { name: `Subtasks of “${title}”` });
  const subtaskForm = () =>
    within(screen.getByRole("textbox", { name: "New subtask" }).closest("form")!);
  const noticeOf = (title: string) =>
    within(rowOf(title)!)
      .queryAllByRole("status")
      .map((region) => region.textContent)
      .join("");
  const sumStarted = (title: string) =>
    `The estimate of “${title}” is now the sum of its subtasks. Your amount is kept and comes back if you delete all subtasks.`;

  /** Renders the screen and waits for the server's rows. */
  async function renderRows() {
    const harness = renderScreen();
    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    return harness;
  }

  async function startSubtask(title: string) {
    openMenu(title);
    await choose("Add subtask");
    return subtaskForm();
  }

  it("shows subtasks nested under their task with their own estimates and the task's sum", async () => {
    const tiles = subtask("Buy the tiles", null, "Matt, 30 × 60.");
    serverTasks = [withSubtasks(bath, [prime, grout, tiles], range(800, 900))];
    await renderRows();
    const row = rowOf("Bathroom")!;
    expect(estimateOf(row)).toBe(pln("800–900_zł"));
    expect(within(row).getByText("0 of 3 subtasks completed")).toBeDefined();
    expect(within(row).getByText("1 subtask without an estimate")).toBeDefined();
    await click(screen.getByRole("button", { name: "Bathroom" }));
    const nested = subtaskList("Bathroom");
    expect(nested.closest("li")).toBe(row);
    expect(estimateOf(rowOf("Prime"))).toBe(pln("300–400_zł"));
    expect(estimateOf(rowOf("Grout"))).toBe(pln("500_zł"));
    expect(within(rowOf("Buy the tiles")!).getByText("No estimate")).toBeDefined();
    await click(within(nested).getByRole("button", { name: "Buy the tiles" }));
    expect(screen.getByText("Matt, 30 × 60.")).toBeDefined();
  });

  it("shows No estimate and the count when no subtask has an estimate", async () => {
    serverTasks = [withSubtasks(bath, [subtask("Prime"), subtask("Grout")], null)];
    await renderRows();
    const row = rowOf("Bathroom")!;
    expect(estimateOf(row)).toBe("No estimate");
    expect(within(row).getByText("2 subtasks without an estimate")).toBeDefined();
  });

  it("adds a subtask: pending under its task, the task's figure unchanged until the server's task arrives", async () => {
    serverTasks = [bath, seal];
    const post = gate();
    handlers.set(`POST ${TASKS_URL}`, () => post.promise);
    const { cached } = await renderRows();
    const form = await startSubtask("Bathroom");
    expect(document.activeElement).toBe(form.getByRole("textbox", { name: "New subtask" }));
    type(form.getByRole("textbox", { name: "New subtask" }), "Prime");
    type(amountField(form), "300");
    type(upToField(form), "400");
    await click(form.getByRole("button", { name: "Description" }));
    type(form.getByRole("textbox", { name: /^Description/ }), "Two coats");
    await click(form.getByRole("button", { name: "Add" }));

    expect(sent("POST", TASKS_URL)).toEqual({
      title: "Prime",
      description: "Two coats",
      estimate: range(300, 400),
      parentId: bath.id,
      placeIds: [],
    });
    const pending = await waitFor(() => {
      const found = rowOf("Prime");
      expect(found).toBeDefined();
      return found!;
    });
    expect(subtaskList("Bathroom").contains(pending)).toBe(true);
    expect(pending.querySelector("[data-pending]")).not.toBeNull();
    expect(within(pending).getByText("Saving…")).toBeDefined();
    const parentRow = rowOf("Bathroom")!;
    expect(estimateOf(parentRow)).toBe(pln("1_000–2_000_zł"));
    expect(within(parentRow).queryByText("0 of 1 subtask completed")).toBeNull();
    expect(cached()?.[0]).toMatchObject({ estimate: own, unestimatedSubtasks: 0 });
    openMenu("Prime");
    expect(screen.getByRole("menuitem", { name: "Edit" }).getAttribute("aria-disabled")).toBe(
      "true",
    );
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });

    const created = { ...prime, description: "Two coats" };
    const answer = withSubtasks(bath, [created], range(300, 400));
    serverTasks = [answer, seal];
    post.open(ok(answer));
    await waitFor(() => expect(document.querySelector("[data-pending]")).toBeNull());

    expect(estimateOf(rowOf("Bathroom"))).toBe(pln("300–400_zł"));
    expect(within(rowOf("Bathroom")!).getByText("0 of 1 subtask completed")).toBeDefined();
    expect(estimateOf(rowOf("Prime"))).toBe(pln("300–400_zł"));
    expect(rowOf("Prime")?.querySelector(".row-highlight")).not.toBeNull();
    expect(rowOf("Prime")?.contains(scrollIntoView.mock.contexts.at(-1) as Node)).toBe(true);
    expect(noticeOf("Bathroom")).toBe(sumStarted("Bathroom"));
    // One subtask per opening; "Add subtask" takes focus for the next (decision F7).
    expect(screen.queryByRole("textbox", { name: "New subtask" })).toBeNull();
    expect(document.activeElement).toBe(
      within(rowOf("Bathroom")!).getByRole("button", { name: "Add subtask" }),
    );
    await waitFor(() => expect(calls("GET", TASKS_URL)).toHaveLength(2));
  });

  it("gives no first-subtask message to a task that had a subtask or no estimate of its own", async () => {
    const hall = view("Hall");
    serverTasks = [withSubtasks(bath, [prime], range(300, 400)), hall];
    handlers.set(`POST ${TASKS_URL}`, (body) => {
      const { title, parentId } = body as { title: string; parentId: string };
      const parent = serverTasks.find((task) => task.id === parentId)!;
      const added = subtask(title);
      const answer = withSubtasks(parent, [...parent.subtasks, added], parent.estimate);
      serverTasks = serverTasks.map((task) => (task.id === parentId ? answer : task));
      return ok(answer);
    });
    await renderRows();
    let form = await startSubtask("Bathroom");
    type(form.getByRole("textbox", { name: "New subtask" }), "Grout");
    await click(form.getByRole("button", { name: "Add" }));
    await waitFor(() =>
      expect(within(rowOf("Bathroom")!).getByText("0 of 2 subtasks completed")).toBeDefined(),
    );
    expect(noticeOf("Bathroom")).toBe("");

    form = await startSubtask("Hall");
    type(form.getByRole("textbox", { name: "New subtask" }), "Sweep");
    await click(form.getByRole("button", { name: "Add" }));
    await waitFor(() =>
      expect(within(rowOf("Hall")!).getByText("0 of 1 subtask completed")).toBeDefined(),
    );
    expect(within(rowOf("Hall")!).getByText("1 subtask without an estimate")).toBeDefined();
    expect(estimateOf(rowOf("Hall"))).toBe("No estimate");
    expect(noticeOf("Hall")).toBe("");
  });

  it("removes the pending subtask and keeps the text when the add fails", async () => {
    serverTasks = [bath];
    handlers.set(`POST ${TASKS_URL}`, () => fail(500, "internal_error", "Something went wrong"));
    const { cached } = await renderRows();
    const form = await startSubtask("Bathroom");
    type(form.getByRole("textbox", { name: "New subtask" }), "Prime");
    await click(form.getByRole("button", { name: "Add" }));
    expect((await form.findByRole("alert")).textContent).toBe("Could not add the task. Try again.");
    expect((form.getByRole("textbox", { name: "New subtask" }) as HTMLInputElement).value).toBe(
      "Prime",
    );
    expect(rowOf("Prime")).toBeUndefined();
    expect(cached()).toEqual([bath]);
  });

  it("on a 404 shows the deleted-task message, refetches and moves focus to the list", async () => {
    serverTasks = [bath, seal];
    handlers.set(`POST ${TASKS_URL}`, () => {
      serverTasks = [seal];
      return fail(404, "not_found", "Task not found");
    });
    await renderRows();
    const get = gate();
    handlers.set(`GET ${TASKS_URL}`, () => get.promise);
    const form = await startSubtask("Bathroom");
    type(form.getByRole("textbox", { name: "New subtask" }), "Prime");
    await click(form.getByRole("button", { name: "Add" }));
    const deleted = "This task was deleted. The list has been refreshed.";
    expect((await form.findByRole("alert")).textContent).toBe(deleted);
    expect(rowOf("Prime")).toBeUndefined();
    expect(calls("GET", TASKS_URL)).toHaveLength(2);

    get.open(ok(serverTasks));
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(screen.getByRole("alert").textContent).toBe(deleted);
    expect(document.activeElement).toBe(list());
  });

  it("changes the task's figure when a subtask's estimate is edited, after the server answers", async () => {
    serverTasks = [withSubtasks(bath, [prime, grout], range(800, 900))];
    const patch = gate();
    handlers.set(`PATCH ${taskUrl(grout.id)}`, () => patch.promise);
    await renderRows();
    await click(screen.getByRole("button", { name: "Bathroom" }));
    const form = await startEdit("Grout");
    expect(amountField(form).value).toBe("500");
    type(amountField(form), "700");
    await click(form.getByRole("button", { name: "Save" }));
    expect(sent("PATCH", taskUrl(grout.id))).toEqual({ estimate: range(700) });
    expect(estimateOf(rowOf("Bathroom"))).toBe(pln("800–900_zł"));

    const answer = withSubtasks(
      bath,
      [prime, { ...grout, estimate: range(700) }],
      range(1000, 1100),
    );
    serverTasks = [answer];
    patch.open(ok(answer));
    await waitFor(() => expect(estimateOf(rowOf("Bathroom"))).toBe(pln("1_000–1_100_zł")));
    expect(estimateOf(rowOf("Grout"))).toBe(pln("700_zł"));
  });

  it("edits a task with subtasks without amount fields: their sum is shown as text", async () => {
    const summed = withSubtasks(bath, [prime, grout], range(800, 900));
    serverTasks = [summed];
    handlers.set(`PATCH ${taskUrl(bath.id)}`, () => saved({ ...summed, title: "Main bathroom" }));
    await renderRows();
    const form = await startEdit("Bathroom");
    expect(form.queryByRole("textbox", { name: /^Amount/ })).toBeNull();
    expect(form.queryByRole("textbox", { name: /^up to/ })).toBeNull();
    const sum = document.querySelector('[data-slot="summed-estimate"]');
    expect(sum?.textContent).toBe(
      pln("Sum of subtasks:800–900_zł") + "Change the amounts on the subtasks.",
    );
    type(form.getByRole("textbox", { name: "Title" }), "Main bathroom");
    await click(form.getByRole("button", { name: "Save" }));
    expect(sent("PATCH", taskUrl(bath.id))).toEqual({ title: "Main bathroom" });
    expect(await screen.findByText("Main bathroom")).toBeDefined();
  });

  it("shows the sum as not there yet when no subtask has an estimate", async () => {
    serverTasks = [withSubtasks(bath, [subtask("Prime")], null)];
    await renderRows();
    await startEdit("Bathroom");
    expect(document.querySelector('[data-slot="summed-estimate"]')?.textContent).toBe(
      "Sum of subtasks:no estimate yetChange the amounts on the subtasks.",
    );
  });

  it("on a 409 keeps the typed title, gives the amounts way to the sum and saves only the title next", async () => {
    serverTasks = [bath];
    const message = "A task with subtasks takes its estimate from them";
    handlers.set(`PATCH ${taskUrl(bath.id)}`, () => {
      // A subtask was added in another tab.
      serverTasks = [withSubtasks(bath, [prime], range(300, 400))];
      return fail(409, "conflict", message);
    });
    await renderRows();
    const form = await startEdit("Bathroom");
    type(form.getByRole("textbox", { name: "Title" }), "Main bathroom");
    type(amountField(form), "1 200");
    await click(form.getByRole("button", { name: "Save" }));
    expect(sent("PATCH", taskUrl(bath.id))).toEqual({
      title: "Main bathroom",
      estimate: range(1200, 2000),
    });
    expect((await form.findByRole("alert")).textContent).toBe(message);
    await waitFor(() => expect(form.queryByRole("textbox", { name: /^Amount/ })).toBeNull());
    expect(document.querySelector('[data-slot="summed-estimate"]')?.textContent).toContain(
      pln("300–400_zł"),
    );
    expect((form.getByRole("textbox", { name: "Title" }) as HTMLInputElement).value).toBe(
      "Main bathroom",
    );

    const answer = { ...withSubtasks(bath, [prime], range(300, 400)), title: "Main bathroom" };
    handlers.set(`PATCH ${taskUrl(bath.id)}`, () => saved(answer));
    await click(form.getByRole("button", { name: "Save" }));
    expect(calls("PATCH", taskUrl(bath.id))[1]?.[1]?.body).toBe(
      JSON.stringify({ title: "Main bathroom" }),
    );
    expect(await screen.findByText("Main bathroom")).toBeDefined();
  });

  it("never sends an estimate from a form opened with the sum, even when a refetch shows the subtasks gone", async () => {
    // Regression: the last subtask was deleted in another tab while this edit form was open.
    serverTasks = [withSubtasks(bath, [prime], range(300, 400))];
    const { client } = await renderRows();
    const form = await startEdit("Bathroom");
    expect(form.queryByRole("textbox", { name: /^Amount/ })).toBeNull();

    serverTasks = [bath];
    await act(() => client.refetchQueries({ queryKey: queryKeys.tasks(LIST) }));
    await waitFor(() => expect(form.queryByRole("textbox", { name: /^Amount/ })).not.toBeNull());
    // The amount fields are back, empty, though the task's own figure is 1 000–2 000 zł.
    expect(amountField(form).value).toBe("");
    expect(upToField(form).value).toBe("");

    handlers.set(`PATCH ${taskUrl(bath.id)}`, () => saved({ ...bath, title: "Main bathroom" }));
    type(form.getByRole("textbox", { name: "Title" }), "Main bathroom");
    await click(form.getByRole("button", { name: "Save" }));
    expect(sent("PATCH", taskUrl(bath.id))).toEqual({ title: "Main bathroom" });
    expect(await screen.findByText("Main bathroom")).toBeDefined();
    expect(estimateOf(rowOf("Main bathroom"))).toBe(pln("1_000–2_000_zł"));
  });

  it("saves amounts typed into the fields that appear when a refetch shows the subtasks gone", async () => {
    serverTasks = [withSubtasks(bath, [prime], range(300, 400))];
    const { client } = await renderRows();
    const form = await startEdit("Bathroom");
    serverTasks = [bath];
    await act(() => client.refetchQueries({ queryKey: queryKeys.tasks(LIST) }));
    await waitFor(() => expect(form.queryByRole("textbox", { name: /^Amount/ })).not.toBeNull());

    handlers.set(`PATCH ${taskUrl(bath.id)}`, () => saved({ ...bath, estimate: range(1500) }));
    type(amountField(form), "1 500");
    await click(form.getByRole("button", { name: "Save" }));
    expect(sent("PATCH", taskUrl(bath.id))).toEqual({ estimate: range(1500) });
    await waitFor(() => expect(estimateOf(rowOf("Bathroom"))).toBe(pln("1_500_zł")));
  });

  it.each([
    ["invalid text", "abc", "2 000"],
    ["a reversed range", "2 000", "1 500"],
  ])(
    "saves the title when a refetch brings the first subtask while the amounts hold %s",
    async (_, amount, upTo) => {
      // Regression: the first subtask was added in another tab while this edit form was open. The
      // amounts typed before are hidden behind the sum, so they must not block the save.
      serverTasks = [bath];
      const { client } = await renderRows();
      const form = await startEdit("Bathroom");
      type(form.getByRole("textbox", { name: "Title" }), "Main bathroom");
      type(amountField(form), amount);
      type(upToField(form), upTo);

      const summed = withSubtasks(bath, [prime], range(300, 400));
      serverTasks = [summed];
      await act(() => client.refetchQueries({ queryKey: queryKeys.tasks(LIST) }));
      await waitFor(() => expect(form.queryByRole("textbox", { name: /^Amount/ })).toBeNull());

      handlers.set(`PATCH ${taskUrl(bath.id)}`, () => saved({ ...summed, title: "Main bathroom" }));
      await click(form.getByRole("button", { name: "Save" }));
      expect(sent("PATCH", taskUrl(bath.id))).toEqual({ title: "Main bathroom" });
      expect(await screen.findByText("Main bathroom")).toBeDefined();
      expect(screen.queryByRole("form", { name: "Edit “Bathroom”" })).toBeNull();
    },
  );

  it("names the subtasks in the delete question of their task", async () => {
    serverTasks = [withSubtasks(bath, [prime, grout], range(800, 900))];
    await renderRows();
    openMenu("Bathroom");
    await choose("Delete");
    expect(
      await screen.findByRole("alertdialog", { name: "Delete “Bathroom” and its 2 subtasks?" }),
    ).toBeDefined();
  });

  it("deletes a subtask: the task's figure follows the server, and its own amount comes back with a message", async () => {
    serverTasks = [withSubtasks(bath, [prime, grout], range(800, 900))];
    const answers = [withSubtasks(bath, [prime], range(300, 400)), withSubtasks(bath, [], null)];
    for (const target of [grout, prime]) {
      handlers.set(`DELETE ${taskUrl(target.id)}`, () => {
        const answer = answers.shift()!;
        serverTasks = [answer];
        return ok(answer);
      });
    }
    await renderRows();
    await click(screen.getByRole("button", { name: "Bathroom" }));

    openMenu("Grout");
    await choose("Delete");
    let dialog = await screen.findByRole("alertdialog", { name: "Delete “Grout”?" });
    await click(within(dialog).getByRole("button", { name: "Delete task" }));
    await waitFor(() => expect(rowOf("Grout")).toBeUndefined());
    expect(estimateOf(rowOf("Bathroom"))).toBe(pln("300–400_zł"));
    expect(noticeOf("Bathroom")).toBe("");

    openMenu("Prime");
    await choose("Delete");
    dialog = await screen.findByRole("alertdialog", { name: "Delete “Prime”?" });
    await click(within(dialog).getByRole("button", { name: "Delete task" }));
    await waitFor(() => expect(rowOf("Prime")).toBeUndefined());
    expect(estimateOf(rowOf("Bathroom"))).toBe(pln("1_000–2_000_zł"));
    expect(within(rowOf("Bathroom")!).queryByText(/^\d+ subtasks?/)).toBeNull();
    expect(noticeOf("Bathroom")).toBe(
      pln("The estimate of “Bathroom” is back to your amount: 1_000–2_000_zł."),
    );
  });

  it("gives no message when the last subtask of a task without its own estimate goes", async () => {
    const hall = view("Hall");
    const sweep = subtask("Sweep", range(50));
    serverTasks = [withSubtasks(hall, [sweep], range(50))];
    handlers.set(`DELETE ${taskUrl(sweep.id)}`, () => {
      serverTasks = [hall];
      return ok(hall);
    });
    await renderRows();
    await click(screen.getByRole("button", { name: "Hall" }));
    openMenu("Sweep");
    await choose("Delete");
    const dialog = await screen.findByRole("alertdialog", { name: "Delete “Sweep”?" });
    await click(within(dialog).getByRole("button", { name: "Delete task" }));
    await waitFor(() => expect(rowOf("Sweep")).toBeUndefined());
    expect(estimateOf(rowOf("Hall"))).toBe("No estimate");
    expect(noticeOf("Hall")).toBe("");
  });

  async function addFirstSubtask() {
    serverTasks = [bath, seal];
    handlers.set(`POST ${TASKS_URL}`, () => {
      const answer = withSubtasks(bath, [prime], range(300, 400));
      serverTasks = [answer, seal];
      return ok(answer);
    });
    const harness = await renderRows();
    const form = await startSubtask("Bathroom");
    type(form.getByRole("textbox", { name: "New subtask" }), "Prime");
    await click(form.getByRole("button", { name: "Add" }));
    await waitFor(() => expect(noticeOf("Bathroom")).toBe(sumStarted("Bathroom")));
    return harness;
  }

  it("keeps a roll-up message until the next change", async () => {
    await addFirstSubtask();
    handlers.set(`PATCH ${taskUrl(seal.id)}`, () => saved({ ...seal, title: "Seal the shower" }));
    const form = await startEdit("Seal the bath");
    type(form.getByRole("textbox", { name: "Title" }), "Seal the shower");
    await click(form.getByRole("button", { name: "Save" }));
    expect(noticeOf("Bathroom")).toBe("");
    expect(await screen.findByText("Seal the shower")).toBeDefined();
  });

  it("comes back without a roll-up message after the page was hidden", async () => {
    const { show } = await addFirstSubtask();
    act(() => show(false));
    act(() => show(true));
    expect(noticeOf("Bathroom")).toBe("");
  });
});

describe("TaskListScreen completion", () => {
  const completionUrl = (id: string) => `/api/tasks/${id}/completion`;
  const plaster: SubtaskView = {
    id: crypto.randomUUID(),
    title: "Plaster",
    description: null,
    estimate: null,
    completed: false,
    important: false,
    urgent: false,
    places: [],
    pendingPurchases: [],
    requiresPurchase: false,
    position: "a0",
  };
  const bath = view("Bathroom", { position: "a2", subtasks: [plaster] });
  const titles = () =>
    Array.from(document.querySelectorAll<HTMLElement>('ul[aria-label="Tasks"] > li')).map(
      (item) => item.querySelector('[data-slot="task-title"]')?.textContent,
    );
  const box = (title: string) =>
    screen.getByRole("checkbox", { name: `Complete “${title}”` }) as HTMLButtonElement;
  const rowOf = (title: string) =>
    rows().find((row) => row.querySelector('[data-slot="task-title"]')?.textContent === title);
  const alertOf = (title: string) =>
    within(rowOf(title)!)
      .queryAllByRole("alert")
      .map((region) => region.textContent)
      .join("");
  const statusOf = (title: string) =>
    within(rowOf(title)!)
      .queryAllByRole("status")
      .map((region) => region.textContent)
      .join("");
  /** Renders the screen and waits for the server's rows. */
  async function renderRows() {
    const harness = renderScreen();
    await waitFor(() => expect(rows().length).toBeGreaterThan(0));
    return harness;
  }
  const openRow = (title: string) => click(screen.getByRole("button", { name: title }));
  const checked = (title: string) => box(title).getAttribute("aria-checked");
  /** The server answers a completion with the task that holds the row and keeps it. */
  const answer = (task: TaskView) => () => saved(task);

  beforeEach(() => {
    serverTasks = [tile, { ...seal, position: "a1" }];
  });

  it("completes a task without open subtasks at once: checked, last, then the server's row", async () => {
    const put = gate();
    handlers.set(`PUT ${completionUrl(tile.id)}`, () => put.promise);
    await renderLoaded();

    await click(box("Tile the wall"));

    await waitFor(() => expect(checked("Tile the wall")).toBe("true"));
    expect(titles()).toEqual(["Seal the bath", "Tile the wall"]);
    await waitFor(() => expect(sent("PUT", completionUrl(tile.id))).toEqual({ completed: true }));

    await act(async () => put.open(saved({ ...tile, completed: true })));
    await waitFor(() => expect(calls("GET", TASKS_URL)).toHaveLength(2));
    expect(titles()).toEqual(["Seal the bath", "Tile the wall"]);
    expect(box("Tile the wall").getAttribute("aria-checked")).toBe("true");
  });

  it("asks before completing a task with open subtasks; Cancel sends nothing (#20 AC8)", async () => {
    serverTasks = [bath];
    const completed = { ...bath, completed: true, subtasks: [{ ...plaster, completed: true }] };
    handlers.set(`PUT ${completionUrl(bath.id)}`, answer(completed));
    await renderRows();

    await click(box("Bathroom"));
    const dialog = await screen.findByRole("alertdialog", {
      name: "Complete “Bathroom” and its open subtask?",
    });
    await click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(calls("PUT", completionUrl(bath.id))).toHaveLength(0);
    expect(box("Bathroom").getAttribute("aria-checked")).toBe("false");

    await click(box("Bathroom"));
    const again = await screen.findByRole("alertdialog");
    await click(within(again).getByRole("button", { name: "Complete task" }));
    await waitFor(() => expect(checked("Bathroom")).toBe("true"));
    await openRow("Bathroom");
    expect(checked("Plaster")).toBe("true");
    expect(sent("PUT", completionUrl(bath.id))).toEqual({ completed: true });
  });

  it("handles a task removed by a refetch while its completion question is open", async () => {
    serverTasks = [bath, tile];
    const { client } = await renderRows();
    await click(box("Bathroom"));
    const dialog = await screen.findByRole("alertdialog");

    serverTasks = [tile];
    await act(() => client.refetchQueries({ queryKey: queryKeys.tasks(LIST) }));
    await waitFor(() => expect(rowOf("Bathroom")).toBeUndefined());
    await click(within(dialog).getByRole("button", { name: "Complete task" }));

    expect(
      await screen.findByText("This task was deleted. The list has been refreshed."),
    ).toBeDefined();
    expect(calls("PUT", completionUrl(bath.id))).toHaveLength(0);
    await waitFor(() => expect(document.activeElement).toBe(list()));
  });

  it("reopens a completed task first in the list", async () => {
    const done = { ...seal, position: "a1", completed: true };
    serverTasks = [tile, done];
    handlers.set(
      `PUT ${completionUrl(seal.id)}`,
      answer({ ...done, completed: false, position: "Zz" }),
    );
    await renderLoaded();
    expect(titles()).toEqual(["Tile the wall", "Seal the bath"]);

    await click(box("Seal the bath"));

    await waitFor(() => expect(titles()).toEqual(["Seal the bath", "Tile the wall"]));
    expect(sent("PUT", completionUrl(seal.id))).toEqual({ completed: false });
    await waitFor(() => expect(calls("GET", TASKS_URL)).toHaveLength(2));
    expect(titles()).toEqual(["Seal the bath", "Tile the wall"]);
  });

  it("puts a refused completion back with a message in its row until the next change (s04.28)", async () => {
    serverTasks = [tile, { ...seal, position: "a1" }];
    handlers.set(`PUT ${completionUrl(tile.id)}`, () =>
      fail(500, "internal_error", "Something went wrong"),
    );
    await renderLoaded();

    await click(box("Tile the wall"));

    await waitFor(() =>
      expect(alertOf("Tile the wall")).toBe(
        "Could not save “Tile the wall”. It is back as it was.",
      ),
    );
    expect(box("Tile the wall").getAttribute("aria-checked")).toBe("false");
    expect(titles()).toEqual(["Tile the wall", "Seal the bath"]);

    handlers.set(`PUT ${completionUrl(seal.id)}`, answer({ ...seal, completed: true }));
    await click(box("Seal the bath"));
    expect(alertOf("Tile the wall")).toBe("");
  });

  it("shows a refused subtask toggle in the subtask's row", async () => {
    serverTasks = [bath];
    handlers.set(`PUT ${completionUrl(plaster.id)}`, () =>
      fail(409, "conflict", "Please try again"),
    );
    await renderRows();
    await openRow("Bathroom");

    await click(box("Plaster"));

    await waitFor(() =>
      expect(alertOf("Plaster")).toBe("Could not save “Plaster”. It is back as it was."),
    );
    expect(box("Plaster").getAttribute("aria-checked")).toBe("false");
  });

  it("treats a 404 as deleted elsewhere: the refetch removes the row and the message shows", async () => {
    serverTasks = [tile, { ...seal, position: "a1" }];
    handlers.set(`PUT ${completionUrl(tile.id)}`, () => {
      serverTasks = [{ ...seal, position: "a1" }];
      return fail(404, "not_found", "Task not found");
    });
    await renderLoaded();

    await click(box("Tile the wall"));

    expect(
      await screen.findByText("This task was deleted. The list has been refreshed."),
    ).toBeDefined();
    expect(titles()).toEqual(["Seal the bath"]);
  });

  it("explains a subtask add refused because the task was completed elsewhere (Q3)", async () => {
    serverTasks = [bath];
    handlers.set(`POST ${TASKS_URL}`, () => {
      serverTasks = [{ ...bath, completed: true, subtasks: [{ ...plaster, completed: true }] }];
      return fail(409, "conflict", "Task is completed");
    });
    await renderRows();
    openMenu("Bathroom");
    await choose("Add subtask");
    const form = within(screen.getByRole("textbox", { name: "New subtask" }).closest("form")!);
    type(form.getByRole("textbox", { name: "New subtask" }), "Grout");
    await click(form.getByRole("button", { name: "Add" }));

    await waitFor(() =>
      expect(statusOf("Bathroom")).toBe("Could not add “Grout”. “Bathroom” is completed."),
    );
    await waitFor(() => expect(screen.queryByRole("textbox", { name: "New subtask" })).toBeNull());
    expect(box("Bathroom").getAttribute("aria-checked")).toBe("true");
  });
});

describe("TaskListScreen markers (#18)", () => {
  const grout: SubtaskView = {
    id: crypto.randomUUID(),
    title: "Grout",
    description: null,
    estimate: null,
    completed: false,
    important: false,
    urgent: false,
    places: [],
    pendingPurchases: [],
    requiresPurchase: false,
    position: "a0",
  };
  const bath = view("Bathroom", { position: "a2", subtasks: [grout] });
  const rowOf = (title: string) =>
    rows().find((row) => row.querySelector('[data-slot="task-title"]')?.textContent === title);
  /** The marker words on a row's own meta line (not its subtasks'). */
  const wordsOf = (title: string) =>
    Array.from(rowOf(title)?.querySelectorAll('[data-slot="marker"]') ?? [])
      .filter((word) => word.closest('[data-slot="task-row"]') === rowOf(title))
      .map((word) => word.textContent);
  const alertOf = (title: string) =>
    within(rowOf(title)!)
      .queryAllByRole("alert")
      .map((region) => region.textContent)
      .join("");
  const mark = async (title: string, marker: "Important" | "Urgent") => {
    openMenu(title);
    await click(screen.getByRole("menuitemcheckbox", { name: marker }));
  };
  const menuChecked = (title: string, marker: "Important" | "Urgent") => {
    openMenu(title);
    const state = screen
      .getByRole("menuitemcheckbox", { name: marker })
      .getAttribute("aria-checked");
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    return state;
  };
  const patches = (id: string) =>
    calls("PATCH", taskUrl(id)).map(([, init]) => JSON.parse(String(init!.body)) as unknown);

  beforeEach(() => {
    serverTasks = [tile, { ...seal, position: "a1" }, bath];
  });

  it("marks a task important at once, sends only that marker and keeps it after the answer (AC1)", async () => {
    const patch = gate();
    handlers.set(`PATCH ${taskUrl(tile.id)}`, () => patch.promise);
    await renderLoaded();

    await mark("Tile the wall", "Important");

    await waitFor(() => expect(wordsOf("Tile the wall")).toEqual(["Important"]));
    expect(menuChecked("Tile the wall", "Important")).toBe("true");
    expect(menuChecked("Tile the wall", "Urgent")).toBe("false");
    await waitFor(() => expect(patches(tile.id)).toEqual([{ important: true }]));

    await act(async () => patch.open(saved({ ...tile, important: true })));
    await waitFor(() => expect(calls("GET", TASKS_URL)).toHaveLength(2));
    expect(wordsOf("Tile the wall")).toEqual(["Important"]);
    expect(wordsOf("Seal the bath")).toEqual([]);
  });

  it("shows both markers when both are set, and clearing urgent keeps important (AC2, AC3)", async () => {
    handlers.set(`PATCH ${taskUrl(tile.id)}`, (body) => {
      const [current] = serverTasks;
      return saved({ ...current!, ...(body as Partial<TaskView>) });
    });
    await renderLoaded();

    await mark("Tile the wall", "Important");
    await mark("Tile the wall", "Urgent");
    await waitFor(() => expect(wordsOf("Tile the wall")).toEqual(["Important", "Urgent"]));
    await waitFor(() => expect(patches(tile.id)).toHaveLength(2));

    await mark("Tile the wall", "Urgent");

    await waitFor(() => expect(wordsOf("Tile the wall")).toEqual(["Important"]));
    await waitFor(() =>
      expect(patches(tile.id)).toEqual([{ important: true }, { urgent: true }, { urgent: false }]),
    );
    await waitFor(() => expect(calls("GET", TASKS_URL).length).toBeGreaterThan(1));
    expect(wordsOf("Tile the wall")).toEqual(["Important"]);
  });

  it("marks a subtask without marking its task (AC4)", async () => {
    handlers.set(`PATCH ${taskUrl(grout.id)}`, () =>
      saved({ ...bath, subtasks: [{ ...grout, urgent: true }] }),
    );
    await renderLoaded();
    await click(screen.getByRole("button", { name: "Bathroom" }));

    await mark("Grout", "Urgent");

    await waitFor(() => expect(wordsOf("Grout")).toEqual(["Urgent"]));
    expect(wordsOf("Bathroom")).toEqual([]);
    expect(patches(grout.id)).toEqual([{ urgent: true }]);
    await waitFor(() => expect(calls("GET", TASKS_URL)).toHaveLength(2));
    expect(wordsOf("Grout")).toEqual(["Urgent"]);
    expect(wordsOf("Bathroom")).toEqual([]);
  });

  it("puts a refused marker back with a message in its row until the next change", async () => {
    handlers.set(`PATCH ${taskUrl(tile.id)}`, () =>
      fail(500, "internal_error", "Something went wrong"),
    );
    await renderLoaded();

    await mark("Tile the wall", "Urgent");

    await waitFor(() =>
      expect(alertOf("Tile the wall")).toBe(
        "Could not save “Tile the wall”. It is back as it was.",
      ),
    );
    expect(wordsOf("Tile the wall")).toEqual([]);

    handlers.set(`PATCH ${taskUrl(seal.id)}`, () => saved({ ...seal, important: true }));
    await mark("Seal the bath", "Important");
    expect(alertOf("Tile the wall")).toBe("");
  });

  it("treats a 404 as deleted elsewhere: the refetch removes the row and the message shows", async () => {
    handlers.set(`PATCH ${taskUrl(tile.id)}`, () => {
      serverTasks = serverTasks.filter((task) => task.id !== tile.id);
      return fail(404, "not_found", "Task not found");
    });
    await renderLoaded();

    await mark("Tile the wall", "Important");

    expect(
      await screen.findByText("This task was deleted. The list has been refreshed."),
    ).toBeDefined();
    expect(rowOf("Tile the wall")).toBeUndefined();
  });
});

describe("TaskListScreen reorder (#17)", () => {
  const grout: SubtaskView = {
    id: crypto.randomUUID(),
    title: "Grout",
    description: null,
    estimate: null,
    completed: false,
    important: false,
    urgent: false,
    places: [],
    pendingPurchases: [],
    requiresPurchase: false,
    position: "a0",
  };
  const prime: SubtaskView = { ...grout, id: crypto.randomUUID(), title: "Prime", position: "a1" };
  const top = { ...tile, position: "a0" };
  const second = { ...seal, position: "a1" };
  const bath = view("Bathroom", { position: "a2", subtasks: [grout, prime] });
  const positionUrl = (id: string) => `/api/tasks/${id}/position`;
  const titles = () =>
    rows()
      .filter((row) => row.closest('ul[aria-label="Tasks"] > li ul') === null)
      .map((row) => row.querySelector('[data-slot="task-title"]')?.textContent);
  const rowOf = (title: string) =>
    rows().find((row) => row.querySelector('[data-slot="task-title"]')?.textContent === title);
  const alertOf = (title: string) =>
    within(rowOf(title)!)
      .queryAllByRole("alert")
      .map((region) => region.textContent)
      .join("");
  const handles = () => screen.queryAllByRole("button", { name: /^Move “/ });
  const moveItems = (title: string) => {
    openMenu(title);
    const items = screen
      .queryAllByRole("menuitem")
      .map((item) => item.textContent)
      .filter((text) => text?.startsWith("Move"));
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    return items;
  };

  beforeEach(() => {
    serverTasks = [top, second, bath];
  });

  it("moves a task down at once and sends only its new neighbours (AC1, AC6)", async () => {
    const put = gate();
    handlers.set(`PUT ${positionUrl(top.id)}`, () => put.promise);
    await renderLoaded();

    openMenu("Tile the wall");
    await choose("Move down");

    await waitFor(() => expect(titles()).toEqual(["Seal the bath", "Tile the wall", "Bathroom"]));
    expect(sent("PUT", positionUrl(top.id))).toEqual({ afterId: second.id, beforeId: bath.id });
    await act(async () => put.open(saved({ ...top, position: "a1V" })));
    await waitFor(() => expect(calls("GET", TASKS_URL)).toHaveLength(2));
    expect(titles()).toEqual(["Seal the bath", "Tile the wall", "Bathroom"]);
  });

  it("moves a subtask within its task (AC4)", async () => {
    handlers.set(`PUT ${positionUrl(prime.id)}`, () =>
      saved({ ...bath, subtasks: [grout, { ...prime, position: "Zz" }] }),
    );
    await renderLoaded();
    await click(screen.getByRole("button", { name: "Bathroom" }));

    openMenu("Prime");
    await choose("Move up");

    expect(sent("PUT", positionUrl(prime.id))).toEqual({ afterId: null, beforeId: grout.id });
    await waitFor(() =>
      expect(
        within(screen.getByRole("list", { name: "Subtasks of “Bathroom”" }))
          .getAllByRole("listitem")
          .map((item) => item.querySelector('[data-slot="task-title"]')?.textContent),
      ).toEqual(["Prime", "Grout"]),
    );
  });

  it("puts a refused move back with a message in its row (s04.24)", async () => {
    handlers.set(`PUT ${positionUrl(top.id)}`, () =>
      fail(409, "conflict", "The list changed. Try again."),
    );
    await renderLoaded();

    openMenu("Tile the wall");
    await choose("Move down");

    await waitFor(() =>
      expect(alertOf("Tile the wall")).toBe(
        "Could not move “Tile the wall”. It is back where it was.",
      ),
    );
    expect(titles()).toEqual(["Tile the wall", "Seal the bath", "Bathroom"]);
  });

  it("treats a 404 as deleted elsewhere: the refetch removes the row and the message shows", async () => {
    handlers.set(`PUT ${positionUrl(top.id)}`, () => {
      serverTasks = serverTasks.filter((task) => task.id !== top.id);
      return fail(404, "not_found", "Task not found");
    });
    await renderLoaded();

    openMenu("Tile the wall");
    await choose("Move down");

    expect(
      await screen.findByText("This task was deleted. The list has been refreshed."),
    ).toBeDefined();
    expect(rowOf("Tile the wall")).toBeUndefined();
  });

  it("offers reordering only while no filter is on, and again once it is cleared (D25, spec 2026-12-03)", async () => {
    await renderLoaded();
    expect(handles()).toHaveLength(3);
    expect(moveItems("Seal the bath")).toEqual(["Move up", "Move down"]);

    type(screen.getByLabelText("Search titles"), "a");
    expect(handles()).toEqual([]);
    expect(moveItems("Seal the bath")).toEqual([]);

    await click(screen.getByRole("button", { name: "Clear filter" }));
    expect(handles()).toHaveLength(3);
    expect(moveItems("Seal the bath")).toEqual(["Move up", "Move down"]);
  });

  it("offers no reordering while a quick add is saving, and again once it is saved (M-3, P1)", async () => {
    const post = gate();
    handlers.set(`POST ${TASKS_URL}`, () => post.promise);
    await renderLoaded();
    expect(handles()).toHaveLength(3);

    type(titleField(), "Fit the mirror");
    await click(quickAdd().getByRole("button", { name: "Add" }));
    await waitFor(() => expect(document.querySelector("[data-pending]")).not.toBeNull());
    expect(handles()).toEqual([]);
    expect(moveItems("Seal the bath")).toEqual([]);

    await act(async () => post.open(created(view("Fit the mirror", { position: "a3" }))));
    await waitFor(() => expect(document.querySelector("[data-pending]")).toBeNull());
    expect(handles()).toHaveLength(4);
    expect(moveItems("Seal the bath")).toEqual(["Move up", "Move down"]);
  });

  it("offers reordering again when the quick add fails", async () => {
    const post = gate();
    handlers.set(`POST ${TASKS_URL}`, () => post.promise);
    await renderLoaded();

    type(titleField(), "Fit the mirror");
    await click(quickAdd().getByRole("button", { name: "Add" }));
    await waitFor(() => expect(handles()).toEqual([]));

    await act(async () => post.open(fail(500, "internal_error", "Something went wrong")));
    await waitFor(() => expect(handles()).toHaveLength(3));
  });

  it("pauses the whole list while a subtask add is saving, its task staying open (M-3, P10)", async () => {
    const post = gate();
    handlers.set(`POST ${TASKS_URL}`, () => post.promise);
    await renderLoaded();
    await click(screen.getByRole("button", { name: "Bathroom" }));
    expect(handles()).toHaveLength(5);

    openMenu("Bathroom");
    await choose("Add subtask");
    const form = within(screen.getByRole("textbox", { name: "New subtask" }).closest("form")!);
    type(form.getByRole("textbox", { name: "New subtask" }), "Seal");
    await click(form.getByRole("button", { name: "Add" }));

    await waitFor(() => expect(rowOf("Seal")).toBeDefined());
    expect(handles()).toEqual([]);
    expect(moveItems("Tile the wall")).toEqual([]);
    expect(moveItems("Grout")).toEqual([]);

    const sealSubtask = { ...grout, id: crypto.randomUUID(), title: "Seal", position: "a2" };
    await act(async () => post.open(saved({ ...bath, subtasks: [grout, prime, sealSubtask] })));
    await waitFor(() => expect(document.querySelector("[data-pending]")).toBeNull());
    expect(handles()).toHaveLength(6);
  });
});

describe("TaskListScreen places (#19)", () => {
  const salon: PlaceView = { id: crypto.randomUUID(), name: "Salon", color: 1 };
  const kuchnia: PlaceView = { id: crypto.randomUUID(), name: "Kuchnia", color: 4 };
  const tickUrl = (taskId: string, placeId: string) => `/api/tasks/${taskId}/places/${placeId}`;
  const placeUrl = (placeId: string) => `/api/places/${placeId}`;
  const rowOf = (title: string) =>
    rows().find((row) => row.querySelector('[data-slot="task-title"]')?.textContent === title);
  /** The place names on a row (its tags). */
  const tagsOf = (title: string) =>
    Array.from(rowOf(title)?.querySelectorAll('[data-slot="place-tag"]') ?? []).map(
      (tag) => tag.textContent,
    );
  const alertOf = (title: string) =>
    within(rowOf(title)!)
      .queryAllByRole("alert")
      .map((region) => region.textContent)
      .join("");
  const openPlaces = async (title: string) => {
    openMenu(title);
    await choose("Places…");
  };
  const picker = () => within(document.querySelector<HTMLElement>('[data-slot="place-picker"]')!);
  const pressIn = (name: string) => click(picker().getByRole("button", { name }));

  beforeEach(() => {
    // Radix measures the hidden input of a colour radio inside a form; jsdom has no ResizeObserver.
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    serverPlaces = [salon, kuchnia];
    serverTasks = [tile, { ...seal, places: [kuchnia] }];
  });

  it("ticks a place at once, PUTs it and keeps it after the answer (AC2)", async () => {
    const put = gate();
    handlers.set(`PUT ${tickUrl(tile.id, salon.id)}`, () => put.promise);
    await renderLoaded();

    await openPlaces("Tile the wall");
    await click(picker().getByRole("checkbox", { name: "Salon" }));

    await waitFor(() => expect(tagsOf("Tile the wall")).toEqual(["Salon"]));
    await act(async () => put.open(saved({ ...tile, places: [salon] })));
    await waitFor(() => expect(calls("GET", TASKS_URL)).toHaveLength(2));
    expect(tagsOf("Tile the wall")).toEqual(["Salon"]);
    expect(tagsOf("Seal the bath")).toEqual(["Kuchnia"]);
  });

  it("puts a refused tick back with the row message", async () => {
    handlers.set(`DELETE ${tickUrl(seal.id, kuchnia.id)}`, () =>
      fail(500, "internal_error", "Something went wrong"),
    );
    await renderLoaded();

    await openPlaces("Seal the bath");
    await click(picker().getByRole("checkbox", { name: "Kuchnia" }));

    await waitFor(() =>
      expect(alertOf("Seal the bath")).toBe(
        "Could not save “Seal the bath”. It is back as it was.",
      ),
    );
    expect(tagsOf("Seal the bath")).toEqual(["Kuchnia"]);
  });

  it("says a tick went back when its place was deleted elsewhere, and refetches the places", async () => {
    handlers.set(`PUT ${tickUrl(tile.id, salon.id)}`, () => {
      serverPlaces = [kuchnia];
      return fail(404, "not_found", "Place not found");
    });
    await renderLoaded();

    await openPlaces("Tile the wall");
    await click(picker().getByRole("checkbox", { name: "Salon" }));

    await waitFor(() =>
      expect(alertOf("Tile the wall")).toBe(
        "Could not save “Tile the wall”. It is back as it was.",
      ),
    );
    await waitFor(() => expect(calls("GET", "/api/places")).toHaveLength(2));
    expect(tagsOf("Tile the wall")).toEqual([]);
  });

  it("shows no message for a tick whose place this tab deleted meanwhile (P9)", async () => {
    const put = gate();
    handlers.set(`PUT ${tickUrl(tile.id, salon.id)}`, () => put.promise);
    const { client } = await renderLoaded();

    await openPlaces("Tile the wall");
    await click(picker().getByRole("checkbox", { name: "Salon" }));
    await waitFor(() => expect(calls("PUT", tickUrl(tile.id, salon.id))).toHaveLength(1));
    act(() => client.setQueryData(queryKeys.places(), [kuchnia]));
    serverPlaces = [kuchnia];
    await act(async () => put.open(fail(404, "not_found", "Place not found")));

    await waitFor(() => expect(calls("GET", "/api/places")).toHaveLength(2));
    expect(alertOf("Tile the wall")).toBe("");
    expect(tagsOf("Tile the wall")).toEqual([]);
  });

  it("treats a 404 about the task as deleted elsewhere", async () => {
    handlers.set(`PUT ${tickUrl(tile.id, salon.id)}`, () => {
      serverTasks = serverTasks.filter((task) => task.id !== tile.id);
      return fail(404, "not_found", "Task not found");
    });
    await renderLoaded();

    await openPlaces("Tile the wall");
    await click(picker().getByRole("checkbox", { name: "Salon" }));

    expect(
      await screen.findByText("This task was deleted. The list has been refreshed."),
    ).toBeDefined();
  });

  it("creates a place and ticks it, and keeps a refused name under the field (AC4, AC5)", async () => {
    const jadalnia: PlaceView = { id: crypto.randomUUID(), name: "Jadalnia", color: 9 };
    handlers.set("POST /api/places", (body) => {
      if ((body as { name: string }).name === "Taken") {
        return fail(409, "conflict", "A place with this name already exists.");
      }
      serverPlaces = [...serverPlaces, jadalnia];
      return ok(jadalnia);
    });
    handlers.set(`PUT ${tickUrl(tile.id, jadalnia.id)}`, () =>
      saved({ ...tile, places: [jadalnia] }),
    );
    await renderLoaded();
    await openPlaces("Tile the wall");

    type(picker().getByRole("textbox", { name: "New place" }), "Taken");
    await pressIn("Create");
    expect(await picker().findByText("A place with this name already exists.")).toBeDefined();

    type(picker().getByRole("textbox", { name: "New place" }), "Jadalnia");
    await pressIn("Create");
    await waitFor(() => expect(tagsOf("Tile the wall")).toEqual(["Jadalnia"]));
    expect(picker().getByRole("checkbox", { name: "Jadalnia" }).getAttribute("aria-checked")).toBe(
      "true",
    );
  });

  it("checks a new name against the cached places before sending (AC5)", async () => {
    await renderLoaded();
    await openPlaces("Tile the wall");

    type(picker().getByRole("textbox", { name: "New place" }), "kuchnia");
    await pressIn("Create");

    expect(await picker().findByText("A place with this name already exists.")).toBeDefined();
    expect(calls("POST", "/api/places")).toHaveLength(0);
  });

  it("shows a failed create above the form", async () => {
    handlers.set("POST /api/places", () => fail(500, "internal_error", "Something went wrong"));
    await renderLoaded();
    await openPlaces("Tile the wall");

    type(picker().getByRole("textbox", { name: "New place" }), "Jadalnia");
    await pressIn("Create");

    expect(await picker().findByText("Could not create the place. Try again.")).toBeDefined();
  });

  it("renames a place on every row holding it, and shows a failed save (AC6)", async () => {
    let answer = () => ok({ ...kuchnia, name: "Aneks" });
    handlers.set(`PATCH ${placeUrl(kuchnia.id)}`, () => answer());
    await renderLoaded();
    await openPlaces("Tile the wall");
    await pressIn("Edit places");
    await pressIn("Edit Kuchnia");

    answer = () => fail(500, "internal_error", "Something went wrong");
    type(picker().getByRole("textbox", { name: "Name" }), "Aneks");
    await pressIn("Save");
    expect(await picker().findByText("Could not save the place. Try again.")).toBeDefined();

    answer = () => ok({ ...kuchnia, name: "Aneks" });
    await pressIn("Save");
    await waitFor(() => expect(tagsOf("Seal the bath")).toEqual(["Aneks"]));
    expect(sent("PATCH", placeUrl(kuchnia.id))).toEqual({ name: "Aneks" });
    expect(calls("GET", TASKS_URL)).toHaveLength(1);
  });

  it("deletes a place from every row after asking (AC7)", async () => {
    handlers.set(`DELETE ${placeUrl(kuchnia.id)}`, () => ok(null));
    await renderLoaded();
    await openPlaces("Tile the wall");
    await pressIn("Edit places");
    await pressIn("Edit Kuchnia");
    await pressIn("Delete place");
    await pressIn("Delete place");

    await waitFor(() => expect(tagsOf("Seal the bath")).toEqual([]));
    expect(calls("DELETE", placeUrl(kuchnia.id))).toHaveLength(1);
  });

  it("shows the limit instead of New place at 20 places (AC10)", async () => {
    serverPlaces = Array.from({ length: 20 }, (_, index) => ({
      id: crypto.randomUUID(),
      name: `Place ${index + 1}`,
      color: (index % 10) + 1,
    }));
    await renderLoaded();
    await openPlaces("Tile the wall");

    expect(
      picker().getByText("You can have up to 20 places. Delete one to add another."),
    ).toBeDefined();
    expect(picker().queryByRole("textbox", { name: "New place" })).toBeNull();
  });

  it("shows loading, then a failure with Try again that loads the places (P-1)", async () => {
    const first = gate();
    let load = () => first.promise;
    handlers.set("GET /api/places", () => load());
    await renderLoaded();
    await openPlaces("Tile the wall");
    expect(picker().getByRole("status").textContent).toBe("Loading your places…");

    await act(async () => first.open(fail(500, "internal_error", "Something went wrong")));
    expect(await picker().findByText("Could not load your places.")).toBeDefined();
    expect(picker().queryByText("No places yet.")).toBeNull();
    expect(picker().queryByRole("textbox", { name: "New place" })).toBeNull();
    // The task list keeps working.
    expect(tagsOf("Seal the bath")).toEqual(["Kuchnia"]);

    const second = gate();
    load = () => second.promise;
    await pressIn("Try again");
    expect(picker().getByRole("button", { name: "Trying again…" })).toBeDefined();
    await act(async () => second.open(ok(serverPlaces)));
    expect(await picker().findByRole("checkbox", { name: "Salon" })).toBeDefined();
  });
});

describe("TaskListScreen places while adding (#83)", () => {
  const salon: PlaceView = { id: crypto.randomUUID(), name: "Salon", color: 1 };
  const kuchnia: PlaceView = { id: crypto.randomUUID(), name: "Kuchnia", color: 4 };
  const jadalnia: PlaceView = { id: crypto.randomUUID(), name: "Jadalnia", color: 9 };
  const rowOf = (title: string) =>
    rows().find((row) => row.querySelector('[data-slot="task-title"]')?.textContent === title);
  const tagsOf = (title: string) =>
    Array.from(rowOf(title)?.querySelectorAll('[data-slot="place-tag"]') ?? []).map(
      (tag) => tag.textContent,
    );
  const panel = () => within(screen.getByRole("dialog"));
  const openDraftPicker = (scope = quickAdd()) =>
    click(scope.getByRole("button", { name: "Places…" }));
  const chosenIn = (scope = quickAdd()) =>
    scope.queryByRole("list", { name: "Chosen places" })?.textContent ?? "";

  beforeEach(() => {
    serverPlaces = [salon, kuchnia];
  });

  it("adds a task with the places ticked, shows them on the pending row, then starts with none (AC11, AC14)", async () => {
    const post = gate();
    handlers.set(`POST ${TASKS_URL}`, () => post.promise);
    await renderLoaded();

    await openDraftPicker();
    await click(panel().getByRole("checkbox", { name: "Kuchnia" }));
    await click(panel().getByRole("checkbox", { name: "Salon" }));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    type(titleField(), "Lamp");
    await click(quickAdd().getByRole("button", { name: "Add" }));

    expect(sent("POST", TASKS_URL)).toEqual(
      expect.objectContaining({ title: "Lamp", placeIds: [kuchnia.id, salon.id] }),
    );
    await waitFor(() => expect(tagsOf("Lamp")).toEqual(["Salon", "Kuchnia"]));
    await act(async () => post.open(created(view("Lamp", { places: [salon, kuchnia] }))));
    await waitFor(() => expect(chosenIn()).toBe(""));
    expect(tagsOf("Lamp")).toEqual(["Salon", "Kuchnia"]);
    expect(document.activeElement).toBe(titleField());
  });

  it("creates a place from the draft and saves it with the task, ticking no saved task (AC12)", async () => {
    handlers.set("POST /api/places", () => {
      serverPlaces = [...serverPlaces, jadalnia];
      return ok(jadalnia);
    });
    handlers.set(`POST ${TASKS_URL}`, () => created(view("Table", { places: [jadalnia] })));
    await renderLoaded();

    await openDraftPicker();
    type(panel().getByRole("textbox", { name: "New place" }), "Jadalnia");
    await click(panel().getByRole("button", { name: "Create" }));
    await waitFor(() => expect(chosenIn()).toBe("Jadalnia"));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    type(titleField(), "Table");
    await click(quickAdd().getByRole("button", { name: "Add" }));

    expect(sent("POST", "/api/places")).toEqual({ name: "Jadalnia" });
    expect(sent("POST", TASKS_URL)).toEqual(
      expect.objectContaining({ title: "Table", placeIds: [jadalnia.id] }),
    );
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/places/"))).toBe(false);
    await waitFor(() => expect(tagsOf("Table")).toEqual(["Jadalnia"]));
  });

  it("shows the server's refusal of a new place under its name in the draft picker", async () => {
    // Another tab created it first: the name passes the local check, the server refuses it.
    handlers.set("POST /api/places", () =>
      fail(409, "conflict", "A place with this name already exists."),
    );
    await renderLoaded();

    await openDraftPicker();
    type(panel().getByRole("textbox", { name: "New place" }), "Jadalnia");
    await click(panel().getByRole("button", { name: "Create" }));

    await waitFor(() =>
      expect(panel().getByText("A place with this name already exists.")).toBeDefined(),
    );
    expect(sent("POST", "/api/places")).toEqual({ name: "Jadalnia" });
    expect(chosenIn()).toBe("");
  });

  it("keeps the draft after 404 Place, refetches the places and shows the deleted one (AC14, AC18)", async () => {
    let refused = true;
    handlers.set(`POST ${TASKS_URL}`, () => {
      if (!refused) return created(view("Lamp", { places: [salon] }));
      serverPlaces = [salon];
      return fail(404, "not_found", "Place not found");
    });
    await renderLoaded();

    await openDraftPicker();
    await click(panel().getByRole("checkbox", { name: "Salon" }));
    await click(panel().getByRole("checkbox", { name: "Kuchnia" }));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    type(titleField(), "Lamp");
    await click(quickAdd().getByRole("button", { name: "Add" }));

    await waitFor(() =>
      expect(quickAdd().getByRole("alert").textContent).toContain(
        "A place you chose no longer exists. Check the places, then add again.",
      ),
    );
    await waitFor(() => expect(calls("GET", "/api/places")).toHaveLength(2));
    expect(titleField().value).toBe("Lamp");
    expect(rowOf("Lamp")).toBeUndefined();
    await waitFor(() => expect(chosenIn()).toContain("Deleted place"));

    refused = false;
    await click(quickAdd().getByRole("button", { name: "Remove the deleted place" }));
    await click(quickAdd().getByRole("button", { name: "Add" }));
    expect(calls("POST", TASKS_URL)).toHaveLength(2);
    expect(JSON.parse(String(calls("POST", TASKS_URL)[1]![1]!.body))).toEqual(
      expect.objectContaining({ placeIds: [salon.id] }),
    );
    await waitFor(() => expect(tagsOf("Lamp")).toEqual(["Salon"]));
  });

  it("gives a subtask its own draft and says a place, not the task, is gone on 404 Place (AC13)", async () => {
    serverTasks = [{ ...tile, places: [salon] }, seal];
    let refused = true;
    handlers.set(`POST ${TASKS_URL}`, (body) => {
      if (refused) {
        refused = false;
        return fail(404, "not_found", "Place not found");
      }
      const { title } = body as { title: string };
      const sub = { ...view(title), places: [kuchnia] };
      return saved({ ...serverTasks[0]!, subtasks: [sub] });
    });
    const { cached } = await renderLoaded();

    openMenu("Tile the wall");
    await choose("Add subtask");
    const subtaskForm = () =>
      within(document.querySelectorAll<HTMLElement>('[data-slot="quick-add"]')[1]!);
    await openDraftPicker(subtaskForm());
    expect(screen.getByRole("dialog", { name: "Places for the new subtask" })).toBeDefined();
    expect(panel().getByRole("checkbox", { name: "Salon" }).getAttribute("aria-checked")).toBe(
      "false",
    );
    await click(panel().getByRole("checkbox", { name: "Kuchnia" }));
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    type(subtaskForm().getByRole("textbox", { name: "New subtask" }), "Shelf");
    await click(subtaskForm().getByRole("button", { name: "Add" }));

    await waitFor(() =>
      expect(subtaskForm().getByRole("alert").textContent).toContain(
        "A place you chose no longer exists.",
      ),
    );
    expect(screen.queryByText("This task was deleted. The list has been refreshed.")).toBeNull();
    await click(subtaskForm().getByRole("button", { name: "Add" }));
    const bodies = calls("POST", TASKS_URL).map(([, init]) => JSON.parse(String(init!.body)));
    expect(bodies.map((body) => [body.parentId, body.placeIds])).toEqual([
      [tile.id, [kuchnia.id]],
      [tile.id, [kuchnia.id]],
    ]);
    await waitFor(() => expect(tagsOf("Shelf")).toEqual(["Kuchnia"]));
    // The parent keeps its own places; nothing was copied either way.
    expect(cached()?.[0]?.places).toEqual([salon]);
  });

  it("still adds a task without places while the places fail to load (AC15)", async () => {
    handlers.set("GET /api/places", () => fail(500, "internal_error", "Something went wrong"));
    handlers.set(`POST ${TASKS_URL}`, () => created(view("Lamp")));
    await renderLoaded();

    await openDraftPicker();
    await waitFor(() => expect(panel().getByText("Could not load your places.")).toBeDefined());
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    type(titleField(), "Lamp");
    await click(quickAdd().getByRole("button", { name: "Add" }));

    expect(sent("POST", TASKS_URL)).toEqual(expect.objectContaining({ placeIds: [] }));
    await waitFor(() => expect(rowOf("Lamp")).toBeDefined());
  });
});

describe("TaskListScreen future expenses", () => {
  const summary = () => document.querySelector<HTMLElement>('[data-slot="future-expenses"]');
  /** The total line as shown (NBSP kept), or null while there is none. */
  const totalLine = () => summary()?.querySelector('[role="status"]')?.textContent ?? null;
  const completionUrl = (id: string) => `/api/tasks/${id}/completion`;

  it("shows the server's total above quick add, after a skeleton (decision I1)", async () => {
    const get = gate();
    handlers.set(`GET ${EXPENSES_URL}`, () => get.promise);
    await renderLoaded();
    expect(summary()?.getAttribute("aria-busy")).toBe("true");
    expect(totalLine()).toBe("Loading future expenses…");

    get.open(ok(futureExpenses(serverTasks)));
    await waitFor(() => expect(totalLine()).toBe(pln("Future expenses2_000–2_500_zł")));
    const quickAddRoot = document.querySelector('[data-slot="quick-add"]')!;
    expect(
      summary()!.compareDocumentPosition(quickAddRoot) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("shows one amount for exact prices (R18)", async () => {
    serverTasks = [seal, view("Paint")];
    renderScreen();
    await waitFor(() => expect(totalLine()).toBe(pln("Future expenses500_zł")));
  });

  it("shows No estimates yet when no open task has an estimate", async () => {
    serverTasks = [view("Paint"), { ...tile, completed: true }];
    renderScreen();
    await waitFor(() => expect(totalLine()).toBe("Future expensesNo estimates yet"));
  });

  it("shows a load failure with Try again; the task list still works", async () => {
    handlers.set(`GET ${EXPENSES_URL}`, () => fail(500, "internal_error", "Something went wrong"));
    await renderLoaded();
    const alert = await within(summary()!).findByRole("alert");
    expect(alert.textContent).toBe("Could not load future expenses.");
    expect(rows()).toHaveLength(2);

    const get = gate();
    handlers.set(`GET ${EXPENSES_URL}`, () => get.promise);
    await click(within(summary()!).getByRole("button", { name: "Try again" }));
    expect(within(summary()!).getByRole("button", { name: "Trying again…" })).toBeDefined();
    get.open(ok(futureExpenses(serverTasks)));
    await waitFor(() => expect(totalLine()).toBe(pln("Future expenses2_000–2_500_zł")));
  });

  it("shows a failed refetch instead of presenting an outdated total as current, then retries", async () => {
    await renderLoaded();
    await waitFor(() => expect(totalLine()).toBe(pln("Future expenses2_000–2_500_zł")));
    handlers.set(`GET ${EXPENSES_URL}`, () => fail(500, "internal_error", "Something went wrong"));
    await click(screen.getByRole("checkbox", { name: "Complete “Tile the wall”" }));
    await waitFor(() => expect(calls("GET", EXPENSES_URL)).toHaveLength(2));
    expect(await within(summary()!).findByRole("alert")).toBeDefined();
    handlers.set(`GET ${EXPENSES_URL}`, () => ok({ total: seal.estimate, unestimated: [] }));
    await click(within(summary()!).getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(totalLine()).toBe(pln("Future expenses500_zł")));
  });

  it("keeps the last total while a completion is pending, then shows the server's new one (S2)", async () => {
    const put = gate();
    handlers.set(`PUT ${completionUrl(tile.id)}`, () => put.promise);
    await renderLoaded();
    await waitFor(() => expect(totalLine()).toBe(pln("Future expenses2_000–2_500_zł")));

    await click(screen.getByRole("checkbox", { name: "Complete “Tile the wall”" }));
    await waitFor(() => expect(sent("PUT", completionUrl(tile.id))).toEqual({ completed: true }));
    expect(totalLine()).toBe(pln("Future expenses2_000–2_500_zł"));
    expect(summary()?.getAttribute("aria-busy")).toBeNull();

    await act(async () => put.open(saved({ ...tile, completed: true })));
    await waitFor(() => expect(totalLine()).toBe(pln("Future expenses500_zł")));
    expect(calls("GET", EXPENSES_URL)).toHaveLength(2);
  });
});

describe("TaskListScreen what has no estimate", () => {
  const summary = () => document.querySelector<HTMLElement>('[data-slot="future-expenses"]')!;
  const totalLine = () => summary().querySelector<HTMLElement>('[role="status"]')!;
  // `Collapsible` sets its own `data-slot`, over the one `UnestimatedTasks` passes it.
  const line = () => summary().querySelector<HTMLElement>('[data-slot="collapsible"]');
  const trigger = () => within(summary()).getByRole("button", { name: /without an estimate$/ });
  const paint = view("Paint", { position: "a2" });
  const bath = view("Bathroom tiles", {
    position: "a3",
    estimate: { minGrosze: 40_000, maxGrosze: 40_000 },
    unestimatedSubtasks: 1,
    subtasks: [
      { ...view("Tiles"), position: "a0" },
      { ...view("Grout"), position: "a1", estimate: { minGrosze: 40_000, maxGrosze: 40_000 } },
    ],
  });
  const tiles = bath.subtasks[0]!;
  const titles = () =>
    Array.from(document.querySelectorAll<HTMLElement>('ul[aria-label="Tasks"] > li')).map(
      (item) => item.querySelector('[data-slot="task-title"]')?.textContent,
    );

  async function openLine() {
    await waitFor(() => expect(line()).not.toBeNull());
    await click(trigger());
  }

  const addFor = (name: string) => within(summary()).getByRole("button", { name });
  const estimateForm = () =>
    within(
      within(summary())
        .getByRole("group", { name: /^Estimate for/ })
        .closest("form")!,
    );

  it("shows the collapsed count and, opened, the rule and one line per item (#47 AC6, AC9)", async () => {
    serverTasks = [tile, paint, bath];
    renderScreen();
    await waitFor(() => expect(line()).not.toBeNull());
    expect(trigger().textContent).toBe("1 task and 1 subtask without an estimate");
    expect(trigger().getAttribute("aria-expanded")).toBe("false");

    await click(trigger());
    expect(
      within(summary()).getByText(
        "They are not counted in future expenses until they have an estimate.",
      ),
    ).toBeDefined();
    const items = within(summary()).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "PaintAdd estimate",
      "Tiles · Bathroom tilesAdd estimate",
    ]);
    expect(addFor("Add estimate for “Tiles” in “Bathroom tiles”")).toBeDefined();
  });

  it("hides the line when nothing open lacks an estimate (#47 AC8)", async () => {
    serverTasks = [tile, { ...paint, completed: true }];
    renderScreen();
    await waitFor(() => expect(totalLine().textContent).toBe(pln("Future expenses1_500–2_000_zł")));
    expect(line()).toBeNull();
  });

  it("saves an amount through PATCH; the item leaves, the total counts it, focus goes to the total (#47 AC4)", async () => {
    serverTasks = [tile, paint];
    handlers.set(`PATCH ${taskUrl(paint.id)}`, (body) =>
      saved({ ...paint, ...(body as Pick<TaskView, "estimate">) }),
    );
    renderScreen();
    await openLine();
    await click(addFor("Add estimate for “Paint”"));
    type(amountField(estimateForm()), "400");
    await click(estimateForm().getByRole("button", { name: "Save" }));

    expect(sent("PATCH", taskUrl(paint.id))).toEqual({
      estimate: { minGrosze: 40_000, maxGrosze: 40_000 },
    });
    await waitFor(() => expect(line()).toBeNull());
    expect(totalLine().textContent).toBe(pln("Future expenses1_900–2_400_zł"));
    expect(document.activeElement).toBe(totalLine());
    expect(estimateOf(rows().find((row) => row.textContent?.includes("Paint")))).toBe(
      pln("400_zł"),
    );
  });

  it("saves a range for a subtask", async () => {
    serverTasks = [bath];
    handlers.set(`PATCH ${taskUrl(tiles.id)}`, (body) => {
      const { estimate } = body as Pick<TaskView, "estimate">;
      return saved({
        ...bath,
        estimate: { minGrosze: 50_000, maxGrosze: 60_000 },
        unestimatedSubtasks: 0,
        subtasks: [{ ...tiles, estimate }, bath.subtasks[1]!],
      });
    });
    renderScreen();
    await openLine();
    await click(addFor("Add estimate for “Tiles” in “Bathroom tiles”"));
    type(amountField(estimateForm()), "100");
    type(upToField(estimateForm()), "200");
    await click(estimateForm().getByRole("button", { name: "Save" }));

    expect(sent("PATCH", taskUrl(tiles.id))).toEqual({
      estimate: { minGrosze: 10_000, maxGrosze: 20_000 },
    });
    await waitFor(() => expect(line()).toBeNull());
    expect(totalLine().textContent).toBe(pln("Future expenses500–600_zł"));
  });

  it("asks for an amount and sends nothing when both fields are empty", async () => {
    serverTasks = [paint];
    renderScreen();
    await openLine();
    await click(addFor("Add estimate for “Paint”"));
    await click(estimateForm().getByRole("button", { name: "Save" }));

    expect(await within(summary()).findByText("Enter an amount.")).toBeDefined();
    expect(calls("PATCH", taskUrl(paint.id))).toHaveLength(0);
  });

  it("shows a 409's message in the form and refetches both", async () => {
    serverTasks = [paint];
    handlers.set(`PATCH ${taskUrl(paint.id)}`, () =>
      fail(409, "conflict", "A task with subtasks takes its estimate from them"),
    );
    renderScreen();
    await openLine();
    await click(addFor("Add estimate for “Paint”"));
    type(amountField(estimateForm()), "400");
    await click(estimateForm().getByRole("button", { name: "Save" }));

    expect(
      await within(summary()).findByText("A task with subtasks takes its estimate from them"),
    ).toBeDefined();
    await waitFor(() => expect(calls("GET", EXPENSES_URL)).toHaveLength(2));
    expect(calls("GET", TASKS_URL)).toHaveLength(2);
  });

  it("keeps a 409's message on screen when the refetch removes the item's form, until the next change", async () => {
    const message = "A task with subtasks takes its estimate from them";
    serverTasks = [tile, paint];
    handlers.set(`PATCH ${taskUrl(paint.id)}`, () => {
      serverTasks = [tile];
      return fail(409, "conflict", message);
    });
    renderScreen();
    await openLine();
    await click(addFor("Add estimate for “Paint”"));
    type(amountField(estimateForm()), "400");
    await click(estimateForm().getByRole("button", { name: "Save" }));

    await waitFor(() => expect(line()).toBeNull());
    expect((await screen.findByRole("alert")).textContent).toBe(message);

    type(titleField(), "Grout");
    await click(quickAdd().getByRole("button", { name: "Add" }));
    expect(screen.queryByText(message)).toBeNull();
  });

  it("treats a 404 as deleted elsewhere: the item goes and the deleted notice stays", async () => {
    serverTasks = [tile, paint];
    handlers.set(`PATCH ${taskUrl(paint.id)}`, () => {
      serverTasks = [tile];
      return fail(404, "not_found", "Task not found");
    });
    renderScreen();
    await openLine();
    await click(addFor("Add estimate for “Paint”"));
    type(amountField(estimateForm()), "400");
    await click(estimateForm().getByRole("button", { name: "Save" }));

    await waitFor(() => expect(line()).toBeNull());
    expect(
      await screen.findByText("This task was deleted. The list has been refreshed."),
    ).toBeDefined();
    expect(titles()).toEqual(["Tile the wall"]);
  });
});

describe("purchases linked to tasks (spec E04, Phase 2)", () => {
  const klej = { id: crypto.randomUUID(), title: "Klej" };
  const withKlej = { ...seal, pendingPurchases: [klej], requiresPurchase: true };
  const purchasesUrl = `${taskUrl(seal.id)}/purchases`;
  const completionUrl = `${taskUrl(seal.id)}/completion`;
  const item = {
    id: klej.id,
    title: "Klej",
    bought: false,
    boughtAt: null,
    position: "a0",
    link: { taskId: seal.id, title: seal.title },
  };
  const purchaseField = () =>
    screen.getByRole("textbox", { name: "Purchase for “Seal the bath”" }) as HTMLInputElement;
  const dialog = () => screen.getByRole("alertdialog");

  async function addPurchase(title: string) {
    openMenu("Seal the bath");
    await choose("Add purchase");
    type(purchaseField(), title);
    await click(within(purchaseField().closest("form")!).getByRole("button", { name: "Add" }));
  }

  it("adds a purchase under a row; the row then shows “To buy”, and the shopping list is refreshed", async () => {
    handlers.set(`POST ${purchasesUrl}`, () => {
      serverTasks = [tile, withKlej];
      return ok({ item, task: withKlej });
    });
    const { client } = await renderLoaded();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    await addPurchase("Klej");
    expect(sent("POST", purchasesUrl)).toEqual({ title: "Klej" });
    await waitFor(() => expect(screen.getByText("To buy")).toBeTruthy());
    expect(purchaseField().value).toBe("");
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.shopping() });
  });

  it("refuses a blank name without a request and keeps a refused name with the reason", async () => {
    await renderLoaded();
    await addPurchase(" ");
    expect(screen.getByText("Enter a name.")).toBeTruthy();
    expect(calls("POST", purchasesUrl)).toHaveLength(0);

    handlers.set(`POST ${purchasesUrl}`, () => fail(409, "conflict", "Task is completed"));
    type(purchaseField(), "Klej");
    await click(within(purchaseField().closest("form")!).getByRole("button", { name: "Add" }));
    expect(await screen.findByText("Task is completed")).toBeTruthy();
    expect(purchaseField().value).toBe("Klej");

    handlers.set(`POST ${purchasesUrl}`, () => fail(500, "internal", "boom"));
    await click(within(purchaseField().closest("form")!).getByRole("button", { name: "Add" }));
    expect(await screen.findByText("Could not add the purchase. Try again.")).toBeTruthy();
  });

  it("a purchase for a row deleted elsewhere says the task is gone", async () => {
    handlers.set(`POST ${purchasesUrl}`, () => {
      serverTasks = [tile];
      return fail(404, "not_found", "Task not found");
    });
    await renderLoaded();
    await addPurchase("Klej");
    expect(
      await screen.findByText("This task was deleted. The list has been refreshed."),
    ).toBeTruthy();
  });

  it("completes a row with purchases only after the dialog, sending the ids it showed", async () => {
    serverTasks = [tile, withKlej];
    handlers.set(`PUT ${completionUrl}`, () => {
      const done = { ...seal, completed: true };
      serverTasks = [tile, done];
      return ok(done);
    });
    await renderLoaded();
    await click(screen.getByRole("checkbox", { name: "Complete “Seal the bath”" }));
    expect(dialog().textContent).toContain("Unbought purchase: Klej.");
    await click(within(dialog()).getByRole("button", { name: "Complete task" }));
    expect(sent("PUT", completionUrl)).toEqual({
      completed: true,
      purchases: { action: "bought", ids: [klej.id] },
    });
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("keeps the dialog open with the reason when the purchases changed, and shows the new ones", async () => {
    serverTasks = [tile, withKlej];
    const fuga = { id: crypto.randomUUID(), title: "Fuga" };
    handlers.set(`PUT ${completionUrl}`, () => {
      serverTasks = [tile, { ...withKlej, pendingPurchases: [klej, fuga] }];
      return fail(409, "conflict", "The purchases changed. Check and confirm again.");
    });
    await renderLoaded();
    await click(screen.getByRole("checkbox", { name: "Complete “Seal the bath”" }));
    await click(within(dialog()).getByRole("button", { name: "Complete task" }));
    expect(await within(dialog()).findByRole("alert")).toHaveProperty(
      "textContent",
      "The purchases changed. Check and confirm again.",
    );
    await waitFor(() => expect(dialog().textContent).toContain("Klej, Fuga"));
  });

  it("closes the dialog for a row deleted elsewhere, and keeps it open after a failure", async () => {
    serverTasks = [tile, withKlej];
    handlers.set(`PUT ${completionUrl}`, () => fail(500, "internal", "boom"));
    await renderLoaded();
    await click(screen.getByRole("checkbox", { name: "Complete “Seal the bath”" }));
    await click(within(dialog()).getByRole("button", { name: "Complete task" }));
    expect(await within(dialog()).findByRole("alert")).toHaveProperty(
      "textContent",
      "Could not complete the task. Try again.",
    );
    handlers.set(`PUT ${completionUrl}`, () => {
      serverTasks = [tile];
      return fail(404, "not_found", "Task not found");
    });
    await click(within(dialog()).getByRole("button", { name: "Complete task" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("deletes a row with its purchases, and keeps the dialog open when they changed", async () => {
    serverTasks = [tile, withKlej];
    handlers.set(`DELETE ${taskUrl(seal.id)}`, () =>
      fail(409, "conflict", "The purchases changed. Check and confirm again."),
    );
    await renderLoaded();
    openMenu("Seal the bath");
    await choose("Delete");
    expect(dialog().textContent).toContain("It also deletes 1 unbought purchase: Klej.");
    await click(within(dialog()).getByRole("button", { name: "Delete task" }));
    expect(sent("DELETE", taskUrl(seal.id))).toEqual({ purchaseIds: [klej.id] });
    expect(await within(dialog()).findByRole("alert")).toHaveProperty(
      "textContent",
      "The purchases changed. Check and confirm again.",
    );
  });
});

describe("a completion refused because a purchase was added elsewhere (spec E04, review)", () => {
  it("says why in the row, and the refetch shows the marker", async () => {
    const klej = { id: crypto.randomUUID(), title: "Klej" };
    handlers.set(`PUT ${taskUrl(seal.id)}/completion`, () => {
      serverTasks = [tile, { ...seal, pendingPurchases: [klej], requiresPurchase: true }];
      return fail(409, "conflict", "The purchases changed. Check and confirm again.");
    });
    await renderLoaded();
    await click(screen.getByRole("checkbox", { name: "Complete “Seal the bath”" }));
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toBe(
        "The purchases changed. Check and confirm again.",
      ),
    );
    await waitFor(() => expect(screen.getByText("To buy")).toBeTruthy());
  });
});

describe("TaskListScreen filter (spec 2026-12-03)", () => {
  const salon: PlaceView = { id: crypto.randomUUID(), name: "Salon", color: 1 };
  const kuchnia: PlaceView = { id: crypto.randomUUID(), name: "Kuchnia", color: 4 };
  const pipes: SubtaskView = {
    id: crypto.randomUUID(),
    title: "Wymienić rury",
    description: null,
    estimate: null,
    completed: false,
    important: false,
    urgent: false,
    places: [],
    pendingPurchases: [],
    requiresPurchase: false,
    position: "a0",
  };
  const tiles = view("Płytki w salonie", { places: [salon], position: "a0" });
  const sink = view("Zlew", { places: [kuchnia], position: "a1", subtasks: [pipes] });
  const paint = view("Malowanie", { position: "a2" });
  const tickUrl = (taskId: string, placeId: string) => `/api/tasks/${taskId}/places/${placeId}`;
  const titles = () =>
    rows()
      .filter((row) => row.closest('ul[aria-label="Tasks"] > li ul') === null)
      .map((row) => row.querySelector('[data-slot="task-title"]')?.textContent);
  const chips = () => screen.queryByRole("group", { name: "Filter by place" });
  const chip = (name: string) => within(chips()!).getByRole("button", { name });
  const search = () => screen.getByLabelText<HTMLInputElement>("Search titles");
  const status = () => document.querySelector('[data-slot="task-filter"] [aria-live]')?.textContent;
  const handles = () => screen.queryAllByRole("button", { name: /^Move “/ });

  beforeEach(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    serverPlaces = [salon, kuchnia];
    serverTasks = [tiles, sink, paint];
  });

  async function renderWithPlaces() {
    const harness = renderScreen();
    await screen.findByText("Zlew");
    await waitFor(() => expect(chips()).not.toBeNull());
    return harness;
  }

  it("puts the filter between future expenses and quick add, with one chip per place", async () => {
    await renderWithPlaces();
    const filterRoot = document.querySelector('[data-slot="task-filter"]')!;
    const summary = document.querySelector('[data-slot="future-expenses"]')!;
    const quickAddRoot = document.querySelector('[data-slot="quick-add"]')!;
    expect(
      summary.compareDocumentPosition(filterRoot) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      filterRoot.compareDocumentPosition(quickAddRoot) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      within(chips()!)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["Salon", "Kuchnia"]);
    expect(status()).toBe("");
  });

  it("narrows the list by place and says the total still covers the whole list", async () => {
    await renderWithPlaces();
    const total = document.querySelector('[data-slot="future-expenses"]')!.textContent;

    await click(chip("Kuchnia"));
    expect(titles()).toEqual(["Zlew"]);
    expect(status()).toBe("Showing 1 of 3 tasks. The total covers the whole list.");
    expect(document.querySelector('[data-slot="future-expenses"]')!.textContent).toBe(total);

    await click(chip("Salon"));
    expect(titles()).toEqual(["Płytki w salonie", "Zlew"]);
  });

  it("searches titles ignoring diacritics, and a subtask matches through its task's place", async () => {
    await renderWithPlaces();
    type(search(), "PLYTKI");
    expect(titles()).toEqual(["Płytki w salonie"]);

    type(search(), "rury");
    await click(chip("Kuchnia"));
    expect(titles()).toEqual(["Zlew"]);
    await click(screen.getByRole("button", { name: "Zlew" }));
    expect(
      within(screen.getByRole("list", { name: "Subtasks of “Zlew”" }))
        .getAllByRole("listitem")
        .map((item) => item.querySelector('[data-slot="task-title"]')?.textContent),
    ).toEqual(["Wymienić rury"]);
  });

  it("asks before completing hidden open subtasks while a search is active", async () => {
    const hidden = {
      ...pipes,
      id: crypto.randomUUID(),
      title: "Uszczelnić odpływ",
      position: "a1",
    };
    serverTasks = [{ ...sink, subtasks: [{ ...pipes, completed: true }, hidden] }];
    await renderWithPlaces();
    type(search(), "rury");

    await click(screen.getByRole("button", { name: "Zlew" }));
    const subtasks = within(screen.getByRole("list", { name: "Subtasks of “Zlew”" }));
    expect(subtasks.getByText(pipes.title)).toBeDefined();
    expect(subtasks.queryByText(hidden.title)).toBeNull();

    await click(screen.getByRole("checkbox", { name: "Complete “Zlew”" }));
    expect(
      await screen.findByRole("alertdialog", { name: "Complete “Zlew” and its open subtask?" }),
    ).toBeDefined();
    expect(calls("PUT", `${taskUrl(sink.id)}/completion`)).toHaveLength(0);
  });

  it("includes purchases from hidden subtasks in the parent delete confirmation", async () => {
    const seal = { id: crypto.randomUUID(), title: "Uszczelka" };
    const hidden = {
      ...pipes,
      id: crypto.randomUUID(),
      title: "Uszczelnić odpływ",
      position: "a1",
      pendingPurchases: [seal],
      requiresPurchase: true,
    };
    serverTasks = [{ ...sink, subtasks: [pipes, hidden], requiresPurchase: true }];
    handlers.set(`DELETE ${taskUrl(sink.id)}`, () => {
      serverTasks = [];
      return ok(null);
    });
    await renderWithPlaces();
    type(search(), "rury");

    openMenu("Zlew");
    await choose("Delete");
    const dialog = await screen.findByRole("alertdialog", {
      name: "Delete “Zlew” and its 2 subtasks?",
    });
    expect(dialog.textContent).toContain("It also deletes 1 unbought purchase: Uszczelka.");
    await click(within(dialog).getByRole("button", { name: "Delete task" }));
    expect(sent("DELETE", taskUrl(sink.id))).toEqual({ purchaseIds: [seal.id] });
  });

  it("recalculates shown rows when one of several selected places is deleted", async () => {
    const { client } = await renderWithPlaces();
    await click(chip("Salon"));
    await click(chip("Kuchnia"));

    serverPlaces = [kuchnia];
    await act(() => client.invalidateQueries({ queryKey: queryKeys.places() }));
    await waitFor(() => expect(within(chips()!).getAllByRole("button")).toHaveLength(1));
    expect(titles()).toEqual(["Zlew"]);
  });

  it("shows an empty state when nothing matches; its “Clear filter” lists everything again", async () => {
    await renderWithPlaces();
    await click(chip("Salon"));
    type(search(), "rury");
    expect(screen.getByText("No task matches the filter.")).toBeDefined();
    expect(list()).toBeNull();

    const empty = document.querySelector<HTMLElement>('[data-slot="empty-state"]')!;
    await click(within(empty).getByRole("button", { name: "Clear filter" }));
    expect(titles()).toEqual(["Płytki w salonie", "Zlew", "Malowanie"]);
    expect(document.activeElement).toBe(search());
    expect(chip("Salon").getAttribute("aria-pressed")).toBe("false");
  });

  it("keeps a shown row whose place was unticked until the filter changes", async () => {
    handlers.set(`DELETE ${tickUrl(sink.id, kuchnia.id)}`, () => saved({ ...sink, places: [] }));
    await renderWithPlaces();
    await click(chip("Kuchnia"));

    openMenu("Zlew");
    await choose("Places…");
    const picker = within(document.querySelector<HTMLElement>('[data-slot="place-picker"]')!);
    await click(picker.getByRole("checkbox", { name: "Kuchnia" }));
    await waitFor(() => expect(calls("GET", TASKS_URL)).toHaveLength(2));
    expect(titles()).toEqual(["Zlew"]);

    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    await click(chip("Kuchnia"));
    await click(chip("Kuchnia"));
    expect(screen.getByText("No task matches the filter.")).toBeDefined();
  });

  it("lists a task added while the filter is on, even when it does not match", async () => {
    handlers.set(`POST ${TASKS_URL}`, () => created(view("Lustro", { position: "a3" })));
    await renderWithPlaces();
    await click(chip("Salon"));

    type(titleField(), "Lustro");
    await click(quickAdd().getByRole("button", { name: "Add" }));
    await waitFor(() => expect(calls("GET", TASKS_URL)).toHaveLength(2));
    expect(titles()).toEqual(["Płytki w salonie", "Lustro"]);
    expect(status()).toBe("Showing 2 of 4 tasks. The total covers the whole list.");
  });

  it("drops a selected place deleted elsewhere; with nothing left the filter is off", async () => {
    const { client } = await renderWithPlaces();
    await click(chip("Salon"));
    expect(handles()).toEqual([]);

    serverPlaces = [kuchnia];
    await act(() => client.invalidateQueries({ queryKey: queryKeys.places() }));
    await waitFor(() => expect(within(chips()!).getAllByRole("button")).toHaveLength(1));
    expect(titles()).toEqual(["Płytki w salonie", "Zlew", "Malowanie"]);
    expect(handles()).toHaveLength(3);
    expect(screen.queryByRole("button", { name: "Clear filter" })).toBeNull();
  });

  it("shows only the search field without places, or when the places fail to load", async () => {
    serverPlaces = [];
    renderScreen();
    await screen.findByText("Zlew");
    expect(chips()).toBeNull();
    expect(search()).toBeDefined();
    cleanup();

    handlers.set("GET /api/places", () => fail(500, "internal_error", "Something went wrong"));
    renderScreen();
    await screen.findByText("Zlew");
    await waitFor(() => expect(calls("GET", "/api/places").length).toBeGreaterThan(0));
    expect(chips()).toBeNull();
  });
});
