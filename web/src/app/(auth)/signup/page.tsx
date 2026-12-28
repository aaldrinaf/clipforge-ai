import type { Metadata } from "next";
import Link from "next/link";
import { signup } from "../actions";
import { AuthForm, AuthHeading } from "../auth-form";

export const metadata: Metadata = { title: "Create an account" };

export default function SignupPage() {
  return (
    <>
      <AuthHeading title="Create an account">
        Already have one? <Link href="/login" className="text-foreground underline underline-offset-4">Log in</Link>
      </AuthHeading>
      <AuthForm action={signup} submit="Create account" pending="Creating account…" fields={["email", "new-password"]} />
    </>
  );
}
