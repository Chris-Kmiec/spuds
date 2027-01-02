import { LoadingLabel, Skeleton } from "@/components/ui/skeleton";

/**
 * A title, then rows: the loading screen for signed-in screens without a
 * shape of their own. Each screen re-exports it as its `loading.tsx`.
 * Don't move it up to `(app)/loading.tsx`: there it wraps the screens that
 * do have their own, and people see two placeholders one after the other.
 */
export function ListLoading() {
  return (
    <div className="space-y-4 pt-2">
      <LoadingLabel />
      <Skeleton className="h-10 w-48" />
      <div className="space-y-2">
        <Skeleton className="h-[5.625rem] rounded-card" />
        <Skeleton className="h-[5.625rem] rounded-card" />
        <Skeleton className="h-[5.625rem] rounded-card" />
        <Skeleton className="h-[5.625rem] rounded-card" />
      </div>
    </div>
  );
}
