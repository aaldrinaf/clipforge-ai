import type { Metadata } from "next";
import { requireUser } from "@/lib/supabase/server";
import { UploadForm } from "./upload-form";

export const metadata: Metadata = { title: "Upload a video" };

export default async function NewProjectPage() {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("credit_balances").select("balance").single();
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-2xl font-semibold tracking-tight">Upload a video</h1>
      <p className="mt-2 mb-6 text-muted-foreground">
        MP4, MOV, WebM or MKV, up to 2 GB and 3 hours. Only you can see it.
      </p>
      <UploadForm credits={data?.balance ?? 0} />
    </div>
  );
}
