import { ListChecks, ShoppingCart, type LucideIcon } from "lucide-react";
import type { ElementType } from "react";
import { cn } from "../../lib/cn";
import type { AppHeaderText } from "./text";

/** The signed-in pages the navigation links to (spec E04, A9; #121). */
export type AppPage = "tasks" | "shopping";
const pages: { page: AppPage; href: string; Icon: LucideIcon }[] = [
  { page: "tasks", href: "/", Icon: ListChecks },
  { page: "shopping", href: "/shopping", Icon: ShoppingCart },
];

export interface PageNavProps {
  /** `top`: links in the top bar, from 640px; `bottom`: the bar at the screen's foot, below 640px. */
  placement: "top" | "bottom";
  current: AppPage;
  linkComponent: ElementType;
  text: Pick<AppHeaderText, "navigation" | "tasks" | "shopping">;
}

const placements = {
  // Stretched to the bar's full height, so the active line sits on the line under the bar.
  top: {
    nav: "hidden -my-inline self-stretch wide:flex",
    li: "flex",
    item: "gap-group px-group after:bottom-0",
  },
  // Fixed at the screen's foot, clear of the iPhone home indicator and the landscape notch.
  bottom: {
    nav: "fixed inset-x-0 bottom-0 z-bar border-t border-divider bg-page pr-safe-right pb-safe-bottom pl-safe-left wide:hidden",
    li: "flex flex-1",
    item: "h-bottom-nav flex-1 flex-col justify-center gap-inline text-meta after:top-0",
  },
};

/**
 * The links to the two signed-in pages (#121, R02.11, P07): icon and name, the current one marked
 * by an accent line and `aria-current`, so it does not depend on colour. Links, not ARIA tabs (P4).
 */
export function PageNav({ placement, current, linkComponent: LinkComponent, text }: PageNavProps) {
  const style = placements[placement];
  return (
    <nav aria-label={text.navigation} data-placement={placement} className={style.nav}>
      <ul className="flex">
        {pages.map(({ page, href, Icon }) => (
          <li key={page} className={style.li}>
            <LinkComponent
              href={href}
              aria-current={page === current ? "page" : undefined}
              className={cn(
                "relative flex items-center rounded-control font-strong outline-none",
                "duration-quick ease-standard transition-colors focus-visible:focus-ring-field",
                "after:absolute after:inset-x-0 after:h-indicator",
                style.item,
                page === current ? "text-primary after:bg-action" : "text-muted hover:text-primary",
              )}
            >
              <Icon aria-hidden="true" className="size-icon shrink-0 stroke-icon" />
              {text[page]}
            </LinkComponent>
          </li>
        ))}
      </ul>
    </nav>
  );
}
