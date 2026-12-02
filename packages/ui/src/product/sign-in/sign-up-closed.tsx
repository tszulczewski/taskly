import { Link } from "../../components/ui/link";
import { defaultSignUpClosedText, type SignUpClosedText } from "./text";

export type { SignUpClosedText };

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
