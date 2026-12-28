import { OUTPUT_HEIGHT, OUTPUT_WIDTH } from "./limits.ts";
import type { CaptionStyle, Cue, Segment, Word } from "./schemas.ts";

const MAX_CUE_CHARS = 26;
const MAX_CUE_WORDS = 5;
const MAX_GAP_MS = 700;

/** Groups timed words into short captions, breaking at pauses and sentence ends. */
export function buildCues(segments: Segment[], startMs: number, endMs: number): Cue[] {
  const words = segments
    .flatMap((s) => (s.words.length ? s.words : [{ text: s.text, startMs: s.startMs, endMs: s.endMs }]))
    .filter((w) => w.startMs < endMs && w.endMs > startMs);

  const groups: Word[][] = [];
  let current: Word[] = [];
  const flush = () => {
    if (current.length) groups.push(current);
    current = [];
  };
  for (const word of words) {
    const prev = current.at(-1);
    const chars = current.reduce((n, w) => n + w.text.length + 1, word.text.length);
    if (prev && (word.startMs - prev.endMs > MAX_GAP_MS || chars > MAX_CUE_CHARS || current.length >= MAX_CUE_WORDS)) flush();
    current.push(word);
    if (/[.!?…]["')\]]?$/.test(word.text)) flush();
  }
  flush();

  return groups.map((group, i) => {
    const start = Math.max(startMs, group[0]!.startMs);
    const naturalEnd = group.at(-1)!.endMs;
    const nextStart = groups[i + 1]?.[0]?.startMs ?? endMs;
    // Hold each caption until the next one if the pause is short, so text doesn't flicker.
    const end = nextStart - naturalEnd <= MAX_GAP_MS ? nextStart : naturalEnd + 200;
    return {
      startMs: start,
      endMs: Math.max(start + 1, Math.min(end, endMs)),
      text: group.map((w) => w.text).join(" "),
      words: group,
    };
  });
}

/**
 * Adjusts captions after the clip's start or end moved. Captions still in range keep
 * the user's edits, and newly included speech is captioned from the transcript.
 */
export function recutCues(cues: Cue[], segments: Segment[], startMs: number, endMs: number): Cue[] {
  const kept = cues.filter((c) => c.startMs < endMs && c.endMs > startMs);
  const first = kept[0];
  const last = kept.at(-1);
  if (!first || !last) return buildCues(segments, startMs, endMs);
  const words = segments.flatMap((s) => s.words);
  const missing = (keep: (w: Word) => boolean, from: number, to: number): Cue[] => {
    const part = words.filter(keep);
    return to > from && part.length ? buildCues([{ startMs: from, endMs: to, text: "", words: part }], from, to) : [];
  };
  return [
    ...missing((w) => w.endMs <= first.startMs && w.endMs > startMs, startMs, first.startMs),
    ...kept,
    ...missing((w) => w.startMs >= last.endMs && w.startMs < endMs, last.endMs, endMs),
  ];
}

/** Cues that are visible inside a range, shifted so the range starts at zero. */
export function cuesInRange(cues: Cue[], startMs: number, endMs: number): Cue[] {
  const shift = (t: number) => Math.min(Math.max(t, startMs), endMs) - startMs;
  return cues
    .filter((c) => c.startMs < endMs && c.endMs > startMs && c.text.trim() !== "")
    .map((c) => ({
      text: c.text.replace(/\s+/g, " ").trim(),
      startMs: shift(c.startMs),
      endMs: shift(c.endMs),
      words: c.words?.map((w) => ({ text: w.text, startMs: shift(w.startMs), endMs: shift(w.endMs) })),
    }))
    .sort((a, b) => a.startMs - b.startMs);
}

/** Changes a caption's text. Word timing is kept only when words still line up one to one. */
export function editCueText(cue: Cue, text: string): Cue {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  const { words, ...rest } = cue;
  if (!words || parts.length !== words.length) return { ...rest, text };
  return { ...rest, text, words: words.map((w, i) => ({ ...w, text: parts[i]! })) };
}

function clock(ms: number, separator: string, digits: 2 | 3): string {
  const unit = digits === 3 ? 1 : 10;
  const total = Math.round(ms / unit);
  const perSecond = 1000 / unit;
  const s = Math.floor(total / perSecond);
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  const hours = Math.floor(s / 3600);
  return `${digits === 3 ? pad(hours) : hours}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}${separator}${pad(total % perSecond, digits)}`;
}

/** SubRip file for cues that already start at zero. */
export function toSrt(cues: Cue[]): string {
  return cues
    .map((c, i) => `${i + 1}\n${clock(c.startMs, ",", 3)} --> ${clock(c.endMs, ",", 3)}\n${c.text.replaceAll("-->", "->")}\n`)
    .join("\n");
}

/**
 * Transcripts are untrusted. In ASS, braces and backslashes start formatting
 * commands, so they are swapped for look-alikes before text reaches FFmpeg.
 */
export function escapeAss(text: string): string {
  return text.replace(/[\r\n]+/g, " ").replaceAll("\\", "⧵").replaceAll("{", "(").replaceAll("}", ")");
}

interface StylePreset {
  font: string;
  size: number;
  color: string;
  outline: number;
  shadow: number;
  uppercase: boolean;
  /** Colour of the word being spoken. ASS colours are &HBBGGRR&. */
  active?: string;
}

const PRESETS: Record<Exclude<CaptionStyle, "none">, StylePreset> = {
  bold: { font: "Anton", size: 104, color: "&H00FFFFFF", outline: 7, shadow: 3, uppercase: true },
  highlight: { font: "Poppins ExtraBold", size: 84, color: "&H00FFFFFF", outline: 6, shadow: 2, uppercase: false, active: "&H0000D7FF&" },
  clean: { font: "Poppins SemiBold", size: 66, color: "&H00FFFFFF", outline: 3, shadow: 1, uppercase: false },
};

/** ASS subtitle file for cues that already start at zero. */
export function toAss(cues: Cue[], style: Exclude<CaptionStyle, "none">): string {
  const p = PRESETS[style];
  const show = (s: string) => escapeAss(p.uppercase ? s.toUpperCase() : s);
  const lines = cues.flatMap((c) => {
    const line = (start: number, end: number, text: string) =>
      `Dialogue: 0,${clock(start, ".", 2)},${clock(end, ".", 2)},Main,,0,0,0,,${text}`;
    if (!p.active || !c.words?.length) return [line(c.startMs, c.endMs, show(c.text))];
    return c.words.flatMap((_, i) => {
      const words = c.words!;
      const start = i === 0 ? c.startMs : words[i]!.startMs;
      const end = words[i + 1]?.startMs ?? c.endMs;
      if (end <= start) return [];
      const text = words
        .map((w, n) => (n === i ? `{\\c${p.active}}${show(w.text)}{\\r}` : show(w.text)))
        .join(" ");
      return [line(start, end, text)];
    });
  });
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${OUTPUT_WIDTH}
PlayResY: ${OUTPUT_HEIGHT}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Main,${p.font},${p.size},${p.color},${p.color},&H00000000,&H96000000,0,0,0,0,100,100,0,0,1,${p.outline},${p.shadow},2,90,90,430,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${lines.join("\n")}
`;
}
