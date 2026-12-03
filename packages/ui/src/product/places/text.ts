import type { PlaceColor } from "./types";

/** Every string the place components show; the app passes `plPlaceText` or `defaultPlaceText`. */
export interface PlaceText {
  placesFor: (title: string) => string;
  noPlaces: string;
  /** Read out while the places load (the skeleton itself is hidden). */
  loading: string;
  loadFailed: string;
  retry: string;
  retrying: string;
  newPlace: string;
  create: string;
  creating: string;
  color: string;
  colorNames: Record<PlaceColor, string>;
  atLimit: string;
  editPlaces: string;
  back: string;
  edit: string;
  /** The accessible name of a place's "Edit"; it starts with the visible word (WCAG 2.5.3). */
  editPlace: (name: string) => string;
  name: string;
  save: string;
  saving: string;
  cancel: string;
  deletePlace: string;
  deleteQuestion: (name: string) => string;
  deleting: string;
  deleteError: string;
  unexpectedError: string;
}

/** English first (P5); the words for colours are the raw token names (tokens, Luki 3). */
export const defaultPlaceText: PlaceText = {
  placesFor: (title) => `Places for “${title}”`,
  noPlaces: "No places yet.",
  loading: "Loading your places…",
  loadFailed: "Could not load your places.",
  retry: "Try again",
  retrying: "Trying again…",
  newPlace: "New place",
  create: "Create",
  creating: "Creating…",
  color: "Colour",
  colorNames: {
    1: "Blue",
    2: "Ochre",
    3: "Terracotta",
    4: "Green",
    5: "Violet",
    6: "Pink",
    7: "Olive",
    8: "Plum",
    9: "Teal",
    10: "Slate",
  },
  atLimit: "You can have up to 20 places. Delete one to add another.",
  editPlaces: "Edit places",
  back: "Back to choosing",
  edit: "Edit",
  editPlace: (name) => `Edit ${name}`,
  name: "Name",
  save: "Save",
  saving: "Saving…",
  cancel: "Cancel",
  deletePlace: "Delete place",
  deleteQuestion: (name) => `Delete “${name}”? It is removed from every task.`,
  deleting: "Deleting…",
  deleteError: "Could not delete the place. Try again.",
  unexpectedError: "Something went wrong. Try again.",
};

/** Polish (Q5); place names are the owner's data and are never translated (D26). */
export const plPlaceText: PlaceText = {
  placesFor: (title) => `Miejsca dla „${title}”`,
  noPlaces: "Nie masz jeszcze miejsc.",
  loading: "Wczytywanie miejsc…",
  loadFailed: "Nie udało się wczytać miejsc.",
  retry: "Spróbuj ponownie",
  retrying: "Ponawianie…",
  newPlace: "Nowe miejsce",
  create: "Utwórz",
  creating: "Tworzenie…",
  color: "Kolor",
  colorNames: {
    1: "Niebieski",
    2: "Ochra",
    3: "Terakota",
    4: "Zielony",
    5: "Fioletowy",
    6: "Różowy",
    7: "Oliwkowy",
    8: "Śliwkowy",
    9: "Morski",
    10: "Łupkowy",
  },
  atLimit: "Możesz mieć najwyżej 20 miejsc. Usuń jedno, żeby dodać kolejne.",
  editPlaces: "Edytuj miejsca",
  back: "Wróć do wyboru",
  edit: "Edytuj",
  editPlace: (name) => `Edytuj ${name}`,
  name: "Nazwa",
  save: "Zapisz",
  saving: "Zapisywanie…",
  cancel: "Anuluj",
  deletePlace: "Usuń miejsce",
  deleteQuestion: (name) => `Usunąć „${name}”? Zniknie ze wszystkich zadań.`,
  deleting: "Usuwanie…",
  deleteError: "Nie udało się usunąć miejsca. Spróbuj ponownie.",
  unexpectedError: "Coś poszło nie tak. Spróbuj ponownie.",
};

/** Every string the task filter shows (spec 2026-12-03); the app passes one of the two sets. */
export interface TaskFilterText {
  /** The name of the chip group. */
  places: string;
  search: string;
  clearSearch: string;
  clearFilter: string;
  /** The status line: `shown` of `total` top-level tasks, and that the total ignores the filter. */
  shown: (shown: number, total: number) => string;
  noMatch: string;
}

export const defaultTaskFilterText: TaskFilterText = {
  places: "Filter by place",
  search: "Search titles",
  clearSearch: "Clear search",
  clearFilter: "Clear filter",
  shown: (shown, total) =>
    `Showing ${shown} of ${total} ${total === 1 ? "task" : "tasks"}. The total covers the whole list.`,
  noMatch: "No task matches the filter.",
};

/** Polish with the "ty" form (L3); after "z" the total takes the genitive: "z 1 zadania", "z 5 zadań". */
export const plTaskFilterText: TaskFilterText = {
  places: "Filtruj według miejsc",
  search: "Szukaj w tytułach",
  clearSearch: "Wyczyść wyszukiwanie",
  clearFilter: "Wyczyść filtr",
  shown: (shown, total) =>
    `Pokazane: ${shown} z ${total} ${total === 1 ? "zadania" : "zadań"}. Suma obejmuje całą listę.`,
  noMatch: "Żadne zadanie nie pasuje do filtra.",
};
