import { z } from "zod";
import { MAX_CLIP_MS, MAX_UPLOAD_BYTES, MIN_CLIP_MS } from "./limits.ts";

const ms = z.number().int().nonnegative();

export const wordSchema = z.object({ text: z.string().min(1).max(200), startMs: ms, endMs: ms });
export type Word = z.infer<typeof wordSchema>;

export const segmentSchema = z.object({
  startMs: ms,
  endMs: ms,
  text: z.string().min(1),
  words: z.array(wordSchema),
});
export type Segment = z.infer<typeof segmentSchema>;

/** One caption on screen. Times are positions in the source video. */
export const cueSchema = z
  .object({
    startMs: ms,
    endMs: ms,
    text: z.string().max(200),
    /** Present only while the text still matches the timed transcript words. */
    words: z.array(wordSchema).max(40).optional(),
  })
  .refine((c) => c.endMs > c.startMs, "A caption must end after it starts");
export type Cue = z.infer<typeof cueSchema>;
export const cuesSchema = z.array(cueSchema).max(1000);

export const LAYOUTS = ["crop", "fit"] as const;
export const CAPTION_STYLES = ["bold", "highlight", "clean", "none"] as const;
export type Layout = (typeof LAYOUTS)[number];
export type CaptionStyle = (typeof CAPTION_STYLES)[number];

const clipRange = { startMs: ms, endMs: ms };
const validRange = (c: { startMs: number; endMs: number }) =>
  c.endMs - c.startMs >= MIN_CLIP_MS && c.endMs - c.startMs <= MAX_CLIP_MS;
const rangeMessage = `Clips must be between ${MIN_CLIP_MS / 1000} and ${MAX_CLIP_MS / 1000} seconds long`;

export const renderSettingsSchema = z
  .object({
    ...clipRange,
    layout: z.enum(LAYOUTS),
    cropX: z.number().min(0).max(1),
    captionStyle: z.enum(CAPTION_STYLES),
    cues: cuesSchema,
  })
  .refine(validRange, rangeMessage);
export type RenderSettings = z.infer<typeof renderSettingsSchema>;

export const clipEditSchema = z
  .object({
    clipId: z.uuid(),
    ...clipRange,
    title: z.string().trim().min(1, "Add a title").max(120),
    hook: z.string().trim().max(200),
    description: z.string().trim().max(2000),
    hashtags: z.array(z.string().regex(/^#[\p{L}\p{N}_]{1,50}$/u, "Hashtags can only use letters, numbers and _")).max(15),
    cues: cuesSchema,
  })
  .refine(validRange, rangeMessage);
export type ClipEdit = z.infer<typeof clipEditSchema>;

export const newProjectSchema = z.object({
  title: z.string().trim().min(1, "Give the project a title").max(120),
  filename: z.string().min(1).max(255),
  mimeType: z.enum(["video/mp4", "video/quicktime", "video/webm", "video/x-matroska"]),
  sizeBytes: z.number().int().positive("This file is empty").max(MAX_UPLOAD_BYTES, "The file is larger than 2 GB"),
});
export type NewProject = z.infer<typeof newProjectSchema>;
