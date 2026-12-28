"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { safePath } from "@/lib/utils";

export interface AuthState {
  error?: string;
  notice?: string;
  email?: string;
}

const email = z.email("Enter a valid email address").trim();
const newPassword = z.string().min(8, "Use at least 8 characters for the password").max(72, "Use at most 72 characters for the password");

async function siteUrl() {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  const h = await headers();
  return h.get("origin") ?? `http://${h.get("host")}`;
}

function messageFor(error: { code?: string; status?: number; message: string }): string {
  switch (error.code) {
    case "invalid_credentials":
      return "The email or password is wrong.";
    case "email_not_confirmed":
      return "Confirm your email first. The link is in your inbox.";
    case "user_already_exists":
      return "There is already an account with this email. Log in instead.";
    case "weak_password":
      return "Choose a stronger password.";
    case "same_password":
      return "Choose a password you haven't used here before.";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "Too many attempts. Wait a few minutes and try again.";
    default:
      // Setup problems, such as a wrong key or address, only show up here.
      console.error("sign-in service error", { code: error.code, status: error.status, message: error.message });
      return "Something went wrong. Please try again.";
  }
}

export async function login(_: AuthState, form: FormData): Promise<AuthState> {
  const typed = String(form.get("email") ?? "");
  const input = z.object({ email, password: z.string().min(1, "Enter your password") }).safeParse(Object.fromEntries(form));
  if (!input.success) return { error: input.error.issues[0]!.message, email: typed };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(input.data);
  if (error) return { error: messageFor(error), email: typed };
  redirect(safePath(form.get("next")));
}

export async function signup(_: AuthState, form: FormData): Promise<AuthState> {
  const typed = String(form.get("email") ?? "");
  const input = z.object({ email, password: newPassword }).safeParse(Object.fromEntries(form));
  if (!input.success) return { error: input.error.issues[0]!.message, email: typed };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    ...input.data,
    options: { emailRedirectTo: `${await siteUrl()}/auth/confirm` },
  });
  if (error) return { error: messageFor(error), email: typed };
  if (data.session) redirect("/dashboard");
  return { notice: `We sent a confirmation link to ${input.data.email}. Open it to finish signing up.` };
}

export async function requestPasswordReset(_: AuthState, form: FormData): Promise<AuthState> {
  const input = email.safeParse(form.get("email"));
  if (!input.success) return { error: input.error.issues[0]!.message };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(input.data, {
    redirectTo: `${await siteUrl()}/auth/confirm?next=/reset-password`,
  });
  if (error?.code?.startsWith("over_")) return { error: messageFor(error), email: input.data };
  // Same answer whether or not the account exists, so this can't be used to look people up.
  return { notice: `If ${input.data} has an account, a reset link is on its way.` };
}

export async function updatePassword(_: AuthState, form: FormData): Promise<AuthState> {
  const input = newPassword.safeParse(form.get("password"));
  if (!input.success) return { error: input.error.issues[0]!.message };
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: "This reset link has expired. Request a new one." };
  const { error } = await supabase.auth.updateUser({ password: input.data });
  if (error) return { error: messageFor(error) };
  redirect("/dashboard");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
