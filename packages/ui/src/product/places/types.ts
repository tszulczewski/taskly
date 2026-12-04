export type PlaceColor = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

/**
 * The ten place colours, in the order the app hands them out: every new place gets the next one
 * and from the eleventh place they repeat (D26, Luki 3, tokens). The owner can change a colour.
 */
export const placeColors: PlaceColor[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** A room or space a task belongs to, e.g. "Łazienka" (D09, D26). */
export interface Place {
  id: string;
  name: string;
  color: PlaceColor;
}

/** Static class names, so Tailwind finds every one of them. */
export const placeDotClass: Record<PlaceColor, string> = {
  1: "bg-place-1",
  2: "bg-place-2",
  3: "bg-place-3",
  4: "bg-place-4",
  5: "bg-place-5",
  6: "bg-place-6",
  7: "bg-place-7",
  8: "bg-place-8",
  9: "bg-place-9",
  10: "bg-place-10",
};

/** Border classes for the task filter's chips; each colour reaches 3:1 on `bg-list` (WCAG 1.4.11). */
export const placeBorderClass: Record<PlaceColor, string> = {
  1: "border-place-1",
  2: "border-place-2",
  3: "border-place-3",
  4: "border-place-4",
  5: "border-place-5",
  6: "border-place-6",
  7: "border-place-7",
  8: "border-place-8",
  9: "border-place-9",
  10: "border-place-10",
};

/** Fills for the task filter's chips (R02 `.chip`, decision X2): a tint of the place colour. */
export const placeFillClass: Record<PlaceColor, string> = {
  1: "bg-place-fill-1",
  2: "bg-place-fill-2",
  3: "bg-place-fill-3",
  4: "bg-place-fill-4",
  5: "bg-place-fill-5",
  6: "bg-place-fill-6",
  7: "bg-place-fill-7",
  8: "bg-place-fill-8",
  9: "bg-place-fill-9",
  10: "bg-place-fill-10",
};

/** Fills for a pressed task filter chip (R02 `.btn-chip.on`): a stronger tint of the same colour. */
export const placeFillPressedClass: Record<PlaceColor, string> = {
  1: "bg-place-fill-pressed-1",
  2: "bg-place-fill-pressed-2",
  3: "bg-place-fill-pressed-3",
  4: "bg-place-fill-pressed-4",
  5: "bg-place-fill-pressed-5",
  6: "bg-place-fill-pressed-6",
  7: "bg-place-fill-pressed-7",
  8: "bg-place-fill-pressed-8",
  9: "bg-place-fill-pressed-9",
  10: "bg-place-fill-pressed-10",
};
