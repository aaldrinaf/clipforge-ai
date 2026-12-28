import { Download } from "lucide-react";
import { formatBytes, formatTime, type RenderSettings } from "@clipforge/shared";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { ExportRow } from "@/lib/projects";

const LOOKS = { bold: "bold captions", highlight: "word highlight captions", clean: "clean captions", none: "no captions" };

function describe(settings: ExportRow["settings"]) {
  const s = settings as unknown as RenderSettings;
  return `${formatTime(s.startMs)} to ${formatTime(s.endMs)}, ${s.layout === "crop" ? "filled frame" : "whole picture"}, ${LOOKS[s.captionStyle]}`;
}

export function Exports({ exports }: { exports: ExportRow[] }) {
  return (
    <section aria-labelledby="renders" className="mt-12 border-t pt-8">
      <h2 id="renders" className="mb-4 text-lg font-semibold">Renders</h2>
      {exports.length === 0 && <p className="text-muted-foreground">Nothing rendered yet. Finished MP4s stay here for you to download.</p>}
      <ul className="grid gap-4 lg:grid-cols-2">
        {exports.map((e) => (
          <li key={e.id}>
            <Card className="flex gap-4 p-4">
              {e.status === "completed" && (
                <video
                  src={`/api/exports/${e.id}/download?inline`} controls playsInline preload="metadata" aria-label="Rendered clip"
                  className="aspect-[9/16] w-32 shrink-0 rounded-md bg-black"
                />
              )}
              <div className="grid min-w-0 flex-1 content-start gap-3">
                <p className="text-sm text-muted-foreground">{describe(e.settings)}</p>
                {(e.status === "queued" || e.status === "rendering") && (
                  <>
                    <p role="status" className="font-medium">
                      {e.job?.stage ?? (e.status === "queued" ? "Waiting for its turn" : "Starting")}
                      {e.job?.progress != null && ` (${e.job.progress}%)`}
                    </p>
                    {e.status === "rendering" && <Progress value={e.job?.progress ?? null} label="Render progress" />}
                  </>
                )}
                {e.status === "failed" && <Alert>{e.job?.error_message ?? "This render failed."} Your credit was returned.</Alert>}
                {e.status === "completed" && (
                  <>
                    <p className="font-mono text-sm">1080×1920, {formatTime(e.duration_ms ?? 0)}, {formatBytes(e.size_bytes ?? 0)}</p>
                    <div className="flex flex-wrap gap-2">
                      <a href={`/api/exports/${e.id}/download`} className={buttonVariants({ size: "sm" })}><Download aria-hidden="true" />Download MP4</a>
                      {e.subtitle_path && (
                        <a href={`/api/exports/${e.id}/download?type=srt`} className={buttonVariants({ size: "sm", variant: "secondary" })}>Subtitles (SRT)</a>
                      )}
                    </div>
                  </>
                )}
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
