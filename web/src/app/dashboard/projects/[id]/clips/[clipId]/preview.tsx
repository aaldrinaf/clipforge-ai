"use client";

import { Anton, Poppins } from "next/font/google";
import { useEffect, useRef, type RefObject } from "react";
import { Pause, Play } from "lucide-react";
import { formatTime, type CaptionStyle, type Cue, type Layout } from "@clipforge/shared";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const anton = Anton({ weight: "400", subsets: ["latin", "latin-ext"], preload: false });
const poppins = Poppins({ weight: ["600", "800"], subsets: ["latin", "latin-ext"], preload: false });

// Same proportions as the ASS styles in shared/src/captions.ts, as a share of the 1080 px frame.
const STYLES: Record<Exclude<CaptionStyle, "none">, { className: string; size: number; outline: number }> = {
  bold: { className: `${anton.className} uppercase`, size: 5.56, outline: 0.65 },
  highlight: { className: `${poppins.className} font-extrabold`, size: 4.41, outline: 0.55 },
  clean: { className: `${poppins.className} font-semibold`, size: 3.47, outline: 0.28 },
};

interface Props {
  video: RefObject<HTMLVideoElement | null>;
  url: string | null;
  startMs: number;
  endMs: number;
  nowMs: number;
  playing: boolean;
  cues: Cue[];
  layout: Layout;
  cropX: number;
  captionStyle: CaptionStyle;
  onSeek: (ms: number) => void;
  onTime: (ms: number) => void;
  onPlaying: (playing: boolean) => void;
}

export function Preview({ video, url, startMs, endMs, nowMs, playing, cues, layout, cropX, captionStyle, onSeek, onTime, onPlaying }: Props) {
  const backdrop = useRef<HTMLCanvasElement>(null);

  // Follows playback frame by frame, stops at the clip's end, and paints the blurred backdrop.
  useEffect(() => {
    const element = video.current;
    if (!element) return;
    let frame = 0;
    let last = -1;
    const tick = () => {
      const ms = element.currentTime * 1000;
      if (ms !== last) {
        last = ms;
        onTime(ms);
        const canvas = backdrop.current;
        if (canvas && element.videoWidth) {
          const scale = Math.max(canvas.width / element.videoWidth, canvas.height / element.videoHeight);
          const w = element.videoWidth * scale;
          const h = element.videoHeight * scale;
          canvas.getContext("2d")?.drawImage(element, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
        }
      }
      if (!element.paused && ms >= endMs) element.pause();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [video, endMs, onTime]);

  function toggle() {
    const element = video.current;
    if (!element) return;
    if (!element.paused) return element.pause();
    const ms = element.currentTime * 1000;
    if (ms < startMs || ms >= endMs - 50) onSeek(startMs);
    void element.play().catch(() => {});
  }

  const cue = captionStyle === "none" ? undefined : cues.find((c) => nowMs >= c.startMs && nowMs < c.endMs);
  const style = captionStyle === "none" ? undefined : STYLES[captionStyle];
  const spoken = cue?.words?.findLastIndex((w) => nowMs >= w.startMs) ?? -1;

  return (
    <div className="grid gap-3">
      <div className="@container relative mx-auto aspect-[9/16] w-full max-w-72 overflow-hidden rounded-lg bg-black">
        {layout === "fit" && (
          <canvas ref={backdrop} width={54} height={96} aria-hidden="true" className="absolute inset-0 size-full scale-110 blur-md brightness-75" />
        )}
        {url ? (
          <video
            ref={video} src={url} preload="auto" playsInline aria-label="Clip preview"
            onLoadedMetadata={(e) => (e.currentTarget.currentTime = startMs / 1000)}
            onPlay={() => onPlaying(true)} onPause={() => onPlaying(false)}
            className={cn("relative size-full", layout === "crop" ? "object-cover" : "object-contain")}
            style={{ objectPosition: layout === "crop" ? `${cropX * 100}% 50%` : undefined }}
          />
        ) : (
          <p role="alert" className="p-4 text-sm text-destructive">The video couldn&apos;t be loaded. Reload the page to try again.</p>
        )}
        {cue && style && (
          <p
            className={cn("absolute inset-x-[8.3%] bottom-[22.4%] text-center text-white", style.className)}
            style={{
              fontSize: `${style.size}cqw`, lineHeight: 1.45, paintOrder: "stroke fill",
              WebkitTextStroke: `${style.outline * 2}cqw black`,
            }}
          >
            {captionStyle === "highlight" && cue.words
              ? cue.words.map((w, i) => (
                  <span key={i} style={{ color: i === Math.max(0, spoken) ? "#ffd700" : undefined }}>{w.text} </span>
                ))
              : cue.text}
          </p>
        )}
      </div>
      <div className="mx-auto flex w-full max-w-72 items-center gap-3">
        <Button variant="secondary" size="icon" onClick={toggle} disabled={!url} aria-label={playing ? "Pause" : "Play clip"}>
          {playing ? <Pause /> : <Play />}
        </Button>
        <input
          type="range" min={startMs} max={endMs} step={50} value={Math.min(endMs, Math.max(startMs, nowMs))} aria-label="Position in clip"
          aria-valuetext={formatTime(nowMs)} className="min-w-0 flex-1"
          onChange={(e) => onSeek(Number(e.target.value))}
        />
        <span className="font-mono text-sm text-muted-foreground">{formatTime(nowMs)}</span>
      </div>
    </div>
  );
}
