"use client";

import { Ellipsis } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { FormField } from "../../components/form-field";
import { Alert } from "../../components/ui/alert";
import { Button } from "../../components/ui/button";
import { Checkbox } from "../../components/ui/checkbox";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "../../components/ui/menu";
import { Tooltip } from "../../components/ui/tooltip";
import { cn } from "../../lib/cn";
import { useForm, type SubmitResult } from "../../lib/use-form";
import { defaultShoppingText, type ShoppingText } from "./text";

/** One item of the shopping list as the screen shows it. */
export interface ShoppingRowItem {
  id: string;
  title: string;
  bought: boolean;
  /** The title of the task it is for (spec E04, Phase 2); null or absent when it has none. */
  link?: string | null;
  /** Not confirmed by the server yet: a temporary id, so nothing can act on it. */
  pending?: boolean;
  /** Why the last change went back; shown in the row. */
  error?: string;
}

/** Saves a new name; resolves after the server confirmed or refused it. */
export type ItemEdit = (id: string, title: string) => Promise<SubmitResult<"title">>;

export interface ShoppingItemRowProps {
  item: ShoppingRowItem;
  validate: (title: string) => string | undefined;
  onToggle: (item: ShoppingRowItem, bought: boolean) => void;
  onEdit: ItemEdit;
  /** Deletes at once, with no question (spec E04). */
  onDelete: (item: ShoppingRowItem) => void;
  /** Just added and confirmed: highlighted once and scrolled into view. */
  highlighted?: boolean;
  text?: Partial<ShoppingText>;
}

/** The id of an item's checkbox, so the list can put focus back on it after the row moved. */
export const itemCheckboxId = (id: string) => `shopping-item-${id}`;

function EditForm({
  item,
  validate,
  onSave,
  onCancel,
  t,
}: {
  item: ShoppingRowItem;
  validate: (title: string) => string | undefined;
  onSave: (title: string) => Promise<SubmitResult<"title">>;
  onCancel: () => void;
  t: ShoppingText;
}) {
  const form = useForm<"title">({
    initialValues: { title: item.title },
    validate: ({ title }) => ({ title: validate(title) }),
    onSubmit: ({ title }) => onSave(title),
    unexpectedError: t.unexpectedError,
  });
  return (
    <div className="bg-raised p-inset">
      <form
        {...form.formProps}
        aria-label={t.editItem(item.title)}
        className="flex flex-col gap-between-groups"
        onKeyDown={(event) => {
          if (event.key === "Escape" && !form.pending) onCancel();
        }}
      >
        {form.formError ? <Alert title={form.formError} /> : null}
        <FormField label={t.name} error={form.errors.title}>
          {(control) => <Input {...control} {...form.field("title")} autoFocus />}
        </FormField>
        <div className="flex flex-col gap-group wide:flex-row">
          <Button type="submit" variant="primary" loading={form.pending}>
            {form.pending ? t.saving : t.save}
          </Button>
          <Button disabled={form.pending} onClick={onCancel}>
            {t.cancel}
          </Button>
        </div>
      </form>
    </div>
  );
}

/**
 * A row of the shopping list (Patterns › List, a list that is not tasks): a checkbox with the
 * item's name as its visible label (N5), what it is for, and "…" with Edit and Delete. A bought
 * item keeps both (O5). Edit turns the row into its form in place (Patterns › Inline edit, O1).
 */
export function ShoppingItemRow({
  item,
  validate,
  onToggle,
  onEdit,
  onDelete,
  highlighted,
  text,
}: ShoppingItemRowProps) {
  const t = { ...defaultShoppingText, ...text };
  const [editing, setEditing] = useState(false);
  const lineRef = useRef<HTMLDivElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  // Edit moves focus into the form itself, so the menu must not take it back to "…".
  const menuMovedFocus = useRef(false);

  useLayoutEffect(() => {
    if (editing || !returnFocus.current) return;
    returnFocus.current = false;
    menuTriggerRef.current?.focus();
  }, [editing]);

  useLayoutEffect(() => {
    if (!highlighted) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    lineRef.current?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
  }, [highlighted]);

  const closeEditing = () => {
    returnFocus.current = true;
    setEditing(false);
  };
  const save = async (title: string) => {
    const result = await onEdit(item.id, title);
    if (result.ok) closeEditing();
    return result;
  };

  const checkboxId = itemCheckboxId(item.id);
  return (
    <li data-slot="shopping-item" className="border-t border-divider first:border-t-0">
      {editing ? (
        <EditForm item={item} validate={validate} onSave={save} onCancel={closeEditing} t={t} />
      ) : (
        <div
          ref={lineRef}
          data-pending={item.pending || undefined}
          className={cn(
            "flex min-h-row items-start gap-group px-inset py-row-y hover:bg-raised",
            highlighted && "row-highlight",
          )}
        >
          <Checkbox
            id={checkboxId}
            checked={item.bought}
            disabled={item.pending}
            onCheckedChange={(bought) => onToggle(item, bought)}
          />
          <div className="flex min-h-touch min-w-0 flex-1 flex-col justify-center">
            <Label htmlFor={checkboxId}>
              <span className={cn("break-words", item.bought && "text-muted line-through")}>
                {item.title}
              </span>
              {item.link ? <span className="text-muted"> · {item.link}</span> : null}
            </Label>
            {item.pending ? <span className="text-meta text-muted">{t.pending}</span> : null}
          </div>
          <Menu modal={false}>
            {/* The tooltip reads the label of its direct child, so MenuTrigger carries it too (N4). */}
            <Tooltip>
              <MenuTrigger asChild aria-label={t.moreActions(item.title)}>
                <Button
                  ref={menuTriggerRef}
                  variant="ghost"
                  size="icon"
                  aria-label={t.moreActions(item.title)}
                >
                  <Ellipsis />
                </Button>
              </MenuTrigger>
            </Tooltip>
            <MenuContent
              onCloseAutoFocus={(event) => {
                if (!menuMovedFocus.current) return;
                menuMovedFocus.current = false;
                event.preventDefault();
              }}
            >
              <MenuItem
                disabled={item.pending}
                onSelect={() => {
                  menuMovedFocus.current = true;
                  setEditing(true);
                }}
              >
                {t.edit}
              </MenuItem>
              <MenuSeparator />
              <MenuItem tone="danger" disabled={item.pending} onSelect={() => onDelete(item)}>
                {t.delete}
              </MenuItem>
            </MenuContent>
          </Menu>
        </div>
      )}
      {item.error ? (
        <div className="flex gap-group px-inset pb-row-y">
          <span aria-hidden="true" className="w-touch shrink-0" />
          <p role="alert" className="text-meta text-danger">
            {item.error}
          </p>
        </div>
      ) : null}
    </li>
  );
}
