import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-4 px-5">
      <h1 className="text-2xl font-semibold">We can&apos;t find that page</h1>
      <p className="text-muted-foreground">It may have been deleted, or it belongs to another account.</p>
      <Link href="/dashboard" className={buttonVariants()}>Go to your projects</Link>
    </main>
  );
}
