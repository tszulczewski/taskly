import "server-only";
import { notFound } from "next/navigation";
import { lang } from "next/root-params";
import { isLocale, type Locale } from "./locale";
import { appText } from "./text";

/**
 * The request's language in a Server Component: the `[lang]` segment that `proxy.ts` put in front
 * of the path. Any other value is no page of this app.
 */
export async function getLocale(): Promise<Locale> {
  const value = await lang();
  if (!isLocale(value)) notFound();
  return value;
}

/** Every text of the page, in the request's language. */
export async function getAppText() {
  return appText[await getLocale()];
}
