"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type DragEvent, type FormEvent } from "react";
import { FileVideo } from "lucide-react";
import * as tus from "tus-js-client";
import { ACCEPTED_VIDEO_TYPES, analysisCredits, formatBytes, formatTime, MAX_SOURCE_MINUTES, MAX_UPLOAD_BYTES, type NewProject } from "@clipforge/shared";
import { createProject, deleteProject, finalizeUpload } from "@/app/dashboard/actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Progress } from "@/components/ui/progress";
import { supabaseEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const extension = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";

function checkFile(file: File): string | null {
  if (!ACCEPTED_VIDEO_TYPES[extension(file.name)]) return "Choose an MP4, MOV, WebM or MKV video.";
  if (file.size === 0) return "This file is empty.";
  if (file.size > MAX_UPLOAD_BYTES) return `This file is ${formatBytes(file.size)}. The limit is 2 GB.`;
  return null;
}

/** Reads the length in the browser for an estimate. The server measures it again. */
function readDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    const url = URL.createObjectURL(file);
    const done = (ms: number | null) => {
      URL.revokeObjectURL(url);
      resolve(ms);
    };
    video.preload = "metadata";
    video.onloadedmetadata = () => done(Number.isFinite(video.duration) ? video.duration * 1000 : null);
    video.onerror = () => done(null);
    video.src = url;
  });
}

/** Resumable upload straight to private storage: short network drops don't restart it. */
function uploadFile(file: File, path: string, mimeType: string, onProgress: (sent: number) => void, onStart: (u: tus.Upload) => void) {
  const supabase = createClient();
  const { url, anonKey } = supabaseEnv();
  return new Promise<void>((resolve, reject) => {
    const upload = new tus.Upload(file, {
      endpoint: `${url}/storage/v1/upload/resumable`,
      // Supabase Storage requires chunks of exactly 6 MB.
      chunkSize: 6 * 1024 * 1024,
      retryDelays: [0, 1000, 3000, 5000, 10_000, 20_000],
      uploadDataDuringCreation: true,
      storeFingerprintForResuming: false,
      metadata: { bucketName: "sources", objectName: path, contentType: mimeType },
      headers: { apikey: anonKey },
      // Long uploads can outlive one access token, so read the current one each time.
      onBeforeRequest: async (request) => {
        const { data } = await supabase.auth.getSession();
        request.setHeader("Authorization", `Bearer ${data.session?.access_token ?? ""}`);
      },
      onProgress,
      onError: reject,
      onSuccess: () => resolve(),
    });
    onStart(upload);
    upload.start();
  });
}

type Phase = "idle" | "uploading" | "finishing";

