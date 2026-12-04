"use client";

import {
  Alert,
  Button,
  EmptyState,
  type EstimateField,
  type EstimateValues,
  FutureExpenses,
  type Marker,
  type MovePosition,
  type PlaceOptions,
  type PurchaseOptions,
  QuickAdd,
  type SubmitResult,
  type TaskEdit,
  type TaskField,
  TaskFilter,
  TaskList,
  toDraftPlaces,
  type TaskFormValues,
  type TaskItem,
  type TaskAdd,
} from "@taskly/ui";
import { useLayoutEffect, useRef, useState } from "react";
import {
  addPurchaseInput,
  PLACE_LIMIT,
  placeNameError,
  type PlaceView,
  PURCHASES_CHANGED_MESSAGE,
  TASK_COMPLETED_MESSAGE,
  type TaskView,
} from "@taskly/core";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "../../lib/api-client";
import { firstFieldErrors } from "../../lib/form-errors";
import { queryKeys } from "../../lib/query-keys";
import { translateFieldErrors, translateMessage, translateResult } from "../../lib/text";
import { useAppText } from "../locale-provider";
import { itemSubmitError } from "../shopping/shopping-items";
import {
  addEstimateError,
  hasTask,
  isNotFound,
  filterTasks,
  isFiltering,
  isPendingTaskId,
  isPlaceNotFound,
  placeSubmitError,
  subtaskAdded,
  subtaskDeleted,
  submitError,
  titleOf,
  toCreateInput,
  toEstimate,
  toPlace,
  toTaskItem,
  toUpdateInput,
  validateEstimate,
  validateTaskForm,
} from "./task-items";
import {
  type CompleteWithPurchasesVariables,
  useAddEstimate,
  useAddPurchase,
  useCompleteWithPurchases,
  useCreateTask,
  useDeleteTask,
  useFutureExpenses,
  useMoveTask,
  usePlaces,
  useSetCompleted,
  useTaskViews,
  useToggleMarker,
  useTogglePlace,
  useUpdateTask,
} from "./use-tasks";
import { useCreatePlace, useDeletePlace, useUpdatePlace } from "./use-places";

/** Every task and subtask id in the list. */
const rowIds = (views: readonly TaskView[]) =>
  new Set(views.flatMap((task) => [task.id, ...task.subtasks.map(({ id }) => id)]));

const sameIds = (a: ReadonlySet<string>, b: ReadonlySet<string> | null) =>
  b !== null && a.size === b.size && [...a].every((id) => b.has(id));

/**
 * The task filter's keep rule (spec 2026-12-03): `keep` holds the rows shown under the current
 * filter, and the rows added since (`seen` is the list as last rendered), so a row never vanishes
 * while the filter is unchanged. A filter change empties `keep`.
 */
interface FilterMemory {
  keep: ReadonlySet<string>;
  seen: ReadonlySet<string> | null;
}

/** A message in a row: a roll-up note (spec E01) or why a change went back (spec E03). */
interface RowText {
  taskId: string;
  text: string;
}

/** A 409 because the purchases to settle changed meanwhile (spec E04). */
const isPurchasesChanged = (error: unknown) =>
  error instanceof ApiError && error.status === 409 && error.message === PURCHASES_CHANGED_MESSAGE;

/** A 409 because the task was completed meanwhile (spec E03, Q3). */
const isTaskCompleted = (error: unknown) =>
  error instanceof ApiError && error.status === 409 && error.message === TASK_COMPLETED_MESSAGE;

/**
 * The task screen of the default list (spec E01, UI/UX), under the page heading: future expenses
 * (spec E03, decision I1), then quick add above the list, and "Add subtask" in each task. An add and a completion show at once (a pending row; a
 * replayed toggle); an edit and a delete wait for the server. A subtask change can change its
 * task's estimate (the sum of its subtasks), which the server's answer brings.
 */
