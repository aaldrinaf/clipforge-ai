"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  editCueText, formatTime, MAX_CLIP_MS, MIN_CLIP_MS, parseTime, recutCues, RENDER_CREDITS,
  type CaptionStyle, type Cue, type Layout, type Segment,
} from "@clipforge/shared";
import { requestExport, saveClip } from "@/app/dashboard/actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { Preview } from "./preview";

interface Clip {
  id: string;
  title: string;
  hook: string;
  description: string;
  hashtags: string[];
  startMs: number;
  endMs: number;
  cues: Cue[];
}

interface Props {
  clip: Clip;
  segments: Segment[];
  source: { url: string | null; durationMs: number; wide: boolean };
  rendering: boolean;
}

const CAPTIONS: { value: CaptionStyle; label: string }[] = [
  { value: "bold", label: "Bold" },
  { value: "highlight", label: "Word highlight" },
  { value: "clean", label: "Clean" },
  { value: "none", label: "None" },
];
const LAYOUT_OPTIONS: { value: Layout; label: string }[] = [
  { value: "crop", label: "Fill the frame" },
  { value: "fit", label: "Whole picture" },
];

function Choice<T extends string>({ name, legend, options, value, onChange }: {
  name: string; legend: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o.value}
            className={cn(
              "rounded-md border border-input px-3 py-1.5 text-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
              value === o.value ? "border-primary bg-primary/15 text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="sr-only" />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function TimeField({ id, label, ms, onCommit, onUsePlayhead }: {
  id: string; label: string; ms: number; onCommit: (ms: number) => void; onUsePlayhead: () => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const invalid = draft !== null && parseTime(draft) === null;
  const commit = () => {
    const next = draft === null ? null : parseTime(draft);
    if (next !== null) onCommit(next);
    setDraft(null);
  };
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <div className="flex gap-1">
        <Button variant="secondary" className="px-2.5" aria-label={`${label} half a second earlier`} onClick={() => onCommit(ms - 500)}>−</Button>
        <Input
          id={id} inputMode="decimal" className="min-w-0 text-center font-mono" value={draft ?? formatTime(ms, true)} aria-invalid={invalid}
          onChange={(e) => setDraft(e.target.value)} onBlur={commit}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } }}
        />
        <Button variant="secondary" className="px-2.5" aria-label={`${label} half a second later`} onClick={() => onCommit(ms + 500)}>+</Button>
      </div>
      <button type="button" onClick={onUsePlayhead} className="justify-self-start text-sm text-muted-foreground underline-offset-4 hover:underline">
        Use current position
      </button>
    </div>
  );
}

