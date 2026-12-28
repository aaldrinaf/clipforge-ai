/** Limits shared by the browser, the server and the worker. The database enforces them too. */
export const MAX_UPLOAD_BYTES = 2 * 1024 ** 3;
export const MAX_SOURCE_MINUTES = 180;
export const MIN_CLIP_MS = 3_000;
export const MAX_CLIP_MS = 180_000;

/** Range we ask for when suggesting clips. Users can go outside it by editing. */
export const SUGGEST_MIN_MS = 12_000;
export const SUGGEST_MAX_MS = 90_000;
export const MAX_SUGGESTIONS = 8;

export const OUTPUT_WIDTH = 1080;
export const OUTPUT_HEIGHT = 1920;

export const RENDER_CREDITS = 1;

/** One credit per started minute, matching complete_probe() in the database. */
export function analysisCredits(durationMs: number): number {
  return Math.ceil(durationMs / 60_000);
}

export const ACCEPTED_VIDEO_TYPES: Record<string, string> = {
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  mkv: "video/x-matroska",
};
