import { LoadingLabel, Skeleton } from "@/components/ui/skeleton";

/** The shape of one hosted party: its numbers, two buttons, the guests. */
export default function Loading() {
  return (
    <div className="space-y-8">
      <LoadingLabel>Loading party</LoadingLabel>
      <div className="flex items-center gap-3 pt-2">
        <Skeleton className="size-10 rounded-full" />
        <div className="space-y-1">
          <Skeleton className="h-7 w-52" />
          <Skeleton className="h-4 w-36" />
        </div>
      </div>
      <Skeleton className="h-[7.25rem] rounded-card" />
      <div className="flex gap-2">
        <Skeleton className="h-9 w-36" />
        <Skeleton className="h-9 w-32" />
      </div>
      <div>
        <Skeleton className="mb-3 h-6 w-28" />
        <Skeleton className="h-44 rounded-card" />
      </div>
    </div>
  );
}