export function ClipEditor({ clip, segments, source, rendering }: Props) {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  // Page refreshes sign a new link each time. Keep the first so the video doesn't reload.
  const [url] = useState(source.url);
  const [edit, setEdit] = useState(clip);
  const [tags, setTags] = useState(clip.hashtags.join(" "));
  const [saved, setSaved] = useState({ clip, tags: clip.hashtags.join(" ") });
  const [layout, setLayout] = useState<Layout>("crop");
  const [cropX, setCropX] = useState(0.5);
  const [captionStyle, setCaptionStyle] = useState<CaptionStyle>("bold");
  const [nowMs, setNowMs] = useState(clip.startMs);
  const [playing, setPlaying] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [timingError, setTimingError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const dirty = edit !== saved.clip || tags !== saved.tags;
  const visible = useMemo(
    () => edit.cues.map((cue, index) => ({ cue, index })).filter(({ cue }) => cue.startMs < edit.endMs && cue.endMs > edit.startMs),
    [edit],
  );

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const change = (patch: Partial<Clip>) => {
    setMessage(null);
    setEdit((c) => ({ ...c, ...patch }));
  };

  function moveRange(startMs: number, endMs: number) {
    startMs = Math.max(0, Math.round(startMs));
    endMs = Math.min(source.durationMs, Math.round(endMs));
    if (endMs - startMs < MIN_CLIP_MS || endMs - startMs > MAX_CLIP_MS) {
      return setTimingError(`A clip can be ${MIN_CLIP_MS / 1000} to ${MAX_CLIP_MS / 1000} seconds long, so the time wasn't changed.`);
    }
    setTimingError(null);
    change({ startMs, endMs, cues: recutCues(edit.cues, segments, startMs, endMs) });
  }

  async function save(): Promise<boolean> {
    if (!dirty) return true;
    const snapshot = { clip: edit, tags };
    const hashtags = tags.split(/[\s,]+/).filter(Boolean).map((t) => (t.startsWith("#") ? t : `#${t}`));
    const { id, ...fields } = edit;
    const result = await saveClip({ clipId: id, ...fields, hashtags });
    if (result.ok) setSaved(snapshot);
    else setMessage({ tone: "error", text: result.error });
    return result.ok;
  }

  const onSave = () => start(async () => {
    if (await save()) setMessage({ tone: "success", text: "Changes saved." });
  });

  const onRender = () => start(async () => {
    const requestId = crypto.randomUUID();
    if (!(await save())) return;
    const result = await requestExport({ clipId: edit.id, requestId, layout, cropX, captionStyle });
    setMessage(result.ok
      ? { tone: "success", text: "Render started. It shows up under Renders below." }
      : { tone: "error", text: result.error });
    router.refresh();
  });

  const seek = (ms: number) => {
    if (video.current) video.current.currentTime = ms / 1000;
  };
  const onTime = useCallback((ms: number) => setNowMs(ms), []);

  return (
    <div className="grid gap-8 md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] lg:gap-12">
      <div className="self-start md:sticky md:top-6">
        <Preview
          video={video} url={url} startMs={edit.startMs} endMs={edit.endMs} nowMs={nowMs} playing={playing} cues={edit.cues}
          layout={layout} cropX={cropX} captionStyle={captionStyle} onSeek={seek} onTime={onTime} onPlaying={setPlaying}
        />
      </div>

      <div className="grid content-start gap-8">
        <section aria-label="Look" className="grid gap-5">
          <Choice name="layout" legend="Framing" options={LAYOUT_OPTIONS} value={layout} onChange={setLayout} />
          {layout === "crop" && source.wide && (
            <Field id="crop" label="Which part to show">
              <input
                id="crop" type="range" min={0} max={1} step={0.01} value={cropX} className="w-full max-w-sm"
                aria-valuetext={cropX < 0.4 ? "Left" : cropX > 0.6 ? "Right" : "Center"} onChange={(e) => setCropX(Number(e.target.value))}
              />
            </Field>
          )}
          <Choice name="captions" legend="Captions" options={CAPTIONS} value={captionStyle} onChange={setCaptionStyle} />
        </section>

        <section aria-labelledby="timing">
          <h2 id="timing" className="mb-3 text-lg font-semibold">
            Timing <span className="ml-1 font-mono text-sm font-normal text-muted-foreground">{((edit.endMs - edit.startMs) / 1000).toFixed(1)}s</span>
          </h2>
          <div className="grid max-w-md grid-cols-2 gap-4">
            <TimeField id="start" label="Start" ms={edit.startMs} onCommit={(ms) => moveRange(ms, edit.endMs)} onUsePlayhead={() => moveRange(nowMs, edit.endMs)} />
            <TimeField id="end" label="End" ms={edit.endMs} onCommit={(ms) => moveRange(edit.startMs, ms)} onUsePlayhead={() => moveRange(edit.startMs, nowMs)} />
          </div>
          {timingError && <Alert className="mt-3 max-w-md">{timingError}</Alert>}
        </section>

        <section aria-labelledby="captions">
          <h2 id="captions" className="text-lg font-semibold">Caption text</h2>
          <p className="mt-1 mb-3 text-sm text-muted-foreground">Fix any words the transcript got wrong. Clear a line to hide it.</p>
          <ul className="max-h-80 overflow-y-auto rounded-lg border bg-card">
            {visible.map(({ cue, index }) => (
              <li key={cue.startMs} className={cn("flex items-center gap-2 border-b px-3 py-1 last:border-b-0", nowMs >= cue.startMs && nowMs < cue.endMs && "bg-raised")}>
                <button
                  type="button" className="w-14 shrink-0 rounded text-left font-mono text-sm text-muted-foreground hover:text-foreground"
                  aria-label={`Go to ${formatTime(cue.startMs)}`}
                  onClick={() => seek(cue.startMs + 10)}
                >
                  {formatTime(cue.startMs)}
                </button>
                <input
                  value={cue.text} maxLength={200} aria-label={`Caption at ${formatTime(cue.startMs)}`}
                  className="h-9 min-w-0 flex-1 rounded bg-transparent px-2 text-sm"
                  onChange={(e) => change({ cues: edit.cues.map((c, i) => (i === index ? editCueText(c, e.target.value) : c)) })}
                />
              </li>
            ))}
            {visible.length === 0 && <li className="p-4 text-sm text-muted-foreground">Nobody speaks in this part.</li>}
          </ul>
        </section>

        <section aria-labelledby="post" className="grid gap-4">
          <h2 id="post" className="text-lg font-semibold">Post text</h2>
          <Field id="title" label="Title"><Input id="title" value={edit.title} maxLength={120} onChange={(e) => change({ title: e.target.value })} /></Field>
          <Field id="hook" label="Hook"><Input id="hook" value={edit.hook} maxLength={200} onChange={(e) => change({ hook: e.target.value })} /></Field>
          <Field id="description" label="Description">
            <Textarea id="description" value={edit.description} maxLength={2000} rows={3} onChange={(e) => change({ description: e.target.value })} />
          </Field>
          <Field id="hashtags" label="Hashtags">
            <Input id="hashtags" value={tags} onChange={(e) => { setMessage(null); setTags(e.target.value); }} />
          </Field>
        </section>

        <div className="grid gap-3 border-t pt-6">
          {message && <Alert tone={message.tone}>{message.text}</Alert>}
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={onRender} disabled={busy || rendering}>
              {rendering ? "Rendering…" : `Render MP4 (${RENDER_CREDITS} credit)`}
            </Button>
            <Button variant="secondary" onClick={onSave} disabled={busy || !dirty}>{busy ? "Working…" : "Save changes"}</Button>
          </div>
          <p className="text-sm text-muted-foreground">Rendering saves your changes first.</p>
        </div>
      </div>
    </div>
  );
}
