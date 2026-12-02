import { Moon, Sun } from "lucide-react";
import { RadioGroup, RadioGroupSegment } from "../../components/ui/radio-group";
import { defaultThemeToggleText, type ThemeToggleText } from "./text";

export type { ThemeToggleText };

export type Theme = "dark" | "light";

export interface ThemeToggleProps {
  value: Theme;
  /** The app stores the choice and sets `data-theme` on the root element. */
  onValueChange: (theme: Theme) => void;
  text?: Partial<ThemeToggleText>;
}

/**
 * Dark / Light, two positions, no "system" (Q1, Luki 2). Below 640px only the icons show and the
 * words stay as the segments' names (R02.11: the top bar narrows to the name and icons).
 */
export function ThemeToggle({ value, onValueChange, text }: ThemeToggleProps) {
  const t = { ...defaultThemeToggleText, ...text };
  return (
    <RadioGroup
      aria-label={t.label}
      variant="segmented"
      value={value}
      onValueChange={(next) => onValueChange(next === "light" ? "light" : "dark")}
    >
      <RadioGroupSegment value="dark">
        <Moon aria-hidden="true" />
        <span className="sr-only wide:not-sr-only">{t.dark}</span>
      </RadioGroupSegment>
      <RadioGroupSegment value="light">
        <Sun aria-hidden="true" />
        <span className="sr-only wide:not-sr-only">{t.light}</span>
      </RadioGroupSegment>
    </RadioGroup>
  );
}
