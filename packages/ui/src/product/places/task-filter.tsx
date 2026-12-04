"use client";

import { Check, Search, X } from "lucide-react";
import { useId, useRef, type KeyboardEvent } from "react";
import { fieldFrameClass, fieldInputClass } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { TextAction } from "../../components/ui/text-action";
import { Tooltip } from "../../components/ui/tooltip";
import { cn } from "../../lib/cn";
import { defaultTaskFilterText, type TaskFilterText } from "./text";
import {
  placeBorderClass,
  placeDotClass,
  placeFillClass,
  placeFillPressedClass,
  type Place,
} from "./types";

export interface TaskFilterProps {
  /** The owner's places in their order; no chip row when there are none (Q12). */
  places: Place[];
  /** Ids of the pressed chips. */
  selected: string[];
  query: string;
  onPlacesChange: (ids: string[]) => void;
  onQueryChange: (text: string) => void;
  /** Clears both the chips and the text. */
  onClear: () => void;
  /** Top-level tasks shown and in the whole list; `null` while no filter is on. */
  shown: { tasks: number; total: number } | null;
  text?: TaskFilterText;
  className?: string;
}

/**
 * The task list's filter (spec 2026-12-03): one toggle chip per place (any selected place
 * matches) and a live search over titles under it. Presentational: the app filters the rows.
 */
export function TaskFilter({
  places,
  selected,
  query,
  onPlacesChange,
  onQueryChange,
  onClear,
  shown,
  text = defaultTaskFilterText,
  className,
}: TaskFilterProps) {
  const searchId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const filtering = selected.length > 0 || query.trim() !== "";

  function toggle(id: string) {
    onPlacesChange(
      selected.includes(id)
        ? selected.filter((selectedId) => selectedId !== id)
        : [...selected, id],
    );
  }

  // The ✕ button and "Clear filter" leave the screen once they have worked, so focus goes to the
  // field instead of falling to the page (lesson 2026-11-05).
  function clearSearch() {
    onQueryChange("");
    searchRef.current?.focus();
  }

  function clearFilter() {
    onClear();
    searchRef.current?.focus();
  }

  function onSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Escape" || query === "") return;
    event.preventDefault();
    onQueryChange("");
  }

  const clear = filtering ? (
    <TextAction onClick={clearFilter}>{text.clearFilter}</TextAction>
  ) : null;

  return (
    <div data-slot="task-filter" className={cn("flex flex-col gap-group", className)}>
      {places.length > 0 ? (
        <div className="flex flex-wrap items-center gap-group">
          <div role="group" aria-label={text.places} className="flex min-w-0 flex-wrap gap-inline">
            {places.map((place) => {
              const pressed = selected.includes(place.id);
              return (
                <button
                  key={place.id}
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => toggle(place.id)}
                  className={cn(
                    "inline-flex min-h-touch max-w-full items-center gap-inline rounded-control border px-group",
                    "font-base text-body leading-body text-primary outline-none focus-visible:focus-ring",
                    "[&_svg]:size-icon [&_svg]:shrink-0 [&_svg]:stroke-icon",
                    placeBorderClass[place.color],
                    pressed
                      ? cn("pressed-frame font-strong", placeFillPressedClass[place.color])
                      : cn("font-regular", placeFillClass[place.color]),
                  )}
                >
                  {pressed ? <Check aria-hidden="true" /> : null}
                  <span
                    aria-hidden="true"
                    className={cn("size-dot shrink-0 rounded-full", placeDotClass[place.color])}
                  />
                  <span className="min-w-0 break-words text-left">{place.name}</span>
                </button>
              );
            })}
          </div>
          {clear}
        </div>
      ) : null}
      <div className="flex flex-col gap-inline">
        <Label htmlFor={searchId}>{text.search}</Label>
        <div className="relative w-full min-w-0">
          <div className={cn(fieldFrameClass, query === "" ? null : "pr-touch")}>
            <Search aria-hidden="true" className="size-icon shrink-0 stroke-icon text-muted" />
            <input
              ref={searchRef}
              id={searchId}
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              onKeyDown={onSearchKeyDown}
              data-slot="input"
              className={cn(fieldInputClass, "[&::-webkit-search-cancel-button]:appearance-none")}
            />
          </div>
          {query === "" ? null : (
            <div className="absolute inset-y-0 right-0 flex">
              <Tooltip>
                <button
                  type="button"
                  aria-label={text.clearSearch}
                  aria-controls={searchId}
                  onClick={clearSearch}
                  className={cn(
                    "inline-flex w-touch items-center justify-center rounded-control text-muted",
                    "outline-none hover:text-primary active:text-primary focus-visible:focus-ring-field",
                    "[&_svg]:size-icon [&_svg]:stroke-icon",
                  )}
                >
                  <X aria-hidden="true" />
                </button>
              </Tooltip>
            </div>
          )}
        </div>
      </div>
      {places.length === 0 ? clear : null}
      <p aria-live="polite" className="text-meta text-muted empty:hidden">
        {shown ? text.shown(shown.tasks, shown.total) : null}
      </p>
    </div>
  );
}
