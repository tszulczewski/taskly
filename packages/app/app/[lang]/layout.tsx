import type { Metadata, Viewport } from "next";
import "../globals.css";
import { LocaleProvider } from "../../components/locale-provider";
import { QueryProvider } from "../../components/query-provider";
import { RequestTimeHole } from "../../components/shell/request-time-hole";
import { ThemeScript } from "../../components/shell/theme-script";
import { locales } from "../../lib/locale";
import { getAppText, getLocale } from "../../lib/server-text";

// One prerendered shell per language; `proxy.ts` picks it from `Accept-Language` (decision L3).
export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

// `cover` lets the shell read the iPhone safe areas, so the phone bottom bar clears the home
// indicator (#121).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getAppText();
  return {
    title: { default: t.ui.header.appName, template: `%s · ${t.ui.header.appName}` },
    description: t.description,
  };
}

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const locale = await getLocale();
  return (
    // ThemeScript sets data-theme before React hydrates; without this, React flags it as a mismatch.
    <html lang={locale} className="h-full antialiased" suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body className="min-h-full flex flex-col">
        <LocaleProvider locale={locale}>
          <QueryProvider>{children}</QueryProvider>
        </LocaleProvider>
        <RequestTimeHole />
      </body>
    </html>
  );
}
