import {
  DUPLICATE_PLACE_MESSAGE,
  estimateMessages,
  LIST_CHANGED_MESSAGE,
  placeMessages,
  signInInput,
  signUpInput,
  TASK_COMPLETED_MESSAGE,
} from "@taskly/core";
import { describe, expect, it } from "vitest";
import { firstFieldErrors } from "./form-errors";
import type { Locale } from "./locale";
import { appText, translateFieldErrors, translateMessage, translateResult } from "./text";

describe("appText", () => {
  it("has the same texts in both languages", () => {
    const keys = (locale: Locale) =>
      Object.entries(appText[locale]).map(([key, value]) => [
        key,
        typeof value === "object" ? Object.keys(value).sort() : typeof value,
      ]);
    expect(keys("pl")).toEqual(keys("en"));
  });

  it("names the row in the screen's Polish messages", () => {
    const text = appText.pl.taskScreen;
    expect(text.sumStarted("Sufit")).toBe(
      "Szacunek „Sufit” to teraz suma jego podzadań. Twoja kwota zostaje i wróci, jeśli usuniesz wszystkie podzadania.",
    );
    expect(text.sumBack("Sufit", "450 zł")).toBe(
      "Szacunek „Sufit” wrócił do twojej kwoty: 450 zł.",
    );
    expect(text.changeFailed("Wanna")).toBe(
      "Nie udało się zapisać „Wanna”. Wróciło do poprzedniego stanu.",
    );
    expect(text.moveFailed("Wanna")).toBe(
      "Nie udało się przesunąć „Wanna”. Wróciło na swoje miejsce.",
    );
    expect(text.addToCompleted("Fuga", "Łazienka")).toBe(
      "Nie udało się dodać „Fuga”. „Łazienka” jest ukończone.",
    );
  });

  it("waits in seconds in both languages", () => {
    expect(appText.pl.auth.rateLimited(7)).toBe("Za dużo prób. Spróbuj ponownie za 7 s.");
    expect(appText.en.auth.rateLimited(1)).toBe("Too many attempts. Try again in 1 second.");
    expect(appText.en.auth.rateLimited(7)).toBe("Too many attempts. Try again in 7 seconds.");
  });
});

describe("translateMessage", () => {
  // Every message `core` exports for the UI: a new one without Polish fails here.
  const coreMessages = [
    ...Object.values(estimateMessages),
    ...Object.values(placeMessages),
    DUPLICATE_PLACE_MESSAGE,
    TASK_COMPLETED_MESSAGE,
    LIST_CHANGED_MESSAGE,
  ];

  it.each(coreMessages)("has Polish for “%s”", (message) => {
    expect(translateMessage("pl", message)).not.toBe(message);
    expect(translateMessage("en", message)).toBe(message);
  });

  it("translates the sign-in and sign-up field rules", () => {
    const errors = {
      ...firstFieldErrors(signUpInput, { name: " ", email: "x", password: "short" }),
      ...firstFieldErrors(signInInput, { email: "a@b.pl", password: "" }),
    };
    expect(translateFieldErrors("pl", errors)).toEqual({
      name: "Wpisz swoje imię.",
      email: "Wpisz poprawny adres e-mail.",
      password: "Wpisz hasło.",
    });
    expect(translateFieldErrors("en", errors)).toEqual(errors);
  });

  it("shows a message it does not know as it came, and Polish text untouched", () => {
    expect(translateMessage("pl", "Place not found")).toBe("Place not found");
    expect(translateMessage("pl", appText.pl.taskScreen.deleted)).toBe(
      appText.pl.taskScreen.deleted,
    );
    expect(translateMessage("pl", "constructor")).toBe("constructor");
  });
});

describe("translateResult", () => {
  it("translates a refusal's form and field messages, and keeps everything else", () => {
    expect(translateResult("pl", { ok: true, placeId: "p1" })).toEqual({ ok: true, placeId: "p1" });
    expect(
      translateResult("pl", {
        ok: false,
        formError: LIST_CHANGED_MESSAGE,
        fieldErrors: { title: "Enter a title.", upTo: undefined },
      }),
    ).toEqual({
      ok: false,
      formError: "Lista się zmieniła. Spróbuj ponownie.",
      fieldErrors: { title: "Wpisz tytuł." },
    });
    expect(translateResult("pl", { ok: false })).toEqual({ ok: false });
  });
});
