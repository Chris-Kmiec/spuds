import { LoadingLabel, PartyCardSkeleton, Skeleton } from "@/components/ui/skeleton";

/**
 * The shape of `DiscoverExplorer`: a map with the list over it. Phones get
 * the search band and a sheet at half height; wide screens get the side
 * panel. Keep the sizes here in step with that file.
 */
export default function Loading() {
  return (
    <div className="above-nav fixed inset-x-0 top-(--top-nav-h) overflow-hidden bg-cream-100">
      <LoadingLabel>Finding parties</LoadingLabel>

      {/* search band (phones) */}
      <div className="absolute inset-x-0 top-0 border-b border-soil-800/5 bg-cream-50 px-4 pb-3 pt-[max(env(safe-area-inset-top),0.75rem)] md:hidden">
        <div className="mx-auto max-w-xl">
          <div className="flex items-center gap-2">
            <Skeleton className="h-12 flex-1" />
            <Skeleton className="size-10 rounded-full" />
          </div>
          <div className="mt-2 flex h-7 items-center">
            <Skeleton className="h-4 w-44" />
          </div>
        </div>
      </div>

      {/* the list: bottom sheet on phones, side panel on wide screens */}
      <div className="absolute inset-x-0 bottom-0 mx-auto h-1/2 max-w-xl overflow-hidden rounded-t-card bg-cream-50 md:inset-y-0 md:left-0 md:right-auto md:mx-0 md:h-auto md:w-[max(26rem,42%)] md:max-w-none md:rounded-none md:border-r md:border-soil-800/5">
        <div className="px-4 pb-3 pt-2 md:pt-4 lg:px-6">
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-soil-800/15 md:hidden" />
          <div className="mb-2 hidden h-7 items-center md:flex">
            <Skeleton className="h-4 w-44" />
          </div>
          <div className="flex h-7 items-center">
            <Skeleton className="h-5 w-40" />
          </div>
        </div>
        <div className="px-4 lg:px-6">
          <div className="mb-3 flex h-7 items-center">
            <Skeleton className="h-5 w-20" />
          </div>
          <div className="flex gap-3 md:block md:space-y-4">
            <PartyCardSkeleton className="w-72 shrink-0 md:w-auto" />
            <PartyCardSkeleton className="w-72 shrink-0 md:w-auto" />
          </div>
        </div>
      </div>
    </div>
  );
}