export function TaskListScreen({ listId }: { listId: string }) {
  const { locale, t } = useAppText();
  const text = t.taskScreen;
  const { query: tasks, views: shown } = useTaskViews(listId);
  const expenses = useFutureExpenses(listId);
  const createTask = useCreateTask(listId);
  const updateTask = useUpdateTask(listId);
  const deleteTask = useDeleteTask(listId);
  const completeWithPurchases = useCompleteWithPurchases(listId);
  const addPurchase = useAddPurchase(listId);
  const saveEstimate = useAddEstimate(listId);
  const [highlightId, setHighlightId] = useState<string>();
  // A task whose edit (or whose new subtask) got 404: once the refetch has removed its row, the
  // message stays here.
  const [goneId, setGoneId] = useState<string | null>(null);
  // Last until the next change, like the message above: a roll-up note in a task's row, and why a
  // completion or reopen went back, in its row (spec E03, s04.28).
  const [notice, setNotice] = useState<RowText | null>(null);
  const [rowError, setRowError] = useState<RowText | null>(null);
  // An "Add estimate" refused with 409 (the item got subtasks elsewhere): its form goes with the
  // refetch, so the server's message stays here until the next change.
  const [estimateRefused, setEstimateRefused] = useState<RowText | null>(null);
  // Hook-level, so it runs for every toggle, not only the last one (lesson 2026-10-30). A 404: the
  // row is gone (deleted elsewhere), and the refetch removes it. Otherwise the replay has already
  // put the row back, and the row says so.
  const changeFailed = (error: unknown, { id, title }: { id: string; title: string }) => {
    if (isNotFound(error)) setGoneId(id);
    // A completion this screen thought had nothing to settle: another device added a purchase. The
    // refetch shows it, and the next tick asks (spec E04).
    else if (isPurchasesChanged(error)) {
      setRowError({ taskId: id, text: translateMessage(locale, PURCHASES_CHANGED_MESSAGE) });
    } else setRowError({ taskId: id, text: text.changeFailed(title) });
  };
  const setCompleted = useSetCompleted(listId, { onError: changeFailed });
  const toggleMarker = useToggleMarker(listId, { onError: changeFailed });
  const moveTask = useMoveTask(listId, {
    onError: (error, { id, title }) => {
      if (isNotFound(error)) setGoneId(id);
      else setRowError({ taskId: id, text: text.moveFailed(title) });
    },
  });
  const places = usePlaces();
  const createPlace = useCreatePlace();
  const updatePlace = useUpdatePlace(listId);
  const deletePlace = useDeletePlace(listId);
  // A 404 about the place: deleted meanwhile. Deleted here, its tick was already skipped by the
  // replay and nothing went back (P9); deleted elsewhere, the row says the tick went back.
  const queryClient = useQueryClient();
  const togglePlace = useTogglePlace(listId, {
    onError: (error, variables) => {
      if (!isPlaceNotFound(error)) return changeFailed(error, variables);
      // Read from the cache, not this render: a delete in this tab may have landed since.
      const cached = queryClient
        .getQueryData<PlaceView[]>(queryKeys.places())
        ?.some((place) => place.id === variables.placeId);
      if (cached) {
        setRowError({ taskId: variables.id, text: text.changeFailed(variables.title) });
      }
    },
  });
  const [placesRetrying, setPlacesRetrying] = useState(false);
  // A refetch of a list that never loaded goes back to "pending"; the failure stays on screen,
  // with "Trying again…", until it answers.
  const [retrying, setRetrying] = useState(false);
  const [expensesRetrying, setExpensesRetrying] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const firstLoad = useRef(true);
  const views = shown ?? [];
  const unestimated = expenses.data?.unestimated ?? [];
  const refusedShown =
    estimateRefused !== null && !unestimated.some((item) => item.id === estimateRefused.taskId);
  const goneShown = goneId !== null && !hasTask(views, goneId);

  // With Cache Components a page the user left is hidden (React Activity), not unmounted; it comes
  // back without the last add's highlight or an old message.
  useLayoutEffect(
    () => () => {
      setHighlightId(undefined);
      setGoneId(null);
      setNotice(null);
      setRowError(null);
      setEstimateRefused(null);
    },
    [],
  );

  // An empty list on the first load puts focus in quick add (spec E01, States), unless the user
  // has already moved it somewhere.
  useLayoutEffect(() => {
    if (tasks.data === undefined || !firstLoad.current) return;
    firstLoad.current = false;
    if (tasks.data.length > 0 || document.activeElement !== document.body) return;
    rootRef.current
      ?.querySelector<HTMLInputElement>('[data-slot="quick-add"] input[name="title"]')
      ?.focus();
  }, [tasks.data]);

  // The edited row is gone with its form, so focus goes to the list, or to the empty state after
  // the last task (spec E01, 404 on an edit; decision O4). Both are TaskList's focusable root.
  useLayoutEffect(() => {
    if (goneShown) listRef.current?.querySelector<HTMLElement>(':scope > [tabindex="-1"]')?.focus();
  }, [goneShown]);

  const retry = () => {
    setRetrying(true);
    void tasks.refetch().then(() => setRetrying(false));
  };

  const retryExpenses = () => {
    setExpensesRetrying(true);
    void expenses.refetch().then(() => setExpensesRetrying(false));
  };

  const startChange = () => {
    setGoneId(null);
    setNotice(null);
    setRowError(null);
    setEstimateRefused(null);
  };

  // A chosen place deleted meanwhile: the draft keeps everything, and the refetched places show
  // which one is gone (spec E02, #83 AC18).
  const add: TaskAdd = async (values, placeIds) => {
    startChange();
    const input = toCreateInput(values, null, placeIds);
    try {
      const task = await createTask.mutateAsync(input);
      setHighlightId(task.id);
      return { ok: true };
    } catch (error) {
      if (isPlaceNotFound(error)) return { ok: false, formError: text.placeGone };
      return translateResult(locale, submitError(error, values, text.addFailed));
    }
  };

  const addSubtask = async (
    parentId: string,
    values: TaskFormValues,
    placeIds: string[],
  ): Promise<SubmitResult<TaskField>> => {
    startChange();
    // The list as it is before the temporary subtask goes in: whether the parent had subtasks.
    const before = views;
    const input = toCreateInput(values, parentId, placeIds);
    try {
      const parent = await createTask.mutateAsync(input);
      const added = subtaskAdded(before, parent, text);
      setHighlightId(added.id);
      if (added.notice !== undefined) setNotice({ taskId: parent.id, text: added.notice });
      return { ok: true };
    } catch (error) {
      // The refetch shows the task completed, which closes this form; the row keeps the reason.
      if (isTaskCompleted(error)) {
        setNotice({
          taskId: parentId,
          text: text.addToCompleted(input.title, titleOf(before, parentId)),
        });
      }
      if (isPlaceNotFound(error)) return { ok: false, formError: text.placeGone };
      if (!isNotFound(error)) {
        return translateResult(locale, submitError(error, values, text.addFailed));
      }
      setGoneId(parentId);
      return { ok: false, formError: text.deleted };
    }
  };

  const edit: TaskEdit = async (id, values, opened) => {
    startChange();
    const input = toUpdateInput(views, id, values, opened);
    if (input === null) return { ok: true };
    try {
      await updateTask.mutateAsync({ id, input });
      return { ok: true };
    } catch (error) {
      if (!isNotFound(error)) {
        return translateResult(locale, submitError(error, values, text.saveFailed));
      }
      setGoneId(id);
      return { ok: false, formError: text.deleted };
    }
  };

  // A 404 means the task is already gone (deleted elsewhere, or no access): the dialog closes as
  // after a delete, and the refetch removes the row.
  // A 409 (the purchases changed, spec E04): the settle refetches, the dialog shows the new ones
  // and says why it is still open.
  const remove = (id: string, purchaseIds: string[]) => {
    startChange();
    return deleteTask.mutateAsync({ id, purchaseIds }).then(
      (parent) => {
        const notice = subtaskDeleted(parent, text);
        if (parent !== null && notice !== undefined) setNotice({ taskId: parent.id, text: notice });
        return true;
      },
      (error: unknown) => refusalOf(error),
    );
  };

  /** What a dialog that waited for the server shows: closed (404), the 409's reason, or a failure. */
  const refusalOf = (error: unknown): boolean | string => {
    if (isNotFound(error)) return true;
    if (error instanceof ApiError && error.status === 409) {
      return translateMessage(locale, error.message);
    }
    return false;
  };

  // Completing a row whose purchases the dialog settles waits for the server (spec E04).
  const completeSettling = (id: string, purchases: CompleteWithPurchasesVariables["purchases"]) => {
    startChange();
    return completeWithPurchases.mutateAsync({ id, purchases }).then(
      () => true,
      (error: unknown) => {
        if (isNotFound(error)) setGoneId(id);
        return refusalOf(error);
      },
    );
  };

  // "Add purchase" under a row (spec E04): the field keeps its text after a refusal.
  const purchases: PurchaseOptions = {
    validate: (title) => {
      const message = firstFieldErrors(addPurchaseInput, { title }).title;
      return message === undefined ? undefined : translateMessage(locale, message);
    },
    onAdd: async (id, title) => {
      startChange();
      try {
        await addPurchase.mutateAsync({ id, title });
        return { ok: true };
      } catch (error) {
        if (isNotFound(error)) setGoneId(id);
        return translateResult(locale, itemSubmitError(error, text.addPurchaseFailed));
      }
    },
    text: t.ui.shopping,
  };

  // "Add estimate" under future expenses (#47). Any outcome refetches the list and the total; a
  // 404 leaves the deleted notice, since the item and its form go with the refetch.
  const addEstimate = async (
    id: string,
    values: EstimateValues,
  ): Promise<SubmitResult<EstimateField>> => {
    startChange();
    try {
      await saveEstimate(id, toEstimate(values));
      return { ok: true };
    } catch (error) {
      if (isNotFound(error)) setGoneId(id);
      if (error instanceof ApiError && error.status === 409) {
        setEstimateRefused({ taskId: id, text: translateMessage(locale, error.message) });
      }
      return translateResult(locale, addEstimateError(error, values, text));
    }
  };

  const toggleComplete = (id: string, completed: boolean) => {
    startChange();
    // The confirmation can outlive its task when a background refetch removes the row.
    if (!hasTask(views, id)) {
      setGoneId(id);
      return;
    }
    setCompleted.mutate({ id, completed, title: titleOf(views, id) });
  };

  // "Important" / "Urgent" in the "…" of a row on screen (spec E02, #18): shown at once by the
  // replay, saved in the list queue.
  const markTask = (id: string, marker: Marker, on: boolean) => {
    startChange();
    toggleMarker.mutate({ id, marker, on, title: titleOf(views, id) });
  };

  // Drag, keyboard and "Move up / Move down" (spec E02, #17): shown at once by the replay, saved
  // in the list queue with only the new neighbours.
  const move = (id: string, { afterId, beforeId }: MovePosition) => {
    startChange();
    moveTask.mutate({ id, afterId, beforeId, title: titleOf(views, id) });
  };
  // A quick add still saving is outside the move groups, so a move picked now could name a last
  // neighbour that is no longer last once it is saved: no reordering anywhere in the list until
  // it settles (P1, P10; one `onMove` serves tasks and subtasks).
  const adding = views.some(
    (task) => isPendingTaskId(task.id) || task.subtasks.some(({ id }) => isPendingTaskId(id)),
  );

  const ownPlaces = places.data ?? [];

  // The task filter (spec 2026-12-03): screen state only, cleared by a reload. A selected place
  // deleted meanwhile (here or elsewhere) leaves the selection.
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [memory, setMemory] = useState<FilterMemory>({ keep: new Set(), seen: null });
  const placeIds = places.data
    ? selected.filter((id) => ownPlaces.some((own) => own.id === id))
    : selected;
  const selectionChanged = placeIds.length !== selected.length;
  const filter = { placeIds, query };
  const filtering = isFiltering(filter);
  const listed = tasks.data === undefined ? null : rowIds(views);
  const seen = memory.seen;
  const keep = new Set<string>();
  if (filtering && listed) {
    for (const id of listed) {
      if ((!selectionChanged && memory.keep.has(id)) || (seen && !seen.has(id))) keep.add(id);
    }
  }
  const filtered = filtering ? filterTasks(views, filter, keep) : null;
  const nextKeep = filtered ? new Set([...keep, ...filtered.ids]) : keep;
  // The places query can change the active filter even when the user has not touched the chips.
  if (selectionChanged) setSelected(placeIds);
  if (listed && (!sameIds(nextKeep, memory.keep) || !sameIds(listed, seen))) {
    setMemory({ keep: nextKeep, seen: listed });
  }
  const changeFilter = (change: { placeIds?: string[]; query?: string }) => {
    if (change.placeIds !== undefined) setSelected(change.placeIds);
    if (change.query !== undefined) setQuery(change.query);
    setMemory(({ seen }) => ({ keep: new Set(), seen }));
  };
  const clearFilter = () => changeFilter({ placeIds: [], query: "" });
  // "Clear filter" in the empty result is replaced by the whole list: focus goes to the search.
  const clearFromEmpty = () => {
    clearFilter();
    rootRef.current?.querySelector<HTMLInputElement>('[data-slot="task-filter"] input')?.focus();
  };

  const tickPlace = (id: string, placeId: string, assigned: boolean) => {
    startChange();
    togglePlace.mutate({ id, placeId, assigned, title: titleOf(views, id) });
  };
  // A refetch keeps the last places, but a failed one shows the error (lesson 2026-11-05), and
  // "Trying again…" keeps the failure, and its focused button, on screen until the answer.
  const placeOptions: PlaceOptions = {
    status:
      places.isError || placesRetrying ? "error" : places.data !== undefined ? "ready" : "loading",
    retrying: placesRetrying,
    onRetry: () => {
      setPlacesRetrying(true);
      void places.refetch().then(() => setPlacesRetrying(false));
    },
    all: ownPlaces.map(toPlace),
    atLimit: ownPlaces.length >= PLACE_LIMIT,
    validateName: (name, placeId) => {
      const message = placeNameError(name, ownPlaces, placeId);
      return message === undefined ? undefined : translateMessage(locale, message);
    },
    onToggle: tickPlace,
    // Create, then tick through the list queue (the design system's create-and-tick). If the tick
    // fails, the place stays in the list unticked and the row says so.
    onCreate: async (taskId, { name }) => {
      try {
        const place = await createPlace.mutateAsync(name);
        tickPlace(taskId, place.id, true);
        return { ok: true };
      } catch (error) {
        return translateResult(locale, placeSubmitError(error, t.placeScreen.createFailed));
      }
    },
    // A draft's new place: created and chosen in the form, on no task until Add (#83).
    onCreateForDraft: async ({ name }) => {
      try {
        const place = await createPlace.mutateAsync(name);
        return { ok: true, placeId: place.id };
      } catch (error) {
        return translateResult(locale, placeSubmitError(error, t.placeScreen.createFailed));
      }
    },
    onUpdate: async (placeId, values) => {
      try {
        await updatePlace.mutateAsync({ placeId, ...values });
        return { ok: true };
      } catch (error) {
        return translateResult(locale, placeSubmitError(error, t.placeScreen.saveFailed));
      }
    },
    onDelete: (placeId) => deletePlace.mutateAsync(placeId).then(() => true),
    text: t.ui.places,
  };
  const validateTask = (values: TaskFormValues) =>
    translateFieldErrors(locale, validateTaskForm(values));

  /** A row's item, with the message it currently has. */
  const withText = (item: TaskItem): TaskItem => ({
    ...item,
    ...(notice?.taskId === item.id && { notice: notice.text }),
    ...(rowError?.taskId === item.id && { error: rowError.text }),
    ...(item.subtasks && { subtasks: item.subtasks.map(withText) }),
  });

  return (
    <div
      ref={rootRef}
      data-slot="task-list-screen"
      data-list-id={listId}
      className="flex flex-col gap-between-groups"
    >
      {/* A refetch keeps the last total on screen, but a failed one shows the error: an outdated
          total never looks current. Loading shows only before the first answer. */}
      <FutureExpenses
        status={
          expenses.isError || expensesRetrying
            ? "error"
            : expenses.data !== undefined
              ? "ready"
              : "loading"
        }
        total={expenses.data?.total ?? null}
        unestimated={unestimated}
        onRetry={retryExpenses}
        retrying={expensesRetrying}
        validate={(values) => translateFieldErrors(locale, validateEstimate(values))}
        onAddEstimate={addEstimate}
        text={t.ui.expenses}
      />
      <TaskFilter
        places={places.isError ? [] : ownPlaces.map(toPlace)}
        selected={filter.placeIds}
        query={query}
        onPlacesChange={(placeIds) => changeFilter({ placeIds })}
        onQueryChange={(text) => changeFilter({ query: text })}
        onClear={clearFilter}
        shown={filtered && { tasks: filtered.tasks, total: filtered.total }}
        text={t.ui.taskFilter}
      />
      <QuickAdd
        validate={validateTask}
        onSubmit={add}
        places={toDraftPlaces(placeOptions)}
        text={t.ui.tasks}
      />
      {goneShown ? <Alert title={text.deleted} /> : null}
      {refusedShown ? <Alert title={estimateRefused.text} /> : null}
      <div ref={listRef}>
        {filtered && tasks.data && filtered.views.length === 0 ? (
          <EmptyState
            title={t.ui.taskFilter.noMatch}
            action={
              <Button variant="secondary" onClick={clearFromEmpty}>
                {t.ui.taskFilter.clearFilter}
              </Button>
            }
          />
        ) : (
          <TaskList
            status={tasks.data ? "ready" : tasks.isError || retrying ? "error" : "loading"}
            tasks={views
              .filter((view) => filtered === null || filtered.ids.has(view.id))
              .map((view) => withText(toTaskItem(view)))}
            visibleSubtaskIds={filtered?.ids}
            onRetry={retry}
            retrying={retrying}
            validate={validateTask}
            onEdit={edit}
            onAddSubtask={addSubtask}
            onDelete={remove}
            onToggleComplete={toggleComplete}
            onCompleteWithPurchases={completeSettling}
            purchases={purchases}
            onToggleMarker={markTask}
            onMove={adding || filtering ? undefined : move}
            places={placeOptions}
            highlightId={highlightId}
            text={t.ui.tasks}
          />
        )}
      </div>
    </div>
  );
}
