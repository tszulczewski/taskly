import { cva } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "../../lib/cn";

const textActionVariants = cva(
  [
    "inline-flex min-h-touch items-center gap-inline rounded-control font-base text-body leading-body text-left",
    "outline-none disabled:pointer-events-none disabled:opacity-disabled",
  ],
  {
    variants: {
      tone: {
        action: "font-strong text-action",
        muted: "font-regular text-muted",
      },
      variant: {
        text: "focus-visible:focus-ring hover:underline active:underline",
        chip: "group/chip",
      },
    },
  },
);

// The frame sits inside the button, so the chip can be as small as a place tag while the button
// keeps a whole touch target (V1, decision X1). Focus and hover show on the frame, not the larger box.
const chipFrame = [
  "inline-flex items-center gap-inline rounded-control border border-control px-group",
  "transition-colors duration-quick ease-standard",
  "group-hover/chip:border-action group-hover/chip:text-action",
  "group-active/chip:border-action group-active/chip:text-action",
  "group-focus-visible/chip:focus-ring",
];

export interface TextActionProps extends ComponentProps<"button"> {
  /**
   * action: a secondary action written as words, e.g. "Add estimate" (R02.3). muted: the prompt
   * that stands in for an empty value, e.g. "Add a description" (R01.4, tokens rule 6).
   */
  tone?: "action" | "muted";
  /**
   * text: words only, underlined on hover. chip: the words in a thin frame, for a row action that
   * must not be mistaken for the text around it, e.g. "Add places" after the place tags (decision X1).
   */
  variant?: "text" | "chip";
}

/** A button that reads as text: for actions inside rows and lists where a framed button is too loud. */
export function TextAction({
  className,
  tone = "action",
  variant = "text",
  type = "button",
  children,
  ...props
}: TextActionProps) {
  return (
    <button
      {...props}
      type={type}
      data-slot="text-action"
      className={cn(textActionVariants({ tone, variant }), className)}
    >
      {variant === "chip" ? (
        <span data-slot="text-action-frame" className={cn(chipFrame)}>
          {children}
        </span>
      ) : (
        children
      )}
    </button>
  );
}
