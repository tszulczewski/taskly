import {
  type CreateTaskInput,
  createTaskInput,
  type Estimate,
  estimateFromAmounts,
  estimateMessages,
  foldSearchText,
  formatPlnAmount,
  formatPlnRange,
  type FutureExpenses,
  movePosition,
  type PlaceView,
  positionBetween,
  type SubtaskView,
  type TaskView,
  type UpdateTaskInput,
  updateTaskInput,
  purchasesToSettle,
} from "@taskly/core";
import type {
  EstimateField,
  EstimateValues,
  FieldErrors,
  FutureExpensesProps,
  Marker,
  PlaceColor,
  SubmitResult,
  TaskField,
  TaskFieldErrors,
  TaskFormValues,
  TaskItem,
} from "@taskly/ui";
import { ApiError } from "../../lib/api-client";
import { firstFieldErrors } from "../../lib/form-errors";
import type { TaskScreenText } from "../../lib/text";

// Server ids are UUIDs (`taskViewSchema`), so an id with this prefix can only be a temporary row.
export const PENDING_PREFIX = "pending-";

/**
 * True for a row the server has not confirmed yet (an optimistic add). The screen renders it as
 * pending (dimmed, actions disabled); the update and delete hooks refuse it, so no request is ever
 * sent with a temporary id (spec E01, Optimistic updates).
 */
export function isPendingTaskId(id: string): boolean {
  return id.startsWith(PENDING_PREFIX);
}

type EstimateView = TaskView["estimate"];

const estimateText = (estimate: EstimateView) =>
  estimate === null ? null : formatPlnRange(estimate.minGrosze, estimate.maxGrosze);

/** The total as `FutureExpenses` shows it: a range, or one amount (R18); null for "No estimates yet". */
export const totalText = ({ total }: FutureExpenses): string | null => estimateText(total);

/** The server's future expenses as `FutureExpenses` takes them: the total formatted at the edge. */
export const toExpensesView = (
  expenses: FutureExpenses,
): Pick<FutureExpensesProps, "total" | "unestimated"> => ({
  total: totalText(expenses),
  unestimated: expenses.unestimated,
});

/**
 * The rules of "Add estimate" (#47): `estimateFromAmounts`, as in the task forms (R18), except
 * that an amount is required, since saving nothing would leave the item unpriced.
 */
export function validateEstimate(values: EstimateValues): FieldErrors<EstimateField> {
  if (values.amount.trim() === "" && values.upTo.trim() === "") {
    return { amount: estimateMessages.required };
  }
  const read = estimateFromAmounts(values.amount, values.upTo);
  return read.ok ? {} : read.fieldErrors;
}

/** What "Add estimate" saves. The form submits only amounts `validateEstimate` accepted. */
export function toEstimate(values: EstimateValues): Estimate {
  const read = estimateFromAmounts(values.amount, values.upTo);
  if (!read.ok || read.estimate === null) {
    throw new Error("The estimate form was submitted with invalid values");
  }
  return read.estimate;
}

/** The edit form's two fields: an exact price in "Amount" only, a range in both (R18). */
function amountFields(estimate: EstimateView): Pick<TaskItem, "amount" | "upTo"> {
  if (estimate === null) return { amount: "", upTo: "" };
  const { minGrosze, maxGrosze } = estimate;
  return {
    amount: formatPlnAmount(minGrosze),
    upTo: minGrosze === maxGrosze ? "" : formatPlnAmount(maxGrosze),
  };
}

/** The task's subtasks the server knows; a temporary one (an add in flight) does not count yet. */
const savedSubtasks = (view: TaskView) =>
  view.subtasks.filter((subtask) => !isPendingTaskId(subtask.id));

/** A server place as the design system takes it; `placeViewSchema` keeps the colour within 1–10. */
export const toPlace = (place: PlaceView) => ({ ...place, color: place.color as PlaceColor });

