"use client";

import { LogOut } from "lucide-react";
import { useLayoutEffect, useState, type ElementType } from "react";
import { Alert } from "../../components/ui/alert";
import { Button } from "../../components/ui/button";
import { Link } from "../../components/ui/link";
import { Tooltip } from "../../components/ui/tooltip";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "../../components/ui/menu";
import { cn } from "../../lib/cn";
import { defaultAppHeaderText, type AppHeaderText } from "./text";
import { ThemeToggle, type Theme } from "./theme-toggle";

export type { AppHeaderText };

type Failure = "signOutFailed" | "signOutOtherDevicesFailed";

/**
 * How "Sign out of other devices" ended: `done` (the other sessions are gone, this one stays),
 * `failed` (some may still be valid), or `sessionEnded` (this session was already gone, so the app
 * goes to `/sign-in` as after a sign-out).
 */
export type SignOutOtherDevicesResult = "done" | "failed" | "sessionEnded";

/** The signed-in pages the top bar links to (spec E04, A9). */
export type AppPage = "tasks" | "shopping";
const pages: { page: AppPage; href: string }[] = [
  { page: "tasks", href: "/" },
  { page: "shopping", href: "/shopping" },
];

export interface AppHeaderProps {
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
  /**
   * Signs out; resolves true when the server confirmed. The app then clears the cache and goes to
   * `/sign-in`, so the button stays busy until the page changes (is hidden or unmounted).
   */
  onSignOut: () => Promise<boolean>;
  /**
   * Ends every other session of this user and keeps this one (threat T-06). On `done` the page
   * stays and nothing is said (design system: success → nothing); on `sessionEnded` the button stays
   * busy until the page changes, as after `onSignOut`.
   */
  onSignOutOtherDevices: () => Promise<SignOutOtherDevicesResult>;
  /** The page shown; with it the bar links to both pages and marks this one (`aria-current`). */
  current?: AppPage;
  /** The app's router link, rendered with the link styles; a plain `<a>` by default. */
  linkComponent?: ElementType;
  text?: Partial<AppHeaderText>;
}

/**
 * The top bar: the app name, the links to the two pages (spec E04, A9; no tabs or bottom bar, P4,
 * E1), the theme switch and the "Sign out" menu (sign-in spec, AppHeader; #78). One menu, not a
 * second button, keeps the bar in one row at 320px (E10). A failed sign-out
 * stays on the page and says so; it never claims the user is signed out (spec, Edge cases).
 */
export function AppHeader({
  theme,
  onThemeChange,
  onSignOut,
  onSignOutOtherDevices,
  current,
  linkComponent: LinkComponent = "a",
  text,
}: AppHeaderProps) {
  const t = { ...defaultAppHeaderText, ...text };
  const [pending, setPending] = useState(false);
  const [open, setOpen] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);

  // With Cache Components the page is hidden (React Activity), not unmounted, after sign-out, and
  // this same header comes back after the next sign-in. Hiding is the page change that ends the
  // busy state, so the header returns ready to sign out again, without an old message.
  useLayoutEffect(
    () => () => {
      setPending(false);
      setOpen(false);
      setFailure(null);
    },
    [],
  );

  const run = async (action: () => Promise<SignOutOtherDevicesResult>, onFail: Failure) => {
    setPending(true);
    setFailure(null);
    const result = await action().catch(() => "failed" as const);
    // Leaving for /sign-in: busy until the page changes.
    if (result === "sessionEnded") return;
    setPending(false);
    if (result === "failed") setFailure(onFail);
  };

  const signOutThisDevice = async (): Promise<SignOutOtherDevicesResult> =>
    (await onSignOut()) ? "sessionEnded" : "failed";

  return (
    <header data-slot="app-header" className="bg-page">
      <div className="border-b border-divider">
        <div className="mx-auto flex max-w-content items-center justify-between gap-group px-page-gutter py-inline">
          <div className="flex min-w-0 items-center gap-group">
            {/* From 640px only once the page links are there: they name the app's two places. */}
            <p className={cn("font-strong", current && "hidden wide:block")}>{t.appName}</p>
            {current ? (
              <nav aria-label={t.navigation}>
                <ul className="flex items-center gap-group">
                  {pages.map(({ page, href }) => (
                    <li key={page}>
                      <Link
                        asChild
                        className={cn(
                          "inline-flex min-h-touch items-center",
                          page === current && "text-primary no-underline",
                        )}
                      >
                        <LinkComponent
                          href={href}
                          aria-current={page === current ? "page" : undefined}
                        >
                          {t[page]}
                        </LinkComponent>
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}
          </div>
          <div className="flex items-center gap-group">
            <ThemeToggle value={theme} onValueChange={onThemeChange} text={t} />
            {/* While busy the trigger keeps focus but opens nothing (Button `loading`). */}
            <Menu open={open} onOpenChange={(next) => setOpen(next && !pending)}>
              {/* Below 640px only the icon, with the name in a tooltip (N4), so the bar keeps one row
                  at 320px once the page links are there (spec E04); the word from 640px. */}
              <Tooltip>
                <MenuTrigger asChild aria-label={t.signOut}>
                  <Button variant="ghost" loading={pending} aria-label={t.signOut}>
                    <LogOut aria-hidden="true" className="wide:hidden" />
                    <span className="hidden wide:inline">{t.signOut}</span>
                  </Button>
                </MenuTrigger>
              </Tooltip>
              <MenuContent>
                <MenuItem onSelect={() => run(signOutThisDevice, "signOutFailed")}>
                  {t.signOutThisDevice}
                </MenuItem>
                <MenuItem onSelect={() => run(onSignOutOtherDevices, "signOutOtherDevicesFailed")}>
                  {t.signOutOtherDevices}
                </MenuItem>
              </MenuContent>
            </Menu>
          </div>
        </div>
      </div>
      {failure ? (
        <div className="mx-auto max-w-content px-page-gutter pt-group">
          <Alert title={t[failure]} />
        </div>
      ) : null}
    </header>
  );
}
