"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteProject, retryProject } from "@/app/dashboard/actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export function RetryButton({ projectId }: { projectId: string }) {
  const [error, setError] = useState<string>();
  const [busy, start] = useTransition();
  const router = useRouter();
  return (
    <div className="grid justify-items-start gap-2">
      <Button
        variant="secondary" size="sm" disabled={busy}
        onClick={() => start(async () => {
          const result = await retryProject(projectId);
          setError(result.ok ? undefined : result.error);
          if (result.ok) router.refresh();
        })}
      >
        {busy ? "Starting…" : "Try again"}
      </Button>
      {error && <Alert>{error}</Alert>}
    </div>
  );
}

export function DeleteProject({ projectId }: { projectId: string }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, start] = useTransition();
  const router = useRouter();
  if (!asking) {
    return <Button variant="destructive" size="sm" onClick={() => setAsking(true)}>Delete project</Button>;
  }
  return (
    <div className="grid gap-3 rounded-md border border-destructive/40 p-3" role="group" aria-label="Confirm deletion">
      <p className="text-sm">This deletes the video, transcript and every rendered clip. It can&apos;t be undone.</p>
      <div className="flex gap-2">
        <Button
          variant="destructive" size="sm" className="border border-destructive/40" disabled={busy}
          onClick={() => start(async () => {
            const result = await deleteProject(projectId);
            if (result.ok) router.push("/dashboard");
            else setError(result.error);
          })}
        >
          {busy ? "Deleting…" : "Delete for good"}
        </Button>
        <Button variant="ghost" size="sm" autoFocus disabled={busy} onClick={() => setAsking(false)}>Keep it</Button>
      </div>
      {error && <Alert>{error}</Alert>}
    </div>
  );
}
