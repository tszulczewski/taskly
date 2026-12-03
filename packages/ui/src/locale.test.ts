import { describe, expect, it } from "vitest";
import { polishCount, polishPlural } from "./lib/polish-plural";
import { type Locale, uiText } from "./locale";

const forms = { one: "zadanie", few: "zadania", many: "zadań" };

describe("polishPlural", () => {
  it.each([
    [1, "zadanie"],
    [2, "zadania"],
    [4, "zadania"],
    [5, "zadań"],
    [0, "zadań"],
    [12, "zadań"],
    [14, "zadań"],
    [21, "zadań"],
    [22, "zadania"],
    [112, "zadań"],
  ])("%i → %s", (count, form) => {
    expect(polishPlural(count, forms)).toBe(form);
    expect(polishCount(count, forms)).toBe(`${count} ${form}`);
  });
});

describe("uiText.pl", () => {
  const { tasks, places, expenses } = uiText.pl;

  it("counts subtasks with Polish plurals", () => {
    expect([1, 2, 5].map(tasks.subtaskCount)).toEqual([
      "1 podzadanie",
      "2 podzadania",
      "5 podzadań",
    ]);
    expect(tasks.unestimatedSubtasks(3)).toBe("3 podzadania bez szacunku");
  });

  it("asks before a delete, naming the subtasks that go with it", () => {
    expect(tasks.deleteTitle("Sufit", 0)).toBe("Usunąć „Sufit”?");
    expect(tasks.deleteTitle("Sufit", 1)).toBe("Usunąć „Sufit” i jego podzadanie?");
    expect(tasks.deleteTitle("Sufit", 3)).toBe("Usunąć „Sufit” i jego 3 podzadania?");
    expect(tasks.deleteTitle("Sufit", 5)).toBe("Usunąć „Sufit” i jego 5 podzadań?");
  });

  it("asks before completing a task with open subtasks", () => {
    expect(tasks.completeTitle("Sufit", 1)).toBe("Ukończyć „Sufit” i jego otwarte podzadanie?");
    expect(tasks.completeTitle("Sufit", 2)).toBe("Ukończyć „Sufit” i jego 2 otwarte podzadania?");
    expect(tasks.completeTitle("Sufit", 5)).toBe("Ukończyć „Sufit” i jego 5 otwartych podzadań?");
  });

  it("names a task's actions, its moves and its progress", () => {
    expect(tasks.moreActions("Sufit")).toBe("Więcej akcji dla „Sufit”");
    expect(tasks.editTask("Sufit")).toBe("Edytuj „Sufit”");
    expect(tasks.subtasksOf("Sufit")).toBe("Podzadania „Sufit”");
    expect(tasks.addPlacesTo("Sufit")).toBe("Dodaj miejsca do „Sufit”");
    expect(tasks.dragHandle("Sufit")).toBe("Przesuń „Sufit”");
    expect(tasks.pickedUp("Sufit")).toBe("Podniesiono „Sufit”.");
    expect(tasks.movedOver("Sufit", "Wanna")).toBe("„Sufit” jest teraz na miejscu „Wanna”.");
    expect(tasks.dropped("Sufit", "Wanna")).toBe("Przesunięto „Sufit” na miejsce „Wanna”.");
    expect(tasks.cancelled("Sufit")).toBe("Anulowano przesuwanie „Sufit”.");
    expect(tasks.complete("Sufit")).toBe("Ukończ „Sufit”");
    expect(tasks.subtaskProgress(1, 3)).toBe("1/3");
    expect(tasks.subtaskProgressLabel(1, 3)).toBe("Ukończone podzadania: 1 z 3");
  });

  it("says how many tasks the filter shows: z 1 zadania / z 5 zadań", () => {
    const { taskFilter } = uiText.pl;
    expect(taskFilter.shown(1, 1)).toBe("Pokazane: 1 z 1 zadania. Suma obejmuje całą listę.");
    expect(taskFilter.shown(5, 12)).toBe("Pokazane: 5 z 12 zadań. Suma obejmuje całą listę.");
    expect(uiText.en.taskFilter.shown(1, 1)).toBe(
      "Showing 1 of 1 task. The total covers the whole list.",
    );
    expect(uiText.en.taskFilter.shown(5, 12)).toBe(
      "Showing 5 of 12 tasks. The total covers the whole list.",
    );
  });

  it("names the place picker's parts", () => {
    expect(places.placesFor("Sufit")).toBe("Miejsca dla „Sufit”");
    expect(places.editPlace("Łazienka")).toBe("Edytuj Łazienka");
    expect(places.deleteQuestion("Łazienka")).toBe(
      "Usunąć „Łazienka”? Zniknie ze wszystkich zadań.",
    );
  });

  it("counts what has no estimate: 1 zadanie / 2 zadania / 5 zadań", () => {
    expect(expenses.unestimated(1, 0)).toBe("1 zadanie bez szacunku");
    expect(expenses.unestimated(2, 0)).toBe("2 zadania bez szacunku");
    expect(expenses.unestimated(5, 0)).toBe("5 zadań bez szacunku");
    expect(expenses.unestimated(0, 1)).toBe("1 podzadanie bez szacunku");
    expect(expenses.unestimated(2, 12)).toBe("2 zadania i 12 podzadań bez szacunku");
  });

  it("names an item's estimate, a subtask with its task", () => {
    expect(expenses.addEstimateFor("Wanna")).toBe("Dodaj szacunek dla „Wanna”");
    expect(expenses.addEstimateFor("Farba", "Sufit")).toBe("Dodaj szacunek dla „Farba” w „Sufit”");
    expect(expenses.estimateFor("Wanna")).toBe("Szacunek dla „Wanna”");
    expect(expenses.estimateFor("Farba", "Sufit")).toBe("Szacunek dla „Farba” w „Sufit”");
  });
});

describe("uiText", () => {
  it("has the same keys in both languages", () => {
    const keys = (locale: Locale) =>
      Object.entries(uiText[locale]).map(([part, text]) => [part, Object.keys(text).sort()]);
    expect(keys("pl")).toEqual(keys("en"));
  });
});
