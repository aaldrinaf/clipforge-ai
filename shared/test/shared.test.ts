import { describe, expect, it } from "vitest";
import {
  buildCues, cuesInRange, editCueText, escapeAss, formatTime, parseTime, recutCues, suggestByRules, toAss, toSrt,
  validateSuggestions, type Segment,
} from "../src/index.ts";

function transcript(lines: string[], lineMs = 5000): Segment[] {
  return lines.map((text, i) => {
    const parts = text.split(" ");
    const step = Math.floor((lineMs - 500) / parts.length);
    return {
      text, startMs: i * lineMs, endMs: i * lineMs + lineMs - 500,
      words: parts.map((w, n) => ({ text: w, startMs: i * lineMs + n * step, endMs: i * lineMs + (n + 1) * step })),
    };
  });
}
const segments = transcript([
  "Welcome to the show.", "I almost quit three years ago.", "Nobody was watching my videos.",
  "Here is what changed everything.", "I cut long talks into short clips.", "Thanks for listening.",
]);
const good = {
  startLine: 1, endLine: 3, quote: "nobody was watching", title: "I almost quit", hook: "Three years ago",
  description: "A story", hashtags: ["#creators", "short clips!", "#Creators"], rationale: "Strong story",
};

describe("validateSuggestions", () => {
  it("takes times from the transcript lines", () => {
    const { clips, rejected } = validateSuggestions({ clips: [good] }, segments, 30_000);
    expect(rejected).toEqual([]);
    expect(clips[0]).toMatchObject({ startMs: 5000, endMs: 19_500, hashtags: ["#creators", "#shortclips"] });
  });
  it.each([
    ["not an object", "hello"], ["null", null], ["no clips key", { moments: [] }], ["clips not a list", { clips: "x" }],
  ])("survives malformed output: %s", (_, raw) => {
    expect(validateSuggestions(raw, segments, 30_000).clips).toEqual([]);
  });
  it.each([
    ["line past the end", { endLine: 99 }], ["negative line", { startLine: -1 }], ["fractional line", { startLine: 1.5 }],
    ["reversed", { startLine: 3, endLine: 1 }], ["invented quote", { quote: "I made a million dollars" }],
    ["empty quote", { quote: "" }], ["partial word quote", { quote: "body was watching" }],
    ["wrong type", { startLine: "1" }], ["missing title", { title: undefined }], ["blank title", { title: "  " }],
  ])("rejects %s", (_, patch) => {
    const r = validateSuggestions({ clips: [{ ...good, ...patch }] }, segments, 30_000);
    expect(r.clips).toEqual([]);
    expect(r.rejected).toHaveLength(1);
  });
  it("never goes past the real video length", () => {
    const { clips } = validateSuggestions({ clips: [good] }, segments, 12_000);
    expect(clips[0]!.endMs).toBe(12_000);
    expect(validateSuggestions({ clips: [good] }, segments, 5_000).clips).toEqual([]);
  });
  it("keeps good clips when others are bad, and drops duplicates", () => {
    const r = validateSuggestions({ clips: [{ ...good, endLine: 99 }, good, good] }, segments, 30_000);
    expect(r.clips).toHaveLength(1);
    expect(r.rejected.map((x) => x.reason)).toEqual(["lines are not in the transcript", "overlaps an earlier clip"]);
  });
});

describe("suggestByRules", () => {
  it("only outputs text that was spoken and passes validation", () => {
    const raw = suggestByRules(segments);
    expect(raw.length).toBeGreaterThan(0);
    const spoken = segments.map((s) => s.text).join(" ");
    for (const c of raw) {
      expect(spoken).toContain(c.hook);
      expect(segments[c.endLine]!.endMs - segments[c.startLine]!.startMs).toBeGreaterThanOrEqual(12_000);
    }
    expect(suggestByRules(segments.slice(0, 1))).toHaveLength(1);
    expect(validateSuggestions({ clips: raw }, segments, 30_000).rejected).toEqual([]);
  });
  it("returns nothing for an empty transcript", () => expect(suggestByRules([])).toEqual([]));
});

describe("captions", () => {
  it("builds ordered cues that stay inside the clip", () => {
    const cues = buildCues(segments, 5000, 19_500);
    expect(cues.map((c) => c.text).join(" ")).toBe(segments.slice(1, 4).map((s) => s.text).join(" "));
    cues.forEach((c, i) => {
      expect(c.startMs).toBeGreaterThanOrEqual(cues[i - 1]?.endMs ?? 5000);
      expect(c.endMs).toBeGreaterThan(c.startMs);
      expect(c.endMs).toBeLessThanOrEqual(19_500);
    });
  });
  it("keeps edits and captions new speech when the clip gets longer or shorter", () => {
    const cues = buildCues(segments, 5000, 14_500);
    cues[0] = editCueText(cues[0]!, "EDITED");
    const longer = recutCues(cues, segments, 0, 19_500);
    expect(longer.map((c) => c.text).join(" ")).toMatch(/^Welcome to the show\. EDITED .*Here is what changed everything\.$/);
    longer.forEach((c, i) => expect(c.startMs).toBeGreaterThanOrEqual(longer[i - 1]?.endMs ?? 0));
    const shorter = recutCues(cues, segments, 10_000, 14_500);
    expect(shorter.map((c) => c.text).join(" ")).toBe("Nobody was watching my videos.");
    expect(recutCues([], segments, 0, 5000)).toEqual(buildCues(segments, 0, 5000));
  });
  it("shifts and trims cues to the clip start", () => {
    const [cue] = cuesInRange([{ startMs: 900, endMs: 2500, text: " hi  there " }, { startMs: 5000, endMs: 6000, text: "later" }], 1000, 4000);
    expect(cue).toMatchObject({ startMs: 0, endMs: 1500, text: "hi there" });
  });
  it("keeps word timing only when words still line up", () => {
    const cue = buildCues(segments, 0, 5000)[0]!;
    expect(editCueText(cue, "Welcome to our show.").words).toHaveLength(4);
    expect(editCueText(cue, "Hi").words).toBeUndefined();
  });
  it("neutralizes formatting commands in transcript text", () => {
    expect(escapeAss("{\\an8}a\\Nb\nc")).toBe("(⧵an8)a⧵Nb c");
    const ass = toAss([{ startMs: 0, endMs: 1000, text: "{\\fs900}x\nDialogue: 0" }], "clean");
    expect(ass).not.toContain("{");
    expect(ass.match(/^Dialogue:/gm)).toHaveLength(1);
  });
  it("highlights one word at a time without gaps", () => {
    const cues = cuesInRange(buildCues(segments, 0, 5000), 0, 5000);
    const lines = toAss(cues, "highlight").match(/^Dialogue:.*/gm)!;
    expect(lines).toHaveLength(4);
    for (const l of lines) expect(l.match(/\\c&H/g)).toHaveLength(1);
  });
  it("writes valid SRT times", () => {
    expect(toSrt([{ startMs: 61_005, endMs: 3_600_000, text: "a" }])).toBe("1\n00:01:01,005 --> 01:00:00,000\na\n");
  });
});

describe("times", () => {
  it("round-trips", () => {
    for (const ms of [0, 400, 59_900, 83_400, 3_723_000]) expect(parseTime(formatTime(ms, true))).toBe(ms);
  });
  it("rejects nonsense", () => {
    for (const t of ["", "abc", "1:75", "-3", "1:2:3:4"]) expect(parseTime(t)).toBeNull();
  });
});
