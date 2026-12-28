export default function Loading() {
  return (
    <div role="status" className="grid gap-4">
      <span className="sr-only">Loading</span>
      <div className="h-8 w-48 animate-pulse rounded-md bg-raised" />
      <div className="h-24 animate-pulse rounded-lg bg-card" />
      <div className="h-24 animate-pulse rounded-lg bg-card" />
    </div>
  );
}
