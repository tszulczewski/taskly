import { polishCount, polishPlural } from "../../lib/polish-plural";
import type { SortableText } from "./sortable";

export interface TaskFieldsText {
  description: string;
  estimate: string;
  amount: string;
  upTo: string;
  currency: string;
  optional: string;
}

export const defaultTaskFieldsText: TaskFieldsText = {
  description: "Description",
  estimate: "Estimate",
  amount: "Amount",
  upTo: "up to",
  currency: "zł",
  optional: "(optional)",
};

export const plTaskFieldsText: TaskFieldsText = {
  description: "Opis",
  estimate: "Szacunek",
  amount: "Kwota",
  upTo: "do",
  currency: "zł",
  optional: "(opcjonalnie)",
};

/** Every string the task components show; the app passes `plTaskText` or `defaultTaskText`. */
export interface TaskText extends TaskFieldsText, SortableText {
  title: string;
  newTask: string;
  newSubtask: string;
  add: string;
  adding: string;
  save: string;
  saving: string;
  cancel: string;
  unexpectedError: string;
  noEstimate: string;
  /** The meta line of a row the server has not confirmed yet. */
  pending: string;
  subtaskCount: (count: number) => string;
  /** The meta line of a task whose sum leaves some subtasks out (R13). */
  unestimatedSubtasks: (count: number) => string;
  /** The edit form of a task with subtasks shows their sum instead of the amounts (R12). */
  sumOfSubtasks: string;
  sumNone: string;
  sumHint: string;
  moreActions: (title: string) => string;
  editTask: (title: string) => string;
  subtasksOf: (title: string) => string;
  addSubtask: string;
  edit: string;
  delete: string;
  list: string;
  loading: string;
  loadError: string;
  retry: string;
  retrying: string;
  emptyTitle: string;
  emptyBody: string;
  deleteTitle: (title: string, subtasks: number) => string;
  deleteConfirm: string;
  deleting: string;
  deleteError: string;
  important: string;
  urgent: string;
  places: string;
  /** Ends a row's meta line and opens the place picker, like "Places…" (#90). */
  addPlaces: string;
  /** Its accessible name, which tells rows apart. */
  addPlacesTo: (title: string) => string;
  /** The draft picker's title in quick add, which has no task title yet (spec E02, #83). */
  newTaskPlaces: string;
  newSubtaskPlaces: string;
  /** Names the list of places chosen in quick add. */
  chosenPlaces: string;
  /** A chosen place that was deleted meanwhile: shown in its stead until removed (AC18). */
  deletedPlace: string;
  removeDeletedPlace: string;
  placeUnavailable: string;
  moveUp: string;
  moveDown: string;
  dragHandle: (title: string) => string;
  /** Read out for the handle in place of "button" (`aria-roledescription`). */
  sortable: string;
  /** The completion checkbox's name; its checked state says whether the task is done. */
  complete: (title: string) => string;
  /** "1/3" in the meta line, and what a screen reader hears instead. */
  subtaskProgress: (done: number, total: number) => string;
  subtaskProgressLabel: (done: number, total: number) => string;
  completeTitle: (title: string, openSubtasks: number) => string;
  completeDescription: string;
  completeConfirm: string;
  /** Purchases linked to tasks (spec E04, Phase 2). */
  addPurchase: string;
  /** The name-only quick add's label under a row. */
  purchaseFor: (title: string) => string;
  /** The meta line's marker, and what a screen reader hears after it. */
  requiresPurchase: string;
  requiresPurchaseOf: (names: string[]) => string;
  /** The delete dialog's description when purchases go with the row. */
  deletePurchases: (names: string[]) => string;
  /** The complete dialog's title without open subtasks. */
  completeTitleAlone: (title: string) => string;
  /** A completion with purchases that failed; the dialog stays open. */
  completeError: string;
  completePurchases: (names: string[]) => string;
  purchasesChoice: string;
  markBought: string;
  removeFromList: string;
}

/** The first three names, then how many more (spec E04, UI/UX). */
export function nameList(names: string[], more: (count: number) => string): string {
  const shown = names.slice(0, 3).join(", ");
  return names.length > 3 ? `${shown} ${more(names.length - 3)}` : shown;
}

