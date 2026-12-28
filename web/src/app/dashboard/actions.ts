"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  CAPTION_STYLES, clipEditSchema, errorCode, friendlyError, LAYOUTS, newProjectSchema, type ClipEdit, type NewProject,
} from "@clipforge/shared";
import { requireUser } from "@/lib/supabase/server";

export type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

function databaseError(error: { message: string }) {
  if (!errorCode(error.message)) console.error("database error", error.message);
  return fail(friendlyError(error.message));
}

export async function createProject(input: NewProject): Promise<Result<{ projectId: string; path: string }>> {
  const parsed = newProjectSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]!.message);
  const { supabase } = await requireUser();
  const { title, filename, mimeType, sizeBytes } = parsed.data;
  const { data, error } = await supabase
    .rpc("create_project", { p_title: title, p_filename: filename, p_mime: mimeType, p_size: sizeBytes })
    .single();
  if (error) return databaseError(error);
  return { ok: true, data: { projectId: data.project_id, path: data.storage_path } };
}

async function projectAction(call: "finalize_upload" | "retry_project", projectId: string): Promise<Result> {
  if (!z.uuid().safeParse(projectId).success) return fail(friendlyError("not_found"));
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc(call, { p_project: projectId });
  if (error) return databaseError(error);
  revalidatePath("/dashboard", "layout");
  return { ok: true, data: undefined };
}

export async function finalizeUpload(projectId: string) {
  return projectAction("finalize_upload", projectId);
}

export async function retryProject(projectId: string) {
  return projectAction("retry_project", projectId);
}

export async function deleteProject(projectId: string): Promise<Result> {
  if (!z.uuid().safeParse(projectId).success) return fail(friendlyError("not_found"));
  const { supabase, user } = await requireUser();
  // Files first: if this fails the project is still listed, so the user can try again.
  for (const bucket of ["sources", "exports"]) {
    const folder = `${user.id}/${projectId}`;
    for (;;) {
      const { data: files, error } = await supabase.storage.from(bucket).list(folder, { limit: 100 });
      if (error) return fail("The files couldn't be deleted. Please try again.");
      if (!files.length) break;
      const removed = await supabase.storage.from(bucket).remove(files.map((f) => `${folder}/${f.name}`));
      if (removed.error || !removed.data.length) return fail("The files couldn't be deleted. Please try again.");
    }
  }
  const { error } = await supabase.rpc("delete_project", { p_project: projectId });
  if (error) return databaseError(error);
  revalidatePath("/dashboard", "layout");
  return { ok: true, data: undefined };
}

export async function saveClip(input: ClipEdit): Promise<Result> {
  const parsed = clipEditSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]!.message);
  const { supabase } = await requireUser();
  const c = parsed.data;
  const { error } = await supabase.rpc("update_clip", {
    p_clip: c.clipId, p_start_ms: c.startMs, p_end_ms: c.endMs, p_title: c.title, p_hook: c.hook,
    p_description: c.description, p_hashtags: c.hashtags, p_cues: c.cues,
  });
  if (error) return databaseError(error);
  revalidatePath("/dashboard", "layout");
  return { ok: true, data: undefined };
}

const exportSchema = z.object({
  clipId: z.uuid(),
  requestId: z.uuid(),
  layout: z.enum(LAYOUTS),
  cropX: z.number().min(0).max(1),
  captionStyle: z.enum(CAPTION_STYLES),
});

export async function requestExport(input: z.infer<typeof exportSchema>): Promise<Result> {
  const parsed = exportSchema.safeParse(input);
  if (!parsed.success) return fail(friendlyError("invalid_settings"));
  const { supabase } = await requireUser();
  const e = parsed.data;
  const { error } = await supabase.rpc("request_export", {
    p_clip: e.clipId, p_request_id: e.requestId, p_layout: e.layout, p_crop_x: e.cropX, p_caption_style: e.captionStyle,
  });
  if (error) return databaseError(error);
  revalidatePath("/dashboard", "layout");
  return { ok: true, data: undefined };
}
