import {
  DEFAULT_LIST_NAME,
  DUPLICATE_PLACE_MESSAGE,
  estimateMessages,
  LIST_CHANGED_MESSAGE,
  placeMessages,
  PURCHASES_CHANGED_MESSAGE,
  PURCHASE_LIMIT_MESSAGE,
  TASK_COMPLETED_MESSAGE,
} from "@taskly/core";
import { type FieldErrors, type SubmitResult, uiText, type UiText } from "@taskly/ui";
import type { Locale } from "./locale";

/** The task screen's own messages (spec E01, UI/UX); the rest come from the design system. */
export interface TaskScreenText {
  addFailed: string;
  saveFailed: string;
  deleted: string;
  /** Roll-up messages (spec E01, Q1), shown in the parent's row. */
  sumStarted: (title: string) => string;
  sumBack: (title: string, amount: string) => string;
  /** A refused completion or reopen, after the row went back (spec E03, s04.28). */
  changeFailed: (title: string) => string;
  /** A refused or failed move, after the row went back (spec E02, s04.24). */
  moveFailed: (title: string) => string;
  /** A subtask add refused because its task was completed meanwhile (spec E03, Q3). */
  addToCompleted: (title: string, taskTitle: string) => string;
  /** An add refused with 404 Place: a chosen place was deleted meanwhile (spec E02, #83). */
  placeGone: string;
  /** "Add purchase" under a row that failed (spec E04). */
  addPurchaseFailed: string;
}

/** The auth forms' messages. Raw Better Auth messages are never shown. */
export interface AuthText {
  invalidCredentials: string;
  accountNotCreated: string;
  checkDetails: string;
  signUpClosed: string;
  rateLimited: (seconds: number) => string;
  rateLimitedNoWait: string;
  generic: string;
}

/** Every text the app shows, for one language: the design system's and the app's own. */
export interface AppText {
  ui: UiText;
  /** The page `<meta name="description">`. */
  description: string;
  /** `/sign-in`: its heading and its page title. */
  signIn: string;
  /** `/sign-up`: its heading and its (shorter) page title. */
  signUpHeading: string;
  signUpTitle: string;
  /** Read out while a form is checked (its skeleton is hidden). */
  loading: string;
  /** The heading of the default list: no screen renames it yet, so it is known without the list. */
  listName: string;
  /** "Page did not open" (spec E01, States; s04.21). */
  pageFailed: string;
  /** A page that does not exist: its page title, its heading and the way back. */
  notFound: { title: string; message: string; home: string };
  taskScreen: TaskScreenText;
  /** The place forms' own failures; the picker's other texts come from the design system. */
  placeScreen: { createFailed: string; saveFailed: string };
  /** The shopping screen's own failures (spec E04, Edge cases); the rest come from the design system. */
  shoppingScreen: { addFailed: string; saveFailed: string; deleteFailed: string };
  auth: AuthText;
}

