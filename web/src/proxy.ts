import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseEnv } from "@/lib/env";

/** Refreshes the session cookie and keeps signed-out visitors away from the dashboard. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, anonKey } = supabaseEnv();
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (items) => {
        items.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        items.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  const { pathname, search } = request.nextUrl;

  let target: URL | undefined;
  if (!data && pathname.startsWith("/dashboard")) {
    target = new URL("/login", request.url);
    target.searchParams.set("next", pathname + search);
  } else if (data && (pathname === "/login" || pathname === "/signup")) {
    target = new URL("/dashboard", request.url);
  }
  if (!target) return response;
  const redirect = NextResponse.redirect(target);
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}

export const config = {
  matcher: ["/dashboard/:path*", "/login", "/signup", "/reset-password", "/api/:path*"],
};
