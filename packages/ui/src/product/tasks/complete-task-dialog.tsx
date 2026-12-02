"use client";

import { useState } from "react";
import { ConfirmDialog } from "../../components/ui/confirm-dialog";
import { Label } from "../../components/ui/label";
import { RadioGroup, RadioGroupItem } from "../../components/ui/radio-group";
import { defaultTaskText, type TaskText } from "./text";
import type { TaskItem } from "./types";

/** What a completion does with the purchases it settles (spec E04). */
export type PurchaseAction = "bought" | "removed";

/**
 * A completion that settles purchases waits for the server: `true` closes the dialog, a string
 * keeps it open with that message (the purchases changed meanwhile), `false` with a failure.
 */
export type SettledCompletion = (
  task: TaskItem,
  purchases: { action: PurchaseAction; ids: string[] },
) => Promise<boolean | string>;

export interface CompleteTaskDialogProps {
  /** The task or subtask to complete; null keeps the dialog closed. */
  task: TaskItem | null;
  /** How many of its subtasks are still open; the list asks when there is one, or a purchase. */
  openSubtasks: number;
  /** Completes a row without purchases to settle: at once, as the list shows it (optimistic). */
  onConfirm: (task: TaskItem) => void;
  /** Completes a row with purchases (`task.purchases`), the chosen action applied to them all. */
  onConfirmWithPurchases?: SettledCompletion;
  onCancel: () => void;
  /** Where focus goes on close; the list moves it to the task's checkbox. */
  onCloseAutoFocus?: (event: Event) => void;
  text?: Partial<TaskText>;
}

const actions = ["bought", "removed"] as const;

/**
 * Asks once before completing a row that still has open subtasks or unbought purchases: the
 * subtasks are completed with it (R09) and reopening does not reopen them (R11); the purchases are
 * all marked bought or all removed (spec E04, A5). Cancel changes nothing (decision I2).
 */
export function CompleteTaskDialog({
  task,
  openSubtasks,
  onConfirm,
  onConfirmWithPurchases,
  onCancel,
  onCloseAutoFocus,
  text,
}: CompleteTaskDialogProps) {
  const t = { ...defaultTaskText, ...text };
  const [action, setAction] = useState<PurchaseAction>("bought");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  if (task === null) return null;
  const purchases = task.purchases ?? [];
  const names = purchases.map((purchase) => purchase.title);

  const reset = () => {
    setAction("bought");
    setError(undefined);
  };

  const confirm = async () => {
    if (purchases.length === 0 || !onConfirmWithPurchases) {
      onConfirm(task);
      return;
    }
    setPending(true);
    setError(undefined);
    const ids = purchases.map((purchase) => purchase.id);
    const result = await onConfirmWithPurchases(task, { action, ids }).catch(() => false);
    setPending(false);
    if (result === true) reset();
    else setError(typeof result === "string" ? result : t.completeError);
  };

  return (
    <ConfirmDialog
      open
      // While pending the dialog cannot close (ConfirmDialog): only Cancel and Escape get here.
      onOpenChange={() => {
        reset();
        onCancel();
      }}
      title={
        openSubtasks > 0
          ? t.completeTitle(task.title, openSubtasks)
          : t.completeTitleAlone(task.title)
      }
      description={
        <>
          {openSubtasks > 0 ? <p>{t.completeDescription}</p> : null}
          {names.length > 0 ? (
            <>
              <p>{t.completePurchases(names)}</p>
              <RadioGroup
                aria-label={t.purchasesChoice}
                value={action}
                onValueChange={(value) => setAction(value as PurchaseAction)}
                disabled={pending}
              >
                {actions.map((value) => (
                  <div key={value} className="flex items-center text-primary">
                    <RadioGroupItem id={`complete-purchases-${value}`} value={value} />
                    <Label htmlFor={`complete-purchases-${value}`}>
                      {value === "bought" ? t.markBought : t.removeFromList}
                    </Label>
                  </div>
                ))}
              </RadioGroup>
            </>
          ) : null}
        </>
      }
      confirmLabel={t.completeConfirm}
      confirmVariant="primary"
      pendingLabel={t.saving}
      cancelLabel={t.cancel}
      onConfirm={() => void confirm()}
      pending={pending}
      error={error}
      onCloseAutoFocus={onCloseAutoFocus}
    />
  );
}
