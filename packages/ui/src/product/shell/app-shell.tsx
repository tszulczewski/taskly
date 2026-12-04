import type { ReactNode } from "react";
import { cn } from "../../lib/cn";
import { AppHeader, type AppHeaderProps } from "./app-header";
import { PageNav } from "./page-nav";
import { defaultAppHeaderText } from "./text";

export interface AppShellProps extends AppHeaderProps {
  children: ReactNode;
}

/**
 * Every signed-in page: the sticky top bar and one content column, at most
 * `layout-content-max-width` (980px) and centred (P01, R01.5). No side bar and no panels next to
 * the column (Q2). With `current`, phones get the page links in a bottom bar, and the column ends
 * above it (#121, R02.11, P07). `isolate` keeps both bars above the page but under every overlay,
 * which is portalled after the shell.
 */
export function AppShell({ children, ...header }: AppShellProps) {
  const { current, linkComponent = "a" } = header;
  return (
    <div
      data-slot="app-shell"
      className="isolate flex flex-col bg-page pr-safe-right pl-safe-left font-base text-body leading-body text-primary"
    >
      <AppHeader {...header} />
      <main
        className={cn(
          "mx-auto flex w-full max-w-content flex-col gap-section px-page-gutter pt-page-top",
          current ? "pb-clear-bottom-nav wide:pb-section" : "pb-section",
        )}
      >
        {children}
      </main>
      {current ? (
        <PageNav
          placement="bottom"
          current={current}
          linkComponent={linkComponent}
          text={{ ...defaultAppHeaderText, ...header.text }}
        />
      ) : null}
    </div>
  );
}
