import type { Metadata } from "next";
import { RENDER_CREDITS } from "@clipforge/shared";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Credits" };

export default async function CreditsPage() {
  const { supabase } = await requireUser();
  const [{ data: credits }, { data: entries, error }] = await Promise.all([
    supabase.from("credit_balances").select("balance").single(),
    supabase.from("credit_transactions").select("id, amount, reason, created_at").order("created_at", { ascending: false }).limit(100),
  ]);
  if (error) throw new Error("Credits couldn't be loaded");
  return (
    <div className="grid max-w-2xl gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{credits?.balance ?? 0} credits left</h1>
        <p className="mt-2 text-muted-foreground">
          Analyzing a video costs one credit per started minute. Rendering a clip costs {RENDER_CREDITS}. If a step fails, its credits come back.
        </p>
      </div>
      <Card>
        <ul className="divide-y">
          {entries.map((e) => (
            <li key={e.id} className="flex items-baseline justify-between gap-4 px-4 py-3 text-sm">
              <span>
                {e.reason}
                <time dateTime={e.created_at} className="ml-3 text-muted-foreground">
                  {new Date(e.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                </time>
              </span>
              <span className={`font-mono ${e.amount > 0 ? "text-success" : ""}`}>{e.amount > 0 ? `+${e.amount}` : e.amount}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
