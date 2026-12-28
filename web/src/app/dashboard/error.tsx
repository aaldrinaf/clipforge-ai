"use client";

import { Button } from "@/components/ui/button";

export default function DashboardError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="grid justify-items-start gap-4 py-12">
      <h1 className="text-xl font-semibold">This page couldn&apos;t load</h1>
      <p className="text-muted-foreground">Your videos are safe. Check your connection and try again.</p>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}
