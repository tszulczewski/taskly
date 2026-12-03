"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { EmptyState } from "../../components/empty-state";
import { ErrorState } from "../../components/error-state";
import { Button } from "../../components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleIndicator,
  CollapsibleTrigger,
} from "../../components/ui/collapsible";
import { Skeleton } from "../../components/ui/skeleton";
import { Surface } from "../../components/ui/surface";
import { ItemQuickAdd, type ItemAdd } from "./item-quick-add";
import {
  itemCheckboxId,
  ShoppingItemRow,
  type ItemEdit,
  type ShoppingRowItem,
} from "./shopping-item-row";
import { defaultShoppingText, type ShoppingText } from "./text";

export interface ShoppingListProps {
  /** loading: the first load (a skeleton). error: it failed (a message with "Try again"). */
  status: "loading" | "error" | "ready";
  /** Items to buy, in list order: a new one comes first (spec E04, A6). */
  open: ShoppingRowItem[];
  /** Bought items, newest first. */
  bought: ShoppingRowItem[];
  onRetry: () => void;
  retrying?: boolean;
  validate: (title: string) => string | undefined;
  onAdd: ItemAdd;
  /** Marks an item bought, or open again; the app moves it at once. */
  onToggle: (item: ShoppingRowItem, bought: boolean) => void;
  onEdit: ItemEdit;
  /** Deletes an item at once; its row stays (pending) until the server confirmed. */
  onDelete: (item: ShoppingRowItem) => void;
  /** The item just added and confirmed. */
  highlightId?: string;
  text?: Partial<ShoppingText>;
}

const skeletonRows = ["first", "second", "third"];

/**
 * The shopping list (spec E04): quick add on top, the items to buy, and the bought ones in a
 * collapsed "Bought (n)" section, where unchecking is the undo. Built from the List recipe for a
 * list that is not tasks (decisions N1, N5); rows jump to their place, they do not slide (N9).
 */
export function ShoppingList({
  status,
  open,
  bought,
  onRetry,
  retrying,
  validate,
  onAdd,
  onToggle,
  onEdit,
  onDelete,
  highlightId,
  text,
}: ShoppingListProps) {
  const t = { ...defaultShoppingText, ...text };
  const [boughtOpen, setBoughtOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  // After a tick the row moves: focus follows it, or, into the closed section, goes to the next
  // item to buy (WCAG 2.4.3). After a delete it goes to the list.
  const focusAfter = useRef<{ id: string; bought: boolean; fallback: string | null } | null>(null);
  const deleting = useRef<string | null>(null);

  const focusAddField = () =>
    rootRef.current?.querySelector<HTMLElement>('[data-slot="item-quick-add"] input')?.focus();

  useLayoutEffect(() => {
    const moved = focusAfter.current;
    const now = moved && [...open, ...bought].find((item) => item.id === moved.id);
    // Wait for the render that shows the item in its new state.
    if (moved && now?.bought !== moved.bought) {
      if (now === undefined) focusAfter.current = null;
    } else if (moved) {
      focusAfter.current = null;
      const box = [moved.id, moved.fallback]
        .map((id) => (id === null ? null : document.getElementById(itemCheckboxId(id))))
        .find((element) => element !== null);
      if (box) box.focus();
      else focusAddField();
    }
    const gone = deleting.current;
    if (gone !== null && ![...open, ...bought].some((item) => item.id === gone)) {
      deleting.current = null;
      if (listRef.current) listRef.current.focus();
      else focusAddField();
    }
  });

  const toggle = (item: ShoppingRowItem, next: boolean) => {
    const index = open.findIndex((other) => other.id === item.id);
    const fallback = next ? (open[index + 1] ?? open[index - 1] ?? null) : null;
    focusAfter.current = { id: item.id, bought: next, fallback: fallback?.id ?? null };
    onToggle(item, next);
  };
  const remove = (item: ShoppingRowItem) => {
    deleting.current = item.id;
    onDelete(item);
  };

  const row = (item: ShoppingRowItem) => (
    <ShoppingItemRow
      key={item.id}
      item={item}
      validate={validate}
      onToggle={toggle}
      onEdit={onEdit}
      onDelete={remove}
      highlighted={highlightId === item.id}
      text={text}
    />
  );

  let body;
  if (status === "loading") {
    body = (
      <Surface data-slot="shopping-list" aria-busy="true">
        {/* One target-high block per row, the checkbox column empty, one body-size bar (N8, U2). */}
        {skeletonRows.map((name) => (
          <div
            key={name}
            className="flex gap-group border-t border-divider px-inset py-row-y first:border-t-0"
          >
            <span aria-hidden="true" className="w-touch shrink-0" />
            <div className="flex min-h-touch min-w-0 flex-1 flex-col justify-center">
              <Skeleton className="w-2/3" />
            </div>
          </div>
        ))}
        <span role="status" className="sr-only">
          {t.loading}
        </span>
      </Surface>
    );
  } else if (status === "error") {
    body = (
      <ErrorState
        title={t.loadError}
        onRetry={onRetry}
        retrying={retrying}
        retryLabel={t.retry}
        retryingLabel={t.retrying}
      />
    );
  } else if (open.length === 0 && bought.length === 0) {
    body = (
      <Surface data-slot="shopping-list">
        <EmptyState title={t.emptyTitle}>{t.emptyBody}</EmptyState>
      </Surface>
    );
  } else {
    body = (
      <>
        {/* Everything bought needs no message (decision N10). */}
        {open.length > 0 ? (
          <Surface asChild>
            {/* Focusable so focus has a place to go after its row was deleted. */}
            <ul
              ref={listRef}
              tabIndex={-1}
              aria-label={t.list}
              data-slot="shopping-list"
              className="outline-none focus-visible:focus-ring"
            >
              {open.map(row)}
            </ul>
          </Surface>
        ) : null}
        {bought.length > 0 ? (
          <Collapsible open={boughtOpen} onOpenChange={setBoughtOpen}>
            <CollapsibleTrigger asChild>
              <Button variant="ghost" className="self-start">
                <CollapsibleIndicator />
                {t.boughtSection(bought.length)}
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <Surface asChild className="mt-group">
                <ul aria-label={t.boughtList}>{bought.map(row)}</ul>
              </Surface>
            </CollapsibleContent>
          </Collapsible>
        ) : null}
      </>
    );
  }

  return (
    <div ref={rootRef} className="flex flex-col gap-between-groups">
      <ItemQuickAdd validate={validate} onSubmit={onAdd} text={text} />
      {body}
    </div>
  );
}
