/** All TanStack Query keys live here; never write inline key arrays. */
export const queryKeys = {
  lists: () => ["lists"] as const,
  tasks: (listId: string) => ["lists", listId, "tasks"] as const,
  /**
   * Mutation keys of the task changes the screen shows before the server confirms them, replayed
   * over the server's data while pending (spec E03, UI/UX). Under `tasks`, so the list's
   * `isMutating` counts them too.
   */
  taskChanges: (listId: string) => ["lists", listId, "tasks", "change"] as const,
  taskChange: (listId: string, kind: "completion" | "marker" | "place" | "move") =>
    ["lists", listId, "tasks", "change", kind] as const,
  /** The session user's places (spec E02, #19), not a list's: the same in every list. */
  places: () => ["places"] as const,
  /** The session user's own shopping list (spec E04): one per user, so no list id on the client. */
  shopping: () => ["shopping"] as const,
  /** Mutation key of shopping deletes, which the screen shows as pending rows. */
  shoppingDelete: () => ["shopping", "delete"] as const,
  /** Not under `tasks`: it holds no optimistic state, so no task mutation's rule skips it. */
  futureExpenses: (listId: string) => ["lists", listId, "future-expenses"] as const,
};