/** English first (Luki 5); messages from spec E01, UI/UX. */
export const defaultTaskText: TaskText = {
  ...defaultTaskFieldsText,
  title: "Title",
  newTask: "New task",
  newSubtask: "New subtask",
  add: "Add",
  adding: "Adding…",
  save: "Save",
  saving: "Saving…",
  cancel: "Cancel",
  unexpectedError: "Something went wrong. Try again.",
  noEstimate: "No estimate",
  pending: "Saving…",
  subtaskCount: (count) => (count === 1 ? "1 subtask" : `${count} subtasks`),
  unestimatedSubtasks: (count) =>
    count === 1 ? "1 subtask without an estimate" : `${count} subtasks without an estimate`,
  sumOfSubtasks: "Sum of subtasks:",
  sumNone: "no estimate yet",
  sumHint: "Change the amounts on the subtasks.",
  moreActions: (title) => `More actions for “${title}”`,
  editTask: (title) => `Edit “${title}”`,
  subtasksOf: (title) => `Subtasks of “${title}”`,
  addSubtask: "Add subtask",
  edit: "Edit",
  delete: "Delete",
  list: "Tasks",
  loading: "Loading tasks…",
  loadError: "Could not load your tasks.",
  retry: "Try again",
  retrying: "Trying again…",
  emptyTitle: "No tasks yet.",
  emptyBody: "Add the first thing you need to do.",
  deleteTitle: (title, subtasks) =>
    subtasks === 0
      ? `Delete “${title}”?`
      : `Delete “${title}” and its ${subtasks === 1 ? "subtask" : `${subtasks} subtasks`}?`,
  deleteConfirm: "Delete task",
  deleting: "Deleting…",
  deleteError: "Could not delete the task. Try again.",
  important: "Important",
  urgent: "Urgent",
  places: "Places…",
  addPlaces: "Add places",
  addPlacesTo: (title) => `Add places to “${title}”`,
  newTaskPlaces: "Places for the new task",
  newSubtaskPlaces: "Places for the new subtask",
  chosenPlaces: "Chosen places",
  deletedPlace: "Deleted place",
  removeDeletedPlace: "Remove the deleted place",
  placeUnavailable: "A place you chose was deleted. Remove it, then add again.",
  moveUp: "Move up",
  moveDown: "Move down",
  dragHandle: (title) => `Move “${title}”`,
  sortable: "movable row",
  dragInstructions:
    "To move a task, press Space or Enter, use the up and down arrow keys, then press Space or Enter to drop it. Escape cancels.",
  pickedUp: (title) => `Picked up “${title}”.`,
  movedOver: (title, overTitle) => `“${title}” is now at “${overTitle}”.`,
  dropped: (title, overTitle) => `“${title}” was moved to “${overTitle}”.`,
  cancelled: (title) => `Moving “${title}” was cancelled.`,
  complete: (title) => `Complete “${title}”`,
  subtaskProgress: (done, total) => `${done}/${total}`,
  subtaskProgressLabel: (done, total) =>
    `${done} of ${total} ${total === 1 ? "subtask" : "subtasks"} completed`,
  completeTitle: (title, openSubtasks) =>
    `Complete “${title}” and its ${openSubtasks === 1 ? "open subtask" : `${openSubtasks} open subtasks`}?`,
  completeDescription: "Reopening the task later does not reopen its subtasks.",
  completeConfirm: "Complete task",
  addPurchase: "Add purchase",
  purchaseFor: (title) => `Purchase for “${title}”`,
  requiresPurchase: "To buy",
  requiresPurchaseOf: (names) => `Requires purchase: ${nameList(names, (n) => `and ${n} more`)}`,
  deletePurchases: (names) =>
    `It also deletes ${names.length === 1 ? "1 unbought purchase" : `${names.length} unbought purchases`}: ${nameList(names, (n) => `and ${n} more`)}.`,
  completeTitleAlone: (title) => `Complete “${title}”?`,
  completeError: "Could not complete the task. Try again.",
  completePurchases: (names) =>
    `${names.length === 1 ? "Unbought purchase" : "Unbought purchases"}: ${nameList(names, (n) => `and ${n} more`)}.`,
  purchasesChoice: "What about the purchases?",
  markBought: "Mark as bought",
  removeFromList: "Remove from the list",
};

const subtasks = { one: "podzadanie", few: "podzadania", many: "podzadań" };
const unboughtPurchases = {
  one: "niekupiony zakup",
  few: "niekupione zakupy",
  many: "niekupionych zakupów",
};
const others = (count: number) =>
  `i ${count} ${polishPlural(count, { one: "inny", few: "inne", many: "innych" })}`;
const openSubtasks = {
  one: "otwarte podzadanie",
  few: "otwarte podzadania",
  many: "otwartych podzadań",
};

