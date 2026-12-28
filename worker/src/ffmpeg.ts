import { spawn } from "node:child_process";
import { cp } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { OUTPUT_HEIGHT, OUTPUT_WIDTH, type RenderSettings } from "@clipforge/shared";
import { JobError } from "./errors.ts";

const FONTS = fileURLToPath(new URL("../assets/fonts", import.meta.url));

/**
 * Uploads are untrusted: only read local files, and only real MP4/MOV/MKV/WebM
 * containers. Without this, a playlist renamed to .mp4 could make FFmpeg open
 * other files or URLs.
 */
const SAFE_INPUT = ["-protocol_whitelist", "file", "-format_whitelist", "mov,mp4,matroska,webm"];

interface RunOptions {
  signal?: AbortSignal;
  cwd?: string;
  onLine?: (line: string) => void;
}

function run(command: string, args: string[], { signal, cwd, onLine }: RunOptions = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, signal, killSignal: "SIGKILL", stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    let pending = "";
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      if (!onLine) return void (out += chunk);
      const lines = (pending + chunk).split("\n");
      pending = lines.pop() ?? "";
      lines.forEach(onLine);
    });
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => (err = (err + chunk).slice(-4000)));
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0 ? resolve(out) : reject(new Error(`${command} exited with ${code}: ${err.trim()}`)),
    );
  });
}

export interface MediaInfo {
  durationMs: number;
  width: number;
  height: number;
  fps: number;
  videoCodec: string;
  audioCodec: string | null;
}

interface ProbeStream {
  codec_type?: string;
  codec_name?: string;
  width?: number;
  height?: number;
  avg_frame_rate?: string;
  r_frame_rate?: string;
  disposition?: { attached_pic?: number };
  side_data_list?: { rotation?: number }[];
}

const rate = (r?: string) => {
  const [n, d] = (r ?? "").split("/").map(Number);
  return n && d ? n / d : 0;
};

/** Measures a local media file. Throws a user-facing JobError when it isn't a usable video. */
export async function probe(path: string, signal?: AbortSignal): Promise<MediaInfo> {
  let data: { streams?: ProbeStream[]; format?: { duration?: string } };
  try {
    data = JSON.parse(
      await run("ffprobe", ["-v", "error", ...SAFE_INPUT, "-of", "json", "-show_format", "-show_streams", path], { signal }),
    );
  } catch (cause) {
    if (signal?.aborted || (cause as NodeJS.ErrnoException).code === "ENOENT") throw cause;
    throw new JobError("unreadable_video", "This file isn't a readable MP4, MOV, WebM or MKV video.", { cause });
  }
  const video = data.streams?.find((s) => s.codec_type === "video" && !s.disposition?.attached_pic);
  if (!video?.width || !video.height) throw new JobError("no_video", "This file has no video track.");
  const audio = data.streams?.find((s) => s.codec_type === "audio");

  let durationMs = Math.floor(Number(data.format?.duration) * 1000);
  // Browser recordings often have no duration in the header, so read through the packets.
  if (!(durationMs > 0)) {
    await run("ffmpeg", ["-v", "error", "-nostdin", ...SAFE_INPUT, "-i", path, "-map", "0:V:0", "-c", "copy",
      "-f", "null", "-progress", "pipe:1", "-"], {
      signal,
      onLine: (l) => {
        const us = /^out_time_us=(\d+)/.exec(l);
        if (us) durationMs = Math.floor(Number(us[1]) / 1000);
      },
    });
  }
  if (!(durationMs > 0)) throw new JobError("unreadable_video", "The length of this video can't be read.");

  // Phones store portrait video sideways plus a rotation flag. FFmpeg applies it when decoding.
  const rotation = video.side_data_list?.find((s) => s.rotation !== undefined)?.rotation ?? 0;
  const sideways = Math.abs(rotation) % 180 === 90;
  return {
    durationMs,
    width: sideways ? video.height : video.width,
    height: sideways ? video.width : video.height,
    fps: rate(video.avg_frame_rate) || rate(video.r_frame_rate) || 30,
    videoCodec: video.codec_name ?? "unknown",
    audioCodec: audio?.codec_name ?? null,
  };
}

