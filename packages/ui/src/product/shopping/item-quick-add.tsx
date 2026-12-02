"use client";

import { FormField } from "../../components/form-field";
import { Alert } from "../../components/ui/alert";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { TextAction } from "../../components/ui/text-action";
import { cn } from "../../lib/cn";
import { useForm, type SubmitResult } from "../../lib/use-form";
import { defaultShoppingText, type ShoppingText } from "./text";

/** Adds an item by its name; resolves after the server confirmed or refused it. */
export type ItemAdd = (title: string) => Promise<SubmitResult<"title">>;

export interface ItemQuickAddProps {
  /** The field's message for a name the shared schema refuses, or undefined. */
  validate: (title: string) => string | undefined;
  /** On `{ ok: true }` the field clears and keeps focus for the next item; otherwise the text stays. */
  onSubmit: ItemAdd;
  /** Under a task row: shows "Done", and Escape closes the form too (spec E04, Phase 2). */
  onDone?: () => void;
  /** The field's label; "New purchase" by default. */
  label?: string;
  autoFocus?: boolean;
  className?: string;
  text?: Partial<ShoppingText>;
}

/**
 * Quick capture by name alone (decision N3): type, press Enter, type the next one. A visible "Add"
 * too; the field clears and keeps focus only after the server confirmed, and a refusal keeps the
 * text and says why above the field (Patterns › Quick capture).
 */
export function ItemQuickAdd({
  validate,
  onSubmit,
  onDone,
  label,
  autoFocus,
  className,
  text,
}: ItemQuickAddProps) {
  const t = { ...defaultShoppingText, ...text };
  const form = useForm<"title">({
    initialValues: { title: "" },
    validate: ({ title }) => ({ title: validate(title) }),
    onSubmit: ({ title }) => onSubmit(title),
    unexpectedError: t.unexpectedError,
    resetOnSuccess: true,
  });

  return (
    <form
      {...form.formProps}
      data-slot="item-quick-add"
      className={cn("flex flex-col gap-group", className)}
      onKeyDown={(event) => {
        if (event.key === "Escape" && onDone && !form.pending) onDone();
      }}
    >
      {form.formError ? <Alert title={form.formError} /> : null}
      <FormField label={label ?? t.newItem} error={form.errors.title}>
        {(control) => (
          <div className="flex gap-group">
            <Input
              {...control}
              {...form.field("title")}
              placeholder={t.placeholder}
              enterKeyHint="done"
              autoComplete="off"
              autoFocus={autoFocus}
              className="min-w-0 flex-1"
            />
            <Button type="submit" variant="primary" loading={form.pending}>
              {form.pending ? t.adding : t.add}
            </Button>
          </div>
        )}
      </FormField>
      {onDone ? (
        <TextAction tone="muted" disabled={form.pending} onClick={onDone} className="self-start">
          {t.done}
        </TextAction>
      ) : null}
    </form>
  );
}
