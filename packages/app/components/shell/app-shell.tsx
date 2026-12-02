"use client";

import { AppShell as AppShellView } from "@taskly/ui";
import type { ReactNode } from "react";
import { useSignOut, useSignOutOtherDevices } from "../auth/use-sign-out";
import { useAppText } from "../locale-provider";
import { useTheme } from "./use-theme";

/** Every signed-in page: the design-system shell wired to the theme and to both sign-outs. */
export function AppShell({ children }: { children: ReactNode }) {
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
      text={t.ui.header}
    >
      {children}
    </AppShellView>
  );
}
