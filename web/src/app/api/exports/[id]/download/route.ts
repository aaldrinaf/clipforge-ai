import type { NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

/** Checks ownership, then redirects to a link that works for one minute. */
export async function GET(request: NextRequest, { params }: RouteContext<"/api/exports/[id]/download">) {
  const { id } = await params;
  const missing = () => Response.json({ error: "Export not found" }, { status: 404 });
  if (!z.uuid().safeParse(id).success) return missing();

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return Response.json({ error: "Log in first" }, { status: 401 });

  const { data } = await supabase
    .from("exports")
    .select("storage_path, subtitle_path, clips(title)")
    .eq("id", id).eq("user_id", auth.user.id).eq("status", "completed")
    .maybeSingle();
  const params_ = request.nextUrl.searchParams;
  const subtitles = params_.get("type") === "srt";
  const path = subtitles ? data?.subtitle_path : data?.storage_path;
  if (!data || !path) return missing();

  const name = (data.clips?.title ?? "clip").normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "clip";
  const { data: link, error } = await supabase.storage.from("exports").createSignedUrl(path, 60, {
    download: params_.has("inline") ? undefined : `${name}.${subtitles ? "srt" : "mp4"}`,
  });
  if (error) return missing();
  return new Response(null, { status: 302, headers: { Location: link.signedUrl, "Cache-Control": "no-store" } });
}
