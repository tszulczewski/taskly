/** Polish is the main language, English the second (Q5). The first is the default. */
export const locales = ["pl", "en"] as const;
export type Locale = (typeof locales)[number];

/** The request header that carries the page's language from `proxy.ts` to the rewrite. */
export const LOCALE_HEADER = "x-taskly-locale";

export const isLocale = (value: string): value is Locale =>
  (locales as readonly string[]).includes(value);

/**
 * The language of a request from its `Accept-Language` (decision L3: the browser decides, with no
 * switch): the supported language the browser ranks highest, by `q` and then by order ("en-GB"
 * counts as "en"). Polish when the browser names neither, or sends no header.
 */
export function pickLocale(acceptLanguage: string | null): Locale {
  const ranked = (acceptLanguage ?? "")
    .split(",")
    .map((entry, order) => {
      const [tag = "", ...params] = entry.trim().split(";");
      // A malformed weight is NaN, which leaves the language out like q=0.
      const q = params.map((param) => /^\s*q=(.*)$/.exec(param)?.[1]).find((v) => v !== undefined);
      return {
        language: tag.split("-")[0]!.toLowerCase(),
        q: q === undefined ? 1 : Number(q),
        order,
      };
    })
    .filter(({ q }) => q > 0)
    .sort((a, b) => b.q - a.q || a.order - b.order);
  return ranked.map(({ language }) => language).find(isLocale) ?? locales[0];
}
