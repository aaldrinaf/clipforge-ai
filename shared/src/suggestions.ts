import { z } from "zod";
import { MAX_CLIP_MS, MAX_SUGGESTIONS, MIN_CLIP_MS, SUGGEST_MAX_MS, SUGGEST_MIN_MS } from "./limits.ts";
import type { Segment } from "./schemas.ts";

/**
 * What a language model returns. It picks transcript lines by number instead of
 * writing timestamps, so times always come from the transcript itself.
 */
export const rawSuggestionSchema = z.object({
  startLine: z.number(),
  endLine: z.number(),
  quote: z.string(),
  title: z.string(),
  hook: z.string(),
  description: z.string(),
  hashtags: z.array(z.string()),
  rationale: z.string(),
});
export type RawSuggestion = z.infer<typeof rawSuggestionSchema>;
export const rawSuggestionsSchema = z.object({ clips: z.array(rawSuggestionSchema) });

export interface ClipSuggestion {
  startMs: number;
  endMs: number;
  title: string;
  hook: string;
  description: string;
  hashtags: string[];
  rationale: string;
}

export interface SuggestionResult {
  clips: ClipSuggestion[];
  rejected: { index: number; reason: string }[];
}

const normalize = (s: string) => (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(" ");
const clean = (s: string, max: number) => {
  const text = s.replace(/\s+/g, " ").trim();
  return text.length <= max ? text : text.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
};

export function cleanHashtags(tags: string[]): string[] {
  const seen = new Map<string, string>();
  for (const tag of tags) {
    const body = tag.replace(/[^\p{L}\p{N}_]/gu, "").slice(0, 50);
    if (body && !seen.has(body.toLowerCase())) seen.set(body.toLowerCase(), `#${body}`);
  }
  return [...seen.values()].slice(0, 8);
}

/**
 * Turns untrusted model output into clips that are safe to store. Anything that
 * doesn't point at real transcript lines, or quotes words nobody said, is dropped.
 */
export function validateSuggestions(raw: unknown, segments: Segment[], durationMs: number): SuggestionResult {
  const parsed = z.object({ clips: z.array(z.unknown()) }).safeParse(raw);
  if (!parsed.success) return { clips: [], rejected: [{ index: -1, reason: "not a list of clips" }] };

  const result: SuggestionResult = { clips: [], rejected: [] };
  parsed.data.clips.forEach((item, index) => {
    const reject = (reason: string) => void result.rejected.push({ index, reason });
    if (result.clips.length >= MAX_SUGGESTIONS) return reject("too many clips");

    const s = rawSuggestionSchema.safeParse(item);
    if (!s.success) return reject("missing or invalid fields");
    const { startLine, endLine } = s.data;
    const first = segments[startLine];
    const last = segments[endLine];
    if (!first || !last || endLine < startLine) return reject("lines are not in the transcript");

    const startMs = Math.max(0, first.startMs);
    const endMs = Math.min(durationMs, last.endMs);
    if (startMs >= durationMs) return reject("starts after the video ends");
    if (endMs - startMs < MIN_CLIP_MS) return reject("too short");
    if (endMs - startMs > MAX_CLIP_MS) return reject("too long");

    const spoken = normalize(segments.slice(startLine, endLine + 1).map((x) => x.text).join(" "));
    const quote = normalize(s.data.quote);
    if (!quote || !` ${spoken} `.includes(` ${quote} `)) return reject("quote is not in the selected lines");

    const overlaps = result.clips.some((c) => {
      const shared = Math.min(c.endMs, endMs) - Math.max(c.startMs, startMs);
      return shared > 0.5 * Math.min(c.endMs - c.startMs, endMs - startMs);
    });
    if (overlaps) return reject("overlaps an earlier clip");

    const title = clean(s.data.title, 100);
    if (!title) return reject("no title");
    result.clips.push({
      startMs,
      endMs,
      title,
      hook: clean(s.data.hook, 150),
      description: clean(s.data.description, 1000),
      hashtags: cleanHashtags(s.data.hashtags),
      rationale: clean(s.data.rationale, 600),
    });
  });
  return result;
}

const STOPWORDS = new Set(
  ("the and that this with have from they will what your when were been there their about would could should which " +
    "just like know because into than then them some more also only over very much here where after before being those " +
    "these does doing dont cant want going really thing things make made every back most many such even well said says " +
    "nobody never each other first").split(" "),
);
const CONTINUES = /^(and|but|so|then|because|or|also|he|she|it|they|that|this|these|those|which)\b/i;
const SIGNALS: [RegExp, string][] = [
  [/\?/, "asks a question"],
  [/\d|\b(two|three|four|five|ten|hundred|thousand|million|percent)\b/i, "gives a concrete number"],
  [/\b(mistake|wrong|never|nobody|secret|truth|surpris\w*|worst|best|biggest|only|stop|quit|lost|failed)\b/i, "makes a strong statement"],
  [/\b(story|years ago|one day|i was|i thought|i almost)\b/i, "tells a personal story"],
  [/\b(here is|here's|how to|you have to|you need|you should|advice|step|reason)\b/i, "gives practical advice"],
];

/**
 * Picks clips without a language model: whole sentences, scored by simple
 * patterns. Every word it outputs is copied from the transcript.
 */
export function suggestByRules(segments: Segment[]): RawSuggestion[] {
  const target = 35_000;
  type Candidate = { start: number; end: number; score: number; reasons: string[] };
  const candidates: Candidate[] = [];
  const total = segments.length ? segments.at(-1)!.endMs - segments[0]!.startMs : 0;
  // Leftover greetings make poor clips, so short pieces only count when the whole video is short.
  const shortest = total >= SUGGEST_MIN_MS ? SUGGEST_MIN_MS : 0;

  for (let start = 0; start < segments.length; start++) {
    const opening = segments[start]!.text;
    for (let end = start; end < segments.length; end++) {
      const length = segments[end]!.endMs - segments[start]!.startMs;
      if (length > SUGGEST_MAX_MS) break;
      if (length < shortest) continue;
      const text = segments.slice(start, end + 1).map((s) => s.text).join(" ");
      const matched = SIGNALS.filter(([re]) => re.test(text)).map(([, why]) => why);
      let score = matched.length * 2 - Math.abs(length - target) / 8_000;
      if (SIGNALS.some(([re]) => re.test(opening))) score += 2;
      if (CONTINUES.test(opening)) score -= 3;
      if (!/[.!?…]["')\]]?$/.test(segments[end]!.text)) score -= 2;
      candidates.push({ start, end, score, reasons: matched });
    }
  }

  const picked: Candidate[] = [];
  for (const c of candidates.sort((a, b) => b.score - a.score)) {
    if (picked.length >= MAX_SUGGESTIONS) break;
    if (picked.every((p) => c.end < p.start || c.start > p.end)) picked.push(c);
  }

  return picked
    .sort((a, b) => a.start - b.start)
    .map((c) => {
      const lines = segments.slice(c.start, c.end + 1).map((s) => s.text);
      const strongest =
        [...lines].sort((a, b) => signalCount(b) - signalCount(a) || a.length - b.length)[0] ?? lines[0]!;
      return {
        startLine: c.start,
        endLine: c.end,
        quote: strongest,
        title: clean(strongest.replace(/[.,;:]+$/, ""), 80),
        hook: clean(lines[0]!, 150),
        description: clean(lines.slice(0, 3).join(" "), 400),
        hashtags: keywords(lines.join(" ")),
        rationale: c.reasons.length
          ? `Complete sentences. This part ${c.reasons.join(", ")}.`
          : "Complete sentences with a clear start and end.",
      };
    });
}

const signalCount = (line: string) => SIGNALS.filter(([re]) => re.test(line)).length;

function keywords(text: string): string[] {
  const counts = new Map<string, number>();
  for (const w of text.toLowerCase().match(/\p{L}{4,}/gu) ?? []) {
    if (!STOPWORDS.has(w)) counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  return [...counts]
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, 5)
    .map(([w]) => `#${w}`);
}
