import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@clipforge/shared";
import type { Config } from "./config.ts";
import { LeaseLostError } from "./errors.ts";

export type Db = SupabaseClient<Database>;
export type Job = Database["public"]["Tables"]["processing_jobs"]["Row"];
export type JobType = Job["type"];

export function connect(config: Config): Db {
  return createClient<Database>(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Unwraps a Supabase result, turning an error into an exception. */
export function must<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) {
    if (result.error.message === "lease_lost") throw new LeaseLostError();
    throw new Error(result.error.message);
  }
  return result.data as NonNullable<T>;
}
