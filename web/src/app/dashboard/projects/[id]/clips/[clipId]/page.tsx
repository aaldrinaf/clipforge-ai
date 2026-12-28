import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { cuesSchema, segmentSchema } from "@clipforge/shared";
import { AutoRefresh } from "@/components/auto-refresh";
import { requireUser } from "@/lib/supabase/server";
import { ClipEditor } from "./clip-editor";
import { Exports } from "./exports";

export const metadata: Metadata = { title: "Edit clip" };

/** How far the start and end can move before the page needs more transcript. */
const MARGIN_MS = 180_000;

export default async function ClipPage({ params }: PageProps<"/dashboard/projects/[id]/clips/[clipId]">) {
  const { id, clipId } = await params;
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(clipId).success) notFound();
  const { supabase } = await requireUser();
  const { data: clip, error } = await supabase
    .from("clips")
    .select(
      `id, title, hook, description, hashtags, start_ms, end_ms, subtitles(cues),
       projects(title, transcripts(id), source_videos(storage_path, duration_ms, width, height)),
       exports(id, status, created_at, duration_ms, size_bytes, settings, subtitle_path,
               job:processing_jobs(status, stage, progress, error_message))`,
    )
    .eq("id", clipId).eq("project_id", id)
    .order("created_at", { referencedTable: "exports", ascending: false })
    .maybeSingle();
  if (error) throw new Error("Clip couldn't be loaded");
  const source = clip?.projects?.source_videos;
  const transcript = clip?.projects?.transcripts;
  if (!clip || !source?.duration_ms || !transcript) notFound();

  const [{ data: rows }, { data: link }] = await Promise.all([
    supabase.from("transcript_segments").select("start_ms, end_ms, text, words")
      .eq("transcript_id", transcript.id)
      .gt("end_ms", clip.start_ms - MARGIN_MS).lt("start_ms", clip.end_ms + MARGIN_MS).order("idx"),
    supabase.storage.from("sources").createSignedUrl(source.storage_path, 6 * 3600),
  ]);

  const active = clip.exports.some((e) => e.status === "queued" || e.status === "rendering");
  return (
    <>
      <AutoRefresh active={active} everyMs={2000} />
      <Link href={`/dashboard/projects/${id}`} className="text-sm text-muted-foreground underline-offset-4 hover:underline">
        {clip.projects?.title}
      </Link>
      <h1 className="mt-2 mb-6 text-2xl font-semibold tracking-tight">Edit clip</h1>
      <ClipEditor
        clip={{
          id: clip.id, title: clip.title, hook: clip.hook, description: clip.description, hashtags: clip.hashtags,
          startMs: clip.start_ms, endMs: clip.end_ms, cues: cuesSchema.catch([]).parse(clip.subtitles?.cues ?? []),
        }}
        segments={z.array(segmentSchema).parse((rows ?? []).map((r) => ({ startMs: r.start_ms, endMs: r.end_ms, text: r.text, words: r.words })))}
        source={{ url: link?.signedUrl ?? null, durationMs: source.duration_ms, wide: (source.width ?? 0) * 16 > (source.height ?? 0) * 9 }}
        rendering={active}
      />
      <Exports exports={clip.exports} />
    </>
  );
}
