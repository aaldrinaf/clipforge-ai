import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { safePath } from "@/lib/utils";

/** Where links in confirmation and password reset emails land. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const token = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;
  const supabase = await createClient();
  const result = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : token && type
      ? await supabase.auth.verifyOtp({ token_hash: token, type })
      : null;
  if (!result || result.error) redirect("/login?error=link");
  redirect(safePath(params.get("next")));
}