/** Writes 16 kHz mono 16-bit PCM, which is what speech models expect. */
export async function extractSpeechAudio(input: string, output: string, signal?: AbortSignal) {
  await run("ffmpeg", ["-v", "error", "-nostdin", "-y", ...SAFE_INPUT, "-i", input, "-map", "0:a:0",
    // Keep audio aligned with the video when the track starts late or has gaps.
    "-af", "aresample=async=1:first_pts=0", "-ac", "1", "-ar", "16000", "-f", "s16le", output], { signal });
}

export function videoFilter(settings: Pick<RenderSettings, "layout" | "cropX">, fps: number, captions: boolean): string {
  const size = `${OUTPUT_WIDTH}:${OUTPUT_HEIGHT}`;
  const square = "scale=trunc(iw*sar/2)*2:ih,setsar=1";
  const frame =
    settings.layout === "crop"
      ? `[0:V:0]${square},scale=${size}:force_original_aspect_ratio=increase:flags=lanczos,` +
        `crop=${size}:(iw-ow)*${settings.cropX.toFixed(4)}:(ih-oh)/2`
      : `[0:V:0]${square},split[a][b];` +
        `[a]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,boxblur=12:2,eq=brightness=-0.12,scale=${size}[bg];` +
        `[b]scale=${size}:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos[fg];` +
        `[bg][fg]overlay=(W-w)/2:(H-h)/2`;
  const outFps = Math.min(60, Math.max(1, fps));
  return `${frame},fps=${outFps.toFixed(3)}${captions ? ",ass=captions.ass:fontsdir=fonts" : ""},format=yuv420p[v]`;
}

export interface RenderInput {
  source: string;
  /** Working folder. captions.ass must already be in it when captions is true. */
  dir: string;
  settings: RenderSettings;
  fps: number;
  captions: boolean;
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
}

/** Renders one vertical MP4 and returns its path. */
export async function renderClip(input: RenderInput): Promise<string> {
  const { settings, dir } = input;
  const durationMs = settings.endMs - settings.startMs;
  const output = join(dir, "clip.mp4");
  if (input.captions) await cp(FONTS, join(dir, "fonts"), { recursive: true });
  await run("ffmpeg", [
    "-v", "error", "-nostdin", "-y", ...SAFE_INPUT,
    "-ss", (settings.startMs / 1000).toFixed(3), "-t", (durationMs / 1000).toFixed(3), "-i", input.source,
    "-filter_complex", videoFilter(settings, input.fps, input.captions),
    "-map", "[v]", "-map", "0:a:0?",
    "-c:v", "libx264", "-preset", "fast", "-crf", "20", "-maxrate", "8M", "-bufsize", "16M", "-profile:v", "high",
    "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2",
    "-t", (durationMs / 1000).toFixed(3), "-map_metadata", "-1", "-movflags", "+faststart",
    "-progress", "pipe:1", output,
  ], {
    cwd: dir,
    signal: input.signal,
    onLine: (line) => {
      const us = /^out_time_us=(\d+)/.exec(line);
      if (us) input.onProgress?.(Math.min(99, Math.floor(Number(us[1]) / 10 / durationMs)));
    },
  });
  return output;
}

/** Checks that a finished render is what was asked for before anyone is told it's done. */
export async function verifyRender(path: string, expectedMs: number, expectAudio: boolean, signal?: AbortSignal): Promise<MediaInfo> {
  const info = await probe(path, signal);
  const problems = [
    (info.width !== OUTPUT_WIDTH || info.height !== OUTPUT_HEIGHT) && `size ${info.width}x${info.height}`,
    Math.abs(info.durationMs - expectedMs) > 500 && `duration ${info.durationMs}, expected ${expectedMs}`,
    info.videoCodec !== "h264" && `codec ${info.videoCodec}`,
    expectAudio && !info.audioCodec && "no audio",
  ].filter(Boolean);
  if (problems.length) {
    throw new JobError("render_check_failed", "The rendered clip didn't pass its quality check.", {
      retryable: true,
      cause: new Error(problems.join("; ")),
    });
  }
  return info;
}
