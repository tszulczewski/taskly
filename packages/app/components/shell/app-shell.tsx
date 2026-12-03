"use client";

import { type AppPage, AppShell as AppShellView } from "@taskly/ui";
import NextLink from "next/link";
import type { ReactNode } from "react";
import { useSignOut, useSignOutOtherDevices } from "../auth/use-sign-out";
import { useAppText } from "../locale-provider";
import { useTheme } from "./use-theme";

/**
 * Every signed-in page: the design-system shell wired to the theme, to both sign-outs and to the
 * router for the page links (spec E04).
 */
export function AppShell({ current, children }: { current: AppPage; children: ReactNode }) {
  const { t } = useAppText();
  const { theme, setTheme } = useTheme();
  const onSignOut = useSignOut();
  const onSignOutOtherDevices = useSignOutOtherDevices();
  return (
    <AppShellView
      theme={theme}
      onThemeChange={setTheme}
      onSignOut={onSignOut}
      onSignOutOtherDevices={onSignOutOtherDevices}
      current={current}
      linkComponent={NextLink}
      text={t.ui.header}
    >
      {children}
    </AppShellView>
  );
}
