import type { Metadata } from "next";
import Link from "next/link";
import { safePath } from "@/lib/utils";
import { login } from "../actions";
import { AuthForm, AuthHeading } from "../auth-form";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, error } = await searchParams;
  return (
    <>
      <AuthHeading title="Log in">
        New here? <Link href="/signup" className="text-foreground underline underline-offset-4">Create an account</Link>
      </AuthHeading>
      <AuthForm
        action={login} submit="Log in" pending="Logging in…" fields={["email", "password"]} next={safePath(next)}
        initialError={error === "link" ? "That link has expired or was already used. Log in, or request a new one." : undefined}
      >
        <Link href="/forgot-password" className="text-center text-sm text-muted-foreground underline-offset-4 hover:underline">
          Forgot your password?
        </Link>
      </AuthForm>
    </>
  );
}
