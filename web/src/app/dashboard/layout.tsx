import Link from "next/link";
import { logout } from "@/app/(auth)/actions";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/supabase/server";

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  const { supabase, user } = await requireUser();
  const { data: credits } = await supabase.from("credit_balances").select("balance").maybeSingle();
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-card focus:p-3">Skip to content</a>
      <header className="border-b bg-card">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-1 px-4 sm:gap-3 sm:px-6">
          <Logo href="/dashboard" />
          <nav aria-label="Account" className="ml-auto flex items-center gap-1 text-sm sm:gap-3">
            <Link href="/dashboard/credits" className="rounded-md px-2 py-1.5 whitespace-nowrap text-muted-foreground hover:text-foreground">
              <span className="font-mono text-foreground">{credits?.balance ?? "–"}</span> credits
            </Link>
            <span className="hidden max-w-48 truncate text-muted-foreground md:block">{user.email}</span>
            <form action={logout}><Button type="submit" variant="ghost" size="sm">Log out</Button></form>
          </nav>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
