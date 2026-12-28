import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5 font-semibold tracking-tight">
      {/* A wide video with one vertical piece lifted out of it. */}
      <svg viewBox="0 0 28 20" className="h-5 w-7" aria-hidden="true">
        <rect x="0" y="4" width="28" height="12" rx="2.5" fill="var(--input)" />
        <rect x="12" y="0" width="9" height="20" rx="2.5" fill="var(--primary)" />
      </svg>
      ClipForge AI
    </Link>
  );
}
