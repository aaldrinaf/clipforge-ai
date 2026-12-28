import { Check, CircleDashed, LoaderCircle, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { Job } from "@/lib/projects";

const STEPS = [
  { type: "probe", label: "Check the video" },
  { type: "transcribe", label: "Transcribe speech" },
  { type: "suggest", label: "Find moments" },
] as const;

/** Shows the saved job state only. A step without a job yet hasn't started. */
export function Steps({ jobs }: { jobs: Job[] }) {
  return (
    <Card>
      <ol className="divide-y" aria-label="Processing steps">
        {STEPS.map(({ type, label }) => {
          const job = jobs.find((j) => j.type === type);
          const state = job?.status ?? "waiting";
          const retrying = state === "queued" && (job?.attempts ?? 0) > 0;
          const detail =
            state === "running" ? `${job?.stage ?? "Starting"}${job?.progress != null ? ` (${job.progress}%)` : ""}`
            : retrying ? `Retrying soon. Last problem: ${job?.error_message}`
            : state === "queued" ? "Waiting for its turn"
            : state === "succeeded" ? "Done"
            : state === "failed" ? "Failed"
            : "Not started";
          return (
            <li key={type} className="flex gap-3 px-4 py-4 sm:px-5">
              <span className="mt-0.5" aria-hidden="true">
                {state === "succeeded" ? <Check className="size-5 text-success" />
                  : state === "running" ? <LoaderCircle className="size-5 animate-spin text-accent" />
                  : state === "failed" ? <X className="size-5 text-destructive" />
                  : <CircleDashed className="size-5 text-muted-foreground" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{label}</p>
                <p className="text-sm text-muted-foreground">{detail}</p>
                {state === "running" && <Progress value={job?.progress ?? null} label={label} className="mt-2" />}
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
