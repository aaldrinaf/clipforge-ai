"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

const LINES = [
  { time: "11:58", text: "So yeah, that was the first year of the bakery." },
  { time: "12:04", text: "I almost closed it after eleven weeks.", clip: 0 },
  { time: "12:09", text: "We were throwing away half the bread every night.", clip: 0 },
  { time: "12:15", text: "Then a customer asked if she could buy yesterday's loaves.", clip: 0 },
  { time: "12:22", text: "Anyway, I'll come back to that." },
  { time: "12:26", text: "People think you need a big oven to start.", clip: 1 },
  { time: "12:31", text: "I baked the first four hundred loaves at home.", clip: 1 },
  { time: "12:37", text: "Let me get some water, one second." },
];
const CLIPS = [
  { title: "The bakery that nearly closed", caption: "eleven weeks.", length: "0:18", hue: "from-[#4b3f7d] to-[#23324f]" },
  { title: "You don't need a big oven", caption: "at home.", length: "0:11", hue: "from-[#2d4d6e] to-[#3a2f63]" },
];

/** Shows the core idea: a stretch of transcript becomes a vertical clip. Invented text, labelled as an example. */
export function HeroExample() {
  const [selected, setSelected] = useState(0);
  const clip = CLIPS[selected]!;
  return (
    <figure className="grid items-center gap-6 rounded-lg border bg-card p-4 sm:grid-cols-[1fr_11rem] sm:p-6">
      <div>
        {LINES.map((line) => {
          const on = line.clip === selected;
          const body = (
            <>
              <span className="w-12 shrink-0 font-mono text-sm text-muted-foreground">{line.time}</span>
              <span>{line.text}</span>
            </>
          );
          const row = "flex w-full gap-3 border-l-2 px-3 py-1.5 text-left transition-colors";
          return line.clip === undefined ? (
            <p key={line.time} className={cn(row, "border-transparent text-muted-foreground")}>{body}</p>
          ) : (
            <button
              key={line.time} type="button" aria-pressed={on} onClick={() => setSelected(line.clip!)}
              className={cn(row, on ? "border-primary bg-primary/15" : "border-input bg-raised/60 hover:bg-raised")}
            >
              {body}
            </button>
          );
        })}
      </div>
      <div aria-live="polite" className={cn("relative mx-auto flex aspect-[9/16] w-44 flex-col justify-between rounded-lg bg-linear-to-b p-4", clip.hue)}>
        <span className="self-end rounded bg-black/40 px-1.5 py-0.5 font-mono text-xs">{clip.length}</span>
        <div className="mb-10 text-center text-lg leading-tight font-bold">{clip.caption}</div>
        <span className="absolute inset-x-4 bottom-4 text-sm leading-snug">{clip.title}</span>
      </div>
      <figcaption className="text-sm text-muted-foreground sm:col-span-2">Example transcript. Select a highlighted part to see the clip it becomes.</figcaption>
    </figure>
  );
}