const en: AppText = {
  ui: uiText.en,
  description: "Plan and track home renovation work",
  signIn: "Sign in",
  signUpHeading: "Create an account",
  signUpTitle: "Create account",
  loading: "Loading…",
  listName: DEFAULT_LIST_NAME,
  pageFailed: "Could not open your tasks.",
  notFound: {
    title: "Page not found",
    message: "This page could not be found.",
    home: "Go to your tasks",
  },
  taskScreen: {
    addFailed: "Could not add the task. Try again.",
    saveFailed: "Could not save the task. Try again.",
    deleted: "This task was deleted. The list has been refreshed.",
    sumStarted: (title) =>
      `The estimate of “${title}” is now the sum of its subtasks. Your amount is kept and comes back if you delete all subtasks.`,
    sumBack: (title, amount) => `The estimate of “${title}” is back to your amount: ${amount}.`,
    changeFailed: (title) => `Could not save “${title}”. It is back as it was.`,
    moveFailed: (title) => `Could not move “${title}”. It is back where it was.`,
    addToCompleted: (title, taskTitle) => `Could not add “${title}”. “${taskTitle}” is completed.`,
    placeGone: "A place you chose no longer exists. Check the places, then add again.",
    addPurchaseFailed: "Could not add the purchase. Try again.",
  },
  placeScreen: {
    createFailed: "Could not create the place. Try again.",
    saveFailed: "Could not save the place. Try again.",
  },
  shoppingScreen: {
    addFailed: "Could not add the item. Try again.",
    saveFailed: "Could not save.",
    deleteFailed: "Could not delete. Try again.",
  },
  auth: {
    invalidCredentials: "Email or password is incorrect.",
    accountNotCreated: "Could not create the account.",
    checkDetails: "Check your details and try again.",
    signUpClosed: "Sign-up is closed. Ask the owner of this Taskly.",
    rateLimited: (seconds) =>
      `Too many attempts. Try again in ${seconds} ${seconds === 1 ? "second" : "seconds"}.`,
    rateLimitedNoWait: "Too many attempts. Wait a few seconds and try again.",
    generic: "Something went wrong. Try again.",
  },
};

const pl: AppText = {
  ui: uiText.pl,
  description: "Planuj i śledź prace remontowe w domu",
  signIn: "Zaloguj się",
  signUpHeading: "Załóż konto",
  signUpTitle: "Załóż konto",
  loading: "Wczytywanie…",
  listName: "Mój remont",
  pageFailed: "Nie udało się otworzyć twoich zadań.",
  notFound: {
    title: "Nie znaleziono strony",
    message: "Nie znaleziono tej strony.",
    home: "Przejdź do swoich zadań",
  },
  taskScreen: {
    addFailed: "Nie udało się dodać zadania. Spróbuj ponownie.",
    saveFailed: "Nie udało się zapisać zadania. Spróbuj ponownie.",
    deleted: "To zadanie zostało usunięte. Lista została odświeżona.",
    sumStarted: (title) =>
      `Szacunek „${title}” to teraz suma jego podzadań. Twoja kwota zostaje i wróci, jeśli usuniesz wszystkie podzadania.`,
    sumBack: (title, amount) => `Szacunek „${title}” wrócił do twojej kwoty: ${amount}.`,
    changeFailed: (title) => `Nie udało się zapisać „${title}”. Wróciło do poprzedniego stanu.`,
    moveFailed: (title) => `Nie udało się przesunąć „${title}”. Wróciło na swoje miejsce.`,
    addToCompleted: (title, taskTitle) =>
      `Nie udało się dodać „${title}”. „${taskTitle}” jest ukończone.`,
    placeGone: "Wybrane miejsce już nie istnieje. Sprawdź miejsca i dodaj jeszcze raz.",
    addPurchaseFailed: "Nie udało się dodać zakupu. Spróbuj ponownie.",
  },
  placeScreen: {
    createFailed: "Nie udało się utworzyć miejsca. Spróbuj ponownie.",
    saveFailed: "Nie udało się zapisać miejsca. Spróbuj ponownie.",
  },
  shoppingScreen: {
    addFailed: "Nie udało się dodać. Spróbuj ponownie.",
    saveFailed: "Nie udało się zapisać.",
    deleteFailed: "Nie udało się usunąć. Spróbuj ponownie.",
  },
  auth: {
    invalidCredentials: "E-mail lub hasło jest nieprawidłowe.",
    accountNotCreated: "Nie udało się założyć konta.",
    checkDetails: "Sprawdź swoje dane i spróbuj ponownie.",
    signUpClosed: uiText.pl.signUpClosed.message,
    rateLimited: (seconds) => `Za dużo prób. Spróbuj ponownie za ${seconds} s.`,
    rateLimitedNoWait: "Za dużo prób. Odczekaj kilka sekund i spróbuj ponownie.",
    generic: "Coś poszło nie tak. Spróbuj ponownie.",
  },
};