function toSubtaskItem(view: SubtaskView): TaskItem {
  return {
    id: view.id,
    title: view.title,
    description: view.description,
    estimate: estimateText(view.estimate),
    completed: view.completed,
    important: view.important,
    urgent: view.urgent,
    places: view.places.map(toPlace),
    ...amountFields(view.estimate),
    pending: isPendingTaskId(view.id),
    requiresPurchase: view.requiresPurchase,
    purchases: purchasesToSettle(view),
  };
}

/** A cached `TaskView` as the list shows it; a temporary row (an add in flight) is pending. */
export function toTaskItem(view: TaskView): TaskItem {
  return {
    ...toSubtaskItem(view),
    // A task with subtasks shows their sum in its edit form, not the amounts (R12). Its fields
    // stay empty, so a sum above the typed-amount cap never fails the form's hidden fields.
    ...(savedSubtasks(view).length > 0 && { amount: "", upTo: "" }),
    // A task settles its subtasks' purchases too (spec E04).
    purchases: purchasesToSettle(view),
    unestimatedSubtasks: view.unestimatedSubtasks,
    subtasks: view.subtasks.map(toSubtaskItem),
  };
}

type Read = { ok: true; value: CreateTaskInput } | { ok: false; fieldErrors: TaskFieldErrors };

/**
 * The form's text → the task's fields, through `estimateFromAmounts` and `createTaskInput`: one
 * amount is an exact price, both a range, none no estimate (R18).
 */
function readValues(values: TaskFormValues): Read {
  const textErrors = firstFieldErrors(createTaskInput, values);
  const amounts = estimateFromAmounts(values.amount, values.upTo);
  if (!amounts.ok) return { ok: false, fieldErrors: { ...textErrors, ...amounts.fieldErrors } };
  const parsed = createTaskInput.safeParse({
    title: values.title,
    description: values.description,
    estimate: amounts.estimate,
  });
  return parsed.success ? { ok: true, value: parsed.data } : { ok: false, fieldErrors: textErrors };
}

/** The rules of quick add and the edit form, from the shared schema; a message per field. */
export function validateTaskForm(values: TaskFormValues): TaskFieldErrors {
  const read = readValues(values);
  return read.ok ? {} : read.fieldErrors;
}

/**
 * What quick add sends (`createTaskInput`), or "Add subtask" with the parent's `parentId`, with
 * the places chosen in the form (spec E02, #83). The forms submit only text `validateTaskForm`
 * accepted, so invalid text throws, which the form shows as "Something went wrong".
 */
export function toCreateInput(
  values: TaskFormValues,
  parentId: string | null = null,
  placeIds: string[] = [],
): CreateTaskInput {
  const read = readValues(values);
  if (!read.ok) throw new Error("The task form was submitted with invalid values");
  return { ...read.value, parentId, placeIds };
}

const sameEstimate = (a: Estimate | null, b: Estimate | null) =>
  a === null || b === null ? a === b : a.minGrosze === b.minGrosze && a.maxGrosze === b.maxGrosze;

/** Whether the list has this task or subtask, and whether it is a task with saved subtasks. */
function findTask(tasks: readonly TaskView[], id: string): { summed: boolean } | undefined {
  for (const task of tasks) {
    if (task.id === id) return { summed: savedSubtasks(task).length > 0 };
    if (task.subtasks.some((subtask) => subtask.id === id)) return { summed: false };
  }
  return undefined;
}

/**
 * What an edit sends (`updateTaskInput`): only the fields the user changed from what the form was
 * opened with (`opened`, the task as it was then), or `null` when nothing changed. A refetch
 * while the form is open changes nothing here. Clearing both amounts sends `estimate: null`.
 * What the form shows now decides the estimate: it goes only when the task has no saved subtasks
 * now (the form shows the amount fields) and the amounts differ from their prefill. A task with
 * subtasks takes its estimate from them, and the server refuses the whole edit (409) if it is
 * sent. A form opened on a task with subtasks was prefilled with empty amounts, so empty fields
 * that appear after a refetch send nothing, while amounts typed into them do. The edited row is on
 * screen, so its task is in the cache.
 */
