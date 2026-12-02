import { createTask } from "@taskly/core/server";
import { describe, expect, it } from "vitest";
import { appText } from "../packages/app/lib/text";
import { useSignedInBrowserSuite } from "./browser-suite";

const POLISH = "pl-PL,pl;q=0.9,en-US;q=0.8,en;q=0.7";
const QUICK_ADD = '[data-slot="quick-add"]';
const SUMMARY = '[data-slot="future-expenses"]';

/** Every fixed English text the app has that differs in Polish: none may show on a Polish page. */
function englishTexts(en: unknown, pl: unknown): string[] {
  if (typeof en === "string") return en !== pl && en.length >= 3 ? [en] : [];
  if (typeof en !== "object" || en === null) return [];
  return Object.entries(en).flatMap(([key, value]) =>
    englishTexts(value, (pl as Record<string, unknown>)[key]),
  );
}
const ENGLISH = [...new Set(englishTexts(appText.en, appText.pl))];

// #111 in the browser against the production build, sign-up closed: a browser set to Polish gets
// every version 1 screen in Polish, with `<html lang="pl">`, Polish plurals and money as before;
// one set to English still gets English. The other suites run in English (agent-browser's default).
describe("Polish UI in the browser (#111, sign-up closed)", () => {
  const { app, browser, db, signIn } = useSignedInBrowserSuite({
    run: `polishbrowser${Date.now()}`,
    port: 3216,
    session: "taskly-polish-browser",
  });

  /** The English texts shown on the page: its visible text, its names and the document title. */
  const englishOnPage = () => {
    const shown = browser.evaluate<string>(`(() => {
      const names = [...document.querySelectorAll("[aria-label],[title],[placeholder],[aria-roledescription]")]
        .flatMap((e) => ["aria-label", "title", "placeholder", "aria-roledescription"].map((a) => e.getAttribute(a)))
        .filter(Boolean);
      return [document.title, document.body.innerText, ...names].join("\\n");
    })()`);
    return ENGLISH.filter((text) => shown.includes(text));
  };

  const htmlLang = () => browser.evaluate<string>("document.documentElement.lang");

  it("shows sign-in in Polish, with Polish field messages", async () => {
    browser.setLanguage(POLISH);
    browser.open(`${app().url}/sign-in`);
    await browser.waitForHydrated('button[type="submit"]');
    expect(htmlLang()).toBe("pl");
    expect(browser.title()).toBe("Zaloguj się · Taskly");
    expect(browser.text("h1")).toBe("Zaloguj się");

    browser.clickRole("button", "Zaloguj się");
    await browser.waitForText("Wpisz poprawny adres e-mail.");
    await browser.waitForText("Wpisz hasło.");
    expect(englishOnPage()).toEqual([]);
  });

  it("says sign-up is closed in Polish", async () => {
    browser.setLanguage(POLISH);
    browser.open(`${app().url}/sign-up`);
    await browser.waitForText("Rejestracja jest zamknięta.");
    expect(htmlLang()).toBe("pl");
    expect(browser.title()).toBe("Załóż konto · Taskly");
    expect(browser.text('[data-slot="sign-up-closed"] a')).toBe("Zaloguj się");
    expect(englishOnPage()).toEqual([]);
  });

  it("shows the task screen in Polish: totals, plurals, forms, menus and dialogs", async () => {
    const user = await signIn("tasks");
    await createTask(db, user.id, user.listId, {
      title: "Pomalować sufit",
      estimate: { minGrosze: 150_000, maxGrosze: 270_000 },
    });
    const bath = await createTask(db, user.id, user.listId, { title: "Uszczelnić wannę" });
    for (const title of ["Kupić silikon", "Zdjąć stary silikon"]) {
      await createTask(db, user.id, user.listId, { title, parentId: bath.id });
    }
    for (const title of ["Powiesić karnisze", "Wymienić gniazdka"]) {
      await createTask(db, user.id, user.listId, { title });
    }
    browser.setLanguage(POLISH);
    browser.setSessionCookie(user.cookie, app().url);
    browser.open(`${app().url}/`);
    await browser.waitForHydrated(`${QUICK_ADD} [name="title"]`);

    expect(htmlLang()).toBe("pl");
    expect(browser.title()).toBe("Taskly");
    expect(browser.text("h1")).toBe("Mój remont");
    await browser.waitForText("Przyszłe wydatki");
    // Money renders as before: NBSP groups thousands and precedes "zł", an en dash joins a range.
    await browser.waitForText("1 500–2 700 zł");
    await browser.waitForText("2 zadania i 2 podzadania bez szacunku");
    await browser.waitForText("2 podzadania");

    // Quick add: the shared schema's messages, translated at the edge.
    await browser.typeInto(`${QUICK_ADD} [name="amount"]`, "abc");
    browser.clickRole("button", "Dodaj");
    await browser.waitForText("Wpisz tytuł.");
    await browser.waitForText("Wpisz kwotę, np. 1 500,50");

    // The row menu and the delete question, which counts the subtasks going with the task.
    await browser.openRowMenu("Uszczelnić wannę", "Więcej akcji dla „Uszczelnić wannę”");
    browser.clickRole("menuitem", "Usuń");
    await browser.waitForText("Usunąć „Uszczelnić wannę” i jego 2 podzadania?");
    expect(englishOnPage()).toEqual([]);
    browser.clickRole("button", "Anuluj");

    // The place picker, from the same menu.
    await browser.openRowMenu("Powiesić karnisze", "Więcej akcji dla „Powiesić karnisze”");
    browser.clickRole("menuitem", "Miejsca…");
    await browser.waitForSteady('[role="dialog"]');
    await browser.waitForText("Nowe miejsce");
    expect(englishOnPage()).toEqual([]);
    browser.press("Escape");

    // The header.
    browser.clickRole("button", "Wyloguj się");
    await browser.waitForText("Wyloguj się na tym urządzeniu");
    expect(englishOnPage()).toEqual([]);
    browser.press("Escape");
    expect(browser.count(SUMMARY)).toBe(1);
  });

  it("says an unknown page is not found, in Polish and inside the app's layout", async () => {
    const res = await fetch(`${app().url}/no-such-page`, {
      headers: { "Accept-Language": POLISH },
    });
    expect(res.status).toBe(404);
    browser.setLanguage(POLISH);
    browser.open(`${app().url}/no-such-page`);
    await browser.waitForText("Nie znaleziono tej strony.");
    expect(htmlLang()).toBe("pl");
    expect(browser.title()).toBe("Nie znaleziono strony · Taskly");
    expect(englishOnPage()).toEqual([]);
  });

  it("still shows English to a browser set to English", async () => {
    const user = await signIn("english");
    browser.setLanguage("en-GB,en;q=0.9");
    browser.setSessionCookie(user.cookie, app().url);
    browser.open(`${app().url}/`);
    await browser.waitForHydrated(`${QUICK_ADD} [name="title"]`);
    expect(htmlLang()).toBe("en");
    expect(browser.text("h1")).toBe("My renovation");
    await browser.waitForText("Future expenses");
  });
});
