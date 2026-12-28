import type { Segment, Word } from "@clipforge/shared";

/** Joins subword tokens into words. A token that starts with a space begins a new word. */
export function tokensToWords(tokens: string[], timestamps: number[], durations: number[], offsetMs: number): Word[] {
  const words: Word[] = [];
  tokens.forEach((token, i) => {
    const startMs = offsetMs + Math.round((timestamps[i] ?? 0) * 1000);
    const endMs = startMs + Math.max(40, Math.round((durations[i] ?? 0) * 1000));
    const text = token.replaceAll("▁", " ");
    const last = words.at(-1);
    if (text.startsWith(" ") || !last) {
      words.push({ text: text.trim(), startMs, endMs });
    } else {
      last.text += text.trimEnd();
      // Punctuation takes model time but isn't spoken, so it doesn't extend the word.
      if (/[\p{L}\p{N}]/u.test(text)) last.endMs = Math.max(last.endMs, endMs);
    }
  });
  return words.filter((w) => w.text !== "");
}

const MAX_SENTENCE_MS = 20_000;
const LONG_PAUSE_MS = 1_200;

/** Groups words into sentence-like lines and makes sure times only move forward. */
export function wordsToSegments(words: Word[], durationMs: number): Segment[] {
  const segments: Segment[] = [];
  let line: Word[] = [];
  let clock = 0;
  const flush = () => {
    if (line.length) {
      segments.push({
        startMs: line[0]!.startMs,
        endMs: line.at(-1)!.endMs,
        text: line.map((w) => w.text).join(" "),
        words: line,
      });
    }
    line = [];
  };
  for (const w of words) {
    const startMs = Math.max(clock, w.startMs);
    const endMs = Math.min(durationMs, Math.max(startMs + 1, w.endMs));
    if (endMs <= startMs) continue;
    const prev = line.at(-1);
    if (prev && (startMs - prev.endMs > LONG_PAUSE_MS || endMs - line[0]!.startMs > MAX_SENTENCE_MS)) flush();
    line.push({ text: w.text, startMs, endMs });
    clock = endMs;
    if (/[.!?…]["')\]]?$/.test(w.text)) flush();
  }
  flush();
  return segments;
}