export const appText: Record<Locale, AppText> = { pl, en };

/**
 * Polish for the messages `core` and the server write in English (field rules, 409s): the UI edge
 * translates them, `core` stays in one language (#111). A Map, so a message such as "constructor"
 * never hits a prototype key.
 */
const polishMessages = new Map<string, string>([
  [estimateMessages.amount, "Wpisz kwotę, np. 1 500,50"],
  [estimateMessages.upToBelowAmount, "„Do” nie może być mniejsze niż kwota."],
  [estimateMessages.overCap, "Wpisz najwyżej 10 000 000 zł"],
  [estimateMessages.required, "Wpisz kwotę."],
  ["Enter a title.", "Wpisz tytuł."],
  ["Enter at most 200 characters.", "Wpisz najwyżej 200 znaków."],
  ["Enter at most 2 000 characters.", "Wpisz najwyżej 2 000 znaków."],
  [DUPLICATE_PLACE_MESSAGE, "Wybierz każde miejsce tylko raz."],
  ["Change at least one field.", "Zmień przynajmniej jedno pole."],
  [TASK_COMPLETED_MESSAGE, "To zadanie jest już ukończone."],
  [LIST_CHANGED_MESSAGE, "Lista się zmieniła. Spróbuj ponownie."],
  [PURCHASES_CHANGED_MESSAGE, "Zakupy się zmieniły. Sprawdź i potwierdź ponownie."],
  [PURCHASE_LIMIT_MESSAGE, "To zadanie ma już 500 zakupów do kupienia."],
  ["Each purchase once.", "Każdy zakup tylko raz."],
  ["Please try again", "Spróbuj ponownie."],
  ["Invalid estimate", "Ten szacunek jest nieprawidłowy."],
  ["Subtasks cannot have subtasks", "Podzadanie nie może mieć podzadań."],
  [
    "A task with subtasks takes its estimate from them",
    "Szacunek zadania z podzadaniami to suma ich szacunków.",
  ],
  [placeMessages.emptyName, "Wpisz nazwę."],
  [placeMessages.longName, "Użyj najwyżej 30 znaków."],
  [placeMessages.duplicateName, "Miejsce o tej nazwie już istnieje."],
  [placeMessages.limit, uiText.pl.places.atLimit],
  ["Enter a valid email address.", "Wpisz poprawny adres e-mail."],
  ["Use at least 10 characters.", "Użyj co najmniej 10 znaków."],
  ["Use at most 128 characters.", "Użyj najwyżej 128 znaków."],
  ["Enter your name.", "Wpisz swoje imię."],
  ["Use at most 100 characters.", "Użyj najwyżej 100 znaków."],
  ["Enter your password.", "Wpisz hasło."],
]);

/** A message from `core` or the server in `locale`; one it does not know is shown as it came. */
export function translateMessage(locale: Locale, message: string): string {
  return locale === "pl" ? (polishMessages.get(message) ?? message) : message;
}

/** Field messages from `core` in `locale`. */
export function translateFieldErrors<F extends string>(
  locale: Locale,
  errors: FieldErrors<F>,
): FieldErrors<F> {
  const translated: FieldErrors<F> = {};
  for (const [field, message] of Object.entries(errors) as [F, string | undefined][]) {
    if (message !== undefined) translated[field] = translateMessage(locale, message);
  }
  return translated;
}

/** A form's result in `locale`: its messages may come from `core` or the server. */
export function translateResult<R extends SubmitResult<string>>(locale: Locale, result: R): R {
  if (result.ok) return result;
  const { formError, fieldErrors } = result;
  return {
    ...result,
    ...(formError !== undefined && { formError: translateMessage(locale, formError) }),
    ...(fieldErrors !== undefined && { fieldErrors: translateFieldErrors(locale, fieldErrors) }),
  };
}
