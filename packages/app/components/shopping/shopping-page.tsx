import "server-only";
import { getAppText } from "../../lib/server-text";
import { requireSessionUser } from "../../lib/session";
import { AppShell } from "../shell/app-shell";
import { ShoppingScreen } from "./shopping-screen";

/**
 * The body of `/shopping` (spec E04); render it inside `<Suspense>`. A visitor without a session is
 * sent to `/sign-in` first. The list itself loads in the browser, where it is created on first use.
 */
export async function ShoppingPage() {
  await requireSessionUser();
  const t = await getAppText();
  return (
    <AppShell current="shopping">
      <div className="flex flex-col gap-between-groups">
        <h1 className="text-heading font-strong">{t.ui.shopping.heading}</h1>
        <ShoppingScreen />
      </div>
    </AppShell>
  );
}