export function UploadForm({ credits }: { credits: number }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [sent, setSent] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const active = useRef<{ upload?: tus.Upload; projectId?: string; canceled: boolean }>({ canceled: false });

  useEffect(() => {
    if (phase === "idle") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [phase]);

  async function choose(next: File | undefined) {
    if (!next) return;
    const problem = checkFile(next);
    setError(problem);
    setDuration(null);
    setFile(problem ? null : next);
    if (problem) return;
    setTitle((t) => t || next.name.replace(/\.[^.]+$/, "").slice(0, 120));
    setDuration(await readDuration(next));
  }

  function drop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    if (phase === "idle") void choose(e.dataTransfer.files[0]);
  }

  async function discard() {
    const { upload, projectId } = active.current;
    await upload?.abort(true).catch(() => {});
    if (projectId) await deleteProject(projectId);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!file) return setError("Choose a video first.");
    const mimeType = ACCEPTED_VIDEO_TYPES[extension(file.name)] as NewProject["mimeType"];
    const state: (typeof active)["current"] = { canceled: false };
    active.current = state;
    setError(null);
    setSent(0);
    setPhase("uploading");
    try {
      const project = await createProject({ title, filename: file.name.slice(-255), mimeType, sizeBytes: file.size });
      if (!project.ok) {
        setPhase("idle");
        return setError(project.error);
      }
      state.projectId = project.data.projectId;
      if (!state.canceled) {
        await uploadFile(file, project.data.path, mimeType, setSent, (u) => (state.upload = u));
      }
      if (state.canceled) return;
      setPhase("finishing");
      const done = await finalizeUpload(project.data.projectId);
      if (!done.ok) throw new Error(done.error);
      router.push(`/dashboard/projects/${project.data.projectId}`);
    } catch (cause) {
      if (state.canceled) return;
      await discard();
      setPhase("idle");
      // Supabase projects have their own size cap, which can be lower than the app's.
      const tooLarge = cause instanceof tus.DetailedError && cause.originalResponse?.getStatus() === 413;
      setError(
        tooLarge
          ? `This file is ${formatBytes(file.size)}, which is over the storage limit. Try a smaller video.`
          : "The upload didn't finish. Check your connection and try again.",
      );
    }
  }

  async function cancel() {
    active.current.canceled = true;
    await discard();
    setPhase("idle");
    setSent(0);
  }

  const cost = duration === null ? null : analysisCredits(duration);
  const tooLong = duration !== null && duration > MAX_SOURCE_MINUTES * 60_000;
  const tooExpensive = cost !== null && cost > credits;
  const percent = file ? Math.floor((sent / file.size) * 100) : 0;

  return (
    <form onSubmit={submit} className="grid gap-5">
      <label
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={drop}
        className={cn(
          "grid cursor-pointer justify-items-center gap-2 rounded-lg border border-dashed border-input bg-card px-6 py-12 text-center focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring hover:border-primary",
          dragging && "border-primary bg-primary/10",
          phase !== "idle" && "pointer-events-none opacity-60",
        )}
      >
        <FileVideo className="size-7 text-muted-foreground" aria-hidden="true" />
        {file ? (
          <>
            <span className="max-w-full truncate font-medium">{file.name}</span>
            <span className="text-sm text-muted-foreground">
              {formatBytes(file.size)}{duration !== null && `, ${formatTime(duration)} long`}. Click to choose another.
            </span>
          </>
        ) : (
          <>
            <span className="font-medium">Drop a video here, or click to choose one</span>
            <span className="text-sm text-muted-foreground">It needs speech, because clips are picked from the transcript.</span>
          </>
        )}
        <input
          ref={input} type="file" className="sr-only" disabled={phase !== "idle"} aria-label="Video file"
          accept={Object.keys(ACCEPTED_VIDEO_TYPES).map((e) => `.${e}`).join(",")}
          onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }}
        />
      </label>

      <Field id="title" label="Project title">
        <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required disabled={phase !== "idle"} />
      </Field>

      {cost !== null && !tooLong && (
        <p className={cn("text-sm", tooExpensive ? "text-destructive" : "text-muted-foreground")}>
          Analyzing this video uses about {cost} {cost === 1 ? "credit" : "credits"}. You have {credits}.
        </p>
      )}
      {tooLong && <Alert>This video is longer than {MAX_SOURCE_MINUTES / 60} hours. Trim it first.</Alert>}
      {error && <Alert>{error}</Alert>}

      {phase === "idle" ? (
        <>
          <p className="text-sm text-muted-foreground">Only upload videos you own or have permission to use.</p>
          <Button type="submit" size="lg" disabled={!file || tooLong || tooExpensive}>Upload and find clips</Button>
        </>
      ) : (
        <div className="grid gap-3">
          <Progress value={phase === "finishing" ? 100 : percent} label="Upload progress" />
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span role="status">
              {phase === "finishing" ? "Checking the upload…" : `${formatBytes(sent)} of ${formatBytes(file?.size ?? 0)} (${percent}%). Keep this tab open.`}
            </span>
            {phase === "uploading" && <Button variant="ghost" size="sm" onClick={cancel}>Cancel</Button>}
          </div>
        </div>
      )}
    </form>
  );
}
