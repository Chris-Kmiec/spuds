import { LoadingLabel, Skeleton } from "@/components/ui/skeleton";

/** The shape of the party page: photo, title, then the facts (which move to
 *  a card at the right on wide screens). */
export default function Loading() {
  return (
    <div className="-mx-4 -mt-4 lg:mx-0 lg:mt-0">
      <LoadingLabel>Loading party</LoadingLabel>
      <Skeleton className="h-64 rounded-none sm:h-80 lg:mt-2 lg:h-[420px] lg:rounded-card" />
      <div className="px-4 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-14 lg:px-0">
        <div className="space-y-3 pt-5 lg:pt-8">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-9 w-3/4" />
          <div className="space-y-5 pt-4 lg:hidden">
            <Skeleton className="h-10 w-1/2" />
            <Skeleton className="h-10 w-3/5" />
            <Skeleton className="h-10 w-1/2" />
          </div>
          <div className="flex items-center gap-3 border-t border-soil-800/10 pt-8">
            <Skeleton className="size-14 rounded-full" />
            <Skeleton className="h-10 w-48" />
          </div>
        </div>
        <div className="hidden pt-8 lg:block">
          <Skeleton className="h-96 rounded-card" />
        </div>
      </div>
    </div>
  );
}
