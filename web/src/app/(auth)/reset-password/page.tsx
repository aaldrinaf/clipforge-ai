import type { Metadata } from "next";
import { updatePassword } from "../actions";
import { AuthForm, AuthHeading } from "../auth-form";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage() {
  return (
    <>
      <AuthHeading title="Choose a new password" />
      <AuthForm action={updatePassword} submit="Save password" pending="Saving…" fields={["new-password"]} />
    </>
  );
}
