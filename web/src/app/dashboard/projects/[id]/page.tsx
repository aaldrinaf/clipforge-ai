import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { formatTime } from "@clipforge/shared";
import { AutoRefresh } from "@/components/auto-refresh";
import { DeleteProject, RetryButton } from "@/components/project-actions";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { STATUS } from "@/lib/projects";
import { requireUser } from "@/lib/supabase/server";
import { ClipFrame } from "./clip-frame";
import { Steps } from "./steps";

export const metadata: Metadata = { title: "Project" };

export default async function ProjectPage({ params }: PageProps<"/dashboard/projects/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { supabase } = await requireUser();
  const { data: project, error } = await supabase
    .from("projects")
    .select(
      `id, title, status,
       source_videos(storage_path, duration_ms, width, height, uploaded_at),
       processing_jobs(id, type, status, stage, progress, attempts, error_code, error_message),
       transcripts(id, model),
       clips(id, title, rationale, suggested_by, start_ms, end_ms, exports(status))`,
    )
    .eq("id", id)
    .order("idx", { referencedTable: "clips" })
    .maybeSingle();
  if (error) throw new Error("Project couldn't be loaded");
  if (!project) notFound();

  const source = project.source_videos;
  const analysis = project.processing_jobs.filter((j) => j.type !== "render");
  const failed = analysis.find((j) => j.status === "failed");
  const rendering = project.clips.some((c) => c.exports.some((e) => e.status === "queued" || e.status === "rendering"));

  const [segments, link] = await Promise.all([
    project.transcripts
      ? supabase.from("transcript_segments").select("id, start_ms, text", { count: "exact" })
          .eq("transcript_id", project.transcripts.id).order("idx").limit(1000)
      : null,
    source?.uploaded_at && project.clips.length
      ? supabase.storage.from("sources").createSignedUrl(source.storage_path, 6 * 3600)
      : null,
  ]);
  const lines = segments?.data ?? [];
  const byRules = project.clips.some((c) => c.suggested_by === "rules");

  return (
    <>
      <AutoRefresh active={project.status === "processing" || rendering} />
      <Link href="/dashboard" className="text-sm text-muted-foreground underline-offset-4 hover:underline">All projects</Link>
      <div className="mt-2 mb-8 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="min-w-0 text-2xl font-semibold tracking-tight break-words">{project.title}</h1>
        <Badge tone={STATUS[project.status].tone}>{STATUS[project.status].label}</Badge>
      </div>

      {project.status === "awaiting_upload" && (
        <Alert tone="info">
          This upload was never finished. Delete it and <Link href="/dashboard/new" className="underline">upload the video again</Link>.
        </Alert>
      )}
      {(project.status === "processing" || project.status === "failed") && <Steps jobs={analysis} />}
      {project.status === "failed" && failed && (
        <div className="mt-4 grid gap-3">
          <Alert>{failed.error_message}</Alert>
          {!["unreadable_video", "no_video", "no_audio", "no_speech", "too_long"].includes(failed.error_code ?? "") && (
            <RetryButton projectId={project.id} />
          )}
        </div>
      )}

      {project.status === "ready" && (
        <section aria-labelledby="clips">
          <div className="mb-4">
            <h2 id="clips" className="text-lg font-semibold">Suggested clips</h2>
            {byRules && (
              <p className="mt-1 text-sm text-muted-foreground">
                Picked by simple rules, not AI, because no AI service is connected. Titles and descriptions are copied from the transcript.
              </p>
            )}
          </div>
          {project.clips.length === 0 ? (
            <Alert tone="info">No part of this video stood out as a clip. The transcript is below.</Alert>
          ) : (
            <ul className="grid gap-4 lg:grid-cols-2">
              {project.clips.map((clip) => {
                const done = clip.exports.filter((e) => e.status === "completed").length;
                const busy = clip.exports.some((e) => e.status === "queued" || e.status === "rendering");
                const href = `/dashboard/projects/${project.id}/clips/${clip.id}`;
                return (
                  <li key={clip.id}>
                    <Card className="flex h-full gap-4 p-4">
                      <ClipFrame src={link?.data?.signedUrl} startMs={clip.start_ms} />
                      <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
                        <p className="font-mono text-sm text-muted-foreground">
                          {formatTime(clip.start_ms)} to {formatTime(clip.end_ms)} ({Math.round((clip.end_ms - clip.start_ms) / 1000)}s)
                        </p>
                        <h3 className="leading-snug font-medium break-words">{clip.title}</h3>
                        <p className="text-sm text-muted-foreground">{clip.rationale}</p>
                        <div className="mt-auto flex flex-wrap items-center gap-3 pt-2">
                          <Link href={href} className={buttonVariants({ variant: done ? "secondary" : "default", size: "sm" })}>
                            {done ? "Open clip" : "Edit and render"}
                          </Link>
                          {busy && <Badge tone="active">Rendering</Badge>}
                          {done > 0 && <Badge tone="success">{done === 1 ? "1 MP4 ready" : `${done} MP4s ready`}</Badge>}
                        </div>
                      </div>
                    </Card>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {lines.length > 0 && (
        <section aria-labelledby="transcript" className="mt-10">
          <h2 id="transcript" className="mb-4 text-lg font-semibold">Transcript</h2>
          <Card className="max-h-[28rem] overflow-y-auto" tabIndex={0} role="region" aria-labelledby="transcript">
            <ol className="grid gap-2 p-4 sm:p-5">
              {lines.map((s) => (
                <li key={s.id} className="grid grid-cols-[4rem_1fr] gap-3">
                  <span className="pt-0.5 font-mono text-sm text-muted-foreground">{formatTime(s.start_ms)}</span>
                  <span className="max-w-prose">{s.text}</span>
                </li>
              ))}
            </ol>
          </Card>
          {(segments?.count ?? 0) > lines.length && (
            <p className="mt-2 text-sm text-muted-foreground">Showing the first {lines.length} lines of {segments?.count}.</p>
          )}
        </section>
      )}

      <div className="mt-12 max-w-md border-t pt-6"><DeleteProject projectId={project.id} /></div>
    </>
  );
}
