import { MAX_SOURCE_MINUTES } from "@clipforge/shared";
import { must } from "../database.ts";
import { JobError } from "../errors.ts";
import { probe } from "../ffmpeg.ts";
import type { JobContext } from "./context.ts";

export async function probeJob({ db, job, workerId, sources, signal, report }: JobContext) {
  report("Reading the video");
  const source = must(
    await db.from("source_videos").select("storage_path, size_bytes").eq("project_id", job.project_id).single(),
  );
  const info = await sources.use(source, signal, (path) => probe(path, signal));
  if (!info.audioCodec) throw new JobError("no_audio", "This video has no sound, so there is nothing to transcribe.");
  if (info.durationMs > MAX_SOURCE_MINUTES * 60_000) {
    throw new JobError("too_long", `Videos can be up to ${MAX_SOURCE_MINUTES / 60} hours long.`);
  }
  const { error } = await db.rpc("complete_probe", {
    p_job: job.id, p_worker: workerId, p_duration_ms: info.durationMs, p_width: info.width, p_height: info.height,
    p_fps: Number(info.fps.toFixed(3)), p_video_codec: info.videoCodec, p_audio_codec: info.audioCodec,
  });
  if (error?.message === "insufficient_credits") {
    throw new JobError("insufficient_credits", "You don't have enough credits for a video of this length.");
  }
  must({ data: null, error });
}
