"use client";

import { signUpInput } from "@taskly/core";
import { SignUpForm as SignUpFormView, type SignUpField } from "@taskly/ui";
import { authCall } from "../../lib/api-client";
import { firstFieldErrors } from "../../lib/form-errors";
import { translateFieldErrors } from "../../lib/text";
import { useAppText } from "../locale-provider";
import { useAuthSubmit } from "./use-auth-submit";

/** Shown on `/sign-up` only while sign-up is open; the new account is signed in at once. */
export function SignUpForm() {
  const { locale, t } = useAppText();
  const onSubmit = useAuthSubmit<SignUpField, Record<SignUpField, string>>((values) =>
    authCall("/api/auth/sign-up/email", signUpInput.parse(values), t.auth),
  );
  return (
    <SignUpFormView
      validate={(values) => translateFieldErrors(locale, firstFieldErrors(signUpInput, values))}
      onSubmit={onSubmit}
      signInHref="/sign-in"
      text={{ ...t.ui.signUp, unexpectedError: t.auth.generic }}
    />
  );
}
