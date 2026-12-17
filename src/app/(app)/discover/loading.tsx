import { LoadingLabel, PartyCardSkeleton, Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="space-y-4">
      <LoadingLabel>Finding parties</LoadingLabel>
      <Skeleton className="h-12 rounded-full" />
      <Skeleton className="h-6 w-48" />
      <div className="grid gap-4 md:grid-cols-2">
        <PartyCardSkeleton />
        <PartyCardSkeleton />
        <PartyCardSkeleton />
      </div>
    </div>
  );
}
