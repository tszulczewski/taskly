import { ShoppingCart } from "lucide-react";
export interface MarkersProps {
  important?: boolean;
  urgent?: boolean;
  importantText?: string;
  urgentText?: string;
  /** "To buy": an open row waits for a purchase (spec E04). Not interactive (A11). */
  requiresPurchase?: boolean;
  requiresPurchaseText?: string;
  /** What a screen reader hears instead: the purchases' names. */
  requiresPurchaseLabel?: string;
}

/**
 * The two independent markers of a task (D07): plain words in the meta line's muted colour, no
 * icon and no accent colour (Luki 4). Renders nothing when neither is set.
 */
export function Markers({
  important = false,
  urgent = false,
  importantText = "Important",
  urgentText = "Urgent",
  requiresPurchase = false,
  requiresPurchaseText = "To buy",
  requiresPurchaseLabel,
}: MarkersProps) {
  return (
    <>
      {important ? <span data-slot="marker">{importantText}</span> : null}
      {urgent ? <span data-slot="marker">{urgentText}</span> : null}
      {requiresPurchase ? (
        // A cart and a word, so colour is not the only signal; the names go to screen readers.
        <span data-slot="marker" className="inline-flex items-center gap-inline">
          <ShoppingCart aria-hidden="true" className="size-icon stroke-icon" />
          <span aria-hidden={requiresPurchaseLabel ? true : undefined}>{requiresPurchaseText}</span>
          {requiresPurchaseLabel ? <span className="sr-only">{requiresPurchaseLabel}</span> : null}
        </span>
      ) : null}
    </>
  );
}
