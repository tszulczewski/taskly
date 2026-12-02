"use client";

import { signInInput } from "@taskly/core";
import { SignInForm as SignInFormView, type SignInField } from "@taskly/ui";
import { authCall } from "../../lib/api-client";
import { firstFieldErrors } from "../../lib/form-errors";
import { translateFieldErrors } from "../../lib/text";
import { useAppText } from "../locale-provider";
import { useAuthSubmit } from "./use-auth-submit";

export interface SignInFormProps {
  /** Decided by the page from `ALLOW_SIGN_UP`; the "Create an account" link shows only when open. */
  signUpOpen: boolean;
}

export function SignInForm({ signUpOpen }: SignInFormProps) {
  const { locale, t } = useAppText();
  const onSubmit = useAuthSubmit<SignInField, Record<SignInField, string>>((values) =>
    authCall("/api/auth/sign-in/email", signInInput.parse(values), t.auth),
  );
  return (
    <SignInFormView
      validate={(values) => translateFieldErrors(locale, firstFieldErrors(signInInput, values))}
      onSubmit={onSubmit}
      signUpHref={signUpOpen ? "/sign-up" : undefined}
      text={{ ...t.ui.signIn, unexpectedError: t.auth.generic }}
    />
  );
}