export function toUpdateInput(
  tasks: readonly TaskView[],
  id: string,
  values: TaskFormValues,
  opened: TaskItem,
): UpdateTaskInput | null {
  const found = findTask(tasks, id);
  if (found === undefined) throw new Error("The edited task is not in the list");
  // The amounts are read only while the form shows them: text typed into them before a refetch
  // brought the first subtask is hidden behind the sum, so it is neither read nor sent.
  const shown = found.summed ? { ...values, amount: "", upTo: "" } : values;
  const { title, description, estimate } = toCreateInput(shown);
  const estimateChanged =
    !found.summed &&
    !sameEstimate(
      estimate,
      toCreateInput({ ...values, amount: opened.amount, upTo: opened.upTo }).estimate,
    );
  const changes = {
    ...(title !== opened.title && { title }),
    ...(description !== opened.description && { description }),
    ...(estimateChanged && { estimate }),
  };
  return Object.keys(changes).length === 0 ? null : updateTaskInput.parse(changes);
}

/**
 * What a confirmed "Add subtask" shows: the new subtask, to highlight (the one in the server's
 * parent that the parent did not have before the add), and the first-subtask message when the
 * parent had no subtask yet and an estimate of its own (spec E01, Roll-up messages). `before` is
 * the list as it was before the temporary subtask went in.
 */
export function subtaskAdded(
  before: readonly TaskView[],
  parent: TaskView,
  text: TaskScreenText,
): { id: string | undefined; notice: string | undefined } {
  const previous = before.find((task) => task.id === parent.id);
  const known = new Set(previous?.subtasks.map((subtask) => subtask.id));
  const added = parent.subtasks.filter((subtask) => !known.has(subtask.id));
  const startsSum =
    previous !== undefined && savedSubtasks(previous).length === 0 && previous.estimate !== null;
  return {
    id: added.at(-1)?.id,
    notice: startsSum ? text.sumStarted(parent.title) : undefined,
  };
}

/**
 * The last-subtask message after a delete (spec E01, Roll-up messages): the server's parent has
 * no subtask left and its own estimate is back. `null` (a task was deleted) and a parent that
 * never had an estimate of its own give none.
 */
export function subtaskDeleted(parent: TaskView | null, text: TaskScreenText): string | undefined {
  if (parent === null || parent.subtasks.length > 0 || parent.estimate === null) return undefined;
  const { minGrosze, maxGrosze } = parent.estimate;
  return text.sumBack(parent.title, formatPlnRange(minGrosze, maxGrosze));
}

/** True when the list contains this task or subtask. */
export function hasTask(tasks: readonly TaskView[], id: string): boolean {
  return findTask(tasks, id) !== undefined;
}

export const isNotFound = (error: unknown) => error instanceof ApiError && error.status === 404;
/** A 404 about the place, not the task: deleted meanwhile, or not the list owner's (#19). */
export const isPlaceNotFound = (error: unknown) =>
  isNotFound(error) && (error as ApiError).message === "Place not found";

/**
 * The server's `fieldErrors` under the form's fields. With one amount typed, both bounds came
 * from it, so a message about either bound goes under that field (spec E01, Validation).
 */
function serverFieldErrors(
  fieldErrors: Record<string, string[]>,
  values: TaskFormValues,
): TaskFieldErrors {
  const amountField: TaskField = values.amount.trim() === "" ? "upTo" : "amount";
  const upToField: TaskField = values.upTo.trim() === "" ? "amount" : "upTo";
  // A Map, so a key such as "constructor" never hits a prototype property.
  const fieldOf = new Map<string, TaskField>([
    ["title", "title"],
    ["description", "description"],
    ["estimate", amountField],
    ["estimate.minGrosze", amountField],
    ["estimate.maxGrosze", upToField],
  ]);
  const errors: TaskFieldErrors = {};
  for (const [key, messages] of Object.entries(fieldErrors)) {
    const field = fieldOf.get(key);
    const [message] = messages;
    if (field !== undefined && message !== undefined) errors[field] ??= message;
  }
  return errors;
}

/**
 * A refused add or edit as the form shows it: 400 field errors under their fields, a 409's own
 * message (fixed, user-facing texts) above the form, anything else `fallback`, with the typed
 * text kept.
 */
