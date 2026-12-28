"use client";

import { useState } from "react";

/** First frame of the clip, cropped the way it will be exported by default. */
export function ClipFrame({ src, startMs }: { src?: string; startMs: number }) {
  // Page refreshes sign a new link each time. Keep the first so the video doesn't reload.
  const [url] = useState(src);
  return (
    <div className="aspect-[9/16] w-24 shrink-0 self-start overflow-hidden rounded-md bg-raised sm:w-28">
      {url && (
        <video
          src={`${url}#t=${(startMs / 1000 + 0.1).toFixed(1)}`} preload="metadata" muted playsInline tabIndex={-1} aria-hidden="true"
          className="size-full object-cover"
        />
      )}
    </div>
  );
}
