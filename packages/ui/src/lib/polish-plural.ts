const rules = new Intl.PluralRules("pl");

/** A Polish noun's three count forms: 1 zadanie, 2 zadania, 5 zadań. */
export interface PolishForms {
  one: string;
  few: string;
  many: string;
}

/** The form for `count`: "few" for 2–4, 22–24…, but 12–14 and 0 take "many", like 5. */
export function polishPlural(count: number, forms: PolishForms): string {
  const rule = rules.select(count);
  return rule === "one" ? forms.one : rule === "few" ? forms.few : forms.many;
}

/** `count` and its form, as the UI shows it: "2 zadania". */
export const polishCount = (count: number, forms: PolishForms) =>
  `${count} ${polishPlural(count, forms)}`;
