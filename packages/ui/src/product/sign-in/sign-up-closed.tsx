import { Link } from "../../components/ui/link";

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

export interface SignUpClosedProps {
  signInHref: string;
  text?: Partial<SignUpClosedText>;
}

/** What `/sign-up` shows while sign-up is closed: no form, one sentence and the way back (Q1). */
export function SignUpClosed({ signInHref, text }: SignUpClosedProps) {
  const t = { ...defaultSignUpClosedText, ...text };
  return (
    <div data-slot="sign-up-closed" className="flex flex-col items-start gap-group">
      <p>{t.message}</p>
      <Link href={signInHref}>{t.signIn}</Link>
    </div>
  );
}
