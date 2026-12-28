import type { Database } from "@clipforge/shared";

type Tables = Database["public"]["Tables"];
export type Job = Pick<Tables["processing_jobs"]["Row"], "id" | "type" | "status" | "stage" | "progress" | "attempts" | "error_code" | "error_message">;
export type ProjectStatus = Tables["projects"]["Row"]["status"];
export type ExportRow = Pick<
  Tables["exports"]["Row"],
  "id" | "status" | "created_at" | "duration_ms" | "size_bytes" | "settings" | "subtitle_path"
> & { job: Pick<Job, "status" | "stage" | "progress" | "error_message"> | null };

export const STATUS: Record<ProjectStatus, { label: string; tone: "neutral" | "active" | "success" | "danger" }> = {
  awaiting_upload: { label: "Upload not finished", tone: "neutral" },
  processing: { label: "Processing", tone: "active" },
  ready: { label: "Ready", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
};
