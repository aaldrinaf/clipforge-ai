"use client";

import { useActionState, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import type { AuthState } from "./actions";

interface Props {
  action: (state: AuthState, form: FormData) => Promise<AuthState>;
  submit: string;
  pending: string;
  fields: ("email" | "password" | "new-password")[];
  next?: string;
  initialError?: string;
  children?: ReactNode;
}

export function AuthForm({ action, submit, pending, fields, next, initialError, children }: Props) {
  const [state, run, busy] = useActionState(action, { error: initialError });
  if (state.notice) return <Alert tone="success">{state.notice}</Alert>;
  const isNew = fields.includes("new-password");
  return (
    <form action={run} className="grid gap-4" noValidate>
      {state.error && <Alert>{state.error}</Alert>}
      {next && <input type="hidden" name="next" value={next} />}
      {fields.includes("email") && (
        <Field id="email" label="Email">
          <Input id="email" name="email" type="email" autoComplete="email" defaultValue={state.email} required />
        </Field>
      )}
      {(isNew || fields.includes("password")) && (
        <Field id="password" label="Password" hint={isNew ? "At least 8 characters" : undefined}>
          <Input
            id="password" name="password" type="password" required
            autoComplete={isNew ? "new-password" : "current-password"}
            aria-describedby={isNew ? "password-hint" : undefined}
          />
        </Field>
      )}
      <Button type="submit" disabled={busy}>{busy ? pending : submit}</Button>
      {children}
    </form>
  );
}

export function AuthHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {children && <p className="mt-1.5 text-sm text-muted-foreground">{children}</p>}
    </div>
  );
}
