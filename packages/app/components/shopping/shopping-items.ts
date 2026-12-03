import type { ShoppingItemView, ShoppingListView } from "@taskly/core";
import type { ShoppingRowItem, SubmitResult } from "@taskly/ui";
import { ApiError } from "../../lib/api-client";

/** Ids of items the server has not confirmed yet; never sent to it. */
export const PENDING_PREFIX = "pending-shopping-";
export const isPending = (id: string) => id.startsWith(PENDING_PREFIX);

/** Open items in list order (keys compare bytewise, as `COLLATE "C"`); a pending key "" is first. */
const byPosition = (a: ShoppingItemView, b: ShoppingItemView) =>
  a.position < b.position ? -1 : a.position > b.position ? 1 : 0;
/** Bought items newest first: ISO times compare as strings, and a bought item has one (DB check). */
const byBoughtAt = (a: ShoppingItemView, b: ShoppingItemView) =>
  b.boughtAt!.localeCompare(a.boughtAt!);

/** The list without the item `id`, wherever it is. */
export function withoutItem(list: ShoppingListView, id: string): ShoppingListView {
  return {
    open: list.open.filter((item) => item.id !== id),
    bought: list.bought.filter((item) => item.id !== id),
  };
}

/**
 * The list with `item` in the part its state says, in that part's order; `replacing` names a row it
 * takes the place of (a pending add).
 */
export function withItem(
  list: ShoppingListView,
  item: ShoppingItemView,
  replacing = item.id,
): ShoppingListView {
  const rest = withoutItem(withoutItem(list, replacing), item.id);
  return item.bought
    ? { open: rest.open, bought: [...rest.bought, item].sort(byBoughtAt) }
    : { open: [...rest.open, item].sort(byPosition), bought: rest.bought };
}

/** The item as the server will hold it once the tick lands: moved now (spec E04, Optimistic). */
export function ticked(item: ShoppingItemView, bought: boolean, now: Date): ShoppingItemView {
  return { ...item, bought, boughtAt: bought ? now.toISOString() : null };
}

/** A message in a row: why a change went back. */
export interface RowText {
  id: string;
  text: string;
}

/** The rows the screen shows: pending adds and deletes waiting, and the last refusal. */
export function toRows(
  items: ShoppingItemView[],
  deleting: ReadonlySet<string>,
  rowError: RowText | null,
): ShoppingRowItem[] {
  return items.map((item) => ({
    id: item.id,
    title: item.title,
    bought: item.bought,
    link: item.link?.title ?? null,
    pending: isPending(item.id) || deleting.has(item.id),
    ...(rowError?.id === item.id && { error: rowError.text }),
  }));
}

type Refusal = Extract<SubmitResult<"title">, { ok: false }>;

/** A refused add or rename: a 409 above the field, a 400 under it, anything else `fallback`. */
export function itemSubmitError(error: unknown, fallback: string): Refusal {
  if (error instanceof ApiError && error.status === 409) {
    return { ok: false, formError: error.message };
  }
  const title = error instanceof ApiError ? error.fieldErrors?.title?.[0] : undefined;
  return title === undefined
    ? { ok: false, formError: fallback }
    : { ok: false, fieldErrors: { title } };
}
