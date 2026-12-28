import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@clipforge/shared";
import { supabaseEnv } from "@/lib/env";

export function createClient() {
  const { url, anonKey } = supabaseEnv();
  return createBrowserClient<Database>(url, anonKey);
}
