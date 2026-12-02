import { AuthCard } from "@taskly/ui";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthFormSkeleton } from "../../../../components/auth/auth-form-skeleton";
import { SignUpGate } from "../../../../components/auth/auth-gates";
import { getAppText } from "../../../../lib/server-text";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getAppText()).signUpTitle };
}

export default async function SignUpPage() {
  const t = await getAppText();
  return (
    <AuthCard title={t.signUpHeading} appName={t.ui.header.appName}>
      <Suspense fallback={<AuthFormSkeleton variant="sign-up" label={t.loading} />}>
        <SignUpGate />
      </Suspense>
    </AuthCard>
  );
}
