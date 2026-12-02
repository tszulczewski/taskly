import { defaultExpensesText, type ExpensesText, plExpensesText } from "./product/expenses/text";
import { defaultPlaceText, type PlaceText, plPlaceText } from "./product/places/text";
import {
  type AppHeaderText,
  defaultAppHeaderText,
  plAppHeaderText,
} from "./product/shell/app-header";
import {
  defaultSignInFormText,
  plSignInFormText,
  type SignInFormText,
} from "./product/sign-in/sign-in-form";
import {
  defaultSignUpClosedText,
  plSignUpClosedText,
  type SignUpClosedText,
} from "./product/sign-in/sign-up-closed";
import {
  defaultSignUpFormText,
  plSignUpFormText,
  type SignUpFormText,
} from "./product/sign-in/sign-up-form";
import { defaultTaskText, plTaskText, type TaskText } from "./product/tasks/text";

/** Polish is the main language, English the second (Q5); the browser picks one (decision L3). */
export type Locale = "pl" | "en";

/** Every text object of the product components, for one language. */
export interface UiText {
  tasks: TaskText;
  places: PlaceText;
  expenses: ExpensesText;
  signIn: SignInFormText;
  signUp: SignUpFormText;
  signUpClosed: SignUpClosedText;
  header: AppHeaderText;
}

export const uiText: Record<Locale, UiText> = {
  pl: {
    tasks: plTaskText,
    places: plPlaceText,
    expenses: plExpensesText,
    signIn: plSignInFormText,
    signUp: plSignUpFormText,
    signUpClosed: plSignUpClosedText,
    header: plAppHeaderText,
  },
  en: {
    tasks: defaultTaskText,
    places: defaultPlaceText,
    expenses: defaultExpensesText,
    signIn: defaultSignInFormText,
    signUp: defaultSignUpFormText,
    signUpClosed: defaultSignUpClosedText,
    header: defaultAppHeaderText,
  },
};