/** Polish, the product's main language (Q5): the **ty** form and the glossary (design system, Content). */
export const plTaskText: TaskText = {
  ...plTaskFieldsText,
  title: "Tytuł",
  newTask: "Nowe zadanie",
  newSubtask: "Nowe podzadanie",
  add: "Dodaj",
  adding: "Dodawanie…",
  save: "Zapisz",
  saving: "Zapisywanie…",
  cancel: "Anuluj",
  unexpectedError: "Coś poszło nie tak. Spróbuj ponownie.",
  noEstimate: "Bez szacunku",
  pending: "Zapisywanie…",
  subtaskCount: (count) => polishCount(count, subtasks),
  unestimatedSubtasks: (count) => `${polishCount(count, subtasks)} bez szacunku`,
  sumOfSubtasks: "Suma podzadań:",
  sumNone: "jeszcze bez szacunku",
  sumHint: "Zmień kwoty w podzadaniach.",
  moreActions: (title) => `Więcej akcji dla „${title}”`,
  editTask: (title) => `Edytuj „${title}”`,
  subtasksOf: (title) => `Podzadania „${title}”`,
  addSubtask: "Dodaj podzadanie",
  edit: "Edytuj",
  delete: "Usuń",
  list: "Zadania",
  loading: "Wczytywanie zadań…",
  loadError: "Nie udało się wczytać zadań.",
  retry: "Spróbuj ponownie",
  retrying: "Ponawianie…",
  emptyTitle: "Nie masz jeszcze zadań.",
  emptyBody: "Dodaj pierwszą rzecz do zrobienia.",
  deleteTitle: (title, count) =>
    count === 0
      ? `Usunąć „${title}”?`
      : count === 1
        ? `Usunąć „${title}” i jego podzadanie?`
        : `Usunąć „${title}” i jego ${polishCount(count, subtasks)}?`,
  deleteConfirm: "Usuń zadanie",
  deleting: "Usuwanie…",
  deleteError: "Nie udało się usunąć zadania. Spróbuj ponownie.",
  important: "Ważne",
  urgent: "Pilne",
  places: "Miejsca…",
  addPlaces: "Dodaj miejsca",
  addPlacesTo: (title) => `Dodaj miejsca do „${title}”`,
  newTaskPlaces: "Miejsca nowego zadania",
  newSubtaskPlaces: "Miejsca nowego podzadania",
  chosenPlaces: "Wybrane miejsca",
  deletedPlace: "Usunięte miejsce",
  removeDeletedPlace: "Usuń usunięte miejsce",
  placeUnavailable: "Wybrane miejsce zostało usunięte. Usuń je i dodaj jeszcze raz.",
  moveUp: "Przesuń w górę",
  moveDown: "Przesuń w dół",
  dragHandle: (title) => `Przesuń „${title}”`,
  sortable: "wiersz do przesunięcia",
  dragInstructions:
    "Aby przesunąć zadanie, naciśnij Spację lub Enter, przesuń je strzałkami w górę i w dół, a potem znowu naciśnij Spację lub Enter. Escape anuluje.",
  pickedUp: (title) => `Podniesiono „${title}”.`,
  movedOver: (title, overTitle) => `„${title}” jest teraz na miejscu „${overTitle}”.`,
  dropped: (title, overTitle) => `Przesunięto „${title}” na miejsce „${overTitle}”.`,
  cancelled: (title) => `Anulowano przesuwanie „${title}”.`,
  complete: (title) => `Ukończ „${title}”`,
  subtaskProgress: (done, total) => `${done}/${total}`,
  subtaskProgressLabel: (done, total) => `Ukończone podzadania: ${done} z ${total}`,
  completeTitle: (title, open) =>
    open === 1
      ? `Ukończyć „${title}” i jego otwarte podzadanie?`
      : `Ukończyć „${title}” i jego ${polishCount(open, openSubtasks)}?`,
  completeDescription: "Ponowne otwarcie zadania nie otworzy jego podzadań.",
  completeConfirm: "Ukończ zadanie",
  addPurchase: "Dodaj zakup",
  purchaseFor: (title) => `Zakup do „${title}”`,
  requiresPurchase: "Do kupienia",
  requiresPurchaseOf: (names) => `Wymaga zakupu: ${nameList(names, others)}`,
  deletePurchases: (names) =>
    `Usunie też ${polishCount(names.length, unboughtPurchases)}: ${nameList(names, others)}.`,
  completeTitleAlone: (title) => `Ukończyć „${title}”?`,
  completeError: "Nie udało się ukończyć zadania. Spróbuj ponownie.",
  completePurchases: (names) =>
    `${names.length === 1 ? "Niekupiony zakup" : "Niekupione zakupy"}: ${nameList(names, others)}.`,
  purchasesChoice: "Co z zakupami?",
  markBought: "Oznacz jako kupione",
  removeFromList: "Usuń z listy",
};
