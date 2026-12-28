import { openAsBlob } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { cuesInRange, renderSettingsSchema, toAss, toSrt } from "@clipforge/shared";
import { must } from "../database.ts";
import { JobError } from "../errors.ts";
import { renderClip, verifyRender } from "../ffmpeg.ts";
import type { JobContext } from "./context.ts";

export async function renderJob({ db, job, workerId, sources, dir, signal, report }: JobContext) {
  const source = must(
    await db.from("source_videos").select("storage_path, size_bytes, duration_ms, fps, audio_codec")
      .eq("project_id", job.project_id).single(),
  );
  const row = must(await db.from("exports").select("id, settings").eq("job_id", job.id).single());
  const parsed = renderSettingsSchema.safeParse(row.settings);
  if (!parsed.success || parsed.data.endMs > (source.duration_ms ?? 0)) {
    throw new JobError("invalid_settings", "This clip's settings aren't valid. Save the clip and try again.", { cause: parsed.error });
  }
  const settings = parsed.data;
  const cues = cuesInRange(settings.cues, settings.startMs, settings.endMs);
  const captions = settings.captionStyle !== "none" && cues.length > 0;
  if (settings.captionStyle !== "none" && captions) {
    await writeFile(join(dir, "captions.ass"), toAss(cues, settings.captionStyle));
  }

  report("Preparing the video");
  const file = await sources.use(source, signal, (path) => {
    report("Rendering", 0);
    return renderClip({
      source: path, dir, settings, fps: Number(source.fps ?? 30), captions, signal,
      onProgress: (p) => report("Rendering", p),
    });
  });
  report("Checking the result");
  const info = await verifyRender(file, settings.endMs - settings.startMs, source.audio_codec !== null, signal);

  report("Saving");
  const base = `${job.user_id}/${job.project_id}/${row.id}`;
  const video = await openAsBlob(file, { type: "video/mp4" });
  const bucket = db.storage.from("exports");
  const uploaded: string[] = [];
  const upload = async (path: string, body: Blob, contentType: string) => {
    must(await bucket.upload(path, body, { contentType, upsert: true }));
    uploaded.push(path);
  };
  try {
    await upload(`${base}.mp4`, video, "video/mp4");
    if (cues.length) {
      await upload(`${base}.srt`, new Blob([toSrt(cues)], { type: "application/x-subrip" }), "application/x-subrip");
    }
    must(await db.rpc("complete_render", {
      p_job: job.id, p_worker: workerId, p_path: `${base}.mp4`, p_subtitle_path: cues.length ? `${base}.srt` : "",
      p_width: info.width, p_height: info.height, p_duration_ms: info.durationMs, p_size_bytes: video.size,
    }));
  } catch (e) {
    // The project may have been deleted meanwhile. Don't leave private files behind.
    const { data } = await db.from("exports").select("id").eq("id", row.id);
    if (uploaded.length && data?.length === 0) await bucket.remove(uploaded);
    throw e;
  }
}
