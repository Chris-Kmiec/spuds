import { LoadingLabel, Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div data-page="wide" className="space-y-6">
      <LoadingLabel>Loading host dashboard</LoadingLabel>
      <div className="flex items-center gap-3 pt-2">
        <Skeleton className="size-10 rounded-full" />
        <Skeleton className="h-7 w-44" />
      </div>
      <div className="space-y-6 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-8 lg:space-y-0">
        <Skeleton className="h-[6.625rem] rounded-card lg:col-start-2 lg:row-start-1" />
        <div className="lg:col-start-1 lg:row-start-1">
          <Skeleton className="mb-3 h-6 w-28" />
          <Skeleton className="h-[18.75rem] rounded-card" />
        </div>
      </div>
    </div>
  );
}