export function submitError(
  error: unknown,
  values: TaskFormValues,
  fallback: string,
): Extract<SubmitResult<TaskField>, { ok: false }> {
  if (error instanceof ApiError && error.status === 409) {
    return { ok: false, formError: error.message };
  }
  if (error instanceof ApiError && error.status === 400 && error.fieldErrors) {
    const fieldErrors = serverFieldErrors(error.fieldErrors, values);
    if (Object.keys(fieldErrors).length > 0) return { ok: false, fieldErrors };
  }
  return { ok: false, formError: fallback };
}

/**
 * A refused place create or edit as the picker shows it: a 409 (duplicate name, the limit) and a
 * 400 name error under the name field, anything else `fallback` above the form.
 */
export function placeSubmitError(
  error: unknown,
  fallback: string,
): Extract<SubmitResult<"name">, { ok: false }> {
  if (error instanceof ApiError && error.status === 409) {
    return { ok: false, fieldErrors: { name: error.message } };
  }
  const [message] = (error instanceof ApiError && error.fieldErrors?.name) || [];
  if (message !== undefined) return { ok: false, fieldErrors: { name: message } };
  return { ok: false, formError: fallback };
}

/**
 * A refused "Add estimate" as its form shows it: like an edit's (a 409's own message, 400 field
 * errors under the amounts), and for a task deleted meanwhile the deleted notice. Only the
 * estimate is sent, so the server's field errors are about the amounts.
 */
export function addEstimateError(
  error: unknown,
  values: EstimateValues,
  text: TaskScreenText,
): SubmitResult<EstimateField> {
  if (isNotFound(error)) return { ok: false, formError: text.deleted };
  const result = submitError(error, { title: "", description: "", ...values }, text.saveFailed);
  if (result.fieldErrors === undefined) return result;
  const { amount, upTo } = result.fieldErrors;
  return {
    ok: false,
    fieldErrors: { ...(amount !== undefined && { amount }), ...(upTo !== undefined && { upTo }) },
  };
}

/**
 * A change the screen shows before the server confirms it (spec E03, UI/UX; spec E02, Pending
 * changes): the variables of a pending mutation under `queryKeys.taskChanges`, whose last key
 * part is the kind.
 */
export type PendingChange =
  | { kind: "completion"; id: string; completed: boolean }
  | { kind: "marker"; id: string; marker: Marker; on: boolean }
  | { kind: "place"; id: string; placeId: string; assigned: boolean }
  | { kind: "move"; id: string; afterId: string | null; beforeId: string | null };

/** Open saved rows, then temporary ones (an add in flight, appended by the server), then completed. */
const rank = (row: SubtaskView) => (row.completed ? 2 : isPendingTaskId(row.id) ? 1 : 0);

/**
 * Rows in the server's read order: open before completed, each by `position` (JS `<` on these
 * ASCII keys compares as `COLLATE "C"`). Temporary rows have no key yet and keep their order.
 */
function inReadOrder<T extends SubtaskView>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => {
    const byRank = rank(a) - rank(b);
    if (byRank !== 0 || rank(a) === 1) return byRank;
    if (a.position === b.position) return 0;
    return a.position < b.position ? -1 : 1;
  });
}

/** The tasks and each task's subtasks in the server's read order. */
export function sortTasks(views: readonly TaskView[]): TaskView[] {
  return inReadOrder(views.map((view) => ({ ...view, subtasks: inReadOrder(view.subtasks) })));
}

/**
 * The row opened or completed, as the server writes it: a reopened row is keyed before its first
 * saved sibling, completed ones included, or keeps its key without one. The server's answer
 * replaces this temporary key.
 */
function toggled<T extends SubtaskView>(
  row: T,
  siblings: readonly SubtaskView[],
  completed: boolean,
): T {
  if (completed) return { ...row, completed };
  const keys = siblings
    .filter((sibling) => sibling.id !== row.id && !isPendingTaskId(sibling.id))
    .map((sibling) => sibling.position);
  const first = keys.reduce<string | null>(
    (min, key) => (min === null || key < min ? key : min),
    null,
  );
  return {
    ...row,
    completed,
    position: first === null ? row.position : positionBetween(null, first),
  };
}

