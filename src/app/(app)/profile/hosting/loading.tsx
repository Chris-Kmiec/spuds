import { LoadingLabel, Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="space-y-6">
      <LoadingLabel>Loading host dashboard</LoadingLabel>
      <div className="flex items-center gap-3 pt-2">
        <Skeleton className="size-10 rounded-full" />
        <Skeleton className="h-7 w-44" />
      </div>
      <Skeleton className="h-[6.625rem] rounded-card" />
      <div>
        <Skeleton className="mb-3 h-6 w-28" />
        <Skeleton className="h-[18.75rem] rounded-card" />
      </div>
    </div>
  );
}
