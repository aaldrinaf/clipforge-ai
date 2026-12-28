import type { Metadata } from "next";
import Link from "next/link";
import { formatTime } from "@clipforge/shared";
import { AutoRefresh } from "@/components/auto-refresh";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { STATUS } from "@/lib/projects";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Projects" };

const PAGE = 50;

export default async function DashboardPage() {
  const { supabase } = await requireUser();
  const { data: projects, error, count } = await supabase
    .from("projects")
    .select("id, title, status, created_at, source_videos(duration_ms, original_filename), clips(count)", { count: "exact" })
    .order("created_at", { ascending: false })
    .limit(PAGE);
  if (error) throw new Error("Projects couldn't be loaded");

  if (!projects.length) {
    return (
      <div className="mx-auto grid max-w-md justify-items-center gap-4 py-20 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Start with a long video</h1>
        <p className="text-muted-foreground">
          Upload a podcast, interview or stream. You&apos;ll get a transcript and a list of moments to turn into vertical clips.
        </p>
        <Link href="/dashboard/new" className={buttonVariants()}>Upload a video</Link>
      </div>
    );
  }
  return (
    <>
      <AutoRefresh active={projects.some((p) => p.status === "processing")} everyMs={4000} />
      <div className="mb-6 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Projects</h1>
        <Link href="/dashboard/new" className={buttonVariants()}>Upload a video</Link>
      </div>
      <Card>
        <ul className="divide-y">
          {projects.map((p) => {
            const clips = p.clips[0]?.count ?? 0;
            const duration = p.source_videos?.duration_ms;
            return (
              <li key={p.id}>
                <Link href={`/dashboard/projects/${p.id}`} className="grid gap-x-6 gap-y-2 px-4 py-4 hover:bg-raised sm:grid-cols-[1fr_auto] sm:items-center sm:px-5">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{p.title}</p>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {new Date(p.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                      {duration ? `, ${formatTime(duration)} long` : ""}
                      {p.status === "ready" ? `, ${clips} ${clips === 1 ? "clip" : "clips"}` : ""}
                    </p>
                  </div>
                  <Badge tone={STATUS[p.status].tone} className="justify-self-start">{STATUS[p.status].label}</Badge>
                </Link>
              </li>
            );
          })}
        </ul>
      </Card>
      {(count ?? 0) > PAGE && <p className="mt-4 text-sm text-muted-foreground">Showing your {PAGE} newest projects of {count}.</p>}
    </>
  );
}