/**
 * What `PUT …/completion` does, applied to the views: completing a task also completes its
 * subtasks (R09); reopening changes only that row, which goes first among its open siblings (R11,
 * Q2). A row already in that state, or not in the list (deleted meanwhile), stays as it is.
 */
export function applyCompletion(
  views: readonly TaskView[],
  { id, completed }: { id: string; completed: boolean },
): TaskView[] {
  const changed = views.map((task) => {
    if (task.id === id) {
      if (task.completed === completed) return task;
      const row = toggled(task, views, completed);
      return completed
        ? { ...row, subtasks: row.subtasks.map((subtask) => ({ ...subtask, completed })) }
        : row;
    }
    return {
      ...task,
      subtasks: task.subtasks.map((subtask) =>
        subtask.id === id && subtask.completed !== completed
          ? toggled(subtask, task.subtasks, completed)
          : subtask,
      ),
    };
  });
  return sortTasks(changed);
}

/**
 * What `PATCH { [marker]: on }` does, applied to the views: only that row's flag changes, never its
 * task's or its subtasks' (#18 AC4, D21), and the order stays. A row not in the list (deleted
 * meanwhile) changes nothing.
 */
export function applyMarker(
  views: readonly TaskView[],
  { id, marker, on }: { id: string; marker: Marker; on: boolean },
): TaskView[] {
  return mapRows(views, (row) => (row.id === id ? { ...row, [marker]: on } : row));
}

/** Every row, tasks and subtasks, through `change`; the order stays. */
function mapRows(views: readonly TaskView[], change: <T extends SubtaskView>(row: T) => T) {
  return views.map((task) => change({ ...task, subtasks: task.subtasks.map(change) }));
}

/**
 * What `PUT|DELETE …/places/[placeId]` does, applied to the views: only that row gains or loses
 * the place, never its task or subtasks (#19 AC9, D21), in the places' order (`places`, the
 * places cache). A place no longer cached (deleted meanwhile) is skipped: its request answers 404
 * (P9). A row not in the list changes nothing.
 */
export function applyPlace(
  views: readonly TaskView[],
  { id, placeId, assigned }: { id: string; placeId: string; assigned: boolean },
  places: readonly PlaceView[],
): TaskView[] {
  const place = places.find((own) => own.id === placeId);
  if (place === undefined) return [...views];
  const order = (own: PlaceView) => {
    const index = places.findIndex((cached) => cached.id === own.id);
    return index === -1 ? places.length : index;
  };
  return mapRows(views, (row) => {
    if (row.id !== id) return row;
    const rest = row.places.filter((own) => own.id !== placeId);
    const next = assigned ? [...rest, place].sort((a, b) => order(a) - order(b)) : rest;
    return { ...row, places: next };
  });
}

/** After a rename or recolour (AC6): every row holding the place shows the server's place. */
export function withPlaceUpdated(views: readonly TaskView[], place: PlaceView): TaskView[] {
  return mapRows(views, (row) =>
    row.places.some((own) => own.id === place.id)
      ? { ...row, places: row.places.map((own) => (own.id === place.id ? place : own)) }
      : row,
  );
}

/** After a delete (AC7): the place leaves every row; their other places stay. */
export function withPlaceDeleted(views: readonly TaskView[], placeId: string): TaskView[] {
  return mapRows(views, (row) =>
    row.places.some((own) => own.id === placeId)
      ? { ...row, places: row.places.filter((own) => own.id !== placeId) }
      : row,
  );
}

/**
 * What `PUT …/position` does, applied to the views: the row gets the key `movePosition` gives over
 * its saved siblings, and the list is sorted again (spec E02, #17). Neighbours no longer adjacent
 * in the view, a completed row, or a row no longer in the list change nothing: the server refuses
 * such a move.
 */
