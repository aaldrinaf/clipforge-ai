import { buildCues, segmentSchema, validateSuggestions, type Segment } from "@clipforge/shared";
import { must, type Db } from "../database.ts";
import { JobError } from "../errors.ts";
import { log } from "../log.ts";
import type { JobContext } from "./context.ts";

const PAGE = 1000;

async function loadSegments(db: Db, projectId: string): Promise<Segment[]> {
  const transcript = must(await db.from("transcripts").select("id").eq("project_id", projectId).single());
  const segments: Segment[] = [];
  for (let from = 0; ; from += PAGE) {
    const rows = must(
      await db.from("transcript_segments").select("start_ms, end_ms, text, words")
        .eq("transcript_id", transcript.id).order("idx").range(from, from + PAGE - 1),
    );
    segments.push(...rows.map((r) => segmentSchema.parse({ startMs: r.start_ms, endMs: r.end_ms, text: r.text, words: r.words })));
    if (rows.length < PAGE) return segments;
  }
}

export async function suggestJob({ db, job, workerId, languageModel, signal, report }: JobContext) {
  report("Finding the best moments");
  const source = must(await db.from("source_videos").select("duration_ms").eq("project_id", job.project_id).single());
  const segments = await loadSegments(db, job.project_id);
  const raw = await languageModel.suggestClips(segments, signal);
  const { clips, rejected } = validateSuggestions(raw, segments, source.duration_ms ?? 0);
  if (rejected.length) log.warn("suggestions_rejected", { job: job.id, provider: languageModel.id, rejected });
  if (!clips.length && rejected.length) {
    throw new JobError("no_valid_suggestions", "The suggestions didn't match the transcript, so none were saved.", { retryable: true });
  }
  must(await db.rpc("complete_suggest", {
    p_job: job.id, p_worker: workerId, p_suggested_by: languageModel.id,
    p_clips: clips.map((c) => ({ ...c, cues: buildCues(segments, c.startMs, c.endMs) })),
  }));
}
