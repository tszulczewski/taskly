"use client";

import {
  deleteShoppingItemResponseSchema,
  type ShoppingItemView,
  shoppingItemViewSchema,
  type ShoppingListView,
  shoppingListViewSchema,
} from "@taskly/core";
import {
  type QueryClient,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { apiCall } from "../../lib/api-client";
import { queryKeys } from "../../lib/query-keys";
import { isNotFound } from "../tasks/task-items";
import { PENDING_PREFIX, ticked, withItem, withoutItem } from "./shopping-items";

const itemPath = (itemId: string) => `/api/shopping/items/${encodeURIComponent(itemId)}`;

/**
 * One queue for every shopping change: this device's adds never pick the same top key (a 409),
 * and an older answer never lands after a newer one (lesson 2026-11-03).
 */
const queue = { id: "shopping" };

/** The session user's shopping list (`GET /api/shopping`), created on first use. */
export function useShoppingList() {
  return useQuery({
    queryKey: queryKeys.shopping(),
    queryFn: () => apiCall("/api/shopping", { response: shoppingListViewSchema }),
  });
}

/** Changes the cached list; nothing to change before it first loaded (an add can come first). */
const updateList = (
  queryClient: QueryClient,
  update: (list: ShoppingListView) => ShoppingListView,
) =>
  queryClient.setQueryData<ShoppingListView>(queryKeys.shopping(), (list) => list && update(list));

/**
 * Writes a server answer over the cached list. Any refetch in flight is cancelled first: it was
 * sent before this answer and would land on top of it (lesson 2026-10-29).
 */
async function writeList(
  queryClient: QueryClient,
  update: (list: ShoppingListView) => ShoppingListView,
) {
  await queryClient.cancelQueries({ queryKey: queryKeys.shopping() });
  updateList(queryClient, update);
}

/**
 * Refetches once the last shopping change settled: a refetch while others are pending would wipe
 * their optimistic rows (the settling one still counts, lesson 2026-10-29). The task lists are
 * only marked stale while another page shows them.
 */
function settle(queryClient: QueryClient) {
  if (queryClient.isMutating({ mutationKey: queryKeys.shopping() }) > 1) return;
  // A linked item bought, renamed or deleted changes its task's marker and dialogs (spec E04).
  void queryClient.invalidateQueries({ queryKey: queryKeys.lists() });
  return queryClient.invalidateQueries({ queryKey: queryKeys.shopping() });
}

let pendingCount = 0;

/**
 * Adds an item (`POST /api/shopping/items`): a pending row on top at once, replaced by the
 * server's item. A refused add removes only its own row; the form keeps the text.
 */
export function useAddShoppingItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: queryKeys.shopping(),
    scope: queue,
    mutationFn: (title: string) =>
      apiCall("/api/shopping/items", {
        method: "POST",
        body: { title },
        response: shoppingItemViewSchema,
      }),
    onMutate: async (title) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.shopping() });
      pendingCount += 1;
      const tempId = `${PENDING_PREFIX}${pendingCount}`;
      const temporary = {
        id: tempId,
        title,
        bought: false,
        boughtAt: null,
        position: "",
        link: null,
      };
      updateList(queryClient, (list) => withItem(list, temporary));
      return { tempId };
    },
    onSuccess: (item, _title, context) =>
      writeList(queryClient, (list) => withItem(list, item, context.tempId)),
    // Only this add's own row goes: a snapshot would also drop other adds still in flight.
    onError: (_error, _title, context) =>
      updateList(queryClient, (list) => withoutItem(list, context!.tempId)),
    onSettled: () => settle(queryClient),
  });
}

export interface TickVariables {
  item: ShoppingItemView;
  bought: boolean;
}

/**
 * Marks an item bought or open again (`PATCH`, `{ bought }`): it moves at once. A refusal puts it
 * back as it was; a 404 (deleted elsewhere) drops it. `onError` runs for every tick, not only the
 * last one (lesson 2026-10-30).
 */
export function useTickShoppingItem({
  onError,
}: {
  onError: (error: unknown, variables: TickVariables) => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: queryKeys.shopping(),
    scope: queue,
    mutationFn: ({ item, bought }: TickVariables) =>
      apiCall(itemPath(item.id), {
        method: "PATCH",
        body: { bought },
        response: shoppingItemViewSchema,
      }),
    onMutate: async ({ item, bought }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.shopping() });
      updateList(queryClient, (list) => withItem(list, ticked(item, bought, new Date())));
    },
    onSuccess: (item) => writeList(queryClient, (list) => withItem(list, item)),
    onError: (error, variables) => {
      updateList(queryClient, (list) =>
        isNotFound(error) ? withoutItem(list, variables.item.id) : withItem(list, variables.item),
      );
      onError(error, variables);
    },
    onSettled: () => settle(queryClient),
  });
}

/** Renames an item (`PATCH`, `{ title }`). Not optimistic: the edit form waits for the server. */
export function useRenameShoppingItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: queryKeys.shopping(),
    scope: queue,
    mutationFn: ({ id, title }: { id: string; title: string }) =>
      apiCall(itemPath(id), { method: "PATCH", body: { title }, response: shoppingItemViewSchema }),
    onSuccess: (item) => writeList(queryClient, (list) => withItem(list, item)),
    onError: (error, { id }) => {
      if (isNotFound(error)) updateList(queryClient, (list) => withoutItem(list, id));
    },
    onSettled: () => settle(queryClient),
  });
}

/**
 * Deletes an item (`DELETE`); its row waits, pending, until the server confirmed. Already gone (a
 * 404) is the outcome asked for.
 */
export function useDeleteShoppingItem({
  onError,
}: {
  onError: (error: unknown, id: string) => void;
}) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: queryKeys.shoppingDelete(),
    scope: queue,
    mutationFn: (id: string) =>
      apiCall(itemPath(id), { method: "DELETE", response: deleteShoppingItemResponseSchema }).catch(
        (error: unknown) => {
          if (isNotFound(error)) return null;
          throw error;
        },
      ),
    onSuccess: (_none, id) => writeList(queryClient, (list) => withoutItem(list, id)),
    onError,
    onSettled: () => settle(queryClient),
  });
}

/** Ids of the items whose delete has not been answered yet. */
export function useDeletingIds(): ReadonlySet<string> {
  const ids = useMutationState({
    filters: { mutationKey: queryKeys.shoppingDelete(), status: "pending" },
    select: (mutation) => mutation.state.variables as string,
  });
  return new Set(ids);
}
