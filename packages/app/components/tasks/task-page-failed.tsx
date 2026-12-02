"use client";

import { ErrorState } from "@taskly/ui";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useAppText } from "../locale-provider";

/**
 * "Page did not open" (spec E01, States; s04.21): the default list could not be opened, so there
 * is no quick add and no list. "Try again" renders the page on the server again.
 */
export function TaskPageFailed() {
  const { t } = useAppText();
  const router = useRouter();
  const [retrying, startTransition] = useTransition();
  return (
    <ErrorState
      title={t.pageFailed}
      onRetry={() => startTransition(() => router.refresh())}
      retrying={retrying}
      retryLabel={t.ui.tasks.retry}
      retryingLabel={t.ui.tasks.retrying}
    />
  );
}
