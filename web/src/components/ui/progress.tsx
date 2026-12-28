import { cn } from "@/lib/utils";

/** Without a value it only shows that work is happening, because the step can't measure how much is left. */
export function Progress({ value, label, className }: { value: number | null; label: string; className?: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value ?? undefined}
      className={cn("h-1.5 overflow-hidden rounded-full bg-raised", className)}
    >
      <div
        className={cn("h-full rounded-full bg-accent transition-[width] duration-500", value === null && "w-full animate-pulse opacity-50")}
        style={value === null ? undefined : { width: `${value}%` }}
      />
    </div>
  );
}
