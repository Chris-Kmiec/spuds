import { Card } from "@/components/ui/card";
import { LoadingLabel, Skeleton } from "@/components/ui/skeleton";

/**
 * The shape of `ProfileView`: the centred identity card, then the games
 * (beside it on wide windows).
 * In `(index)` so it covers this screen only: one in the parent folder also
 * covers the screens below, which then show two placeholders in a row.
 */
export default function Loading() {
  return (
    <div
      data-page="wide"
      className="grid grid-cols-1 gap-4 pt-2 lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start lg:gap-x-8"
    >
      <LoadingLabel>Loading profile</LoadingLabel>
      <Card className="flex flex-col items-center p-6">
        <Skeleton className="size-24 rounded-full" />
        <Skeleton className="mt-4 h-7 w-40" />
        <Skeleton className="mt-2 h-4 w-24" />
        <Skeleton className="mt-2 h-4 w-32" />
        <Skeleton className="mt-4 h-5 w-64" />
        <Skeleton className="mt-1 h-5 w-48" />
        <div className="mt-4 flex gap-6">
          <Skeleton className="h-11 w-14" />
          <Skeleton className="h-11 w-14" />
          <Skeleton className="h-11 w-14" />
        </div>
        <Skeleton className="mt-4 h-6 w-48 rounded-full" />
        <Skeleton className="mt-5 h-9 w-32" />
      </Card>
      <Card className="space-y-4 p-5">
        <Skeleton className="h-6 w-36" />
        <Skeleton className="h-6 w-3/4 rounded-full" />
        <Skeleton className="h-6 w-1/2 rounded-full" />
        <Skeleton className="h-6 w-2/3 rounded-full" />
      </Card>
    </div>
  );
}
