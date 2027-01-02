import { Card } from "@/components/ui/card";
import { LoadingLabel, Skeleton } from "@/components/ui/skeleton";

/** The shape of a clan: banner, facts, then its parties and members. */
export default function Loading() {
  return (
    <div className="-mx-4 -mt-4 space-y-4">
      <LoadingLabel>Loading clan</LoadingLabel>
      <Skeleton className="h-44 rounded-none" />
      <div className="space-y-4 px-4">
        <Card className="space-y-3 p-5">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-16" />
          <Skeleton className="h-6 w-40 rounded-full" />
        </Card>
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-20 rounded-card" />
        <Skeleton className="h-6 w-28" />
        <Skeleton className="h-28 rounded-card" />
      </div>
    </div>
  );
}
