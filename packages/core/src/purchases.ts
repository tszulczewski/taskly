import type { Purchase, SubtaskView, TaskView } from "./schemas";

/**
 * The unbought purchases a delete or a completion of this row settles (spec E04): the row's own,
 * and for a task those of all its subtasks, which go or complete with it. The dialogs list them and
 * send their ids; the server compares them with what it holds.
 */
export function purchasesToSettle(row: SubtaskView | TaskView): Purchase[] {
  const subtasks = "subtasks" in row ? row.subtasks : [];
  return [...row.pendingPurchases, ...subtasks.flatMap((subtask) => subtask.pendingPurchases)];
}
