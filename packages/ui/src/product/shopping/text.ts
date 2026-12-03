/** Every string the shopping components show; the app passes `plShoppingText` or the default. */
export interface ShoppingText {
  /** The page's heading. */
  heading: string;
  newItem: string;
  /** A hint inside the empty add field; the field is named by `newItem`. */
  placeholder: string;
  add: string;
  adding: string;
  /** The name-only quick add under a task row closes with this (spec E04, Phase 2). */
  done: string;
  name: string;
  editItem: (title: string) => string;
  save: string;
  saving: string;
  cancel: string;
  unexpectedError: string;
  /** The open items' list, for screen readers. */
  list: string;
  /** The collapsed section of bought items, with their count. */
  boughtSection: (count: number) => string;
  boughtList: string;
  /** Under the name of a row the server has not confirmed yet. */
  pending: string;
  moreActions: (title: string) => string;
  edit: string;
  delete: string;
  loading: string;
  loadError: string;
  retry: string;
  retrying: string;
  emptyTitle: string;
  emptyBody: string;
}

export const defaultShoppingText: ShoppingText = {
  heading: "Shopping list",
  newItem: "New purchase",
  placeholder: "Add a purchase…",
  add: "Add",
  adding: "Adding…",
  done: "Done",
  name: "Name",
  editItem: (title) => `Edit “${title}”`,
  save: "Save",
  saving: "Saving…",
  cancel: "Cancel",
  unexpectedError: "Something went wrong. Try again.",
  list: "Things to buy",
  boughtSection: (count) => `Bought (${count})`,
  boughtList: "Bought",
  pending: "Saving…",
  moreActions: (title) => `More actions for “${title}”`,
  edit: "Edit",
  delete: "Delete",
  loading: "Loading your shopping list…",
  loadError: "Could not load your shopping list.",
  retry: "Try again",
  retrying: "Trying again…",
  emptyTitle: "The shopping list is empty.",
  emptyBody: "Add the first thing above.",
};

export const plShoppingText: ShoppingText = {
  heading: "Lista zakupów",
  newItem: "Nowy zakup",
  placeholder: "Dodaj zakup…",
  add: "Dodaj",
  adding: "Dodawanie…",
  done: "Gotowe",
  name: "Nazwa",
  editItem: (title) => `Edytuj „${title}”`,
  save: "Zapisz",
  saving: "Zapisywanie…",
  cancel: "Anuluj",
  unexpectedError: "Coś poszło nie tak. Spróbuj ponownie.",
  list: "Rzeczy do kupienia",
  boughtSection: (count) => `Kupione (${count})`,
  boughtList: "Kupione",
  pending: "Zapisywanie…",
  moreActions: (title) => `Więcej akcji dla „${title}”`,
  edit: "Edytuj",
  delete: "Usuń",
  loading: "Wczytywanie listy zakupów…",
  loadError: "Nie udało się wczytać listy zakupów.",
  retry: "Spróbuj ponownie",
  retrying: "Ponawianie…",
  emptyTitle: "Lista zakupów jest pusta.",
  emptyBody: "Dodaj pierwszą rzecz powyżej.",
};
