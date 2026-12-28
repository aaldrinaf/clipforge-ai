import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@clipforge/shared";

export type Db = SupabaseClient<Database>;

function localSupabase() {
  const out = execFileSync("npx", ["supabase", "status", "-o", "env"], {
    cwd: join(import.meta.dirname, ".."), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"],
  });
  const env = Object.fromEntries([...out.matchAll(/^(\w+)="?(.*?)"?$/gm)].map((m) => [m[1], m[2]]));
  // These tests create users and data, so they must never run against a hosted project.
  if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(env.API_URL ?? "")) {
    throw new Error("Start the local Supabase first: npx supabase start");
  }
  return { url: env.API_URL!, anonKey: env.ANON_KEY!, serviceKey: env.SERVICE_ROLE_KEY! };
}
export const supabase = localSupabase();

const options = { auth: { persistSession: false, autoRefreshToken: false } };
export const admin: Db = createClient<Database>(supabase.url, supabase.serviceKey, options);
export const anonymous = (): Db => createClient<Database>(supabase.url, supabase.anonKey, options);

export interface TestUser {
  id: string;
  db: Db;
}

export async function newUser(): Promise<TestUser> {
  const db = anonymous();
  const { data, error } = await db.auth.signUp({ email: `${randomUUID()}@example.com`, password: randomUUID() });
  if (error || !data.user || !data.session) throw error ?? new Error("Sign-up returned no session");
  return { id: data.user.id, db };
}

export async function balance(user: TestUser): Promise<number> {
  const { data } = await user.db.from("credit_balances").select("balance").single();
  return data!.balance;
}

/** Drops leftover jobs so a test only ever claims its own. */
export async function emptyQueue() {
  await admin.from("projects").delete().not("id", "is", null).throwOnError();
}

const dir = mkdtempSync(join(tmpdir(), "clipforge-tests-"));
export const speech = join(import.meta.dirname, "fixtures/speech.m4a");

/** A landscape test video: orange block in the middle, red on the left, blue on the right. */
export function makeVideo(name: string, args: { audio?: boolean; seconds?: number; extra?: string[] } = {}): string {
  const path = join(dir, name);
  if (!existsSync(path)) {
    const { audio = true, seconds = 77, extra = [] } = args;
    execFileSync("ffmpeg", ["-v", "error", "-y",
      "-f", "lavfi", "-i", `color=c=orange:s=640x360:r=25:d=${seconds}`,
      ...(audio ? ["-i", speech] : []),
      "-vf", "drawbox=x=0:y=0:w=200:h=360:color=red:t=fill,drawbox=x=440:y=0:w=200:h=360:color=blue:t=fill",
      "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-t", String(seconds), ...extra, path]);
  }
  return path;
}

export async function upload(user: TestUser, path: string, title = "Test video") {
  const body = readFileSync(path);
  const { data, error } = await user.db
    .rpc("create_project", { p_title: title, p_filename: "video.mp4", p_mime: "video/mp4", p_size: body.length })
    .single();
  if (error) throw error;
  const stored = await user.db.storage.from("sources").upload(data.storage_path, body, { contentType: "video/mp4" });
  if (stored.error) throw stored.error;
  await user.db.rpc("finalize_upload", { p_project: data.project_id }).throwOnError();
  return data;
}
