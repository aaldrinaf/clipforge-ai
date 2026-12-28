import { join } from "node:path";
import { must } from "../database.ts";
import { JobError } from "../errors.ts";
import { extractSpeechAudio } from "../ffmpeg.ts";
import type { JobContext } from "./context.ts";

export async function transcribeJob({ db, job, workerId, sources, transcription, dir, signal, report }: JobContext) {
  const source = must(
    await db.from("source_videos").select("storage_path, size_bytes, duration_ms").eq("project_id", job.project_id).single(),
  );
  report("Extracting audio");
  const pcmPath = join(dir, "speech.pcm");
  await sources.use(source, signal, (path) => extractSpeechAudio(path, pcmPath, signal));

  report("Transcribing", 0);
  const result = await transcription.transcribe({ pcmPath, signal, onProgress: (p) => report("Transcribing", p) });

  // Audio can run slightly past the video. Nothing may point outside the measured length.
  const limit = source.duration_ms ?? 0;
  const segments = result.segments
    .filter((s) => s.startMs < limit)
    .map((s) => ({ ...s, endMs: Math.min(s.endMs, limit), words: s.words.filter((w) => w.endMs <= limit) }));
  if (!segments.length) throw new JobError("no_speech", "No speech was found in this video.");

  must(await db.rpc("complete_transcribe", {
    p_job: job.id, p_worker: workerId, p_provider: transcription.name, p_model: transcription.model,
    p_language: result.language ?? "", p_segments: segments,
  }));
}
