import { LoadingLabel, Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div data-page="wide" className="space-y-6">
      <LoadingLabel>Loading clans</LoadingLabel>
      <div className="flex items-center justify-between pt-2">
        <Skeleton className="h-10 w-24" />
        <Skeleton className="h-9 w-28" />
      </div>
      <div className="space-y-3">
        <Skeleton className="h-6 w-28" />
        <div className="grid gap-3 lg:grid-cols-2 lg:gap-4">
          <Skeleton className="h-[7.5rem] rounded-card" />
          <Skeleton className="h-[7.5rem] rounded-card" />
          <Skeleton className="h-[7.5rem] rounded-card" />
          <Skeleton className="hidden h-[7.5rem] rounded-card lg:block" />
        </div>
      </div>
    </div>
  );
}