export function applyMove(
  views: readonly TaskView[],
  { id, afterId, beforeId }: { id: string; afterId: string | null; beforeId: string | null },
): TaskView[] {
  const parent = views.find((task) => task.subtasks.some((subtask) => subtask.id === id));
  const group: readonly SubtaskView[] = parent ? parent.subtasks : views;
  const saved = group.filter((row) => !isPendingTaskId(row.id));
  // A completed row (also one whose completion is still pending) is refused by the server.
  if (saved.find((row) => row.id === id)?.completed !== false) return [...views];
  const outcome = movePosition(saved, id, afterId, beforeId);
  if (outcome.kind !== "move") return [...views];
  const moved = <T extends SubtaskView>(row: T): T =>
    row.id === id ? { ...row, position: outcome.position } : row;
  return sortTasks(mapRows(views, moved));
}

function applyChange(
  views: readonly TaskView[],
  change: PendingChange,
  places: readonly PlaceView[],
): TaskView[] {
  switch (change.kind) {
    case "completion":
      return applyCompletion(views, change);
    case "marker":
      return applyMarker(views, change);
    case "place":
      return applyPlace(views, change, places);
    case "move":
      return applyMove(views, change);
  }
}

/**
 * What the screen shows: the server's views in read order, with the pending changes applied in
 * the order they were made. Every answer, refetch or failure changes the inputs, and the changes
 * still pending are applied again on top, so none of them ever undoes a newer change (review R2).
 * `places` is the places cache, where a pending tick finds its place.
 */
export function replayChanges(
  views: readonly TaskView[],
  changes: readonly PendingChange[],
  places: readonly PlaceView[] = [],
): TaskView[] {
  return changes.reduce((shown, change) => applyChange(shown, change, places), sortTasks(views));
}

/** The title of a task or subtask on screen, for its row message. */
export function titleOf(views: readonly TaskView[], id: string): string {
  for (const task of views) {
    if (task.id === id) return task.title;
    const subtask = task.subtasks.find((row) => row.id === id);
    if (subtask !== undefined) return subtask.title;
  }
  throw new Error("The task is not in the list");
}

/** What the task filter asks for (spec 2026-12-03): any of these places, and this text in titles. */
export interface TaskFilterValue {
  placeIds: readonly string[];
  query: string;
}

export interface FilteredTasks {
  views: TaskView[];
  /** Every task and subtask id shown, for the keep rule. */
  ids: Set<string>;
  /** Top-level tasks shown and in the whole list, for the status line. */
  tasks: number;
  total: number;
}

export const isFiltering = ({ placeIds, query }: TaskFilterValue) =>
  placeIds.length > 0 || query.trim() !== "";

/**
 * The rows the filter shows (spec 2026-12-03, tree rule). A row matches when it has a selected
 * place (a subtask also through its task's places: subtasks often have none of their own) and
 * its title contains the text, ignoring case and Polish diacritics. A matching task shows with all
 * its subtasks; any other task shows only with its matching subtasks. Rows in `keep` (shown under
 * this filter already, or added since) stay, so nothing vanishes under the user's hands.
 */
export function filterTasks(
  views: readonly TaskView[],
  filter: TaskFilterValue,
  keep: ReadonlySet<string>,
): FilteredTasks {
  const needle = foldSearchText(filter.query);
  const hasPlace = (rows: readonly { places: readonly PlaceView[] }[]) =>
    filter.placeIds.length === 0 ||
    rows.some((row) => row.places.some((place) => filter.placeIds.includes(place.id)));
  const matches = (row: SubtaskView, parent?: TaskView) =>
    hasPlace(parent ? [row, parent] : [row]) && foldSearchText(row.title).includes(needle);

  const shown: TaskView[] = [];
  for (const task of views) {
    if (matches(task)) {
      shown.push(task);
      continue;
    }
    const subtasks = task.subtasks.filter((row) => matches(row, task) || keep.has(row.id));
    if (subtasks.length > 0 || keep.has(task.id)) shown.push({ ...task, subtasks });
  }
  const ids = new Set(shown.flatMap((task) => [task.id, ...task.subtasks.map(({ id }) => id)]));
  return { views: shown, ids, tasks: shown.length, total: views.length };
}
