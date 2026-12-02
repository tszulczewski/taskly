import { notFound } from "next/navigation";

// Every page request is rewritten to `/{lang}/…` (`proxy.ts`), so an unknown path lands here and
// gets `[lang]/not-found.tsx` inside the root layout: translated, with `<html lang>` and the nonce.
export default function UnknownPage(): never {
  notFound();
}
