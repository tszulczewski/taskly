import { Link } from "@taskly/ui";
import type { Metadata } from "next";
import NextLink from "next/link";
import { getAppText } from "../../lib/server-text";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getAppText()).notFound.title };
}

export default async function NotFound() {
  const t = (await getAppText()).notFound;
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-group p-group text-center">
      <h1 className="text-heading font-strong">{t.message}</h1>
      <Link asChild>
        <NextLink href="/">{t.home}</NextLink>
      </Link>
    </main>
  );
}
