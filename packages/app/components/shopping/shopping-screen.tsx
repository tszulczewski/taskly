"use client";

import { shoppingItemInput } from "@taskly/core";
import { ShoppingList, type ShoppingRowItem, type SubmitResult } from "@taskly/ui";
import { useLayoutEffect, useState } from "react";
import { ApiError } from "../../lib/api-client";
import { firstFieldErrors } from "../../lib/form-errors";
import { translateMessage, translateResult } from "../../lib/text";
import { useAppText } from "../locale-provider";
import { isNotFound } from "../tasks/task-items";
import { type RowText, toRows } from "./shopping-items";
import {
  useAddShoppingItem,
  useDeleteShoppingItem,
  useDeletingIds,
  useRenameShoppingItem,
  useShoppingList,
  useTickShoppingItem,
} from "./use-shopping";

type Refusal = Extract<SubmitResult<"title">, { ok: false }>;

/** A refused add or rename: a 409 above the field, a 400 under it, anything else `fallback`. */
export function itemSubmitError(error: unknown, fallback: string): Refusal {
  if (error instanceof ApiError && error.status === 409)
    return { ok: false, formError: error.message };
  const title = error instanceof ApiError ? error.fieldErrors?.title?.[0] : undefined;
  return title === undefined
    ? { ok: false, formError: fallback }
    : { ok: false, fieldErrors: { title } };
}

/**
 * The `/shopping` screen (spec E04, #114), under the page heading: quick add, the items to buy and
 * the bought ones. An add and a tick show at once; an edit and a delete wait for the server.
 */
export function ShoppingScreen() {
  const { locale, t } = useAppText();
  const text = t.shoppingScreen;
  const list = useShoppingList();
  const add = useAddShoppingItem();
  const rename = useRenameShoppingItem();
  const [rowError, setRowError] = useState<RowText | null>(null);
  const [highlightId, setHighlightId] = useState<string>();
  // A refetch of a list that never loaded goes back to "pending"; the failure stays on screen,
  // with "Trying again…", until it answers (lesson 2026-10-29).
  const [retrying, setRetrying] = useState(false);
  // A 404: deleted elsewhere, and the hook has dropped the row. Otherwise it went back.
  const tick = useTickShoppingItem({
    onError: (error, { item }) => {
      if (!isNotFound(error)) setRowError({ id: item.id, text: text.saveFailed });
    },
  });
  const remove = useDeleteShoppingItem({
    onError: (_error, id) => setRowError({ id, text: text.deleteFailed }),
  });
  const deleting = useDeletingIds();
  const data = list.data;

  // With Cache Components a page the user left is hidden (React Activity), not unmounted; it comes
  // back without the last add's highlight or an old message.
  useLayoutEffect(
    () => () => {
      setHighlightId(undefined);
      setRowError(null);
    },
    [],
  );

  const validate = (title: string) => {
    const message = firstFieldErrors(shoppingItemInput, { title }).title;
    return message === undefined ? undefined : translateMessage(locale, message);
  };

  const retry = () => {
    setRetrying(true);
    void list.refetch().then(() => setRetrying(false));
  };

  const onAdd = async (title: string): Promise<SubmitResult<"title">> => {
    setRowError(null);
    try {
      const item = await add.mutateAsync(title);
      setHighlightId(item.id);
      return { ok: true };
    } catch (error) {
      return translateResult(locale, itemSubmitError(error, text.addFailed));
    }
  };

  const onToggle = (row: ShoppingRowItem, bought: boolean) => {
    setRowError(null);
    // Rows come from the cached list, so the item is there.
    const item = [...data!.open, ...data!.bought].find(({ id }) => id === row.id)!;
    tick.mutate({ item, bought });
  };

  const onEdit = async (id: string, title: string): Promise<SubmitResult<"title">> => {
    setRowError(null);
    try {
      await rename.mutateAsync({ id, title });
      return { ok: true };
    } catch (error) {
      return translateResult(locale, itemSubmitError(error, text.saveFailed));
    }
  };

  const onDelete = (row: ShoppingRowItem) => {
    setRowError(null);
    remove.mutate(row.id);
  };

  return (
    <ShoppingList
      status={data ? "ready" : list.isError || retrying ? "error" : "loading"}
      open={toRows(data?.open ?? [], deleting, rowError)}
      bought={toRows(data?.bought ?? [], deleting, rowError)}
      onRetry={retry}
      retrying={retrying}
      validate={validate}
      onAdd={onAdd}
      onToggle={onToggle}
      onEdit={onEdit}
      onDelete={onDelete}
      highlightId={highlightId}
      text={t.ui.shopping}
    />
  );
}
