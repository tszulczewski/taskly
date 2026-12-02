"use client";

import { createContext, type ReactNode, useContext } from "react";
import type { Locale } from "../lib/locale";
import { appText } from "../lib/text";

// English outside a provider: what a component rendered on its own (a unit test) shows.
const LocaleContext = createContext<Locale>("en");

/** The request's language for the client components below; the root layout sets it. */
export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <LocaleContext value={locale}>{children}</LocaleContext>;
}

/** The language and every text of the page. */
export function useAppText() {
  const locale = useContext(LocaleContext);
  return { locale, t: appText[locale] };
}
