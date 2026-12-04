import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { ShoppingPage } from "../../../components/shopping/shopping-page";
import { getAppText } from "../../../lib/server-text";

export const viewport: Viewport = { viewportFit: "cover" };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getAppText()).ui.shopping.heading };
}

export default function Shopping() {
  return (
    <Suspense>
      <ShoppingPage />
    </Suspense>
  );
}
