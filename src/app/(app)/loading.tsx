import { LoadingLabel, Skeleton } from "@/components/ui/skeleton";

/**
 * The fallback for every signed-in screen without a loading screen of its own
 * (messages, notifications, a clan, someone's profile…), so tapping a tab
 * responds at once instead of sitting on the old screen.
 */
export default function Loading() {
  return (
    <div className="space-y-4 pt-2">
      <LoadingLabel />
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-4 w-64" />
      <Skeleton className="h-20 rounded-card" />
      <Skeleton className="h-20 rounded-card" />
      <Skeleton className="h-20 rounded-card" />
    </div>
  );
}
