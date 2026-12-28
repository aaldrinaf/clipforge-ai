import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const tones = {
  error: "border-destructive/40 bg-destructive/10 text-destructive",
  success: "border-success/40 bg-success/10 text-success",
  info: "border-border bg-raised text-foreground",
};

export function Alert({ tone = "error", className, children }: { tone?: keyof typeof tones; className?: string; children: ReactNode }) {
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("rounded-md border px-3 py-2.5 text-sm", tones[tone], className)}>
      {children}
    </div>
  );
}
