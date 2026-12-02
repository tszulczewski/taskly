/** The sign-in pages' texts; a plain module, so Server Components can read them too. */

export interface SignInFormText {
  email: string;
  password: string;
  showPassword: string;
  submit: string;
  submitting: string;
  signUp: string;
  unexpectedError: string;
}

export const defaultSignInFormText: SignInFormText = {
  email: "Email",
  password: "Password",
  showPassword: "Show password",
  submit: "Sign in",
  submitting: "Signing in…",
  signUp: "Create an account",
  unexpectedError: "Something went wrong. Try again.",
};

export const plSignInFormText: SignInFormText = {
  email: "E-mail",
  password: "Hasło",
  showPassword: "Pokaż hasło",
  submit: "Zaloguj się",
  submitting: "Logowanie…",
  signUp: "Załóż konto",
  unexpectedError: "Coś poszło nie tak. Spróbuj ponownie.",
};

export interface SignUpFormText {
  name: string;
  email: string;
  password: string;
  passwordHint: string;
  showPassword: string;
  submit: string;
  submitting: string;
  signIn: string;
  unexpectedError: string;
}

export const defaultSignUpFormText: SignUpFormText = {
  name: "Name",
  email: "Email",
  password: "Password",
  passwordHint: "At least 10 characters",
  showPassword: "Show password",
  submit: "Create account",
  submitting: "Creating account…",
  signIn: "Sign in",
  unexpectedError: "Something went wrong. Try again.",
};

export const plSignUpFormText: SignUpFormText = {
  name: "Imię",
  email: "E-mail",
  password: "Hasło",
  passwordHint: "Co najmniej 10 znaków",
  showPassword: "Pokaż hasło",
  submit: "Załóż konto",
  submitting: "Zakładanie konta…",
  signIn: "Zaloguj się",
  unexpectedError: "Coś poszło nie tak. Spróbuj ponownie.",
};

export interface SignUpClosedText {
  message: string;
  signIn: string;
}

export const defaultSignUpClosedText: SignUpClosedText = {
  message: "Sign-up is closed. Ask the owner of this Taskly.",
  signIn: "Sign in",
};

export const plSignUpClosedText: SignUpClosedText = {
  message: "Rejestracja jest zamknięta. Poproś o dostęp właściciela tego Taskly.",
  signIn: "Zaloguj się",
};
